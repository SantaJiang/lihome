import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/parity',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    actionTimeout: 5_000,
    launchOptions: {
      args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    }
  },
  webServer: [
    {
      command: 'node tools/serve.mjs out/web 8010',
      url: 'http://127.0.0.1:8010/',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000
    },
    {
      command: 'node tools/serve.mjs reference 8011',
      url: 'http://127.0.0.1:8011/index.html',
      reuseExistingServer: !process.env.CI,
      timeout: 30_000
    }
  ]
})