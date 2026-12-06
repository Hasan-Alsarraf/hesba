import { expect, test, type Page } from '@playwright/test';

const IN = '٠١٢٣٤٥٦٧٨٩';
/** Matches an amount whatever digit set / decimal mark the browser's Arabic locale picks. */
function amount(text: string): RegExp {
  const src = [...text].map((c) => (/\d/.test(c) ? `[${c}${IN[Number(c)]}]` : '[.٫]')).join('');
  return new RegExp(src);
}

/** The sample trip: حسن +67.375, أحمد −4.125, علي −37.625, محمد −25.625. Opens the given tab. */
async function seedTrip(page: Page, tab: 'balances' | 'settle' = 'settle') {
  await page.addInitScript(() => {
    (window as unknown as { __opened: string[] }).__opened = [];
    window.open = (url?: string | URL) => { (window as unknown as { __opened: string[] }).__opened.push(String(url)); return null; };
  });
  await page.goto('./');
  const groupId = await page.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'رحلة الشاليه', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    const ms: Awaited<ReturnType<typeof repo.addMember>>[] = [];
    for (const [name, phone] of [['حسن', '55551234'], ['أحمد', ''], ['علي', ''], ['محمد', '']]) {
      ms.push(await repo.addMember(g.id, { name, phone }, 'now'));
    }
    const all = ms.map((m) => m.id);
    const add = (payer: number, amountMinor: number, ids: string[]) => repo.saveExpense({
      groupId: g.id, payerId: ms[payer].id, amountMinor, description: '', category: 'other', occurredAt: Date.now(),
      forAll: ids.length === 4, participantIds: ids,
    });
    await add(0, 120000, all);
    await add(1, 48500, all);
    await add(2, 15000, [all[0], all[1], all[2]]);
    await add(3, 22000, all);
    return g.id;
  });
  await page.evaluate(([id, t]) => { location.hash = `#/g/${id}/${t}`; }, [groupId, tab]);
  await expect(page.getByRole('heading', { name: 'رحلة الشاليه' })).toBeVisible();
  return groupId;
}

