import base64
import binascii
import hashlib
import json
import re
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import (
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ValidationAppError,
)
from app.models.ai_job import AIJob
from app.models.garment_design import GarmentDesign
from app.models.user import User
from app.schemas.ai import STUDIO_SIDES, AIJobCreate, SketchPolishDualBody
from app.services import ai_stars
from app.services.reference_croquis import reference_from_job_input
from app.storage.local import LocalStorageBackend

# Durable across all terminal/active states — a failed paid attempt must not
# silently mint another job under the same idempotency key.
_IDEMPOTENT_STATUSES = frozenset({"queued", "running", "completed", "failed"})
_ACTIVE_ATTEMPT_STATUSES = frozenset({"queued", "running", "completed"})

_DATA_URL_RE = re.compile(
    r"^data:(image/(?:png|jpeg|jpg|webp));base64,(.+)$",
    re.IGNORECASE | re.DOTALL,
)


def _magic_operation_already_has_job(
    db: Session, user_id: uuid.UUID, operation_id: str
) -> bool:
    """True when another sketch_polish job already exists for this Magic operation."""
    op = (operation_id or "").strip()
    if not op:
        return False
    row = (
        db.query(AIJob.id)
        .filter(
            AIJob.user_id == user_id,
            AIJob.job_type == "sketch_polish",
            AIJob.input_data["magic_operation_id"].astext == op,
        )
        .first()
    )
    return row is not None


def _job_result_stars_debited(job: AIJob) -> bool:
    result = job.result_data if isinstance(job.result_data, dict) else None
    return bool(result and result.get("stars_debited") is True)


def _job_cancel_requested(job: AIJob) -> bool:
    """True when the owner asked to abandon this job before Stars settle."""
    data = job.input_data if isinstance(job.input_data, dict) else {}
    if data.get("cancel_requested") is True:
        return True
    result = job.result_data if isinstance(job.result_data, dict) else None
    return bool(result and result.get("cancel_requested") is True)


def _mark_job_cancel_requested(job: AIJob) -> None:
    data = dict(job.input_data) if isinstance(job.input_data, dict) else {}
    data["cancel_requested"] = True
    job.input_data = data
    result = dict(job.result_data) if isinstance(job.result_data, dict) else {}
    result["cancel_requested"] = True
    job.result_data = result


def _operation_ids_for_cancel(job: AIJob) -> list[str]:
    """Magic / smart Try On op ids that should cancel together with this job."""
    data = job.input_data if isinstance(job.input_data, dict) else {}
    out: list[str] = []
    for key in ("magic_operation_id",):
        raw = data.get(key)
        if isinstance(raw, str) and raw.strip():
            out.append(raw.strip())
    smart = _smart_operation_id_from_input(data)
    if smart and smart not in out:
        out.append(smart)
    return out


def _result_data_stars_debited(result: Any) -> bool:
    return bool(isinstance(result, dict) and result.get("stars_debited") is True)


def _magic_operation_already_charged(
    db: Session, user_id: uuid.UUID, operation_id: str
) -> bool:
    """True when Stars were already taken for a successful job in this Magic op.

    Uses column-only SELECTs so we never overwrite the caller's in-memory AIJob
    (autoflush is False; populate_existing would pull stale ``running`` rows).
    """
    op = (operation_id or "").strip()
    if not op:
        return False
    magic_results = db.scalars(
        select(AIJob.result_data).where(
            AIJob.user_id == user_id,
            AIJob.job_type.in_(("sketch_polish", "personal_try_on")),
            AIJob.input_data["magic_operation_id"].astext == op,
        )
    ).all()
    if any(_result_data_stars_debited(row) for row in magic_results):
        return True
    # Smart Try On (OpenAI → FASHN Max) stores the op under smart_pipeline.
    smart_results = db.scalars(
        select(AIJob.result_data).where(
            AIJob.user_id == user_id,
            AIJob.job_type == "personal_try_on",
            AIJob.input_data["smart_pipeline"]["smart_operation_id"].astext == op,
        )
    ).all()
    return any(_result_data_stars_debited(row) for row in smart_results)


def _smart_operation_id_from_input(input_data: dict[str, Any] | None) -> str:
    if not isinstance(input_data, dict):
        return ""
    pipeline = input_data.get("smart_pipeline")
    if isinstance(pipeline, dict):
        raw = pipeline.get("smart_operation_id")
        if isinstance(raw, str) and raw.strip():
            return raw.strip()[:64]
    raw_op = input_data.get("magic_operation_id")
    if isinstance(raw_op, str) and raw_op.strip():
        return raw_op.strip()
    return ""


def _stars_reservation_key_magic(user_id: uuid.UUID, durable_id: str) -> str:
    """Unique hold key for one Magic logical operation (never ``:none``)."""
    from app.services.stars_wallet_accounting import reservation_key

    return reservation_key(feature="magic", user_id=user_id, durable_id=durable_id)


def _stars_reservation_key_try_on_person(user_id: uuid.UUID, durable_id: str) -> str:
    """Unique hold key for one Try On Person logical operation."""
    from app.services.stars_wallet_accounting import reservation_key

    return reservation_key(feature="try_on_person", user_id=user_id, durable_id=durable_id)


def _assert_magic_spend_if_needed(
    db: Session,
    user: User,
    *,
    durable_id: str,
    operation_id: str | None = None,
) -> str:
    """Gate enqueue and hold Stars (P4). Returns the reservation idempotency key.

    ``durable_id`` must uniquely identify this billable operation (Magic op id,
    smart op id, job id, or client idempotency key). Dual Magic / smart fallback
    siblings share the same durable id intentionally.
    """
    did = (durable_id or "").strip()
    if not did:
        raise ForbiddenError("Stars reservation requires a durable operation identity")
    op = (operation_id or did).strip()
    if op and _magic_operation_already_charged(db, user.id, op):
        return _stars_reservation_key_magic(user.id, did)
    res_key = _stars_reservation_key_magic(user.id, did)
    ai_stars.reserve_stars_for_feature(
        db,
        user,
        "magic",
        idempotency_key=res_key,
        logical_operation_id=op or did,
    )
    return res_key


def _assert_try_on_person_spend_if_needed(
    db: Session,
    user: User,
    *,
    durable_id: str,
    operation_id: str | None = None,
) -> str:
    """Hold Try On Person Stars (default 20) before the look job. Returns res key."""
    did = (durable_id or "").strip()
    if not did:
        raise ForbiddenError("Stars reservation requires a durable operation identity")
    op = (operation_id or did).strip()
    if op and _magic_operation_already_charged(db, user.id, op):
        return _stars_reservation_key_try_on_person(user.id, did)
    res_key = _stars_reservation_key_try_on_person(user.id, did)
    ai_stars.reserve_stars_for_feature(
        db,
        user,
        "try_on_person",
        idempotency_key=res_key,
        logical_operation_id=op or did,
    )
    return res_key


