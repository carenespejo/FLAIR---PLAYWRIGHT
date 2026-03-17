import { test as base, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

type StorageData = {
  session?: [string, string][];
  local?: [string, string][];
};

export const test = base.extend({
  page: async ({ page }, use) => {
    const storagePath = path.resolve(process.cwd(), 'storage.json');

    if (!fs.existsSync(storagePath)) {
      throw new Error('❌ storage.json not found.');
    }

    const raw: StorageData = JSON.parse(
      fs.readFileSync(storagePath, 'utf-8')
    );

    // 1️⃣ Load blank page first
    await page.goto('about:blank');

    // 2️⃣ Inject storage BEFORE app loads
    await page.addInitScript((data: StorageData) => {
      if (data.session) {
        data.session.forEach((entry) => {
          const [key, value] = entry;
          sessionStorage.setItem(key, value);
        });
      }

      if (data.local) {
        data.local.forEach((entry) => {
          const [key, value] = entry;
          localStorage.setItem(key, value);
        });
      }
    }, raw);

    // 3️⃣ Now load your app
    await page.goto('https://test.techignitebusiness.com:7012');

    // 4️⃣ Wait until auth is recognized
    await page.waitForFunction(() =>
      sessionStorage.getItem('lark_config_data') !== null
    );

    await page.waitForLoadState('networkidle');

    await use(page);
  },
});

export { expect };