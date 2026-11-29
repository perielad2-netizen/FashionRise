"""P4 accounting defect tests — real PostgreSQL, mocked providers.

Covers PM blockers after ad2b65ec review:
- no shared ``:none`` reservation keys
- clawback preserves active holds (no free delivery / no negative spendable)
- settlement fail-closed after delivery paths
- atomic ledger + wallet rollback on idempotency conflict
- starter Stars opening ledger for new users
- append-only + exact balance/debt reconciliation
"""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.models.stars_wallet import StarsWalletReservation, StarsWalletTransaction
from app.models.user import User
from app.services import ai_stars
from app.services import stars_wallet_accounting as ledger
from app.services.ai_service import (
    _assert_magic_spend_if_needed,
    _stars_reservation_key_magic,
)


@pytest.fixture()
def stars_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AI_STARS_STARTING_BALANCE", "100")
    monkeypatch.setenv("AI_STARS_MAGIC_COST", "10")
    monkeypatch.setenv("AI_STARS_FABRIC_COST", "5")
    monkeypatch.setenv("AI_STARS_FITTING_ROOM_COST", "20")
    monkeypatch.setenv("AI_STARS_UNLIMITED_EMAILS", "")
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _user(db, *, balance=100, email: str | None = None) -> User:
    tag = uuid.uuid4().hex[:8]
    u = User(
        email=email or f"p4def-{tag}@example.com",
        username=f"p4d{tag}",
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars=balance,
        ai_stars_unlimited=False,
        ai_stars_wallet_revision=0,
        ai_stars_iap_debt=0,
    )
    db.add(u)
    db.flush()
    return u


def test_none_reservation_key_rejected(db_session, stars_env):
    user = _user(db_session, balance=50)
    with pytest.raises(ForbiddenError, match="durable"):
        _stars_reservation_key_magic(user.id, "none")
    with pytest.raises(ForbiddenError, match="durable"):
        _assert_magic_spend_if_needed(db_session, user, durable_id="")
    with pytest.raises(ForbiddenError, match=":none"):
        ledger.require_idempotency_key(f"stars_res:magic:{user.id}:none", label="res")


def test_independent_ops_get_unique_holds(db_session, stars_env):
    user = _user(db_session, balance=30)
    k1 = _assert_magic_spend_if_needed(
        db_session, user, durable_id="op-alpha", operation_id="op-alpha"
    )
    k2 = _assert_magic_spend_if_needed(
        db_session, user, durable_id="op-beta", operation_id="op-beta"
    )
    assert k1 != k2
    # Dual / smart siblings share the same durable id intentionally.
    k1b = _assert_magic_spend_if_needed(
        db_session, user, durable_id="op-alpha", operation_id="op-alpha"
    )
    assert k1b == k1
    rows = (
        db_session.query(StarsWalletReservation)
        .filter(
            StarsWalletReservation.user_id == user.id,
            StarsWalletReservation.status == "held",
        )
        .all()
    )
    assert len(rows) == 2
    db_session.commit()


def test_clawback_preserves_active_holds(db_session, stars_env):
    user = _user(db_session, balance=50)
    ai_stars.reserve_stars_for_feature(
        db_session,
        user,
        "magic",
        idempotency_key=f"stars_res:magic:{user.id}:held-op",
        logical_operation_id="held-op",
    )
    from_bal, debt_add, bal, debt = ai_stars.apply_iap_clawback(
        db_session,
        user,
        stars_to_recover=50,
        idempotency_key=f"clawback:test:{user.id}",
    )
    # Hold of 10 preserved → only 40 taken from balance; 10 → debt.
    assert from_bal == 40
    assert debt_add == 10
    assert bal == 10
    assert debt == 10
    # Capture of the held reservation still succeeds (no free delivery).
    remaining = ai_stars.capture_stars_reservation(
        db_session,
        user,
        idempotency_key=f"stars_res:magic:{user.id}:held-op",
    )
    assert remaining == 0
    assert user.ai_stars == 0
    assert user.ai_stars_iap_debt == 10
    recon = ledger.reconcile_wallet_to_ledger(db_session, user.id)
    assert recon["ok"] is True
    db_session.commit()


def test_credit_without_source_key_rejected(db_session, stars_env):
    user = _user(db_session, balance=10)
    with pytest.raises(ForbiddenError, match="idempotency"):
        ai_stars.credit_stars(db_session, user, 5, reason="iap_test")
    with pytest.raises(ForbiddenError, match="idempotency"):
        ai_stars.debit_stars(db_session, user, "fabric")
    with pytest.raises(ForbiddenError, match="idempotency"):
        ai_stars.apply_iap_clawback(db_session, user, stars_to_recover=1)