def _dual_polish_fully_succeeded(
    db: Session,
    user_id: uuid.UUID,
    operation_id: str,
    *,
    in_memory_job: AIJob | None = None,
) -> bool:
    """True when every side of a Magic operation has a completed look.

    Linked Front/Back must both complete before Stars debit. In-flight or failed
    siblings block the charge so a partial dual never bills the wallet.

    Column-only reads keep the identity map intact. ``in_memory_job`` supplies the
    caller's unflushed completed status when autoflush is False.
    """
    op = (operation_id or "").strip()
    if not op:
        return True
    rows = db.execute(
        select(AIJob.id, AIJob.status, AIJob.input_data).where(
            AIJob.user_id == user_id,
            AIJob.job_type == "sketch_polish",
            AIJob.input_data["magic_operation_id"].astext == op,
        )
    ).all()
    if not rows:
        return False

    mem_id = in_memory_job.id if in_memory_job is not None else None
    mem_status = in_memory_job.status if in_memory_job is not None else None
    mem_input = (
        in_memory_job.input_data
        if in_memory_job is not None and isinstance(in_memory_job.input_data, dict)
        else None
    )

    normalized: list[tuple[Any, str, dict]] = []
    for row_id, status, input_data in rows:
        if mem_id is not None and row_id == mem_id:
            status = mem_status or status
            if mem_input is not None:
                input_data = mem_input
        data = input_data if isinstance(input_data, dict) else {}
        normalized.append((row_id, str(status or ""), data))

    linked = any(_is_linked_dual_attempt(data) for _, _, data in normalized)
    if not linked:
        return all(status == "completed" for _, status, _ in normalized)

    completed_sides: set[str] = set()
    for _, status, data in normalized:
        side = data.get("studio_side")
        side_s = side.strip() if isinstance(side, str) else ""
        if status in {"queued", "running", "claimed"}:
            return False
        if status == "completed" and side_s in STUDIO_SIDES:
            completed_sides.add(side_s)
    return "front" in completed_sides and "back" in completed_sides


def _mark_job_stars_debited(
    job: AIJob,
    *,
    charged_amount: int | None = None,
    charge_evidence: str = "debited",
) -> None:
    """Mark Stars settlement on a job. ``charge_evidence`` distinguishes real cash.

    - ``debited``: wallet was reduced by ``charged_amount`` for this logical op
    - ``sibling_marker``: dual/smart sibling after a real debit elsewhere (not refundable alone)
    - ``unlimited_exempt``: authorized zero-charge (never refundable)
    - ``already_charged``: logical op already settled (marker only)
    """
    result = dict(job.result_data) if isinstance(job.result_data, dict) else {}
    result["stars_debited"] = True
    result["stars_charge_evidence"] = str(charge_evidence or "debited")[:32]
    if charged_amount is not None:
        result["stars_charged_amount"] = max(0, int(charged_amount))
    job.result_data = result


def _job_stars_charge_evidence(job: AIJob) -> str:
    result = job.result_data if isinstance(job.result_data, dict) else None
    if not result:
        return ""
    raw = result.get("stars_charge_evidence")
    return raw.strip() if isinstance(raw, str) else ""


def _job_verified_charged_amount(job: AIJob) -> int | None:
    """Return original verified debit amount when evidence supports a real charge."""
    result = job.result_data if isinstance(job.result_data, dict) else None
    if not result or result.get("stars_debited") is not True:
        return None
    evidence = _job_stars_charge_evidence(job)
    if evidence in {"sibling_marker", "unlimited_exempt", "already_charged"}:
        return None
    raw = result.get("stars_charged_amount")
    if isinstance(raw, bool) or raw is None:
        # Legacy markers without amount — do not invent a refund from current prices.
        return None
    try:
        amount = int(raw)
    except (TypeError, ValueError):
        return None
    return amount if amount > 0 else None


def _feature_for_ai_job(job: AIJob) -> str:
    if job.job_type == "fitting_room_try_on":
        return "fitting_room"
    if job.job_type == "personal_try_on":
        return "try_on_person"
    if job.job_type == "personal_croquis_generate":
        return "croquis"
    return "magic"


def _is_try_on_prep_polish(job: AIJob) -> bool:
    """Fashion Magic run only to produce a plate for Try On Person — no Stars debit."""
    if job.job_type != "sketch_polish":
        return False
    data = job.input_data if isinstance(job.input_data, dict) else {}
    return bool(data.get("try_on_prep") is True)


def _align_job_cancelled_no_debit(job: AIJob) -> None:
    """Mark in-memory job cancelled so worker commit cannot resurrect ``completed``."""
    data = dict(job.input_data) if isinstance(job.input_data, dict) else {}
    data["cancel_requested"] = True
    job.input_data = data
    job.status = "failed"
    job.error_message = job.error_message or "Cancelled by owner."


def _durable_id_from_job_input(job: AIJob, op_str: str) -> str:
    """Stable identity for the Stars hold that backed this job."""
    from app.services.stars_wallet_accounting import STARS_RESERVATION_DURABLE_ID_FIELD

    input_data = job.input_data if isinstance(job.input_data, dict) else {}
    # Prefer the exact durable id stamped at reserve time.
    stamped = input_data.get(STARS_RESERVATION_DURABLE_ID_FIELD)
    if isinstance(stamped, str) and stamped.strip():
        return stamped.strip()
    if op_str.strip():
        return op_str.strip()
    for key in ("magic_operation_id", "idempotency_key"):
        raw = input_data.get(key)
        if isinstance(raw, str) and raw.strip():
            return raw.strip()
    return str(job.id)


def _reservation_key_for_job(job: AIJob, user_id: uuid.UUID, op_str: str) -> str:
    """Exact reservation key: stamped identity first, then reconstruct."""
    from app.services.stars_wallet_accounting import reservation_key_from_payload

    input_data = job.input_data if isinstance(job.input_data, dict) else {}
    stamped = reservation_key_from_payload(input_data)
    if stamped:
        return stamped
    if job.job_type == "fitting_room_try_on":
        return f"stars_res:fitting_room:{user_id}:{job.id}"
    return _stars_reservation_key_magic(user_id, _durable_id_from_job_input(job, op_str))


def _stamp_job_reservation(
    job: AIJob,
    *,
    res_key: str,
    durable_id: str,
) -> None:
    from app.services.stars_wallet_accounting import stamp_reservation_identity

    data = job.input_data if isinstance(job.input_data, dict) else {}
    job.input_data = stamp_reservation_identity(
        data, res_key=res_key, durable_id=durable_id
    )


def release_job_stars_hold(db: Session, job: AIJob, *, reason: str = "job_failed") -> None:
    """Release any outstanding Stars hold for a failed / cancelled AI job."""
    if job.job_type not in {
        "sketch_polish",
        "personal_try_on",
        "fitting_room_try_on",
    }:
        return
    user = db.get(User, job.user_id)
    if user is None:
        return
    input_data = job.input_data if isinstance(job.input_data, dict) else {}
    op_str = ""
    if job.job_type == "sketch_polish":
        op_raw = input_data.get("magic_operation_id")
        op_str = op_raw.strip() if isinstance(op_raw, str) else ""
    else:
        op_str = _smart_operation_id_from_input(input_data)
    # Dual Magic / smart: only release when no sibling is still in-flight.
    if op_str and job.job_type in {"sketch_polish", "personal_try_on"}:
        active = (
            db.query(AIJob)
            .filter(
                AIJob.user_id == job.user_id,
                AIJob.id != job.id,
                AIJob.status.in_(("queued", "claimed", "running")),
            )
            .filter(
                (AIJob.input_data["magic_operation_id"].astext == op_str)
                | (
                    AIJob.input_data["smart_pipeline"]["smart_operation_id"].astext
                    == op_str
                )
            )
            .count()
        )
        if active > 0:
            return
    try:
        ai_stars.release_stars_reservation(
            db,
            user,
            idempotency_key=_reservation_key_for_job(job, user.id, op_str),
            reason=reason,
        )
    except Exception:  # noqa: BLE001 — never block failure settlement
        _log = __import__("logging").getLogger(__name__)
        _log.exception("stars hold release failed job_id=%s", job.id)


