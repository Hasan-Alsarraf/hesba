import { expect, test } from '@playwright/test';

test('report page shows group name and total; Excel export goes through navigator.share', async ({ page }) => {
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
  const id = await page.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'رحلة Dubai', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    const a = await repo.addMember(g.id, { name: 'حسن', phone: '' }, 'now');
    const b = await repo.addMember(g.id, { name: 'Ali علي', phone: '' }, 'now');
    await repo.saveExpense({ groupId: g.id, payerId: a.id, amountMinor: 12500, description: 'غداء', category: 'food', occurredAt: Date.now(), forAll: true, participantIds: [a.id, b.id] });
    return g.id;
  });
  await page.evaluate((gid) => { location.hash = `#/g/${gid}/report`; }, id);

  const report = page.getByTestId('report');
  await expect(report.getByRole('heading', { name: /رحلة Dubai/ })).toBeVisible();
  await expect(page.getByTestId('report-total')).toContainText(/[12][2٢][.٫][5٥]/);

  await page.getByRole('button', { name: 'تصدير Excel' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length)).toBe(1);
  const shared = await page.evaluate(() => (window as unknown as { __shared: { name: string; size: number }[] }).__shared[0]);
  expect(shared.name).toMatch(/^Hesba-رحلة Dubai-\d{4}-\d{2}-\d{2}\.xlsx$/);
  expect(shared.size).toBeGreaterThan(1000);
});

test('without Web Share the Excel export falls back to a download', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined }); });
  await page.goto('./');
  const id = await page.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'تجربة', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    await repo.addMember(g.id, { name: 'حسن', phone: '' }, 'now');
    return g.id;
  });
  await page.evaluate((gid) => { location.hash = `#/g/${gid}/report`; }, id);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير Excel' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^Hesba-تجربة-\d{4}-\d{2}-\d{2}\.xlsx$/);
});
