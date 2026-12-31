#!/usr/bin/env python3
"""Server-side lock for the private Canvas 2.0 preview.

Serves the preview's files to one FashionRise account and to nobody else. It is a separate
process with no database access and no FashionRise secrets: it asks the existing API who a
sign-in token belongs to and compares that account ID with CANVAS_ALLOWED_USER_ID.

Browsers cannot attach the app's token to a page load, so the first visit runs a short
script that trades the token for an HttpOnly cookie valid only under /canvas-v2. Everyone
else gets that same script, which sends them to the home page, as any unknown address does.

Sessions are signed with a key that exists only in memory: restarting ends all of them.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import mimetypes
import os
import secrets
import sys
import time
import urllib.error
import urllib.request
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PREFIX = "/canvas-v2"
COOKIE = "__Secure-fr_canvas"
SESSION_SECONDS = 8 * 3600

OPEN_SCRIPT = """
(async () => {
  const home = () => location.replace('/')
  try {
    // Without this, a browser that refuses the cookie would reload forever.
    const last = Number(sessionStorage.getItem('fr.canvas.try') || 0)
    if (Date.now() - last < 10000) return home()
    const read = () => [localStorage.getItem('fr.access_token'), localStorage.getItem('fr.refresh_token')]
    const open = (token) =>
      fetch('/canvas-v2/session', { method: 'POST', headers: { Authorization: 'Bearer ' + token } })
    const [access, refresh] = read()
    if (!access || !refresh) return home()
    let answer = await open(access)
    if (answer.status === 401) {
      const renewed = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refresh }),
      })
      if (!renewed.ok) return home()
      const tokens = await renewed.json()
      // Another tab may have signed out or switched account meanwhile.
      if (read()[1] !== refresh) return home()
      localStorage.setItem('fr.access_token', tokens.access_token)
      localStorage.setItem('fr.refresh_token', tokens.refresh_token)
      answer = await open(tokens.access_token)
    }
    if (answer.status !== 204) return home()
    sessionStorage.setItem('fr.canvas.try', String(Date.now()))
    location.replace('/canvas-v2')
  } catch {
    home()
  }
})()
"""
OPEN_PAGE = (
    '<!doctype html><html lang="en"><head><meta charset="utf-8">'
    '<meta name="robots" content="noindex"><title>FashionRise</title>'
    "<style>html{background:#090f1f}</style></head>"
    f"<body><script>{OPEN_SCRIPT}</script></body></html>"
).encode()


def _csp_hash(text: str) -> str:
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode()).digest()).decode() + "'"


CSP_COMMON = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; "
OPEN_CSP = (
    CSP_COMMON
    + f"script-src {_csp_hash(OPEN_SCRIPT)}; "
    + f"style-src {_csp_hash('html{background:#090f1f}')}; connect-src 'self'"
)
# connect-src 'none': the preview cannot call any API, so it cannot reach paid AI or user data.
PREVIEW_CSP = (
    CSP_COMMON
    + "script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'none'"
)


class Gate:
    def __init__(self, allowed_user_id: str, root: Path, me_url: str) -> None:
        self.allowed = uuid.UUID(allowed_user_id)
        self.me_url = me_url
        self.key = secrets.token_bytes(32)
        # Loaded up front, so a request can only ever name a file that was deployed.
        marker = str(self.allowed).encode()
        self.files = {}
        for path in root.rglob("*"):
            if not path.is_file():
                continue
            body = path.read_bytes()
            if path.suffix == ".html":
                body = body.replace(b"__STUDIO_USER__", marker)
            self.files[f"{PREFIX}/{path.relative_to(root).as_posix()}"] = body
        # The page keeps drawings in the browser per account, so it needs to know whose they are.
        self.page = self.files[f"{PREFIX}/index.html"]

    def _sign(self, expires: str) -> str:
        return hmac.new(self.key, expires.encode(), hashlib.sha256).hexdigest()

    def new_session(self) -> str:
        expires = str(int(time.time()) + SESSION_SECONDS)
        return f"{expires}.{self._sign(expires)}"

    def session_ok(self, value: str) -> bool:
        expires, _, signature = value.partition(".")
        if not hmac.compare_digest(signature.encode(), self._sign(expires).encode()):
            return False
        return int(expires) > time.time()

    def check_token(self, authorization: str) -> int:
        """204 for the allowed account, 401 for a token the API rejects, otherwise 403."""
        if not authorization.startswith("Bearer "):
            return 401
        request = urllib.request.Request(self.me_url, headers={"Authorization": authorization})
        try:
            with urllib.request.urlopen(request, timeout=5) as response:
                user_id = uuid.UUID(str(json.load(response)["id"]))
        except urllib.error.HTTPError as error:
            return 401 if error.code == 401 else 403
        except Exception:
            return 503
        return 204 if user_id == self.allowed else 403


class Handler(BaseHTTPRequestHandler):
    gate: Gate
    timeout = 10
    server_version = "nginx"
    sys_version = ""

    def _send(self, status: int, body: bytes = b"", kind: str = "", **headers: str) -> None:
        self.send_response(status)
        # Cloudflare caches .js and .css by default; private files must never land there.
        self.send_header("Cache-Control", "private, no-store")
        self.send_header("Vary", "Cookie")
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        if kind:
            self.send_header("Content-Type", kind)
        for name, value in headers.items():
            self.send_header(name.replace("_", "-"), value)
        if status != 204:
            self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _signed_in(self) -> bool:
        # The standard parser gives up on every cookie if one of them is malformed.
        for pair in self.headers.get("Cookie", "").split(";"):
            name, _, value = pair.strip().partition("=")
            if name == COOKIE:
                return self.gate.session_ok(value.strip('"'))
        return False

    def do_GET(self) -> None:
        path = self.path.split("?", 1)[0]
        page = path in (PREFIX, f"{PREFIX}/")
        if not self._signed_in():
            if page:
                html = "text/html; charset=utf-8"
                return self._send(200, OPEN_PAGE, html, Content_Security_Policy=OPEN_CSP)
            return self._send(404)
        body = self.gate.page if page else self.gate.files.get(path)
        if body is None:
            return self._send(404)
        kind = "text/html; charset=utf-8" if page else mimetypes.guess_type(path)[0]
        self._send(200, body, kind or "application/octet-stream", Content_Security_Policy=PREVIEW_CSP)

    do_HEAD = do_GET

    def do_POST(self) -> None:
        # The body is never read, so the connection cannot be reused safely.
        self.close_connection = True
        if self.path != f"{PREFIX}/session":
            return self._send(404)
        status = self.gate.check_token(self.headers.get("Authorization", ""))
        print(f"session {'granted' if status == 204 else f'refused ({status})'}", flush=True)
        if status != 204:
            return self._send(status)
        cookie = (
            f"{COOKIE}={self.gate.new_session()}; Path={PREFIX}; Max-Age={SESSION_SECONDS}; "
            "Secure; HttpOnly; SameSite=Lax"
        )
        self._send(204, Set_Cookie=cookie)

    def log_message(self, *_: object) -> None:
        """nginx already logs requests."""


def serve(gate: Gate, port: int) -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"gate": gate})
    return ThreadingHTTPServer(("127.0.0.1", port), handler)


if __name__ == "__main__":
    try:
        lab = Gate(
            os.environ.get("CANVAS_ALLOWED_USER_ID") or os.environ["LAB_ALLOWED_USER_ID"],
            Path(os.environ["CANVAS_ROOT"]),
            os.environ.get("CANVAS_ME_URL", "http://127.0.0.1:8010/api/v1/auth/me"),
        )
    except (KeyError, ValueError) as error:
        sys.exit(f"Refusing to start: {error!r}")
    serve(lab, int(os.environ.get("CANVAS_PORT", "8045"))).serve_forever()
