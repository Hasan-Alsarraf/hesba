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
