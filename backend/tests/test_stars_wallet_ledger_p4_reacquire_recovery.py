"""P4 PG regression: smart-fallback/retry reacquire + safe abandoned recovery."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.models.ai_job import AIJob
from app.models.stars_wallet import StarsWalletReservation, StarsWalletTransaction
from app.models.user import User
from app.services import ai_stars
from app.services import stars_wallet_accounting as ledger
from app.services.ai_service import _assert_magic_spend_if_needed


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


def _user(db, *, balance=100) -> User:
    tag = uuid.uuid4().hex[:8]
    u = User(
        email=f"p4reacq-{tag}@example.com",
        username=f"p4r{tag}",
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


def _age_reservation(db, res: StarsWalletReservation, *, hours: int = 3) -> None:
    # created_at has server_default; bump via SQL-friendly attribute assign + flush.
    res.created_at = datetime.now(timezone.utc) - timedelta(hours=hours)
    db.add(res)
    db.flush()


def test_smart_fallback_reacquires_released_reservation(db_session, stars_env):
    """OpenAI fail releases hold; authorized Max fallback reacquires same key."""
    user = _user(db_session, balance=50)
    op = f"smart-op-{uuid.uuid4().hex[:10]}"
    key = _assert_magic_spend_if_needed(
        db_session, user, durable_id=op, operation_id=op
    )
    res = ledger.find_reservation_by_idempotency(db_session, key)
    assert res is not None and res.status == "held"
    assert ledger.available_stars(db_session, user) == 40

    # Primary attempt fails → release (no sibling yet).
    ai_stars.release_stars_reservation(
        db_session, user, idempotency_key=key, reason="openai_technical_failure"
    )
    db_session.refresh(res)
    assert res.status == "released"
    assert ledger.available_stars(db_session, user) == 50

    # Smart Max fallback shares the same durable op id / reservation key.
    key2 = _assert_magic_spend_if_needed(
        db_session, user, durable_id=op, operation_id=op
    )
    assert key2 == key
    db_session.refresh(res)
    assert res.status == "held"
    assert int(res.amount) == 10
    assert ledger.available_stars(db_session, user) == 40

    # Capture once on success — one debit.
    remaining = ai_stars.capture_stars_reservation(db_session, user, idempotency_key=key)
    assert remaining == 40
    db_session.refresh(res)
    assert res.status == "captured"
    db_session.refresh(user)
    assert user.ai_stars == 40


def test_magic_retry_reacquires_after_failed_attempt(db_session, stars_env):
    """Authorized Magic retry with same operation id reopens a released hold."""
    user = _user(db_session, balance=15)
    op = f"magic-op-{uuid.uuid4().hex[:10]}"
    key = _assert_magic_spend_if_needed(
        db_session, user, durable_id=op, operation_id=op
    )
    ai_stars.release_stars_reservation(
        db_session, user, idempotency_key=key, reason="job_failed"
    )
    # Concurrent spend would see full available again.
    assert ledger.available_stars(db_session, user) == 15

    key_retry = _assert_magic_spend_if_needed(
        db_session, user, durable_id=op, operation_id=op
    )
    assert key_retry == key
    res = ledger.find_reservation_by_idempotency(db_session, key)
    assert res is not None and res.status == "held"
    assert ledger.available_stars(db_session, user) == 5

    # Insufficient for a second independent op while retry hold is active.
    with pytest.raises(ForbiddenError, match="available"):
        _assert_magic_spend_if_needed(
            db_session, user, durable_id="other-op", operation_id="other-op"
        )


def test_recovery_never_releases_captured_or_active(
    db_session, stars_env, monkeypatch
):
    """Recovery re-reads under wallet lock; skips captured + active linked jobs."""
    user = _user(db_session, balance=100)
    # --- Captured reservation must never be released ---
    k_cap = _assert_magic_spend_if_needed(
        db_session, user, durable_id="cap-op", operation_id="cap-op"
    )
    ai_stars.capture_stars_reservation(db_session, user, idempotency_key=k_cap)
    res_cap = ledger.find_reservation_by_idempotency(db_session, k_cap)
    assert res_cap is not None and res_cap.status == "captured"
    _age_reservation(db_session, res_cap, hours=5)

    # --- Active dual: one failed linked job + one still running sibling ---
    op = f"dual-{uuid.uuid4().hex[:8]}"
    k_dual = _assert_magic_spend_if_needed(
        db_session, user, durable_id=op, operation_id=op
    )
    res_dual = ledger.find_reservation_by_idempotency(db_session, k_dual)
    assert res_dual is not None and res_dual.status == "held"

    failed = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        design_id=None,
        job_type="sketch_polish",
        status="failed",
        input_data=ledger.stamp_reservation_identity(
            {
                "magic_operation_id": op,
                "studio_side": "front",
                "idempotency_key": f"front-{op}",
            },
            res_key=k_dual,
            durable_id=op,
        ),
        result_data=None,
        error_message="provider fail",
    )
    running = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        design_id=None,
        job_type="sketch_polish",
        status="running",
        input_data=ledger.stamp_reservation_identity(
            {
                "magic_operation_id": op,
                "studio_side": "back",
                "idempotency_key": f"back-{op}",
            },
            res_key=k_dual,
            durable_id=op,
        ),
        result_data=None,
        error_message=None,
    )
    db_session.add(failed)
    db_session.add(running)
    db_session.flush()
    # Point reservation at the failed side (the bug: recovery used to release).
    res_dual.ai_job_id = failed.id
    _age_reservation(db_session, res_dual, hours=5)
    db_session.flush()

    # --- Truly abandoned: held + all linked jobs failed ---
    op_dead = f"dead-{uuid.uuid4().hex[:8]}"
    k_dead = _assert_magic_spend_if_needed(
        db_session, user, durable_id=op_dead, operation_id=op_dead
    )
    res_dead = ledger.find_reservation_by_idempotency(db_session, k_dead)
    dead_job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        design_id=None,
        job_type="sketch_polish",
        status="failed",
        input_data=ledger.stamp_reservation_identity(
            {"magic_operation_id": op_dead, "idempotency_key": f"solo-{op_dead}"},
            res_key=k_dead,
            durable_id=op_dead,
        ),
        result_data=None,
        error_message="crash",
    )
    db_session.add(dead_job)
    db_session.flush()
    res_dead.ai_job_id = dead_job.id
    _age_reservation(db_session, res_dead, hours=5)
    db_session.flush()

    n = ai_stars.recover_abandoned_reservations(
        db_session, older_than_seconds=60, limit=50
    )
    assert n >= 1

    db_session.refresh(res_cap)
    db_session.refresh(res_dual)
    db_session.refresh(res_dead)
    assert res_cap.status == "captured"
    assert res_dual.status == "held", "must not release while sibling still running"
    assert res_dead.status == "released"


def test_recovery_skips_when_status_flips_to_captured_under_lock(
    db_session, stars_env
):
    """Simulate capture winning the race: recovery must no-op after re-read."""
    user = _user(db_session, balance=50)
    key = _assert_magic_spend_if_needed(
        db_session, user, durable_id="race-op", operation_id="race-op"
    )
    res = ledger.find_reservation_by_idempotency(db_session, key)
    assert res is not None
    _age_reservation(db_session, res, hours=4)

    # Capture before recovery decides — status is no longer held under lock.
    ai_stars.capture_stars_reservation(db_session, user, idempotency_key=key)
    db_session.refresh(res)
    assert res.status == "captured"

    n = ai_stars.recover_abandoned_reservations(
        db_session, older_than_seconds=60, limit=50
    )
    db_session.refresh(res)
    assert res.status == "captured"
    # May release other orphans in the DB; this reservation must stay captured.
    assert n >= 0
    assert (
        db_session.query(StarsWalletReservation)
        .filter(
            StarsWalletReservation.id == res.id,
            StarsWalletReservation.status == "captured",
        )
        .count()
        == 1
    )


def test_reacquire_respects_available_after_holds(db_session, stars_env):
    user = _user(db_session, balance=15)
    k1 = _assert_magic_spend_if_needed(
        db_session, user, durable_id="a", operation_id="a"
    )
    ai_stars.release_stars_reservation(db_session, user, idempotency_key=k1)
    # Another op holds 10 of 15.
    _assert_magic_spend_if_needed(db_session, user, durable_id="b", operation_id="b")
    assert ledger.available_stars(db_session, user) == 5
    with pytest.raises(ForbiddenError, match="available"):
        _assert_magic_spend_if_needed(
            db_session, user, durable_id="a", operation_id="a"
        )
