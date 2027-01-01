import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import Select, func, or_, select, update
from sqlalchemy.orm import Session, joinedload

from app.core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationAppError
from app.models.gallery_comment import GalleryComment
from app.models.gallery_comment_like import GalleryCommentLike
from app.models.gallery_impression import GalleryImpression
from app.models.gallery_item import GalleryItem
from app.models.gallery_like import GalleryLike
from app.models.garment_design import GarmentDesign
from app.models.rating import Rating
from app.models.user import User
from app.models.user_follow import UserFollow
from app.models.user_friendship import FRIENDSHIP_ACCEPTED, UserFriendship
from app.models.user_profile import UserProfile
from app.schemas.gallery import (
    ContentReportCreate,
    GalleryCommentCreate,
    GalleryCommentRead,
    GalleryCreate,
    GalleryRead,
    GallerySort,
)
from app.services import ai_service
from app.services.gallery_discover import (
    DISCOVER_WINDOW,
    ELIGIBLE_HARD_CAP,
    DiscoverCandidate,
    diversify_select_page,
    rank_discover_candidates,
)


def to_gallery_read(
    item: GalleryItem,
    *,
    liked_by_me: bool | None = None,
    my_score: int | None = None,
    username: str | None = None,
    avatar_url: str | None = None,
    comments_count: int | None = None,
) -> GalleryRead:
    base = GalleryRead.model_validate(item)
    image_path = f"/gallery/{item.id}/image" if item.look_id is not None else None
    author = username
    if author is None:
        # Prefer already-loaded relationship when present (no extra query).
        related = getattr(item, "user", None)
        if related is not None:
            author = getattr(related, "username", None)
    return base.model_copy(
        update={
            "liked_by_me": liked_by_me,
            "my_score": my_score,
            "image_path": image_path,
            "username": author,
            "avatar_url": avatar_url,
            "comments_count": max(0, int(comments_count or 0)),
        }
    )


def to_gallery_reads_for_viewer(
    db: Session, items: list[GalleryItem], viewer: User | None
) -> list[GalleryRead]:
    """Attach liked_by_me / my_score / author username in one pass for Runway cards."""
    if not items:
        return []
    liked_ids: set[uuid.UUID] = set()
    my_scores: dict[uuid.UUID, int] = {}
    if viewer is not None:
        ids = [item.id for item in items]
        liked_ids = set(
            db.scalars(
                select(GalleryLike.gallery_item_id).where(
                    GalleryLike.user_id == viewer.id,
                    GalleryLike.gallery_item_id.in_(ids),
                )
            ).all()
        )
        for gallery_item_id, score in db.execute(
            select(Rating.gallery_item_id, Rating.score).where(
                Rating.user_id == viewer.id,
                Rating.gallery_item_id.in_(ids),
            )
        ):
            my_scores[gallery_item_id] = int(score)

    usernames: dict[uuid.UUID, str] = {}
    avatar_urls: dict[uuid.UUID, str | None] = {}
    author_ids = list({item.user_id for item in items})
    if author_ids:
        for user_id, username in db.execute(
            select(User.id, User.username).where(User.id.in_(author_ids))
        ):
            usernames[user_id] = username
        for user_id, avatar_url in db.execute(
            select(UserProfile.user_id, UserProfile.avatar_url).where(
                UserProfile.user_id.in_(author_ids)
            )
        ):
            avatar_urls[user_id] = avatar_url

    comment_counts: dict[uuid.UUID, int] = {}
    ids = [item.id for item in items]
    if ids:
        for gallery_item_id, count in db.execute(
            select(GalleryComment.gallery_item_id, func.count())
            .where(
                GalleryComment.gallery_item_id.in_(ids),
                GalleryComment.moderation_status == "ok",
            )
            .group_by(GalleryComment.gallery_item_id)
        ):
            comment_counts[gallery_item_id] = int(count)

    return [
        to_gallery_read(
            item,
            liked_by_me=(item.id in liked_ids) if viewer is not None else None,
            my_score=my_scores.get(item.id) if viewer is not None else None,
            username=usernames.get(item.user_id),
            avatar_url=avatar_urls.get(item.user_id),
            comments_count=comment_counts.get(item.id, 0),
        )
        for item in items
    ]


def _record_public_publish_consent_for_gallery(
    db: Session,
    user: User,
    *,
    attested: bool,
    notice_version: str,
    notice_text_hash: str,
) -> None:
    """Reuse Runway public-publish notice/version/hash for legacy POST /gallery."""
    import hashlib

    from app.core.config import get_settings
    from app.models.user_consent_event import PURPOSE_RUNWAY_SHARE, UserConsentEvent

    settings = get_settings()
    if not attested:
        raise ValidationAppError(
            "Confirm you have the rights to publish this content and authorize "
            "FashionRise to display it publicly."
        )
    expected_version = (settings.runway_share_consent_version or "").strip()
    notice = (settings.runway_share_notice_text or "").strip()
    if not expected_version or not notice:
        raise ValidationAppError("Public-publish consent is not configured on this server yet.")
    if notice_version != expected_version:
        raise ValidationAppError(
            "Publish terms were updated. Refresh FashionRise (or install the latest app "
            "build) so the current agreement loads, then try again."
        )
    expected_hash = hashlib.sha256(notice.encode("utf-8")).hexdigest()
    if (notice_text_hash or "").lower() != expected_hash.lower():
        raise ValidationAppError(
            "Publish terms were updated. Refresh FashionRise (or install the latest app "
            "build) so the current agreement loads, then try again."
        )

    db.add(
        UserConsentEvent(
            id=uuid.uuid4(),
            owner_id=user.id,
            purpose=PURPOSE_RUNWAY_SHARE,
            consent_version=expected_version,
            adults_attested=False,
            text_hash=expected_hash,
        )
    )
    db.flush()


