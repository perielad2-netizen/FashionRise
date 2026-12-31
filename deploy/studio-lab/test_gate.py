"""Run with: python3 -m pytest deploy/studio-lab/test_gate.py"""

import http.client
import json
import threading
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

import gate as gate_module
from gate import COOKIE, Gate, serve

OWNER = str(uuid.uuid4())
OTHER = str(uuid.uuid4())


class FakeApi(BaseHTTPRequestHandler):
    def do_GET(self):
        token = self.headers["Authorization"].removeprefix("Bearer ")
        replies = {
            "owner": (200, {"id": OWNER}),
            "other": (200, {"id": OTHER, "is_admin": True}),
            "expired": (401, {}),
            "broken": (500, {}),
            "odd": (200, {"unexpected": True}),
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
def lab(tmp_path):
    (tmp_path / "web/assets").mkdir(parents=True)
    (tmp_path / "web/index.html").write_text("SECRET LAB PAGE")
    (tmp_path / "web/assets/app.js").write_text("SECRET LAB CODE")
    (tmp_path / "outside.txt").write_text("OUTSIDE")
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


def test_the_page_learns_only_the_verified_account(tmp_path):
    (tmp_path / "index.html").write_text('<meta name="studio-user" content="__STUDIO_USER__">')
    assert Gate(OWNER, tmp_path, "").page.decode() == f'<meta name="studio-user" content="{OWNER}">'


def sign_in(lab, token="owner"):
    status, _, headers = lab("POST", "/studio-lab/session", {"Authorization": f"Bearer {token}"})
    return status, (headers["Set-Cookie"] or "").split(";")[0]


def test_owner_gets_the_lab(lab):
    status, cookie = sign_in(lab)
    assert status == 204
    for path in ("/studio-lab", "/studio-lab/", "/studio-lab?x=1"):
        assert lab("GET", path, {"Cookie": cookie})[1] == "SECRET LAB PAGE"
    status, body, headers = lab("GET", "/studio-lab/assets/app.js", {"Cookie": cookie})
    assert (status, body) == (200, "SECRET LAB CODE")
    assert "javascript" in headers["Content-Type"]


@pytest.mark.parametrize(
    ("token", "expected"),
    [("other", 403), ("expired", 401), ("broken", 403), ("odd", 503)],
)
def test_everyone_else_is_refused(lab, token, expected):
    assert sign_in(lab, token) == (expected, "")


@pytest.mark.parametrize("authorization", [None, "", "owner", "Basic owner"])
def test_a_token_is_required(lab, authorization):
    headers = {"Authorization": authorization} if authorization is not None else {}
    assert lab("POST", "/studio-lab/session", headers)[0] == 401


@pytest.mark.parametrize(
    "cookie",
    ["", "garbage", f"{COOKIE}=", f"{COOKIE}=9999999999.", f"{COOKIE}=9999999999.{'0' * 64}", f"{COOKIE}=é.é"],
)
def test_no_lab_content_without_a_valid_session(lab, cookie):
    headers = {"Cookie": cookie.encode("latin-1")}
    page = lab("GET", "/studio-lab", headers)
    assert page[0] == 200 and "LAB" not in page[1] and "Studio Lab" not in page[1]
    assert lab("GET", "/studio-lab/assets/app.js", headers)[:2] == (404, "")
    assert lab("GET", "/studio-lab/index.html", headers)[:2] == (404, "")


def test_changing_the_expiry_breaks_the_session(lab):
    name, value = sign_in(lab)[1].split("=")
    signature = value.split(".")[1]
    assert "LAB" not in lab("GET", "/studio-lab", {"Cookie": f"{name}=9999999999.{signature}"})[1]


def test_sessions_expire(lab, monkeypatch):
    cookie = sign_in(lab)[1]
    now = gate_module.time.time()
    monkeypatch.setattr(gate_module.time, "time", lambda: now + gate_module.SESSION_SECONDS + 1)
    assert "LAB" not in lab("GET", "/studio-lab", {"Cookie": cookie})[1]


def test_files_outside_the_build_cannot_be_named(lab):
    cookie = sign_in(lab)[1]
    for path in ("/studio-lab/../outside.txt", "/studio-lab/%2e%2e/outside.txt", "/studio-lab//etc/passwd"):
        assert lab("GET", path, {"Cookie": cookie})[:2] == (404, "")


def test_nothing_may_be_cached_or_indexed_and_the_lab_cannot_call_apis(lab):
    cookie = sign_in(lab)[1]
    for path, headers in [
        ("/studio-lab", {}),
        ("/studio-lab", {"Cookie": cookie}),
        ("/studio-lab/assets/app.js", {}),
        ("/studio-lab/assets/app.js", {"Cookie": cookie}),
    ]:
        got = lab("GET", path, headers)[2]
        assert got["Cache-Control"] == "private, no-store"
        assert "noindex" in got["X-Robots-Tag"]
    assert "connect-src 'none'" in lab("GET", "/studio-lab", {"Cookie": cookie})[2]["Content-Security-Policy"]


def test_a_malformed_cookie_from_elsewhere_does_not_lock_the_owner_out(lab):
    cookie = sign_in(lab)[1]
    assert lab("GET", "/studio-lab", {"Cookie": f"odd one; a b=c; {cookie}"})[1] == "SECRET LAB PAGE"


def test_the_cookie_is_locked_down(lab):
    headers = lab("POST", "/studio-lab/session", {"Authorization": "Bearer owner"})[2]
    for attribute in ("Secure", "HttpOnly", "SameSite=Lax", "Path=/studio-lab"):
        assert attribute in headers["Set-Cookie"]


def test_refuses_to_start_without_an_account(tmp_path):
    with pytest.raises(ValueError):
        Gate("", tmp_path, "")