test('settle tab shows the 3 suggested transfers; "تم التحويل" records one and the row disappears', async ({ page }) => {
  const groupId = await seedTrip(page);
  const rows = page.getByTestId('transfer-row');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('علي');
  await expect(rows.nth(0)).toContainText(amount('37.625'));
  await expect(rows.nth(1)).toContainText(amount('25.625'));
  await expect(rows.nth(2)).toContainText(amount('4.125'));

  await rows.nth(0).getByRole('button', { name: 'تم التحويل' }).click();
  await expect(rows).toHaveCount(2);
  const done = page.getByTestId('settlement-row');
  await expect(done).toHaveCount(1);
  await expect(done).toContainText(amount('37.625'));
  const saved = await page.evaluate(async (gid) => (await window.__hesba.listSettlements(gid)).map((s) => s.amountMinor), groupId);
  expect(saved).toEqual([37625]);

  // Deleting it brings the suggestion back; Undo restores the settlement.
  await done.getByRole('button', { name: 'حذف' }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole('button', { name: 'تراجع' }).click();
  await expect(rows).toHaveCount(2);
  await expect(done).toHaveCount(1);
});

test('a transfer larger than what is owed warns first and needs a second confirm', async ({ page }) => {
  const groupId = await seedTrip(page);
  await page.getByRole('button', { name: 'تسجيل تحويل' }).click();
  const dlg = page.getByRole('dialog', { name: 'تسجيل تحويل' });
  await dlg.getByLabel('من').selectOption({ label: 'علي' });
  await dlg.getByLabel('إلى').selectOption({ label: 'حسن' });
  await dlg.getByLabel('المبلغ').fill('50');
  await dlg.getByRole('button', { name: 'حفظ' }).click();
  await expect(dlg.getByTestId('excess-warning')).toBeVisible();
  expect(await page.evaluate(async (gid) => (await window.__hesba.listSettlements(gid)).length, groupId)).toBe(0);

  await dlg.getByRole('button', { name: 'حفظ' }).click();
  await expect(dlg).toBeHidden();
  const saved = await page.evaluate(async (gid) => (await window.__hesba.listSettlements(gid)).map((s) => s.amountMinor), groupId);
  expect(saved).toEqual([50000]);
});

test('a partial transfer within what is owed saves without a warning', async ({ page }) => {
  const groupId = await seedTrip(page);
  await page.getByRole('button', { name: 'تسجيل تحويل' }).click();
  const dlg = page.getByRole('dialog', { name: 'تسجيل تحويل' });
  await dlg.getByLabel('من').selectOption({ label: 'علي' });
  await dlg.getByLabel('إلى').selectOption({ label: 'حسن' });
  await dlg.getByLabel('المبلغ').fill('10');
  await dlg.getByRole('button', { name: 'حفظ' }).click();
  await expect(dlg).toBeHidden();
  const saved = await page.evaluate(async (gid) => (await window.__hesba.listSettlements(gid)).map((s) => s.amountMinor), groupId);
  expect(saved).toEqual([10000]);
  await expect(page.getByTestId('transfer-row').first()).toContainText(amount('27.625'));
});

test('double-tapping "تم التحويل" records the settlement once', async ({ page }) => {
  const groupId = await seedTrip(page);
  await page.getByTestId('transfer-row').nth(0).getByRole('button', { name: 'تم التحويل' }).dblclick();
  await expect(page.getByTestId('settlement-row')).toHaveCount(1);
  await page.waitForTimeout(300);
  const saved = await page.evaluate(async (gid) => (await window.__hesba.listSettlements(gid)).map((s) => s.amountMinor), groupId);
  expect(saved).toEqual([37625]);
});

test('double-tapping save in the record dialog records the transfer once', async ({ page }) => {
  const groupId = await seedTrip(page);
  await page.getByRole('button', { name: 'تسجيل تحويل' }).click();
  const dlg = page.getByRole('dialog', { name: 'تسجيل تحويل' });
  await dlg.getByLabel('من').selectOption({ label: 'علي' });
  await dlg.getByLabel('إلى').selectOption({ label: 'حسن' });
  await dlg.getByLabel('المبلغ').fill('10');
  await dlg.getByRole('button', { name: 'حفظ' }).dblclick();
  await expect(dlg).toBeHidden();
  await page.waitForTimeout(300);
  const saved = await page.evaluate(async (gid) => (await window.__hesba.listSettlements(gid)).map((s) => s.amountMinor), groupId);
  expect(saved).toEqual([10000]);
});

test('the record dialog echoes the parsed amount under the input', async ({ page }) => {
  await seedTrip(page);
  await page.getByRole('button', { name: 'تسجيل تحويل' }).click();
  const dlg = page.getByRole('dialog', { name: 'تسجيل تحويل' });
  await dlg.getByLabel('المبلغ').fill('1,250');
  await expect(dlg.getByTestId('amount-echo')).toContainText(amount('1.250'));
  await dlg.getByLabel('المبلغ').fill('');
  await expect(dlg.getByTestId('amount-echo')).toHaveCount(0);
});

test('everyone settled shows the friendly empty state', async ({ page }) => {
  await seedTrip(page);
  const rows = page.getByTestId('transfer-row');
  for (let i = 0; i < 3; i++) await rows.first().getByRole('button', { name: 'تم التحويل' }).click();
  await expect(page.getByTestId('all-settled')).toBeVisible();
  await expect(page.getByTestId('settlement-row')).toHaveCount(3);
});

test('balances tab: nets, bars and WhatsApp links', async ({ page }) => {
  await seedTrip(page, 'balances');
  const rows = page.getByTestId('balance-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(0).getByTestId('balance-net')).toContainText(amount('67.375'));
  await expect(rows.nth(2).getByTestId('balance-net')).toContainText(amount('37.625'));

  // Bars: the biggest |net| fills the track, the rest are proportional (after the 0.8s animation).
  const widths = async () => page.getByTestId('balance-bar').evaluateAll((els) => els.map((e) => (e as HTMLElement).getBoundingClientRect().width / ((e as HTMLElement).parentElement!.getBoundingClientRect().width)));
  await expect.poll(async () => Math.round((await widths())[0] * 100)).toBe(100);
  await expect.poll(async () => Math.round((await widths())[2] * 100)).toBe(56);

  await rows.nth(0).getByRole('button', { name: /واتساب/ }).click();
  await rows.nth(1).getByRole('button', { name: /واتساب/ }).click();
  await page.getByRole('button', { name: 'مشاركة الملخص' }).click();
  const opened = await page.evaluate(() => (window as unknown as { __opened: string[] }).__opened);
  expect(opened).toHaveLength(3);
  expect(opened[0].startsWith('https://wa.me/96555551234?text=')).toBe(true);
  expect(decodeURIComponent(opened[0])).toContain('رحلة الشاليه');
  expect(opened[1].startsWith('https://wa.me/?text=')).toBe(true);
  expect(opened[2].startsWith('https://wa.me/?text=')).toBe(true);
});