def debit_magic_stars_on_success(db: Session, job: AIJob) -> None:
    """Charge Stars only after the full user-visible AI flow succeeds.

    Rules:
    - Failed / cancelled jobs never debit.
    - Owner cancel mid-generation skips debit even if the provider already finished.
    - Fashion Magic (``sketch_polish``): dual Front/Back wait until **both** sides
      complete; one Stars charge for the whole operation.
    - Try On Person / FASHN (``personal_try_on``): debit only when the final look
      job completes. Garment-realism is an intermediate stage and must not charge.
    - Smart OpenAI → FASHN Max: one charge when the delivered attempt succeeds.
    - Fitting Room (``fitting_room_try_on``): flat ``fitting_room`` Stars cost
      (default 20) once per successful preview — not per garment in the image.
    - Settlement is fail-closed: capture/debit failure raises so the worker cannot
      publish a completed unpaid look (P1 cancel still aligns to failed, no charge).
    """
    if job.status != "completed":
        return
    if job.job_type == "personal_garment_realism":
        # Intermediate FASHN prep — Stars wait for the final try-on look.
        return
    if job.job_type not in {"sketch_polish", "personal_try_on", "fitting_room_try_on"}:
        return
    if _is_try_on_prep_polish(job):
        # Magic plate for Try On Person — Stars charged on the try-on look only.
        _mark_job_stars_debited(job, charged_amount=0, charge_evidence="try_on_prep_exempt")
        return
    if _job_result_stars_debited(job):
        return
    # Re-read cancel flag after provider work — cancel is owner abandon, no charge.
    # Avoid db.refresh(job): it would wipe in-memory completed result_data.
    # Must flip status to failed so the worker commit cannot overwrite cancel.
    fresh_input = db.scalar(select(AIJob.input_data).where(AIJob.id == job.id))
    if isinstance(fresh_input, dict) and fresh_input.get("cancel_requested") is True:
        _align_job_cancelled_no_debit(job)
        release_job_stars_hold(db, job, reason="cancel_before_settle")
        return
    if _job_cancel_requested(job):
        _align_job_cancelled_no_debit(job)
        release_job_stars_hold(db, job, reason="cancel_before_settle")
        return

    # Social Fitting Room: credit the published look's designer (+2) when another
    # user succeeds — own designs never earn. Idempotent; independent of debit.
    if job.job_type == "fitting_room_try_on":
        from app.services.fitting_room import maybe_credit_designer_tryon_stars

        maybe_credit_designer_tryon_stars(db, job)

    user = db.get(User, job.user_id)
    if user is None:
        return

    input_data = job.input_data if isinstance(job.input_data, dict) else {}
    op_str = ""
    if job.job_type == "sketch_polish":
        op_raw = input_data.get("magic_operation_id")
        op_str = op_raw.strip() if isinstance(op_raw, str) else ""
    else:
        op_str = _smart_operation_id_from_input(input_data)
    durable = _durable_id_from_job_input(job, op_str)
    res_key = _reservation_key_for_job(job, user.id, op_str)

    # Lock order (must match cancel_ai_job): advisory → (job column re-read) → user.
    # Do NOT db.refresh(job) or FOR UPDATE the full AIJob here — that would wipe
    # pending in-memory result_data the worker still holds before commit.
    # Do NOT flush() before cancel checks — that would write in-memory ``completed``
    # over a cancel that already committed ``failed`` in another transaction.
    db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _dual_magic_lock_key(user.id)})

    # Column-only SELECTs (autoflush=False) see other sessions' committed cancel
    # without clobbering this worker's unflushed completed result_data.
    fresh_status = db.scalar(select(AIJob.status).where(AIJob.id == job.id))
    fresh_input = db.scalar(select(AIJob.input_data).where(AIJob.id == job.id))
    cancel_flag = (
        isinstance(fresh_input, dict) and fresh_input.get("cancel_requested") is True
    )
    cancel_won = cancel_flag or fresh_status == "failed"
    if cancel_won:
        _align_job_cancelled_no_debit(job)
        release_job_stars_hold(db, job, reason="cancel_won_under_lock")
        return
    if job.status != "completed":
        return

    # Refresh User from DB so unlimited / balance checks are not identity-map stale.
    user = db.scalar(
        select(User)
        .where(User.id == job.user_id)
        .execution_options(populate_existing=True)
    )
    if user is None:
        return

    if op_str and _magic_operation_already_charged(db, user.id, op_str):
        _mark_job_stars_debited(job, charged_amount=0, charge_evidence="already_charged")
        return

    if job.job_type == "sketch_polish" and op_str:
        if not _dual_polish_fully_succeeded(
            db, user.id, op_str, in_memory_job=job
        ):
            return

    feature = _feature_for_ai_job(job)
    cost = ai_stars.feature_cost(feature)

    def _settle_capture_or_debit(*, unlimited: bool) -> None:
        from app.services import stars_wallet_accounting as ledger

        # Re-check cancel under lock — P1: abandon wins, no charge.
        def _cancel_won() -> bool:
            fi = db.scalar(select(AIJob.input_data).where(AIJob.id == job.id))
            fs = db.scalar(select(AIJob.status).where(AIJob.id == job.id))
            return (
                (isinstance(fi, dict) and fi.get("cancel_requested") is True)
                or fs == "failed"
            )

        res = ledger.find_reservation_by_idempotency(db, res_key)
        stamped = ledger.is_p4_reservation_stamped(input_data)
        if res is not None:
            if res.status == "captured":
                return
            if res.status == "held":
                ai_stars.capture_stars_reservation(db, user, idempotency_key=res_key)
                return
            # Released / expired P4 hold — never free-deliver via direct debit.
            if _cancel_won():
                _align_job_cancelled_no_debit(job)
                return
            raise ForbiddenError(
                "Stars reservation is no longer held; delivery was not settled"
            )
        if stamped:
            # P4 job stamped a reservation identity but no matching row — fail closed.
            if _cancel_won():
                _align_job_cancelled_no_debit(job)
                return
            raise ForbiddenError(
                "Stars reservation not found for P4 job; delivery was not settled"
            )
        # Genuinely pre-P4 job (no reservation row, no stamp) — direct debit only.
        if _cancel_won():
            _align_job_cancelled_no_debit(job)
            return
        if job.job_type == "fitting_room_try_on":
            ai_stars.debit_fitting_room_stars(
                db,
                user,
                idempotency_key=f"debit:fitting_room:job:{job.id}",
                related_ai_job_id=job.id,
            )
        elif job.job_type == "personal_try_on":
            ai_stars.debit_try_on_person_stars(
                db,
                user,
                idempotency_key=f"debit:try_on_person:job:{job.id}",
                logical_operation_id=durable,
                related_ai_job_id=job.id,
            )
        else:
            ai_stars.debit_magic_stars(
                db,
                user,
                idempotency_key=f"debit:magic:job:{job.id}",
                logical_operation_id=durable,
                related_ai_job_id=job.id,
            )

    if ai_stars.user_has_unlimited_stars(user):
        _settle_capture_or_debit(unlimited=True)
        if job.status != "completed":
            return
        _mark_job_stars_debited(job, charged_amount=0, charge_evidence="unlimited_exempt")
        if job.job_type == "sketch_polish" and op_str:
            siblings = (
                db.query(AIJob)
                .filter(
                    AIJob.user_id == user.id,
                    AIJob.id != job.id,
                    AIJob.job_type == "sketch_polish",
                    AIJob.input_data["magic_operation_id"].astext == op_str,
                    AIJob.status == "completed",
                )
                .execution_options(populate_existing=True)
                .all()
            )
            for sibling in siblings:
                _mark_job_stars_debited(
                    sibling, charged_amount=0, charge_evidence="sibling_marker"
                )
        return

    # Fail closed: any settlement ForbiddenError propagates to the worker, which
    # marks the job failed — never publish a completed unpaid delivery.
    _settle_capture_or_debit(unlimited=False)
    if job.status != "completed":
        return

    _mark_job_stars_debited(job, charged_amount=cost, charge_evidence="debited")
    if job.job_type == "sketch_polish" and op_str:
        siblings = (
            db.query(AIJob)
            .filter(
                AIJob.user_id == user.id,
                AIJob.id != job.id,
                AIJob.job_type == "sketch_polish",
                AIJob.input_data["magic_operation_id"].astext == op_str,
                AIJob.status == "completed",
            )
            .execution_options(populate_existing=True)
            .all()
        )
        for sibling in siblings:
            _mark_job_stars_debited(
                sibling, charged_amount=0, charge_evidence="sibling_marker"
            )


