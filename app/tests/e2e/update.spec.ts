import { expect, test } from '@playwright/test';

test('a new version shows "Update now", waits while a sheet is open, and Update now reloads', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'مجموعاتي' })).toBeVisible();
  await expect(page.getByTestId('update-banner')).toHaveCount(0);

  // The user is in the middle of creating a trip when the new version arrives: no banner yet.
  await page.getByRole('button', { name: 'مجموعة جديدة' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => window.__hesba.setUpdateReady(async () => { (window as unknown as { __updated: boolean }).__updated = true; }));
  await page.waitForTimeout(300);
  await expect(page.getByTestId('update-banner')).toHaveCount(0);

  // Sheet closed: the banner appears.
  await page.getByRole('button', { name: 'إغلاق' }).click();
  const banner = page.getByTestId('update-banner');
  await expect(banner).toContainText('إصدار جديد من حسبة جاهز');

  // Later hides it; a newer version brings it back; Update now activates.
  await banner.getByRole('button', { name: 'لاحقاً' }).click();
  await expect(banner).toHaveCount(0);
  await page.evaluate(() => window.__hesba.setUpdateReady(async () => { (window as unknown as { __updated: boolean }).__updated = true; }));
  await page.getByTestId('update-now').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __updated?: boolean }).__updated)).toBe(true);
});

test('settings shows the version and its release day and date (yyyy/mm/dd)', async ({ page }) => {
  await page.goto('./#/settings');
  const v = page.getByTestId('app-version');
  await expect(v).toContainText('V 1.0');
  await expect(v).toContainText(/صدر في يوم (الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت) \d{4}\/\d{2}\/\d{2}/);
  await v.scrollIntoViewIfNeeded();
  await v.screenshot({ path: process.env.VERSION_SHOT ?? 'test-results/version.png' });
});
