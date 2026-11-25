# Architecture

## Process model

- **Main** (`src/main`): BrowserWindow lifecycle, secure `app://floorcraft/` protocol,
  CSP/security policy, native menus, native file dialogs, window-state persistence,
  settings, logging and crash handling.
- **Preload** (`src/preload`): a small `contextBridge` surface (`window.desktop`)
  exposing only save/open/menu/language/info/error methods. `sandbox: true`,
  `contextIsolation: true`, `nodeIntegration: false`.
- **Renderer** (`src/renderer`): the ported application. It is also buildable as a
  plain static site via `vite.web.config.ts`; the parity tests drive that build with
  no forked UI code.

## Renderer modules

```
core/data.ts        demo constants + live structural views, DESKTOP_LIB/ALL_LIB
core/i18n.ts        zh / zh-TW (OpenCC-derived S2T) / en, exact strings and name table
core/defaults.ts    demo/empty plans, load/fixState for a given shell
core/state.ts       state/ui/view, undo/redo (150) including shell/level, commit/mutate/save
core/geometry.ts    area/perim/bbox/aabb, color, wall snapping, pushOut
core/effects.ts     render/toast/persist/lang hooks (breaks core→plan cycle)
core/env.ts         PX_MM, COARSE, TAP, narrow(), live BOUNDS/WORLD_ORIGIN
core/shell.ts       DEMO_PROJECT/SHELL, setProjectDoc/applyLevel, legacy conversion
core/wall-geometry.ts centreline/arc sampling, outlines, projection, opening ranges
core/shell-edit.ts  add/move/delete walls, openings, joints, sagitta, floor holes
core/rooms.ts       raster room detection (10/25 mm), boundary tracing, IoU reconciliation
core/dims.ts        auto dimension layer for custom/edited shells
core/levels.ts      multi-floor add/duplicate/remove, elevations, world origin
plan/dom.ts         $ / svg
plan/defs.ts        SVG floor patterns
plan/icons.ts       furnSVG() icon switch (reference icons + desktop additions)
plan/app.ts         rendering, panels, actions, view, pointer, keyboard, library, I/O,
                    structural tools, floors, responsive drawers, 2D/3D, init
plan/editor.ts      (reserved integration point; structural tools currently in app.ts)
projects/start.ts   startup decision, migration, last-project auto-open, menu dispatch
projects/gallery.ts project library UI, search/sort, modals, thumbnails
projects/session.ts current project, auto-save, flush/close handshake, editor chrome
projects/factory.ts project documents for blank/sample/import/export
shared/project.ts   ProjectDoc/Level/ShellDoc/WallSeg/Opening types + validation
scene3d/index.ts    Three.js scene: materials/textures, furniture models (reference +
                    desktop additions), architecture, custom wall/opening builder,
                    lighting, camera tweens, picking, walk mode, View3D API
main.ts             boot (Web = demo; Electron = project session), error reporting
```

The original classic script and ES module shared one lexical scope. To avoid changing
behavior, tightly coupled 2D stateful code remains in one coherent controller
(`plan/app.ts`) rather than being split across artificial boundaries. Data, i18n,
geometry and state are separate typed modules. Three.js remains one scene module
because most of it shares mutable scene state. This consolidation is deliberate:
mechanical fidelity first; the parity suite guards every behavior.

Cycle handling:

- `renderAll()` reads `window.View3D?.sync()`; the 3D chunk is loaded lazily and
  registers `window.View3D`, so the 2D code never imports Three.js.
- `core/effects.ts` provides `renderAll`/`toast` callbacks used by `mutate/undo` so
  `core/state.ts` does not import `plan/app.ts`.
- `plan/app.ts` assigns `window.select` / `window.closeDrawers` for the verbatim 3D
  code, matching the original global scope exactly.

## Desktop integration

- `window.desktop.openPlanFile()` → main dialog → UTF-8 text → imported as a **new
  project** (legacy raw PlanState or v2/v3 project file). The editor's hidden file
  input remains the Web/parity path.