def create_gallery_item(db: Session, user: User, data: GalleryCreate) -> GalleryItem:
    if data.look_id is not None:
        raise ValidationAppError("Publish looks via POST /looks/{id}/publish")
    if data.design_id is None:
        raise ValidationAppError("design_id is required")
    design = db.get(GarmentDesign, data.design_id)
    if not design or design.user_id != user.id:
        raise ForbiddenError("You can only publish your own designs")
    visibility = (data.visibility or "public").strip().lower() or "public"
    if visibility == "public":
        _record_public_publish_consent_for_gallery(
            db,
            user,
            attested=bool(data.public_publish_attested),
            notice_version=(data.notice_version or "").strip(),
            notice_text_hash=(data.notice_text_hash or "").strip(),
        )
    item = GalleryItem(
        design_id=data.design_id,
        user_id=user.id,
        title=data.title,
        image_url=data.image_url,
        visibility=visibility,
    )
    db.add(item)
    if visibility == "public":
        from app.services.competition_groups import enroll_on_activity

        enroll_on_activity(db, user.id)
    db.commit()
    db.refresh(item)
    return item


def publish_look(
    db: Session,
    user: User,
    *,
    look_id: uuid.UUID,
    title: str,
    design_id: uuid.UUID | None,
) -> GalleryItem:
    # Lazy import avoids looks_service ↔ gallery_service cycle.
    from app.services.looks_service import pick_look_image_job_for_owner

    existing = db.scalar(select(GalleryItem).where(GalleryItem.look_id == look_id))
    if existing is not None:
        if existing.user_id != user.id:
            raise ConflictError("Look is already on the Runway")
        if existing.moderation_status == "rejected":
            # Moderator Discard: owner keeps the paid look privately, but cannot
            # put it back on FashionRise Social / Runway.
            raise ForbiddenError(
                "This look was removed from FashionRise Social after a report and can’t be published again."
            )
        # Idempotent re-publish updates title / keeps the same item.
        existing.title = title[:300]
        if design_id is not None:
            existing.design_id = design_id
        existing.visibility = "public"
        existing.moderation_status = "ok"
        db.add(existing)
        from app.services.competition_groups import enroll_on_activity

        enroll_on_activity(db, user.id)
        db.commit()
        db.refresh(existing)
        return existing

    job = pick_look_image_job_for_owner(db, user, look_id)
    if job is None:
        raise NotFoundError("Look image not available to publish")

    safe_design_id = design_id
    if safe_design_id is not None:
        design = db.get(GarmentDesign, safe_design_id)
        if design is None or design.user_id != user.id:
            safe_design_id = None

    item = GalleryItem(
        design_id=safe_design_id,
        look_id=look_id,
        user_id=user.id,
        title=title[:300],
        image_url=None,
        visibility="public",
        moderation_status="ok",
    )
    db.add(item)
    from app.services.competition_groups import enroll_on_activity

    enroll_on_activity(db, user.id)
    db.commit()
    db.refresh(item)
    return item


def unpublish_look(db: Session, user: User, look_id: uuid.UUID) -> None:
    """Hide a look from FashionRise Social without wiping likes/comments/ratings.

    Soft-unpublish sets visibility=private so republish can restore the same
    gallery_items row (and its social counters). Hard-delete still happens when
    the look itself is deleted.
    """
    item = db.scalar(
        select(GalleryItem).where(GalleryItem.look_id == look_id, GalleryItem.user_id == user.id)
    )
    if item is None:
        raise NotFoundError("Look is not on the Runway")
    # Already off Social (e.g. double-tap Remove) — treat as success.
    if item.visibility != "public":
        return
    item.visibility = "private"
    db.add(item)
    db.commit()


def gallery_item_id_for_look(db: Session, look_id: uuid.UUID) -> uuid.UUID | None:
    return db.scalar(select(GalleryItem.id).where(GalleryItem.look_id == look_id))


