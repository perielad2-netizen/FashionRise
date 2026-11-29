"""AI Stars wallet — starting balance, Magic debit, owner unlimited."""

from __future__ import annotations

import base64
import uuid
from unittest.mock import patch

import pytest

from app.core.config import get_settings
from app.core.errors import ForbiddenError
from app.models.ai_job import AIJob
from app.models.user import User
from app.schemas.ai import AIJobCreate
from app.services import ai_stars, ai_service
from app.services.ai_worker import run_magic_worker_tick
from tests.auth_test_helpers import register_with_invite

_TINY_PNG = base64.b64encode(
    base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z2hQAAAAASUVORK5CYII="
    )
).decode("ascii")
_DATA_URL = f"data:image/png;base64,{_TINY_PNG}"


@pytest.fixture()
def stars_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AI_STARS_STARTING_BALANCE", "10")
    monkeypatch.setenv("AI_STARS_MAGIC_COST", "10")
    monkeypatch.setenv("AI_STARS_TRY_ON_PERSON_COST", "20")
    monkeypatch.setenv("AI_STARS_FITTING_ROOM_COST", "20")
    monkeypatch.setenv(
        "AI_STARS_UNLIMITED_EMAILS",
        "perielad@gmail.com,perielad2@gmail.com",
    )
    # Finite override is opt-in; empty by default (production must set explicitly).
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_new_user_starts_with_ten_stars(client, db_session, stars_env):
    tokens = register_with_invite(
        client, db_session, email="newbie@example.com", username="newbie_stars"
    )
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    body = me.json()
    assert body["ai_stars"] == 10
    assert body["ai_stars_unlimited"] is False


def test_owner_emails_unlimited(client, db_session, stars_env):
    tokens = register_with_invite(
        client, db_session, email="perielad@gmail.com", username="peri_owner"
    )
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {tokens['access_token']}"})
    assert me.status_code == 200
    body = me.json()
    assert body["ai_stars_unlimited"] is True


