import { expect, test } from '@playwright/test';

test('backup export then import into a fresh browser context restores the data (and merges, never wipes)', async ({ browser }) => {
  // Device 1: seed data and export through the share sheet.
  const ctx1 = await browser.newContext({ locale: 'ar' });
  const p1 = await ctx1.newPage();
  await p1.addInitScript(() => {
    const w = window as unknown as { __backup: { name: string; text: string }[] };
    w.__backup = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (d: ShareData) => { for (const f of d.files ?? []) w.__backup.push({ name: f.name, text: await f.text() }); },
    });
  });
  await p1.goto('./#/settings');
  await p1.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'رحلة النسخ', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    const a = await repo.addMember(g.id, { name: 'حسن', phone: '' }, 'now');
    await repo.saveExpense({ groupId: g.id, payerId: a.id, amountMinor: 12500, description: 'غداء', category: 'food', occurredAt: Date.now(), forAll: true, participantIds: [a.id] });
  });
  await expect(p1.getByTestId('sync-not-configured')).toBeVisible();
  await p1.getByRole('button', { name: 'تصدير نسخة كاملة' }).click();
  await expect.poll(() => p1.evaluate(() => (window as unknown as { __backup: unknown[] }).__backup.length)).toBe(1);
  const backup = await p1.evaluate(() => (window as unknown as { __backup: { name: string; text: string }[] }).__backup[0]!);
  expect(backup.name).toMatch(/^Hesba-backup-\d{4}-\d{2}-\d{2}\.json$/);
  await ctx1.close();

  // Fresh context = empty IndexedDB (as after Safari wiped the data).
  const ctx2 = await browser.newContext({ locale: 'ar' });
  const p2 = await ctx2.newPage();
  await p2.goto('./#/settings');
  expect(await p2.evaluate(async () => (await window.__hesba.repo.exportSnapshot()).groups.length)).toBe(0);

  // An invalid file is rejected and changes nothing.
  await p2.getByTestId('backup-file').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') });
  await expect(p2.getByText('الملف ليس نسخة صالحة من حسبة')).toBeVisible();
  expect(await p2.evaluate(async () => (await window.__hesba.repo.exportSnapshot()).groups.length)).toBe(0);

  // Import the real backup, then import it again: still one of each (merge, no duplicates).
  for (let i = 0; i < 2; i++) {
    await p2.getByTestId('backup-file').setInputFiles({ name: backup.name, mimeType: 'application/json', buffer: Buffer.from(backup.text) });
    await expect(p2.getByText(/تم دمج النسخة/).first()).toBeVisible();
  }
  const snap = await p2.evaluate(async () => {
    const s = await window.__hesba.repo.exportSnapshot();
    return { groups: s.groups.map((g) => g.name), members: s.members.length, expenses: s.expenses.map((e) => e.amountMinor) };
  });
  expect(snap).toEqual({ groups: ['رحلة النسخ'], members: 1, expenses: [12500] });
  await ctx2.close();
});

test('importing the file of a deleted trip brings it straight back, with Undo', async ({ page }) => {
  await page.goto('./#/settings');
  const file = await page.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'سفر', icon: '✈️', color: '#ff5e7a', currency: 'KWD' });
    const m = await repo.addMember(g.id, { name: 'أحمد' }, 'now');
    await repo.saveExpense({ groupId: g.id, payerId: m.id, amountMinor: 45000, description: 'فندق', category: 'lodging', occurredAt: Date.now(), forAll: true, participantIds: [m.id] });
    await repo.deleteGroup(g.id);
    return JSON.stringify(await repo.exportSnapshot()); // the trip as hesba-deleted.json keeps it
  });
  await expect(page.getByTestId('deleted-trip')).toHaveCount(1);

  await page.getByTestId('backup-file').setInputFiles({ name: 'hesba-deleted.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await expect(page.getByText('تم استرجاع رحلة «سفر» من الملف')).toBeVisible();
  await expect(page.getByTestId('deleted-empty')).toBeVisible();

  // Undo deletes it again.
  await page.getByRole('button', { name: 'تراجع' }).click();
  await expect(page.getByTestId('deleted-trip')).toHaveCount(1);

  await page.getByTestId('backup-file').setInputFiles({ name: 'hesba-deleted.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.goto('./');
  await page.getByRole('link', { name: /سفر/ }).click();
  await expect(page.getByText('فندق')).toBeVisible();
});

test('settings lists the cloud services, each with a step-by-step guide', async ({ page }) => {
  await page.goto('./#/settings');
  for (const name of ['Google Drive', 'Dropbox']) await expect(page.getByRole('button', { name: new RegExp(name) })).toBeVisible();

  await page.getByTestId('cloud-dropbox').click();
  const sheet = page.getByRole('dialog', { name: 'ربط Dropbox' });
  await expect(sheet.getByRole('listitem')).toHaveCount(5 + 4); // 5 steps + 3 notes + "other devices"
  await expect(sheet).toContainText('Allow');
  await expect(sheet).toContainText('Apps/Hesba');
  // Not enabled in this build (no app key): the button is there but disabled, with a note.
  await expect(sheet.getByRole('button', { name: 'ربط Dropbox' })).toBeDisabled();
  await expect(sheet.getByRole('note')).toContainText('لم تُفعّل بعد');
  await sheet.getByRole('button', { name: 'إغلاق' }).click();

  await page.getByTestId('cloud-google').click();
  await expect(page.getByRole('dialog', { name: 'ربط Google Drive' })).toContainText('خيارات متقدمة');
});

test('settings has a contact card: email link with a subject, and copy', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/settings');
  const mail = page.getByTestId('contact-email');
  await expect(mail).toContainText('hsnalsarraf@hotmail.com');
  const href = await mail.getAttribute('href');
  expect(href).toMatch(/^mailto:hsnalsarraf@hotmail\.com\?subject=/);
  expect(decodeURIComponent(href!.split('subject=')[1]!)).toBe('حسبة: سؤال أو ملاحظة');
  await page.getByTestId('contact-copy').click();
  await expect(page.getByText('تم نسخ عنوان البريد')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('hsnalsarraf@hotmail.com');
});
