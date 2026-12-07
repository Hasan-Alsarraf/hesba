import { expect, test, type Page } from '@playwright/test';

const IN = '٠١٢٣٤٥٦٧٨٩';
/** Matches an amount whatever digit set / decimal mark the browser's Arabic locale picks. */
function amount(text: string): RegExp {
  const src = [...text].map((c) => (/\d/.test(c) ? `[${c}${IN[Number(c)]}]` : '[.٫]')).join('');
  return new RegExp(src);
}

/** A KWD group with four members (حسن, محمد, سارة, خالد); opens its expenses tab. */
async function seedGroup(page: Page, names = ['حسن', 'محمد', 'سارة', 'خالد']) {
  await page.goto('./');
  const groupId = await page.evaluate(async (ns) => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'رحلة الشاليه', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    for (const name of ns) await repo.addMember(g.id, { name }, 'now');
    location.hash = `#/g/${g.id}/expenses`;
    return g.id;
  }, names);
  await expect(page.getByRole('heading', { name: 'رحلة الشاليه' })).toBeVisible();
  return groupId;
}

async function openAdd(page: Page) {
  await page.getByRole('button', { name: 'إضافة مصروف' }).click();
  const sheet = page.getByRole('dialog', { name: 'إضافة مصروف' });
  await expect(sheet).toBeVisible();
  return sheet;
}

