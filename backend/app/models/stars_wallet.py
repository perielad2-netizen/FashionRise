"""Authoritative Stars wallet ledger + spend reservations (P4)."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import TYPE_CHECKING, Any

from sqlalchemy import (
    BigInteger,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base

if TYPE_CHECKING:
    from app.models.user import User

# Append-only transaction kinds. Opening balances are migration-only.
STARS_TXN_TYPES: tuple[str, ...] = (
    "opening_balance",
    "debit",
    "credit",
    "clawback",
    "restore",
    "grant",
    "reward",
    "cancel_refund",
    "exemption",
    "reservation_hold",
    "reservation_release",
    "reservation_capture",
    "debt_settlement",
)

STARS_RESERVATION_STATUSES: tuple[str, ...] = (
    "held",
    "captured",
    "released",
    "expired",
)


class StarsWalletTransaction(Base):
    """Immutable Stars wallet journal row.

    Every real balance/debt mutation writes exactly one row in the same DB
    transaction as the ``users`` update. Rows are never updated or deleted.
    """

    __tablename__ = "stars_wallet_transactions"
    __table_args__ = (
        UniqueConstraint(
            "idempotency_key", name="uq_stars_wallet_transactions_idempotency_key"
        ),
        CheckConstraint(
            "txn_type IN ("
            + ", ".join(f"'{t}'" for t in STARS_TXN_TYPES)
            + ")",
            name="ck_stars_wallet_transactions_txn_type",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    txn_type: Mapped[str] = mapped_column(String(32), nullable=False)
    feature: Mapped[str | None] = mapped_column(String(32), nullable=True)
    amount_signed: Mapped[int] = mapped_column(Integer, nullable=False)
    advertised_cost: Mapped[int | None] = mapped_column(Integer, nullable=True)
    charged_amount: Mapped[int | None] = mapped_column(Integer, nullable=True)
    balance_before: Mapped[int] = mapped_column(Integer, nullable=False)
    balance_after: Mapped[int] = mapped_column(Integer, nullable=False)
    debt_before: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    debt_after: Mapped[int] = mapped_column(Integer, nullable=False, server_default="0")
    wallet_revision_after: Mapped[int] = mapped_column(BigInteger, nullable=False)
    logical_operation_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(220), nullable=False)
    exemption_reason: Mapped[str | None] = mapped_column(String(120), nullable=True)
    related_txn_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("stars_wallet_transactions.id", ondelete="SET NULL"),
        nullable=True,
    )
    related_ai_job_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    related_purchase_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    related_reward_payout_key: Mapped[str | None] = mapped_column(
        String(160), nullable=True
    )
    related_admin_grant_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    related_iap_adjustment_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    related_reservation_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("stars_wallet_reservations.id", ondelete="SET NULL"),
        nullable=True,
    )
    reason: Mapped[str | None] = mapped_column(String(160), nullable=True)
    meta: Mapped[dict[str, Any] | None] = mapped_column(JSONB, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False, index=True
    )

    user: Mapped[User] = relationship("User", foreign_keys=[user_id])


class StarsWalletReservation(Base):
    """Concurrent-spend hold. Held amount reduces available Stars until capture/release."""

    __tablename__ = "stars_wallet_reservations"
    __table_args__ = (
        UniqueConstraint(
            "idempotency_key", name="uq_stars_wallet_reservations_idempotency_key"
        ),
        CheckConstraint(
            "status IN ("
            + ", ".join(f"'{s}'" for s in STARS_RESERVATION_STATUSES)
            + ")",
            name="ck_stars_wallet_reservations_status",
        ),
        CheckConstraint("amount >= 0", name="ck_stars_wallet_reservations_amount_nonneg"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    feature: Mapped[str] = mapped_column(String(32), nullable=False)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(16), nullable=False, server_default="held", index=True
    )
    logical_operation_id: Mapped[str | None] = mapped_column(String(160), nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(220), nullable=False)
    ai_job_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True, index=True
    )
    ledger_hold_txn_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    ledger_settle_txn_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
    released_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    captured_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped[User] = relationship("User", foreign_keys=[user_id])
