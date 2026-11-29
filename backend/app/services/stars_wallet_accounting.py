"""P4 authoritative Stars wallet ledger + reservations.

All balance/debt mutations go through helpers here (via ``ai_stars``) so the
``users`` row update and ``stars_wallet_transactions`` insert commit atomically.
"""

from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import ForbiddenError
from app.models.stars_wallet import StarsWalletReservation, StarsWalletTransaction
from app.models.user import User

_log = logging.getLogger(__name__)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def wallet_revision(user: User | Any) -> int:
    return int(getattr(user, "ai_stars_wallet_revision", 0) or 0)


def held_stars(db: Session, user_id: uuid.UUID) -> int:
    """Sum of outstanding held reservations (reduces available spend)."""
    total = db.scalar(
        select(func.coalesce(func.sum(StarsWalletReservation.amount), 0)).where(
            StarsWalletReservation.user_id == user_id,
            StarsWalletReservation.status == "held",
        )
    )
    return int(total or 0)


def available_stars(db: Session, locked: User) -> int:
    bal = int(locked.ai_stars or 0)
    return max(0, bal - held_stars(db, locked.id))


def find_txn_by_idempotency(
    db: Session, idempotency_key: str
) -> StarsWalletTransaction | None:
    return db.scalar(
        select(StarsWalletTransaction).where(
            StarsWalletTransaction.idempotency_key == idempotency_key
        )
    )


def find_reservation_by_idempotency(
    db: Session, idempotency_key: str
) -> StarsWalletReservation | None:
    return db.scalar(
        select(StarsWalletReservation)
        .where(StarsWalletReservation.idempotency_key == idempotency_key)
        .execution_options(populate_existing=True)
    )


def _append_txn(
    db: Session,
    *,
    locked: User,
    txn_type: str,
    amount_signed: int,
    balance_before: int,
    balance_after: int,
    debt_before: int,
    debt_after: int,
    wallet_revision_after: int,
    idempotency_key: str,
    feature: str | None = None,
    advertised_cost: int | None = None,
    charged_amount: int | None = None,
    logical_operation_id: str | None = None,
    exemption_reason: str | None = None,
    related_txn_id: uuid.UUID | None = None,
    related_ai_job_id: uuid.UUID | None = None,
    related_purchase_id: uuid.UUID | None = None,
    related_reward_payout_key: str | None = None,
    related_admin_grant_id: uuid.UUID | None = None,
    related_iap_adjustment_id: uuid.UUID | None = None,
    related_reservation_id: uuid.UUID | None = None,
    reason: str | None = None,
    meta: dict[str, Any] | None = None,
) -> StarsWalletTransaction:
    row = StarsWalletTransaction(
        id=uuid.uuid4(),
        user_id=locked.id,
        txn_type=txn_type,
        feature=feature,
        amount_signed=int(amount_signed),
        advertised_cost=advertised_cost,
        charged_amount=charged_amount,
        balance_before=int(balance_before),
        balance_after=int(balance_after),
        debt_before=int(debt_before),
        debt_after=int(debt_after),
        wallet_revision_after=int(wallet_revision_after),
        logical_operation_id=logical_operation_id,
        idempotency_key=idempotency_key,
        exemption_reason=exemption_reason,
        related_txn_id=related_txn_id,
        related_ai_job_id=related_ai_job_id,
        related_purchase_id=related_purchase_id,
        related_reward_payout_key=related_reward_payout_key,
        related_admin_grant_id=related_admin_grant_id,
        related_iap_adjustment_id=related_iap_adjustment_id,
        related_reservation_id=related_reservation_id,
        reason=reason,
        meta=meta,
    )
    db.add(row)
    db.flush()
    return row


def apply_wallet_update(
    db: Session,
    locked: User,
    user: User,
    *,
    new_balance: int,
    new_debt: int,
) -> int:
    """Persist wallet columns and bump revision. Returns new revision."""
    rev = int(getattr(locked, "ai_stars_wallet_revision", 0) or 0) + 1
    db.execute(
        update(User)
        .where(User.id == locked.id)
        .values(
            ai_stars=int(new_balance),
            ai_stars_iap_debt=int(new_debt),
            ai_stars_wallet_revision=rev,
        )
    )
    locked.ai_stars = int(new_balance)
    locked.ai_stars_iap_debt = int(new_debt)
    locked.ai_stars_wallet_revision = rev
    user.ai_stars = int(new_balance)
    user.ai_stars_iap_debt = int(new_debt)
    user.ai_stars_wallet_revision = rev
    return rev


