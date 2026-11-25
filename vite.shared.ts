import { defineConfig } from 'vite'
import { resolve } from 'node:path'

/** Shared renderer build used by both Electron and the standalone parity web build. */
export const rendererViteConfig = defineConfig({
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src/renderer'),
      '@shared': resolve(__dirname, 'src/shared')
    }
  },
  build: {
    target: 'chrome140',
    sourcemap: false,
    minify: 'oxc',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const p = id.replace(/\\/g, '/')
          if (p.includes('node_modules/three')) return 'three'
          // Mutable singletons (live structural views, bounds/origin, boot state)
          // must exist in exactly one chunk; otherwise dynamic imports duplicate
          // them and setProject/applyLevel updates a different copy.
          if (p.includes('/src/renderer/core/') && !p.endsWith('/core/state.ts') && !p.endsWith('/core/geometry.ts')) {
            return 'core'
          }
          if (p.endsWith('/core/state.ts') || p.endsWith('/core/geometry.ts')) return 'state'
          if (p.includes('/src/shared/project.ts') || p.includes('/src/shared/types.ts')) return 'core'
          return undefined
        }
      }
    }
  }
})