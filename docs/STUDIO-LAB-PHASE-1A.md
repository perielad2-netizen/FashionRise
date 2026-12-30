# Studio Lab — Phase 1A (professional drawing foundation)

**Status:** live at `https://fashionrise.app/studio-lab` for the owner's account only, build `848773c1` (2026-12-30, Asia/Jerusalem). Not merged, not part of the FashionRise app or any native build. **Waiting for a real-device test. Phase 1B has not started.**

Phase 1A turns the prototype from [Phase 0 and 0.5](STUDIO-LAB-PHASE-0.md) into a usable drawing studio: brushes, layers, croquis, saved designs and a mobile workspace. It still shares no code or data with the live studio. The one exception is read-only: the built-in croquis pictures come from the same files.

## What works

### Brushes

| Brush | How it behaves | Pen pressure | Pen tilt |
| --- | --- | --- | --- |
| Graphite pencil | Paper grain fixed to the page, builds up | Width and darkness | Wider and lighter |
| Technical fineliner | Even line | Barely changes width | – |
| Pressure ink | Swells and tapers | Width | – |
| Fashion marker | Oval nib, translucent; darkens where strokes overlap, not within one stroke | – | – |
| Soft charcoal | Broad grain with loose crumbs, builds up | Width and darkness | Wider |
| Soft airbrush | Smooth build-up, limited by the stroke's opacity | Strength | – |
| Precision eraser | Crisp; lower the hardness for a soft edge | – | – |

- Size, opacity, smoothing and stabilization apply to every brush. Hardness applies to the airbrush and eraser, flow to the pencil, charcoal and airbrush. Settings that would do nothing are not shown.
- **Without a pen:** quick finger strokes get lighter and thinner, slow ones heavier, so lines taper on their own.
- **Stabilization** pulls the line behind the finger like a string. The line still ends where the finger lifts.
- The brush list shows a real stroke of each brush, drawn by the same code as the page.

### Layers

Add, rename, duplicate, delete, reorder, hide, lock, thumbnails, opacity, clipping and merging, with normal, multiply and screen blending. Up to 24 layers per side.

- **Undo and redo** work for the whole page and, separately, for the selected layer.
- **Merged layers stay editable data.** The strokes are kept, not replaced by a picture.
- A merge that would visibly change the picture is refused with a reason. One case is accepted: merging a multiply or screen layer into a normal one can look different where the lower layer is empty and there is artwork below it.

### Croquis

- 10 built-in FashionRise figures, on a locked reference layer that is never part of the artwork.
- Opacity, show or hide, blank page, or a picture of your own.
- Front and back are separate drawings with their own layers and undo. Poses without a back view leave the back blank.
- Export leaves the croquis out unless you ask for it.

### Saved designs

- **Saved on the device, in that browser only.** Nothing is uploaded. Clearing the browser's data deletes the designs, and another phone will not show them.
- Autosave starts 1.2 seconds after the last change and at the latest after 5 seconds of steady drawing. It never runs while a finger is down.
- After a crash the last open design comes back with a message.
- New, open, rename, duplicate, delete. A design open in one tab cannot be edited in another.
- Export as PNG on white paper or with a transparent background, at full page size.

### Workspace

Full-screen canvas with floating controls, quick size and opacity sliders beside the page, bottom sheets on phones and side panels on larger screens, full-screen drawing, two-finger pan, zoom and rotation, and one tap to straighten. In landscape the tools move to the side.

## Benchmark accuracy

**117 FPS on a "60 Hz" phone.** A page cannot draw more frames than the display shows, so the display was running above 60 Hz during the finger test. The 60 Hz figure had been measured with nobody touching the screen. Many phones raise their display rate while touched, which fits both numbers and the slower scripted tests, because those involve no touch. This is the likely cause, but it can only be confirmed on the phone. The report now shows both: the rate at rest, and the rate during each run.

**What changed in the report**

- Each run has its own ID, start time and length.
- "Late" frames are counted against the display rate of that run, next to the fixed 20 ms limit used before.
- Every pause over 80 ms is attributed to the drawing engine, other script on the page, the browser or phone, or the page being in the background.
- Every brush is measured on a 1,000-stroke page.

The 8,983 ms release in the earlier report cannot be explained afterwards, because that version did not record causes. If it happens again, the report will name one.

## Performance

**Read this first.** These numbers come from a cloud machine with 4 cores and **no graphics chip**, using Chrome's phone profile. They compare versions fairly. They do not prove how a real phone behaves.

### Against Phase 0.5

Same session, same script, 3 runs each, processor slowed 4×. Release is the longest gap between frames after lifting, as median / p95 / maximum.

