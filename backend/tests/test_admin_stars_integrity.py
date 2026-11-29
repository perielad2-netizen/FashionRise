"""P5 Admin Stars & Reward Integrity — read-only APIs (no wallet mutations)."""

from __future__ import annotations

import json
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.db.session import get_db
from app.main import app
from app.models.ai_job import AIJob
from app.models.iap_purchase import STATUS_ACTIVE, IapPurchase
from app.models.stars_wallet import StarsWalletReservation, StarsWalletTransaction
from app.models.user import User


@pytest.fixture()
def client(db_session: Session):
    def _override():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.pop(get_db, None)


def _user(
    db: Session,
    *,
    username: str,
    is_admin: bool = False,
    classification: str = "CUSTOMER",
    ai_stars: int = 100,
    debt: int = 0,
    unlimited: bool = False,
) -> User:
    u = User(
        id=uuid.uuid4(),
        email=f"{username}@example.com",
        username=username,
        hashed_password=hash_password("Password123!"),
        is_active=True,
        is_admin=is_admin,
        ai_stars=ai_stars,
        ai_stars_iap_debt=debt,
        ai_stars_unlimited=unlimited,
        ai_stars_wallet_revision=1,
        account_classification=classification,
    )
    db.add(u)
    db.flush()
    return u


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(str(user.id))}"}


def _txn(
    db: Session,
    user: User,
    *,
    txn_type: str,
    amount_signed: int,
    balance_after: int,
    revision: int,
    feature: str | None = None,
    charged: int | None = None,
    advertised: int | None = None,
    purchase_id: uuid.UUID | None = None,
    logical: str | None = None,
    reason: str | None = None,
    debt_after: int = 0,
) -> StarsWalletTransaction:
    row = StarsWalletTransaction(
        user_id=user.id,
        txn_type=txn_type,
        feature=feature,
        amount_signed=amount_signed,
        advertised_cost=advertised,
        charged_amount=charged,
        balance_before=balance_after - amount_signed,
        balance_after=balance_after,
        debt_before=0,
        debt_after=debt_after,
        wallet_revision_after=revision,
        logical_operation_id=logical,
        idempotency_key=f"{txn_type}-{uuid.uuid4()}",
        related_purchase_id=purchase_id,
        reason=reason,
    )
    db.add(row)
    db.flush()
    return row


def test_integrity_forbidden_for_non_admin(client: TestClient, db_session: Session):
    u = _user(db_session, username="shopper")
    db_session.commit()
    r = client.get("/api/v1/admin/stars/integrity/overview", headers=_auth(u))
    assert r.status_code == 403


def test_overview_separates_opening_from_movements(client: TestClient, db_session: Session):
    admin = _user(db_session, username="yanivprbk", is_admin=True, classification="OWNER")
    cust = _user(db_session, username="cust_p5", ai_stars=90, classification="CUSTOMER")
    _txn(db_session, cust, txn_type="opening_balance", amount_signed=100, balance_after=100, revision=1)
    purchase_id = uuid.uuid4()
    _txn(
        db_session,
        cust,
        txn_type="credit",
        amount_signed=50,
        balance_after=150,
        revision=2,
        purchase_id=purchase_id,
    )
    _txn(
        db_session,
        cust,
        txn_type="debit",
        amount_signed=-10,
        balance_after=140,
        revision=3,
        feature="magic",
        charged=10,
        advertised=10,
        logical="job-1",
    )
    _txn(
        db_session,
        cust,
        txn_type="reward",
        amount_signed=5,
        balance_after=145,
        revision=4,
        reason="streak",
    )
    db_session.commit()

    r = client.get(
        "/api/v1/admin/stars/integrity/overview",
        params={"audience": "customers", "range": "all_time"},
        headers=_auth(admin),
    )
    assert r.status_code == 200
    body = r.json()
    assert body["read_only"] is True
    assert body["integrity"]["auto_correct"] is False
    assert body["opening_balances"]["stars"] == 100
    assert body["opening_balances"]["users"] == 1
    assert body["movements_in_range"]["excludes_opening_balances"] is True
    assert body["movements_in_range"]["purchased"] == 50
    assert body["movements_in_range"]["consumed"] == 10
    assert body["movements_in_range"]["earned"] == 5
    assert body["movements_in_range"]["by_feature"]["magic"]["consumed"] == 10
    assert "store_proceeds_usd" in body["not_included"]
    assert "payment_tokens" in body["not_included"]


