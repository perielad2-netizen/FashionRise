"""Create Real Design AI generation — heuristic ($0) + professional (image-aware, spend-gated).

Paid professional one-tap enqueues a durable TechpackAIRun (status=queued) and returns
promptly; fashionrise-ai-worker claims and executes the paid pipeline off the HTTP path.
Preview/export never triggers paid work.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import get_settings
from app.core.errors import ForbiddenError, NotFoundError, ValidationAppError
from app.models.techpack_ai_artifact import TechpackAIArtifact
from app.models.techpack_ai_run import TechpackAIRun
from app.models.techpack_draft import TechpackDraft
from app.models.user import User
from app.services.ai_service import extract_result_image_url
from app.services.sketch_openai import SketchConfigError
from app.services.techpack_ai_professional import (
    ProfessionalAIProvider,
    default_provider,
    estimate_professional_cents,
    run_professional_pipeline,
)
from app.services.techpack_detect import detect_pieces_from_evidence, pieces_from_vision_payload
from app.services.techpack_flats import (
    default_bom,
    default_construction_steps,
    pattern_inventory_for_category,
)
from app.services.techpack_garments import (
    collect_measurement_warnings,
    empty_finished_measurements,
)
from app.services.techpack_spec import ensure_v2
from app.storage.local import LocalStorageBackend

# Test hook — set to MockProfessionalProvider in unit tests.
_PROVIDER_OVERRIDE: ProfessionalAIProvider | None = None


def set_professional_provider_override(provider: ProfessionalAIProvider | None) -> None:
    global _PROVIDER_OVERRIDE
    _PROVIDER_OVERRIDE = provider


def resolve_outfit_structure_with_ai(
    db: Session,
    draft: TechpackDraft,
    spec: dict[str, Any],
    *,
    provider: ProfessionalAIProvider | None = None,
    persist: bool = True,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """When garment categories are inconclusive, spend vision to name pieces from the Magic look.

    Returns ``(spec, meta)`` where meta includes ``resolved`` and optional ``usage``.
    Designer-locked outfits are never overwritten. Fail closed if vision cannot name apparel.
    """
    from app.services.techpack_structure import (
        apply_ai_structure_detection,
        detection_has_credible_pieces,
        outfit_needs_ai_structure,
    )

    working = ensure_v2(spec if isinstance(spec, dict) else {})
    if not outfit_needs_ai_structure(working):
        return working, {"resolved": False, "reason": "structure_already_clear"}

    storage = LocalStorageBackend()
    front = _resolve_job_bytes(storage, draft.front_job_id, db)
    back = _resolve_job_bytes(storage, draft.back_job_id, db)
    primary = front or back
    if primary is None:
        raise ValidationAppError(
            "Cannot start AI Professional: Magic look image is missing, so AI cannot "
            "identify garment types. Re-open the look and try Generate again."
        )
    image_bytes, mime = primary
    look_notes = str(working.get("look_notes") or "")
    active = provider or _PROVIDER_OVERRIDE or default_provider()
    if _PROVIDER_OVERRIDE is None and provider is None and not (get_settings().openai_api_key or "").strip():
        raise ForbiddenError("OpenAI API key missing for professional AI")

    raw, usage = active.classify_outfit(
        image_bytes=image_bytes,
        mime=mime,
        look_notes=look_notes,
    )
    detection = pieces_from_vision_payload(
        raw if isinstance(raw, dict) else {},
        units=str(working.get("units") or "cm"),
    )
    if not detection_has_credible_pieces(detection):
        raise ValidationAppError(
            "AI looked at your Magic look but could not identify clear garment types. "
            "Open Advanced details to set the garment type, then Generate again."
        )
    working = apply_ai_structure_detection(working, detection)
    usage_meta: dict[str, Any] = {
        "resolved": True,
        "piece_count": detection.get("piece_count"),
        "detection_confidence": detection.get("detection_confidence"),
        "vision_confidence": detection.get("vision_confidence"),
        "usage": {
            "cost_usd_cents": int(getattr(usage, "cost_usd_cents", 0) or 0),
            "vision_model": getattr(usage, "vision_model", None),
            "vision_calls": int(getattr(usage, "vision_calls", 0) or 0),
        },
    }
    if persist:
        draft.spec = working
        draft.updated_at = datetime.now(UTC)
        flag_modified(draft, "spec")
        db.add(draft)
        db.commit()
        db.refresh(draft)
    return working, usage_meta


def _owned_draft(db: Session, user: User, draft_id: uuid.UUID) -> TechpackDraft:
    draft = db.get(TechpackDraft, draft_id)
    if draft is None or draft.user_id != user.id:
        raise NotFoundError("Techpack draft not found")
    return draft


def _normalize_allowlist() -> set[str]:
    """Legacy helper — allowlist is no longer a feature gate (kept for ops introspection)."""
    settings = get_settings()
    raw = (settings.techpack_ai_owner_allowlist or "").strip()
    if not raw:
        return set()
    return {part.strip().lower() for part in raw.split(",") if part.strip()}


def user_on_owner_allowlist(user: User) -> bool:
    """Deprecated: AI Professional no longer requires a separate owner allowlist.

    Cloudflare Access already gates the private app. Authenticated FashionRise users
    may use Professional subject to enablement + spend ceilings.
    """
    _ = user
    return True


def ai_status(user: User | None = None) -> dict[str, Any]:
    settings = get_settings()
    key_present = bool((settings.openai_api_key or "").strip())
    enabled_flag = bool(settings.techpack_ai_enabled or settings.techpack_ai_draft_enabled)
    ceiling = float(settings.techpack_ai_spend_ceiling_usd or 0)
    # Any authenticated FashionRise account (CF Access already gates the private app).
    # Spend / concurrency gates still enforce in _assert_professional_allowed.
    _ = user
    professional_available = bool(enabled_flag and key_present and ceiling > 0)
    lo, hi = estimate_professional_cents(piece_count=1, propose_back=False, has_back_image=False)
    return {
        "enabled": professional_available,  # FE treats enabled as paid-professional available
        "configured_flag": enabled_flag,
        "api_key_present": key_present,
        "spend_ceiling_usd": ceiling,
        "max_usd_per_run": float(settings.techpack_ai_max_usd_per_run or 0),
        "max_usd_per_user_day": float(settings.techpack_ai_max_usd_per_user_day or 0),
        "estimate_chat_cents": int(settings.techpack_ai_estimate_chat_cents or 0),
        "estimate_professional_cents_min": lo,
        "estimate_professional_cents_max": hi,
        "professional_available": professional_available,
        # Always true for API compat — allowlist is no longer a gate.
        "owner_allowlisted": True,
        "requires_entitlement": bool(settings.techpack_ai_requires_entitlement),
        "model": settings.openai_model,
        "vision_model": settings.openai_model,
        "image_model": settings.openai_image_model,
        "note": (
            "AI Professional analyzes the Magic look image and generates design-specific technical "
            "illustrations (paid). Available to authenticated FashionRise accounts when enabled "
            "with a spend ceiling; per-run / daily / operator ceilings still apply."
        ),
    }


def create_confirm_challenge(
    db: Session,
    user: User,
    draft_id: uuid.UUID,
    *,
    stage: str,
    mode: str = "heuristic",
) -> dict[str, Any]:
    draft = _owned_draft(db, user, draft_id)
    status = ai_status(user)
    token = secrets.token_urlsafe(18)
    spec = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
    outfit = spec.get("outfit") if isinstance(spec.get("outfit"), dict) else {}
    pieces = outfit.get("pieces") if isinstance(outfit.get("pieces"), list) else []
    piece_count = max(1, len(pieces))
    has_back = draft.back_job_id is not None

    if mode == "professional":
        lo, hi = estimate_professional_cents(
            piece_count=piece_count, propose_back=False, has_back_image=has_back
        )
        available = bool(status["professional_available"])
        estimate = hi if available else 0
        message = (
            f"Confirm AI Professional generation. Estimated ~{lo}–{hi}¢ "
            f"(max ${status['max_usd_per_run']:.2f}/run). Uses vision + image models on your Magic look."
            if available
            else (
                "AI Professional is not available yet "
                "(enable flag, API key, and spend ceiling required)."
            )
        )
        return {
            "draft_id": str(draft.id),
            "stage": stage,
            "mode": "professional",
            "confirm_token": token,
            "estimated_cost_usd_cents": estimate,
            "ai_enabled": available,
            "max_usd_per_run": status["max_usd_per_run"],
            "model": status["vision_model"] if available else None,
            "message": message,
            "expires_hint_seconds": 600,
        }

    # heuristic / legacy ai confirm
    estimate = int(status["estimate_chat_cents"]) if status["professional_available"] and mode == "ai" else 0
    return {
        "draft_id": str(draft.id),
        "stage": stage,
        "mode": mode,
        "confirm_token": token,
        "estimated_cost_usd_cents": estimate,
        "ai_enabled": bool(status["professional_available"]) if mode == "ai" else False,
        "max_usd_per_run": status["max_usd_per_run"],
        "model": status["model"] if mode == "ai" and status["professional_available"] else None,
        "message": (
            "Confirm to run paid AI technical generation."
            if mode == "ai" and status["professional_available"]
            else "Basic Technical Pack (heuristic) is free — no paid model calls."
        ),
        "expires_hint_seconds": 600,
    }


def _assert_professional_allowed(db: Session, user: User, *, estimate_cents: int) -> None:
    settings = get_settings()
    status = ai_status(user)
    if not status["professional_available"]:
        raise ForbiddenError(
            "AI Professional is disabled, OpenAI key missing, or spend ceiling unset"
        )
    max_run = int(round(float(settings.techpack_ai_max_usd_per_run) * 100))
    if estimate_cents > max_run > 0:
        raise ForbiddenError("Estimated cost exceeds per-run spend limit")
    day_ago = datetime.now(UTC) - timedelta(days=1)
    # Count known paid usage across completed / failed / reconciliation — never ignore partial spend.
    billable_statuses = ("completed", "failed", "reconciliation_required", "running", "queued")
    spent = int(
        db.scalar(
            select(func.coalesce(func.sum(TechpackAIRun.cost_usd_cents), 0)).where(
                TechpackAIRun.user_id == user.id,
                TechpackAIRun.created_at >= day_ago,
                TechpackAIRun.status.in_(billable_statuses),
                TechpackAIRun.stage.in_(("professional", "ai")),
            )
        )
        or 0
    )
    max_day = int(round(float(settings.techpack_ai_max_usd_per_user_day) * 100))
    if max_day > 0 and spent + estimate_cents > max_day:
        raise ForbiddenError("Daily techpack AI spend limit reached")
    ceiling_cents = int(round(float(settings.techpack_ai_spend_ceiling_usd) * 100))
    total_spent = int(
        db.scalar(
            select(func.coalesce(func.sum(TechpackAIRun.cost_usd_cents), 0)).where(
                TechpackAIRun.status.in_(billable_statuses),
                TechpackAIRun.stage.in_(("professional", "ai")),
            )
        )
        or 0
    )
    if ceiling_cents > 0 and total_spent + estimate_cents > ceiling_cents:
        raise ForbiddenError("Operator techpack AI spend ceiling reached")
    running = int(
        db.scalar(
            select(func.count())
            .select_from(TechpackAIRun)
            .where(TechpackAIRun.status.in_(("queued", "running")))
        )
        or 0
    )
    max_conc = int(settings.techpack_ai_max_concurrent_runs or 2)
    if max_conc > 0 and running >= max_conc:
        raise ForbiddenError("Too many concurrent techpack AI runs — retry shortly")


def _measurement_cell_empty(cell: Any) -> bool:
    """True when a finished-measurement cell has no numeric/text value to preserve."""
    if not isinstance(cell, dict):
        return True
    return cell.get("value") in (None, "")


def _format_body_context(body: dict[str, Any] | None) -> str:
    """Compact body-measurement string for vision prompts (sample-room proportional POMs)."""
    if not isinstance(body, dict) or not body:
        return ""
    parts: list[str] = []
    for key in ("height", "bust", "waist", "hip", "inseam", "shoulder_width", "arm_length"):
        cell = body.get(key)
        if not isinstance(cell, dict):
            continue
        val = cell.get("value")
        if val in (None, ""):
            continue
        unit = str(cell.get("unit") or "cm")
        parts.append(f"{key}={val}{unit}")
    return ", ".join(parts)


def _coerce_pom_number(raw: Any) -> float | None:
    """Accept numeric POMs or short range strings like '59–61' / 'Approx. 145-150'."""
    if isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    if not isinstance(raw, str):
        return None
    text = raw.strip().lower().replace("cm", " ")
    # Prefer the first number, or midpoint when a simple a-b range is present.
    nums = [float(x) for x in re.findall(r"\d+(?:\.\d+)?", text)]
    if not nums:
        return None
    if len(nums) >= 2 and any(sep in text for sep in ("-", "–", "—", "to")):
        return round((nums[0] + nums[1]) / 2.0, 1)
    return nums[0]


def _normalize_finished_pom_estimates(estimates: dict[str, Any]) -> dict[str, Any]:
    """Map alternate vision POM keys into the canonical finished_pom_estimates shape."""
    aliases = {
        "garment_length": (
            "garment_length",
            "garment_length_cm",
            "center_back_length_cm",
            "center_back_length",
            "cb_length",
            "length_cm",
        ),
        "sleeve_length": ("sleeve_length", "sleeve_length_cm"),
        "shoulder_width": ("shoulder_width", "shoulder_width_cm"),
        "hem_sweep": ("hem_sweep", "hem", "hem_circumference_cm", "hem_cm"),
        "neckline_depth": ("neckline_depth", "neckline", "neckline_depth_cm"),
        "armhole": ("armhole", "armhole_cm", "armhole_circumference_cm"),
        "skirt_length": ("skirt_length", "skirt_length_cm"),
        "inseam": ("inseam", "inseam_cm"),
        "slit_start_from_waist": ("slit_start_from_waist", "slit_height_cm", "slit_height", "slit_start"),
        "wrap_overlap": ("wrap_overlap", "wrap_overlap_cm", "overlap_at_waist"),
        "overlay_length": ("overlay_length", "overlay_length_cm", "drape_length", "drape_length_cm"),
        "sash_width": ("sash_width", "sash_width_cm", "tie_width"),
        "sash_length": ("sash_length", "sash_length_cm", "tie_length"),
        "hem_high": ("hem_high", "hem_high_cm", "high_hem_length"),
        "hem_low": ("hem_low", "hem_low_cm", "low_hem_length", "longest_hem"),
        "chest_bust": ("chest_bust", "bust", "bust_circumference", "bust_circ_cm"),
        "waist": ("waist", "waist_circumference", "waist_circ_cm"),
        "hip": ("hip", "hip_circumference", "hip_circ_cm"),
    }
    out: dict[str, Any] = {}
    methods_raw = estimates.get("finished_pom_methods")
    if isinstance(methods_raw, dict):
        out["finished_pom_methods"] = methods_raw
    elif isinstance(methods_raw, str) and methods_raw.strip():
        out["finished_pom_methods"] = {"_all": methods_raw.strip()}
    for canon, keys in aliases.items():
        for key in keys:
            if key not in estimates:
                continue
            num = _coerce_pom_number(estimates.get(key))
            if num is None:
                continue
            out[canon] = num
            break
    return out


def _apply_ai_pom_estimates(piece: dict[str, Any], analysis: dict[str, Any]) -> None:
    """Fill empty finished POM cells from vision proportional estimates (never overwrite designer)."""
    estimates_raw = analysis.get("finished_pom_estimates")
    if not isinstance(estimates_raw, dict):
        return
    estimates = _normalize_finished_pom_estimates(estimates_raw)
    methods_raw = estimates.get("finished_pom_methods")
    methods: dict[str, Any] = methods_raw if isinstance(methods_raw, dict) else {}
    finished_raw = piece.get("finished_measurements")
    finished: dict[str, Any] = finished_raw if isinstance(finished_raw, dict) else {}
    if not finished:
        return
    # Map vision keys → finished POM skeleton keys (category skeletons vary).
    key_map = {
        "garment_length": "garment_length",
        "sleeve_length": "sleeve_length",
        "shoulder_width": "shoulder_width",
        "hem_sweep": "hem",
        "hem": "hem",
        "neckline_depth": "neckline",
        "neckline": "neckline",
        "armhole": "armhole",
        "skirt_length": "skirt_length",
        "inseam": "inseam",
        "front_rise": "front_rise",
        "back_rise": "back_rise",
        "leg_opening": "leg_opening",
        "slit_start_from_waist": "slit_start",
        "slit_start": "slit_start",
        "wrap_overlap": "wrap_overlap",
        "overlay_length": "overlay_length",
        "sash_width": "sash_width",
        "sash_length": "sash_length",
        "hem_high": "hem_high",
        "hem_low": "hem_low",
        "chest_bust": "chest_bust",
        "waist": "waist",
        "hip": "hip",
    }
    # Ensure design-specific dress keys exist so AI can fill them on older drafts.
    for ensure_key in (
        "wrap_overlap",
        "slit_start",
        "overlay_length",
        "sash_width",
        "sash_length",
        "hem_high",
        "hem_low",
        "neckline",
        "hem",
        "shoulder_width",
        "armhole",
        "sleeve_length",
        "garment_length",
        "chest_bust",
        "waist",
        "hip",
    ):
        if ensure_key not in finished:
            finished[ensure_key] = {
                "value": None,
                "unit": "cm",
                "source": "empty",
                "confidence": "unknown",
                "review_status": "open",
                "assumptions": [],
                "note": "",
            }
    changed = False
    for ai_key, pom_key in key_map.items():
        if pom_key not in finished:
            continue
        if not _measurement_cell_empty(finished.get(pom_key)):
            continue
        val = estimates.get(ai_key)
        if not isinstance(val, (int, float)):
            continue
        method = str(
            methods.get(ai_key) or methods.get(pom_key) or methods.get("_all") or ""
        ).strip()
        assumptions = [
            method or "Proportional estimate from Magic look + body measurements",
            "AI sample-room proposal — confirm on form before cutting",
            "Circumference values are FULL circ (not flat half) unless noted as depth/length",
        ]
        finished[pom_key] = {
            **(finished[pom_key] if isinstance(finished.get(pom_key), dict) else {}),
            "value": round(float(val), 1),
            "unit": "cm",
            "source": "ai",
            "confidence": "medium",
            "review_status": "proposed",
            "assumptions": assumptions,
            "note": "AI proportional POM — review before manufacturing",
        }
        changed = True
    if changed:
        piece["finished_measurements"] = finished


def _apply_ai_fabric_estimate(piece: dict[str, Any], analysis: dict[str, Any]) -> None:
    """Enrich empty shell material fields from vision fabric_estimate."""
    fab = analysis.get("fabric_estimate")
    if not isinstance(fab, dict):
        return
    mats = piece.get("materials") if isinstance(piece.get("materials"), dict) else {}
    shell = mats.get("shell") if isinstance(mats.get("shell"), dict) else {}
    fiber = str(fab.get("likely_fiber") or "").strip()
    gsm = str(fab.get("gsm_range") or "").strip()
    hand = str(fab.get("hand") or "").strip()
    drape = str(fab.get("drape") or "").strip()
    opacity = str(fab.get("opacity") or "").strip()
    notes = str(fab.get("notes") or "").strip()
    if fiber and not str(shell.get("composition") or "").strip():
        shell["composition"] = fiber[:120]
    if gsm and not str(shell.get("weight_gsm") or shell.get("gsm") or "").strip():
        shell["weight_gsm"] = gsm[:40]
    if hand and not str(shell.get("hand") or "").strip():
        shell["hand"] = hand[:80]
    if drape and not str(shell.get("drape") or "").strip():
        shell["drape"] = drape[:80]
    if opacity and not str(shell.get("opacity") or "").strip():
        shell["opacity"] = opacity[:40]
    if notes:
        prior = str(shell.get("notes") or "").strip()
        if not prior:
            shell["notes"] = notes[:240]
    if fiber or gsm or hand:
        shell.setdefault("source", "ai")
        shell.setdefault("suggestion", fiber or shell.get("suggestion") or "confirm fabric")
        if not str(shell.get("name") or "").strip():
            color = str(piece.get("color_hint") or "").strip()
            shell["name"] = (f"{color} {fiber}" if color else fiber or "Shell fabric")[:120]
    mats["shell"] = shell
    if fab.get("lining_recommended") is True:
        lining = mats.get("lining") if isinstance(mats.get("lining"), dict) else {}
        if not str(lining.get("name") or "").strip():
            lining = {
                **lining,
                "name": "Lining (recommended)",
                "suggestion": "lightweight lining to match shell hand",
                "source": "ai",
                "notes": "Vision suggested lining for opacity/structure — confirm",
            }
            mats["lining"] = lining
    piece["materials"] = mats
    # Mirror into BOM shell row notes when present and empty.
    bom = piece.get("bom") if isinstance(piece.get("bom"), list) else []
    for row in bom:
        if not isinstance(row, dict):
            continue
        if str(row.get("component") or row.get("item") or "").lower() not in {
            "shell",
            "self",
            "fabric",
            "shell fabric",
        } and str(row.get("category") or "").lower() not in {"fabric", "shell"}:
            # Prefer rows tagged as shell fabric / material
            name = str(row.get("name") or row.get("description") or "").lower()
            if "shell" not in name and "fabric" not in name:
                continue
        if fiber and not str(row.get("composition") or "").strip():
            row["composition"] = fiber[:120]
        if gsm and not str(row.get("weight") or row.get("gsm") or "").strip():
            row["weight"] = gsm[:40]
        if not str(row.get("notes") or "").strip() and (hand or notes):
            row["notes"] = (notes or f"Hand: {hand}; drape: {drape}")[:200]
        if fiber or gsm:
            row.setdefault("source", "ai")


def _designer_owned_meas_fingerprint(spec: dict[str, Any]) -> str:
    """Stable hash of designer-owned body + finished POM cells (not AI illustrations)."""
    payload: dict[str, Any] = {"body": {}, "pieces": {}}
    body_raw = spec.get("body")
    body: dict[str, Any] = body_raw if isinstance(body_raw, dict) else {}
    for key in sorted(body.keys()):
        cell = body.get(key)
        if not isinstance(cell, dict):
            continue
        payload["body"][key] = {
            "value": cell.get("value"),
            "unit": cell.get("unit"),
            "source": cell.get("source"),
            "review_status": cell.get("review_status"),
            "note": cell.get("note"),
            "definition": cell.get("definition"),
        }
    outfit_raw = spec.get("outfit")
    outfit: dict[str, Any] = outfit_raw if isinstance(outfit_raw, dict) else {}
    pieces_raw = outfit.get("pieces")
    pieces_list: list[Any] = pieces_raw if isinstance(pieces_raw, list) else []
    for piece in pieces_list:
        if not isinstance(piece, dict):
            continue
        pid = str(piece.get("id") or "")
        finished_raw = piece.get("finished_measurements")
        finished: dict[str, Any] = finished_raw if isinstance(finished_raw, dict) else {}
        cells: dict[str, Any] = {}
        for key in sorted(finished.keys()):
            cell = finished.get(key)
            if not isinstance(cell, dict):
                continue
            cells[key] = {
                "value": cell.get("value"),
                "unit": cell.get("unit"),
                "source": cell.get("source"),
                "review_status": cell.get("review_status"),
                "note": cell.get("note"),
                "definition": cell.get("definition"),
                "confidence": cell.get("confidence"),
            }
        payload["pieces"][pid] = cells
    raw = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode()).hexdigest()


def _color_treatment_snapshot(piece: dict[str, Any]) -> dict[str, Any]:
    """Stable generation-relevant color_treatment (aligned with #125 field shapes).

    Includes mode / stops / direction / placement / angle — not volatile AI/export
    bookkeeping. Safe when ``color_treatment`` is absent (pre-#125 specs).
    """
    raw = piece.get("color_treatment")
    if not isinstance(raw, dict):
        return {}
    mode = str(raw.get("mode") or raw.get("type") or "").strip().lower()
    stops_raw = raw.get("stops") if raw.get("stops") is not None else raw.get("colors")
    stops: list[Any] = list(stops_raw) if isinstance(stops_raw, list) else []
    named = raw.get("named_colors")
    return {
        "mode": mode,
        "stops": stops,
        "named_colors": list(named) if isinstance(named, list) else [],
        "direction": str(raw.get("direction") or "").strip(),
        "placement": str(raw.get("placement") or "").strip(),
        "gradient_id": str(raw.get("gradient_id") or "").strip(),
        "angle": raw.get("angle") if isinstance(raw.get("angle"), (int, float)) else None,
        "designer_confirmed": bool(raw.get("designer_confirmed")),
        "notes": str(raw.get("notes") or "").strip(),
    }


def _visible_details_snapshot(piece: dict[str, Any]) -> dict[str, Any]:
    """Appearance-affecting visible_details — excludes provenance bookkeeping keys."""
    raw = piece.get("visible_details")
    if not isinstance(raw, dict):
        return {}
    out: dict[str, Any] = {}
    for key in sorted(raw.keys(), key=lambda x: str(x)):
        if str(key).endswith("_provenance"):
            continue
        val = raw.get(key)
        if val in (None, ""):
            continue
        out[str(key)] = val
    return out


def _piece_identity_snapshot(piece: dict[str, Any]) -> dict[str, Any]:
    """Garment identity / visual generation inputs — excludes finished/body measurements."""
    mats_raw = piece.get("materials")
    mats: dict[str, Any] = mats_raw if isinstance(mats_raw, dict) else {}
    shell_raw = mats.get("shell")
    shell: dict[str, Any] = shell_raw if isinstance(shell_raw, dict) else {}
    lining_raw = mats.get("lining")
    lining: dict[str, Any] = lining_raw if isinstance(lining_raw, dict) else {}
    closures_raw = piece.get("closures")
    closures: dict[str, Any] = closures_raw if isinstance(closures_raw, dict) else {}
    fit_raw = piece.get("fit")
    fit: dict[str, Any] = fit_raw if isinstance(fit_raw, dict) else {}
    steps = piece.get("construction_steps")
    step_digest: list[str] = []
    if isinstance(steps, list):
        for step in steps:
            if isinstance(step, dict):
                step_digest.append(str(step.get("instruction") or step.get("step") or "")[:200])
            elif step not in (None, ""):
                step_digest.append(str(step)[:200])
    pattern_raw = piece.get("fabric_pattern")
    if pattern_raw is None:
        pattern_raw = shell.get("pattern") or mats.get("pattern")
    return {
        "id": str(piece.get("id") or ""),
        "category": str(piece.get("category") or ""),
        "role": str(piece.get("role") or ""),
        "label": str(piece.get("label") or ""),
        "color_hint": str(piece.get("color_hint") or ""),
        "color_treatment": _color_treatment_snapshot(piece),
        "visible_details": _visible_details_snapshot(piece),
        "fabric_pattern": str(pattern_raw or ""),
        "closures_type": str(closures.get("type") or ""),
        "closures_notes": str(closures.get("notes") or ""),
        "fit_silhouette": str(fit.get("silhouette") or ""),
        "shell_name": str(shell.get("name") or ""),
        "shell_composition": str(shell.get("composition") or ""),
        "lining_name": str(lining.get("name") or ""),
        "construction_steps": step_digest,
    }


def garment_identity_fingerprint(
    spec: dict[str, Any],
    draft: TechpackDraft | None = None,
) -> str:
    """Hash of garment identity / authorized generation inputs excluding measurements.

    Category, closures, color, construction, piece structure, and Magic source
    identity — not finished POM / body values.
    """
    from app.services.techpack_structure import outfit_structure_fingerprint

    outfit_raw = spec.get("outfit")
    outfit: dict[str, Any] = outfit_raw if isinstance(outfit_raw, dict) else {}
    pieces_raw = outfit.get("pieces")
    pieces_list: list[Any] = pieces_raw if isinstance(pieces_raw, list) else []
    pieces = [p for p in pieces_list if isinstance(p, dict)]
    look_id = ""
    front_job_id = ""
    back_job_id = ""
    if draft is not None:
        look_id = str(draft.look_id or "")
        front_job_id = str(draft.front_job_id or "")
        back_job_id = str(draft.back_job_id or "")
    payload: dict[str, Any] = {
        "structure": outfit_structure_fingerprint(pieces),
        "look_id": look_id,
        "front_job_id": front_job_id,
        "back_job_id": back_job_id,
        "look_notes": str(spec.get("look_notes") or "").strip(),
        "look_design_identity": spec.get("look_design_identity")
        if isinstance(spec.get("look_design_identity"), dict)
        else {},
        "pieces": [
            _piece_identity_snapshot(p)
            for p in sorted(pieces, key=lambda x: str(x.get("id") or ""))
        ],
    }
    raw = json.dumps(payload, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode()).hexdigest()


def _uuid_or_none(value: Any) -> uuid.UUID | None:
    if value is None:
        return None
    if isinstance(value, uuid.UUID):
        return value
    text = str(value).strip()
    if not text:
        return None
    try:
        return uuid.UUID(text)
    except ValueError:
        return None


def capture_generation_boundary(draft: TechpackDraft, spec: dict[str, Any]) -> dict[str, Any]:
    """Snapshot revision / fingerprints / Magic sources / pack ownership at provider start."""
    updated = draft.updated_at
    ai_raw = spec.get("ai")
    ai: dict[str, Any] = ai_raw if isinstance(ai_raw, dict) else {}
    outfit_raw = spec.get("outfit")
    outfit: dict[str, Any] = outfit_raw if isinstance(outfit_raw, dict) else {}
    pieces_raw = outfit.get("pieces")
    pieces_list: list[Any] = pieces_raw if isinstance(pieces_raw, list) else []
    authorized_piece_ids = [
        str(p.get("id") or "")
        for p in pieces_list
        if isinstance(p, dict) and str(p.get("id") or "").strip()
    ]
    # Immutable Magic source IDs for paid-artifact provenance — never re-read live draft
    # after provider work (look/front/back may change mid-run).
    look_id = _uuid_or_none(draft.look_id)
    front_job_id = _uuid_or_none(draft.front_job_id)
    back_job_id = _uuid_or_none(draft.back_job_id)
    return {
        "draft_revision": int(draft.revision or 1),
        "draft_updated_at": updated.isoformat() if isinstance(updated, datetime) else None,
        "meas_fingerprint": _designer_owned_meas_fingerprint(spec),
        "identity_fingerprint": garment_identity_fingerprint(spec, draft),
        # Authorized outfit IDs at provider start — artifact retention uses this
        # snapshot when the live piece list drifts mid-run.
        "authorized_piece_ids": authorized_piece_ids,
        "look_id": str(look_id) if look_id else None,
        "front_job_id": str(front_job_id) if front_job_id else None,
        "back_job_id": str(back_job_id) if back_job_id else None,
        # Prior pack pointers — used to detect PDF-only / other-run ownership that
        # landed during generation. Must not treat a mere prior pack as "newer".
        "last_run_id": str(ai.get("last_run_id") or "").strip() or None,
        "export_id": str(ai.get("export_id") or "").strip() or None,
    }


def _authorized_source_ids(
    draft: TechpackDraft,
    generation_boundary: dict[str, Any] | None,
) -> tuple[uuid.UUID | None, uuid.UUID | None]:
    """Return (source_job_id, look_id) for paid artifact rows.

    Prefers the immutable generation-boundary snapshot so mid-run Magic source
    changes do not rewrite historical provenance. Falls back to the draft only
    for direct callers that omit a boundary (unit tests).
    """
    if generation_boundary is not None:
        look_id = _uuid_or_none(generation_boundary.get("look_id"))
        front_job_id = _uuid_or_none(generation_boundary.get("front_job_id"))
        back_job_id = _uuid_or_none(generation_boundary.get("back_job_id"))
        return front_job_id or back_job_id, look_id
    return draft.front_job_id or draft.back_job_id, draft.look_id


def capture_pdf_assembly_boundary(draft: TechpackDraft, spec: dict[str, Any]) -> dict[str, Any]:
    """Authoritative draft state used as the PDF render input (pre-bind CAS)."""
    updated = draft.updated_at
    ai_raw = spec.get("ai")
    ai: dict[str, Any] = ai_raw if isinstance(ai_raw, dict) else {}
    return {
        "draft_revision": int(draft.revision or 1),
        "draft_updated_at": updated.isoformat() if isinstance(updated, datetime) else None,
        "meas_fingerprint": _designer_owned_meas_fingerprint(spec),
        "identity_fingerprint": garment_identity_fingerprint(spec, draft),
        "dirty_since_generation": bool(ai.get("dirty_since_generation")),
        "last_run_id": str(ai.get("last_run_id") or "").strip() or None,
        "export_id": str(ai.get("export_id") or "").strip() or None,
    }


def _lock_draft_for_cas(db: Session, draft_id: uuid.UUID) -> TechpackDraft:
    """Row-lock draft and refresh identity-map state after concurrent commits."""
    db.expire_all()
    return db.execute(
        select(TechpackDraft)
        .where(TechpackDraft.id == draft_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one()


def _identity_changed_since_boundary(
    draft: TechpackDraft,
    live_spec: dict[str, Any],
    boundary: dict[str, Any],
) -> bool:
    expected = str(boundary.get("identity_fingerprint") or "")
    if not expected:
        return False
    return garment_identity_fingerprint(live_spec, draft) != expected


def _generation_boundary_stale(
    draft: TechpackDraft,
    live_spec: dict[str, Any],
    boundary: dict[str, Any],
) -> bool:
    if int(draft.revision or 1) != int(boundary.get("draft_revision") or 1):
        return True
    live_updated = draft.updated_at.isoformat() if isinstance(draft.updated_at, datetime) else None
    bound_updated = boundary.get("draft_updated_at")
    if live_updated and bound_updated and live_updated != bound_updated:
        return True
    expected_fp = str(boundary.get("meas_fingerprint") or "")
    return bool(expected_fp and _designer_owned_meas_fingerprint(live_spec) != expected_fp)


def _pdf_assembly_bind_stale(
    draft: TechpackDraft,
    live_spec: dict[str, Any],
    pdf_boundary: dict[str, Any],
) -> bool:
    """True when designer/spec changed after the PDF render snapshot.

    Ignores ``updated_at`` alone — ``export_pdf`` itself bumps it. Uses revision,
    measurement + identity fingerprints, and dirty flag.
    """
    if int(draft.revision or 1) != int(pdf_boundary.get("draft_revision") or 1):
        return True
    if _identity_changed_since_boundary(draft, live_spec, pdf_boundary):
        return True
    expected_meas = str(pdf_boundary.get("meas_fingerprint") or "")
    if expected_meas and _designer_owned_meas_fingerprint(live_spec) != expected_meas:
        return True
    ai_raw = live_spec.get("ai")
    ai: dict[str, Any] = ai_raw if isinstance(ai_raw, dict) else {}
    return bool(ai.get("dirty_since_generation")) and not bool(
        pdf_boundary.get("dirty_since_generation")
    )


def _pack_ownership_moved_since_boundary(
    live_spec: dict[str, Any], boundary: dict[str, Any]
) -> bool:
    """True when draft pack pointers changed after the generation boundary.

    Sequential Professional regenerations keep the prior pack until this run
    finishes — that is NOT a concurrent overwrite. Skip draft writes only when
    a different completed pack (e.g. PDF-only) claimed ownership mid-flight.
    """
    ai_raw = live_spec.get("ai")
    ai: dict[str, Any] = ai_raw if isinstance(ai_raw, dict) else {}
    live_last = str(ai.get("last_run_id") or "").strip()
    live_export = str(ai.get("export_id") or "").strip()
    if not live_last or not live_export:
        return False
    bound_last = str(boundary.get("last_run_id") or "").strip()
    bound_export = str(boundary.get("export_id") or "").strip()
    return (live_last, live_export) != (bound_last, bound_export)


def _live_owned_by_other_completed_pack(
    live_spec: dict[str, Any], run: TechpackAIRun
) -> bool:
    """True when draft already binds a completed pack for a different run.

    Used after this run has (or would have) claimed ownership — e.g. during PDF
    assembly — to detect a mid-flight PDF-only / other Professional takeover.
    """
    ai_raw = live_spec.get("ai")
    ai: dict[str, Any] = ai_raw if isinstance(ai_raw, dict) else {}
    last = str(ai.get("last_run_id") or "").strip()
    export = str(ai.get("export_id") or "").strip()
    return bool(last and export and last != str(run.id))


def resolve_persist_base_after_provider(
    db: Session,
    *,
    draft_id: uuid.UUID,
    run: TechpackAIRun,
    boundary: dict[str, Any],
    authorized_spec: dict[str, Any],
) -> tuple[TechpackDraft, dict[str, Any], bool, bool]:
    """Row-lock draft and choose persist base after paid provider work.

    Returns ``(draft, base_spec, concurrent_edits, skip_draft_spec_write)``.

    - Measurement-only mid-run edits → enrich from **live** spec (never stale snapshot).
    - Garment identity / Magic source / structure change → **skip** draft.spec write
      (do not bind obsolete artwork to the modified design).
    - Newer PDF pack ownership → skip draft.spec write.
    Never re-issues paid calls.
    """
    _ = run
    draft = _lock_draft_for_cas(db, draft_id)
    live_spec = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
    if _pack_ownership_moved_since_boundary(live_spec, boundary):
        # Newer PDF-only / Professional ownership claimed during generation — keep it.
        return draft, live_spec, True, True
    if _identity_changed_since_boundary(draft, live_spec, boundary):
        # Category / closure / color / structure / Magic source drifted — keep designer
        # data; retain artifacts/cost on the run without misbinding old artwork.
        return draft, live_spec, True, True
    concurrent = _generation_boundary_stale(draft, live_spec, boundary)
    if concurrent:
        return draft, live_spec, True, False
    return draft, ensure_v2(authorized_spec), False, False


def _propose_finished_measurements(piece: dict[str, Any], body: dict[str, Any], fit: str) -> dict[str, Any]:
    units = "cm"
    category = str(piece.get("category") or "other")
    # Start from the category POM skeleton, then overlay the entire existing dict so
    # designer-entered keys never touched by set_calc (outseam/thigh/waistband/…)
    # are not silently dropped during Professional / heuristic enrichment.
    finished = empty_finished_measurements(category, units)
    prev_raw = piece.get("finished_measurements")
    prev_all: dict[str, Any] = prev_raw if isinstance(prev_raw, dict) else {}
    for key, cell in prev_all.items():
        if isinstance(cell, dict):
            finished[key] = dict(cell)
    ease = {"slim": 2, "fitted": 3, "regular": 4, "relaxed": 6, "oversized": 10}.get(fit, 4)

    def body_val(key: str) -> float | None:
        cell = body.get(key) if isinstance(body.get(key), dict) else None
        if not cell:
            return None
        v = cell.get("value")
        return float(v) if isinstance(v, (int, float)) else None

    bust = body_val("bust")
    waist = body_val("waist")
    hip = body_val("hip")
    inseam = body_val("inseam")

    def set_calc(key: str, value: float | None, assumptions: list[str]) -> None:
        if key not in finished:
            return
        # Never overwrite or remove a nonempty measurement (designer or otherwise).
        # Proposals apply only to genuinely empty fields.
        if not _measurement_cell_empty(finished.get(key)):
            return
        if value is None:
            finished[key] = {
                **finished[key],
                "source": "unknown",
                "confidence": "unknown",
                "note": "Needs body measurement or designer input",
                "assumptions": assumptions,
            }
            return
        finished[key] = {
            **finished[key],
            "value": round(value, 1),
            "unit": units,
            "source": "calculated",
            "confidence": "medium",
            "review_status": "proposed",
            "assumptions": assumptions,
            "note": "First-pass proposal — review before manufacturing",
        }

    # Never invent garment dimensions from thin air. Only propose when designer body
    # measurements exist; otherwise leave empty / explicitly unknown.
    if category in ("shirt", "top", "jacket", "dress", "jumpsuit"):
        set_calc(
            "chest_bust",
            bust + ease if bust is not None else None,
            [f"body bust + {ease}cm ease ({fit})"] if bust is not None else ["Needs body bust or designer input"],
        )
        set_calc(
            "shoulder_width",
            (bust * 0.23) if bust is not None else None,
            ["≈23% of bust — estimate, not image-scaled"]
            if bust is not None
            else ["Needs body bust — not fabricated from image"],
        )
        set_calc(
            "garment_length",
            None,
            ["Garment length not measured from image — enter when known"],
        )
        set_calc(
            "sleeve_length",
            None,
            ["Sleeve length not fabricated — enter when known or confirm from visible style"],
        )
    if category in ("trousers", "shorts", "skirt", "dress", "jumpsuit"):
        set_calc(
            "waist",
            waist + ease if waist is not None else None,
            [f"body waist + {ease}cm ease ({fit})"] if waist is not None else ["Needs body waist or designer input"],
        )
        set_calc(
            "hip",
            hip + ease if hip is not None else None,
            [f"body hip + {ease}cm ease ({fit})"] if hip is not None else ["Needs body hip or designer input"],
        )
    if category in ("trousers", "shorts", "jumpsuit"):
        set_calc(
            "inseam",
            inseam if inseam is not None else None,
            ["From body inseam"] if inseam is not None else ["Inseam not fabricated — enter when known"],
        )
        set_calc("front_rise", None, ["Front rise unknown — enter when known"])
        set_calc("back_rise", None, ["Back rise unknown — enter when known"])
        set_calc("leg_opening", None, ["Leg opening unknown — enter when known"])
    if category == "skirt":
        set_calc("skirt_length", None, ["Skirt length unknown — enter when known"])
    return finished


def enrich_spec_heuristic(spec: dict[str, Any]) -> dict[str, Any]:
    out = ensure_v2(spec)
    fit = str((out.get("preferences") or {}).get("fit_preference") or "regular")
    body = out.get("body") if isinstance(out.get("body"), dict) else {}
    outfit = out.get("outfit") if isinstance(out.get("outfit"), dict) else {}
    pieces = outfit.get("pieces") if isinstance(outfit.get("pieces"), list) else []
    enriched = []
    for piece in pieces:
        if not isinstance(piece, dict):
            continue
        p = dict(piece)
        cat = str(p.get("category") or "other")
        p["finished_measurements"] = _propose_finished_measurements(p, body, fit)
        if not p.get("pattern_pieces"):
            p["pattern_pieces"] = pattern_inventory_for_category(cat)
        if not p.get("construction_steps"):
            p["construction_steps"] = default_construction_steps(cat)
        if not p.get("bom"):
            p["bom"] = default_bom(cat, color_hint=str(p.get("color_hint") or ""))
        mats = p.get("materials") if isinstance(p.get("materials"), dict) else {}
        shell = mats.get("shell") if isinstance(mats.get("shell"), dict) else {}
        if not shell.get("name") and p.get("color_hint"):
            shell = {**shell, "name": f"{p['color_hint']} fabric", "suggestion": "cotton", "source": "estimate"}
            mats["shell"] = shell
            p["materials"] = mats
        p["illustrations"] = {
            **(p.get("illustrations") if isinstance(p.get("illustrations"), dict) else {}),
            "flat_front": "schematic",
            "flat_back": "schematic",
            "cutting": "schematic",
            "label": "PATTERN DEVELOPMENT SCHEMATICS — NOT TO SCALE",
            "mode": "heuristic",
        }
        enriched.append(p)
    outfit["pieces"] = enriched
    outfit["piece_count"] = len(enriched)
    out["outfit"] = outfit
    out["workflow_stage"] = "generate"
    out["warnings"] = collect_measurement_warnings(out)
    prior = out.get("ai") if isinstance(out.get("ai"), dict) else {}
    # Heuristic regenerate must not keep claiming prior paid Professional sections.
    out["ai"] = {
        **prior,
        "last_mode": "heuristic",
        "paid_sections": [],
        "actual_cost_usd_cents": 0,
        "prior_professional_run_id": prior.get("last_run_id")
        if prior.get("last_mode") == "professional"
        else prior.get("prior_professional_run_id"),
    }
    return out


def _resolve_job_bytes(storage: LocalStorageBackend, job_id: uuid.UUID | None, db: Session) -> tuple[bytes, str] | None:
    if job_id is None:
        return None
    from app.models.ai_job import AIJob

    job = db.get(AIJob, job_id)
    if job is None or job.status != "completed":
        return None
    url = extract_result_image_url(job.result_data if isinstance(job.result_data, dict) else None)
    if not url:
        return None
    key = storage.key_from_public_url(url)
    if not key:
        return None
    path = storage.resolve_existing_file(key=key)
    if path is None or not path.is_file():
        return None
    data = path.read_bytes()
    mime = "image/png"
    if path.suffix.lower() in (".jpg", ".jpeg"):
        mime = "image/jpeg"
    elif path.suffix.lower() == ".webp":
        mime = "image/webp"
    return data, mime


def _artifact_read(row: TechpackAIArtifact) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "piece_id": row.piece_id,
        "kind": row.kind,
        "url_path": f"/techpacks/artifacts/{row.id}/image",
        "review_state": row.review_state,
        "model": row.model,
        "byte_size": row.byte_size,
    }


def _persist_professional_result(
    db: Session,
    *,
    user: User,
    draft: TechpackDraft,
    run: TechpackAIRun,
    pipeline: dict[str, Any],
    base_spec: dict[str, Any],
    generation_boundary: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    storage = LocalStorageBackend()
    spec = enrich_spec_heuristic(base_spec)
    outfit = spec.get("outfit") if isinstance(spec.get("outfit"), dict) else {}
    pieces = [p for p in (outfit.get("pieces") or []) if isinstance(p, dict)]
    by_id = {str(p.get("id")): p for p in pieces}
    artifact_rows: list[TechpackAIArtifact] = []
    artifact_reads: list[dict[str, Any]] = []
    # Historical provenance = authorized Magic source at provider start, not live draft.
    source_job_id, source_look_id = _authorized_source_ids(draft, generation_boundary)

    from app.services.techpack_structure import assert_pipeline_covers_required

    # Exact ID association only — never fall back to pieces[0].
    assert_pipeline_covers_required(pieces=pieces, pipeline=pipeline)

    for pr in pipeline.get("piece_results") or []:
        if not isinstance(pr, dict):
            continue
        pid = str(pr.get("piece_id") or "")
        piece = by_id.get(pid)
        if piece is None:
            raise ValidationAppError(
                f"Professional artifact piece_id “{pid}” does not match the authorized outfit. "
                "Refusing to attach illustrations to the wrong garment."
            )
        analysis = pr.get("analysis") if isinstance(pr.get("analysis"), dict) else {}
        # Prefer AI sew ops over heuristic/estimate defaults (designer-confirmed kept).
        prior_steps = (
            piece.get("construction_steps")
            if isinstance(piece.get("construction_steps"), list)
            else []
        )
        designer_locked_steps = any(
            isinstance(s, dict)
            and (
                bool(s.get("designer_confirmed"))
                or str(s.get("source") or "").lower() in {"designer", "user"}
            )
            for s in prior_steps
        )
        estimate_only = (not prior_steps) or all(
            isinstance(s, dict)
            and str(s.get("source") or "").lower() in {"estimate", "heuristic", ""}
            for s in prior_steps
        )
        ops = analysis.get("construction_operations")
        if (
            isinstance(ops, list)
            and ops
            and not designer_locked_steps
            and estimate_only
        ):
            built: list[dict[str, Any]] = []
            for i, row in enumerate(ops):
                if not isinstance(row, dict):
                    continue
                op = str(row.get("operation") or row.get("instruction") or "").strip()
                if not op:
                    continue
                built.append(
                    {
                        "step": int(row.get("step") or (i + 1)),
                        "operation": op[:200],
                        "instruction": op[:400],
                        "stitch_type": str(row.get("stitch_type") or "301 lockstitch")[:80],
                        "spi": str(row.get("spi") or "3.5–4 /cm")[:40],
                        "seam_allowance_cm": row.get("seam_allowance_cm", 1.0),
                        "notes": str(row.get("notes") or "")[:400],
                        "source": "ai",
                        "provenance": "ai_inferred",
                    }
                )
            if built:
                piece["construction_steps"] = built
        elif (
            analysis.get("construction_notes")
            and not designer_locked_steps
            and estimate_only
        ):
            piece["construction_steps"] = [
                {
                    "step": i + 1,
                    "operation": str(n)[:200],
                    "instruction": str(n)[:400],
                    "stitch_type": "301 lockstitch (confirm)",
                    "spi": "3.5–4 /cm",
                    "seam_allowance_cm": 1.0,
                    "notes": "From AI construction notes — confirm stitch class.",
                    "source": "ai",
                    "provenance": "ai_inferred",
                }
                for i, n in enumerate(analysis.get("construction_notes") or [])
                if str(n).strip()
            ]
        if analysis.get("pattern_pieces_suggested"):
            piece["pattern_pieces"] = [
                {
                    "id": str(x.get("id") or f"P{i}"),
                    "name": str(x.get("name") or "Piece"),
                    "cut_qty": x.get("cut_qty") or 1,
                    "fabric": "shell",
                    "grainline": "straight",
                    "fold": "none",
                    "seam_allowance_cm": 1.0,
                    "source": "ai",
                    "notes": str(x.get("notes") or "")
                    + " — illustrative inventory, not a verified cutting pattern",
                    "provenance": "ai_inferred",
                    "review_state": "proposed_unverified",
                }
                for i, x in enumerate(analysis["pattern_pieces_suggested"])
                if isinstance(x, dict)
            ]

        # Fill tailor fields the model may omit, then densify POMs + fabric.
        from app.services.techpack_tailor_ready import enrich_tailor_analysis_fields

        enrich_tailor_analysis_fields(analysis, piece)
        _apply_ai_pom_estimates(piece, analysis)
        _apply_ai_fabric_estimate(piece, analysis)
        back_proposal = str(analysis.get("back_construction_proposal") or "").strip()
        if back_proposal:
            notes_prior = str(piece.get("construction_notes_text") or "").strip()
            if not notes_prior:
                piece["construction_notes_text"] = f"Proposed back: {back_proposal[:400]}"

        illust = piece.get("illustrations") if isinstance(piece.get("illustrations"), dict) else {}
        art_meta: dict[str, Any] = {}
        for art in pr.get("artifacts") or []:
            if not isinstance(art, dict) or not art.get("bytes"):
                continue
            art_id = uuid.uuid4()
            kind = str(art.get("kind") or "illustration")
            key = f"{user.id.hex}/{draft.id.hex}/ai/{run.id.hex}/{art_id.hex}_{kind}.png"
            raw = art["bytes"]
            storage.save_private_techpack_file(
                key=key,
                data=io.BytesIO(raw),
                content_type=str(art.get("mime") or "image/png"),
            )
            row = TechpackAIArtifact(
                id=art_id,
                run_id=run.id,
                draft_id=draft.id,
                user_id=user.id,
                piece_id=pid,
                kind=kind,
                storage_key=key,
                mime_type=str(art.get("mime") or "image/png"),
                byte_size=len(raw),
                model=art.get("model"),
                source_job_id=source_job_id,
                look_id=source_look_id,
                review_state="proposed" if kind != "flat_back_proposed" else "proposed_unverified",
                metadata_={
                    "analysis_schema": analysis.get("schema_version"),
                    "neckline": analysis.get("neckline"),
                    "sleeves": analysis.get("sleeves"),
                    "fabric_pattern": analysis.get("fabric_pattern"),
                },
            )
            db.add(row)
            artifact_rows.append(row)
            artifact_reads.append(_artifact_read(row))
            art_meta[kind] = {
                "artifact_id": str(art_id),
                "storage_key": key,
                "url_path": f"/techpacks/artifacts/{art_id}/image",
                "review_state": row.review_state,
            }
        illust.update(
            {
                "mode": "professional",
                "label": "AI TECHNICAL ILLUSTRATIONS — REVIEW REQUIRED · PATTERN SCHEMATICS NOT TO SCALE",
                "analysis": {
                    k: analysis.get(k)
                    for k in (
                        "schema_version",
                        "category",
                        "silhouette",
                        "length",
                        "neckline",
                        "sleeves",
                        "fit",
                        "closure_visible",
                        "fabric_pattern",
                        "stripe_direction",
                        "colors",
                        "panels_seams",
                        "distinctive_features",
                        "construction_operations",
                        "finished_pom_estimates",
                        "fabric_estimate",
                        "back_construction_proposal",
                        "confidence",
                        "assumptions",
                    )
                },
                "artifacts": art_meta,
                "flat_front": art_meta.get("flat_front", {}).get("artifact_id") or "schematic",
                "flat_back": (
                    art_meta.get("flat_back") or art_meta.get("flat_back_proposed") or {}
                ).get("artifact_id")
                or "schematic",
                "status_banner": "DRAFT / UNVERIFIED",
            }
        )
        piece["illustrations"] = illust
        from app.services.techpack_autofill import apply_visible_analysis_to_piece

        piece = apply_visible_analysis_to_piece(piece, analysis, only_empty=True)
        by_id[pid] = piece

    outfit["pieces"] = list(by_id.values())
    outfit["piece_count"] = len(outfit["pieces"])
    spec["outfit"] = outfit
    usage = pipeline.get("usage") if isinstance(pipeline.get("usage"), dict) else {}
    spec["ai"] = {
        **(spec.get("ai") if isinstance(spec.get("ai"), dict) else {}),
        "last_mode": "professional",
        "last_run_id": str(run.id),
        "paid_sections": ["vision_analysis", "technical_flats", "pattern_sheet"],
        "analysis_summary": pipeline.get("analysis_summary"),
        "estimated_cost_usd_cents": usage.get("estimated_cost_usd_cents"),
        "actual_cost_usd_cents": usage.get("cost_usd_cents"),
        "vision_model": usage.get("vision_model"),
        "image_model": usage.get("image_model"),
        "autofill_applied": True,
        "autofill_paid_call": False,
    }
    from app.services.techpack_autofill import snapshot_garment_analysis
    from app.services.techpack_compatibility import (
        collect_compatibility_warnings,
        filter_construction_steps,
        filter_pattern_inventory,
        is_sleeveless_analysis,
    )

    # Post-process construction / inventory against vision analysis.
    piece_analyses: dict[str, dict[str, Any]] = {}
    for piece in outfit.get("pieces") or []:
        if not isinstance(piece, dict):
            continue
        illust = piece.get("illustrations") if isinstance(piece.get("illustrations"), dict) else {}
        analysis = illust.get("analysis") if isinstance(illust.get("analysis"), dict) else {}
        if analysis:
            piece_analyses[str(piece.get("id") or "")] = analysis
        if piece.get("construction_steps"):
            piece["construction_steps"] = filter_construction_steps(
                list(piece.get("construction_steps") or []),
                analysis=analysis,
            )
        if piece.get("pattern_pieces"):
            piece["pattern_pieces"] = filter_pattern_inventory(
                [p for p in (piece.get("pattern_pieces") or []) if isinstance(p, dict)],
                analysis=analysis,
            )
        elif is_sleeveless_analysis(analysis):
            from app.services.techpack_flats import pattern_inventory_for_category

            piece["pattern_pieces"] = filter_pattern_inventory(
                pattern_inventory_for_category(str(piece.get("category") or "other")),
                analysis=analysis,
                ai_suggested=analysis.get("pattern_pieces_suggested")
                if isinstance(analysis.get("pattern_pieces_suggested"), list)
                else None,
            )

    look_identity = (
        spec.get("look_design_identity")
        if isinstance(spec.get("look_design_identity"), dict)
        else None
    )
    spec["garment_analysis"] = snapshot_garment_analysis(
        pieces=list(outfit.get("pieces") or []),
        piece_analyses=piece_analyses,
        look_summary=str(spec.get("look_notes") or ""),
        design_identity=look_identity,
        run_id=str(run.id),
    )
    spec["warnings"] = collect_measurement_warnings(spec) + collect_compatibility_warnings(spec)
    return spec, artifact_reads


def _set_run_progress(
    db: Session,
    run: TechpackAIRun,
    progress: dict[str, Any],
    *,
    cost_usd_cents: int | None = None,
    provider_in_flight: dict[str, Any] | None = None,
    clear_in_flight: bool = False,
) -> None:
    """Persist named pipeline phase + known spend for FE polling (commit so other sessions see it)."""
    req = dict(run.request) if isinstance(run.request, dict) else {}
    req["progress"] = progress
    if cost_usd_cents is not None:
        run.cost_usd_cents = max(int(run.cost_usd_cents or 0), int(cost_usd_cents))
        req["usage"] = {
            **(req.get("usage") if isinstance(req.get("usage"), dict) else {}),
            "cost_usd_cents": run.cost_usd_cents,
        }
    if clear_in_flight:
        req.pop("provider_in_flight", None)
    elif provider_in_flight is not None:
        req["provider_in_flight"] = provider_in_flight
    run.request = req
    db.add(run)
    db.commit()
    db.refresh(run)


def _run_status_payload(
    db: Session,
    run: TechpackAIRun,
    *,
    current_for_draft: bool | None = None,
) -> dict[str, Any]:
    arts = list(
        db.scalars(select(TechpackAIArtifact).where(TechpackAIArtifact.run_id == run.id)).all()
    )
    req = run.request if isinstance(run.request, dict) else {}
    result = run.result if isinstance(run.result, dict) else {}
    export_id = result.get("export_id")
    historical_pdf_ready = bool(result.get("pdf_ready")) and bool(export_id)
    # Historical PDF existence ≠ current Download for this draft.
    if current_for_draft is False:
        pdf_ready = False
    else:
        pdf_ready = historical_pdf_ready
    # Budget-recorded cents (internal reservation / fallback accounting) — not verified wallet billing.
    budget_cents = result.get("budget_recorded_usd_cents")
    if budget_cents is None:
        budget_cents = int(run.cost_usd_cents or 0)
    download_path = f"/api/v1/techpacks/exports/{export_id}/pdf" if export_id else None
    # Ready for the user only when Professional PDF is bound to this exact run.
    progress = req.get("progress") or result.get("progress")
    if run.status == "completed" and not historical_pdf_ready:
        # Never claim Ready without a verified Professional PDF for this run.
        if isinstance(progress, dict) and progress.get("phase") == "ready":
            progress = {
                **progress,
                "phase": "assembling",
                "message": "Preparing your PDF…",
            }
    if current_for_draft is False and isinstance(progress, dict) and progress.get("phase") == "ready":
        progress = {
            **progress,
            "phase": "outdated",
            "message": "Previous AI Technical Pack is outdated for this design.",
        }
    return {
        "run_id": str(run.id),
        "id": str(run.id),
        "draft_id": str(run.draft_id),
        "status": run.status,
        "status_url": f"/api/v1/techpacks/ai/runs/{run.id}",
        "cost_usd_cents": int(run.cost_usd_cents or 0),
        "actual_cost_usd_cents": int(run.cost_usd_cents or 0),
        "budget_recorded_usd_cents": int(budget_cents or 0),
        "estimated_cost_usd_cents": result.get("estimated_cost_usd_cents")
        or (req.get("estimate_cents") if isinstance(req, dict) else None),
        "mode": run.stage,
        "stage": run.stage,
        "progress": progress,
        "result": result,
        "error_message": run.error_message,
        "artifacts": [_artifact_read(a) for a in arts],
        "analysis_summary": result.get("analysis_summary"),
        "failed_sections": result.get("failed_sections") or [],
        "export_id": str(export_id) if export_id else None,
        "download_path": download_path,
        "pdf_ready": pdf_ready,
        "historical_pdf_ready": historical_pdf_ready,
        "current_for_draft": True if current_for_draft is None else bool(current_for_draft),
        "pdf_filename": result.get("pdf_filename"),
        "safe_retry": run.status not in ("running", "queued", "reconciliation_required")
        and not (run.status == "failed" and int(run.cost_usd_cents or 0) > 0),
    }


def ensure_professional_pdf_for_run(
    db: Session, user: User, run: TechpackAIRun
) -> TechpackAIRun:
    """Idempotently assemble/bind Professional PDF for a completed illustration run (zero OpenAI)."""
    from app.services import techpack_service
    from app.services.techpack_structure import (
        list_outfit_pieces,
        run_matches_draft_structure,
    )

    if run.stage != "professional":
        return run
    draft = _owned_draft(db, user, run.draft_id)
    spec = draft.spec if isinstance(draft.spec, dict) else {}
    pieces = list_outfit_pieces(spec)
    req = dict(run.request) if isinstance(run.request, dict) else {}
    structure_ok = run_matches_draft_structure(req, pieces)
    result = dict(run.result) if isinstance(run.result, dict) else {}
    # Fail-closed concurrent reconciliation: never auto-rebind orphaned artwork/PDF.
    if result.get("skipped_stale_spec_write") or result.get("skipped_stale_pdf_bind"):
        return run
    if result.get("skipped_identity_drift"):
        return run
    export_id_raw = result.get("export_id")
    if export_id_raw and result.get("pdf_ready"):
        # Verify file still readable; otherwise reassemble.
        try:
            techpack_service.resolve_export_pdf_path(db, user, uuid.UUID(str(export_id_raw)))
            ai = dict(spec.get("ai") if isinstance(spec.get("ai"), dict) else {})
            # Never clear dirty_since_generation / rebind Download when structure drifted.
            if not structure_ok or ai.get("dirty_since_generation"):
                return run
            current_export = str(ai.get("export_id") or "").strip()
            # A newer PDF-only update (or other current binding) must not be replaced by
            # recovering this run's historical export.
            if current_export and current_export != str(export_id_raw):
                return run
            if not current_export:
                ai["export_id"] = str(export_id_raw)
                ai["last_run_id"] = str(run.id)
                ai["last_mode"] = "professional"
                spec["ai"] = ai
                draft.spec = spec
                from sqlalchemy.orm.attributes import flag_modified

                flag_modified(draft, "spec")
                db.add(draft)
                db.commit()
            return run
        except Exception:  # noqa: BLE001
            pass

    if not structure_ok:
        # Historical PDF may exist on the run, but must not become current Download.
        return run

    ai_pre = dict(spec.get("ai") if isinstance(spec.get("ai"), dict) else {})
    # Never rebuild/rebind over a dirty draft or a newer current PDF-only export.
    if ai_pre.get("dirty_since_generation"):
        return run
    current_export = str(ai_pre.get("export_id") or "").strip()
    if current_export and export_id_raw and current_export != str(export_id_raw):
        return run

    arts = list(
        db.scalars(select(TechpackAIArtifact).where(TechpackAIArtifact.run_id == run.id)).all()
    )
    if not arts and run.status != "completed":
        return run

    exported = techpack_service.export_pdf(
        db,
        user,
        run.draft_id,
        ai_run_id=run.id,
        require_professional=True,
    )
    draft = _owned_draft(db, user, run.draft_id)
    spec = draft.spec if isinstance(draft.spec, dict) else {}
    ai = dict(spec.get("ai") if isinstance(spec.get("ai"), dict) else {})
    # Only clear dirty when this run still matches the live outfit structure.
    if run_matches_draft_structure(
        dict(run.request) if isinstance(run.request, dict) else {},
        list_outfit_pieces(spec),
    ):
        # Do not clobber a newer current export that appeared during assembly.
        live_current = str(ai.get("export_id") or "").strip()
        if live_current and live_current != str(exported.id) and not ai.get("dirty_since_generation"):
            return run
        ai["export_id"] = str(exported.id)
        ai["dirty_since_generation"] = False
        ai["last_run_id"] = str(run.id)
        ai["last_mode"] = "professional"
        spec["ai"] = ai
        draft.spec = spec
        from sqlalchemy.orm.attributes import flag_modified

        flag_modified(draft, "spec")
        db.add(draft)

    ready_progress = {
        "phase": "ready",
        "message": "Your AI Technical Pack is ready",
    }
    req = dict(run.request) if isinstance(run.request, dict) else {}
    req["progress"] = ready_progress
    run.request = req
    result.update(
        {
            "export_id": str(exported.id),
            "pdf_ready": True,
            "pdf_filename": exported.filename,
            "download_path": f"/api/v1/techpacks/exports/{exported.id}/pdf",
            "draft_revision": int(draft.revision or 1),
            "budget_recorded_usd_cents": int(run.cost_usd_cents or 0),
            "progress": ready_progress,
        }
    )
    run.result = result
    if run.status not in ("failed", "reconciliation_required", "queued", "running"):
        run.status = "completed"
    db.add(run)
    db.commit()
    db.refresh(run)
    return run


def enqueue_generate_one_tap_professional(
    db: Session,
    user: User,
    draft_id: uuid.UUID,
    *,
    idempotency_key: str,
    propose_back: bool = True,
    sections: list[str] | None = None,
    body_profile_id: uuid.UUID | None = None,
    force_new: bool = False,
) -> dict[str, Any]:
    """Authorize one bounded Professional run and enqueue durable work (HTTP returns promptly)."""
    challenge = create_confirm_challenge(
        db, user, draft_id, stage="generate", mode="professional"
    )
    if not challenge.get("ai_enabled"):
        raise ForbiddenError(
            challenge.get("message")
            or "AI Professional is not available for this account"
        )
    draft = _owned_draft(db, user, draft_id)
    if not idempotency_key or len(idempotency_key) < 8:
        raise ValidationAppError("idempotency_key required")

    from app.services.body_measurement_profile_service import (
        apply_profile_to_spec,
        get_default,
        get_owned,
    )
    from app.services.techpack_service import reconcile_professional_export_validity
    from app.services.techpack_structure import (
        list_outfit_pieces,
        plan_professional_image_kinds,
        prepare_professional_outfit,
        professional_pack_is_current_for_draft,
        scoped_idempotency_key,
    )

    # Apply named body profile (or owner default) before structure/spend gates so
    # finished POM proposals have designer body numbers to grade from.
    profile = None
    if body_profile_id is not None:
        profile = get_owned(db, user, body_profile_id)
    else:
        # Prefer an already-linked profile on the draft; else owner default.
        ai_meta = (
            (draft.spec or {}).get("ai")
            if isinstance(draft.spec, dict)
            else {}
        )
        linked = None
        if isinstance(ai_meta, dict) and ai_meta.get("body_profile_id"):
            try:
                linked = uuid.UUID(str(ai_meta["body_profile_id"]))
            except (TypeError, ValueError):
                linked = None
        if linked is not None:
            try:
                profile = get_owned(db, user, linked)
            except NotFoundError:
                profile = None
        if profile is None:
            profile = get_default(db, user)
    if profile is not None:
        next_spec = apply_profile_to_spec(
            draft.spec if isinstance(draft.spec, dict) else {}, profile
        )
        draft.spec = next_spec
        draft.updated_at = datetime.now(UTC)
        db.add(draft)
        db.commit()
        db.refresh(draft)

    # Resolve/validate outfit BEFORE spend gates or queue insert.
    # When text heuristics are inconclusive, spend a vision call to name garments
    # from the Magic look (full AI — body measurements are the only required input).
    # Also reconcile outdated historical Download so reuse cannot clear a stale pack.
    reconcile_professional_export_validity(db, draft)
    draft = _owned_draft(db, user, draft_id)
    spec = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
    structure_vision_meta: dict[str, Any] = {"resolved": False}
    try:
        spec, structure_vision_meta = resolve_outfit_structure_with_ai(
            db, draft, spec, persist=True
        )
        draft = _owned_draft(db, user, draft_id)
        spec = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
    except ValidationAppError:
        raise
    spec, pieces, structure_meta = prepare_professional_outfit(
        db, draft, spec, persist_repair=True
    )
    draft = _owned_draft(db, user, draft_id)
    reconcile_professional_export_validity(db, draft)
    draft = _owned_draft(db, user, draft_id)

    def _export_meta_for_run(run: TechpackAIRun) -> dict | None:
        result = run.result if isinstance(run.result, dict) else {}
        eid = result.get("export_id")
        if not eid:
            return None
        try:
            from app.models.techpack_draft import TechpackExport

            row = db.get(TechpackExport, uuid.UUID(str(eid)))
        except (TypeError, ValueError):
            return None
        if row is not None and isinstance(row.metadata_, dict):
            return row.metadata_
        return None

    def _run_is_current(run: TechpackAIRun, live_pieces: list, live_spec: dict) -> bool:
        # Structure (+ export metadata) is the currency gate for completed reuse.
        # Input fingerprints are enforced on queued runs before paid provider calls.
        return professional_pack_is_current_for_draft(
            pieces=live_pieces,
            run_request=run.request if isinstance(run.request, dict) else {},
            export_metadata=_export_meta_for_run(run),
            spec=live_spec,
            draft=draft,
            require_input_match=False,
        )

    existing = db.scalars(
        select(TechpackAIRun).where(
            TechpackAIRun.user_id == user.id,
            TechpackAIRun.idempotency_key == idempotency_key,
        )
    ).first()
    if existing is not None:
        live_spec = draft.spec if isinstance(draft.spec, dict) else {}
        live_pieces = list_outfit_pieces(live_spec)
        # In-flight / paid-failure / reconciliation: preserve safe replay semantics.
        if existing.status in ("queued", "running"):
            payload = _run_status_payload(db, existing)
            payload["idempotent_replay"] = True
            payload["message"] = (
                "Generation already in progress for this request. Wait or reopen the draft."
            )
            return payload
        if existing.status == "reconciliation_required":
            payload = _run_status_payload(db, existing)
            payload["idempotent_replay"] = True
            payload["safe_retry"] = False
            payload["message"] = (
                "Previous attempt needs reconciliation — usable artifacts are preserved; "
                "do not start a new paid run until recovery is confirmed."
            )
            return payload
        if existing.status == "failed" and int(existing.cost_usd_cents or 0) > 0:
            payload = _run_status_payload(db, existing)
            payload["idempotent_replay"] = True
            payload["safe_retry"] = False
            payload["message"] = (
                "Previous attempt recorded usage. Start a new confirmed generation to continue."
            )
            return payload
        if existing.status == "completed" and _run_is_current(existing, live_pieces, live_spec):
            existing = ensure_professional_pdf_for_run(db, user, existing)
            payload = _run_status_payload(db, existing, current_for_draft=True)
            payload["idempotent_replay"] = True
            if payload.get("pdf_ready"):
                payload["reused_completed"] = True
                payload["message"] = "Using your existing AI Technical Pack for this design."
            return payload
        if existing.status == "completed":
            # Historical key collision for a different garment structure / intent.
            # Do not return the stale PDF as a successful replay. Scope a new key
            # so a fresh authorized run can proceed without DB surgery (no auto-pay
            # beyond this explicit Generate click).
            scoped = scoped_idempotency_key(idempotency_key, live_pieces)
            if scoped != idempotency_key:
                scoped_existing = db.scalars(
                    select(TechpackAIRun).where(
                        TechpackAIRun.user_id == user.id,
                        TechpackAIRun.idempotency_key == scoped,
                    )
                ).first()
                if scoped_existing is not None:
                    if scoped_existing.status in ("queued", "running"):
                        payload = _run_status_payload(db, scoped_existing)
                        payload["idempotent_replay"] = True
                        payload["message"] = (
                            "Generation already in progress for this request. "
                            "Wait or reopen the draft."
                        )
                        return payload
                    if (
                        scoped_existing.status == "completed"
                        and _run_is_current(scoped_existing, live_pieces, live_spec)
                    ):
                        scoped_existing = ensure_professional_pdf_for_run(
                            db, user, scoped_existing
                        )
                        payload = _run_status_payload(
                            db, scoped_existing, current_for_draft=True
                        )
                        payload["idempotent_replay"] = True
                        if payload.get("pdf_ready"):
                            payload["reused_completed"] = True
                            payload["message"] = (
                                "Using your existing AI Technical Pack for this design."
                            )
                        return payload
                    if (
                        scoped_existing.status == "failed"
                        and int(scoped_existing.cost_usd_cents or 0) > 0
                    ):
                        payload = _run_status_payload(db, scoped_existing)
                        payload["idempotent_replay"] = True
                        payload["safe_retry"] = False
                        payload["message"] = (
                            "Previous attempt recorded usage. "
                            "Start a new confirmed generation to continue."
                        )
                        return payload
                idempotency_key = scoped
            else:
                # Cannot scope further — refuse silent stale replay.
                payload = _run_status_payload(
                    db, existing, current_for_draft=False
                )
                payload["idempotent_replay"] = False
                payload["idempotency_collision"] = True
                payload["historical_run_id"] = str(existing.id)
                payload["pdf_ready"] = False
                payload["safe_retry"] = True
                payload["message"] = (
                    "A previous Professional pack for this draft is outdated. "
                    "Generate again to authorize a new run for the current design."
                )
                # Surface as non-completed so FE does not reopen Download overlay.
                payload["status"] = "outdated"
                return payload
        else:
            # Failed $0 / other terminal — allow retry under same key only when no row blocks.
            payload = _run_status_payload(db, existing)
            payload["idempotent_replay"] = True
            return payload

    inflight = db.scalars(
        select(TechpackAIRun)
        .where(
            TechpackAIRun.user_id == user.id,
            TechpackAIRun.draft_id == draft.id,
            TechpackAIRun.stage == "professional",
            TechpackAIRun.status.in_(("queued", "running")),
        )
        .order_by(TechpackAIRun.created_at.desc())
    ).first()
    if inflight is not None:
        payload = _run_status_payload(db, inflight)
        payload["idempotent_replay"] = True
        payload["message"] = "A Professional generation is already in progress for this draft."
        return payload

    # Reuse a completed Professional run + PDF for this draft (no second paid job)
    # only with positive evidence the run is current for the live outfit.
    # force_new (testing / compare) skips reuse and queues a fresh paid run.
    spec_now = draft.spec if isinstance(draft.spec, dict) else {}
    ai_now = spec_now.get("ai") if isinstance(spec_now.get("ai"), dict) else {}
    dirty = bool(ai_now.get("dirty_since_generation"))
    if not dirty and not force_new:
        completed = db.scalars(
            select(TechpackAIRun)
            .where(
                TechpackAIRun.user_id == user.id,
                TechpackAIRun.draft_id == draft.id,
                TechpackAIRun.stage == "professional",
                TechpackAIRun.status == "completed",
            )
            .order_by(TechpackAIRun.created_at.desc())
        ).first()
        if completed is not None:
            live_pieces = list_outfit_pieces(spec_now)
            if _run_is_current(completed, live_pieces, spec_now):
                completed = ensure_professional_pdf_for_run(db, user, completed)
                payload = _run_status_payload(db, completed, current_for_draft=True)
                if payload.get("pdf_ready"):
                    result = completed.result if isinstance(completed.result, dict) else {}
                    same_rev = int(result.get("draft_revision") or 0) == int(draft.revision or 1)
                    if same_rev or not result.get("draft_revision"):
                        payload["idempotent_replay"] = True
                        payload["reused_completed"] = True
                        payload["message"] = "Using your existing AI Technical Pack for this design."
                        return payload

    effective_propose = bool(propose_back) if draft.back_job_id is None else False
    max_images = int(get_settings().techpack_ai_max_images_per_run or 6)
    image_plan = plan_professional_image_kinds(
        pieces,
        propose_back=effective_propose,
        has_back_image=draft.back_job_id is not None,
        max_images=max_images,
    )
    _lo, hi = estimate_professional_cents(
        piece_count=len(pieces),
        propose_back=effective_propose,
        has_back_image=draft.back_job_id is not None,
    )
    _assert_professional_allowed(db, user, estimate_cents=hi)
    from app.services import ai_stars

    # Affordability gate only — Stars debit after Professional AI succeeds.
    ai_stars.assert_can_spend(db, user, "pdf")
    run_id = uuid.uuid4()
    from app.services.stars_wallet_accounting import stamp_reservation_identity

    res_key = f"stars_res:pdf:{user.id}:{run_id}"
    ai_stars.reserve_stars_for_feature(
        db,
        user,
        "pdf",
        idempotency_key=res_key,
        logical_operation_id=str(run_id),
    )

    run = TechpackAIRun(
        id=run_id,
        draft_id=draft.id,
        user_id=user.id,
        stage="professional",
        status="queued",
        confirm_token=str(challenge["confirm_token"]),
        idempotency_key=idempotency_key,
        request=stamp_reservation_identity(
            {
                "mode": "professional",
                "sections": sections or ["all"],
                "propose_back": effective_propose,
                "authorization": "user_click_one_tap",
                "force_new": bool(force_new),
                "estimate_cents": hi,
                "max_images": max_images,
                "image_plan": image_plan,
                "structure_fingerprint": structure_meta["structure_fingerprint"],
                "input_fingerprint": structure_meta["input_fingerprint"],
                "input_fingerprint_version": structure_meta["input_fingerprint_version"],
                "piece_ids": structure_meta["piece_ids"],
                "piece_count": structure_meta["piece_count"],
                "draft_revision": structure_meta["draft_revision"],
                "structure_vision": structure_vision_meta,
                # Immutable Magic-source snapshot for later PDF-only compatibility checks.
                "front_job_id": str(draft.front_job_id) if draft.front_job_id else None,
                "back_job_id": str(draft.back_job_id) if draft.back_job_id else None,
                "progress": {
                    "phase": "preparing",
                    "message": "Preparing your design",
                    "pieces_done": 0,
                    "pieces_total": len(pieces),
                },
            },
            res_key=res_key,
            durable_id=str(run_id),
        ),
    )
    vision_cents = int(
        ((structure_vision_meta.get("usage") or {}) if isinstance(structure_vision_meta, dict) else {}).get(
            "cost_usd_cents"
        )
        or 0
    )
    if vision_cents > 0:
        run.cost_usd_cents = vision_cents
    db.add(run)
    db.commit()
    db.refresh(run)
    payload = _run_status_payload(db, run)
    payload["idempotent_replay"] = False
    payload["accepted"] = True
    return payload


def run_generate_one_tap_professional(
    db: Session,
    user: User,
    draft_id: uuid.UUID,
    *,
    idempotency_key: str,
    propose_back: bool = True,
    sections: list[str] | None = None,
) -> dict[str, Any]:
    """Enqueue durable Professional work — does not wait on the paid provider pipeline."""
    return enqueue_generate_one_tap_professional(
        db,
        user,
        draft_id,
        idempotency_key=idempotency_key,
        propose_back=propose_back,
        sections=sections,
    )


def debit_pdf_stars_on_success(db: Session, run_id: uuid.UUID) -> None:
    """Charge PDF Stars once a Professional run completes. Failures never debit."""
    run = db.get(TechpackAIRun, run_id)
    if run is None or run.status != "completed":
        return
    req = dict(run.request) if isinstance(run.request, dict) else {}
    if req.get("stars_debited") is True:
        return
    user = db.get(User, run.user_id)
    if user is None:
        return
    from app.services import ai_stars

    from app.services.stars_wallet_accounting import (
        is_p4_reservation_stamped,
        reservation_key_from_payload,
    )
    from app.services import stars_wallet_accounting as ledger

    res_key = reservation_key_from_payload(req) or f"stars_res:pdf:{user.id}:{run.id}"
    try:
        res_row = ledger.find_reservation_by_idempotency(db, res_key)
        if res_row is not None and res_row.status == "held":
            ai_stars.capture_stars_reservation(db, user, idempotency_key=res_key)
        elif res_row is not None and res_row.status == "captured":
            pass
        elif res_row is not None or is_p4_reservation_stamped(req):
            raise ForbiddenError("Stars reservation is not held for PDF capture")
        else:
            # Genuinely pre-P4 PDF run.
            ai_stars.debit_stars(
                db,
                user,
                "pdf",
                idempotency_key=f"debit:pdf:run:{run.id}",
            )
    except ForbiddenError as settle_exc:
        # Fail closed — do not mark completed PDF as settled without charge.
        req["stars_settle_failed"] = True
        run.request = req
        run.status = "failed"
        run.error_message = "Stars settlement failed; PDF was not published."
        db.add(run)
        ai_stars.release_stars_reservation(
            db,
            user,
            idempotency_key=res_key,
            reason="capture_failed",
        )
        db.commit()
        raise settle_exc
    req["stars_debited"] = True
    run.request = req
    db.add(run)
    db.commit()


def _fail_run_preserve_cost(
    db: Session,
    run_id: uuid.UUID,
    *,
    error: str,
    provider_called: bool,
    force_zero_if_no_usage: bool = False,
) -> None:
    run_row = db.get(TechpackAIRun, run_id)
    if run_row is None:
        return
    req = dict(run_row.request) if isinstance(run_row.request, dict) else {}
    known = int(run_row.cost_usd_cents or 0)
    usage = req.get("usage") if isinstance(req.get("usage"), dict) else {}
    known = max(known, int(usage.get("cost_usd_cents") or 0))
    if force_zero_if_no_usage and known == 0:
        run_row.cost_usd_cents = 0
    else:
        run_row.cost_usd_cents = known
    run_row.status = "failed"
    run_row.error_message = error[:1000]
    req["provider_called"] = provider_called
    req.pop("provider_in_flight", None)
    run_row.request = req
    result = dict(run_row.result) if isinstance(run_row.result, dict) else {}
    result["actual_cost_usd_cents"] = run_row.cost_usd_cents
    run_row.result = result
    db.add(run_row)
    user = db.get(User, run_row.user_id)
    if user is not None:
        from app.services import ai_stars as _stars
        from app.services.stars_wallet_accounting import reservation_key_from_payload

        fail_key = reservation_key_from_payload(req) or (
            f"stars_res:pdf:{user.id}:{run_row.id}"
        )
        _stars.release_stars_reservation(
            db,
            user,
            idempotency_key=fail_key,
            reason="techpack_failed",
        )
    db.commit()


def execute_professional_run(db: Session, run_id: uuid.UUID) -> dict[str, Any]:
    """Worker entry: execute a claimed Professional run to completion / failure / reconciliation."""
    run = db.get(TechpackAIRun, run_id)
    if run is None:
        raise NotFoundError("AI run not found")
    user = db.get(User, run.user_id)
    if run.status == "completed" and user is not None:
        try:
            run = ensure_professional_pdf_for_run(db, user, run)
        except Exception:  # noqa: BLE001
            db.rollback()
            run = db.get(TechpackAIRun, run_id) or run
        return _run_status_payload(db, run)
    if run.status == "reconciliation_required":
        if user is not None:
            result = run.result if isinstance(run.result, dict) else {}
            arts = list(
                db.scalars(
                    select(TechpackAIArtifact).where(TechpackAIArtifact.run_id == run.id)
                ).all()
            )
            if arts and not result.get("pdf_ready"):
                try:
                    run = ensure_professional_pdf_for_run(db, user, run)
                except Exception:  # noqa: BLE001
                    db.rollback()
                    run = db.get(TechpackAIRun, run_id) or run
        return _run_status_payload(db, run)
    if run.status not in ("running", "queued"):
        return _run_status_payload(db, run)

    if user is None:
        run.status = "failed"
        run.error_message = "User missing for techpack AI run"
        db.add(run)
        db.commit()
        return _run_status_payload(db, run)

    draft = _owned_draft(db, user, run.draft_id)
    req = dict(run.request) if isinstance(run.request, dict) else {}
    if isinstance(req.get("provider_in_flight"), dict) and req["provider_in_flight"]:
        run.status = "reconciliation_required"
        run.error_message = (
            "Provider call was in flight when the worker stopped. "
            "Manual recovery required — do not auto-retry."
        )[:1000]
        db.add(run)
        db.commit()
        return _run_status_payload(db, run)

    if run.status == "queued":
        run.status = "running"
        db.add(run)
        db.commit()
        db.refresh(run)

    mode = "professional"
    propose_back = bool(req.get("propose_back"))
    sections = req.get("sections") if isinstance(req.get("sections"), list) else ["all"]
    estimate = int(req.get("estimate_cents") or 0)
    from app.services.techpack_structure import (
        INPUT_FINGERPRINT_VERSION,
        authorized_input_drift_message,
        authorized_input_stale_version_message,
        authorized_input_version,
        plan_professional_image_kinds,
        prepare_professional_outfit,
        run_matches_authorized_inputs,
        run_matches_draft_structure,
    )

    # Worker boundary: re-validate structure + authorized inputs before first paid call.
    # Outfit categories were resolved at enqueue (heuristic or AI vision); do not reclassify here.
    try:
        spec, pieces, structure_meta = prepare_professional_outfit(
            db, draft, draft.spec if isinstance(draft.spec, dict) else {}, persist_repair=False
        )
    except ValidationAppError as exc:
        _fail_run_preserve_cost(
            db,
            run.id,
            error=str(exc),
            provider_called=False,
            force_zero_if_no_usage=True,
        )
        raise

    if not run_matches_draft_structure(req, pieces):
        msg = (
            "Draft outfit structure changed after this Professional run was queued. "
            "No paid generation was started — open Create Real Design and Generate again."
        )
        _fail_run_preserve_cost(
            db, run.id, error=msg, provider_called=False, force_zero_if_no_usage=True
        )
        raise ValidationAppError(msg)

    stamped_fp = str(req.get("input_fingerprint") or "").strip()
    stamped_ver = authorized_input_version(req)
    if not stamped_fp or stamped_ver < INPUT_FINGERPRINT_VERSION:
        msg = authorized_input_stale_version_message()
        _fail_run_preserve_cost(
            db, run.id, error=msg, provider_called=False, force_zero_if_no_usage=True
        )
        raise ValidationAppError(msg)

    if not run_matches_authorized_inputs(req, spec=spec, pieces=pieces, draft=draft):
        msg = authorized_input_drift_message()
        _fail_run_preserve_cost(
            db, run.id, error=msg, provider_called=False, force_zero_if_no_usage=True
        )
        raise ValidationAppError(msg)

    # Capture authorized revision + designer measurement state before any paid call.
    generation_boundary = capture_generation_boundary(draft, spec)
    req_boundary = dict(run.request) if isinstance(run.request, dict) else {}
    req_boundary["generation_boundary"] = generation_boundary
    req_boundary["draft_revision"] = generation_boundary["draft_revision"]
    run.request = req_boundary
    db.add(run)
    db.commit()
    db.refresh(run)

    max_images = int(req.get("max_images") or get_settings().techpack_ai_max_images_per_run or 6)
    image_plan = req.get("image_plan") if isinstance(req.get("image_plan"), dict) else None
    if image_plan is None:
        image_plan = plan_professional_image_kinds(
            pieces,
            propose_back=propose_back,
            has_back_image=draft.back_job_id is not None,
            max_images=max_images,
        )

    try:
        storage = LocalStorageBackend()
        front = _resolve_job_bytes(storage, draft.front_job_id, db)
        back = _resolve_job_bytes(storage, draft.back_job_id, db)
        if front is None and back is None:
            raise ValidationAppError("Professional AI requires an authenticated Magic look image")
        provider = _PROVIDER_OVERRIDE or default_provider()
        if _PROVIDER_OVERRIDE is None and not (get_settings().openai_api_key or "").strip():
            raise ForbiddenError("OpenAI API key missing for professional AI")

        def _on_progress(progress: dict[str, Any]) -> None:
            try:
                cost = progress.get("cost_usd_cents")
                in_flight = progress.get("provider_in_flight")
                clear = bool(progress.get("clear_in_flight"))
                clean = {
                    k: v
                    for k, v in progress.items()
                    if k not in ("cost_usd_cents", "provider_in_flight", "clear_in_flight")
                }
                _set_run_progress(
                    db,
                    run,
                    clean,
                    cost_usd_cents=int(cost) if cost is not None else None,
                    provider_in_flight=in_flight if isinstance(in_flight, dict) else None,
                    clear_in_flight=clear,
                )
            except Exception:  # noqa: BLE001
                db.rollback()

        body_ctx = _format_body_context(
            spec.get("body") if isinstance(spec.get("body"), dict) else {}
        )
        pipeline = run_professional_pipeline(
            provider=provider,
            pieces=pieces,
            front_image=front,
            back_image=back,
            look_notes=str(spec.get("look_notes") or ""),
            propose_back=bool(propose_back),
            max_images=max_images,
            on_progress=_on_progress,
            image_plan=image_plan,
            body_context=body_ctx,
        )
        usage_cost = int((pipeline.get("usage") or {}).get("cost_usd_cents") or 0)
        _set_run_progress(
            db,
            run,
            {
                "phase": "assembling",
                "message": "Assembling your PDF",
                "pieces_done": len(pieces),
                "pieces_total": len(pieces),
            },
            cost_usd_cents=usage_cost,
            clear_in_flight=True,
        )
        pipeline["usage"]["estimated_cost_usd_cents"] = estimate

        # Post-provider CAS: re-read authoritative draft under row lock. If the owner
        # saved measurements (or a newer PDF pack) during generation, enrich from the
        # live spec — never re-apply the stale pre-provider snapshot, never re-call paid AI.
        run = db.get(TechpackAIRun, run_id)
        assert run is not None
        draft, base_spec, concurrent_edits, skip_draft_spec_write = resolve_persist_base_after_provider(
            db,
            draft_id=draft.id,
            run=run,
            boundary=generation_boundary,
            authorized_spec=spec,
        )

        cost = int((pipeline.get("usage") or {}).get("cost_usd_cents") or usage_cost or 0)
        model = (pipeline.get("usage") or {}).get("image_model") or (
            pipeline.get("usage") or {}
        ).get("vision_model")
        analysis_summary = pipeline.get("analysis_summary")
        failed_sections = list(pipeline.get("failed_sections") or [])
        run.model = model
        run.cost_usd_cents = max(int(run.cost_usd_cents or 0), cost)

        artifacts: list[dict[str, Any]] = []
        enriched: dict[str, Any] | None = None
        if skip_draft_spec_write:
            # Newer pack ownership and/or garment-identity drift — keep designer state.
            # Persist paid artifacts against the *authorized generation snapshot*
            # (not the live outfit): piece remove/replace/ID change must not block
            # retention or rebind artwork onto a substituted garment.
            identity_drift = _identity_changed_since_boundary(
                draft, base_spec, generation_boundary
            )
            pack_moved = _pack_ownership_moved_since_boundary(base_spec, generation_boundary)
            enriched, artifacts = _persist_professional_result(
                db,
                user=user,
                draft=draft,
                run=run,
                pipeline=pipeline,
                base_spec=ensure_v2(spec),
                generation_boundary=generation_boundary,
            )
            del enriched  # never write stale/misbound enrich onto the live draft
            assembling = {
                "phase": "assembling",
                "message": (
                    "AI finished — keeping your newer saved pack"
                    if pack_moved
                    else "AI finished — kept your design changes; artwork was not applied"
                ),
                "pieces_done": max(1, len(pieces)),
                "pieces_total": max(1, len(pieces)),
            }
            req2 = dict(run.request) if isinstance(run.request, dict) else {}
            req2["progress"] = assembling
            req2.pop("provider_in_flight", None)
            req2["reconciled_concurrent_designer_edits"] = True
            req2["skipped_stale_spec_write"] = True
            if identity_drift:
                req2["skipped_identity_drift"] = True
            run.request = req2
            run.result = {
                "piece_count": (draft.spec or {}).get("outfit", {}).get("piece_count")
                if isinstance(draft.spec, dict)
                else None,
                "warnings": [],
                "mode": mode,
                "analysis_summary": analysis_summary,
                "failed_sections": failed_sections,
                "estimated_cost_usd_cents": estimate,
                "actual_cost_usd_cents": run.cost_usd_cents,
                "budget_recorded_usd_cents": run.cost_usd_cents,
                "artifact_ids": [a["id"] for a in artifacts],
                "progress": assembling,
                "sections": sections,
                "pdf_ready": False,
                "draft_revision": int(draft.revision or 1),
                "skipped_stale_spec_write": True,
                "skipped_identity_drift": identity_drift,
                "reconciled_concurrent_designer_edits": True,
            }
            run.status = "completed"
            run.error_message = (
                "Professional generation finished after newer designer/PDF changes. "
                "Paid usage was recorded; the newer saved pack was not overwritten."
                if pack_moved
                else (
                    "Professional generation finished after garment identity/structure "
                    "changed during the run. Paid usage was recorded; obsolete artwork "
                    "was not applied to your updated design."
                )
            )[:1000]
            db.add(run)
            db.commit()
            db.refresh(run)
            return _run_status_payload(db, run)

        enriched, artifacts = _persist_professional_result(
            db,
            user=user,
            draft=draft,
            run=run,
            pipeline=pipeline,
            base_spec=base_spec,
            generation_boundary=generation_boundary,
        )

        # Persist illustrations first so PDF assembly (and recovery) can use them.
        ai_raw = enriched.get("ai")
        ai_prev: dict[str, Any] = ai_raw if isinstance(ai_raw, dict) else {}
        ai_block: dict[str, Any] = {
            **ai_prev,
            "dirty_since_generation": False,
            "budget_recorded_usd_cents": max(int(run.cost_usd_cents or 0), cost),
        }
        if concurrent_edits:
            ai_block["reconciled_concurrent_designer_edits"] = True
        enriched["ai"] = ai_block
        draft.spec = enriched
        flag_modified(draft, "spec")
        draft.status = "DRAFT"
        draft.verification = "UNVERIFIED"
        draft.updated_at = datetime.now(UTC)
        assembling = {
            "phase": "assembling",
            "message": "Preparing your PDF…",
            "pieces_done": max(1, len(pieces)),
            "pieces_total": max(1, len(pieces)),
        }
        req2 = dict(run.request) if isinstance(run.request, dict) else {}
        req2["progress"] = assembling
        req2.pop("provider_in_flight", None)
        if concurrent_edits:
            req2["reconciled_concurrent_designer_edits"] = True
        run.request = req2
        run.result = {
            "piece_count": enriched.get("outfit", {}).get("piece_count"),
            "warnings": enriched.get("warnings") or [],
            "mode": mode,
            "analysis_summary": analysis_summary,
            "failed_sections": failed_sections,
            "estimated_cost_usd_cents": estimate,
            "actual_cost_usd_cents": run.cost_usd_cents,
            "budget_recorded_usd_cents": run.cost_usd_cents,
            "artifact_ids": [a["id"] for a in artifacts],
            "progress": assembling,
            "sections": sections,
            "pdf_ready": False,
            "draft_revision": int(draft.revision or 1),
            "reconciled_concurrent_designer_edits": concurrent_edits,
        }
        run.input_hash = hashlib.sha256(
            json.dumps({"mode": mode, "propose_back": propose_back}, sort_keys=True).encode()
        ).hexdigest()[:64]
        run.error_message = None
        # Not completed/ready until Professional PDF is assembled and bound to this run.
        run.status = "running"
        db.add(draft)
        db.add(run)
        db.commit()
        db.refresh(run)
        db.refresh(draft)

        # Snapshot the exact draft state that PDF assembly will render from.
        # Binding must CAS against this — not merely pack ownership.
        pdf_render_spec = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
        pdf_boundary = capture_pdf_assembly_boundary(draft, pdf_render_spec)
        req_pdf = dict(run.request) if isinstance(run.request, dict) else {}
        req_pdf["pdf_assembly_boundary"] = pdf_boundary
        run.request = req_pdf
        db.add(run)
        db.commit()
        db.refresh(run)

        from app.services import techpack_service

        try:
            exported = techpack_service.export_pdf(
                db,
                user,
                draft.id,
                ai_run_id=run.id,
                require_professional=True,
            )
        except Exception as pdf_exc:
            # Illustrations are preserved; do not claim Ready without a PDF.
            run_row = db.get(TechpackAIRun, run_id)
            if run_row is not None:
                req_fail = dict(run_row.request) if isinstance(run_row.request, dict) else {}
                req_fail["progress"] = {
                    "phase": "assembling",
                    "message": "Could not finish PDF — illustrations are saved",
                }
                run_row.request = req_fail
                run_row.status = "reconciliation_required"
                run_row.error_message = f"PDF assembly failed: {type(pdf_exc).__name__}"[:1000]
                result_fail = dict(run_row.result) if isinstance(run_row.result, dict) else {}
                result_fail["pdf_ready"] = False
                result_fail["pdf_error"] = str(pdf_exc)[:400]
                run_row.result = result_fail
                db.add(run_row)
                db.commit()
            raise ValidationAppError(
                "AI illustrations were saved, but the Professional PDF could not be assembled. "
                "Your design is safe — reopen Create Real Design to recover without a new paid run."
            ) from pdf_exc

        run = db.get(TechpackAIRun, run_id)
        draft = _lock_draft_for_cas(db, draft.id)
        assert run is not None
        # If a newer pack OR designer edit appeared during PDF assembly, keep
        # designer data / dirty flag; leave the assembled PDF historical only.
        live_now = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
        pack_taken = _live_owned_by_other_completed_pack(live_now, run)
        bind_stale = _pdf_assembly_bind_stale(draft, live_now, pdf_boundary)
        if pack_taken or bind_stale:
            ready_progress = {
                "phase": "ready",
                "message": (
                    "AI finished — kept your newer saved pack"
                    if pack_taken
                    else "AI finished — kept your latest edits; PDF left historical"
                ),
                "pieces_done": max(1, len(pieces)),
                "pieces_total": max(1, len(pieces)),
            }
            req3 = dict(run.request) if isinstance(run.request, dict) else {}
            req3["progress"] = ready_progress
            req3["skipped_stale_spec_write"] = True
            if bind_stale and not pack_taken:
                req3["skipped_stale_pdf_bind"] = True
            run.request = req3
            result_ok = dict(run.result) if isinstance(run.result, dict) else {}
            result_ok.update(
                {
                    "pdf_ready": False,
                    "skipped_stale_spec_write": True,
                    "skipped_stale_pdf_bind": bool(bind_stale and not pack_taken),
                    "draft_revision": int(draft.revision or 1),
                    "progress": ready_progress,
                    "orphaned_export_id": str(exported.id),
                }
            )
            run.result = result_ok
            run.status = "completed"
            run.error_message = (
                "Professional PDF was assembled but a newer saved pack is current; "
                "designer data was not overwritten."
                if pack_taken
                else (
                    "Professional PDF was assembled from an earlier draft snapshot; "
                    "your newer edits were kept and dirty state was preserved."
                )
            )[:1000]
            # Do NOT mutate draft.spec — preserve measurements, dirty flag, export ownership.
            db.add(run)
            db.commit()
            db.refresh(run)
            return _run_status_payload(db, run)

        ready_progress = {
            "phase": "ready",
            "message": "Your AI Technical Pack is ready",
            "pieces_done": max(1, len(pieces)),
            "pieces_total": max(1, len(pieces)),
        }
        req3 = dict(run.request) if isinstance(run.request, dict) else {}
        req3["progress"] = ready_progress
        run.request = req3
        result_ok = dict(run.result) if isinstance(run.result, dict) else {}
        result_ok.update(
            {
                "export_id": str(exported.id),
                "pdf_ready": True,
                "pdf_filename": exported.filename,
                "download_path": f"/api/v1/techpacks/exports/{exported.id}/pdf",
                "draft_revision": int(draft.revision or 1),
                "progress": ready_progress,
            }
        )
        run.result = result_ok
        run.status = "completed"
        spec_final = draft.spec if isinstance(draft.spec, dict) else {}
        ai_final = dict(spec_final.get("ai") if isinstance(spec_final.get("ai"), dict) else {})
        ai_final["export_id"] = str(exported.id)
        ai_final["dirty_since_generation"] = False
        ai_final["last_run_id"] = str(run.id)
        ai_final["last_mode"] = "professional"
        spec_final["ai"] = ai_final
        draft.spec = spec_final
        flag_modified(draft, "spec")
        db.add(draft)
        db.add(run)
        db.commit()
        db.refresh(run)
        return _run_status_payload(db, run)
    except (ForbiddenError, ValidationAppError, NotFoundError) as exc:
        db.rollback()
        _fail_run_preserve_cost(db, run_id, error=str(exc), provider_called=False)
        raise
    except SketchConfigError as exc:
        db.rollback()
        _fail_run_preserve_cost(
            db, run_id, error=str(exc), provider_called=False, force_zero_if_no_usage=True
        )
        raise ValidationAppError(
            "AI Professional could not start because of a server configuration problem. "
            "Your design is safe. Please try again after the issue is fixed."
        ) from exc
    except Exception as exc:
        db.rollback()
        run_row = db.get(TechpackAIRun, run_id)
        req_now = run_row.request if run_row and isinstance(run_row.request, dict) else {}
        if isinstance(req_now.get("provider_in_flight"), dict) and req_now["provider_in_flight"]:
            if run_row is not None:
                run_row.status = "reconciliation_required"
                run_row.error_message = (
                    f"Uncertain provider outcome: {type(exc).__name__}. Do not auto-retry."
                )[:1000]
                db.add(run_row)
                db.commit()
            raise ValidationAppError(
                "AI Professional may have partially completed. Your design is safe. "
                "Recover existing illustrations before starting a new paid run."
            ) from exc
        _fail_run_preserve_cost(db, run_id, error=str(exc), provider_called=True)
        raise ValidationAppError(
            "AI Professional generation failed. Your design is safe. "
            "If illustrations already appear, preview/download without regenerating."
        ) from exc


def latest_run_for_draft(
    db: Session,
    user: User,
    draft_id: uuid.UUID,
) -> dict[str, Any] | None:
    """Resume helper — return newest run for this draft (running/completed/failed)."""
    from app.services.techpack_service import reconcile_professional_export_validity
    from app.services.techpack_structure import (
        list_outfit_pieces,
        professional_pack_is_current_for_draft,
    )

    draft = _owned_draft(db, user, draft_id)
    reconcile_professional_export_validity(db, draft)
    draft = _owned_draft(db, user, draft_id)
    row = db.scalars(
        select(TechpackAIRun)
        .where(TechpackAIRun.user_id == user.id, TechpackAIRun.draft_id == draft.id)
        .order_by(TechpackAIRun.created_at.desc())
    ).first()
    if row is None:
        return None
    payload = get_run(db, user, row.id)
    # Distinguish historical PDF existence from current Download for this draft.
    # Stale completed runs must not reopen the Download-ready overlay.
    if row.stage == "professional" and row.status == "completed":
        spec = draft.spec if isinstance(draft.spec, dict) else {}
        pieces = list_outfit_pieces(spec)
        export_meta = None
        result = row.result if isinstance(row.result, dict) else {}
        eid = result.get("export_id")
        if eid:
            try:
                from app.models.techpack_draft import TechpackExport

                export_row = db.get(TechpackExport, uuid.UUID(str(eid)))
            except (TypeError, ValueError):
                export_row = None
            if export_row is not None and isinstance(export_row.metadata_, dict):
                export_meta = export_row.metadata_
        current = professional_pack_is_current_for_draft(
            pieces=pieces,
            run_request=row.request if isinstance(row.request, dict) else {},
            export_metadata=export_meta,
            spec=spec,
            draft=draft,
            require_input_match=False,
        )
        dirty = bool((spec.get("ai") or {}).get("dirty_since_generation")) if isinstance(
            spec.get("ai"), dict
        ) else False
        if dirty or not current:
            hist = bool(payload.get("historical_pdf_ready") or payload.get("export_id"))
            payload["historical_pdf_ready"] = hist
            payload["current_for_draft"] = False
            payload["pdf_ready"] = False
            progress = payload.get("progress")
            if isinstance(progress, dict) and progress.get("phase") == "ready":
                payload["progress"] = {
                    **progress,
                    "phase": "outdated",
                    "message": "Previous AI Technical Pack is outdated for this design.",
                }
    return payload


def run_generate(
    db: Session,
    user: User,
    draft_id: uuid.UUID,
    *,
    confirm_token: str,
    idempotency_key: str,
    mode: str = "heuristic",
    sections: list[str] | None = None,
    propose_back: bool = False,
    authorization: str | None = None,
) -> dict[str, Any]:
    draft = _owned_draft(db, user, draft_id)
    if not confirm_token or len(confirm_token) < 8:
        raise ValidationAppError("confirm_token required")
    if not idempotency_key or len(idempotency_key) < 8:
        raise ValidationAppError("idempotency_key required")

    existing = db.scalars(
        select(TechpackAIRun).where(
            TechpackAIRun.user_id == user.id,
            TechpackAIRun.idempotency_key == idempotency_key,
        )
    ).first()
    if existing and existing.status == "completed":
        arts = list(
            db.scalars(select(TechpackAIArtifact).where(TechpackAIArtifact.run_id == existing.id)).all()
        )
        return {
            "run_id": str(existing.id),
            "status": existing.status,
            "cost_usd_cents": existing.cost_usd_cents,
            "actual_cost_usd_cents": existing.cost_usd_cents,
            "estimated_cost_usd_cents": (existing.result or {}).get("estimated_cost_usd_cents"),
            "mode": existing.stage,
            "result": existing.result,
            "artifacts": [_artifact_read(a) for a in arts],
            "analysis_summary": (existing.result or {}).get("analysis_summary"),
            "failed_sections": (existing.result or {}).get("failed_sections") or [],
            "idempotent_replay": True,
        }
    if existing and existing.status == "running":
        # Unknown network outcome — do not start a second paid attempt for the same intent.
        return {
            "run_id": str(existing.id),
            "status": "running",
            "cost_usd_cents": existing.cost_usd_cents or 0,
            "actual_cost_usd_cents": existing.cost_usd_cents or 0,
            "mode": existing.stage,
            "idempotent_replay": True,
            "message": "Generation already in progress for this request. Wait or reopen the draft.",
        }
    if existing and existing.status == "failed" and int(existing.cost_usd_cents or 0) > 0:
        # Partial paid failure recorded — do not silently re-bill under the same key.
        arts = list(
            db.scalars(select(TechpackAIArtifact).where(TechpackAIArtifact.run_id == existing.id)).all()
        )
        return {
            "run_id": str(existing.id),
            "status": "failed",
            "cost_usd_cents": existing.cost_usd_cents,
            "actual_cost_usd_cents": existing.cost_usd_cents,
            "mode": existing.stage,
            "error_message": existing.error_message,
            "artifacts": [_artifact_read(a) for a in arts],
            "failed_sections": (existing.result or {}).get("failed_sections") or [],
            "idempotent_replay": True,
            "safe_retry": False,
            "message": "Previous attempt recorded usage. Start a new confirmed generation to continue.",
        }

    from app.services.techpack_autofill import apply_persisted_analyses_to_spec
    from app.services.techpack_structure import (
        plan_professional_image_kinds,
        prepare_professional_outfit,
    )

    spec = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
    structure_meta: dict[str, Any] = {}
    image_plan: dict[str, Any] | None = None
    max_images = int(get_settings().techpack_ai_max_images_per_run or 6)

    if mode == "professional":
        # Shared structure gate with one-tap path — never invent piece-1.
        # Full AI: vision names garments when text heuristics are inconclusive.
        spec, _structure_vision_meta = resolve_outfit_structure_with_ai(
            db, draft, spec, persist=True
        )
        draft = _owned_draft(db, user, draft_id)
        spec = ensure_v2(draft.spec if isinstance(draft.spec, dict) else {})
        spec, pieces, structure_meta = prepare_professional_outfit(
            db, draft, spec, persist_repair=True
        )
        draft = _owned_draft(db, user, draft_id)
        image_plan = plan_professional_image_kinds(
            pieces,
            propose_back=propose_back,
            has_back_image=draft.back_job_id is not None,
            max_images=max_images,
        )
    else:
        from app.services.techpack_autofill import (
            extract_job_evidence,
            outfit_needs_structure_repair,
            repair_outfit_from_evidence,
        )

        look_summary = str(spec.get("look_notes") or "")
        design_identity = (
            spec.get("look_design_identity")
            if isinstance(spec.get("look_design_identity"), dict)
            else None
        )
        if design_identity is None or not look_summary:
            from app.models.ai_job import AIJob

            for jid in (draft.front_job_id, draft.back_job_id):
                if jid is None:
                    continue
                job = db.get(AIJob, jid)
                if job is None or not isinstance(job.result_data, dict):
                    continue
                evidence = extract_job_evidence(job.result_data)
                if not look_summary and evidence.get("summary"):
                    look_summary = str(evidence["summary"])
                    if not spec.get("look_notes"):
                        spec["look_notes"] = look_summary[:500]
                if design_identity is None and evidence.get("design_identity"):
                    design_identity = evidence["design_identity"]
                    spec["look_design_identity"] = {
                        k: design_identity.get(k)
                        for k in design_identity
                        if design_identity.get(k) is not None
                    }
                if look_summary and design_identity is not None:
                    break

        if outfit_needs_structure_repair(
            spec.get("outfit") if isinstance(spec.get("outfit"), dict) else None,
            look_summary=look_summary,
            design_identity=design_identity,
        ):
            spec = repair_outfit_from_evidence(
                spec,
                look_summary=look_summary,
                design_identity=design_identity,
                units=str(spec.get("units") or "cm"),
            )
        elif mode in ("analyze", "ai", "heuristic") and (
            not (spec.get("outfit") or {}).get("pieces") or (sections and "detect" in sections)
        ):
            detection = detect_pieces_from_evidence(
                look_summary=look_summary,
                design_identity=design_identity,
                units=str(spec.get("units") or "cm"),
            )
            if not sections or "detect" in (sections or []):
                if all(
                    str(p.get("detection_source") or "").startswith("heuristic")
                    for p in (spec.get("outfit") or {}).get("pieces") or []
                ):
                    spec["outfit"] = detection
        outfit = spec.get("outfit") if isinstance(spec.get("outfit"), dict) else {}
        pieces = [p for p in (outfit.get("pieces") or []) if isinstance(p, dict)]

    # Reuse persisted vision analysis onto empty qualitative fields (zero paid).
    spec = apply_persisted_analyses_to_spec(spec)
    outfit = spec.get("outfit") if isinstance(spec.get("outfit"), dict) else {}
    pieces = [p for p in (outfit.get("pieces") or []) if isinstance(p, dict)]

    paid = mode in ("ai", "professional")
    lo, hi = estimate_professional_cents(
        piece_count=max(1, len(pieces)),
        propose_back=propose_back,
        has_back_image=draft.back_job_id is not None,
    )
    estimate = hi if mode == "professional" else (int(get_settings().techpack_ai_estimate_chat_cents or 8) if paid else 0)
    if mode == "professional":
        _assert_professional_allowed(db, user, estimate_cents=estimate)
    elif paid:
        # Legacy text-only "ai" mode still gated the same way.
        _assert_professional_allowed(db, user, estimate_cents=estimate)

    run = existing or TechpackAIRun(
        id=uuid.uuid4(),
        draft_id=draft.id,
        user_id=user.id,
        stage=mode,
        status="running",
        confirm_token=confirm_token,
        idempotency_key=idempotency_key,
        request={
            "mode": mode,
            "sections": sections or ["all"],
            "propose_back": propose_back,
            "authorization": authorization or "confirm_token",
            "max_images": max_images if mode == "professional" else None,
            "image_plan": image_plan,
            "structure_fingerprint": structure_meta.get("structure_fingerprint"),
            "input_fingerprint": structure_meta.get("input_fingerprint"),
            "input_fingerprint_version": structure_meta.get("input_fingerprint_version"),
            "piece_ids": structure_meta.get("piece_ids"),
            "piece_count": structure_meta.get("piece_count") or len(pieces),
            "draft_revision": int(draft.revision or 1),
            "front_job_id": str(draft.front_job_id) if draft.front_job_id else None,
            "back_job_id": str(draft.back_job_id) if draft.back_job_id else None,
            "progress": {
                "phase": "preparing",
                "message": "Preparing your design",
                "pieces_done": 0,
                "pieces_total": max(1, len(pieces)),
            },
        },
    )
    if existing is None:
        db.add(run)
        db.commit()
        db.refresh(run)

    try:
        artifacts: list[dict[str, Any]] = []
        analysis_summary = None
        failed_sections: list[str] = []
        cost = 0
        model = None

        generation_boundary = capture_generation_boundary(draft, spec)
        if mode == "professional":
            storage = LocalStorageBackend()
            front = _resolve_job_bytes(storage, draft.front_job_id, db)
            back = _resolve_job_bytes(storage, draft.back_job_id, db)
            if front is None and back is None:
                raise ValidationAppError("Professional AI requires an authenticated Magic look image")
            provider = _PROVIDER_OVERRIDE or default_provider()
            # Force mock when settings disable paid but tests inject override — production never auto-mocks.
            if _PROVIDER_OVERRIDE is None and not (get_settings().openai_api_key or "").strip():
                raise ForbiddenError("OpenAI API key missing for professional AI")

            def _on_progress(progress: dict[str, Any]) -> None:
                try:
                    _set_run_progress(db, run, progress)
                except Exception:  # noqa: BLE001
                    db.rollback()

            body_ctx = _format_body_context(
                spec.get("body") if isinstance(spec.get("body"), dict) else {}
            )
            pipeline = run_professional_pipeline(
                provider=provider,
                pieces=pieces,
                front_image=front,
                back_image=back,
                look_notes=str(spec.get("look_notes") or ""),
                propose_back=bool(propose_back),
                max_images=max_images,
                on_progress=_on_progress,
                image_plan=image_plan,
                body_context=body_ctx,
            )
            _set_run_progress(
                db,
                run,
                {
                    "phase": "assembling",
                    "message": "Assembling your PDF",
                    "pieces_done": len(pieces),
                    "pieces_total": len(pieces),
                },
            )
            pipeline["usage"]["estimated_cost_usd_cents"] = estimate
            draft, base_spec, concurrent_edits, skip_draft_spec_write = resolve_persist_base_after_provider(
                db,
                draft_id=draft.id,
                run=run,
                boundary=generation_boundary,
                authorized_spec=spec,
            )
            cost = int((pipeline.get("usage") or {}).get("cost_usd_cents") or 0)
            model = (pipeline.get("usage") or {}).get("image_model") or (
                pipeline.get("usage") or {}
            ).get("vision_model")
            analysis_summary = pipeline.get("analysis_summary")
            failed_sections = list(pipeline.get("failed_sections") or [])
            identity_drift = _identity_changed_since_boundary(
                draft, base_spec, generation_boundary
            )
            pack_moved = _pack_ownership_moved_since_boundary(base_spec, generation_boundary)
            # Skip path: retain artifacts vs authorized snapshot. Bind path: enrich live.
            # Provenance always uses generation-boundary Magic source IDs.
            persist_spec = ensure_v2(spec) if skip_draft_spec_write else base_spec
            enriched, artifacts = _persist_professional_result(
                db,
                user=user,
                draft=draft,
                run=run,
                pipeline=pipeline,
                base_spec=persist_spec,
                generation_boundary=generation_boundary,
            )
            if skip_draft_spec_write:
                del enriched
                run.status = "completed"
                run.model = model
                run.cost_usd_cents = cost
                run.error_message = (
                    "Professional generation finished after newer designer/PDF changes. "
                    "Paid usage was recorded; the newer saved pack was not overwritten."
                    if pack_moved
                    else (
                        "Professional generation finished after garment identity/structure "
                        "changed during the run. Paid usage was recorded; obsolete artwork "
                        "was not applied to your updated design."
                    )
                )[:1000]
                ready_progress = {
                    "phase": "ready",
                    "message": (
                        "AI finished — keeping your newer saved pack"
                        if pack_moved
                        else "AI finished — kept your design changes; artwork was not applied"
                    ),
                    "pieces_done": max(1, len(pieces)),
                    "pieces_total": max(1, len(pieces)),
                }
                req = dict(run.request) if isinstance(run.request, dict) else {}
                req["progress"] = ready_progress
                req["skipped_stale_spec_write"] = True
                if identity_drift:
                    req["skipped_identity_drift"] = True
                run.request = req
                run.result = {
                    "piece_count": (draft.spec or {}).get("outfit", {}).get("piece_count")
                    if isinstance(draft.spec, dict)
                    else None,
                    "warnings": [],
                    "mode": mode,
                    "analysis_summary": analysis_summary,
                    "failed_sections": failed_sections,
                    "estimated_cost_usd_cents": estimate,
                    "actual_cost_usd_cents": cost,
                    "artifact_ids": [a["id"] for a in artifacts],
                    "progress": ready_progress,
                    "skipped_stale_spec_write": True,
                    "skipped_identity_drift": identity_drift,
                    "reconciled_concurrent_designer_edits": True,
                }
                db.add(run)
                db.commit()
                db.refresh(run)
                return {
                    "run_id": str(run.id),
                    "status": run.status,
                    "cost_usd_cents": run.cost_usd_cents,
                    "actual_cost_usd_cents": run.cost_usd_cents,
                    "estimated_cost_usd_cents": estimate,
                    "mode": mode,
                    "draft_id": str(draft.id),
                    "warnings": [],
                    "artifacts": artifacts,
                    "analysis_summary": analysis_summary,
                    "failed_sections": failed_sections,
                    "idempotent_replay": False,
                    "skipped_stale_spec_write": True,
                    "skipped_identity_drift": identity_drift,
                }
            if concurrent_edits:
                ai_sync_raw = enriched.get("ai")
                ai_sync: dict[str, Any] = (
                    dict(ai_sync_raw) if isinstance(ai_sync_raw, dict) else {}
                )
                ai_sync["reconciled_concurrent_designer_edits"] = True
                enriched["ai"] = ai_sync
        else:
            enriched = enrich_spec_heuristic(spec)
            if mode == "ai":
                # Keep legacy text tip path as optional thin enrich — still gated.
                from app.services import techpack_ai as self_mod  # noqa: F401 — clarity

                # Minimal: mark paid tip section without inventing image flats.
                enriched["ai"] = {
                    **(enriched.get("ai") if isinstance(enriched.get("ai"), dict) else {}),
                    "last_mode": "ai",
                    "paid_sections": ["construction_tips"],
                    "note": "Legacy text tip mode — prefer mode=professional for image-aware flats",
                }
                cost = int(get_settings().techpack_ai_estimate_chat_cents or 8)
                model = get_settings().openai_model

        draft.spec = enriched
        flag_modified(draft, "spec")
        draft.status = "DRAFT"
        draft.verification = "UNVERIFIED"
        draft.updated_at = datetime.now(UTC)
        run.status = "completed"
        run.model = model
        run.cost_usd_cents = cost
        ready_progress = {
            "phase": "ready",
            "message": "Your AI Technical Pack is ready",
            "pieces_done": max(1, len(pieces)),
            "pieces_total": max(1, len(pieces)),
        }
        req = dict(run.request) if isinstance(run.request, dict) else {}
        req["progress"] = ready_progress
        run.request = req
        run.result = {
            "piece_count": enriched.get("outfit", {}).get("piece_count"),
            "warnings": enriched.get("warnings") or [],
            "mode": mode,
            "analysis_summary": analysis_summary,
            "failed_sections": failed_sections,
            "estimated_cost_usd_cents": estimate,
            "actual_cost_usd_cents": cost,
            "artifact_ids": [a["id"] for a in artifacts],
            "progress": ready_progress,
        }
        run.input_hash = hashlib.sha256(
            json.dumps({"mode": mode, "propose_back": propose_back}, sort_keys=True).encode()
        ).hexdigest()[:64]
        run.error_message = None
        db.add(draft)
        db.add(run)
        db.commit()
        db.refresh(draft)
        db.refresh(run)
        return {
            "run_id": str(run.id),
            "status": run.status,
            "cost_usd_cents": run.cost_usd_cents,
            "actual_cost_usd_cents": run.cost_usd_cents,
            "estimated_cost_usd_cents": estimate,
            "mode": mode,
            "draft_id": str(draft.id),
            "warnings": enriched.get("warnings") or [],
            "artifacts": artifacts,
            "analysis_summary": analysis_summary,
            "failed_sections": failed_sections,
            "idempotent_replay": False,
        }
    except (ForbiddenError, ValidationAppError, NotFoundError):
        db.rollback()
        raise
    except SketchConfigError as exc:
        db.rollback()
        if getattr(run, "id", None):
            _fail_run_preserve_cost(
                db,
                run.id,
                error=str(exc),
                provider_called=False,
                force_zero_if_no_usage=True,
            )
        raise ValidationAppError(
            "AI Professional could not start because of a server configuration problem. "
            "Your design is safe. Please try again after the issue is fixed."
        ) from exc
    except Exception as exc:
        db.rollback()
        if getattr(run, "id", None):
            _fail_run_preserve_cost(
                db, run.id, error=str(exc), provider_called=True
            )
        raise ValidationAppError(
            "AI Professional generation failed. Your design is safe. "
            "If illustrations already appear, preview/download without regenerating."
        ) from exc


def get_run(db: Session, user: User, run_id: uuid.UUID) -> dict[str, Any]:
    row = db.get(TechpackAIRun, run_id)
    if row is None or row.user_id != user.id:
        raise NotFoundError("AI run not found")
    # Zero-cost recovery: completed illustration runs missing a bound PDF get one assembled.
    if row.stage == "professional" and row.status in ("completed", "reconciliation_required"):
        result = row.result if isinstance(row.result, dict) else {}
        arts = list(
            db.scalars(select(TechpackAIArtifact).where(TechpackAIArtifact.run_id == row.id)).all()
        )
        if arts and (not result.get("pdf_ready") or not result.get("export_id")):
            try:
                row = ensure_professional_pdf_for_run(db, user, row)
            except Exception:  # noqa: BLE001
                db.rollback()
                row = db.get(TechpackAIRun, run_id) or row
    payload = _run_status_payload(db, row)
    payload["created_at"] = row.created_at.isoformat() if row.created_at else None
    payload["model"] = row.model
    return payload


def resolve_artifact_image(db: Session, user: User, artifact_id: uuid.UUID) -> tuple[Path, TechpackAIArtifact]:
    row = db.get(TechpackAIArtifact, artifact_id)
    if row is None or row.user_id != user.id:
        raise NotFoundError("Techpack artifact not found")
    storage = LocalStorageBackend()
    path = storage.resolve_private_techpack_file(key=row.storage_key)
    if path is None:
        raise NotFoundError("Techpack artifact file missing")
    return path, row


def record_owned_artifact_operator_review(
    db: Session,
    user: User,
    artifact_id: uuid.UUID,
    *,
    review_state: str,
    review_message: str,
) -> dict[str, Any]:
    """Delegate to the draft-bound review path (invalidates current PDF; no AI)."""
    from app.services import techpack_service

    return techpack_service.record_owned_artifact_review(
        db,
        user,
        artifact_id,
        review_state=review_state,
        review_message=review_message,
    )
