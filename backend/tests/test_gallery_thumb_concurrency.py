"""Concurrent Home thumbnail generation must not share one temp file."""

from __future__ import annotations

import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

from app.services.gallery_service import GALLERY_THUMB_MAX_WIDTH, ensure_gallery_thumb


def _write_portrait(path: Path) -> None:
    image = Image.frombytes("RGB", (1024, 1536), os.urandom(1024 * 1536 * 3))
    image.save(path, format="PNG")


def test_concurrent_gallery_thumb_generation_uses_unique_temp_files(tmp_path):
    source = tmp_path / "look.png"
    _write_portrait(source)
    workers = 12

    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(lambda _: ensure_gallery_thumb(source), range(workers)))

    thumb = source.with_name(f"{source.stem}.gallery-thumb-{GALLERY_THUMB_MAX_WIDTH}.jpg")
    assert all(path == thumb for path in results)
    assert thumb.is_file()
    assert thumb.stat().st_size > 0
    leftovers = [path.name for path in tmp_path.iterdir() if path.name.endswith(".tmp")]
    assert leftovers == []

    with Image.open(thumb) as decoded:
        decoded.load()
        assert decoded.format == "JPEG"
        assert decoded.size[0] <= GALLERY_THUMB_MAX_WIDTH
        assert decoded.size[1] <= GALLERY_THUMB_MAX_WIDTH * 2