@dataclass(frozen=True)
class LedgerMutationResult:
    balance: int
    debt: int
    revision: int
    txn: StarsWalletTransaction | None
    already_applied: bool = False


def require_idempotency_key(idempotency_key: str | None, *, label: str) -> str:
    key = (idempotency_key or "").strip()
    if not key:
        raise ForbiddenError(f"Stars {label} requires a stable source-event idempotency key")
    if key.endswith(":none") or ":none:" in key or key.endswith(":None"):
        raise ForbiddenError(f"Stars {label} idempotency key must not use a shared :none identity")
    return key


# Persisted on AIJob.input_data / TechpackAIRun.request so capture/release/cancel
# always use the same identity that was reserved (never re-derive from job.id alone).
STARS_RESERVATION_KEY_FIELD = "stars_reservation_key"
STARS_RESERVATION_DURABLE_ID_FIELD = "stars_reservation_durable_id"


def reservation_key(*, feature: str, user_id: uuid.UUID, durable_id: str) -> str:
    """Build a unique reservation key. ``durable_id`` must identify one billable op."""
    did = (durable_id or "").strip()
    if not did or did.lower() == "none":
        raise ForbiddenError("Stars reservation requires a durable operation identity")
    return f"stars_res:{feature}:{user_id}:{did}"


def stamp_reservation_identity(
    data: dict[str, Any] | None,
    *,
    res_key: str,
    durable_id: str,
) -> dict[str, Any]:
    """Return a copy of ``data`` with the exact reservation identity persisted."""
    out = dict(data) if isinstance(data, dict) else {}
    key = require_idempotency_key(res_key, label="reservation")
    did = (durable_id or "").strip()
    if not did or did.lower() == "none":
        raise ForbiddenError("Stars reservation requires a durable operation identity")
    out[STARS_RESERVATION_KEY_FIELD] = key
    out[STARS_RESERVATION_DURABLE_ID_FIELD] = did
    return out


def reservation_key_from_payload(data: dict[str, Any] | None) -> str | None:
    """Exact reserved key from a stamped job/run payload, if present."""
    if not isinstance(data, dict):
        return None
    raw = data.get(STARS_RESERVATION_KEY_FIELD)
    if isinstance(raw, str) and raw.strip():
        return raw.strip()
    return None


def is_p4_reservation_stamped(data: dict[str, Any] | None) -> bool:
    if not isinstance(data, dict):
        return False
    if reservation_key_from_payload(data):
        return True
    durable = data.get(STARS_RESERVATION_DURABLE_ID_FIELD)
    return isinstance(durable, str) and bool(durable.strip())