def cancel_ai_job(db: Session, user: User, job_id: uuid.UUID) -> AIJob:
    """Owner abandons an in-flight AI job — no Stars debit for this attempt.

    Marks ``cancel_requested`` on in-flight jobs (and Magic/smart siblings). Queued
    jobs flip to ``failed`` so the worker never starts the provider.

    Financial rules (P1 wallet integrity hotfix):
    - Successfully **completed** deliveries are financially final — legacy clients
      that POST cancel after close / My Looks must **not** receive a Stars refund.
    - Do not destroy completed result assets or flip completed → failed.
    - At most one refund per logical operation, and only from verified
      ``stars_charged_amount`` evidence (never invent from current feature prices
      or sibling/unlimited markers).
    """
    job = get_job(db, user, job_id)
    # Serialize with debit settle on the same owner-scoped advisory lock.
    # Lock order (must match debit_magic_stars_on_success): advisory → job → user.
    db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _dual_magic_lock_key(user.id)})
    # Re-read authoritative rows under lock. populate_existing forces a fresh DB
    # load even when the User/AIJob already sit in this session's identity map.
    job = (
        db.query(AIJob)
        .filter(AIJob.id == job.id, AIJob.user_id == user.id)
        .with_for_update()
        .execution_options(populate_existing=True)
        .one()
    )
    locked_user = db.scalar(
        select(User)
        .where(User.id == user.id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if locked_user is None:
        raise ForbiddenError("Account not found")

    targets = [job]
    for op in _operation_ids_for_cancel(job):
        by_magic = (
            db.query(AIJob)
            .filter(
                AIJob.user_id == user.id,
                AIJob.id != job.id,
                AIJob.job_type.in_(("sketch_polish", "personal_try_on")),
                AIJob.input_data["magic_operation_id"].astext == op,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
            .all()
        )
        by_smart = (
            db.query(AIJob)
            .filter(
                AIJob.user_id == user.id,
                AIJob.id != job.id,
                AIJob.job_type == "personal_try_on",
                AIJob.input_data["smart_pipeline"]["smart_operation_id"].astext == op,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
            .all()
        )
        targets.extend(by_magic)
        targets.extend(by_smart)

    seen: set[uuid.UUID] = set()
    # One logical refund max across dual/smart siblings for this cancel call.
    refund_issued_for_op: set[str] = set()

    for row in targets:
        if row.id in seen:
            continue
        seen.add(row.id)

        # Completed successful delivery: financially final. Ack cancel harmlessly
        # without wiping assets, status, or Stars.
        if row.status == "completed":
            result = dict(row.result_data) if isinstance(row.result_data, dict) else {}
            result["cancel_after_complete_ignored"] = True
            row.result_data = result
            # Do not set cancel_requested on completed rows — that would poison
            # recover / looks eligibility semantics for already-settled work.
            db.add(row)
            continue

        _mark_job_cancel_requested(row)
        if row.status in {"queued", "claimed", "running"}:
            row.status = "failed"
            row.error_message = "Cancelled by owner."
            # P4: release Stars hold using the exact stamped key (never undoes capture).
            op_for_key = ""
            row_input = row.input_data if isinstance(row.input_data, dict) else {}
            if row.job_type == "sketch_polish":
                op_raw = row_input.get("magic_operation_id")
                op_for_key = op_raw.strip() if isinstance(op_raw, str) else ""
            else:
                op_for_key = _smart_operation_id_from_input(row_input)
            ai_stars.release_stars_reservation(
                db,
                locked_user,
                idempotency_key=_reservation_key_for_job(
                    row, locked_user.id, op_for_key
                ),
                reason="cancel_before_complete",
            )

        # Refund only when we have verified charge evidence on a non-completed
        # row (anomaly / future charge-before-complete paths). Never refund from
        # sibling markers, unlimited exemptions, or bare legacy stars_debited.
        amount = _job_verified_charged_amount(row)
        if amount is None:
            db.add(row)
            continue
        if ai_stars.user_has_unlimited_stars(locked_user):
            db.add(row)
            continue

        op_keys = _operation_ids_for_cancel(row)
        refund_key = op_keys[0] if op_keys else str(row.id)
        if refund_key in refund_issued_for_op:
            db.add(row)
            continue
        result = dict(row.result_data) if isinstance(row.result_data, dict) else {}
        if result.get("stars_refunded_on_cancel") is True:
            db.add(row)
            continue
        try:
            ai_stars.credit_stars(
                db,
                locked_user,
                amount,
                reason="ai_cancel_refund",
                idempotency_key=f"cancel_refund:{locked_user.id}:{refund_key}:{row.id}",
                related_ai_job_id=row.id,
                logical_operation_id=refund_key,
            )
            user.ai_stars = locked_user.ai_stars
            user.ai_stars_iap_debt = locked_user.ai_stars_iap_debt
            result["stars_refunded_on_cancel"] = True
            result["stars_refunded_amount"] = amount
            result["stars_debited"] = False
            row.result_data = result
            refund_issued_for_op.add(refund_key)
        except Exception:
            # Never block cancel on refund bookkeeping.
            pass
        db.add(row)
    db.commit()
    db.refresh(job)
    return job


def _dual_magic_lock_key(user_id: uuid.UUID) -> int:
    """Owner-scoped advisory lock distinct from Studio/saved design locks."""
    raw = bytearray(user_id.bytes[:8])
    raw[0] ^= 0xC7
    return int.from_bytes(raw, "big", signed=True)


def _normalize_idempotency_key(raw: Any) -> str | None:
    if not isinstance(raw, str):
        return None
    key = raw.strip()
    if not key or len(key) > 128:
        if key and len(key) > 128:
            raise ValidationAppError("idempotency_key is too long")
        return None
    return key


def _validate_studio_side(input_data: dict) -> None:
    raw = input_data.get("studio_side")
    if raw is None or raw == "":
        return
    if not isinstance(raw, str):
        raise ValidationAppError("studio_side must be a string")
    side = raw.strip().lower()
    if side not in STUDIO_SIDES:
        raise ValidationAppError("studio_side must be 'front' or 'back'")


def _decode_sketch_image_bytes(input_data: dict) -> bytes | None:
    raw = input_data.get("image_base64")
    if raw is None or raw == "":
        return None
    if not isinstance(raw, str):
        raise ValidationAppError("image_base64 must be a string")
    match = _DATA_URL_RE.match(raw.strip())
    b64 = match.group(2) if match else raw.strip()
    try:
        decoded = base64.b64decode(b64, validate=False)
    except (binascii.Error, ValueError) as exc:
        raise ValidationAppError("Sketch image payload is not valid base64") from exc
    return decoded


def _compute_image_fingerprint(input_data: dict) -> str | None:
    decoded = _decode_sketch_image_bytes(input_data)
    if decoded:
        if not decoded:
            raise ValidationAppError("Sketch image payload is empty")
        return hashlib.sha256(decoded).hexdigest()
    url = input_data.get("image_url")
    if isinstance(url, str) and url.strip():
        return hashlib.sha256(url.strip().encode("utf-8")).hexdigest()
    return None


def _prompt_identity_fingerprint(input_data: dict) -> str | None:
    """Canonical prompt/context identity so key reuse cannot return the wrong look."""
    payload = {
        "shared_garment_spec": input_data.get("shared_garment_spec"),
        "reference_model_id": input_data.get("reference_model_id"),
        "notes": input_data.get("notes"),
        "mood_notes": input_data.get("mood_notes"),
        # Bind textile / Front pair references without storing raw private bytes.
        "fabric_swatch_fingerprint": input_data.get("fabric_swatch_fingerprint"),
        # V2-0017: different paired FRONT must not replay under the same idempotency key.
        "pair_reference_fingerprint": input_data.get("pair_reference_fingerprint"),
    }
    if all(v is None or v == "" for v in payload.values()):
        return None
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def find_sketch_polish_by_idempotency(
    db: Session, user_id: uuid.UUID, idempotency_key: str
) -> AIJob | None:
    key = idempotency_key.strip()
    if not key:
        return None
    return (
        db.query(AIJob)
        .filter(
            AIJob.user_id == user_id,
            AIJob.job_type == "sketch_polish",
            AIJob.status.in_(tuple(_IDEMPOTENT_STATUSES)),
            AIJob.input_data["idempotency_key"].astext == key,
        )
        .order_by(AIJob.created_at.desc())
        .first()
    )


def _latest_operation_side_job(
    db: Session, user_id: uuid.UUID, operation_id: str, side: str
) -> AIJob | None:
    rows = (
        db.query(AIJob)
        .filter(
            AIJob.user_id == user_id,
            AIJob.job_type == "sketch_polish",
            AIJob.input_data["magic_operation_id"].astext == operation_id,
            AIJob.input_data["studio_side"].astext == side,
        )
        .order_by(AIJob.created_at.desc())
        .all()
    )
    return rows[0] if rows else None


def _design_id_str(design_id: uuid.UUID | None) -> str | None:
    return str(design_id) if design_id is not None else None


def _input_design_id_str(input_data: dict) -> str | None:
    raw = input_data.get("design_id")
    if raw is None or raw == "":
        return None
    return str(raw).strip() or None


def _identity_tuple(
    *,
    studio_side: str | None,
    magic_operation_id: str | None,
    design_id: uuid.UUID | None,
    input_data: dict,
    image_fingerprint: str | None,
) -> tuple[Any, ...]:
    rev = input_data.get("source_revision")
    fp = input_data.get("content_fingerprint")
    content_fp = fp.strip() if isinstance(fp, str) else None
    design = _design_id_str(design_id) or _input_design_id_str(input_data)
    prompt_fp = input_data.get("prompt_fingerprint")
    if not isinstance(prompt_fp, str) or not prompt_fp.strip():
        prompt_fp = _prompt_identity_fingerprint(input_data)
    return (
        (studio_side or "").strip().lower() or None,
        (magic_operation_id or "").strip() or None,
        design,
        rev,
        content_fp or None,
        image_fingerprint,
        prompt_fp if isinstance(prompt_fp, str) and prompt_fp.strip() else None,
    )


def _is_linked_dual_attempt(input_data: dict) -> bool:
    """True when /polish carries both operation id and studio side (Front/Back link)."""
    op = input_data.get("magic_operation_id")
    side = input_data.get("studio_side")
    if not isinstance(op, str) or not op.strip():
        return False
    if not isinstance(side, str):
        return False
    return side.strip().lower() in STUDIO_SIDES


def _require_linked_attempt_fields(input_data: dict) -> None:
    if _normalize_idempotency_key(input_data.get("idempotency_key")) is None:
        raise ValidationAppError(
            "Linked Front/Back Magic requires a stable idempotency_key per attempt."
        )
    rev = input_data.get("source_revision")
    fp = input_data.get("content_fingerprint")
    has_rev = isinstance(rev, int)
    has_fp = isinstance(fp, str) and bool(fp.strip())
    if not has_rev and not has_fp:
        raise ValidationAppError(
            "Linked Front/Back Magic requires source_revision or content_fingerprint."
        )


def _garment_identity_fingerprint(input_data: dict) -> str | None:
    """Garment/model brief only — excludes per-side notes that may differ on retry."""
    payload = {
        "shared_garment_spec": input_data.get("shared_garment_spec"),
        "reference_model_id": input_data.get("reference_model_id"),
    }
    if all(v is None or v == "" for v in payload.values()):
        return None
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest()


def _operation_identity_tuple(
    *,
    magic_operation_id: str,
    design_id: uuid.UUID | None,
    input_data: dict,
) -> tuple[Any, ...]:
    """Immutable operation identity for retries — excludes per-attempt raster hash.

    A deliberate re-capture of the same Studio document may change image bytes;
    design id + revision/fingerprint + garment/model brief must stay identical.
    Per-side ``notes`` are not part of this tuple.
    """
    rev = input_data.get("source_revision")
    fp = input_data.get("content_fingerprint")
    content_fp = fp.strip() if isinstance(fp, str) else None
    design = _design_id_str(design_id) or _input_design_id_str(input_data)
    garment_fp = _garment_identity_fingerprint(input_data)
    return (
        (magic_operation_id or "").strip() or None,
        design,
        rev if isinstance(rev, int) else None,
        content_fp or None,
        garment_fp,
    )


def _assert_operation_identity_unchanged(
    existing: AIJob,
    *,
    magic_operation_id: str,
    design_id: uuid.UUID | None,
    prepared_input: dict,
) -> None:
    stored = existing.input_data if isinstance(existing.input_data, dict) else {}
    expected = _operation_identity_tuple(
        magic_operation_id=magic_operation_id,
        design_id=design_id,
        input_data=prepared_input,
    )
    actual = _operation_identity_tuple(
        magic_operation_id=stored.get("magic_operation_id")
        if isinstance(stored.get("magic_operation_id"), str)
        else magic_operation_id,
        design_id=existing.design_id,
        input_data=stored,
    )
    if expected != actual:
        raise ConflictError(
            "Cannot retry Magic — the underlying design identity changed.",
            payload={
                "reason": "operation_identity_mismatch",
                "job_id": str(existing.id),
                "status": existing.status,
            },
        )


def _assert_idempotency_identity(
    existing: AIJob,
    *,
    expected_side: str | None,
    magic_operation_id: str,
    design_id: uuid.UUID | None,
    prepared_input: dict,
    image_fingerprint: str | None,
) -> None:
    stored = existing.input_data if isinstance(existing.input_data, dict) else {}
    stored_fp = stored.get("image_fingerprint")
    if not isinstance(stored_fp, str) or not stored_fp.strip():
        stored_fp = _compute_image_fingerprint(stored)
    expected = _identity_tuple(
        studio_side=expected_side,
        magic_operation_id=magic_operation_id,
        design_id=design_id,
        input_data=prepared_input,
        image_fingerprint=image_fingerprint,
    )
    actual = _identity_tuple(
        studio_side=stored.get("studio_side") if isinstance(stored.get("studio_side"), str) else None,
        magic_operation_id=stored.get("magic_operation_id")
        if isinstance(stored.get("magic_operation_id"), str)
        else None,
        design_id=existing.design_id,
        input_data=stored,
        image_fingerprint=stored_fp if isinstance(stored_fp, str) else None,
    )
    if expected != actual:
        raise ConflictError(
            "Idempotency key already used with different sketch identity.",
            payload={
                "reason": "idempotency_identity_mismatch",
                "job_id": str(existing.id),
                "status": existing.status,
            },
        )
    if expected_side:
        stored_side = stored.get("studio_side")
        if isinstance(stored_side, str) and stored_side.strip().lower() != expected_side:
            raise ConflictError(
                "Idempotency key already used for the opposite studio side.",
                payload={"reason": "idempotency_cross_side", "job_id": str(existing.id)},
            )


def _decode_data_url_image(raw: str, *, field: str) -> bytes:
    if not isinstance(raw, str) or not raw.strip():
        raise ValidationAppError(f"{field} must be a non-empty string")
    match = _DATA_URL_RE.match(raw.strip())
    b64 = match.group(2) if match else raw.strip()
    try:
        decoded = base64.b64decode(b64, validate=False)
    except (binascii.Error, ValueError) as exc:
        raise ValidationAppError(f"{field} is not valid base64") from exc
    if not decoded:
        raise ValidationAppError(f"{field} payload is empty")
    return decoded


def _validate_optional_fabric_swatch(input_data: dict) -> None:
    """Bound optional textile reference; never invent or require for solid/gradient designs."""
    raw = input_data.get("fabric_swatch_base64")
    if raw is None or raw == "":
        input_data.pop("fabric_swatch_base64", None)
        return
    if not isinstance(raw, str):
        raise ValidationAppError("fabric_swatch_base64 must be a string")
    settings = get_settings()
    # Same ceiling as sketch uploads — do not special-case multi-fabric Magic
    # with a tighter artificial swatch cap (FE already compresses under budget).
    max_bytes = settings.max_upload_bytes
    match = _DATA_URL_RE.match(raw.strip())
    b64 = match.group(2) if match else raw.strip()
    if len(b64) > int(max_bytes * 1.4) + 64:
        raise ValidationAppError("Fabric swatch image is too large")
    decoded = _decode_data_url_image(raw, field="fabric_swatch_base64")
    if len(decoded) > max_bytes:
        raise ValidationAppError("Fabric swatch image is too large")
    # Fingerprint only — never expose bytes in API responses.
    input_data["fabric_swatch_fingerprint"] = hashlib.sha256(decoded).hexdigest()


def _validate_optional_pair_reference(input_data: dict) -> None:
    """Bound optional paired-side sketch (V2-0017 Front→Back consistency)."""
    raw = input_data.get("pair_reference_base64")
    if raw is None or raw == "":
        input_data.pop("pair_reference_base64", None)
        return
    if not isinstance(raw, str):
        raise ValidationAppError("pair_reference_base64 must be a string")
    settings = get_settings()
    max_bytes = settings.max_upload_bytes
    match = _DATA_URL_RE.match(raw.strip())
    b64 = match.group(2) if match else raw.strip()
    if len(b64) > int(max_bytes * 1.4) + 64:
        raise ValidationAppError("Pair reference image is too large")
    decoded = _decode_data_url_image(raw, field="pair_reference_base64")
    if len(decoded) > max_bytes:
        raise ValidationAppError("Pair reference image is too large")
    input_data["pair_reference_fingerprint"] = hashlib.sha256(decoded).hexdigest()


def _validate_sketch_image_payload(input_data: dict) -> None:
    """Bound vision payloads before enqueue (no OpenAI call)."""
    if not isinstance(input_data, dict):
        raise ValidationAppError("input_data must be an object")
    raw = input_data.get("image_base64")
    if raw is None or raw == "":
        _validate_optional_fabric_swatch(input_data)
        _validate_optional_pair_reference(input_data)
        return
    if not isinstance(raw, str):
        raise ValidationAppError("image_base64 must be a string")
    settings = get_settings()
    max_bytes = settings.max_upload_bytes
    match = _DATA_URL_RE.match(raw.strip())
    b64 = match.group(2) if match else raw.strip()
    if len(b64) > int(max_bytes * 1.4) + 64:
        raise ValidationAppError("Sketch image is too large")
    decoded = _decode_sketch_image_bytes(input_data)
    if not decoded:
        raise ValidationAppError("Sketch image payload is empty")
    if len(decoded) > max_bytes:
        raise ValidationAppError("Sketch image is too large")
    _validate_optional_fabric_swatch(input_data)
    _validate_optional_pair_reference(input_data)


def _stamp_revision_fields(raw: dict, source_revision: int | None, content_fingerprint: str | None) -> None:
    if source_revision is not None:
        raw["source_revision"] = source_revision
    if isinstance(content_fingerprint, str) and content_fingerprint.strip():
        raw["content_fingerprint"] = content_fingerprint.strip()


def _prepare_sketch_polish_input(
    input_data: dict | None,
    *,
    design_id: uuid.UUID | None = None,
    source_revision: int | None = None,
    content_fingerprint: str | None = None,
) -> dict:
    raw = dict(input_data or {})
    _validate_studio_side(raw)
    idem = _normalize_idempotency_key(raw.get("idempotency_key"))
    if idem is not None:
        raw["idempotency_key"] = idem
    elif "idempotency_key" in raw and not str(raw.get("idempotency_key") or "").strip():
        raw.pop("idempotency_key", None)
    op = raw.get("magic_operation_id")
    if isinstance(op, str) and op.strip():
        raw["magic_operation_id"] = op.strip()
    if design_id is not None:
        raw["design_id"] = str(design_id)
    _stamp_revision_fields(raw, source_revision, content_fingerprint)
    # Stamp textile / pair fingerprints before prompt identity so Dual merge binds them.
    _validate_optional_fabric_swatch(raw)
    _validate_optional_pair_reference(raw)
    img_fp = _compute_image_fingerprint(raw)
    if img_fp:
        raw["image_fingerprint"] = img_fp
    prompt_fp = _prompt_identity_fingerprint(raw)
    if prompt_fp:
        raw["prompt_fingerprint"] = prompt_fp
    return raw


def enqueue_job(db: Session, user: User, data: AIJobCreate) -> AIJob:
    if data.design_id:
        design = db.get(GarmentDesign, data.design_id)
        if not design:
            raise NotFoundError("Design not found")
        if design.user_id != user.id:
            raise ForbiddenError("Not allowed for this design")
    input_data = data.input_data if isinstance(data.input_data, dict) else {}
    if data.job_type in {"sketch_clean", "sketch_polish", "style_suggest"}:
        _validate_sketch_image_payload(input_data)
    if data.job_type == "sketch_polish":
        rev = input_data.get("source_revision")
        source_revision = rev if isinstance(rev, int) else None
        content_fp = input_data.get("content_fingerprint")
        content_fingerprint = content_fp.strip() if isinstance(content_fp, str) else None
        input_data = _prepare_sketch_polish_input(
            input_data,
            design_id=data.design_id,
            source_revision=source_revision,
            content_fingerprint=content_fingerprint,
        )
        linked = _is_linked_dual_attempt(input_data)
        if linked:
            # Linked Front/Back attempts always use the dual reconcile path:
            # require key + identity, owner lock, one active attempt per side,
            # same-key replay (incl. failed), new key only after explicit failure.
            _require_linked_attempt_fields(input_data)
            side_raw = input_data.get("studio_side")
            side = side_raw.strip().lower() if isinstance(side_raw, str) else ""
            op_raw = input_data.get("magic_operation_id")
            op_str = op_raw.strip() if isinstance(op_raw, str) else ""
            idem = input_data.get("idempotency_key")
            assert isinstance(idem, str) and idem  # enforced above
            reference_from_job_input(input_data)
            db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _dual_magic_lock_key(user.id)})
            existing = find_sketch_polish_by_idempotency(db, user.id, idem)
            job, is_new = _reconcile_or_prepare_job(
                db,
                user,
                existing,
                side=side,
                prepared_input=input_data,
                design_id=data.design_id,
                operation_id=op_str,
            )
            if is_new:
                durable = op_str or (
                    idem if isinstance(idem, str) and idem.strip() else ""
                )
                if not durable:
                    durable = str(uuid.uuid4())
                res_key = _assert_magic_spend_if_needed(
                    db, user, durable_id=durable, operation_id=op_str or None
                )
                _stamp_job_reservation(job, res_key=res_key, durable_id=durable)
                db.add(job)
                db.flush()
                ai_stars.link_reservation_to_job(
                    db, idempotency_key=res_key, ai_job_id=job.id
                )
                db.commit()
                db.refresh(job)
            return job

        idem = input_data.get("idempotency_key")
        # Ordinary single-side Magic: optional key with identity-bound replay.
        if isinstance(idem, str) and idem:
            db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _dual_magic_lock_key(user.id)})
            existing = find_sketch_polish_by_idempotency(db, user.id, idem)
            if existing is not None:
                side = input_data.get("studio_side")
                expected_side = side.strip().lower() if isinstance(side, str) else None
                op = input_data.get("magic_operation_id")
                op_str = op.strip() if isinstance(op, str) else ""
                _assert_idempotency_identity(
                    existing,
                    expected_side=expected_side,
                    magic_operation_id=op_str,
                    design_id=data.design_id,
                    prepared_input=input_data,
                    image_fingerprint=input_data.get("image_fingerprint"),
                )
                return existing
        reference_from_job_input(input_data)
        data = AIJobCreate(
            design_id=data.design_id,
            job_type=data.job_type,
            input_data=input_data,
        )
        op_single = input_data.get("magic_operation_id")
        op_single_str = op_single.strip() if isinstance(op_single, str) else ""
        durable_single = op_single_str or (
            idem.strip() if isinstance(idem, str) and idem.strip() else ""
        )
        if not durable_single:
            durable_single = str(uuid.uuid4())
        # Try On Person Magic prep is stars-exempt — charge lands on the try-on look.
        if bool(input_data.get("try_on_prep") is True):
            input_data = dict(input_data)
            input_data["try_on_prep"] = True
            data = AIJobCreate(
                design_id=data.design_id,
                job_type=data.job_type,
                input_data=input_data,
            )
        else:
            res_key_single = _assert_magic_spend_if_needed(
                db,
                user,
                durable_id=durable_single,
                operation_id=op_single_str or None,
            )
            from app.services.stars_wallet_accounting import stamp_reservation_identity

            input_data = stamp_reservation_identity(
                input_data, res_key=res_key_single, durable_id=durable_single
            )
            data = AIJobCreate(
                design_id=data.design_id,
                job_type=data.job_type,
                input_data=input_data,
            )
            # Carry for link after job insert (sketch_polish only path).
            input_data["_pending_stars_res_key"] = res_key_single
    pending_res_key = None
    if isinstance(data.input_data, dict):
        pending_res_key = data.input_data.pop("_pending_stars_res_key", None)
    job = AIJob(
        user_id=user.id,
        design_id=data.design_id,
        job_type=data.job_type,
        status="queued",
        input_data=data.input_data,
        result_data=None,
        error_message=None,
    )
    db.add(job)
    db.flush()
    if isinstance(pending_res_key, str) and pending_res_key:
        ai_stars.link_reservation_to_job(
            db, idempotency_key=pending_res_key, ai_job_id=job.id
        )
    db.commit()
    db.refresh(job)
    return job


