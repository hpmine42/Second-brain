import { defineConfig, devices } from '@playwright/test';
const base = process.env.BASE_PATH || '/Second-brain/';
const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const chromiumOptions = executable ? { executablePath: executable } : {};
export default defineConfig({
  testDir: './e2e',
  reporter: process.env.CI ? [['list'], ['github']] : [['list']],
  use: { baseURL: `http://127.0.0.1:4173${base}`, trace: 'retain-on-failure' },
  webServer: { command: 'npm run preview -- --port 4173', env: { BASE_PATH: base }, url: `http://127.0.0.1:4173${base}`, reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: chromiumOptions } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], launchOptions: chromiumOptions } },
    { name: 'iphone', use: { ...devices['iPhone 13'] } },
    { name: 'ipad', use: { ...devices['iPad Pro 11'] } },
  ],
});
