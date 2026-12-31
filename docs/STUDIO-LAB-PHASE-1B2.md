# Studio Lab — Phase 1B.2 (precision drawing and fashion details)

**Status:** ready for the owner's phone test. Private preview only. Not merged, and not part of the FashionRise app or any native build.

This builds on [Phase 1B.1](STUDIO-LAB-PHASE-1B1.md), which the owner accepted after testing on a Samsung phone. Designs from Phase 1A and Phase 1B.1 still open. A design that uses the new shapes is saved as format version 3. An older studio refuses that version and leaves the design untouched.

## What changed

### After Apply

Apply keeps the new garment selected. Color, Fabric and Garment stay on the panel, so the garment can be dressed immediately. **Done** is on the left, away from Apply, so the tap that applies a garment does not close the panel. **Hide** collapses the panel and keeps the garment selected.

**Paint inside** leaves the garment outline on the page. The banner names the garment: "Painting inside … only". Tapping the banner returns to a normal drawing layer.

The same Apply behavior is used for Smart Fill and for an area drawn by hand.

### Shapes

Shapes stay editable. The page is redrawn from the shape, not from a flattened picture.

Line, circle, ellipse, rectangle, rounded rectangle, square, triangle, polygon, curve and free path.

Each shape has stroke color, fill or no fill, thickness, opacity, solid, dashed or dotted line, rotation, size and flip. A square or a circle keeps equal sides from the drag, with no key. Corners can be sharp or rounded. **Keep proportions** locks the aspect ratio.

After drawing, a shape can be moved, resized, rotated, duplicated, deleted, flipped and recolored. Curves and paths have points that can be dragged. Undo and redo cover these edits. Ids stay the same when a shape is edited.

Shapes take part in Smart Fill, because fill looks at the drawn page. They are saved with the design and included in export.

### Fashion details

- **Button:** round, two-hole, four-hole or snap. Size, outline, color and optional thread.
- **Button row:** tap the first button, then the last. The chosen number of buttons is spaced evenly, including on a diagonal or a curve. The row stays one object. Count, size, curve and color can be changed afterwards. **Detach button** turns the row into separate buttons.
- **Pocket:** patch, rounded, pointed, flap, welt and jeans. Drag to set the size. The style can be changed afterwards.
- **Stitch:** tap along the seam, then **Finish**. Single, double, dashed, zigzag or decorative. Length, spacing, width and offset can be changed afterwards. **Cancel** drops an unfinished path.

These details keep a stable id and optional notes for a later tech pack: the parent garment when the detail sits inside one, a material or color name, a construction note, and a quantity. Canvas size is not treated as a real garment measurement. The tech pack itself is not built yet.

### Selection, symmetry and the phone layout

**Select** picks a shape or a freehand stroke. Rectangle and lasso select several objects. The selection can be moved, resized, rotated, grouped, aligned, spaced evenly, flipped and reordered. Locked and hidden layers are skipped. A drag is one undo step. A second finger cancels the drag and moves the page.

**Mirror left-right** or **Mirror up-down** draws the other side as well. The axis can be moved, because a croquis is not always symmetrical. Snapping and guides can be turned off. Snapping uses the page center and nearby angles.

The bottom bar scrolls sideways on a narrow phone, so the new tools do not shrink the canvas. In landscape the bar scrolls if the screen is short. **Shapes and details** and **Select** open a panel that can be hidden without losing the selection. The page moves up so the panel does not cover the drawing.

## How to test on the phone

1. Open `https://fashionrise.app/studio-lab` while signed in as the owner.
2. Start a design with the female croquis.
3. Draw a closed blouse and press **Fill garments**. Tap inside, then **Apply**. The panel should stay on that garment, with Color and Fabric.
4. Choose a fabric, then **Done**.
5. Open **Shapes and details**. Add four buttons in a row on a slight diagonal, two pockets, and a double stitch.
6. Turn on **Mirror left-right**, draw one jeans pocket, and check the matching pocket.
7. Select a pocket, move it and resize it. Change a button's size and color.
8. Undo and redo several steps. Leave the design, open it again, and check that the shapes can still be edited.
9. Export with the croquis and without it. The freehand lines, shading, garment colors and fabrics should still be there.
10. Open a design saved before this update and confirm it still opens.
11. Run **Device test** from the menu and send the report. That report is the phone measurement. Numbers below are from the test machine only.

## Checks on the test machine

These runs used Chrome on a cloud machine with no phone graphics chip.

- Studio Lab unit tests: 215 passed, including the new shape checks.
- `scripts/studio-lab/shapes.mjs`: Apply keeps the garment open, a button row can be resized from the panel, shapes survive reload, and the toolbar stays within a 360×601 screen.
- `scripts/studio-lab/acceptance.mjs`: drawing, layers, saving, newer-version refusal, export and turning the phone all passed.
- `scripts/studio-lab/garments.mjs`: the Phase 1B.1 garment checks passed, including paint inside and export.
- Access checks: `deploy/studio-lab/test_gate.py`, 23 passed.
- Acceptance outfit on this machine: off-shoulder blouse, cotton, four diagonal buttons, two pockets, double stitch, denim trousers, mirrored jeans pockets, button size and color, pocket move, undo, redo, reload, and export with and without the croquis. The shapes kept their ids.

Drawing speed, one run, Studio Lab only:

| Scene | Full speed | Processor slowed 4× | Phase 1B.1, slowed 4×, 3 runs |
| --- | --- | --- | --- |
| Rapid strokes | 60 FPS | 58.9 FPS | 59.1 FPS |
| 1,000-stroke artwork | 60 FPS | 59.6 FPS | 59.6 FPS |

These two scenes match Phase 1B.1 on this machine. They are not phone measurements, and the other Phase 1B.1 scenes were not re-run.

Shape timing on this machine, drawing with the test canvas, not a phone:

| Work | Time |
| --- | --- |
| Place 100 shapes on 2048×2732 | 29 ms |
| Place 500 shapes | 21 ms |
| Place 1,000 shapes | 46 ms |
| Hit-test 1,000 shapes | 1 ms |
| Move 1,000 shapes | 34 ms |
| Place 200 shapes on 4096×5461 | 61 ms |
| Move 200 shapes on 4096×5461 | 64 ms |
| Place one button row | 4 ms |

These times are not frame rates. The phone frame rate for shapes, mirrored drawing and moving a selection is still unmeasured.

## What is not done

- The full acceptance outfit has been drawn in a phone-sized browser, not by hand on the owner's phone.
- Phase 1B.1 phone numbers are the latest real-device baseline. This phase has no new Samsung measurements.
- The 4K pauses and the memory growth reported after Phase 1B.1 were not remeasured on the phone. Shape drawing rebuilds only the tiles it touches. That does not by itself explain the earlier memory rise from Phase 1A to Phase 1B.1.
- Moving a selection of freehand strokes moves the stroke and redraws it. Very soft brushes can look slightly different after a move.
- A mirrored freehand stroke is a second stroke. Undo removes the pair together only when symmetry created both in the same step.
- **Detach button** separates the whole row into individual buttons.
- Buttons are small when the whole croquis is fitted. Zoom in to judge the size.
- Text is not included.

## Safety

The preview stays owner-only. The production drawing engine, native apps, database and nginx config are unchanged. No paid AI calls. Nothing is merged to `main`.
