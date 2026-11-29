"""P4 reservation E2E regressions through enqueue / settle paths (mocked providers)."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pytest
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.models.ai_job import AIJob
from app.models.fabric_asset import FabricAsset
from app.models.stars_wallet import StarsWalletReservation
from app.models.user import User
from app.services import ai_stars, ai_service, fabric_ai_service
from app.services.stars_wallet_accounting import (
    STARS_RESERVATION_KEY_FIELD,
    reservation_key_from_payload,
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


def _user(db, *, balance=100) -> User:
    tag = uuid.uuid4().hex[:8]
    u = User(
        email=f"p4e2e-{tag}@example.com",
        username=f"p4e{tag}",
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


def _png() -> bytes:
    # Minimal valid PNG header is not enough for PIL normalize — use tiny RGB PNG.
    import io

    from PIL import Image

    buf = io.BytesIO()
    Image.new("RGB", (64, 64), (200, 100, 50)).save(buf, format="PNG")
    return buf.getvalue()


def test_direct_try_on_settles_with_stamped_client_key_not_job_id(db_session, stars_env):
    """Direct Try On reserves with client idempotency key and must capture that key."""
    user = _user(db_session, balance=50)
    client_key = f"try_on:client:{uuid.uuid4().hex}"
    durable = client_key  # no smart_operation_id

    res_key = ai_service._assert_magic_spend_if_needed(
        db_session, user, durable_id=durable, operation_id=None
    )
    assert client_key in res_key
    assert ":none" not in res_key

    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_try_on",
        status="completed",
        input_data={
            "idempotency_key": client_key,
            "provider": "openai",
            "mode": "try_on_person",
            STARS_RESERVATION_KEY_FIELD: res_key,
            "stars_reservation_durable_id": durable,
        },
        result_data={"summary": "ok"},
    )
    db_session.add(job)
    db_session.flush()
    ai_stars.link_reservation_to_job(
        db_session, idempotency_key=res_key, ai_job_id=job.id
    )
    db_session.commit()

    # Wrong-key capture (job.id) must not find the hold.
    with pytest.raises(ForbiddenError, match="reservation not found"):
        ai_stars.capture_stars_reservation(
            db_session,
            user,
            idempotency_key=f"stars_res:magic:{user.id}:{job.id}",
        )

    # Worker settle uses stamped key → success.
    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(job)
    assert user.ai_stars == 40
    assert (job.result_data or {}).get("stars_charge_evidence") == "debited"
    res = (
        db_session.query(StarsWalletReservation)
        .filter(StarsWalletReservation.idempotency_key == res_key)
        .one()
    )
    assert res.status == "captured"
    assert reservation_key_from_payload(job.input_data) == res_key


def test_direct_debit_respects_active_holds(db_session, stars_env):
    user = _user(db_session, balance=15)
    ai_stars.reserve_stars_for_feature(
        db_session,
        user,
        "magic",
        idempotency_key=f"stars_res:magic:{user.id}:hold-a",
        logical_operation_id="hold-a",
    )
    # Available = 5 — fabric 5 fits; magic 10 must fail.
    ai_stars.debit_stars(
        db_session, user, "fabric", idempotency_key="e2e-fab-ok"
    )
    assert user.ai_stars == 10
    with pytest.raises(ForbiddenError, match="available"):
        ai_stars.debit_stars(
            db_session, user, "magic", idempotency_key="e2e-magic-blocked"
        )
    db_session.commit()


def test_p4_released_hold_does_not_legacy_debit(db_session, stars_env):
    user = _user(db_session, balance=50)
    durable = f"op-{uuid.uuid4().hex[:8]}"
    res_key = ai_service._assert_magic_spend_if_needed(
        db_session, user, durable_id=durable, operation_id=durable
    )
    ai_stars.release_stars_reservation(
        db_session, user, idempotency_key=res_key, reason="simulated_cancel"
    )
    job = AIJob(
        user_id=user.id,
        job_type="personal_try_on",
        status="completed",
        input_data={
            "idempotency_key": durable,
            STARS_RESERVATION_KEY_FIELD: res_key,
            "stars_reservation_durable_id": durable,
            "smart_pipeline": {"smart_operation_id": durable},
        },
        result_data={"summary": "ok"},
    )
    db_session.add(job)
    db_session.commit()

    before = int(user.ai_stars or 0)
    with pytest.raises(ForbiddenError, match="no longer held|not settled"):
        with db_session.begin_nested():
            ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.refresh(user)
    assert user.ai_stars == before == 50  # no free delivery via legacy debit


def test_fabric_publish_and_capture_atomic(db_session, stars_env, monkeypatch):
    monkeypatch.setenv("MY_CROQUIS_AI_ENABLED", "true")
    monkeypatch.setenv("MY_CROQUIS_AI_LIVE_HTTP", "true")
    monkeypatch.setenv("MY_CROQUIS_AI_SPEND_CEILING_USD", "100")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-not-real")
    get_settings.cache_clear()

    user = _user(db_session, balance=20)
    user_id = user.id
    db_session.commit()

    # Capture fails after tile → no fabric row published.
    with patch(
        "app.services.fabric_ai_service.default_generate_fabric_png",
        return_value=_png(),
    ), patch(
        "app.services.ai_stars.capture_stars_reservation",
        side_effect=ForbiddenError("forced capture fail"),
    ):
        with pytest.raises(Exception):
            fabric_ai_service.create_ai_fabric_asset(
                db_session,
                user,
                prompt="soft wool herringbone fabric texture",
                color_hex="#8B7355",
                name="Wool",
            )

    # Service may rollback the request session on settle failure; re-bind identity.
    db_session.expire_all()
    fabrics = (
        db_session.query(FabricAsset)
        .filter(FabricAsset.owner_id == user_id, FabricAsset.deleted_at.is_(None))
        .all()
    )
    assert fabrics == []
    held = (
        db_session.query(StarsWalletReservation)
        .filter(
            StarsWalletReservation.user_id == user_id,
            StarsWalletReservation.feature == "fabric",
            StarsWalletReservation.status == "held",
        )
        .all()
    )
    # Hold released after capture failure.
    assert held == []
    fresh = db_session.get(User, user_id)
    assert fresh is not None
    assert fresh.ai_stars == 20


def test_fabric_success_commits_row_with_capture(db_session, stars_env, monkeypatch):
    monkeypatch.setenv("MY_CROQUIS_AI_ENABLED", "true")
    monkeypatch.setenv("MY_CROQUIS_AI_LIVE_HTTP", "true")
    monkeypatch.setenv("MY_CROQUIS_AI_SPEND_CEILING_USD", "100")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-not-real")
    get_settings.cache_clear()

    user = _user(db_session, balance=20)
    db_session.commit()
    with patch(
        "app.services.fabric_ai_service.default_generate_fabric_png",
        return_value=_png(),
    ):
        row = fabric_ai_service.create_ai_fabric_asset(
            db_session,
            user,
            prompt="soft linen weave fabric texture",
            color_hex="#C4B5A0",
            name="Linen",
        )
    assert row.id is not None
    db_session.refresh(user)
    assert user.ai_stars == 15
    captured = (
        db_session.query(StarsWalletReservation)
        .filter(
            StarsWalletReservation.user_id == user.id,
            StarsWalletReservation.feature == "fabric",
            StarsWalletReservation.status == "captured",
        )
        .count()
    )
    assert captured == 1


def test_abandoned_fabric_hold_recovery(engine, stars_env):
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db = SessionLocal()
    try:
        user = _user(db, balance=30)
        key = f"stars_res:fabric:{user.id}:{uuid.uuid4()}"
        ai_stars.reserve_stars_for_feature(
            db, user, "fabric", idempotency_key=key, logical_operation_id="fab-abandon"
        )
        res = (
            db.query(StarsWalletReservation)
            .filter(StarsWalletReservation.idempotency_key == key)
            .one()
        )
        res.created_at = datetime.now(timezone.utc) - timedelta(hours=2)
        db.add(res)
        db.commit()

        n = ai_stars.recover_abandoned_reservations(db, older_than_seconds=60, limit=10)
        db.commit()
        assert n >= 1
        db.refresh(res)
        assert res.status == "released"
    finally:
        db.close()


def test_fitting_room_enqueue_stamps_and_worker_settle(db_session, stars_env):
    """FR reserve stamps exact key; settle captures that key (enqueue→settle path)."""
    user = _user(db_session, balance=40)
    job = AIJob(
        user_id=user.id,
        job_type="fitting_room_try_on",
        status="queued",
        input_data={"mode": "fitting_room", "idempotency_key": "fr-e2e-1"},
    )
    db_session.add(job)
    db_session.flush()
    res_key = f"stars_res:fitting_room:{user.id}:{job.id}"
    ai_stars.reserve_stars_for_feature(
        db_session,
        user,
        "fitting_room",
        idempotency_key=res_key,
        logical_operation_id=str(job.id),
        ai_job_id=job.id,
    )
    from app.services.stars_wallet_accounting import stamp_reservation_identity

    job.input_data = stamp_reservation_identity(
        job.input_data, res_key=res_key, durable_id=str(job.id)
    )
    job.status = "completed"
    job.result_data = {"summary": "fr-ok"}
    db_session.add(job)
    db_session.commit()

    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 20
    res = (
        db_session.query(StarsWalletReservation)
        .filter(StarsWalletReservation.idempotency_key == res_key)
        .one()
    )
    assert res.status == "captured"