def test_transactions_search_and_hide_opening(client: TestClient, db_session: Session):
    admin = _user(db_session, username="yanivprbk", is_admin=True, classification="OWNER")
    cust = _user(db_session, username="finder", classification="CUSTOMER")
    _txn(db_session, cust, txn_type="opening_balance", amount_signed=20, balance_after=20, revision=1)
    _txn(
        db_session,
        cust,
        txn_type="debit",
        amount_signed=-5,
        balance_after=15,
        revision=2,
        feature="fabric",
        charged=5,
        reason="fabric save",
    )
    db_session.commit()

    hidden = client.get(
        "/api/v1/admin/stars/integrity/transactions",
        params={"audience": "customers", "include_opening": False},
        headers=_auth(admin),
    )
    assert hidden.status_code == 200
    types = {row["txn_type"] for row in hidden.json()["items"]}
    assert "opening_balance" not in types
    assert "debit" in types

    found = client.get(
        "/api/v1/admin/stars/integrity/transactions",
        params={"audience": "all", "q": "finder"},
        headers=_auth(admin),
    )
    assert found.status_code == 200
    assert found.json()["total"] >= 1


def test_user_wallet_omits_purchase_token_and_flags_mismatch(
    client: TestClient, db_session: Session
):
    admin = _user(db_session, username="yanivprbk", is_admin=True, classification="OWNER")
    cust = _user(db_session, username="wallet_user", ai_stars=999, classification="CUSTOMER")
    _txn(db_session, cust, txn_type="opening_balance", amount_signed=10, balance_after=10, revision=1)
    purchase = IapPurchase(
        user_id=cust.id,
        platform="ios",
        product_id="stars_50",
        transaction_id="txn-secret-123",
        original_transaction_id="orig-secret",
        purchase_token="tok_should_never_leak",
        obfuscated_account_id="obf-secret",
        environment="Production",
        status=STATUS_ACTIVE,
        stars_credited=50,
    )
    db_session.add(purchase)
    db_session.commit()

    r = client.get(
        f"/api/v1/admin/stars/integrity/users/{cust.id}",
        headers=_auth(admin),
    )
    assert r.status_code == 200
    body = r.json()
    raw = json.dumps(body)
    assert "tok_should_never_leak" not in raw
    assert "txn-secret-123" not in raw
    assert "orig-secret" not in raw
    assert "obf-secret" not in raw
    assert "purchase_token" in body["omitted_fields"]
    assert body["ledger_match"] is False
    assert body["mismatch_detail"] == "wallet_columns_differ_from_last_ledger_row"
    assert body["read_only"] is True


def test_alerts_detect_stale_hold_unpaid_job_and_duplicate(
    client: TestClient, db_session: Session
):
    admin = _user(db_session, username="yanivprbk", is_admin=True, classification="OWNER")
    cust = _user(db_session, username="alert_user", ai_stars=40, classification="CUSTOMER")
    _txn(db_session, cust, txn_type="opening_balance", amount_signed=40, balance_after=40, revision=1)
    _txn(
        db_session,
        cust,
        txn_type="debit",
        amount_signed=-10,
        balance_after=30,
        revision=2,
        charged=10,
        logical="dup-op",
        feature="magic",
    )
    _txn(
        db_session,
        cust,
        txn_type="debit",
        amount_signed=-10,
        balance_after=20,
        revision=3,
        charged=10,
        logical="dup-op",
        feature="magic",
    )
    stale = StarsWalletReservation(
        user_id=cust.id,
        feature="fitting_room",
        amount=20,
        status="held",
        idempotency_key=f"held-{uuid.uuid4()}",
        logical_operation_id="stale-1",
    )
    db_session.add(stale)
    db_session.flush()
    db_session.execute(
        update(StarsWalletReservation)
        .where(StarsWalletReservation.id == stale.id)
        .values(created_at=datetime.now(timezone.utc) - timedelta(hours=5))
    )
    job = AIJob(
        user_id=cust.id,
        job_type="personal_try_on",
        status="completed",
        input_data={"stars_reservation_key": "rk-unpaid", "feature": "try_on"},
        result_data={"stars_debited": False},
    )
    db_session.add(job)
    db_session.commit()

    r = client.get(
        "/api/v1/admin/stars/integrity/alerts",
        params={"audience": "customers"},
        headers=_auth(admin),
    )
    assert r.status_code == 200
    body = r.json()
    assert body["read_only"] is True
    assert body["auto_correct"] is False
    assert body["counts"]["duplicate_debits"] >= 1
    assert body["counts"]["stale_reservations"] >= 1
    assert body["counts"]["unpaid_completed_jobs"] >= 1


def test_integrity_does_not_mutate_wallet(client: TestClient, db_session: Session):
    admin = _user(db_session, username="yanivprbk", is_admin=True, classification="OWNER")
    cust = _user(db_session, username="frozen", ai_stars=77, classification="CUSTOMER")
    _txn(db_session, cust, txn_type="opening_balance", amount_signed=77, balance_after=77, revision=1)
    db_session.commit()
    client.get("/api/v1/admin/stars/integrity/overview", headers=_auth(admin))
    client.get("/api/v1/admin/stars/integrity/alerts", headers=_auth(admin))
    client.get("/api/v1/admin/stars/integrity/rewards", headers=_auth(admin))
    db_session.refresh(cust)
    assert cust.ai_stars == 77
    assert cust.ai_stars_wallet_revision == 1
