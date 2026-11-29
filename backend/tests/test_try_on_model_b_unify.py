"""Try On Person ↔ Fitting Room Model B unify — mocked providers only."""

from __future__ import annotations

import uuid
from contextlib import ExitStack
from unittest.mock import MagicMock, patch

import pytest

from app.core.config import get_settings
from app.models.ai_job import AIJob
from app.models.personal_croquis_spend import (
    RESERVATION_OPEN,
    RESERVATION_RECONCILIATION,
    RESERVATION_RELEASED,
    RESERVATION_SETTLED,
    PersonalCroquisSpendReservation,
)
from app.models.user import User
from app.services import ai_stars, personal_try_on
from app.services.model_b_look_renderer import (
    estimate_model_b_sunburst_look_cents,
    model_b_look_prompt,
    run_model_b_sunburst_look_fit,
)
from app.services.personal_croquis_provider import (
    ProviderNotAvailableError,
    ProviderOutcomeUnknownError,
)
from app.services.sunburst_try_on_prompt import (
    MODEL_B_SUNBURST_FOOTWEAR_CLAUSE,
    MODEL_B_SUNBURST_MODEL,
    MODEL_B_SUNBURST_PATH,
    MODEL_B_SUNBURST_PROMPT,
    MODEL_B_SUNBURST_PROMPT_VERSION,
    MODEL_B_SUNBURST_SHORTS_CLAUSE,
    sex_flag_design_hints,
)
from app.services.try_on_magic_look import find_valid_magic_look_plate