test('add a 120.000 expense for all, preview follows the participants, and it can be edited', async ({ page }) => {
  await seedGroup(page);
  const sheet = await openAdd(page);

  await sheet.getByLabel('المبلغ').fill('120');
  await sheet.getByRole('radio', { name: 'حسن' }).click();
  await sheet.getByLabel('الوصف').fill('غداء المطعم');
  await sheet.getByRole('radio', { name: 'الطعام' }).click();

  const shares = sheet.getByTestId('share-row');
  await expect(shares).toHaveCount(4);
  for (const s of await shares.all()) await expect(s).toContainText(amount('30.000'));

  await sheet.getByRole('checkbox', { name: 'محمد' }).click();
  await expect(shares).toHaveCount(3);
  for (const s of await shares.all()) await expect(s).toContainText(amount('40.000'));
  await sheet.getByRole('checkbox', { name: 'محمد' }).click();
  await expect(shares).toHaveCount(4);

  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();

  const row = page.getByTestId('expense-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('غداء المطعم');
  await expect(row).toContainText('حسن');
  await expect(row).toContainText(amount('120.000'));
  // Top card: total and the exact share per person (120 / 4).
  await expect(page.getByTestId('group-total')).toContainText(amount('120.000'));
  await expect(page.getByTestId('group-per-person')).toContainText(amount('30.000'));

  const saved = await page.evaluate(async () => {
    const [m] = await window.__hesba.listMembers(location.hash.split('/')[2]);
    const [e] = await window.__hesba.listExpenses(location.hash.split('/')[2]);
    return { forAll: e.forAll, n: e.participantIds.length, amount: e.amountMinor, payerIsFirst: e.payerId === m.id };
  });
  expect(saved).toEqual({ forAll: true, n: 4, amount: 120000, payerIsFirst: true });

  // Edit: untick one participant, change the amount.
  await row.click();
  const edit = page.getByRole('dialog', { name: 'تعديل المصروف' });
  await expect(edit.getByLabel('المبلغ')).toHaveValue(amount('120'));
  await edit.getByLabel('المبلغ').fill('90');
  await edit.getByRole('checkbox', { name: 'خالد' }).click();
  await expect(edit.getByTestId('share-row')).toHaveCount(3);
  await edit.getByRole('button', { name: 'حفظ' }).click();
  await expect(edit).toBeHidden();
  await expect(row).toContainText(amount('90.000'));
  await expect(row).toHaveCount(1);
  const forAll = await page.evaluate(async () => (await window.__hesba.listExpenses(location.hash.split('/')[2]))[0].forAll);
  expect(forAll).toBe(false);
});

test('a back-dated expense (yesterday) defaults to everyone and is saved "for all"', async ({ page }) => {
  const groupId = await seedGroup(page);
  const sheet = await openAdd(page);
  await sheet.getByLabel('المبلغ').fill('40');
  const d = new Date(Date.now() - 86_400_000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  await sheet.getByLabel(/التاريخ/).fill(`${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`);
  for (const name of ['حسن', 'محمد', 'سارة', 'خالد']) await expect(sheet.getByRole('checkbox', { name })).toBeChecked();
  await expect(sheet.getByTestId('share-row')).toHaveCount(4);
  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();
  const saved = await page.evaluate(async (gid) => {
    const [e] = await window.__hesba.listExpenses(gid);
    return { forAll: e.forAll, n: e.participantIds.length, past: e.occurredAt < Date.now() - 3_600_000 };
  }, groupId);
  expect(saved).toEqual({ forAll: true, n: 4, past: true });
});

test('zero amount and no participants block saving', async ({ page }) => {
  await seedGroup(page);
  const sheet = await openAdd(page);
  const save = sheet.getByRole('button', { name: 'حفظ' });

  await sheet.getByLabel('المبلغ').fill('0');
  await save.click();
  await expect(sheet.getByRole('alert')).toContainText('اكتب مبلغاً صحيحاً');
  await expect(sheet.getByTestId('share-row')).toHaveCount(0);

  await sheet.getByLabel('المبلغ').fill('25');
  await expect(sheet.getByRole('alert')).toHaveCount(0);
  for (const n of ['حسن', 'محمد', 'سارة', 'خالد']) await sheet.getByRole('checkbox', { name: n }).click();
  await save.click();
  await expect(sheet.getByRole('alert')).toContainText('اختر مشاركاً واحداً على الأقل');
  await expect(sheet).toBeVisible();

  await sheet.getByRole('button', { name: 'إغلاق' }).click();
  await expect(page.getByTestId('expense-row')).toHaveCount(0);
  const n = await page.evaluate(async () => (await window.__hesba.listExpenses(location.hash.split('/')[2])).length);
  expect(n).toBe(0);
});

test('delete shows a 5 second undo toast that restores the expense', async ({ page }) => {
  const groupId = await seedGroup(page);
  await page.evaluate(async (gid) => {
    const { repo, listMembers } = window.__hesba;
    const ms = await listMembers(gid);
    await repo.saveExpense({ groupId: gid, payerId: ms[0].id, amountMinor: 8000, description: 'بنزين', category: 'fuel',
      occurredAt: Date.now(), forAll: true, participantIds: ms.map((m) => m.id) });
  }, groupId);
  const row = page.getByTestId('expense-row');
  await expect(row).toHaveCount(1);

  await row.click();
  await page.getByRole('dialog', { name: 'تعديل المصروف' }).getByRole('button', { name: 'حذف المصروف' }).click();
  await expect(row).toHaveCount(0);
  const undo = page.getByRole('button', { name: 'تراجع' });
  await expect(undo).toBeVisible();
  await undo.click();
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('بنزين');

  // Without pressing undo the toast expires after about five seconds and the expense stays deleted.
  await row.click();
  await page.getByRole('dialog', { name: 'تعديل المصروف' }).getByRole('button', { name: 'حذف المصروف' }).click();
  await expect(page.getByRole('button', { name: 'تراجع' })).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(page.getByRole('button', { name: 'تراجع' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'تراجع' })).toBeHidden({ timeout: 4000 });
  await expect(row).toHaveCount(0);
});

test('a member who left is not ticked by default but can still be ticked', async ({ page }) => {
  const groupId = await seedGroup(page);
  await page.evaluate(async (gid) => {
    const { repo, listMembers } = window.__hesba;
    const ms = await listMembers(gid);
    await repo.leaveMember(ms[3].id, Date.now() - 1000);
  }, groupId);

  const sheet = await openAdd(page);
  await sheet.getByLabel('المبلغ').fill('90');
  const khaled = sheet.getByRole('checkbox', { name: /خالد/ });
  await expect(khaled).toBeVisible();
  await expect(khaled).toContainText('غادر');
  await expect(khaled).not.toBeChecked();
  await expect(sheet.getByRole('checkbox', { name: 'حسن' })).toBeChecked();
  await expect(sheet.getByTestId('share-row')).toHaveCount(3);
  // He is not offered as a payer.
  await expect(sheet.getByRole('radio', { name: 'خالد' })).toHaveCount(0);

  // Saving with the defaults is "for all" (the default set); ticking him makes it a custom set.
  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();
  const forAll = await page.evaluate(async (gid) => (await window.__hesba.listExpenses(gid))[0].forAll, groupId);
  expect(forAll).toBe(true);

  const again = await openAdd(page);
  await again.getByLabel('المبلغ').fill('40');
  await again.getByRole('checkbox', { name: /خالد/ }).click();
  await expect(again.getByTestId('share-row')).toHaveCount(4);
  await again.getByRole('button', { name: 'حفظ' }).click();
  await expect(again).toBeHidden();
  const flags = await page.evaluate(async (gid) => (await window.__hesba.listExpenses(gid)).map((e) => e.forAll), groupId);
  expect(flags).toEqual([true, false]);
});

test('Arabic digits with the Arabic decimal mark are accepted, and the keypad types too', async ({ page }) => {
  const groupId = await seedGroup(page);
  const sheet = await openAdd(page);

  await sheet.getByLabel('المبلغ').fill('١٢٫٥');
  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();
  const first = await page.evaluate(async (gid) => (await window.__hesba.listExpenses(gid))[0].amountMinor, groupId);
  expect(first).toBe(12500);

  // Keypad: Western digits in calculator order (7 8 9 on top), even in Arabic. 7 . 2 5 then backspace -> 7.2.
  const pad = await openAdd(page);
  const keys = await pad.locator('button').filter({ hasText: /^[0-9.]$/ }).allTextContents();
  expect(keys).toEqual(['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0']);
  for (const key of ['7', '.', '2', '5']) await pad.getByRole('button', { name: key, exact: true }).click();
  await expect(pad.getByLabel('المبلغ')).toHaveValue('7.25');
  await pad.getByRole('button', { name: 'مسح رقم' }).click();
  await expect(pad.getByLabel('المبلغ')).toHaveValue('7.2');
  await pad.getByRole('button', { name: 'حفظ' }).click();
  await expect(pad).toBeHidden();
  const second = await page.evaluate(async (gid) => (await window.__hesba.listExpenses(gid))[1].amountMinor, groupId);
  expect(second).toBe(7200);
});

test('the top card shows the exact range when shares differ by a remainder', async ({ page }) => {
  await seedGroup(page, ['حسن', 'محمد', 'سارة']);
  const sheet = await openAdd(page);
  await sheet.getByLabel('المبلغ').fill('10');
  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();
  // 10.000 / 3 = 3.334 + 3.333 + 3.333: no rounding, the exact smallest and largest share.
  await expect(page.getByTestId('group-per-person')).toHaveText(/3\.333 د\.ك – 3\.334 د\.ك/);
});

test('deleting a group asks first, then removes it and everything in it', async ({ page }) => {
  const groupId = await seedGroup(page);
  await page.getByRole('button', { name: 'تعديل المجموعة' }).click();
  await page.getByRole('button', { name: 'حذف المجموعة' }).click();
  // Cancel keeps it.
  await page.getByRole('button', { name: 'إلغاء' }).click();
  await page.getByRole('button', { name: 'حذف المجموعة' }).click();
  await page.getByRole('button', { name: 'نعم، احذف المجموعة' }).click();

  await expect(page.getByRole('heading', { name: 'مجموعاتي' })).toBeVisible();
  await expect(page.getByText('رحلة الشاليه')).toHaveCount(0);
  const left = await page.evaluate(async (gid) => ({
    groups: (await window.__hesba.listGroups()).length,
    members: (await window.__hesba.listMembers(gid)).length,
  }), groupId);
  expect(left).toEqual({ groups: 0, members: 0 });
});
