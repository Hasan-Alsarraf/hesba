import { expect, test } from '@playwright/test';

/**
 * Cross-device case: X was deleted on one device while another recorded an expense with X.
 * After sync this device has a deleted member referenced by a live expense.
 */
test('a deleted member referenced by a synced expense shows with a marker and nothing crashes', async ({ page }) => {
  await page.goto('./');
  const groupId = await page.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'رحلة', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    const p = await repo.addMember(g.id, { name: 'حسن' }, 'now');
    const x = await repo.addMember(g.id, { name: 'سامي' }, 'now');
    await repo.saveExpense({ groupId: g.id, payerId: p.id, participantIds: [p.id, x.id], amountMinor: 10000, description: '', category: 'other', occurredAt: Date.now(), forAll: true });
    const snap = await repo.exportSnapshot();
    const m = snap.members.find((r) => r.id === x.id)!;
    await repo.importSnapshot({ ...snap, members: [{ ...m, deleted: true, rev: m.rev + 1, updatedAt: m.updatedAt + 10 }] });
    return g.id;
  });

  await page.evaluate((id) => { location.hash = `#/g/${id}/balances`; }, groupId);
  await expect(page.getByTestId('balance-row')).toHaveCount(2);
  await expect(page.getByTestId('deleted-marker')).toHaveText('محذوف');

  await page.evaluate((id) => { location.hash = `#/g/${id}/settle`; }, groupId);
  await expect(page.getByTestId('transfer-row')).toContainText('سامي (محذوف)');

  await page.evaluate((id) => { location.hash = `#/g/${id}/members`; }, groupId);
  await expect(page.getByTestId('member-row')).toHaveCount(1);

  await page.evaluate((id) => { location.hash = `#/g/${id}/report`; }, groupId);
  await expect(page.getByTestId('report')).toContainText('سامي (محذوف)');
  await expect(page.getByTestId('route-error')).toHaveCount(0);
});

/** حسن pays 100 for حسن + سامي, سامي pays 20 for both; then سامي is deleted on another device (synced). */
async function seedDeleted(page: import('@playwright/test').Page) {
  await page.goto('./');
  return page.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'رحلة', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    const p = await repo.addMember(g.id, { name: 'حسن' }, 'now');
    const x = await repo.addMember(g.id, { name: 'سامي' }, 'now');
    const base = { groupId: g.id, participantIds: [p.id, x.id], description: '', category: 'other' as const, forAll: true };
    const e1 = await repo.saveExpense({ ...base, payerId: p.id, amountMinor: 10001, occurredAt: Date.now() - 1000 });
    const e2 = await repo.saveExpense({ ...base, payerId: x.id, amountMinor: 2000, description: 'قهوة', occurredAt: Date.now() });
    const snap = await repo.exportSnapshot();
    const m = snap.members.find((r) => r.id === x.id)!;
    await repo.importSnapshot({ ...snap, members: [{ ...m, deleted: true, rev: m.rev + 1, updatedAt: m.updatedAt + 10 }] });
    return { groupId: g.id, p: p.id, x: x.id, e1: e1.id, e2: e2.id };
  });
}

test('record-transfer dialog shows a deleted party that is suggested, and records exactly the shown parties', async ({ page }) => {
  const s = await seedDeleted(page);
  await page.evaluate((id) => { location.hash = `#/g/${id}/settle`; }, s.groupId);
  await page.getByRole('button', { name: 'تسجيل تحويل' }).click();
  const dlg = page.getByRole('dialog', { name: 'تسجيل تحويل' });
  const from = dlg.getByLabel('من');
  const to = dlg.getByLabel('إلى');
  await expect(from.locator('option:checked')).toHaveText('سامي (محذوف)');
  await expect(to.locator('option:checked')).toHaveText('حسن');
  await expect(from).toHaveValue(s.x);
  await expect(to).toHaveValue(s.p);

  await dlg.getByLabel('المبلغ').fill('4');
  await dlg.getByRole('button', { name: 'حفظ' }).click();
  await expect(dlg).toBeHidden();
  const saved = await page.evaluate(async (gid) => (await window.__hesba.listSettlements(gid)).map((r) => [r.fromId, r.toId, r.amountMinor]), s.groupId);
  expect(saved).toEqual([[s.x, s.p, 4000]]);
});

test('editing only the description of an expense with a deleted participant keeps participants and shares', async ({ page }) => {
  const s = await seedDeleted(page);
  const before = await page.evaluate(async (gid) => await window.__hesba.listExpenses(gid), s.groupId);
  await page.evaluate((id) => { location.hash = `#/g/${id}/expenses`; }, s.groupId);
  const rows = page.getByTestId('expense-row');
  await expect(rows).toHaveCount(2);
  // The deleted payer is named (with the marker) in the list.
  await expect(rows.filter({ hasText: 'قهوة' })).toContainText('سامي (محذوف)');

  await rows.filter({ hasNotText: 'قهوة' }).click();
  const sheet = page.getByRole('dialog', { name: 'تعديل المصروف' });
  await expect(sheet.getByTestId('share-row')).toHaveCount(2);
  await expect(sheet.getByRole('checkbox', { name: /سامي \(محذوف\)/ })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByLabel('الوصف').fill('عشاء');
  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();
  await expect(rows.filter({ hasText: 'عشاء' })).toHaveCount(1);

  const after = await page.evaluate(async (gid) => await window.__hesba.listExpenses(gid), s.groupId);
  const was = before.find((e) => e.id === s.e1)!;
  const now = after.find((e) => e.id === s.e1)!;
  expect(now.description).toBe('عشاء');
  expect(now.participantIds).toEqual(was.participantIds);
  expect(now.payerId).toBe(s.p);
  expect([now.amountMinor, now.seq]).toEqual([was.amountMinor, was.seq]);

  // The deleted payer of the other expense stays selected (and labeled) when it is opened.
  await rows.filter({ hasText: 'قهوة' }).click();
  await expect(sheet.getByRole('radio', { name: 'سامي (محذوف)' })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: 'حفظ' }).click();
  await expect(sheet).toBeHidden();
  const coffee = (await page.evaluate(async (gid) => await window.__hesba.listExpenses(gid), s.groupId)).find((e) => e.id === s.e2)!;
  expect([coffee.payerId, coffee.participantIds]).toEqual([s.x, [s.p, s.x]]);

  // A new expense never offers the deleted member.
  await page.getByRole('button', { name: 'إضافة مصروف' }).click();
  const add = page.getByRole('dialog', { name: 'إضافة مصروف' });
  await expect(add.getByRole('checkbox')).toHaveCount(1);
  await expect(add.getByRole('radio', { name: /سامي/ })).toHaveCount(0);
});
