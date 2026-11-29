"""Resolve a private polished Magic illustration for Try On Person.

Try On must not require FashionRise Social publication. Prefer an owned,
revision-matched ``sketch_polish`` look plate; never reuse a stale design
revision, another user's asset, or the opposite Studio side.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.models.ai_job import AIJob
from app.models.user import User
from app.services.ai_service import resolve_completed_job_image_path

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class MagicLookPlate:
    """Authoritative polished Magic illustration for a Try On Person edit."""

    job_id: uuid.UUID
    png: bytes
    studio_side: str
    design_id: uuid.UUID
    source_revision: int
    content_fingerprint: str
    magic_operation_id: str | None


def _as_uuid(raw: Any) -> uuid.UUID | None:
    if raw is None:
        return None
    if isinstance(raw, uuid.UUID):
        return raw
    text = str(raw).strip()
    if not text:
        return None
    try:
        return uuid.UUID(text)
    except ValueError:
        return None


def _studio_side(data: dict[str, Any]) -> str | None:
    raw = data.get("studio_side")
    if not isinstance(raw, str):
        return None
    side = raw.strip().lower()
    return side if side in {"front", "back"} else None


def _job_fingerprint(data: dict[str, Any]) -> str | None:
    raw = data.get("content_fingerprint")
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return None


def _job_revision(data: dict[str, Any]) -> int | None:
    raw = data.get("source_revision")
    if isinstance(raw, bool) or raw is None:
        return None
    try:
        return int(raw)
    except (TypeError, ValueError):
        return None


def _job_design_id(job: AIJob, data: dict[str, Any]) -> uuid.UUID | None:
    if job.design_id is not None:
        return job.design_id
    return _as_uuid(data.get("design_id"))


def find_valid_magic_look_plate(
    db: Session,
    user: User,
    *,
    design_id: uuid.UUID | None,
    source_revision: int | None,
    content_fingerprint: str | None,
    preferred_side: str | None = "front",
) -> MagicLookPlate | None:
    """Return the newest owned completed Magic look matching the design freeze.

    Strict authorization — all of the following are required (fail closed when
    any freeze field is missing or ambiguous):

    - Asset ownership (``user_id``)
    - ``job_type=sketch_polish`` + ``status=completed`` + readable image
    - Exact ``design_id``
    - Exact ``source_revision``
    - Exact ``content_fingerprint``
    - Exact requested Studio side (default ``front`` for current FE Try On freeze)
    - Never substitute the opposite view when the requested side is unavailable
    """
    fp_need = (content_fingerprint or "").strip() or None
    if design_id is None or source_revision is None or not fp_need:
        return None
    if not isinstance(source_revision, int):
        return None

    preferred = (preferred_side or "front").strip().lower()
    if preferred not in {"front", "back"}:
        preferred = "front"

    rows = (
        db.query(AIJob)
        .filter(
            AIJob.user_id == user.id,
            AIJob.job_type == "sketch_polish",
            AIJob.status == "completed",
        )
        .order_by(AIJob.updated_at.desc())
        .limit(80)
        .all()
    )

    for job in rows:
        data = job.input_data if isinstance(job.input_data, dict) else {}
        job_design = _job_design_id(job, data)
        if job_design != design_id:
            continue
        job_fp = _job_fingerprint(data)
        if not job_fp or job_fp != fp_need:
            continue
        job_rev = _job_revision(data)
        if job_rev is None or job_rev != source_revision:
            continue
        side = _studio_side(data)
        # Exact side only — no opposite-view substitution, no ambiguous null side.
        if side != preferred:
            continue
        try:
            path = resolve_completed_job_image_path(job)
            png = path.read_bytes()
        except Exception:  # noqa: BLE001
            logger.info(
                "Magic look plate image missing job_id=%s user_id=%s",
                job.id,
                user.id,
            )
            continue
        if not png:
            continue
        op = data.get("magic_operation_id")
        op_str = op.strip() if isinstance(op, str) else None
        return MagicLookPlate(
            job_id=job.id,
            png=png,
            studio_side=side,
            design_id=job_design,
            source_revision=job_rev,
            content_fingerprint=job_fp,
            magic_operation_id=op_str,
        )
    return None