def map_runway_ids(db: Session, look_ids: list[uuid.UUID]) -> dict[uuid.UUID, uuid.UUID]:
    if not look_ids:
        return {}
    # Rejected (moderator Discard) stays in DB for the owner’s private look, but
    # must not appear as “On Runway” / Social.
    rows = db.execute(
        select(GalleryItem.look_id, GalleryItem.id).where(
            GalleryItem.look_id.in_(look_ids),
            GalleryItem.moderation_status == "ok",
            GalleryItem.visibility == "public",
        )
    ).all()
    out: dict[uuid.UUID, uuid.UUID] = {}
    for look_id, item_id in rows:
        if look_id is not None:
            out[look_id] = item_id
    return out


def map_look_engagement(
    db: Session, look_ids: list[uuid.UUID]
) -> dict[uuid.UUID, dict[str, uuid.UUID | int | float | None]]:
    """Public moderated gallery stats keyed by look id. Counts are stored values only."""
    if not look_ids:
        return {}
    items = list(
        db.scalars(
            select(GalleryItem).where(
                GalleryItem.look_id.in_(look_ids),
                GalleryItem.moderation_status == "ok",
                GalleryItem.visibility == "public",
            )
        ).all()
    )
    comment_counts: dict[uuid.UUID, int] = {}
    ids = [item.id for item in items]
    if ids:
        for gallery_item_id, count in db.execute(
            select(GalleryComment.gallery_item_id, func.count())
            .where(
                GalleryComment.gallery_item_id.in_(ids),
                GalleryComment.moderation_status == "ok",
            )
            .group_by(GalleryComment.gallery_item_id)
        ):
            comment_counts[gallery_item_id] = int(count)
    out: dict[uuid.UUID, dict[str, uuid.UUID | int | float | None]] = {}
    for item in items:
        if item.look_id is None:
            continue
        average = float(item.rating_average) if item.rating_average is not None else None
        out[item.look_id] = {
            "runway_item_id": item.id,
            "likes_count": max(0, int(item.likes_count or 0)),
            "rating_average": average,
            "rating_count": max(0, int(item.rating_count or 0)),
            "comments_count": comment_counts.get(item.id, 0),
        }
    return out


def resolve_gallery_image_file(db: Session, gallery_item_id: uuid.UUID) -> Path:
    from app.services.looks_service import pick_look_image_job_for_owner

    item = get_gallery_item(db, gallery_item_id)
    if item.look_id is None:
        raise NotFoundError("Gallery image not available")
    owner = db.get(User, item.user_id)
    if owner is None:
        raise NotFoundError("Gallery image not available")
    job = pick_look_image_job_for_owner(db, owner, item.look_id)
    if job is None:
        raise NotFoundError("Gallery image not available")
    return ai_service.resolve_completed_job_image_path(job)


GALLERY_THUMB_MAX_WIDTH = 360


def ensure_gallery_thumb(source: Path) -> Path:
    """Return a cached JPEG sized for Home cards. Same eligibility as the source image."""
    from PIL import Image

    thumb = source.with_name(f"{source.stem}.gallery-thumb-{GALLERY_THUMB_MAX_WIDTH}.jpg")
    try:
        if (
            thumb.is_file()
            and thumb.stat().st_size > 0
            and thumb.stat().st_mtime >= source.stat().st_mtime
        ):
            return thumb
    except OSError:
        pass

    # Unique temp name so concurrent Home card requests cannot clobber each other.
    tmp = thumb.with_name(f".{thumb.name}.{uuid.uuid4().hex}.tmp")
    try:
        with Image.open(source) as opened:
            image = opened.convert("RGB")
            image.thumbnail(
                (GALLERY_THUMB_MAX_WIDTH, GALLERY_THUMB_MAX_WIDTH * 2),
                Image.Resampling.LANCZOS,
            )
            image.save(tmp, format="JPEG", quality=78, optimize=True)
        tmp.replace(thumb)
    except OSError as exc:
        raise NotFoundError("Gallery image not available") from exc
    finally:
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
    try:
        if thumb.is_file() and thumb.stat().st_size > 0:
            return thumb
    except OSError as exc:
        raise NotFoundError("Gallery image not available") from exc
    raise NotFoundError("Gallery image not available")


def _not_deleted_look_clause():
    """Keep non-look gallery rows; drop publishes whose Magic look was deleted."""
    from app.models.magic_look_meta import MagicLookMeta

    deleted_look_ids = select(MagicLookMeta.id).where(MagicLookMeta.is_deleted.is_(True))
    return or_(GalleryItem.look_id.is_(None), GalleryItem.look_id.notin_(deleted_look_ids))


def _reported_by_viewer_subq(viewer_id: uuid.UUID):
    """Gallery item ids this viewer already reported — hide from their feeds forever."""
    from app.models.content_report import ContentReport

    return select(ContentReport.gallery_item_id).where(ContentReport.reporter_id == viewer_id)


def _viewer_reported_gallery_ids(db: Session, viewer_id: uuid.UUID) -> set[uuid.UUID]:
    from app.models.content_report import ContentReport

    rows = db.scalars(
        select(ContentReport.gallery_item_id).where(ContentReport.reporter_id == viewer_id)
    ).all()
    return set(rows)


def _public_gallery_base() -> Select:
    return select(GalleryItem).where(
        GalleryItem.visibility == "public",
        GalleryItem.moderation_status == "ok",
        _not_deleted_look_clause(),
    )


