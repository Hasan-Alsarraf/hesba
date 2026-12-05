import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    __hesba: {
      repo: typeof import('../../src/data/repo').repo;
      listMembers: typeof import('../../src/data/repo').listMembers;
    };
  }
}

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
