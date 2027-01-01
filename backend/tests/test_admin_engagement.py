"""Admin engagement analytics stay aggregate and audience-scoped."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.security import create_access_token, hash_password
from app.db.session import get_db
from app.main import app
from app.models.ai_job import AIJob
from app.models.gallery_comment import GalleryComment
from app.models.gallery_item import GalleryItem
from app.models.gallery_like import GalleryLike
from app.models.rating import Rating
from app.models.user import User

import pytest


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


def _user(db: Session, username: str, classification: str = "CUSTOMER") -> User:
    user = User(
        id=uuid.uuid4(),
        email=f"{username}@example.com",
        username=username,
        hashed_password=hash_password("Password123!"),
        is_active=True,
        is_admin=username == "yanivprbk",
        account_classification=classification,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _auth(user: User) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(str(user.id))}"}


def test_engagement_requires_admin(client: TestClient, db_session: Session):
    user = _user(db_session, "plain_user")
    denied = client.get("/api/v1/admin/engagement", headers=_auth(user))
    assert denied.status_code == 403


def test_engagement_counts_magic_publish_and_social(client: TestClient, db_session: Session):
    admin = _user(db_session, "yanivprbk")
    designer = _user(db_session, "magic_designer")
    fan = _user(db_session, "fan_user")
    now = datetime.now(timezone.utc)
    look_id = uuid.uuid4()
    older = now - timedelta(days=40)

    db_session.add(
        AIJob(
            id=uuid.uuid4(),
            user_id=designer.id,
            job_type="sketch_polish",
            status="completed",
            input_data={"magic_operation_id": str(look_id), "studio_side": "front"},
            result_data={},
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=2),
        )
    )
    db_session.add(
        AIJob(
            id=uuid.uuid4(),
            user_id=designer.id,
            job_type="sketch_polish",
            status="completed",
            input_data={"magic_operation_id": str(look_id), "studio_side": "back"},
            result_data={},
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(days=2),
        )
    )
    db_session.add(
        AIJob(
            id=uuid.uuid4(),
            user_id=designer.id,
            job_type="sketch_polish",
            status="failed",
            input_data={},
            result_data={},
            updated_at=now - timedelta(days=1),
        )
    )
    item = GalleryItem(
        id=uuid.uuid4(),
        look_id=look_id,
        user_id=designer.id,
        title="Private title must not leak",
        image_url="/secret-look.png",
        visibility="public",
        moderation_status="ok",
        created_at=now - timedelta(days=1),
        updated_at=now - timedelta(days=1),
    )
    db_session.add(item)
    db_session.flush()
    db_session.add(GalleryLike(user_id=fan.id, gallery_item_id=item.id, created_at=now - timedelta(hours=3)))
    db_session.add(
        Rating(
            gallery_item_id=item.id,
            user_id=fan.id,
            score=9,
            created_at=now - timedelta(hours=2),
            updated_at=now - timedelta(hours=2),
        )
    )
    db_session.add(
        GalleryComment(
            gallery_item_id=item.id,
            user_id=fan.id,
            body="secret comment text",
            moderation_status="ok",
            created_at=now - timedelta(hours=1),
        )
    )
    db_session.add(
        AIJob(
            id=uuid.uuid4(),
            user_id=designer.id,
            job_type="sketch_polish",
            status="completed",
            input_data={},
            result_data={},
            created_at=older,
            updated_at=older,
        )
    )
    db_session.commit()

    response = client.get("/api/v1/admin/engagement?audience=customers", headers=_auth(admin))
    assert response.status_code == 200
    body = response.json()
    week = body["windows"]["last_7d"]
    month = body["windows"]["last_30d"]
    assert week["magic_users"] == 1
    assert week["generated_looks"] == 1
    assert week["published_looks"] == 1
    assert week["publishing_conversion_pct"] == 100.0
    assert week["like_users"] == 1
    assert week["rating_users"] == 1
    assert week["comment_users"] == 1
    assert week["returning_active_users"] == 1
    assert month["generated_looks"] == 1
    assert month["returning_active_users"] == 1
    blob = response.text
    assert "secret" not in blob
    assert "Private title" not in blob
    assert "returning_login_activity" in body["unavailable"]
    assert any("cannot be measured" in note for note in body["notes"])


def test_engagement_rejects_unknown_audience(client: TestClient, db_session: Session):
    admin = _user(db_session, "yanivprbk")
    response = client.get("/api/v1/admin/engagement?audience=hackers", headers=_auth(admin))
    assert response.status_code == 400
