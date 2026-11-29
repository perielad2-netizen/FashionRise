"""Shared Fitting Room Model B / Try On Person look renderer.

Single internal path for ``gpt-image-2.6-sunburst`` person + polished garment
illustration. Fitting Room Model B and private Try On Person both call this —
do not copy prompt/provider knobs into a second implementation.

Contract (proven Fitting Room success ``e0b44edf``):
- model ``gpt-image-2.6-sunburst``
- prompt ``fitting-room-model-b-sunburst-v5`` (exact proven body)
- quality high · size from settings (default 1024x1536)
- image order person → garment illustration
- clean Model B prompt only (no design-hint / sex-hint append)
- no visibility preprocess · materialize · identity composite · color-lock
- one provider edit · fail closed (no paid fallback chain)
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from app.core.config import get_settings
from app.services.personal_croquis_provider import (
    ProviderNotAvailableError,
    ProviderOutcomeUnknownError,
    _RATE_IMAGE_IN,
    _RATE_IMAGE_OUT,
    _RATE_TEXT_IN,
    _is_definitive_images_edit_rejection,
    _is_presubmit_sdk_contract_error,
    _safe_api_error_summary,
)
from app.services.sunburst_try_on_prompt import (
    MODEL_B_SUNBURST_MODEL,
    MODEL_B_SUNBURST_PATH,
    MODEL_B_SUNBURST_PROMPT,
    MODEL_B_SUNBURST_PROMPT_VERSION,
)

logger = logging.getLogger(__name__)

# Conservative reservation for gpt-image-2.6-sunburst quality=high @ 1024×1536.
# FR compare Arm B observed ~6¢; prior Try On logged ~7¢ — do NOT treat 7 as SoT.
_DEFAULT_MODEL_B_LOOK_ESTIMATE_CENTS = 12


def model_b_look_prompt() -> str:
    """Exact proven Fitting Room Model B prompt — no sex / studio hint appendices."""
    return MODEL_B_SUNBURST_PROMPT


def estimate_model_b_sunburst_look_cents() -> int:
    """Soft reservation estimate (not actual billed cost).

    Distinct from provider-reported / usage-derived ``actual_cost_cents``.
    """
    settings = get_settings()
    configured = int(
        getattr(settings, "try_on_person_model_b_look_estimate_cents", 0) or 0
    )
    return max(configured, _DEFAULT_MODEL_B_LOOK_ESTIMATE_CENTS)


def assert_model_b_look_live_gates() -> None:
    """Re-check execution-time gates immediately before the provider call."""
    settings = get_settings()
    if not bool(settings.my_croquis_ai_enabled):
        raise ProviderNotAvailableError("MY_CROQUIS_AI_ENABLED is false")
    if float(settings.my_croquis_ai_spend_ceiling_usd or 0) <= 0:
        raise ProviderNotAvailableError(
            "MY_CROQUIS_AI_SPEND_CEILING_USD is 0 (fail closed)"
        )
    if not bool(settings.my_croquis_ai_live_http):
        raise ProviderNotAvailableError(
            "MY_CROQUIS_AI_LIVE_HTTP is false — live images.edit not armed for Model B look"
        )
    if not (settings.openai_api_key or "").strip():
        raise ProviderNotAvailableError("OPENAI_API_KEY missing")


def _usage_actual_cost_cents(usage: Any) -> int | None:
    try:
        if usage is None:
            return None
        details = getattr(usage, "input_tokens_details", None)
        tin = int(getattr(details, "text_tokens", 0) or 0) if details else 0
        iin = int(getattr(details, "image_tokens", 0) or 0) if details else 0
        iout = int(getattr(usage, "output_tokens", 0) or 0)
        usd = (tin * _RATE_TEXT_IN + iin * _RATE_IMAGE_IN + iout * _RATE_IMAGE_OUT) / 1_000_000.0
        if usd <= 0:
            return None
        return max(1, int(round(usd * 100)))
    except Exception:  # noqa: BLE001
        return None


def run_model_b_sunburst_look_fit(
    *,
    job_id: uuid.UUID | str | None,
    person_png: bytes,
    look_png: bytes,
    caller_meta: dict[str, Any] | None = None,
) -> tuple[bytes, dict[str, Any]]:
    """One OpenAI images.edit: person + polished look illustration.

    Raises:
        ProviderNotAvailableError: definitive pre-submit / rejection / moderation
        ProviderOutcomeUnknownError: ambiguous post-dispatch (reconcile required)

    Empty inputs raise ``ProviderNotAvailableError`` (definitive pre-submit).
    """
    from app.services.openai_person_garment_edit import run_openai_person_garment_images_edit
    from app.services.sketch_openai import assert_image_model_editable

    if not person_png or not look_png:
        raise ProviderNotAvailableError("Model B look requires person and garment PNGs")

    assert_model_b_look_live_gates()
    assert_image_model_editable(MODEL_B_SUNBURST_MODEL)
    prompt = model_b_look_prompt()
    estimate = estimate_model_b_sunburst_look_cents()

    try:
        png, meta = run_openai_person_garment_images_edit(
            person_png=person_png,
            design_png=look_png,
            model=MODEL_B_SUNBURST_MODEL,
            prompt=prompt,
            prompt_version=MODEL_B_SUNBURST_PROMPT_VERSION,
            path=MODEL_B_SUNBURST_PATH,
            quality="high",
            estimate_cents=estimate,
        )
    except ProviderNotAvailableError:
        raise
    except ProviderOutcomeUnknownError:
        raise
    except Exception as exc:  # noqa: BLE001 — classify like OpenAITryOnImagesEditAdapter
        summary = _safe_api_error_summary(exc)
        logger.exception(
            "Model B sunburst look fit failed job_id=%s summary=%s",
            job_id,
            summary[:200],
        )
        if _is_presubmit_sdk_contract_error(exc):
            raise ProviderNotAvailableError(
                f"Model B images.edit refused before HTTP (SDK contract): {summary}"
            ) from exc
        if _is_definitive_images_edit_rejection(exc):
            from app.services.personal_croquis_provider import (
                _api_error_code,
                _api_status_code,
                _moderation_details_sanitized,
                _safe_request_id_from_exc,
            )

            code = _api_error_code(exc)
            mod = _moderation_details_sanitized(exc) or {}
            safe_meta = {
                "error_code": (
                    "PROVIDER_MODERATION_BLOCKED"
                    if (code == "moderation_blocked" or "moderation_blocked" in summary)
                    else "PROVIDER_REJECTED"
                ),
                "provider_code": code,
                "http_status": _api_status_code(exc),
                "moderation_stage": mod.get("moderation_stage"),
                "categories": mod.get("categories"),
                "request_id": _safe_request_id_from_exc(exc),
                "operator_summary": summary[:400],
            }
            err = ProviderNotAvailableError(
                f"Model B images.edit rejected by provider: {summary}"
            )
            err.safe_meta = safe_meta  # type: ignore[attr-defined]
            raise err from exc
        raise ProviderOutcomeUnknownError(
            f"Model B images.edit outcome unknown after submit: {type(exc).__name__}"
        ) from exc

    if not png:
        raise ProviderNotAvailableError("Model B images.edit returned empty image")

    meta = dict(meta) if isinstance(meta, dict) else {}
    meta["fitting_room_look_path"] = MODEL_B_SUNBURST_PATH
    meta["model_b_sunburst"] = True
    meta["direct_edit_v2"] = False
    meta["chatgpt_clone"] = False
    meta["shared_look_renderer"] = True
    meta["estimate_cents"] = estimate
    # Distinguish estimate vs usage-derived actual when the shared edit exposes usage.
    if "actual_cost_cents" not in meta:
        meta["actual_cost_cents"] = _usage_actual_cost_cents(meta.get("usage"))
    if caller_meta:
        for key, value in caller_meta.items():
            if key not in meta:
                meta[key] = value
    return png, meta
