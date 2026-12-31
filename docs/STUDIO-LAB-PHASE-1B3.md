# Studio Lab Phase 1B.3 — Freehand precision

Private web preview branch only. Based on `a1ce6c95`. Deployed as build `93977c19` at `https://fashionrise.app/studio-lab`. Physical phone testing of the small circle fix is pending. Reload the page if an earlier preview is still open.

## Small circle follow-up, 2027-01-01

The owner recording showed several open loops along a neckline. The old recognizer required a nearly circular path and a 14 CSS pixel span with Precision off.

- Tap Brushes → Details → Small circles. Tap the page to stamp a hollow circle, or drag along a curve for evenly spaced rings. The upper side slider sets the outer diameter. The current color, opacity and garment mask apply. Each gesture takes one undo step.
- For freehand drawing, hold the end of a small loop with fineliner, pencil or ink. The recognizer now tolerates a small gap and accepts smaller circles independently of the minimum line length. It limits stroke width on the snapped circle to keep the center open. The next stroke retains its original width. Lifting immediately keeps the original drawing.
- Only the new rings brush requires format 5. Original detail strokes remain format 4. Held circles still use standard brush samples. Retain browser storage on rollback to `f0b093fb` and reopen format 5 drawings with a compatible build.
- Preview TypeScript check and Vite build passed in the partial checkout, along with 288 Studio Lab unit tests and five Chromium touch scenarios at 360 × 601. These include a nine-pixel imperfect held loop, a single tap and a row, undo and redo, reopening, and transparent PNG pixel checks at the center, rim and gap.

## Drawing in `f0b093fb`

- The third tool in the dock toggles Precision. Touch down where the mark starts. The magnifier follows the finger and shows the tip with a crosshair. A drag moves the tip one fifth of that distance. Pinch still cancels a tentative stroke and navigates the page.
- With pencil, fineliner or ink, draw a line, circle or rectangle and pause at the end for 450 ms. Lift to accept, or keep moving to resume the original gesture. A quick lift always keeps the freehand path. The result uses one undo step.
- Tap the active brush, then Details. Pick a stitch, double stitch, zigzag, dotted seam, flower lace, rhinestones, pearls or embroidery. Drag along a seam. Width and opacity use the existing side sliders. The marks are evenly spaced in the drawing regardless of speed.
- The menu under Advanced tools keeps previous shapes and selections editable. Apply still keeps a new garment open.

## Storage and rollback for `f0b093fb`

The magnifier copies a small area of the visible canvas once per updated frame. It never enters saved artwork or export. Snapped lines and curves use regular stroke samples. Detail brushes use their own stroke ids and the same tile painter for live drawing, replay and export.

Formats 1 to 3 still open. Projects use format 4 only when either side contains a detail stroke, including inside a group. Earlier readers refuse newer versions before recovery. If rolling back, retain the browser data and use a compatible build to reopen those projects.

## Verification

Checked in the complete checkout on commit `93977c19` before the private deploy:

- `tsc -b` and `npm run build:studio-lab-preview` passed. The preview bundle contains `93977c19`.
- Studio Lab lint reported the two existing bench warnings and one immutability warning on the precision flag in `Workspace.tsx`.
- 288 Studio Lab tests and 23 access gate tests passed.
- Local Chromium passed 19 acceptance, 15 garment, 3 shape and 5 precision scenarios. The precision script uses a 360 × 601 touch viewport.
- The committed acceptance script still stamps a newer design as version 5. Version 5 is now readable, so that check was rerun with version 6 and the design stayed untouched. The script itself was left unchanged.
- Real finger comfort, pen input and frame rates remain unmeasured on this build.

## Deployment

Build `93977c19` is in `/opt/fashionrise-studio-lab/releases/93977c19`. The deployed bundle `index-DGU-mYdu.js` contains `93977c19`. The previous preview build was `f0b093fb`. Production release `cf26c46d-fashionrise-feed-preload`, the API, the database and nginx were left unchanged. An anonymous visit still shows the gate, and lab scripts return 404 without the owner cookie.

A design that uses the small circles brush is saved as format version 5. Roll back to `f0b093fb` with `ln -sfn /opt/fashionrise-studio-lab/releases/f0b093fb /opt/fashionrise-studio-lab/current && systemctl restart fashionrise-studio-lab`. That build refuses format 5 and leaves those designs untouched. Detail strokes without the circle brush remain format 4 and still open on `f0b093fb`.

**Next** — Owner taps for a single circle and drags along a neckline on the Samsung. Stop for that feedback. No main merge.
