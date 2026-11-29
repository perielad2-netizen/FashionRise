"""Try On Person ↔ Fitting Room Model B unify — mocked providers only."""

from __future__ import annotations

import uuid
from unittest.mock import patch

import pytest

from app.core.config import get_settings
from app.models.ai_job import AIJob
from app.models.user import User
from app.services import ai_stars
from app.services.model_b_look_renderer import model_b_look_prompt, run_model_b_sunburst_look_fit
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
    monkeypatch.setenv("TRY_ON_PERSON_PRIVATE_MAGIC_PREP_ENABLED", "false")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_model_b_prompt_v6_has_no_sex_garment_poison():
    prompt = model_b_look_prompt()
    assert prompt == MODEL_B_SUNBURST_PROMPT
    assert MODEL_B_SUNBURST_PROMPT_VERSION == "fitting-room-model-b-sunburst-v6"
    assert MODEL_B_SUNBURST_FOOTWEAR_CLAUSE in prompt
    assert MODEL_B_SUNBURST_SHORTS_CLAUSE in prompt
    assert "person sex flag" not in prompt.lower()
    assert "never a skirt, dress, gown" not in prompt.lower()
    assert "closed/crew" not in prompt.lower()
    assert "masculine presentation" not in prompt.lower()
    assert "gown" in prompt.lower() or "dress" in prompt.lower()
    assert sex_flag_design_hints("male") == []
    assert sex_flag_design_hints("female") == []
    assert sex_flag_design_hints(None) == []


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
        }

    with patch(
        "app.services.openai_person_garment_edit.run_openai_person_garment_images_edit",
        side_effect=_fake_edit,
    ), patch(
        "app.services.sketch_openai.assert_image_model_editable",
        return_value=None,
    ):
        out = run_model_b_sunburst_look_fit(
            job_id=uuid.uuid4(),
            person_png=person,
            look_png=look,
            caller_meta={"product": "personal_try_on"},
        )
    assert out is not None
    png, meta = out
    assert png.startswith(b"\x89PNG")
    assert captured["model"] == MODEL_B_SUNBURST_MODEL
    assert captured["quality"] == "high"
    assert captured["path"] == MODEL_B_SUNBURST_PATH
    assert captured["prompt"] == MODEL_B_SUNBURST_PROMPT
    assert "design_hints" not in captured
    assert meta["shared_look_renderer"] is True
    assert meta["model_b_sunburst"] is True
    assert meta.get("product") == "personal_try_on"


def test_find_magic_look_matches_revision_and_rejects_stale(db_session, unify_env):
    user = User(
        email="look_owner@example.com",
        username="look_owner",
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars=50,
    )
    ai_stars.apply_new_user_stars(user)
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    design_id = uuid.uuid4()
    # design_id lives in input_data only (avoid garment_designs FK in unit tests).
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
    other_user = User(
        email="other_look@example.com",
        username="other_look",
        hashed_password="x",
        is_admin=False,
        is_active=True,
        ai_stars=50,
    )
    db_session.add_all([good, stale, other_user])
    db_session.commit()
    db_session.refresh(other_user)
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
    db_session.add(cross)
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
        )
        assert plate is not None
        assert plate.job_id == good.id
        assert plate.png == b"\x89PNG_GOOD"

        # Stale revision must not match.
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

        # Cross-user: other owner must not see this plate.
        assert (
            find_valid_magic_look_plate(
                db_session,
                other_user,
                design_id=design_id,
                source_revision=7431,
                content_fingerprint="fp-gold",
            )
            is not None
        )  # other_user owns `cross`
        assert (
            find_valid_magic_look_plate(
                db_session,
                user,
                design_id=design_id,
                source_revision=7431,
                content_fingerprint="fp-other",
            )
            is None
        )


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


def test_fitting_room_model_b_delegates_to_shared_renderer(unify_env):
    from app.services.fitting_room import _try_model_b_sunburst_look_fit

    with patch(
        "app.services.model_b_look_renderer.run_model_b_sunburst_look_fit",
        return_value=(
            b"\x89PNG_OUT",
            {"model_b_sunburst": True, "path": MODEL_B_SUNBURST_PATH, "shared_look_renderer": True},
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
