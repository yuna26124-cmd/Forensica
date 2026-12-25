import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 3, retries: 0, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173', launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {} },
  webServer: { command: 'npx vite build && npx vite preview --host 127.0.0.1 --port 4173', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
  projects: [{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }, { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@every/ }],
});
