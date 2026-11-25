import { DEMO_PROJECT, setProjectDoc } from './core/shell'

function preload3D(){
  const preload = () => import('./scene3d/index').catch((err) => {
    console.error('3D engine failed to load', err)
    window.desktop?.reportError({ message: '3D engine failed to load', error: String(err) })
  })
  if ('requestIdleCallback' in window){
    ;(window as any).requestIdleCallback(preload, { timeout: 1200 })
  } else {
    setTimeout(preload, 300)
  }
}

async function bootWeb(){
  // Parity/Web build: exactly one demo document, no project library.
  setProjectDoc(DEMO_PROJECT)
  const app = await import('./plan/app')
  app.bootPlanApp()
  if (import.meta.env.DEV || import.meta.env.VITE_E2E){
    const st = await import('./core/state')
    ;(window as any).__floorcraft = {
      get state(){ return st.state },
      get ui(){ return st.ui },
      get view(){ return st.view }
    }
  }
  preload3D()
}

async function boot(){
  window.addEventListener('error', (e) => {
    window.desktop?.reportError({ message: e.message, filename: e.filename, lineno: e.lineno, colno: e.colno })
  })
  window.addEventListener('unhandledrejection', (e) => {
    window.desktop?.reportError({ rejection: String(e.reason) })
  })

  if (window.desktop){
    const { startDesktop } = await import('./projects/start')
    await startDesktop()
    return
  }
  await bootWeb()
}

void boot()