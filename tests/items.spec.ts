import { test, expect } from './fixtures';

test.describe('Items Page', () => {
  test('displays items list with seeded data', async ({ adminPage, testState }) => {
    await adminPage.goto('/items');
    await expect(adminPage.getByTestId('items-heading')).toBeVisible();
    await expect(adminPage.getByTestId('items-count')).toBeVisible();

    // Should show the items table (seeded data should have created items)
    await expect(adminPage.getByTestId('items-table')).toBeVisible({ timeout: 10_000 });
  });

  test('shows new item button', async ({ adminPage }) => {
    await adminPage.goto('/items');
    await expect(adminPage.getByTestId('new-item-btn')).toBeVisible();
  });

  test('new item button navigates to new item page', async ({ adminPage }) => {
    await adminPage.goto('/items');
    await adminPage.getByTestId('new-item-btn').click();
    await expect(adminPage).toHaveURL('/items/new');
  });

  test('status filter hides items that do not match', async ({ adminPage, testState }) => {
    await adminPage.goto('/items');
    await expect(adminPage.getByTestId('items-heading')).toBeVisible();

    const seededRow = adminPage.getByTestId(`item-row-${testState.b2bFoundItemId1}`);
    await expect(seededRow).toBeVisible({ timeout: 10_000 });

    // The seeded item is active: filtering on "recovered" hides it…
    await adminPage.getByTestId('filters-btn').click();
    await adminPage.getByTestId('filter-status-recovered').click();
    await expect(seededRow).toBeHidden({ timeout: 10_000 });

    // …and lifting the filter brings it back
    await adminPage.getByTestId('filter-status-recovered').click();
    await expect(seededRow).toBeVisible({ timeout: 10_000 });
  });

  test('item rows are clickable for seeded items', async ({ adminPage, testState }) => {
    test.skip(!testState.b2bFoundItemId1, 'No seeded items available');

    await adminPage.goto('/items');
    await expect(adminPage.getByTestId('items-table')).toBeVisible({ timeout: 10_000 });

    // Click on the first seeded found item
    const row = adminPage.getByTestId(`item-row-${testState.b2bFoundItemId1}`);
    await expect(row).toBeVisible();
    await row.click();
    await expect(adminPage).toHaveURL(new RegExp(`/items/${testState.b2bFoundItemId1}$`));
  });
});