@pytest.fixture()
def unify_env(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("AI_STARS_STARTING_BALANCE", "50")
    monkeypatch.setenv("AI_STARS_MAGIC_COST", "10")
    monkeypatch.setenv("TRY_ON_PERSON_MODEL_B_LOOK_ENABLED", "true")
    monkeypatch.setenv(
        "TRY_ON_PERSON_MODEL_B_LOOK_OWNER_ALLOWLIST", "look_owner@example.com"
    )
    monkeypatch.setenv("TRY_ON_PERSON_PRIVATE_MAGIC_PREP_ENABLED", "false")
    monkeypatch.setenv("MY_CROQUIS_AI_ENABLED", "true")
    monkeypatch.setenv("MY_CROQUIS_AI_LIVE_HTTP", "true")
    monkeypatch.setenv("MY_CROQUIS_AI_SPEND_CEILING_USD", "25")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-model-b")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _geometry_patches():
    """Geometry runs before shared Model B — keep fake PNG bytes out of Pillow."""
    return [
        patch(
            "app.services.personal_try_on.analyze_lower_garment_geometry",
            return_value=MagicMock(),
        ),
        patch(
            "app.services.personal_try_on.analyze_upper_garment_geometry",
            return_value=MagicMock(),
        ),
        patch(
            "app.services.personal_try_on.openai_trouser_design_hints",
            return_value=[],
        ),
        patch(
            "app.services.personal_try_on.openai_upper_design_hints",
            return_value=[],
        ),
        patch(
            "app.services.personal_try_on.merge_openai_design_hints",
            side_effect=lambda a, b, max_hints=8: a or [],
        ),
        patch(
            "app.services.personal_try_on.soft_try_on_structure_review",
            return_value={"state": "not_applicable"},
        ),
    ]


def _seed_user(db_session, *, email: str, username: str, balance: int = 50) -> User:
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


def test_model_b_prompt_preserves_proven_fitting_room_v5(unify_env):
    prompt = model_b_look_prompt()
    assert prompt == MODEL_B_SUNBURST_PROMPT
    assert MODEL_B_SUNBURST_PROMPT_VERSION == "fitting-room-model-b-sunburst-v5"
    assert MODEL_B_SUNBURST_FOOTWEAR_CLAUSE in prompt
    assert MODEL_B_SUNBURST_SHORTS_CLAUSE in prompt
    # Legacy Try On appendages stay empty — do not restore anti-dress injects.
    assert sex_flag_design_hints("male") == []
    assert sex_flag_design_hints("female") == []
    assert sex_flag_design_hints(None) == []
    assert estimate_model_b_sunburst_look_cents() >= 12


def test_shared_renderer_request_matches_fitting_room_contract(unify_env):
    person = b"\x89PNG_PERSON"
    look = b"\x89PNG_LOOK"
    captured: dict = {}

    def _fake_edit(**kwargs):
        captured.update(kwargs)
        return b"\x89PNG_OUT", {
            "provider": "openai",
            "model": kwargs["model"],
            "path": kwargs["path"],
            "prompt_version": kwargs["prompt_version"],
            "quality": kwargs["quality"],
            "openai_calls": 1,
            "preprocessing": "none",
            "estimate_cents": kwargs.get("estimate_cents"),
        }

    with patch(
        "app.services.openai_person_garment_edit.run_openai_person_garment_images_edit",
        side_effect=_fake_edit,
    ), patch(
        "app.services.sketch_openai.assert_image_model_editable",
        return_value=None,
    ):
        png, meta = run_model_b_sunburst_look_fit(
            job_id=uuid.uuid4(),
            person_png=person,
            look_png=look,
            caller_meta={"product": "personal_try_on"},
        )
    assert png.startswith(b"\x89PNG")
    assert captured["model"] == MODEL_B_SUNBURST_MODEL
    assert captured["quality"] == "high"
    assert captured["path"] == MODEL_B_SUNBURST_PATH
    assert captured["prompt"] == MODEL_B_SUNBURST_PROMPT
    assert captured["prompt_version"] == "fitting-room-model-b-sunburst-v5"
    assert "design_hints" not in captured
    assert meta["shared_look_renderer"] is True
    assert meta["model_b_sunburst"] is True
    assert meta.get("product") == "personal_try_on"
    assert meta.get("estimate_cents") == estimate_model_b_sunburst_look_cents()


def test_try_on_product_live_gate_independent_of_shared_renderer(unify_env, monkeypatch):
    """Shared renderer must not itself require My Croquis live; Try On product does."""
    from app.services.model_b_look_renderer import assert_try_on_model_b_product_live_gates

    monkeypatch.setenv("MY_CROQUIS_AI_LIVE_HTTP", "false")
    get_settings.cache_clear()
    with pytest.raises(ProviderNotAvailableError, match="MY_CROQUIS_AI_LIVE_HTTP"):
        assert_try_on_model_b_product_live_gates()
    # Shared renderer still accepts mocked edit when only product gates are off.
    with patch(
        "app.services.openai_person_garment_edit.run_openai_person_garment_images_edit",
        return_value=(b"\x89PNG_OUT", {"openai_calls": 1}),
    ), patch(
        "app.services.sketch_openai.assert_image_model_editable",
        return_value=None,
    ):
        png, _meta = run_model_b_sunburst_look_fit(
            job_id=uuid.uuid4(),
            person_png=b"\x89PNG_P",
            look_png=b"\x89PNG_L",
        )
    assert png.startswith(b"\x89PNG")


def test_fitting_room_product_gates_ignore_my_croquis_live(monkeypatch):
    """FR Model B must not acquire My Croquis Try On live dependencies."""
    from app.services.model_b_look_renderer import (
        assert_fitting_room_model_b_product_live_gates,
    )

    monkeypatch.setenv("FITTING_ROOM_ENABLED", "true")
    monkeypatch.setenv("FITTING_ROOM_LIVE_HTTP", "true")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-fr")
    monkeypatch.setenv("MY_CROQUIS_AI_ENABLED", "false")
    monkeypatch.setenv("MY_CROQUIS_AI_LIVE_HTTP", "false")
    monkeypatch.setenv("MY_CROQUIS_AI_SPEND_CEILING_USD", "0")
    get_settings.cache_clear()
    assert_fitting_room_model_b_product_live_gates()  # does not raise


def test_empty_provider_image_retains_reconciliation(unify_env):
    with patch(
        "app.services.openai_person_garment_edit.run_openai_person_garment_images_edit",
        return_value=(b"", {"openai_calls": 1}),
    ), patch(
        "app.services.sketch_openai.assert_image_model_editable",
        return_value=None,
    ):
        with pytest.raises(ProviderOutcomeUnknownError, match="empty"):
            run_model_b_sunburst_look_fit(
                job_id=uuid.uuid4(),
                person_png=b"\x89PNG_P",
                look_png=b"\x89PNG_L",
            )


def test_find_magic_look_strict_side_revision_fingerprint(db_session, unify_env):
    user = _seed_user(db_session, email="look_owner@example.com", username="look_owner")
    design_id = uuid.uuid4()
    good = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="sketch_polish",
        status="completed",
        input_data={
            "design_id": str(design_id),
            "source_revision": 7431,
            "content_fingerprint": "fp-gold",
            "studio_side": "front",
            "magic_operation_id": str(uuid.uuid4()),
        },
        result_data={"summary": "gown", "image_url": "/media/ai/good.png"},
    )
    back_only = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="sketch_polish",
        status="completed",
        input_data={
            "design_id": str(design_id),
            "source_revision": 7431,
            "content_fingerprint": "fp-gold",
            "studio_side": "back",
        },
        result_data={"summary": "back", "image_url": "/media/ai/back.png"},
    )
    stale = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="sketch_polish",
        status="completed",
        input_data={
            "design_id": str(design_id),
            "source_revision": 7000,
            "content_fingerprint": "fp-gold",
            "studio_side": "front",
        },
        result_data={"summary": "old", "image_url": "/media/ai/stale.png"},
    )
    other_user = _seed_user(db_session, email="other_look@example.com", username="other_look")
    cross = AIJob(
        id=uuid.uuid4(),
        user_id=other_user.id,
        job_type="sketch_polish",
        status="completed",
        input_data={
            "design_id": str(design_id),
            "source_revision": 7431,
            "content_fingerprint": "fp-gold",
            "studio_side": "front",
        },
        result_data={"summary": "cross", "image_url": "/media/ai/cross.png"},
    )
    db_session.add_all([good, back_only, stale, cross])
    db_session.commit()

    with patch(
        "app.services.try_on_magic_look.resolve_completed_job_image_path"
    ) as resolve_path:
        class _P:
            def read_bytes(self):
                return b"\x89PNG_GOOD"

        resolve_path.return_value = _P()
        plate = find_valid_magic_look_plate(
            db_session,
            user,
            design_id=design_id,
            source_revision=7431,
            content_fingerprint="fp-gold",
            preferred_side="front",
        )
        assert plate is not None
        assert plate.job_id == good.id

        # Exact back plate resolves only when preferred_side=back.
        back_plate = find_valid_magic_look_plate(
            db_session,
            user,
            design_id=design_id,
            source_revision=7431,
            content_fingerprint="fp-gold",
            preferred_side="back",
        )
        assert back_plate is not None
        assert back_plate.job_id == back_only.id
        # Stale revision / mismatched fingerprint / missing freeze → reject.
        assert (
            find_valid_magic_look_plate(
                db_session,
                user,
                design_id=design_id,
                source_revision=9999,
                content_fingerprint="fp-gold",
            )
            is None
        )
        assert (
            find_valid_magic_look_plate(
                db_session,
                user,
                design_id=design_id,
                source_revision=7431,
                content_fingerprint="fp-mismatch",
                preferred_side="front",
            )
            is None
        )
        assert (
            find_valid_magic_look_plate(
                db_session,
                user,
                design_id=design_id,
                source_revision=None,
                content_fingerprint="fp-gold",
            )
            is None
        )
        # Cross-user ownership: other user's matching freeze never returned to owner.
        assert plate.job_id != cross.id
        other_plate = find_valid_magic_look_plate(
            db_session,
            other_user,
            design_id=design_id,
            source_revision=7431,
            content_fingerprint="fp-gold",
            preferred_side="front",
        )
        assert other_plate is not None
        assert other_plate.job_id == cross.id

    # Opposite-side rejection: when only a back plate exists, front request fails closed.
    db_session.delete(good)
    db_session.commit()
    with patch(
        "app.services.try_on_magic_look.resolve_completed_job_image_path",
        return_value=MagicMock(read_bytes=lambda: b"\x89PNG_BACK"),
    ):
        assert (
            find_valid_magic_look_plate(
                db_session,
                user,
                design_id=design_id,
                source_revision=7431,
                content_fingerprint="fp-gold",
                preferred_side="front",
            )
            is None
        )


