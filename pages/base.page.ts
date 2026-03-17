import { Page, expect } from '@playwright/test';

export class BasePage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async navigate(url: string) {
    await this.page.goto(url);
  }

  async waitForNetworkIdle() {
    await this.page.waitForLoadState('networkidle');
  }

  async getText(selector: string) {
    return await this.page.locator(selector).textContent();
  }

  async click(selector: string) {
    await this.page.locator(selector).click();
  }
}