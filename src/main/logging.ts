import log from 'electron-log/main'
import { app } from 'electron'

export function initLogging(){
  log.initialize()
  log.transports.file.level = 'info'
  log.transports.console.level = app.isPackaged ? 'warn' : 'info'
  process.on('uncaughtException', (err) => log.error('uncaughtException', err))
  process.on('unhandledRejection', (reason) => log.error('unhandledRejection', reason))
}

export { log }