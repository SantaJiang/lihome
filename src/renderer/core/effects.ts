/**
 * Wired once at bootstrap. This replaces the original classic script's shared
 * lexical scope, where mutate() could call renderAll()/toast() declared later.
 */
export const effects = {
  renderAll: () => {},
  toast: (_msg: string) => {}
}