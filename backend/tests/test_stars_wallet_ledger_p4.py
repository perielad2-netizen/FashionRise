"""P4 Stars wallet ledger + reservation unit tests (mocked providers)."""

from __future__ import annotations

import uuid

import pytest
from sqlalchemy import func, select

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.models.stars_wallet import StarsWalletReservation, StarsWalletTransaction
from app.models.user import User
from app.services import ai_stars


@pytest.fixture()
def stars_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AI_STARS_STARTING_BALANCE", "100")
    monkeypatch.setenv("AI_STARS_MAGIC_COST", "10")
    monkeypatch.setenv("AI_STARS_FABRIC_COST", "5")
    monkeypatch.setenv("AI_STARS_FITTING_ROOM_COST", "20")
    monkeypatch.setenv("AI_STARS_CROQUIS_COST", "10")
    monkeypatch.setenv("AI_STARS_PDF_COST", "50")
    monkeypatch.setenv("AI_STARS_UNLIMITED_EMAILS", "")
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _user(db, *, email="p4@example.com", balance=100) -> User:
    u = User(
        email=email,
        username=email.split("@")[0] + str(uuid.uuid4())[:6],
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars=balance,
        ai_stars_unlimited=False,
        ai_stars_wallet_revision=0,
    )
    db.add(u)
    db.flush()
    return u


def test_debit_writes_ledger_and_bumps_revision(db_session, stars_env):
    user = _user(db_session, balance=50)
    remaining = ai_stars.debit_stars(
        db_session,
        user,
        "magic",
        idempotency_key="test-debit-magic-1",
        logical_operation_id="op-1",
    )
    db_session.commit()
    assert remaining == 40
    assert user.ai_stars_wallet_revision >= 1
    txn = db_session.scalar(
        select(StarsWalletTransaction).where(
            StarsWalletTransaction.idempotency_key == "test-debit-magic-1"
        )
    )
    assert txn is not None
    assert txn.txn_type == "debit"
    assert txn.amount_signed == -10
    assert txn.balance_before == 50
    assert txn.balance_after == 40
    assert txn.advertised_cost == 10
    assert txn.charged_amount == 10


def test_debit_idempotent(db_session, stars_env):
    user = _user(db_session, balance=50)
    ai_stars.debit_stars(db_session, user, "fabric", idempotency_key="fab-1")
    ai_stars.debit_stars(db_session, user, "fabric", idempotency_key="fab-1")
    db_session.commit()
    assert user.ai_stars == 45
    count = db_session.scalar(
        select(func.count())
        .select_from(StarsWalletTransaction)
        .where(StarsWalletTransaction.idempotency_key == "fab-1")
    )
    assert count == 1


def test_credit_settles_debt_and_ledger(db_session, stars_env):
    user = _user(db_session, balance=10)
    user.ai_stars_iap_debt = 30
    db_session.flush()
    split = ai_stars.credit_stars_split(
        db_session,
        user,
        50,
        reason="iap:apple:test",
        idempotency_key="iap-credit-1",
        related_purchase_id=uuid.uuid4(),
    )
    db_session.commit()
    assert split.settled_debt == 30
    assert split.wallet_credit == 20
    assert user.ai_stars == 30
    assert user.ai_stars_iap_debt == 0
    credit = db_session.scalar(
        select(StarsWalletTransaction).where(
            StarsWalletTransaction.idempotency_key == "iap-credit-1"
        )
    )
    assert credit is not None
    assert credit.txn_type == "credit"


def test_reservation_blocks_concurrent_available(db_session, stars_env):
    user = _user(db_session, balance=15)
    ai_stars.reserve_stars_for_feature(
        db_session, user, "magic", idempotency_key="res-a", logical_operation_id="a"
    )
    with pytest.raises(ForbiddenError):
        ai_stars.reserve_stars_for_feature(
            db_session, user, "magic", idempotency_key="res-b", logical_operation_id="b"
        )
    # Fabric 5 still fits in remaining available 5.
    ai_stars.reserve_stars_for_feature(
        db_session, user, "fabric", idempotency_key="res-c"
    )
    db_session.commit()
    held = db_session.scalars(
        select(StarsWalletReservation).where(
            StarsWalletReservation.user_id == user.id,
            StarsWalletReservation.status == "held",
        )
    ).all()
    assert len(held) == 2
    assert user.ai_stars == 15  # balance unchanged until capture


def test_capture_charges_once_release_frees(db_session, stars_env):
    user = _user(db_session, balance=25)
    ai_stars.reserve_stars_for_feature(
        db_session, user, "magic", idempotency_key="cap-1"
    )
    # Balance unchanged while held.
    assert user.ai_stars == 25
    bal = ai_stars.capture_stars_reservation(db_session, user, idempotency_key="cap-1")
    assert bal == 15
    # Second capture is idempotent.
    bal2 = ai_stars.capture_stars_reservation(db_session, user, idempotency_key="cap-1")
    assert bal2 == 15
    # Release after capture is a no-op financially.
    ai_stars.release_stars_reservation(db_session, user, idempotency_key="cap-1")
    assert user.ai_stars == 15
    db_session.commit()


def test_release_before_capture_frees_available(db_session, stars_env):
    user = _user(db_session, balance=10)
    ai_stars.reserve_stars_for_feature(
        db_session, user, "magic", idempotency_key="rel-1"
    )
    with pytest.raises(ForbiddenError):
        ai_stars.reserve_stars_for_feature(
            db_session, user, "magic", idempotency_key="rel-2"
        )
    ai_stars.release_stars_reservation(
        db_session, user, idempotency_key="rel-1", reason="cancel"
    )
    ai_stars.reserve_stars_for_feature(
        db_session, user, "magic", idempotency_key="rel-2"
    )
    db_session.commit()
    assert user.ai_stars == 10


def test_unlimited_exemption_ledger(db_session, stars_env, monkeypatch):
    monkeypatch.setenv("AI_STARS_UNLIMITED_EMAILS", "owner@example.com")
    get_settings.cache_clear()
    user = _user(db_session, email="owner@example.com", balance=7)
    user.ai_stars_unlimited = True
    db_session.flush()
    remaining = ai_stars.debit_stars(
        db_session, user, "magic", idempotency_key="exempt-1"
    )
    assert remaining == 7
    txn = db_session.scalar(
        select(StarsWalletTransaction).where(
            StarsWalletTransaction.idempotency_key == "exempt-1"
        )
    )
    assert txn is not None
    assert txn.txn_type == "exemption"
    assert txn.charged_amount == 0


def test_clawback_and_restore_ledger(db_session, stars_env):
    user = _user(db_session, balance=100)
    from_bal, debt_add, bal, debt = ai_stars.apply_iap_clawback(
        db_session,
        user,
        stars_to_recover=150,
        idempotency_key="claw-1",
    )
    assert from_bal == 100
    assert debt_add == 50
    assert bal == 0
    assert debt == 50
    d_red, b_add, bal2, debt2 = ai_stars.restore_iap_clawback(
        db_session,
        user,
        stars_to_restore=150,
        idempotency_key="restore-1",
    )
    assert d_red == 50
    assert b_add == 100
    assert bal2 == 100
    assert debt2 == 0
    db_session.commit()


def test_public_balance_includes_revision(db_session, stars_env):
    user = _user(db_session, balance=20)
    ai_stars.debit_stars(db_session, user, "fabric", idempotency_key="pb-1")
    bal = ai_stars.public_balance(user)
    assert bal["ai_stars"] == 15
    assert bal["ai_stars_wallet_revision"] >= 1
