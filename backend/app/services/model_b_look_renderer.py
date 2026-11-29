"""Shared Fitting Room Model B / Try On Person look renderer.

Single internal path for ``gpt-image-2.6-sunburst`` person + polished garment
illustration. Fitting Room Model B and private Try On Person both call this —
do not copy prompt/provider knobs into a second implementation.

Contract (proven Fitting Room success ``e0b44edf``):
- model ``gpt-image-2.6-sunburst``
- quality high · size from settings (default 1024x1536)
- image order person → garment illustration
- clean Model B prompt only (no design-hint append)
- no visibility preprocess · materialize · identity composite · color-lock
- one provider edit · fail closed (no paid fallback chain)
"""

from __future__ import annotations

import logging
import uuid
from typing import Any

from app.services.sunburst_try_on_prompt import (
    MODEL_B_SUNBURST_MODEL,
    MODEL_B_SUNBURST_PATH,
    MODEL_B_SUNBURST_PROMPT,
    MODEL_B_SUNBURST_PROMPT_VERSION,
)

logger = logging.getLogger(__name__)


def model_b_look_prompt() -> str:
    """Exact clean Model B prompt — no sex / studio hint appendices."""
    return MODEL_B_SUNBURST_PROMPT


def run_model_b_sunburst_look_fit(
    *,
    job_id: uuid.UUID | str | None,
    person_png: bytes,
    look_png: bytes,
    caller_meta: dict[str, Any] | None = None,
) -> tuple[bytes, dict[str, Any]] | None:
    """One OpenAI images.edit: person + polished look illustration.

    Returns ``(png, meta)`` on success, or ``None`` on provider failure (caller
    must fail closed — never chain another paid path automatically).
    """
    from app.services.openai_person_garment_edit import run_openai_person_garment_images_edit
    from app.services.sketch_openai import assert_image_model_editable

    if not person_png or not look_png:
        return None
    assert_image_model_editable(MODEL_B_SUNBURST_MODEL)
    prompt = model_b_look_prompt()
    try:
        png, meta = run_openai_person_garment_images_edit(
            person_png=person_png,
            design_png=look_png,
            model=MODEL_B_SUNBURST_MODEL,
            prompt=prompt,
            prompt_version=MODEL_B_SUNBURST_PROMPT_VERSION,
            path=MODEL_B_SUNBURST_PATH,
            quality="high",
        )
    except Exception:  # noqa: BLE001
        logger.exception(
            "Model B sunburst look fit failed job_id=%s",
            job_id,
        )
        return None
    if not png:
        return None
    meta = dict(meta) if isinstance(meta, dict) else {}
    meta["fitting_room_look_path"] = MODEL_B_SUNBURST_PATH
    meta["model_b_sunburst"] = True
    meta["direct_edit_v2"] = False
    meta["chatgpt_clone"] = False
    meta["shared_look_renderer"] = True
    if caller_meta:
        for key, value in caller_meta.items():
            if key not in meta:
                meta[key] = value
    return png, meta
