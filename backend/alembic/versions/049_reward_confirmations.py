"""Persistent post-credit reward confirmation queue.

Revision ID: 049
Revises: 048
Create Date: 2026-11-29

Only backfills login_streak payouts that never had a congratulate UI.
Historical weekly awards already used the Receive Stars claim dialog —
do not re-queue those as unseen celebrations.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "049"
down_revision: Union[str, None] = "048"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "reward_confirmations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("payout_key", sa.String(length=160), nullable=False),
        sa.Column("reason", sa.String(length=64), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("achievement", sa.String(length=280), nullable=False),
        sa.Column("stars_amount", sa.Integer(), nullable=False),
        sa.Column(
            "stars_settled_debt",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "stars_wallet_credit",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("payout_key", name="uq_reward_confirmations_payout_key"),
    )
    op.create_index(
        "ix_reward_confirmations_user_pending",
        "reward_confirmations",
        ["user_id", "acknowledged_at"],
    )
    # Streak credits never had a celebrate dialog — surface genuine unseen rows only.
    # Do NOT backfill competition_* (claim dialog already informed winners).
    op.execute(
        """
        INSERT INTO reward_confirmations (
            id, user_id, payout_key, reason, title, achievement,
            stars_amount, stars_settled_debt, stars_wallet_credit,
            created_at, acknowledged_at
        )
        SELECT
            gen_random_uuid(),
            p.user_id,
            p.payout_key,
            p.reason,
            'Seven-day login streak',
            'You visited FashionRise on 7 consecutive eligible days.',
            p.amount,
            0,
            p.amount,
            p.created_at,
            NULL
        FROM star_payouts AS p
        WHERE p.reason = 'login_streak'
          AND NOT EXISTS (
            SELECT 1 FROM reward_confirmations AS c WHERE c.payout_key = p.payout_key
          )
        """
    )


def downgrade() -> None:
    op.drop_index("ix_reward_confirmations_user_pending", table_name="reward_confirmations")
    op.drop_table("reward_confirmations")