def test_allowlist_empty_authorizes_everyone_when_enabled(monkeypatch):
    """Public GA: empty allowlist + flag on = all eligible users."""
    monkeypatch.setenv("TRY_ON_PERSON_MODEL_B_LOOK_ENABLED", "true")
    monkeypatch.setenv("TRY_ON_PERSON_MODEL_B_LOOK_OWNER_ALLOWLIST", "")
    get_settings.cache_clear()
    user = User(
        email="anyone@example.com",
        username="anyone",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    assert personal_try_on.user_on_try_on_model_b_look_allowlist(user) is True
    assert personal_try_on.try_on_model_b_look_available_for_user(user) is True


def test_public_ga_enqueue_must_not_freeze_model_b_required(monkeypatch):
    """Regression: enqueue must not stamp model_b_look_required for GA users.

    That flag is fail-closed validation-only. Public jobs prefer Magic at
    execution when a plate exists; missing plate must use ordinary Try On.
    """
    import inspect

    src = inspect.getsource(personal_try_on)
    # The enqueue builder lives in this module; ensure the GA auto-stamp block
    # is gone (worker still reads explicit model_b_look_required when present).
    assert 'input_data["model_b_look_required"] = True' not in src
    assert "explicit_model_b_required = bool(data.get(\"model_b_look_required\"))" in src
    assert "try_on_model_b_look_available_for_user(user)" in src


def test_allowlist_empty_still_gated_by_feature_flag(monkeypatch):
    monkeypatch.setenv("TRY_ON_PERSON_MODEL_B_LOOK_ENABLED", "false")
    monkeypatch.setenv("TRY_ON_PERSON_MODEL_B_LOOK_OWNER_ALLOWLIST", "")
    get_settings.cache_clear()
    user = User(
        email="anyone@example.com",
        username="anyone",
        hashed_password="x",
        is_admin=False,
        is_active=True,
    )
    assert personal_try_on.user_on_try_on_model_b_look_allowlist(user) is True
    assert personal_try_on.try_on_model_b_look_available_for_user(user) is False


def test_fitting_room_model_b_delegates_to_shared_renderer(unify_env, monkeypatch):
    from app.services.fitting_room import _try_model_b_sunburst_look_fit

    monkeypatch.setenv("FITTING_ROOM_ENABLED", "true")
    monkeypatch.setenv("FITTING_ROOM_LIVE_HTTP", "true")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-fr")
    # Prove FR path does not need My Croquis Try On live.
    monkeypatch.setenv("MY_CROQUIS_AI_LIVE_HTTP", "false")
    get_settings.cache_clear()

    with patch(
        "app.services.model_b_look_renderer.run_model_b_sunburst_look_fit",
        return_value=(
            b"\x89PNG_OUT",
            {
                "model_b_sunburst": True,
                "path": MODEL_B_SUNBURST_PATH,
                "shared_look_renderer": True,
                "prompt_version": MODEL_B_SUNBURST_PROMPT_VERSION,
            },
        ),
    ) as shared:
        data: dict = {}
        out = _try_model_b_sunburst_look_fit(
            job_id=uuid.uuid4(),
            person_png=b"p",
            look_png=b"l",
            data=data,
        )
    assert out is not None
    png, meta, provider, quality = out
    assert png == b"\x89PNG_OUT"
    assert provider == "openai"
    assert data.get("look_model_b_sunburst") is True
    assert quality.get("skipped_soft_recovery") is True
    shared.assert_called_once()
    # FR request still uses proven v5 prompt version via shared renderer.
    assert MODEL_B_SUNBURST_PROMPT_VERSION == "fitting-room-model-b-sunburst-v5"


def _worker_job_fixture(
    db_session,
    user: User,
    *,
    design_id,
    rev,
    fp,
    allow_plate=True,
    model_b_required=True,
):
    plate_id = uuid.uuid4()
    if allow_plate:
        plate = AIJob(
            id=plate_id,
            user_id=user.id,
            job_type="sketch_polish",
            status="completed",
            input_data={
                "design_id": str(design_id),
                "source_revision": rev,
                "content_fingerprint": fp,
                "studio_side": "front",
                "magic_operation_id": str(uuid.uuid4()),
            },
            result_data={"summary": "gown", "image_url": "/media/ai/plate.png"},
        )
        db_session.add(plate)
    reservation = PersonalCroquisSpendReservation(
        id=uuid.uuid4(),
        owner_id=user.id,
        idempotency_key=f"try_on:test:{uuid.uuid4().hex}",
        status=RESERVATION_OPEN,
        estimate_cents=12,
        max_exposure_cents=50,
        provider_called=False,
    )
    db_session.add(reservation)
    input_data: dict = {
        "provider": "openai",
        "design_id": str(design_id),
        "source_revision": rev,
        "content_fingerprint": fp,
        "croquis_id": str(uuid.uuid4()),
        "croquis_version": 1,
        "source_asset_id": str(uuid.uuid4()),
        "garment_image_base64": "data:image/png;base64,aaa",
        "reservation_id": str(reservation.id),
        "looks_eligible": True,
    }
    if model_b_required:
        input_data["model_b_look_required"] = True
        input_data["no_automatic_paid_fallback"] = True
        input_data["shared_look_renderer_planned"] = True
    job = AIJob(
        id=uuid.uuid4(),
        user_id=user.id,
        job_type="personal_try_on",
        status="running",
        design_id=None,
        input_data=input_data,
        result_data={},
    )
    db_session.add(job)
    db_session.commit()
    db_session.refresh(job)
    db_session.refresh(reservation)
    return job, reservation, plate_id if allow_plate else None


def test_worker_eligible_owner_exact_plate_one_edit_and_charge(db_session, unify_env):
    user = _seed_user(db_session, email="look_owner@example.com", username="look_owner", balance=50)
    design_id = uuid.uuid4()
    job, reservation, plate_id = _worker_job_fixture(
        db_session, user, design_id=design_id, rev=7431, fp="fp-gold"
    )

    calls = {"n": 0}

    def _fake_fit(**kwargs):
        calls["n"] += 1
        return b"\x89PNG_OUT", {
            "provider": "openai",
            "model": MODEL_B_SUNBURST_MODEL,
            "path": MODEL_B_SUNBURST_PATH,
            "prompt_version": MODEL_B_SUNBURST_PROMPT_VERSION,
            "openai_calls": 1,
            "estimate_cents": 12,
            "actual_cost_cents": 11,
            "shared_look_renderer": True,
        }

    croquis = MagicMock()
    croquis.source_asset_id = uuid.UUID(job.input_data["source_asset_id"])
    version = MagicMock()
    version.status = "accepted"

    with ExitStack() as stack:
        for p in _geometry_patches():
            stack.enter_context(p)
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_accessible_croquis",
                return_value=croquis,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_exact_version",
                return_value=version,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.resolve_croquis_asset_file",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PERSON"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on._decode_garment_png",
                return_value=b"\x89PNG_SKETCH",
            )
        )
        stack.enter_context(
            patch(
                "app.services.try_on_magic_look.resolve_completed_job_image_path",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PLATE"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.model_b_look_renderer.run_model_b_sunburst_look_fit",
                side_effect=_fake_fit,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.LocalStorageBackend.save_file",
                return_value="/media/ai/out.png",
            )
        )
        legacy_provider = stack.enter_context(
            patch("app.services.personal_try_on.get_try_on_provider")
        )
        # Product live gates run before the mocked shared edit.
        stack.enter_context(
            patch(
                "app.services.model_b_look_renderer.assert_try_on_model_b_product_live_gates",
                return_value=None,
            )
        )
        result = personal_try_on.complete_try_on_job(db_session, job)
        db_session.commit()

    legacy_provider.assert_not_called()
    assert calls["n"] == 1
    db_session.refresh(job)
    db_session.refresh(reservation)
    db_session.refresh(user)
    assert job.status == "completed"
    assert result.get("shared_look_renderer") is True
    assert result.get("social_published") is False
    assert result.get("designer_reward_eligible") is False
    assert result.get("looks_eligible") is True
    assert result.get("no_automatic_paid_fallback") is True
    assert (result.get("model_b_look") or {}).get("magic_look_job_id") == str(plate_id)
    assert reservation.status == RESERVATION_SETTLED
    assert user.ai_stars == 50  # debit is a separate worker settle step

    from app.services.ai_service import debit_magic_stars_on_success

    debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(job)
    assert user.ai_stars == 40
    assert (job.result_data or {}).get("stars_charged_amount") == 10
    assert (job.result_data or {}).get("stars_charge_evidence") == "debited"

    # Repeated settlement is idempotent — still exactly one 10-Star charge.
    debit_magic_stars_on_success(db_session, job)
    db_session.commit()
    db_session.refresh(user)
    assert user.ai_stars == 40

    # Cancel after completion leaves balance at 40 (P1: no refund).
    from app.services.ai_service import cancel_ai_job

    cancel_ai_job(db_session, user, job.id)
    db_session.commit()
    db_session.refresh(user)
    db_session.refresh(job)
    assert user.ai_stars == 40
    assert job.status == "completed"


