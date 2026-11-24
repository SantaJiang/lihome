import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import { resolve } from 'node:path'
import { rendererViteConfig } from './vite.shared'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/main/index.ts') }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/preload/index.ts') }
      }
    }
  },
  renderer: {
    ...rendererViteConfig,
    root: resolve(__dirname, 'src/renderer'),
    build: {
      ...rendererViteConfig.build,
      rollupOptions: {
        ...rendererViteConfig.build?.rollupOptions,
        input: resolve(__dirname, 'src/renderer/index.html')
      }
    }
  }
})