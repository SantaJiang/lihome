export const IPC = {
  assets: 'assets:request',
  openPlan: 'dialog:open-plan',
  saveFile: 'dialog:save-file',
  menuAction: 'menu:action',
  setLanguage: 'settings:language',
  appInfo: 'app:info',
  nativeGamepads: 'app:native-gamepads',
  rendererError: 'app:renderer-error',
  projectsStartup: 'projects:startup',
  projectsList: 'projects:list',
  projectsRead: 'projects:read',
  projectsCreate: 'projects:create',
  projectsSave: 'projects:save',
  projectsRename: 'projects:rename',
  projectsDuplicate: 'projects:duplicate',
  projectsRemove: 'projects:remove',
  projectsThumbnail: 'projects:thumbnail',
  projectsSetThumbnail: 'projects:set-thumbnail',
  projectsSetLast: 'projects:set-last',
  projectsReveal: 'projects:reveal',
  projectsSetMigrated: 'projects:set-migrated',
  appBeforeClose: 'app:before-close',
  appCloseHandled: 'app:close-handled',
  appCloseWindow: 'app:close-window',
  appProjectState: 'app:project-state'
} as const

export type IpcChannel = (typeof IPC)[keyof typeof IPC]
