"""Universal post-credit reward confirmation queue."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.core.config import get_settings
from app.models.competition import RewardConfirmation
from app.models.user import User
from app.services.login_streak import record_daily_checkin
from app.services.reward_confirmations import copy_for_reason, reason_is_confirmable
from tests.auth_test_helpers import register_with_invite
from tests.test_looks_api import _auth


def _user(db, email: str, username: str) -> User:
    return db.query(User).filter(User.email == email).one()


def test_copy_and_gate_cover_all_social_rewards():
    assert reason_is_confirmable("login_streak")
    assert reason_is_confirmable("competition_top_design")
    assert reason_is_confirmable("competition_top_designer")
    assert reason_is_confirmable("competition_community_champion")
    assert reason_is_confirmable("competition_top_supporter")
    assert reason_is_confirmable("competition_top_commenter")
    assert reason_is_confirmable("competition_top_rater")
    assert not reason_is_confirmable("fitting_room_tip")

    title, _ = copy_for_reason("login_streak", stars_amount=10)
    assert title == "Seven-day login streak"
    title, _ = copy_for_reason("competition_top_design", stars_amount=50)
    assert title == "Top Design"
    title, _ = copy_for_reason("competition_top_designer", stars_amount=50)
    assert title == "Top Designer"


def test_streak_credit_enqueues_confirmation_and_ack_api(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()

    tokens = register_with_invite(client, db_session, "rc_streak@example.com", "rcStreak")
    user = _user(db_session, "rc_streak@example.com", "rcStreak")
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    for i in range(7):
        status = record_daily_checkin(db_session, user, now=start + timedelta(days=i))
    assert status.rewarded_this_checkin is True
    assert status.cycle_day == 7

    pending = (
        db_session.query(RewardConfirmation)
        .filter(
            RewardConfirmation.user_id == user.id,
            RewardConfirmation.acknowledged_at.is_(None),
        )
        .all()
    )
    assert len(pending) == 1
    assert pending[0].reason == "login_streak"
    assert pending[0].stars_amount == 10
    assert pending[0].title == "Seven-day login streak"

    listed = client.get(
        "/api/v1/competitions/rewards/confirmations/pending",
        headers=_auth(tokens),
    )
    assert listed.status_code == 200, listed.text
    body = listed.json()
    assert len(body) == 1
    conf_id = body[0]["id"]
    assert body[0]["stars_amount"] == 10

    ack = client.post(
        f"/api/v1/competitions/rewards/confirmations/{conf_id}/ack",
        headers=_auth(tokens),
    )
    assert ack.status_code == 200, ack.text
    assert ack.json()["acknowledged_at"]

    # Idempotent ack + empty pending queue.
    again = client.post(
        f"/api/v1/competitions/rewards/confirmations/{conf_id}/ack",
        headers=_auth(tokens),
    )
    assert again.status_code == 200
    empty = client.get(
        "/api/v1/competitions/rewards/confirmations/pending",
        headers=_auth(tokens),
    )
    assert empty.json() == []
    get_settings.cache_clear()


def test_cycle_day_uses_reward_streak_not_visit_streak(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-24")
    get_settings.cache_clear()

    tokens = register_with_invite(client, db_session, "rc_cycle@example.com", "rcCycle")
    user = _user(db_session, "rc_cycle@example.com", "rcCycle")
    # Pre-activation visit days inflate current_streak only.
    early = datetime(2026, 11, 20, 10, tzinfo=timezone.utc)
    for i in range(4):
        record_daily_checkin(db_session, user, now=early + timedelta(days=i))
    # Eligible reward days after boundary.
    late = datetime(2026, 11, 24, 10, tzinfo=timezone.utc)
    for i in range(6):
        status = record_daily_checkin(db_session, user, now=late + timedelta(days=i))
    assert status.current_streak == 10  # 4 pre + 6 post continuous? gap?
    # 2026-11-20..23 then 24..29 — contiguous, so current_streak=10, reward_streak=6
    assert status.reward_streak == 6
    assert status.cycle_day == 6
    assert status.rewarded_this_checkin is False

    res = client.get("/api/v1/competitions/streak", headers=_auth(tokens))
    assert res.status_code == 200
    body = res.json()
    assert body["cycle_day"] == 6
    assert body["reward_streak"] == 6
    get_settings.cache_clear()