def _dual_shared_fields(body: SketchPolishDualBody) -> dict[str, Any]:
    shared: dict[str, Any] = {"shared_garment_spec": body.shared_garment_spec}
    if body.notes:
        shared["notes"] = body.notes
    if body.mood_notes:
        shared["mood_notes"] = body.mood_notes
    if body.reference_model_id:
        shared["reference_model_id"] = body.reference_model_id
    return shared


def _merge_dual_side_input(
    side: str,
    side_payload: dict[str, Any],
    shared: dict[str, Any],
    operation_id: str,
    *,
    design_id: uuid.UUID | None,
    source_revision: int | None,
    content_fingerprint: str | None,
) -> dict[str, Any]:
    merged = dict(shared)
    merged.update(side_payload)
    merged["studio_side"] = side
    merged["magic_operation_id"] = operation_id
    return _prepare_sketch_polish_input(
        merged,
        design_id=design_id,
        source_revision=source_revision,
        content_fingerprint=content_fingerprint,
    )


def _reconcile_or_prepare_job(
    db: Session,
    user: User,
    existing_by_key: AIJob | None,
    *,
    side: str,
    prepared_input: dict[str, Any],
    design_id: uuid.UUID | None,
    operation_id: str,
) -> tuple[AIJob, bool]:
    """Return (job, is_new). Retries require a new key only when latest side attempt failed."""
    latest = _latest_operation_side_job(db, user.id, operation_id, side)
    request_key = prepared_input.get("idempotency_key")
    request_key = request_key.strip() if isinstance(request_key, str) else ""

    if existing_by_key is not None:
        _assert_idempotency_identity(
            existing_by_key,
            expected_side=side,
            magic_operation_id=operation_id,
            design_id=design_id,
            prepared_input=prepared_input,
            image_fingerprint=prepared_input.get("image_fingerprint"),
        )
        return existing_by_key, False

    if latest is not None:
        latest_key = ""
        if isinstance(latest.input_data, dict):
            raw_key = latest.input_data.get("idempotency_key")
            latest_key = raw_key.strip() if isinstance(raw_key, str) else ""
        if latest.status in _ACTIVE_ATTEMPT_STATUSES:
            raise ConflictError(
                "Magic operation already has an active attempt for this side. "
                "Reuse the original idempotency key or wait for completion.",
                payload={
                    "reason": "operation_side_active",
                    "studio_side": side,
                    "job_id": str(latest.id),
                    "status": latest.status,
                },
            )
        if latest.status == "failed" and request_key and request_key == latest_key:
            # Durable failed-key replay: return original, create zero new jobs.
            _assert_idempotency_identity(
                latest,
                expected_side=side,
                magic_operation_id=operation_id,
                design_id=design_id,
                prepared_input=prepared_input,
                image_fingerprint=prepared_input.get("image_fingerprint"),
            )
            return latest, False
        if latest.status != "failed":
            raise ConflictError(
                "Magic operation side cannot accept a new attempt in its current state.",
                payload={
                    "reason": "operation_side_blocked",
                    "studio_side": side,
                    "job_id": str(latest.id),
                    "status": latest.status,
                },
            )
        # latest failed + new key → explicit retry; garment/design identity must match.
        _assert_operation_identity_unchanged(
            latest,
            magic_operation_id=operation_id,
            design_id=design_id,
            prepared_input=prepared_input,
        )

    job = AIJob(
        user_id=user.id,
        design_id=design_id,
        job_type="sketch_polish",
        status="queued",
        input_data=prepared_input,
        result_data=None,
        error_message=None,
    )
    return job, True


