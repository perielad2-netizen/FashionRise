"""P5 read-only Stars & Reward Integrity aggregates (Admin 2.0).

Authoritative source: P4 ``stars_wallet_transactions`` / ``stars_wallet_reservations``.
Never mutates wallets, rewards, purchases, or billing flags.
Never fabricates pre-migration history — opening_balance rows are labeled separately.
Stars units are distinct from catalog USD revenue and AI provider cost.
Payment tokens / credentials are never included in payloads.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import and_, case, func, or_, select
from sqlalchemy.orm import Session

from app.models.ai_job import AIJob
from app.models.competition import (
    CompetitionAward,
    LoginStreak,
    RewardConfirmation,
    StarPayout,
)
from app.models.iap_purchase import IapPurchase
from app.models.stars_wallet import StarsWalletReservation, StarsWalletTransaction
from app.models.techpack_ai_run import TechpackAIRun
from app.models.user import User
from app.services import admin_analytics, ai_stars

_BILLABLE_JOB_TYPES = (
    "sketch_polish",
    "personal_try_on",
    "fitting_room_try_on",
    "personal_croquis_generate",
)

_STALE_HOLD_SECONDS = 7200
_ALERT_SAMPLE_LIMIT = 50

_ACCOUNTING_NOTE = (
    "Stars are in-app units from the P4 ledger. They are not store proceeds, "
    "catalog USD, or AI provider invoices. Opening-balance rows preserve "
    "pre-migration wallets without inventing historical spend."
)

_TXN_TYPE_LABELS: dict[str, str] = {
    "opening_balance": "Opening balance",
    "debit": "Spend",
    "credit": "Purchase credit",
    "clawback": "Clawback",
    "restore": "Restore",
    "grant": "Admin grant",
    "reward": "Reward",
    "cancel_refund": "Cancel refund",
    "exemption": "Unlimited exemption",
    "reservation_hold": "Reservation hold",
    "reservation_release": "Reservation release",
    "reservation_capture": "Reservation capture",
    "debt_settlement": "Debt settlement",
}

_FEATURE_LABELS: dict[str, str] = {
    "magic": "Fashion Magic",
    "fashion_magic": "Fashion Magic",
    "try_on_person": "Try On Person",
    "fitting_room": "Fitting Room",
    "croquis": "Create Model",
    "fabric": "Fabric",
    "pdf": "Tech Pack",
    "unspecified": "Unspecified",
}

_JOB_TYPE_TO_FEATURE: dict[str, str] = {
    "sketch_polish": "fashion_magic",
    "personal_try_on": "try_on_person",
    "fitting_room_try_on": "fitting_room",
    "personal_croquis_generate": "croquis",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _iso(value: datetime | None) -> str | None:
    return value.isoformat() if value else None


def _apply_user_audience(stmt, audience: str, user_col=StarsWalletTransaction.user_id):
    return admin_analytics._apply_audience_fk(stmt, user_col, audience)


def _opening_cutoff(db: Session) -> datetime | None:
    return db.scalar(
        select(func.min(StarsWalletTransaction.created_at)).where(
            StarsWalletTransaction.txn_type == "opening_balance"
        )
    )


def _confirmation_cutoff(db: Session) -> datetime | None:
    """Earliest reward confirmation — proxy for confirmation-system go-live."""
    return db.scalar(select(func.min(RewardConfirmation.created_at)))


def _sql_effective_unlimited():
    """SQL boolean: effective unlimited Stars (finite override emails win)."""
    finite = sorted(ai_stars._finite_override_emails())
    unlimited = sorted(ai_stars._unlimited_emails())
    email_l = func.lower(User.email)
    listed = [User.ai_stars_unlimited.is_(True)]
    if unlimited:
        listed.append(email_l.in_(unlimited))
    is_listed = or_(*listed)
    if finite:
        return and_(~email_l.in_(finite), is_listed)
    return is_listed


def _txn_type_label(txn_type: str | None) -> str:
    key = (txn_type or "").strip()
    return _TXN_TYPE_LABELS.get(key, key.replace("_", " ").title() if key else "—")


def _resolve_feature_key(feature: str | None, job_type: str | None) -> str:
    if job_type and job_type in _JOB_TYPE_TO_FEATURE:
        return _JOB_TYPE_TO_FEATURE[job_type]
    raw = (feature or "").strip() or "unspecified"
    if raw == "magic":
        # Ledger still stores Magic + Try On under magic when no job is linked.
        return "magic"
    return raw


def _feature_label(feature_key: str | None) -> str:
    key = (feature_key or "unspecified").strip() or "unspecified"
    return _FEATURE_LABELS.get(key, key.replace("_", " ").title())


def _txn_public(
    row: StarsWalletTransaction,
    *,
    job_type: str | None = None,
    username: str | None = None,
    email: str | None = None,
) -> dict[str, Any]:
    feature_key = _resolve_feature_key(row.feature, job_type)
    payload: dict[str, Any] = {
        "id": str(row.id),
        "user_id": str(row.user_id),
        "txn_type": row.txn_type,
        "txn_type_label": _txn_type_label(row.txn_type),
        "feature": row.feature,
        "feature_key": feature_key,
        "feature_label": _feature_label(feature_key),
        "job_type": job_type,
        "amount_signed": int(row.amount_signed or 0),
        "advertised_cost": row.advertised_cost,
        "charged_amount": row.charged_amount,
        "balance_before": int(row.balance_before or 0),
        "balance_after": int(row.balance_after or 0),
        "debt_before": int(row.debt_before or 0),
        "debt_after": int(row.debt_after or 0),
        "wallet_revision_after": int(row.wallet_revision_after or 0),
        "logical_operation_id": row.logical_operation_id,
        "idempotency_key": row.idempotency_key,
        "exemption_reason": row.exemption_reason,
        "related_ai_job_id": str(row.related_ai_job_id) if row.related_ai_job_id else None,
        "related_purchase_id": str(row.related_purchase_id) if row.related_purchase_id else None,
        "related_reward_payout_key": row.related_reward_payout_key,
        "related_admin_grant_id": (
            str(row.related_admin_grant_id) if row.related_admin_grant_id else None
        ),
        "related_reservation_id": (
            str(row.related_reservation_id) if row.related_reservation_id else None
        ),
        "reason": row.reason,
        "created_at": _iso(row.created_at),
        "is_opening_balance": row.txn_type == "opening_balance",
    }
    if username is not None:
        payload["username"] = username
    if email is not None:
        payload["email"] = email
    return payload


def _res_public(row: StarsWalletReservation) -> dict[str, Any]:
    feature_key = _resolve_feature_key(row.feature, None)
    return {
        "id": str(row.id),
        "user_id": str(row.user_id),
        "feature": row.feature,
        "feature_key": feature_key,
        "feature_label": _feature_label(feature_key),
        "amount": int(row.amount or 0),
        "status": row.status,
        "idempotency_key": row.idempotency_key,
        "logical_operation_id": row.logical_operation_id,
        "ai_job_id": str(row.ai_job_id) if row.ai_job_id else None,
        "created_at": _iso(row.created_at),
        "captured_at": _iso(row.captured_at),
        "released_at": _iso(row.released_at),
    }


def _scalar_count(db: Session, stmt) -> int:
    return int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)


def integrity_overview(
    db: Session,
    *,
    range_key: str = "last_30d",
    audience: str = "customers",
    start: datetime | None = None,
    end: datetime | None = None,
) -> dict[str, Any]:
    range_start, range_end, resolved_key = admin_analytics.resolve_range(
        range_key, start=start, end=end
    )
    audience = admin_analytics.parse_audience(audience)

    user_filt = admin_analytics._audience_user_filter(audience)
    effective_unlimited = _sql_effective_unlimited()
    user_conds = [user_filt] if user_filt is not None else []

    outstanding = int(
        db.scalar(
            select(func.coalesce(func.sum(User.ai_stars), 0)).where(
                ~effective_unlimited,
                *user_conds,
            )
        )
        or 0
    )
    debt = int(
        db.scalar(
            select(func.coalesce(func.sum(User.ai_stars_iap_debt), 0)).where(
                *user_conds,
            )
        )
        or 0
    )
    unlimited = int(
        db.scalar(
            select(func.count()).select_from(User).where(
                effective_unlimited,
                *user_conds,
            )
        )
        or 0
    )
    finite = int(
        db.scalar(
            select(func.count()).select_from(User).where(
                ~effective_unlimited,
                *user_conds,
            )
        )
        or 0
    )

    reserved_stmt = select(func.coalesce(func.sum(StarsWalletReservation.amount), 0)).where(
        StarsWalletReservation.status == "held"
    )
    reserved_stmt = _apply_user_audience(
        reserved_stmt, audience, StarsWalletReservation.user_id
    )
    reserved = int(db.scalar(reserved_stmt) or 0)
    available = max(0, outstanding - reserved)

    opening_base = (
        select(
            StarsWalletTransaction.id,
            StarsWalletTransaction.balance_after,
            StarsWalletTransaction.debt_after,
        )
        .join(User, User.id == StarsWalletTransaction.user_id)
        .where(StarsWalletTransaction.txn_type == "opening_balance")
    )
    opening_base = _apply_user_audience(opening_base, audience)

    opening_finite = opening_base.where(~effective_unlimited)
    opening_unlimited = opening_base.where(effective_unlimited)

    def _opening_agg(stmt):
        sub = stmt.subquery()
        return db.execute(
            select(
                func.count(),
                func.coalesce(func.sum(sub.c.balance_after), 0),
                func.coalesce(func.sum(sub.c.debt_after), 0),
            )
        ).one()

    opening_count, opening_stars, opening_debt = _opening_agg(opening_base)
    fin_count, fin_stars, fin_debt = _opening_agg(opening_finite)
    unl_count, unl_stars, unl_debt = _opening_agg(opening_unlimited)

    def _sum_signed(types: tuple[str, ...], *, purchases_only: bool = False) -> int:
        stmt = select(func.coalesce(func.sum(StarsWalletTransaction.amount_signed), 0)).where(
            StarsWalletTransaction.txn_type.in_(types),
            admin_analytics._in_range(
                StarsWalletTransaction.created_at, range_start, range_end
            ),
        )
        if purchases_only:
            stmt = stmt.where(StarsWalletTransaction.related_purchase_id.is_not(None))
        stmt = _apply_user_audience(stmt, audience)
        return int(db.scalar(stmt) or 0)

    def _sum_charged(types: tuple[str, ...]) -> int:
        stmt = select(func.coalesce(func.sum(StarsWalletTransaction.charged_amount), 0)).where(
            StarsWalletTransaction.txn_type.in_(types),
            admin_analytics._in_range(
                StarsWalletTransaction.created_at, range_start, range_end
            ),
        )
        stmt = _apply_user_audience(stmt, audience)
        return int(db.scalar(stmt) or 0)

    purchased = _sum_signed(("credit",), purchases_only=True)
    earned = _sum_signed(("reward",))
    granted = _sum_signed(("grant",))
    consumed = _sum_charged(("debit",))
    refunded = _sum_signed(("cancel_refund",))
    clawed = _sum_signed(("clawback",))
    restored = _sum_signed(("restore",))

    type_rows = db.execute(
        _apply_user_audience(
            select(
                StarsWalletTransaction.txn_type,
                func.count(),
                func.coalesce(func.sum(StarsWalletTransaction.amount_signed), 0),
            )
            .where(
                StarsWalletTransaction.txn_type != "opening_balance",
                admin_analytics._in_range(
                    StarsWalletTransaction.created_at, range_start, range_end
                ),
            )
            .group_by(StarsWalletTransaction.txn_type),
            audience,
        )
    ).all()
    by_type = {
        str(t): {
            "count": int(c),
            "amount_signed": int(s),
            "label": _txn_type_label(str(t)),
        }
        for t, c, s in type_rows
    }

    # Prefer AIJob.job_type evidence so Fashion Magic ≠ Try On Person.
    feature_key_expr = case(
        (AIJob.job_type == "sketch_polish", "fashion_magic"),
        (AIJob.job_type == "personal_try_on", "try_on_person"),
        (AIJob.job_type == "fitting_room_try_on", "fitting_room"),
        (AIJob.job_type == "personal_croquis_generate", "croquis"),
        else_=func.coalesce(StarsWalletTransaction.feature, "unspecified"),
    )

    feat_stmt = (
        select(
            feature_key_expr.label("feature_key"),
            func.coalesce(func.sum(StarsWalletTransaction.charged_amount), 0),
            func.count(),
        )
        .select_from(StarsWalletTransaction)
        .outerjoin(AIJob, AIJob.id == StarsWalletTransaction.related_ai_job_id)
        .where(
            StarsWalletTransaction.txn_type == "debit",
            admin_analytics._in_range(
                StarsWalletTransaction.created_at, range_start, range_end
            ),
        )
        .group_by(feature_key_expr)
    )
    feat_stmt = _apply_user_audience(feat_stmt, audience)
    feat_rows = db.execute(feat_stmt).all()
    by_feature = {
        str(f): {
            "consumed": int(amt),
            "debit_count": int(cnt),
            "label": _feature_label(str(f)),
        }
        for f, amt, cnt in feat_rows
    }

    exempt_stmt = select(
        func.count(),
        func.coalesce(func.sum(StarsWalletTransaction.advertised_cost), 0),
    ).where(
        StarsWalletTransaction.txn_type == "exemption",
        admin_analytics._in_range(
            StarsWalletTransaction.created_at, range_start, range_end
        ),
    )
    exempt_stmt = _apply_user_audience(exempt_stmt, audience)
    exempt_count, exempt_advertised = db.execute(exempt_stmt).one()

    alerts_summary = integrity_alerts(
        db, audience=audience, limit=5, include_samples=False
    )

    return {
        "generated_at": _utcnow().isoformat(),
        "timezone_reporting": "Asia/Jerusalem",
        "read_only": True,
        "accounting_basis": _ACCOUNTING_NOTE,
        "not_included": [
            "store_proceeds_usd",
            "catalog_list_price_usd",
            "openai_provider_invoices",
            "fashn_provider_invoices",
            "payment_tokens",
        ],
        "range": {
            "key": resolved_key,
            "start": _iso(range_start),
            "end": _iso(range_end),
        },
        "audience": audience,
        "snapshot": {
            "outstanding_stars": outstanding,
            "reserved_stars": reserved,
            "available_stars": available,
            "refund_debt": debt,
            "finite_wallets": finite,
            "unlimited_wallets": unlimited,
            "unlimited_basis": "effective_including_finite_override",
            "period": "snapshot",
            "kind": "exact",
        },
        "opening_balances": {
            "users": int(opening_count or 0),
            "stars": int(opening_stars or 0),
            "debt": int(opening_debt or 0),
            "finite": {
                "users": int(fin_count or 0),
                "stars": int(fin_stars or 0),
                "debt": int(fin_debt or 0),
            },
            "unlimited": {
                "users": int(unl_count or 0),
                "stars": int(unl_stars or 0),
                "debt": int(unl_debt or 0),
            },
            "kind": "exact",
            "note": (
                "Migration 050 opening_balance rows only — pre-P4 spend is not reconstructed. "
                "Finite vs unlimited uses effective privileges (finite override emails win)."
            ),
        },
        "movements_in_range": {
            "kind": "exact",
            "excludes_opening_balances": True,
            "purchased": purchased,
            "earned": earned,
            "granted": granted,
            "consumed": consumed,
            "refunded_cancel": refunded,
            "clawed_back": clawed,
            "restored": restored,
            "exemptions": {
                "count": int(exempt_count or 0),
                "advertised_cost": int(exempt_advertised or 0),
            },
            "by_txn_type": by_type,
            "by_feature": by_feature,
        },
        "integrity": {
            "alert_counts": alerts_summary.get("counts") or {},
            "severity": alerts_summary.get("severity") or "ok",
            "read_only": True,
            "auto_correct": False,
        },
        "current_prices": ai_stars.cost_catalog(),
    }


def list_transactions(
    db: Session,
    *,
    audience: str = "customers",
    txn_type: str | None = None,
    feature: str | None = None,
    q: str | None = None,
    include_opening: bool = True,
    limit: int = 25,
    offset: int = 0,
) -> dict[str, Any]:
    audience = admin_analytics.parse_audience(audience)
    limit = max(1, min(200, int(limit)))
    offset = max(0, int(offset))

    stmt = select(StarsWalletTransaction)
    count_stmt = select(func.count()).select_from(StarsWalletTransaction)
    stmt = _apply_user_audience(stmt, audience)
    count_stmt = _apply_user_audience(count_stmt, audience)

    if not include_opening:
        stmt = stmt.where(StarsWalletTransaction.txn_type != "opening_balance")
        count_stmt = count_stmt.where(
            StarsWalletTransaction.txn_type != "opening_balance"
        )
    if txn_type:
        t = txn_type.strip()
        stmt = stmt.where(StarsWalletTransaction.txn_type == t)
        count_stmt = count_stmt.where(StarsWalletTransaction.txn_type == t)
    if feature:
        f = feature.strip()
        # Accept friendly keys: fashion_magic / try_on_person map via job evidence
        # plus legacy ledger feature values.
        if f in ("fashion_magic", "try_on_person"):
            job_type = (
                "sketch_polish" if f == "fashion_magic" else "personal_try_on"
            )
            job_ids = select(AIJob.id).where(AIJob.job_type == job_type)
            filt = or_(
                StarsWalletTransaction.related_ai_job_id.in_(job_ids),
                and_(
                    StarsWalletTransaction.related_ai_job_id.is_(None),
                    StarsWalletTransaction.feature == "magic",
                )
                if f == "fashion_magic"
                else StarsWalletTransaction.related_ai_job_id.in_(job_ids),
            )
            stmt = stmt.where(filt)
            count_stmt = count_stmt.where(filt)
        else:
            stmt = stmt.where(StarsWalletTransaction.feature == f)
            count_stmt = count_stmt.where(StarsWalletTransaction.feature == f)
    needle = (q or "").strip()
    if needle:
        like = f"%{needle}%"
        user_match = select(User.id).where(
            or_(User.email.ilike(like), User.username.ilike(like))
        )
        filt = or_(
            StarsWalletTransaction.idempotency_key.ilike(like),
            StarsWalletTransaction.logical_operation_id.ilike(like),
            StarsWalletTransaction.reason.ilike(like),
            StarsWalletTransaction.user_id.in_(user_match),
        )
        stmt = stmt.where(filt)
        count_stmt = count_stmt.where(filt)

    total = int(db.scalar(count_stmt) or 0)
    rows = db.scalars(
        stmt.order_by(
            StarsWalletTransaction.created_at.desc(),
            StarsWalletTransaction.wallet_revision_after.desc(),
        )
        .limit(limit)
        .offset(offset)
    ).all()
    user_ids = {r.user_id for r in rows}
    users = {
        u.id: u
        for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
    } if user_ids else {}
    job_ids = {r.related_ai_job_id for r in rows if r.related_ai_job_id}
    jobs = {
        j.id: j
        for j in db.scalars(select(AIJob).where(AIJob.id.in_(job_ids))).all()
    } if job_ids else {}
    items = []
    for row in rows:
        owner = users.get(row.user_id)
        job = jobs.get(row.related_ai_job_id) if row.related_ai_job_id else None
        items.append(
            _txn_public(
                row,
                job_type=job.job_type if job else None,
                username=owner.username if owner else None,
                email=owner.email if owner else None,
            )
        )
    return {
        "items": items,
        "total": total,
        "limit": limit,
        "offset": offset,
        "has_more": offset + len(items) < total,
        "include_opening": include_opening,
        "read_only": True,
        "labels": {
            "txn_types": _TXN_TYPE_LABELS,
            "features": _FEATURE_LABELS,
        },
    }


def find_user_for_wallet_lookup(db: Session, q: str) -> User | None:
    """Resolve a wallet lookup query to a single user (UUID, exact, then contains)."""
    needle = (q or "").strip()
    if not needle:
        return None
    try:
        uid = uuid.UUID(needle)
    except ValueError:
        uid = None
    if uid is not None:
        return db.get(User, uid)

    exact = db.scalar(
        select(User)
        .where(
            or_(
                func.lower(User.username) == needle.lower(),
                func.lower(User.email) == needle.lower(),
            )
        )
        .limit(1)
    )
    if exact is not None:
        return exact

    like = f"%{needle}%"
    return db.scalar(
        select(User)
        .where(or_(User.username.ilike(like), User.email.ilike(like)))
        .order_by(User.username.asc())
        .limit(1)
    )


def user_wallet_integrity(db: Session, user_id: uuid.UUID) -> dict[str, Any] | None:
    user = db.get(User, user_id)
    if user is None:
        return None
    last = db.scalar(
        select(StarsWalletTransaction)
        .where(StarsWalletTransaction.user_id == user.id)
        .order_by(
            StarsWalletTransaction.wallet_revision_after.desc(),
            StarsWalletTransaction.created_at.desc(),
        )
        .limit(1)
    )
    opening = db.scalar(
        select(StarsWalletTransaction)
        .where(
            StarsWalletTransaction.user_id == user.id,
            StarsWalletTransaction.txn_type == "opening_balance",
        )
        .limit(1)
    )
    held = int(
        db.scalar(
            select(func.coalesce(func.sum(StarsWalletReservation.amount), 0)).where(
                StarsWalletReservation.user_id == user.id,
                StarsWalletReservation.status == "held",
            )
        )
        or 0
    )
    match = True
    mismatch_detail = None
    if last is None:
        match = False
        mismatch_detail = "no_ledger_rows"
    elif int(last.balance_after or 0) != int(user.ai_stars or 0) or int(
        last.debt_after or 0
    ) != int(getattr(user, "ai_stars_iap_debt", 0) or 0):
        match = False
        mismatch_detail = "wallet_columns_differ_from_last_ledger_row"

    txns = db.scalars(
        select(StarsWalletTransaction)
        .where(StarsWalletTransaction.user_id == user.id)
        .order_by(
            StarsWalletTransaction.wallet_revision_after.desc(),
            StarsWalletTransaction.created_at.desc(),
        )
        .limit(100)
    ).all()
    job_ids = {t.related_ai_job_id for t in txns if t.related_ai_job_id}
    jobs = {
        j.id: j
        for j in db.scalars(select(AIJob).where(AIJob.id.in_(job_ids))).all()
    } if job_ids else {}
    reservations = db.scalars(
        select(StarsWalletReservation)
        .where(StarsWalletReservation.user_id == user.id)
        .order_by(StarsWalletReservation.created_at.desc())
        .limit(50)
    ).all()
    payouts = db.scalars(
        select(StarPayout)
        .where(StarPayout.user_id == user.id)
        .order_by(StarPayout.created_at.desc())
        .limit(50)
    ).all()
    confirmations = db.scalars(
        select(RewardConfirmation)
        .where(RewardConfirmation.user_id == user.id)
        .order_by(RewardConfirmation.created_at.desc())
        .limit(50)
    ).all()
    streak = db.get(LoginStreak, user.id)
    purchases = db.execute(
        select(
            IapPurchase.id,
            IapPurchase.product_id,
            IapPurchase.platform,
            IapPurchase.environment,
            IapPurchase.status,
            IapPurchase.stars_credited,
            IapPurchase.stars_clawed_back,
            IapPurchase.stars_restored,
            IapPurchase.created_at,
        )
        .where(IapPurchase.user_id == user.id)
        .order_by(IapPurchase.created_at.desc())
        .limit(50)
    ).all()

    return {
        "read_only": True,
        "user": {
            "id": str(user.id),
            "username": user.username,
            "email": user.email,
            "classification": getattr(user, "account_classification", None)
            or "UNCLASSIFIED",
            "unlimited": bool(ai_stars.user_has_unlimited_stars(user)),
            "db_unlimited_flag": bool(getattr(user, "ai_stars_unlimited", False)),
            "finite_override": bool(ai_stars.email_has_finite_override(user.email)),
        },
        "wallet": {
            "ai_stars": int(user.ai_stars or 0),
            "ai_stars_iap_debt": int(getattr(user, "ai_stars_iap_debt", 0) or 0),
            "wallet_revision": int(getattr(user, "ai_stars_wallet_revision", 0) or 0),
            "reserved": held,
            "available": max(0, int(user.ai_stars or 0) - held)
            if not ai_stars.user_has_unlimited_stars(user)
            else None,
        },
        "ledger_match": match,
        "mismatch_detail": mismatch_detail,
        "opening_balance": _txn_public(opening) if opening else None,
        "last_txn": _txn_public(
            last,
            job_type=(
                jobs.get(last.related_ai_job_id).job_type
                if last and last.related_ai_job_id and jobs.get(last.related_ai_job_id)
                else None
            ),
        )
        if last
        else None,
        "transactions": [
            _txn_public(
                t,
                job_type=(
                    jobs.get(t.related_ai_job_id).job_type
                    if t.related_ai_job_id and jobs.get(t.related_ai_job_id)
                    else None
                ),
            )
            for t in txns
        ],
        "reservations": [_res_public(r) for r in reservations],
        "rewards": {
            "payouts": [
                {
                    "payout_key": p.payout_key,
                    "amount": int(p.amount or 0),
                    "reason": p.reason,
                    "created_at": _iso(p.created_at),
                }
                for p in payouts
            ],
            "confirmations": [
                {
                    "id": str(c.id),
                    "payout_key": c.payout_key,
                    "reason": c.reason,
                    "stars_amount": int(c.stars_amount or 0),
                    "stars_settled_debt": int(c.stars_settled_debt or 0),
                    "stars_wallet_credit": int(c.stars_wallet_credit or 0),
                    "acknowledged_at": _iso(c.acknowledged_at),
                    "created_at": _iso(c.created_at),
                }
                for c in confirmations
            ],
            "streak": None
            if streak is None
            else {
                "current_streak": int(streak.current_streak or 0),
                "reward_streak": int(getattr(streak, "reward_streak", 0) or 0),
                "last_checkin_date": str(streak.last_checkin_date)
                if streak.last_checkin_date
                else None,
                "last_reward_checkin_date": str(
                    getattr(streak, "last_reward_checkin_date", None)
                )
                if getattr(streak, "last_reward_checkin_date", None)
                else None,
            },
        },
        "purchases": [
            {
                "id": str(pid),
                "product_id": product_id,
                "platform": platform,
                "environment": environment,
                "status": status,
                "stars_credited": int(credited or 0),
                "stars_clawed_back": int(clawed or 0),
                "stars_restored": int(restored or 0),
                "created_at": _iso(created),
            }
            for pid, product_id, platform, environment, status, credited, clawed, restored, created in purchases
        ],
        "omitted_fields": [
            "purchase_token",
            "transaction_id",
            "original_transaction_id",
            "obfuscated_account_id",
            "ledger_meta",
        ],
    }


def rewards_integrity(
    db: Session,
    *,
    audience: str = "customers",
    limit: int = 50,
) -> dict[str, Any]:
    audience = admin_analytics.parse_audience(audience)
    limit = max(1, min(200, int(limit)))
    sample_limit = min(_ALERT_SAMPLE_LIMIT, limit)

    payout_stmt = select(StarPayout).order_by(StarPayout.created_at.desc()).limit(limit)
    payout_stmt = admin_analytics._apply_audience_fk(payout_stmt, StarPayout.user_id, audience)
    payouts = db.scalars(payout_stmt).all()

    conf_stmt = (
        select(RewardConfirmation)
        .order_by(RewardConfirmation.created_at.desc())
        .limit(limit)
    )
    conf_stmt = admin_analytics._apply_audience_fk(
        conf_stmt, RewardConfirmation.user_id, audience
    )
    confirmations = db.scalars(conf_stmt).all()

    payout_keys = select(StarPayout.payout_key)
    payout_keys = admin_analytics._apply_audience_fk(
        payout_keys, StarPayout.user_id, audience
    )
    conf_keys = select(RewardConfirmation.payout_key)
    conf_keys = admin_analytics._apply_audience_fk(
        conf_keys, RewardConfirmation.user_id, audience
    )

    missing_conf_base = select(StarPayout).where(
        StarPayout.payout_key.not_in(conf_keys)
    )
    missing_conf_base = admin_analytics._apply_audience_fk(
        missing_conf_base, StarPayout.user_id, audience
    )
    missing_payout_base = select(RewardConfirmation).where(
        RewardConfirmation.payout_key.not_in(payout_keys)
    )
    missing_payout_base = admin_analytics._apply_audience_fk(
        missing_payout_base, RewardConfirmation.user_id, audience
    )

    conf_cut = _confirmation_cutoff(db)
    if conf_cut is not None:
        missing_conf_actionable_q = missing_conf_base.where(
            StarPayout.created_at >= conf_cut
        )
        missing_conf_historical_q = missing_conf_base.where(
            StarPayout.created_at < conf_cut
        )
    else:
        # Confirmation system never wrote a row — treat all gaps as historical.
        missing_conf_actionable_q = missing_conf_base.where(False)
        missing_conf_historical_q = missing_conf_base

    missing_conf_actionable = _scalar_count(db, missing_conf_actionable_q)
    missing_conf_historical = _scalar_count(db, missing_conf_historical_q)
    missing_payout_count = _scalar_count(db, missing_payout_base)

    missing_conf_samples = db.scalars(
        missing_conf_actionable_q.order_by(StarPayout.created_at.desc()).limit(
            sample_limit
        )
    ).all()
    missing_conf_hist_samples = db.scalars(
        missing_conf_historical_q.order_by(StarPayout.created_at.desc()).limit(
            sample_limit
        )
    ).all()
    missing_payout = db.scalars(
        missing_payout_base.order_by(RewardConfirmation.created_at.desc()).limit(
            sample_limit
        )
    ).all()

    unclaimed = db.execute(
        admin_analytics._apply_audience_fk(
            select(func.count())
            .select_from(CompetitionAward)
            .where(CompetitionAward.claimed_at.is_(None)),
            CompetitionAward.user_id,
            audience,
        )
    ).scalar()

    pending_ack = db.execute(
        admin_analytics._apply_audience_fk(
            select(func.count())
            .select_from(RewardConfirmation)
            .where(RewardConfirmation.acknowledged_at.is_(None)),
            RewardConfirmation.user_id,
            audience,
        )
    ).scalar()

    return {
        "read_only": True,
        "audience": audience,
        "confirmation_system_since": _iso(conf_cut),
        "summary": {
            "unclaimed_weekly_awards": int(unclaimed or 0),
            "unacked_confirmations": int(pending_ack or 0),
            "payouts_missing_confirmation": missing_conf_actionable,
            "payouts_missing_confirmation_historical": missing_conf_historical,
            "confirmations_missing_payout": missing_payout_count,
        },
        "recent_payouts": [
            {
                "payout_key": p.payout_key,
                "user_id": str(p.user_id),
                "amount": int(p.amount or 0),
                "reason": p.reason,
                "created_at": _iso(p.created_at),
            }
            for p in payouts
        ],
        "recent_confirmations": [
            {
                "id": str(c.id),
                "payout_key": c.payout_key,
                "user_id": str(c.user_id),
                "reason": c.reason,
                "stars_amount": int(c.stars_amount or 0),
                "acknowledged": c.acknowledged_at is not None,
                "created_at": _iso(c.created_at),
            }
            for c in confirmations
        ],
        "discrepancies": {
            "payouts_without_confirmation": [
                {
                    "payout_key": p.payout_key,
                    "user_id": str(p.user_id),
                    "amount": int(p.amount or 0),
                    "reason": p.reason,
                    "created_at": _iso(p.created_at),
                    "bucket": "actionable",
                }
                for p in missing_conf_samples
            ],
            "payouts_without_confirmation_historical": [
                {
                    "payout_key": p.payout_key,
                    "user_id": str(p.user_id),
                    "amount": int(p.amount or 0),
                    "reason": p.reason,
                    "created_at": _iso(p.created_at),
                    "bucket": "historical_pre_confirmation_system",
                }
                for p in missing_conf_hist_samples
            ],
            "confirmations_without_payout": [
                {
                    "payout_key": c.payout_key,
                    "user_id": str(c.user_id),
                    "stars_amount": int(c.stars_amount or 0),
                }
                for c in missing_payout
            ],
        },
        "notes": [
            "Actionable payout gaps are only those at/after the first RewardConfirmation row.",
            "Earlier StarPayout rows predate the confirmation system and are listed as historical.",
            "Counts are uncapped; samples are limited for display.",
        ],
        "auto_correct": False,
    }


def integrity_alerts(
    db: Session,
    *,
    audience: str = "all",
    limit: int = 25,
    include_samples: bool = True,
) -> dict[str, Any]:
    audience = admin_analytics.parse_audience(audience)
    limit = max(1, min(_ALERT_SAMPLE_LIMIT, int(limit)))
    samples: dict[str, list[dict[str, Any]]] = {}

    # Last-row mismatch via DISTINCT ON (PostgreSQL).
    last_txn = (
        select(
            StarsWalletTransaction.user_id.label("uid"),
            StarsWalletTransaction.balance_after,
            StarsWalletTransaction.debt_after,
            StarsWalletTransaction.wallet_revision_after,
        )
        .distinct(StarsWalletTransaction.user_id)
        .order_by(
            StarsWalletTransaction.user_id,
            StarsWalletTransaction.wallet_revision_after.desc(),
            StarsWalletTransaction.created_at.desc(),
        )
        .subquery()
    )
    mismatch_q = (
        select(
            User.id,
            User.username,
            User.email,
            User.ai_stars,
            User.ai_stars_iap_debt,
            last_txn.c.balance_after,
            last_txn.c.debt_after,
        )
        .join(last_txn, last_txn.c.uid == User.id)
        .where(
            or_(
                last_txn.c.balance_after.is_distinct_from(User.ai_stars),
                last_txn.c.debt_after.is_distinct_from(
                    func.coalesce(User.ai_stars_iap_debt, 0)
                ),
            )
        )
    )
    mismatch_q = admin_analytics._apply_audience_fk(mismatch_q, User.id, audience)
    mismatch_rows = db.execute(mismatch_q.limit(limit)).all()
    mismatch_count = _scalar_count(db, mismatch_q)

    dup_q = (
        select(
            StarsWalletTransaction.user_id,
            StarsWalletTransaction.logical_operation_id,
            StarsWalletTransaction.txn_type,
            func.count().label("n"),
        )
        .where(
            StarsWalletTransaction.txn_type == "debit",
            StarsWalletTransaction.logical_operation_id.is_not(None),
            StarsWalletTransaction.logical_operation_id != "",
        )
        .group_by(
            StarsWalletTransaction.user_id,
            StarsWalletTransaction.logical_operation_id,
            StarsWalletTransaction.txn_type,
        )
        .having(func.count() > 1)
    )
    dup_q = _apply_user_audience(dup_q, audience)
    dup_rows = db.execute(dup_q.limit(limit)).all()
    dup_count = _scalar_count(db, dup_q)

    stale_cut = _utcnow() - timedelta(seconds=_STALE_HOLD_SECONDS)
    stale_q = select(StarsWalletReservation).where(
        StarsWalletReservation.status == "held",
        StarsWalletReservation.created_at < stale_cut,
    )
    stale_q = _apply_user_audience(stale_q, audience, StarsWalletReservation.user_id)
    stale_rows = db.scalars(
        stale_q.order_by(StarsWalletReservation.created_at.asc()).limit(limit)
    ).all()
    stale_count = int(
        db.scalar(
            select(func.count()).select_from(
                _apply_user_audience(
                    select(StarsWalletReservation.id).where(
                        StarsWalletReservation.status == "held",
                        StarsWalletReservation.created_at < stale_cut,
                    ),
                    audience,
                    StarsWalletReservation.user_id,
                ).subquery()
            )
        )
        or 0
    )

    cutoff = _opening_cutoff(db)
    unpaid_conds = [
        AIJob.job_type.in_(_BILLABLE_JOB_TYPES),
        AIJob.status == "completed",
        or_(
            AIJob.result_data["stars_debited"].astext.is_(None),
            AIJob.result_data["stars_debited"].astext != "true",
        ),
    ]
    stamped_or_p4 = or_(
        AIJob.input_data["stars_reservation_key"].astext.is_not(None),
        AIJob.input_data["stars_reservation_key"].astext != "",
    )
    if cutoff is not None:
        stamped_or_p4 = or_(stamped_or_p4, AIJob.created_at >= cutoff)
    unpaid_q = select(AIJob).where(and_(*unpaid_conds, stamped_or_p4))
    unpaid_q = admin_analytics._apply_audience_fk(unpaid_q, AIJob.user_id, audience)
    unpaid_rows = db.scalars(
        unpaid_q.order_by(AIJob.updated_at.desc()).limit(limit)
    ).all()
    unpaid_count = _scalar_count(db, unpaid_q)

    # Completed techpack runs with P4 stamp and no debit marker.
    pdf_unpaid_q = select(TechpackAIRun).where(
        TechpackAIRun.status == "completed",
        or_(
            TechpackAIRun.request["stars_debited"].astext.is_(None),
            TechpackAIRun.request["stars_debited"].astext != "true",
        ),
        TechpackAIRun.request["stars_reservation_key"].astext.is_not(None),
    )
    pdf_unpaid_q = admin_analytics._apply_audience_fk(
        pdf_unpaid_q, TechpackAIRun.user_id, audience
    )
    pdf_unpaid = db.scalars(
        pdf_unpaid_q.order_by(TechpackAIRun.updated_at.desc()).limit(limit)
    ).all()
    pdf_unpaid_count = _scalar_count(db, pdf_unpaid_q)

    orphan_iap_base = admin_analytics._apply_audience_fk(
        select(
            IapPurchase.id,
            IapPurchase.user_id,
            IapPurchase.product_id,
            IapPurchase.status,
            IapPurchase.stars_credited,
            IapPurchase.created_at,
            IapPurchase.environment,
        ).where(
            IapPurchase.stars_credited > 0,
            IapPurchase.id.not_in(
                select(StarsWalletTransaction.related_purchase_id).where(
                    StarsWalletTransaction.related_purchase_id.is_not(None)
                )
            ),
        ),
        IapPurchase.user_id,
        audience,
    )
    if cutoff is not None:
        orphan_actionable_q = orphan_iap_base.where(IapPurchase.created_at >= cutoff)
        orphan_historical_q = orphan_iap_base.where(IapPurchase.created_at < cutoff)
    else:
        orphan_actionable_q = orphan_iap_base.where(False)
        orphan_historical_q = orphan_iap_base

    orphan_iap = db.execute(
        orphan_actionable_q.order_by(IapPurchase.created_at.desc()).limit(limit)
    ).all()
    orphan_iap_hist = db.execute(
        orphan_historical_q.order_by(IapPurchase.created_at.desc()).limit(limit)
    ).all()
    orphan_iap_count = _scalar_count(db, orphan_actionable_q)
    orphan_iap_hist_count = _scalar_count(db, orphan_historical_q)

    if include_samples:
        samples["ledger_mismatches"] = [
            {
                "user_id": str(uid),
                "username": uname,
                "email": email,
                "wallet_stars": int(bal or 0),
                "wallet_debt": int(debt or 0),
                "ledger_stars": int(lbal or 0),
                "ledger_debt": int(ldebt or 0),
            }
            for uid, uname, email, bal, debt, lbal, ldebt in mismatch_rows
        ]
        samples["duplicate_debits"] = [
            {
                "user_id": str(uid),
                "logical_operation_id": lop,
                "txn_type": ttype,
                "count": int(n),
            }
            for uid, lop, ttype, n in dup_rows
        ]
        samples["stale_reservations"] = [_res_public(r) for r in stale_rows]
        samples["unpaid_completed_jobs"] = [
            {
                "id": str(j.id),
                "user_id": str(j.user_id),
                "job_type": j.job_type,
                "job_type_label": _feature_label(
                    _JOB_TYPE_TO_FEATURE.get(j.job_type or "", j.job_type or "")
                ),
                "status": j.status,
                "created_at": _iso(j.created_at),
            }
            for j in unpaid_rows
        ]
        samples["unpaid_completed_pdf"] = [
            {
                "id": str(r.id),
                "user_id": str(r.user_id),
                "status": r.status,
            }
            for r in pdf_unpaid
        ]
        samples["purchases_without_ledger"] = [
            {
                "purchase_id": str(pid),
                "user_id": str(uid),
                "product_id": product_id,
                "status": status,
                "stars_credited": int(credited or 0),
                "created_at": _iso(created),
                "environment": environment,
                "bucket": "actionable",
            }
            for pid, uid, product_id, status, credited, created, environment in orphan_iap
        ]
        samples["purchases_without_ledger_historical"] = [
            {
                "purchase_id": str(pid),
                "user_id": str(uid),
                "product_id": product_id,
                "status": status,
                "stars_credited": int(credited or 0),
                "created_at": _iso(created),
                "environment": environment,
                "bucket": "historical_pre_p4",
            }
            for pid, uid, product_id, status, credited, created, environment in orphan_iap_hist
        ]

    counts = {
        "ledger_mismatches": mismatch_count,
        "duplicate_debits": dup_count,
        "stale_reservations": stale_count,
        "unpaid_completed_jobs": unpaid_count,
        "unpaid_completed_pdf": pdf_unpaid_count,
        "purchases_without_ledger": orphan_iap_count,
        "purchases_without_ledger_historical": orphan_iap_hist_count,
    }
    actionable_total = (
        mismatch_count
        + dup_count
        + stale_count
        + unpaid_count
        + pdf_unpaid_count
        + orphan_iap_count
    )
    severity = (
        "ok"
        if actionable_total == 0
        else ("warn" if actionable_total < 10 else "alert")
    )
    return {
        "read_only": True,
        "auto_correct": False,
        "audience": audience,
        "severity": severity,
        "counts": counts,
        "samples": samples if include_samples else {},
        "sample_limit": limit,
        "counts_uncapped": True,
        "p4_opening_since": _iso(cutoff),
        "notes": [
            "Alerts are observational. Do not auto-adjust wallets from this panel.",
            "Unpaid jobs are limited to P4-stamped or post-opening-balance work.",
            "Purchases without ledger: actionable = at/after P4 opening cutover; "
            "historical = pre-P4 credits already absorbed into opening balances.",
            "Counts are full totals; samples are capped for display.",
            "Purchase tokens and store credentials are omitted.",
        ],
    }


def metric_dictionary_entries() -> list[dict[str, Any]]:
    return [
        {
            "id": "stars_integrity.outstanding",
            "name": "Outstanding Stars (finite wallets)",
            "definition": (
                "Sum of users.ai_stars for wallets that are effectively finite "
                "(finite override emails win over unlimited flag/list)."
            ),
            "source": "users.ai_stars",
            "kind": "exact",
            "period": "snapshot",
            "audience_scoped": True,
        },
        {
            "id": "stars_integrity.reserved",
            "name": "Reserved Stars",
            "definition": "Sum of held reservation amounts (P4).",
            "source": "stars_wallet_reservations",
            "kind": "exact",
            "period": "snapshot",
            "audience_scoped": True,
        },
        {
            "id": "stars_integrity.opening_balances",
            "name": "Opening balances (migration 050)",
            "definition": (
                "Preserved pre-P4 wallets, split into finite vs effective-unlimited. "
                "Not historical spend reconstruction."
            ),
            "source": "stars_wallet_transactions.opening_balance",
            "kind": "exact",
            "period": "cutover",
            "audience_scoped": True,
        },
        {
            "id": "stars_integrity.consumed",
            "name": "Stars consumed (post-migration)",
            "definition": (
                "Sum of debit charged_amount in range. Opening rows excluded. "
                "Fashion Magic vs Try On Person uses AIJob.job_type when linked."
            ),
            "source": "stars_wallet_transactions + ai_jobs",
            "kind": "exact",
            "period": "range",
            "audience_scoped": True,
        },
    ]
