import { defaultState, loadState, STORE } from './defaults'
import { tr } from './i18n'
import { effects } from './effects'
import type { Furniture, PlanState, UIState, ViewState } from './types'

/* ======================= 状态 / 历史 / 存储 ======================= */
export let state: PlanState = loadState() ?? defaultState();
export const ui: UIState = {tool:'select', sel:null, mA:null, mCur:null,
  layers:{dims:true, labels:true, furn:true, grid:false, bearing:false, wallSnap:true}};
export const view: ViewState = {x0:0, y0:0, s:.06};
export const undoStack: string[] = [], redoStack: string[] = [];

export function replaceState(s: PlanState){ state = s }
export function save(){ try { localStorage.setItem(STORE, JSON.stringify(state)); } catch(e) {} }
export const snap = (): string => JSON.stringify(state);
export function commit(before: string){ undoStack.push(before); if (undoStack.length > 150) undoStack.shift(); redoStack.length = 0; save(); }
export function mutate(fn: () => void){ const b = snap(); fn(); commit(b); effects.renderAll(); }
export function undo(){
  if (!undoStack.length) return effects.toast(tr('没有可撤销的操作', 'Nothing to undo'));
  redoStack.push(snap()); replaceState(JSON.parse(undoStack.pop() as string)); validateSel(); save(); effects.renderAll();
}
export function redo(){
  if (!redoStack.length) return;
  undoStack.push(snap()); replaceState(JSON.parse(redoStack.pop() as string)); validateSel(); save(); effects.renderAll();
}
export function validateSel(){ if (ui.sel?.kind==='furn' && !getF(ui.sel.id)) ui.sel = null; }
export const getF = (id: string): Furniture | undefined => state.furniture.find(f => f.id === id);