def record_and_mutate(
    db: Session,
    locked: User,
    user: User,
    *,
    txn_type: str,
    amount_signed: int,
    new_balance: int,
    new_debt: int,
    idempotency_key: str,
    feature: str | None = None,
    advertised_cost: int | None = None,
    charged_amount: int | None = None,
    logical_operation_id: str | None = None,
    exemption_reason: str | None = None,
    related_txn_id: uuid.UUID | None = None,
    related_ai_job_id: uuid.UUID | None = None,
    related_purchase_id: uuid.UUID | None = None,
    related_reward_payout_key: str | None = None,
    related_admin_grant_id: uuid.UUID | None = None,
    related_iap_adjustment_id: uuid.UUID | None = None,
    related_reservation_id: uuid.UUID | None = None,
    reason: str | None = None,
    meta: dict[str, Any] | None = None,
    skip_balance_write: bool = False,
) -> LedgerMutationResult:
    """Idempotent mutate + ledger append under an already-locked wallet row.

    Wallet column update and ledger insert share one SAVEPOINT so an idempotency
    conflict rolls both back together (no orphan balance write).
    """
    key = require_idempotency_key(idempotency_key, label=txn_type)
    existing = find_txn_by_idempotency(db, key)
    if existing is not None:
        return LedgerMutationResult(
            balance=int(locked.ai_stars or 0),
            debt=int(getattr(locked, "ai_stars_iap_debt", 0) or 0),
            revision=wallet_revision(locked),
            txn=existing,
            already_applied=True,
        )

    bal_before = int(locked.ai_stars or 0)
    debt_before = max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0))
    bal_after = bal_before if skip_balance_write else int(new_balance)
    debt_after = debt_before if skip_balance_write else int(new_debt)

    try:
        with db.begin_nested():
            # Re-check inside savepoint against concurrent inserters.
            existing_inner = find_txn_by_idempotency(db, key)
            if existing_inner is not None:
                return LedgerMutationResult(
                    balance=int(locked.ai_stars or 0),
                    debt=int(getattr(locked, "ai_stars_iap_debt", 0) or 0),
                    revision=wallet_revision(locked),
                    txn=existing_inner,
                    already_applied=True,
                )
            rev = apply_wallet_update(
                db, locked, user, new_balance=bal_after, new_debt=debt_after
            )
            txn = _append_txn(
                db,
                locked=locked,
                txn_type=txn_type,
                amount_signed=amount_signed,
                balance_before=bal_before,
                balance_after=bal_after,
                debt_before=debt_before,
                debt_after=debt_after,
                wallet_revision_after=rev,
                idempotency_key=key,
                feature=feature,
                advertised_cost=advertised_cost,
                charged_amount=charged_amount,
                logical_operation_id=logical_operation_id,
                exemption_reason=exemption_reason,
                related_txn_id=related_txn_id,
                related_ai_job_id=related_ai_job_id,
                related_purchase_id=related_purchase_id,
                related_reward_payout_key=related_reward_payout_key,
                related_admin_grant_id=related_admin_grant_id,
                related_iap_adjustment_id=related_iap_adjustment_id,
                related_reservation_id=related_reservation_id,
                reason=reason,
                meta=meta,
            )
    except IntegrityError:
        # Savepoint rolled back — re-load wallet columns from DB into identity map.
        fresh = db.scalar(
            select(User)
            .where(User.id == locked.id)
            .execution_options(populate_existing=True)
        )
        if fresh is not None:
            user.ai_stars = int(fresh.ai_stars or 0)
            user.ai_stars_iap_debt = max(
                0, int(getattr(fresh, "ai_stars_iap_debt", 0) or 0)
            )
            user.ai_stars_wallet_revision = wallet_revision(fresh)
        existing = find_txn_by_idempotency(db, key)
        if existing is not None:
            return LedgerMutationResult(
                balance=int(getattr(fresh or locked, "ai_stars", 0) or 0),
                debt=max(
                    0, int(getattr(fresh or locked, "ai_stars_iap_debt", 0) or 0)
                ),
                revision=wallet_revision(fresh or locked),
                txn=existing,
                already_applied=True,
            )
        raise

    return LedgerMutationResult(
        balance=bal_after,
        debt=debt_after,
        revision=wallet_revision(locked),
        txn=txn,
        already_applied=False,
    )


def reconcile_wallet_to_ledger(db: Session, user_id: uuid.UUID) -> dict[str, Any]:
    """Exact balance/debt check: last ledger row afters must match ``users`` columns."""
    locked = db.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if locked is None:
        raise ForbiddenError("Account not found")
    last = db.scalar(
        select(StarsWalletTransaction)
        .where(StarsWalletTransaction.user_id == user_id)
        .order_by(
            StarsWalletTransaction.wallet_revision_after.desc(),
            StarsWalletTransaction.created_at.desc(),
        )
        .limit(1)
    )
    bal = int(locked.ai_stars or 0)
    debt = max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0))
    rev = wallet_revision(locked)
    if last is None:
        return {
            "ok": bal == 0 and debt == 0 and rev == 0,
            "balance": bal,
            "debt": debt,
            "revision": rev,
            "ledger": None,
        }
    ok = (
        int(last.balance_after) == bal
        and int(last.debt_after) == debt
        and int(last.wallet_revision_after) == rev
    )
    return {
        "ok": ok,
        "balance": bal,
        "debt": debt,
        "revision": rev,
        "ledger_balance_after": int(last.balance_after),
        "ledger_debt_after": int(last.debt_after),
        "ledger_revision": int(last.wallet_revision_after),
        "ledger_idempotency_key": last.idempotency_key,
    }


