import { takeBootProject } from './boot-state'
import { defaultState, fixState, loadState, STORE } from './defaults'
import { tr } from './i18n'
import { effects } from './effects'
import { applyLevel, getLevel, getProject } from './shell'
import type { Furniture, PlanState, UIState, ViewState } from './types'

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

export function replaceState(s: PlanState){
  state = s
  const lv = getLevel()
  if (lv) lv.plan = s
}
export function save(){
  try { localStorage.setItem(STORE, JSON.stringify(state)); } catch(e) {}
  try { effects.persist?.(); } catch(e) {}
}
export const snap = (): string => JSON.stringify({ levelId: getLevel().id, plan: state, shell: getLevel().shell })
export function commit(before: string){ undoStack.push(before); if (undoStack.length > 150) undoStack.shift(); redoStack.length = 0; save(); }
export function mutate(fn: () => void){ const b = snap(); fn(); commit(b); effects.renderAll(); }

function restoreSnapshot(raw: string){
  const parsed = JSON.parse(raw)
  if (parsed && parsed.plan && parsed.shell && parsed.levelId){
    const project = getProject()
    const level = project.levels.find((l) => l.id === parsed.levelId)
    if (level){
      level.shell = parsed.shell
      level.plan = parsed.plan
      project.activeLevelId = level.id
      applyLevel(level)
      replaceState(fixState(parsed.plan, level.shell.rooms))
      return
    }
  }
  // Legacy snapshot (bare PlanState) — keep it working.
  replaceState(fixState(parsed, getLevel().shell.rooms))
}

export function undo(){
  if (!undoStack.length) return effects.toast(tr('没有可撤销的操作', 'Nothing to undo'));
  redoStack.push(snap()); restoreSnapshot(undoStack.pop() as string); validateSel(); save(); effects.renderAll();
}
export function redo(){
  if (!redoStack.length) return;
  undoStack.push(snap()); restoreSnapshot(redoStack.pop() as string); validateSel(); save(); effects.renderAll();
}
export function validateSel(){
  if (ui.sel?.kind==='furn' && !getF(ui.sel.id)) ui.sel = null;
  if (ui.sel?.kind==='wall' && !getLevel().shell.walls.some(w => w.id===ui.sel!.id)) ui.sel = null;
  if (ui.sel?.kind==='opening' && !getLevel().shell.openings.some(o => o.id===ui.sel!.id)) ui.sel = null;
}
export const getF = (id: string): Furniture | undefined => state.furniture.find(f => f.id === id);