def list_public_gallery(
    db: Session,
    *,
    limit: int = 50,
    offset: int = 0,
    sort: GallerySort = "newest",
    viewer: User | None = None,
) -> list[GalleryItem]:
    q = _public_gallery_base()
    if viewer is not None:
        q = q.where(GalleryItem.id.notin_(_reported_by_viewer_subq(viewer.id)))
    if sort == "top_rated":
        q = q.order_by(GalleryItem.rating_average.desc().nulls_last(), GalleryItem.created_at.desc())
    elif sort == "trending":
        q = q.order_by(
            GalleryItem.likes_count.desc(),
            GalleryItem.rating_average.desc().nulls_last(),
            GalleryItem.created_at.desc(),
        )
    else:
        q = q.order_by(GalleryItem.created_at.desc())
    q = q.limit(limit).offset(offset)
    return list(db.scalars(q).all())


def list_following_feed(
    db: Session, *, viewer: User, limit: int = 50, offset: int = 0
) -> list[GalleryItem]:
    """Following: one best look per followed designer (likes → rating → recency).

    Same light board shape as Friends circle — pagination is over designers,
    not every published look from people you follow.
    """
    followed_ids = list(
        db.scalars(
            select(UserFollow.following_id).where(UserFollow.follower_id == viewer.id)
        ).all()
    )
    if not followed_ids:
        return []
    candidate_cap = max(200, min(2000, len(followed_ids) * 40))
    q = (
        _public_gallery_base()
        .where(
            GalleryItem.user_id.in_(followed_ids),
            GalleryItem.id.notin_(_reported_by_viewer_subq(viewer.id)),
        )
        .order_by(
            GalleryItem.likes_count.desc(),
            GalleryItem.rating_average.desc().nulls_last(),
            GalleryItem.rating_count.desc(),
            GalleryItem.created_at.desc(),
        )
        .limit(candidate_cap)
    )
    best = pick_first_look_per_user(list(db.scalars(q).all()))
    start = max(0, int(offset or 0))
    end = start + max(1, int(limit or 50))
    return best[start:end]


def _accepted_friend_ids(db: Session, viewer_id: uuid.UUID) -> list[uuid.UUID]:
    rows = db.scalars(
        select(UserFriendship).where(
            UserFriendship.status == FRIENDSHIP_ACCEPTED,
            or_(
                UserFriendship.user_low_id == viewer_id,
                UserFriendship.user_high_id == viewer_id,
            ),
        )
    ).all()
    out: list[uuid.UUID] = []
    for row in rows:
        other = row.user_high_id if row.user_low_id == viewer_id else row.user_low_id
        out.append(other)
    return out


def pick_first_look_per_user(rows: list[GalleryItem]) -> list[GalleryItem]:
    """Keep the first look seen for each designer (caller must quality-sort first)."""
    seen: set[uuid.UUID] = set()
    best: list[GalleryItem] = []
    for row in rows:
        if row.user_id in seen:
            continue
        seen.add(row.user_id)
        best.append(row)
    return best


def list_circle_feed(
    db: Session, *, viewer: User, limit: int = 50, offset: int = 0
) -> list[GalleryItem]:
    """Friends circle: one best look per accepted friend (never the viewer).

    Ranking matches Worldwide (likes → rating → recency). Pagination is over
    designers, not every published look — keeps the board light.
    """
    friend_ids = _accepted_friend_ids(db, viewer.id)
    if not friend_ids:
        return []
    # Bound candidates so a prolific friend cannot explode memory; quality sort
    # first means the first row per user_id is their best look.
    candidate_cap = max(200, min(2000, len(friend_ids) * 40))
    q = (
        _public_gallery_base()
        .where(
            GalleryItem.user_id.in_(friend_ids),
            GalleryItem.id.notin_(_reported_by_viewer_subq(viewer.id)),
        )
        .order_by(
            GalleryItem.likes_count.desc(),
            GalleryItem.rating_average.desc().nulls_last(),
            GalleryItem.rating_count.desc(),
            GalleryItem.created_at.desc(),
        )
        .limit(candidate_cap)
    )
    best = pick_first_look_per_user(list(db.scalars(q).all()))
    start = max(0, int(offset or 0))
    end = start + max(1, int(limit or 50))
    return best[start:end]


def list_top_worldwide(
    db: Session, *, limit: int = 10, viewer: User | None = None
) -> list[GalleryItem]:
    """Worldwide rankings board (likes, then rating). Caps at Top 50."""
    cap = max(1, min(int(limit or 10), 50))
    q = _public_gallery_base()
    if viewer is not None:
        q = q.where(GalleryItem.id.notin_(_reported_by_viewer_subq(viewer.id)))
    q = q.order_by(
        GalleryItem.likes_count.desc(),
        GalleryItem.rating_average.desc().nulls_last(),
        GalleryItem.rating_count.desc(),
        GalleryItem.created_at.desc(),
    ).limit(cap)
    return list(db.scalars(q).all())


