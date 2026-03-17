import { test, expect, Page, Locator } from '@playwright/test';
import path from 'path';
import fs from 'fs';

/**
 * Interface to resolve the 'any' type errors during auth injection.
 */
interface StorageState {
  local?: [string, string][];
  session?: [string, string][];
}

// ---------------- SELECT HELPER (STRESS SAFE) ----------------
/**
 * Robust helper to select a random option from a Shadcn/Radix UI Select component.
 */
async function selectRandomShadcnOption(
  page: Page,
  triggerLocator: Locator
): Promise<string> {
  const MAX_ATTEMPTS = 3;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      await expect(triggerLocator).toBeEnabled({ timeout: 40000 });
      await triggerLocator.click();

      const listbox = page.locator('[role="listbox"]').filter({ visible: true }).last();
      await expect(listbox).toBeVisible({ timeout: 20000 });

      const options = listbox.locator('[role="option"]:not([data-disabled="true"])');
      await expect(options.first()).toBeVisible({ timeout: 20000 });

      const count = await options.count();
      if (count === 0) throw new Error('No options found');

      const randomIndex = Math.floor(Math.random() * count);
      const selectedOption = options.nth(randomIndex);
      const textValue = (await selectedOption.textContent())?.trim() ?? '';

      await selectedOption.click();
      await expect(listbox).toBeHidden({ timeout: 15000 });
      return textValue;

    } catch (error: any) {
      console.warn(`[Run ${attempt}] Dropdown selection failed: ${error.message}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1500); 
      if (attempt === MAX_ATTEMPTS) throw error;
    }
  }
  return '';
}

// ===================================================
// ================ SINGLE WORKER TEST ===============
// ===================================================

test('Expense Stress Test - Single Worker Run', async ({ page }) => {
  // Extended timeout for manual oversight
  test.setTimeout(30 * 60 * 1000);
  const startTime = Date.now();

  // --- 1. OPEN TARGET PAGE ---
  await page.goto('http://192.168.2.103:9000/');

  // --- 2. AUTH INJECTION ---
  const storagePath = path.join(process.cwd(), 'storage.json');
  if (!fs.existsSync(storagePath)) {
    throw new Error('storage.json not found.');
  }

  const storageRaw = fs.readFileSync(storagePath, 'utf8');
  const storageData = JSON.parse(storageRaw) as StorageState;

  await page.evaluate((data: StorageState) => {
    data.local?.forEach(([key, val]) => localStorage.setItem(key, val));
    data.session?.forEach(([key, val]) => sessionStorage.setItem(key, val));
  }, storageData);

  await page.reload();

  // --- 3. WAIT FOR FORM HYDRATION ---
  const employeeInput = page.locator('input[placeholder="Auto-populated after login"]');
  await expect(page.getByText('General Information')).toBeVisible({ timeout: 45000 });
  await expect(employeeInput).not.toHaveValue('', { timeout: 60000 });

  // --- 4. GENERAL INFORMATION ---
  const payrollTrigger = page.locator('div.p-3:has-text("Payroll Period") + div [role="combobox"]');
  await selectRandomShadcnOption(page, payrollTrigger);

  const expenseTypeTrigger = page.locator('div.p-3:has-text("Expense Type") + div [role="combobox"]');
  await selectRandomShadcnOption(page, expenseTypeTrigger);

  // --- 5. ADD ROWS ---
  const TARGET_ROW_COUNT = 2;
  const addItemButton = page.locator('button', { hasText: 'Add Item' });
  await expect(addItemButton).toBeEnabled({ timeout: 20000 });

  for (let i = 1; i < TARGET_ROW_COUNT; i++) {
    await addItemButton.click();
  }

  // --- 6. TABLE LOCATORS ---
  const tableArea = page.locator('.overflow-auto.max-h-\\[550px\\]').first();
  const allComboboxes = tableArea.locator('[role="combobox"]');

  // --- 7. FILL ROWS (FULLY AUTOMATED) ---
  for (let r = 0; r < TARGET_ROW_COUNT; r++) {
    const baseIndex = r * 8;
    const typeValue = await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex));

    if (typeValue.toLowerCase() !== 'departmental') {
      await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 1));
      await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 2));
      await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 3));
    }

    await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 4));
    await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 5));
    const vatValue = await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 6));
    await selectRandomShadcnOption(page, allComboboxes.nth(baseIndex + 7));

    //await tableArea.locator('input[placeholder="Enter item details..."]').nth(r).fill(`TEST_ROW_${r + 1}`);
    await tableArea.locator ('input[placeholder="Enter item details..."]').nth(r).fill(`' OR 1=1 -- `);

    const isSpecialVat = vatValue.includes('ITNA') || vatValue.includes('ITNV');
    const rowFileInput = tableArea.locator('input[type="file"]').nth(r);

    if (!isSpecialVat) {
      const imgPath = path.join(process.cwd(), 'sample-receipts', `${Math.floor(Math.random() * 8) + 1}.jpeg`);
      if (fs.existsSync(imgPath)) await rowFileInput.setInputFiles(imgPath);
    }

    const zapButton = rowFileInput.locator('xpath=../..').locator('button:has(svg.lucide-zap):not([disabled])');
    if (await zapButton.isVisible()) {
      await zapButton.click();
      await page.waitForTimeout(1000); 
    }

    if (isSpecialVat) {
      await expect(page.getByText('Edit Receipt Details')).toBeVisible();
      await page.locator('input[name="companyName"]').fill(`NA`);
      await page.locator('textarea[name="address"]').fill(`NA`);
      await page.locator('input[name="invoiceNo"]').fill(`NA`);
      await page.locator('input[name="vatableSales"]').fill('500');
      await page.locator('button', { hasText: 'Save Details' }).click();
      await expect(page.getByText('Edit Receipt Details')).toBeHidden();
    }
  }

  // --- 8. FINAL DOUBLE-CHECK PAUSE ---
  console.log('Automated filling done. PAUSING for your review before final submission.');
  await page.pause();  

  const submitButton = page.getByRole('button', { name: /Submit Request/i });
  await expect(submitButton).toBeEnabled({ timeout: 30000 });
  await submitButton.click();

  // Final verification
  const result = page.getByText(/Expense Request Submitted!/i).or(page.getByText(/Submission Failed/i));
  await expect(result).toBeVisible({ timeout: 240000 });

  console.log(`Test completed in ${(Date.now() - startTime) / 1000}s`);
});