- `window.desktop.saveFile(name, bytes, kind)` → native save dialog → atomic write.
- **Project store** (`src/main/project-store.ts`): `userData/projects/<id>/` with
  `meta.json`, `project.json`, `project.json.bak`, optional `thumb.png`; atomic writes,
  per-project write queue, PNG validation, `.trash` fallback.
- **IPC** (`src/main/projects.ts`, preload): list/read/create/save/rename/duplicate/
  remove/thumbnail/set-thumbnail/startup/set-last/reveal/set-migrated, plus the
  close/flush handshake (`app:before-close`, `app:close-handled`, `app:project-state`).
- **Session** (`renderer/projects/session.ts`): active ProjectDoc, autosave (800 ms
  debounce), thumbnail throttling, close-to-gallery, flush on close/quit, editor
  project chrome. `shared/project.ts` validates payloads on both sides.
- **Startup** (`renderer/projects/start.ts`): auto-open last project; fresh install
  shows the welcome/library; legacy localStorage migrates to “我的户型”; `?e2e=editor`
  creates a sample project for the Electron suite.
- Menu actions are IDs sent over IPC; `start.ts` routes project actions to the
  session/gallery and editor actions to `plan/app`. Language changes persist in
  `userData/settings.json` and rebuild the menu in zh / zh-TW / en.
- Web/parity build is untouched: `main.ts` boots the demo document directly, the
  project library never loads, and the library shows the original 60 items.

## Project & structural model

```
ProjectDoc (v3)
  meta, activeLevelId, worldOrigin
  levels: Level[]
    id, name, elevation, storeyHeight
    shell: ShellDoc
      template: demo | custom, edited
      walls: WallSeg { a, b, arcSagitta?, thickness, height, kind }
      openings: Opening { wallId, t, width, kind, sill?, head?, entry?, hinge?, swing? }
      rooms, bounds, floorHoles, extraLintels
    plan: PlanState (the original furniture/rooms/demolished/measures shape)
```

- `core/data.ts` exposes live structural views (`WALLS`, `WINS`, `DOORS`, …) and a
  `LEVEL_REVISION`. `shell.ts:applyLevel` swaps those views for the active floor; the
  demo template keeps the pristine legacy arrays so parity is exact.
- `shared/project.ts` is the single schema/validator used by the main process and the
  renderer. `factory.ts` builds blank/sample/imported documents; `levels.ts` manages
  floors and shared world origin.
- Undo snapshots are `{ levelId, plan, shell }`; restoring an older snapshot switches
  back to the level where the edit happened.
- Custom 2D rendering reads `ShellDoc` directly and splits walls at openings. The
  custom 3D builder extrudes straight/diagonal/arc wall intervals, adds lintels/sills
  and glass/door panels, and rebuilds when `LEVEL_REVISION` changes.
- 3D has an active-floor mode (the global groups sit at y=0) and an “All floors” mode:
  every other level is built into an aux group at its elevation; upper floor slabs are
  hidden so lower levels remain visible. Picking/walk remain active-floor only.
- Floor openings: manual `floorHoles` plus stair footprints from the floor below are
  subtracted from room floor shapes; the 2D layer draws them dashed.
- `core/rooms.ts` rasterises wall intervals (10 mm up to 200 m², otherwise 25 mm),
  treats doors/windows/sliders as barriers and passages as open, traces/simplifies the
  boundary and reconciles room names/materials with the previous rooms (IoU).
- The sample shell converts to the editable model on the first structural edit via
  `convertLegacyShell()`; bay windows degrade to normal windows/passages.

## Security

- Custom standard/secure scheme `app://floorcraft/`; path traversal rejected.
- Strict CSP for `app://` responses; no remote content; all http(s) requests are
  cancelled in packaged production.
- Permission requests denied; navigation and webviews blocked; new windows denied.
- IPC sender URL checked; payload sizes/limits validated; no Node primitives exposed.
- Renderer crash logging and a reload dialog; `electron-log` file logs in `userData`.

## Build

- `electron-vite` builds main, preload and renderer; `electron-builder` packages.
- `vite.shared.ts` is shared with the standalone `out/web` build used by tests.
- Pinned: Electron 45.4.1, Vite 8.3.8, TypeScript 6.0.3, `three@0.160.0` (exact).