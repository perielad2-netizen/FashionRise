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


def lock_reservation_by_idempotency(
    db: Session, idempotency_key: str
) -> StarsWalletReservation | None:
    """Re-read a reservation under FOR UPDATE (caller must hold the wallet lock)."""
    return db.scalar(
        select(StarsWalletReservation)
        .where(StarsWalletReservation.idempotency_key == idempotency_key)
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def lock_reservation_by_id(
    db: Session, reservation_id: uuid.UUID
) -> StarsWalletReservation | None:
    return db.scalar(
        select(StarsWalletReservation)
        .where(StarsWalletReservation.id == reservation_id)
        .with_for_update()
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


def _write_hold_ledger(
    db: Session,
    locked: User,
    user: User,
    *,
    res: StarsWalletReservation,
    need: int,
    unlimited: bool,
    hold_idempotency_key: str,
    meta: dict[str, Any] | None = None,
) -> LedgerMutationResult:
    return record_and_mutate(
        db,
        locked,
        user,
        txn_type="reservation_hold",
        amount_signed=0,
        new_balance=int(locked.ai_stars or 0),
        new_debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
        idempotency_key=hold_idempotency_key,
        feature=str(res.feature),
        advertised_cost=need,
        charged_amount=0,
        logical_operation_id=res.logical_operation_id,
        related_ai_job_id=res.ai_job_id,
        related_reservation_id=res.id,
        exemption_reason=(
            "unlimited" if unlimited else ("zero_cost" if need <= 0 else None)
        ),
        reason="reservation_hold",
        meta=meta or ({"unlimited": unlimited} if unlimited else {"held_amount": need}),
    )


def reacquire_released_reservation(
    db: Session,
    locked: User,
    user: User,
    *,
    reservation: StarsWalletReservation,
    amount: int,
    unlimited: bool = False,
    ai_job_id: uuid.UUID | None = None,
) -> ReservationResult:
    """Restore a released/expired hold for authorized retry / smart fallback.

    Same idempotency_key is preserved so stamped jobs keep settling against one
    logical reservation identity. Appends a new ``reservation_hold`` ledger row.
    """
    # Re-read under row lock — never reopen a captured delivery.
    fresh = lock_reservation_by_id(db, reservation.id)
    if fresh is None:
        raise ForbiddenError("Stars reservation not found")
    if fresh.status == "held":
        return ReservationResult(
            reservation=fresh,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=unlimited or fresh.amount == 0,
            revision=wallet_revision(locked),
        )
    if fresh.status == "captured":
        return ReservationResult(
            reservation=fresh,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=False,
            revision=wallet_revision(locked),
        )
    if fresh.status not in {"released", "expired"}:
        raise ForbiddenError("Stars reservation cannot be reacquired")

    need = max(0, int(amount))
    if not unlimited and need > 0:
        avail = available_stars(db, locked)
        if avail < need:
            raise ForbiddenError(
                f"Not enough Stars for {fresh.feature} (need {need}, available {avail}). "
                "Buy a Stars package when the shop opens, or use your starter Stars."
            )

    fresh.status = "held"
    fresh.amount = 0 if unlimited else need
    fresh.released_at = None
    fresh.captured_at = None
    fresh.ledger_settle_txn_id = None
    if ai_job_id is not None:
        fresh.ai_job_id = ai_job_id
    db.add(fresh)
    # autoflush is False in app sessions — persist held status before callers continue.
    db.flush()

    reacq_key = f"reservation_hold:{fresh.idempotency_key}:reacq:{uuid.uuid4().hex[:12]}"
    mut = _write_hold_ledger(
        db,
        locked,
        user,
        res=fresh,
        need=int(fresh.amount),
        unlimited=unlimited,
        hold_idempotency_key=reacq_key,
        meta={"reacquired": True, "held_amount": int(fresh.amount)},
    )
    fresh.ledger_hold_txn_id = mut.txn.id if mut.txn else None
    _log.info(
        "stars_reservation_reacquired user_id=%s amount=%s feature=%s key=%s",
        locked.id,
        fresh.amount,
        fresh.feature,
        fresh.idempotency_key,
    )
    return ReservationResult(
        reservation=fresh,
        available_after=available_stars(db, locked),
        already_held=False,
        unlimited=unlimited or fresh.amount == 0,
        revision=mut.revision,
    )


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
    """Hold Stars against available balance (does not reduce ``ai_stars`` yet).

    Idempotent on ``idempotency_key`` while ``held`` / ``captured``. Authorized
    retry and smart-fallback paths that share the same key reacquire a prior
    ``released`` / ``expired`` hold instead of inventing a new identity.
    """
    existing = lock_reservation_by_idempotency(db, idempotency_key)
    if existing is not None:
        if existing.status in {"held", "captured"}:
            return ReservationResult(
                reservation=existing,
                available_after=available_stars(db, locked),
                already_held=True,
                unlimited=unlimited or existing.amount == 0,
                revision=wallet_revision(locked),
            )
        if existing.status in {"released", "expired"}:
            return reacquire_released_reservation(
                db,
                locked,
                user,
                reservation=existing,
                amount=amount,
                unlimited=unlimited,
                ai_job_id=ai_job_id,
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
        mut = _write_hold_ledger(
            db,
            locked,
            user,
            res=res,
            need=need,
            unlimited=unlimited,
            hold_idempotency_key=hold_key,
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
    mut = _write_hold_ledger(
        db,
        locked,
        user,
        res=res,
        need=need,
        unlimited=False,
        hold_idempotency_key=hold_key,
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
    # Always re-read under row lock so capture racing recovery cannot be undone.
    fresh = lock_reservation_by_id(db, reservation.id)
    if fresh is None:
        return ReservationResult(
            reservation=reservation,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=reservation.amount == 0,
            revision=wallet_revision(locked),
        )
    if fresh.status in {"released", "expired"}:
        return ReservationResult(
            reservation=fresh,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=fresh.amount == 0,
            revision=wallet_revision(locked),
        )
    if fresh.status == "captured":
        # Never refund a captured (delivered) charge via release.
        return ReservationResult(
            reservation=fresh,
            available_after=available_stars(db, locked),
            already_held=True,
            unlimited=False,
            revision=wallet_revision(locked),
        )

    fresh.status = "released"
    fresh.released_at = _utcnow()
    db.add(fresh)
    db.flush()
    # Unique per release attempt so a later reacquire+release can settle again.
    release_key = (
        f"reservation_release:{fresh.idempotency_key}:{uuid.uuid4().hex[:12]}"
    )
    mut = record_and_mutate(
        db,
        locked,
        user,
        txn_type="reservation_release",
        amount_signed=0,
        new_balance=int(locked.ai_stars or 0),
        new_debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
        idempotency_key=release_key,
        feature=fresh.feature,
        advertised_cost=int(fresh.amount),
        charged_amount=0,
        logical_operation_id=fresh.logical_operation_id,
        related_ai_job_id=fresh.ai_job_id,
        related_reservation_id=fresh.id,
        related_txn_id=fresh.ledger_hold_txn_id,
        reason=reason,
    )
    fresh.ledger_settle_txn_id = mut.txn.id if mut.txn else None
    db.add(fresh)
    db.flush()
    return ReservationResult(
        reservation=fresh,
        available_after=available_stars(db, locked),
        already_held=False,
        unlimited=fresh.amount == 0,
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
    fresh = lock_reservation_by_id(db, reservation.id)
    if fresh is None:
        raise ForbiddenError("Stars reservation not found")
    reservation = fresh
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
        db.add(reservation)
        db.flush()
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
    db.add(reservation)
    db.flush()
    return mut


def feature_cost_safe(feature: str) -> int:
    from app.services import ai_stars

    return int(ai_stars.feature_cost(feature))


def _linked_ai_jobs_for_reservation(db: Session, res: StarsWalletReservation) -> list[Any]:
    """All AI jobs that share this reservation identity (dual / smart / retries)."""
    from app.models.ai_job import AIJob

    by_id: dict[uuid.UUID, Any] = {}
    if res.ai_job_id is not None:
        linked = db.get(AIJob, res.ai_job_id)
        if linked is not None:
            by_id[linked.id] = linked

    stamped = db.scalars(
        select(AIJob).where(
            AIJob.user_id == res.user_id,
            AIJob.input_data[STARS_RESERVATION_KEY_FIELD].astext == res.idempotency_key,
        )
    ).all()
    for job in stamped:
        by_id[job.id] = job

    # Dual Magic / smart siblings share logical_operation_id even when only one
    # side was linked on the reservation row.
    op = (res.logical_operation_id or "").strip()
    if op:
        by_magic = db.scalars(
            select(AIJob).where(
                AIJob.user_id == res.user_id,
                AIJob.job_type.in_(
                    ("sketch_polish", "personal_try_on", "fitting_room_try_on")
                ),
                AIJob.input_data["magic_operation_id"].astext == op,
            )
        ).all()
        for job in by_magic:
            by_id[job.id] = job
        by_smart = db.scalars(
            select(AIJob).where(
                AIJob.user_id == res.user_id,
                AIJob.job_type == "personal_try_on",
                AIJob.input_data["smart_pipeline"]["smart_operation_id"].astext == op,
            )
        ).all()
        for job in by_smart:
            by_id[job.id] = job
    return list(by_id.values())


def _jobs_indicate_safe_release(jobs: list[Any]) -> tuple[bool, str]:
    """Decide whether a held reservation is safe to release given all linked jobs.

    Never releases while any linked job is genuinely active (queued/claimed/running).
    """
    if not jobs:
        return True, "abandoned_missing_job"

    active = {"queued", "claimed", "running"}
    if any(str(j.status or "") in active for j in jobs):
        return False, "active_linked_job"

    terminal_fail = {"failed", "cancelled"}

    # Any successful settled delivery → orphan hold may be released (capture
    # already spent the Stars, or legacy debit stamped stars_debited).
    for job in jobs:
        if str(job.status or "") != "completed":
            continue
        result = job.result_data if isinstance(job.result_data, dict) else {}
        if result.get("stars_debited") is True:
            return True, "abandoned_already_settled"

    # All linked jobs terminal without settlement (failed/cancelled) → release.
    if all(str(j.status or "") in terminal_fail for j in jobs):
        return True, "abandoned_failed_job"

    # Dual / smart: one side completed unsettle + other side(s) failed — operation
    # can never fully succeed, so the hold is abandoned.
    statuses = [str(j.status or "") for j in jobs]
    if any(s == "completed" for s in statuses) and any(
        s in terminal_fail for s in statuses
    ):
        if all(s in terminal_fail or s == "completed" for s in statuses):
            return True, "abandoned_partial_failed_op"

    # All completed without debit yet — leave for live settle path.
    return False, "awaiting_settlement"


def recover_abandoned_stars_reservations(
    db: Session,
    *,
    older_than_seconds: int = 3600,
    limit: int = 50,
) -> int:
    """Release stranded holds after crash / abandoned sync work.

    Safety rules (PM):
    - Re-read reservation status under the wallet + row lock before any release.
    - Consider **all** linked jobs (stamped key, ai_job_id, logical op siblings).
    - Never release ``captured`` reservations.
    - Never release while any linked job is genuinely active.
    """
    from datetime import timedelta

    cutoff = _utcnow() - timedelta(seconds=max(60, int(older_than_seconds)))
    candidates = (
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
    for candidate in candidates:
        user = db.get(User, candidate.user_id)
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

        # Critical: re-read status under locks — a concurrent capture must win.
        res = lock_reservation_by_id(db, candidate.id)
        if res is None or res.status != "held":
            continue

        should_release = False
        reason = "abandoned_recovery"

        jobs = _linked_ai_jobs_for_reservation(db, res)
        if jobs or res.ai_job_id is not None or res.feature in {
            "magic",
            "fitting_room",
            "croquis",
        }:
            should_release, reason = _jobs_indicate_safe_release(jobs)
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
            # Active / in-progress PDF — never release.
        else:
            should_release = True
            reason = "abandoned_orphan_hold"

        if not should_release:
            continue
        # release_reservation re-checks captured under row lock again.
        outcome = release_reservation(
            db, locked, user, reservation=res, reason=reason
        )
        if outcome.reservation.status == "released" and not outcome.already_held:
            released += 1
    if released:
        _log.info("stars_reservation_recovery released=%s", released)
    return released
