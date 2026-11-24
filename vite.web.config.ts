import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { rendererViteConfig } from './vite.shared'

/**
 * Standalone static build of the same renderer. Used by Playwright to compare
 * the desktop renderer against reference/index.html without forking UI code.
 */
export default defineConfig({
  ...rendererViteConfig,
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  build: {
    ...rendererViteConfig.build,
    outDir: resolve(__dirname, 'out/web'),
    emptyOutDir: true,
    rollupOptions: {
      ...rendererViteConfig.build?.rollupOptions,
      input: resolve(__dirname, 'src/renderer/index.html')
    }
  }
})