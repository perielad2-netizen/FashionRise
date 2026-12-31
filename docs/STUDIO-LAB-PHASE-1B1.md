# Studio Lab — Phase 1B.1 (garment coloring and fabrics)

**Status:** live at `https://fashionrise.app/studio-lab` for the owner's account only, build `9ea485aa` (2026-12-31, Asia/Jerusalem). Not merged, not part of the FashionRise app or any native build. **Not tested on a real phone yet. No further phase has started.**

This builds on [Phase 1A](STUDIO-LAB-PHASE-1A.md). Existing designs open as before.

## What works

### Smart fill

Tap the bucket, then tap inside an area of the drawing. The area is colored on a layer of its own, under the lines. Nothing changes until **Apply**.

| Control | What it does |
| --- | --- |
| Close gaps | Treats small openings in a line as closed |
| Tolerance | How different a color may be and still belong to the area |
| Edge | Moves the boundary outwards or inwards |
| Smooth | Rounds off the boundary |
| Lines to follow | All visible artwork, or only the selected layer |
| Add / Remove | The next tap or outline adds to the garment or cuts from it |
| Tap / Draw around | Find the area, or outline it by hand |

- The color ends in the middle of the line, so no white edge shows between them.
- The croquis and your own background picture never count as boundaries.
- An area that is open to the page is not filled. The panel explains why and offers **Close larger gaps**, **Draw around it** or **Fill anyway**.

### Garments

- Each garment keeps its own outline, color, name and layer. Openings such as a neckline or the space between the legs stay clear.
- Tap a garment to select it, recolor it, or change its shape. Lines and shading are separate layers and are never touched.
- **Paint inside** adds a layer that only shows inside the garment, for shadows and highlights.
- Undo and redo cover every step. Dragging a slider or a color counts as one step.

### Fabrics

Cotton, linen, denim, knit, silk, satin, velvet, leather, lace and chiffon.

- **The textures are computed by our own code**, not photographs, so there are no licenses to manage. They repeat without a visible seam. A second, much larger layer of folds hides the repetition.
- Pattern size, turn, position, opacity and color stay editable after saving.
- Lace and chiffon are see-through. **Lining** puts the garment's color behind them.
- **My fabric** uses your own picture. If its edges do not match, they are blended into each other.
- This is flat illustration. The pattern does not bend around the body.

### Saved designs are protected

- A damaged design opens as a **recovered copy**. The original is never overwritten.
- The last version that opened correctly is kept as a backup.
- A merge that would change Multiply or Screen colors is now always refused, with an explanation. This removes the exception described in Phase 1A.
- Strokes are saved before the small preview picture is made, so closing the page quickly loses less.

## The pauses on the Samsung

The owner's report showed pauses of 510 ms (complex artwork), 1311 ms (large document) and 629 ms (pencil).

**What was reproduced on the test machine.** Opening artwork paints hundreds of strokes at once. The browser only queues that work for the graphics chip, and the first strokes then had to wait for the queue. The three slow results on the phone each came right after artwork was loaded, so this is the **likely** cause there too. Only a new test on the phone can confirm it.

**What changed**

- Opening a design now finishes the queued work before it hands over the page.
- Brush textures are prepared before the first stroke.
- The first brush stroke after loading peaked at 33–67 ms on the slowed test machine, down from 117–183 ms.

**What was ruled out there.** 60 strokes with regular autosaves, processor slowed 4×:

| Suspect | Result |
| --- | --- |
| Memory clean-up by the browser | 41 clean-ups, 116 ms in total, longest 11 ms |
| Memory growth | Script memory 7 MB before, 8 MB after |
| Longest block of the page | 115 ms, while drawing a frame. No autosave took longer than that. |

A phone short of memory can still behave differently.

**A more honest report.** It now lists every display rate that occurred and judges each frame by the rate at that moment. Pauses are attributed to the drawing engine, the graphics chip, other script on the page or a stopped page, and the last heavy work before the pause is named. If the browser gives no evidence, the report says so.

