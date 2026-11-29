"""PostgreSQL: independent-session cancel vs debit settle races (P1 wallet hotfix).

Uses real sessions (not the nested db_session fixture) so advisory locks and
FOR UPDATE + populate_existing behave like production transactions.
Providers are never called — jobs are settled via debit_magic_stars_on_success.
"""

from __future__ import annotations

import threading
import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed

import pytest
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.models.ai_job import AIJob
from app.models.user import User
from app.services import ai_service, ai_stars


@pytest.fixture()
def stars_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AI_STARS_STARTING_BALANCE", "10")
    monkeypatch.setenv("AI_STARS_MAGIC_COST", "10")
    monkeypatch.setenv("AI_STARS_TRY_ON_PERSON_COST", "20")
    monkeypatch.setenv("AI_STARS_FITTING_ROOM_COST", "20")
    monkeypatch.setenv("AI_STARS_UNLIMITED_EMAILS", "")
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _session_factory(engine):
    return sessionmaker(autocommit=False, autoflush=False, bind=engine)


def _seed_user_job(
    SessionLocal,
    *,
    email: str,
    username: str,
    balance: int,
    status: str = "running",
    job_type: str = "personal_try_on",
    input_data: dict | None = None,
    result_data: dict | None = None,
) -> tuple[uuid.UUID, uuid.UUID]:
    db = SessionLocal()
    try:
        user = User(
            email=email,
            username=username,
            hashed_password="x",
            is_admin=False,
            is_active=True,
            ai_stars=balance,
            ai_stars_unlimited=False,
        )
        db.add(user)
        db.flush()
        job = AIJob(
            id=uuid.uuid4(),
            user_id=user.id,
            job_type=job_type,
            status=status,
            input_data=input_data or {},
            result_data=result_data or {},
        )
        db.add(job)
        db.commit()
        return user.id, job.id
    finally:
        db.close()


def test_cancel_wins_before_completion_independent_sessions(engine, stars_env):
    """Cancel commits failed first; debit session must not charge or resurrect completed."""
    SessionLocal = _session_factory(engine)
    user_id, job_id = _seed_user_job(
        SessionLocal,
        email=f"cancel_wins_{uuid.uuid4().hex[:8]}@example.com",
        username=f"cw_{uuid.uuid4().hex[:8]}",
        balance=50,
        status="running",
    )
    cancel_done = threading.Event()
    outcomes: dict[str, object] = {}

    def cancel_txn() -> None:
        db = SessionLocal()
        try:
            user = db.get(User, user_id)
            assert user is not None
            out = ai_service.cancel_ai_job(db, user, job_id)
            outcomes["cancel_status"] = out.status
            cancel_done.set()
        finally:
            db.close()

    def debit_txn() -> None:
        db = SessionLocal()
        try:
            assert cancel_done.wait(timeout=10)
            job = db.get(AIJob, job_id)
            assert job is not None
            # Simulate worker that already finished the provider in-memory.
            job.status = "completed"
            job.result_data = {"summary": "stale completed"}
            ai_service.debit_magic_stars_on_success(db, job)
            db.commit()
            outcomes["debit_job_status"] = job.status
            outcomes["debit_stars_debited"] = (job.result_data or {}).get("stars_debited")
        finally:
            db.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futs = [pool.submit(cancel_txn), pool.submit(debit_txn)]
        for f in as_completed(futs):
            f.result(timeout=20)

    verify = SessionLocal()
    try:
        user = verify.get(User, user_id)
        job = verify.get(AIJob, job_id)
        assert user is not None and job is not None
        assert user.ai_stars == 50
        assert job.status == "failed"
        assert (job.input_data or {}).get("cancel_requested") is True
        assert (job.result_data or {}).get("stars_debited") is not True
        assert outcomes["cancel_status"] == "failed"
        assert outcomes["debit_job_status"] == "failed"
    finally:
        verify.close()


