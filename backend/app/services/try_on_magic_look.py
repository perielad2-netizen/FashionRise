"""Resolve a private polished Magic illustration for Try On Person.

Try On must not require FashionRise Social publication. Prefer an owned,
revision-matched ``sketch_polish`` look plate; never reuse a stale design
revision or another user's asset.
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
    studio_side: str | None
    design_id: uuid.UUID | None
    source_revision: int | None
    content_fingerprint: str | None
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

    Matching rules (all required when the Try On freeze provides them):
    - ``user_id`` ownership
    - ``job_type=sketch_polish`` + ``status=completed`` + image available
    - ``design_id`` when provided
    - ``source_revision`` when provided (stale revision → reject)
    - ``content_fingerprint`` when provided (mismatch → reject)
    Prefer ``preferred_side`` (default front), else any completed side.
    """
    if design_id is None and not (content_fingerprint or "").strip():
        return None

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
    preferred = (preferred_side or "front").strip().lower()
    if preferred not in {"front", "back"}:
        preferred = "front"

    candidates: list[tuple[int, AIJob, dict[str, Any]]] = []
    fp_need = (content_fingerprint or "").strip() or None
    rev_need = source_revision if isinstance(source_revision, int) else None

    for job in rows:
        data = job.input_data if isinstance(job.input_data, dict) else {}
        job_design = _job_design_id(job, data)
        if design_id is not None and job_design != design_id:
            continue
        job_fp = _job_fingerprint(data)
        if fp_need and job_fp and job_fp != fp_need:
            continue
        if fp_need and not job_fp:
            # Fail closed: cannot prove fingerprint match.
            continue
        job_rev = _job_revision(data)
        if rev_need is not None:
            if job_rev is None or job_rev != rev_need:
                continue
        side = _studio_side(data)
        rank = 0 if side == preferred else (1 if side is None else 2)
        candidates.append((rank, job, data))

    candidates.sort(key=lambda item: (item[0],))
    for _rank, job, data in candidates:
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
            studio_side=_studio_side(data),
            design_id=_job_design_id(job, data),
            source_revision=_job_revision(data),
            content_fingerprint=_job_fingerprint(data),
            magic_operation_id=op_str,
        )
    return None
