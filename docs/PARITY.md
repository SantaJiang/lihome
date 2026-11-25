# 1:1 parity checklist

Baseline: `reference/index.html` from upstream commit `730ec09`
(SHA-256 `66432359c7043ca35f2318c33a4b81bcb179df968d0e94b235d323881d2ca353`).

The desktop application is a mechanical port. No feature in the original may be
removed, renamed, reordered or "fixed". Native menus and dialogs are additive.

## Coverage ledger

`docs/parity-map.json` assigns all 2,674 reference lines to a target file;
`pnpm check:parity-map` fails on gaps/overlaps/missing targets. Summary:

| Reference area | Target |
| --- | --- |
| Head/metas/title, DOM shell (1–10, 216, 223–345, 1508, 2673–2674) | `src/renderer/index.html` |
| CSS (11–215) | `src/renderer/styles/app.css` (verbatim) |
| CDN import map (217–222) | replaced by pinned `three@0.160.0` in `package.json` |
| i18n/S2T/names (346–384) | `src/renderer/core/i18n.ts` |
| WALLS/WINS/DOORS/SLIDES/ROOMS/MATS/LIB/ids (385–504) | `src/renderer/core/data.ts` |
| Default plan, load/fixState (505–554) | `src/renderer/core/defaults.ts` |
| Env constants (555–560) | `src/renderer/core/env.ts` |
| DOM refs (561–562) | `src/renderer/plan/dom.ts` |
| State/history (563–579) | `src/renderer/core/state.ts` |
| Geometry/colors/snapping (580–592, 1141–1164) | `src/renderer/core/geometry.ts` |
| SVG defs/icons (593–724) | `src/renderer/plan/defs.ts`, `icons.ts` |
| HTML escaping (875–878) | `src/renderer/core/html.ts` |
| Rendering, panels, actions, view, pointer, keyboard, library, I/O, init | `src/renderer/plan/app.ts` |
| Three.js scene and furniture (1509–2672) | `src/renderer/scene3d/index.ts` |

## Verified behaviors

| Area | Checks | Automated test |
| --- | --- | --- |
| Default 2D plan | SVG `outerHTML` identical; pixel-identical screenshot | `default.spec.ts` |
| Controls/layers | Full interactive-element inventory identical | `default.spec.ts` |
| Data/areas | 13 rooms, 46 furniture, 48 walls, 12 windows, 6 doors, 2 sliders, 60 library items, 87.18 m² | unit + `default.spec.ts` |

> Desktop adds a project library, structural editor, multi-floor support, 48 extra
> furniture items (→ 108) and a 13-item Architecture palette (walls, room, doors/
> windows, doorway without a leaf, archway, staircase, column, floor opening). These are gated by
> `window.desktop`; the Web/parity build still renders exactly the 60 items and the
> original demo.
| Library | Tap-to-add, drag ghost, wall push-out, rug ordering | `interactions.spec.ts`, fuzz |
| Furniture editing | Move, rotate, Shift rotation, resize, duplicate, delete, z-order, nudge | `interactions.spec.ts` |
| History | Undo/redo, 150-entry cap behavior, button disabled/opacity state | `interactions.spec.ts` |
| Rooms/floors | Select, rename, material change, cost/area panel | `interactions.spec.ts` |
| Measurement | Two-click/drag, wall snap, Shift lock, clear | `interactions.spec.ts` |
| Demolition | Non-bearing wall toggles, protected bearing/exterior walls | `interactions.spec.ts` |
| Zoom/view | Fit, 1:60, 1:100, scale bar, footer coordinates | `interactions.spec.ts` |
| Languages | zh / zh-TW (S2T) / en: full body text, SVG labels, panels, titles | `i18n.spec.ts` |
| Responsive drawers | `[`/`]` and header buttons at 900 px | `responsive.spec.ts` |
| JSON | Export identical; import validation/normalization/undo/toast | `json-io.spec.ts` |
| PNG | 2D 3200 px export pixel-identical; 3D capture in Electron | `json-io.spec.ts`, Electron |
| Reset/clear | Confirm flow and resulting state | `json-io.spec.ts` |
| 3D scene | Default iso pixel-identical; cut walls, night, sun, labels/furniture toggles, top/iso, room fly-to, walk-mode entry/exit | `default.spec.ts`, `3d.spec.ts` |
| 3D transition timings | Original 420/1700/1300/450 ms and stage classes retained | source + `3d.spec.ts` |
| Differential fuzz | Seeded random action sequences stay in lockstep | `fuzz.spec.ts` |
| Electron shell | Offline boot, sandbox, menu i18n, undo/redo, native save/open, PNG save, input undo isolation, plan/language persistence, window restore | `tests/electron/app.spec.ts` |

Screenshot tolerances are 0.1% for 2D (sub-pixel/font antialiasing) and 0.75% for 3D
(GPU/SwiftShader nondeterminism). In practice the default 2D and 3D scenes render
with zero pixel difference on the same machine.

## Intentional additions (not replacements)

- Native application menus and native open/save dialogs.
- Window bounds/maximized restore, single-instance lock, `nativeTheme = light`.
- Secure custom `app://` origin, CSP, permission denial, external-request blocking.
- Logging/crash reporting and renderer error forwarding.
- Local Three.js bundle instead of the CDN.

Source-level check: the demo branch of the 3D module still produces the original
geometry/material order and values; the module now also contains desktop-only custom
wall/opening builders and the 49 added furniture cases. The parity gate is the Web
build (60 items, demo shell, legacy dimensions/entry arrow/3D poses), verified
pixel/DOM-identical by `test:parity`; Electron-specific additions are covered by the
Electron suites (`gallery`, `editor`, `library`).

## Known behavioral differences

None in the application view or editing logic. The only differences are the desktop
shell listed above. `app://` storage origins are separate from the Web version, so
migration uses the original JSON export/import (documented in README).

## Typing note

The two mechanically moved legacy files (`plan/app.ts`, `scene3d/index.ts`) carry
`// @ts-nocheck` so the ported bodies stay byte-for-byte faithful during extraction.
All new infrastructure (main, preload, shared IPC, core data/state/geometry/i18n,
tests, scripts) is strictly typed and checked by `pnpm typecheck`. Runtime parity is
enforced by the suite above, not by the type system.