def test_completion_wins_before_cancel_independent_sessions(engine, stars_env):
    """Debit+complete commits first; cancel must preserve charge and assets."""
    SessionLocal = _session_factory(engine)
    user_id, job_id = _seed_user_job(
        SessionLocal,
        email=f"debit_wins_{uuid.uuid4().hex[:8]}@example.com",
        username=f"dw_{uuid.uuid4().hex[:8]}",
        balance=50,
        status="running",
    )
    debit_done = threading.Event()

    def debit_txn() -> None:
        db = SessionLocal()
        try:
            job = db.get(AIJob, job_id)
            assert job is not None
            job.status = "completed"
            job.result_data = {"summary": "look ready", "image_base64": "data:x"}
            ai_service.debit_magic_stars_on_success(db, job)
            db.commit()
            debit_done.set()
        finally:
            db.close()

    def cancel_txn() -> None:
        db = SessionLocal()
        try:
            assert debit_done.wait(timeout=10)
            user = db.get(User, user_id)
            assert user is not None
            out = ai_service.cancel_ai_job(db, user, job_id)
            assert out.status == "completed"
        finally:
            db.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futs = [pool.submit(debit_txn), pool.submit(cancel_txn)]
        for f in as_completed(futs):
            f.result(timeout=20)

    verify = SessionLocal()
    try:
        user = verify.get(User, user_id)
        job = verify.get(AIJob, job_id)
        assert user is not None and job is not None
        assert user.ai_stars == 30
        assert job.status == "completed"
        assert (job.result_data or {}).get("stars_debited") is True
        assert (job.result_data or {}).get("stars_charged_amount") == 20
        assert (job.result_data or {}).get("stars_refunded_on_cancel") is not True
        assert (job.result_data or {}).get("cancel_after_complete_ignored") is True
        assert (job.result_data or {}).get("summary") == "look ready"
    finally:
        verify.close()


def test_wallet_populate_existing_after_concurrent_balance_change(engine, stars_env):
    """Identity-map User must not keep a stale balance across independent commits."""
    SessionLocal = _session_factory(engine)
    boot = SessionLocal()
    try:
        user = User(
            email=f"fresh_bal_{uuid.uuid4().hex[:8]}@example.com",
            username=f"fb_{uuid.uuid4().hex[:8]}",
            hashed_password="x",
            is_admin=False,
            is_active=True,
            ai_stars=50,
            ai_stars_unlimited=False,
        )
        boot.add(user)
        boot.commit()
        user_id = user.id
    finally:
        boot.close()

    db_a = SessionLocal()
    try:
        user_a = db_a.get(User, user_id)
        assert user_a is not None
        assert user_a.ai_stars == 50

        db_b = SessionLocal()
        try:
            user_b = db_b.get(User, user_id)
            assert user_b is not None
            user_b.ai_stars = 30
            db_b.commit()
        finally:
            db_b.close()

        # Stale identity-map still shows 50 until locked read with populate_existing.
        assert user_a.ai_stars == 50
        remaining = ai_stars.debit_magic_stars(
            db_a, user_a, idempotency_key="cancel-conc-stale-map-1"
        )
        db_a.commit()
        assert remaining == 20  # 30 - 10, not 50 - 10
        assert user_a.ai_stars == 20
    finally:
        db_a.close()


def test_repeated_cancel_after_complete_no_duplicate_refund(engine, stars_env):
    SessionLocal = _session_factory(engine)
    user_id, job_id = _seed_user_job(
        SessionLocal,
        email=f"rep_cancel_{uuid.uuid4().hex[:8]}@example.com",
        username=f"rc_{uuid.uuid4().hex[:8]}",
        balance=50,
        status="completed",
        result_data={
            "summary": "ready",
            "stars_debited": True,
            "stars_charged_amount": 20,
            "stars_charge_evidence": "debited",
        },
    )
    # Reduce wallet to match a prior debit (50 − 20 try-on).
    boot = SessionLocal()
    try:
        u = boot.get(User, user_id)
        assert u is not None
        u.ai_stars = 30
        boot.commit()
    finally:
        boot.close()

    for _ in range(3):
        db = SessionLocal()
        try:
            user = db.get(User, user_id)
            assert user is not None
            ai_service.cancel_ai_job(db, user, job_id)
        finally:
            db.close()

    verify = SessionLocal()
    try:
        user = verify.get(User, user_id)
        job = verify.get(AIJob, job_id)
        assert user is not None and job is not None
        assert user.ai_stars == 30
        assert job.status == "completed"
        assert (job.result_data or {}).get("stars_refunded_on_cancel") is not True
    finally:
        verify.close()


