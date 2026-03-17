import { Page, expect } from '@playwright/test';
import { BasePage } from './base.page';

export class ExpensePage extends BasePage {

  readonly createButton = 'button:has-text("Create Expense")';
  readonly amountInput = '#amount';
  readonly releaseDateInput = '#releaseDate';
  readonly submitButton = 'button:has-text("Submit")';

  constructor(page: Page) {
    super(page);
  }

  async createExpense(amount: string) {
    await this.page.click(this.createButton);
    await this.page.fill(this.amountInput, amount);
    await this.page.click(this.submitButton);
  }

  async assertReleaseDateAutoCalculated(expectedDate: string) {
    await expect(this.page.locator(this.releaseDateInput))
      .toHaveValue(expectedDate);
  }
}