| Scenario | Phase 0.5 (`26ff3d14`) | Phase 1A |
| --- | --- | --- |
| Rapid strokes | 59.3 FPS, release 17 / 17 / 17 ms | 59.3 FPS, release 17 / 17 / 17 ms |
| 300-stroke artwork | 59.0 FPS, 33 / 50 / 50 ms | 59.0 FPS, 33 / 50 / 50 ms |
| 1,000-stroke artwork | 59.6 FPS, 33 / 50 / 50 ms | 59.6 FPS, 17 / 33 / 50 ms |
| One 8-second stroke | 59.6 FPS, 133 / 133 / 133 ms | 59.6 FPS, 133 / 150 / 150 ms |
| Pinch zoom | 60 FPS, 33 / 33 / 33 ms | 60 FPS, 33 / 33 / 33 ms |
| Pinch zoom while turning the page | not available | 60 FPS, **183 / 200 / 200 ms** |

At full speed every scenario runs at 60 FPS in both versions, and release takes 17 ms. The exception is turning the page, which takes 33 ms. A turned page needs a larger canvas, and allocating it is the cost.

Earlier zoom comparisons used a pinch that also twisted by 18°. Phase 0.5 ignored the twist, so the benchmark now measures zooming and turning separately.

### Every brush

On 1,000-stroke artwork. No touch samples were lost.

| Brush | Full speed | 4× slower: FPS / missed | 4× slower: main thread | 4× slower: release median / max |
| --- | --- | --- | --- | --- |
| Pencil | 59.7 FPS | 56.7 / 0.6% | 22% | 67 / 83 ms |
| Fineliner | 60 FPS | 58.7 / 0.6% | 21% | 33 / 33 ms |
| Ink | 60 FPS | 59.0 / 0.6% | 19% | 33 / 50 ms |
| Marker | 59.7 FPS | 56.7 / 0.6% | 24% | 83 / 133 ms |
| Charcoal | 59.7 FPS | 57.1 / 0.6% | 28% | 100 / 133 ms |
| Airbrush | 60 FPS | 58.0 / 1.1% | 24% | 133 / 133 ms |
| Eraser, crisp | 60 FPS | 58.7 / 0.6% | 17% | 33 / 50 ms |
| Eraser, soft | 60 FPS | 58.7 / 0.6% | 19% | 67 / 83 ms |

At full speed every brush finishes in 17 ms. On the slowed processor, textured brushes also pause once for up to 200 ms at the start, while their texture is made. Pencil and marker average just under the 57 FPS target there because of that pause.

### High-resolution memory

Built-in device test, phone profile, all buffers included.

| Page | Phase 0.5 | Phase 1A, drawing without a pause | Phase 1A, after a pause |
| --- | --- | --- | --- |
| 2048×2732, 4 layers, 1,000 strokes | 165 MB | 174 MB | 174 MB |
| 4096×5461, 3 full layers, 1,500 strokes | 366 MB | 375 MB | **258 MB** |

The saving starts about a third of a second after the last stroke. **The peak has not gone down**: someone who draws without any pause still uses as much as before.

## Architecture

```text
pointer events → InputController → StrokeBuilder (raw samples → smoothed marks)
                                        ↓
React ← state changes only      StudioEngine → TilePainter + BrushPainter → 256 px tiles
                                        ↓
ProjectSession (autosave, recovery) ← ArtworkDocument (strokes, layers, history)
        ↓                               ↓
ProjectStore (IndexedDB)        LayerCompositor → Renderer (changed area only)
```

- **Strokes are the source of truth.** Pixels can always be rebuilt from them, pixel for pixel. A test checks this for every brush.
- **No React update per pointer sample.** React hears about a stroke once, when it ends.
- **No full redraw while drawing.** Only the rectangle that changed is painted.
- **Memory.** Above 120 MB, layers other than the selected one are kept at half resolution and sharpened when selected or exported. The hidden side is kept as strokes only when it is large. Undo pixels are limited to 64 MB; older steps are rebuilt from strokes. Layer pixels are limited to 384 MB, and a stroke that does not fit is refused with a message.

### Saved format, version 1

| Store | Contents |
| --- | --- |
| `projects` | One manifest per design: format, version, page size, both sides, layers, groups, reference |
| `strokes` | One record per stroke: brush, settings and raw samples (x, y, pressure, tilt) |
| `assets` | Imported reference pictures |
| `summaries` | Name, date and small preview for the designs list |

The database is named after the signed-in account. Each save is one transaction, so a crash leaves either the previous version or the new one. A design from a newer version is refused and left untouched. Sections the editor does not know are kept when it saves.

## Room for technical flats and Tech Packs

**Design only. Nothing here is implemented or connected.** The version 1 format allows these additions without converting existing designs.

