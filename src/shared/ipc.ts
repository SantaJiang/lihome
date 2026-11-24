export const IPC = {
  openPlan: 'dialog:open-plan',
  saveFile: 'dialog:save-file',
  menuAction: 'menu:action',
  setLanguage: 'settings:language',
  appInfo: 'app:info',
  rendererError: 'app:renderer-error'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]