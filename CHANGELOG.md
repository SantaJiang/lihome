# Changelog

## 1.2.6 — 2026-12-02

- Apply 3D drag input before drawing the frame and retain unchanged furniture meshes when edits finish. Keep fast reversals in 2D and 3D drag gestures responsive.
- Prepare the wall and furniture clipping variants before the first camera move. Wait until interaction settles before updating externally loaded models or drawing asset previews.

## 1.2.5 — 2026-12-02

- Restore the original pace of desktop 2D and 3D transitions. Prepare 3D meshes and materials before the first camera move to reduce long frames.

## 1.2.4 — 2026-12-01

- Coalesce pointer input and update affected furniture during dragging. Reuse plan graphics during panning and editing.
- Shorten desktop 2D and 3D transitions. Reuse scene geometry and shadows, and batch opaque furniture meshes to reduce draw calls during orbit and walkthrough.
- Preserve the project search cursor while filtering. Load gallery thumbnails and asset previews as they come into view.
- Run four end-to-end smoke tests in routine CI, with full Web and desktop regression suites available separately.

## 1.2.3 — 2026-11-30

- Show live wall clearances in all four directions when dragging furniture in 3D, with measurement lines in the scene and a fixed readout.
- Bound the idle GLB and thumbnail caches. Keep models in use and retry temporary model-loading failures.
- Split plan gestures, scene geometry, camera movement, picking, and walkthrough controls into typed modules. Enable strict TypeScript checks for both editor entry points.

## 1.2.2 — 2026-11-30

- Keep furniture dragging responsive in 2D by reusing its SVG elements, and redraw the 3D scene only when its contents or camera change.
- Speed up room detection on large floor plans and share wall opening calculations across the editor.
- Prevent a delayed save from recreating a deleted project and preserve the existing project file if replacement fails.

## 1.2.1 — 2026-11-30

- Load desktop furniture and building presets from independently installable asset packs.
- Add GLB preview and scale calibration, asset export, and portable projects with their models.
- Include 30 simplified IKEA furniture models and publish the asset format, validator, and sample.

## 1.1.3 — 2026-11-29

- Show the actual 3D shape of furniture awaiting a wall, surface, or ceiling mount in the editor.
- Verify that every furniture card and architectural object renders in 3D, including mounted variants.

## 1.1.2 — 2026-11-29

- Package the Switch Pro walkthrough controls and fullscreen shortcuts in the local macOS release.

## 1.1.1 — 2026-11-29

- Read connected controllers through macOS GameController so Switch Pro input works in the desktop app. Enter walkthrough directly in controller mode when a controller is connected and show its controls in the upper-right corner.
- Show the controller shortcuts on the walkthrough buttons. Press + on a Switch controller to toggle fullscreen or B to exit walkthrough.

## 1.1.0 — 2026-11-28

- Open the walkthrough scene fullscreen and press Escape to return to the editor.
- Walk with a Switch Pro Controller or another standard dual-stick gamepad. In Settings → Controller, independently invert vertical look and forward/back movement.

## 1.0.21 — 2026-11-28

- Pair import with export. Import All restores every floor. Import Floor Plan restores the saved active floor, including its walls, openings, storey height and furnishings.

## 1.0.20 — 2026-11-28

- Offer Export All and Export Floor Plan. The current-floor export preserves its wall layout, openings, storey height, and furnishings as a portable project.

## 1.0.19 — 2026-11-28

- Select a furniture item before dragging it in 3D. Dragging over an unselected item orbits the camera.

## 1.0.18 — 2026-11-28

- Label plan clearances X1, X2, Y1, and Y2. Adjust a wall-mounted item's height from either the floor (Z1) or the ceiling (Z2).

## 1.0.17 — 2026-11-28

- Add a single-bowl kitchen sink with a countertop cutout that follows its placement.

## 1.0.16 — 2026-11-28

- Open the cabinet front and interior where an appliance bay is embedded so the bay can hold an independent appliance.

## 1.0.15 — 2026-11-28

- Snap furniture edges to nearby objects and walls while resizing in 2D. Pause at first contact and allow overlap when the pointer continues past it. Hold Shift to bypass snapping.

## 1.0.14 — 2026-11-28

- Carve recesses into 3D walls where furniture overlaps them. Open each recess toward the furniture front and restore the wall when the furniture is moved away.

## 1.0.13 — 2026-11-28

- Rename the inspector's model picker to Object. Keep the item's dimensions, finish, position, and rotation when switching models within a category.

## 1.0.12 — 2026-11-28

- Select walls with Cmd/Ctrl and bind or unbind them from the selection bar. Snap nearby wall endpoints exactly and hold Shift to move freely.
- Select and delete individual measurements, switch furniture within its library category, and duplicate items with copy/paste or Cmd/Ctrl-drag.
- Set exact model and worktop heights while keeping supported items mounted. Show available wall distances during 2D and 3D drags.
- Zoom faster with the mouse wheel or trackpad in 3D.
- Recess compatible items into straight interior partitions. Add a built-in wardrobe, two kitchen appliance bays, and a floor-standing upholstered headboard.

## 1.0.11 — 2026-11-28

- Set the height of any furniture item. Worktops use that height as the surface other items sit on.
- Keep the surrounding wall-distance guides visible after a furniture item is selected, in both the plan and the 3D view.
- Add wall-mounted plumbing fixtures: a basin faucet, a shower head, a bibcock and a shower mixer. Mount them on a straight wall.
- Add a floor-standing bedside cabinet.
- Repair saved room outlines that left a gap beyond a thick partition.

## 1.0.10 — 2026-11-28

- Fade walls that block interior views while orbiting in 3D. Multiple blocking walls fade together and recover as the camera moves.
- Toggle the effect under Display. Keep ordinary wall rendering in overhead and walkthrough views.

