/**
 * Wired once at bootstrap. This replaces the original classic script's shared
 * lexical scope, where mutate() could call renderAll()/toast() declared later.
 *
 * Desktop-only hooks are optional so the Web/Parity build stays inert.
 */
export const effects: {
  renderAll: () => void
  toast: (_msg: string) => void
  persist?: () => void
  langChanged?: () => void
} = {
  renderAll: () => {},
  toast: (_msg: string) => {}
}