def _discover_eligible_filter():
    """All public, moderated-ok publishes — no hard age cut (endless Discover)."""
    return (
        GalleryItem.visibility == "public",
        GalleryItem.moderation_status == "ok",
        _not_deleted_look_clause(),
    )


def _discover_projection():
    return (
        GalleryItem.id,
        GalleryItem.user_id,
        GalleryItem.likes_count,
        GalleryItem.rating_count,
        GalleryItem.unique_impressions_count,
        GalleryItem.created_at,
    )


def fetch_discover_candidate_rows(
    db: Session,
    *,
    cutoff: datetime | None = None,
    now: datetime,
    hard_cap: int = ELIGIBLE_HARD_CAP,
):
    """Bounded candidate set over all public publishes.

    Under the cap: load every eligible row. Over the cap: take a fair per-day
    quota across the recent stratify window (cold-start first), then backfill
    older under-seen looks so the endless feed is not newest-only.
    """
    filters = _discover_eligible_filter()
    total = int(
        db.scalar(select(func.count()).select_from(GalleryItem).where(*filters)) or 0
    )
    if total <= hard_cap:
        return list(
            db.execute(
                select(*_discover_projection())
                .where(*filters)
                .order_by(GalleryItem.created_at.desc())
            ).all()
        )

    window_start = cutoff if cutoff is not None else (now - DISCOVER_WINDOW)
    # Stratify across UTC day buckets inside the recent window.
    bucket_count = max(1, int(DISCOVER_WINDOW.total_seconds() // 86400) or 7)
    per_bucket = max(1, hard_cap // (bucket_count + 1))
    out: list = []
    seen: set[uuid.UUID] = set()
    for i in range(bucket_count):
        start = window_start + timedelta(days=i)
        end = min(start + timedelta(days=1), now + timedelta(seconds=1))
        bucket_rows = db.execute(
            select(*_discover_projection())
            .where(
                *filters,
                GalleryItem.created_at >= start,
                GalleryItem.created_at < end,
            )
            .order_by(
                GalleryItem.unique_impressions_count.asc(),
                (GalleryItem.likes_count + GalleryItem.rating_count).desc(),
                GalleryItem.created_at.desc(),
            )
            .limit(per_bucket)
        ).all()
        for row in bucket_rows:
            if row.id in seen:
                continue
            seen.add(row.id)
            out.append(row)

    # Backfill older-than-window cold starts so legacy publishes stay discoverable.
    remaining = hard_cap - len(out)
    if remaining > 0:
        older_rows = db.execute(
            select(*_discover_projection())
            .where(*filters, GalleryItem.created_at < window_start)
            .order_by(
                GalleryItem.unique_impressions_count.asc(),
                (GalleryItem.likes_count + GalleryItem.rating_count).desc(),
                GalleryItem.created_at.desc(),
            )
            .limit(remaining)
        ).all()
        for row in older_rows:
            if row.id in seen:
                continue
            seen.add(row.id)
            out.append(row)
    return out


def _viewer_seen_gallery_ids(
    db: Session, viewer_id: uuid.UUID, candidate_ids: list[uuid.UUID]
) -> set[uuid.UUID]:
    """Impression rows for this viewer among the current Discover candidate set."""
    if not candidate_ids:
        return set()
    rows = db.scalars(
        select(GalleryImpression.gallery_item_id).where(
            GalleryImpression.viewer_user_id == viewer_id,
            GalleryImpression.gallery_item_id.in_(candidate_ids),
        )
    ).all()
    return set(rows)


def list_discover_feed(
    db: Session,
    *,
    limit: int = 48,
    offset: int = 0,
    exclude_ids: list[uuid.UUID] | None = None,
    now: datetime | None = None,
    viewer: User | None = None,
) -> list[GalleryItem]:
    """Fair Discovery: all public publishes, per-page creator diversity, optional exclude.

    When ``viewer`` is signed in, already-impressed looks are demoted and a
    viewer+time explore salt rotates near-tied scores so the feed feels alive.
    """
    now_utc = now or datetime.now(timezone.utc)
    # Small first-page requests (FashionRise bootstrap) do not need the full
    # eligible ranking set — that path can scan thousands of rows and delay
    # first paint. Load-more with exclude= still uses the full hard cap.
    bootstrap = (
        not exclude_ids
        and offset == 0
        and limit <= 6
    )
    hard_cap = 200 if bootstrap else ELIGIBLE_HARD_CAP
    rank_rows = fetch_discover_candidate_rows(db, now=now_utc, hard_cap=hard_cap)
    reported_ids: set[uuid.UUID] = set()
    viewer_id = viewer.id if viewer is not None else None
    if viewer_id is not None:
        reported_ids = _viewer_reported_gallery_ids(db, viewer_id)
    candidates = [
        DiscoverCandidate(
            id=row.id,
            user_id=row.user_id,
            likes_count=int(row.likes_count or 0),
            rating_count=int(row.rating_count or 0),
            unique_impressions_count=int(row.unique_impressions_count or 0),
            created_at=row.created_at,
        )
        for row in rank_rows
        if row.id not in reported_ids
    ]
    seen_ids: set[uuid.UUID] = set()
    if viewer_id is not None:
        seen_ids = _viewer_seen_gallery_ids(db, viewer_id, [c.id for c in candidates])
    scored = rank_discover_candidates(
        candidates,
        now=now_utc,
        viewer_id=viewer_id,
        seen_ids=seen_ids,
    )
    skip = list(exclude_ids or [])
    # One API response = one diversified page (≤2 looks/creator). Load-more uses exclude=.
    # Legacy offset paging skips prior full pages so caps reset per page, not mid-response.
    if offset > 0 and not skip:
        seen: list[uuid.UUID] = []
        consumed = 0
        guard = 0
        while consumed < offset and guard < offset + 5:
            guard += 1
            chunk = diversify_select_page(scored, limit=limit, exclude_ids=seen)
            if not chunk:
                return []
            take = min(len(chunk), offset - consumed)
            seen.extend(c.id for c in chunk[:take])
            consumed += take
            if take < len(chunk):
                break
        skip = seen
    page = diversify_select_page(scored, limit=limit, exclude_ids=skip)
    if not page:
        return []
    page_ids = [c.id for c in page]
    items = list(db.scalars(select(GalleryItem).where(GalleryItem.id.in_(page_ids))).all())
    by_id = {item.id: item for item in items}
    return [by_id[item_id] for item_id in page_ids if item_id in by_id]


def record_gallery_impressions(
    db: Session,
    viewer: User,
    gallery_item_ids: list[uuid.UUID],
) -> int:
    """Record unique Discover impressions. Concurrent-safe; skips self/duplicates."""
    from sqlalchemy.exc import IntegrityError

    if not gallery_item_ids:
        return 0
    # Preserve order, de-dupe request payload.
    seen: set[uuid.UUID] = set()
    ordered: list[uuid.UUID] = []
    for item_id in gallery_item_ids[:100]:
        if item_id in seen:
            continue
        seen.add(item_id)
        ordered.append(item_id)

    items = list(
        db.scalars(
            select(GalleryItem).where(
                GalleryItem.id.in_(ordered),
                GalleryItem.visibility == "public",
                GalleryItem.moderation_status == "ok",
            )
        ).all()
    )
    by_id = {item.id: item for item in items}
    recorded = 0
    for item_id in ordered:
        item = by_id.get(item_id)
        if item is None or item.user_id == viewer.id:
            continue
        try:
            # Savepoint so a race on the unique constraint does not abort the whole batch.
            # Counters use SQL +1 so concurrent *different* viewers cannot lose updates.
            def _insert_and_bump() -> None:
                db.add(
                    GalleryImpression(
                        gallery_item_id=item.id,
                        viewer_user_id=viewer.id,
                    )
                )
                db.flush()
                db.execute(
                    update(GalleryItem)
                    .where(GalleryItem.id == item.id)
                    .values(
                        impressions_count=GalleryItem.impressions_count + 1,
                        unique_impressions_count=GalleryItem.unique_impressions_count + 1,
                    )
                )

            if hasattr(db, "begin_nested"):
                with db.begin_nested():
                    _insert_and_bump()
            else:
                _insert_and_bump()
            recorded += 1
        except IntegrityError:
            # Concurrent duplicate for the same viewer×item — treat as already recorded.
            continue
    db.commit()
    return recorded


def get_gallery_item(
    db: Session, item_id: uuid.UUID, *, viewer: User | None = None
) -> GalleryItem:
    """Public gallery item with the same exclusions as normal feeds.

    Hides deleted underlying Magic looks and items the viewer previously reported.
    """
    item = db.get(GalleryItem, item_id)
    if not item:
        raise NotFoundError("Gallery item not found")
    if item.visibility != "public" or item.moderation_status != "ok":
        raise NotFoundError("Gallery item not found")
    # Match feed: orphan / deleted-look publishes are not navigable.
    if item.look_id is not None:
        from app.models.magic_look_meta import MagicLookMeta

        meta = db.get(MagicLookMeta, item.look_id)
        if meta is not None and bool(getattr(meta, "is_deleted", False)):
            raise NotFoundError("Gallery item not found")
    if viewer is not None and item.id in _viewer_reported_gallery_ids(db, viewer.id):
        raise NotFoundError("Gallery item not found")
    return item


def user_has_liked(db: Session, user_id: uuid.UUID, gallery_item_id: uuid.UUID) -> bool:
    q = select(func.count()).select_from(GalleryLike).where(
        GalleryLike.user_id == user_id,
        GalleryLike.gallery_item_id == gallery_item_id,
    )
    return int(db.scalar(q) or 0) > 0


def list_user_gallery(
    db: Session, user_id: uuid.UUID, *, viewer: User | None = None
) -> list[GalleryItem]:
    q = select(GalleryItem).where(
        GalleryItem.user_id == user_id,
        GalleryItem.visibility == "public",
        GalleryItem.moderation_status == "ok",
        _not_deleted_look_clause(),
    )
    if viewer is not None:
        q = q.where(GalleryItem.id.notin_(_reported_by_viewer_subq(viewer.id)))
    q = q.order_by(GalleryItem.created_at.desc())
    return list(db.scalars(q).all())


def add_gallery_like(db: Session, user: User, gallery_item_id: uuid.UUID) -> None:
    item = get_gallery_item(db, gallery_item_id)
    if item.user_id == user.id:
        raise ForbiddenError("You can’t like your own Runway look")
    existing = db.scalar(
        select(GalleryLike).where(
            GalleryLike.user_id == user.id,
            GalleryLike.gallery_item_id == item.id,
        )
    )
    if existing:
        raise ConflictError("Already liked")
    db.add(GalleryLike(user_id=user.id, gallery_item_id=item.id))
    item.likes_count += 1
    from app.services.competition_groups import enroll_on_activity

    enroll_on_activity(db, user.id)
    db.commit()
    from app.services import push_service as push_service

    push_service.notify_runway_like(
        db,
        owner_id=item.user_id,
        actor=user,
        look_title=item.title,
        gallery_item_id=item.id,
    )


def remove_gallery_like(db: Session, user: User, gallery_item_id: uuid.UUID) -> None:
    item = get_gallery_item(db, gallery_item_id)
    if item.user_id == user.id:
        raise ForbiddenError("You can’t unlike your own Runway look")
    like = db.scalar(
        select(GalleryLike).where(
            GalleryLike.user_id == user.id,
            GalleryLike.gallery_item_id == item.id,
        )
    )
    if not like:
        raise NotFoundError("Like not found")
    db.delete(like)
    item.likes_count = max(0, item.likes_count - 1)
    db.commit()


def to_comment_read(
    row: GalleryComment, *, liked_by_me: bool | None = None
) -> GalleryCommentRead:
    username = None
    if getattr(row, "user", None) is not None:
        username = row.user.username
    return GalleryCommentRead.model_validate(row).model_copy(
        update={"username": username, "liked_by_me": liked_by_me}
    )


def to_comment_reads_for_viewer(
    db: Session, rows: list[GalleryComment], viewer: User | None
) -> list[GalleryCommentRead]:
    if not rows:
        return []
    liked_ids: set[uuid.UUID] = set()
    if viewer is not None:
        ids = [row.id for row in rows]
        liked_ids = set(
            db.scalars(
                select(GalleryCommentLike.comment_id).where(
                    GalleryCommentLike.user_id == viewer.id,
                    GalleryCommentLike.comment_id.in_(ids),
                )
            ).all()
        )
    return [
        to_comment_read(
            row,
            liked_by_me=(row.id in liked_ids) if viewer is not None else None,
        )
        for row in rows
    ]


def list_gallery_comments(db: Session, gallery_item_id: uuid.UUID) -> list[GalleryComment]:
    get_gallery_item(db, gallery_item_id)
    q = (
        select(GalleryComment)
        .options(joinedload(GalleryComment.user))
        .where(
            GalleryComment.gallery_item_id == gallery_item_id,
            GalleryComment.moderation_status == "ok",
        )
        .order_by(GalleryComment.created_at.asc())
    )
    return list(db.scalars(q).unique().all())


def get_gallery_comment(db: Session, comment_id: uuid.UUID) -> GalleryComment:
    row = db.scalar(
        select(GalleryComment)
        .options(joinedload(GalleryComment.user))
        .where(GalleryComment.id == comment_id)
    )
    if row is None or row.moderation_status != "ok":
        raise NotFoundError("Comment not found")
    # Parent look must still be public.
    get_gallery_item(db, row.gallery_item_id)
    return row


def add_gallery_comment(
    db: Session, user: User, gallery_item_id: uuid.UUID, data: GalleryCommentCreate
) -> GalleryComment:
    item = get_gallery_item(db, gallery_item_id)
    body = " ".join((data.body or "").split()).strip()
    if not body:
        raise ValidationAppError("Comment cannot be empty")
    if len(body) > 4000:
        raise ValidationAppError("Comment is too long")
    row = GalleryComment(gallery_item_id=item.id, user_id=user.id, body=body, likes_count=0)
    db.add(row)
    from app.services.competition_groups import enroll_on_activity

    enroll_on_activity(db, user.id)
    db.commit()
    db.refresh(row)
    from app.services import push_service as push_service

    push_service.notify_runway_comment(
        db,
        owner_id=item.user_id,
        actor=user,
        look_title=item.title,
        snippet=body,
        gallery_item_id=item.id,
        comment_id=row.id,
    )
    # Reload with author for Runway username chip.
    loaded = db.scalar(
        select(GalleryComment)
        .options(joinedload(GalleryComment.user))
        .where(GalleryComment.id == row.id)
    )
    return loaded or row


def add_comment_like(db: Session, user: User, comment_id: uuid.UUID) -> GalleryComment:
    row = get_gallery_comment(db, comment_id)
    existing = db.scalar(
        select(GalleryCommentLike).where(
            GalleryCommentLike.user_id == user.id,
            GalleryCommentLike.comment_id == row.id,
        )
    )
    if existing:
        raise ConflictError("Already liked")
    db.add(GalleryCommentLike(user_id=user.id, comment_id=row.id))
    row.likes_count += 1
    db.commit()
    db.refresh(row)
    from app.services import push_service as push_service

    push_service.notify_comment_like(
        db,
        author_id=row.user_id,
        actor=user,
        snippet=row.body,
        gallery_item_id=row.gallery_item_id,
        comment_id=row.id,
    )
    return get_gallery_comment(db, row.id)


def remove_comment_like(db: Session, user: User, comment_id: uuid.UUID) -> GalleryComment:
    row = get_gallery_comment(db, comment_id)
    like = db.scalar(
        select(GalleryCommentLike).where(
            GalleryCommentLike.user_id == user.id,
            GalleryCommentLike.comment_id == row.id,
        )
    )
    if not like:
        raise NotFoundError("Like not found")
    db.delete(like)
    row.likes_count = max(0, row.likes_count - 1)
    db.commit()
    db.refresh(row)
    return get_gallery_comment(db, row.id)


_REPORT_REASON_LABELS = {
    "sexual_content": "Nudity or sexual content",
    "harassment": "Harassment, threats, or abusive language",
    "hate": "Hate or discrimination",
    "spam": "Spam or misleading",
    "impersonation": "Impersonation or fake identity",
    "other": "Something else",
}


def report_gallery_item(
    db: Session, user: User, gallery_item_id: uuid.UUID, data: ContentReportCreate
):
    """Record a Social look report and best-effort email the moderation inbox."""
    from app.models.content_report import ContentReport

    item = get_gallery_item(db, gallery_item_id)
    if item.user_id == user.id:
        raise ForbiddenError("You can’t report your own look")

    existing = db.scalar(
        select(ContentReport).where(
            ContentReport.reporter_id == user.id,
            ContentReport.gallery_item_id == item.id,
        )
    )
    if existing:
        raise ConflictError("You already reported this look")

    details = (data.details or "").strip() or None
    if details and len(details) > 2000:
        raise ValidationAppError("Details must be 2000 characters or fewer")

    row = ContentReport(
        reporter_id=user.id,
        gallery_item_id=item.id,
        reported_user_id=item.user_id,
        reason=data.reason,
        details=details,
        status="open",
    )
    db.add(row)
    db.commit()
    db.refresh(row)

    _notify_content_report(db, reporter=user, item=item, report=row)
    return row


def _notify_content_report(
    db: Session, *, reporter: User, item: GalleryItem, report
) -> None:
    """Best-effort moderation email — never fails the report submission."""
    import logging

    from app.core.config import get_settings
    from app.services import content_report_moderation as crm
    from app.services import email_delivery

    _log = logging.getLogger(__name__)
    settings = get_settings()
    to_email = (settings.content_report_notify_email or "").strip()
    if not to_email:
        _log.warning("content_report_skipped_notify reason=no_notify_email report_id=%s", report.id)
        return

    reported = db.get(User, item.user_id)
    reason_label = _REPORT_REASON_LABELS.get(report.reason, report.reason)
    view_url = crm.build_moderation_url(
        report_id=report.id, gallery_item_id=item.id, action="view"
    )
    keep_url = crm.build_moderation_url(
        report_id=report.id, gallery_item_id=item.id, action="keep"
    )
    discard_url = crm.build_moderation_url(
        report_id=report.id, gallery_item_id=item.id, action="discard"
    )
    subject = f"[FashionRise] Report: {reason_label}"
    body = "\n".join(
        [
            "A FashionRise Social look was reported.",
            "",
            f"Report id: {report.id}",
            f"Reason: {reason_label} ({report.reason})",
            f"Details: {report.details or '(none)'}",
            "",
            f"Look id: {item.id}",
            f"Look title: {item.title or '(untitled)'}",
            f"Look author: @{(reported.username if reported else '?')} ({item.user_id})",
            f"Reporter: @{reporter.username} ({reporter.id}) <{reporter.email}>",
            f"Submitted (UTC): {report.created_at}",
            "",
            "The look is only hidden from the reporter’s feed until you decide.",
            "Discard hides it from Social and blocks republish; the owner keeps it privately.",
            "",
            "View the look:",
            view_url,
            "",
            "Keep design (it's OK):",
            keep_url,
            "",
            "Discard design (real abuse — hide from Social, block republish, keep owner look):",
            discard_url,
            "",
            "Links expire in 14 days.",
        ]
    )
    try:
        email_delivery.send_email(
            to_email=to_email,
            subject=subject,
            body_text=body,
            meta={
                "kind": "content_report",
                "report_id": str(report.id),
                "gallery_item_id": str(item.id),
                "reason": report.reason,
            },
        )
    except Exception as exc:  # noqa: BLE001 — report already persisted
        _log.warning(
            "content_report_email_failed report_id=%s err=%s",
            report.id,
            type(exc).__name__,
        )
