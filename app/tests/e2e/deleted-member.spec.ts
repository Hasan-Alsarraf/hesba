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