def test_worker_non_allowlisted_skips_shared_path(db_session, unify_env, monkeypatch):
    monkeypatch.setenv(
        "TRY_ON_PERSON_MODEL_B_LOOK_OWNER_ALLOWLIST", "only_owner@example.com"
    )
    get_settings.cache_clear()
    user = _seed_user(db_session, email="other@example.com", username="other_user")
    design_id = uuid.uuid4()
    job, reservation, _ = _worker_job_fixture(
        db_session, user, design_id=design_id, rev=1, fp="fp-x", model_b_required=False
    )
    croquis = MagicMock()
    croquis.source_asset_id = uuid.UUID(job.input_data["source_asset_id"])
    version = MagicMock()
    version.status = "accepted"
    provider = MagicMock()
    provider.generate.return_value = (
        b"\x89PNG_LEGACY",
        {"provider": "openai_images_edit", "model": MODEL_B_SUNBURST_MODEL},
    )
    with patch(
        "app.services.personal_try_on.pcs.get_accessible_croquis", return_value=croquis
    ), patch(
        "app.services.personal_try_on.pcs.get_exact_version", return_value=version
    ), patch(
        "app.services.personal_try_on.pcs.resolve_croquis_asset_file",
        return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PERSON"),
    ), patch(
        "app.services.personal_try_on._decode_garment_png", return_value=b"\x89PNG_SKETCH"
    ), patch(
        "app.services.personal_try_on.get_try_on_provider", return_value=provider
    ), patch(
        "app.services.model_b_look_renderer.run_model_b_sunburst_look_fit"
    ) as shared, patch(
        "app.services.personal_try_on.LocalStorageBackend.save_file",
        return_value="/media/ai/legacy.png",
    ), patch(
        "app.services.personal_try_on.soft_try_on_structure_review",
        return_value={"state": "not_applicable"},
    ), patch(
        "app.services.personal_try_on.analyze_lower_garment_geometry", return_value=MagicMock()
    ), patch(
        "app.services.personal_try_on.openai_trouser_design_hints", return_value=[]
    ), patch(
        "app.services.personal_try_on.analyze_upper_garment_geometry", return_value=MagicMock()
    ), patch(
        "app.services.personal_try_on.openai_upper_design_hints", return_value=[]
    ), patch(
        "app.services.personal_try_on.merge_openai_design_hints", side_effect=lambda a, b, max_hints=8: a
    ):
        result = personal_try_on.complete_try_on_job(db_session, job)
    shared.assert_not_called()
    provider.generate.assert_called_once()
    assert result.get("shared_look_renderer") is not True


