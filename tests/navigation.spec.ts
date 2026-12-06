import { test, expect } from './fixtures';
import { BIZ_ADMIN_EMAIL, BIZ_ADMIN_PASSWORD, BIZ_ORG_NAME } from './helpers/constants';

test.describe('Navigation', () => {
  test('sidebar shows org name and user name', async ({ adminPage }) => {
    await adminPage.goto('/');
    await expect(adminPage.getByTestId('sidebar-org-name')).toBeVisible();
    await expect(adminPage.getByTestId('sidebar-user-name')).toBeVisible();
  });

  test('can navigate to all main pages', async ({ adminPage }) => {
    await adminPage.goto('/');

    const pages: Array<[string, string]> = [
      ['nav-home', 'home-heading'],
      ['nav-items', 'items-heading'],
      ['nav-matches', 'matches-heading'],
      ['nav-dashboard', 'dashboard-heading'],
      ['nav-team', 'team-heading'],
      ['nav-settings', 'settings-heading'],
      ['nav-subscription', 'subscription-heading'],
    ];
    for (const [link, heading] of pages) {
      await adminPage.getByTestId(link).click();
      await expect(adminPage.getByTestId(heading)).toBeVisible();
    }
  });

  // Logging out deletes the session on the server, so this test signs in on its
  // own: logging out the shared admin session would sign out every later test.
  test('logout redirects to login', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const page = await ctx.newPage();

    await page.goto('/login');
    await page.getByTestId('login-email-input').fill(BIZ_ADMIN_EMAIL);
    await page.getByTestId('login-password-input').fill(BIZ_ADMIN_PASSWORD);
    await page.getByTestId('login-submit-btn').click();
    const orgButton = page.getByRole('button', { name: BIZ_ORG_NAME });
    if (await orgButton.isVisible({ timeout: 3_000 }).catch(() => false)) await orgButton.click();
    await expect(page.getByTestId('home-heading')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('logout-btn').click();
    await expect(page.getByTestId('login-email-input')).toBeVisible({ timeout: 10_000 });

    await ctx.close();
  });
});
