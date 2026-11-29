"""Following feed = one best look per followed designer."""

from __future__ import annotations

import uuid

from app.models.gallery_item import GalleryItem
from tests.auth_test_helpers import register_with_invite
from tests.runway_publish_helpers import runway_publish_body
from tests.test_looks_api import _add_job, _auth, _store_image


def _publish(client, db_session, tokens, label: str) -> str:
    me = client.get("/api/v1/auth/me", headers=_auth(tokens)).json()
    job = _add_job(
        db_session,
        user_id=uuid.UUID(me["id"]),
        image_url=_store_image(),
        summary=label,
    )
    res = client.post(
        f"/api/v1/looks/{job.id}/publish",
        headers=_auth(tokens),
        json=runway_publish_body(),
    )
    assert res.status_code == 200, res.text
    return res.json()["runway_item_id"]


def test_following_one_best_look_per_followed(client, db_session):
    peri = register_with_invite(client, db_session, "follow_peri@example.com", "followPeri")
    yaniv = register_with_invite(client, db_session, "follow_yaniv@example.com", "followYaniv")
    yaniv_me = client.get("/api/v1/auth/me", headers=_auth(yaniv)).json()

    follow = client.post(
        f"/api/v1/profiles/{yaniv_me['id']}/follow",
        headers=_auth(peri),
    )
    assert follow.status_code in (200, 201, 204), follow.text

    weak = _publish(client, db_session, yaniv, "yaniv weak")
    strong = _publish(client, db_session, yaniv, "yaniv strong")
    strong_row = db_session.get(GalleryItem, uuid.UUID(strong))
    assert strong_row is not None
    strong_row.likes_count = 12
    strong_row.rating_average = 9.0
    strong_row.rating_count = 3
    db_session.commit()

    feed = client.get("/api/v1/gallery?sort=following", headers=_auth(peri))
    assert feed.status_code == 200, feed.text
    rows = feed.json()
    yaniv_rows = [r for r in rows if r["username"] == "followYaniv"]
    assert len(yaniv_rows) == 1
    assert yaniv_rows[0]["id"] == strong
    assert weak not in {r["id"] for r in rows}


def test_following_excludes_strangers(client, db_session):
    peri = register_with_invite(client, db_session, "fexcl_peri@example.com", "fexclPeri")
    yaniv = register_with_invite(client, db_session, "fexcl_yaniv@example.com", "fexclYaniv")
    stranger = register_with_invite(
        client, db_session, "fexcl_stranger@example.com", "fexclStranger"
    )
    yaniv_me = client.get("/api/v1/auth/me", headers=_auth(yaniv)).json()
    follow = client.post(
        f"/api/v1/profiles/{yaniv_me['id']}/follow",
        headers=_auth(peri),
    )
    assert follow.status_code in (200, 201, 204), follow.text

    yaniv_item = _publish(client, db_session, yaniv, "yaniv look")
    stranger_item = _publish(client, db_session, stranger, "stranger look")

    feed = client.get("/api/v1/gallery?sort=following", headers=_auth(peri))
    assert feed.status_code == 200, feed.text
    ids = {row["id"] for row in feed.json()}
    assert yaniv_item in ids
    assert stranger_item not in ids
