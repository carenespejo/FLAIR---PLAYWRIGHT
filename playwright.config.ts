import { defineConfig, devices } from '@playwright/test';

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const runFolder = `test-results/test-${timestamp}`;
const reportFolder = `playwright-report/test-${timestamp}`;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',

  // Ensure these match your worker count
  workers: 1,
  fullyParallel: false, //true,false (single worker)
  // Increased timeout to match your long-running stress test
  timeout: 30 * 60 * 1000, 

  // Keep outputDir stable so it's easier to find your videos
  outputDir: runFolder,

  reporter: [
    ['list'],
    ['html', {
      outputFolder: reportFolder,
      open: 'always' 
    }] // Playwright handles the 'open' better without manual timestamps
  ],

  use: {
    //baseURL: 'https://test.techignitebusiness.com:7012',
    baseURL: 'http://192.168.2.103:9000/',
    // Set to true for true stress testing, or false only when debugging
    headless: false, 
    screenshot: 'on',
    video: 'on', // Forces video for all runs
    trace: 'on',
    ignoreHTTPSErrors: true
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: 'storage.json',
      },
    },
  ],
});