def test_worker_disabled_reuse_gate_skips_shared(db_session, unify_env, monkeypatch):
    monkeypatch.setenv("TRY_ON_PERSON_MODEL_B_LOOK_ENABLED", "false")
    get_settings.cache_clear()
    user = _seed_user(db_session, email="look_owner@example.com", username="look_owner")
    assert personal_try_on.try_on_model_b_look_available_for_user(user) is False


def test_worker_unknown_outcome_retains_reconciliation(db_session, unify_env):
    user = _seed_user(db_session, email="look_owner@example.com", username="look_owner")
    design_id = uuid.uuid4()
    job, reservation, _ = _worker_job_fixture(
        db_session, user, design_id=design_id, rev=7431, fp="fp-gold"
    )
    croquis = MagicMock()
    croquis.source_asset_id = uuid.UUID(job.input_data["source_asset_id"])
    version = MagicMock()
    version.status = "accepted"
    with ExitStack() as stack:
        for p in _geometry_patches():
            stack.enter_context(p)
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_accessible_croquis",
                return_value=croquis,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_exact_version",
                return_value=version,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.resolve_croquis_asset_file",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PERSON"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on._decode_garment_png",
                return_value=b"\x89PNG_SKETCH",
            )
        )
        stack.enter_context(
            patch(
                "app.services.try_on_magic_look.resolve_completed_job_image_path",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PLATE"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.model_b_look_renderer.assert_try_on_model_b_product_live_gates",
                return_value=None,
            )
        )
        stack.enter_context(
            patch(
                "app.services.model_b_look_renderer.run_model_b_sunburst_look_fit",
                side_effect=ProviderOutcomeUnknownError("timeout after submit"),
            )
        )
        legacy = stack.enter_context(
            patch("app.services.personal_try_on.get_try_on_provider")
        )
        result = personal_try_on.complete_try_on_job(db_session, job)
        db_session.commit()
    legacy.assert_not_called()
    db_session.refresh(reservation)
    db_session.refresh(user)
    assert result.get("error_code") == "PROVIDER_OUTCOME_UNKNOWN"
    assert result.get("reconciliation_required") is True
    assert result.get("no_automatic_paid_fallback") is True
    assert reservation.status == RESERVATION_RECONCILIATION
    assert user.ai_stars == 50