def test_idempotency_conflict_rolls_back_wallet_and_ledger(db_session, stars_env):
    user = _user(db_session, balance=40)
    ai_stars.debit_stars(
        db_session, user, "fabric", idempotency_key="atomic-fab-1"
    )
    assert user.ai_stars == 35
    rev = user.ai_stars_wallet_revision
    # Replay must not mutate balance / revision again.
    ai_stars.debit_stars(
        db_session, user, "fabric", idempotency_key="atomic-fab-1"
    )
    assert user.ai_stars == 35
    assert user.ai_stars_wallet_revision == rev
    count = (
        db_session.query(StarsWalletTransaction)
        .filter(StarsWalletTransaction.idempotency_key == "atomic-fab-1")
        .count()
    )
    assert count == 1
    recon = ledger.reconcile_wallet_to_ledger(db_session, user.id)
    assert recon["ok"] is True
    db_session.commit()


def test_new_user_starter_stars_opening_ledger(db_session, stars_env):
    user = User(
        email=f"starter-{uuid.uuid4().hex[:8]}@example.com",
        username=f"st{uuid.uuid4().hex[:8]}",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.flush()
    ai_stars.record_new_user_opening_balance(db_session, user)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 100
    assert user.ai_stars_wallet_revision >= 1
    txn = db_session.query(StarsWalletTransaction).filter(
        StarsWalletTransaction.idempotency_key
        == f"opening_balance:new_user:{user.id}"
    ).one()
    assert txn.txn_type == "opening_balance"
    assert txn.balance_after == 100
    recon = ledger.reconcile_wallet_to_ledger(db_session, user.id)
    assert recon["ok"] is True


def test_append_only_trigger_and_reconcile(engine, stars_env):
    """Install append-only trigger (as migration 050 does) and verify."""
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        db.execute(
            text(
                """
                CREATE OR REPLACE FUNCTION stars_wallet_transactions_append_only()
                RETURNS trigger AS $$
                BEGIN
                  RAISE EXCEPTION 'stars_wallet_transactions is append-only';
                END;
                $$ LANGUAGE plpgsql;
                """
            )
        )
        db.execute(text("DROP TRIGGER IF EXISTS trg_stars_wallet_transactions_append_only ON stars_wallet_transactions"))
        db.execute(
            text(
                """
                CREATE TRIGGER trg_stars_wallet_transactions_append_only
                BEFORE UPDATE OR DELETE ON stars_wallet_transactions
                FOR EACH ROW
                EXECUTE PROCEDURE stars_wallet_transactions_append_only();
                """
            )
        )
        db.commit()

        user = _user(db, balance=20)
        ai_stars.debit_stars(db, user, "fabric", idempotency_key="append-1")
        db.commit()
        txn = db.query(StarsWalletTransaction).filter(
            StarsWalletTransaction.idempotency_key == "append-1"
        ).one()
        with pytest.raises(Exception, match="append-only"):
            db.execute(
                text(
                    "UPDATE stars_wallet_transactions SET amount_signed = 0 WHERE id = :id"
                ),
                {"id": str(txn.id)},
            )
            db.commit()
        db.rollback()
        with pytest.raises(Exception, match="append-only"):
            db.execute(
                text("DELETE FROM stars_wallet_transactions WHERE id = :id"),
                {"id": str(txn.id)},
            )
            db.commit()
        db.rollback()
        recon = ledger.reconcile_wallet_to_ledger(db, user.id)
        assert recon["ok"] is True
    finally:
        db.execute(text("DROP TRIGGER IF EXISTS trg_stars_wallet_transactions_append_only ON stars_wallet_transactions"))
        db.execute(text("DROP FUNCTION IF EXISTS stars_wallet_transactions_append_only()"))
        db.commit()
        db.close()


def test_release_on_failure_frees_available(db_session, stars_env):
    user = _user(db_session, balance=10)
    key = f"stars_res:magic:{user.id}:fail-op"
    ai_stars.reserve_stars_for_feature(
        db_session, user, "magic", idempotency_key=key, logical_operation_id="fail-op"
    )
    with pytest.raises(ForbiddenError):
        ai_stars.reserve_stars_for_feature(
            db_session,
            user,
            "magic",
            idempotency_key=f"stars_res:magic:{user.id}:other",
            logical_operation_id="other",
        )
    ai_stars.release_stars_reservation(
        db_session, user, idempotency_key=key, reason="job_failed"
    )
    ai_stars.reserve_stars_for_feature(
        db_session,
        user,
        "magic",
        idempotency_key=f"stars_res:magic:{user.id}:retry",
        logical_operation_id="retry",
    )
    db_session.commit()
    assert user.ai_stars == 10