def enqueue_dual_sketch_polish(
    db: Session, user: User, body: SketchPolishDualBody
) -> tuple[AIJob, AIJob, uuid.UUID]:
    """Enqueue coordinated front/back sketch_polish jobs under an owner advisory lock."""
    if body.design_id:
        design = db.get(GarmentDesign, body.design_id)
        if not design:
            raise NotFoundError("Design not found")
        if design.user_id != user.id:
            raise ForbiddenError("Not allowed for this design")

    operation_id = body.magic_operation_id
    op_str = str(operation_id)
    shared = _dual_shared_fields(body)
    front_payload = body.front.model_dump(exclude_none=True)
    back_payload = body.back.model_dump(exclude_none=True)
    front_input = _merge_dual_side_input(
        "front",
        front_payload,
        shared,
        op_str,
        design_id=body.design_id,
        source_revision=body.source_revision,
        content_fingerprint=body.content_fingerprint,
    )
    back_input = _merge_dual_side_input(
        "back",
        back_payload,
        shared,
        op_str,
        design_id=body.design_id,
        source_revision=body.source_revision,
        content_fingerprint=body.content_fingerprint,
    )

    _validate_sketch_image_payload(front_input)
    _validate_sketch_image_payload(back_input)
    reference_from_job_input(front_input)
    reference_from_job_input(back_input)

    front_idem = front_input["idempotency_key"]
    back_idem = back_input["idempotency_key"]

    db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _dual_magic_lock_key(user.id)})

    front_existing = find_sketch_polish_by_idempotency(db, user.id, front_idem)
    back_existing = find_sketch_polish_by_idempotency(db, user.id, back_idem)

    front_job, front_is_new = _reconcile_or_prepare_job(
        db,
        user,
        front_existing,
        side="front",
        prepared_input=front_input,
        design_id=body.design_id,
        operation_id=op_str,
    )
    back_job, back_is_new = _reconcile_or_prepare_job(
        db,
        user,
        back_existing,
        side="back",
        prepared_input=back_input,
        design_id=body.design_id,
        operation_id=op_str,
    )

    res_key_dual = None
    if front_is_new or back_is_new:
        # One shared hold for dual Front/Back — durable id is magic_operation_id.
        res_key_dual = _assert_magic_spend_if_needed(
            db, user, durable_id=op_str, operation_id=op_str
        )
        if front_is_new:
            _stamp_job_reservation(front_job, res_key=res_key_dual, durable_id=op_str)
        if back_is_new:
            _stamp_job_reservation(back_job, res_key=res_key_dual, durable_id=op_str)
    if front_is_new:
        db.add(front_job)
    if back_is_new:
        db.add(back_job)
    db.flush()
    if res_key_dual:
        # Link hold to the first newly created side (siblings share the key).
        link_job = front_job if front_is_new else back_job
        ai_stars.link_reservation_to_job(
            db, idempotency_key=res_key_dual, ai_job_id=link_job.id
        )
    db.commit()
    if front_is_new:
        db.refresh(front_job)
    if back_is_new:
        db.refresh(back_job)
    return front_job, back_job, operation_id