## Performance

**Read this first.** These numbers come from a cloud machine with 4 cores and **no graphics chip**, using Chrome's phone profile. They compare versions. They do not prove how a real phone behaves.

### Drawing, against Phase 1A

Processor slowed 4×, 3 runs each. Release is the longest gap between frames after lifting, as median / maximum. Phase 1A was measured in an earlier session.

| Scenario | Phase 1A | Phase 1B.1 |
| --- | --- | --- |
| Rapid strokes | 59.3 FPS, 17 / 17 ms | 59.1 FPS, 17 / 17 ms |
| 300-stroke artwork | 59.0 FPS, 33 / 50 ms | 58.7 FPS, 33 / 67 ms |
| 1,000-stroke artwork | 59.6 FPS, 17 / 50 ms | 59.6 FPS, 17 / 50 ms |
| One 8-second stroke | 59.6 FPS, 133 / 150 ms | 59.6 FPS, 133 / 133 ms |
| Pinch zoom | 60 FPS, 33 / 33 ms | 60 FPS, 50 / 50 ms |
| Pinch zoom while turning | 60 FPS, 183 / 200 ms | 60 FPS, 200 / 200 ms |
| Slowest of the eight brush tests | 56.7 FPS (pencil, marker) | 58.7 FPS (pencil, charcoal) |

Drawing speed is unchanged, and every brush now meets the 57 FPS target. Lifting after a pinch takes one frame longer. At full speed every scenario runs at 60 FPS.

### Garments and fabrics

Built-in device test on the production build. The fabric is moved while three garments with fabrics are shown.

| Measurement | Complex, full speed | 4096×5461, full speed | Complex, 4× slower | 4096×5461, 4× slower |
| --- | --- | --- | --- | --- |
| Tap until the area shows (median) | 364 ms | 461 ms | 603 ms | 1048 ms |
| Moving a shape slider (median) | 20 ms | 10 ms | 26 ms | 15 ms |
| Changing the color | 60 FPS | 60 FPS | 60 FPS | 60 FPS |
| **Moving the fabric** | 60 FPS | 60 FPS | **35 FPS** | **35 FPS** |
| Drawing over three fabrics | 60 FPS | 60 FPS | 60 FPS | 60 FPS |
| Drawing inside a garment | 60 FPS | 60 FPS | 60 FPS | 60 FPS |
| Longest pause after zooming | 123 ms | 247 ms | **482 ms** | **972 ms** |
| Memory | 225 MB | 424 MB | 225 MB | 424 MB |

- **Below target:** moving a fabric on the slowed machine. It started at 18 FPS and is now 35. What remains is filling pixels, which a phone's graphics chip does much faster than this machine. Check it on the phone.
- **The pause after zooming a 4K page with fabrics** can reach a second on the slowed machine. The picture stays visible while it is sharpened.
- Without garments, a 4096×5461 page uses 383 MB while drawing and 266 MB after a pause, close to Phase 1A (375 and 258 MB).
- Finding areas and making fabrics runs in the background, so drawing is not blocked. A new fabric shows as a plain color until it is ready, about half a second here.

## Architecture

```text
GarmentTool (taps, outlines, draft) → worker: AreaFinder → outline of the area
        ↓ Apply                       worker: fabric maps → FabricLibrary
ArtworkDocument: regions + fill layers ─────────────────────────┘
        ↓                                                       ↓
ProjectSession (saved format 2)                 LayerCompositor (changed area only)
```

- **A garment is an outline, not pixels.** It stays sharp at any zoom, and a change of color rewrites only a few bytes.
- The search for an area uses a reduced copy of the page of at most 3 megapixels, made once per drawing state. Nothing reads the full page while a finger draws.

### Saved format, version 2