def test_debit_magic_once_then_block(db_session, stars_env):
    user = User(
        email="spender@example.com",
        username="spender",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    remaining = ai_stars.debit_magic_stars(
        db_session, user, idempotency_key="test-debit-start-1"
    )
    db_session.commit()
    assert remaining == 0

    with pytest.raises(ForbiddenError, match="Not enough Stars"):
        ai_stars.debit_magic_stars(
            db_session, user, idempotency_key="test-debit-start-2"
        )


def test_unlimited_never_debits(db_session, stars_env):
    user = User(
        email="perielad@gmail.com",
        username="peri_owner_debit",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    before = user.ai_stars
    remaining = ai_stars.debit_magic_stars(
        db_session, user, idempotency_key="test-unlimited-debit-1"
    )
    db_session.commit()
    assert remaining == before
    assert ai_stars.user_has_unlimited_stars(user) is True


def test_finite_override_unset_keeps_unlimited_owners(db_session, stars_env):
    """Empty/opt-out finite override must not demote unlimited owners."""
    assert get_settings().ai_stars_finite_override_emails == ""
    user = User(
        email="perielad2@gmail.com",
        username="peri2_default_unlimited",
        hashed_password="x",
        is_admin=True,
        is_active=True,
        ai_stars_unlimited=True,
        ai_stars=999_999,
    )
    db_session.add(user)
    db_session.commit()
    assert ai_stars.email_has_finite_override(user.email) is False
    assert ai_stars.user_has_unlimited_stars(user) is True
    assert user.is_admin is True


def test_finite_override_disables_unlimited_for_purchase_tester(
    db_session, stars_env, client, monkeypatch
):
    """Explicit AI_STARS_FINITE_OVERRIDE_EMAILS forces a real wallet; admin untouched."""
    from sqlalchemy import select

    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "perielad2@gmail.com")
    get_settings.cache_clear()

    tokens = register_with_invite(
        client, db_session, email="perielad2@gmail.com", username="peri2_finite"
    )
    user = db_session.scalar(select(User).where(User.email == "perielad2@gmail.com"))
    assert user is not None
    user.ai_stars_unlimited = True  # stale DB flag must not win over finite override
    user.is_admin = True
    user.ai_stars = 40
    db_session.commit()
    db_session.refresh(user)

    assert user.is_admin is True
    assert ai_stars.user_has_unlimited_stars(user) is False
    assert ai_stars.public_balance(user)["ai_stars_unlimited"] is False
    assert ai_stars.public_balance(user)["ai_stars"] == 40

    me = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert me.status_code == 200, me.text
    body = me.json()
    assert body["ai_stars_unlimited"] is False
    assert body["ai_stars"] == 40
    assert body["is_admin"] is True

    remaining = ai_stars.debit_stars(
        db_session, user, "magic", idempotency_key="test-finite-debit-1"
    )
    db_session.commit()
    assert remaining == 30
    db_session.refresh(user)
    assert user.ai_stars == 30
    assert user.is_admin is True

    credited = ai_stars.credit_stars(
        db_session,
        user,
        50,
        reason="iap_test",
        idempotency_key="test-iap-credit-1",
    )
    db_session.commit()
    assert credited == 80
    db_session.refresh(user)
    assert user.ai_stars == 80

    other = User(
        email="perielad@gmail.com",
        username="peri_still_unlimited",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(other)
    db_session.add(other)
    db_session.commit()
    assert ai_stars.user_has_unlimited_stars(other) is True


def test_reconcile_finite_override_clears_stale_db_flag(db_session, stars_env, monkeypatch):
    """Stale User.ai_stars_unlimited=True is persisted False under finite override.

    Effective spend already ignores the flag; clearing keeps /auth/me + ORM aligned
    so a failed client refresh cannot resurrect Unlimited chrome for purchase testers.
    Authorized unlimited accounts (no override) are untouched.
    """
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "perielad2@gmail.com")
    get_settings.cache_clear()

    finite = User(
        email="perielad2@gmail.com",
        username="peri2_reconcile",
        hashed_password="x",
        is_admin=True,
        is_active=True,
        ai_stars_unlimited=True,
        ai_stars=999_367,
    )
    keep = User(
        email="perielad@gmail.com",
        username="peri_keep_unlimited",
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars_unlimited=True,
        ai_stars=999_999,
    )
    db_session.add_all([finite, keep])
    db_session.commit()
    db_session.refresh(finite)
    db_session.refresh(keep)

    assert ai_stars.user_has_unlimited_stars(finite) is False
    assert ai_stars.reconcile_finite_override_db_flag(db_session, finite) is True
    db_session.commit()
    db_session.refresh(finite)
    assert finite.ai_stars_unlimited is False
    assert finite.ai_stars == 999_367
    assert finite.is_admin is True

    # Second call is a no-op once the flag is already clear.
    assert ai_stars.reconcile_finite_override_db_flag(db_session, finite) is False

    # Authorized unlimited (not on finite override) keeps DB flag.
    assert ai_stars.user_has_unlimited_stars(keep) is True
    assert ai_stars.reconcile_finite_override_db_flag(db_session, keep) is False
    db_session.refresh(keep)
    assert keep.ai_stars_unlimited is True


def test_clearing_finite_override_restores_unlimited(db_session, stars_env, monkeypatch):
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "perielad2@gmail.com")
    get_settings.cache_clear()

    user = User(
        email="perielad2@gmail.com",
        username="peri2_restore",
        hashed_password="x",
        is_admin=True,
        is_active=True,
        ai_stars_unlimited=True,
        ai_stars=100,
    )
    db_session.add(user)
    db_session.commit()
    assert ai_stars.user_has_unlimited_stars(user) is False

    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "")
    get_settings.cache_clear()
    assert ai_stars.user_has_unlimited_stars(user) is True
    assert user.is_admin is True


def test_magic_failure_does_not_reduce_stars(db_session, stars_env, monkeypatch):
    """Failed Magic must not charge Stars — only successful completion debits."""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-stars-fail")
    get_settings.cache_clear()

    user = User(
        email="magic_fail@example.com",
        username="magic_fail",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 10

    job = ai_service.enqueue_job(
        db_session,
        user,
        AIJobCreate(
            job_type="sketch_polish",
            input_data={
                "image_base64": _DATA_URL,
                "magic_operation_id": str(uuid.uuid4()),
                "reference_model_id": "female",
            },
        ),
    )
    db_session.refresh(user)
    assert user.ai_stars == 10
    assert job.status == "queued"

    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        side_effect=RuntimeError("provider exploded"),
    ):
        run_magic_worker_tick(db_session, limit=2)

    db_session.refresh(job)
    db_session.refresh(user)
    assert job.status == "failed"
    assert user.ai_stars == 10