@dataclass(frozen=True)
class ReservationResult:
    reservation: StarsWalletReservation
    available_after: int
    already_held: bool
    unlimited: bool
    revision: int


def reserve_stars(
    db: Session,
    locked: User,
    user: User,
    *,
    feature: str,
    amount: int,
    idempotency_key: str,
    logical_operation_id: str | None = None,
    ai_job_id: uuid.UUID | None = None,
    unlimited: bool = False,
) -> ReservationResult:
    """Hold Stars against available balance (does not reduce ``ai_stars`` yet)."""
    existing = find_reservation_by_idempotency(db, idempotency_key)
    if existing is not None:
        return ReservationResult(
            reservation=existing,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=unlimited,
            revision=wallet_revision(locked),
        )

    need = max(0, int(amount))
    if unlimited or need <= 0:
        # Zero-amount reservation for unlimited / free paths — still tracks lifecycle.
        res = StarsWalletReservation(
            id=uuid.uuid4(),
            user_id=locked.id,
            feature=str(feature),
            amount=0,
            status="held",
            logical_operation_id=logical_operation_id,
            idempotency_key=idempotency_key,
            ai_job_id=ai_job_id,
        )
        db.add(res)
        db.flush()
        hold_key = f"reservation_hold:{idempotency_key}"
        mut = record_and_mutate(
            db,
            locked,
            user,
            txn_type="reservation_hold",
            amount_signed=0,
            new_balance=int(locked.ai_stars or 0),
            new_debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
            idempotency_key=hold_key,
            feature=str(feature),
            advertised_cost=need,
            charged_amount=0,
            logical_operation_id=logical_operation_id,
            related_ai_job_id=ai_job_id,
            related_reservation_id=res.id,
            exemption_reason="unlimited" if unlimited else "zero_cost",
            reason="reservation_hold",
            skip_balance_write=False,
            meta={"unlimited": unlimited},
        )
        # Revision bumped by record_and_mutate even for zero-amount holds so FE can order.
        res.ledger_hold_txn_id = mut.txn.id if mut.txn else None
        return ReservationResult(
            reservation=res,
            available_after=available_stars(db, locked),
            already_held=False,
            unlimited=unlimited,
            revision=mut.revision,
        )

    avail = available_stars(db, locked)
    if avail < need:
        label = str(feature)
        raise ForbiddenError(
            f"Not enough Stars for {label} (need {need}, available {avail}). "
            "Buy a Stars package when the shop opens, or use your starter Stars."
        )

    res = StarsWalletReservation(
        id=uuid.uuid4(),
        user_id=locked.id,
        feature=str(feature),
        amount=need,
        status="held",
        logical_operation_id=logical_operation_id,
        idempotency_key=idempotency_key,
        ai_job_id=ai_job_id,
    )
    db.add(res)
    db.flush()
    hold_key = f"reservation_hold:{idempotency_key}"
    mut = record_and_mutate(
        db,
        locked,
        user,
        txn_type="reservation_hold",
        amount_signed=0,  # hold does not move balance; availability shrinks via reservation
        new_balance=int(locked.ai_stars or 0),
        new_debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
        idempotency_key=hold_key,
        feature=str(feature),
        advertised_cost=need,
        charged_amount=0,
        logical_operation_id=logical_operation_id,
        related_ai_job_id=ai_job_id,
        related_reservation_id=res.id,
        reason="reservation_hold",
        meta={"held_amount": need},
    )
    res.ledger_hold_txn_id = mut.txn.id if mut.txn else None
    _log.info(
        "stars_reservation_held user_id=%s amount=%s feature=%s key=%s available=%s",
        locked.id,
        need,
        feature,
        idempotency_key,
        available_stars(db, locked),
    )
    return ReservationResult(
        reservation=res,
        available_after=available_stars(db, locked),
        already_held=False,
        unlimited=False,
        revision=mut.revision,
    )


