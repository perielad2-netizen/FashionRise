"""Authoritative Stars wallet ledger + reservations (P4).

Revision ID: 050
Revises: 049
Create Date: 2026-11-29

Preserves every existing ``users.ai_stars`` / ``ai_stars_iap_debt`` exactly.
Creates verified opening-balance ledger rows only — no invented history.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "050"
down_revision: Union[str, None] = "049"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "ai_stars_wallet_revision",
            sa.BigInteger(),
            nullable=False,
            server_default=sa.text("0"),
        ),
    )

    op.create_table(
        "stars_wallet_reservations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("feature", sa.String(length=32), nullable=False),
        sa.Column("amount", sa.Integer(), nullable=False),
        sa.Column(
            "status",
            sa.String(length=16),
            nullable=False,
            server_default="held",
        ),
        sa.Column("logical_operation_id", sa.String(length=160), nullable=True),
        sa.Column("idempotency_key", sa.String(length=220), nullable=False),
        sa.Column("ai_job_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("ledger_hold_txn_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("ledger_settle_txn_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("released_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint(
            "idempotency_key", name="uq_stars_wallet_reservations_idempotency_key"
        ),
        sa.CheckConstraint("amount >= 0", name="ck_stars_wallet_reservations_amount_nonneg"),
        sa.CheckConstraint(
            "status IN ('held', 'captured', 'released', 'expired')",
            name="ck_stars_wallet_reservations_status",
        ),
    )
    op.create_index(
        "ix_stars_wallet_reservations_user_id",
        "stars_wallet_reservations",
        ["user_id"],
    )
    op.create_index(
        "ix_stars_wallet_reservations_status",
        "stars_wallet_reservations",
        ["status"],
    )
    op.create_index(
        "ix_stars_wallet_reservations_ai_job_id",
        "stars_wallet_reservations",
        ["ai_job_id"],
    )
    op.create_index(
        "ix_stars_wallet_reservations_user_held",
        "stars_wallet_reservations",
        ["user_id", "status"],
        postgresql_where=sa.text("status = 'held'"),
    )

    op.create_table(
        "stars_wallet_transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("txn_type", sa.String(length=32), nullable=False),
        sa.Column("feature", sa.String(length=32), nullable=True),
        sa.Column("amount_signed", sa.Integer(), nullable=False),
        sa.Column("advertised_cost", sa.Integer(), nullable=True),
        sa.Column("charged_amount", sa.Integer(), nullable=True),
        sa.Column("balance_before", sa.Integer(), nullable=False),
        sa.Column("balance_after", sa.Integer(), nullable=False),
        sa.Column(
            "debt_before",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "debt_after",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column("wallet_revision_after", sa.BigInteger(), nullable=False),
        sa.Column("logical_operation_id", sa.String(length=160), nullable=True),
        sa.Column("idempotency_key", sa.String(length=220), nullable=False),
        sa.Column("exemption_reason", sa.String(length=120), nullable=True),
        sa.Column(
            "related_txn_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("stars_wallet_transactions.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("related_ai_job_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("related_purchase_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("related_reward_payout_key", sa.String(length=160), nullable=True),
        sa.Column("related_admin_grant_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column(
            "related_iap_adjustment_id", postgresql.UUID(as_uuid=True), nullable=True
        ),
        sa.Column(
            "related_reservation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("stars_wallet_reservations.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("reason", sa.String(length=160), nullable=True),
        sa.Column("meta", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.UniqueConstraint(
            "idempotency_key", name="uq_stars_wallet_transactions_idempotency_key"
        ),
        sa.CheckConstraint(
            "txn_type IN ("
            "'opening_balance', 'debit', 'credit', 'clawback', 'restore', "
            "'grant', 'reward', 'cancel_refund', 'exemption', "
            "'reservation_hold', 'reservation_release', 'reservation_capture', "
            "'debt_settlement'"
            ")",
            name="ck_stars_wallet_transactions_txn_type",
        ),
    )
    op.create_index(
        "ix_stars_wallet_transactions_user_id",
        "stars_wallet_transactions",
        ["user_id"],
    )
    op.create_index(
        "ix_stars_wallet_transactions_created_at",
        "stars_wallet_transactions",
        ["created_at"],
    )
    op.create_index(
        "ix_stars_wallet_transactions_related_ai_job_id",
        "stars_wallet_transactions",
        ["related_ai_job_id"],
    )
    op.create_index(
        "ix_stars_wallet_transactions_user_created",
        "stars_wallet_transactions",
        ["user_id", "created_at"],
    )

    # Verified opening balances only — current wallet columns, no invented history.
    op.execute(
        """
        INSERT INTO stars_wallet_transactions (
            id, user_id, txn_type, feature, amount_signed,
            advertised_cost, charged_amount,
            balance_before, balance_after, debt_before, debt_after,
            wallet_revision_after, logical_operation_id, idempotency_key,
            exemption_reason, reason, meta, created_at
        )
        SELECT
            gen_random_uuid(),
            u.id,
            'opening_balance',
            NULL,
            0,
            NULL,
            NULL,
            u.ai_stars,
            u.ai_stars,
            COALESCE(u.ai_stars_iap_debt, 0),
            COALESCE(u.ai_stars_iap_debt, 0),
            1,
            NULL,
            'opening_balance:' || u.id::text,
            NULL,
            'migration_050_opening_balance',
            jsonb_build_object(
                'source', 'migration_050',
                'ai_stars_unlimited', u.ai_stars_unlimited
            ),
            now()
        FROM users u
        """
    )
    op.execute(
        """
        UPDATE users
        SET ai_stars_wallet_revision = 1
        WHERE ai_stars_wallet_revision = 0
        """
    )

    # Append-only enforcement — ledger rows may never be updated or deleted.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION stars_wallet_transactions_append_only()
        RETURNS trigger AS $$
        BEGIN
          RAISE EXCEPTION 'stars_wallet_transactions is append-only';
        END;
        $$ LANGUAGE plpgsql;
        """
    )
    op.execute(
        """
        CREATE TRIGGER trg_stars_wallet_transactions_append_only
        BEFORE UPDATE OR DELETE ON stars_wallet_transactions
        FOR EACH ROW
        EXECUTE PROCEDURE stars_wallet_transactions_append_only();
        """
    )


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_stars_wallet_transactions_append_only ON stars_wallet_transactions")
    op.execute("DROP FUNCTION IF EXISTS stars_wallet_transactions_append_only()")
    op.drop_index(
        "ix_stars_wallet_transactions_user_created",
        table_name="stars_wallet_transactions",
    )
    op.drop_index(
        "ix_stars_wallet_transactions_related_ai_job_id",
        table_name="stars_wallet_transactions",
    )
    op.drop_index(
        "ix_stars_wallet_transactions_created_at",
        table_name="stars_wallet_transactions",
    )
    op.drop_index(
        "ix_stars_wallet_transactions_user_id",
        table_name="stars_wallet_transactions",
    )
    op.drop_table("stars_wallet_transactions")
    op.drop_index(
        "ix_stars_wallet_reservations_user_held",
        table_name="stars_wallet_reservations",
    )
    op.drop_index(
        "ix_stars_wallet_reservations_ai_job_id",
        table_name="stars_wallet_reservations",
    )
    op.drop_index(
        "ix_stars_wallet_reservations_status",
        table_name="stars_wallet_reservations",
    )
    op.drop_index(
        "ix_stars_wallet_reservations_user_id",
        table_name="stars_wallet_reservations",
    )
    op.drop_table("stars_wallet_reservations")
    op.drop_column("users", "ai_stars_wallet_revision")
