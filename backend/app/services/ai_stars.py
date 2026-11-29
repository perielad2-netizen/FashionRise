"""Per-user AI Stars wallet — spend gate for FashionRise AI features.

Costs (defaults):
  magic=10, croquis=10, pdf=50, fabric=5, try_on_person=20, fitting_room=10
New accounts start with ``AI_STARS_STARTING_BALANCE`` (default 10).
Owner emails in ``AI_STARS_UNLIMITED_EMAILS`` never debit, unless listed in
``AI_STARS_FINITE_OVERRIDE_EMAILS`` (temporary purchase-test override).
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Literal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.models.user import User

_log = logging.getLogger(__name__)

Feature = Literal["magic", "croquis", "pdf", "fabric", "try_on_person", "fitting_room"]

_FEATURE_LABELS: dict[str, str] = {
    "magic": "Magic",
    "croquis": "Create Croquis",
    "pdf": "Create PDF",
    "fabric": "Create Fabric",
    "try_on_person": "Try On Person",
    "fitting_room": "Fitting Room",
}


def starting_balance() -> int:
    return max(0, int(get_settings().ai_stars_starting_balance))


def feature_cost(feature: Feature | str) -> int:
    settings = get_settings()
    mapping = {
        "magic": int(settings.ai_stars_magic_cost),
        "croquis": int(settings.ai_stars_croquis_cost),
        "pdf": int(settings.ai_stars_pdf_cost),
        "fabric": int(settings.ai_stars_fabric_cost),
        "try_on_person": int(settings.ai_stars_try_on_person_cost),
        "fitting_room": int(settings.ai_stars_fitting_room_cost),
    }
    return max(0, mapping.get(str(feature), 0))


def magic_cost() -> int:
    return feature_cost("magic")


def try_on_person_cost() -> int:
    """Flat Stars per successful Try On Person look (Magic prep + Model B fit)."""
    return feature_cost("try_on_person")


def fitting_room_cost() -> int:
    """Flat Stars per successful Fitting Room try-on (not per garment in the image)."""
    return feature_cost("fitting_room")


def cost_catalog() -> dict[str, int]:
    return {
        "magic": feature_cost("magic"),
        "croquis": feature_cost("croquis"),
        "pdf": feature_cost("pdf"),
        "fabric": feature_cost("fabric"),
        "try_on_person": feature_cost("try_on_person"),
        "fitting_room": feature_cost("fitting_room"),
    }


def _email_set(raw: str | None) -> set[str]:
    text = (raw or "").strip()
    if not text:
        return set()
    return {part.strip().lower() for part in text.split(",") if part.strip()}


def _unlimited_emails() -> set[str]:
    return _email_set(get_settings().ai_stars_unlimited_emails)


def _finite_override_emails() -> set[str]:
    """Accounts forced onto a real finite wallet (purchase testing)."""
    return _email_set(get_settings().ai_stars_finite_override_emails)


def email_has_finite_override(email: str | None) -> bool:
    return (email or "").strip().lower() in _finite_override_emails()


def email_has_unlimited_stars(email: str) -> bool:
    normalized = (email or "").strip().lower()
    if not normalized or normalized in _finite_override_emails():
        return False
    return normalized in _unlimited_emails()


def user_has_unlimited_stars(user: User | Any) -> bool:
    """Effective unlimited Stars — finite override wins over flag and email list.

    ``is_admin`` and other admin powers are independent of this Stars benefit.
    """
    email = str(getattr(user, "email", "") or "")
    if email_has_finite_override(email):
        return False
    if bool(getattr(user, "ai_stars_unlimited", False)):
        return True
    return email_has_unlimited_stars(email)


def reconcile_finite_override_db_flag(db: Session, user: User) -> bool:
    """Clear stale ``User.ai_stars_unlimited`` when finite override is in effect.

    Does **not** change privileges: effective spend already treats override emails
    as finite. Persisting ``False`` keeps ORM/UserRead paths aligned with
    ``user_has_unlimited_stars`` so clients never see a stale unlimited flag
    after a failed ``/auth/me`` refresh. Returns True when a row was updated.
    """
    email = str(getattr(user, "email", "") or "")
    if not email_has_finite_override(email):
        return False
    if not bool(getattr(user, "ai_stars_unlimited", False)):
        return False
    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        return False
    if not bool(locked.ai_stars_unlimited):
        user.ai_stars_unlimited = False
        return False
    locked.ai_stars_unlimited = False
    user.ai_stars_unlimited = False
    _log.info(
        "ai_stars_finite_override_flag_cleared user_id=%s email=%s",
        user.id,
        email.strip().lower(),
    )
    return True


def apply_new_user_stars(user: User) -> None:
    """Set starting wallet on a newly created User (before flush/commit)."""
    user.ai_stars = starting_balance()
    user.ai_stars_unlimited = email_has_unlimited_stars(user.email or "")
    if user.ai_stars_unlimited:
        user.ai_stars = max(user.ai_stars, 999_999)
    # Revision stays 0 until ``record_new_user_opening_balance`` after flush.


def record_new_user_opening_balance(db: Session, user: User) -> None:
    """Write the verified starter-Stars opening ledger row (after user.id exists)."""
    from app.services import stars_wallet_accounting as ledger

    if user.id is None:
        raise ForbiddenError("Cannot record opening balance before user id is assigned")
    key = f"opening_balance:new_user:{user.id}"
    if ledger.find_txn_by_idempotency(db, key) is not None:
        return
    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    bal = int(locked.ai_stars or 0)
    debt = max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0))
    ledger.record_and_mutate(
        db,
        locked,
        user,
        txn_type="opening_balance",
        amount_signed=0,
        new_balance=bal,
        new_debt=debt,
        idempotency_key=key,
        advertised_cost=bal,
        charged_amount=0,
        reason="new_user_starter_stars",
        meta={
            "source": "apply_new_user_stars",
            "ai_stars_unlimited": bool(user_has_unlimited_stars(user)),
            "starter": starting_balance(),
        },
    )


def public_balance(user: User, *, available: int | None = None) -> dict[str, Any]:
    unlimited = user_has_unlimited_stars(user)
    debt = int(getattr(user, "ai_stars_iap_debt", 0) or 0)
    bal = int(getattr(user, "ai_stars", 0) or 0)
    rev = int(getattr(user, "ai_stars_wallet_revision", 0) or 0)
    out: dict[str, Any] = {
        "ai_stars": bal,
        "ai_stars_unlimited": unlimited,
        "ai_stars_iap_debt": debt,
        "ai_stars_wallet_revision": rev,
        "ai_stars_magic_cost": feature_cost("magic"),
        "ai_stars_costs": cost_catalog(),
    }
    if available is not None:
        out["ai_stars_available"] = int(available)
    return out


def _lock_user_wallet(db: Session, user_id) -> User | None:
    """FOR UPDATE + populate_existing so identity-map User rows are not stale."""
    return db.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )


def assert_can_spend(db: Session, user: User, feature: Feature | str) -> None:
    """Raise if available Stars (balance − holds) cannot cover ``feature``."""
    if user_has_unlimited_stars(user):
        return
    cost = feature_cost(feature)
    if cost <= 0:
        return
    from app.services import stars_wallet_accounting as ledger

    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    available = ledger.available_stars(db, locked)
    if available < cost:
        label = _FEATURE_LABELS.get(str(feature), str(feature))
        raise ForbiddenError(
            f"Not enough Stars for {label} (need {cost}, available {available}). "
            "Buy a Stars package when the shop opens, or use your starter Stars."
        )


@dataclass(frozen=True)
class StarsCreditSplit:
    """Authoritative settlement from the locked wallet row at credit time."""

    balance: int
    amount: int
    settled_debt: int
    wallet_credit: int


def _txn_type_for_credit_reason(reason: str) -> str:
    if reason.startswith("admin_grant"):
        return "grant"
    if reason == "ai_cancel_refund":
        return "cancel_refund"
    if (
        reason.startswith("competition_")
        or reason.startswith("login_streak")
        or reason.startswith("fitting_room_designer")
        or reason.startswith("streak")
    ):
        return "reward"
    return "credit"


def credit_stars_split(
    db: Session,
    user: User,
    amount: int,
    *,
    reason: str = "iap",
    txn_type: str | None = None,
    feature: str | None = None,
    idempotency_key: str | None = None,
    logical_operation_id: str | None = None,
    related_purchase_id: Any = None,
    related_reward_payout_key: str | None = None,
    related_admin_grant_id: Any = None,
    related_ai_job_id: Any = None,
    related_iap_adjustment_id: Any = None,
) -> StarsCreditSplit:
    """Credit Stars under FOR UPDATE. Settled debt + wallet credit always equals amount."""
    from app.services import stars_wallet_accounting as ledger

    add = max(0, int(amount))
    if add <= 0:
        bal = int(getattr(user, "ai_stars", 0) or 0)
        return StarsCreditSplit(balance=bal, amount=0, settled_debt=0, wallet_credit=0)
    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    debt = max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0))
    settle = min(debt, add)
    new_debt = debt - settle
    remainder = add - settle
    new_balance = int(locked.ai_stars or 0) + remainder
    assert settle + remainder == add

    if not idempotency_key:
        raise ForbiddenError(
            "Stars credit requires a stable source-event idempotency key "
            "(purchase id, payout_key, grant key, or job id) — never balance-derived"
        )
    key = ledger.require_idempotency_key(idempotency_key, label="credit")
    mut = ledger.record_and_mutate(
        db,
        locked,
        user,
        txn_type=txn_type or _txn_type_for_credit_reason(reason),
        amount_signed=add,
        new_balance=new_balance,
        new_debt=new_debt,
        idempotency_key=key,
        feature=feature,
        advertised_cost=add,
        charged_amount=add,
        logical_operation_id=logical_operation_id,
        related_purchase_id=related_purchase_id,
        related_reward_payout_key=related_reward_payout_key,
        related_admin_grant_id=related_admin_grant_id,
        related_ai_job_id=related_ai_job_id,
        related_iap_adjustment_id=related_iap_adjustment_id,
        reason=reason,
        meta={"settled_debt": settle, "wallet_credit": remainder},
    )
    if settle > 0 and not mut.already_applied:
        settle_key = f"debt_settlement:{key}"
        if ledger.find_txn_by_idempotency(db, settle_key) is None:
            try:
                with db.begin_nested():
                    ledger._append_txn(
                        db,
                        locked=locked,
                        txn_type="debt_settlement",
                        amount_signed=0,
                        balance_before=mut.balance,
                        balance_after=mut.balance,
                        debt_before=debt,
                        debt_after=new_debt,
                        wallet_revision_after=mut.revision,
                        idempotency_key=settle_key,
                        feature=feature,
                        advertised_cost=settle,
                        charged_amount=settle,
                        logical_operation_id=logical_operation_id,
                        related_txn_id=mut.txn.id if mut.txn else None,
                        reason=reason,
                        meta={"settled_debt": settle},
                    )
            except Exception:  # noqa: BLE001 — companion audit only
                pass
    _log.info(
        "ai_stars_credited user_id=%s amount=%s settle_debt=%s remaining=%s debt=%s reason=%s rev=%s",
        user.id,
        add,
        settle,
        mut.balance,
        mut.debt,
        reason,
        mut.revision,
    )
    return StarsCreditSplit(
        balance=mut.balance,
        amount=add,
        settled_debt=settle,
        wallet_credit=remainder,
    )


def credit_stars(
    db: Session,
    user: User,
    amount: int,
    *,
    reason: str = "iap",
    **kwargs: Any,
) -> int:
    """Credit Stars after verified purchase. Settles outstanding IAP refund debt first.

    Policy: ``ai_stars`` never goes negative. ``ai_stars_iap_debt`` tracks Stars Apple
    refunded that were already spent. New credits offset debt before increasing balance.
    Returns the new spendable balance (not including debt).
    """
    return credit_stars_split(db, user, amount, reason=reason, **kwargs).balance


def apply_iap_clawback(
    db: Session,
    user: User,
    *,
    stars_to_recover: int,
    idempotency_key: str | None = None,
    related_iap_adjustment_id: Any = None,
    related_purchase_id: Any = None,
) -> tuple[int, int, int, int]:
    """Claw back Stars for a verified Apple/Google refund/revoke without negative balances.

    Returns ``(from_balance, added_to_debt, balance_after, debt_after)``.
    """
    from app.services import stars_wallet_accounting as ledger

    need = max(0, int(stars_to_recover))
    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    if not idempotency_key:
        raise ForbiddenError(
            "Stars clawback requires a stable source-event idempotency key "
            "(notification / adjustment id)"
        )
    balance = int(locked.ai_stars or 0)
    debt = max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0))
    # Preserve active holds so capture cannot fail into unpaid delivery.
    held = ledger.held_stars(db, locked.id)
    from_balance = min(max(0, balance - held), need)
    added_debt = need - from_balance
    new_balance = balance - from_balance
    new_debt = debt + added_debt
    key = ledger.require_idempotency_key(idempotency_key, label="clawback")
    mut = ledger.record_and_mutate(
        db,
        locked,
        user,
        txn_type="clawback",
        amount_signed=-from_balance,
        new_balance=new_balance,
        new_debt=new_debt,
        idempotency_key=key,
        advertised_cost=need,
        charged_amount=from_balance,
        related_iap_adjustment_id=related_iap_adjustment_id,
        related_purchase_id=related_purchase_id,
        reason="iap_clawback",
        meta={
            "from_balance": from_balance,
            "added_debt": added_debt,
            "need": need,
            "held_preserved": held,
        },
    )
    _log.info(
        "ai_stars_iap_clawback user_id=%s need=%s from_balance=%s debt_add=%s remaining=%s debt=%s",
        user.id,
        need,
        from_balance,
        added_debt,
        mut.balance,
        mut.debt,
    )
    return from_balance, added_debt, mut.balance, mut.debt


def restore_iap_clawback(
    db: Session,
    user: User,
    *,
    stars_to_restore: int,
    idempotency_key: str | None = None,
    related_iap_adjustment_id: Any = None,
    related_purchase_id: Any = None,
) -> tuple[int, int, int, int]:
    """Restore Stars after verified REFUND_REVERSED.

    Returns ``(debt_reduced, balance_added, balance_after, debt_after)``.
    """
    from app.services import stars_wallet_accounting as ledger

    restore = max(0, int(stars_to_restore))
    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    balance = int(locked.ai_stars or 0)
    debt = max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0))
    if not idempotency_key:
        raise ForbiddenError(
            "Stars restore requires a stable source-event idempotency key "
            "(notification / adjustment id)"
        )
    debt_reduced = min(debt, restore)
    remainder = restore - debt_reduced
    new_debt = debt - debt_reduced
    new_balance = balance + remainder
    key = ledger.require_idempotency_key(idempotency_key, label="restore")
    mut = ledger.record_and_mutate(
        db,
        locked,
        user,
        txn_type="restore",
        amount_signed=remainder,
        new_balance=new_balance,
        new_debt=new_debt,
        idempotency_key=key,
        advertised_cost=restore,
        charged_amount=remainder,
        related_iap_adjustment_id=related_iap_adjustment_id,
        related_purchase_id=related_purchase_id,
        reason="iap_restore",
        meta={"debt_reduced": debt_reduced, "balance_added": remainder},
    )
    _log.info(
        "ai_stars_iap_restore user_id=%s restore=%s debt_reduced=%s balance_add=%s remaining=%s debt=%s",
        user.id,
        restore,
        debt_reduced,
        remainder,
        mut.balance,
        mut.debt,
    )
    return debt_reduced, remainder, mut.balance, mut.debt


def debit_stars(
    db: Session,
    user: User,
    feature: Feature | str,
    *,
    idempotency_key: str | None = None,
    logical_operation_id: str | None = None,
    related_ai_job_id: Any = None,
    related_reservation_id: Any = None,
) -> int:
    """Debit feature cost. Returns remaining balance. Skip unlimited owners.

    Call only after AI work **succeeds** (not at enqueue, not on failure).
    Writes an append-only ledger row (P4). Prefer ``capture_stars_reservation`` when a
    hold exists so concurrent spends cannot deliver without charge.
    """
    from app.services import stars_wallet_accounting as ledger

    if not idempotency_key:
        raise ForbiddenError(
            "Stars debit requires a stable source-event idempotency key "
            "(reservation capture key or job/run id)"
        )
    key = ledger.require_idempotency_key(idempotency_key, label="debit")
    cost = feature_cost(feature)
    if user_has_unlimited_stars(user):
        locked = _lock_user_wallet(db, user.id)
        if locked is None:
            return int(getattr(user, "ai_stars", 0) or 0)
        ledger.record_and_mutate(
            db,
            locked,
            user,
            txn_type="exemption",
            amount_signed=0,
            new_balance=int(locked.ai_stars or 0),
            new_debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
            idempotency_key=key,
            feature=str(feature),
            advertised_cost=cost,
            charged_amount=0,
            logical_operation_id=logical_operation_id,
            related_ai_job_id=related_ai_job_id,
            related_reservation_id=related_reservation_id,
            exemption_reason="unlimited",
            reason="debit_exempt",
        )
        return int(locked.ai_stars or 0)
    if cost <= 0:
        return int(getattr(user, "ai_stars", 0) or 0)

    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    balance = int(locked.ai_stars or 0)
    # Direct debit must not spend Stars already held by active reservations.
    available = ledger.available_stars(db, locked)
    if available < cost:
        label = _FEATURE_LABELS.get(str(feature), str(feature))
        raise ForbiddenError(
            f"Not enough Stars for {label} (need {cost}, available {available}). "
            "Buy a Stars package when the shop opens, or use your starter Stars."
        )
    new_balance = balance - cost
    mut = ledger.record_and_mutate(
        db,
        locked,
        user,
        txn_type="debit",
        amount_signed=-cost,
        new_balance=new_balance,
        new_debt=max(0, int(getattr(locked, "ai_stars_iap_debt", 0) or 0)),
        idempotency_key=key,
        feature=str(feature),
        advertised_cost=cost,
        charged_amount=cost,
        logical_operation_id=logical_operation_id,
        related_ai_job_id=related_ai_job_id,
        related_reservation_id=related_reservation_id,
        reason="debit",
    )
    _log.info(
        "ai_stars_debited user_id=%s cost=%s remaining=%s feature=%s rev=%s",
        user.id,
        cost,
        mut.balance,
        feature,
        mut.revision,
    )
    return mut.balance


def reserve_stars_for_feature(
    db: Session,
    user: User,
    feature: Feature | str,
    *,
    idempotency_key: str,
    logical_operation_id: str | None = None,
    ai_job_id: Any = None,
):
    """Hold Stars before billable AI work. Idempotent on ``idempotency_key``."""
    from app.services import stars_wallet_accounting as ledger

    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    unlimited = user_has_unlimited_stars(user)
    return ledger.reserve_stars(
        db,
        locked,
        user,
        feature=str(feature),
        amount=0 if unlimited else feature_cost(feature),
        idempotency_key=idempotency_key,
        logical_operation_id=logical_operation_id,
        ai_job_id=ai_job_id,
        unlimited=unlimited,
    )


def capture_stars_reservation(
    db: Session,
    user: User,
    *,
    idempotency_key: str | None = None,
    reservation_id: Any = None,
) -> int:
    """Capture a held reservation into a durable debit. Returns remaining balance."""
    from app.models.stars_wallet import StarsWalletReservation
    from app.services import stars_wallet_accounting as ledger

    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    res = None
    if reservation_id is not None:
        res = db.get(StarsWalletReservation, reservation_id)
    if res is None and idempotency_key:
        res = ledger.find_reservation_by_idempotency(db, idempotency_key)
    if res is None or res.user_id != user.id:
        raise ForbiddenError("Stars reservation not found")
    mut = ledger.capture_reservation(
        db,
        locked,
        user,
        reservation=res,
        unlimited=user_has_unlimited_stars(user),
    )
    return mut.balance


def release_stars_reservation(
    db: Session,
    user: User,
    *,
    idempotency_key: str | None = None,
    reservation_id: Any = None,
    reason: str = "released",
) -> None:
    """Release a held reservation (failure / legitimate cancel). Never undoes capture."""
    from app.services import stars_wallet_accounting as ledger
    from app.models.stars_wallet import StarsWalletReservation

    locked = _lock_user_wallet(db, user.id)
    if locked is None:
        raise ForbiddenError("Account not found")
    res = None
    if reservation_id is not None:
        res = db.get(StarsWalletReservation, reservation_id)
    if res is None and idempotency_key:
        res = ledger.find_reservation_by_idempotency(db, idempotency_key)
    if res is None or res.user_id != user.id:
        return
    ledger.release_reservation(
        db, locked, user, reservation=res, reason=reason
    )


def assert_can_spend_magic(db: Session, user: User) -> None:
    assert_can_spend(db, user, "magic")


def debit_magic_stars(db: Session, user: User, **kwargs: Any) -> int:
    return debit_stars(db, user, "magic", **kwargs)


def assert_can_spend_try_on_person(db: Session, user: User) -> None:
    assert_can_spend(db, user, "try_on_person")


def debit_try_on_person_stars(db: Session, user: User, **kwargs: Any) -> int:
    return debit_stars(db, user, "try_on_person", **kwargs)


def assert_can_spend_fitting_room(db: Session, user: User) -> None:
    assert_can_spend(db, user, "fitting_room")


def debit_fitting_room_stars(db: Session, user: User, **kwargs: Any) -> int:
    return debit_stars(db, user, "fitting_room", **kwargs)


def recover_abandoned_reservations(
    db: Session, *, older_than_seconds: int = 3600, limit: int = 50
) -> int:
    """Release stranded Stars holds (crash / abandoned sync). See ledger helper."""
    from app.services import stars_wallet_accounting as ledger

    return ledger.recover_abandoned_stars_reservations(
        db, older_than_seconds=older_than_seconds, limit=limit
    )


def link_reservation_to_job(
    db: Session, *, idempotency_key: str, ai_job_id: Any
) -> None:
    """Attach the AI job id to an existing hold after enqueue creates the job.

    On smart-fallback / authorized retry, move the link from a terminal prior job
    onto the new active job so recovery inspects the live attempt.
    """
    from app.models.ai_job import AIJob
    from app.services import stars_wallet_accounting as ledger

    res = ledger.find_reservation_by_idempotency(db, idempotency_key)
    if res is None:
        return
    if res.ai_job_id is not None and res.ai_job_id != ai_job_id:
        prev = db.get(AIJob, res.ai_job_id)
        if prev is not None and str(prev.status or "") in {
            "queued",
            "claimed",
            "running",
        }:
            # Keep pointing at the genuinely active attempt.
            return
    res.ai_job_id = ai_job_id
    db.add(res)