def release_reservation(
    db: Session,
    locked: User,
    user: User,
    *,
    reservation: StarsWalletReservation,
    reason: str = "released",
) -> ReservationResult:
    if reservation.status in {"released", "expired"}:
        return ReservationResult(
            reservation=reservation,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=reservation.amount == 0,
            revision=wallet_revision(locked),
        )
    if reservation.status == "captured":
        # Never refund a captured (delivered) charge via release.
        return ReservationResult(
            reservation=reservation,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=False,
            revision=wallet_revision(locked),
        )

    reservation.status = "released"
    reservation.released_at = _utcnow()
    release_key = f"reservation_release:{reservation.idempotency_key}"
    mut = record_and_mutate(
        db,
        locked,
        user,
        txn_type="reservation_release",
        amount_signed=0,
        new_balance=int(locked.ai_stars or 0),
        new_debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
        idempotency_key=release_key,
        feature=reservation.feature,
        advertised_cost=int(reservation.amount),
        charged_amount=0,
        logical_operation_id=reservation.logical_operation_id,
        related_ai_job_id=reservation.ai_job_id,
        related_reservation_id=reservation.id,
        related_txn_id=reservation.ledger_hold_txn_id,
        reason=reason,
    )
    reservation.ledger_settle_txn_id = mut.txn.id if mut.txn else None
    return ReservationResult(
        reservation=reservation,
        available_after=available_stars(db, locked),
        already_held=False,
        unlimited=reservation.amount == 0,
        revision=mut.revision,
    )


def capture_reservation(
    db: Session,
    locked: User,
    user: User,
    *,
    reservation: StarsWalletReservation,
    unlimited: bool = False,
) -> LedgerMutationResult:
    """Convert a held reservation into a durable debit (or exemption)."""
    if reservation.status == "captured":
        existing = find_txn_by_idempotency(
            db, f"reservation_capture:{reservation.idempotency_key}"
        )
        return LedgerMutationResult(
            balance=int(locked.ai_stars or 0),
            debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
            revision=wallet_revision(locked),
            txn=existing,
            already_applied=True,
        )
    if reservation.status != "held":
        raise ForbiddenError("Stars reservation is not held")

    cost = int(reservation.amount)
    bal = int(locked.ai_stars or 0)
    debt = max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0))
    capture_key = f"reservation_capture:{reservation.idempotency_key}"

    if unlimited or cost <= 0:
        mut = record_and_mutate(
            db,
            locked,
            user,
            txn_type="exemption" if unlimited else "reservation_capture",
            amount_signed=0,
            new_balance=bal,
            new_debt=debt,
            idempotency_key=capture_key,
            feature=reservation.feature,
            advertised_cost=cost if cost > 0 else feature_cost_safe(reservation.feature),
            charged_amount=0,
            logical_operation_id=reservation.logical_operation_id,
            related_ai_job_id=reservation.ai_job_id,
            related_reservation_id=reservation.id,
            related_txn_id=reservation.ledger_hold_txn_id,
            exemption_reason="unlimited" if unlimited else "zero_cost",
            reason="reservation_capture",
        )
        reservation.status = "captured"
        reservation.captured_at = _utcnow()
        reservation.ledger_settle_txn_id = mut.txn.id if mut.txn else None
        return mut

    if bal < cost:
        raise ForbiddenError(
            f"Not enough Stars for {reservation.feature} (need {cost}, you have {bal})."
        )
    new_bal = bal - cost
    mut = record_and_mutate(
        db,
        locked,
        user,
        txn_type="debit",
        amount_signed=-cost,
        new_balance=new_bal,
        new_debt=debt,
        idempotency_key=capture_key,
        feature=reservation.feature,
        advertised_cost=cost,
        charged_amount=cost,
        logical_operation_id=reservation.logical_operation_id,
        related_ai_job_id=reservation.ai_job_id,
        related_reservation_id=reservation.id,
        related_txn_id=reservation.ledger_hold_txn_id,
        reason="reservation_capture",
    )
    # Also stamp a capture marker type for audits that filter by reservation_capture.
    # Primary durable debit is the ``debit`` row above (amount_signed=-cost).
    reservation.status = "captured"
    reservation.captured_at = _utcnow()
    reservation.ledger_settle_txn_id = mut.txn.id if mut.txn else None
    return mut


