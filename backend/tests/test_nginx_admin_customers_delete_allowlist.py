"""Offline check: Admin Customers DELETE must be in the nginx allowlist doc."""

from __future__ import annotations

import subprocess
import tempfile
from pathlib import Path

DOC = Path(__file__).resolve().parents[2] / "docs/deploy/PROPOSED-NGINX-ADMIN-ALLOWLIST.md"
SCRIPT = (
    Path(__file__).resolve().parents[2]
    / "deploy/nginx-allowlists/assert_admin_customers_delete_allowlist.sh"
)


def test_admin_customers_delete_documented_and_assertable():
    doc = DOC.read_text(encoding="utf-8")
    assert "| DELETE | `/api/v1/admin/customers/{uuid}` |" in doc
    assert 'location ~ "^/api/v1/admin/customers/[0-9a-fA-F-]{36}$"' in doc
    assert "limit_except GET DELETE OPTIONS" in doc

    # Assert script passes against a minimal snippet extracted from the doc.
    start = doc.index('location ~ "^/api/v1/admin/customers/[0-9a-fA-F-]{36}$"')
    end = doc.index("location ~ \"^/api/v1/admin/customers/[0-9a-fA-F-]{36}/classification$\"")
    snippet = doc[start:end]
    with tempfile.NamedTemporaryFile("w", suffix=".conf", delete=False) as fh:
        fh.write(snippet)
        conf_path = fh.name
    proc = subprocess.run(
        ["bash", str(SCRIPT), conf_path],
        check=False,
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, proc.stdout + proc.stderr
    assert "PASS: admin customers DELETE nginx allowlist" in proc.stdout
