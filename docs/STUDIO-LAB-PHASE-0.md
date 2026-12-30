# Studio Lab — Phase 0 and 0.5 (engineering proof of concept)

**Status:** Phase 0.5 private preview is live at `https://fashionrise.app/studio-lab` for the owner's account only, waiting for real-device reports. Not merged, not part of the FashionRise app or any native build. Phase 1 has not started.

Studio Lab is an isolated prototype of a professional 2D fashion illustration engine at `/studio-lab`. The prototype shares no code with the live drawing engine, which is unchanged. Only the benchmark page loads the live engine, to compare them.

## Phase 0.5 — private device testing

**Use it:** sign in at `https://fashionrise.app` in the phone's browser, then open `/studio-lab` in the same browser. Menu → **Test this device**, then **Next: finger and pen**, then **Copy report**.

**What changed**

- **Pinch zoom:** during a gesture the browser now moves the finished picture instead of redrawing it. Redrawing and re-uploading the canvas had taken 92% of the page's work.
- **Real input:** a guided test records the user's own finger strokes, zooms and pen strokes separately from the scripted test: frame rate, release delay, touch-to-draw delay, samples per second and pen pressure range. It uses a temporary 1,000-stroke page and then brings the user's drawing back.
- **Release delays:** median, p95 and maximum, from lifting until the finished picture is painted. Display delay is not included.
- **Report:** plain text with one Copy button.

**Before and after.** Same cloud machine without a GPU, phone profile, 1,000-stroke artwork, 3 runs. Release is the longest gap between frames around the lift, as median / p95 / maximum.

| CPU | Measure | Phase 0 | Phase 0.5 |
| --- | --- | --- | --- |
| 4× slower | Pinch zoom, page frame rate | 28.1 FPS, 70% missed | **60 FPS, 0% missed** |
| 4× slower | Pinch zoom, updates that reached the screen | 19 FPS | **about 53 FPS** |
| 4× slower | Pinch zoom, release | 33 / 33 / 33 ms | 50 / 50 / 50 ms |
| 4× slower | Drawing, release | 33 / 50 / 50 ms | 33 / 50 / 67 ms |
| Full speed | Pinch zoom, main-thread use | 63% | 7% |
| Full speed | Drawing, release | 17 / 17 / 17 ms | 17 / 17 / 17 ms |

- The zoom pause on release grew by one frame on the slowed processor. That is the cost of sharpening only at the end.
- "Updates that reached the screen" comes from a separate one-off check. The slowdown affects only the page's main thread, so a slow graphics chip could still give less.
- The built-in test shows longer sharpening pauses on this machine for the 4096×5461 page: up to 186 ms on the phone profile and 330 ms on the tablet profile. Watch this line in the real-device reports.

**Access.** A separate local service on the server checks every request; see [`deploy/studio-lab/README.md`](../deploy/studio-lab/README.md) for how it works, deployment and rollback. Only one account ID is accepted, and other admins are refused. Checked:

- In a browser, through nginx and the real gate with a stand-in sign-in service: signed-out, forged, ordinary and other-admin visitors go to the home page; the allowed account opens the lab, also with an expired token that can be renewed.
- On the live site: signed-out and forged visitors reach the login page, lab files return 404, and Cloudflare does not cache them.
- **Not checked:** the owner's own sign-in on the live site. The first visit is that check.

## Run it on a development machine

```bash
cd web-ui
npm install
npm run dev:studio-lab
```

Open `/studio-lab` on the printed address. No sign-in or backend is needed. Artwork is not saved.

## Architecture decision

**Canvas 2D, a sparse grid of 256 px tiles per layer, and stroke vectors as the source of truth.**

