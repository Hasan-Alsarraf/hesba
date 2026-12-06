import { expect, test } from '@playwright/test';

test('the top bar guide button opens the guide; Arabic headings and contents jump links work', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'دليل المستخدم' }).click();
  await expect(page).toHaveURL(/#\/guide$/);
  await expect(page.getByRole('heading', { level: 1, name: 'دليل المستخدم' })).toBeVisible();
  for (const h of ['البدء وتثبيت البرنامج', 'كيف يُحسب الفلس الزائد', 'التسوية وتسجيل التحويل', 'القفل بالرقم السري', 'الأسئلة الشائعة']) {
    await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
  }
  await expect(page.getByText('إضافة إلى الشاشة الرئيسية').first()).toBeVisible();
  // Contents link scrolls in place without leaving the guide route.
  await page.getByRole('navigation', { name: 'المحتويات' }).getByRole('link', { name: 'الأسئلة الشائعة' }).click();
  await expect(page).toHaveURL(/#\/guide$/);
  await expect(page.getByRole('heading', { level: 2, name: 'الأسئلة الشائعة' })).toBeInViewport();
});

test('the guide follows the app language', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByRole('tab', { name: 'English' }).click();
  await page.getByRole('link', { name: 'User guide' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'User guide' })).toBeVisible();
  for (const h of ['Getting started and installing', 'How the extra fils are shared', 'PIN lock', 'Frequently asked questions']) {
    await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
  }
  await expect(page.getByText('Add to Home Screen').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});
