"""PostgreSQL concurrency: two sessions cannot spend the same available Stars (P4)."""

from __future__ import annotations

import uuid
from concurrent.futures import ThreadPoolExecutor, as_completed

import pytest
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.models.user import User
from app.services import ai_stars


@pytest.fixture()
def stars_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AI_STARS_STARTING_BALANCE", "10")
    monkeypatch.setenv("AI_STARS_MAGIC_COST", "10")
    monkeypatch.setenv("AI_STARS_FABRIC_COST", "5")
    monkeypatch.setenv("AI_STARS_UNLIMITED_EMAILS", "")
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _session_factory(engine):
    return sessionmaker(autocommit=False, autoflush=False, bind=engine)


def test_two_sessions_only_one_magic_reservation(engine, stars_env):
    SessionLocal = _session_factory(engine)
    db = SessionLocal()
    try:
        user = User(
            email=f"p4conc-{uuid.uuid4().hex[:8]}@example.com",
            username=f"p4c{uuid.uuid4().hex[:8]}",
            hashed_password="x",
            is_admin=False,
            is_active=True,
            ai_stars=10,
            ai_stars_unlimited=False,
        )
        db.add(user)
        db.commit()
        user_id = user.id
    finally:
        db.close()

    outcomes: dict[str, str] = {}

    def attempt(key: str) -> str:
        s = SessionLocal()
        try:
            u = s.get(User, user_id)
            assert u is not None
            try:
                ai_stars.reserve_stars_for_feature(
                    s, u, "magic", idempotency_key=key, logical_operation_id=key
                )
                s.commit()
                return "ok"
            except ForbiddenError:
                s.rollback()
                return "forbidden"
        finally:
            s.close()

    with ThreadPoolExecutor(max_workers=2) as pool:
        futs = {
            pool.submit(attempt, "conc-a"): "a",
            pool.submit(attempt, "conc-b"): "b",
        }
        for fut in as_completed(futs):
            outcomes[futs[fut]] = fut.result()

    assert sorted(outcomes.values()) == ["forbidden", "ok"]

    s = SessionLocal()
    try:
        u = s.get(User, user_id)
        assert u is not None
        assert u.ai_stars == 10
        # Capture the winner.
        winner = "conc-a" if outcomes["a"] == "ok" else "conc-b"
        bal = ai_stars.capture_stars_reservation(s, u, idempotency_key=winner)
        s.commit()
        assert bal == 0
    finally:
        s.close()
