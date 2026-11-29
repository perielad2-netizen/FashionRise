"""Universal post-credit reward confirmation queue + streak accounting."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.core.config import get_settings
from app.models.competition import RewardConfirmation, StarPayout
from app.models.user import User
from app.services.login_streak import record_daily_checkin
from app.services.reward_confirmations import (
    copy_for_reason,
    enqueue_reward_confirmation,
    reason_is_confirmable,
)
from tests.auth_test_helpers import register_with_invite
from tests.test_looks_api import _auth


def _user(db, email: str, username: str) -> User:
    return db.query(User).filter(User.email == email).one()


def test_copy_and_gate_cover_all_social_rewards():
    assert reason_is_confirmable("login_streak")
    for cat in (
        "top_design",
        "top_designer",
        "community_champion",
        "top_supporter",
        "top_commenter",
        "top_rater",
    ):
        assert reason_is_confirmable(f"competition_{cat}")
    assert not reason_is_confirmable("fitting_room_tip")

    title, _ = copy_for_reason("login_streak", stars_amount=10)
    assert "Streak" in title
    title, _ = copy_for_reason("competition_top_design", stars_amount=50)
    assert title == "Top Design"
    title, _ = copy_for_reason("competition_top_designer", stars_amount=50)
    assert title == "Top Designer"


def test_enqueue_requires_matching_payout_evidence(db_session, client):
    register_with_invite(client, db_session, "rc_ev@example.com", "rcEv")
    user = _user(db_session, "rc_ev@example.com", "rcEv")
    missing = enqueue_reward_confirmation(
        db_session,
        user_id=user.id,
        payout_key="streak:missing",
        reason="login_streak",
        stars_amount=10,
    )
    assert missing is None

    payout = StarPayout(
        payout_key="streak:ok",
        user_id=user.id,
        amount=10,
        reason="login_streak",
    )
    db_session.add(payout)
    db_session.flush()
    bad_amount = enqueue_reward_confirmation(
        db_session,
        user_id=user.id,
        payout_key="streak:ok",
        reason="login_streak",
        stars_amount=99,
    )
    assert bad_amount is None
    ok = enqueue_reward_confirmation(
        db_session,
        user_id=user.id,
        payout_key="streak:ok",
        reason="login_streak",
        stars_amount=10,
        stars_settled_debt=3,
        stars_wallet_credit=7,
    )
    assert ok is not None
    assert ok.stars_settled_debt == 3
    assert ok.stars_wallet_credit == 7
    again = enqueue_reward_confirmation(
        db_session,
        user_id=user.id,
        payout_key="streak:ok",
        reason="login_streak",
        stars_amount=10,
    )
    assert again is not None and again.id == ok.id


def test_streak_days_1_6_no_payout_day_7_credits_10(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()

    tokens = register_with_invite(client, db_session, "rc_streak@example.com", "rcStreak")
    user = _user(db_session, "rc_streak@example.com", "rcStreak")
    before = int(user.ai_stars or 0)
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    for i in range(6):
        status = record_daily_checkin(db_session, user, now=start + timedelta(days=i))
        assert status.rewarded_this_checkin is False
        assert status.cycle_day == i + 1
    db_session.refresh(user)
    assert int(user.ai_stars or 0) == before

    day7 = record_daily_checkin(db_session, user, now=start + timedelta(days=6))
    assert day7.rewarded_this_checkin is True
    assert day7.stars_awarded == 10
    assert day7.cycle_day == 7
    db_session.refresh(user)
    assert int(user.ai_stars or 0) == before + 10

    pending = (
        db_session.query(RewardConfirmation)
        .filter(
            RewardConfirmation.user_id == user.id,
            RewardConfirmation.acknowledged_at.is_(None),
        )
        .all()
    )
    assert len(pending) == 1
    assert pending[0].stars_amount == 10

    # Day 8 starts a new cycle — no second credit yet.
    day8 = record_daily_checkin(db_session, user, now=start + timedelta(days=7))
    assert day8.rewarded_this_checkin is False
    assert day8.cycle_day == 1
    assert day8.reward_streak == 8

    # Days 8–14 → second 10★ credit.
    for i in range(8, 14):
        status = record_daily_checkin(db_session, user, now=start + timedelta(days=i))
    assert status.rewarded_this_checkin is True
    assert status.stars_awarded == 10
    assert status.cycle_day == 7
    db_session.refresh(user)
    assert int(user.ai_stars or 0) == before + 20
    assert (
        db_session.query(StarPayout)
        .filter(StarPayout.user_id == user.id, StarPayout.reason == "login_streak")
        .count()
        == 2
    )

    listed = client.get(
        "/api/v1/competitions/rewards/confirmations/pending",
        headers=_auth(tokens),
    )
    assert listed.status_code == 200
    assert len(listed.json()) == 2
    conf_id = listed.json()[0]["id"]
    ack = client.post(
        f"/api/v1/competitions/rewards/confirmations/{conf_id}/ack",
        headers=_auth(tokens),
    )
    assert ack.status_code == 200
    again = client.post(
        f"/api/v1/competitions/rewards/confirmations/{conf_id}/ack",
        headers=_auth(tokens),
    )
    assert again.status_code == 200
    get_settings.cache_clear()


def test_missed_day_resets_reward_cycle(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()
    register_with_invite(client, db_session, "rc_miss@example.com", "rcMiss")
    user = _user(db_session, "rc_miss@example.com", "rcMiss")
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    for i in range(3):
        record_daily_checkin(db_session, user, now=start + timedelta(days=i))
    missed = record_daily_checkin(db_session, user, now=start + timedelta(days=5))
    assert missed.reward_streak == 1
    assert missed.cycle_day == 1
    get_settings.cache_clear()


def test_pre_activation_visits_do_not_inflate_reward_streak(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-24")
    get_settings.cache_clear()
    tokens = register_with_invite(client, db_session, "rc_cycle@example.com", "rcCycle")
    user = _user(db_session, "rc_cycle@example.com", "rcCycle")
    early = datetime(2026, 11, 20, 10, tzinfo=timezone.utc)
    for i in range(4):
        record_daily_checkin(db_session, user, now=early + timedelta(days=i))
    late = datetime(2026, 11, 24, 10, tzinfo=timezone.utc)
    for i in range(6):
        status = record_daily_checkin(db_session, user, now=late + timedelta(days=i))
    assert status.reward_streak == 6
    assert status.cycle_day == 6
    assert status.rewarded_this_checkin is False
    res = client.get("/api/v1/competitions/streak", headers=_auth(tokens))
    assert res.json()["cycle_day"] == 6
    get_settings.cache_clear()


def test_disabled_streak_gate_no_credit(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "false")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()
    register_with_invite(client, db_session, "rc_off@example.com", "rcOff")
    user = _user(db_session, "rc_off@example.com", "rcOff")
    before = int(user.ai_stars or 0)
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    for i in range(7):
        status = record_daily_checkin(db_session, user, now=start + timedelta(days=i))
    assert status.rewarded_this_checkin is False
    assert status.rewards_enabled is False
    db_session.refresh(user)
    assert int(user.ai_stars or 0) == before
    get_settings.cache_clear()


def test_same_day_and_idempotent_payout_no_double_credit(client, db_session, monkeypatch):
    """Repeated check-ins / payout retries must not double-credit or duplicate confirmations."""
    from app.services.competition_awards import credit_payout_idempotent

    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()
    register_with_invite(client, db_session, "rc_race@example.com", "rcRace")
    user = _user(db_session, "rc_race@example.com", "rcRace")
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    for i in range(7):
        status = record_daily_checkin(db_session, user, now=start + timedelta(days=i))
    assert status.rewarded_this_checkin is True
    before = int(user.ai_stars or 0)
    again = record_daily_checkin(db_session, user, now=start + timedelta(days=6))
    assert again.rewarded_this_checkin is False
    db_session.refresh(user)
    assert int(user.ai_stars or 0) == before

    payout_key = f"streak:{user.id}:{(start + timedelta(days=6)).date().isoformat()}:cycle1"
    assert (
        credit_payout_idempotent(
            db_session,
            user_id=user.id,
            amount=10,
            payout_key=payout_key,
            reason="login_streak",
        )
        is False
    )
    db_session.commit()
    assert (
        db_session.query(StarPayout)
        .filter(StarPayout.user_id == user.id, StarPayout.reason == "login_streak")
        .count()
        == 1
    )
    assert (
        db_session.query(RewardConfirmation)
        .filter(RewardConfirmation.user_id == user.id)
        .count()
        == 1
    )
    get_settings.cache_clear()


def test_ack_ownership_enforced(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()
    tokens_a = register_with_invite(client, db_session, "rc_own_a@example.com", "rcOwnA")
    tokens_b = register_with_invite(client, db_session, "rc_own_b@example.com", "rcOwnB")
    user_a = _user(db_session, "rc_own_a@example.com", "rcOwnA")
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    for i in range(7):
        record_daily_checkin(db_session, user_a, now=start + timedelta(days=i))
    pending = client.get(
        "/api/v1/competitions/rewards/confirmations/pending",
        headers=_auth(tokens_a),
    ).json()
    conf_id = pending[0]["id"]
    denied = client.post(
        f"/api/v1/competitions/rewards/confirmations/{conf_id}/ack",
        headers=_auth(tokens_b),
    )
    assert denied.status_code in (403, 404)
    empty_b = client.get(
        "/api/v1/competitions/rewards/confirmations/pending",
        headers=_auth(tokens_b),
    )
    assert empty_b.json() == []
    get_settings.cache_clear()


def test_refund_debt_settlement_reflected_on_confirmation(client, db_session, monkeypatch):
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()
    register_with_invite(client, db_session, "rc_debt@example.com", "rcDebt")
    user = _user(db_session, "rc_debt@example.com", "rcDebt")
    user.ai_stars_iap_debt = 4
    db_session.add(user)
    db_session.commit()
    before = int(user.ai_stars or 0)
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    for i in range(7):
        status = record_daily_checkin(db_session, user, now=start + timedelta(days=i))
    assert status.rewarded_this_checkin is True
    db_session.refresh(user)
    assert int(user.ai_stars_iap_debt or 0) == 0
    assert int(user.ai_stars or 0) == before + 6
    conf = (
        db_session.query(RewardConfirmation)
        .filter(RewardConfirmation.user_id == user.id)
        .one()
    )
    assert conf.stars_amount == 10
    assert conf.stars_settled_debt == 4
    assert conf.stars_wallet_credit == 6
    assert conf.stars_settled_debt + conf.stars_wallet_credit == conf.stars_amount
    get_settings.cache_clear()


def test_cycle_reward_credited_requires_payout_evidence(client, db_session, monkeypatch):
    from app.services.login_streak import has_payout, streak_status

    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_ENABLED", "true")
    monkeypatch.setenv("FASHIONRISE_STREAK_REWARDS_START_DATE", "2026-11-01")
    get_settings.cache_clear()
    register_with_invite(client, db_session, "rc_cred@example.com", "rcCred")
    user = _user(db_session, "rc_cred@example.com", "rcCred")
    start = datetime(2026, 11, 1, 10, tzinfo=timezone.utc)
    day7 = start + timedelta(days=6)
    for i in range(7):
        status = record_daily_checkin(db_session, user, now=start + timedelta(days=i))
    assert status.cycle_day == 7
    assert status.rewarded_this_checkin is True
    assert status.cycle_reward_credited is True
    assert has_payout(db_session, f"streak:{user.id}:{day7.date().isoformat()}:cycle1")
    # Freeze "today" to the reward day so GET-style status still sees the active cycle.
    frozen = streak_status(db_session, user, now=day7)
    assert frozen.cycle_day == 7
    assert frozen.cycle_reward_credited is True
    get_settings.cache_clear()
