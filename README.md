# 立家 Lihome — 户型与室内设计

**Lihome** — *From flat to home.*

界面显示名跟随应用内语言：简体/繁體中文显示 **立家**，English 显示 **Lihome**；
发布产物（dmg/zip/exe/AppImage/deb）文件名始终是 `lihome-*`。

A cross-platform desktop edition of **floorplan-3d**, the single-file floor-plan and
interior-design app. The original editor remains a strict 1:1 port (logic, behavior,
strings, shortcuts, storage keys, visual output); desktop-only features are layered on
top and are gated so the untouched Web/parity build stays identical.

The untouched upstream file lives at [`reference/index.html`](reference/index.html) and is
used as the automated regression baseline.

桌面素材库支持导入 GLB、分享素材包和独立安装宜家家具。参见[素材包与 GLB](docs/ASSETS.md)。

## Features

Everything in the original is preserved in the Web/parity build:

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

- **Project library** — welcome screen, thumbnail grid, search/sort, new/open/close,
  rename, duplicate, delete, import/export, auto-save, last-project auto-open,
  thumbnails, migration from the legacy localStorage plan.
- **Free structural editor** — draw straight, diagonal and circular-arc walls
  (centreline + thickness + per-wall height + sagitta), place doors/windows/sliders/
  passages by dragging along the host wall, auto-generate rooms, drag walls,
  endpoints and arc midpoints, multi-floor
  with a floor switcher, duplicate/delete floors and per-floor storey height
  (3000 mm for new floors).
- **3D all-floor view** — stack every floor at its elevation (upper floor slabs are
  cut away so lower levels stay visible), plus manual floor openings and automatic
  stairwell openings derived from staircases on the floor below.
- **229 furniture and appliance items and 26 architecture assets/tools** — 3D previews for every
  desktop library card. The Furniture tab groups items by type, including wardrobes and
  their modules, kitchen cabinets, bathroom fixtures and appliances. Browse a single
  furniture category or search across them all. Architecture includes window presets,
  straight, switchback and spiral stairs, railings, partitions and level changes.
  The Web/parity catalog has the original 60 items.
- **Layout planning** — modular kitchen and wardrobe cabinets, plus an optional
  2D overlay for estimated door swings, drawer extents and access space.
- Native menus (three languages), native open/save dialogs
- Window position/size/maximized restore
- Fully offline: Three.js is bundled locally (no CDN)
- Single-instance lock, crash logging, secure Electron sandbox
- macOS `.dmg`/`.zip`, Windows NSIS/portable, Linux AppImage/`.deb`

## Current structural-editor limitations

- Wall drawing is centreline-based; one circular arc (sagitta) per wall. Multi-arc
  chains can be built from several walls.
- Floors share the same world coordinates; all-floor 3D is an overview (upper slabs
  are cut away) and editing/picking is limited to the active floor.
- The sample plan converts to an editable shell on first structural edit; bay windows
  simplify to regular windows and passages.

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
**File → Export plan JSON**, then **File → Import All…** in the desktop app.
**Import All…** restores every floor in a current project file. **Import Floor Plan…**
restores only the floor that was active when the file was saved, including its walls,
openings and furnishings. Older furniture-only files still open on the sample shell,
and v2 project files are upgraded to one floor. Projects are auto-saved under the app
`userData` folder.

## Project layout

```
src/main/        Electron main process, project store, native menus, dialogs, security
src/preload/     contextBridge surface (no Node objects exposed)
src/shared/      project schema/validators, IPC types, menu strings
src/renderer/    the ported application
  core/          data, shell/levels, wall geometry, rooms, i18n, state/history
  plan/          SVG rendering, icons, panels, structural editor, I/O
  projects/      project library, session/autosave, thumbnails, startup
  scene3d/       Three.js scene, furniture models, architecture, walk mode
reference/       byte-identical upstream baseline
tests/           unit, parity and Electron suites
docs/            parity checklist, architecture, projects, furniture sources
```

## License

MIT. Original work Copyright (c) 2026 wuyi; desktop port Copyright (c) 2026
Lihome contributors. See [LICENSE](LICENSE),
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and
[`reference/PROVENANCE.md`](reference/PROVENANCE.md).

Upstream author: [@akokoi1](https://x.com/akokoi1).