| Part | Decision | Why |
| --- | --- | --- |
| Input | Plain Pointer Events append samples to the live stroke. React is told once, when the stroke ends. | The current engine updates React state on every pointer event. |
| Live stroke | One paint per animation frame, limited to the rectangle that changed. | Cost does not grow with artwork, stroke length or layer count. |
| Layers | Cached images of everything below and above the active layer. | Drawing stays constant with many layers. |
| Pan and zoom | The browser moves the finished canvas during the gesture; repaint sharply on release. | Repainting tiles ran at 20–26 FPS with 3–4 layers; redrawing one captured image at 28 FPS on a slowed processor. |
| Storage | Tiles are copied before they change, never edited in place. | Undo swaps references and keeps only the touched tiles. |
| Vectors | Every stroke keeps its raw samples and pressure. | Tiles can always be rebuilt, so undo pixels can be dropped to save memory. Needed for resolution-independent output later. |
| Limits | 96 MB of undo pixels and 384 MB of layer pixels. | A stroke that does not fit is refused with a message and leaves the artwork intact. |

### Alternatives measured

Same 1,000 strokes on a 2048×2732 page. Values are for 1 layer / 8 layers; sizes are for 8 layers.

| Approach | Typical frame | Finishing a stroke | Artwork memory | Extra buffers | One undo step |
| --- | --- | --- | --- | --- | --- |
| Redraw all vectors | 430 / 429 ms | 0 ms | 0 | 0 | 0 |
| Full-size bitmaps | 5.4 / 41 ms | 15–19 ms | 171 MB | 0 | 21.3 MB |
| Full-size bitmaps + dirty rectangle | 0.1 / 0.1 ms | 15 ms | 171 MB | 19 MB | 21.3 MB |
| **Tiles + dirty rectangle (chosen)** | 0.1 / 0.1 ms | 7–8 ms | 165 MB | 49 MB | 3.5–3.8 MB |
| WebGL2, software only | 8.1 / 59 ms | 11–12 ms | 171 MB | 0 | 21.3 MB |

The frame speed comes from the cached layers and the dirty rectangle, **not** from tiles. Tiles were chosen for undo that is about six times smaller, faster stroke finishing, and empty areas that cost nothing. The WebGL2 row ran without a GPU, so it does not rule WebGL out.

## Phase 0 measurements

Pinch zoom figures here predate Phase 0.5.

**Read this first.** These numbers come from a 4-core cloud machine with **no GPU**, using Chrome's phone and tablet emulation. They are good for comparing engines in the same run. They do **not** prove 60 FPS on a real phone or tablet; that needs the device test above.

### Current engine and Studio Lab

"Freeze" is the longest pause when the finger lifts. "Kept" is the share of touch samples that reach the drawing. The current engine uses its ink brush on its fixed 1280×1536 page; Studio Lab uses a 2048×2732 page.

| CPU | Scenario | Current: FPS / missed / freeze / kept | Studio Lab: FPS / missed / freeze / kept |
| --- | --- | --- | --- |
| Full speed | Rapid strokes | 60 / 0% / 17 ms / 28% | 60 / 0% / 17 ms / 100% |
| Full speed | 300-stroke artwork | 60 / 0% / 100 ms / 26% | 60 / 0% / 17 ms / 100% |
| Full speed | 1,000-stroke artwork | 60 / 0% / 217 ms / 26% | 60 / 0% / 17 ms / 100% |
| 4× slower | Rapid strokes | 26.5 / 52% / 183 ms / 12.5% | 59.1 / 0.4% / 17 ms / 100% |
| 4× slower | 300-stroke artwork | 23.2 / 69% / 517 ms / 10.7% | 59.0 / 0.6% / 33 ms / 100% |
| 4× slower | 1,000-stroke artwork | 20.8 / 72% / 1,067 ms / 10.7% | 58.7 / 0.6% / 33 ms / 100% |
| 4× slower | One 8-second stroke | 42.2 / 39% / 200 ms / 18.4% | 59.5 / 0.2% / 150 ms / 100% |
| 4× slower | Pinch zoom, 1,000 strokes | 14.5 / 82.5% / – / – | **25.4 / 75%** / – / – |

- At full speed both engines hold 60 FPS while drawing. The difference is headroom: the current engine uses 51–62% of the main thread in the stroke scenarios, Studio Lab 4–5%.
- The current airbrush is its slowest brush: 54 FPS at full speed and 16.3 FPS at 4× slower. Studio Lab has no airbrush yet, so there is no comparison.
- Studio Lab missed the 60 FPS target for pinch zoom at 4× slower. Phase 0.5 addressed this.