def test_magic_success_debits_stars_once(db_session, stars_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-stars-ok")
    get_settings.cache_clear()

    user = User(
        email="magic_ok@example.com",
        username="magic_ok",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    op = str(uuid.uuid4())
    job = ai_service.enqueue_job(
        db_session,
        user,
        AIJobCreate(
            job_type="sketch_polish",
            input_data={
                "image_base64": _DATA_URL,
                "magic_operation_id": op,
                "reference_model_id": "female",
            },
        ),
    )
    db_session.refresh(user)
    assert user.ai_stars == 10

    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        return_value={"summary": "look ready", "image_base64": _DATA_URL},
    ):
        run_magic_worker_tick(db_session, limit=2)

    db_session.refresh(job)
    db_session.refresh(user)
    assert job.status == "completed"
    assert user.ai_stars == 0
    assert (job.result_data or {}).get("stars_debited") is True

    # Manual second debit attempt for same completed job is a no-op.
    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 0


def test_dual_magic_waits_for_both_sides_before_debit(db_session, stars_env, monkeypatch):
    """Front-only success must not bill; Stars drop once Front+Back both complete."""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-stars-dual")
    get_settings.cache_clear()

    user = User(
        email="magic_dual@example.com",
        username="magic_dual",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    op = str(uuid.uuid4())
    front = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="sketch_polish",
        status="queued",
        input_data={
            "image_base64": _DATA_URL,
            "magic_operation_id": op,
            "studio_side": "front",
            "linked_dual_attempt": True,
            "reference_model_id": "female",
        },
    )
    back = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="sketch_polish",
        status="queued",
        input_data={
            "image_base64": _DATA_URL,
            "magic_operation_id": op,
            "studio_side": "back",
            "linked_dual_attempt": True,
            "reference_model_id": "female",
        },
    )
    db_session.add_all([front, back])
    db_session.commit()

    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        return_value={"summary": "look ready", "image_base64": _DATA_URL},
    ):
        # Process only the front job first.
        front.status = "completed"
        front.result_data = {"summary": "front ready"}
        db_session.commit()
        ai_service.debit_magic_stars_on_success(db_session, front)
        db_session.commit()
        db_session.refresh(user)
        assert user.ai_stars == 10

        back.status = "completed"
        back.result_data = {"summary": "back ready"}
        db_session.commit()
        ai_service.debit_magic_stars_on_success(db_session, back)
        db_session.commit()

    db_session.refresh(user)
    db_session.refresh(front)
    db_session.refresh(back)
    assert user.ai_stars == 0
    assert (front.result_data or {}).get("stars_debited") is True
    assert (back.result_data or {}).get("stars_debited") is True


def test_try_on_success_debits_try_on_person_stars_once(db_session, stars_env):
    """Final Try On look success bills Try On Person Stars (20); realism must not."""
    user = _seed_finite_user(
        db_session, email="tryon_stars@example.com", username="tryon_stars", balance=50
    )

    smart_op = str(uuid.uuid4())
    realism = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_garment_realism",
        status="completed",
        input_data={"mode": "garment_realism"},
        result_data={"summary": "plate ready"},
    )
    try_on = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_try_on",
        status="completed",
        input_data={
            "provider": "fashn",
            "mode": "try_on_person",
            "smart_pipeline": {
                "smart_operation_id": smart_op,
                "path": "openai->fashn_max",
                "user_visible_charge_units": 1,
            },
        },
        result_data={"summary": "try-on ready", "image_base64": _DATA_URL},
    )
    db_session.add_all([realism, try_on])
    db_session.commit()

    ai_service.debit_magic_stars_on_success(db_session, realism)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 50
    assert (realism.result_data or {}).get("stars_debited") is not True

    ai_service.debit_magic_stars_on_success(db_session, try_on)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(try_on)
    assert user.ai_stars == 30
    assert (try_on.result_data or {}).get("stars_debited") is True
    assert (try_on.result_data or {}).get("stars_charged_amount") == 20

    # Max sibling under the same smart op must not bill again.
    max_job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_try_on",
        status="completed",
        input_data={
            "provider": "fashn_max",
            "smart_pipeline": {"smart_operation_id": smart_op, "path": "openai->fashn_max"},
        },
        result_data={"summary": "max ready"},
    )
    db_session.add(max_job)
    db_session.commit()
    # Restore balance to prove second debit is skipped even if Stars remain.
    user.ai_stars = 50
    db_session.commit()
    ai_service.debit_magic_stars_on_success(db_session, max_job)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 50