def list_jobs_for_magic_operation(
    db: Session, user: User, operation_id: uuid.UUID
) -> list[AIJob]:
    op = str(operation_id)
    rows = (
        db.query(AIJob)
        .filter(
            AIJob.user_id == user.id,
            AIJob.job_type == "sketch_polish",
            AIJob.input_data["magic_operation_id"].astext == op,
        )
        .order_by(AIJob.created_at.asc())
        .all()
    )
    return rows


def get_job(db: Session, user: User, job_id: uuid.UUID) -> AIJob:
    job = db.get(AIJob, job_id)
    if not job or job.user_id != user.id:
        raise NotFoundError("Job not found")
    return job


_REDACTED_IMAGE_KEYS = (
    "image_base64",
    "imageBase64",
    "fabric_swatch_base64",
    "fabricSwatchBase64",
    "pair_reference_base64",
    "pairReferenceBase64",
    "garment_image_base64",
    "garmentImageBase64",
    "person_image_base64",
    "personImageBase64",
)


def sanitize_job_input_for_response(input_data: dict | None) -> dict:
    """Omit large sketch / private fabric swatch payloads from API responses.

    Keep DB/worker input intact. Unity-compatible: other input_data keys
    (notes, local_path_placeholder, etc.) remain. When a sketch was present,
    set has_sketch_image=true. When a textile swatch was present, set
    has_fabric_swatch=true (never return private fabric bytes or URLs).
    Pair Front references set has_pair_reference=true (V2-0017).
    """
    raw = dict(input_data or {})
    had_image = False
    had_swatch = False
    had_pair = False
    for key in _REDACTED_IMAGE_KEYS:
        if key in raw:
            lower = key.lower()
            if lower.startswith("fabric"):
                had_swatch = True
            elif "pair" in lower:
                had_pair = True
            else:
                had_image = True
            raw.pop(key, None)
    if had_image:
        raw["has_sketch_image"] = True
    if had_swatch:
        raw["has_fabric_swatch"] = True
    if had_pair:
        raw["has_pair_reference"] = True
    return raw