### Pan and zoom, undo, memory

From the built-in device test, phone (390×844 at 3×) and tablet (820×1180 at 2×) profiles, no CPU slowdown.

| Scene | Drawing | Zoom before the fix | Zoom now | Undo p95 | Undo rebuilt from vectors, worst | Layer memory |
| --- | --- | --- | --- | --- | --- | --- |
| Phone, 20 rapid strokes | 60 FPS | 60 FPS | 60 FPS | under 1 ms | 5 ms | 14 MB |
| Phone, 1,000 strokes, 4 layers | 60 FPS | 26 FPS | 60 FPS | under 1 ms | 35 ms | 87 MB |
| Phone, 4096×5461, 1,500 strokes, 3 layers | 60 FPS | 25 FPS | 60 FPS | 6 ms | 78 ms | 259 MB |
| Tablet, 1,000 strokes, 4 layers | 60 FPS | 20 FPS | 60 FPS | under 1 ms | 35 ms | 87 MB |
| Tablet, 4096×5461, 1,500 strokes, 3 layers | 60 FPS | 24 FPS | 60 FPS | 10 ms | 82 ms | 259 MB |

Screen buffers add 58 MB on the phone profile and 80 MB on the tablet profile.

### How to reproduce

```bash
npm i --prefix /tmp/webv1-qa playwright-core
node scripts/studio-lab/benchmark.mjs results.json
```

Method: production build, real browser touch input at 240 samples per second, median of 3 interleaved runs. "4× slower" is Chrome's CPU throttling. A frame counts as missed above 20 ms. The current engine is mounted without the rest of the studio, so history, autosave and Magic costs are **not** included in its numbers. CPU figures cover the page's main thread only.

## Current drawing engine: what we found

From reading `DrawingCanvas.tsx` and its libraries; the timing effects are in the tables above.

**Strengths to keep:** careful pointer and pinch handling, mature flood fill with gap closing, fabric asset cache scoped to the owner, versioned brushes, strict parsing of saved designs.

**Bottlenecks:**

- Each pointer event copies the stroke's points into React state and recomputes its whole outline.
- Finishing a stroke repaints every stroke and round-trips a 1280×1536 image through a PNG data URL, so the pause grows with the artwork.
- Airbrush and charcoal do that PNG round trip on every update while drawing.
- Merged input samples are not read, so most of a fast stroke's samples are lost.
- Artwork is fixed at 1280×1536, layers are three built-in ones, and undo copies the whole document.
- `DrawingCanvas` defaults `fills` to a new empty array on each render, which makes it repaint endlessly if a caller omits the prop. The live studio always passes it, so users are not affected.

**Reusable in Phase 1:** `floodFill.ts`, `fills.ts`, `paintFills.ts`, `fabricAssetCache.ts`, export framing, brush textures.

## Tech Pack audit

Read only; nothing was changed.

| Need | Today | Gap for editable technical flats |
| --- | --- | --- |
| Front and back flats | AI raster images labelled as unverified concepts, or fixed schematics marked "NOT TO SCALE" | No editable vector flat |
| Construction, BOM, fabrics | Structured fields in one JSON `spec` (schema 2.0), defaults tagged `estimate` | No link from a detail to a place on the flat |
| Measurements | Values carry a `source`; grading refuses unconfirmed values | "Confirmed" is free text in `review_status`, not a typed state |
| Tolerances | Defaults fill missing values | The row does not say that a tolerance is only a default |
| Annotations | A numbered callout legend printed as text, plus an AI detail image | Callouts are not editable or attached to a place on the flat |
| PDF | reportlab, professional layout | Can accept vector flats later |

**Protect verified data before connecting anything to it:**

1. `merge_spec` replaces the whole `outfit` when a patch includes it. Nothing in that function stops a confirmed measurement from being overwritten.
2. An unrecognized source becomes `"designer"` in `body_measurement_profile.py`, and so does a legacy `materials.shell` patch without a source. Unknown values should never be promoted to designer-entered.
3. `body_measurement_profile.py` does not carry `review_status`, so a confirmation can be lost.

