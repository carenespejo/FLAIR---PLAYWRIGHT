import { test, expect, Page, Locator } from '@playwright/test';
import path from 'path';
import fs from 'fs';

test.setTimeout(180000);

// ---------------- SELECT HELPER ----------------
async function selectRandomShadcnOption(
  page: Page,
  triggerLocator: Locator
): Promise<string> {

  await expect(triggerLocator).toBeVisible();
  await triggerLocator.click();

  const listbox = page
    .locator('[role="listbox"], [data-radix-select-content], .bg-white')
    .last();

  await expect(listbox).toBeVisible();

  const options = listbox.locator(
    '[role="option"]:not([data-disabled])'
  );

  await expect(options.first()).toBeVisible();

  const count = await options.count();
  if (count === 0) throw new Error('No options found in select dropdown.');

  const randomIndex = Math.floor(Math.random() * count);
  const selectedOption = options.nth(randomIndex);

  const textValue = await selectedOption.textContent();
  await selectedOption.click();

  await page.waitForTimeout(300);

  return textValue?.trim() ?? '';
}

// ===================================================
// ================= MAIN TEST =======================
// ===================================================

test('Expense Creation - Main Flow Only', async ({ page }) => {

  // --- 1. OPEN TARGET PAGE (same as your script) ---
  await page.goto('https://test.techignitebusiness.com:7012');

  // --- 2. AUTH INJECTION (same as your script) ---
  const storagePath = path.join(process.cwd(), 'storage.json');

  if (!fs.existsSync(storagePath)) {
    throw new Error('storage.json not found.');
  }

  const storageRaw = fs.readFileSync(storagePath, 'utf8');

  const storageData: {
    local: [string, string][];
    session: [string, string][];
  } = JSON.parse(storageRaw);

  await page.evaluate((data) => {
    data.local.forEach(([key, val]) =>
      localStorage.setItem(key, val)
    );
    data.session.forEach(([key, val]) =>
      sessionStorage.setItem(key, val)
    );
  }, storageData);

  await page.reload();

  // --- 3. WAIT FOR PAGE READY (same logic as yours) ---
  await page.waitForSelector('text=General Information');
  await page.waitForSelector('text="Select Payroll Period"', {
    timeout: 15000,
  });

  // --- 4. GENERAL INFORMATION ---
  const payrollTrigger = page.locator(
    'div.p-3:has-text("Payroll Period") + div [role="combobox"]'
  );
  await selectRandomShadcnOption(page, payrollTrigger);

  const expenseTypeTrigger = page.locator(
    'div.p-3:has-text("Expense Type") + div [role="combobox"]'
  );
  await selectRandomShadcnOption(page, expenseTypeTrigger);

  // --- 5. ADD ROWS ---
  const TARGET_ROW_COUNT = 10;

  const addItemButton = page.locator('button', {
    hasText: 'Add Item',
  });

  await expect(addItemButton).toBeEnabled();

  for (let i = 1; i < TARGET_ROW_COUNT; i++) {
    await addItemButton.click();
    await page.waitForTimeout(150);
  }

  // --- 6. TABLE LOCATORS ---
  const tableArea = page
    .locator('.overflow-auto.max-h-\\[550px\\]')
    .first();

  const allComboboxes = tableArea.locator('[role="combobox"]');

  // --- 7. FILL ROWS ---
  for (let r = 0; r < TARGET_ROW_COUNT; r++) {

    const baseIndex = r * 8;

    const typeValue = await selectRandomShadcnOption(
      page,
      allComboboxes.nth(baseIndex)
    );

    if (typeValue.toLowerCase() !== 'departmental') {
      await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 1));
      await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 2));
      await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 3));
    }

    await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 4));
    await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 5));

    const vatValue = await selectRandomShadcnOption(
      page,
      allComboboxes.nth(baseIndex + 6)
    );

    await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 7));

    const itemDetailsInput = tableArea
      .locator('input[placeholder="Enter item details..."]')
      .nth(r);

    if (await itemDetailsInput.isVisible()) {
      await itemDetailsInput.fill(`AUTO TESTING ${r + 1}`);
      await itemDetailsInput.blur();
    }

    const isSpecialVat =
      vatValue.includes('ITNA') || vatValue.includes('ITNV');

    const rowFileInput = tableArea
      .locator('input[type="file"]')
      .nth(r);

    const rowActionCell = rowFileInput.locator('xpath=../..');

    if (!isSpecialVat) {

      const RECEIPT_IMAGE_PATH = path.join(
        process.cwd(),
        'sample-receipts',
        '1.jpeg'
      );

      await rowFileInput.setInputFiles(RECEIPT_IMAGE_PATH);
    }

    const zapButton = rowActionCell.locator(
      'button:has(svg.lucide-zap):not([disabled])'
    );

    await zapButton.click();

    if (isSpecialVat) {

      await page.waitForSelector('text=Edit Receipt Details');

      await page.locator('input[name="companyName"]').fill(`NA`);
      await page.locator('textarea[name="address"]').fill(`NA`);
      await page.locator('input[name="invoiceNo"]').fill(`NA`);
      await page.locator('input[name="vatableSales"]').fill('500');

      await page
        .locator('button', { hasText: 'Save Details' })
        .click();

      await page.waitForSelector(
        'text=Edit Receipt Details',
        { state: 'hidden' }
      );
    }
  }

  // Pause for inspection (same as your script)
  await page.pause();

  const submitButton = page.getByRole('button', {
    name: /Submit Request/i
  });

  await expect(submitButton).toBeEnabled();
  await submitButton.click();

  const toastContainer = page.locator('[role="status"]');

  await Promise.race([
    toastContainer.getByText('Expense Request Submitted!').waitFor({ state: 'visible' }),
    toastContainer.getByText('Submission Failed').waitFor({ state: 'visible' })
  ]);

  if (await toastContainer.getByText('Submission Failed').isVisible()) {
    throw new Error('Submission failed — Lark API returned error.');
  }

});