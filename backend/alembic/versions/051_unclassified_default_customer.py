"""Default new users to CUSTOMER and backfill UNCLASSIFIED accounts.

Revision ID: 051
Revises: 050
Create Date: 2026-12-20

Owner policy: new signups are customers. Remaining unclassified rows
(including inactive) become CUSTOMER. Already-classified accounts
(OWNER / ADMIN / QA / tester / demo) are left unchanged.
Does not grant or revoke admin permissions.
"""

from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "051"
down_revision: Union[str, None] = "050"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_BACKFILL_REASON = "Owner policy: unclassified accounts default to CUSTOMER"


def upgrade() -> None:
    op.alter_column(
        "users",
        "account_classification",
        existing_type=sa.String(32),
        existing_nullable=False,
        server_default="CUSTOMER",
    )
    op.execute(
        sa.text(
            f"""
            INSERT INTO account_classification_events (
                id, user_id, actor_id, from_classification, to_classification,
                reason, note, created_at
            )
            SELECT
                gen_random_uuid(),
                id,
                NULL,
                'UNCLASSIFIED',
                'CUSTOMER',
                '{_BACKFILL_REASON}',
                NULL,
                NOW()
            FROM users
            WHERE account_classification = 'UNCLASSIFIED'
            """
        )
    )
    op.execute(
        sa.text(
            """
            UPDATE users
            SET
                account_classification = 'CUSTOMER',
                account_classification_updated_at = NOW()
            WHERE account_classification = 'UNCLASSIFIED'
            """
        )
    )


def downgrade() -> None:
    # Do not revert CUSTOMER backfill — operator-classified customers cannot
    # be distinguished from this one-time unclassified promotion.
    op.alter_column(
        "users",
        "account_classification",
        existing_type=sa.String(32),
        existing_nullable=False,
        server_default="UNCLASSIFIED",
    )