| Future part | How it joins |
| --- | --- |
| Technical flats | New item types next to `stroke` and `group`, such as an editable path. Items are already a tagged list with stable IDs. |
| Garment components | A `components` section: ID, kind (sleeve, collar, pocket) and the item IDs that draw it, on either side. |
| Annotations | An `annotations` section: text plus an anchor to an item or component ID and a position on it, so the note follows when the drawing moves. |
| Measurements | A `garment.measurements` section, separate from all drawing data. |
| Materials | A `garment.materials` section, referenced by component ID. |

**Rules**

1. **Drawing size is never garment size.** Page coordinates are pixels. No physical measurement is calculated from them.
2. A measurement holds its own value, unit, tolerance and two anchors that only say where to draw the line. Moving the drawing never changes the value.
3. Every physical value has an origin (`designer`, `ai`, `estimate`, `calculated`) and a separate status (`suggested`, `confirmed`) with who confirmed it and when. Nothing may overwrite a confirmed value automatically.
4. New item types raise the format version, because an older editor could not draw them. New top-level sections do not.

The three Tech Pack problems listed in the [Phase 0 audit](STUDIO-LAB-PHASE-0.md#tech-pack-audit) must be fixed before anything is connected.

## Isolation

- Served by the same separate gate as Phase 0.5. Signed-out, forged, ordinary and other-admin visitors are sent away and get 404 for every lab file, croquis pictures included. Checked locally with the exact deployed build, and on the live site for signed-out and forged visitors.
- **Not checked:** the owner's own sign-in on the live site with this build.
- The live app, API, database and nginx configuration were not touched by this deployment.
- Production and native builds were made with the lab flag deliberately on. Neither contains lab code.
- The live drawing engine's files are unchanged. No migrations, API changes, native builds or AI calls.
- The lab page is still not allowed to make any network request except for its own files.

## Tests and review

- **147 unit tests** on real pixels: every brush, layers, clipping, merging, random undo and redo, memory limits, saved format, gestures.
- **19 browser scenarios** in Chrome with a phone profile: drawing with every brush, saving, a killed browser, two tabs, a full disk, a dropped database, a design from a newer version, rotation, full screen, export.
- **23 access tests** for the gate.
- **Independent review:** two reviewers reported 29 problems in storage, interface and engine. All were fixed, except the merge case listed under Layers.
- **Full frontend suite:** 1,376 tests pass and 48 fail; the same tests also fail on `main`, and vitest cannot load `push-sw-handlers.test.mjs` there either.

## Limitations

- **Phase 1A has not been tested on a real phone or tablet yet.** Real pen pressure, tilt and palm handling are unproven; pens were only simulated.
- Designs live in one browser on one device. There is no cloud copy, and the browser may delete them if storage runs very low.
- The 4096×5461 export needs one full-size picture in memory. Check it on a real phone; iPhones are the most likely to refuse.
- On a slow phone, expect a short pause after turning the page and after long airbrush, charcoal or marker strokes.
- Very long strokes still pause when the finger lifts, because the whole stroke is painted at once.
- Artwork from the live studio cannot be opened here, and designs from here cannot go to Magic, Try On or Tech Pack.
- No fills, fabrics, symmetry, selection, transform, shapes or text.

## Test it on your phone

1. Sign in at `https://fashionrise.app` in the phone's browser, then open `/studio-lab` in the same browser. If it was already open, reload it.
2. **Draw:** pick a croquis. Try each brush with quick and slow strokes. Look at the pencil's grain, the marker's overlaps and the airbrush's smoothness.
3. **Save:** draw something, close the browser completely, open `/studio-lab` again. The drawing should be there.
4. **Zoom and turn** with two fingers, then tap **Straighten**.
5. **Layers:** add one, set it to Multiply, clip it, then undo.
6. **Export:** menu → **PNG on white paper**. Repeat with a new design in the **Print** page size.
7. **Measure:** turn battery saver off. Menu → **Automatic test** (about 2 minutes, do not touch the screen), then **Test my finger and pen**, then copy the report.

If possible, repeat step 7 on a tablet with a pen and on an iPhone.

**What to look for in the report:** "display" is the display rate during each run, and any pause line names its cause.

## Run and check it

```bash
cd web-ui
npm run dev:studio-lab                      # then open /studio-lab
npx vitest run src/studio-lab               # engine, format and interface logic
npm i --prefix /tmp/webv1-qa playwright-core
node scripts/studio-lab/acceptance.mjs      # whole app in Chrome, needs the dev server
node scripts/studio-lab/benchmark.mjs out.json
python3 -m pytest ../deploy/studio-lab/test_gate.py
```

Deployment and rollback: [`deploy/studio-lab/README.md`](../deploy/studio-lab/README.md).
