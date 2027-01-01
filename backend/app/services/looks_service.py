"""My Looks: aggregate completed sketch_polish jobs into owner-scoped gallery looks."""

from __future__ import annotations

import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError, ValidationAppError
from app.models.ai_job import AIJob
from app.models.magic_look_meta import MagicLookMeta
from app.models.user import User
from app.schemas.look import LookListResponse, LookRead, LookSideRef, LookUpdate
from app.services.ai_service import extract_result_image_url
from app.storage.local import LocalStorageBackend


def _meta_deleted(meta: MagicLookMeta | None) -> bool:
    return bool(meta is not None and meta.is_deleted)

LookFilter = Literal["all", "favorites", "archived"]

_TITLE_MAX = 120


@dataclass
class _SideCandidate:
    job: AIJob
    studio_side: str | None
    has_image: bool
    summary: str | None


@dataclass
class _LookBucket:
    look_id: uuid.UUID
    magic_operation_id: uuid.UUID | None
    jobs: list[AIJob] = field(default_factory=list)


def _parse_uuid(raw: Any) -> uuid.UUID | None:
    if not isinstance(raw, str):
        return None
    text = raw.strip()
    if not text:
        return None
    try:
        return uuid.UUID(text)
    except ValueError:
        return None


def _look_id_for_job(job: AIJob) -> tuple[uuid.UUID, uuid.UUID | None]:
    data = job.input_data if isinstance(job.input_data, dict) else {}
    op = _parse_uuid(data.get("magic_operation_id"))
    if op is not None:
        return op, op
    return job.id, None


def _studio_side(job: AIJob) -> str | None:
    data = job.input_data if isinstance(job.input_data, dict) else {}
    raw = data.get("studio_side")
    if not isinstance(raw, str):
        return None
    side = raw.strip().lower()
    return side if side in ("front", "back") else None


def _job_summary(job: AIJob) -> str | None:
    result = job.result_data if isinstance(job.result_data, dict) else {}
    summary = result.get("summary")
    if isinstance(summary, str) and summary.strip():
        return summary.strip()[:500]
    return None


def _structural_fidelity_rejected(job: AIJob) -> bool:
    """#171 — verified structure failures must not appear as accepted My Looks."""
    result = job.result_data if isinstance(job.result_data, dict) else {}
    if result.get("fidelity_ok") is False:
        return True
    review = result.get("structure_review")
    return isinstance(review, dict) and str(review.get("state") or "") == "failed"


def _experiment_lane_excluded(job: AIJob) -> bool:
    """#173/#179 — owner experiment / private Max stay out of My Looks.

    #178 smart public Max stamps ``looks_eligible=True`` / ``experiment=False`` /
    ``archive_status=accepted``. Those must enter the gallery. Do **not** blanket-ban
    every ``fashn_tryon_max`` provider — that hid successful smart fallback Saves.
    Fail closed for Max-family results that lack an explicit public/smart stamp.
    """
    result = job.result_data if isinstance(getattr(job, "result_data", None), dict) else {}
    inp = job.input_data if isinstance(getattr(job, "input_data", None), dict) else {}
    if result.get("experiment") is True or inp.get("experiment") is True:
        return True
    if result.get("looks_eligible") is False:
        return True
    archive = str(result.get("archive_status") or "").strip().lower()
    if archive in {"rejected", "private", "accepted_comparison"}:
        # Comparison archive / reject / private stay out of accepted gallery.
        return True
    # Explicit smart public delivery is gallery-eligible even when provider is Max.
    if result.get("smart_fallback") is True or inp.get("smart_fallback") is True:
        return False
    smart = result.get("smart_pipeline") or inp.get("smart_pipeline")
    if isinstance(smart, dict) and smart.get("lane") == "smart_public":
        return False
    provider = str(result.get("provider") or inp.get("provider") or "").strip().lower()
    if provider in {"fashn_tryon_max", "fashn_max", "tryon-max"}:
        # Require explicit non-experiment + eligible stamps (smart public path).
        if result.get("looks_eligible") is True and result.get("experiment") is False:
            return False
        if inp.get("looks_eligible") is True and inp.get("experiment") is False:
            return False
        return True
    return False


