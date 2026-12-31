# Studio Lab — Phase 1B.2 (precision drawing and fashion details)

**Status:** ready for the owner's phone test. Private preview build `57589ae5` at `https://fashionrise.app/studio-lab`. Reload the page if an earlier preview is still open. Not merged, and not part of the FashionRise app or any native build. Roll back to Phase 1B.1 with build `9ea485aa`.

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

**Mirror left-right** or **Mirror up-down** draws the other side as well, for shapes and for freehand lines. The mirror stays on after **Done**, and the guide stays on the page, so the matching side can be drawn with a brush. Open **Shapes and details** and choose **No mirror** to turn it off. The axis can be moved, because a croquis is not always symmetrical. Snapping and guides can be turned off. Snapping uses the page center and nearby angles.

The bottom bar scrolls sideways on a narrow phone, so the new tools do not shrink the canvas. In landscape the bar scrolls if the screen is short. **Shapes and details** and **Select** open a panel that can be hidden without losing the selection. The page moves up so the panel does not cover the drawing.

## How to test on the phone

1. Open `https://fashionrise.app/studio-lab` while signed in as the owner, and reload so the page is build `57589ae5`.
2. Start a design with the female croquis.
3. Draw a closed blouse and press **Fill garments**. Tap inside, then **Apply**. The panel should stay on that garment, with Color and Fabric.
4. Choose a fabric, then **Done**.
5. Open **Shapes and details**. Add four buttons in a row on a slight diagonal, two pockets, and a double stitch.
6. Turn on **Mirror left-right**, draw one jeans pocket, press **Done**, and draw a short line. The matching pocket and the matching line should appear. Choose **No mirror** when finished.
7. Select a pocket, move it and resize it. Change a button's size and color.
8. Undo and redo several steps. Leave the design, open it again, and check that the shapes can still be edited.
9. Export with the croquis and without it. The freehand lines, shading, garment colors and fabrics should still be there.
10. Open a design saved before this update and confirm it still opens.
11. Run **Device test** from the menu and send the report. That report is the phone measurement. Numbers below are from the test machine only.

## Checks on the test machine

These runs used Chrome on a cloud machine with no phone graphics chip.

- Studio Lab unit tests: 222 passed, including the shape, undo and selection checks.
- `scripts/studio-lab/shapes.mjs`: Apply keeps the garment open, a button row can be resized from the panel, shapes survive reload, and the toolbar stays within a 360×601 screen.
- `scripts/studio-lab/acceptance.mjs`: drawing, layers, saving, newer-version refusal, export and turning the phone all passed.
- `scripts/studio-lab/garments.mjs`: the Phase 1B.1 garment checks passed, including paint inside and export.
- Access checks: `deploy/studio-lab/test_gate.py`, 23 passed. After build `57589ae5` went up, a visitor without the owner cookie still gets the gate page, and the new lab script returns 404.
- After the undo and selection fixes, the shape, acceptance, garment and outfit checks were run again on this machine and passed.
- Built-in device test on this machine, one full run.
- Acceptance outfit on this machine: off-shoulder blouse, cotton, four diagonal buttons, two pockets, double stitch, denim trousers, mirrored jeans pockets, button size and color, pocket move, undo, redo, reload, and export with and without the croquis. The shapes kept their ids.

Built-in device test on this machine, one run, full speed. This is not a phone result. The display here runs at 60 Hz, so 60 FPS is the ceiling.

| Scene | Drawing | Memory |
| --- | --- | --- |
| Rapid strokes | 60 FPS | 92 MB |
| Complex artwork | 60 FPS | 177 MB |
| Large document, 4096×5461 | 60 FPS | 383 MB while drawing, 266 MB after a pause |
| Garments and fabrics, complex | moving fabric 60 FPS | 225 MB |
| Garments and fabrics, 4096×5461 | moving fabric 60 FPS | 424 MB |
| 100, 500 and 1,000 shapes | 60 FPS | 147, 147 and 149 MB |
| Button row and mirrored drawing | 60 FPS | 141 MB |
| Moving a selection | 60 FPS | 186 MB |
| Shapes over fabrics | 60 FPS | 148 MB |
| 4K page with shapes | 60 FPS | 235 MB |
| 4K page with garments, fabrics and shapes | 60 FPS | 222 MB |

Pauses that stayed in the result:

- Zooming the large document: one pause, 148 ms.
- Zooming garments on the complex page: one pause, 124 ms.
- Zooming garments on the 4096×5461 page: two pauses, longest 235 ms.
- Drawing on the 4K page with garments, fabrics and shapes: two pauses, longest 95 ms.

Pages without garments use the same memory as the Phase 1B.1 machine figures for the large document (383 MB and 266 MB). Garment scenes also match Phase 1B.1 on this machine (225 MB and 424 MB). A page with 1,000 shapes stayed at 149 MB.

The phone rise from Phase 1A to Phase 1B.1 was about 45 to 50 MB on every scene the owner measured. On this machine the same step appears when garments and fabrics are added: the complex page goes from 177 MB to 225 MB. Each fabric keeps a 1024×1024 map, smaller copies and a fold picture. Unused fabrics stay, up to four. That fits a kept cache better than a leak that grows with every stroke. It is not a phone measurement, and the Samsung figures were not taken again.

Shape timing on the test canvas, not a browser frame rate: place 100 shapes in 29 ms, 1,000 shapes in 46 ms, move 1,000 shapes in 34 ms. The phone frame rate for these scenes is still unmeasured. The device test on the phone now includes them.

## What is not done

- The full acceptance outfit has been drawn in a phone-sized browser, not by hand on the owner's phone.
- Phase 1B.1 phone numbers are the latest real-device baseline. This phase has no new Samsung measurements.
- The 4K pauses and the memory growth reported after Phase 1B.1 were not remeasured on the phone. On this machine those pauses are still present, and they are listed above.
- Shape and detail choices are named buttons. They are not small pictures of each shape.
- A pocket can change size, style and corners. Stitching is a separate tool, drawn on top of the pocket.
- Moving a selection of freehand strokes moves the stroke and redraws it. Very soft brushes can look slightly different after a move.
- A mirrored freehand stroke is a second stroke. Undo removes the pair together only when symmetry created both in the same step.
- **Detach button** removes the button nearest the last tap. If two or more buttons remain, they stay in the row and are spaced again between the first and last remaining button.
- A stroke drawn on a mirror appears on the other side when the finger lifts. The matching stroke is not shown while the finger is still moving.
- Changing a slider can add one undo step for each change.
- Resize handles for several selected objects follow the upright box around them.
- Buttons are small when the whole croquis is fitted. Zoom in to judge the size.
- Text is not included.

## Safety

The preview stays owner-only. The production drawing engine, native apps, database and nginx config are unchanged. No paid AI calls. Nothing is merged to `main`.
