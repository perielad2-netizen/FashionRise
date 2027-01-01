"""Compact Admin engagement analytics from existing records only.

Counts are aggregates. Responses never include look images, titles,
emails, or other private design content.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.ai_job import AIJob
from app.models.gallery_comment import GalleryComment
from app.models.gallery_item import GalleryItem
from app.models.gallery_like import GalleryLike
from app.models.rating import Rating
from app.services.admin_analytics import (
    _apply_audience_fk,
    _in_range,
    parse_audience,
    resolve_range,
)

_MAGIC_JOB = "sketch_polish"
_JOB_SUCCESS = "completed"

NOTES = [
    "Counts use existing Magic jobs, published looks, likes, ratings, and comments. No images or private designs are returned.",
    "Generated looks count completed Magic jobs. Front and back of the same Magic look count once. Try On and sketch clean are excluded.",
    "Published looks are currently public, moderated look posts first published in the window. An unpublished look is not counted.",
    "Publishing conversion is looks generated in the window that are currently public, divided by looks generated in the window.",
    "A like that was later removed is not counted. A rating changed later is counted in the window of the latest rating update.",
    "Returning active users are people with a recorded Magic, publish, like, rating, or comment in the window who also have an earlier recorded action of those kinds.",
    "True returning login activity cannot be measured accurately. There is no last-seen or session activity store.",
]


def _look_id(job: AIJob) -> uuid.UUID:
    data = job.input_data if isinstance(job.input_data, dict) else {}
    raw = data.get("magic_operation_id")
    if isinstance(raw, str):
        try:
            return uuid.UUID(raw)
        except ValueError:
            pass
    return job.id


def _window(db: Session, *, audience: str, start: datetime | None, end: datetime) -> dict[str, Any]:
    jobs_stmt = select(AIJob).where(
        AIJob.job_type == _MAGIC_JOB,
        AIJob.status == _JOB_SUCCESS,
        _in_range(AIJob.updated_at, start, end),
    )
    jobs_stmt = _apply_audience_fk(jobs_stmt, AIJob.user_id, audience)
    jobs = list(db.scalars(jobs_stmt).all())
    magic_users = {job.user_id for job in jobs}
    generated_ids = {_look_id(job) for job in jobs}

    published_stmt = select(GalleryItem.look_id).where(
        GalleryItem.look_id.is_not(None),
        GalleryItem.visibility == "public",
        GalleryItem.moderation_status == "ok",
        _in_range(GalleryItem.created_at, start, end),
    )
    published_stmt = _apply_audience_fk(published_stmt, GalleryItem.user_id, audience)
    published_looks = len({look_id for look_id in db.scalars(published_stmt).all() if look_id})

    published_now: set[uuid.UUID] = set()
    if generated_ids:
        now_stmt = select(GalleryItem.look_id).where(
            GalleryItem.look_id.in_(generated_ids),
            GalleryItem.visibility == "public",
            GalleryItem.moderation_status == "ok",
        )
        published_now = {look_id for look_id in db.scalars(now_stmt).all() if look_id}

    generated = len(generated_ids)
    conversion = round((len(published_now) / generated) * 100, 1) if generated else None

    like_users = _distinct_users(db, GalleryLike.user_id, GalleryLike.created_at, audience, start, end)
    rating_users = _distinct_users(db, Rating.user_id, Rating.updated_at, audience, start, end)
    comment_users = _distinct_users(
        db, GalleryComment.user_id, GalleryComment.created_at, audience, start, end
    )

    active_now = _active_users(db, audience=audience, start=start, end=end)
    active_before = _active_users(db, audience=audience, start=None, end=start) if start else set()
    returning = len(active_now & active_before) if start else None

    return {
        "magic_users": len(magic_users),
        "generated_looks": generated,
        "published_looks": published_looks,
        "publishing_conversion_pct": conversion,
        "like_users": like_users,
        "rating_users": rating_users,
        "comment_users": comment_users,
        "returning_active_users": returning,
    }


def _distinct_users(db, user_col, time_col, audience: str, start, end) -> int:
    stmt = select(user_col).where(_in_range(time_col, start, end)).distinct()
    stmt = _apply_audience_fk(stmt, user_col, audience)
    return len(list(db.scalars(stmt).all()))


def _active_users(
    db: Session, *, audience: str, start: datetime | None, end: datetime | None
) -> set[uuid.UUID]:
    if end is None:
        return set()
    users: set[uuid.UUID] = set()

    job_stmt = select(AIJob.user_id).where(
        AIJob.job_type == _MAGIC_JOB,
        AIJob.status == _JOB_SUCCESS,
        _in_range(AIJob.updated_at, start, end),
    )
    job_stmt = _apply_audience_fk(job_stmt, AIJob.user_id, audience)
    users.update(db.scalars(job_stmt).all())

    pub_stmt = select(GalleryItem.user_id).where(
        GalleryItem.look_id.is_not(None),
        _in_range(GalleryItem.created_at, start, end),
    )
    pub_stmt = _apply_audience_fk(pub_stmt, GalleryItem.user_id, audience)
    users.update(db.scalars(pub_stmt).all())

    for user_col, time_col in (
        (GalleryLike.user_id, GalleryLike.created_at),
        (Rating.user_id, Rating.updated_at),
        (GalleryComment.user_id, GalleryComment.created_at),
    ):
        stmt = select(user_col).where(_in_range(time_col, start, end))
        stmt = _apply_audience_fk(stmt, user_col, audience)
        users.update(db.scalars(stmt).all())
    return users


def engagement_summary(db: Session, *, audience: str = "customers") -> dict[str, Any]:
    audience = parse_audience(audience)
    windows: dict[str, Any] = {}
    for key in ("last_7d", "last_30d"):
        start, end, _label = resolve_range(key)
        windows[key] = _window(db, audience=audience, start=start, end=end)
    return {
        "audience": audience,
        "windows": windows,
        "notes": NOTES,
        "unavailable": ["returning_login_activity"],
    }
