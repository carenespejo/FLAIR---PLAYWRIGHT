import { test as base } from '@playwright/test';
import { LoginPage } from '../pages/login.page';
import { Page } from '@playwright/test';

type MyFixtures = {
  loggedInPage: Page;
};

export const test = base.extend<MyFixtures>({
  loggedInPage: async ({ page }, use) => {
    const loginPage = new LoginPage(page);

    await loginPage.navigate('https://flair-app-url.com');
    await loginPage.login('test@email.com', 'password123');
    await loginPage.assertLoginSuccess();

    await use(page);
  },
});