Safeguards to keep: locked sources in autofill, `is_designer_confirmed_piece`, and `_pom_basis_confirmed`.

**Proposed contract:** every value has an origin (`designer`, `ai`, `estimate`, `calculated`) and a separate typed status (`suggested`, `confirmed`) with who confirmed it and when. AI may add suggestions but never change a confirmed value. The PDF shows the difference.

## Isolation and access

- The route exists only in a development build started with `VITE_STUDIO_LAB_ENABLED=true`, and never when `VITE_NATIVE_SHELL=true`. `npm run dev:studio-lab` sets the flag.
- Production and native-mode web builds contain no Studio Lab code. Checked with `npm run build` and `npm run build:native`, both with the flag deliberately set to `true`: no file in either output mentions the lab, and the existing production guards pass.
- No database migrations, backend changes or AI calls.
- The private preview is a separate build with its own files. The FashionRise build does not include or mention it.

The build flag is not access control. The preview is locked on the server instead, as described above. If the studio ever joins the main app, every studio API (save, load, export, AI) must enforce its own server check.

## Tests and review

- **Studio Lab:** 52 automated tests pass, plus 21 for the access gate, checking real pixels for strokes, pressure, eraser, layers, undo and redo, memory limits, touch gestures and the gate.
- **Full frontend suite:** 1,282 pass and 47 fail. All 47 also fail on `main` without this work. Vitest also cannot load `push-sw-handlers.test.mjs`, which is a Node test.
- **Type check:** clean.
- **In the browser:** simulated pen pressure changes line width (2 / 6 / 10 px), a finger pans instead of drawing after a pen is used, rotation keeps the artwork, and 1,000-stroke artwork exports at 2048×2732 and 4096×5461. No page errors.
- **Independent code review:** 17 findings, all fixed except one: a separate TypeScript project for the lab, which would not isolate it because `App.tsx` imports the page.

## Limitations

- **No real-device evidence yet.** Frame rate, memory limits, pen pressure and palm handling on real hardware are unproven. Pen input was only simulated.
- **Input delay needs measuring on hardware.** One stroke on the 4096×5461, 1,000-stroke page showed about 50 ms from touch to drawing (p95), while the frame rate stayed at 60.
- Nothing is saved; reloading loses the drawing.
- One pen brush and an eraser. No fills, fabrics, textures, croquis, symmetry, selection or shapes.
- Tiles save memory only where a layer is empty. At 4096×5461 a fully covered layer needs 88 MB, so the 384 MB limit allows about four. The limit itself is an estimate.
- PNG export uses one full-size canvas. The largest document may be too big for Safari on iPhone and iPad.
- Very long strokes pause on release because the whole stroke is painted into tiles at once.
- The picture is softer while zooming in and sharpens on release, with a short pause on large pages.
- WebGL and WebGPU are undecided. Without a GPU this machine cannot judge them fairly.

## Recommendation for Phase 1

**Recommendation: conditional GO.** Continue with this architecture if the device test on the owner's phone and tablet stays near 60 FPS with few missed frames, for zoom as well as drawing.

1. **Device gate first.** Run the device test on at least one mid-range Android phone, one iPhone and one tablet with a pen. If Canvas 2D falls short, replace only `renderer.ts` with a GPU version; the document, input and history do not depend on it.
2. **Documents.** A versioned save format based on vectors, autosave, and import of existing designs without changing them.
3. **Memory.** Release tiles of hidden and off-screen layers, and paint long strokes into tiles while drawing.
4. **Fashion tools.** Port flood fill and fabrics, then textured brushes, croquis layer, symmetry and shapes.
5. **Access.** Move the server check into the FashionRise API when the studio starts saving work.
6. **Technical flats (separate track).** A vector flat model with measurement and annotation anchors, after the three Tech Pack safeguards are fixed.
7. **AI Magic and Try On.** Connect through a flattened PNG export first; both already accept images.
