import { expect, test, type Page } from '@playwright/test';

async function addMember(page: Page, name: string, phone?: string) {
  await page.getByRole('button', { name: 'إضافة فرد' }).click();
  const dialog = page.getByRole('dialog', { name: 'إضافة فرد' });
  await dialog.getByLabel('الاسم').fill(name);
  if (phone) await dialog.getByLabel('رقم الهاتف').fill(phone);
  await dialog.getByRole('button', { name: 'إضافة', exact: true }).click();
}

test('groups and members flow', async ({ page }) => {
  await page.goto('./');

  // Create the group.
  await page.getByRole('button', { name: 'مجموعة جديدة' }).first().click();
  const form = page.getByRole('dialog', { name: 'مجموعة جديدة' });
  await form.getByLabel('اسم المجموعة').fill('رحلة الشاليه');
  await expect(form.getByLabel('العملة')).toHaveValue('KWD');
  await form.getByRole('button', { name: 'إنشاء' }).click();
  await expect(page.getByRole('heading', { name: 'رحلة الشاليه' })).toBeVisible();

  // Four members.
  await page.getByRole('link', { name: 'الأفراد' }).click();
  await expect(page.getByRole('heading', { name: 'الأفراد' })).toBeVisible();
  for (const [n, name] of ['أحمد', 'سارة', 'خالد', 'نورة'].entries()) {
    await addMember(page, name, n === 0 ? '55551234' : undefined);
  }
  const rows = page.getByTestId('member-row');
  await expect(rows).toHaveCount(4);
  await expect(rows.first()).toContainText('+96555551234');

  // Seed an expense (the expense UI arrives in a later task).
  await page.evaluate(async () => {
    const { repo, listMembers } = window.__hesba;
    const groupId = location.hash.split('/')[2];
    const ms = await listMembers(groupId);
    await repo.saveExpense({
      groupId, payerId: ms[0].id, amountMinor: 40000, description: 'غداء', category: 'food',
      occurredAt: Date.now(), forAll: true, participantIds: ms.map((m) => m.id),
    });
  });

  // A fifth member now asks "from now / from start" and shows how many expenses are affected.
  await addMember(page, 'ماجد');
  const join = page.getByRole('dialog', { name: /ماجد/ });
  await expect(join).toContainText('عدد المصاريف المتأثرة: 1');
  await join.getByRole('button', { name: 'من البداية' }).click();
  await expect(rows).toHaveCount(5);

  // Leaving keeps the member, with a badge and a rejoin button.
  const khaled = rows.filter({ hasText: 'خالد' });
  await khaled.getByRole('button', { name: 'مغادرة' }).click();
  await expect(khaled.getByText('غادر', { exact: true })).toBeVisible();
  await expect(khaled.getByRole('button', { name: 'إعادة' })).toBeVisible();
  await khaled.getByRole('button', { name: 'إعادة' }).click();
  await expect(khaled.getByText('غادر', { exact: true })).toHaveCount(0);

  // Deleting a member that has an expense is refused and Leave is suggested.
  await rows.filter({ hasText: 'سارة' }).getByRole('button', { name: 'حذف' }).click();
  const del = page.getByRole('dialog', { name: /سارة/ });
  await del.getByRole('button', { name: 'حذف نهائي' }).click();
  await expect(del).toContainText('الأفضل أن يغادر');
  await del.getByRole('button', { name: 'مغادرة بدلاً من الحذف' }).click();
  await expect(rows.filter({ hasText: 'سارة' }).getByText('غادر', { exact: true })).toBeVisible();

  // The group shows on the home page.
  await page.getByRole('link', { name: 'الرئيسية' }).click();
  await expect(page.getByText('رحلة الشاليه')).toBeVisible();
});

test('currency locks after the first expense and a group can be archived', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'مجموعة جديدة' }).first().click();
  await page.getByRole('dialog').getByLabel('اسم المجموعة').fill('ديوانية');
  await page.getByRole('dialog').getByRole('button', { name: 'إنشاء' }).click();
  await expect(page.getByRole('heading', { name: 'ديوانية' })).toBeVisible();

  await page.getByRole('button', { name: 'تعديل المجموعة' }).click();
  await expect(page.getByLabel('العملة')).toBeEnabled();
  await page.getByRole('button', { name: 'إغلاق' }).click();

  await page.getByRole('link', { name: 'الأفراد' }).click();
  await addMember(page, 'علي');
  await expect(page.getByTestId('member-row')).toHaveCount(1);
  await page.evaluate(async () => {
    const { repo, listMembers } = window.__hesba;
    const groupId = location.hash.split('/')[2];
    const [m] = await listMembers(groupId);
    await repo.saveExpense({
      groupId, payerId: m.id, amountMinor: 5000, description: 'قهوة', category: 'food',
      occurredAt: Date.now(), forAll: true, participantIds: [m.id],
    });
  });

  await page.getByRole('button', { name: 'رجوع' }).click();
  await page.getByRole('button', { name: 'تعديل المجموعة' }).click();
  await expect(page.getByLabel('العملة')).toBeDisabled();
  await expect(page.getByRole('dialog')).toContainText('العملة مقفلة');
  await page.getByRole('button', { name: 'أرشفة المجموعة' }).click();

  await page.getByRole('link', { name: 'الرئيسية' }).click();
  await expect(page.getByRole('region', { name: 'المؤرشفة' })).toContainText('ديوانية');
});