def test_worker_definitive_rejection_releases_reservation(db_session, unify_env):
    user = _seed_user(db_session, email="look_owner@example.com", username="look_owner")
    design_id = uuid.uuid4()
    job, reservation, _ = _worker_job_fixture(
        db_session, user, design_id=design_id, rev=7431, fp="fp-gold"
    )
    croquis = MagicMock()
    croquis.source_asset_id = uuid.UUID(job.input_data["source_asset_id"])
    version = MagicMock()
    version.status = "accepted"
    err = ProviderNotAvailableError("images.edit rejected")
    err.safe_meta = {"error_code": "PROVIDER_REJECTED"}  # type: ignore[attr-defined]
    with ExitStack() as stack:
        for p in _geometry_patches():
            stack.enter_context(p)
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_accessible_croquis",
                return_value=croquis,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_exact_version",
                return_value=version,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.resolve_croquis_asset_file",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PERSON"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on._decode_garment_png",
                return_value=b"\x89PNG_SKETCH",
            )
        )
        stack.enter_context(
            patch(
                "app.services.try_on_magic_look.resolve_completed_job_image_path",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PLATE"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.model_b_look_renderer.assert_try_on_model_b_product_live_gates",
                return_value=None,
            )
        )
        stack.enter_context(
            patch(
                "app.services.model_b_look_renderer.run_model_b_sunburst_look_fit",
                side_effect=err,
            )
        )
        legacy = stack.enter_context(
            patch("app.services.personal_try_on.get_try_on_provider")
        )
        result = personal_try_on.complete_try_on_job(db_session, job)
        db_session.commit()
    legacy.assert_not_called()
    db_session.refresh(reservation)
    db_session.refresh(user)
    assert result.get("no_automatic_paid_fallback") is True
    assert reservation.status == RESERVATION_RELEASED
    assert user.ai_stars == 50  # provider failure leaves wallet unchanged


