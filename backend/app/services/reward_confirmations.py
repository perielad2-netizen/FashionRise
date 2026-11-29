"""Post-credit reward celebration queue (server-authoritative, cross-device)."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.models.competition import RewardConfirmation, StarPayout
from app.models.user import User
from app.services.competition_awards import CATEGORY_LABELS

# Social / competition / streak credits get universal congratulate dialogs.
# Other payout reasons (e.g. fitting-room try-on tips) stay silent unless added.
_CONFIRMABLE_PREFIXES = ("competition_",)
_CONFIRMABLE_EXACT = frozenset({"login_streak"})


def reason_is_confirmable(reason: str) -> bool:
    r = (reason or "").strip()
    if r in _CONFIRMABLE_EXACT:
        return True
    return any(r.startswith(p) for p in _CONFIRMABLE_PREFIXES)


def copy_for_reason(reason: str, *, stars_amount: int) -> tuple[str, str]:
    """Return (title, achievement) for the celebration dialog."""
    r = (reason or "").strip()
    if r == "login_streak":
        return (
            "7-Day Streak Completed",
            "You've earned Stars for visiting FashionRise seven eligible days in a row.",
        )
    if r.startswith("competition_"):
        category = r[len("competition_") :]
        # Popup copy uses singular "Top Design"; board label stays "Top Designs".
        if category == "top_design":
            label = "Top Design"
        else:
            label = CATEGORY_LABELS.get(category, category.replace("_", " ").title())
        return (
            label,
            f"You earned the weekly {label} award.",
        )
    pretty = r.replace("_", " ").strip().title() or "FashionRise reward"
    return (
        pretty,
        f"You earned {int(stars_amount)} Stars.",
    )


def enqueue_reward_confirmation(
    db: Session,
    *,
    user_id: uuid.UUID,
    payout_key: str,
    reason: str,
    stars_amount: int,
    stars_settled_debt: int = 0,
    stars_wallet_credit: int | None = None,
) -> RewardConfirmation | None:
    """Create an unacked confirmation only when matching StarPayout evidence exists.

    Idempotent on ``payout_key``. Never creates a row without a matching payout for
    the same user/reason/amount — so retries cannot invent celebrate-only credits.
    """
    if not reason_is_confirmable(reason):
        return None
    payout = db.scalar(select(StarPayout).where(StarPayout.payout_key == payout_key))
    if payout is None:
        return None
    if payout.user_id != user_id:
        return None
    if (payout.reason or "").strip() != (reason or "").strip():
        return None
    if int(payout.amount) != int(stars_amount):
        return None

    existing = db.scalar(
        select(RewardConfirmation).where(RewardConfirmation.payout_key == payout_key)
    )
    if existing is not None:
        return existing

    settled = max(0, int(stars_settled_debt))
    wallet = (
        int(stars_wallet_credit)
        if stars_wallet_credit is not None
        else max(0, int(stars_amount) - settled)
    )
    title, achievement = copy_for_reason(reason, stars_amount=int(stars_amount))
    row = RewardConfirmation(
        id=uuid.uuid4(),
        user_id=user_id,
        payout_key=payout_key,
        reason=reason,
        title=title,
        achievement=achievement,
        stars_amount=int(stars_amount),
        stars_settled_debt=settled,
        stars_wallet_credit=wallet,
    )
    try:
        with db.begin_nested():
            db.add(row)
            db.flush()
    except IntegrityError:
        again = db.scalar(
            select(RewardConfirmation).where(RewardConfirmation.payout_key == payout_key)
        )
        return again
    return row


def list_pending_confirmations(db: Session, user: User) -> list[RewardConfirmation]:
    return list(
        db.scalars(
            select(RewardConfirmation)
            .where(
                RewardConfirmation.user_id == user.id,
                RewardConfirmation.acknowledged_at.is_(None),
            )
            .order_by(RewardConfirmation.created_at.asc(), RewardConfirmation.id.asc())
        ).all()
    )


def acknowledge_confirmation(
    db: Session, user: User, confirmation_id: uuid.UUID
) -> RewardConfirmation:
    row = db.get(RewardConfirmation, confirmation_id)
    if row is None or row.user_id != user.id:
        raise NotFoundError("Reward confirmation not found")
    if row.acknowledged_at is None:
        row.acknowledged_at = datetime.now(timezone.utc)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def confirmation_to_dict(row: RewardConfirmation) -> dict:
    return {
        "id": str(row.id),
        "payout_key": row.payout_key,
        "reason": row.reason,
        "title": row.title,
        "achievement": row.achievement,
        "stars_amount": int(row.stars_amount),
        "stars_settled_debt": int(getattr(row, "stars_settled_debt", 0) or 0),
        "stars_wallet_credit": int(
            getattr(row, "stars_wallet_credit", None)
            if getattr(row, "stars_wallet_credit", None) is not None
            else int(row.stars_amount)
        ),
        "created_at": row.created_at.isoformat() if row.created_at else None,
        "acknowledged_at": row.acknowledged_at.isoformat() if row.acknowledged_at else None,
    }