def test_cancel_before_settle_skips_stars_debit(db_session, stars_env, monkeypatch):
    """Owner cancel mid-generation must not charge even if the provider finishes."""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-stars-cancel")
    get_settings.cache_clear()

    user = User(
        email="magic_cancel@example.com",
        username="magic_cancel",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 10

    op = str(uuid.uuid4())
    job = ai_service.enqueue_job(
        db_session,
        user,
        AIJobCreate(
            job_type="sketch_polish",
            input_data={
                "image_base64": _DATA_URL,
                "magic_operation_id": op,
                "reference_model_id": "female",
            },
        ),
    )
    cancelled = ai_service.cancel_ai_job(db_session, user, job.id)
    assert cancelled.status == "failed"
    assert (cancelled.input_data or {}).get("cancel_requested") is True

    # Worker tick must not revive a cancelled queued/failed job into a charge.
    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        return_value={"summary": "look ready", "image_base64": _DATA_URL},
    ):
        run_magic_worker_tick(db_session, limit=2)

    db_session.refresh(job)
    db_session.refresh(user)
    assert job.status == "failed"
    assert user.ai_stars == 10
    assert (job.result_data or {}).get("stars_debited") is not True


def test_cancel_after_complete_skips_debit(db_session, stars_env):
    """If cancel lands before debit, a completed provider result still does not bill."""
    user = User(
        email="magic_cancel2@example.com",
        username="magic_cancel2",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="fitting_room_try_on",
        status="completed",
        input_data={"cancel_requested": True},
        result_data={"summary": "ready"},
    )
    db_session.add(job)
    db_session.commit()

    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(job)
    assert user.ai_stars == 10
    assert (job.result_data or {}).get("stars_debited") is not True


def test_cancel_mid_provider_skips_stars(db_session, stars_env, monkeypatch):
    """Cancel while status=running must land before settle and skip Stars."""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-stars-cancel-mid")
    get_settings.cache_clear()

    user = User(
        email="magic_cancel_mid@example.com",
        username="magic_cancel_mid",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    op = str(uuid.uuid4())
    job = ai_service.enqueue_job(
        db_session,
        user,
        AIJobCreate(
            job_type="sketch_polish",
            input_data={
                "image_base64": _DATA_URL,
                "magic_operation_id": op,
                "reference_model_id": "female",
            },
        ),
    )

    cancel_calls = {"n": 0}

    def _slow_complete(active_job):
        # Simulate provider latency: owner cancel lands while we are "in flight".
        cancel_calls["n"] += 1
        ai_service.cancel_ai_job(db_session, user, active_job.id)
        return {"summary": "look ready", "image_base64": _DATA_URL}

    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        side_effect=_slow_complete,
    ):
        run_magic_worker_tick(db_session, limit=2)

    db_session.refresh(job)
    db_session.refresh(user)
    assert cancel_calls["n"] == 1
    assert job.status == "failed"
    assert (job.input_data or {}).get("cancel_requested") is True
    assert user.ai_stars == 10
    assert (job.result_data or {}).get("stars_debited") is not True


def _seed_finite_user(db_session, *, email: str, username: str, balance: int) -> User:
    user = User(
        email=email,
        username=username,
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars=balance,
        ai_stars_unlimited=False,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


def test_magic_success_debits_exactly_10(db_session, stars_env, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-magic-10")
    get_settings.cache_clear()
    user = _seed_finite_user(
        db_session, email="magic10@example.com", username="magic10", balance=50
    )
    op = str(uuid.uuid4())
    job = ai_service.enqueue_job(
        db_session,
        user,
        AIJobCreate(
            job_type="sketch_polish",
            input_data={
                "image_base64": _DATA_URL,
                "magic_operation_id": op,
                "reference_model_id": "female",
            },
        ),
    )
    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        return_value={"summary": "look ready", "image_base64": _DATA_URL},
    ):
        run_magic_worker_tick(db_session, limit=2)
    db_session.refresh(job)
    db_session.refresh(user)
    assert job.status == "completed"
    assert user.ai_stars == 40
    assert (job.result_data or {}).get("stars_debited") is True
    assert (job.result_data or {}).get("stars_charged_amount") == 10
    assert (job.result_data or {}).get("stars_charge_evidence") == "debited"


def test_try_on_person_success_debits_exactly_20(db_session, stars_env):
    user = _seed_finite_user(
        db_session, email="tryon20@example.com", username="tryon20", balance=50
    )
    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_try_on",
        status="completed",
        input_data={"magic_operation_id": str(uuid.uuid4())},
        result_data={"summary": "ready"},
    )
    db_session.add(job)
    db_session.commit()
    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(job)
    assert user.ai_stars == 30
    assert (job.result_data or {}).get("stars_charged_amount") == 20


