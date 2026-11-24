# Floorcraft — Floor Plan Designer

A cross-platform desktop edition of **floorplan-3d**, the single-file floor-plan and
interior-design app. The goal is not a redesign: the desktop client is a strict 1:1 port
of the original's logic, behavior, strings, shortcuts, storage keys and visual output,
packaged as a mature Electron application for Windows, macOS and Linux.

The untouched upstream file lives at [`reference/index.html`](reference/index.html) and is
used as the automated regression baseline.

## Features

Everything in the original is preserved:

- 2D SVG floor plan at 1:60 / 1:100, dimensions in mm
- 60 furniture/appliance items across six categories, drag or tap to place
- Move, rotate (free angle with Shift), resize, 10 mm grid, wall snapping, z-order
- Measurement tool with wall snapping and Shift axis lock
- Non-bearing wall demolition; load-bearing walls protected
- Layers: dimensions, room names, furniture, grid, bearing walls, wall snap
- Three.js r160 scene with the original detailed furniture models
- Orbit, oblique, top views; room fly-to; first-person walk (WASD/mouse and touch joystick)
- Full-height / cut-away walls, sunlight slider, night lighting
- 2D ↔ 3D animated transitions with the original timings
- Room area/flooring estimates with 5% waste, material costs
- Undo/redo (150 entries), localStorage auto-save
- Simplified Chinese, Traditional Chinese and English UI
- PNG export, JSON export/import

Desktop additions:

- Native menus (three languages), native open/save dialogs
- Window position/size/maximized restore
- Fully offline: Three.js is bundled locally (no CDN)
- Single-instance lock, crash logging, secure Electron sandbox
- macOS `.dmg`/`.zip`, Windows NSIS/portable, Linux AppImage/`.deb`

## Development

Requires Node.js 24+ and pnpm 11+.

```bash
pnpm install
pnpm dev          # Electron with HMR
pnpm build        # production build → out/
pnpm package:mac  # or package:win / package:linux
```

## Verification

The parity suite is the release gate. It serves the original `reference/index.html`
(Three.js requests are fulfilled from the pinned local package) and the built client
side by side, applies identical action scripts, and compares persisted state, the
2D SVG, panels, i18n strings, JSON/PNG output and 3D screenshots.

```bash
pnpm check:reference      # baseline SHA-256
pnpm check:parity-map     # every source line assigned to a target
pnpm typecheck
pnpm test                 # unit tests (geometry, data, i18n)
pnpm test:parity          # 2D/DOM/state/i18n/JSON/PNG/3D/fuzz parity
pnpm test:electron        # native menu/dialog/window-state smoke tests
```

See [`docs/PARITY.md`](docs/PARITY.md) for the feature checklist and
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the module/IPC design.

## Migrating plans

Browser and desktop storage do not share origins. In the Web version choose
**File → Export plan JSON**, then **File → Open Plan…** in the desktop app. Import
keeps the original validation, normalization and undo behavior. Plans are then
auto-saved locally by the desktop app.

## Project layout

```
src/main/        Electron main process, native menus, dialogs, security
src/preload/     contextBridge surface (no Node objects exposed)
src/shared/      IPC types, menu strings
src/renderer/    the ported application
  core/          data, i18n, state/history, geometry, defaults
  plan/          SVG rendering, icons, panels, interactions, I/O
  scene3d/       Three.js scene, furniture models, architecture, walk mode
reference/       byte-identical upstream baseline
tests/           unit, parity and Electron suites
docs/            parity checklist, architecture, performance, releasing
```

## License

MIT. Original work Copyright (c) 2026 wuyi; desktop port Copyright (c) 2026
Floorcraft contributors. See [LICENSE](LICENSE) and
[`reference/PROVENANCE.md`](reference/PROVENANCE.md).

Upstream author: [@akokoi1](https://x.com/akokoi1).