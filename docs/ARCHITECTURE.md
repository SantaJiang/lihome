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
core/data.ts        constants copied from the reference (walls/windows/doors/rooms/materials/library)
core/i18n.ts        zh / zh-TW (OpenCC-derived S2T) / en, exact strings and name table
core/defaults.ts    default plan, load/fixState, storage key
core/state.ts       state/ui/view, undo/redo (150), commit/mutate/save, getF
core/geometry.ts    area/perim/bbox/aabb, color, wall snapping, pushOut
core/effects.ts     render/toast hook registry (breaks core→plan cycle)
core/env.ts         PX_MM, COARSE, TAP, narrow(), BOUNDS
plan/dom.ts         $ / svg
plan/defs.ts        SVG floor patterns
plan/icons.ts       the full furnSVG() icon switch (verbatim)
plan/app.ts         rendering, panels, actions, view, pointer, keyboard, library, I/O,
                    responsive drawers, 2D/3D switch, language, init (verbatim bodies)
scene3d/index.ts    Three.js scene: materials/textures, helpers, buildFurniture switch,
                    architecture/walls/windows/doors, lighting, camera tweens, picking,
                    walk mode, loop, window.View3D API (verbatim bodies)
main.ts             boot, menu-action dispatch, error reporting, idle 3D preload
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

- `window.desktop.openPlanFile()` → main dialog → UTF-8 text → the same
  validation/`fixState`/commit path as the hidden file input.
- `window.desktop.saveFile(name, bytes, kind)` → native save dialog → atomic write.
  The original `download()`/2D PNG/3D screenshot code calls this when present and
  falls back to the browser anchor download for the static build.
- Menu actions are IDs sent over IPC; the renderer maps them to existing functions
  or DOM controls. Native-only accelerators are used only for Open/Save; all
  app shortcuts remain in the renderer, so input-field undo and the original key
  handling cannot double-fire.
- Language changes are persisted in `userData/settings.json` and rebuild the menu in
  zh / zh-TW / en.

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