def test_fitting_room_success_debits_exactly_20(db_session, stars_env):
    user = _seed_finite_user(
        db_session, email="fit20@example.com", username="fit20", balance=50
    )
    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="fitting_room_try_on",
        status="completed",
        input_data={},
        result_data={"summary": "ready"},
    )
    db_session.add(job)
    db_session.commit()
    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(job)
    assert user.ai_stars == 30
    assert (job.result_data or {}).get("stars_charged_amount") == 20


def test_cancel_after_completed_magic_preserves_debit(db_session, stars_env, monkeypatch):
    """Legacy clients (Android VC 308 / iOS 206) may POST cancel after close."""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-cancel-after")
    get_settings.cache_clear()
    user = _seed_finite_user(
        db_session, email="cancel_done@example.com", username="cancel_done", balance=50
    )
    op = str(uuid.uuid4())
    job = ai_service.enqueue_job(
        db_session,
        user,
        AIJobCreate(
            job_type="sketch_polish",
            input_data={
                "image_base64": _DATA_URL,
                "magic_operation_id": op,
                "reference_model_id": "female",
            },
        ),
    )
    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        return_value={"summary": "look ready", "image_base64": _DATA_URL},
    ):
        run_magic_worker_tick(db_session, limit=2)
    db_session.refresh(job)
    db_session.refresh(user)
    assert user.ai_stars == 40
    assert job.status == "completed"
    result_before = dict(job.result_data or {})

    cancelled = ai_service.cancel_ai_job(db_session, user, job.id)
    db_session.refresh(user)
    db_session.refresh(job)
    assert cancelled.status == "completed"
    assert user.ai_stars == 40
    assert (job.result_data or {}).get("cancel_after_complete_ignored") is True
    assert (job.result_data or {}).get("stars_refunded_on_cancel") is not True
    assert (job.result_data or {}).get("stars_debited") is True
    # Assets preserved
    assert (job.result_data or {}).get("image_base64") == result_before.get("image_base64") or (
        job.result_data or {}
    ).get("summary") == "look ready"


def test_legacy_cancel_after_complete_no_misleading_error(db_session, stars_env):
    user = _seed_finite_user(
        db_session, email="legacy_ok@example.com", username="legacy_ok", balance=30
    )
    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_try_on",
        status="completed",
        input_data={},
        result_data={
            "summary": "ready",
            "stars_debited": True,
            "stars_charged_amount": 20,
            "stars_charge_evidence": "debited",
        },
    )
    db_session.add(job)
    db_session.commit()
    out = ai_service.cancel_ai_job(db_session, user, job.id)
    assert out.status == "completed"
    assert out.error_message is None or out.error_message == ""
    db_session.refresh(user)
    assert user.ai_stars == 30


def test_dual_magic_one_charge_and_cancel_after_complete_no_double_refund(
    db_session, stars_env
):
    user = _seed_finite_user(
        db_session, email="dual_op@example.com", username="dual_op", balance=50
    )
    op = str(uuid.uuid4())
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
        status="queued",
        input_data={
            "magic_operation_id": op,
            "studio_side": "back",
            "linked_dual_attempt": True,
        },
        result_data={},
    )
    db_session.add_all([front, back])
    db_session.commit()

    ai_service.debit_magic_stars_on_success(db_session, front)
    db_session.commit()
    # Front alone incomplete for dual — no charge yet.
    db_session.refresh(user)
    assert user.ai_stars == 50

    back.status = "completed"
    back.result_data = {"summary": "back"}
    db_session.commit()
    ai_service.debit_magic_stars_on_success(db_session, back)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(front)
    db_session.refresh(back)
    assert user.ai_stars == 40
    evidences = {
        (front.result_data or {}).get("stars_charge_evidence"),
        (back.result_data or {}).get("stars_charge_evidence"),
    }
    assert "debited" in evidences
    assert "sibling_marker" in evidences

    ai_service.cancel_ai_job(db_session, user, front.id)
    ai_service.cancel_ai_job(db_session, user, back.id)
    db_session.refresh(user)
    assert user.ai_stars == 40


