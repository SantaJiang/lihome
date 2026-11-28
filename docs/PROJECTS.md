# Projects, floors and files

## Storage

```
<userData>/
  settings.json                 # language + lastProjectId + migratedLocalStorage
  projects/
    <uuid>/
      meta.json                 # id/name/timestamps/levels/area/furnitureCount/thumbUpdatedAt
      project.json              # { format:"floorcraft-project", version:3, levels, activeLevelId, worldOrigin }
      project.json.bak          # previous good copy
      thumb.png                 # 640px PNG of the active floor (optional)
  projects/.trash/<id>-<ts>/    # deleted projects that could not go to the OS trash
```

`ProjectStore` (`src/main/project-store.ts`) owns all disk access. Writes are atomic
(temp file + rename), serialized per project, and limited to 50 MB for the document and
2 MB for the thumbnail. The renderer never receives a filesystem path.

## Startup

1. `projects.startup()` returns the project list, last id and language.
2. If `lastProjectId` is readable, that project (including its last active floor) opens
   directly.
3. If there are no projects and legacy `localStorage['huxing-design-v1']` exists, it is
   migrated to a project named “我的户型” and opened once.
4. Otherwise the welcome/project library is shown. A fresh install never auto-opens the
   demo; the sample is a template card in the library.

`?e2e=editor` (set by `FLOORCRAFT_E2E=editor`) auto-creates a sample project for the
Electron test suite.

## Lifecycle

- **New** — name + template (blank/sample); the document is created in the project store
  and opened.
- **Open** — a card in the library, **Import All…**, or **Import Floor Plan…**.
  Both imports create a new project. Import All restores every floor. Import Floor
  Plan restores the floor that was active in the file, including its walls and openings.
- **Export** — **Export All…** writes every floor. **Export Floor Plan…** writes the
  active floor as a project that either import command can open.
- **Close** — flush the active project, leave 3D, return to the library; `lastProjectId`
  is kept so the next launch reopens it.
- **Rename/Duplicate/Delete** — library card actions. Delete prefers the OS trash and
  falls back to `projects/.trash`.
- **Auto-save** — every commit/undo/shell mutation schedules an 800 ms debounced save.
  Thumbnails are regenerated at most every few seconds. Closing the window or quitting
  uses a main↔renderer handshake (`app:before-close` → save → `app:close-handled`, 2 s
  timeout) so the final state reaches disk.

## Document format (v3)

```jsonc
{
  "format": "floorcraft-project",
  "version": 3,
  "name": "方案名",
  "levels": [
    {
      "id": "L-…", "name": "1F", "elevation": 0, "storeyHeight": 3000,
      "shell": {
        "template": "custom",
        "edited": true,
        "walls": [{ "id": "w-…", "a": [0,0], "b": [4000,0], "thickness": 120, "height": 3000, "kind": "n" }],
        "openings": [{ "id": "o-…", "wallId": "w-…", "t": 0.5, "width": 900, "kind": "door", "head": 2100 }],
        "rooms": [{ "id": "r-1", "name": "房间 1", "poly": [[…]], "mat": "wood", "at": [2000,1500] }],
        "bounds": { "x": -1500, "y": -1500, "w": 7000, "h": 6000 },
        "floorHoles": []
      },
      "plan": { "furniture": [], "rooms": {}, "demolished": [], "measures": [] }
    }
  ],
  "activeLevelId": "L-…",
  "worldOrigin": [2000, 1500]
}
```

Exported files also mirror the active level's `furniture/rooms/demolished/measures` at
the top level for backward compatibility. Legacy raw `PlanState` JSON imports as a
single demo-shell floor; v2 `{ plan, shell }` files are upgraded to one floor.

## Floors

- Floors are created/duplicated/deleted from the left sidebar. Elevation is the sum of
  the storey heights below; storey height is editable per floor.
- Every floor has independent walls, rooms, furniture and materials. The world origin
  is shared, so floors align in plan coordinates.
- 3D has two modes: the **active floor** (camera/walk math treats it as elevation 0)
  and **All floors**, which stacks every level at its elevation. In the all-floor
  overview, floor slabs above the lowest level are hidden so lower levels stay visible;
  editing and picking remain on the active floor. Walk mode is active-floor only.
- Floor openings: the “Floor hole” tool cuts a rectangle in the active floor. A
  staircase placed on a floor automatically produces a matching opening in the floor
  above (derived at render time from the staircase footprint).

## Structural editor notes

- The desktop left sidebar has **Architecture** and **Furniture** tabs. Architecture
  contains exterior/bearing/partition/half walls, a room rectangle, door, window,
  slider, doorway (no leaf), archway/passage, staircase, column and floor opening. A blank floor opens on the
  Architecture tab with Exterior wall selected, the grid on, the library pane visible
  and an onboarding card + guide.
- Walls are centrelines (`a`, `b`) with thickness, height and an optional circular-arc
  sagitta. Straight, diagonal and single-arc walls share one model.
- Doors/windows/sliders are parameterised on their host wall (`t`, `width`, `sill`,
  `head`); passages do not separate rooms.
- Dragging a wall body or endpoint moves welded joints; the arc midpoint handle edits
  sagitta. Each gesture is one undo step.
- Room detection rasterises wall intervals at 10 mm (≤200 m²) or 25 mm, traces and
  simplifies boundaries, and reconciles names/materials by IoU.
- The sample template converts to the editable model on first structural edit; bay
  windows simplify to regular windows/passages.

New desktop projects and blank floors default to 3000 mm, following the minimum
for new residential buildings under [GB 55038-2025](https://www.mohurd.gov.cn/xinwen/gzdt/art/2025/art_33f90d1d6a9a403fa4ecae459b5bf186.html).
Use the floor menu to enter a project's actual storey height. Duplicated floors
retain the source floor's height.