def test_smart_fallback_blocked_after_shared_model_b_failure():
    assert (
        personal_try_on.is_openai_try_on_eligible_for_max_fallback(
            job_status="failed",
            result_data={
                "error_code": "PROVIDER_REJECTED",
                "shared_look_renderer": True,
                "no_automatic_paid_fallback": True,
            },
            error_message="x",
        )
        is False
    )
    assert (
        personal_try_on.is_openai_try_on_eligible_for_max_fallback(
            job_status="failed",
            result_data={"error_code": "MAGIC_LOOK_PLATE_REQUIRED"},
            error_message="x",
        )
        is False
    )


def test_worker_missing_plate_falls_through_without_explicit_required(
    db_session, unify_env, monkeypatch
):
    """Public GA: no matching Magic plate → ordinary Try On, not a hard fail."""
    monkeypatch.setenv("TRY_ON_PERSON_MODEL_B_LOOK_OWNER_ALLOWLIST", "")
    get_settings.cache_clear()
    user = _seed_user(db_session, email="anyone@example.com", username="anyone", balance=50)
    design_id = uuid.uuid4()
    job, reservation, _ = _worker_job_fixture(
        db_session,
        user,
        design_id=design_id,
        rev=7431,
        fp="fp-gold",
        allow_plate=False,
        model_b_required=False,
    )
    croquis = MagicMock()
    croquis.source_asset_id = uuid.UUID(job.input_data["source_asset_id"])
    version = MagicMock()
    version.status = "accepted"
    provider = MagicMock()
    provider.generate.return_value = (
        b"\x89PNG_LEGACY",
        {"provider": "openai_images_edit", "model": "gpt-image"},
    )
    with ExitStack() as stack:
        for p in _geometry_patches():
            stack.enter_context(p)
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_accessible_croquis",
                return_value=croquis,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_exact_version",
                return_value=version,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.resolve_croquis_asset_file",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PERSON"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on._decode_garment_png",
                return_value=b"\x89PNG_SKETCH",
            )
        )
        shared = stack.enter_context(
            patch("app.services.model_b_look_renderer.run_model_b_sunburst_look_fit")
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.get_try_on_provider",
                return_value=provider,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.LocalStorageBackend.save_file",
                return_value="/media/ai/legacy.png",
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.soft_try_on_structure_review",
                return_value={"state": "not_applicable"},
            )
        )
        result = personal_try_on.complete_try_on_job(db_session, job)
        db_session.commit()
    shared.assert_not_called()
    provider.generate.assert_called_once()
    assert result.get("shared_look_renderer") is not True
    assert result.get("error_code") is None