Version 1 plus an optional `regions` list per side, and `regionId` and `fill` on layers. Designs without garments are still written as version 1. Uploaded fabrics are stored with the design. The browser database itself did not change.

**After a rollback**, build `848773c1` refuses designs that contain garments as "newer version" and leaves them untouched. All other designs open normally.

### Room for Tech Packs

- Every garment has an ID that never changes, plus a name and an optional material note such as "98% cotton, 2% elastane".
- The note is separate from the texture shown, so changing the picture never changes the material.
- No physical measurement is stored or calculated from the drawing. Nothing is connected to Tech Pack.

## Isolation

- Same gate as before. With the exact deployed files, signed-out, forged, ordinary and other-admin visitors were sent away and got 404 for every lab file checked. On the live site this was checked for signed-out and forged visitors.
- **Not checked:** the owner's own sign-in on the live site with this build.
- The live app, API, database and nginx configuration were not touched. The live drawing engine's files are unchanged.
- Production and native builds were made with the lab flag deliberately on. Neither contains lab code.
- No migrations, native builds or AI calls. In the browser test the lab made no request other than for its own files.

## Tests and review

- **204 unit tests** (147 in Phase 1A) on real pixels.
- **34 browser scenarios** in Chrome with a phone profile. 15 are new and include the whole acceptance scenario: blouse, trousers and shoes on a croquis, independent colors, clear skin and openings, denim, undo, redo, reopening and export with and without the croquis.
- **23 access tests** for the gate.
- **Independent review:** two reviewers reported 29 findings, partly the same ones. The most serious, an uploaded fabric that erased the page around its garment, was fixed and has its own tests. Three minor ones were left and are listed below.
- **Full frontend suite:** 1,433 tests pass and 48 fail. The count of failures is the same as on `main`, all outside the lab.

## Limitations

- **Not tested on a real phone or tablet.** All speed figures for this phase come from the test machine.
- Fabric patterns are flat and do not follow folds or the body.
- Coloring needs lines that enclose an area, or an outline drawn by hand. Very sketchy, broken lines may need **Draw around**.
- Holding a slider still for about a second during a drag splits it into two undo steps.
- The first stroke painted on a color layer creates a layer, so taking it back needs two undos.
- If the browser resets its graphics while the page is open, the page may need a reload. Saved strokes are safe.
- Designs still live in one browser on one device, with no cloud copy.
- No shape tool, symmetry, selection, transform or text.

## Test it on your phone

1. Open `https://fashionrise.app/studio-lab` in the same browser as before and reload it.
2. Open your earlier outfit. It should look exactly the same.
3. **Fill:** tap the bucket, tap the blouse, pick a color, **Apply**. Tap **+** and do the same for the trousers.
4. **Fabric:** tap the trousers → **Fabric** → **Denim**. Change the pattern size, then **Move pattern** and drag on the page. Is it smooth?
5. **Your own fabric:** choose **My fabric** and a photo.
6. **Shading:** garment → **Garment** → **Paint inside**, then draw a shadow.
7. **Safety:** undo, redo, close the browser, reopen. Export with and without the croquis.
8. **Measure:** menu → **Automatic test** (a few minutes, do not touch the screen), then **Test my finger and pen**, then copy the report.

**What to compare:** the pauses that were 510, 1311 and 629 ms, and "Moving the fabric".

## Run and check it

```bash
cd web-ui
npm run dev:studio-lab                      # then open /studio-lab
npx vitest run src/studio-lab
npm i --prefix /tmp/webv1-qa playwright-core
node scripts/studio-lab/acceptance.mjs      # drawing, layers, saving; needs the dev server
node scripts/studio-lab/garments.mjs        # fill, garments, fabrics, damaged designs
LAB_ONLY=1 node scripts/studio-lab/benchmark.mjs out.json
python3 -m pytest ../deploy/studio-lab/test_gate.py
```

Deployment and rollback: [`deploy/studio-lab/README.md`](../deploy/studio-lab/README.md).