_RESULT_STRIP_KEYS = frozenset(
    {
        "image_base64",
        "imageBase64",
        "b64_json",
        "prompt",
        "image_prompt",
        "moderation_details",
        "raw_error",
        "provider_body",
        "body",
    }
)


def sanitize_job_result_for_response(result_data: dict | None) -> dict | None:
    """Expose only safe result fields; re-normalize failure diagnostics via allowlists."""
    if result_data is None:
        return None
    if not isinstance(result_data, dict):
        return None
    from app.services import sketch_openai

    out: dict = {}
    for key, value in result_data.items():
        if key in _RESULT_STRIP_KEYS:
            continue
        if key == "error":
            cleaned = sketch_openai.normalize_failure_meta(value if isinstance(value, dict) else {})
            if cleaned:
                out["error"] = cleaned
            continue
        out[key] = value
    return out


def extract_result_image_url(result_data: dict | None) -> str | None:
    if not isinstance(result_data, dict):
        return None
    for key in ("image_url", "imageUrl"):
        value = result_data.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    return None


def resolve_job_image_file(db: Session, user: User, job_id: uuid.UUID) -> Path:
    """Return the on-disk look image for an owned completed job (authenticated retrieval)."""
    job = get_job(db, user, job_id)
    return resolve_completed_job_image_path(job)


def resolve_completed_job_image_path(job: AIJob) -> Path:
    """Map a completed AI job row to its on-disk image (no ownership check)."""
    if job.status != "completed":
        raise NotFoundError("Job image not available")
    url = extract_result_image_url(job.result_data if isinstance(job.result_data, dict) else None)
    if not url:
        raise NotFoundError("Job image not available")
    storage = LocalStorageBackend()
    key = storage.key_from_public_url(url)
    if not key:
        raise NotFoundError("Job image not available")
    path = storage.resolve_existing_file(key=key)
    if path is None:
        raise NotFoundError("Job image not available")
    return path
