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
          if (id.includes('node_modules/three')) return 'three'
          return undefined
        }
      }
    }
  }
})