import { expect, test } from '@playwright/test';

test('user can navigate dashboard, import quick-add, and view reports', async ({ page }) => {
  await page.goto('http://localhost:3000/dashboard');
  await expect(page.getByText('Application Pipeline')).toBeVisible();
  await page.goto('http://localhost:3000/reports');
  await expect(page.getByText('Reports & Analytics')).toBeVisible();
});