def test_unlimited_complete_then_cancel_never_credits(db_session, stars_env, monkeypatch):
    monkeypatch.setenv("AI_STARS_UNLIMITED_EMAILS", "unlimited_cancel@example.com")
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "")
    get_settings.cache_clear()
    user = User(
        email="unlimited_cancel@example.com",
        username="unlim_cancel",
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars=999,
        ai_stars_unlimited=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="sketch_polish",
        status="completed",
        input_data={"magic_operation_id": str(uuid.uuid4()), "side": "front"},
        result_data={"summary": "ready"},
    )
    # Dual needs both sides — mark as single-side path without dual wait:
    # use personal_try_on for unlimited exempt evidence.
    job.job_type = "personal_try_on"
    db_session.add(job)
    db_session.commit()
    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(job)
    db_session.refresh(user)
    assert user.ai_stars == 999
    assert (job.result_data or {}).get("stars_charge_evidence") == "unlimited_exempt"
    assert (job.result_data or {}).get("stars_charged_amount") == 0

    ai_service.cancel_ai_job(db_session, user, job.id)
    db_session.refresh(user)
    assert user.ai_stars == 999


def test_legacy_stars_debited_without_amount_not_refundable(db_session, stars_env):
    """Do not manufacture refunds from bare legacy markers."""
    user = _seed_finite_user(
        db_session, email="legacy_mark@example.com", username="legacy_mark", balance=20
    )
    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="sketch_polish",
        status="failed",
        input_data={},
        result_data={"stars_debited": True},  # no stars_charged_amount
        error_message="Cancelled by owner.",
    )
    db_session.add(job)
    db_session.commit()
    # Force non-completed so cancel path considers refund bookkeeping.
    job.status = "running"
    db_session.commit()
    ai_service.cancel_ai_job(db_session, user, job.id)
    db_session.refresh(user)
    assert user.ai_stars == 20


def test_concurrent_complete_and_cancel_no_charge_or_preserve(
    db_session, stars_env, monkeypatch
):
    """Cancel during provider work: no charge. Cancel after debit: preserve."""
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-race")
    get_settings.cache_clear()
    user = _seed_finite_user(
        db_session, email="race@example.com", username="race_user", balance=50
    )
    op = str(uuid.uuid4())
    job = ai_service.enqueue_job(
        db_session,
        user,
        AIJobCreate(
            job_type="sketch_polish",
            input_data={
                "image_base64": _DATA_URL,
                "magic_operation_id": op,
                "reference_model_id": "female",
            },
        ),
    )

    def _complete_then_cancel(active_job):
        # Provider returns success; cancel races after result is built but
        # debit_magic_stars_on_success re-checks cancel_requested.
        ai_service.cancel_ai_job(db_session, user, active_job.id)
        return {"summary": "look ready", "image_base64": _DATA_URL}

    with patch(
        "app.services.sketch_openai.complete_sketch_job",
        side_effect=_complete_then_cancel,
    ):
        run_magic_worker_tick(db_session, limit=2)

    db_session.refresh(job)
    db_session.refresh(user)
    assert user.ai_stars == 50
    assert (job.result_data or {}).get("stars_debited") is not True


def test_finite_override_remains_finite(db_session, stars_env, monkeypatch):
    monkeypatch.setenv(
        "AI_STARS_UNLIMITED_EMAILS", "perielad2@gmail.com,override_me@example.com"
    )
    monkeypatch.setenv("AI_STARS_FINITE_OVERRIDE_EMAILS", "override_me@example.com")
    get_settings.cache_clear()
    user = User(
        email="override_me@example.com",
        username="override_me",
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars=50,
        ai_stars_unlimited=True,
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    assert ai_stars.user_has_unlimited_stars(user) is False
    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_try_on",
        status="completed",
        input_data={},
        result_data={"summary": "ready"},
    )
    db_session.add(job)
    db_session.commit()
    ai_service.debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 30
    ai_service.cancel_ai_job(db_session, user, job.id)
    db_session.refresh(user)
    assert user.ai_stars == 30
