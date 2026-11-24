# Changelog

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