def feature_cost_safe(feature: str) -> int:
    from app.services import ai_stars

    return int(ai_stars.feature_cost(feature))


def recover_abandoned_stars_reservations(
    db: Session,
    *,
    older_than_seconds: int = 3600,
    limit: int = 50,
) -> int:
    """Release stranded holds after crash / abandoned sync work.

    Covers all billable features:
    - AI jobs (magic / try-on / fitting / croquis): release when terminal failed
      or completed-with-settlement but hold still ``held``.
    - Fabric (no job): release held rows older than TTL.
    - PDF techpack runs: release when run is failed / reconciliation / missing.
    """
    from datetime import timedelta

    from app.models.ai_job import AIJob

    cutoff = _utcnow() - timedelta(seconds=max(60, int(older_than_seconds)))
    held = (
        db.query(StarsWalletReservation)
        .filter(
            StarsWalletReservation.status == "held",
            StarsWalletReservation.created_at < cutoff,
        )
        .order_by(StarsWalletReservation.created_at.asc())
        .limit(max(1, int(limit)))
        .all()
    )
    released = 0
    for res in held:
        user = db.get(User, res.user_id)
        if user is None:
            continue
        locked = db.scalar(
            select(User)
            .where(User.id == user.id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if locked is None:
            continue
        should_release = False
        reason = "abandoned_recovery"

        job = None
        if res.ai_job_id is not None:
            job = db.get(AIJob, res.ai_job_id)
        if job is None and res.feature in {"magic", "fitting_room", "croquis"}:
            # Fallback: find job that stamped this exact reservation key.
            job = db.scalars(
                select(AIJob)
                .where(
                    AIJob.user_id == res.user_id,
                    AIJob.input_data[STARS_RESERVATION_KEY_FIELD].astext
                    == res.idempotency_key,
                )
                .order_by(AIJob.created_at.desc())
                .limit(1)
            ).first()
        if job is not None or res.ai_job_id is not None:
            if job is None:
                should_release = True
                reason = "abandoned_missing_job"
            elif job.status in {"failed", "cancelled"}:
                should_release = True
                reason = "abandoned_failed_job"
            elif job.status == "completed":
                result = job.result_data if isinstance(job.result_data, dict) else {}
                if result.get("stars_debited") is True:
                    should_release = True
                    reason = "abandoned_already_settled"
            # queued/claimed/running — leave for the live worker unless extremely old
            elif job.status in {"queued", "claimed", "running"}:
                stale = _utcnow() - timedelta(seconds=max(7200, int(older_than_seconds) * 2))
                if res.created_at < stale:
                    should_release = True
                    reason = "abandoned_stale_inflight"
        elif res.feature == "fabric":
            should_release = True
            reason = "abandoned_fabric_hold"
        elif res.feature == "pdf":
            from app.models.techpack_ai_run import TechpackAIRun

            run = None
            if res.logical_operation_id:
                try:
                    run_id = uuid.UUID(str(res.logical_operation_id))
                    run = db.get(TechpackAIRun, run_id)
                except (TypeError, ValueError):
                    run = None
            if run is None:
                should_release = True
                reason = "abandoned_missing_pdf_run"
            elif run.status in {"failed", "reconciliation_required", "cancelled"}:
                should_release = True
                reason = "abandoned_failed_pdf_run"
            elif run.status == "completed":
                req = run.request if isinstance(run.request, dict) else {}
                if req.get("stars_debited") is True:
                    should_release = True
                    reason = "abandoned_already_settled_pdf"
        else:
            # Unknown feature without job — fail closed by releasing old holds.
            should_release = True
            reason = "abandoned_orphan_hold"

        if not should_release:
            continue
        release_reservation(
            db, locked, user, reservation=res, reason=reason
        )
        released += 1
    if released:
        _log.info("stars_reservation_recovery released=%s", released)
    return released
