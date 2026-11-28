import { takeBootProject } from './boot-state'
import { defaultState, fixState, loadState, STORE } from './defaults'
import { tr } from './i18n'
import { effects } from './effects'
import { applyLevel, getLevel, getProject, setProjectDoc } from './shell'
import { placementContext, reconcilePlacements, usesCeiling } from './placement'
import { recomputeElevations } from './levels'
import type { Furniture, PlanState, UIState, ViewState } from './types'
import type { ProjectDoc, ShellDoc } from '../../shared/project'

/* ======================= 状态 / 历史 / 存储 ======================= */
const boot = takeBootProject()
if (boot) applyLevel(boot.level)
export let state: PlanState = boot
  ? fixState(boot.level.plan, boot.level.shell.rooms)
  : loadState() ?? defaultState();
export const ui: UIState = {tool:'select', sel:null, mA:null, mCur:null,
  layers:{dims:true, labels:true, furn:true, grid:false, bearing:false, wallSnap:true}};
export const view: ViewState = {x0:0, y0:0, s:.06};
export const undoStack: string[] = [], redoStack: string[] = [];

export const currentPlacements = () => placementContext(getProject(), getLevel(), state)
const desktopEditor = () => typeof window !== 'undefined' && !!window.desktop
function levelBelow(){
  const levels = getProject().levels
  return levels[levels.indexOf(getLevel()) - 1]
}
export function syncPlacements(all = true){
  if (!desktopEditor()) return
  const project = getProject(), current = getLevel()
  for (const level of all ? project.levels : [current, levelBelow()]){
    if (level) reconcilePlacements(placementContext(project,level,level === current ? state : level.plan))
  }
}
function ceilingSnapshot(){
  const below = levelBelow()
  if (!below) return
  const entries = below.plan.furniture.filter(f => usesCeiling(f.type)).map(({ id, placement }) => ({ id, placement }))
  return {id:below.id,entries}
}

export function replaceState(s: PlanState){
  state = s
  const lv = getLevel()
  if (lv) lv.plan = s
  syncPlacements()
}
export function save(){
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch(e) {}
  try { effects.persist?.(); } catch(e) {}
}
export const snap = (): string => JSON.stringify({
  levelId: getLevel().id, plan: state, shell: getLevel().shell,
  ...(desktopEditor() ? {storeyHeight:getLevel().storeyHeight, ceilingBelow:ceilingSnapshot()} : {})
})
export function snapProject(): string {
  const { levels, activeLevelId, worldOrigin } = getProject()
  return JSON.stringify({
    levels: levels.map(level => level.id === activeLevelId ? { ...level, plan:state } : level),
    activeLevelId, worldOrigin
  })
}
export function commit(before: string){ syncPlacements(false); undoStack.push(before); if (undoStack.length > 150) undoStack.shift(); redoStack.length = 0; save(); }
export function mutate(fn: () => void){ const b = snap(); fn(); commit(b); effects.renderAll(); }

type HistorySnapshot = PlanState | Pick<ProjectDoc,'levels' | 'activeLevelId' | 'worldOrigin'> | {
  levelId: string
  plan: PlanState
  shell: ShellDoc
  storeyHeight?: number
  ceilingBelow?: { id: string; entries: Pick<Furniture,'id' | 'placement'>[] }
}

function restoreSnapshot(parsed: HistorySnapshot){
  if ('levels' in parsed){
    const project = getProject()
    project.levels = parsed.levels
    project.activeLevelId = parsed.activeLevelId
    project.worldOrigin = parsed.worldOrigin
    setProjectDoc(project)
    const level = getLevel()
    replaceState(fixState(level.plan,level.shell.rooms))
    return
  }
  if ('levelId' in parsed){
    const project = getProject()
    const level = project.levels.find((l) => l.id === parsed.levelId)
    if (level){
      level.shell = parsed.shell
      level.plan = parsed.plan
      if (parsed.storeyHeight !== undefined && Number.isFinite(parsed.storeyHeight)){
        level.storeyHeight = parsed.storeyHeight
        recomputeElevations(project)
      }
      const ceilingBelow = parsed.ceilingBelow
      if (ceilingBelow){
        const below = project.levels.find(l => l.id === ceilingBelow.id)
        const placements = new Map(ceilingBelow.entries.map(f => [f.id,f.placement] as const))
        for (const f of below?.plan.furniture ?? []) if (placements.has(f.id)) f.placement = placements.get(f.id)
      }
      project.activeLevelId = level.id
      applyLevel(level)
      replaceState(fixState(parsed.plan, level.shell.rooms))
      return
    }
  }
  // Legacy snapshot (bare PlanState) — keep it working.
  replaceState(fixState(parsed, getLevel().shell.rooms))
}

function stepHistory(from: string[], to: string[], emptyMessage: string): boolean {
  const snapshot = from.pop()
  if (!snapshot){ effects.toast(emptyMessage); return false }
  const parsed = JSON.parse(snapshot) as HistorySnapshot
  const entireProject = 'levels' in parsed
  to.push(entireProject ? snapProject() : snap())
  restoreSnapshot(parsed); validateSel(); save(); effects.renderAll()
  return entireProject
}
export const undo = () => stepHistory(undoStack,redoStack,tr('没有可撤销的操作', 'Nothing to undo'))
export const redo = () => stepHistory(redoStack,undoStack,tr('没有可重做的操作', 'Nothing to redo'))
export function validateSel(){
  if (ui.sel?.kind==='furn' && !getF(ui.sel.id)) ui.sel = null;
  if (ui.sel?.kind==='wall' && !getLevel().shell.walls.some(w => w.id===ui.sel!.id)) ui.sel = null;
  if (ui.sel?.kind==='opening' && !getLevel().shell.openings.some(o => o.id===ui.sel!.id)) ui.sel = null;
}
export const getF = (id: string): Furniture | undefined => state.furniture.find(f => f.id === id);
