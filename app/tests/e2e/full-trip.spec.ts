import { expect, test, type Page } from '@playwright/test';
import { computeBalances } from '../../src/core/balances';

async function addMember(page: Page, name: string) {
  await page.getByRole('button', { name: 'إضافة فرد' }).click();
  const dialog = page.getByRole('dialog', { name: 'إضافة فرد' });
  await dialog.getByLabel('الاسم').fill(name);
  await dialog.getByRole('button', { name: 'إضافة', exact: true }).click();
}

/** Adds one expense through the sheet; `skip` lists members to untick (a share for the rest only). */
async function addExpense(page: Page, payer: string, amount: string, description: string, skip: string[] = []) {
  await page.getByRole('button', { name: 'إضافة مصروف' }).click();
  const sheet = page.getByRole('dialog', { name: 'إضافة مصروف' });
  await sheet.getByLabel('المبلغ').fill(amount);
  await sheet.getByRole('radio', { name: payer }).click();
  await sheet.getByLabel('الوصف').fill(description);
  for (const name of skip) await sheet.getByRole('checkbox', { name }).click();
  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();
}

test('full trip: 4 members, 8 expenses, a late joiner, a leaver, all transfers recorded, everyone ends at zero, Excel exports', async ({ page }) => {
  test.setTimeout(120_000); // many UI steps
  await page.addInitScript(() => {
    const w = window as unknown as { __shared: { name: string; size: number }[] };
    w.__shared = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => { for (const f of d.files ?? []) w.__shared.push({ name: f.name, size: f.size }); },
    });
  });
  await page.goto('./');

  // Group.
  await page.getByRole('button', { name: 'مجموعة جديدة' }).first().click();
  const form = page.getByRole('dialog', { name: 'مجموعة جديدة' });
  await form.getByLabel('اسم المجموعة').fill('رحلة كاملة');
  await form.getByRole('button', { name: 'إنشاء' }).click();
  await expect(page.getByRole('heading', { name: 'رحلة كاملة' })).toBeVisible();
  const groupId = await page.evaluate(() => location.hash.split('/')[2]);

  // Four members.
  await page.getByRole('link', { name: 'الأفراد' }).click();
  for (const name of ['حسن', 'أحمد', 'علي', 'محمد']) await addMember(page, name);
  await expect(page.getByTestId('member-row')).toHaveCount(4);
  await page.getByRole('button', { name: 'رجوع' }).click();

  // Eight expenses; the 3rd is for three people only.
  await addExpense(page, 'حسن', '120', 'شاليه');
  await addExpense(page, 'أحمد', '48.5', 'غداء');
  await addExpense(page, 'علي', '15', 'قهوة', ['محمد']);
  await addExpense(page, 'محمد', '22', 'بنزين');
  await addExpense(page, 'حسن', '33.333', 'عشاء');
  await addExpense(page, 'أحمد', '7.7', 'ماء');
  await addExpense(page, 'علي', '61.25', 'ألعاب');
  await addExpense(page, 'محمد', '90', 'مطعم');
  await expect(page.getByTestId('expense-row')).toHaveCount(8);

  // A fifth member joins from the start; then one member leaves.
  await page.getByRole('link', { name: 'الأفراد' }).click();
  await addMember(page, 'ماجد');
  const join = page.getByRole('dialog', { name: /ماجد/ });
  await join.getByRole('button', { name: 'من البداية' }).click();
  await expect(join).toBeHidden();
  const rows = page.getByTestId('member-row');
  await expect(rows).toHaveCount(5);
  await rows.filter({ hasText: 'محمد' }).getByRole('button', { name: 'مغادرة' }).click();
  await expect(rows.filter({ hasText: 'محمد' }).getByText('غادر', { exact: true })).toBeVisible();

  // Record every suggested transfer with "Done".
  await page.getByRole('button', { name: 'رجوع' }).click();
  await expect(page.getByRole('tab', { name: 'التسوية' })).toBeVisible();
  await page.getByRole('tab', { name: 'التسوية' }).click();
  const transfers = page.getByTestId('transfer-row');
  await expect(transfers.first()).toBeVisible();
  const count = await transfers.count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(4); // n - 1 transfers at most for 5 members
  for (let i = 0; i < count; i++) await transfers.first().getByRole('button', { name: 'تم التحويل' }).click();
  await expect(page.getByTestId('all-settled')).toBeVisible();
  await expect(page.getByTestId('settlement-row')).toHaveCount(count);

  // Everyone is at zero: via the data...
  const data = await page.evaluate(async (gid) => {
    const { listMembers, listExpenses, listSettlements } = window.__hesba;
    return { members: await listMembers(gid), expenses: await listExpenses(gid), settlements: await listSettlements(gid) };
  }, groupId);
  expect(data.members).toHaveLength(5);
  expect(data.expenses).toHaveLength(8);
  expect(data.expenses.filter((e) => !e.forAll)).toHaveLength(1);
  const balances = computeBalances(data.members, data.expenses, data.settlements);
  expect(balances).toHaveLength(5);
  for (const b of balances) expect(b.net).toBe(0);

  // ...and via the UI.
  await page.getByRole('tab', { name: 'الأرصدة' }).click();
  const nets = page.getByTestId('balance-net');
  await expect(nets).toHaveCount(5);
  for (const n of await nets.all()) await expect(n).toHaveText(/^[\s‎‏+\-−]*[0٠]([.٫]0+)?\D*$/);

  // Excel export succeeds (shared through the stubbed Web Share).
  await page.getByRole('link', { name: 'التقرير' }).click();
  await page.getByRole('button', { name: 'تصدير Excel' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(1);
  const shared = await page.evaluate(() => (window as unknown as { __shared: { name: string; size: number }[] }).__shared[0]);
  expect(shared.name).toMatch(/^Hesba-رحلة كاملة-\d{4}-\d{2}-\d{2}\.xlsx$/);
  expect(shared.size).toBeGreaterThan(1000);
});