## 1.0.9 — 2026-11-28

- Mirror or rotate the complete floor plan, keeping floors, furniture and openings aligned.
- Start a new wall from an existing wall endpoint using the drawing handles on the wall edge.

## 1.0.8 — 2026-11-28

- Edit the distance from either wall end to a door, window or passage.
- Change existing wall types and bind or detach wall endpoints from the canvas toolbar.
- Edit tabletop heights and see distances to walls while dragging floor furniture in 2D.
- Add a headboard-free bed, a standalone headboard and a two-drawer side-cabinet desk.
- Keep library tabs and search visible while scrolling. Choose between once-only and repeat tool use in Settings.

## 1.0.7 — 2026-11-27

- Use standalone TV stands and place TVs on a cabinet in 2D or 3D, or mount
  them on a straight wall in 3D with adjustable height.
- Support independent countertop appliances, wall fixtures, stacked laundry
  and ceiling-mounted fixtures. Add a standalone table lamp.
- Save placement relationships with the project and preserve them through
  undo, redo, floor duplication and project import/export.

## 1.0.6 — 2026-11-27

- Simplify the desktop asset library to Architecture and Furniture.
- Group furniture by item type, with wardrobe modules beside wardrobes and kitchen
  cabinet modules beside kitchen cabinets.
- Add a furniture category picker and search across all furniture categories.

## 1.0.5 — 2026-11-27

- Ship `LICENSE`, `THIRD_PARTY_NOTICES.md`, `LICENSE.electron.txt` and
  `LICENSES.chromium.html` with every desktop build, and add
  **Help → Open Source Licenses** to open the notices.
- Document the licenses of floorplan-3d, three.js, Electron, Chromium, Node.js,
  ffmpeg and electron-log in `THIRD_PARTY_NOTICES.md`.
- Use the same full MIT text in the Traditional Chinese license dialog.
- Copy the license files into the web build and verify packaged notices in CI.
- Remove the upstream `homepage`/`repository` fields copied into `package.json`;
  upstream attribution now lives only in `README`, `LICENSE` and
  `THIRD_PARTY_NOTICES.md`.

## 1.0.4 — 2026-11-27

- Renamed the product to **立家 Lihome** — English name *Lihome*, slogan *From flat to home.*
  The display name follows the UI language (立家 for 简体/繁體中文, Lihome for English)
  on macOS, Windows and Linux; installer artifacts are always named `lihome-*`.
  The bundle id is now `com.lihome.desktop` and the internal protocol is `app://lihome/`.

## 1.0.3 — 2026-11-26

- Close gaps at connected wall corners in 2D and 3D.
- Compute the starting position and heading for walkthroughs from the active floor.

## 1.0.2 — 2026-11-26

- Simplified the desktop header and moved contextual tools, display options and zoom onto the canvas.
- Create doors and windows by dragging along a wall. Full-height passages can also be converted from existing doorways.
- Added kitchen and wardrobe modules and a 2D overlay for estimated operating clearances.
- Improved endpoint snapping when joining walls.

## 1.0.1 — 2026-11-26

- **Project library**: welcome screen, thumbnail grid, search/sort, new/open/close,
  rename, duplicate, delete, import/export; auto-save, last-project auto-open,
  thumbnails and migration from the legacy localStorage plan. Projects live under
  `userData/projects` with atomic writes, `.bak` backups and a trash fallback.
- **Free structural editor**: straight/diagonal walls and circular-arc walls
  (centreline + thickness + per-wall height + sagitta), doors/windows/sliders/
  passages, automatic room detection, wall/endpoint/arc-midpoint dragging, and
  conversion of the sample plan to the editable model.
- **Multi-floor**: independent floor shells/plans, floor switcher, add/duplicate/
  delete floors, per-floor storey height, shared world origin, and a 3D “All floors”
  overview that stacks levels at their elevations. Floor-hole tool plus automatic
  stairwell openings derived from staircases on the floor below.
- **3D asset library**: 219 furniture and appliance entries and 26 architecture
  assets and tools, with searchable Furniture, Storage, Appliances and Architecture tabs.
- **Storage and appliance variants**: 56 storage entries and 65 appliance entries,
  including distinct refrigerator door layouts and washer configurations.
- **Residential storey height**: new projects and blank floors default to 3000 mm.
  Full-height walls, ceilings and stair geometry follow the storey height.
- New documentation: project/file format (`docs/PROJECTS.md`) and furniture dimensions
  with GB/T 3326/3327/3328 and Dimensions.com sources
  (`docs/FURNITURE_DIMENSIONS.md`).
- Web/parity build remains pixel/DOM identical to the original reference; the parity
  suite and Electron suites were extended (gallery, editor, library, multi-floor).

## 1.0.0

- First desktop release of **Floor Plan Designer** (project codename: Floorcraft).
- Strict 1:1 port of `floorplan-3d` (`730ec09`): SVG 2D planner, Three.js r160 3D scene,
  furniture library, wall demolition, measurements, undo/redo, zh/zh-TW/en UI,
  PNG/JSON import-export, responsive drawers, touch and walk modes.
- Offline Electron bundle; Three.js `0.160.0` is pinned and no longer loaded from a CDN.
- Native menus in Simplified Chinese, Traditional Chinese and English.
- Native open/save dialogs for JSON plans and PNG exports.
- Window bounds/maximized state restore, single-instance lock, crash logging.
- Automated parity suite comparing the port against the untouched reference:
  state, DOM inventory, SVG, i18n, JSON/PNG round-trip, seeded fuzzing, 2D/3D screenshots.
- macOS/Windows/Linux packaging configuration and CI workflows.
