import { expect, test, type Page } from '@playwright/test';

async function setPin(page: Page, pin: string) {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'تعيين رقم سري' }).click();
  await page.getByLabel('الرقم الجديد', { exact: true }).fill(pin);
  await page.getByLabel('أعد كتابة الرقم الجديد').fill(pin);
  await page.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.getByText('القفل مفعّل')).toBeVisible();
}

test('set a PIN, reload: locked with no app behind it; wrong PIN is refused; right PIN unlocks', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const { repo } = window.__hesba;
    await repo.createGroup({ name: 'مجموعة سرية', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
  });
  await setPin(page, '2468');

  await page.reload();
  const lock = page.getByTestId('lock-screen');
  await expect(lock).toBeVisible();
  // Nothing of the app is rendered while locked.
  await expect(page.getByText('مجموعة سرية')).toHaveCount(0);
  await expect(page.locator('header')).toHaveCount(0);

  await page.keyboard.type('1111');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lock-error')).toHaveText('الرقم غير صحيح');
  await expect(lock).toBeVisible();
  await expect(page.getByText('مجموعة سرية')).toHaveCount(0);

  // The on-screen keypad works too (Western digits, also in Arabic).
  for (const d of '2468') await lock.getByRole('button', { name: d, exact: true }).click();
  await lock.getByRole('button', { name: 'فتح' }).click();
  await expect(lock).toHaveCount(0);
  await expect(page.locator('header')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.getByText('مجموعة سرية')).toBeVisible();
});

test('forgot PIN without Google sync warns, needs the confirm word, then wipes local data and the PIN', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const { repo } = window.__hesba;
    await repo.createGroup({ name: 'ستُحذف', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
  });
  await setPin(page, '1357');
  await page.reload();

  await page.getByRole('button', { name: 'نسيت الرقم؟' }).click();
  await expect(page.getByTestId('lock-wipe')).toContainText('حذف كل بيانات حسبة');
  // The destructive button is not even offered until the warning is acknowledged.
  await expect(page.getByRole('button', { name: 'حذف كل البيانات وإلغاء الرقم' })).toHaveCount(0);
  await page.getByRole('button', { name: 'أفهم، متابعة' }).click();
  const wipe = page.getByRole('button', { name: 'حذف كل البيانات وإلغاء الرقم' });
  await expect(wipe).toBeDisabled();
  await page.getByLabel(/للتأكيد اكتب الكلمة/).fill('خطأ');
  await expect(wipe).toBeDisabled();
  await page.getByLabel(/للتأكيد اكتب الكلمة/).fill('حذف');
  await wipe.click();

  await expect(page.getByTestId('lock-screen')).toHaveCount(0);
  // Back in the app (still on Settings after the reload), with the PIN gone.
  await expect(page.getByRole('button', { name: 'تعيين رقم سري' })).toBeVisible();
  await expect(page.getByText('ستُحذف')).toHaveCount(0);
  expect(await page.evaluate(async () => (await window.__hesba.repo.listGroups()).length)).toBe(0);
});
