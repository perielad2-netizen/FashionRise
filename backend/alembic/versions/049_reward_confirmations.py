"""Persistent post-credit reward confirmation queue.

Revision ID: 049
Revises: 048
Create Date: 2026-11-29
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
    # Backfill unseen confirmations for social rewards already credited silently.
    op.execute(
        """
        INSERT INTO reward_confirmations (
            id, user_id, payout_key, reason, title, achievement, stars_amount, created_at, acknowledged_at
        )
        SELECT
            gen_random_uuid(),
            p.user_id,
            p.payout_key,
            p.reason,
            CASE
                WHEN p.reason = 'login_streak' THEN 'Seven-day login streak'
                WHEN p.reason = 'competition_top_design' THEN 'Top Design'
                WHEN p.reason = 'competition_top_designer' THEN 'Top Designer'
                WHEN p.reason = 'competition_community_champion' THEN 'Community Champion'
                WHEN p.reason = 'competition_top_supporter' THEN 'Top Supporter'
                WHEN p.reason = 'competition_top_commenter' THEN 'Top Commenter'
                WHEN p.reason = 'competition_top_rater' THEN 'Top Rater'
                ELSE initcap(replace(p.reason, '_', ' '))
            END,
            CASE
                WHEN p.reason = 'login_streak'
                    THEN 'You visited FashionRise on 7 consecutive eligible days.'
                WHEN p.reason LIKE 'competition_%'
                    THEN 'Your weekly FashionRise competition award has been credited.'
                ELSE 'Your FashionRise Stars reward has been credited.'
            END,
            p.amount,
            p.created_at,
            NULL
        FROM star_payouts AS p
        WHERE (p.reason = 'login_streak' OR p.reason LIKE 'competition_%')
          AND NOT EXISTS (
            SELECT 1 FROM reward_confirmations AS c WHERE c.payout_key = p.payout_key
          )
        """
    )


def downgrade() -> None:
    op.drop_index("ix_reward_confirmations_user_pending", table_name="reward_confirmations")
    op.drop_table("reward_confirmations")
