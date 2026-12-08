import { expect, test } from '@playwright/test';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

test('share sheet: QR code, the link, WhatsApp and copy', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/settings');
  await page.getByTestId('share-app').click();
  const url = new URL('./', baseURL).href;
  await expect(page.getByTestId('share-qr')).toBeVisible();
  await expect(page.getByTestId('share-url')).toHaveText(url);
  const wa = page.getByRole('link', { name: 'إرسال عبر واتساب' });
  expect(decodeURIComponent((await wa.getAttribute('href'))!)).toContain(url);
  await page.getByRole('button', { name: 'نسخ الرابط' }).click();
  await expect(page.getByText('تم نسخ الرابط')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
});

test('install: the browser dialog opens from our button when available, and the app then shows as installed', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __prompted: number }).__prompted = 0;
    window.addEventListener('load', () => {
      const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => { (window as unknown as { __prompted: number }).__prompted++; },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      });
      window.dispatchEvent(e);
    });
  });
  await page.goto('./#/settings');
  await page.getByTestId('install-app').click();
  await expect(page.getByTestId('app-installed')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
});

test('install on Android without the dialog shows the steps; the home hint can be hidden for good', async ({ page }) => {
  await page.goto('./');
  const hint = page.getByTestId('install-hint');
  await expect(hint).toBeVisible();
  await hint.getByRole('button', { name: 'ثبّت التطبيق' }).click();
  await expect(page.getByTestId('install-steps-android')).toBeVisible();
  await page.keyboard.press('Escape');
  await hint.getByRole('button', { name: 'إخفاء' }).click();
  await expect(hint).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'مجموعاتي' })).toBeVisible();
  await expect(page.getByTestId('install-hint')).toBeHidden();
});

test.describe('on iPhone Safari', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the install button explains Add to Home Screen', async ({ page }) => {
    await page.goto('./#/settings');
    await page.getByTestId('install-app').click();
    const steps = page.getByTestId('install-steps-ios');
    await expect(steps).toBeVisible();
    await expect(steps).toContainText('إضافة إلى الشاشة الرئيسية');
  });
});