test('swipe a group card right (Arabic) to reveal delete, confirm, and it is gone', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const { repo } = window.__hesba;
    await repo.createGroup({ name: 'سفر', icon: '✈️', color: '#ff5e7a', currency: 'KWD' });
    await repo.createGroup({ name: 'ديوانية', icon: '☕', color: '#ff5e7a', currency: 'KWD' });
  });
  await expect(page.getByTestId('swipe-hint')).toContainText('اسحبها إلى اليمين');

  // Fresh render with both groups, so no card is still sliding into place when measured.
  await page.reload();
  await expect(page.getByRole('link', { name: /سفر|ديوانية/ })).toHaveCount(2);
  await page.waitForTimeout(600); // entrance animation
  const card = page.getByRole('link', { name: /سفر/ });
  const box = (await card.boundingBox())!;
  const y = box.y + box.height / 2;
  // A short swipe opens the row; the tap that follows does not navigate.
  await page.mouse.move(box.x + 40, y);
  await page.mouse.down();
  for (let dx = 10; dx <= 120; dx += 10) await page.mouse.move(box.x + 40 + dx, y);
  await page.mouse.up();
  const del = page.getByRole('button', { name: 'حذف', exact: true });
  await expect(del).toBeVisible();
  await expect(page).not.toHaveURL(/#\/g\//);

  await del.click();
  const dialog = page.getByRole('dialog', { name: 'حذف المجموعة' });
  await expect(dialog).toContainText('الرحلات المحذوفة');
  await expect(dialog).toContainText('«سفر»');
  await dialog.getByRole('button', { name: 'نعم، احذف المجموعة' }).click();
  await expect(page.getByRole('link', { name: /سفر/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /ديوانية/ })).toBeVisible();

  // A plain tap still opens a group.
  await page.getByRole('link', { name: /ديوانية/ }).click();
  await expect(page.getByRole('heading', { name: 'ديوانية' })).toBeVisible();
});

test('a deleted trip comes back from Settings, members and expenses included', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const { repo } = window.__hesba;
    const g = await repo.createGroup({ name: 'سفر', icon: '✈️', color: '#ff5e7a', currency: 'KWD' });
    const m = await repo.addMember(g.id, { name: 'أحمد' }, 'now');
    await repo.saveExpense({ groupId: g.id, payerId: m.id, amountMinor: 45000, description: 'فندق', category: 'lodging', occurredAt: Date.now(), forAll: true, participantIds: [m.id] });
    await repo.deleteGroup(g.id);
  });
  await page.goto('./#/settings');
  const row = page.getByTestId('deleted-trip');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('سفر');
  await row.getByRole('button', { name: 'استرجاع' }).click();
  await expect(page.getByText('تم استرجاع رحلة «سفر»')).toBeVisible();
  await expect(page.getByTestId('deleted-empty')).toBeVisible();

  await page.goto('./');
  await page.getByRole('link', { name: /سفر/ }).click();
  await expect(page.getByRole('heading', { name: 'سفر' })).toBeVisible();
  await expect(page.getByText('فندق')).toBeVisible();
});

test('the contacts button fills the number (and an empty name) from the picked contact', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'contacts', {
      value: { select: async () => [{ name: ['محمد الصراف'], tel: ['‪+965 6660 4341‬'] }] },
    });
  });
  await page.goto('./');
  const gid = await page.evaluate(async () => {
    const g = await window.__hesba.repo.createGroup({ name: 'سفر', icon: '✈️', color: '#ff5e7a', currency: 'KWD' });
    location.hash = `#/g/${g.id}/members`;
    return g.id;
  });
  await page.getByRole('button', { name: 'إضافة فرد' }).click();
  const dialog = page.getByRole('dialog', { name: 'إضافة فرد' });
  await dialog.getByRole('button', { name: 'اختيار من جهات الاتصال' }).click();
  await expect(dialog.getByLabel('الاسم')).toHaveValue('محمد الصراف');
  await dialog.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(page.getByTestId('member-row')).toContainText('+96566604341');
  const [m] = await page.evaluate(async (id) => await window.__hesba.listMembers(id), gid);
  expect(m.phone).toBe('+96566604341');
});

test('the + button stays in the screen corner while pages animate (no jump on return)', async ({ page }) => {
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { name: 'الإعدادات' })).toBeVisible();
  // Go home and sample the button position on every frame of the page transition.
  const bottoms = await page.evaluate(async () => {
    location.hash = '#/';
    const seen: number[] = [];
    const t0 = performance.now();
    while (performance.now() - t0 < 900) {
      await new Promise(requestAnimationFrame);
      const b = document.querySelector('button[aria-label="مجموعة جديدة"]');
      if (b) seen.push(Math.round(innerHeight - b.getBoundingClientRect().bottom));
    }
    return seen;
  });
  expect(bottoms.length).toBeGreaterThan(5);
  // Only the scale-in animation moves the edge (~14px); the old bug jumped ~100px.
  expect(Math.max(...bottoms) - Math.min(...bottoms)).toBeLessThan(20);
  expect(Math.max(...bottoms)).toBeLessThan(60);
});
