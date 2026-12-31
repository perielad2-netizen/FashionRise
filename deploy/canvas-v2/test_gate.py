"""Run with: python3 -m pytest deploy/canvas-v2/test_gate.py"""

import http.client
import json
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from gate import COOKIE, PREFIX, Gate, serve

OWNER = str(uuid.uuid4())
OTHER = str(uuid.uuid4())


class FakeApi(BaseHTTPRequestHandler):
    def do_GET(self):
        token = self.headers["Authorization"].removeprefix("Bearer ")
        replies = {
            "owner": (200, {"id": OWNER}),
            "other": (200, {"id": OTHER, "is_admin": True}),
            "expired": (401, {}),
        }
        status, body = replies[token]
        self.send_response(status)
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def log_message(self, *_):
        pass


def start(server):
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server.server_address[1]


@pytest.fixture
def preview(tmp_path):
    (tmp_path / "web/assets").mkdir(parents=True)
    (tmp_path / "web/index.html").write_text('<meta content="__STUDIO_USER__">CANVAS PAGE')
    (tmp_path / "web/baseline.html").write_text('<meta content="__STUDIO_USER__">BASELINE PAGE')
    (tmp_path / "web/assets/app.js").write_text("SECRET CANVAS CODE")
    api = ThreadingHTTPServer(("127.0.0.1", 0), FakeApi)
    server = serve(Gate(OWNER, tmp_path / "web", f"http://127.0.0.1:{start(api)}/me"), 0)
    port = start(server)

    def call(method, path, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
        connection.request(method, path, headers=headers or {})
        response = connection.getresponse()
        return response.status, response.read().decode(), response.headers

    yield call
    server.shutdown()
    api.shutdown()


def sign_in(preview, token="owner"):
    status, _, headers = preview("POST", f"{PREFIX}/session", {"Authorization": f"Bearer {token}"})
    cookie = (headers["Set-Cookie"] or "").split(";")[0]
    return status, cookie


def test_anonymous_visit_does_not_reveal_the_preview(preview):
    status, body, _ = preview("GET", "/canvas-v2")
    assert status == 200
    assert "CANVAS PAGE" not in body
    assert preview("GET", "/canvas-v2/assets/app.js")[0] == 404
    assert preview("GET", "/canvas-v2/baseline.html")[0] == 404


def test_owner_gets_both_pages_and_the_account_id(preview):
    status, cookie = sign_in(preview)
    assert status == 204
    assert COOKIE in cookie
    page = preview("GET", "/canvas-v2", {"Cookie": cookie})
    assert page[0] == 200
    assert OWNER in page[1]
    assert "__STUDIO_USER__" not in page[1]
    baseline = preview("GET", "/canvas-v2/baseline.html", {"Cookie": cookie})
    assert baseline[0] == 200
    assert "BASELINE PAGE" in baseline[1]
    assert OWNER in baseline[1]
    assert "connect-src 'none'" in page[2]["Content-Security-Policy"]


def test_other_account_and_admin_are_refused(preview):
    status, cookie = sign_in(preview, "other")
    assert status == 403
    assert preview("GET", "/canvas-v2/assets/app.js", {"Cookie": cookie})[0] == 404
