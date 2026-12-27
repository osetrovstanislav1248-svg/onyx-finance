const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    serviceWorkers: 'block'
  },
  projects: [
    { name: 'chromium-desktop', testMatch: 'app.spec.cjs', use: { ...devices['Desktop Chrome'] } },
    { name: 'chromium-mobile', testMatch: 'app.spec.cjs', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'chromium-pwa-offline', testMatch: 'pwa.spec.cjs', use: { ...devices['Desktop Chrome'], serviceWorkers: 'allow' } }
  ],
  webServer: {
    command: 'node tests/e2e/server.cjs',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000
  }
});