def test_dual_magic_concurrent_debit_one_charge(engine, stars_env):
    """Both dual sides settling in parallel must charge Stars exactly once."""
    SessionLocal = _session_factory(engine)
    op = str(uuid.uuid4())
    boot = SessionLocal()
    try:
        user = User(
            email=f"dual_race_{uuid.uuid4().hex[:8]}@example.com",
            username=f"dr_{uuid.uuid4().hex[:8]}",
            hashed_password="x",
            is_admin=False,
            is_active=True,
            ai_stars=50,
            ai_stars_unlimited=False,
        )
        boot.add(user)
        boot.flush()
        front = AIJob(
            id=uuid.uuid4(),
            user_id=user.id,
            job_type="sketch_polish",
            status="completed",
            input_data={
                "magic_operation_id": op,
                "studio_side": "front",
                "linked_dual_attempt": True,
            },
            result_data={"summary": "front"},
        )
        back = AIJob(
            id=uuid.uuid4(),
            user_id=user.id,
            job_type="sketch_polish",
            status="completed",
            input_data={
                "magic_operation_id": op,
                "studio_side": "back",
                "linked_dual_attempt": True,
            },
            result_data={"summary": "back"},
        )
        boot.add_all([front, back])
        boot.commit()
        user_id, front_id, back_id = user.id, front.id, back.id
    finally:
        boot.close()

    barrier = threading.Barrier(2)
    errors: list[BaseException] = []

    def settle(job_id: uuid.UUID) -> None:
        db = SessionLocal()
        try:
            job = db.get(AIJob, job_id)
            assert job is not None
            barrier.wait(timeout=10)
            ai_service.debit_magic_stars_on_success(db, job)
            db.commit()
        except BaseException as exc:  # noqa: BLE001
            errors.append(exc)
            try:
                db.rollback()
            except Exception:  # noqa: BLE001, S110
                pass
            raise
        finally:
            db.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futs = [pool.submit(settle, front_id), pool.submit(settle, back_id)]
        for f in as_completed(futs):
            f.result(timeout=20)
    assert not errors

    verify = SessionLocal()
    try:
        user = verify.get(User, user_id)
        front = verify.get(AIJob, front_id)
        back = verify.get(AIJob, back_id)
        assert user is not None and front is not None and back is not None
        assert user.ai_stars == 40
        evidences = {
            (front.result_data or {}).get("stars_charge_evidence"),
            (back.result_data or {}).get("stars_charge_evidence"),
        }
        assert "debited" in evidences
        # Sibling may be marker or also already_charged depending on race timing.
        assert evidences <= {"debited", "sibling_marker", "already_charged"}
        charged_amounts = [
            (front.result_data or {}).get("stars_charged_amount"),
            (back.result_data or {}).get("stars_charged_amount"),
        ]
        assert charged_amounts.count(10) == 1
    finally:
        verify.close()


def test_advisory_race_cancel_vs_debit_exclusive_outcome(engine, stars_env):
    """Simultaneous cancel and debit serialize on advisory — exactly one winner."""
    SessionLocal = _session_factory(engine)
    user_id, job_id = _seed_user_job(
        SessionLocal,
        email=f"adv_race_{uuid.uuid4().hex[:8]}@example.com",
        username=f"ar_{uuid.uuid4().hex[:8]}",
        balance=50,
        status="running",
    )
    barrier = threading.Barrier(2)

    def cancel_txn() -> None:
        db = SessionLocal()
        try:
            user = db.get(User, user_id)
            assert user is not None
            barrier.wait(timeout=10)
            ai_service.cancel_ai_job(db, user, job_id)
        finally:
            db.close()

    def debit_txn() -> None:
        db = SessionLocal()
        try:
            job = db.get(AIJob, job_id)
            assert job is not None
            job.status = "completed"
            job.result_data = {"summary": "race"}
            barrier.wait(timeout=10)
            ai_service.debit_magic_stars_on_success(db, job)
            db.commit()
        finally:
            db.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futs = [pool.submit(cancel_txn), pool.submit(debit_txn)]
        for f in as_completed(futs):
            f.result(timeout=20)

    verify = SessionLocal()
    try:
        user = verify.get(User, user_id)
        job = verify.get(AIJob, job_id)
        assert user is not None and job is not None
        if job.status == "completed":
            assert user.ai_stars == 30
            assert (job.result_data or {}).get("stars_debited") is True
            assert (job.input_data or {}).get("cancel_requested") is not True
        else:
            assert job.status == "failed"
            assert user.ai_stars == 50
            assert (job.input_data or {}).get("cancel_requested") is True
            assert (job.result_data or {}).get("stars_debited") is not True
    finally:
        verify.close()