def _image_available(job: AIJob, storage: LocalStorageBackend) -> bool:
    if job.status != "completed":
        return False
    # Keep rejected try-ons privately reviewable via job image, but not gallery-accepted.
    if _structural_fidelity_rejected(job):
        return False
    if _experiment_lane_excluded(job):
        return False
    url = extract_result_image_url(job.result_data if isinstance(job.result_data, dict) else None)
    if not url:
        return False
    key = storage.key_from_public_url(url)
    if not key:
        return False
    return storage.resolve_existing_file(key=key) is not None


def _default_title(created_at: datetime) -> str:
    local = created_at.astimezone(UTC)
    return f"Look · {local.strftime('%b %d, %Y')}"


def _normalize_title(raw: str | None) -> str | None:
    if raw is None:
        return None
    title = " ".join(raw.split()).strip()
    if not title:
        raise ValidationAppError("Title cannot be empty")
    if len(title) > _TITLE_MAX:
        raise ValidationAppError(f"Title must be at most {_TITLE_MAX} characters")
    return title


def _pick_side(jobs: list[AIJob], side: str | None, storage: LocalStorageBackend) -> _SideCandidate | None:
    """Prefer latest completed job with an available image; never prefer failed over success."""
    matched: list[AIJob] = []
    for job in jobs:
        job_side = _studio_side(job)
        if side is None:
            if job_side in (None, "front"):
                matched.append(job)
        elif job_side == side:
            matched.append(job)
    if not matched:
        return None
    matched.sort(key=lambda j: j.created_at, reverse=True)
    # Prefer completed-with-image, then completed, then latest attempt (for status display).
    with_image = [j for j in matched if _image_available(j, storage)]
    if with_image:
        job = with_image[0]
        return _SideCandidate(job=job, studio_side=_studio_side(job) or side, has_image=True, summary=_job_summary(job))
    completed = [j for j in matched if j.status == "completed"]
    job = completed[0] if completed else matched[0]
    return _SideCandidate(
        job=job,
        studio_side=_studio_side(job) or side,
        has_image=False,
        summary=_job_summary(job) if job.status == "completed" else None,
    )


def _side_ref(candidate: _SideCandidate | None) -> LookSideRef | None:
    if candidate is None:
        return None
    side = candidate.studio_side
    return LookSideRef(
        job_id=candidate.job.id,
        studio_side=side if side in ("front", "back") else None,
        has_image=candidate.has_image,
        summary=candidate.summary,
        created_at=candidate.job.created_at,
    )