def test_worker_missing_plate_aborts_before_provider(db_session, unify_env):
    user = _seed_user(db_session, email="look_owner@example.com", username="look_owner")
    design_id = uuid.uuid4()
    job, reservation, _ = _worker_job_fixture(
        db_session, user, design_id=design_id, rev=7431, fp="fp-gold", allow_plate=False
    )
    croquis = MagicMock()
    croquis.source_asset_id = uuid.UUID(job.input_data["source_asset_id"])
    version = MagicMock()
    version.status = "accepted"
    with ExitStack() as stack:
        for p in _geometry_patches():
            stack.enter_context(p)
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_accessible_croquis",
                return_value=croquis,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.get_exact_version",
                return_value=version,
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on.pcs.resolve_croquis_asset_file",
                return_value=MagicMock(read_bytes=lambda: b"\x89PNG_PERSON"),
            )
        )
        stack.enter_context(
            patch(
                "app.services.personal_try_on._decode_garment_png",
                return_value=b"\x89PNG_SKETCH",
            )
        )
        shared = stack.enter_context(
            patch("app.services.model_b_look_renderer.run_model_b_sunburst_look_fit")
        )
        legacy = stack.enter_context(
            patch("app.services.personal_try_on.get_try_on_provider")
        )
        result = personal_try_on.complete_try_on_job(db_session, job)
        db_session.commit()
    shared.assert_not_called()
    legacy.assert_not_called()
    db_session.refresh(reservation)
    db_session.refresh(user)
    assert result.get("error_code") == "MAGIC_LOOK_PLATE_REQUIRED"
    assert result.get("no_automatic_paid_fallback") is True
    assert reservation.status == RESERVATION_RELEASED
    assert user.ai_stars == 50


def test_upper_hints_never_force_closed_neck_from_male_sex():
    from app.services.garment_upper_geometry import UpperGarmentGeometry, openai_upper_design_hints

    geo = UpperGarmentGeometry(
        opaque_pixels=1000,
        bbox=(0, 0, 40, 80),
        mean_brightness=120.0,
        pale_pixel_frac=0.0,
        pale_dominant=False,
        open_neckline=True,
        neckline_gap_frac=0.4,
        left_sleeve=True,
        right_sleeve=True,
        bilateral_sleeves=True,
    )
    hints = openai_upper_design_hints(geo, sex="male")
    joined = " ".join(hints).lower()
    assert "closed/crew" not in joined
    assert "plunging" in joined or "open" in joined
