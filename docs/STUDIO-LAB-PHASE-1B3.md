# Studio Lab Phase 1B.3 — Freehand precision

Private web preview branch only. Based on `a1ce6c95`. Deployment and physical device testing are pending.

## Drawing

- The third tool in the dock toggles Precision. Touch down where the mark starts. The magnifier follows the finger and shows the tip with a crosshair. A drag moves the tip one fifth of that distance. Pinch still cancels a tentative stroke and navigates the page.
- With pencil, fineliner or ink, draw a line, circle or rectangle and pause at the end for 450 ms. Lift to accept, or keep moving to resume the original gesture. A quick lift always keeps the freehand path. The result uses one undo step.
- Tap the active brush, then Details. Pick a stitch, double stitch, zigzag, dotted seam, flower lace, rhinestones, pearls or embroidery. Drag along a seam. Width and opacity use the existing side sliders. The marks are evenly spaced in the drawing regardless of speed.
- The menu under Advanced tools keeps previous shapes and selections editable. Apply still keeps a new garment open.

## Storage and rollback

The magnifier copies a small area of the visible canvas once per updated frame. It never enters saved artwork or export. Snapped lines and curves use regular stroke samples. Detail brushes use their own stroke ids and the same tile painter for live drawing, replay and export.

Formats 1 to 3 still open. Projects use format 4 only when either side contains a detail stroke, including inside a group. Earlier readers refuse newer versions before recovery. If rolling back, retain the browser data and use a compatible build to reopen those projects.

## Verification

- TypeScript check scoped to the preview and Vite private preview bundle passed. The full application and legacy comparison harness were outside the local checkout.
- 281 Studio Lab tests and 23 access gate tests passed.
- The local Chromium scripts passed 19 acceptance, 15 garment, 3 shape and 4 precision scenarios. The precision script uses a 360 × 601 touch viewport and checks cancellation, draw and hold, resuming freehand, undo, all eight brushes, persistence and transparent PNG export.
- Real finger comfort, pen input and frame rates remain unmeasured on this build.

Run the full preview build in the complete checkout before following [private deployment instructions](../deploy/studio-lab/README.md). Leave production, native apps and the database alone.