def _to_look_read(
    bucket: _LookBucket,
    meta: MagicLookMeta | None,
    storage: LocalStorageBackend,
) -> LookRead | None:
    front = _pick_side(bucket.jobs, "front", storage)
    back = _pick_side(bucket.jobs, "back", storage)
    # Historical single jobs often omit studio_side — treat as front.
    if front is None and back is None:
        front = _pick_side(bucket.jobs, None, storage)
    # A look is gallery-eligible only when at least one finished image exists.
    if not ((front and front.has_image) or (back and back.has_image)):
        return None

    created_candidates = [c.job.created_at for c in (front, back) if c and c.has_image]
    created_at = min(created_candidates) if created_candidates else bucket.jobs[0].created_at
    updated_candidates = [c.job.updated_at for c in (front, back) if c]
    updated_at = max(updated_candidates) if updated_candidates else created_at
    if meta is not None:
        updated_at = max(updated_at, meta.updated_at)

    title = (meta.title if meta and meta.title else None) or _default_title(created_at)
    kind: Literal["single", "dual"] = "dual" if (front and front.has_image and back and back.has_image) else "single"
    # Partial dual (op id present, one side ready) still surfaces as dual when op exists.
    if bucket.magic_operation_id is not None and (front or back):
        has_front_side = any(_studio_side(j) == "front" for j in bucket.jobs)
        has_back_side = any(_studio_side(j) == "back" for j in bucket.jobs)
        if has_front_side and has_back_side and (
            (front and back) or (front and front.has_image) or (back and back.has_image)
        ):
            kind = "dual"

    design_id = None
    for job in sorted(bucket.jobs, key=lambda j: j.created_at, reverse=True):
        if job.design_id:
            design_id = job.design_id
            break

    front_ref = None
    if front and (front.has_image or (kind == "dual" and front.studio_side == "front")):
        front_ref = _side_ref(front)

    back_ref = None
    if back and (back.has_image or kind == "dual"):
        back_ref = _side_ref(back)

    return LookRead(
        id=bucket.look_id,
        title=title,
        is_favorite=bool(meta.is_favorite) if meta else False,
        is_archived=bool(meta.is_archived) if meta else False,
        kind=kind,
        created_at=created_at,
        updated_at=updated_at,
        front=front_ref,
        back=back_ref,
        design_id=design_id,
        magic_operation_id=bucket.magic_operation_id,
        runway_item_id=None,
    )


def pick_look_image_job_for_owner(db: Session, user: User, look_id: uuid.UUID) -> AIJob | None:
    """Return the preferred completed image job for a look owned by ``user``."""
    jobs = _load_polish_jobs(db, user)
    buckets = {b.look_id: b for b in _build_buckets(jobs)}
    bucket = buckets.get(look_id)
    if bucket is None:
        return None
    meta = db.get(MagicLookMeta, look_id)
    if _meta_deleted(meta):
        return None
    storage = LocalStorageBackend()
    read = _to_look_read(bucket, meta if meta and meta.user_id == user.id else None, storage)
    if read is None:
        return None
    preferred = read.front if read.front and read.front.has_image else read.back
    if preferred is None or not preferred.has_image:
        return None
    job = db.get(AIJob, preferred.job_id)
    if job is None or job.user_id != user.id or job.status != "completed":
        return None
    return job


def _attach_runway_ids(db: Session, looks: list[LookRead]) -> list[LookRead]:
    from app.services import gallery_service

    engagement = gallery_service.map_look_engagement(db, [look.id for look in looks])
    if not engagement:
        return looks
    attached: list[LookRead] = []
    for look in looks:
        stats = engagement.get(look.id)
        if stats is None:
            attached.append(look)
            continue
        attached.append(
            look.model_copy(
                update={
                    "runway_item_id": stats["runway_item_id"],
                    "likes_count": stats["likes_count"],
                    "rating_average": stats["rating_average"],
                    "rating_count": stats["rating_count"],
                    "comments_count": stats["comments_count"],
                }
            )
        )
    return attached


