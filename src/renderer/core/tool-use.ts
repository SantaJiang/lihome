import type { ToolUse } from '../../shared/types'

export let toolUse: ToolUse = 'once'

export function setToolUse(mode: ToolUse){
  toolUse = mode
}
