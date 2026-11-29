"""Shared Fitting Room Model B / Try On Person sunburst prompt.

Single source of truth so Try On Person and Fitting Room Arm B cannot drift.
Used by ``fitting_room`` (Model B path), ``model_b_look_renderer``, and
``personal_try_on_provider`` (legacy OpenAI Try On Person).

v6 — remove sex-based garment dictation. Person/croquis sex must not force
anti-dress, anti-slit, or closed-neck overrides that contradict image 2
(incident job ``5808573e``: ``croquis_sex=male`` poisoned a glitter gown).
"""

from __future__ import annotations

# Model B — gpt-image-2.6-sunburst raw person+design path (owner A/B/C Arm B).
MODEL_B_SUNBURST_MODEL = "gpt-image-2.6-sunburst"
MODEL_B_SUNBURST_PROMPT_VERSION = "fitting-room-model-b-sunburst-v6"
MODEL_B_SUNBURST_PATH = "openai_model_b_sunburst_raw"
# v5: sex flag outranked geometry (later poisoned gowns on male croquis).
# v6: image 2 is garment-authoritative; sex never dictates garment type/neckline.
MODEL_B_SUNBURST_PROMPT = (
    "Fit the exact garment design from image 2 onto the real person in image 1. "
    "Preserve the person's original face, hair, body, pose, skin tone, and background. "
    "Keep the garment's exact type, colors, silhouette, decorative details, neckline, "
    "sleeve asymmetry, fabric texture/pattern, layer placement, length, slits, and "
    "train as drawn in image 2 — never invent a different garment category. "
    "If image 2 shows a dress, gown, or skirt (including a high fashion slit), keep that "
    "dress/gown/skirt cut — do not convert it into trousers or a jumpsuit. "
    "If image 2 shows separate top and bottom, keep both pieces — do not merge into one dress. "
    "If image 2 shows shorts, cropped trousers, or any short hem ending above mid-calf, "
    "keep that short length — do not lengthen into a skirt, dress, gown, or high slit. "
    "Colored regions on the lower legs or feet in image 2 are stockings, boots, shoes, or "
    "other garments — never reinterpret them as changes to the person's skin color. "
    "Make the clothing naturally photorealistic. Do not change anything else. "
    "If the fashion design shows shoes, heels, boots, or other footwear, replace "
    "the person's existing footwear with the matching design footwear, preserving "
    "its style, color, and proportions. If no footwear is shown in the design, "
    "preserve the original shoes."
)
MODEL_B_SUNBURST_SKIN_TONE_CLAUSE = (
    "Colored regions on the lower legs or feet in image 2 are stockings, boots, shoes, or "
    "other garments — never reinterpret them as changes to the person's skin color."
)
MODEL_B_SUNBURST_FOOTWEAR_CLAUSE = (
    "If the fashion design shows shoes, heels, boots, or other footwear, replace "
    "the person's existing footwear with the matching design footwear, preserving "
    "its style, color, and proportions. If no footwear is shown in the design, "
    "preserve the original shoes."
)
# Retained for historical test imports — v6 prompt no longer embeds sex clauses.
MODEL_B_SUNBURST_SEX_CLAUSE = (
    "Image 2 is garment-authoritative — person/croquis sex must not override the drawn "
    "garment type, neckline, slit, or silhouette."
)
MODEL_B_SUNBURST_SHORTS_CLAUSE = (
    "If image 2 shows shorts, cropped trousers, or any short hem ending above mid-calf, "
    "keep that short length — do not lengthen into a skirt, dress, gown, or high slit."
)
MODEL_B_SUNBURST_MALE_PANTS_CLAUSE = (
    "If image 2 shows trousers or shorts, keep separate leg openings and the drawn hem — "
    "do not convert into a skirt or gown."
)


def sex_flag_design_hints(sex: str | None) -> list[str]:
    """Deprecated: croquis sex must not inject garment-type overrides.

    Always returns ``[]``. Call sites may still invoke this for compatibility;
    never reintroduce anti-dress / closed-neck hints from sex metadata.
    """
    _ = sex
    return []
