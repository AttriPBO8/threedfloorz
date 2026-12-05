# Plan to 3D

A single-page web app that turns a floor plan (image or PDF) into a 3D model you can tour.

![3D view](docs/preview-3d.png)

## Use it

Open `index.html` in a modern browser (Chrome, Edge, Firefox, Safari). No install and no server needed; it loads Three.js, pdf.js and tesseract.js from public CDNs. Your plan is processed in the browser and is not uploaded anywhere.

1. **Plan**: drop in a PNG, JPG, WebP, GIF or PDF (or try the built-in sample).
2. **Edit**: the app detects walls, doors (with hinge and swing), windows and rooms, and reads room names and areas printed on the plan. Fix anything with the tools (wall, door, window, room, stairs, furniture, light, measure, erase), set the scale from the overall width or a known length, and use **Auto-furnish** to furnish rooms by name.
3. **3D view**: camera tour, overview, plan view, cutaway walls, night lights, room labels, plan overlay, furniture and door toggles, room fly-to, layout JSON editor, project save and screenshot.
4. **Decorate** (in the 3D view): pick a room or the whole home and change the floor (oak, maple, walnut, parquet, white or black marble, terrazzo, stone or bathroom tile, slate, carpet, polished concrete) and the wall paint (13 colours or any colour). **Hang paintings** puts procedural art above sofas and beds and on free walls; **Shuffle art** re-rolls it. In the editor, select a painting to change its art style, frame, size and hang height, or use your own photo.
5. **Walk through** at eye level: drag to look, W A S D or arrows to walk (on-screen pad on phones); walls and furniture are solid.
6. **Time of day**: move the sun from sunrise to sunset and watch the light and shadows change.

![Walk-through with wall paint and paintings](docs/preview-walk.png)

![Editor](docs/preview-editor.png)

Tips: plans with solid dark walls on a light background work best. If walls are drawn as two thin lines, tick **Walls drawn as outlines** and press Re-detect. The first scale is a guess from wall thickness, so check it under **Scale**.

## Multi-storey apps

Two more apps share the same 3D engine and build whole buildings from one plan per floor:

- **[House Plans to 3D](house/index.html)**: a detached house or townhouse row. Upload or edit a plan for each floor, set which floor is at ground level (floors below become basements), and the floors stack with stairwells cut through the slabs. Samples: a two-storey family house with a basement, and a row of three townhouses over three levels.
- **[Apartment Block 3D](apartment/index.html)**: one floor plate of several flats around a corridor and a stair and lift core, repeated over any number of storeys (5 by default). Each flat gets a colour and a label (Flat 101 to 504). Sample: a 30 × 15 m plate with four flats.

In both: floor buttons lift the upper floors off for a dollhouse view, **Exploded view** (X) spreads the storeys apart, PgUp / PgDn step through floors, facade and roof can be changed, and **Walk through** climbs stairs. In the apartment block the lift works too: step in and press 1 to 9 (or use the lift pad).

![House Plans to 3D](docs/preview-house.jpg)

![Ground floor of the sample house](docs/preview-house-ground.jpg)

![Townhouse row](docs/preview-townhouse.jpg)

![Apartment Block 3D](docs/preview-apartment.jpg)

![One floor of the apartment block with flat colours](docs/preview-apartment-floor.jpg)

The sample plans are also in `docs/sample-plans/` as images, if you want to try the upload and detection flow with them.

Source: `source/multistorey/app.html` (engine and UI) and `samples.js` (sample buildings in metres). Rebuild both apps with `python3 source/multistorey/build.py`.

Layout additions for multi-storey projects: `lifts: [{rect}]`, `flats: [{id, name, color, sub}]`, `room.flat`, door `style: "lift"` and `entrance: true`. A saved project is `{app, name, floors: [{name, layout, image, ox, oy}], ground, storeys, facade, roof}`.

## Source

`index.html` is built from the files in `source/`:

| File | Contents |
| --- | --- |
| `head.html` | Page markup and styles |
| `sample.js` | Sample plan image and its hand-measured layout |
| `core.js` | Three.js scene, materials, furniture models, layout → 3D builder, camera tour |
| `detect.js` | Wall, door, window and room detection |
| `app.js` | Upload, 2D editor, auto-furnish, room-name reading, 3D view wiring |

Rebuild after editing: `python3 source/build.py`

## Layout format

Units are plan-image pixels; `scale` is metres per pixel. Walls and windows are `[x0, y0, x1, y1]` rectangles; doors are `{rect, hinge: start|end|both, swing: ±1, open, style}`; rooms are `{name, area, floor, rects}`; plus `stairs`, `furniture`, `lights` and an optional `tour`. Edit it live from the 3D view's **Edit layout JSON** dialog.