def _record_runway_share_consent(
    db: Session,
    user: User,
    *,
    runway_share_attested: bool,
    notice_version: str,
    notice_text_hash: str,
) -> None:
    """Persist explicit Runway share + display rights acknowledgment."""
    import hashlib

    from app.core.config import get_settings
    from app.models.user_consent_event import PURPOSE_RUNWAY_SHARE, UserConsentEvent

    settings = get_settings()
    if not runway_share_attested:
        raise ValidationAppError(
            "Confirm you have the rights to share this look and grant FashionRise "
            "permission to display it on the Runway."
        )
    expected_version = (settings.runway_share_consent_version or "").strip()
    notice = (settings.runway_share_notice_text or "").strip()
    if not expected_version or not notice:
        raise ValidationAppError("Runway share consent is not configured on this server yet.")
    if notice_version != expected_version:
        raise ValidationAppError(
            "Publish terms were updated. Refresh FashionRise (or install the latest app "
            "build) so the current Runway agreement loads, then try again."
        )
    expected_hash = hashlib.sha256(notice.encode("utf-8")).hexdigest()
    if notice_text_hash.lower() != expected_hash.lower():
        raise ValidationAppError(
            "Publish terms were updated. Refresh FashionRise (or install the latest app "
            "build) so the current Runway agreement loads, then try again."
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
    db.commit()


def publish_look_to_runway(
    db: Session,
    user: User,
    look_id: uuid.UUID,
    *,
    runway_share_attested: bool,
    notice_version: str,
    notice_text_hash: str,
) -> LookRead:
    from app.services import gallery_service

    look = get_look(db, user, look_id)
    if look.is_archived:
        raise ValidationAppError("Unarchive the look before publishing to Runway")
    _record_runway_share_consent(
        db,
        user,
        runway_share_attested=runway_share_attested,
        notice_version=notice_version,
        notice_text_hash=notice_text_hash,
    )
    gallery_service.publish_look(
        db,
        user,
        look_id=look.id,
        title=look.title,
        design_id=look.design_id,
    )
    return get_look(db, user, look_id)


def unpublish_look_from_runway(db: Session, user: User, look_id: uuid.UUID) -> LookRead:
    from app.services import gallery_service

    get_look(db, user, look_id)
    gallery_service.unpublish_look(db, user, look_id)
    return get_look(db, user, look_id)


def _load_polish_jobs(db: Session, user: User) -> list[AIJob]:
    return list(
        db.scalars(
            select(AIJob)
            .where(
                AIJob.user_id == user.id,
                AIJob.job_type.in_(("sketch_polish", "personal_try_on")),
            )
            .order_by(AIJob.created_at.desc())
        ).all()
    )


def _build_buckets(jobs: list[AIJob]) -> list[_LookBucket]:
    buckets: dict[uuid.UUID, _LookBucket] = {}
    order: list[uuid.UUID] = []
    for job in jobs:
        look_id, op_id = _look_id_for_job(job)
        bucket = buckets.get(look_id)
        if bucket is None:
            bucket = _LookBucket(look_id=look_id, magic_operation_id=op_id)
            buckets[look_id] = bucket
            order.append(look_id)
        bucket.jobs.append(job)
        if op_id is not None:
            bucket.magic_operation_id = op_id
    return [buckets[i] for i in order]


def list_looks(
    db: Session,
    user: User,
    *,
    filter_name: LookFilter = "all",
    q: str | None = None,
    limit: int = 24,
    offset: int = 0,
) -> LookListResponse:
    if limit < 1 or limit > 100:
        raise ValidationAppError("limit must be between 1 and 100")
    if offset < 0:
        raise ValidationAppError("offset must be >= 0")
    if filter_name not in ("all", "favorites", "archived"):
        raise ValidationAppError("filter must be all, favorites, or archived")

    jobs = _load_polish_jobs(db, user)
    buckets = _build_buckets(jobs)
    storage = LocalStorageBackend()
    meta_rows = {
        row.id: row
        for row in db.scalars(select(MagicLookMeta).where(MagicLookMeta.user_id == user.id)).all()
    }

    looks: list[LookRead] = []
    for bucket in buckets:
        meta = meta_rows.get(bucket.look_id)
        if _meta_deleted(meta):
            continue
        read = _to_look_read(bucket, meta, storage)
        if read is None:
            continue
        looks.append(read)

    query = (q or "").strip().lower()
    filtered: list[LookRead] = []
    looks = _attach_runway_ids(db, looks)
    for look in looks:
        if filter_name == "all" and look.is_archived:
            continue
        if filter_name == "favorites" and (not look.is_favorite or look.is_archived):
            continue
        if filter_name == "archived" and not look.is_archived:
            continue
        if query and query not in look.title.lower():
            continue
        filtered.append(look)

    filtered.sort(key=lambda item: item.created_at, reverse=True)
    total = len(filtered)
    page = filtered[offset : offset + limit]
    return LookListResponse(items=page, total=total, limit=limit, offset=offset)


def get_look(db: Session, user: User, look_id: uuid.UUID) -> LookRead:
    jobs = _load_polish_jobs(db, user)
    buckets = {b.look_id: b for b in _build_buckets(jobs)}
    bucket = buckets.get(look_id)
    if bucket is None:
        raise NotFoundError("Look not found")
    meta = db.get(MagicLookMeta, look_id)
    if meta is not None and meta.user_id != user.id:
        raise NotFoundError("Look not found")
    if _meta_deleted(meta):
        raise NotFoundError("Look not found")
    storage = LocalStorageBackend()
    read = _to_look_read(bucket, meta if meta and meta.user_id == user.id else None, storage)
    if read is None:
        raise NotFoundError("Look not found")
    return _attach_runway_ids(db, [read])[0]


def _ensure_meta(db: Session, user: User, look_id: uuid.UUID) -> MagicLookMeta:
    # Validate the look exists for this owner before writing metadata.
    get_look(db, user, look_id)
    row = db.get(MagicLookMeta, look_id)
    if row is None:
        row = MagicLookMeta(id=look_id, user_id=user.id)
        db.add(row)
        db.flush()
    elif row.user_id != user.id:
        raise NotFoundError("Look not found")
    if row.is_deleted:
        raise NotFoundError("Look not found")
    return row


def update_look(db: Session, user: User, look_id: uuid.UUID, data: LookUpdate) -> LookRead:
    if data.title is None and data.is_favorite is None and data.is_archived is None:
        raise ValidationAppError("No look fields to update")
    row = _ensure_meta(db, user, look_id)
    if data.title is not None:
        row.title = _normalize_title(data.title)
    if data.is_favorite is not None:
        row.is_favorite = bool(data.is_favorite)
    if data.is_archived is not None:
        row.is_archived = bool(data.is_archived)
    db.add(row)
    db.commit()
    return get_look(db, user, look_id)


def delete_look(db: Session, user: User, look_id: uuid.UUID) -> None:
    """Tombstone a look in magic_look_meta. Idempotent for the owner.

    Does not erase ai_jobs rows or generated image files. Deleted looks are
    excluded from list/get/patch; archive/restore cannot revive them.

    Also removes any FashionRise / Runway gallery publish for this look so the
    social feed does not keep a black empty reel after My Looks delete.
    """
    from app.models.gallery_item import GalleryItem

    meta = db.get(MagicLookMeta, look_id)
    if meta is not None and meta.user_id != user.id:
        raise NotFoundError("Look not found")
    if meta is not None and meta.is_deleted:
        # Still scrub any orphaned gallery row left from older deletes.
        orphan = db.scalar(
            select(GalleryItem).where(
                GalleryItem.look_id == look_id, GalleryItem.user_id == user.id
            )
        )
        if orphan is not None:
            db.delete(orphan)
            db.commit()
        return

    jobs = _load_polish_jobs(db, user)
    buckets = {b.look_id: b for b in _build_buckets(jobs)}
    bucket = buckets.get(look_id)
    if bucket is None:
        raise NotFoundError("Look not found")
    storage = LocalStorageBackend()
    read = _to_look_read(bucket, meta if meta and meta.user_id == user.id else None, storage)
    if read is None:
        raise NotFoundError("Look not found")

    if meta is None:
        meta = MagicLookMeta(id=look_id, user_id=user.id)
        db.add(meta)
        db.flush()
    meta.is_deleted = True
    meta.deleted_at = datetime.now(UTC)
    db.add(meta)

    published = db.scalar(
        select(GalleryItem).where(GalleryItem.look_id == look_id, GalleryItem.user_id == user.id)
    )
    if published is not None:
        db.delete(published)

    db.commit()
