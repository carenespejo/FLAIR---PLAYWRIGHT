import { webkit } from 'playwright';
import path from 'path';
import fs from 'fs';

(async () => {
  const browser = await webkit.launch({
    headless: false
  });

  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto('/');

  await page.pause();
})();