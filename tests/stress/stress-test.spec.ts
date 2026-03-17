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
 * Designed to handle server lag and element detachment during stress runs.
 */
async function selectRandomShadcnOption(
  page: Page,
  triggerLocator: Locator
): Promise<string> {
  const MAX_ATTEMPTS = 3;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      // 1. Ensure trigger is ready and click it
      await expect(triggerLocator).toBeEnabled({ timeout: 40000 });
      await triggerLocator.click();

      // 2. Locate the listbox using corrected Playwright syntax
      const listbox = page.locator('[role="listbox"]').filter({ visible: true }).last();
      await expect(listbox).toBeVisible({ timeout: 20000 });

      // 3. Locate options and wait for them to populate
      const options = listbox.locator('[role="option"]:not([data-disabled="true"])');
      await expect(options.first()).toBeVisible({ timeout: 20000 });

      const count = await options.count();
      if (count === 0) throw new Error('No options found');

      // 4. Select random option
      const randomIndex = Math.floor(Math.random() * count);
      const selectedOption = options.nth(randomIndex);
      const textValue = (await selectedOption.textContent())?.trim() ?? '';

      await selectedOption.click();

      // 5. Verify closure
      await expect(listbox).toBeHidden({ timeout: 15000 });
      return textValue;

    } catch (error: any) {
      console.warn(`[Run ${attempt}] Dropdown selection failed: ${error.message}`);
      // Reset state for retry by pressing Escape
      await page.keyboard.press('Escape');
      await page.waitForTimeout(1500); 
      if (attempt === MAX_ATTEMPTS) throw error;
    }
  }
  return '';
}

// ===================================================
// =============== PARALLEL STRESS TEST ==============
// ===================================================

test.describe.parallel('Expense Stress Test - 3 Workers', () => {

  for (let workerRun = 1; workerRun <= 3; workerRun++) {

    test(`Stress Run ${workerRun}`, async ({ page }) => {
      // Extended timeout for manual oversight (30 minutes)
      test.setTimeout(30 * 60 * 1000);
      const startTime = Date.now();

      // STAGGERED START: Prevent workers from hitting endpoints simultaneously
      await page.waitForTimeout((workerRun - 1) * 8000);

      // --- 1. OPEN TARGET PAGE ---
      await page.goto('https://test.techignitebusiness.com:7012');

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
      const payrollTrigger = page.locator(
        'div.p-3:has-text("Payroll Period") + div [role="combobox"]'
      );
      await selectRandomShadcnOption(page, payrollTrigger);

      const expenseTypeTrigger = page.locator(
        'div.p-3:has-text("Expense Type") + div [role="combobox"]'
      );
      await selectRandomShadcnOption(page, expenseTypeTrigger);

      // --- 5. ADD ROWS ---
      const TARGET_ROW_COUNT = 20;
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

        await tableArea.locator('input[placeholder="Enter item details..."]').nth(r).fill(`STRESS_ROW_${r + 1}`);

        const isSpecialVat = vatValue.includes('ITNA') || vatValue.includes('ITNV');
        const rowFileInput = tableArea.locator('input[type="file"]').nth(r);

        if (!isSpecialVat) {
          const imgPath = path.join(process.cwd(), 'sample-receipts', `${Math.floor(Math.random() * 8) + 1}.jpeg`);
          if (fs.existsSync(imgPath)) await rowFileInput.setInputFiles(imgPath);
        }

        const zapButton = rowFileInput.locator('xpath=../..').locator('button:has(svg.lucide-zap):not([disabled])');
        if (await zapButton.isVisible()) {
          await zapButton.click();
          await page.waitForTimeout(1000); // Prevent API flooding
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
      console.log(`Worker ${workerRun}: Automated filling done. PAUSING for your review.`);
      
      // Script stops here. Scroll through the FLAIR table, then click "Resume" in the Inspector.
      await page.pause();  

      const submitButton = page.getByRole('button', { name: /Submit Request/i });
      await expect(submitButton).toBeEnabled({ timeout: 30000 });
      await submitButton.click();

      // Final verification
      const result = page.getByText(/Expense Request Submitted!/i).or(page.getByText(/Submission Failed/i));
      await expect(result).toBeVisible({ timeout: 240000 });

      console.log(`Worker ${workerRun} finished in ${(Date.now() - startTime) / 1000}s`);
    });
  }
});