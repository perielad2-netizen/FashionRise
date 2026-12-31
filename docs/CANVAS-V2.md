# Canvas 2.0 — private preview

**Status:** private preview only. Do not merge. Do not deploy to the production canvas.

**Deployed preview build:** `2e8da77f` at `/opt/fashionrise-canvas-v2/releases/2e8da77f`.

Canvas 2.0 keeps the familiar FashionRise drawing surface and adds the Studio Lab performance approach plus Draw and Details brushes. The production canvas, saved designs, and `/studio-lab` are unchanged.

## Where it lives

- Preview: `https://fashionrise.app/canvas-v2`
- Original canvas comparison: `https://fashionrise.app/canvas-v2/baseline.html`
- Branch: `cursor/canvas-v2-preview-77c6`
- Studio Lab remains on `cursor/studio-lab-preview-77c6` and PR #612

The preview uses the same owner account as Studio Lab. Drawings are stored only in the browser database `fashionrise-canvas-v2:<account id>`. The page cannot call the FashionRise API.

## What changed

- Pointer movement no longer goes through React state.
- The active stroke is painted on a separate canvas.
- Completed artwork is cached and repainted only when the document changes.
- A finished Draw or Details stroke is appended when that stays faithful.
- Pinch and wheel zoom move the paper with a CSS transform, then commit the viewport.
- The brush sheet has Draw and Details tabs with stroke previews.
- Draw keeps the current Ink, Charcoal, and Airbrush brushes and adds Graphite pencil, Technical fineliner, Pressure ink, Fashion marker, Soft charcoal, and Soft airbrush.
- Details adds Small circles, Single stitch, Double stitch, Zigzag, Dotted seam, Flower lace, Rhinestones, Pearls, and Embroidery.
- New strokes are saved with a versioned `canvasV2` mark. Older strokes keep their original fields and painters.

## What stays the same

- Production `DrawingCanvas`, stroke storage, export, Magic, Try On, and Tech Pack code.
- Design plane 768×1024 and extended paper 1280×1536.
- Legacy-only documents are painted with the production fill and logical-layer painters. A pixel comparison of the copied sample matched the production painters exactly.
- `/studio-lab` and the production site.

## Compatibility

Old strokes without `canvasV2` open as they were saved, including tapered ink, charcoal renderer versions, and airbrush. A newer or damaged preview document is refused and the stored copy is not overwritten. The unreadable payload is kept under a separate key.

Production readers ignore unknown stroke fields. A Canvas 2.0 stroke written into a production design would lose its `canvasV2` mark and fall back to a tapered path. The preview therefore never uploads drawings.

## Measurements

These numbers are from headless Chrome on the build machine, viewport 360×601. They are not Samsung results.

Paint of legacy strokes, original painters versus Canvas 2.0:

| Strokes | Original | Canvas 2.0 |
| --- | ---: | ---: |
| 100 | 68.1 ms | 81.2 ms |
| 500 | 244.8 ms | 261.3 ms |
| 1000 | 472.1 ms | 416.9 ms |
| 2000 | 859.3 ms | 857.0 ms |

Canvas 2.0 scripted drawing on this machine: 57.5 FPS, 4.4% of frames over 20 ms, median frame 16.7 ms, worst frame 33.3 ms, estimated refresh 60 Hz. The 57 FPS target was met on this machine. The worst frame was above 20 ms.

The same scripted draw on the original-canvas page reported 60 FPS, but those synthetic events are not a reliable measure of the Konva canvas. Use the phone test for the real comparison.

Studio Lab phone figures (117 FPS draw, 113 FPS zoom, 5 ms latency) are reference measurements from that earlier preview. They are not Canvas 2.0 results.

## Known limitations

- The preview shell does not yet include rectangular erase, photo import, personal croquis, uploaded fabrics, or the full charcoal and airbrush setting sliders. Those production features were left untouched in the live app.
- Magic, Try On, and Tech Pack were not called. Their production input code was not changed. New detail strokes are painted by the preview export path, which has not been fed into those production pipelines.
- Fill still follows stroke centerlines. Widely spaced detail stamps can leave a fill gap.
- After the first Canvas 2.0 stroke, later legacy strokes are painted in stroke order rather than through the full shade, ink, and highlight stack.
- Legacy Ink, Charcoal, and Airbrush cards do not yet show stroke previews. The six new Draw brushes and the nine Details brushes do.
- This preview has no paid AI, Stars, or account data access.

## Phone test

1. Sign in to FashionRise as the owner account.
2. Open `https://fashionrise.app/canvas-v2`.
3. Draw with Ink, then open Brushes and try one Draw brush and Small circles.
4. Open `https://fashionrise.app/canvas-v2/baseline.html` and draw the same kind of stroke on the original canvas.
5. On each page, tap Test, then Copy report, and send both reports.

## Rollback

Disable `fashionrise-canvas-v2` and remove the marked `/canvas-v2` nginx block. Production and `/studio-lab` do not depend on this service. Preview drawings stay in the owner browser.
