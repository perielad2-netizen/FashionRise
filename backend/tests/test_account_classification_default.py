"""New accounts default to CUSTOMER; unclassified backfill leaves other classes."""

from __future__ import annotations

import uuid

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models.account_classification_event import AccountClassificationEvent
from app.models.user import User
from app.core.security import hash_password
from app.services import google_oauth
from tests.auth_test_helpers import register_with_invite


def test_orm_user_defaults_to_customer(db_session: Session):
    user = User(
        email="orm-default@example.com",
        username="orm_default_user",
        hashed_password=hash_password("StrongPass123!"),
    )
    db_session.add(user)
    db_session.flush()
    assert user.account_classification == "CUSTOMER"


def test_invite_register_classifies_customer(client, db_session: Session):
    register_with_invite(
        client,
        db_session,
        "invite-cust@example.com",
        "invite_cust_user",
    )
    user = db_session.query(User).filter(User.username == "invite_cust_user").one()
    assert user.account_classification == "CUSTOMER"


def test_public_register_classifies_customer(client, db_session: Session, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("REGISTRATION_MODE", "public")
    monkeypatch.setenv("EMAIL_VERIFICATION_REQUIRED", "false")
    get_settings.cache_clear()
    try:
        r = client.post(
            "/api/v1/auth/register",
            json={
                "email": "public-cust@example.com",
                "username": "public_cust_user",
                "password": "StrongPass123!",
            },
        )
        assert r.status_code == 200, r.text
    finally:
        get_settings.cache_clear()
    user = db_session.query(User).filter(User.username == "public_cust_user").one()
    assert user.account_classification == "CUSTOMER"


def test_google_register_classifies_customer(db_session: Session, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("GOOGLE_OAUTH_CLIENT_ID", "test-client-id.apps.googleusercontent.com")
    monkeypatch.setenv("GOOGLE_OAUTH_CLIENT_SECRET", "test-client-secret")
    monkeypatch.setenv(
        "GOOGLE_OAUTH_REDIRECT_URI",
        "https://fashionrise.app/api/v1/auth/google/callback",
    )
    monkeypatch.setenv("PUBLIC_APP_URL", "https://fashionrise.app")
    monkeypatch.setenv("GOOGLE_OAUTH_AUTO_REGISTER", "true")
    get_settings.cache_clear()
    try:
        user = google_oauth.upsert_google_user(
            db_session,
            userinfo={
                "email": "google-cust@gmail.com",
                "email_verified": True,
                "name": "Google Cust",
                "sub": "google-sub-cust",
            },
        )
    finally:
        get_settings.cache_clear()
    assert user.account_classification == "CUSTOMER"


def test_unclassified_backfill_promotes_only_unclassified(db_session: Session):
    unclassified = User(
        id=uuid.uuid4(),
        email="still-open@example.com",
        username="still_open_user",
        hashed_password=hash_password("StrongPass123!"),
        account_classification="UNCLASSIFIED",
    )
    qa = User(
        id=uuid.uuid4(),
        email="qa-keep@example.com",
        username="qa_keep_user",
        hashed_password=hash_password("StrongPass123!"),
        account_classification="QA_AUTOMATION",
    )
    db_session.add_all([unclassified, qa])
    db_session.flush()

    db_session.execute(
        text(
            """
            INSERT INTO account_classification_events (
                id, user_id, actor_id, from_classification, to_classification,
                reason, note, created_at
            )
            SELECT
                gen_random_uuid(),
                id,
                NULL,
                'UNCLASSIFIED',
                'CUSTOMER',
                'Owner policy: unclassified accounts default to CUSTOMER',
                NULL,
                NOW()
            FROM users
            WHERE account_classification = 'UNCLASSIFIED'
            """
        )
    )
    db_session.execute(
        text(
            """
            UPDATE users
            SET
                account_classification = 'CUSTOMER',
                account_classification_updated_at = NOW()
            WHERE account_classification = 'UNCLASSIFIED'
            """
        )
    )
    db_session.flush()
    db_session.refresh(unclassified)
    db_session.refresh(qa)

    assert unclassified.account_classification == "CUSTOMER"
    assert qa.account_classification == "QA_AUTOMATION"
    events = (
        db_session.query(AccountClassificationEvent)
        .filter(AccountClassificationEvent.user_id == unclassified.id)
        .all()
    )
    assert len(events) == 1
    assert events[0].from_classification == "UNCLASSIFIED"
    assert events[0].to_classification == "CUSTOMER"
    qa_events = (
        db_session.query(AccountClassificationEvent)
        .filter(AccountClassificationEvent.user_id == qa.id)
        .all()
    )
    assert qa_events == []
