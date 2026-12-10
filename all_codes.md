# Hesba: all code

## .github/workflows/deploy.yml

```yaml
# Builds the app and publishes app/dist to GitHub Pages on every push to main.
# CI runs the unit tests only (Vitest). The Playwright e2e suite is heavier and
# runs locally inside Build-Installer.bat before anything is pushed.
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: false

jobs:
  build:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: app
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: app/package-lock.json
      - run: npm ci
      - run: npm test
      - run: npm run build
        env:
          VITE_GOOGLE_CLIENT_ID: ${{ vars.VITE_GOOGLE_CLIENT_ID }}
          VITE_DROPBOX_CLIENT_ID: ${{ vars.VITE_DROPBOX_CLIENT_ID }}
      - uses: actions/configure-pages@v6
      - uses: actions/upload-pages-artifact@v5
        with:
          path: app/dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v5

```

## Apply-Folder-Icon.bat

```bat
@echo off
rem One-time: applies the folder icon (double-click once)
cd /d "%~dp0.."
attrib +r "Hesba"
attrib +s +h "Hesba\desktop.ini"
ie4uinit.exe -show >nul 2>&1
echo Done. The icon will appear on the folder shortly.
pause

```

## Build-Installer.bat

```bat
@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"
title Hesba - Build and Publish

echo ============================================
echo   حسبة: اختبار ثم بناء ثم نشر
echo ============================================
echo.

rem ---- 1. الأدوات المطلوبة ----
for %%T in (node npm git) do (
  where %%T >nul 2>&1
  if errorlevel 1 (
    echo [خطأ] الأداة %%T غير مثبتة أو غير موجودة في PATH.
    echo       ثبّتها ثم أعد تشغيل هذا الملف.
    goto :fail
  )
)

set "PY="
python --version >nul 2>&1
if not errorlevel 1 set "PY=python"
if not defined PY (
  py --version >nul 2>&1
  if not errorlevel 1 set "PY=py"
)
if not defined PY (
  echo [خطأ] Python غير مثبت أو غير موجود في PATH.
  goto :fail
)

rem ---- 2. مستودع GitHub ----
git remote get-url origin >nul 2>&1
if errorlevel 1 (
  echo [توقف] لا يوجد مستودع GitHub مربوط بهذا المجلد بعد.
  echo.
  echo   1. أنشئ مستودعاً عاماً باسم hesba في github.com
  echo   2. نفّذ في هذا المجلد:
  echo        git remote add origin https://github.com/اسم-حسابك/hesba.git
  echo   3. فعّل Settings ثم Pages ثم Source: GitHub Actions
  echo.
  echo   الخطوات الكاملة في الملف: docs\cloud-setup.md
  goto :fail
)

for /f "delims=" %%B in ('git rev-parse --abbrev-ref HEAD') do set "BRANCH=%%B"
if /i not "%BRANCH%"=="main" (
  echo [توقف] أنت الآن على الفرع %BRANCH% وليس main.
  echo       النشر يتم من main فقط. ادمج عملك في main يدوياً ثم أعد التشغيل.
  goto :fail
)

rem ---- 3. التثبيت والاختبارات ----
pushd app
echo.
echo [1/6] تثبيت الحزم ^(npm ci^)...
call npm ci
if errorlevel 1 ( popd & echo [فشل] تعذّر تثبيت الحزم. تحقق من الاتصال بالإنترنت. & goto :fail )

echo.
echo [2/6] الاختبارات السريعة ^(npm test^)...
call npm test
if errorlevel 1 ( popd & echo [فشل] فشلت اختبارات الحساب. لن يتم النشر. & goto :fail )

echo.
echo [3/6] الاختبارات الشاملة للواجهة ^(Playwright^)...
call npx playwright install chromium
if errorlevel 1 ( popd & echo [فشل] تعذّر تثبيت متصفح الاختبار. & goto :fail )
call npx playwright test
if errorlevel 1 ( popd & echo [فشل] فشلت اختبارات الواجهة. لن يتم النشر. & goto :fail )

echo.
echo [4/6] بناء البرنامج ^(npm run build^)...
call npm run build
if errorlevel 1 ( popd & echo [فشل] فشل البناء. لن يتم النشر. & goto :fail )
popd

rem ---- 4. تصدير الأكواد ----
echo.
echo [5/6] تصدير الأكواد ^(all_codes^)...
%PY% export_all_codes.py
if errorlevel 1 ( echo [فشل] فشل تصدير الأكواد. & goto :fail )

rem ---- 5. النشر ----
echo.
echo [6/6] النشر إلى GitHub...
set "TODAY="
for /f "delims=" %%D in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set "TODAY=%%D"
git add -A
if errorlevel 1 ( echo [فشل] فشل git add. & goto :fail )
git diff --cached --quiet
if errorlevel 1 (
  git commit -m "chore: نشر إصدار %TODAY%"
  if errorlevel 1 ( echo [فشل] فشل git commit. & goto :fail )
) else (
  echo لا توجد تغييرات جديدة للحفظ.
)
git push origin main
if errorlevel 1 (
  echo [فشل] فشل الرفع إلى GitHub. تحقق من تسجيل الدخول والاتصال.
  goto :fail
)

rem ---- 6. فتح الموقع ----
rem لا يُنشأ اختصار على سطح المكتب: ثبّت حسبة من المتصفح بزر «ثبّت التطبيق» ليكون برنامجاً مستقلاً.
set "SITE="
for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "$u=(git remote get-url origin).Trim(); if($u -match '[:/]([^/:]+)/([^/]+?)(\.git)?$'){ 'https://'+$matches[1].ToLower()+'.github.io/'+$matches[2]+'/' }"`) do set "SITE=%%U"
if "%SITE%"=="" (
  echo [تنبيه] تعذّر استخراج رابط الموقع من عنوان المستودع. افتح الرابط يدوياً من تبويب Pages في GitHub.
  goto :done
)

echo.
echo تم الرفع. النشر على GitHub Pages يستغرق دقيقة أو دقيقتين.
echo الرابط: %SITE%
echo الأجهزة التي ثبّتت حسبة ستظهر لها رسالة «إصدار جديد من حسبة جاهز».
start "" "%SITE%"

:done
echo.
echo اكتمل بنجاح.
pause
exit /b 0

:fail
echo.
echo توقفت العملية. راجع الرسالة أعلاه.
pause
exit /b 1

```

## README.md

````markdown
# حسبة (Hesba)

برنامج لتقسيم المصاريف المشتركة بالتساوي بين أفراد رحلة أو مجموعة، بالعربية أولاً. يعمل بلا إنترنت، ويُثبَّت على الآيفون والأندرويد والكمبيوتر من المتصفح مباشرة، ويُزامن مع Google Drive أو Dropbox في حساب المستخدم نفسه.

- **الرابط:** https://hasan-alsarraf.github.io/hesba/
- **الإصدار الحالي:** يظهر في أسفل صفحة الإعدادات (مثل «V 1.0 · صدر في يوم الثلاثاء 2026/12/08»). الرقم يُرفع من `app/package.json`.
- **التواصل:** hsnalsarraf@hotmail.com

## محتويات المجلد

| المسار | ما فيه |
|---|---|
| `app/` | البرنامج نفسه (React وTypeScript وVite). الكود في `app/src` والاختبارات في `app/tests`. |
| `app/src/guide/` | دليل المستخدم بالعربية والإنجليزية (يظهر داخل البرنامج). |
| `app/public/` | الأيقونات وصفحة سياسة الخصوصية. |
| `design/` | الصورة الأصلية للأيقونة، وأيقونات صفحة تطبيق Dropbox. |
| `scripts/make_icons.py` | يولّد كل الأيقونات من الصورة الأصلية: `python scripts/make_icons.py` |
| `docs/specs.md` | مواصفات البرنامج والقرارات. |
| `docs/cloud-setup.md` | إعداد Google Drive وDropbox (لصاحب البرنامج، مرة واحدة). |
| `Build-Installer.bat` | الفحص والبناء والنشر بنقرة واحدة. |
| `export_all_codes.py` | يجمع كل الأكواد في `all_codes.txt` و`all_codes.md`. |
| `.github/workflows/deploy.yml` | النشر التلقائي على GitHub Pages عند كل رفع إلى `main`. |

المجلدات `app/node_modules` و`app/dist` و`app/test-results` تُنشأ تلقائياً وليست جزءاً من النسخة الاحتياطية. يعيدها الأمر `npm ci` ثم `npm run build`.

## النشر بنقرة واحدة

شغّل `Build-Installer.bat` (نقرتان على الملف). ينفّذ بالترتيب، ويتوقف برسالة عربية عند أي فشل:

تثبيت الحزم ← اختبارات الحساب ← اختبارات الواجهة ← البناء ← تصدير الأكواد ← الحفظ والرفع إلى `main` ← فتح الموقع.

بعد الرفع ينشر GitHub البرنامج خلال دقيقة أو دقيقتين، وتظهر لكل من ثبّته رسالة «إصدار جديد من حسبة جاهز» مع زر «تحديث الآن».

## التشغيل للتطوير

```
cd app
npm ci            # تثبيت الحزم
npm run dev       # خادم التطوير: http://localhost:5173/hesba/
npm test          # اختبارات الحساب والبيانات
npm run e2e       # اختبارات الواجهة (أول مرة: npx playwright install chromium)
npm run build     # بناء نسخة النشر في app/dist
```

لتجربة المزامنة على جهازك انسخ `app/.env.example` باسم `app/.env` وضع المعرّفين.

## التثبيت عند المستخدم

- **الآيفون:** افتح الرابط في Safari ← المشاركة ← **إضافة إلى الشاشة الرئيسية**.
- **أندرويد:** افتح الرابط في Chrome ← **ثبّت التطبيق**.
- **الكمبيوتر:** افتح الرابط في Edge أو Chrome ← **ثبّت التطبيق** ← تثبيت.

## إعداد مستودع جديد (مرة واحدة فقط)

1. أنشئ مستودعاً عاماً باسم `hesba` في GitHub، واربطه: `git remote add origin https://github.com/<اسم-الحساب>/hesba.git`
2. في المستودع: **Settings ← Pages ← Source: GitHub Actions**.
3. في المستودع: **Settings ← Secrets and variables ← Actions ← Variables** أضف `VITE_GOOGLE_CLIENT_ID` و`VITE_DROPBOX_CLIENT_ID` (الخطوات في `docs/cloud-setup.md`).

## فحوصات يدوية قبل إصدار كبير

لا تغطيها الاختبارات الآلية:

- [ ] التثبيت على الآيفون وفتحه من الأيقونة، وظهور رسالة التحديث بعد نشر جديد.
- [ ] وضع الطيران: إدخال مصروف بلا إنترنت، ثم وصوله لجهاز آخر بعد عودة الاتصال.
- [ ] ربط Google Drive وDropbox من البرنامج المثبّت على الآيفون، وظهور ملف لكل رحلة في مجلد Hesba.
- [ ] حذف رحلة ثم استرجاعها من «الرحلات المحذوفة».
- [ ] واتساب: فتح الرسالة من الأرصدة والتسوية على الآيفون.
- [ ] تصدير Excel وفتحه: الأسماء العربية متصلة والاتجاه من اليمين.
- [ ] تقرير PDF: المشاركة ← «حفظ كـ PDF» وقراءة العربية.
- [ ] القفل بالرقم السري بعد إغلاق البرنامج وإعادة فتحه.

````

## app/.oxlintrc.json

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}

```

## app/package.json

```json
{
  "name": "app",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "lint": "oxlint",
    "preview": "vite preview",
    "test": "vitest run",
    "e2e": "playwright test"
  },
  "dependencies": {
    "@fontsource/ibm-plex-sans-arabic": "^5.3.0",
    "@tailwindcss/vite": "^4.3.5",
    "dexie": "^4.4.7",
    "exceljs": "^4.4.0",
    "i18next": "^27.2.11",
    "motion": "^15.0.1",
    "qrcode-generator": "2.0.4",
    "react": "^19.3.1",
    "react-dom": "^19.3.1",
    "react-i18next": "^18.0.3",
    "react-router": "^8.5.3",
    "tailwindcss": "^4.3.5",
    "vite-plugin-pwa": "^2.0.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.65.2",
    "@types/node": "^26.6.6",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^6.3.0",
    "fake-indexeddb": "^6.2.9",
    "fast-check": "^4.11.0",
    "jsdom": "^31.0.1",
    "oxlint": "^1.94.0",
    "typescript": "~7.0.2",
    "vite": "^8.4.0",
    "vitest": "^5.1.2"
  }
}

```

## app/playwright.config.ts

```ts
import { defineConfig, devices } from '@playwright/test';

const PORT = 5199;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'line',
  use: {
    baseURL: `http://localhost:${PORT}/hesba/`,
    locale: 'ar',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Pixel 7'], locale: 'ar' } }],
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/hesba/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});

```

## app/src/core/balances.ts

```ts
import type { Expense, Id, Member, Settlement } from './types';
import { splitExpense } from './split';

export interface MemberBalance { memberId: Id; paid: number; share: number; sent: number; received: number; net: number }

/**
 * Balances derived from expenses and settlements (never stored).
 * net = paid - share + sent - received  (positive = is owed, negative = owes).
 * Members are ordered by joinOrder; members who left keep their balances.
 * Deleted expenses/settlements are ignored. Pass deleted members too: they take part in the
 * split order so their records stay valid, and a deleted member who still has activity
 * (e.g. an expense recorded offline on another device) is returned so nets still sum to 0.
 */
export function computeBalances(members: Member[], expenses: Expense[], settlements: Settlement[]): MemberBalance[] {
  const sorted = [...members].sort((a, b) => a.joinOrder - b.joinOrder);
  const memberOrder = sorted.map((m) => m.id);
  const acc = new Map<Id, MemberBalance>();
  for (const id of memberOrder) acc.set(id, { memberId: id, paid: 0, share: 0, sent: 0, received: 0, net: 0 });
  const get = (id: Id): MemberBalance => {
    const b = acc.get(id);
    if (!b) throw new Error(`unknown member: ${id}`);
    return b;
  };

  for (const e of expenses) {
    if (e.deleted) continue;
    get(e.payerId).paid += e.amountMinor;
    for (const [id, share] of splitExpense(e, memberOrder)) get(id).share += share;
  }
  for (const s of settlements) {
    if (s.deleted) continue;
    get(s.fromId).sent += s.amountMinor;
    get(s.toId).received += s.amountMinor;
  }

  const live = new Set(sorted.filter((m) => !m.deleted).map((m) => m.id));
  const out: MemberBalance[] = [];
  for (const id of memberOrder) {
    const b = get(id);
    if (!live.has(id) && b.paid === 0 && b.share === 0 && b.sent === 0 && b.received === 0) continue;
    b.net = b.paid - b.share + b.sent - b.received;
    out.push(b);
  }
  return out;
}

```

## app/src/core/membership.ts

```ts
import type { Expense, Id, Member, Settlement } from './types';

/** Members present at `at` (joinedAt <= at < leftAt), not deleted, ordered by joinOrder. */
export function activeMembers(members: Member[], at: number): Member[] {
  return members
    .filter((m) => !m.deleted && m.joinedAt <= at && (m.leftAt === undefined || m.leftAt > at))
    .sort((a, b) => a.joinOrder - b.joinOrder);
}

export function defaultParticipants(members: Member[], at: number): Id[] {
  return activeMembers(members, at).map((m) => m.id);
}

/** Pure: adds the new member to every live forAll expense that lacks them. */
export function joinFromStartImpact(
  expenses: Expense[],
  newMemberId: Id,
  now: number = Date.now(),
): { affected: Expense[]; updated: Expense[] } {
  const affected = expenses.filter(
    (e) => e.forAll && !e.deleted && !e.participantIds.includes(newMemberId),
  );
  const updated = affected.map((e) => ({
    ...e,
    participantIds: [...e.participantIds, newMemberId],
    rev: e.rev + 1,
    updatedAt: now,
  }));
  return { affected, updated };
}

/** Soft-deleted records count too: restoring them must not orphan a member. */
export function canHardDelete(memberId: Id, expenses: Expense[], settlements: Settlement[]): boolean {
  const inExpense = expenses.some((e) => e.payerId === memberId || e.participantIds.includes(memberId));
  const inSettlement = settlements.some((s) => s.fromId === memberId || s.toId === memberId);
  return !inExpense && !inSettlement;
}

```

## app/src/core/merge.ts

```ts
import type { Base, Group, Member, Expense, Settlement } from './types';

export interface Snapshot {
  schema: 1;
  groups: Group[];
  members: Member[];
  expenses: Expense[];
  settlements: Settlement[];
  exportedAt: number;
}

/** JSON.stringify with object keys sorted recursively, so output is independent of key insertion order. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(x => (x === undefined ? 'null' : canonical(x))).join(',') + ']';
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return '{' + Object.keys(o).sort().filter(k => o[k] !== undefined)
      .map(k => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}';
  }
  return JSON.stringify(v) ?? 'null';
}

/** Total order: updatedAt, then rev, then canonical JSON text. Returns the winner. */
function pick<T extends Base>(x: T, y: T): T {
  if (x.updatedAt !== y.updatedAt) return x.updatedAt > y.updatedAt ? x : y;
  if (x.rev !== y.rev) return x.rev > y.rev ? x : y;
  return canonical(x) >= canonical(y) ? x : y;
}

function mergeCollection<T extends Base>(a: T[], b: T[]): T[] {
  const byId = new Map<string, T>();
  for (const r of [...a, ...b]) {
    const cur = byId.get(r.id);
    byId.set(r.id, cur === undefined ? r : pick(cur, r));
  }
  return [...byId.values()].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
}

const COLLECTIONS = ['groups', 'members', 'expenses', 'settlements'] as const;

function validate(s: Snapshot): void {
  if (s === null || typeof s !== 'object' || (s as { schema: unknown }).schema !== 1) {
    throw new Error('Unsupported snapshot schema');
  }
  for (const k of COLLECTIONS) {
    if (!Array.isArray(s[k])) throw new Error(`Invalid snapshot: ${k} must be an array`);
  }
}

export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot {
  validate(a);
  validate(b);
  return {
    schema: 1,
    groups: mergeCollection(a.groups, b.groups),
    members: mergeCollection(a.members, b.members),
    expenses: mergeCollection(a.expenses, b.expenses),
    settlements: mergeCollection(a.settlements, b.settlements),
    exportedAt: Math.max(a.exportedAt, b.exportedAt),
  };
}

```

## app/src/core/money.ts

```ts
const THREE = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'IQD', 'LYD', 'TND']);
const ZERO = new Set(['JPY', 'KRW']);

export function currencyDecimals(code: string): number {
  const c = code.toUpperCase();
  if (THREE.has(c)) return 3;
  if (ZERO.has(c)) return 0;
  return 2;
}

/** Map Arabic-Indic (٠-٩) and Persian (۰-۹) digits and separators to ASCII. */
function normalize(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, '.') // Arabic decimal separator ٫
    .replace(/,/g, '.')
    .trim();
}

/** Parses user input to integer minor units; null when invalid, <= 0, too precise or unsafe. */
export function parseAmount(input: string, currency: string): number | null {
  const s = normalize(input);
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m) return null;
  const whole = m[1];
  const frac = m[2] ?? '';
  if (whole === '' && frac === '') return null;
  if (s.endsWith('.')) return null;
  const d = currencyDecimals(currency);
  if (frac.length > d) return null;
  const digits = ((whole || '0') + frac.padEnd(d, '0')).replace(/^0+(?=\d)/, '');
  if (digits.length > 16) return null;
  const n = Number(digits);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}

/** Intl locale for a UI language. Arabic keeps Arabic text but Western digits (0-9) everywhere. */
export const intlLocale = (lang: string): string => (lang === 'en' ? 'en' : 'ar-u-nu-latn');

export function formatAmount(minor: number, currency: string, locale: 'ar' | 'en'): string {
  const loc = intlLocale(locale);
  const d = currencyDecimals(currency);
  const neg = minor < 0;
  const abs = Math.abs(minor);
  const base = 10 ** d;
  const major = Math.floor(abs / base);
  const rest = abs - major * base;
  const nf = new Intl.NumberFormat(loc, { maximumFractionDigits: 0 });
  let out = nf.format(major);
  if (d > 0) {
    const sep = new Intl.NumberFormat(loc, { minimumFractionDigits: 1 })
      .formatToParts(1.1)
      .find((p) => p.type === 'decimal')?.value ?? '.';
    const plain = new Intl.NumberFormat(loc, { useGrouping: false, minimumIntegerDigits: d });
    out += sep + plain.format(rest);
  }
  const code = currency.toUpperCase();
  const suffix = locale === 'ar' && code === 'KWD' ? 'د.ك' : code;
  return `${neg ? '-' : ''}${out} ${suffix}`;
}

```

## app/src/core/pin.ts

```ts
/**
 * Screen-lock PIN hashing (PBKDF2-SHA256 via WebCrypto). The PIN is a lock for the screen, not
 * encryption of the data (see docs/specs.md section 9).
 */

export interface StoredPin { hash: string; salt: string }

export const PIN_ITERATIONS = 150_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';

/** Trims and maps Arabic-Indic digits to ASCII so "١٢٣٤" and "1234" are the same PIN. */
export function normalizePin(raw: string): string {
  return raw.trim().replace(/[٠-٩]/g, (c) => String(ARABIC_INDIC.indexOf(c)));
}

/** A PIN is 4 to 6 digits (after normalization). */
export function isValidPin(raw: string): boolean {
  return /^\d{4,6}$/.test(normalizePin(raw));
}

function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(text: string): Uint8Array {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

async function derive(pin: string, salt: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto.subtle;
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: PIN_ITERATIONS },
    key,
    HASH_BITS,
  );
  return new Uint8Array(bits);
}

/** Hashes a PIN with a random 16-byte salt (or the given one, for tests). Throws on an invalid PIN. */
export async function hashPin(pin: string, salt?: Uint8Array): Promise<StoredPin> {
  const normalized = normalizePin(pin);
  if (!isValidPin(normalized)) throw new RangeError('PIN must be 4 to 6 digits');
  const s = salt ?? globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  return { hash: toBase64(await derive(normalized, s)), salt: toBase64(s) };
}

/** Compares without early exit so timing does not reveal how many bytes matched. */
function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

export async function verifyPin(pin: string, stored: StoredPin): Promise<boolean> {
  const normalized = normalizePin(pin);
  if (!isValidPin(normalized)) return false;
  try {
    const expected = fromBase64(stored.hash);
    return equalBytes(await derive(normalized, fromBase64(stored.salt)), expected);
  } catch {
    return false;
  }
}

```

## app/src/core/settle.ts

```ts
import type { MemberBalance } from './balances';
import type { Id } from './types';

export interface Transfer { fromId: Id; toId: Id; amountMinor: number }

/**
 * Greedy settle-up: repeatedly match the largest creditor with the largest debtor
 * and transfer min(credit, debt). Ties are broken by index in memberOrder.
 * Members with net 0 are skipped. Produces at most (non-zero members - 1) transfers.
 */
export function suggestTransfers(balances: MemberBalance[], memberOrder: Id[]): Transfer[] {
  const idx = new Map<Id, number>();
  memberOrder.forEach((id, i) => idx.set(id, i));
  const pos = (id: Id): number => idx.get(id) ?? Number.MAX_SAFE_INTEGER;

  const creditors = balances.filter((b) => b.net > 0).map((b) => ({ id: b.memberId, left: b.net }));
  const debtors = balances.filter((b) => b.net < 0).map((b) => ({ id: b.memberId, left: -b.net }));
  const pick = (list: { id: Id; left: number }[]) =>
    list.reduce((best, x) => (x.left > best.left || (x.left === best.left && pos(x.id) < pos(best.id)) ? x : best));

  const out: Transfer[] = [];
  while (creditors.length > 0 && debtors.length > 0) {
    const c = pick(creditors);
    const d = pick(debtors);
    const amount = Math.min(c.left, d.left);
    out.push({ fromId: d.id, toId: c.id, amountMinor: amount });
    c.left -= amount;
    d.left -= amount;
    if (c.left === 0) creditors.splice(creditors.indexOf(c), 1);
    if (d.left === 0) debtors.splice(debtors.indexOf(d), 1);
  }
  return out;
}

```

## app/src/core/split.ts

```ts
import type { Expense, Id } from './types';

/**
 * Equal split of an integer amount (minor units). Participants are ordered by
 * memberOrder (join order); the remainder r = A % n is handed out one minor unit
 * each to the participants at indices (seq + k) % n, k = 0..r-1.
 * The returned Map iterates in memberOrder order.
 */
export function splitExpense(
  e: Pick<Expense, 'amountMinor' | 'seq' | 'participantIds'>,
  memberOrder: Id[],
): Map<Id, number> {
  const { amountMinor: A, seq, participantIds } = e;
  if (!Number.isSafeInteger(A) || A <= 0) throw new Error('amountMinor must be a positive safe integer');
  if (!Number.isSafeInteger(seq) || seq < 0) throw new Error('seq must be a non-negative safe integer');
  if (participantIds.length === 0) throw new Error('participantIds must not be empty');
  const wanted = new Set(participantIds);
  if (wanted.size !== participantIds.length) throw new Error('duplicate participantIds');
  const known = new Set(memberOrder);
  for (const id of wanted) if (!known.has(id)) throw new Error(`participant not in memberOrder: ${id}`);

  const ordered = memberOrder.filter((id) => wanted.has(id));
  const n = ordered.length;
  const base = Math.floor(A / n);
  const r = A % n;
  const extra = new Set<number>();
  for (let k = 0; k < r; k++) extra.add((seq + k) % n);

  const out = new Map<Id, number>();
  ordered.forEach((id, i) => out.set(id, base + (extra.has(i) ? 1 : 0)));
  return out;
}

```

## app/src/core/types.ts

```ts
export type Id = string;
export interface Base { id: Id; updatedAt: number; rev: number; deleted: boolean }
export type Category = 'food' | 'lodging' | 'transport' | 'fuel' | 'groceries' | 'activities' | 'other';
export interface Group extends Base { name: string; icon: string; color: string; currency: string; createdAt: number; archivedAt?: number }
export interface Member extends Base { groupId: Id; name: string; phone?: string; joinOrder: number; joinedAt: number; leftAt?: number }
export interface Expense extends Base { groupId: Id; seq: number; payerId: Id; amountMinor: number; description: string; category: Category; occurredAt: number; forAll: boolean; participantIds: Id[] }
export interface Settlement extends Base { groupId: Id; fromId: Id; toId: Id; amountMinor: number; occurredAt: number; note?: string }

```

## app/src/core/whatsapp.ts

```ts
import type { MemberBalance } from './balances';
import { formatAmount } from './money';
import type { Transfer } from './settle';
import type { Id } from './types';

type Lang = 'ar' | 'en';

/** Small built-in templates: this is core text formatting, so it does not depend on i18next. */
const T = {
  ar: {
    hello: (name: string) => `${name}، هذا ملخص حسابك`,
    paid: (a: string) => `دفعتَ: ${a}`,
    share: (a: string) => `نصيبك: ${a}`,
    owed: (a: string) => `لك: ${a}`,
    owes: (a: string) => `عليك: ${a}`,
    settled: 'أنت متسوٍّ، حسابك صفر.',
    send: (a: string, to: string) => `حوّل ${a} إلى ${to}`,
    receive: (a: string, from: string) => `يحوّل لك ${from} مبلغ ${a}`,
    summaryTitle: 'ملخص الحساب',
    total: (a: string) => `إجمالي المصاريف: ${a}`,
    balances: 'الأرصدة:',
    transfers: 'التحويلات المطلوبة للتسوية:',
    transfer: (from: string, a: string, to: string) => `${from} ← ${to}: ${a}`,
    allSettled: 'الجميع متسوٍّ، لا تحويلات مطلوبة.',
    owedLine: (n: string, a: string) => `${n}: له ${a}`,
    owesLine: (n: string, a: string) => `${n}: عليه ${a}`,
    zeroLine: (n: string) => `${n}: متسوٍّ`,
  },
  en: {
    hello: (name: string) => `${name}, here is your summary`,
    paid: (a: string) => `You paid: ${a}`,
    share: (a: string) => `Your share: ${a}`,
    owed: (a: string) => `You are owed: ${a}`,
    owes: (a: string) => `You owe: ${a}`,
    settled: 'You are all settled: nothing owed either way.',
    send: (a: string, to: string) => `Send ${a} to ${to}`,
    receive: (a: string, from: string) => `${from} sends you ${a}`,
    summaryTitle: 'Account summary',
    total: (a: string) => `Total spent: ${a}`,
    balances: 'Balances:',
    transfers: 'Transfers to settle up:',
    transfer: (from: string, a: string, to: string) => `${from} → ${to}: ${a}`,
    allSettled: 'Everyone is settled, no transfers needed.',
    owedLine: (n: string, a: string) => `${n}: is owed ${a}`,
    owesLine: (n: string, a: string) => `${n}: owes ${a}`,
    zeroLine: (n: string) => `${n}: settled`,
  },
} as const;

const nameOf = (names: Map<Id, string>, id: Id) => names.get(id) ?? '';

/** Personal message for one member: paid, share, net and the transfers they take part in. */
export function memberMessage(
  groupName: string, b: MemberBalance, transfers: Transfer[], names: Map<Id, string>, currency: string, lang: Lang,
): string {
  const s = T[lang];
  const money = (n: number) => formatAmount(n, currency, lang);
  const lines = [`${groupName}`, s.hello(nameOf(names, b.memberId)), '', s.paid(money(b.paid)), s.share(money(b.share))];
  if (b.net === 0) {
    lines.push(s.settled);
  } else {
    lines.push(b.net > 0 ? s.owed(money(b.net)) : s.owes(money(-b.net)));
    for (const t of transfers) {
      if (t.fromId === b.memberId) lines.push(`• ${s.send(money(t.amountMinor), nameOf(names, t.toId))}`);
      else if (t.toId === b.memberId) lines.push(`• ${s.receive(money(t.amountMinor), nameOf(names, t.fromId))}`);
    }
  }
  return lines.join('\n');
}

/** Message for the whole group: total spent, each member's net and all suggested transfers. */
export function groupSummaryMessage(
  groupName: string, balances: MemberBalance[], transfers: Transfer[], names: Map<Id, string>, currency: string, lang: Lang,
): string {
  const s = T[lang];
  const money = (n: number) => formatAmount(n, currency, lang);
  const total = balances.reduce((sum, b) => sum + b.paid, 0);
  const lines = [`${groupName} — ${s.summaryTitle}`, s.total(money(total)), '', s.balances];
  for (const b of balances) {
    const n = nameOf(names, b.memberId);
    lines.push(`• ${b.net === 0 ? s.zeroLine(n) : b.net > 0 ? s.owedLine(n, money(b.net)) : s.owesLine(n, money(-b.net))}`);
  }
  lines.push('');
  if (transfers.length === 0) {
    lines.push(s.allSettled);
  } else {
    lines.push(s.transfers);
    for (const t of transfers) lines.push(`• ${s.transfer(nameOf(names, t.fromId), money(t.amountMinor), nameOf(names, t.toId))}`);
  }
  return lines.join('\n');
}

/** wa.me link; without a usable phone number WhatsApp lets the user pick the contact. */
export function waLink(phone: string | undefined, text: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

```

## app/src/data/cloud/dropbox.ts

```ts
import { RemoteError } from '../sync';
import { createRedirectAuth } from './redirectAuth';
import { createTripFilesStore, type FileRef, type FileStore } from './tripFiles';

/**
 * Dropbox, "App folder" access: the app only ever sees Dropbox/Apps/<app name>/, where it keeps
 * one file per trip. Scopes: files.metadata.read (list the folder) + files.content.read/write.
 * token_access_type=offline gives a long-lived refresh token, so the user signs in once per device.
 * Tokens from before per-trip files lack files.metadata.read: Dropbox answers 401 missing_scope,
 * sync reports "sign in again", and the next sign-in asks for the new scope.
 */
export const dropboxAuth = createRedirectAuth({
  id: 'dropbox',
  clientId: () => import.meta.env.VITE_DROPBOX_CLIENT_ID ?? '',
  authorizeUrl: 'https://www.dropbox.com/oauth2/authorize',
  tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
  scope: 'files.metadata.read files.content.read files.content.write',
  authorizeParams: { token_access_type: 'offline' },
});

const CONTENT = 'https://content.dropboxapi.com/2/files';
const RPC = 'https://api.dropboxapi.com/2/files';

/** Dropbox-API-Arg is an HTTP header, so it must be ASCII: escape everything else as \uXXXX (still valid JSON). */
export function dropboxArg(arg: object): string {
  return JSON.stringify(arg).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

interface Entry { '.tag': string; id: string; name: string; rev?: string }
const toRef = (e: Entry): FileRef => ({ id: e.id, name: e.name, ...(e.rev ? { version: e.rev } : {}) });

async function fail(res: Response): Promise<never> {
  const err = (await res.json().catch(() => ({}))) as { error_summary?: string };
  throw new RemoteError(res.status, err.error_summary);
}

export function createDropboxFiles(getToken: () => Promise<string>): FileStore {
  async function rpc<T>(path: string, body: object): Promise<T> {
    const res = await fetch(`${RPC}/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return fail(res);
    return (await res.json()) as T;
  }

  async function content(path: string, arg: object, body?: string): Promise<Response> {
    return fetch(`${CONTENT}/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await getToken()}`,
        'Dropbox-API-Arg': dropboxArg(arg),
        ...(body !== undefined ? { 'Content-Type': 'application/octet-stream' } : {}),
      },
      body,
    });
  }

  async function upload(arg: object, text: string): Promise<FileRef> {
    const res = await content('upload', { ...arg, mute: true }, text);
    if (!res.ok) return fail(res);
    return toRef((await res.json()) as Entry);
  }

  return {
    async list() {
      const out: FileRef[] = [];
      let page = await rpc<{ entries: Entry[]; cursor: string; has_more: boolean }>('list_folder', { path: '' });
      for (;;) {
        for (const e of page.entries) if (e['.tag'] === 'file' && e.name.toLowerCase().endsWith('.json')) out.push(toRef(e));
        if (!page.has_more) return out;
        page = await rpc('list_folder/continue', { cursor: page.cursor });
      }
    },
    async read(f) {
      const res = await content('download', { path: f.id });
      if (res.status === 409) {
        // 409 carries a typed error; "path/not_found" means the file went away meanwhile.
        const err = (await res.json().catch(() => ({}))) as { error_summary?: string };
        if (err.error_summary?.startsWith('path/not_found')) return null;
        throw new RemoteError(409, err.error_summary);
      }
      if (!res.ok) throw new RemoteError(res.status);
      return res.json().catch(() => null);
    },
    create: (name, text) => upload({ path: `/${name}`, mode: 'add', autorename: true }, text),
    update: (f, text) => upload({ path: f.id, mode: 'overwrite' }, text),
    async rename(f, name) {
      const r = await rpc<{ metadata: Entry }>('move_v2', { from_path: f.id, to_path: `/${name}`, autorename: false });
      return toRef(r.metadata);
    },
    async remove(f) {
      await rpc('delete_v2', { path: f.id });
    },
  };
}

export function createDropboxStore(getToken: () => Promise<string>) {
  return createTripFilesStore(createDropboxFiles(getToken));
}

/** Best-effort revoke of the current token on sign-out. */
export async function revokeDropbox(): Promise<void> {
  try {
    const token = await dropboxAuth.getToken();
    await fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch { /* already gone or offline: forgetting it locally is enough */ }
}

```

## app/src/data/cloud/index.ts

```ts
import { createDriveStore } from '../drive';
import {
  clearStoredToken, getToken as googleToken, isGoogleConfigured, preloadGoogle, signIn as googleSignIn, signOut as googleSignOut,
} from '../googleAuth';
import { getSetting, setSetting } from '../repo';
import { createStore, type RemoteStore, type Subscribable } from '../sync';
import { createDropboxStore, dropboxAuth, revokeDropbox } from './dropbox';
import { finishRedirect, type AuthPurpose, type ProviderId, type RedirectOutcome } from './redirectAuth';

export type { ProviderId, RedirectOutcome } from './redirectAuth';

export interface CloudProvider {
  id: ProviderId;
  /** Brand name shown in the UI (not translated). */
  name: string;
  configured(): boolean;
  /** True when sign-in leaves the page and comes back (Dropbox); Google uses a popup. */
  redirects: boolean;
  preload(): void;
  /** Interactive sign-in; must run from a tap. Redirecting providers never resolve (the page leaves). */
  signIn(purpose?: AuthPurpose): Promise<void>;
  /** Revoke/forget this device's session. */
  signOut(): Promise<void>;
  /** Forget tokens locally without any network call (used by the wipe). */
  forget(): void;
  store: RemoteStore;
}

const google: CloudProvider = {
  id: 'google',
  name: 'Google Drive',
  configured: isGoogleConfigured,
  redirects: false,
  preload: preloadGoogle,
  signIn: () => googleSignIn(),
  signOut: googleSignOut,
  forget: clearStoredToken,
  store: createDriveStore(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '', googleToken),
};

const dropbox: CloudProvider = {
  id: 'dropbox',
  name: 'Dropbox',
  configured: dropboxAuth.configured,
  redirects: true,
  preload: () => {},
  signIn: (p) => dropboxAuth.signIn(p),
  signOut: async () => { await revokeDropbox(); dropboxAuth.clear(); },
  forget: dropboxAuth.clear,
  store: createDropboxStore(dropboxAuth.getToken),
};

export const PROVIDERS: readonly CloudProvider[] = [google, dropbox];
export const providerById = (id: ProviderId | null | undefined): CloudProvider | undefined => PROVIDERS.find((p) => p.id === id);
export const anyProviderConfigured = (): boolean => PROVIDERS.some((p) => p.configured());

const PROVIDER_KEY = 'syncProvider';
const LEGACY_GOOGLE_KEY = 'googleSignedIn';

/** The service this device syncs with, or null. Survives token expiry (then the state is "needsLogin"). */
const active = createStore<ProviderId | null>(null);
export const activeProvider$: Subscribable<ProviderId | null> = active;

export async function loadActiveProvider(): Promise<ProviderId | null> {
  let id = (await getSetting<ProviderId | null>(PROVIDER_KEY)) ?? null;
  if (id === null && (await getSetting<boolean>(LEGACY_GOOGLE_KEY)) === true) id = 'google'; // before multi-cloud
  if (id !== null && !providerById(id)) id = null;
  active.set(id);
  return id;
}

async function setActive(id: ProviderId | null): Promise<void> {
  await setSetting(PROVIDER_KEY, id);
  if (id !== 'google') await setSetting(LEGACY_GOOGLE_KEY, false);
  active.set(id);
}

/** Popup providers: sign in and switch now. Redirect providers: leave the page (connect() finishes on return). */
export async function connect(id: ProviderId): Promise<void> {
  const p = providerById(id);
  if (!p) throw new Error(`Unknown provider ${id}`);
  const prev = providerById(active.get());
  await p.signIn('connect');
  if (prev && prev.id !== id) await prev.signOut().catch(() => {});
  p.store.reset?.();
  await setActive(id);
}

export async function disconnect(): Promise<void> {
  const p = providerById(active.get());
  await setActive(null);
  if (p) {
    p.store.reset?.();
    await p.signOut().catch(() => {});
  }
}

/** Forget every provider's tokens on this device (no network). */
export function forgetAllTokens(): void {
  for (const p of PROVIDERS) p.forget();
}

/** The outcome of a sign-in that came back to the app on this page load (shown once in Settings). */
const outcome = createStore<RedirectOutcome | null>(null);
export const redirectOutcome$: Subscribable<RedirectOutcome | null> & { set(v: RedirectOutcome | null): void } = outcome;

/** Call once at start-up, before syncing: completes a Dropbox sign-in that just returned. */
export async function completeCloudRedirect(): Promise<RedirectOutcome | null> {
  const r = await finishRedirect([dropboxAuth]);
  if (r?.ok && r.purpose === 'connect') {
    const prev = providerById(active.get() ?? (await loadActiveProvider()));
    if (prev && prev.id !== r.provider) await prev.signOut().catch(() => {});
    providerById(r.provider)?.store.reset?.();
    await setActive(r.provider);
  }
  if (r && r.purpose === 'connect') {
    outcome.set(r);
    location.hash = '#/settings';
  }
  return r;
}

```

## app/src/data/cloud/redirectAuth.ts

```ts
import { RemoteError } from '../sync';

/**
 * OAuth 2.0 authorization code + PKCE with a full-page redirect, for public clients with no secret
 * (Dropbox). The page leaves for the provider's sign-in and comes back to the app's base
 * URL with ?code=…&state=…; finishRedirect() then swaps the code for tokens.
 *
 * Tokens (access + refresh) live in localStorage, like the Google token: iOS clears sessionStorage
 * when it kills the home-screen app.
 */

export type ProviderId = 'google' | 'dropbox';
export type AuthPurpose = 'connect' | 'pinReset';

export interface RedirectAuthConfig {
  id: Exclude<ProviderId, 'google'>;
  clientId: () => string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  /** Extra query parameters for the authorize URL. */
  authorizeParams?: Record<string, string>;
}

interface StoredTokens { access: string; exp: number; refresh?: string }
interface Pending { provider: string; verifier: string; state: string; purpose: AuthPurpose; at: number }

const PENDING_KEY = 'hesba.oauth.pending';
const PENDING_TTL = 30 * 60_000;
const tokenKey = (id: string) => `hesba.token.${id}`;

export const redirectUri = (): string => new URL(import.meta.env.BASE_URL || '/', location.origin).href;

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function randomString(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(digest));
}

function readJson<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
function writeJson(key: string, v: unknown): void {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch { /* storage unavailable */ }
}

interface TokenResponse { access_token?: string; expires_in?: number | string; refresh_token?: string; error?: string }

export function createRedirectAuth(cfg: RedirectAuthConfig) {
  let refreshing: Promise<string> | null = null;

  const load = (): StoredTokens | null => {
    const t = readJson<Partial<StoredTokens>>(tokenKey(cfg.id));
    return t && typeof t.access === 'string' && typeof t.exp === 'number' ? (t as StoredTokens) : null;
  };
  const save = (t: StoredTokens | null) => writeJson(tokenKey(cfg.id), t);

  async function tokenRequest(params: Record<string, string>): Promise<TokenResponse & { status: number }> {
    const body = new URLSearchParams({ client_id: cfg.clientId(), ...params });
    const res = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as TokenResponse;
    return { ...json, status: res.status };
  }

  function store(r: TokenResponse, keepRefresh?: string): string {
    if (!r.access_token) throw new RemoteError(401, r.error ?? 'no_token');
    save({
      access: r.access_token,
      exp: Date.now() + Number(r.expires_in ?? 3600) * 1000,
      refresh: r.refresh_token ?? keepRefresh,
    });
    return r.access_token;
  }

  return {
    id: cfg.id,
    configured: (): boolean => Boolean(cfg.clientId()),

    /** Leaves the page for the provider's sign-in. Must run from a tap. Never resolves (the page navigates). */
    async signIn(purpose: AuthPurpose = 'connect'): Promise<void> {
      const verifier = randomString(48);
      const state = randomString(16);
      writeJson(PENDING_KEY, { provider: cfg.id, verifier, state, purpose, at: Date.now() } satisfies Pending);
      const url = new URL(cfg.authorizeUrl);
      const q = url.searchParams;
      q.set('client_id', cfg.clientId());
      q.set('response_type', 'code');
      q.set('redirect_uri', redirectUri());
      q.set('scope', cfg.scope);
      q.set('state', state);
      q.set('code_challenge', await pkceChallenge(verifier));
      q.set('code_challenge_method', 'S256');
      for (const [k, v] of Object.entries(cfg.authorizeParams ?? {})) q.set(k, v);
      location.assign(url.href);
      await new Promise<never>(() => {});
    },

    /** Swaps an authorization code for tokens (called by finishRedirect). */
    async exchange(code: string, verifier: string): Promise<void> {
      const r = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: verifier });
      if (r.status >= 400) throw new RemoteError(r.status, r.error);
      store(r);
    },

    /** A valid access token, refreshed when needed. RemoteError(401) when the user must sign in again. */
    async getToken(): Promise<string> {
      const t = load();
      if (!t) throw new RemoteError(401, 'sign-in required');
      if (t.exp - 60_000 > Date.now()) return t.access;
      if (!t.refresh) { save(null); throw new RemoteError(401, 'session expired'); }
      refreshing ??= (async () => {
        try {
          const r = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh! });
          if (r.status === 400 || r.status === 401) { save(null); throw new RemoteError(401, r.error ?? 'refresh rejected'); }
          if (r.status >= 400) throw new RemoteError(r.status, r.error);
          return store(r, t.refresh);
        } finally {
          refreshing = null;
        }
      })();
      return refreshing;
    },

    hasSession: (): boolean => load() !== null,
    clear: (): void => save(null),
  };
}

export type RedirectAuth = ReturnType<typeof createRedirectAuth>;

export interface RedirectOutcome { provider: ProviderId; purpose: AuthPurpose; ok: boolean; error?: string }

/**
 * On app start: if the URL carries an OAuth answer that matches the pending sign-in, finish it.
 * Always removes ?code/?state/?error from the address bar. Returns null when there was nothing to do.
 */
export async function finishRedirect(auths: RedirectAuth[], loc: Location = location): Promise<RedirectOutcome | null> {
  const params = new URLSearchParams(loc.search);
  const code = params.get('code');
  const state = params.get('state');
  const error = params.get('error');
  if (!code && !error) return null;
  history.replaceState(null, '', loc.pathname + loc.hash);

  const pending = readJson<Pending>(PENDING_KEY);
  writeJson(PENDING_KEY, null);
  if (!pending || pending.state !== state || Date.now() - pending.at > PENDING_TTL) return null;
  const auth = auths.find((a) => a.id === pending.provider);
  if (!auth) return null;
  const base = { provider: auth.id, purpose: pending.purpose } as const;
  if (error || !code) return { ...base, ok: false, error: error ?? 'no_code' };
  try {
    await auth.exchange(code, pending.verifier);
    return { ...base, ok: true };
  } catch (e) {
    return { ...base, ok: false, error: e instanceof Error ? e.message : 'exchange_failed' };
  }
}

```

## app/src/data/cloud/tripFiles.ts

```ts
import { mergeSnapshots, type Snapshot } from '../../core/merge';
import type { Base, Group } from '../../core/types';
import { isValidSnapshot, RemoteError, type RemoteStore } from '../sync';

/** A file in the app's cloud folder. `version` changes whenever the content does (Drive version, Dropbox rev). */
export interface FileRef { id: string; name: string; version?: string }

/** The few file operations a cloud service must offer; everything about trips lives above it. */
export interface FileStore {
  /** The app's .json files (only those it may see). */
  list(): Promise<FileRef[]>;
  /** Parsed JSON, or null when the file is gone. */
  read(f: FileRef): Promise<unknown>;
  create(name: string, text: string): Promise<FileRef>;
  update(f: FileRef, text: string): Promise<FileRef>;
  /** Resolves with the renamed file; rejects if the name is taken (the caller keeps the old name). */
  rename(f: FileRef, name: string): Promise<FileRef>;
  remove(f: FileRef): Promise<void>;
}

/** The single all-in-one file of earlier versions: read once, then replaced by the per-trip files. */
export const LEGACY_FILE = 'hesba-data.json';
/** Deleted trips (and their records) stay here so other devices learn they were deleted. */
export const DELETED_FILE = 'hesba-deleted.json';

const pad = (n: number) => String(n).padStart(2, '0');
const dateOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** "<trip name> - <creation date>.json", with characters no cloud or OS accepts in names removed. */
export function tripFileName(g: Pick<Group, 'name' | 'createdAt'>): string {
  // eslint-disable-next-line no-control-regex
  const clean = g.name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim();
  return `${clean || 'Hesba'} - ${dateOf(g.createdAt)}.json`;
}

interface Part { key: string; name: string; snapshot: Snapshot }

const latest = (rs: Base[]) => rs.reduce((m, r) => Math.max(m, r.updatedAt), 0);

/** Splits one snapshot into a file per live trip, plus one file for deleted trips and stray records. */
export function splitByTrip(s: Snapshot): Part[] {
  const live = s.groups.filter((g) => !g.deleted).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const liveIds = new Set(live.map((g) => g.id));
  const pick = (groupIds: Set<string> | null) => {
    const inGroup = (r: { groupId: string }) => (groupIds ? groupIds.has(r.groupId) : !liveIds.has(r.groupId));
    const groups = groupIds ? s.groups.filter((g) => groupIds.has(g.id)) : s.groups.filter((g) => g.deleted);
    const members = s.members.filter(inGroup);
    const expenses = s.expenses.filter(inGroup);
    const settlements = s.settlements.filter(inGroup);
    // exportedAt from the data itself, so an unchanged trip gives the same text and is not uploaded again.
    const exportedAt = latest([...groups, ...members, ...expenses, ...settlements]);
    return { schema: 1 as const, groups, members, expenses, settlements, exportedAt };
  };

  const used = new Set([LEGACY_FILE, DELETED_FILE]);
  const parts: Part[] = live.map((g) => {
    let name = tripFileName(g);
    for (let i = 2; used.has(name.toLowerCase()); i++) name = tripFileName(g).replace(/\.json$/, ` (${i}).json`);
    used.add(name.toLowerCase());
    return { key: g.id, name, snapshot: pick(new Set([g.id])) };
  });
  const rest = pick(null);
  if (rest.groups.length + rest.members.length + rest.expenses.length + rest.settlements.length > 0) {
    parts.push({ key: DELETED_FILE, name: DELETED_FILE, snapshot: rest });
  }
  return parts;
}

interface Known { ref: FileRef; snapshot: Snapshot; text: string }

/** The file was removed by hand since we last looked (Drive 404, Dropbox 409 path/not_found). */
const isGone = (e: unknown) => e instanceof RemoteError && (e.status === 404 || (e.status === 409 && /not_found/.test(e.message)));

/**
 * A RemoteStore that keeps one readable file per trip, named after the trip and the day it was
 * created (e.g. "سفر - 2026-12-08.json"), each a complete backup that "Import backup" accepts.
 * Files are matched to trips by their content (the trip id inside), never by name, so renaming a
 * trip renames its file and a renamed file is still found.
 */
export function createTripFilesStore(fs: FileStore): RemoteStore {
  /** What the cloud folder held at the last read/write, by file id. null = unknown (read first). */
  let known: Map<string, Known> | null = null;

  async function read(): Promise<Snapshot | null> {
    const refs = await fs.list();
    const next = new Map<string, Known>();
    await Promise.all(refs.map(async (ref) => {
      const prev = known?.get(ref.id);
      if (prev && ref.version !== undefined && prev.ref.version === ref.version) {
        next.set(ref.id, { ...prev, ref });
        return;
      }
      const data = await fs.read(ref);
      if (isValidSnapshot(data)) next.set(ref.id, { ref, snapshot: data, text: JSON.stringify(data) });
      // Anything else in the folder is not ours: leave it alone.
    }));
    known = next;
    const all = [...next.values()].map((k) => k.snapshot);
    return all.length ? all.reduce(mergeSnapshots) : null;
  }

  async function write(s: Snapshot): Promise<void> {
    if (!known) await read();
    const files = [...known!.values()];
    // Which existing file holds each trip: one that holds exactly that trip (oldest first wins).
    const byKey = new Map<string, Known>();
    for (const k of files) {
      const key = k.ref.name === DELETED_FILE ? DELETED_FILE
        : k.ref.name !== LEGACY_FILE && k.snapshot.groups.length === 1 ? k.snapshot.groups[0]!.id : null;
      if (key && !byKey.has(key)) byKey.set(key, k);
    }

    const kept = new Set<string>();
    const next = new Map<string, Known>();
    for (const part of splitByTrip(s)) {
      const text = JSON.stringify(part.snapshot);
      const cur = byKey.get(part.key);
      let ref: FileRef;
      if (!cur) {
        ref = await fs.create(part.name, text);
      } else {
        ref = cur.ref;
        if (ref.name !== part.name) ref = await fs.rename(ref, part.name).catch(() => ref);
        if (cur.text !== text) {
          const r = ref;
          ref = await fs.update(r, text).catch((e: unknown) => (isGone(e) ? fs.create(part.name, text) : Promise.reject(e)));
        }
        kept.add(cur.ref.id);
      }
      next.set(ref.id, { ref, snapshot: part.snapshot, text });
    }
    // Only after every trip is safely written: drop files that no longer hold a live trip
    // (the old all-in-one file, files of deleted trips, duplicates).
    for (const k of files) if (!kept.has(k.ref.id)) await fs.remove(k.ref);
    known = next;
  }

  return { read, write, reset() { known = null; } };
}

```

## app/src/data/db.ts

```ts
import Dexie, { type Table } from 'dexie';
import type { Expense, Group, Member, Settlement } from '../core/types';

export interface SettingRow { key: string; value: unknown }

export class HesbaDB extends Dexie {
  groups!: Table<Group, string>;
  members!: Table<Member, string>;
  expenses!: Table<Expense, string>;
  settlements!: Table<Settlement, string>;
  settings!: Table<SettingRow, string>;

  constructor(name = 'hesba') {
    super(name);
    this.version(1).stores({
      groups: 'id',
      members: 'id, groupId',
      expenses: 'id, groupId, [groupId+seq]',
      settlements: 'id, groupId',
      settings: 'key',
    });
  }
}

/** Opens a Hesba database by name (tests use several independent ones). */
export function openDb(name = 'hesba'): HesbaDB {
  return new HesbaDB(name);
}

export const db = openDb();

/** Fired (as 'hesba:changed') after every successful data write; sync listens to it. */
export const changeBus = new EventTarget();

```

## app/src/data/drive.ts

```ts
import { createTripFilesStore, type FileRef, type FileStore } from './cloud/tripFiles';
import { RemoteError, type RemoteStore } from './sync';

export const DRIVE_FOLDER_NAME = 'Hesba';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,name,version';

interface DriveFile { id: string; name: string; version?: string }
const toRef = (f: DriveFile): FileRef => ({ id: f.id, name: f.name, version: f.version });

/**
 * Google Drive with the drive.file scope: the app sees only files it created itself, kept in a
 * visible folder My Drive/Hesba. Errors surface as RemoteError(status).
 */
export function createDriveFiles(getToken: () => Promise<string>): FileStore {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await getToken();
    const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    if (!res.ok && res.status !== 404) throw new RemoteError(res.status);
    return res;
  }
  const json = async <T>(res: Response): Promise<T> => {
    if (!res.ok) throw new RemoteError(res.status);
    return (await res.json()) as T;
  };
  const sendJson = (method: string, body: unknown): RequestInit =>
    ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  /** Looked up on every create (rare), so a folder the user deleted or trashed is simply made again. */
  async function folderId(): Promise<string> {
    const q = encodeURIComponent(`name='${DRIVE_FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and trashed=false`);
    const found = (await json<{ files?: DriveFile[] }>(await call(`${API}?q=${q}&spaces=drive&orderBy=createdTime&fields=files(id)`))).files?.[0];
    return found?.id ?? (await json<DriveFile>(await call(`${API}?fields=id`, sendJson('POST', { name: DRIVE_FOLDER_NAME, mimeType: FOLDER_MIME })))).id;
  }

  return {
    async list() {
      // Every non-trashed file this app created, wherever the user moved it.
      const q = encodeURIComponent(`mimeType!='${FOLDER_MIME}' and trashed=false`);
      const out: FileRef[] = [];
      let page = '';
      do {
        const r = await json<{ files?: DriveFile[]; nextPageToken?: string }>(
          await call(`${API}?q=${q}&spaces=drive&orderBy=createdTime&pageSize=1000&fields=nextPageToken,files(${FIELDS})${page}`));
        out.push(...(r.files ?? []).filter((f) => f.name.toLowerCase().endsWith('.json')).map(toRef));
        page = r.nextPageToken ? `&pageToken=${encodeURIComponent(r.nextPageToken)}` : '';
      } while (page);
      return out;
    },
    async read(f) {
      const res = await call(`${API}/${f.id}?alt=media`);
      if (res.status === 404) return null;
      return res.json().catch(() => null);
    },
    async create(name, text) {
      const body = new FormData();
      body.append('metadata', new Blob([JSON.stringify({ name, parents: [await folderId()], mimeType: 'application/json' })], { type: 'application/json' }));
      body.append('file', new Blob([text], { type: 'application/json' }));
      return toRef(await json<DriveFile>(await call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', body })));
    },
    async update(f, text) {
      return toRef(await json<DriveFile>(await call(`${UPLOAD}/${f.id}?uploadType=media&fields=${FIELDS}`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text })));
    },
    async rename(f, name) {
      return toRef(await json<DriveFile>(await call(`${API}/${f.id}?fields=${FIELDS}`, sendJson('PATCH', { name }))));
    },
    async remove(f) {
      // To the Drive trash, not gone for good: the user can still restore it for 30 days.
      await call(`${API}/${f.id}`, sendJson('PATCH', { trashed: true }));
    },
  };
}

export function createDriveStore(_clientId: string, getToken: () => Promise<string>): RemoteStore {
  return createTripFilesStore(createDriveFiles(getToken));
}

```

## app/src/data/googleAuth.ts

```ts
import { getSetting, setSetting } from './repo';
import { createStore, RemoteError, type Subscribable } from './sync';

/** Only files this app creates (the visible My Drive/Hesba folder): a non-sensitive scope. */
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GSI_URL = 'https://accounts.google.com/gsi/client';
const TOKEN_KEY = 'hesba.gtoken';
const SIGNED_IN_KEY = 'googleSignedIn';

export const isGoogleConfigured = (): boolean => Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
const clientId = (): string => import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';

interface TokenResponse { access_token?: string; expires_in?: number | string; scope?: string; error?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
interface GoogleOAuth2 {
  initTokenClient(c: {
    client_id: string; scope: string;
    callback: (r: TokenResponse) => void;
    error_callback: (e: { type?: string }) => void;
  }): TokenClient;
  revoke(token: string, done?: () => void): void;
}
const oauth2 = (): GoogleOAuth2 | undefined =>
  (window as unknown as { google?: { accounts?: { oauth2?: GoogleOAuth2 } } }).google?.accounts?.oauth2;

const hasScope = (granted: string): boolean => granted.split(' ').includes(GOOGLE_SCOPE);

interface StoredToken { token: string; exp: number; scope: string }
let memory: StoredToken | null = null;

/**
 * The access token lives in localStorage (not sessionStorage, which iOS clears when it kills the
 * PWA), bounded by its expiry: an expired token is dropped as soon as it is read.
 */
function loadStored(): StoredToken | null {
  if (!memory) {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null');
      const t = raw as Partial<StoredToken> | null;
      // A token without the current scope (e.g. from the hidden-folder version) cannot reach the file: sign in again.
      if (t && typeof t.token === 'string' && typeof t.exp === 'number' && typeof t.scope === 'string' && hasScope(t.scope)) {
        memory = { token: t.token, exp: t.exp, scope: t.scope };
      }
    } catch { /* localStorage unavailable or corrupt: treat as signed out */ }
  }
  if (memory && memory.exp <= Date.now()) saveToken(null);
  return memory;
}

function saveToken(t: StoredToken | null): void {
  memory = t;
  try {
    if (t) localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* in-memory copy is enough */ }
}

/** Forgets the stored access token on this device (memory and localStorage), without revoking it. */
export function clearStoredToken(): void {
  saveToken(null);
}

/** True once the user chose Google sync on this device (survives token expiry). */
const signedIn = createStore<boolean>(false);
export const signedIn$: Subscribable<boolean> = signedIn;
export async function loadSignedIn(): Promise<boolean> {
  const v = (await getSetting<boolean>(SIGNED_IN_KEY)) === true;
  signedIn.set(v);
  return v;
}

/** Resolves with a valid access token, or rejects with RemoteError(401). Never opens a window. */
export async function getToken(): Promise<string> {
  const t = loadStored();
  if (!t || t.exp - 60_000 <= Date.now()) throw new RemoteError(401, 'Google sign-in required');
  return t.token;
}

/** Starts downloading the GIS script early (call when the sign-in UI appears) so the sign-in tap can open the popup immediately. */
export function preloadGoogle(): void {
  if (isGoogleConfigured()) void loadGsi().catch(() => {});
}

let gsi: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (oauth2()) return Promise.resolve();
  gsi ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GSI_URL;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gsi = null; s.remove(); reject(new TypeError('Failed to load Google sign-in')); };
    document.head.appendChild(s);
  });
  return gsi;
}

/**
 * Opens Google's consent/sign-in popup and stores the access token. Must run from a user gesture
 * (a tap), otherwise the popup is blocked. Also reused by the PIN reset flow.
 */
export async function signIn(): Promise<void> {
  if (!isGoogleConfigured()) throw new Error('Google client ID is not configured');
  // When GIS is already loaded (see preloadGoogle) nothing is awaited before the popup opens, keeping the tap's user gesture.
  if (!oauth2()) await loadGsi();
  const api = oauth2();
  if (!api) throw new TypeError('Google sign-in unavailable');
  const res = await new Promise<TokenResponse>((resolve, reject) => {
    api.initTokenClient({
      client_id: clientId(),
      scope: GOOGLE_SCOPE,
      callback: resolve,
      error_callback: (e) => reject(new Error(e.type ?? 'popup_failed')),
    }).requestAccessToken();
  });
  if (res.error || !res.access_token) throw new Error(res.error ?? 'no_token');
  // Google lets the user untick the Drive permission on the consent page: without it nothing can sync.
  const scope = res.scope ?? GOOGLE_SCOPE;
  if (!hasScope(scope)) { api.revoke(res.access_token); throw new Error('scope_denied'); }
  saveToken({ token: res.access_token, exp: Date.now() + Number(res.expires_in ?? 3600) * 1000, scope });
  await setSetting(SIGNED_IN_KEY, true);
  signedIn.set(true);
}

export async function signOut(): Promise<void> {
  const t = loadStored();
  saveToken(null);
  if (t) oauth2()?.revoke(t.token);
  await setSetting(SIGNED_IN_KEY, false);
  signedIn.set(false);
}

```

## app/src/data/persist.ts

```ts
/**
 * Ask the browser to keep this app's data (IndexedDB) under persistent storage,
 * so it is not evicted automatically under storage pressure or inactivity.
 * Best effort: browsers may decline or not support it; the app works either way.
 * Clearing site data by the user still deletes everything — that is what backups and sync are for.
 */
export type PersistResult = 'persisted' | 'denied' | 'unsupported';

export async function requestPersistentStorage(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = globalThis.navigator?.storage,
): Promise<PersistResult> {
  if (!storage?.persist || !storage.persisted) return 'unsupported';
  try {
    if (await storage.persisted()) return 'persisted';
    return (await storage.persist()) ? 'persisted' : 'denied';
  } catch {
    return 'denied';
  }
}

```

## app/src/data/repo.ts

```ts
import type { Table } from 'dexie';
import type { Base, Expense, Group, Id, Member, Settlement } from '../core/types';
import { canHardDelete, joinFromStartImpact } from '../core/membership';
import { mergeSnapshots, type Snapshot } from '../core/merge';
import { changeBus, db, type HesbaDB } from './db';

export { changeBus };

export type RepoErrorCode = 'CURRENCY_LOCKED' | 'MEMBER_HAS_RECORDS' | 'INVALID_EXPENSE' | 'NOT_FOUND';
export class RepoError extends Error {
  code: RepoErrorCode;
  constructor(code: RepoErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = 'RepoError';
  }
}

function fresh<T extends object>(rest: T): T & Base {
  return { ...rest, id: crypto.randomUUID(), updatedAt: Date.now(), rev: 1, deleted: false };
}

/** Bumps rev and sets updatedAt strictly greater than the record's previous updatedAt. */
function touch<T extends Base>(prev: T, next: T): T {
  return { ...next, rev: prev.rev + 1, updatedAt: Math.max(Date.now(), prev.updatedAt + 1) };
}

async function must<T>(p: Promise<T | undefined>, what: string): Promise<T> {
  const v = await p;
  if (v === undefined) throw new RepoError('NOT_FOUND', `${what} not found`);
  return v;
}

/** Records deleted this long before their group count as deleted with it (deleteGroup marks all in one transaction). */
const RESTORE_WINDOW_MS = 60_000;

const PROTECTED =new Set(['id', 'createdAt', 'rev', 'updatedAt', 'deleted']);

// ---- phone ----
const AR = '٠١٢٣٤٥٦٧٨٩';
const FA = '۰۱۲۳۴۵۶۷۸۹';
export function normalizePhone(raw: string): string {
  let s = raw.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c))).replace(/[۰-۹]/g, (c) => String(FA.indexOf(c)));
  s = s.replace(/[\s\-().\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) s = '+965' + s;
  return s;
}

// ---- reads ----
interface ReadOpts { includeDeleted?: boolean }
const live = <T extends Base>(rows: T[], o?: ReadOpts) => (o?.includeDeleted ? rows : rows.filter((r) => !r.deleted));


/** Builds a repo bound to one Dexie database (tests use two independent ones). */
export function createRepo(db: HesbaDB, bus: EventTarget = changeBus) {
  function emit(): void {
    bus.dispatchEvent(new Event('hesba:changed'));
    if (bus === changeBus && typeof window !== 'undefined') window.dispatchEvent(new Event('hesba:changed'));
  }

  // ---- settings (device-local; not part of Snapshot; no change event) ----
  async function getSetting<T>(key: string): Promise<T | undefined> {
    return (await db.settings.get(key))?.value as T | undefined;
  }
  async function setSetting(key: string, value: unknown): Promise<void> {
    await db.settings.put({ key, value });
  }
  async function getDeviceId(): Promise<string> {
    return db.transaction('rw', db.settings, async () => {
      const cur = await getSetting<string>('deviceId');
      if (cur) return cur;
      const id = crypto.randomUUID();
      await setSetting('deviceId', id);
      return id;
    });
  }

  async function listGroups(o?: ReadOpts): Promise<Group[]> {
    return live(await db.groups.toArray(), o);
  }
  async function getGroup(id: Id): Promise<Group | undefined> {
    return db.groups.get(id);
  }
  async function listMembers(groupId: Id, o?: ReadOpts): Promise<Member[]> {
    return live(await db.members.where('groupId').equals(groupId).toArray(), o).sort((a, b) => a.joinOrder - b.joinOrder);
  }
  async function listExpenses(groupId: Id, o?: ReadOpts): Promise<Expense[]> {
    return live(await db.expenses.where('groupId').equals(groupId).toArray(), o).sort((a, b) => a.seq - b.seq);
  }
  async function listSettlements(groupId: Id, o?: ReadOpts): Promise<Settlement[]> {
    return live(await db.settlements.where('groupId').equals(groupId).toArray(), o);
  }
  /** Number of expenses that joining 'fromStart' would modify (for UI confirmation). */
  async function previewJoinFromStart(groupId: Id): Promise<number> {
    return joinFromStartImpact(await listExpenses(groupId), '__preview__').affected.length;
  }

  // ---- writes ----
  async function setDeleted<T extends Base>(table: { get(id: string): Promise<T | undefined>; put(r: T): Promise<unknown> }, id: Id, deleted: boolean, what: string) {
    await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
      const prev = await must(table.get(id), what);
      await table.put(touch(prev, { ...prev, deleted }));
    });
    emit();
  }

  async function memberOf(id: Id): Promise<Member> {
    return must(db.members.get(id), 'member');
  }

  /** Single source of truth for the currency lock: any expense row counts, soft-deleted included (they can be restored). */
  async function isCurrencyLockedTx(groupId: Id): Promise<boolean> {
    return (await db.expenses.where('groupId').equals(groupId).count()) > 0;
  }
  const isCurrencyLocked = isCurrencyLockedTx;

  const api = {
    async createGroup(input: { name: string; icon: string; color: string; currency: string }): Promise<Group> {
      const g: Group = { ...fresh(input), createdAt: Date.now() };
      await db.groups.add(g);
      emit();
      return g;
    },

    async updateGroup(id: Id, patch: Partial<Group>): Promise<void> {
      await db.transaction('rw', db.groups, db.expenses, async () => {
        const prev = await must(db.groups.get(id), 'group');
        const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => !PROTECTED.has(k))) as Partial<Group>;
        if (clean.currency !== undefined && clean.currency !== prev.currency
          && await isCurrencyLockedTx(id)) {
          throw new RepoError('CURRENCY_LOCKED', 'Cannot change currency of a group with expenses');
        }
        await db.groups.put(touch(prev, { ...prev, ...clean }));
      });
      emit();
    },

    /** Deletes a whole group: the group and all its members, expenses and settlements (soft, so it syncs). */
    async deleteGroup(id: Id): Promise<void> {
      await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
        const prev = await must(db.groups.get(id), 'group');
        const markAll = async <T extends Base & { groupId: Id }>(table: Table<T, Id>) => {
          for (const r of await table.where('groupId').equals(id).toArray()) {
            if (!r.deleted) await table.put(touch(r, { ...r, deleted: true }));
          }
        };
        await markAll(db.members);
        await markAll(db.expenses);
        await markAll(db.settlements);
        await db.groups.put(touch(prev, { ...prev, deleted: true }));
      });
      emit();
    },

    /**
     * Undoes deleteGroup: brings back the group and the records deleted together with it. Records
     * the user deleted on their own earlier (an expense removed days before) stay deleted: those
     * were marked well before the group, while deleteGroup marks everything within one moment.
     */
    async restoreGroup(id: Id): Promise<void> {
      await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
        const prev = await must(db.groups.get(id), 'group');
        if (!prev.deleted) return;
        const since = prev.updatedAt - RESTORE_WINDOW_MS;
        const unmark = async <T extends Base & { groupId: Id }>(table: Table<T, Id>) => {
          for (const r of await table.where('groupId').equals(id).toArray()) {
            if (r.deleted && r.updatedAt >= since) await table.put(touch(r, { ...r, deleted: false }));
          }
        };
        await unmark(db.members);
        await unmark(db.expenses);
        await unmark(db.settlements);
        await db.groups.put(touch(prev, { ...prev, deleted: false }));
      });
      emit();
    },

    /**
     * "Import backup": the user picked this file to get its trips back. Merges it like a sync, then
     * restores every trip of the file that is still deleted here (deleted after the file was made,
     * or already deleted inside the file). Returns the restored trips, so the UI can offer Undo.
     */
    async importBackup(s: Snapshot): Promise<Group[]> {
      await api.importSnapshot(s);
      const restored: Group[] = [];
      for (const id of new Set(s.groups.map((g) => g.id))) {
        const g = await db.groups.get(id);
        if (g?.deleted) {
          await api.restoreGroup(id);
          restored.push(g);
        }
      }
      return restored;
    },

    async addMember(groupId: Id, input: { name: string; phone?: string }, mode: 'now' | 'fromStart'): Promise<Member> {
      const member = await db.transaction('rw', db.groups, db.members, db.expenses, async () => {
        await must(db.groups.get(groupId), 'group');
        const existing = await db.members.where('groupId').equals(groupId).toArray();
        const joinOrder = existing.reduce((m, x) => Math.max(m, x.joinOrder), -1) + 1;
        const phone = input.phone !== undefined && input.phone.trim() !== '' ? normalizePhone(input.phone) : undefined;
        // Present "from the start" (joinedAt 0) when joining 'fromStart' or while the group has no
        // expenses at all (soft-deleted included): back-dated expenses then default to everyone.
        const noExpenses = (await db.expenses.where('groupId').equals(groupId).count()) === 0;
        const joinedAt = mode === 'fromStart' || noExpenses ? 0 : Date.now();
        const m: Member = {
          ...fresh({ groupId, name: input.name, joinOrder, joinedAt }),
          ...(phone !== undefined ? { phone } : {}),
        };
        await db.members.add(m);
        if (mode === 'fromStart') {
          const all = await db.expenses.where('groupId').equals(groupId).toArray();
          const { affected, updated } = joinFromStartImpact(all, m.id);
          const prevById = new Map(affected.map((e) => [e.id, e]));
          await db.expenses.bulkPut(updated.map((u) => touch(prevById.get(u.id)!, u)));
        }
        return m;
      });
      emit();
      return member;
    },

    async updateMember(id: Id, input: { name: string; phone?: string }): Promise<void> {
      await db.transaction('rw', db.members, async () => {
        const prev = await memberOf(id);
        const next: Member = { ...prev, name: input.name };
        delete next.phone;
        if (input.phone !== undefined && input.phone.trim() !== '') next.phone = normalizePhone(input.phone);
        await db.members.put(touch(prev, next));
      });
      emit();
    },

    async leaveMember(id: Id, at: number): Promise<void> {
      await db.transaction('rw', db.members, async () => {
        const prev = await memberOf(id);
        await db.members.put(touch(prev, { ...prev, leftAt: at }));
      });
      emit();
    },

    async rejoinMember(id: Id): Promise<void> {
      await db.transaction('rw', db.members, async () => {
        const prev = await memberOf(id);
        const next = { ...prev };
        delete next.leftAt;
        await db.members.put(touch(prev, next));
      });
      emit();
    },

    async deleteMember(id: Id): Promise<void> {
      await db.transaction('rw', db.members, db.expenses, db.settlements, async () => {
        const prev = await memberOf(id);
        const [es, ss] = await Promise.all([
          db.expenses.where('groupId').equals(prev.groupId).toArray(),
          db.settlements.where('groupId').equals(prev.groupId).toArray(),
        ]);
        if (!canHardDelete(id, es, ss)) throw new RepoError('MEMBER_HAS_RECORDS', 'Member has expenses or settlements');
        await db.members.put(touch(prev, { ...prev, deleted: true }));
      });
      emit();
    },

    async saveExpense(input: Omit<Expense, keyof Base | 'seq'> & { id?: Id }): Promise<Expense> {
      const saved = await db.transaction('rw', db.members, db.expenses, async () => {
        if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
          throw new RepoError('INVALID_EXPENSE', 'amountMinor must be a positive safe integer');
        }
        if (input.participantIds.length === 0) throw new RepoError('INVALID_EXPENSE', 'participants required');
        const { id, ...rest } = input;
        const prev = id !== undefined ? await db.expenses.get(id) : undefined;
        const members = await db.members.where('groupId').equals(input.groupId).toArray();
        // On an edit, people already on the stored expense stay allowed even if deleted since (e.g. a
        // synced delete): dropping them would silently re-split an earlier expense. Newly added
        // people must be live members.
        const same = prev && prev.groupId === input.groupId ? prev : undefined;
        const keptParts = new Set(same?.participantIds ?? []);
        const live = new Set(members.filter((m) => !m.deleted).map((m) => m.id));
        const known = new Set(members.map((m) => m.id));
        const payerOk = known.has(input.payerId) && (live.has(input.payerId) || same?.payerId === input.payerId);
        const partsOk = input.participantIds.every((p) => known.has(p) && (live.has(p) || keptParts.has(p)));
        if (!payerOk || !partsOk) {
          throw new RepoError('INVALID_EXPENSE', 'payer/participants must be members of the group');
        }
        if (prev) {
          const next = touch(prev, { ...prev, ...rest, seq: prev.seq });
          await db.expenses.put(next);
          return next;
        }
        const all = await db.expenses.where('groupId').equals(input.groupId).toArray();
        const seq = all.reduce((m, x) => Math.max(m, x.seq), -1) + 1;
        const e: Expense = { ...fresh({ ...rest, seq }), ...(id !== undefined ? { id } : {}) };
        await db.expenses.add(e);
        return e;
      });
      emit();
      return saved;
    },

    deleteExpense: (id: Id) => setDeleted(db.expenses, id, true, 'expense'),
    restoreExpense: (id: Id) => setDeleted(db.expenses, id, false, 'expense'),

    async addSettlement(input: Omit<Settlement, keyof Base>): Promise<Settlement> {
      const s: Settlement = fresh(input);
      await db.settlements.add(s);
      emit();
      return s;
    },
    deleteSettlement: (id: Id) => setDeleted(db.settlements, id, true, 'settlement'),
    restoreSettlement: (id: Id) => setDeleted(db.settlements, id, false, 'settlement'),

    /** Includes soft-deleted records (tombstones are needed for sync). */
    async exportSnapshot(): Promise<Snapshot> {
      return db.transaction('r', db.groups, db.members, db.expenses, db.settlements, async () => ({
        schema: 1 as const,
        groups: await db.groups.toArray(),
        members: await db.members.toArray(),
        expenses: await db.expenses.toArray(),
        settlements: await db.settlements.toArray(),
        exportedAt: Date.now(),
      }));
    },

    /**
     * Merge-then-write in one transaction. Only records that differ from local are written, and
     * hesba:changed is emitted only if something actually changed, so a sync that pulls
     * identical data does not trigger another upload (no sync loop).
     */
    async importSnapshot(s: Snapshot): Promise<void> {
      const changed = await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
        const local = await api.exportSnapshot();
        const merged = mergeSnapshots(local, s);
        let any = false;
        for (const k of ['groups', 'members', 'expenses', 'settlements'] as const) {
          const before = new Map((local[k] as Base[]).map((r) => [r.id, stable(r)]));
          const diff = (merged[k] as Base[]).filter((r) => before.get(r.id) !== stable(r));
          if (diff.length === 0) continue;
          any = true;
          await (db[k] as unknown as { bulkPut(r: Base[]): Promise<unknown> }).bulkPut(diff);
        }
        return any;
      });
      if (changed) emit();
    },
  };

  return { ...api, getSetting, setSetting, getDeviceId, listGroups, getGroup, listMembers, listExpenses, listSettlements, previewJoinFromStart, isCurrencyLocked };
}

export type Repo = ReturnType<typeof createRepo>;

const def = createRepo(db);
export const repo = def;
export const {
  getSetting, setSetting, getDeviceId, listGroups, getGroup, listMembers, listExpenses, listSettlements, previewJoinFromStart, isCurrencyLocked,
} = def;


function stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return '{' + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
  }
  return JSON.stringify(v) ?? 'null';
}

```

## app/src/data/sync.ts

```ts
import { mergeSnapshots, type Snapshot } from '../core/merge';
import type { Repo } from './repo';

export interface Subscribable<T> {
  get(): T;
  subscribe(fn: (v: T) => void): () => void;
}

/** Tiny observable value used for sync state and the signed-in flag. */
export function createStore<T>(initial: T): Subscribable<T> & { set(v: T): void } {
  let value = initial;
  const fns = new Set<(v: T) => void>();
  return {
    get: () => value,
    set(v) {
      if (Object.is(v, value)) return;
      value = v;
      fns.forEach((fn) => fn(v));
    },
    subscribe(fn) {
      fns.add(fn);
      return () => { fns.delete(fn); };
    },
  };
}

export interface RemoteStore {
  read(): Promise<Snapshot | null>;
  write(s: Snapshot): Promise<void>;
  /** Forget any cached remote identity (e.g. file id) after sign-out / account change. */
  reset?(): void;
}

/** An HTTP-level failure from the remote store. status 401/403 means the Google session is gone. */
export class RemoteError extends Error {
  status: number;
  constructor(status: number, message?: string) {
    super(message ?? `Remote error ${status}`);
    this.name = 'RemoteError';
    this.status = status;
  }
}

export type SyncState = 'idle' | 'syncing' | 'ok' | 'offline' | 'needsLogin' | 'error';

class InvalidRemoteError extends Error {
  constructor() {
    super('Remote data is not a valid Hesba snapshot');
    this.name = 'InvalidRemoteError';
  }
}

const COLLECTIONS = ['groups', 'members', 'expenses', 'settlements'] as const;

const isRecord = (r: unknown): boolean => {
  if (r === null || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  return typeof o.id === 'string' && o.id !== ''
    && typeof o.updatedAt === 'number' && Number.isFinite(o.updatedAt)
    && typeof o.rev === 'number' && Number.isFinite(o.rev)
    && typeof o.deleted === 'boolean';
};

/** Shape check for data coming from outside (Drive, backup files) before it is allowed near the local database. */
export function isValidSnapshot(x: unknown): x is Snapshot {
  if (x === null || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  if (o.schema !== 1) return false;
  if (typeof o.exportedAt !== 'number' || !Number.isFinite(o.exportedAt)) return false;
  return COLLECTIONS.every((k) => Array.isArray(o[k]) && (o[k] as unknown[]).every(isRecord));
}

export function classifyError(err: unknown): SyncState {
  if (err instanceof RemoteError) {
    if (err.status === 401 || err.status === 403) return 'needsLogin';
    return err.status === 0 ? 'offline' : 'error';
  }
  if (err instanceof TypeError) return 'offline'; // fetch rejects with TypeError when the network is down
  return 'error';
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const emptySnapshot = (): Snapshot => ({ schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 0 });

export function createSync(store: RemoteStore, repo: Repo): { syncNow(): Promise<void>; state$: Subscribable<SyncState> } {
  const state = createStore<SyncState>('idle');

  async function run(): Promise<void> {
    if (isOffline()) { state.set('offline'); return; }
    state.set('syncing');
    try {
      const remote = await store.read();
      if (remote !== null && !isValidSnapshot(remote)) throw new InvalidRemoteError();
      const local = await repo.exportSnapshot();
      const merged = mergeSnapshots(local, remote ?? emptySnapshot());
      await repo.importSnapshot(merged);
      await store.write(merged);
      await repo.setSetting('lastSyncAt', Date.now());
      state.set('ok');
    } catch (err) {
      state.set(isOffline() ? 'offline' : classifyError(err));
    }
  }

  // Runs never overlap; any number of calls during a run collapse into one follow-up run.
  let running: Promise<void> | null = null;
  let queued: Promise<void> | null = null;
  function start(): Promise<void> {
    const p: Promise<void> = run().finally(() => { if (running === p) running = null; });
    running = p;
    return p;
  }
  function syncNow(): Promise<void> {
    if (!running) return start();
    queued ??= running.then(() => { queued = null; return start(); });
    return queued;
  }

  return { syncNow, state$: state };
}

```

## app/src/data/syncService.ts

```ts
import { activeProvider$, completeCloudRedirect, loadActiveProvider, providerById, type RedirectOutcome } from './cloud';
import { changeBus, repo } from './repo';
import { createSync, RemoteError, type RemoteStore } from './sync';

/** Forwards to the store of whichever cloud service is active on this device. */
const current = () => {
  const p = providerById(activeProvider$.get());
  if (!p) throw new RemoteError(401, 'no cloud service connected');
  return p.store;
};
const store: RemoteStore = {
  read: () => current().read(),
  write: (s) => current().write(s),
  reset: () => providerById(activeProvider$.get())?.store.reset?.(),
};
const sync = createSync(store, repo);

export const syncState$ = sync.state$;
export const DEBOUNCE_MS = 3000;

/** Runs a sync only when a configured cloud service is connected on this device. */
export async function syncIfEnabled(): Promise<void> {
  const p = providerById(activeProvider$.get());
  if (!p?.configured()) return;
  await sync.syncNow();
}

/** Manual trigger (button, right after sign-in). */
export const syncNow = (): Promise<void> => sync.syncNow();

/**
 * Wires the automatic triggers: app open, debounced local changes, network return. First finishes
 * a Dropbox sign-in that just came back (onRedirect gets its outcome). Returns a cleanup.
 */
export function startSync(onRedirect?: (r: RedirectOutcome) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onChange = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncIfEnabled(), DEBOUNCE_MS);
  };
  const onOnline = () => void syncIfEnabled();
  changeBus.addEventListener('hesba:changed', onChange);
  window.addEventListener('online', onOnline);
  void (async () => {
    const r = await completeCloudRedirect().catch(() => null);
    if (r) onRedirect?.(r);
    await loadActiveProvider();
    await syncIfEnabled();
  })();
  return () => {
    clearTimeout(timer);
    changeBus.removeEventListener('hesba:changed', onChange);
    window.removeEventListener('online', onOnline);
  };
}

```

## app/src/export/download.ts

```ts
/** Shares the file via the native share sheet when possible (iPhone), else triggers a download. */
export async function shareOrDownload(blob: Blob, fileName: string): Promise<void> {
  const file = new File([blob], fileName, { type: blob.type });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return; // user closed the sheet
      // Any other failure: fall back to a plain download.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

```

## app/src/export/excel.ts

```ts
import ExcelJS from 'exceljs';
import { currencyDecimals } from '../core/money';
import type { Category, Expense, Group, Member, Settlement } from '../core/types';
import { deriveFinance } from '../ui/balances/finance';

type Lang = 'ar' | 'en';

const L = {
  ar: {
    expenses: 'المصاريف', balances: 'الأرصدة', settlement: 'التسوية', members: 'الأفراد',
    date: 'التاريخ', description: 'الوصف', category: 'التصنيف', payer: 'الدافع', amount: 'المبلغ',
    participants: 'المشاركون', forAll: 'للجميع', yes: 'نعم', no: 'لا', total: 'الإجمالي',
    member: 'الفرد', paid: 'دفع', share: 'نصيبه', sent: 'حوّل', received: 'استلم', net: 'الصافي',
    suggested: 'التحويلات المطلوبة للتسوية', completed: 'تحويلات تمت', from: 'من', to: 'إلى', note: 'ملاحظة',
    name: 'الاسم', phone: 'الهاتف', joined: 'تاريخ الانضمام', left: 'تاريخ المغادرة', deleted: 'محذوف',
    categories: { food: 'الطعام', lodging: 'السكن', transport: 'المواصلات', fuel: 'الوقود', groceries: 'التموين', activities: 'الأنشطة', other: 'أخرى' } as Record<Category, string>,
  },
  en: {
    expenses: 'Expenses', balances: 'Balances', settlement: 'Settlement', members: 'Members',
    date: 'Date', description: 'Description', category: 'Category', payer: 'Payer', amount: 'Amount',
    participants: 'Participants', forAll: 'For all', yes: 'Yes', no: 'No', total: 'Total',
    member: 'Member', paid: 'Paid', share: 'Share', sent: 'Sent', received: 'Received', net: 'Net',
    suggested: 'Transfers to settle up', completed: 'Completed settlements', from: 'From', to: 'To', note: 'Note',
    name: 'Name', phone: 'Phone', joined: 'Joined', left: 'Left', deleted: 'deleted',
    categories: { food: 'Food', lodging: 'Lodging', transport: 'Transport', fuel: 'Fuel', groceries: 'Groceries', activities: 'Activities', other: 'Other' } as Record<Category, string>,
  },
} as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` in local time. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `Hesba-<group name>-<YYYY-MM-DD>.xlsx` with characters invalid in file names replaced. */
export function workbookFileName(groupName: string, date: Date): string {
  const safe = groupName.replace(/[\\/:*?"<>|]/g, '-').trim() || 'group';
  return `Hesba-${safe}-${isoDate(date)}.xlsx`;
}

/** A Date whose UTC fields equal the local wall-clock fields (Excel stores dates without a zone). */
const wallClock = (ms: number): Date => {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()));
};
const DATE_FMT = 'yyyy-mm-dd hh:mm';

export async function buildWorkbook(
  group: Group, members: Member[], expenses: Expense[], settlements: Settlement[], lang: Lang,
): Promise<Blob> {
  const l = L[lang];
  const dec = currencyDecimals(group.currency);
  const numFmt = dec === 0 ? '0' : `0.${'0'.repeat(dec)}`;
  const major = (minor: number) => minor / 10 ** dec;

  const liveExpenses = expenses.filter((e) => !e.deleted);
  const liveSettlements = settlements.filter((s) => !s.deleted);
  const liveMembers = members.filter((m) => !m.deleted);
  const finance = deriveFinance(members, liveExpenses, liveSettlements);
  const nameOf = (id: string) => {
    const n = finance.names.get(id) ?? '';
    return finance.deletedIds.has(id) ? `${n} (${l.deleted})` : n;
  };

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hesba';
  const rtl = lang === 'ar';
  const sheet = (name: string) => {
    const ws = wb.addWorksheet(name, { views: [{ rightToLeft: rtl, state: 'frozen', ySplit: 1 }] });
    return ws;
  };
  const boldRow = (ws: ExcelJS.Worksheet, n: number) => {
    ws.getRow(n).font = { bold: true };
    ws.getRow(n).alignment = { vertical: 'middle', horizontal: rtl ? 'right' : 'left' };
  };
  const widths = (ws: ExcelJS.Worksheet, w: number[]) => w.forEach((x, i) => { ws.getColumn(i + 1).width = x; });
  const moneyCols = (ws: ExcelJS.Worksheet, cols: number[]) => cols.forEach((c) => { ws.getColumn(c).numFmt = numFmt; });

  // ---- Expenses ----
  const ex = sheet(l.expenses);
  ex.addRow([l.date, l.description, l.category, l.payer, l.amount, l.participants, l.forAll]);
  boldRow(ex, 1);
  widths(ex, [18, 28, 14, 16, 14, 40, 10]);
  for (const e of liveExpenses) {
    ex.addRow([
      wallClock(e.occurredAt), e.description, l.categories[e.category], nameOf(e.payerId), major(e.amountMinor),
      e.participantIds.map(nameOf).join(lang === 'ar' ? '، ' : ', '), e.forAll ? l.yes : l.no,
    ]);
  }
  ex.getColumn(1).numFmt = DATE_FMT;
  moneyCols(ex, [5]);
  const totalRow = ex.addRow([l.total, '', '', '', major(liveExpenses.reduce((s, e) => s + e.amountMinor, 0)), '', '']);
  totalRow.font = { bold: true };
  totalRow.getCell(5).numFmt = numFmt;

  // ---- Balances ----
  const bs = sheet(l.balances);
  bs.addRow([l.member, l.paid, l.share, l.sent, l.received, l.net]);
  boldRow(bs, 1);
  widths(bs, [22, 14, 14, 14, 14, 14]);
  for (const b of finance.balances) {
    bs.addRow([nameOf(b.memberId), major(b.paid), major(b.share), major(b.sent), major(b.received), major(b.net)]);
  }
  moneyCols(bs, [2, 3, 4, 5, 6]);
  const sum = (k: 'paid' | 'share' | 'sent' | 'received' | 'net') => major(finance.balances.reduce((s, b) => s + b[k], 0));
  const sumRow = bs.addRow([l.total, sum('paid'), sum('share'), sum('sent'), sum('received'), sum('net')]);
  sumRow.font = { bold: true };
  for (let c = 2; c <= 6; c++) sumRow.getCell(c).numFmt = numFmt;

  // ---- Settlement: suggested, then completed ----
  const st = sheet(l.settlement);
  widths(st, [22, 22, 14, 18, 30]);
  st.addRow([l.suggested]);
  boldRow(st, 1);
  st.addRow([l.from, l.to, l.amount]);
  boldRow(st, 2);
  for (const t of finance.transfers) {
    const r = st.addRow([nameOf(t.fromId), nameOf(t.toId), major(t.amountMinor)]);
    r.getCell(3).numFmt = numFmt;
  }
  st.addRow([]);
  const completedTitle = st.addRow([l.completed]);
  completedTitle.font = { bold: true };
  const completedHead = st.addRow([l.from, l.to, l.amount, l.date, l.note]);
  completedHead.font = { bold: true };
  for (const s of liveSettlements) {
    const r = st.addRow([nameOf(s.fromId), nameOf(s.toId), major(s.amountMinor), wallClock(s.occurredAt), s.note ?? '']);
    r.getCell(3).numFmt = numFmt;
    r.getCell(4).numFmt = DATE_FMT;
  }

  // ---- Members ----
  const ms = sheet(l.members);
  ms.addRow([l.name, l.phone, l.joined, l.left]);
  boldRow(ms, 1);
  widths(ms, [24, 18, 18, 18]);
  for (const m of liveMembers) {
    // joinedAt 0 means "from the start of the trip": show the group's creation date.
    ms.addRow([m.name, m.phone ?? '', wallClock(Math.max(m.joinedAt, group.createdAt)), m.leftAt === undefined ? '' : wallClock(m.leftAt)]);
  }
  ms.getColumn(3).numFmt = DATE_FMT;
  ms.getColumn(4).numFmt = DATE_FMT;
  // Phone numbers start with '+': keep them as left-to-right text.
  ms.getColumn(2).alignment = { horizontal: 'left' };

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

```

## app/src/guide/GuidePage.tsx

```tsx
import { Fragment, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { intlLocale } from '../core/money';
import { Card } from '../ui/components/Card';
import { StaggerItem, StaggerList } from '../ui/components/StaggerList';
import { PageHeader } from '../ui/pages/PageHeader';
import ar from './ar.md?raw';
import en from './en.md?raw';
import { inlineRuns, parseGuide, type Block } from './markdown';

const SOURCES = { ar, en } as const;

function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineRuns(text).map((r, i) => (r.bold ? <strong key={i} className="font-semibold text-ink">{r.text}</strong> : <Fragment key={i}>{r.text}</Fragment>))}
    </>
  );
}

function BlockView({ block }: { block: Block }): ReactNode {
  switch (block.type) {
    case 'h3':
      return <h3 className="mt-4 mb-1.5 font-semibold text-accent-2">{block.text}</h3>;
    case 'p':
      return <p className="my-2 leading-7 text-ink/90"><Inline text={block.text} /></p>;
    case 'ul':
      return (
        <ul className="my-2 list-disc space-y-1.5 ps-5 leading-7 text-ink/90 marker:text-accent">
          {block.items.map((it, i) => <li key={i}><Inline text={it} /></li>)}
        </ul>
      );
    case 'ol':
      return (
        <ol className="my-2 list-decimal space-y-1.5 ps-5 leading-7 text-ink/90 marker:font-semibold marker:text-accent">
          {block.items.map((it, i) => <li key={i}><Inline text={it} /></li>)}
        </ol>
      );
  }
}

export function GuidePage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const doc = useMemo(() => parseGuide(SOURCES[lang]), [lang]);

  // Not a hash link: the app uses a hash router, so jump by scrolling instead.
  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.getElementById(`guide-${id}`);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <>
      <PageHeader title={t('guide.title')} subtitle={t('guide.subtitle')} />
      <nav aria-label={t('guide.contents')} className="mb-4">
        <Card>
          <h2 className="mb-2 font-semibold">{t('guide.contents')}</h2>
          <ol className="grid gap-1 text-sm">
            {doc.sections.map((s, i) => (
              <li key={s.id}>
                <a href={`#guide-${s.id}`} onClick={jump(s.id)}
                  className="flex gap-2 rounded-lg px-2 py-1.5 text-muted transition-colors hover:bg-card-2 hover:text-ink">
                  <span className="tabular w-6 shrink-0 text-accent">{(i + 1).toLocaleString(intlLocale(lang))}</span>
                  <span>{s.title}</span>
                </a>
              </li>
            ))}
          </ol>
        </Card>
      </nav>
      <StaggerList as="div" className="grid gap-4" key={lang}>
        {doc.sections.map((s) => (
          <StaggerItem as="div" key={s.id}>
            <Card>
              <section id={`guide-${s.id}`} aria-labelledby={`guide-h-${s.id}`} className="scroll-mt-20">
                <h2 id={`guide-h-${s.id}`} className="mb-1 text-xl font-bold">{s.title}</h2>
                {s.blocks.map((b, i) => <BlockView key={i} block={b} />)}
              </section>
            </Card>
          </StaggerItem>
        ))}
      </StaggerList>
    </>
  );
}

```

## app/src/guide/ar.md

```markdown
# دليل المستخدم

## البدء وتثبيت البرنامج

حسبة برنامج لتقسيم المصاريف المشتركة بالتساوي بين أفراد مجموعة، مثل رحلة أو ديوانية. يعمل بلا إنترنت، ويحفظ بياناتك على جهازك.

**الأسهل:** اضغط **ثبّت التطبيق** في الصفحة الرئيسية، أو من **الإعدادات** ثم **التطبيق**. على أندرويد والكمبيوتر تظهر نافذة التثبيت مباشرة، وعلى الآيفون تظهر الخطوات بالصور. وتفصيلها:

### على الآيفون (Safari)
1. افتح رابط البرنامج في **Safari** (وليس في متصفح آخر).
2. اضغط زر **المشاركة** في أسفل الشاشة.
3. اختر **إضافة إلى الشاشة الرئيسية**، ثم **إضافة**.
4. افتح حسبة من أيقونتها على الشاشة الرئيسية، فتعمل كتطبيق كامل الشاشة.

### على أندرويد (Chrome)
1. افتح رابط البرنامج في **Chrome**.
2. اضغط **ثبّت التطبيق** في البرنامج، أو افتح قائمة المتصفح (النقاط الثلاث) واختر **تثبيت التطبيق**.
3. اضغط **تثبيت**، فتظهر أيقونة حسبة مع تطبيقاتك.

### على ويندوز (Edge أو Chrome)
1. افتح رابط البرنامج في **Edge**.
2. اضغط أيقونة **تثبيت التطبيق** في شريط العنوان، أو القائمة ثم **التطبيقات** ثم **تثبيت هذا الموقع كتطبيق**.
3. اضغط **تثبيت**، فتظهر حسبة في قائمة ابدأ وعلى سطح المكتب.

بعد أول فتح يعمل البرنامج حتى بلا إنترنت.

### مشاركة البرنامج مع أصحابك
من **الإعدادات** ثم **التطبيق** اضغط **شارك التطبيق**: يظهر رمز QR يمسحه صاحبك بكاميرا جواله، مع أزرار لإرسال الرابط عبر واتساب أو نسخه. كل شخص يحصل على نسخته الخاصة، ولا يرى أحد بيانات غيره.

## إنشاء مجموعة

1. من الصفحة الرئيسية اضغط **مجموعة جديدة**.
2. اكتب الاسم، واختر الأيقونة واللون.
3. اختر **العملة**. تُختار مرة واحدة ولا تتغير بعد تسجيل أول مصروف.
4. اضغط **إنشاء**.

لكل مجموعة ثلاثة تبويبات: **المصاريف** و**الأرصدة** و**التسوية**. وإذا انتهت الرحلة وتمت التسوية فيمكنك **أرشفة المجموعة** من شاشة تعديلها، فتبقى محفوظة في قسم المؤرشفة.

**حذف مجموعة:** اسحب بطاقتها في الصفحة الرئيسية إلى اليمين واضغط **حذف**، أو افتحها واضغط **تعديل المجموعة** ثم **حذف المجموعة**. تُحذف من كل أجهزتك المتزامنة، ويمكنك استرجاعها متى شئت من **الإعدادات ← الرحلات المحذوفة**.

## الأفراد

من داخل المجموعة اضغط **الأفراد** ثم **إضافة فرد**. الاسم مطلوب، ورقم الهاتف اختياري. إن كتبت الرقم بلا مفتاح دولة يُضاف **+965** تلقائياً.

**الرقم من جهات الاتصال:** على أندرويد اضغط زر جهات الاتصال بجانب حقل الرقم واختر الاسم، فيُملأ الاسم والرقم معاً. وعلى الآيفون المس حقل الرقم ثم اضغط **AutoFill Contact** فوق لوحة المفاتيح واختر الاسم.

- **الانضمام من الآن أو من البداية:** إذا كانت في المجموعة مصاريف سابقة، يسألك البرنامج عند إضافة فرد جديد. **من الآن** يعني أنه يشارك في المصاريف الجديدة فقط ولا يتغير شيء قبلها. **من البداية** يعني أنه يُضاف إلى المصاريف السابقة التي سُجّلت "للجميع"، وتُعاد أنصبتها. المصاريف التي خُصصت لأفراد معينين لا تتغير. وتظهر لك شاشة تؤكد عدد المصاريف المتأثرة قبل التنفيذ.
- **المغادرة:** لا تمسح بياناته. يبقى الفرد بكل ما له وما عليه ويظهر في الأرصدة والتسوية، لكنه لا يُحدَّد تلقائياً في المصاريف الجديدة. ويمكنك **إعادته** في أي وقت.
- **الحذف:** مسموح فقط لفرد ليس له أي مصروف أو تحويل. إن كان له سجل يمنعك البرنامج ويقترح المغادرة بدلاً من الحذف.

## إضافة مصروف

اضغط الزر **+** العائم داخل المجموعة.

1. اكتب **المبلغ** بلوحة الأرقام. تقبل الأرقام العربية والإنجليزية والفاصلة العربية، مثل ١٢٫٥٠٠.
2. اختر **من دفع**. يمكن أن يكون الدافع ليس من المشاركين، أي أنه دفع عن غيره.
3. اكتب **الوصف** واختر **التصنيف** (أكل، سكن، مواصلات، وقود، بقالة، أنشطة، أخرى).
4. حدّد **المشاركين**. يكون كل الأفراد النشطين محددين افتراضياً، وتضغط على الاسم لإلغاء تحديده. ويظهر لك نصيب كل واحد فوراً.
5. عدّل **التاريخ والوقت** إن لزم، ثم **حفظ**.

لا يُقبل مبلغ صفر أو سالب، ولا مصروف بلا مشاركين.

لتعديل مصروف اضغط عليه في القائمة. **حذف المصروف** يظهر معه شريط **تراجع** لبضع ثوانٍ لاسترجاعه. وإذا عدّلت مصروفاً قديماً بعد تسجيل تسويات فتُعاد الأرصدة، وتبقى التحويلات المسجلة كما هي، فلا تظهر إلا تحويلات جديدة للفرق فقط.

## كيف يُحسب الفلس الزائد

كل المبالغ تُحسب بأصغر وحدة للعملة (الفلس في الدينار الكويتي) بأعداد صحيحة بلا كسور، فيتطابق مجموع الأنصبة مع المبلغ المدفوع **حتى آخر فلس**.

إذا لم ينقسم المبلغ على عدد المشاركين بالتساوي، يتبقى فلس أو أكثر. هذه الفلوس الزائدة توزَّع **بالدور** حسب رقم المصروف في المجموعة، فلا يتحمل الفلس الزائد الشخص نفسه دائماً.

**مثال:** مصروف قيمته 10.000 د.ك على 3 أفراد (علي، سارة، عمر بترتيب انضمامهم):
- النصيب الأساسي 3.333، ويتبقى فلس واحد.
- المصروف الأول: يأخذ علي الفلس الزائد، فتكون الأنصبة 3.334 و3.333 و3.333.
- المصروف الثاني: تأخذه سارة، والثالث: يأخذه عمر، والرابع: يعود إلى علي، وهكذا.
- المجموع دائماً 10.000 بالضبط.

وإذا تبقى أكثر من فلس، تأخذ كل واحد من المشاركين المتتالين فلساً، بدءاً من صاحب الدور.

## الأرصدة

تبويب **الأرصدة** يعرض لكل فرد: ما **دفعه**، و**نصيبه** من المصاريف، والصافي، مع شريط مرئي.

- الصافي **الموجب** يعني أن له مبلغاً عند الآخرين.
- الصافي **السالب** يعني أن عليه مبلغاً.
- مجموع صافي كل الأفراد صفر دائماً.

الصافي = ما دفعه − مجموع أنصبته + ما حوّله لغيره − ما استلمه من غيره. أي أنك عندما تحوّل مبلغاً ينقص ما عليك، وعندما تستلم مبلغاً ينقص ما لك. ولا تُخزَّن الأرصدة، بل تُحسب كل مرة من المصاريف والتسويات، فتبقى دقيقة بعد أي تعديل.

## التسوية وتسجيل التحويل

تبويب **التسوية** يقترح أقل عدد ممكن من التحويلات (لا يزيد على عدد الأفراد ناقص واحد) ليصبح كل فرد قد تحمّل نصيبه بالضبط، مثل "علي يحوّل لسارة كذا".

- بعد أن يتم التحويل فعلاً بين الأفراد (خارج البرنامج) اضغط **تم التحويل** ليُسجَّل، فتتحدث الأرصدة.
- **تحويل جزئي:** اضغط **تسجيل تحويل**، واختر من ومن إلى، واكتب مبلغاً أقل من المطلوب. يُسجَّل ما دُفع، ويبقى الباقي مطلوباً.
- إذا كان المبلغ أكبر من المستحق ينبهك البرنامج ويطلب تأكيد الحفظ، فهو مسموح لكنه تنبيه.
- التحويلات المسجلة تظهر في **تحويلات تمت**، ويمكن حذف أي تحويل أخطأت تسجيله.

## واتساب

في تبويب **الأرصدة** يظهر لكل فرد زر **واتساب**، يفتح واتساب برسالة جاهزة بلغة البرنامج تتضمن ما دفعه ونصيبه وما له أو عليه ولمن يحوّل. إن لم يكن للفرد رقم هاتف يفتح واتساب لتختار جهة الاتصال بنفسك.

وزر **مشاركة الملخص** يجهز رسالة عامة للمجموعة بالإجمالي والأرصدة والتحويلات المطلوبة للتسوية.

## التصدير: Excel وPDF

من داخل المجموعة اضغط **التقرير**. تجد صفحة منسقة بالمصاريف والأرصدة والتحويلات، وزرين:

- **تصدير Excel:** ملف بأوراق المصاريف والأرصدة والتسوية والأفراد، بتنسيق عربي من اليمين إلى اليسار.
- **حفظ PDF:** يفتح نافذة الطباعة، واختر منها الحفظ كملف PDF.

**على الآيفون:** اضغط **حفظ PDF**، ثم شارك الصفحة من قائمة المشاركة واختر **طباعة** أو **حفظ في الملفات**. وملف Excel: شاركه واختر **حفظ في الملفات**.

## المزامنة والنسخ الاحتياطي

من **الإعدادات** ثم **المزامنة والنسخ الاحتياطي**.

**المزامنة السحابية:** اختر خدمتك: **Google Drive** أو **Dropbox**. عند الضغط على أي خدمة تظهر خطوات الربط بالتفصيل وزر الربط في أسفلها. سجّل الدخول مرة على كل جهاز بنفس الحساب. يحفظ البرنامج كل رحلة في ملف مستقل باسمها وتاريخ إنشائها، داخل مجلد خاص به في حسابك أنت (مجلد Hesba في «ملفاتي» على Google Drive، وApps/Hesba في Dropbox)، ولا يرى بقية ملفاتك. تتم المزامنة عند فتح البرنامج، وبعد كل تعديل، وبزر **زامن الآن**. وتظهر حالتها في الأيقونة بالشريط العلوي.

- **الدمج سجلاً بسجل:** يؤخذ من كل سجل الأحدث تعديلاً، فلا تُستبدل بيانات أحدث بأقدم، حتى لو عدّلت على جهازين بلا إنترنت. والمحذوف يبقى محذوفاً على كل الأجهزة حتى تسترجعه.
- بلا إنترنت: كل شيء يعمل، والمزامنة تنتظر.
- إذا انتهت الجلسة (في Google كل ساعة تقريباً) تصير أيقونة المزامنة في الشريط العلوي حمراء: **اضغط عليها** وسجّل الدخول لتستأنف المزامنة. وبياناتك على هذا الجهاز محفوظة في هذه الأثناء.
- إذا مسحت بيانات المتصفح أو غيّرت جهازك، اربط نفس الخدمة بالحساب نفسه فتعود بياناتك.
- **الاسترداد يدوياً:** لكل رحلة ملف ظاهر في مجلد البرنامج باسم الرحلة وتاريخ إنشائها، مثل `سفر - 2026-12-08.json`، وكل ملف نسخة كاملة لتلك الرحلة. نزّله من Google Drive أو Dropbox، ثم في حسبة اضغط **استيراد نسخة** واختره. يُدمج مع بياناتك ولا يمسح شيئاً.
- **استرجاع رحلة محذوفة:** الرحلة المحذوفة لا تضيع. افتح **الإعدادات ← الرحلات المحذوفة** واضغط **استرجاع** بجانبها، فتعود بأعضائها ومصاريفها على كل أجهزتك. أو استورد ملف الرحلة عبر **استيراد نسخة**، فتعود رحلاته المحذوفة مباشرة، ويظهر زر **تراجع** لإلغاء ذلك.
- الرحلات المحذوفة تُحفظ في الملف `hesba-deleted.json` لتعرف أجهزتك الأخرى بالحذف، فلا تحذفه من المجلد.
- إذا طلب منك Dropbox تسجيل الدخول من جديد بعد تحديث، فسجّل الدخول مرة واحدة وتستمر المزامنة، فبعض التحديثات تحتاج صلاحية إضافية.
- لتغيير الخدمة: اضغط **فصل الخدمة** ثم اختر الخدمة الأخرى. بياناتك تبقى على الجهاز وتُرفع للخدمة الجديدة.

**نسخة احتياطية يدوية:**
- **تصدير نسخة كاملة:** يحفظ كل بياناتك في ملف JSON.
- **استيراد نسخة:** يدمج الملف مع بياناتك بالطريقة نفسها، **ولا يمسح أي شيء** أبداً، ويعيد رحلات الملف إن كانت محذوفة.

## الإعدادات

صفحة **الإعدادات** (أيقونة الإعدادات في الشريط العلوي) فيها بالترتيب:
- **اللغة:** عربي أو English.
- **المظهر:** داكن أو فاتح أو تلقائي يتبع إعداد جهازك.
- **التطبيق:** تثبيت حسبة على جهازك، ومشاركتها مع أصحابك.
- **المزامنة والنسخ الاحتياطي** (انظر القسم السابق).
- **الرحلات المحذوفة:** استرجاع أي رحلة حذفتها.
- **القفل بالرقم السري** (انظر القسم التالي).
- **التواصل:** مراسلتنا بالبريد أو نسخ عنوانه.
- وفي الأسفل: **سياسة الخصوصية**، ثم رقم الإصدار (مثل **V 1.0**) وتحته يوم وتاريخ صدوره.

## القفل بالرقم السري

من **الإعدادات** ثم **القفل بالرقم السري**.

- **تعيين رقم سري:** من 4 إلى 6 أرقام. يُطلب عند فتح البرنامج، وبعد أن يبقى في الخلفية دقيقتين أو أكثر.
- **تغيير الرقم:** يطلب الرقم الحالي. **إزالة الرقم** تطلب الرقم الحالي كذلك. وزر **قفل الآن** يقفل فوراً.
- بعد 5 محاولات خاطئة يُضاف انتظار 30 ثانية، ويزداد مع تكرار الخطأ.
- الرقم يُحفظ مُجزّأً على الجهاز لا كنص. وهو **قفل للشاشة وليس تشفيراً للبيانات**.

**نسيت الرقم؟** اضغط "نسيت الرقم" في شاشة القفل:
- إذا كانت المزامنة السحابية مفعّلة على الجهاز: سجّل الدخول إلى خدمتك من جديد فيُمسح الرقم، وبياناتك كما هي.
- إذا لم تكن مفعّلة: لا يمكن إعادة التعيين إلا **بحذف بيانات هذا الجهاز كلها**. يظهر تحذير صريح، ويُطلب منك كتابة كلمة تأكيد. لا تفعل ذلك إلا إذا كانت لديك نسخة احتياطية أو بيانات في حسابك السحابي.

## الأسئلة الشائعة

### هل يعمل البرنامج بلا إنترنت؟
نعم. تسجيل المصاريف وكل الحسابات تعمل بلا إنترنت. المزامنة وحدها تنتظر عودة الاتصال.

### هل يرى أحد بياناتي؟
لا. البيانات على جهازك وفي مجلد خاص بالبرنامج داخل حسابك السحابي أنت. لا يوجد خادم لحسبة، ولا تتبع ولا إحصائيات. وتجد **سياسة الخصوصية** في أسفل صفحة الإعدادات.

### ظهر فرق فلس واحد، هل هذا خطأ؟
لا. الفلس الزائد يوزَّع بالدور على المشاركين، ومجموع الأنصبة يساوي المبلغ بالضبط. راجع قسم "كيف يُحسب الفلس الزائد".

### أضفت فرداً متأخراً، كيف أعدّل الحسابات؟
اختر **من البداية** ليشارك في المصاريف السابقة المسجلة للجميع، أو **من الآن** ليشارك في الجديدة فقط.

### غادر فرد، هل تضيع حساباته؟
لا. يبقى بكل ما له وما عليه ويظهر في التسوية، ويُستبعد فقط من المصاريف الجديدة.

### أريد تغيير عملة المجموعة
لا يمكن بعد تسجيل أول مصروف. أنشئ مجموعة جديدة بالعملة المطلوبة.

### لا أستطيع حذف فرد
الحذف مسموح فقط لمن ليس له مصروف أو تحويل. استخدم **مغادرة** بدلاً منه.

### غيّرت الجهاز أو مُسحت بياناتي
اربط نفس الخدمة السحابية بالحساب نفسه في **الإعدادات** فتعود البيانات. أو استورد النسخة الاحتياطية التي صدّرتها.

### كيف أحصل على آخر إصدار من حسبة؟
تلقائياً. عند فتح البرنامج يتحقق من وجود إصدار جديد ويُنزّله في الخلفية، ثم تظهر في الأعلى رسالة **إصدار جديد من حسبة جاهز**. اضغط **تحديث الآن** فيُعاد تحميل البرنامج في ثانية، أو **لاحقاً** فيعمل الإصدار الجديد في المرة القادمة التي تفتح فيها البرنامج. التحديث لا يمس بياناتك، ولا يظهر أثناء إدخال مصروف حتى لا يضيع ما تكتبه.

### أين أرى رقم الإصدار؟
في أسفل صفحة **الإعدادات**: رقم الإصدار (مثل **V 1.0**) وتحته يوم وتاريخ صدوره، مثل «صدر في يوم الثلاثاء 2026/12/08».

### أريد حذف حسبة من الآيفون وإضافتها من جديد
حذف البرنامج من الشاشة الرئيسية في الآيفون **يحذف بياناته من الجهاز** معه. لذلك قبل الحذف: افتح **الإعدادات** واضغط **زامن الآن** حتى تظهر «متزامن»، أو صدّر **نسخة كاملة**. بعد إضافته من Safari من جديد اربط نفس الخدمة السحابية بالحساب نفسه فتعود رحلاتك، أو استورد النسخة. وهذه أيضاً طريقة تغيير أيقونة حسبة على الآيفون إن تغيّر تصميمها، لأن الآيفون يحفظ الأيقونة لحظة الإضافة.

### كيف أتواصل معكم؟
للأسئلة والملاحظات راسلنا على البريد hsnalsarraf@hotmail.com، أو من **الإعدادات ← التواصل** اضغط **راسلنا بالبريد**.

```

## app/src/guide/en.md

```markdown
# User guide

## Getting started and installing

Hesba splits shared expenses equally between the members of a group, such as a trip or a get-together. It works offline and keeps your data on your device.

**Easiest:** tap **Install the app** on the home page, or in **Settings** under **App**. On Android and computers the install dialog opens directly; on iPhone the steps are shown with pictures. In detail:

### On iPhone (Safari)
1. Open the app link in **Safari** (not another browser).
2. Tap the **Share** button at the bottom of the screen.
3. Choose **Add to Home Screen**, then **Add**.
4. Open Hesba from its icon on the Home Screen; it runs full screen like an app.

### On Android (Chrome)
1. Open the app link in **Chrome**.
2. Tap **Install the app** in Hesba, or open the browser menu (the three dots) and choose **Install app**.
3. Tap **Install**: the Hesba icon appears with your apps.

### On Windows (Edge or Chrome)
1. Open the app link in **Edge**.
2. Click the **Install app** icon in the address bar, or open the menu, then **Apps**, then **Install this site as an app**.
3. Click **Install**. Hesba appears in the Start menu and on the desktop.

After the first visit the app works even without internet.

### Sharing the app with friends
In **Settings**, under **App**, tap **Share the app**: a QR code appears that a friend can scan with their phone camera, with buttons to send the link on WhatsApp or copy it. Everyone gets their own copy and nobody sees anyone else's data.

## Creating a group

1. On the home page tap **New group**.
2. Enter a name and choose an icon and a colour.
3. Choose the **currency**. It is chosen once and cannot change after the first expense.
4. Tap **Create**.

Each group has three tabs: **Expenses**, **Balances** and **Settle up**. When the trip is over and settled you can **Archive group** from its edit screen; it stays saved in the Archived section.

**Delete a group:** swipe its card on the home page to the left and tap **Delete**, or open it and tap **Edit group** then **Delete group**. It is deleted on all your synced devices, and you can bring it back any time from **Settings → Deleted trips**.

## Members

Inside the group tap **Members**, then **Add member**. A name is required and a phone number is optional. If you enter a number without a country code, **+965** is added automatically.

**Number from your contacts:** on Android tap the contacts button next to the number field and choose the name; the name and number are filled in together. On iPhone tap the number field, then tap **AutoFill Contact** above the keyboard and choose the name.

- **Joining from now or from the start:** if the group already has expenses, Hesba asks when you add someone. **From now** means they share new expenses only and nothing earlier changes. **From the start** adds them to earlier expenses that were recorded for everyone and recalculates their shares. Expenses assigned to specific people do not change. A confirmation screen shows how many expenses are affected before anything happens.
- **Leaving:** nothing is erased. The member keeps all their balances and still appears in balances and settling up, but is no longer selected by default in new expenses. You can **Rejoin** them at any time.
- **Deleting:** only allowed for a member with no expenses or transfers. If they have any, Hesba blocks it and suggests letting them leave instead.

## Adding an expense

Tap the floating **+** button inside the group.

1. Enter the **amount** with the keypad. Arabic and English digits and the Arabic decimal mark are accepted, for example ١٢٫٥٠٠.
2. Choose **who paid**. The payer does not have to be one of the participants: they may have paid for others.
3. Write the **description** and choose a **category** (food, lodging, transport, fuel, groceries, activities, other).
4. Choose the **participants**. All active members are selected by default; tap a name to remove it. Each person's share is previewed instantly.
5. Adjust the **date and time** if needed, then **Save**.

A zero or negative amount, or an expense with no participants, is rejected.

To edit an expense, tap it in the list. **Delete expense** shows an **Undo** bar for a few seconds. If you edit an old expense after recording transfers, balances are recalculated and recorded transfers stay as they are, so only new transfers for the difference are needed.

## How the extra fils are shared

All amounts are whole numbers of the currency's smallest unit (fils for Kuwaiti dinar), with no fractions, so the shares add up to the amount paid **to the last fils**.

When an amount does not divide evenly by the number of participants, one or more fils are left over. Those are handed out **in rotation** based on the expense's number in the group, so the same person does not always bear the extra fils.

**Example:** an expense of 10.000 KWD among 3 members (Ali, Sara and Omar, in join order):
- The base share is 3.333 and one fils is left.
- First expense: Ali gets the extra fils, so shares are 3.334, 3.333 and 3.333.
- Second expense: Sara gets it. Third: Omar. Fourth: back to Ali, and so on.
- The total is always exactly 10.000.

If more than one fils is left, consecutive participants each get one, starting from the one whose turn it is.

## Balances

The **Balances** tab shows for each member what they **paid**, their **share** of the expenses, and the net, with a visual bar.

- A **positive** net means they are owed money.
- A **negative** net means they owe money.
- The nets of all members always add up to zero.

Net = paid − shares + sent to others − received from others. In plain terms: when you send a transfer, what you owe goes down; when you receive one, what you are owed goes down. Balances are never stored; they are recalculated every time from the expenses and transfers, so they stay exact after any edit.

## Settling up and recording a transfer

The **Settle up** tab suggests the fewest transfers (never more than the number of members minus one) so that everyone ends up bearing exactly their own share, like "Ali sends Sara this amount".

- After the money is actually transferred between people (outside the app) tap **Mark as done** to record it, and the balances update.
- **Partial transfer:** tap **Record a transfer**, pick who sends and who receives, and enter an amount lower than what is owed. What was paid is recorded and the rest stays owed.
- If the amount is more than what is owed, Hesba warns you and asks you to confirm the save. It is allowed but flagged.
- Recorded transfers appear under **Completed transfers**, and you can delete one you recorded by mistake.

## WhatsApp

In the **Balances** tab each member has a **WhatsApp** button. It opens WhatsApp with a ready message in the app language: what they paid, their share, what they are owed or owe, and who to send money to. If the member has no phone number, WhatsApp opens so you can pick the contact yourself.

The **Share summary** button prepares a general group message with the total, balances and the transfers to settle up.

## Export: Excel and PDF

Inside the group tap **Report**. It shows a formatted page of expenses, balances and transfers, with two buttons:

- **Export Excel:** a workbook with sheets for expenses, balances, settling up and members, laid out right to left for Arabic.
- **Save PDF:** opens the print dialog; choose to save as PDF.

**On iPhone:** tap **Save PDF**, then share the page and choose **Print** or **Save to Files**. For the Excel file, share it and choose **Save to Files**.

## Sync and backup

Go to **Settings**, then **Sync and backup**.

**Cloud sync:** choose your service: **Google Drive** or **Dropbox**. Tapping a service shows detailed connection steps with the connect button at the bottom. Sign in once on each device with the same account. Hesba keeps each trip in its own file, named after the trip and the day it was created, in a folder of its own inside your account (the Hesba folder in My Drive on Google Drive, Apps/Hesba in Dropbox); it cannot see your other files. Sync runs when the app opens, after each change, and with the **Sync now** button. Its status shows in the icon in the top bar.

- **Record-by-record merge:** for every record the most recently edited version wins, so newer data is never replaced by older data, even if you edited on two devices offline. A deleted item stays deleted on every device until you restore it.
- Offline: everything works and syncing waits.
- When the session ends (with Google, about every hour) the sync icon in the top bar turns red: **tap it** and sign in to resume syncing. Your data on this device stays safe in the meantime.
- If you clear browser data or switch devices, connect the same service with the same account and your data returns.
- **Manual restore:** each trip has a visible file in the app's folder named after the trip and the day it was created, e.g. `Trip - 2026-12-08.json`, and each file is a complete copy of that trip. Download it from Google Drive or Dropbox, then in Hesba tap **Import backup** and pick it. It is merged with your data and nothing is erased.
- **Bring back a deleted trip:** a deleted trip is not lost. Open **Settings → Deleted trips** and tap **Restore** next to it; it returns with its members and expenses on all your devices. Or import the trip's file with **Import backup**: its deleted trips come straight back, with an **Undo** button to cancel.
- Deleted trips are kept in `hesba-deleted.json` so your other devices learn about the deletion; do not delete it from the folder.
- If Dropbox asks you to sign in again after an update, sign in once and syncing continues; some updates need an extra permission.
- To switch services: tap **Disconnect**, then choose the other service. Your data stays on the device and is uploaded to the new one.

**Manual backup:**
- **Export full backup** saves all your data to a JSON file.
- **Import backup** merges the file into your data the same way, **never deletes anything**, and brings back the file's trips if they were deleted.

## Settings

The **Settings** page (the settings icon in the top bar) has, in order:
- **Language:** عربي or English.
- **Theme:** dark, light, or automatic (follows your device).
- **App:** install Hesba on your device, and share it with friends.
- **Sync & backup** (see the previous section).
- **Deleted trips:** bring back any trip you deleted.
- **PIN lock** (see the next section).
- **Contact:** email us or copy the address.
- At the bottom: the **Privacy policy**, then the version (e.g. **V 1.0**) with the day and date it was released below it.

## PIN lock

Go to **Settings**, then **PIN lock**.

- **Set a PIN:** 4 to 6 digits. It is asked when the app opens and after it has been in the background for 2 minutes or more.
- **Change PIN** asks for the current PIN. **Remove PIN** asks for it too. **Lock now** locks immediately.
- After 5 wrong tries a 30-second wait is added, growing with further mistakes.
- The PIN is stored hashed on the device, not as text. It is a **screen lock, not encryption of the data**.

**Forgot your PIN?** Tap "Forgot PIN" on the lock screen:
- If cloud sync is on for this device: sign in to your service again and the PIN is cleared. Your data stays as it is.
- If it is not: the only way to reset is to **delete all data on this device**. A clear warning is shown and you must type a confirmation word. Only do this if you have a backup or your data is in your cloud account.

## Frequently asked questions

### Does it work without internet?
Yes. Recording expenses and all calculations work offline. Only sync waits for a connection.

### Can anyone see my data?
No. It lives on your device and in a private folder in your own cloud account. Hesba has no server, and no tracking or analytics. The **privacy policy** is linked at the bottom of the Settings page.

### One fils looks off. Is that a bug?
No. The extra fils is rotated between participants and the shares always add up to the exact amount. See "How the extra fils are shared".

### I added someone late. How do I fix earlier expenses?
Choose **From the start** so they join earlier expenses recorded for everyone, or **From now** for new ones only.

### A member left. Are their balances lost?
No. They keep everything they are owed or owe and still appear in settling up; they are only left out of new expenses.

### I want to change the group's currency
That is not possible after the first expense. Create a new group with the currency you need.

### I cannot delete a member
Deleting is only allowed for someone with no expenses or transfers. Use **Leave** instead.

### I changed device or lost my data
Connect the same cloud service with the same account in **Settings** and your data returns. Or import the backup you exported.

### How do I get the latest version of Hesba?
Automatically. When you open the app it checks for a new version and downloads it in the background, then **A new version of Hesba is ready** shows at the top. Tap **Update now** to reload in a second, or **Later** and the new version starts the next time you open the app. Updating never touches your data, and the message waits while you are entering an expense so nothing you type is lost.

### Where do I see the version?
At the bottom of **Settings**: the version (e.g. **V 1.0**) and, below it, the day and date it was released, e.g. “Released on Tuesday 2026/12/08”.

### I want to remove Hesba from my iPhone and add it again
Removing the app from the iPhone Home Screen **deletes its data on the device** too. So before removing it, open **Settings** and tap **Sync now** until it shows “Synced”, or export a **full backup**. After adding it again from Safari, connect the same cloud service with the same account and your trips come back, or import the backup. This is also how to get a new Hesba icon on iPhone if the design changes, since iPhone keeps the icon from the moment it was added.

### How do I contact you?
For questions and feedback, email hsnalsarraf@hotmail.com, or in **Settings → Contact** tap **Email us**.

```

## app/src/guide/markdown.ts

```ts
/** Tiny markdown subset for the user guide: ## sections, ### headings, lists, paragraphs, **bold**. */

export type Block =
  | { type: 'h3'; text: string }
  | { type: 'p'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] };

export interface GuideSection { id: string; title: string; blocks: Block[] }
export interface GuideDoc { title: string; sections: GuideSection[] }

export function parseGuide(src: string): GuideDoc {
  const doc: GuideDoc = { title: '', sections: [] };
  let section: GuideSection | null = null;
  let para: string[] = [];
  let list: { type: 'ul' | 'ol'; items: string[] } | null = null;

  const push = (b: Block) => { if (section) section.blocks.push(b); };
  const flush = () => {
    if (para.length) push({ type: 'p', text: para.join(' ') });
    if (list) push(list);
    para = [];
    list = null;
  };

  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trim();
    let m: RegExpExecArray | null;
    if (line === '') flush();
    else if ((m = /^# (.+)$/.exec(line))) { flush(); doc.title = m[1]; }
    else if ((m = /^## (.+)$/.exec(line))) {
      flush();
      section = { id: `s${doc.sections.length + 1}`, title: m[1], blocks: [] };
      doc.sections.push(section);
    }
    else if ((m = /^### (.+)$/.exec(line))) { flush(); push({ type: 'h3', text: m[1] }); }
    else if ((m = /^(?:- |\d+\. )(.+)$/.exec(line))) {
      const type = line.startsWith('- ') ? 'ul' : 'ol';
      if (para.length) { push({ type: 'p', text: para.join(' ') }); para = []; }
      if (list && list.type !== type) flush();
      list ??= { type, items: [] };
      list.items.push(m[1]);
    }
    else {
      if (list) flush();
      para.push(line);
    }
  }
  flush();
  return doc;
}

/** Splits text into plain and bold runs. */
export function inlineRuns(text: string): { text: string; bold: boolean }[] {
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((r) => r.text !== '');
}

```

## app/src/i18n/ar.json

```json
{
  "app": {
    "name": "حسبة",
    "tagline": "قسّم مصاريف الرحلة بالعدل، بلا حرج"
  },
  "nav": {
    "back": "رجوع",
    "settings": "الإعدادات",
    "guide": "دليل المستخدم",
    "home": "الرئيسية"
  },
  "common": {
    "close": "إغلاق",
    "undo": "تراجع",
    "comingSoon": "قريباً",
    "cancel": "إلغاء"
  },
  "home": {
    "title": "مجموعاتي",
    "emptyTitle": "ابدأ أول رحلة",
    "emptyBody": "أنشئ مجموعة، أضف الأصحاب، وسجّل كل مصروف. حسبة تحسب نصيب كل واحد ومن يدفع لمن.",
    "newGroup": "مجموعة جديدة",
    "archived": "المؤرشفة",
    "swipeHint": "لحذف مجموعة اسحبها إلى اليمين، أو افتحها واضغط «تعديل المجموعة».",
    "delete": "حذف"
  },
  "group": {
    "total": "إجمالي المصاريف",
    "perPerson": "نصيب الفرد",
    "perPersonVaries": "نصيب الفرد (يختلف من فرد لآخر)",
    "notFound": "المجموعة غير موجودة",
    "tabs": {
      "expenses": "المصاريف",
      "balances": "الأرصدة",
      "settle": "التسوية"
    },
    "addExpense": "إضافة مصروف",
    "members": "الأفراد",
    "report": "التقرير",
    "placeholder": "سيظهر المحتوى هنا قريباً.",
    "edit": "تعديل المجموعة"
  },
  "members": {
    "title": "الأفراد",
    "add": "إضافة فرد",
    "editTitle": "تعديل الفرد",
    "name": "الاسم",
    "phone": "رقم الهاتف (اختياري)",
    "phoneHint": "بدون مفتاح الدولة يُضاف +965 تلقائياً.",
    "fromContacts": "اختيار من جهات الاتصال",
    "iosContactsHint": "لاختيار رقم من جهات الاتصال: المس حقل الرقم ثم اضغط «AutoFill Contact» فوق لوحة المفاتيح واختر الاسم.",
    "nameRequired": "اكتب اسم الفرد",
    "submitAdd": "إضافة",
    "submitSave": "حفظ",
    "edit": "تعديل",
    "leave": "مغادرة",
    "rejoin": "إعادة",
    "delete": "حذف",
    "left": "غادر",
    "empty": "لا أفراد بعد. أضف الأصحاب لتبدأ.",
    "cancel": "إلغاء",
    "joinTitle": "متى يبدأ {{name}}؟",
    "joinBody": "في المجموعة مصاريف مسجلة. هل يشارك {{name}} من الآن فقط، أم من بداية الرحلة؟",
    "affected": "عدد المصاريف المتأثرة: {{n}}",
    "joinNow": "من الآن",
    "joinNowHint": "يدخل في المصاريف الجديدة فقط ولا يتغير شيء سابق.",
    "joinFromStart": "من البداية",
    "joinFromStartHint": "يُضاف إلى المصاريف السابقة المسجلة للجميع، وتُعاد أنصبتها.",
    "deleteTitle": "حذف {{name}} نهائياً؟",
    "deleteBody": "الحذف النهائي مسموح فقط لفرد ليس له أي مصروف أو تحويل.",
    "deleteConfirm": "حذف نهائي",
    "hasRecords": "لا يمكن حذف {{name}} لأن له مصاريف أو تحويلات. الأفضل أن يغادر: يبقى بكل أرصدته ويُستبعد من المصاريف الجديدة.",
    "leaveInstead": "مغادرة بدلاً من الحذف",
    "actionFailed": "تعذّر تنفيذ العملية. حاول مرة أخرى.",
    "deleted": "محذوف",
    "deletedName": "{{name}} (محذوف)"
  },
  "report": {
    "title": "التقرير",
    "exportedOn": "تاريخ التصدير",
    "savePdf": "حفظ PDF",
    "exportExcel": "تصدير Excel",
    "pdfHint": "على الآيفون: اضغط حفظ PDF ثم شارك الصفحة واختر «طباعة» أو «حفظ في الملفات».",
    "expenses": "المصاريف",
    "balances": "الأرصدة",
    "transfers": "التحويلات المطلوبة للتسوية",
    "completed": "تحويلات تمت",
    "date": "التاريخ",
    "description": "الوصف",
    "category": "التصنيف",
    "payer": "الدافع",
    "amount": "المبلغ",
    "participants": "المشاركون",
    "everyone": "الجميع",
    "total": "الإجمالي",
    "member": "الفرد",
    "net": "الصافي",
    "from": "من",
    "to": "إلى",
    "none": "لا شيء",
    "loading": "جارٍ التحميل…",
    "exportFailed": "تعذّر تصدير الملف. حاول مرة أخرى."
  },
  "guide": {
    "title": "دليل المستخدم",
    "subtitle": "كل ما تحتاجه خطوة بخطوة",
    "contents": "المحتويات"
  },
  "settings": {
    "title": "الإعدادات",
    "language": "اللغة",
    "theme": "المظهر",
    "themes": {
      "dark": "داكن",
      "light": "فاتح",
      "auto": "تلقائي"
    },
    "themeAutoHint": "التلقائي يتبع إعداد جهازك.",
    "languages": {
      "ar": "عربي",
      "en": "English"
    },
    "sync": {
      "title": "المزامنة والنسخ الاحتياطي",
      "notConfigured": "المزامنة السحابية غير مفعّلة في هذه النسخة بعد. بياناتك محفوظة على هذا الجهاز، ويمكنك أخذ نسخة احتياطية يدوياً من الأسفل.",
      "intro": "اربط حسبة بخدمتك السحابية لتتزامن بياناتك بين أجهزتك. تُحفظ في مجلد خاص بالبرنامج داخل حسابك أنت، ولا يرى البرنامج بقية ملفاتك. اختر خدمة لترى طريقة الربط خطوة بخطوة:",
      "signInAgain": "إعادة تسجيل الدخول",
      "syncNow": "زامن الآن",
      "signInFailed": "تعذّر تسجيل الدخول. حاول مرة أخرى.",
      "lastSync": "آخر مزامنة: {{time}}",
      "never": "لم تتم مزامنة بعد",
      "states": {
        "idle": "بانتظار المزامنة",
        "syncing": "جارٍ المزامنة...",
        "ok": "متزامن",
        "offline": "لا يوجد اتصال. ستتم المزامنة عند عودة الإنترنت.",
        "needsLogin": "انتهت جلسة {{service}}. سجّل الدخول من جديد، وبياناتك على الجهاز سليمة.",
        "error": "تعذّرت المزامنة. بياناتك على الجهاز سليمة."
      },
      "badge": {
        "idle": "بانتظار المزامنة",
        "syncing": "جارٍ المزامنة",
        "ok": "متزامن",
        "offline": "بلا اتصال",
        "needsLogin": "يلزم تسجيل الدخول",
        "error": "خطأ في المزامنة",
        "tapToSignIn": "يلزم تسجيل الدخول. اضغط لتسجيل الدخول إلى {{service}}"
      },
      "backup": {
        "title": "نسخة احتياطية",
        "hint": "التصدير يحفظ كل بياناتك في ملف. الاستيراد يدمج الملف مع بياناتك ولا يمسح شيئاً، ويعيد رحلات الملف إن كانت محذوفة.",
        "export": "تصدير نسخة كاملة",
        "import": "استيراد نسخة",
        "exported": "تم تصدير النسخة",
        "exportFailed": "تعذّر تصدير النسخة",
        "imported": "تم دمج النسخة ({{count}} سجل)",
        "invalid": "الملف ليس نسخة صالحة من حسبة",
        "importFailed": "تعذّر استيراد النسخة",
        "restored_one": "تم استرجاع رحلة «{{names}}» من الملف",
        "restored_two": "تم استرجاع رحلتين من الملف: {{names}}",
        "restored_few": "تم استرجاع {{count}} رحلات من الملف: {{names}}",
        "restored_many": "تم استرجاع {{count}} رحلة من الملف: {{names}}",
        "restored_other": "تم استرجاع {{count}} رحلة من الملف: {{names}}"
      },
      "connectedTo": "متصل بـ {{service}}",
      "howTo": "طريقة الربط",
      "disconnect": "فصل الخدمة",
      "disconnectHint": "عند الفصل تبقى بياناتك على هذا الجهاز وفي حسابك السحابي كما هي.",
      "connected": "تم ربط {{service}} ✓",
      "connectFailed": "تعذّر ربط {{service}}. حاول مرة أخرى.",
      "cloud": {
        "pick": "اختر الخدمة",
        "notAvailable": "هذه الخدمة لم تُفعّل بعد في هذه النسخة من البرنامج.",
        "connect": "ربط {{service}}",
        "stepsTitle": "الخطوات",
        "goodToKnow": "معلومات مهمة",
        "otherDevices": "على أجهزتك الأخرى: افتح حسبة ← الإعدادات ← اختر نفس الخدمة وسجّل الدخول بنفس الحساب. تُدمج البيانات تلقائياً ولا يُحذف شيء.",
        "troubleTitle": "إذا لم ينجح الربط",
        "trouble": "تأكد من اتصال الإنترنت، ثم أعد المحاولة واحرص على الضغط على زر السماح في صفحة الخدمة. بياناتك على الجهاز لا تتأثر بأي محاولة.",
        "providers": {
          "google": {
            "tagline": "لمن لديه حساب Gmail",
            "steps": [
              "اضغط زر «ربط Google Drive» في أسفل هذه الصفحة.",
              "تفتح نافذة Google: اختر حسابك، أو سجّل الدخول ببريدك Gmail وكلمة المرور.",
              "إذا ظهرت رسالة «Google لم يتحقق من هذا التطبيق» اضغط «خيارات متقدمة» (Advanced) ثم «الانتقال إلى Hesba».",
              "في صفحة الصلاحيات اترك خيار Google Drive مُعلَّماً بعلامة صح، ثم اضغط «متابعة» أو «سماح» (Allow) ليحفظ البرنامج ملفه في حسابك.",
              "تُغلق النافذة وترجع لحسبة، وتظهر «متزامن» ✓ مع أيقونة سحابة خضراء في الأعلى."
            ],
            "notes": [
              "تُحفظ كل رحلة في ملف مستقل باسمها وتاريخ إنشائها (مثل «سفر - 2026-12-08.json») داخل مجلد ظاهر باسم Hesba في «ملفاتي» على Google Drive. البرنامج لا يرى إلا الملفات التي أنشأها هو.",
              "الرحلات المحذوفة تُحفظ في الملف hesba-deleted.json لتعرف أجهزتك الأخرى بالحذف. لاسترجاع رحلة محذوفة اضغط «استرجاع» في «الرحلات المحذوفة» بالإعدادات، أو استورد ملفها عبر «استيراد نسخة».",
              "تنتهي جلسة Google كل ساعة تقريباً. عندها تصبح أيقونة السحابة في الأعلى حمراء: اضغطها مرة واحدة لتسجيل الدخول وتكمل المزامنة.",
              "على الآيفون: إذا لم تفتح نافذة Google، افتح الإعدادات ← Safari وأوقف «حظر النوافذ المنبثقة»."
            ]
          },
          "dropbox": {
            "tagline": "مجاني حتى 2 جيجابايت",
            "steps": [
              "اضغط زر «ربط Dropbox» في أسفل هذه الصفحة.",
              "تنتقل إلى صفحة Dropbox: سجّل الدخول، أو أنشئ حساباً مجانياً إن لم يكن لديك.",
              "قد تظهر صفحة تحذير «Before you connect this app» لأن البرنامج جديد وعدد مستخدميه قليل: اضغط «Continue» (متابعة).",
              "تظهر صفحة تطلب السماح لتطبيق «Hesba» بالوصول إلى مجلده: اضغط «Allow» (سماح).",
              "ترجع تلقائياً إلى حسبة وتظهر رسالة «تم ربط Dropbox»."
            ],
            "notes": [
              "تُحفظ كل رحلة في ملف مستقل باسمها وتاريخ إنشائها (مثل «سفر - 2026-12-08.json») داخل مجلد ظاهر: Apps/Hesba في Dropbox. البرنامج لا يستطيع رؤية أي ملف خارجه.",
              "الرحلات المحذوفة تُحفظ في الملف hesba-deleted.json لتعرف أجهزتك الأخرى بالحذف. لاسترجاع رحلة محذوفة اضغط «استرجاع» في «الرحلات المحذوفة» بالإعدادات، أو استورد ملفها عبر «استيراد نسخة».",
              "يبقى الربط فعّالاً، ولا تحتاج لتسجيل الدخول مرة أخرى على نفس الجهاز."
            ]
          }
        }
      }
    },
    "deleted": {
      "title": "الرحلات المحذوفة",
      "body": "الرحلة المحذوفة لا تضيع: استرجعها من هنا مع أعضائها ومصاريفها، وتعود على كل أجهزتك.",
      "empty": "لا توجد رحلات محذوفة.",
      "when": "حُذفت في {{date}}",
      "restore": "استرجاع",
      "restored": "تم استرجاع رحلة «{{name}}»"
    },
    "contact": {
      "title": "التواصل",
      "body": "لديك سؤال أو ملاحظة أو فكرة لتحسين حسبة؟ يسعدنا أن نسمع منك.",
      "email": "راسلنا بالبريد",
      "copy": "نسخ عنوان البريد",
      "copied": "تم نسخ عنوان البريد",
      "subject": "حسبة: سؤال أو ملاحظة"
    },
    "released": "صدر في يوم",
    "privacy": "سياسة الخصوصية",
    "app": {
      "title": "التطبيق",
      "body": "ثبّت حسبة على جهازك، أو أرسلها لأصحابك."
    }
  },
  "update": {
    "title": "إصدار جديد من حسبة جاهز",
    "body": "حدّث الآن لتحصل على آخر التحسينات. بياناتك لا تتأثر.",
    "now": "تحديث الآن",
    "later": "لاحقاً"
  },
  "notFound": {
    "title": "الصفحة غير موجودة",
    "goHome": "العودة للرئيسية"
  },
  "routeError": {
    "title": "حدث خطأ غير متوقع",
    "body": "بياناتك على هذا الجهاز محفوظة. ارجع إلى المجموعات وحاول مرة أخرى.",
    "back": "العودة للمجموعات"
  },
  "groupForm": {
    "titleNew": "مجموعة جديدة",
    "titleEdit": "تعديل المجموعة",
    "name": "اسم المجموعة",
    "namePlaceholder": "مثال: رحلة الشاليه",
    "nameRequired": "اكتب اسماً للمجموعة",
    "icon": "الأيقونة",
    "color": "اللون",
    "currency": "العملة",
    "currencyHint": "تُختار مرة واحدة، ولا تتغير بعد أول مصروف.",
    "currencyLocked": "العملة مقفلة لأن في المجموعة مصاريف مسجلة.",
    "create": "إنشاء",
    "save": "حفظ",
    "archive": "أرشفة المجموعة",
    "unarchive": "إلغاء الأرشفة",
    "archiveHint": "تبقى المجموعة محفوظة وتظهر في قسم المؤرشفة.",
    "delete": "حذف المجموعة",
    "deleteConfirmText": "سيُحذف «{{name}}» بكل أفرادها ومصاريفها وتحويلاتها من هذا الجهاز ومن الأجهزة المتزامنة. يمكنك استرجاعها لاحقاً من الإعدادات ← الرحلات المحذوفة.",
    "deleteConfirm": "نعم، احذف المجموعة"
  },
  "groups": {
    "memberCount_zero": "لا أفراد",
    "memberCount_one": "فرد واحد",
    "memberCount_two": "فردان",
    "memberCount_few": "{{count}} أفراد",
    "memberCount_many": "{{count}} فرداً",
    "memberCount_other": "{{count}} فرد"
  },
  "expenses": {
    "empty": "لا مصاريف بعد. اضغط + لتسجيل أول مصروف.",
    "addTitle": "إضافة مصروف",
    "editTitle": "تعديل المصروف",
    "amount": "المبلغ",
    "backspace": "مسح رقم",
    "payer": "من دفع؟",
    "description": "الوصف",
    "descriptionPlaceholder": "مثال: غداء المطعم",
    "category": "التصنيف",
    "participants": "المشاركون",
    "preview": "نصيب كل واحد",
    "date": "التاريخ والوقت",
    "save": "حفظ",
    "delete": "حذف المصروف",
    "deleted": "تم حذف المصروف",
    "saveFailed": "تعذّر تنفيذ العملية. حاول مرة أخرى.",
    "noMembers": "أضف فرداً واحداً على الأقل إلى المجموعة قبل تسجيل المصاريف.",
    "paidBy": "دفع {{name}}",
    "participantCount_zero": "بلا مشاركين",
    "participantCount_one": "مشارك واحد",
    "participantCount_two": "مشاركان",
    "participantCount_few": "{{count}} مشاركين",
    "participantCount_many": "{{count}} مشاركاً",
    "participantCount_other": "{{count}} مشارك",
    "errors": {
      "amount": "اكتب مبلغاً صحيحاً أكبر من صفر",
      "participants": "اختر مشاركاً واحداً على الأقل"
    },
    "categories": {
      "food": "الطعام",
      "lodging": "السكن",
      "transport": "المواصلات",
      "fuel": "الوقود",
      "groceries": "التموين",
      "activities": "الأنشطة",
      "other": "أخرى"
    }
  },
  "balances": {
    "empty": "لا أفراد بعد. أضف الأصحاب لتظهر الأرصدة.",
    "paid": "دفع",
    "share": "نصيبه",
    "owed": "له",
    "owes": "عليه",
    "settled": "متسوٍّ",
    "whatsapp": "واتساب",
    "whatsappTo": "إرسال ملخص {{name}} عبر واتساب",
    "shareSummary": "مشاركة الملخص"
  },
  "settle": {
    "suggested": "التحويلات المطلوبة للتسوية",
    "allSettled": "الجميع متسوٍّ، لا تحويلات مطلوبة 🎉",
    "exactHint": "مبالغ دقيقة: بعد هذه التحويلات يصبح رصيد كل فرد صفراً بالضبط.",
    "transferLine": "{{from}} ← {{to}}",
    "done": "تم التحويل",
    "record": "تسجيل تحويل",
    "recordTitle": "تسجيل تحويل",
    "recordSave": "حفظ",
    "from": "من",
    "to": "إلى",
    "amount": "المبلغ",
    "note": "ملاحظة (اختياري)",
    "completed": "تحويلات تمت",
    "noneCompleted": "لا تحويلات مسجلة بعد.",
    "delete": "حذف",
    "deleted": "حُذف التحويل",
    "failed": "تعذّر إكمال الإجراء. حاول مرة أخرى.",
    "excessWarning": "المبلغ أكبر من المستحق (الحد {{limit}}).",
    "excessConfirm": "اضغط حفظ مرة أخرى لتأكيد التسجيل.",
    "errors": {
      "amount": "اكتب مبلغاً صحيحاً أكبر من صفر",
      "sameMember": "اختر فردين مختلفين"
    },
    "amountEcho": "المبلغ المُدخل: {{amount}}"
  },
  "lock": {
    "title": "حسبة مقفلة",
    "entered": "أدخلت {{count}} أرقام",
    "unlock": "فتح",
    "wrong": "الرقم غير صحيح",
    "delayed": "محاولات كثيرة خاطئة. حاول بعد {{seconds}} ثانية.",
    "forgot": "نسيت الرقم؟",
    "backToPin": "رجوع",
    "resetGoogle": "سجّل الدخول إلى {{service}} على هذا الجهاز لإلغاء الرقم السري. بياناتك لن تتغير.",
    "signInReset": "تسجيل الدخول إلى {{service}} وإلغاء الرقم",
    "googleFailed": "تعذّر تسجيل الدخول. حاول مرة أخرى.",
    "wipeWarning": "تحذير: بلا مزامنة سحابية لا يمكن إلغاء الرقم إلا بحذف كل بيانات حسبة من هذا الجهاز نهائياً (المجموعات والمصاريف والتحويلات). إن لم يكن لديك نسخة احتياطية أو بيانات في حسابك السحابي فلن تستطيع استرجاعها.",
    "wipeContinue": "أفهم، متابعة",
    "wipeWord": "حذف",
    "wipeType": "للتأكيد اكتب الكلمة: {{word}}",
    "wipeConfirm": "حذف كل البيانات وإلغاء الرقم",
    "wipeFailed": "تعذّر حذف البيانات. حاول مرة أخرى."
  },
  "pin": {
    "title": "القفل بالرقم السري",
    "on": "القفل مفعّل: يُطلب الرقم عند فتح البرنامج وبعد دقيقتين في الخلفية.",
    "off": "غير مفعّل. اجعل الرقم مطلوباً لفتح البرنامج على هذا الجهاز.",
    "set": "تعيين رقم سري",
    "change": "تغيير الرقم",
    "remove": "إزالة الرقم",
    "lockNow": "قفل الآن",
    "note": "الرقم قفل للشاشة على هذا الجهاز وليس تشفيراً للبيانات.",
    "setTitle": "تعيين رقم سري",
    "changeTitle": "تغيير الرقم السري",
    "removeTitle": "إزالة الرقم السري",
    "current": "الرقم الحالي",
    "new": "الرقم الجديد",
    "again": "أعد كتابة الرقم الجديد",
    "rule": "من 4 إلى 6 أرقام.",
    "save": "حفظ",
    "invalid": "الرقم يجب أن يكون من 4 إلى 6 أرقام",
    "mismatch": "الرقمان غير متطابقين",
    "wrongCurrent": "الرقم الحالي غير صحيح",
    "failed": "تعذّر الحفظ. حاول مرة أخرى.",
    "setDone": "تم تعيين الرقم السري",
    "changeDone": "تم تغيير الرقم السري",
    "removeDone": "تمت إزالة الرقم السري"
  },
  "install": {
    "hintTitle": "ثبّت حسبة على جهازك",
    "hintBody": "تفتح من أيقونتها كتطبيق كامل الشاشة، وتعمل بلا إنترنت.",
    "button": "ثبّت التطبيق",
    "hideHint": "إخفاء",
    "installed": "حسبة مثبّتة على هذا الجهاز.",
    "accepted": "تم تثبيت حسبة. ستجدها مع تطبيقاتك.",
    "sheetTitle": "تثبيت حسبة",
    "stepsTitle": "الخطوات",
    "after": "بعدها افتح حسبة من أيقونتها، وستعمل حتى بلا إنترنت. بياناتك تبقى كما هي.",
    "ios": {
      "steps": [
        "اضغط زر المشاركة في أسفل شاشة Safari (في الآيباد: أعلى الشاشة).",
        "مرّر القائمة للأسفل واختر «إضافة إلى الشاشة الرئيسية».",
        "اضغط «إضافة» في أعلى الشاشة، فتظهر أيقونة حسبة مع تطبيقاتك."
      ]
    },
    "iosOther": {
      "steps": [
        "اضغط زر المشاركة بجانب شريط العنوان في متصفحك.",
        "اختر «إضافة إلى الشاشة الرئيسية»، ثم «إضافة»."
      ],
      "note": "إذا لم يظهر هذا الخيار، انسخ الرابط وافتحه في Safari ثم اتبع نفس الخطوات."
    },
    "android": {
      "steps": [
        "افتح قائمة المتصفح (النقاط الثلاث) في الأعلى.",
        "اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».",
        "اضغط «تثبيت»، فتظهر أيقونة حسبة مع تطبيقاتك."
      ],
      "note": "الأسهل أن تفتح الرابط في Chrome، فيظهر زر التثبيت مباشرة."
    },
    "desktop": {
      "steps": [
        "افتح البرنامج في Chrome أو Edge.",
        "اضغط أيقونة التثبيت في نهاية شريط العنوان، أو افتح القائمة واختر «تثبيت حسبة» (في Edge: التطبيقات ثم تثبيت هذا الموقع كتطبيق).",
        "اضغط «تثبيت»، فتظهر حسبة على سطح المكتب وفي قائمة ابدأ."
      ],
      "note": "على ماك في Safari: من قائمة «ملف» اختر «إضافة إلى Dock». متصفح Firefox لا يدعم التثبيت."
    },
    "copyLink": "نسخ الرابط"
  },
  "share": {
    "button": "شارك التطبيق",
    "title": "شارك حسبة",
    "body": "امسح الرمز بكاميرا الجوال، أو أرسل الرابط. كل شخص يحصل على نسخته الخاصة، ولا يرى بياناتك.",
    "native": "مشاركة الرابط",
    "whatsapp": "إرسال عبر واتساب",
    "copy": "نسخ الرابط",
    "copied": "تم نسخ الرابط",
    "copyFailed": "تعذّر النسخ. انسخ الرابط يدوياً.",
    "qrLabel": "رمز QR لرابط حسبة",
    "message": "حسبة: برنامج مجاني لتقسيم مصاريف الرحلات والمجموعات بالتساوي. يعمل بلا إنترنت، وبياناتك على جهازك فقط."
  }
}

```

## app/src/i18n/en.json

```json
{
  "app": {
    "name": "Hesba",
    "tagline": "Split trip expenses fairly, without the awkwardness"
  },
  "nav": {
    "back": "Back",
    "settings": "Settings",
    "guide": "User guide",
    "home": "Home"
  },
  "common": {
    "close": "Close",
    "undo": "Undo",
    "comingSoon": "Coming soon",
    "cancel": "Cancel"
  },
  "home": {
    "title": "My groups",
    "emptyTitle": "Start your first trip",
    "emptyBody": "Create a group, add your friends and log every expense. Hesba works out each share and who pays whom.",
    "newGroup": "New group",
    "archived": "Archived",
    "swipeHint": "To delete a group, swipe it left, or open it and tap Edit group.",
    "delete": "Delete"
  },
  "group": {
    "total": "Total spent",
    "perPerson": "Per person",
    "perPersonVaries": "Per person (differs by member)",
    "notFound": "Group not found",
    "tabs": {
      "expenses": "Expenses",
      "balances": "Balances",
      "settle": "Settle up"
    },
    "addExpense": "Add expense",
    "members": "Members",
    "report": "Report",
    "placeholder": "Content will appear here soon.",
    "edit": "Edit group"
  },
  "members": {
    "title": "Members",
    "add": "Add member",
    "editTitle": "Edit member",
    "name": "Name",
    "phone": "Phone (optional)",
    "phoneHint": "Without a country code, +965 is added automatically.",
    "fromContacts": "Pick from contacts",
    "iosContactsHint": "To pick a number from your contacts: tap the number field, then tap “AutoFill Contact” above the keyboard and choose the name.",
    "nameRequired": "Enter the member name",
    "submitAdd": "Add",
    "submitSave": "Save",
    "edit": "Edit",
    "leave": "Leave",
    "rejoin": "Rejoin",
    "delete": "Delete",
    "left": "Left",
    "empty": "No members yet. Add your friends to begin.",
    "cancel": "Cancel",
    "joinTitle": "When does {{name}} start?",
    "joinBody": "This group already has expenses. Does {{name}} share from now on, or from the start of the trip?",
    "affected": "Expenses affected: {{n}}",
    "joinNow": "From now",
    "joinNowHint": "Joins new expenses only; nothing earlier changes.",
    "joinFromStart": "From the start",
    "joinFromStartHint": "Added to earlier expenses recorded for everyone, and their shares are recalculated.",
    "deleteTitle": "Delete {{name}} permanently?",
    "deleteBody": "Permanent deletion is only allowed for a member with no expenses or transfers.",
    "deleteConfirm": "Delete permanently",
    "hasRecords": "{{name}} cannot be deleted because they have expenses or transfers. Better to let them leave: they keep all their balances and are left out of new expenses.",
    "leaveInstead": "Leave instead of deleting",
    "actionFailed": "Could not complete that. Please try again.",
    "deleted": "Deleted",
    "deletedName": "{{name}} (deleted)"
  },
  "report": {
    "title": "Report",
    "exportedOn": "Exported on",
    "savePdf": "Save PDF",
    "exportExcel": "Export Excel",
    "pdfHint": "On iPhone: tap Save PDF, then share the page and choose Print or Save to Files.",
    "expenses": "Expenses",
    "balances": "Balances",
    "transfers": "Transfers to settle up",
    "completed": "Completed settlements",
    "date": "Date",
    "description": "Description",
    "category": "Category",
    "payer": "Payer",
    "amount": "Amount",
    "participants": "Participants",
    "everyone": "Everyone",
    "total": "Total",
    "member": "Member",
    "net": "Net",
    "from": "From",
    "to": "To",
    "none": "None",
    "loading": "Loading…",
    "exportFailed": "Could not export the file. Try again."
  },
  "guide": {
    "title": "User guide",
    "subtitle": "Everything you need, step by step",
    "contents": "Contents"
  },
  "settings": {
    "title": "Settings",
    "language": "Language",
    "theme": "Appearance",
    "themes": {
      "dark": "Dark",
      "light": "Light",
      "auto": "Auto"
    },
    "themeAutoHint": "Auto follows your device setting.",
    "languages": {
      "ar": "عربي",
      "en": "English"
    },
    "sync": {
      "title": "Sync and backup",
      "notConfigured": "Cloud sync is not enabled in this build yet. Your data is stored on this device, and you can take a manual backup below.",
      "intro": "Connect Hesba to your own cloud storage to sync your data across your devices. It is kept in a folder for this app only, inside your own account; the app cannot see your other files. Pick a service to see step-by-step instructions:",
      "signInAgain": "Sign in again",
      "syncNow": "Sync now",
      "signInFailed": "Sign-in failed. Please try again.",
      "lastSync": "Last sync: {{time}}",
      "never": "Not synced yet",
      "states": {
        "idle": "Waiting to sync",
        "syncing": "Syncing...",
        "ok": "Synced",
        "offline": "You are offline. Sync will resume when the internet is back.",
        "needsLogin": "Your {{service}} session ended. Sign in again; your data on this device is safe.",
        "error": "Sync failed. Your data on this device is safe."
      },
      "badge": {
        "idle": "Waiting to sync",
        "syncing": "Syncing",
        "ok": "Synced",
        "offline": "Offline",
        "needsLogin": "Sign-in needed",
        "error": "Sync error",
        "tapToSignIn": "Sign-in needed. Tap to sign in to {{service}}"
      },
      "backup": {
        "title": "Backup",
        "hint": "Export saves all your data to a file. Import merges a file into your data, never deletes anything, and brings back the file's trips if they were deleted.",
        "export": "Export full backup",
        "import": "Import backup",
        "exported": "Backup exported",
        "exportFailed": "Could not export the backup",
        "imported": "Backup merged ({{count}} records)",
        "invalid": "This file is not a valid Hesba backup",
        "importFailed": "Could not import the backup",
        "restored_one": "Trip “{{names}}” restored from the file",
        "restored_other": "{{count}} trips restored from the file: {{names}}"
      },
      "connectedTo": "Connected to {{service}}",
      "howTo": "How to connect",
      "disconnect": "Disconnect",
      "disconnectHint": "Disconnecting keeps your data on this device and in your cloud account as it is.",
      "connected": "{{service}} connected ✓",
      "connectFailed": "Could not connect {{service}}. Please try again.",
      "cloud": {
        "pick": "Choose a service",
        "notAvailable": "This service is not enabled in this build of the app yet.",
        "connect": "Connect {{service}}",
        "stepsTitle": "Steps",
        "goodToKnow": "Good to know",
        "otherDevices": "On your other devices: open Hesba → Settings → choose the same service and sign in with the same account. Data is merged automatically and nothing is deleted.",
        "troubleTitle": "If connecting does not work",
        "trouble": "Check your internet connection, try again, and make sure you tap the Allow button on the service's page. Your data on this device is never affected by an attempt.",
        "providers": {
          "google": {
            "tagline": "If you have a Gmail account",
            "steps": [
              "Tap “Connect Google Drive” at the bottom of this page.",
              "A Google window opens: choose your account, or sign in with your Gmail address and password.",
              "If you see “Google hasn't verified this app”, tap “Advanced”, then “Go to Hesba”.",
              "On the permissions page keep the Google Drive option ticked, then tap “Continue” or “Allow” so the app can keep its file in your account.",
              "The window closes, you are back in Hesba, and it shows “Synced” ✓ with a green cloud at the top."
            ],
            "notes": [
              "Each trip is kept in its own file named after the trip and the day it was created (e.g. “Trip - 2026-12-08.json”) inside a visible folder named Hesba in My Drive. The app can only see files it created itself.",
              "Deleted trips are kept in hesba-deleted.json so your other devices learn about the deletion. To bring a deleted trip back, tap Restore in “Deleted trips” in Settings, or import its file with “Import backup”.",
              "The Google session ends about every hour. The cloud icon at the top then turns red: tap it once to sign in and sync continues.",
              "On iPhone: if the Google window does not open, go to Settings → Safari and turn off “Block Pop-ups”."
            ]
          },
          "dropbox": {
            "tagline": "Free up to 2 GB",
            "steps": [
              "Tap “Connect Dropbox” at the bottom of this page.",
              "You are taken to Dropbox: sign in, or create a free account if you do not have one.",
              "A warning page “Before you connect this app” may appear because the app is new and has few users: tap “Continue”.",
              "A page asks to allow “Hesba” to access its folder: tap “Allow”.",
              "You come back to Hesba automatically and see “Dropbox connected”."
            ],
            "notes": [
              "Each trip is kept in its own file named after the trip and the day it was created (e.g. “Trip - 2026-12-08.json”) inside a visible folder: Apps/Hesba in Dropbox. The app cannot see any file outside it.",
              "Deleted trips are kept in hesba-deleted.json so your other devices learn about the deletion. To bring a deleted trip back, tap Restore in “Deleted trips” in Settings, or import its file with “Import backup”.",
              "The connection stays active; you do not need to sign in again on the same device."
            ]
          }
        }
      }
    },
    "deleted": {
      "title": "Deleted trips",
      "body": "A deleted trip is not lost: restore it here with its members and expenses, and it comes back on all your devices.",
      "empty": "No deleted trips.",
      "when": "Deleted on {{date}}",
      "restore": "Restore",
      "restored": "Trip “{{name}}” restored"
    },
    "contact": {
      "title": "Contact",
      "body": "A question, a note or an idea to make Hesba better? We would love to hear from you.",
      "email": "Email us",
      "copy": "Copy email address",
      "copied": "Email address copied",
      "subject": "Hesba: a question or note"
    },
    "released": "Released on",
    "privacy": "Privacy policy",
    "app": {
      "title": "App",
      "body": "Install Hesba on this device, or send it to your friends."
    }
  },
  "update": {
    "title": "A new version of Hesba is ready",
    "body": "Update now to get the latest improvements. Your data is not affected.",
    "now": "Update now",
    "later": "Later"
  },
  "notFound": {
    "title": "Page not found",
    "goHome": "Back to home"
  },
  "routeError": {
    "title": "Something went wrong",
    "body": "Your data on this device is safe. Go back to your groups and try again.",
    "back": "Back to groups"
  },
  "groupForm": {
    "titleNew": "New group",
    "titleEdit": "Edit group",
    "name": "Group name",
    "namePlaceholder": "e.g. Chalet trip",
    "nameRequired": "Enter a group name",
    "icon": "Icon",
    "color": "Color",
    "currency": "Currency",
    "currencyHint": "Chosen once; it cannot change after the first expense.",
    "currencyLocked": "The currency is locked because this group has expenses.",
    "create": "Create",
    "save": "Save",
    "archive": "Archive group",
    "unarchive": "Unarchive",
    "archiveHint": "The group stays saved and moves to the Archived section.",
    "delete": "Delete group",
    "deleteConfirmText": "“{{name}}” and all its members, expenses and transfers will be deleted from this device and synced devices. You can bring it back later from Settings → Deleted trips.",
    "deleteConfirm": "Yes, delete the group"
  },
  "groups": {
    "memberCount_one": "{{count}} member",
    "memberCount_other": "{{count}} members"
  },
  "expenses": {
    "empty": "No expenses yet. Tap + to add the first one.",
    "addTitle": "Add expense",
    "editTitle": "Edit expense",
    "amount": "Amount",
    "backspace": "Delete digit",
    "payer": "Who paid?",
    "description": "Description",
    "descriptionPlaceholder": "e.g. Restaurant lunch",
    "category": "Category",
    "participants": "Participants",
    "preview": "Each person's share",
    "date": "Date and time",
    "save": "Save",
    "delete": "Delete expense",
    "deleted": "Expense deleted",
    "saveFailed": "Could not complete the action. Try again.",
    "noMembers": "Add at least one member to the group before recording expenses.",
    "paidBy": "Paid by {{name}}",
    "participantCount_one": "1 participant",
    "participantCount_other": "{{count}} participants",
    "errors": {
      "amount": "Enter a valid amount above zero",
      "participants": "Pick at least one participant"
    },
    "categories": {
      "food": "Food",
      "lodging": "Lodging",
      "transport": "Transport",
      "fuel": "Fuel",
      "groceries": "Groceries",
      "activities": "Activities",
      "other": "Other"
    }
  },
  "balances": {
    "empty": "No members yet. Add your friends to see balances.",
    "paid": "Paid",
    "share": "Share",
    "owed": "is owed",
    "owes": "owes",
    "settled": "settled",
    "whatsapp": "WhatsApp",
    "whatsappTo": "Send {{name}}'s summary on WhatsApp",
    "shareSummary": "Share summary"
  },
  "settle": {
    "suggested": "Transfers to settle up",
    "allSettled": "Everyone is settled, no transfers needed 🎉",
    "exactHint": "Exact amounts: after these transfers every balance is exactly zero.",
    "transferLine": "{{from}} → {{to}}",
    "done": "Mark as done",
    "record": "Record a transfer",
    "recordTitle": "Record a transfer",
    "recordSave": "Save",
    "from": "From",
    "to": "To",
    "amount": "Amount",
    "note": "Note (optional)",
    "completed": "Completed transfers",
    "noneCompleted": "No transfers recorded yet.",
    "delete": "Delete",
    "deleted": "Transfer deleted",
    "failed": "Could not complete the action. Try again.",
    "excessWarning": "This is more than what is owed (limit {{limit}}).",
    "excessConfirm": "Press Save again to confirm.",
    "errors": {
      "amount": "Enter a valid amount above zero",
      "sameMember": "Pick two different members"
    },
    "amountEcho": "Amount entered: {{amount}}"
  },
  "lock": {
    "title": "Hesba is locked",
    "entered": "{{count}} digits entered",
    "unlock": "Unlock",
    "wrong": "Wrong PIN",
    "delayed": "Too many wrong tries. Try again in {{seconds}} seconds.",
    "forgot": "Forgot PIN?",
    "backToPin": "Back",
    "resetGoogle": "Sign in to {{service}} on this device to remove the PIN. Your data will not change.",
    "signInReset": "Sign in to {{service}} and remove PIN",
    "googleFailed": "Sign-in failed. Please try again.",
    "wipeWarning": "Warning: without cloud sync the PIN can only be removed by permanently deleting all Hesba data on this device (groups, expenses and transfers). If you have no backup or data in your cloud account, you will not be able to get it back.",
    "wipeContinue": "I understand, continue",
    "wipeWord": "DELETE",
    "wipeType": "To confirm, type the word: {{word}}",
    "wipeConfirm": "Delete all data and remove PIN",
    "wipeFailed": "Could not delete the data. Please try again."
  },
  "pin": {
    "title": "PIN lock",
    "on": "Lock is on: the PIN is asked when the app opens and after 2 minutes in the background.",
    "off": "Off. Require a PIN to open the app on this device.",
    "set": "Set a PIN",
    "change": "Change PIN",
    "remove": "Remove PIN",
    "lockNow": "Lock now",
    "note": "The PIN is a screen lock on this device, not encryption of the data.",
    "setTitle": "Set a PIN",
    "changeTitle": "Change PIN",
    "removeTitle": "Remove PIN",
    "current": "Current PIN",
    "new": "New PIN",
    "again": "Repeat the new PIN",
    "rule": "4 to 6 digits.",
    "save": "Save",
    "invalid": "The PIN must be 4 to 6 digits",
    "mismatch": "The two PINs do not match",
    "wrongCurrent": "The current PIN is wrong",
    "failed": "Could not save. Please try again.",
    "setDone": "PIN set",
    "changeDone": "PIN changed",
    "removeDone": "PIN removed"
  },
  "install": {
    "hintTitle": "Install Hesba on this device",
    "hintBody": "It opens from its icon as a full-screen app and works offline.",
    "button": "Install the app",
    "hideHint": "Hide",
    "installed": "Hesba is installed on this device.",
    "accepted": "Hesba is installed. You will find it with your apps.",
    "sheetTitle": "Install Hesba",
    "stepsTitle": "Steps",
    "after": "Then open Hesba from its icon; it works even offline. Your data stays as it is.",
    "ios": {
      "steps": [
        "Tap the Share button at the bottom of Safari (on iPad: at the top).",
        "Scroll down the list and choose “Add to Home Screen”.",
        "Tap “Add” at the top: the Hesba icon appears with your apps."
      ]
    },
    "iosOther": {
      "steps": [
        "Tap the Share button next to your browser's address bar.",
        "Choose “Add to Home Screen”, then “Add”."
      ],
      "note": "If the option is missing, copy the link, open it in Safari and follow the same steps."
    },
    "android": {
      "steps": [
        "Open the browser menu (the three dots) at the top.",
        "Choose “Install app” or “Add to Home screen”.",
        "Tap “Install”: the Hesba icon appears with your apps."
      ],
      "note": "Easiest: open the link in Chrome, where the install button works directly."
    },
    "desktop": {
      "steps": [
        "Open the app in Chrome or Edge.",
        "Click the install icon at the end of the address bar, or open the menu and choose “Install Hesba” (in Edge: Apps, then Install this site as an app).",
        "Click “Install”: Hesba appears on the desktop and in the Start menu."
      ],
      "note": "On a Mac in Safari: File, then Add to Dock. Firefox cannot install apps."
    },
    "copyLink": "Copy link"
  },
  "share": {
    "button": "Share the app",
    "title": "Share Hesba",
    "body": "Scan the code with a phone camera, or send the link. Everyone gets their own copy and never sees your data.",
    "native": "Share link",
    "whatsapp": "Send on WhatsApp",
    "copy": "Copy link",
    "copied": "Link copied",
    "copyFailed": "Could not copy. Copy the link by hand.",
    "qrLabel": "QR code for the Hesba link",
    "message": "Hesba: a free app to split trip and group expenses equally. It works offline and your data stays on your device."
  }
}

```

## app/src/i18n/index.ts

```ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import ar from './ar.json';
import en from './en.json';

export const LANGUAGES = ['ar', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

void i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en } },
  lng: 'ar',
  fallbackLng: 'ar',
  supportedLngs: LANGUAGES,
  interpolation: { escapeValue: false },
  initAsync: false,
});

export default i18n;

```

## app/src/main.tsx

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './ui/theme.css'
import App from './ui/App'
import { listExpenses, listGroups, listMembers, listSettlements, repo } from './data/repo'
import { startSync } from './data/syncService'
import { requestPersistentStorage } from './data/persist'
import { loadSettings } from './ui/settings/settingsStore'
import { clearPin } from './ui/lock/lockStore'
import { listenForInstall } from './ui/install/installState'
import { setUpdateReady } from './ui/update/updateState'

loadSettings().catch((err: unknown) => {
  // IndexedDB unavailable: keep the boot/default settings (already applied) and carry on.
  console.error('Failed to load settings', err)
})

// A "forgot PIN" sign-in with Dropbox comes back here: proving the account removes the PIN.
startSync((r) => { if (r.ok && r.purpose === 'pinReset') void clearPin() })

// Keep the browser's install event for our own "Install the app" buttons (it fires early).
listenForInstall()

// Look for new versions now, on every return to the screen and hourly (production only: the
// dev server has no service worker).
if (import.meta.env.PROD) void import('./ui/update/registerUpdates').then((m) => m.startUpdateChecks())

// Ask the browser not to evict our local data on its own (best effort, silent).
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.DEV) {
  // Dev-only hook so e2e tests can seed and inspect data.
  (window as unknown as { __hesba: unknown }).__hesba = { repo, listGroups, listMembers, listExpenses, listSettlements, setUpdateReady }
}

```

## app/src/ui/App.tsx

```tsx
import { MotionConfig } from 'motion/react';
import { createHashRouter, Navigate, RouterProvider } from 'react-router';
import { LockGate } from './lock/LockGate';
import { ToastProvider } from './components/Toast';
import { GroupsPage } from './groups/GroupsPage';
import { MembersPage } from './members/MembersPage';
import { GroupPage } from './pages/GroupPage';
import { GuidePage } from '../guide/GuidePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RouteErrorPage } from './pages/RouteErrorPage';
import { ReportPage } from './report/ReportPage';
import { SettingsPage } from './settings/SettingsPage';
import { Shell } from './Shell';
import { UpdateBanner } from './update/UpdateBanner';

const router = createHashRouter([
  {
    path: '/',
    element: <Shell />,
    errorElement: <RouteErrorPage />,
    children: [
      { index: true, element: <GroupsPage /> },
      { path: 'g/:id', element: <Navigate to="expenses" replace /> },
      { path: 'g/:id/expenses', element: <GroupPage tab="expenses" /> },
      { path: 'g/:id/balances', element: <GroupPage tab="balances" /> },
      { path: 'g/:id/settle', element: <GroupPage tab="settle" /> },
      { path: 'g/:id/members', element: <MembersPage /> },
      { path: 'g/:id/report', element: <ReportPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'guide', element: <GuidePage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export default function App() {
  return (
    // reducedMotion="user": transforms are skipped when the device asks for reduced motion.
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <LockGate>
          <RouterProvider router={router} />
        </LockGate>
        <UpdateBanner />
      </ToastProvider>
    </MotionConfig>
  );
}

```

## app/src/ui/Shell.tsx

```tsx
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useOutlet } from 'react-router';
import { BackIcon, GuideIcon, LogoMark, SettingsIcon } from './components/icons';
import { pageVariants } from './components/motion';
import { SyncBadge } from './components/SyncBadge';
import { pageKey } from './pageKey';

function IconLink({ to, label, children, active }: { to: string; label: string; children: React.ReactNode; active: boolean }) {
  return (
    <Link to={to} aria-label={label} title={label} aria-current={active ? 'page' : undefined}
      className={`grid size-10 place-items-center rounded-full border transition-colors duration-200 ${active ? 'border-accent/50 bg-card text-accent' : 'border-line bg-card/70 text-muted hover:text-ink'}`}>
      {children}
    </Link>
  );
}

function TopBar() {
  const { t } = useTranslation();
  const { pathname, key } = useLocation();
  const navigate = useNavigate();
  const atHome = pathname === '/';
  // 'default' means this is the first entry in the app's history: going back would leave the app.
  const goBack = () => (key === 'default' ? navigate('/') : navigate(-1));

  return (
    <header className="no-print sticky top-0 z-20 pt-safe backdrop-blur-xl" style={{ background: 'color-mix(in oklab, var(--bg) 78%, transparent)' }}>
      <div className="mx-auto flex h-16 max-w-xl items-center gap-3 px-4">
        {!atHome && (
          <button type="button" onClick={goBack} aria-label={t('nav.back')} title={t('nav.back')}
            className="grid size-10 place-items-center rounded-full border border-line bg-card/70 text-ink transition-colors hover:bg-card">
            <BackIcon size={20} />
          </button>
        )}
        <Link to="/" className="flex items-center gap-2.5" aria-label={t('nav.home')}>
          <LogoMark size={30} />
          <span className="text-xl font-bold tracking-tight text-sunset">{t('app.name')}</span>
        </Link>
        <nav className="ms-auto flex items-center gap-2">
          <SyncBadge />
          <IconLink to="/guide" label={t('nav.guide')} active={pathname === '/guide'}><GuideIcon size={20} /></IconLink>
          <IconLink to="/settings" label={t('nav.settings')} active={pathname === '/settings'}><SettingsIcon size={20} /></IconLink>
        </nav>
      </div>
    </header>
  );
}

export function Shell() {
  const location = useLocation();
  const outlet = useOutlet();

  return (
    <div className="relative min-h-dvh overflow-x-clip">
      {/* Sunset glow behind the top of every screen. */}
      <div aria-hidden="true" className="no-print pointer-events-none fixed inset-x-0 top-0 -z-0 h-72 opacity-60"
        style={{ background: 'radial-gradient(60% 100% at 50% 0%, var(--glow), transparent 70%)' }} />
      <TopBar />
      <AnimatePresence mode="wait" initial={false}>
        <motion.main key={pageKey(location.pathname)} variants={pageVariants} initial="initial" animate="enter" exit="exit"
          className="relative mx-auto w-full max-w-xl px-4 pt-2"
          style={{ paddingBottom: 'calc(7rem + var(--safe-bottom))' }}>
          {outlet}
        </motion.main>
      </AnimatePresence>
    </div>
  );
}

```

## app/src/ui/balances/BalancesTab.tsx

```tsx
import { motion, useReducedMotion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { formatAmount } from '../../core/money';
import { groupSummaryMessage, memberMessage, waLink } from '../../core/whatsapp';
import type { Group, Member } from '../../core/types';
import { Avatar } from '../components/Avatar';
import { Card } from '../components/Card';
import { ghostButtonClass, primaryButtonClass } from '../components/fields';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Placeholder } from '../pages/PageHeader';
import { openWhatsApp, type Finance } from './finance';

interface BalancesTabProps {
  group: Group;
  members: Member[];
  finance: Finance;
}

export function BalancesTab({ group, members, finance }: BalancesTabProps) {
  const { t, i18n } = useTranslation();
  const reduce = useReducedMotion();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const { balances, transfers, names } = finance;
  if (balances.length === 0) return <Placeholder text={t('balances.empty')} />;

  const money = (n: number) => formatAmount(n, group.currency, lang);
  const max = Math.max(...balances.map((b) => Math.abs(b.net)));
  const byId = new Map(members.map((m) => [m.id, m]));

  return (
    <div className="grid gap-4">
      <StaggerList className="grid gap-3">
        {balances.map((b) => {
          const m = byId.get(b.memberId);
          const name = names.get(b.memberId) ?? '';
          const deleted = finance.deletedIds.has(b.memberId);
          const pct = max > 0 ? (Math.abs(b.net) / max) * 100 : 0;
          const tone = b.net > 0 ? 'text-pos' : b.net < 0 ? 'text-neg' : 'text-muted';
          return (
            <StaggerItem key={b.memberId}>
              <Card data-testid="balance-row" className="grid gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={name} muted={deleted || m?.leftAt !== undefined} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-2 font-semibold">
                      <span className="truncate">{name}</span>
                      {deleted && <span data-testid="deleted-marker" className="shrink-0 rounded-full border border-line bg-card-2 px-2 py-0.5 text-xs font-semibold text-muted">{t('members.deleted')}</span>}
                    </p>
                    <p className="text-xs text-muted">
                      {t('balances.paid')} <span className="tabular">{money(b.paid)}</span> · {t('balances.share')} <span className="tabular">{money(b.share)}</span>
                    </p>
                  </div>
                  <div className="text-end">
                    <p data-testid="balance-net" className={`tabular font-bold ${tone}`}>
                      {b.net > 0 ? '+' : b.net < 0 ? '−' : ''}{money(Math.abs(b.net))}
                    </p>
                    <p className={`text-xs ${tone}`}>
                      {b.net > 0 ? t('balances.owed') : b.net < 0 ? t('balances.owes') : t('balances.settled')}
                    </p>
                  </div>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-card-2" aria-hidden="true">
                  <motion.div data-testid="balance-bar" className={`h-full rounded-full ${b.net >= 0 ? 'bg-pos' : 'bg-neg'}`}
                    initial={{ width: reduce ? `${pct}%` : '0%' }} animate={{ width: `${pct}%` }}
                    transition={reduce ? { duration: 0 } : { duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
                </div>
                <div>
                  <button type="button" className={ghostButtonClass} aria-label={t('balances.whatsappTo', { name })}
                    onClick={() => openWhatsApp(waLink(m?.phone, memberMessage(group.name, b, transfers, names, group.currency, lang)))}>
                    {t('balances.whatsapp')}
                  </button>
                </div>
              </Card>
            </StaggerItem>
          );
        })}
      </StaggerList>
      <button type="button" className={primaryButtonClass}
        onClick={() => openWhatsApp(waLink(undefined, groupSummaryMessage(group.name, balances, transfers, names, group.currency, lang)))}>
        {t('balances.shareSummary')}
      </button>
    </div>
  );
}

```

## app/src/ui/balances/finance.ts

```ts
import { computeBalances, type MemberBalance } from '../../core/balances';
import { suggestTransfers, type Transfer } from '../../core/settle';
import type { Expense, Id, Member, Settlement } from '../../core/types';

export interface Finance {
  balances: MemberBalance[];
  transfers: Transfer[];
  names: Map<Id, string>;
  /** Deleted members that still appear in balances (shown with a "deleted" marker). */
  deletedIds: Set<Id>;
}

/**
 * Everything the balances / settle screens and WhatsApp messages need, derived (never stored).
 * `members` must include deleted members (listMembers(id, { includeDeleted: true })): a record
 * synced from another device may still reference one.
 */
export function deriveFinance(members: Member[], expenses: Expense[], settlements: Settlement[]): Finance {
  const balances = computeBalances(members, expenses, settlements);
  const order = [...members].sort((a, b) => a.joinOrder - b.joinOrder).map((m) => m.id);
  return {
    balances,
    transfers: suggestTransfers(balances, order),
    names: new Map(members.map((m) => [m.id, m.name])),
    deletedIds: new Set(members.filter((m) => m.deleted).map((m) => m.id)),
  };
}

/** A member's name, with the "deleted" marker for a deleted member who still has activity. */
export function memberLabel(finance: Finance, id: Id, t: (key: 'members.deletedName', o: { name: string }) => string): string {
  const name = finance.names.get(id) ?? '';
  return finance.deletedIds.has(id) ? t('members.deletedName', { name }) : name;
}

/**
 * Who can be picked as a party of a recorded transfer: every live member, then deleted members who
 * still have a non-zero balance (labeled with the "deleted" marker) so a suggested transfer that
 * involves one is visible and can be settled.
 */
export function transferParties(
  members: Member[], finance: Finance, t: (key: 'members.deletedName', o: { name: string }) => string,
): { id: Id; label: string }[] {
  const live = members.filter((m) => !m.deleted).map((m) => ({ id: m.id, label: m.name }));
  const liveIds = new Set(live.map((p) => p.id));
  const deleted = finance.balances
    .filter((b) => b.net !== 0 && finance.deletedIds.has(b.memberId) && !liveIds.has(b.memberId))
    .map((b) => ({ id: b.memberId, label: memberLabel(finance, b.memberId, t) }));
  return [...live, ...deleted];
}

/** The repo reads loadFinance needs (the app repo, or a test repo bound to another database). */
export interface FinanceSource {
  listMembers(groupId: Id, o?: { includeDeleted?: boolean }): Promise<Member[]>;
  listExpenses(groupId: Id, o?: { includeDeleted?: boolean }): Promise<Expense[]>;
  listSettlements(groupId: Id, o?: { includeDeleted?: boolean }): Promise<Settlement[]>;
}

/**
 * Loads a group's live records plus every member (deleted included) and derives its finance.
 * `members` is the live list for pickers/lists; `allMembers` feeds deriveFinance / buildWorkbook.
 */
export async function loadFinance(src: FinanceSource, groupId: Id) {
  const allMembers = await src.listMembers(groupId, { includeDeleted: true });
  const members = allMembers.filter((m) => !m.deleted);
  const expenses = await src.listExpenses(groupId);
  const settlements = await src.listSettlements(groupId);
  return { members, allMembers, expenses, settlements, finance: deriveFinance(allMembers, expenses, settlements) };
}

/** Opens a wa.me link in a new tab/app. */
export function openWhatsApp(link: string): void {
  window.open(link, '_blank', 'noopener,noreferrer');
}

```

## app/src/ui/components/Avatar.tsx

```tsx
/** Warm palette for avatars, picked deterministically from the name. */
const PALETTE = ['#ff5e7a', '#ff8a6b', '#ffb066', '#ffc371', '#f7768e', '#e9a178', '#ff9f8a', '#f2b48c'];

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)!) | 0;
  return Math.abs(h);
}

/** First letter of the name. Only one letter: two isolated Arabic letters would join into a word. */
function initial(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return Array.from(first)[0]?.toLocaleUpperCase() ?? '?';
}

const SIZES = { sm: 'size-8 text-sm', md: 'size-11 text-base', lg: 'size-14 text-xl' } as const;

interface AvatarProps {
  name: string;
  color?: string;
  size?: keyof typeof SIZES;
  /** Dimmed look for members who left the group. */
  muted?: boolean;
  className?: string;
}

export function Avatar({ name, color, size = 'md', muted = false, className = '' }: AvatarProps) {
  const bg = color ?? PALETTE[hash(name) % PALETTE.length];
  return (
    <span
      className={`inline-grid shrink-0 select-none place-items-center rounded-full font-semibold text-on-accent ring-2 ring-bg ${SIZES[size]} ${muted ? 'opacity-45 grayscale' : ''} ${className}`}
      style={{ background: `linear-gradient(140deg, ${bg}, color-mix(in oklab, ${bg} 70%, #ffd6a0))` }}
      title={name}
      aria-hidden="true"
    >
      {initial(name)}
    </span>
  );
}

```

## app/src/ui/components/Card.tsx

```tsx
import type { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  /** Adds hover/press feedback for cards that act as links or buttons. */
  interactive?: boolean;
  /** Theme B hero surface: the sunset gradient with dark ink. */
  tone?: 'default' | 'sunset';
}

export function Card({ interactive = false, tone = 'default', className = '', ...rest }: CardProps) {
  const base = 'rounded-3xl p-4 shadow-card';
  const look = tone === 'sunset'
    ? 'bg-sunset text-on-accent shadow-glow'
    : 'border border-line bg-card text-ink';
  const feel = interactive
    ? 'transition-[transform,background-color,border-color] duration-200 hover:border-accent/40 active:scale-[0.985]'
    : '';
  return <div className={`${base} ${look} ${feel} ${className}`} {...rest} />;
}

```

## app/src/ui/components/Fab.tsx

```tsx
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { PlusIcon } from './icons';

interface FabProps {
  /** Accessible label (the button shows only an icon). */
  label: string;
  onClick: () => void;
  icon?: ReactNode;
}

/**
 * Floating action button, bottom inline-end. Rotates 90° while pressed (disabled with reduced motion).
 * Rendered into <body>: the page transition animates `transform` on <main>, and a transformed
 * ancestor turns `position: fixed` into "fixed to that ancestor", so inside the page the button
 * would sit below the content and then jump to the screen corner when the animation ends.
 */
export function Fab({ label, onClick, icon }: FabProps) {
  return createPortal(
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      initial={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      whileHover={{ scale: 1.05 }}
      whileTap={{ rotate: 90, scale: 0.92 }}
      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      className="fixed end-5 z-30 grid size-15 place-items-center rounded-full bg-sunset text-on-accent shadow-glow"
      style={{ bottom: 'calc(1.25rem + var(--safe-bottom))' }}
    >
      {icon ?? <PlusIcon size={28} strokeWidth={2.4} />}
    </motion.button>,
    document.body,
  );
}

```

## app/src/ui/components/Sheet.tsx

```tsx
import { AnimatePresence, motion, useDragControls, type PanInfo } from 'motion/react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { CloseIcon } from './icons';
import { sheetSpring } from './motion';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Optional sticky footer (e.g. a save button). */
  footer?: ReactNode;
}

/** Bottom sheet that springs up from the bottom edge. Drag down, tap the scrim or press Escape to close. */
export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const dragControls = useDragControls();
  // Callers pass inline arrows; keep the latest in a ref so the open/close effect runs only when `open` changes
  // (re-running it would steal focus from inputs on every parent render).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCloseRef.current();
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 600) onClose();
  };

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div className="absolute inset-0 bg-scrim backdrop-blur-[2px]" onClick={onClose}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            className="relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[2rem] border border-b-0 border-line bg-card shadow-card outline-none"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={sheetSpring}
            // Drag starts only from the handle/header, so the body keeps native touch scrolling.
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.6 }}
            onDragEnd={onDragEnd}
          >
            <div className="shrink-0 cursor-grab touch-none pt-3 active:cursor-grabbing" onPointerDown={(e) => dragControls.start(e)}>
              <div className="mx-auto h-1.5 w-11 rounded-full bg-line" aria-hidden="true" />
              <header className="flex items-center justify-between gap-3 px-5 pt-3 pb-2">
                <h2 id={titleId} className="text-lg font-bold">{title}</h2>
                <button type="button" onClick={onClose} aria-label={t('common.close')}
                  className="grid size-9 place-items-center rounded-full bg-card-2 text-muted transition-colors hover:text-ink">
                  <CloseIcon size={18} />
                </button>
              </header>
            </div>
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-5">{children}</div>
            {footer && <div className="border-t border-line px-5 pt-3" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>{footer}</div>}
            {!footer && <div style={{ height: 'var(--safe-bottom)' }} />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

```

## app/src/ui/components/StaggerList.tsx

```tsx
import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { staggerContainer, staggerItem } from './motion';

interface StaggerListProps {
  children: ReactNode;
  className?: string;
  /** Rendered element; defaults to a <ul>. Use StaggerItem (an <li> by default) for children. */
  as?: 'ul' | 'ol' | 'div';
}

/** List whose items enter one after another (70ms apart). */
export function StaggerList({ children, className, as = 'ul' }: StaggerListProps) {
  const Tag = motion[as];
  return (
    <Tag className={className} variants={staggerContainer} initial="hidden" animate="show">
      {children}
    </Tag>
  );
}

export function StaggerItem({ children, className, as = 'li' }: { children: ReactNode; className?: string; as?: 'li' | 'div' }) {
  const Tag = motion[as];
  return (
    <Tag className={className} variants={staggerItem} layout="position">
      {children}
    </Tag>
  );
}

```

## app/src/ui/components/SwipeRow.tsx

```tsx
import { animate, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import { useEffect, useRef, type ReactNode } from 'react';
import { sheetSpring } from './motion';

const ACTION_W = 92;

interface SwipeRowProps {
  children: ReactNode;
  /** Label and handler of the action revealed under the row (e.g. delete). */
  actionLabel: string;
  actionIcon?: ReactNode;
  onAction: () => void;
  /** Controlled: only one row is open at a time. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * iOS-style swipe row: swipe toward the start edge to reveal an action at the end edge (RTL-aware:
 * in Arabic you swipe right, in English left). A long swipe triggers the action straight away.
 * While a row is dragged or open, a tap on it does not navigate; it closes the row instead.
 */
export function SwipeRow({ children, actionLabel, actionIcon, onAction, open, onOpenChange }: SwipeRowProps) {
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';
  const sign = rtl ? 1 : -1; // direction the row moves to reveal the action
  const x = useMotionValue(0);
  const actionOpacity = useTransform(x, (v) => Math.min(1, Math.abs(v) / 24));
  const moved = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = animate(x, open ? sign * ACTION_W : 0, sheetSpring);
    return () => c.stop();
  }, [open, sign, x]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const dist = info.offset.x * sign; // positive = toward revealing
    const width = box.current?.offsetWidth ?? 320;
    if (dist > width * 0.55) {
      onOpenChange(true);
      animate(x, sign * ACTION_W, sheetSpring);
      onAction();
      return;
    }
    const shouldOpen = open ? dist > -ACTION_W / 3 : dist > ACTION_W / 2 || info.velocity.x * sign > 400;
    onOpenChange(shouldOpen);
    animate(x, shouldOpen ? sign * ACTION_W : 0, sheetSpring);
  };

  return (
    <div ref={box} className="relative select-none overflow-hidden rounded-3xl">
      <motion.button type="button" onClick={onAction} tabIndex={open ? 0 : -1} aria-hidden={!open}
        style={{ opacity: actionOpacity, width: ACTION_W }}
        className="absolute inset-y-0 end-0 flex flex-col items-center justify-center gap-1 rounded-3xl bg-neg text-sm font-semibold text-white">
        {actionIcon}
        {actionLabel}
      </motion.button>
      <motion.div
        style={{ x, touchAction: 'pan-y' }}
        drag="x"
        dragDirectionLock
        dragConstraints={rtl ? { left: 0, right: ACTION_W } : { left: -ACTION_W, right: 0 }}
        dragElastic={{ left: rtl ? 0.05 : 0.5, right: rtl ? 0.5 : 0.05 }}
        dragMomentum={false}
        onPointerDown={() => { moved.current = false; }}
        onDragStart={() => { moved.current = true; }}
        onDragEnd={onDragEnd}
        onClickCapture={(e) => {
          if (moved.current || open) {
            e.preventDefault();
            e.stopPropagation();
            if (!moved.current) onOpenChange(false);
          }
        }}
        className="relative"
      >
        {children}
      </motion.div>
    </div>
  );
}

```

## app/src/ui/components/SyncBadge.tsx

```tsx
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { activeProvider$, providerById } from '../../data/cloud';
import { syncNow, syncState$ } from '../../data/syncService';
import type { SyncState } from '../../data/sync';
import { useSubscribable } from '../useSubscribable';
import { useToast } from './toastContext';

const TONE: Record<SyncState, string> = {
  idle: 'text-muted',
  syncing: 'text-accent animate-pulse',
  ok: 'text-pos',
  offline: 'text-muted',
  needsLogin: 'text-neg',
  error: 'text-neg',
};

const BADGE = 'grid size-10 place-items-center rounded-full border border-line bg-card/70';

/**
 * Small cloud icon in the top bar showing the sync state. Hidden when sync is not in use.
 * When the cloud session has ended it becomes a button: the tap is the user gesture a sign-in
 * popup needs (Google), or starts the sign-in redirect (Dropbox); sync resumes right after.
 */
export function SyncBadge() {
  const { t } = useTranslation();
  const toast = useToast();
  const state = useSubscribable(syncState$);
  const provider = providerById(useSubscribable(activeProvider$));
  const [busy, setBusy] = useState(false);
  const needsLogin = state === 'needsLogin';
  // Load the popup script (Google) early so the tap opens it without awaiting anything first.
  useEffect(() => { if (needsLogin) provider?.preload(); }, [needsLogin, provider]);
  if (!provider?.configured()) return null;
  const icon = <CloudIcon state={state} />;

  if (needsLogin) {
    const label = t('settings.sync.badge.tapToSignIn', { service: provider.name });
    const reconnect = async () => {
      if (busy) return;
      setBusy(true);
      try {
        await provider.signIn('connect'); // Dropbox leaves the page and come back signed in
        void syncNow();
      } catch {
        toast.show({ message: t('settings.sync.signInFailed') });
      } finally {
        setBusy(false);
      }
    };
    return (
      <button type="button" aria-label={label} title={label} data-testid="sync-badge" data-state={state} disabled={busy}
        onClick={() => void reconnect()} className={`${BADGE} ${TONE[state]} transition-colors hover:bg-card`}>
        {icon}
      </button>
    );
  }

  const label = t(`settings.sync.badge.${state}`);
  return (
    <span role="img" aria-label={label} title={label} data-testid="sync-badge" data-state={state}
      className={`${BADGE} ${TONE[state]}`}>
      {icon}
    </span>
  );
}

function CloudIcon({ state }: { state: SyncState }) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10a4 4 0 0 1-.5 8H7Z" />
      {state === 'ok' && <path d="m9.5 13.5 2 2 3.5-3.5" />}
      {state === 'offline' && <path d="m4 4 16 16" />}
      {(state === 'needsLogin' || state === 'error') && <path d="M12 11v3M12 16.5v.01" />}
    </svg>
  );
}

```

## app/src/ui/components/Tabs.tsx

```tsx
import { motion } from 'motion/react';
import { useId, type KeyboardEvent } from 'react';

export interface TabItem<T extends string> {
  value: T;
  label: string;
}

interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the tab list. */
  label: string;
  className?: string;
}

/** Segmented tabs with a sliding gradient indicator (shared layout animation). */
export function Tabs<T extends string>({ items, value, onChange, label, className = '' }: TabsProps<T>) {
  const layoutId = useId();

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = items.findIndex((it) => it.value === value);
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    if (!step) return;
    e.preventDefault();
    const next = items[(i + step + items.length) % items.length];
    onChange(next.value);
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  };

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKey}
      className={`flex gap-1 rounded-2xl border border-line bg-card p-1 ${className}`}>
      {items.map((it) => {
        const active = it.value === value;
        return (
          <button key={it.value} type="button" role="tab" data-value={it.value} aria-selected={active}
            tabIndex={active ? 0 : -1} onClick={() => onChange(it.value)}
            className={`relative flex-1 rounded-xl px-3 py-2 text-sm font-semibold transition-colors duration-200 ${active ? 'text-on-accent' : 'text-muted hover:text-ink'}`}>
            {active && (
              <motion.span layoutId={layoutId} className="absolute inset-0 rounded-xl bg-sunset shadow-glow"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
            )}
            <span className="relative">{it.label}</span>
          </button>
        );
      })}
    </div>
  );
}

```

## app/src/ui/components/Toast.tsx

```tsx
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ToastContext, type ToastOptions } from './toastContext';

interface ActiveToast extends ToastOptions {
  id: number;
}

const DEFAULT_DURATION = 4000;

/** Holds one toast at a time (a new one replaces the current), shown above the FAB. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const nextId = useRef(1);

  const dismiss = useCallback((id?: number) => {
    setToast((cur) => (cur && (id === undefined || cur.id === id) ? null : cur));
  }, []);

  const show = useCallback((opts: ToastOptions) => {
    const id = nextId.current++;
    setToast({ ...opts, id });
    return id;
  }, []);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-4"
        style={{ bottom: 'calc(6.25rem + var(--safe-bottom))' }} role="status" aria-live="polite">
        <AnimatePresence mode="popLayout">
          {toast && <ToastView key={toast.id} toast={toast} onDone={() => dismiss(toast.id)} />}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: ActiveToast; onDone: () => void }) {
  const duration = toast.duration ?? DEFAULT_DURATION;

  useEffect(() => {
    const timer = window.setTimeout(onDone, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDone]);

  return (
    <motion.div
      className="pointer-events-auto relative flex w-full max-w-md items-center gap-3 overflow-hidden rounded-2xl border border-line bg-card-2 py-3 ps-4 pe-2 text-sm text-ink shadow-card"
      initial={{ opacity: 0, y: 24, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.98, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
    >
      <span className="flex-1">{toast.message}</span>
      {toast.actionLabel && (
        <button type="button" onClick={() => { toast.onAction?.(); onDone(); }}
          className="rounded-xl px-3 py-1.5 font-bold text-accent transition-colors hover:bg-card">
          {toast.actionLabel}
        </button>
      )}
      {/* Remaining-time bar (a plain CSS transition; reduced motion makes it instant). */}
      <span className="absolute bottom-0 h-0.5 bg-sunset start-0" aria-hidden="true"
        style={{ width: '100%', animation: `hesba-toast-timer ${duration}ms linear forwards` }} />
    </motion.div>
  );
}

```

## app/src/ui/components/fields.ts

```ts
/** Shared look for text inputs and selects inside sheets. */
export const inputClass =
  'w-full rounded-2xl border border-line bg-bg px-4 py-3 text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-accent disabled:opacity-55';
export const labelClass = 'mb-1.5 block text-sm font-medium text-muted';
export const primaryButtonClass =
  'w-full rounded-2xl bg-sunset px-5 py-3 font-semibold text-on-accent shadow-glow transition-transform active:scale-[0.98] disabled:opacity-55';
export const ghostButtonClass =
  'rounded-xl border border-line bg-card-2 px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-accent/50';

```

## app/src/ui/components/icons.tsx

```tsx
import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 22, children, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const PlusIcon = (p: IconProps) => <Svg {...p}><path d="M12 5v14M5 12h14" /></Svg>;
export const CloseIcon = (p: IconProps) => <Svg {...p}><path d="M6 6l12 12M18 6 6 18" /></Svg>;
export const TrashIcon = (p: IconProps) => <Svg {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></Svg>;
export const CheckIcon = (p: IconProps) => <Svg {...p}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
/** Points "back" in reading direction: flips automatically in RTL. */
export const BackIcon = ({ className = '', ...p }: IconProps) => (
  <Svg className={`rtl:-scale-x-100 ${className}`} {...p}><path d="M15 5l-7 7 7 7" /></Svg>
);
export const ChevronIcon = ({ className = '', ...p }: IconProps) => (
  <Svg className={`rtl:-scale-x-100 ${className}`} {...p}><path d="m9 5 7 7-7 7" /></Svg>
);
export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
    <circle cx="16" cy="7" r="2.2" />
    <circle cx="10" cy="17" r="2.2" />
  </Svg>
);
export const GuideIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
    <path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5zM9 8h7M9 11.5h5" />
  </Svg>
);
export const UsersIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 19.5c.8-3.2 3.2-5 6-5s5.2 1.8 6 5M15.5 4.9a3.2 3.2 0 0 1 0 6.2M17.5 14.7c1.8.6 3 2.3 3.5 4.8" />
  </Svg>
);
export const ReportIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 3h7l5 5v13H7z" />
    <path d="M14 3v5h5M10 13h6M10 17h4" />
  </Svg>
);

export const ShareIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" />
    <path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" />
  </Svg>
);
export const InstallIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" />
    <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
  </Svg>
);
export const MailIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7 8 6 8-6" />
  </Svg>
);
export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" />
    <path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5" />
  </Svg>
);
/** Apple's Share symbol (a box with an arrow up), as Safari draws it. */
export const IosShareIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3.5v11M8 7.5l4-4 4 4" />
    <path d="M8.5 10.5H7a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1.5" />
  </Svg>
);
/** "Add to Home Screen" symbol: a plus in a rounded square. */
export const AddSquareIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="16" height="16" rx="4" />
    <path d="M12 8.5v7M8.5 12h7" />
  </Svg>
);
/** Browser menu (three vertical dots). */
export const MenuDotsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="5.5" r="1.1" fill="currentColor" /><circle cx="12" cy="12" r="1.1" fill="currentColor" /><circle cx="12" cy="18.5" r="1.1" fill="currentColor" />
  </Svg>
);

/** The Hesba app icon (same image as the installed app icon). */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}icons/icon-192-v2.png`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="select-none"
    />
  );
}

```

## app/src/ui/components/motion.ts

```ts
import { useAnimate, useReducedMotion, type Transition, type Variants } from 'motion/react';

/** Shared easing: a soft "ease-out-quint" that suits the warm, unhurried feel of theme B. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Page transitions: fade + 14px slide, 0.35s. */
export const PAGE_SLIDE_PX = 14;
export const pageTransition: Transition = { duration: 0.35, ease: EASE_OUT };
export const pageVariants: Variants = {
  initial: { opacity: 0, y: PAGE_SLIDE_PX },
  enter: { opacity: 1, y: 0, transition: pageTransition },
  exit: { opacity: 0, y: -PAGE_SLIDE_PX / 2, transition: { ...pageTransition, duration: 0.2 } },
};

/** Spring used by bottom sheets and other "physical" movement. */
export const sheetSpring: Transition = { type: 'spring', stiffness: 380, damping: 36, mass: 0.9 };

/** List entrance: children appear one after another, 70ms apart. */
export const STAGGER_S = 0.07;
export const staggerContainer: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: STAGGER_S, delayChildren: 0.05 } },
};
export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: EASE_OUT } },
};

/**
 * Horizontal shake for invalid input. Attach `scope` as the ref of the element to shake and call `shake()`.
 * With reduced motion it pulses opacity instead of moving.
 */
export function useShake<T extends Element = HTMLDivElement>() {
  const [scope, animate] = useAnimate<T>();
  const reduce = useReducedMotion();
  const shake = () => {
    if (!scope.current) return;
    if (reduce) void animate(scope.current, { opacity: [1, 0.55, 1] }, { duration: 0.3 });
    else void animate(scope.current, { x: [0, -9, 9, -7, 7, -4, 4, 0] }, { duration: 0.45, ease: 'easeOut' });
  };
  return [scope, shake] as const;
}

```

## app/src/ui/components/toastContext.ts

```ts
import { createContext, useContext } from 'react';

export interface ToastOptions {
  message: string;
  /** Optional action, e.g. "Undo". The toast closes after the action runs. */
  actionLabel?: string;
  onAction?: () => void;
  /** Auto-dismiss delay in ms (default 4000). Task 9's undo toast uses 5000. */
  duration?: number;
}

export interface ToastApi {
  show: (opts: ToastOptions) => number;
  dismiss: (id?: number) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}

```

## app/src/ui/expenses/AmountPad.tsx

```tsx
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { DECIMAL_MARK, DIGITS } from './amountText';

interface AmountPadProps {
  value: string;
  onChange: (value: string) => void;
  /** Decimal places of the group's currency. */
  decimals: number;
  currency: string;
  /** Ref of the element that shakes on invalid input. */
  shakeRef: Ref<HTMLDivElement>;
  invalid?: boolean;
  describedBy?: string;
}

const MAX_LENGTH = 14;
const SEPARATORS = /[.,٫]/;
/** Calculator layout: 7 8 9 / 4 5 6 / 1 2 3 (then . 0 ⌫). */
const ROWS = [7, 8, 9, 4, 5, 6, 1, 2, 3];

const keyClass = 'grid h-14 place-items-center rounded-2xl bg-card-2 text-2xl font-semibold text-ink transition-[transform,background-color] active:scale-95 active:bg-line';

/**
 * Big amount display plus a one-handed keypad. The display is a real input (inputMode decimal), so
 * typing or pasting with the device keyboard works too. Parsing is always done by parseAmount.
 */
export function AmountPad({ value, onChange, decimals, currency, shakeRef, invalid, describedBy }: AmountPadProps) {
  const { t } = useTranslation();
  const digits = DIGITS;
  const sep = DECIMAL_MARK;

  const press = (digit: number) => {
    const at = value.search(SEPARATORS);
    if (value.length >= MAX_LENGTH) return;
    if (at >= 0 && value.length - at - 1 >= decimals) return;
    // Replace a lone leading zero instead of stacking zeros.
    onChange(value === digits[0] ? digits[digit] : value + digits[digit]);
  };
  const pressSep = () => {
    if (decimals === 0 || SEPARATORS.test(value) || value.length >= MAX_LENGTH) return;
    onChange((value === '' ? digits[0] : value) + sep);
  };
  const back = () => onChange(Array.from(value).slice(0, -1).join(''));

  // Keep focus where it is (e.g. in the input) when a pad key is pressed.
  const keep = (e: { preventDefault: () => void }) => e.preventDefault();

  return (
    <div>
      <div ref={shakeRef} className={`flex min-w-0 items-baseline justify-center gap-2 rounded-3xl border bg-bg px-4 py-3 transition-colors focus-within:border-accent ${invalid ? 'border-neg' : 'border-line'}`}>
        <input
          aria-label={t('expenses.amount')}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          placeholder={digits[0]}
          value={value}
          maxLength={MAX_LENGTH}
          onChange={(e) => onChange(e.target.value)}
          size={1}
          className="tabular w-0 min-w-0 flex-1 bg-transparent text-center text-4xl font-bold text-ink outline-none placeholder:text-muted/50"
        />
        <span className="shrink-0 text-base font-semibold text-muted">{currency}</span>
      </div>
      <div dir="ltr" className="mt-3 grid grid-cols-3 gap-2">
        {ROWS.map((n) => (
          <button key={n} type="button" className={keyClass} onMouseDown={keep} onClick={() => press(n)}>{digits[n]}</button>
        ))}
        <button type="button" className={keyClass} onMouseDown={keep} onClick={pressSep}
          disabled={decimals === 0}>{sep}</button>
        <button type="button" className={keyClass} onMouseDown={keep} onClick={() => press(0)}>{digits[0]}</button>
        <button type="button" className={`${keyClass} text-lg`} onMouseDown={keep} onClick={back} aria-label={t('expenses.backspace')}>⌫</button>
      </div>
    </div>
  );
}

```

## app/src/ui/expenses/ExpenseSheet.tsx

```tsx
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { currencyDecimals, formatAmount, parseAmount } from '../../core/money';
import { activeMembers, defaultParticipants } from '../../core/membership';
import { splitExpense } from '../../core/split';
import type { Category, Expense, Group, Id, Member } from '../../core/types';
import { repo } from '../../data/repo';
import { Avatar } from '../components/Avatar';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { useShake } from '../components/motion';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { minorToInput, toLocalInput, type Lang } from './amountText';
import { AmountPad } from './AmountPad';
import { CATEGORIES } from './categories';
import { ParticipantPicker } from './ParticipantPicker';

const FORM_ID = 'expense-form';
export const UNDO_MS = 5000;

type SaveInput = Parameters<typeof repo.saveExpense>[0];

interface ExpenseSheetProps {
  open: boolean;
  onClose: () => void;
  group: Group;
  /**
   * Every member of the group, deleted ones included, by join order. Deleted members are never
   * offered for a new expense; on an edit those already on the expense stay (labeled) so saving
   * does not silently re-split it.
   */
  members: Member[];
  /** All expenses including soft-deleted ones (the next seq must skip them too). */
  allExpenses: Expense[];
  /** Present when editing. */
  expense?: Expense;
}

export function ExpenseSheet({ open, onClose, group, members, allExpenses, expense }: ExpenseSheetProps) {
  const { t } = useTranslation();
  const toast = useToast();

  const save = async (input: SaveInput) => {
    try {
      await repo.saveExpense(input);
      onClose();
    } catch {
      toast.show({ message: t('expenses.saveFailed') });
    }
  };

  const remove = async () => {
    if (!expense) return;
    try {
      await repo.deleteExpense(expense.id);
    } catch {
      toast.show({ message: t('expenses.saveFailed') });
      return;
    }
    onClose();
    toast.show({
      message: t('expenses.deleted'),
      actionLabel: t('common.undo'),
      duration: UNDO_MS,
      onAction: () => { void repo.restoreExpense(expense.id).catch(() => toast.show({ message: t('expenses.saveFailed') })); },
    });
  };

  const empty = expense ? members.length === 0 : !members.some((m) => !m.deleted);
  return (
    <Sheet open={open} onClose={onClose} title={expense ? t('expenses.editTitle') : t('expenses.addTitle')}
      footer={<button type="submit" form={FORM_ID} className={primaryButtonClass} disabled={empty}>{t('expenses.save')}</button>}>
      {empty ? (
        <p className="py-6 text-center text-sm leading-relaxed text-muted">{t('expenses.noMembers')}</p>
      ) : (
        <ExpenseFields key={expense?.id ?? 'new'} group={group} members={members} allExpenses={allExpenses}
          expense={expense} onSave={save} onDelete={() => void remove()} />
      )}
    </Sheet>
  );
}

interface FieldsProps extends Pick<ExpenseSheetProps, 'group' | 'members' | 'allExpenses' | 'expense'> {
  onSave: (input: SaveInput) => Promise<void>;
  onDelete: () => void;
}

function sameSet(a: ReadonlySet<Id>, b: readonly Id[]): boolean {
  return a.size === b.length && b.every((id) => a.has(id));
}

function ExpenseFields({ group, members, allExpenses, expense, onSave, onDelete }: FieldsProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'ar';
  const currency = group.currency;

  const [now] = useState(() => Date.now());
  const [amountText, setAmountText] = useState(() => (expense ? minorToInput(expense.amountMinor, currency) : ''));
  const [occurredAt, setOccurredAt] = useState(expense?.occurredAt ?? now);
  const [description, setDescription] = useState(expense?.description ?? '');
  const [category, setCategory] = useState<Category>(expense?.category ?? 'other');
  const [selected, setSelected] = useState<Set<Id>>(
    () => new Set(expense ? expense.participantIds : defaultParticipants(members, now)),
  );
  // Until the user edits the participants, changing the date re-derives the default set.
  const [touched, setTouched] = useState(expense !== undefined);
  const [errors, setErrors] = useState<{ amount?: string; participants?: string }>({});
  const [saving, setSaving] = useState(false);
  const [amountShake, shakeAmount] = useShake<HTMLDivElement>();
  const [partsShake, shakeParts] = useShake<HTMLDivElement>();

  const label = (m: Member) => (m.deleted ? t('members.deletedName', { name: m.name }) : m.name);
  // Deleted members already on the stored expense in the same role: kept, never newly offered.
  const keptParts = new Set(expense ? expense.participantIds : []);
  const pickable = members.filter((m) => !m.deleted || keptParts.has(m.id));
  const keptDeleted = (ids: Iterable<Id>) => [...ids].filter((id) => members.some((m) => m.deleted && m.id === id));

  const payerOptions = activeMembers(members, now);
  const payerList = expense && !payerOptions.some((m) => m.id === expense.payerId)
    ? [...payerOptions, ...members.filter((m) => m.id === expense.payerId)]
    : payerOptions;
  const [payerId, setPayerId] = useState<Id>(() => {
    if (expense) return expense.payerId;
    const last = allExpenses.filter((e) => !e.deleted).reduce<Expense | undefined>((m, e) => (!m || e.seq > m.seq ? e : m), undefined);
    if (last && payerOptions.some((m) => m.id === last.payerId)) return last.payerId;
    return (payerOptions[0] ?? members.find((m) => !m.deleted) ?? members[0]).id;
  });

  const amountMinor = parseAmount(amountText, currency);
  // All members (deleted included) by join order: the same order the balances use.
  const memberOrder = [...members].sort((a, b) => a.joinOrder - b.joinOrder).map((m) => m.id);
  const seq = expense?.seq ?? allExpenses.reduce((m, e) => Math.max(m, e.seq), -1) + 1;
  const shares = amountMinor !== null && selected.size > 0
    ? splitExpense({ amountMinor, seq, participantIds: memberOrder.filter((id) => selected.has(id)) }, memberOrder)
    : null;

  const toggle = (id: Id) => {
    setTouched(true);
    setErrors((e) => ({ ...e, participants: undefined }));
    setSelected((cur) => {
      const next = new Set(cur);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  const changeDate = (value: string) => {
    const ms = new Date(value).getTime();
    if (Number.isNaN(ms)) return;
    setOccurredAt(ms);
    if (!touched) setSelected(new Set(defaultParticipants(members, ms)));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const bad: typeof errors = {};
    if (amountMinor === null) bad.amount = t('expenses.errors.amount');
    if (selected.size === 0) bad.participants = t('expenses.errors.participants');
    setErrors(bad);
    if (bad.amount) shakeAmount();
    if (bad.participants) shakeParts();
    if (amountMinor === null || bad.participants) return;
    setSaving(true);
    void onSave({
      ...(expense ? { id: expense.id } : {}),
      groupId: group.id,
      payerId,
      amountMinor,
      description: description.trim(),
      category,
      occurredAt,
      // A deleted participant kept on an edit does not make it "not for everyone".
      forAll: sameSet(selected, [...defaultParticipants(members, occurredAt), ...keptDeleted(selected)]),
      participantIds: memberOrder.filter((id) => selected.has(id)),
    }).finally(() => setSaving(false));
  };

  const money = (minor: number) => formatAmount(minor, currency, lang);
  const sectionTitle = 'mb-2 text-sm font-medium text-muted';

  return (
    <form id={FORM_ID} onSubmit={submit} noValidate className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 pt-1">
      <section>
        <AmountPad value={amountText} decimals={currencyDecimals(currency)} currency={currency}
          shakeRef={amountShake} invalid={Boolean(errors.amount)} describedBy={errors.amount ? 'amount-error' : undefined}
          onChange={(v) => { setAmountText(v); setErrors((er) => ({ ...er, amount: undefined })); }} />
        {errors.amount && <p id="amount-error" role="alert" className="mt-2 text-center text-sm text-neg">{errors.amount}</p>}
      </section>

      <section>
        <h3 className={sectionTitle}>{t('expenses.payer')}</h3>
        <div role="radiogroup" aria-label={t('expenses.payer')} className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1">
          {payerList.map((m) => {
            const on = m.id === payerId;
            return (
              <button key={m.id} type="button" role="radio" aria-checked={on} onClick={() => setPayerId(m.id)}
                className={`flex w-16 shrink-0 flex-col items-center gap-1 rounded-2xl border px-1 py-2 transition-colors ${on ? 'border-accent bg-accent/10' : 'border-transparent'}`}>
                <Avatar name={m.name} size="md" muted={m.leftAt !== undefined} />
                <span className={`w-full truncate text-center text-xs ${on ? 'font-semibold text-ink' : 'text-muted'}`}>{label(m)}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <label htmlFor="expense-description" className={labelClass}>{t('expenses.description')}</label>
        <input id="expense-description" className={inputClass} value={description} maxLength={80} autoComplete="off"
          placeholder={t('expenses.descriptionPlaceholder')} onChange={(e) => setDescription(e.target.value)} />
      </section>

      <section>
        <h3 className={sectionTitle}>{t('expenses.category')}</h3>
        <div role="radiogroup" aria-label={t('expenses.category')} className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const on = c.value === category;
            return (
              <button key={c.value} type="button" role="radio" aria-checked={on} onClick={() => setCategory(c.value)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? 'border-accent bg-accent/10 font-semibold' : 'border-line bg-bg text-muted'}`}>
                <span aria-hidden="true">{c.emoji}</span>{t(`expenses.categories.${c.value}`)}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <h3 className={sectionTitle}>{t('expenses.participants')}</h3>
        <div ref={partsShake}>
          <ParticipantPicker members={pickable} selected={selected} onToggle={toggle} />
        </div>
        {errors.participants && <p role="alert" className="mt-2 text-sm text-neg">{errors.participants}</p>}
      </section>

      {shares && (
        <section aria-label={t('expenses.preview')} className="rounded-2xl border border-line bg-bg p-3">
          <h3 className={sectionTitle}>{t('expenses.preview')}</h3>
          <ul className="grid gap-1.5">
            {members.filter((m) => shares.has(m.id)).map((m) => (
              <li key={m.id} data-testid="share-row" className="flex items-center gap-2 text-sm">
                <Avatar name={m.name} size="sm" />
                <span className="flex-1 truncate">{label(m)}</span>
                <span className="tabular font-semibold">{money(shares.get(m.id)!)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <label htmlFor="expense-date" className={labelClass}>{t('expenses.date')}</label>
        <input id="expense-date" type="datetime-local" className={`${inputClass} block w-full min-w-0 appearance-none`} dir="ltr" value={toLocalInput(occurredAt)}
          onChange={(e) => changeDate(e.target.value)} />
      </section>

      {expense && (
        <button type="button" onClick={onDelete}
          className="rounded-2xl border border-neg/40 px-5 py-3 font-semibold text-neg transition-colors hover:bg-neg/10">
          {t('expenses.delete')}
        </button>
      )}
    </form>
  );
}

```

## app/src/ui/expenses/ExpensesTab.tsx

```tsx
import { useTranslation } from 'react-i18next';
import { formatAmount, intlLocale } from '../../core/money';
import type { Expense, Group, Member } from '../../core/types';
import { Card } from '../components/Card';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Placeholder } from '../pages/PageHeader';
import { dayKey, type Lang } from './amountText';
import { emojiOf } from './categories';

interface ExpensesTabProps {
  group: Group;
  /** Every member, deleted ones included (an expense may still reference one; shown with a marker). */
  members: Member[];
  /** Non-deleted expenses. */
  expenses: Expense[];
  onOpen: (expense: Expense) => void;
}

/** Expenses grouped by local day, newest day first and newest expense first within a day. */
export function ExpensesTab({ group, members, expenses, onOpen }: ExpensesTabProps) {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'ar';
  if (expenses.length === 0) return <Placeholder text={t('expenses.empty')} />;

  const names = new Map(members.map((m) => [m.id, m.deleted ? t('members.deletedName', { name: m.name }) : m.name]));
  const sorted = [...expenses].sort((a, b) => b.occurredAt - a.occurredAt || b.seq - a.seq);
  const days: { key: string; at: number; items: Expense[] }[] = [];
  for (const e of sorted) {
    const key = dayKey(e.occurredAt);
    const last = days[days.length - 1];
    if (last?.key === key) last.items.push(e);
    else days.push({ key, at: e.occurredAt, items: [e] });
  }
  const heading = new Intl.DateTimeFormat(intlLocale(lang), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="grid gap-5">
      {days.map((day) => (
        <section key={day.key} aria-label={heading.format(day.at)}>
          <h3 className="mb-2 px-1 text-sm font-medium text-muted">{heading.format(day.at)}</h3>
          <StaggerList className="grid gap-2.5">
            {day.items.map((e) => (
              <StaggerItem key={e.id}>
                <Card interactive className="p-0">
                  <button type="button" data-testid="expense-row" onClick={() => onOpen(e)}
                    className="flex w-full items-center gap-3 rounded-3xl p-3.5 text-start">
                    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card-2 text-xl">{emojiOf(e.category)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{e.description || t(`expenses.categories.${e.category}`)}</span>
                      <span className="block truncate text-xs text-muted">
                        {t('expenses.paidBy', { name: names.get(e.payerId) ?? '' })} · {t('expenses.participantCount', { count: e.participantIds.length })}
                      </span>
                    </span>
                    <span className="tabular shrink-0 font-bold">{formatAmount(e.amountMinor, group.currency, lang)}</span>
                  </button>
                </Card>
              </StaggerItem>
            ))}
          </StaggerList>
        </section>
      ))}
    </div>
  );
}

```

## app/src/ui/expenses/ParticipantPicker.tsx

```tsx
import { useTranslation } from 'react-i18next';
import type { Id, Member } from '../../core/types';
import { Avatar } from '../components/Avatar';
import { CheckIcon } from '../components/icons';

interface ParticipantPickerProps {
  members: Member[];
  selected: ReadonlySet<Id>;
  onToggle: (id: Id) => void;
}

/**
 * Every member offered, ticked or not. Members who left stay listed (marked) and can still be ticked.
 * A deleted member is only passed in when already on the edited expense, and is labeled as deleted.
 */
export function ParticipantPicker({ members, selected, onToggle }: ParticipantPickerProps) {
  const { t } = useTranslation();
  return (
    <ul className="grid grid-cols-2 gap-2">
      {members.map((m) => {
        const on = selected.has(m.id);
        const left = m.leftAt !== undefined;
        return (
          <li key={m.id}>
            <button type="button" role="checkbox" aria-checked={on} onClick={() => onToggle(m.id)}
              className={`flex w-full items-center gap-2 rounded-2xl border px-3 py-2 text-start transition-colors ${on ? 'border-accent bg-accent/10' : 'border-line bg-bg'}`}>
              <Avatar name={m.name} size="sm" muted={left && !on} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{m.deleted ? t('members.deletedName', { name: m.name }) : m.name}</span>
                {left && <span className="block text-xs text-muted">{t('members.left')}</span>}
              </span>
              <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border ${on ? 'border-transparent bg-sunset text-on-accent' : 'border-line'}`}>
                {on && <CheckIcon size={13} strokeWidth={3} />}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

```

## app/src/ui/expenses/amountText.ts

```ts
import { currencyDecimals } from '../../core/money';

export type Lang = 'ar' | 'en';

/** Digits the keypads type. Always Western (0-9) in both languages; parseAmount still accepts Arabic-Indic input. */
export const DIGITS: readonly string[] = Array.from('0123456789');
export const DECIMAL_MARK = '.';

/** Integer minor units -> editable text ("120", "12.5"). */
export function minorToInput(minor: number, currency: string): string {
  const d = currencyDecimals(currency);
  const base = 10 ** d;
  const major = Math.floor(minor / base);
  const frac = d > 0 ? String(minor - major * base).padStart(d, '0').replace(/0+$/, '') : '';
  return frac ? `${major}${DECIMAL_MARK}${frac}` : String(major);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Epoch ms -> value for <input type="datetime-local"> (local time, minute precision). */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Local-day key used to group the list. */
export function dayKey(ms: number): string {
  return toLocalInput(ms).slice(0, 10);
}

```

## app/src/ui/expenses/categories.ts

```ts
import type { Category } from '../../core/types';

export const CATEGORIES: readonly { value: Category; emoji: string }[] = [
  { value: 'food', emoji: '🍽️' },
  { value: 'lodging', emoji: '🛏️' },
  { value: 'transport', emoji: '🚗' },
  { value: 'fuel', emoji: '⛽' },
  { value: 'groceries', emoji: '🛒' },
  { value: 'activities', emoji: '🎟️' },
  { value: 'other', emoji: '📦' },
];

export const emojiOf = (c: Category): string => CATEGORIES.find((x) => x.value === c)?.emoji ?? '📦';

```

## app/src/ui/groups/GroupForm.tsx

```tsx
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { repo, RepoError } from '../../data/repo';
import type { Group } from '../../core/types';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useShake } from '../components/motion';
import { CURRENCIES, GROUP_COLORS, GROUP_ICONS } from './groupOptions';

interface GroupFormProps {
  open: boolean;
  onClose: () => void;
  /** Present when editing. */
  group?: Group;
  /** Edit mode: the currency is locked once the group has an expense. */
  hasExpenses?: boolean;
  onCreated?: (g: Group) => void;
}

export function GroupForm(props: GroupFormProps) {
  const { t } = useTranslation();
  const title = props.group ? t('groupForm.titleEdit') : t('groupForm.titleNew');
  // Remount on open so the fields always start from the group's current values.
  return (
    <Sheet open={props.open} onClose={props.onClose} title={title}>
      <GroupFields key={props.group?.id ?? 'new'} {...props} />
    </Sheet>
  );
}

function GroupFields({ onClose, group, hasExpenses = false, onCreated }: GroupFormProps) {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState(group?.name ?? '');
  const [icon, setIcon] = useState(group?.icon ?? GROUP_ICONS[0]);
  const [color, setColor] = useState(group?.color ?? GROUP_COLORS[0]);
  const [currency, setCurrency] = useState(group?.currency ?? 'KWD');
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const navigate = useNavigate();
  const [shakeRef, shake] = useShake<HTMLInputElement>();
  const names = new Intl.DisplayNames(i18n.language, { type: 'currency' });
  const locked = Boolean(group) && hasExpenses;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('groupForm.nameRequired'));
      shake();
      return;
    }
    try {
      if (group) {
        await repo.updateGroup(group.id, { name: trimmed, icon, color, ...(locked ? {} : { currency }) });
      } else {
        onCreated?.(await repo.createGroup({ name: trimmed, icon, color, currency }));
      }
      onClose();
    } catch (err) {
      if (err instanceof RepoError && err.code === 'CURRENCY_LOCKED') setError(t('groupForm.currencyLocked'));
      else throw err;
    }
  };

  const toggleArchive = async () => {
    if (!group) return;
    await repo.updateGroup(group.id, { archivedAt: group.archivedAt ? undefined : Date.now() });
    onClose();
  };

  const deleteGroup = async () => {
    if (!group) return;
    await repo.deleteGroup(group.id);
    onClose();
    navigate('/', { replace: true });
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="grid gap-5 pt-1">
      <div>
        <label htmlFor="group-name" className={labelClass}>{t('groupForm.name')}</label>
        <input id="group-name" ref={shakeRef} className={inputClass} value={name} maxLength={60}
          placeholder={t('groupForm.namePlaceholder')} aria-invalid={error && !name.trim() ? true : undefined}
          onChange={(e) => { setName(e.target.value); setError(''); }} />
        {error && <p role="alert" className="mt-1.5 text-sm text-neg">{error}</p>}
      </div>

      <fieldset>
        <legend className={labelClass}>{t('groupForm.icon')}</legend>
        <div className="grid grid-cols-6 gap-2">
          {GROUP_ICONS.map((i) => (
            <button key={i} type="button" aria-pressed={icon === i} aria-label={i} onClick={() => setIcon(i)}
              className={`grid aspect-square place-items-center rounded-2xl border text-2xl transition-all ${icon === i ? 'scale-105 border-accent bg-card-2' : 'border-line bg-bg'}`}>
              {i}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={labelClass}>{t('groupForm.color')}</legend>
        <div className="flex flex-wrap gap-3">
          {GROUP_COLORS.map((c) => (
            <button key={c} type="button" aria-pressed={color === c} aria-label={c} onClick={() => setColor(c)}
              className={`size-10 rounded-full transition-transform ${color === c ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-card' : ''}`}
              style={{ background: c }} />
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="group-currency" className={labelClass}>{t('groupForm.currency')}</label>
        <select id="group-currency" className={inputClass} value={currency} disabled={locked}
          aria-describedby="group-currency-hint" onChange={(e) => setCurrency(e.target.value)}>
          {CURRENCIES.map((c) => <option key={c} value={c}>{c} · {names.of(c)}</option>)}
        </select>
        <p id="group-currency-hint" className="mt-1.5 text-xs text-muted">
          {locked ? t('groupForm.currencyLocked') : t('groupForm.currencyHint')}
        </p>
      </div>

      <button type="submit" className={primaryButtonClass}>{group ? t('groupForm.save') : t('groupForm.create')}</button>

      {group && (
        <div className="border-t border-line pt-4">
          <button type="button" onClick={() => void toggleArchive()}
            className="w-full rounded-2xl border border-line bg-card-2 px-5 py-3 font-medium transition-colors hover:border-accent/50">
            {group.archivedAt ? t('groupForm.unarchive') : t('groupForm.archive')}
          </button>
          <p className="mt-1.5 text-xs text-muted">{t('groupForm.archiveHint')}</p>

          {!confirmDelete ? (
            <button type="button" onClick={() => setConfirmDelete(true)}
              className="mt-4 w-full rounded-2xl border border-neg/40 px-5 py-3 font-semibold text-neg transition-colors hover:bg-neg/10">
              {t('groupForm.delete')}
            </button>
          ) : (
            <div role="alert" className="mt-4 rounded-2xl border border-neg/40 bg-neg/5 p-4">
              <p className="text-sm text-ink">{t('groupForm.deleteConfirmText', { name: group.name })}</p>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => void deleteGroup()}
                  className="flex-1 rounded-xl bg-neg px-4 py-2.5 font-semibold text-white">
                  {t('groupForm.deleteConfirm')}
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}
                  className="rounded-xl border border-line px-4 py-2.5 font-medium">
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  );
}

```

## app/src/ui/groups/GroupsPage.tsx

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { listGroups, listMembers, repo } from '../../data/repo';
import type { Group } from '../../core/types';
import { Card } from '../components/Card';
import { Fab } from '../components/Fab';
import { ChevronIcon, LogoMark, PlusIcon, TrashIcon } from '../components/icons';
import { Sheet } from '../components/Sheet';
import { SwipeRow } from '../components/SwipeRow';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { InstallHint } from '../install/InstallHint';
import { PageHeader } from '../pages/PageHeader';
import { useLive } from '../useLive';
import { GroupForm } from './GroupForm';
import { groupGradient } from './groupOptions';

export function GroupsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  // Newest trip first; stable order so cards never swap places as data loads.
  const groups = useLive(async () => (await listGroups()).sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id)), []);
  const counts = useLive(async () => {
    const all = await listGroups();
    const entries = await Promise.all(all.map(async (g) => [g.id, (await listMembers(g.id)).length] as const));
    return new Map(entries);
  }, []);
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Group | null>(null);
  const active = groups?.filter((g) => !g.archivedAt) ?? [];
  const archived = groups?.filter((g) => g.archivedAt) ?? [];

  const swipe = { openId, setOpenId, onDelete: setToDelete };
  const confirmDelete = async () => {
    if (!toDelete) return;
    await repo.deleteGroup(toDelete.id);
    setToDelete(null);
    setOpenId(null);
  };

  return (
    <>
      <PageHeader title={t('home.title')} subtitle={t('app.tagline')} />

      {groups && groups.length === 0 && (
        <Card tone="sunset" className="relative overflow-hidden p-6">
          <div aria-hidden="true" className="absolute -end-10 -top-10 size-44 rounded-full bg-white/20 blur-2xl" />
          <div className="relative">
            <span className="inline-block rounded-[15px] shadow-lg ring-2 ring-white/45">
              <LogoMark size={52} />
            </span>
            <h2 className="mt-4 text-2xl font-bold">{t('home.emptyTitle')}</h2>
            <p className="mt-2 max-w-sm text-[0.95rem] leading-relaxed opacity-85">{t('home.emptyBody')}</p>
            <button type="button" onClick={() => setCreating(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-on-accent px-5 py-3 font-semibold text-[#ffe3d6] transition-transform active:scale-95">
              <PlusIcon size={18} /> {t('home.newGroup')}
            </button>
          </div>
        </Card>
      )}

      {active.length > 0 && <GroupList groups={active} counts={counts} {...swipe} />}
      {groups && groups.length > 0 && (
        <p data-testid="swipe-hint" className="mt-3 select-none px-1 text-center text-xs text-muted">{t('home.swipeHint')}</p>
      )}
      {groups && <InstallHint />}
      {archived.length > 0 && (
        <section className="mt-8" aria-label={t('home.archived')}>
          <h2 className="mb-3 text-sm font-semibold text-muted">{t('home.archived')}</h2>
          <GroupList groups={archived} counts={counts} dimmed {...swipe} />
        </section>
      )}

      <Fab label={t('home.newGroup')} onClick={() => setCreating(true)} />
      <Sheet open={toDelete !== null} onClose={() => { setToDelete(null); setOpenId(null); }} title={t('groupForm.delete')}>
        <p className="text-[0.95rem] leading-relaxed">{t('groupForm.deleteConfirmText', { name: toDelete?.name ?? '' })}</p>
        <div className="mt-5 grid gap-2">
          <button type="button" onClick={() => void confirmDelete()}
            className="rounded-2xl bg-neg px-5 py-3 font-semibold text-white">{t('groupForm.deleteConfirm')}</button>
          <button type="button" onClick={() => { setToDelete(null); setOpenId(null); }}
            className="rounded-2xl border border-line px-5 py-3 font-medium">{t('common.cancel')}</button>
        </div>
      </Sheet>
      <GroupForm open={creating} onClose={() => setCreating(false)}
        onCreated={(g) => void navigate(`/g/${g.id}/expenses`)} />
    </>
  );
}

interface GroupListProps {
  groups: Group[];
  counts: Map<string, number> | undefined;
  dimmed?: boolean;
  openId: string | null;
  setOpenId: (id: string | null) => void;
  onDelete: (g: Group) => void;
}

function GroupList({ groups, counts, dimmed = false, openId, setOpenId, onDelete }: GroupListProps) {
  const { t } = useTranslation();
  return (
    <StaggerList className={`grid gap-3 ${dimmed ? 'opacity-60' : ''}`}>
      {groups.map((g) => (
        <StaggerItem key={g.id}>
          <SwipeRow open={openId === g.id} onOpenChange={(o) => setOpenId(o ? g.id : null)}
            actionLabel={t('home.delete')} actionIcon={<TrashIcon size={20} />} onAction={() => onDelete(g)}>
          <Link to={`/g/${g.id}/expenses`} draggable={false} className="block rounded-3xl">
            <Card interactive tone="sunset" className="flex items-center gap-4"
              style={{ background: groupGradient(g.color) }}>
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/30 text-2xl" aria-hidden="true">{g.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-lg font-bold">{g.name}</span>
                <span className="block text-sm opacity-80">
                  {g.currency}{counts?.has(g.id) ? ` · ${t('groups.memberCount', { count: counts.get(g.id) })}` : ''}
                </span>
              </span>
              <ChevronIcon size={18} />
            </Card>
          </Link>
          </SwipeRow>
        </StaggerItem>
      ))}
    </StaggerList>
  );
}

```

## app/src/ui/groups/groupOptions.ts

```ts
export const GROUP_ICONS = ['🏖️', '🏕️', '🚗', '✈️', '🏠', '🍽️', '⛺', '🎉', '🛥️', '🏔️', '🎮', '☕'] as const;

/** Swatches that look good as the start of the warm theme-B gradient. */
export const GROUP_COLORS = ['#ff5e7a', '#ff8a5c', '#ffb066', '#e9658f', '#d9776a', '#f2a07b'] as const;

/** KWD first (default). */
export const CURRENCIES = ['KWD', 'SAR', 'AED', 'QAR', 'BHD', 'OMR', 'USD', 'EUR', 'GBP', 'TRY', 'EGP', 'JOD'] as const;

export function groupGradient(color: string): string {
  return `linear-gradient(135deg, ${color} 0%, color-mix(in oklab, ${color} 45%, #ffb066) 100%)`;
}

```

## app/src/ui/install/AppSection.tsx

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { CheckIcon, InstallIcon, ShareIcon } from '../components/icons';
import { InstallSheet } from './InstallSheet';
import { ShareSheet } from './ShareSheet';
import { useInstall } from './useInstall';

const rowClass = 'flex w-full items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-start font-semibold transition-colors hover:border-accent/50';
const badgeClass = 'grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent';

/** Settings card: install on this device, and share the app (link, WhatsApp, QR code). */
export function AppSection() {
  const { t } = useTranslation();
  const { installed, install, stepsOpen, closeSteps } = useInstall();
  const [sharing, setSharing] = useState(false);

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('settings.app.title')}</h2>
      <p className="mb-3 text-sm text-muted">{t('settings.app.body')}</p>
      <div className="grid gap-2">
        {installed ? (
          <p className="flex items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-sm" data-testid="app-installed">
            <span className={badgeClass}><CheckIcon size={18} /></span>{t('install.installed')}
          </p>
        ) : (
          <button type="button" className={rowClass} onClick={() => void install()} data-testid="install-app">
            <span className={badgeClass}><InstallIcon size={18} /></span>{t('install.button')}
          </button>
        )}
        <button type="button" className={rowClass} onClick={() => setSharing(true)} data-testid="share-app">
          <span className={badgeClass}><ShareIcon size={18} /></span>{t('share.button')}
        </button>
      </div>
      <InstallSheet open={stepsOpen} onClose={closeSteps} />
      <ShareSheet open={sharing} onClose={() => setSharing(false)} />
    </Card>
  );
}

```

## app/src/ui/install/InstallHint.tsx

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { CloseIcon, InstallIcon } from '../components/icons';
import { dismissInstallHint, installHintDismissed } from './installState';
import { InstallSheet } from './InstallSheet';
import { useInstall } from './useInstall';

/** Home-page card inviting a browser visitor to install the app. Hidden once installed or dismissed. */
export function InstallHint() {
  const { t } = useTranslation();
  const { installed, install, stepsOpen, closeSteps } = useInstall();
  const [hidden, setHidden] = useState(installHintDismissed);
  if (installed || hidden) return <InstallSheet open={stepsOpen} onClose={closeSteps} />;

  return (
    <>
      <Card className="mt-4 p-3.5" data-testid="install-hint">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent"><InstallIcon size={20} /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{t('install.hintTitle')}</span>
            <span className="block text-sm leading-relaxed text-muted">{t('install.hintBody')}</span>
          </span>
          <button type="button" aria-label={t('install.hideHint')} onClick={() => { dismissInstallHint(); setHidden(true); }}
            className="-me-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-muted hover:text-ink">
            <CloseIcon size={16} />
          </button>
        </div>
        <button type="button" onClick={() => void install()}
          className="mt-3 w-full rounded-2xl bg-sunset px-4 py-2.5 font-semibold text-on-accent shadow-glow transition-transform active:scale-[0.98]">
          {t('install.button')}
        </button>
      </Card>
      <InstallSheet open={stepsOpen} onClose={closeSteps} />
    </>
  );
}

```

## app/src/ui/install/InstallSheet.tsx

```tsx
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AddSquareIcon, CopyIcon, InstallIcon, IosShareIcon, MenuDotsIcon } from '../components/icons';
import { ghostButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { appUrl, installVariant, type InstallVariant as Variant } from './installState';

/** The symbol to look for at each step, drawn like the real button. */
const STEP_ICONS: Record<Variant, (ReactNode | null)[]> = {
  ios: [<IosShareIcon key="s" size={18} />, <AddSquareIcon key="a" size={18} />, null],
  iosOther: [<IosShareIcon key="s" size={18} />, <AddSquareIcon key="a" size={18} />],
  android: [<MenuDotsIcon key="m" size={18} />, <InstallIcon key="i" size={18} />, null],
  desktop: [null, <InstallIcon key="i" size={18} />, null],
};

/** Manual "Add to Home Screen" / "Install" steps for this device, used when the browser has no install dialog. */
export function InstallSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const variant = installVariant();
  const steps = t(`install.${variant}.steps`, { returnObjects: true }) as string[];
  const note = t(`install.${variant}.note`, { defaultValue: '' });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(appUrl());
      toast.show({ message: t('share.copied') });
    } catch {
      toast.show({ message: t('share.copyFailed') });
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title={t('install.sheetTitle')}>
      <div className="grid gap-4 pt-1" data-testid={`install-steps-${variant}`}>
        <ol className="grid gap-3">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-[0.95rem] leading-relaxed">
              <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-bold text-accent">{i + 1}</span>
              <span className="min-w-0 flex-1 pt-0.5">{s}</span>
              {STEP_ICONS[variant][i] && (
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-bg text-accent">
                  {STEP_ICONS[variant][i]}
                </span>
              )}
            </li>
          ))}
        </ol>
        {note && <p className="rounded-2xl border border-line bg-bg p-3 text-sm leading-relaxed text-muted">{note}</p>}
        <p className="text-sm leading-relaxed text-muted">{t('install.after')}</p>
        {variant !== 'ios' && (
          <button type="button" className={`${ghostButtonClass} justify-self-start`} onClick={() => void copy()}>
            <span className="inline-flex items-center gap-2"><CopyIcon size={18} /> {t('install.copyLink')}</span>
          </button>
        )}
      </div>
    </Sheet>
  );
}

```

## app/src/ui/install/ShareSheet.tsx

```tsx
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CopyIcon, ShareIcon } from '../components/icons';
import { ghostButtonClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { appUrl } from './installState';
import { qrPath } from './qr';

function QrCode({ text, label }: { text: string; label: string }) {
  const { size, d } = useMemo(() => qrPath(text), [text]);
  // Always black on white, whatever the theme: phone cameras read that best.
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-testid="share-qr"
      className="mx-auto block size-56 rounded-2xl bg-white p-1 shadow-card" shapeRendering="crispEdges">
      <path d={d} fill="#111" />
    </svg>
  );
}

export function ShareSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const url = appUrl();
  const message = t('share.message');
  const canShare = typeof navigator.share === 'function';

  const share = async () => {
    try {
      await navigator.share({ title: 'Hesba', text: message, url });
    } catch { /* the user closed the share sheet */ }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.show({ message: t('share.copied') });
    } catch {
      toast.show({ message: t('share.copyFailed') });
    }
  };
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`${message}\n${url}`)}`;

  return (
    <Sheet open={open} onClose={onClose} title={t('share.title')}>
      <div className="grid gap-4 pt-1">
        <QrCode text={url} label={t('share.qrLabel')} />
        <p dir="ltr" className="select-all break-all text-center text-sm font-medium" data-testid="share-url">{url}</p>
        <p className="text-center text-sm leading-relaxed text-muted">{t('share.body')}</p>
        <div className="grid gap-2">
          {canShare && (
            <button type="button" className={`${primaryButtonClass} inline-flex items-center justify-center gap-2`} onClick={() => void share()}>
              <ShareIcon size={18} /> {t('share.native')}
            </button>
          )}
          <a href={whatsapp} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#25d366] px-5 py-3 font-semibold text-[#073b1c] transition-transform active:scale-[0.98]">
            {t('share.whatsapp')}
          </a>
          <button type="button" className={`${ghostButtonClass} inline-flex items-center justify-center gap-2 py-2.5`} onClick={() => void copy()}>
            <CopyIcon size={18} /> {t('share.copy')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

```

## app/src/ui/install/installState.ts

```ts
import { createStore, type Subscribable } from '../../data/sync';

/**
 * Where the user is, for the install instructions:
 * - ios: iPhone/iPad (Safari or another iOS browser): no install prompt, only "Add to Home Screen".
 * - android / desktop: Chromium browsers fire `beforeinstallprompt`; others get manual steps.
 */
export type Platform = 'ios' | 'android' | 'desktop';

export interface PlatformInfo {
  platform: Platform;
  /** iOS only: Safari itself (the Share button is at the bottom), not Chrome/Firefox for iOS. */
  iosSafari: boolean;
}

interface NavigatorLike { userAgent: string; maxTouchPoints?: number }

export function detectPlatform(nav: NavigatorLike = navigator): PlatformInfo {
  const ua = nav.userAgent;
  // iPadOS 13+ reports itself as a Mac; the touch screen gives it away.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
  if (ios) return { platform: 'ios', iosSafari: !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) };
  return { platform: /Android/.test(ua) ? 'android' : 'desktop', iosSafari: false };
}

/** Which set of manual install steps fits this browser. */
export type InstallVariant = 'ios' | 'iosOther' | 'android' | 'desktop';

export function installVariant(): InstallVariant {
  const p = detectPlatform();
  if (p.platform === 'ios') return p.iosSafari ? 'ios' : 'iosOther';
  return p.platform;
}

/** True when running as the installed app (home-screen icon / desktop window), not in a browser tab. */
export function isStandalone(win: Window = window): boolean {
  return win.matchMedia?.('(display-mode: standalone)').matches === true
    || (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallState {
  /** The browser can show its own install dialog right now (Chrome/Edge/Samsung on Android and desktop). */
  canPrompt: boolean;
  /** Running installed, or installed during this visit. */
  installed: boolean;
}

let deferred: BeforeInstallPromptEvent | null = null;
const state = createStore<InstallState>({ canPrompt: false, installed: false });
export const install$: Subscribable<InstallState> = state;

/**
 * Call once at start-up, before React renders: the browser fires `beforeinstallprompt` early, and
 * keeping the event is the only way to open its install dialog later from our own button.
 */
export function listenForInstall(win: Window = window): void {
  state.set({ canPrompt: false, installed: isStandalone(win) });
  win.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of the browser's mini-infobar
    deferred = e as BeforeInstallPromptEvent;
    state.set({ ...state.get(), canPrompt: true });
  });
  win.addEventListener('appinstalled', () => {
    deferred = null;
    state.set({ canPrompt: false, installed: true });
  });
}

/** Opens the browser's install dialog. Resolves 'unavailable' when there is none (show manual steps). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred;
  if (!e) return 'unavailable';
  deferred = null; // an event can be prompted only once
  state.set({ ...state.get(), canPrompt: false });
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === 'accepted') state.set({ canPrompt: false, installed: true });
  return outcome;
}

/** The public address of the app (what we share and encode in the QR code). */
export const appUrl = (): string => new URL(import.meta.env.BASE_URL || '/', location.origin).href;

const DISMISS_KEY = 'hesba.installHintDismissed';
export function installHintDismissed(): boolean {
  try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
}
export function dismissInstallHint(): void {
  try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* ignore */ }
}

```

## app/src/ui/install/qr.ts

```ts
import qrcode from 'qrcode-generator';

/** One SVG path for all dark modules of a QR code for `text` (4-module quiet zone). */
export function qrPath(text: string): { size: number; d: string } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  const q = 4;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  }
  return { size: n + q * 2, d };
}

```

## app/src/ui/install/useInstall.ts

```ts
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../components/toastContext';
import { useSubscribable } from '../useSubscribable';
import { install$, promptInstall } from './installState';

/**
 * One "Install" action for every device: the browser's own dialog where it exists (Android and
 * desktop Chrome/Edge), otherwise our step-by-step sheet (iPhone, Firefox, Safari...).
 */
export function useInstall() {
  const { t } = useTranslation();
  const toast = useToast();
  const state = useSubscribable(install$);
  const [stepsOpen, setStepsOpen] = useState(false);

  const install = async () => {
    const r = await promptInstall();
    if (r === 'unavailable') setStepsOpen(true);
    else if (r === 'accepted') toast.show({ message: t('install.accepted') });
  };

  return { installed: state.installed, install, stepsOpen, closeSteps: () => setStepsOpen(false) };
}

```

## app/src/ui/lock/LockGate.tsx

```tsx
import { useEffect, type ReactNode } from 'react';
import { useSubscribable } from '../useSubscribable';
import { LockScreen } from './LockScreen';
import { initLock, lockStatus$, watchVisibility } from './lockStore';

/** Renders the app only while unlocked, so nothing is in the DOM behind the lock screen. */
export function LockGate({ children }: { children: ReactNode }) {
  const status = useSubscribable(lockStatus$);

  useEffect(() => {
    void initLock();
    return watchVisibility();
  }, []);

  if (status === 'loading') return <div className="min-h-dvh bg-bg" />;
  if (status === 'locked') return <LockScreen />;
  return <>{children}</>;
}

```

## app/src/ui/lock/LockScreen.tsx

```tsx
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { normalizePin } from '../../core/pin';
import { activeProvider$, loadActiveProvider, providerById } from '../../data/cloud';
import { LogoMark } from '../components/icons';
import { ghostButtonClass, inputClass, primaryButtonClass } from '../components/fields';
import { useShake } from '../components/motion';
import { DIGITS, type Lang } from '../expenses/amountText';
import { useSubscribable } from '../useSubscribable';
import { clearPin, lockoutRemaining, matchesWipeWord, tryUnlock, wipeLocalData } from './lockStore';

const MAX_PIN = 6;
const MIN_PIN = 4;
const keyClass = 'grid h-16 place-items-center rounded-2xl bg-card-2 text-2xl font-semibold text-ink transition-[transform,background-color] active:scale-95 active:bg-line disabled:opacity-40';

/** Full-screen lock. While it is shown the app itself is not rendered (see LockGate). */
export function LockScreen() {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'ar';
  const [view, setView] = useState<'pad' | 'forgot'>('pad');

  return (
    <div role="dialog" aria-modal="true" aria-label={t('lock.title')} data-testid="lock-screen"
      className="fixed inset-0 z-[100] flex flex-col items-center overflow-y-auto bg-bg px-6 pt-safe text-ink"
      style={{ paddingBottom: 'calc(1.5rem + var(--safe-bottom))' }}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-60"
        style={{ background: 'radial-gradient(60% 100% at 50% 0%, var(--glow), transparent 70%)' }} />
      <div className="relative my-auto w-full max-w-xs py-8">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <LogoMark size={56} />
          <h1 className="text-2xl font-bold">{t('lock.title')}</h1>
        </div>
        {view === 'pad'
          ? <PinPad onForgot={() => setView('forgot')} />
          : <ForgotPin lang={lang} onBack={() => setView('pad')} />}
      </div>
    </div>
  );
}

function PinPad({ onForgot }: { onForgot: () => void }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [error, setError] = useState<'wrong' | null>(null);
  const [wait, setWait] = useState(() => Math.ceil(lockoutRemaining() / 1000));
  const [busy, setBusy] = useState(false);
  const [shakeRef, shake] = useShake<HTMLDivElement>();
  const digits = DIGITS;
  const pinRef = useRef(pin);
  useEffect(() => { pinRef.current = pin; });

  // Count down the delay that follows too many wrong tries.
  useEffect(() => {
    if (wait <= 0) return;
    const id = setInterval(() => setWait(Math.ceil(lockoutRemaining() / 1000)), 500);
    return () => clearInterval(id);
  }, [wait]);

  const press = (d: string) => {
    if (wait > 0 || busy) return;
    setError(null);
    setPin((p) => (p.length >= MAX_PIN ? p : p + d));
  };
  const back = () => setPin((p) => p.slice(0, -1));

  const submit = async () => {
    const value = pinRef.current;
    if (busy || wait > 0 || value.length < MIN_PIN) return;
    setBusy(true);
    try {
      const res = await tryUnlock(value);
      if (res === 'ok') return;
      setPin('');
      setError('wrong');
      shake();
      setWait(Math.ceil(lockoutRemaining() / 1000));
    } finally {
      setBusy(false);
    }
  };

  // Physical keyboard (desktop): digits, Backspace, Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      // A focused button handles Enter itself via click; do not submit twice.
      if (e.key === 'Enter' && target?.tagName === 'BUTTON') return;
      const n = normalizePin(e.key);
      if (/^\d$/.test(n)) press(digits[Number(n)]);
      else if (e.key === 'Backspace') back();
      else if (e.key === 'Enter') void submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <>
      <div ref={shakeRef} data-testid="lock-dots" aria-label={t('lock.entered', { count: pin.length })} role="img"
        className="mb-3 flex h-6 items-center justify-center gap-3">
        {Array.from({ length: Math.max(pin.length, MIN_PIN) }, (_, i) => (
          <span key={i} className={`size-3.5 rounded-full border transition-colors ${i < pin.length ? 'border-accent bg-sunset' : 'border-line'}`} />
        ))}
      </div>
      <p role="alert" data-testid="lock-error" className="mb-4 min-h-10 text-center text-sm text-neg">
        {wait > 0 ? t('lock.delayed', { seconds: wait }) : error === 'wrong' ? t('lock.wrong') : ''}
      </p>
      <div dir="ltr" className="grid grid-cols-3 gap-2">
        {digits.slice(1).map((d, i) => (
          <button key={d} type="button" className={keyClass} disabled={wait > 0} onClick={() => press(digits[i + 1])}>{d}</button>
        ))}
        <button type="button" className={`${keyClass} text-lg`} onClick={back} aria-label={t('expenses.backspace')}>⌫</button>
        <button type="button" className={keyClass} disabled={wait > 0} onClick={() => press(digits[0])}>{digits[0]}</button>
        <button type="button" className={`${keyClass} bg-sunset text-on-accent`} disabled={pin.length < MIN_PIN || wait > 0 || busy}
          onClick={() => void submit()} aria-label={t('lock.unlock')}>✓</button>
      </div>
      <button type="button" onClick={onForgot} className="mt-6 w-full text-center text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
        {t('lock.forgot')}
      </button>
    </>
  );
}

function ForgotPin({ lang, onBack }: { lang: Lang; onBack: () => void }) {
  const { t } = useTranslation();
  const provider = providerById(useSubscribable(activeProvider$));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void loadActiveProvider().then((id) => providerById(id)?.preload()).finally(() => setReady(true));
  }, []);

  const viaCloud = provider?.configured() ? provider : undefined;
  if (!ready) return null;

  const google = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (!viaCloud) return;
      // Dropbox leaves the page here; the PIN is cleared when they come back (see main.tsx).
      await viaCloud.signIn('pinReset');
      await clearPin();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="lock-forgot">
      <h2 className="mb-2 text-lg font-bold">{t('lock.forgot')}</h2>
      {viaCloud ? (
        <>
          <p className="mb-4 text-sm text-muted">{t('lock.resetGoogle', { service: viaCloud.name })}</p>
          {failed && <p role="alert" className="mb-3 text-sm text-neg">{t('lock.googleFailed')}</p>}
          <button type="button" className={primaryButtonClass} disabled={busy} onClick={() => void google()}>
            {t('lock.signInReset', { service: viaCloud.name })}
          </button>
        </>
      ) : (
        <WipeConfirm lang={lang} />
      )}
      <button type="button" className={`${ghostButtonClass} mt-4 w-full`} onClick={onBack}>{t('lock.backToPin')}</button>
    </div>
  );
}

function WipeConfirm({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<1 | 2>(1);
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirmWord = t('lock.wipeWord');

  const wipe = async () => {
    setBusy(true);
    try {
      await wipeLocalData();
      window.location.reload();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <div data-testid="lock-wipe">
      <p role="alert" className="mb-3 rounded-2xl border border-neg/50 bg-neg/10 p-3 text-sm font-medium text-neg">
        {t('lock.wipeWarning')}
      </p>
      {step === 1 ? (
        <button type="button" className={`${ghostButtonClass} w-full border-neg/50 py-3 text-neg`} onClick={() => setStep(2)}>
          {t('lock.wipeContinue')}
        </button>
      ) : (
        <>
          <label className="mb-1.5 block text-sm font-medium text-muted" htmlFor="wipe-word">{t('lock.wipeType', { word: confirmWord })}</label>
          <input id="wipe-word" className={inputClass} value={word} onChange={(e) => setWord(e.target.value)}
            autoComplete="off" autoCapitalize="off" spellCheck={false} dir={lang === 'ar' ? 'rtl' : 'ltr'} />
          {failed && <p role="alert" className="mt-2 text-sm text-neg">{t('lock.wipeFailed')}</p>}
          <button type="button" disabled={busy || !matchesWipeWord(word, lang)} onClick={() => void wipe()}
            className="mt-3 w-full rounded-2xl bg-neg px-5 py-3 font-semibold text-on-accent transition-transform active:scale-[0.98] disabled:opacity-45">
            {t('lock.wipeConfirm')}
          </button>
        </>
      )}
    </div>
  );
}

```

## app/src/ui/lock/lockStore.ts

```ts
import { hashPin, isValidPin, verifyPin, type StoredPin } from '../../core/pin';
import { db } from '../../data/db';
import { forgetAllTokens } from '../../data/cloud';
import { getSetting, setSetting } from '../../data/repo';
import { createStore, type Subscribable } from '../../data/sync';

export type LockStatus = 'loading' | 'locked' | 'unlocked';

/** The app locks again after being in the background at least this long. */
export const AUTO_LOCK_MS = 2 * 60_000;
export const PIN_KEY = 'pin';
/** Wrong tries allowed before a delay is added. */
export const FREE_TRIES = 5;
const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 15 * 60_000;
const FAIL_KEY = 'hesba.pinfail';

const status = createStore<LockStatus>('loading');
const hasPin = createStore<boolean>(false);
export const lockStatus$: Subscribable<LockStatus> = status;
export const hasPin$: Subscribable<boolean> = hasPin;

let stored: StoredPin | undefined;

const isStoredPin = (v: unknown): v is StoredPin =>
  typeof v === 'object' && v !== null && typeof (v as StoredPin).hash === 'string' && typeof (v as StoredPin).salt === 'string';

/** Reads the PIN setting: the app starts locked when one exists. */
export async function initLock(): Promise<void> {
  let v: unknown;
  try {
    v = await getSetting<unknown>(PIN_KEY);
  } catch {
    // IndexedDB unavailable: there is no data to protect on this device, so do not block the app.
    v = undefined;
  }
  stored = isStoredPin(v) ? v : undefined;
  hasPin.set(Boolean(stored));
  status.set(stored ? 'locked' : 'unlocked');
}

export function lockNow(): void {
  if (stored) status.set('locked');
}

// ---- wrong-PIN delay (persisted so a reload does not reset it) ----
interface FailState { count: number; until: number }

function readFails(): FailState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(FAIL_KEY) ?? 'null');
    const f = raw as Partial<FailState> | null;
    if (f && typeof f.count === 'number' && typeof f.until === 'number') return { count: f.count, until: f.until };
  } catch { /* unavailable or corrupt: start fresh */ }
  return { count: 0, until: 0 };
}

function writeFails(f: FailState | null): void {
  try {
    if (f) localStorage.setItem(FAIL_KEY, JSON.stringify(f));
    else localStorage.removeItem(FAIL_KEY);
  } catch { /* in-memory protection is not needed for a screen lock */ }
}

/** Milliseconds left in the current wrong-PIN delay (0 when none). */
export function lockoutRemaining(now = Date.now()): number {
  return Math.max(0, readFails().until - now);
}

/** Delay after the n-th wrong try: nothing for the first 5, then 30s, doubling every further 5 tries. */
export function delayForFailures(count: number): number {
  if (count < FREE_TRIES || count % FREE_TRIES !== 0) return 0;
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (count / FREE_TRIES - 1));
}

export type UnlockResult = 'ok' | 'wrong' | 'delayed';

export async function tryUnlock(pin: string, now = Date.now()): Promise<UnlockResult> {
  if (!stored) { status.set('unlocked'); return 'ok'; }
  if (lockoutRemaining(now) > 0) return 'delayed';
  if (await verifyPin(pin, stored)) {
    writeFails(null);
    status.set('unlocked');
    return 'ok';
  }
  const count = readFails().count + 1;
  const delay = delayForFailures(count);
  writeFails({ count, until: delay ? now + delay : 0 });
  return delay ? 'delayed' : 'wrong';
}

// ---- managing the PIN (Settings) ----
export type PinChangeResult = 'ok' | 'invalid' | 'wrong';

async function save(pin: string): Promise<void> {
  const next = await hashPin(pin);
  await setSetting(PIN_KEY, next);
  stored = next;
  hasPin.set(true);
}

/** Sets or changes the PIN. When one exists the current PIN must be right. The session stays unlocked. */
export async function setPin(next: string, current?: string): Promise<PinChangeResult> {
  if (!isValidPin(next)) return 'invalid';
  if (stored && !(await verifyPin(current ?? '', stored))) return 'wrong';
  await save(next);
  writeFails(null);
  return 'ok';
}

export async function removePin(current: string): Promise<PinChangeResult> {
  if (stored && !(await verifyPin(current, stored))) return 'wrong';
  await clearPin();
  return 'ok';
}

/** Removes the PIN without asking for it: only for the "forgot PIN" flows below. */
export async function clearPin(): Promise<void> {
  await setSetting(PIN_KEY, null);
  stored = undefined;
  writeFails(null);
  hasPin.set(false);
  status.set('unlocked');
}

// ---- "forgot PIN" ----

/**
 * The one sanctioned physical wipe, only reached from the forgot-PIN screen after an explicit
 * double confirmation: deletes the whole local database and the device-local mirrors. The caller reloads.
 */
export async function wipeLocalData(): Promise<void> {
  await db.delete();
  forgetAllTokens();
  try {
    localStorage.removeItem(FAIL_KEY);
    sessionStorage.clear();
  } catch { /* storage unavailable */ }
  stored = undefined;
}

/** Words the user must type to confirm the wipe. */
export const WIPE_WORDS = { ar: 'حذف', en: 'DELETE' } as const;

export const matchesWipeWord = (text: string, lang: 'ar' | 'en'): boolean =>
  text.trim().toLocaleUpperCase() === WIPE_WORDS[lang].toLocaleUpperCase();

// ---- auto-lock when the app returns from the background ----

/** Locks when the page was hidden for at least AUTO_LOCK_MS. Returns a cleanup function. */
export function watchVisibility(now: () => number = Date.now): () => void {
  let hiddenAt: number | null = null;
  const onChange = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = now();
    } else {
      if (hiddenAt !== null && now() - hiddenAt >= AUTO_LOCK_MS) lockNow();
      hiddenAt = null;
    }
  };
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

```

## app/src/ui/members/JoinModeDialog.tsx

```tsx
import { useTranslation } from 'react-i18next';
import { Sheet } from '../components/Sheet';

interface JoinModeDialogProps {
  open: boolean;
  /** The member being added (kept while the sheet animates out). */
  name: string;
  /** Expenses that "from the start" would modify. */
  affected: number;
  onChoose: (mode: 'now' | 'fromStart') => void;
  onClose: () => void;
}

/** Asked when someone joins a group that already has expenses: share from now, or from the start? */
export function JoinModeDialog({ open, name, affected, onChoose, onClose }: JoinModeDialogProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={t('members.joinTitle', { name })}>
      <p className="leading-relaxed text-muted">{t('members.joinBody', { name })}</p>
      <p className="mt-3 inline-block rounded-full bg-card-2 px-3 py-1 text-sm font-semibold text-accent-2">
        {t('members.affected', { n: affected })}
      </p>
      <div className="mt-5 grid gap-3">
        <button type="button" onClick={() => onChoose('now')}
          className="rounded-2xl border border-line bg-card-2 p-4 text-start transition-colors hover:border-accent/50">
          <span className="block font-bold">{t('members.joinNow')}</span>
          <span className="mt-0.5 block text-sm text-muted">{t('members.joinNowHint')}</span>
        </button>
        <button type="button" onClick={() => onChoose('fromStart')}
          className="rounded-2xl bg-sunset p-4 text-start text-on-accent shadow-glow transition-transform active:scale-[0.98]">
          <span className="block font-bold">{t('members.joinFromStart')}</span>
          <span className="mt-0.5 block text-sm opacity-80">{t('members.joinFromStartHint')}</span>
        </button>
      </div>
    </Sheet>
  );
}

```

## app/src/ui/members/MemberForm.tsx

```tsx
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Member } from '../../core/types';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useShake } from '../components/motion';
import { UsersIcon } from '../components/icons';
import { canPickContact, isAppleTouchDevice, pickContact } from './contacts';

export interface MemberValues { name: string; phone: string }

interface MemberFormProps {
  open: boolean;
  onClose: () => void;
  /** Present when editing. */
  member?: Member;
  onSubmit: (values: MemberValues) => void | Promise<void>;
}

export function MemberForm({ open, onClose, member, onSubmit }: MemberFormProps) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onClose={onClose} title={member ? t('members.editTitle') : t('members.add')}>
      <MemberFields key={member?.id ?? 'new'} member={member} onSubmit={onSubmit} />
    </Sheet>
  );
}

function MemberFields({ member, onSubmit }: Pick<MemberFormProps, 'member' | 'onSubmit'>) {
  const { t } = useTranslation();
  const [name, setName] = useState(member?.name ?? '');
  const [phone, setPhone] = useState(member?.phone ?? '');
  const [error, setError] = useState('');
  const [shakeRef, shake] = useShake<HTMLInputElement>();
  const [picker] = useState(() => canPickContact());
  const [ios] = useState(() => isAppleTouchDevice());

  const fromContacts = async () => {
    const c = await pickContact();
    if (!c) return;
    setPhone(c.phone);
    if (!name.trim() && c.name) { setName(c.name); setError(''); }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t('members.nameRequired'));
      shake();
      return;
    }
    void onSubmit({ name: name.trim(), phone });
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-5 pt-1">
      <div>
        <label htmlFor="member-name" className={labelClass}>{t('members.name')}</label>
        {/* New member: "name" lets the iPhone's AutoFill Contact fill the name together with the number. */}
        <input id="member-name" ref={shakeRef} className={inputClass} value={name} maxLength={60}
          autoComplete={member ? 'off' : 'name'}
          onChange={(e) => { setName(e.target.value); setError(''); }} />
        {error && <p role="alert" className="mt-1.5 text-sm text-neg">{error}</p>}
      </div>
      <div>
        <label htmlFor="member-phone" className={labelClass}>{t('members.phone')}</label>
        <div className="flex gap-2">
          <input id="member-phone" className={`${inputClass} min-w-0 flex-1`} value={phone} type="tel" inputMode="tel" dir="ltr"
            autoComplete="tel" placeholder="+965" aria-describedby="member-phone-hint" onChange={(e) => setPhone(e.target.value)} />
          {picker && (
            <button type="button" onClick={() => void fromContacts()} aria-label={t('members.fromContacts')} title={t('members.fromContacts')}
              className="grid w-12 shrink-0 place-items-center rounded-2xl border border-line bg-card-2 text-ink transition-colors hover:border-accent/50">
              <UsersIcon size={20} />
            </button>
          )}
        </div>
        <p id="member-phone-hint" className="mt-1.5 text-xs text-muted">
          {t('members.phoneHint')}
          {!picker && ios && <> {t('members.iosContactsHint')}</>}
        </p>
      </div>
      <button type="submit" className={primaryButtonClass}>{member ? t('members.submitSave') : t('members.submitAdd')}</button>
    </form>
  );
}

```

## app/src/ui/members/MembersPage.tsx

```tsx
import { useState } from 'react';
import { memberMessage, waLink } from '../../core/whatsapp';
import { loadFinance, openWhatsApp } from '../balances/finance';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import {
  getGroup, previewJoinFromStart, repo, RepoError,
} from '../../data/repo';
import type { Member } from '../../core/types';
import { Avatar } from '../components/Avatar';
import { Card } from '../components/Card';
import { ghostButtonClass } from '../components/fields';
import { Fab } from '../components/Fab';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Sheet } from '../components/Sheet';
import { PageHeader, Placeholder } from '../pages/PageHeader';
import { useToast } from '../components/toastContext';
import { useLive } from '../useLive';
import { JoinModeDialog } from './JoinModeDialog';
import { MemberForm, type MemberValues } from './MemberForm';

export function MembersPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const toast = useToast();
  const guard = (p: Promise<unknown>) => { p.catch(() => toast.show({ message: t('members.actionFailed') })); };
  const data = useLive(async () => {
    const group = await getGroup(id);
    if (!group || group.deleted) return null;
    const { members, expenses, finance } = await loadFinance(repo, id);
    return { group, members, expenseCount: expenses.length, finance };
  }, [id]);

  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const sendWhatsApp = (m: Member) => {
    if (!data) return;
    const { finance, group } = data;
    const b = finance.balances.find((x) => x.memberId === m.id)
      ?? { memberId: m.id, paid: 0, share: 0, sent: 0, received: 0, net: 0 };
    openWhatsApp(waLink(m.phone, memberMessage(group.name, b, finance.transfers, finance.names, group.currency, lang)));
  };

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Member | undefined>();
  const [join, setJoin] = useState<{ open: boolean; values: MemberValues; affected: number }>(
    { open: false, values: { name: '', phone: '' }, affected: 0 });
  const [deleting, setDeleting] = useState<{ open: boolean; member?: Member; blocked: boolean }>({ open: false, blocked: false });

  if (data === null) return <Placeholder text={t('group.notFound')} />;

  const openAdd = () => { setEditing(undefined); setFormOpen(true); };
  const openEdit = (m: Member) => { setEditing(m); setFormOpen(true); };

  const submitForm = async (values: MemberValues) => {
    setFormOpen(false);
    if (editing) {
      await repo.updateMember(editing.id, values);
    } else if ((data?.expenseCount ?? 0) > 0) {
      setJoin({ open: true, values, affected: await previewJoinFromStart(id) });
    } else {
      await repo.addMember(id, values, 'now');
    }
  };

  const chooseJoin = async (mode: 'now' | 'fromStart') => {
    setJoin((j) => ({ ...j, open: false }));
    await repo.addMember(id, join.values, mode);
  };

  const confirmDelete = async () => {
    if (!deleting.member) return;
    try {
      await repo.deleteMember(deleting.member.id);
      setDeleting((d) => ({ ...d, open: false }));
    } catch (e) {
      if (e instanceof RepoError && e.code === 'MEMBER_HAS_RECORDS') setDeleting((d) => ({ ...d, blocked: true }));
      else throw e;
    }
  };

  const leaveInstead = async () => {
    if (!deleting.member) return;
    setDeleting((d) => ({ ...d, open: false }));
    await repo.leaveMember(deleting.member.id, Date.now());
  };

  return (
    <>
      <PageHeader title={t('members.title')} subtitle={data?.group.name} />

      {data && data.members.length === 0 && <Placeholder text={t('members.empty')} />}
      {data && data.members.length > 0 && (
        <StaggerList className="grid gap-3">
          {data.members.map((m) => {
            const left = m.leftAt !== undefined;
            return (
              <StaggerItem key={m.id}>
                <Card data-testid="member-row" className="grid gap-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={m.name} muted={left} />
                    <div className={`min-w-0 flex-1 ${left ? 'opacity-70' : ''}`}>
                      <p className="truncate font-semibold">{m.name}</p>
                      {m.phone && <p dir="ltr" className="tabular truncate text-start text-sm text-muted">{m.phone}</p>}
                    </div>
                    {left && <span className="rounded-full border border-line bg-card-2 px-2.5 py-0.5 text-xs font-semibold text-muted">{t('members.left')}</span>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={ghostButtonClass} onClick={() => openEdit(m)}>{t('members.edit')}</button>
                    {left
                      ? <button type="button" className={ghostButtonClass} onClick={() => guard(repo.rejoinMember(m.id))}>{t('members.rejoin')}</button>
                      : <button type="button" className={ghostButtonClass} onClick={() => guard(repo.leaveMember(m.id, Date.now()))}>{t('members.leave')}</button>}
                    <button type="button" className={ghostButtonClass} aria-label={t('balances.whatsappTo', { name: m.name })}
                      onClick={() => sendWhatsApp(m)}>{t('balances.whatsapp')}</button>
                    <button type="button" className={`${ghostButtonClass} text-neg`}
                      onClick={() => setDeleting({ open: true, member: m, blocked: false })}>{t('members.delete')}</button>
                  </div>
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerList>
      )}

      <Fab label={t('members.add')} onClick={openAdd} />
      <MemberForm open={formOpen} onClose={() => setFormOpen(false)} member={editing} onSubmit={(v) => guard(submitForm(v))} />
      <JoinModeDialog open={join.open} name={join.values.name} affected={join.affected}
        onChoose={(mode) => guard(chooseJoin(mode))} onClose={() => setJoin((j) => ({ ...j, open: false }))} />
      <Sheet open={deleting.open} onClose={() => setDeleting((d) => ({ ...d, open: false }))}
        title={t('members.deleteTitle', { name: deleting.member?.name ?? '' })}>
        {deleting.blocked ? (
          <>
            <p role="alert" className="leading-relaxed text-neg">{t('members.hasRecords', { name: deleting.member?.name ?? '' })}</p>
            <button type="button" onClick={() => guard(leaveInstead())}
              className="mt-5 w-full rounded-2xl bg-sunset px-5 py-3 font-semibold text-on-accent shadow-glow">{t('members.leaveInstead')}</button>
          </>
        ) : (
          <>
            <p className="leading-relaxed text-muted">{t('members.deleteBody')}</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" className={`${ghostButtonClass} py-3`}
                onClick={() => setDeleting((d) => ({ ...d, open: false }))}>{t('members.cancel')}</button>
              <button type="button" onClick={() => guard(confirmDelete())}
                className="rounded-xl bg-neg px-3 py-3 font-semibold text-on-accent">{t('members.deleteConfirm')}</button>
            </div>
          </>
        )}
      </Sheet>
    </>
  );
}

```

## app/src/ui/members/contacts.ts

```ts
/**
 * Picking a phone number from the device's contacts.
 *
 * - Android Chrome (and iOS Safari with its "Contact Picker API" flag on) support the Contact Picker
 *   API: the app opens the contact list and receives the chosen name and number.
 * - iPhone Safari by default does not, but its keyboard shows "AutoFill Contact" above a phone field
 *   marked autocomplete="tel"; choosing a contact there fills the number (and the name field).
 */

interface ContactInfo { name?: string[]; tel?: string[] }
interface ContactsManager {
  select(props: ('name' | 'tel')[], options?: { multiple?: boolean }): Promise<ContactInfo[]>;
}

type Nav = { contacts?: Partial<ContactsManager> };

export function canPickContact(nav: Nav | undefined = globalThis.navigator as Nav | undefined): boolean {
  return typeof nav?.contacts?.select === 'function';
}

export function isAppleTouchDevice(ua = globalThis.navigator?.userAgent ?? '', touch = globalThis.navigator?.maxTouchPoints ?? 0): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1);
}

/** Opens the system contact list. Resolves null when unsupported, cancelled or the contact has no number. */
export async function pickContact(nav: Nav | undefined = globalThis.navigator as Nav | undefined): Promise<{ name: string; phone: string } | null> {
  if (!canPickContact(nav)) return null;
  try {
    const [c] = await nav!.contacts!.select!(['name', 'tel'], { multiple: false });
    const phone = c?.tel?.find((t) => t.trim())?.trim();
    if (!phone) return null;
    return { name: c.name?.find((n) => n.trim())?.trim() ?? '', phone };
  } catch {
    return null;
  }
}

```

## app/src/ui/pageKey.ts

```ts
/** Group tabs share one page so switching tabs animates inside it rather than as a page change. */
export function pageKey(pathname: string): string {
  const m = /^\/g\/([^/]+)\/(expenses|balances|settle)\/?$/.exec(pathname);
  return m ? `/g/${m[1]}` : pathname;
}

```

## app/src/ui/pages/GroupPage.tsx

```tsx
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { formatAmount } from '../../core/money';
import type { Expense } from '../../core/types';
import { getGroup, isCurrencyLocked, listExpenses, listMembers, listSettlements } from '../../data/repo';
import { BalancesTab } from '../balances/BalancesTab';
import { deriveFinance } from '../balances/finance';
import { Card } from '../components/Card';
import { Fab } from '../components/Fab';
import { ReportIcon, UsersIcon } from '../components/icons';
import { EASE_OUT } from '../components/motion';
import { Tabs } from '../components/Tabs';
import { ExpenseSheet } from '../expenses/ExpenseSheet';
import { ExpensesTab } from '../expenses/ExpensesTab';
import { GroupForm } from '../groups/GroupForm';
import { SettleTab } from '../settle/SettleTab';
import { useLive } from '../useLive';
import { Placeholder } from './PageHeader';

export type GroupTab = 'expenses' | 'balances' | 'settle';
const TABS: readonly GroupTab[] = ['expenses', 'balances', 'settle'];

export function GroupPage({ tab }: { tab: GroupTab }) {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const group = useLive(async () => {
    const g = await getGroup(id);
    return g && !g.deleted ? g : null;
  }, [id]);
  const hasExpenses = useLive(async () => await isCurrencyLocked(id), [id]) ?? false;
  const data = useLive(async () => {
    const allMembers = await listMembers(id, { includeDeleted: true });
    const members = allMembers.filter((m) => !m.deleted);
    return {
      members,
      allMembers,
      all: await listExpenses(id, { includeDeleted: true }),
      settlements: await listSettlements(id),
    };
  }, [id]);
  const [sheet, setSheet] = useState<{ open: boolean; expense?: Expense }>({ open: false });
  const [editing, setEditing] = useState(false);

  if (group === null) return <Placeholder text={t('group.notFound')} />;

  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const expenses = data?.all.filter((e) => !e.deleted);
  const total = expenses?.reduce((sum, e) => sum + e.amountMinor, 0);
  const finance = data && expenses ? deriveFinance(data.allMembers, expenses, data.settlements) : undefined;
  // Exact shares (to the smallest unit). One value when everyone's share is equal, else the exact range.
  const shares = finance?.balances.map((b) => b.share).filter((s) => s > 0) ?? [];
  const minShare = shares.length ? Math.min(...shares) : undefined;
  const maxShare = shares.length ? Math.max(...shares) : undefined;
  const sameShare = minShare === maxShare;
  const money = (minor: number | undefined) => (group && minor !== undefined ? formatAmount(minor, group.currency, lang) : '—');

  return (
    <>
      <Card tone="sunset" className="relative mt-3 overflow-hidden p-5">
        <div aria-hidden="true" className="absolute -start-12 -bottom-16 size-48 rounded-full bg-white/20 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/30 text-2xl" aria-hidden="true">{group?.icon}</span>
          <h1 className="flex-1 truncate text-xl font-bold">{group?.name ?? ' '}</h1>
          {group && (
            <button type="button" onClick={() => setEditing(true)}
              className="rounded-xl bg-white/25 px-3 py-1.5 text-sm font-semibold transition-colors hover:bg-white/35">
              {t('group.edit')}
            </button>
          )}
        </div>
        <dl className="relative mt-5 grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs font-medium opacity-75">{t('group.total')}</dt>
            <dd data-testid="group-total" className="tabular mt-0.5 text-2xl font-bold">{money(total)}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium opacity-75">{sameShare ? t('group.perPerson') : t('group.perPersonVaries')}</dt>
            <dd data-testid="group-per-person" className={`tabular mt-0.5 font-bold ${sameShare ? 'text-2xl' : 'text-base leading-snug'}`}>
              {minShare === undefined ? '—' : sameShare ? money(minShare) : <bdi>{money(minShare)} – {money(maxShare)}</bdi>}
            </dd>
          </div>
        </dl>
      </Card>

      <div className="mt-3 flex gap-2">
        <Link to={`/g/${id}/members`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-sm text-muted transition-colors hover:text-ink">
          <UsersIcon size={16} /> {t('group.members')}
        </Link>
        <Link to={`/g/${id}/report`} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-3.5 py-1.5 text-sm text-muted transition-colors hover:text-ink">
          <ReportIcon size={16} /> {t('group.report')}
        </Link>
      </div>

      <Tabs className="mt-5" label={group?.name ?? ''} value={tab}
        items={TABS.map((v) => ({ value: v, label: t(`group.tabs.${v}`) }))}
        onChange={(v) => navigate(`/g/${id}/${v}`, { replace: true })} />

      <AnimatePresence mode="wait" initial={false}>
        <motion.section key={tab} role="tabpanel" className="mt-4"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.25, ease: EASE_OUT }}>
          {tab === 'expenses' && group && data && expenses
            ? <ExpensesTab group={group} members={data.allMembers} expenses={expenses} onOpen={(expense) => setSheet({ open: true, expense })} />
            : tab === 'balances' && group && data && finance
              ? <BalancesTab group={group} members={data.members} finance={finance} />
              : tab === 'settle' && group && data && finance
                ? <SettleTab group={group} members={data.members} finance={finance} settlements={data.settlements} />
                : null}
        </motion.section>
      </AnimatePresence>

      {group && <GroupForm open={editing} onClose={() => setEditing(false)} group={group} hasExpenses={hasExpenses} />}
      <Fab label={t('group.addExpense')} onClick={() => setSheet({ open: true })} />
      {group && data && (
        <ExpenseSheet open={sheet.open} onClose={() => setSheet((s) => ({ ...s, open: false }))} group={group}
          members={data.allMembers} allExpenses={data.all} expense={sheet.expense} />
      )}
    </>
  );
}

```

## app/src/ui/pages/NotFoundPage.tsx

```tsx
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from './PageHeader';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t('notFound.title')} />
      <Link to="/" className="inline-flex rounded-2xl bg-sunset px-5 py-3 font-semibold text-on-accent shadow-glow">
        {t('notFound.goHome')}
      </Link>
    </>
  );
}

```

## app/src/ui/pages/PageHeader.tsx

```tsx
import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-3 pt-3">
      <div>
        <h1 className="text-[1.75rem] leading-tight font-bold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/** Temporary body for screens filled in by later tasks. */
export function Placeholder({ text }: { text: string }) {
  return (
    <div className="grid place-items-center rounded-3xl border border-dashed border-line px-6 py-12 text-center text-sm text-muted">
      {text}
    </div>
  );
}

```

## app/src/ui/pages/RouteErrorPage.tsx

```tsx
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

/** Root errorElement: shown instead of React Router's developer screen if a page throws. */
export function RouteErrorPage() {
  const { t } = useTranslation();
  return (
    <main role="alert" data-testid="route-error" className="mx-auto grid min-h-dvh max-w-xl content-center gap-4 px-6 text-center">
      <h1 className="text-[1.75rem] leading-tight font-bold">{t('routeError.title')}</h1>
      <p className="leading-relaxed text-muted">{t('routeError.body')}</p>
      <Link to="/" className="mx-auto inline-flex rounded-2xl bg-sunset px-5 py-3 font-semibold text-on-accent shadow-glow">
        {t('routeError.back')}
      </Link>
    </main>
  );
}

```

## app/src/ui/report/ReportPage.tsx

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { formatAmount, intlLocale } from '../../core/money';
import { buildWorkbook, workbookFileName } from '../../export/excel';
import { shareOrDownload } from '../../export/download';
import { getGroup, repo } from '../../data/repo';
import { loadFinance, memberLabel } from '../balances/finance';
import { ghostButtonClass, primaryButtonClass } from '../components/fields';
import { useToast } from '../components/toastContext';
import { emojiOf } from '../expenses/categories';
import { Placeholder } from '../pages/PageHeader';
import { useLive } from '../useLive';
import './print.css';

export function ReportPage() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const { id = '' } = useParams();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => new Date());
  const data = useLive(async () => {
    const group = await getGroup(id);
    if (!group || group.deleted) return null;
    return { group, ...(await loadFinance(repo, id)) };
  }, [id]);

  if (data === undefined) return <Placeholder text={t('report.loading')} />;
  if (data === null) return <Placeholder text={t('group.notFound')} />;

  const { group, allMembers, expenses, settlements, finance } = data;
  const money = (n: number) => formatAmount(n, group.currency, lang);
  const fmtDate = new Intl.DateTimeFormat(intlLocale(lang), { dateStyle: 'medium' });
  const name = (mid: string) => memberLabel(finance, mid, t);
  const total = expenses.reduce((s, e) => s + e.amountMinor, 0);

  const exportExcel = async () => {
    setBusy(true);
    try {
      const blob = await buildWorkbook(group, allMembers, expenses, settlements, lang);
      await shareOrDownload(blob, workbookFileName(group.name, now));
    } catch {
      toast.show({ message: t('report.exportFailed') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pt-3">
      <div className="no-print mb-4 grid gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" className={primaryButtonClass} onClick={() => window.print()}>{t('report.savePdf')}</button>
          <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void exportExcel()}>{t('report.exportExcel')}</button>
        </div>
        <p className="text-xs text-muted">{t('report.pdfHint')}</p>
      </div>

      <article className="report-paper" data-testid="report">
        <header className="report-header">
          <p className="text-xs font-semibold opacity-80">{t('app.name')}</p>
          <h1 dir="auto" className="text-2xl font-bold">{group.icon} {group.name}</h1>
          <p className="text-xs opacity-80">{t('report.exportedOn')}: {fmtDate.format(now)} · {group.currency}</p>
        </header>
        <div className="report-body">
          <section className="report-section">
            <h2>{t('report.expenses')}</h2>
            <table className="report-table">
              <thead>
                <tr>
                  <th>{t('report.date')}</th><th>{t('report.description')}</th><th>{t('report.payer')}</th>
                  <th>{t('report.participants')}</th><th className="num">{t('report.amount')}</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="report-muted">{fmtDate.format(e.occurredAt)}</td>
                    <td dir="auto">{emojiOf(e.category)} {e.description || t(`expenses.categories.${e.category}`)}</td>
                    <td dir="auto">{name(e.payerId)}</td>
                    <td dir="auto">{e.forAll ? t('report.everyone') : e.participantIds.map(name).join(lang === 'ar' ? '، ' : ', ')}</td>
                    <td className="num">{money(e.amountMinor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr><td colSpan={4}>{t('report.total')}</td><td data-testid="report-total" className="num">{money(total)}</td></tr>
              </tfoot>
            </table>
          </section>

          <section className="report-section">
            <h2>{t('report.balances')}</h2>
            <table className="report-table">
              <thead>
                <tr>
                  <th>{t('report.member')}</th><th className="num">{t('balances.paid')}</th>
                  <th className="num">{t('balances.share')}</th><th className="num">{t('report.net')}</th>
                </tr>
              </thead>
              <tbody>
                {finance.balances.map((b) => (
                  <tr key={b.memberId}>
                    <td dir="auto">{name(b.memberId)}</td>
                    <td className="num">{money(b.paid)}</td>
                    <td className="num">{money(b.share)}</td>
                    <td className="num" dir="ltr">{b.net > 0 ? '+' : b.net < 0 ? '−' : ''}{money(Math.abs(b.net))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="report-section">
            <h2>{t('report.transfers')}</h2>
            {finance.transfers.length === 0 ? <p className="report-muted">{t('settle.allSettled')}</p> : (
              <table className="report-table">
                <thead><tr><th>{t('report.from')}</th><th>{t('report.to')}</th><th className="num">{t('report.amount')}</th></tr></thead>
                <tbody>
                  {finance.transfers.map((tr, i) => (
                    <tr key={i}>
                      <td dir="auto">{name(tr.fromId)}</td><td dir="auto">{name(tr.toId)}</td>
                      <td className="num">{money(tr.amountMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {settlements.length > 0 && (
            <section className="report-section">
              <h2>{t('report.completed')}</h2>
              <table className="report-table">
                <thead><tr><th>{t('report.date')}</th><th>{t('report.from')}</th><th>{t('report.to')}</th><th className="num">{t('report.amount')}</th></tr></thead>
                <tbody>
                  {settlements.map((s) => (
                    <tr key={s.id}>
                      <td className="report-muted">{fmtDate.format(s.occurredAt)}</td>
                      <td dir="auto">{name(s.fromId)}</td><td dir="auto">{name(s.toId)}</td>
                      <td className="num">{money(s.amountMinor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </article>
    </div>
  );
}

```

## app/src/ui/report/print.css

```css
/* Report page: an A4 "paper" that looks the same on screen and in print (always light colors). */
.report-paper {
  --r-ink: #2a120a;
  --r-muted: #7a5c50;
  --r-line: #ecd9ce;
  --r-head: #fff0e8;
  max-width: 210mm;
  margin-inline: auto;
  background: #fff;
  color: var(--r-ink);
  border-radius: 1rem;
  overflow: hidden;
  box-shadow: var(--shadow);
  font-size: 0.8125rem;
}
.report-header {
  background: linear-gradient(135deg, #ff5e7a 0%, #ffb066 100%);
  color: #2a0f0a;
  padding: 1.25rem 1.5rem;
  print-color-adjust: exact;
  -webkit-print-color-adjust: exact;
}
.report-body { padding: 1rem 1.5rem 1.5rem; }
.report-section { margin-top: 1.25rem; break-inside: auto; }
.report-section h2 { font-size: 1rem; font-weight: 700; margin-bottom: 0.4rem; }
.report-table { width: 100%; border-collapse: collapse; }
.report-table th,
.report-table td { padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--r-line); text-align: start; vertical-align: top; }
.report-table th { background: var(--r-head); font-weight: 600; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.report-table tfoot td { font-weight: 700; border-top: 2px solid var(--r-ink); }
.report-table tr { break-inside: avoid; }
.report-table thead { display: table-header-group; }
.report-table .num { text-align: end; white-space: nowrap; font-variant-numeric: tabular-nums; }
.report-muted { color: var(--r-muted); }

@page { size: A4; margin: 12mm; }

@media print {
  html, body { background: #fff !important; color: #2a120a !important; }
  .no-print { display: none !important; }
  main { padding: 0 !important; max-width: none !important; }
  .report-paper { max-width: none; border-radius: 0; box-shadow: none; }
}

```

## app/src/ui/settings/CloudGuide.tsx

```tsx
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CloudProvider, ProviderId } from '../../data/cloud';
import { primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';

/** Simple service marks in each service's colour (generic shapes, not the official logos). */
export function ProviderMark({ id, size = 36 }: { id: ProviderId; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 36 36', 'aria-hidden': true, focusable: false } as const;
  if (id === 'google') {
    return (
      <svg {...common}>
        <rect width="36" height="36" rx="10" fill="#e8f0fe" />
        <path d="M14.5 8h7l8 13.5-3.5 6h-15L7.5 21.5Z" fill="none" stroke="#1a73e8" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M14.5 8 22 21.5H7.5M21.5 8 14 21.5M11 27.5l3.5-6h15" fill="none" stroke="#34a853" strokeWidth="2.2" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === 'dropbox') {
    return (
      <svg {...common}>
        <rect width="36" height="36" rx="10" fill="#e6efff" />
        <path d="m12 9-6 4 6 4 6-4Zm12 0-6 4 6 4 6-4ZM12 17l-6 4 6 4 6-4Zm12 0-6 4 6 4 6-4Zm-12 9.5 6 4 6-4" fill="#0061ff" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <rect width="36" height="36" rx="10" fill="#e5f1fb" />
      <path d="M11 26a5 5 0 0 1-.6-9.96A7.5 7.5 0 0 1 24.6 14 5.5 5.5 0 0 1 25 26Z" fill="#0078d4" />
    </svg>
  );
}

interface GuideProps {
  provider: CloudProvider | null;
  onClose: () => void;
  /** Hidden when the guide is opened just to read (already connected). */
  onConnect?: (p: CloudProvider) => Promise<void>;
}

/** Step-by-step instructions for connecting one cloud service, with the connect button at the end. */
export function CloudGuideSheet({ provider, onClose, onConnect }: GuideProps) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const id = provider?.id;
  const steps = id ? (t(`settings.sync.cloud.providers.${id}.steps`, { returnObjects: true }) as string[]) : [];
  const notes = id ? (t(`settings.sync.cloud.providers.${id}.notes`, { returnObjects: true }) as string[]) : [];
  const available = provider?.configured() ?? false;

  const connect = async () => {
    if (!provider || !onConnect) return;
    setBusy(true);
    try {
      await onConnect(provider);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={provider !== null} onClose={onClose} title={provider ? t('settings.sync.cloud.connect', { service: provider.name }) : ''}
      footer={provider && onConnect ? (
        <>
          {!available && <p role="note" className="mb-2 text-center text-sm text-muted">{t('settings.sync.cloud.notAvailable')}</p>}
          <button type="button" className={primaryButtonClass} disabled={!available || busy} onClick={() => void connect()}>
            {t('settings.sync.cloud.connect', { service: provider.name })}
          </button>
        </>
      ) : undefined}>
      {provider && (
        <div className="grid gap-5 pt-1" data-testid={`cloud-guide-${provider.id}`}>
          <div className="flex items-center gap-3">
            <ProviderMark id={provider.id} size={44} />
            <div>
              <p className="font-semibold">{provider.name}</p>
              <p className="text-sm text-muted">{t(`settings.sync.cloud.providers.${provider.id}.tagline`)}</p>
            </div>
          </div>

          <section>
            <h3 className="mb-2 text-sm font-semibold">{t('settings.sync.cloud.stepsTitle')}</h3>
            <ol className="grid gap-2.5">
              {steps.map((s, i) => (
                <li key={i} className="flex gap-3 text-[0.95rem] leading-relaxed">
                  <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-accent/15 text-sm font-bold text-accent">{i + 1}</span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-2xl border border-line bg-bg p-3.5">
            <h3 className="mb-2 text-sm font-semibold">{t('settings.sync.cloud.goodToKnow')}</h3>
            <ul className="grid list-disc gap-1.5 ps-5 text-sm leading-relaxed text-muted">
              {notes.map((n, i) => <li key={i}>{n}</li>)}
              <li>{t('settings.sync.cloud.otherDevices')}</li>
            </ul>
          </section>

          <section>
            <h3 className="mb-1 text-sm font-semibold">{t('settings.sync.cloud.troubleTitle')}</h3>
            <p className="text-sm leading-relaxed text-muted">{t('settings.sync.cloud.trouble')}</p>
          </section>
        </div>
      )}
    </Sheet>
  );
}

```

## app/src/ui/settings/ContactSection.tsx

```tsx
import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { CopyIcon, MailIcon } from '../components/icons';
import { useToast } from '../components/toastContext';

export const CONTACT_EMAIL = 'hsnalsarraf@hotmail.com';

const rowClass = 'flex w-full items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-start font-semibold transition-colors hover:border-accent/50';
const badgeClass = 'grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent';

/** Settings card: write to us by email (opens the mail app), or copy the address. */
export function ContactSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const subject = encodeURIComponent(t('settings.contact.subject'));

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      toast.show({ message: t('settings.contact.copied') });
    } catch {
      toast.show({ message: t('share.copyFailed') });
    }
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('settings.contact.title')}</h2>
      <p className="mb-3 text-sm text-muted">{t('settings.contact.body')}</p>
      <div className="grid gap-2">
        <a href={`mailto:${CONTACT_EMAIL}?subject=${subject}`} className={rowClass} data-testid="contact-email">
          <span className={badgeClass}><MailIcon size={18} /></span>
          <span className="min-w-0 flex-1">
            <span className="block">{t('settings.contact.email')}</span>
            <span className="block truncate text-xs font-normal text-muted" dir="ltr">{CONTACT_EMAIL}</span>
          </span>
        </a>
        <button type="button" className={rowClass} onClick={() => void copy()} data-testid="contact-copy">
          <span className={badgeClass}><CopyIcon size={18} /></span>{t('settings.contact.copy')}
        </button>
      </div>
    </Card>
  );
}

```

## app/src/ui/settings/DeletedTripsSection.tsx

```tsx
import { useTranslation } from 'react-i18next';
import { listGroups, repo } from '../../data/repo';
import { Card } from '../components/Card';
import { useToast } from '../components/toastContext';
import { groupGradient } from '../groups/groupOptions';
import { useLive } from '../useLive';

/**
 * Settings card: trips deleted on this device or on a synced one, newest deletion first, each with
 * a Restore button. Deleted trips are kept (as sync tombstones), so restoring is always possible.
 */
export function DeletedTripsSection() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const deleted = useLive(async () => (await listGroups({ includeDeleted: true }))
    .filter((g) => g.deleted)
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)), []);
  const date = (ms: number) => new Date(ms).toLocaleDateString(i18n.language, { year: 'numeric', month: 'short', day: 'numeric' });

  const restore = async (id: string, name: string) => {
    await repo.restoreGroup(id);
    toast.show({ message: t('settings.deleted.restored', { name }) });
  };

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('settings.deleted.title')}</h2>
      <p className="mb-3 text-sm text-muted">{t('settings.deleted.body')}</p>
      {deleted && deleted.length === 0 && (
        <p className="rounded-2xl border border-dashed border-line p-3 text-center text-sm text-muted" data-testid="deleted-empty">
          {t('settings.deleted.empty')}
        </p>
      )}
      <ul className="grid gap-2">
        {deleted?.map((g) => (
          <li key={g.id} className="flex items-center gap-3 rounded-2xl border border-line bg-bg p-3" data-testid="deleted-trip">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl text-xl" style={{ background: groupGradient(g.color) }} aria-hidden="true">{g.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">{g.name}</span>
              <span className="block text-xs text-muted">{t('settings.deleted.when', { date: date(g.updatedAt) })}</span>
            </span>
            <button type="button" className="shrink-0 rounded-xl bg-accent/15 px-3 py-2 text-sm font-semibold text-accent transition-colors hover:bg-accent/25"
              onClick={() => void restore(g.id, g.name)} data-testid="restore-trip">
              {t('settings.deleted.restore')}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

```

## app/src/ui/settings/PinSection.tsx

```tsx
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { isValidPin, normalizePin } from '../../core/pin';
import { Card } from '../components/Card';
import { ghostButtonClass, inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';
import { hasPin$, lockNow, removePin, setPin } from '../lock/lockStore';
import { useSubscribable } from '../useSubscribable';

type Mode = 'set' | 'change' | 'remove';

function PinField({ id, label, value, onChange, autoFocus }: { id: string; label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="mb-3">
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={6} dir="ltr" autoFocus={autoFocus}
        className={`${inputClass} tabular text-center tracking-[0.5em]`} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function PinSection() {
  const { t } = useTranslation();
  const toast = useToast();
  const hasPin = useSubscribable(hasPin$);
  const [mode, setMode] = useState<Mode | null>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = (m: Mode) => { setCurrent(''); setNext(''); setAgain(''); setError(null); setMode(m); };
  const close = () => setMode(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!mode || busy) return;
    setError(null);
    if (mode !== 'remove') {
      if (!isValidPin(next)) { setError(t('pin.invalid')); return; }
      if (!sameDigits(next, again)) { setError(t('pin.mismatch')); return; }
    }
    setBusy(true);
    try {
      const res = mode === 'set' ? await setPin(next)
        : mode === 'change' ? await setPin(next, current)
          : await removePin(current);
      if (res === 'wrong') { setError(t('pin.wrongCurrent')); return; }
      if (res === 'invalid') { setError(t('pin.invalid')); return; }
      toast.show({ message: t(mode === 'set' ? 'pin.setDone' : mode === 'change' ? 'pin.changeDone' : 'pin.removeDone') });
      close();
    } catch {
      setError(t('pin.failed'));
    } finally {
      setBusy(false);
    }
  };

  const title = mode ? t(`pin.${mode}Title`) : '';

  return (
    <Card>
      <h2 className="mb-1 font-semibold">{t('pin.title')}</h2>
      <p className="mb-3 text-sm text-muted">{hasPin ? t('pin.on') : t('pin.off')}</p>
      <div className="flex flex-wrap gap-2">
        {!hasPin ? (
          <button type="button" className={ghostButtonClass} onClick={() => open('set')}>{t('pin.set')}</button>
        ) : (
          <>
            <button type="button" className={ghostButtonClass} onClick={lockNow}>{t('pin.lockNow')}</button>
            <button type="button" className={ghostButtonClass} onClick={() => open('change')}>{t('pin.change')}</button>
            <button type="button" className={ghostButtonClass} onClick={() => open('remove')}>{t('pin.remove')}</button>
          </>
        )}
      </div>
      <p className="mt-3 text-xs text-muted">{t('pin.note')}</p>

      <Sheet open={mode !== null} onClose={close} title={title}>
        <form onSubmit={(e) => void submit(e)} noValidate>
          {(mode === 'change' || mode === 'remove') && (
            <PinField id="pin-current" label={t('pin.current')} value={current} onChange={setCurrent} autoFocus />
          )}
          {(mode === 'set' || mode === 'change') && (
            <>
              <PinField id="pin-new" label={t('pin.new')} value={next} onChange={setNext} autoFocus={mode === 'set'} />
              <PinField id="pin-again" label={t('pin.again')} value={again} onChange={setAgain} />
              <p className="mb-3 text-xs text-muted">{t('pin.rule')}</p>
            </>
          )}
          {error && <p role="alert" className="mb-3 text-sm text-neg">{error}</p>}
          <button type="submit" className={primaryButtonClass} disabled={busy}>{t('pin.save')}</button>
        </form>
      </Sheet>
    </Card>
  );
}

const sameDigits = (a: string, b: string) => normalizePin(a) === normalizePin(b);

```

## app/src/ui/settings/SettingsPage.tsx

```tsx
import { useTranslation } from 'react-i18next';
import { Card } from '../components/Card';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { Tabs } from '../components/Tabs';
import { AppSection } from '../install/AppSection';
import { PageHeader } from '../pages/PageHeader';
import { THEMES, type Language } from './settingsStore';
import { ContactSection } from './ContactSection';
import { DeletedTripsSection } from './DeletedTripsSection';
import { PinSection } from './PinSection';
import { SyncSection } from './SyncSection';
import { useSettings } from './useSettings';

const LANGS: readonly Language[] = ['ar', 'en'];

/** Weekday and yyyy/mm/dd (e.g. الثلاثاء, 2026/12/08), in Kuwait time. */
const releaseDate = (lang: string) => {
  const at = new Date(__BUILD_TIME__);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kuwait', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(at).map((x) => [x.type, x.value]));
  const weekday = at.toLocaleDateString(lang === 'ar' ? 'ar' : 'en-GB', { timeZone: 'Asia/Kuwait', weekday: 'long' });
  return { weekday, date: `${p.year}/${p.month}/${p.day}` };
};

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const released = releaseDate(i18n.language);
  const { language, theme, setLanguage, setTheme } = useSettings();

  return (
    <>
      <PageHeader title={t('settings.title')} />
      <StaggerList className="grid gap-4">
        <StaggerItem>
          <Card>
            <h2 className="mb-3 font-semibold">{t('settings.language')}</h2>
            <Tabs label={t('settings.language')} value={language}
              items={LANGS.map((l) => ({ value: l, label: t(`settings.languages.${l}`) }))}
              onChange={(l) => void setLanguage(l)} />
          </Card>
        </StaggerItem>
        <StaggerItem>
          <Card>
            <h2 className="mb-3 font-semibold">{t('settings.theme')}</h2>
            <Tabs label={t('settings.theme')} value={theme}
              items={THEMES.map((v) => ({ value: v, label: t(`settings.themes.${v}`) }))}
              onChange={(v) => void setTheme(v)} />
            <p className="mt-3 text-xs text-muted">{t('settings.themeAutoHint')}</p>
          </Card>
        </StaggerItem>
        <StaggerItem>
          <AppSection />
        </StaggerItem>
        <StaggerItem>
          <SyncSection />
        </StaggerItem>
        <StaggerItem>
          <DeletedTripsSection />
        </StaggerItem>
        <StaggerItem>
          <PinSection />
        </StaggerItem>
        <StaggerItem>
          <ContactSection />
        </StaggerItem>
      </StaggerList>
      <p className="mt-6 text-center text-sm">
        <a href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener" className="text-muted underline underline-offset-4 hover:text-ink">
          {t('settings.privacy')}
        </a>
      </p>
      <div className="mt-3 text-center text-xs text-muted" data-testid="app-version">
        <p className="font-semibold"><bdi dir="ltr">V {__APP_VERSION__}</bdi></p>
        <p className="mt-0.5">{t('settings.released')} {released.weekday} <bdi dir="ltr">{released.date}</bdi></p>
      </div>
    </>
  );
}

```

## app/src/ui/settings/SyncSection.tsx

```tsx
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { intlLocale } from '../../core/money';
import {
  activeProvider$, anyProviderConfigured, connect, disconnect, PROVIDERS, providerById, redirectOutcome$, type CloudProvider,
} from '../../data/cloud';
import { getSetting, repo } from '../../data/repo';
import { syncNow, syncState$ } from '../../data/syncService';
import { shareOrDownload } from '../../export/download';
import { Card } from '../components/Card';
import { ChevronIcon } from '../components/icons';
import { useToast } from '../components/toastContext';
import { ghostButtonClass } from '../components/fields';
import { useSubscribable } from '../useSubscribable';
import { backupBlob, backupFileName, parseBackup, recordCount } from './backup';
import { CloudGuideSheet, ProviderMark } from './CloudGuide';

export function SyncSection() {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const active = providerById(useSubscribable(activeProvider$));
  const state = useSubscribable(syncState$);
  const outcome = useSubscribable(redirectOutcome$);
  const [lastSync, setLastSync] = useState<number | undefined>(undefined);
  const [guide, setGuide] = useState<CloudProvider | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Popup sign-in (Google) needs its script loaded before the tap.
  useEffect(() => { for (const p of PROVIDERS) if (p.configured()) p.preload(); }, []);

  useEffect(() => {
    let alive = true;
    void getSetting<number>('lastSyncAt').then((v) => { if (alive) setLastSync(v); });
    return () => { alive = false; };
  }, [state]);

  // A Dropbox sign-in that just came back: say how it went, once.
  useEffect(() => {
    if (!outcome) return;
    const service = providerById(outcome.provider)?.name ?? '';
    toast.show({ message: t(outcome.ok ? 'settings.sync.connected' : 'settings.sync.connectFailed', { service }) });
    redirectOutcome$.set(null);
  }, [outcome, t, toast]);

  const doConnect = async (p: CloudProvider) => {
    try {
      await connect(p.id); // redirecting services leave the page here
      setGuide(null);
      toast.show({ message: t('settings.sync.connected', { service: p.name }) });
      void syncNow();
    } catch {
      toast.show({ message: t('settings.sync.connectFailed', { service: p.name }) });
    }
  };

  const reSignIn = async () => {
    if (!active) return;
    setBusy(true);
    try {
      await active.signIn('connect');
      void syncNow();
    } catch {
      toast.show({ message: t('settings.sync.signInFailed') });
    } finally {
      setBusy(false);
    }
  };

  const doExport = async () => {
    try {
      const snap = await repo.exportSnapshot();
      await shareOrDownload(backupBlob(snap), backupFileName(Date.now()));
      toast.show({ message: t('settings.sync.backup.exported') });
    } catch {
      toast.show({ message: t('settings.sync.backup.exportFailed') });
    }
  };

  const doImport = async (file: File) => {
    try {
      const snap = parseBackup(await file.text());
      if (!snap) { toast.show({ message: t('settings.sync.backup.invalid') }); return; }
      const restored = await repo.importBackup(snap);
      if (restored.length === 0) {
        toast.show({ message: t('settings.sync.backup.imported', { count: recordCount(snap) }) });
        return;
      }
      toast.show({
        message: t('settings.sync.backup.restored', { count: restored.length, names: restored.map((g) => g.name).join('، ') }),
        actionLabel: t('common.undo'),
        onAction: () => { void Promise.all(restored.map((g) => repo.deleteGroup(g.id))); },
        duration: 6000,
      });
    } catch {
      toast.show({ message: t('settings.sync.backup.importFailed') });
    }
  };

  const lastText = lastSync === undefined
    ? t('settings.sync.never')
    : t('settings.sync.lastSync', { time: new Date(lastSync).toLocaleString(intlLocale(i18n.language)) });

  return (
    <Card>
      <h2 className="mb-3 font-semibold">{t('settings.sync.title')}</h2>
      {!anyProviderConfigured() && (
        <p className="mb-3 text-sm text-muted" data-testid="sync-not-configured">{t('settings.sync.notConfigured')}</p>
      )}
      {!active ? (
        <>
          <p className="mb-3 text-sm text-muted">{t('settings.sync.intro')}</p>
          <ul className="grid gap-2" aria-label={t('settings.sync.cloud.pick')}>
            {PROVIDERS.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setGuide(p)} data-testid={`cloud-${p.id}`}
                  className="flex w-full items-center gap-3 rounded-2xl border border-line bg-bg p-3 text-start transition-colors hover:border-accent/50">
                  <ProviderMark id={p.id} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-xs text-muted">
                      {p.configured() ? t(`settings.sync.cloud.providers.${p.id}.tagline`) : t('settings.sync.cloud.notAvailable')}
                    </span>
                  </span>
                  <ChevronIcon size={18} className="text-muted" />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <div className="flex items-center gap-3">
            <ProviderMark id={active.id} />
            <div className="min-w-0 flex-1">
              <p className="font-semibold" data-testid="sync-provider">{t('settings.sync.connectedTo', { service: active.name })}</p>
              <p className="text-sm" data-testid="sync-state">{t(`settings.sync.states.${state}`, { service: active.name })}</p>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-muted">{lastText}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {state === 'needsLogin' && (
              <button type="button" className={ghostButtonClass} disabled={busy} onClick={() => void reSignIn()}>
                {t('settings.sync.signInAgain')}
              </button>
            )}
            <button type="button" className={ghostButtonClass} disabled={state === 'syncing'} onClick={() => void syncNow()}>
              {t('settings.sync.syncNow')}
            </button>
            <button type="button" className={ghostButtonClass} onClick={() => setGuide(active)}>
              {t('settings.sync.howTo')}
            </button>
            <button type="button" className={ghostButtonClass} onClick={() => void disconnect()}>
              {t('settings.sync.disconnect')}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted">{t('settings.sync.disconnectHint')}</p>
        </>
      )}
      <CloudGuideSheet provider={guide} onClose={() => setGuide(null)} onConnect={active ? undefined : doConnect} />

      <div className="mt-5 border-t border-line pt-4">
        <h3 className="mb-1 text-sm font-semibold">{t('settings.sync.backup.title')}</h3>
        <p className="mb-3 text-xs text-muted">{t('settings.sync.backup.hint')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ghostButtonClass} onClick={() => void doExport()}>
            {t('settings.sync.backup.export')}
          </button>
          <button type="button" className={ghostButtonClass} onClick={() => fileRef.current?.click()}>
            {t('settings.sync.backup.import')}
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" data-testid="backup-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void doImport(f);
            }} />
        </div>
      </div>
    </Card>
  );
}

```

## app/src/ui/settings/backup.ts

```ts
import { isValidSnapshot } from '../../data/sync';
import type { Snapshot } from '../../core/merge';

const pad = (n: number) => String(n).padStart(2, '0');

export function backupFileName(now: number): string {
  const d = new Date(now);
  return `Hesba-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

export const backupBlob = (s: Snapshot): Blob => new Blob([JSON.stringify(s)], { type: 'application/json' });

/** Parses and validates backup file text. Returns null for anything that is not a valid Hesba snapshot. */
export function parseBackup(text: string): Snapshot | null {
  try {
    const v: unknown = JSON.parse(text);
    return isValidSnapshot(v) ? v : null;
  } catch {
    return null;
  }
}

export const recordCount = (s: Snapshot): number =>
  s.groups.length + s.members.length + s.expenses.length + s.settlements.length;

```

## app/src/ui/settings/settingsStore.ts

```ts
import { getSetting, setSetting } from '../../data/repo';
import i18n, { LANGUAGES, type Language } from '../../i18n';

export type { Language };
export type ThemePref = 'dark' | 'light' | 'auto';
export const THEMES: readonly ThemePref[] = ['dark', 'light', 'auto'];

export interface SettingsState {
  language: Language;
  theme: ThemePref;
}

/** localStorage mirror read by the inline boot script in index.html to avoid a flash before IndexedDB loads. */
export const BOOT_KEY = 'hesba.boot';

const DEFAULTS: SettingsState = { language: 'ar', theme: 'auto' };
const listeners = new Set<() => void>();

const isLanguage = (v: unknown): v is Language => (LANGUAGES as readonly unknown[]).includes(v);
const isTheme = (v: unknown): v is ThemePref => (THEMES as readonly unknown[]).includes(v);

/** Last applied settings from the localStorage mirror, so the first render already uses the right language. */
function readBoot(): SettingsState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(BOOT_KEY) ?? 'null');
    const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SettingsState, unknown>>;
    return {
      language: isLanguage(b.language) ? b.language : DEFAULTS.language,
      theme: isTheme(b.theme) ? b.theme : DEFAULTS.theme,
    };
  } catch {
    return DEFAULTS;
  }
}

let state: SettingsState = readBoot();
// Same values the inline boot script in index.html put on <html>; align i18n before the first render.
if (i18n.language !== state.language) void i18n.changeLanguage(state.language);

const LIGHT_QUERY = '(prefers-color-scheme: light)';

/** 'auto' follows the system; without a light preference it resolves to theme B dark. */
export function resolveTheme(pref: ThemePref): 'dark' | 'light' {
  if (pref !== 'auto') return pref;
  const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(LIGHT_QUERY) : null;
  return mq?.matches ? 'light' : 'dark';
}

function apply(s: SettingsState): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.lang = s.language;
  html.dir = s.language === 'ar' ? 'rtl' : 'ltr';
  html.dataset.theme = resolveTheme(s.theme);
  if (i18n.language !== s.language) void i18n.changeLanguage(s.language);
  try {
    localStorage.setItem(BOOT_KEY, JSON.stringify(s));
  } catch {
    /* storage unavailable (private mode): the boot mirror is only an optimisation */
  }
}

function update(next: SettingsState): void {
  state = next;
  apply(state);
  listeners.forEach((l) => l());
}

export function getSnapshot(): SettingsState {
  return state;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let watchingSystem = false;
function watchSystemTheme(): void {
  if (watchingSystem || typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
  watchingSystem = true;
  window.matchMedia(LIGHT_QUERY).addEventListener('change', () => {
    if (state.theme === 'auto') apply(state);
  });
}

/** Reads persisted settings (falling back to defaults for missing/invalid values) and applies them. */
export async function loadSettings(): Promise<SettingsState> {
  const [language, theme] = await Promise.all([getSetting<unknown>('language'), getSetting<unknown>('theme')]);
  update({
    language: isLanguage(language) ? language : DEFAULTS.language,
    theme: isTheme(theme) ? theme : DEFAULTS.theme,
  });
  watchSystemTheme();
  return state;
}

/** Applies to <html> synchronously, then persists. */
export function setLanguage(language: Language): Promise<void> {
  update({ ...state, language });
  return setSetting('language', language);
}

export function setTheme(theme: ThemePref): Promise<void> {
  update({ ...state, theme });
  return setSetting('theme', theme);
}

```

## app/src/ui/settings/useSettings.ts

```ts
import { useSyncExternalStore } from 'react';
import { getSnapshot, setLanguage, setTheme, subscribe, type Language, type ThemePref } from './settingsStore';

export interface UseSettings {
  language: Language;
  theme: ThemePref;
  setLanguage: (language: Language) => Promise<void>;
  setTheme: (theme: ThemePref) => Promise<void>;
}

export function useSettings(): UseSettings {
  const { language, theme } = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { language, theme, setLanguage, setTheme };
}

```

## app/src/ui/settle/RecordTransferDialog.tsx

```tsx
import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount, parseAmount } from '../../core/money';
import type { Group, Id, Member } from '../../core/types';
import { repo } from '../../data/repo';
import { transferParties, type Finance } from '../balances/finance';
import { inputClass, labelClass, primaryButtonClass } from '../components/fields';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/toastContext';

const FORM_ID = 'record-transfer-form';
/** Read at save time (in the submit handler, never during render). */
const savedAt = (): number => Date.now();

interface Props {
  open: boolean;
  onClose: () => void;
  group: Group;
  members: Member[];
  finance: Finance;
}

export function RecordTransferDialog({ open, onClose, group, members, finance }: Props) {
  const { t } = useTranslation();
  // Shared with the footer so the save button stays disabled while the write is in flight.
  const [pending, setPending] = useState(false);
  return (
    <Sheet open={open} onClose={onClose} title={t('settle.recordTitle')}
      footer={<RecordFooter pending={pending} />}>
      <TransferFields group={group} members={members} finance={finance} onClose={onClose} onPending={setPending} />
    </Sheet>
  );
}

function RecordFooter({ pending }: { pending: boolean }) {
  const { t } = useTranslation();
  return <button type="submit" form={FORM_ID} disabled={pending} className={primaryButtonClass}>{t('settle.recordSave')}</button>;
}

function TransferFields({ group, members, finance, onClose, onPending }: Omit<Props, 'open'> & { onPending: (v: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  // Options: live members plus deleted members with a balance (labeled), so the seeded suggestion
  // is always one of the visible options and saving records exactly the parties shown.
  const parties = transferParties(members, finance, t);
  const shown = new Set(parties.map((p) => p.id));
  const first = finance.transfers.find((tr) => shown.has(tr.fromId) && shown.has(tr.toId));
  const [pickedFrom, setFromId] = useState<Id>(first?.fromId ?? parties[0]?.id ?? '');
  const [pickedTo, setToId] = useState<Id>(first?.toId ?? parties[1]?.id ?? parties[0]?.id ?? '');
  // Options can change under an open dialog (a sync removing a party): a selection that is no
  // longer an option falls back to the first suggestion, else the first option.
  const fromReset = !shown.has(pickedFrom);
  const fromId = fromReset ? first?.fromId ?? parties[0]?.id ?? '' : pickedFrom;
  const toValid = shown.has(pickedTo) && !(fromReset && pickedTo === fromId);
  const toId = toValid ? pickedTo : first?.toId ?? parties.find((p) => p.id !== fromId)?.id ?? parties[0]?.id ?? '';
  const [amountText, setAmountText] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [confirmExcess, setConfirmExcess] = useState(false);
  const pendingRef = useRef(false);

  const net = (id: Id) => finance.balances.find((b) => b.memberId === id)?.net ?? 0;
  const owedByFrom = Math.max(0, -net(fromId));
  const dueToTo = Math.max(0, net(toId));
  const amount = parseAmount(amountText, group.currency);
  const exceeds = amount !== null && (amount > owedByFrom || amount > dueToTo);
  const limit = Math.min(owedByFrom, dueToTo);
  const echo = amount === null ? null : formatAmount(amount, group.currency, lang);

  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setError(undefined); setConfirmExcess(false); };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (amount === null) return setError(t('settle.errors.amount'));
    if (fromId === toId || !fromId || !toId) return setError(t('settle.errors.sameMember'));
    if (exceeds && !confirmExcess) {
      setConfirmExcess(true);
      return;
    }
    if (pendingRef.current) return; // a double tap must not record the transfer twice
    pendingRef.current = true;
    onPending(true);
    repo.addSettlement({
      groupId: group.id, fromId, toId, amountMinor: amount, occurredAt: savedAt(),
      ...(note.trim() !== '' ? { note: note.trim() } : {}),
    }).then(onClose, () => toast.show({ message: t('settle.failed') }))
      .finally(() => { pendingRef.current = false; onPending(false); });
  };

  const select = (id: string, label: string, value: Id, set: (v: Id) => void) => (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <select id={id} className={inputClass} value={value} onChange={(e) => edit(set)(e.target.value)}>
        {parties.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
    </div>
  );

  return (
    <form id={FORM_ID} onSubmit={submit} noValidate className="grid gap-4 pt-1">
      {select('transfer-from', t('settle.from'), fromId, setFromId)}
      {select('transfer-to', t('settle.to'), toId, setToId)}
      <div>
        <label htmlFor="transfer-amount" className={labelClass}>{t('settle.amount')}</label>
        <input id="transfer-amount" className={inputClass} dir="ltr" inputMode="decimal" autoComplete="off"
          value={amountText} onChange={(e) => edit(setAmountText)(e.target.value)} aria-describedby="transfer-amount-echo" />
        {/* Echo of the parsed amount, so "1,250" visibly reads as the amount that will be saved. */}
        <p id="transfer-amount-echo" aria-live="polite" className="mt-1.5 min-h-5 text-sm text-muted">
          {echo !== null && <span data-testid="amount-echo">{t('settle.amountEcho', { amount: echo })}</span>}
        </p>
      </div>
      <div>
        <label htmlFor="transfer-note" className={labelClass}>{t('settle.note')}</label>
        <input id="transfer-note" className={inputClass} maxLength={80} autoComplete="off"
          value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-neg">{error}</p>}
      {confirmExcess && exceeds && (
        <p role="alert" data-testid="excess-warning" className="rounded-2xl border border-neg/40 bg-neg/10 p-3 text-sm leading-relaxed text-neg">
          {t('settle.excessWarning', { limit: formatAmount(limit, group.currency, lang) })}
          {' '}{t('settle.excessConfirm')}
        </p>
      )}
    </form>
  );
}

```

## app/src/ui/settle/SettleTab.tsx

```tsx
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount, intlLocale } from '../../core/money';
import type { Transfer } from '../../core/settle';
import type { Group, Member, Settlement } from '../../core/types';
import { repo } from '../../data/repo';
import { memberLabel, transferParties, type Finance } from '../balances/finance';
import { Avatar } from '../components/Avatar';
import { Card } from '../components/Card';
import { ghostButtonClass } from '../components/fields';
import { StaggerItem, StaggerList } from '../components/StaggerList';
import { useToast } from '../components/toastContext';
import { UNDO_MS } from '../expenses/ExpenseSheet';
import { Placeholder } from '../pages/PageHeader';
import { RecordTransferDialog } from './RecordTransferDialog';

interface SettleTabProps {
  group: Group;
  members: Member[];
  finance: Finance;
  /** Non-deleted settlements. */
  settlements: Settlement[];
}

export function SettleTab({ group, members, finance, settlements }: SettleTabProps) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const [recording, setRecording] = useState(false);
  const { transfers } = finance;
  const name = (id: string) => memberLabel(finance, id, t);
  const money = (n: number) => formatAmount(n, group.currency, lang);
  const fail = () => toast.show({ message: t('settle.failed') });

  // In-flight guard: a double tap must not record the same transfer twice. The ref blocks the
  // second tap synchronously; the state disables the button until the write settles.
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const markDone = (tr: Transfer) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    repo.addSettlement({ groupId: group.id, fromId: tr.fromId, toId: tr.toId, amountMinor: tr.amountMinor, occurredAt: Date.now() })
      .catch(fail)
      .finally(() => { pendingRef.current = false; setPending(false); });
  };

  const remove = (s: Settlement) => {
    repo.deleteSettlement(s.id).then(() => {
      toast.show({
        message: t('settle.deleted'), actionLabel: t('common.undo'), duration: UNDO_MS,
        onAction: () => { void repo.restoreSettlement(s.id).catch(fail); },
      });
    }, fail);
  };

  const date = new Intl.DateTimeFormat(intlLocale(lang), { day: 'numeric', month: 'long', year: 'numeric' });
  const sorted = [...settlements].sort((a, b) => b.occurredAt - a.occurredAt);

  return (
    <div className="grid gap-6">
      <section aria-label={t('settle.suggested')}>
        <h3 className="px-1 text-sm font-medium text-muted">{t('settle.suggested')}</h3>
        {transfers.length > 0 && <p className="mb-2 px-1 text-xs text-muted">{t('settle.exactHint')}</p>}
        {transfers.length === 0 && <div className="mb-2" />}
        {transfers.length === 0 ? (
          <div data-testid="all-settled">
            <Placeholder text={t('settle.allSettled')} />
          </div>
        ) : (
          <StaggerList className="grid gap-2.5">
            {transfers.map((tr) => (
              <StaggerItem key={`${tr.fromId}-${tr.toId}`}>
                <Card data-testid="transfer-row" className="flex items-center gap-3 p-3.5">
                  <Avatar name={name(tr.fromId)} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {t('settle.transferLine', { from: name(tr.fromId), to: name(tr.toId) })}
                    </span>
                    <span className="tabular block text-sm font-bold text-neg">{money(tr.amountMinor)}</span>
                  </span>
                  <button type="button" className={ghostButtonClass} disabled={pending} onClick={() => markDone(tr)}>{t('settle.done')}</button>
                </Card>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
        {transferParties(members, finance, t).length >= 2 && (
          <button type="button" className={`${ghostButtonClass} mt-3 py-2.5`} onClick={() => setRecording(true)}>
            {t('settle.record')}
          </button>
        )}
      </section>

      <section aria-label={t('settle.completed')}>
        <h3 className="mb-2 px-1 text-sm font-medium text-muted">{t('settle.completed')}</h3>
        {sorted.length === 0 ? (
          <p className="px-1 text-sm text-muted">{t('settle.noneCompleted')}</p>
        ) : (
          <StaggerList className="grid gap-2.5">
            {sorted.map((s) => (
              <StaggerItem key={s.id}>
                <Card data-testid="settlement-row" className="flex items-center gap-3 p-3.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">
                      {t('settle.transferLine', { from: name(s.fromId), to: name(s.toId) })}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {date.format(s.occurredAt)}{s.note ? ` · ${s.note}` : ''}
                    </span>
                  </span>
                  <span className="tabular shrink-0 font-bold">{money(s.amountMinor)}</span>
                  <button type="button" className={`${ghostButtonClass} text-neg`} onClick={() => remove(s)}>{t('settle.delete')}</button>
                </Card>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
      </section>

      <RecordTransferDialog open={recording} onClose={() => setRecording(false)} group={group} members={members} finance={finance} />
    </div>
  );
}

```

## app/src/ui/theme.css

```css
@import 'tailwindcss';
@import '@fontsource/ibm-plex-sans-arabic/400.css';
@import '@fontsource/ibm-plex-sans-arabic/500.css';
@import '@fontsource/ibm-plex-sans-arabic/600.css';
@import '@fontsource/ibm-plex-sans-arabic/700.css';

/* `dark:` follows the resolved theme on <html data-theme>, not the media query. */
@custom-variant dark (&:where([data-theme='dark'], [data-theme='dark'] *));

/* ---------- Theme B: warm sunset ---------- */
:root,
[data-theme='dark'] {
  color-scheme: dark;
  --bg: #17110f;
  --card: #241a17;
  --card-2: #2d211d; /* raised surface: sheets, pressed states */
  --line: #35261f;
  --ink: #fbefe9;
  --muted: #b49d94;
  --neg: #ff8696;
  --pos: #ffc371;
  --accent: #ff5e7a;
  --accent-2: #ffb066;
  --on-accent: #2a0f0a;
  --glow: rgb(255 94 122 / 0.35);
  --scrim: rgb(8 5 4 / 0.6);
  --shadow: 0 10px 30px -12px rgb(0 0 0 / 0.6);
}

[data-theme='light'] {
  color-scheme: light;
  --bg: #fff7f2;
  --card: #ffffff;
  --card-2: #fff0e8;
  --line: #f3e0d6;
  --ink: #2a120a;
  --muted: #8a685b;
  --neg: #d63c58;
  --pos: #b0650a;
  --accent: #ff5e7a;
  --accent-2: #ffb066;
  --on-accent: #2a0f0a;
  --glow: rgb(255 94 122 / 0.28);
  --scrim: rgb(42 18 10 / 0.35);
  --shadow: 0 10px 30px -14px rgb(120 50 20 / 0.28);
}

:root {
  --grad: linear-gradient(135deg, #ff5e7a 0%, #ffb066 100%);
  --safe-top: env(safe-area-inset-top, 0px);
  --safe-bottom: env(safe-area-inset-bottom, 0px);
}

/* Expose to Tailwind: bg-bg, bg-card, bg-card-2, border-line, text-ink, text-muted, text-neg, text-pos, ... */
@theme inline {
  --color-bg: var(--bg);
  --color-card: var(--card);
  --color-card-2: var(--card-2);
  --color-line: var(--line);
  --color-ink: var(--ink);
  --color-muted: var(--muted);
  --color-neg: var(--neg);
  --color-pos: var(--pos);
  --color-accent: var(--accent);
  --color-accent-2: var(--accent-2);
  --color-on-accent: var(--on-accent);
  --color-scrim: var(--scrim);
  --font-sans: 'IBM Plex Sans Arabic', system-ui, -apple-system, 'Segoe UI', sans-serif;
  --shadow-card: var(--shadow);
  --shadow-glow: 0 12px 32px -8px var(--glow);
}

@utility bg-sunset {
  background-image: var(--grad);
}
@utility text-sunset {
  background-image: var(--grad);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
@utility pt-safe {
  padding-top: var(--safe-top);
}
@utility pb-safe {
  padding-bottom: var(--safe-bottom);
}
/* Numbers line up in tables and balances in both languages. */
@utility tabular {
  font-variant-numeric: tabular-nums;
}

@layer base {
  html {
    background: var(--bg);
    -webkit-text-size-adjust: 100%;
    -webkit-tap-highlight-color: transparent;
  }
  body {
    min-height: 100dvh;
    background: var(--bg);
    color: var(--ink);
    font-family: var(--font-sans);
    line-height: 1.6;
    -webkit-font-smoothing: antialiased;
    transition: background-color 0.3s ease, color 0.3s ease;
    overscroll-behavior-y: none;
  }
  :focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  ::selection {
    background: rgb(255 94 122 / 0.35);
  }
  button {
    cursor: pointer;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    scroll-behavior: auto !important;
  }
}

@keyframes hesba-toast-timer {
  from {
    width: 100%;
  }
  to {
    width: 0%;
  }
}

```

## app/src/ui/update/UpdateBanner.tsx

```tsx
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { applyUpdate, postponeUpdate, subscribeUpdate, updateReady } from './updateState';

/** True while a sheet or the lock screen is open: the user is in the middle of something. */
function useDialogOpen(): boolean {
  const [open, setOpen] = useState(() => document.querySelector('[role="dialog"]') !== null);
  useEffect(() => {
    const obs = new MutationObserver(() => setOpen(document.querySelector('[role="dialog"]') !== null));
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, []);
  return open;
}

/**
 * "A new version of Hesba is ready" with Update now / Later. Waits while a sheet is open (an
 * expense being typed), so updating never throws away unsaved input. Data is never touched: the
 * update only swaps the app's code.
 */
export function UpdateBanner() {
  const { t } = useTranslation();
  const ready = useSyncExternalStore(subscribeUpdate, updateReady);
  const busy = useDialogOpen();
  const [updating, setUpdating] = useState(false);
  const show = ready && !busy;

  return createPortal(
    <div className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4" style={{ top: 'calc(0.75rem + var(--safe-top))' }}>
      <AnimatePresence>
        {show && (
          <motion.div role="alert" data-testid="update-banner"
            className="pointer-events-auto w-full max-w-md rounded-2xl border border-line bg-card-2 p-3 text-sm text-ink shadow-card"
            initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-lg" aria-hidden="true">✨</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t('update.title')}</span>
                <span className="block text-xs leading-relaxed text-muted">{t('update.body')}</span>
              </span>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={updating} data-testid="update-now"
                onClick={() => { setUpdating(true); void applyUpdate(); }}
                className="flex-1 rounded-xl bg-sunset px-3 py-2.5 font-bold text-on-accent disabled:opacity-60">
                {t('update.now')}
              </button>
              <button type="button" onClick={postponeUpdate} className="rounded-xl border border-line px-4 py-2.5 font-semibold text-muted hover:text-ink">
                {t('update.later')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

```

## app/src/ui/update/registerUpdates.ts

```ts
import { registerSW } from 'virtual:pwa-register';
import { setUpdateReady, UPDATE_CHECK_MS } from './updateState';

/** Checks closer together than this are skipped (iOS can fire focus, pageshow and visibilitychange together). */
const MIN_GAP_MS = 15_000;

/**
 * Registers the service worker and asks the site for a new version right at start, whenever the
 * app comes back to the screen (iPhone keeps an installed app frozen in the background and resumes
 * it without reloading), when the connection returns, and hourly while it stays open. A found
 * version downloads quietly; once it is ready the banner appears (also at the next start if the
 * app was closed first), and the switch happens only when the user taps "Update now".
 */
export function startUpdateChecks(): void {
  if (!('serviceWorker' in navigator)) return;
  const update = registerSW({
    immediate: true,
    onNeedRefresh() {
      setUpdateReady(() => update(true));
    },
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      let last = 0;
      const check = () => {
        if (!navigator.onLine || reg.installing || Date.now() - last < MIN_GAP_MS) return;
        last = Date.now();
        void reg.update().catch(() => { /* offline or the site is down: try later */ });
      };
      check();
      window.setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
      window.addEventListener('pageshow', check);
      window.addEventListener('focus', check);
      window.addEventListener('online', check);
    },
  });
}

```

## app/src/ui/update/updateState.ts

```ts
/**
 * Whether a new version of the app is downloaded and waiting. The service-worker side
 * (registerUpdates.ts) reports it here; the banner reads it. Kept free of the PWA virtual module
 * so unit tests and the dev server can drive it.
 */
type Listener = () => void;

let apply: (() => Promise<void>) | null = null;
let ready = false;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((l) => l());

/** A new version is waiting; `activate` switches to it and reloads the page. */
export function setUpdateReady(activate: () => Promise<void>): void {
  apply = activate;
  ready = true;
  notify();
}

export const updateReady = (): boolean => ready;

export function subscribeUpdate(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** "Later": hide until the next new version. The waiting one still starts on the next full open. */
export function postponeUpdate(): void {
  ready = false;
  notify();
}

export async function applyUpdate(): Promise<void> {
  ready = false;
  notify();
  if (apply) await apply();
  else window.location.reload();
}

/** How often an open app asks the site for a new version (also on every return to the screen). */
export const UPDATE_CHECK_MS = 60 * 60 * 1000;

```

## app/src/ui/useLive.ts

```ts
import { useEffect, useState, type DependencyList } from 'react';
import { changeBus } from '../data/repo';

/** Runs an async read now and again after every repo change ('hesba:changed'). `undefined` while loading. */
export function useLive<T>(read: () => Promise<T>, deps: DependencyList): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const run = () => { void read().then((v) => { if (alive) setValue(v); }); };
    run();
    changeBus.addEventListener('hesba:changed', run);
    return () => {
      alive = false;
      changeBus.removeEventListener('hesba:changed', run);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- deps are forwarded from the caller
  }, deps);
  return value;
}

```

## app/src/ui/useSubscribable.ts

```ts
import { useSyncExternalStore } from 'react';
import type { Subscribable } from '../data/sync';

export function useSubscribable<T>(s: Subscribable<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}

```

## app/src/vite-env.d.ts

```ts
/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** OAuth client ID for Google Drive sync (not a secret). Empty/unset disables Google sync. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Dropbox "App key" (not a secret). Empty/unset hides Dropbox. */
  readonly VITE_DROPBOX_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** "1.0": major.minor of package.json (vite.config.ts). */
declare const __APP_VERSION__: string;
/** When this version was built (ms since epoch). */
declare const __BUILD_TIME__: number;

```

## app/tests/core/balances.test.ts

```ts
import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { computeBalances } from '../../src/core/balances';
import type { Expense, Member, Settlement } from '../../src/core/types';

const base = { updatedAt: 0, rev: 1, deleted: false };
const member = (id: string, name: string, joinOrder: number, extra: Partial<Member> = {}): Member => ({
  ...base, id, groupId: 'g', name, joinOrder, joinedAt: 0, ...extra,
});
const expense = (seq: number, payerId: string, amountMinor: number, participantIds: string[], extra: Partial<Expense> = {}): Expense => ({
  ...base, id: `e${seq}`, groupId: 'g', seq, payerId, amountMinor, description: '', category: 'other', occurredAt: 0,
  forAll: false, participantIds, ...extra,
});
const settlement = (id: string, fromId: string, toId: string, amountMinor: number, extra: Partial<Settlement> = {}): Settlement => ({
  ...base, id, groupId: 'g', fromId, toId, amountMinor, occurredAt: 0, ...extra,
});

// Sample trip from the mockup. Join order: حسن, أحمد, علي, محمد.
const members = [member('hasan', 'حسن', 0), member('ahmad', 'أحمد', 1), member('ali', 'علي', 2), member('mohammad', 'محمد', 3)];
const all = ['hasan', 'ahmad', 'ali', 'mohammad'];
const trip = (): Expense[] => [
  expense(0, 'hasan', 120000, all, { forAll: true }),
  expense(1, 'ahmad', 48500, all, { forAll: true }),
  expense(2, 'ali', 15000, ['hasan', 'ahmad', 'ali']),
  expense(3, 'mohammad', 22000, all, { forAll: true }),
];
const netOf = (bs: ReturnType<typeof computeBalances>) => Object.fromEntries(bs.map((b) => [b.memberId, b.net]));

describe('computeBalances', () => {
  test('sample trip from mockup', () => {
    const bs = computeBalances(members, trip(), []);
    expect(bs.map((b) => b.memberId)).toEqual(all);
    expect(bs.map((b) => b.share)).toEqual([52625, 52625, 52625, 47625]);
    expect(bs.map((b) => b.paid)).toEqual([120000, 48500, 15000, 22000]);
    expect(bs.map((b) => b.net)).toEqual([67375, -4125, -37625, -25625]);
    expect(bs.reduce((s, b) => s + b.net, 0)).toBe(0);
  });

  test('net sums to zero (property, random groups/expenses/settlements)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 6 }).chain((n) =>
          fc.record({
            n: fc.constant(n),
            expenses: fc.array(
              fc.record({
                payer: fc.integer({ min: 0, max: n - 1 }),
                amount: fc.integer({ min: 1, max: 10_000_000 }),
                parts: fc.subarray(Array.from({ length: n }, (_, i) => i), { minLength: 1 }),
                deleted: fc.boolean(),
              }),
              { maxLength: 15 },
            ),
            settlements: fc.array(
              fc.record({
                from: fc.integer({ min: 0, max: n - 1 }),
                to: fc.integer({ min: 0, max: n - 1 }),
                amount: fc.integer({ min: 1, max: 10_000_000 }),
                deleted: fc.boolean(),
              }),
              { maxLength: 10 },
            ),
          }),
        ),
        ({ n, expenses, settlements }) => {
          const ms = Array.from({ length: n }, (_, i) => member(`m${i}`, `M${i}`, i));
          const es = expenses.map((e, i) => expense(i, `m${e.payer}`, e.amount, e.parts.map((p) => `m${p}`), { deleted: e.deleted }));
          const ss = settlements.map((s, i) => settlement(`s${i}`, `m${s.from}`, `m${s.to}`, s.amount, { deleted: s.deleted }));
          const bs = computeBalances(ms, es, ss);
          expect(bs).toHaveLength(n);
          expect(bs.reduce((sum, b) => sum + b.net, 0)).toBe(0);
        },
      ),
    );
  });

  test('deleted expenses ignored', () => {
    const es = trip();
    es.push(expense(4, 'hasan', 99999, all, { deleted: true }));
    expect(computeBalances(members, es, []).map((b) => b.net)).toEqual([67375, -4125, -37625, -25625]);
    const ss = [settlement('s1', 'ali', 'hasan', 37625, { deleted: true })];
    expect(computeBalances(members, trip(), ss).map((b) => b.net)).toEqual([67375, -4125, -37625, -25625]);
  });

  test('settlement moves net toward zero', () => {
    const bs = computeBalances(members, trip(), [settlement('s1', 'ali', 'hasan', 37625)]);
    expect(netOf(bs)).toEqual({ hasan: 29750, ahmad: -4125, ali: 0, mohammad: -25625 });
    expect(bs.find((b) => b.memberId === 'ali')).toMatchObject({ sent: 37625, received: 0 });
    expect(bs.find((b) => b.memberId === 'hasan')).toMatchObject({ sent: 0, received: 37625 });
  });

  test('editing old expense after settlement keeps settlement effect', async () => {
    const { suggestTransfers } = await import('../../src/core/settle');
    const ss = [settlement('s1', 'ali', 'hasan', 37625)];
    const before = computeBalances(members, trip(), ss);

    const edited = trip();
    edited[1] = { ...edited[1], amountMinor: 60500, rev: 2 }; // ahmad's old expense 48500 -> 60500
    const after = computeBalances(members, edited, ss);

    // settlement still counts
    expect(after.find((b) => b.memberId === 'ali')).toMatchObject({ sent: 37625, received: 0 });
    expect(after.find((b) => b.memberId === 'hasan')).toMatchObject({ received: 37625 });
    expect(after.reduce((s, b) => s + b.net, 0)).toBe(0);
    // each share rose by 3000, ahmad paid 12000 more
    expect(after.map((b) => b.net)).toEqual(before.map((b, i) => b.net + (i === 1 ? 9000 : -3000)));

    // fully settle the original trip, then edit: suggestions cover only the difference
    const settled = suggestTransfers(computeBalances(members, trip(), []), all).map((t, i) =>
      settlement(`x${i}`, t.fromId, t.toId, t.amountMinor));
    expect(computeBalances(members, trip(), settled).every((b) => b.net === 0)).toBe(true);
    const diff = suggestTransfers(computeBalances(members, edited, settled), all);
    expect(diff).toEqual([
      { fromId: 'hasan', toId: 'ahmad', amountMinor: 3000 },
      { fromId: 'ali', toId: 'ahmad', amountMinor: 3000 },
      { fromId: 'mohammad', toId: 'ahmad', amountMinor: 3000 },
    ]);
  });

  test('member who left keeps balance but is not in new default participants', () => {
    const ms = [...members.slice(0, 3), member('mohammad', 'محمد', 3, { leftAt: 5 })];
    const es = [...trip(), expense(4, 'hasan', 9000, ['hasan', 'ahmad', 'ali'])];
    const bs = computeBalances(ms, es, []);
    expect(bs.map((b) => b.memberId)).toEqual(all);
    expect(bs[3].net).toBe(-25625);
  });

  test('deleted members are not returned; single member has zero net', () => {
    const ms = [...members.slice(0, 1), member('gone', 'x', 1, { deleted: true })];
    const bs = computeBalances(ms, [expense(0, 'hasan', 500, ['hasan'])], []);
    expect(bs).toEqual([{ memberId: 'hasan', paid: 500, share: 500, sent: 0, received: 0, net: 0 }]);
  });

  test('deleted member with activity is returned so nets still sum to zero', () => {
    const ms = [member('hasan', 'حسن', 0), member('gone', 'x', 1, { deleted: true })];
    const bs = computeBalances(ms, [expense(0, 'hasan', 1000, ['hasan', 'gone'])], []);
    expect(bs.map((b) => b.memberId)).toEqual(['hasan', 'gone']);
    expect(bs[1]).toEqual({ memberId: 'gone', paid: 0, share: 500, sent: 0, received: 0, net: -500 });
    expect(bs.reduce((s, b) => s + b.net, 0)).toBe(0);
  });
});

```

## app/tests/core/membership.test.ts

```ts
import { describe, it, expect } from 'vitest';
import { activeMembers, defaultParticipants, joinFromStartImpact, canHardDelete } from '../../src/core/membership';
import type { Member, Expense, Settlement } from '../../src/core/types';

const m = (id: string, joinOrder: number, joinedAt: number, leftAt?: number, deleted = false): Member => ({
  id, groupId: 'g', name: id, joinOrder, joinedAt, leftAt, updatedAt: 0, rev: 1, deleted,
});
const e = (id: string, o: Partial<Expense> = {}): Expense => ({
  id, groupId: 'g', seq: 1, payerId: 'a', amountMinor: 1000, description: '', category: 'other',
  occurredAt: 0, forAll: true, participantIds: ['a', 'b'], updatedAt: 5, rev: 2, deleted: false, ...o,
});
const s = (o: Partial<Settlement> = {}): Settlement => ({
  id: 's1', groupId: 'g', fromId: 'a', toId: 'b', amountMinor: 1, occurredAt: 0, updatedAt: 0, rev: 1, deleted: false, ...o,
});

describe('activeMembers / defaultParticipants', () => {
  const members = [m('c', 3, 0), m('a', 1, 0), m('b', 2, 0, 100), m('d', 4, 0, undefined, true), m('f', 5, 200)];
  it('member who left is excluded after leftAt but included before', () => {
    expect(defaultParticipants(members, 99)).toEqual(['a', 'b', 'c']);
    expect(defaultParticipants(members, 100)).toEqual(['a', 'c']);
    expect(defaultParticipants(members, 500)).toEqual(['a', 'c', 'f']);
  });
  it('sorted by joinOrder, excludes deleted and not-yet-joined', () => {
    expect(activeMembers(members, 50).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('joinFromStartImpact', () => {
  const list = [e('1'), e('2', { forAll: false }), e('3', { deleted: true }), e('4', { participantIds: ['a', 'n'] })];
  it('only touches forAll, non-deleted, not-yet-containing expenses', () => {
    const r = joinFromStartImpact(list, 'n', 1234);
    expect(r.affected.map((x) => x.id)).toEqual(['1']);
    expect(r.updated).toHaveLength(1);
    expect(r.updated[0]).toMatchObject({ id: '1', participantIds: ['a', 'b', 'n'], rev: 3, updatedAt: 1234 });
  });
  it('does not mutate inputs and defaults now to Date.now()', () => {
    const before = JSON.stringify(list);
    const t = Date.now();
    const r = joinFromStartImpact(list, 'n');
    expect(JSON.stringify(list)).toBe(before);
    expect(r.updated[0].updatedAt).toBeGreaterThanOrEqual(t);
    expect(r.affected[0]).toBe(list[0]);
  });
});

describe('canHardDelete', () => {
  it('true when unreferenced', () => {
    expect(canHardDelete('z', [e('1')], [s()])).toBe(true);
  });
  it('false for payer, participant, settlement party', () => {
    expect(canHardDelete('a', [e('1')], [])).toBe(false);
    expect(canHardDelete('b', [e('1', { payerId: 'x', participantIds: ['b'] })], [])).toBe(false);
    expect(canHardDelete('b', [], [s()])).toBe(false);
    expect(canHardDelete('a', [], [s()])).toBe(false);
  });
  it('soft-deleted records still count (restorable)', () => {
    expect(canHardDelete('a', [e('1', { deleted: true })], [])).toBe(false);
    expect(canHardDelete('b', [], [s({ deleted: true })])).toBe(false);
  });
});

```

## app/tests/core/merge.test.ts

```ts
import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { mergeSnapshots, type Snapshot } from '../../src/core/merge';
import type { Group, Member, Expense, Settlement } from '../../src/core/types';

const base = { updatedAt: 1, rev: 1, deleted: false };
const grp = (id: string, o: Partial<Group> = {}): Group => ({ id, name: id, icon: 'x', color: 'c', currency: 'KWD', createdAt: 0, ...base, ...o });
const mem = (id: string, o: Partial<Member> = {}): Member => ({ id, groupId: 'g', name: id, joinOrder: 1, joinedAt: 0, ...base, ...o });
const exp = (id: string, o: Partial<Expense> = {}): Expense => ({
  id, groupId: 'g', seq: 1, payerId: 'a', amountMinor: 100, description: '', category: 'other',
  occurredAt: 0, forAll: true, participantIds: ['a'], ...base, ...o,
});
const set = (id: string, o: Partial<Settlement> = {}): Settlement => ({ id, groupId: 'g', fromId: 'a', toId: 'b', amountMinor: 1, occurredAt: 0, ...base, ...o });
const snap = (o: Partial<Snapshot> = {}): Snapshot => ({ schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 0, ...o });

describe('mergeSnapshots rules', () => {
  it('newer updatedAt wins', () => {
    const r = mergeSnapshots(snap({ expenses: [exp('e', { updatedAt: 5, amountMinor: 1 })] }), snap({ expenses: [exp('e', { updatedAt: 9, amountMinor: 2 })] }));
    expect(r.expenses[0].amountMinor).toBe(2);
  });
  it('higher rev wins on equal updatedAt', () => {
    const r = mergeSnapshots(snap({ expenses: [exp('e', { rev: 3, amountMinor: 1 })] }), snap({ expenses: [exp('e', { rev: 2, amountMinor: 2 })] }));
    expect(r.expenses[0].amountMinor).toBe(1);
  });
  it('equal updatedAt/rev: tie-break independent of key order', () => {
    const x = exp('e', { amountMinor: 1 });
    // same fields, reversed key insertion order
    const y = Object.fromEntries(Object.entries({ ...x, amountMinor: 2 }).reverse()) as unknown as Expense;
    const r1 = mergeSnapshots(snap({ expenses: [x] }), snap({ expenses: [y] }));
    const r2 = mergeSnapshots(snap({ expenses: [y] }), snap({ expenses: [x] }));
    expect(r1).toEqual(r2);
    expect(r1.expenses[0].amountMinor).toBe(2);
  });
  it('record deleted later on one side stays deleted (review point 3)', () => {
    const a = snap({ expenses: [exp('e', { updatedAt: 5 })] });
    const b = snap({ expenses: [exp('e', { updatedAt: 9, rev: 2, deleted: true })] });
    expect(mergeSnapshots(a, b).expenses[0].deleted).toBe(true);
    expect(mergeSnapshots(b, a).expenses[0].deleted).toBe(true);
  });
  it('newer edit on the other device is not lost', () => {
    const a = snap({ expenses: [exp('e', { updatedAt: 5, amountMinor: 1 })] });
    const b = snap({ expenses: [exp('e', { updatedAt: 9, rev: 2, amountMinor: 7 })] });
    expect(mergeSnapshots(a, b).expenses[0].amountMinor).toBe(7);
  });
  it('new records from both sides are unioned, all collections', () => {
    const a = snap({ groups: [grp('g1')], members: [mem('m1')], expenses: [exp('e1')], settlements: [set('s1')], exportedAt: 3 });
    const b = snap({ groups: [grp('g2')], members: [mem('m2')], expenses: [exp('e2')], settlements: [set('s2')], exportedAt: 8 });
    const r = mergeSnapshots(a, b);
    expect(r.groups.map(x => x.id)).toEqual(['g1', 'g2']);
    expect(r.members.map(x => x.id)).toEqual(['m1', 'm2']);
    expect(r.expenses.map(x => x.id)).toEqual(['e1', 'e2']);
    expect(r.settlements.map(x => x.id)).toEqual(['s1', 's2']);
    expect(r.exportedAt).toBe(8);
    expect(r.schema).toBe(1);
  });
  it('rejects unknown schema on either side', () => {
    const bad = { ...snap(), schema: 2 } as unknown as Snapshot;
    expect(() => mergeSnapshots(bad, snap())).toThrow(Error);
    expect(() => mergeSnapshots(snap(), bad)).toThrow(Error);
  });
  it('rejects non-array collections', () => {
    const bad = { ...snap(), expenses: {} } as unknown as Snapshot;
    expect(() => mergeSnapshots(bad, snap())).toThrow(Error);
    expect(() => mergeSnapshots(snap(), bad)).toThrow(Error);
  });
  it('does not mutate inputs', () => {
    const a = snap({ expenses: [exp('b'), exp('a')] });
    const b = snap({ expenses: [exp('a', { updatedAt: 9 })] });
    const ca = JSON.stringify(a), cb = JSON.stringify(b);
    mergeSnapshots(a, b);
    expect(JSON.stringify(a)).toBe(ca);
    expect(JSON.stringify(b)).toBe(cb);
  });
});

const ids = fc.constantFrom('a', 'b', 'c', 'd');
const baseArb = fc.record({ updatedAt: fc.integer({ min: 0, max: 3 }), rev: fc.integer({ min: 0, max: 3 }), deleted: fc.boolean() });
const groupArb = fc.tuple(ids, baseArb, fc.constantFrom('n1', 'n2')).map(([id, b, name]) => grp(id, { ...b, name }));
const memberArb = fc.tuple(ids, baseArb, fc.constantFrom('n1', 'n2')).map(([id, b, name]) => mem(id, { ...b, name }));
const expenseArb = fc.tuple(ids, baseArb, fc.integer({ min: 1, max: 3 })).map(([id, b, amountMinor]) => exp(id, { ...b, amountMinor }));
const settlementArb = fc.tuple(ids, baseArb, fc.integer({ min: 1, max: 3 })).map(([id, b, amountMinor]) => set(id, { ...b, amountMinor }));
const snapArb: fc.Arbitrary<Snapshot> = fc.record({
  schema: fc.constant(1 as const),
  groups: fc.array(groupArb, { maxLength: 5 }),
  members: fc.array(memberArb, { maxLength: 5 }),
  expenses: fc.array(expenseArb, { maxLength: 5 }),
  settlements: fc.array(settlementArb, { maxLength: 5 }),
  exportedAt: fc.integer({ min: 0, max: 5 }),
});

describe('mergeSnapshots properties', () => {
  it('commutative', () => fc.assert(fc.property(snapArb, snapArb, (a, b) => {
    expect(mergeSnapshots(a, b)).toEqual(mergeSnapshots(b, a));
  })));
  it('idempotent: merge(a,a) = normalize(a), and merge(m,m) = m', () => fc.assert(fc.property(snapArb, a => {
    const n = mergeSnapshots(a, snap({ exportedAt: a.exportedAt }));
    expect(mergeSnapshots(a, a)).toEqual(n);
    expect(mergeSnapshots(n, n)).toEqual(n);
  })));
  it('associative', () => fc.assert(fc.property(snapArb, snapArb, snapArb, (a, b, c) => {
    expect(mergeSnapshots(mergeSnapshots(a, b), c)).toEqual(mergeSnapshots(a, mergeSnapshots(b, c)));
  })));
  it('output sorted by id with unique ids', () => fc.assert(fc.property(snapArb, snapArb, (a, b) => {
    const r = mergeSnapshots(a, b);
    for (const col of [r.groups, r.members, r.expenses, r.settlements]) {
      const k = col.map(x => x.id);
      expect(k).toEqual([...new Set(k)].sort());
    }
  })));
});

```

## app/tests/core/money.test.ts

```ts
import { describe, expect, test } from 'vitest';
import { currencyDecimals, formatAmount, parseAmount } from '../../src/core/money';

describe('money', () => {
  test('KWD has 3 decimals', () => expect(currencyDecimals('KWD')).toBe(3));
  test('USD has 2, JPY 0', () => { expect(currencyDecimals('USD')).toBe(2); expect(currencyDecimals('JPY')).toBe(0); });
  test('parses latin', () => expect(parseAmount('12.5', 'KWD')).toBe(12500));
  test('parses arabic digits and separator', () => expect(parseAmount('١٢٫٥٠٠', 'KWD')).toBe(12500));
  test('parses comma decimal', () => expect(parseAmount('3,25', 'USD')).toBe(325));
  test('rejects too many decimals', () => expect(parseAmount('1.2345', 'KWD')).toBeNull());
  test('rejects zero/negative/garbage', () => { ['0', '-5', 'abc', '', ' '].forEach(s => expect(parseAmount(s, 'KWD')).toBeNull()); });
  test('formats', () => expect(formatAmount(12500, 'KWD', 'en')).toBe('12.500 KWD'));

  test('parses Persian digits with whitespace', () => expect(parseAmount('  ۱۲٫۵۰۰ \n', 'KWD')).toBe(12500));
  test('parses integer and JPY', () => { expect(parseAmount('5', 'KWD')).toBe(5000); expect(parseAmount('500', 'JPY')).toBe(500); });
  test('rejects decimals for JPY', () => expect(parseAmount('1.5', 'JPY')).toBeNull());
  test('rejects multiple separators and signs', () => {
    ['1.2.3', '1,2,3', '1.2,3', '+5', '--5', '1e3', '.', '5.', '1 2'].forEach(s => expect(parseAmount(s, 'KWD')).toBeNull());
  });
  test('accepts leading-dot decimals', () => expect(parseAmount('.5', 'KWD')).toBe(500));
  test('rejects zero with decimals', () => expect(parseAmount('0.000', 'KWD')).toBeNull());
  test('rejects overflow', () => {
    expect(parseAmount('99999999999999999999', 'USD')).toBeNull();
    expect(parseAmount('90071992547409.92', 'USD')).toBeNull();
    expect(parseAmount('90071992547409.90', 'USD')).toBe(9007199254740990);
  });

  test('formats en with grouping', () => expect(formatAmount(1234500, 'KWD', 'en')).toBe('1,234.500 KWD'));
  test('formats en other currency', () => { expect(formatAmount(325, 'USD', 'en')).toBe('3.25 USD'); expect(formatAmount(500, 'JPY', 'en')).toBe('500 JPY'); });
  test('formats ar with suffix', () => {
    const s = formatAmount(12500, 'KWD', 'ar');
    expect(s.endsWith(' د.ك')).toBe(true);
    expect(s).toMatch(/^[\d٠-٩][\d٠-٩,.٫٬]*[\d٠-٩] د\.ك$/);
    expect(formatAmount(325, 'USD', 'ar').endsWith(' USD')).toBe(true);
  });
  test('arabic uses Western digits', () => expect(formatAmount(1234500, 'KWD', 'ar')).toBe('1,234.500 د.ك'));
  test('formats negative', () => expect(formatAmount(-12500, 'KWD', 'en')).toBe('-12.500 KWD'));
});

```

## app/tests/core/pin.test.ts

```ts
import { describe, expect, it } from 'vitest';
import { hashPin, isValidPin, normalizePin, verifyPin } from '../../src/core/pin';

describe('pin', () => {
  it('verifies the right PIN and rejects a wrong one', async () => {
    const stored = await hashPin('1234');
    expect(await verifyPin('1234', stored)).toBe(true);
    expect(await verifyPin('1235', stored)).toBe(false);
    expect(await verifyPin('', stored)).toBe(false);
  });

  it('never stores the PIN itself', async () => {
    const { hash, salt } = await hashPin('482913');
    expect(hash).not.toContain('482913');
    expect(salt).not.toContain('482913');
    expect(hash).not.toBe('482913');
    // 256-bit output and 16-byte salt, base64.
    expect(atob(hash)).toHaveLength(32);
    expect(atob(salt)).toHaveLength(16);
  });

  it('uses a fresh random salt each time, and a given salt is reproducible', async () => {
    const a = await hashPin('1234');
    const b = await hashPin('1234');
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
    const salt = new Uint8Array(16).fill(7);
    const c = await hashPin('1234', salt);
    const d = await hashPin('1234', salt);
    expect(c).toEqual(d);
  });

  it('accepts Arabic-Indic digits as the same PIN', async () => {
    const stored = await hashPin('1234');
    expect(await verifyPin('١٢٣٤', stored)).toBe(true);
    expect(normalizePin(' ١٢٣٤٥٦ ')).toBe('123456');
  });

  it('rejects PINs that are not 4 to 6 digits', async () => {
    for (const bad of ['', '1', '123', '1234567', '12a4', '12 34', '12.4']) {
      expect(isValidPin(bad)).toBe(false);
      await expect(hashPin(bad)).rejects.toThrow();
    }
    for (const ok of ['1234', '12345', '123456', '٠٠٠٠']) expect(isValidPin(ok)).toBe(true);
    const stored = await hashPin('1234');
    expect(await verifyPin('123', stored)).toBe(false);
  });

  it('returns false for malformed stored data instead of throwing', async () => {
    expect(await verifyPin('1234', { hash: '%%%', salt: '%%%' })).toBe(false);
  });
});

```

## app/tests/core/settle.test.ts

```ts
import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import type { MemberBalance } from '../../src/core/balances';
import { suggestTransfers } from '../../src/core/settle';

const bal = (memberId: string, net: number): MemberBalance => ({ memberId, paid: 0, share: 0, sent: 0, received: 0, net });

describe('suggestTransfers', () => {
  test('sample trip: largest creditor vs largest debtor', () => {
    const order = ['hasan', 'ahmad', 'ali', 'mohammad'];
    const bs = [bal('hasan', 67375), bal('ahmad', -4125), bal('ali', -37625), bal('mohammad', -25625)];
    expect(suggestTransfers(bs, order)).toEqual([
      { fromId: 'ali', toId: 'hasan', amountMinor: 37625 },
      { fromId: 'mohammad', toId: 'hasan', amountMinor: 25625 },
      { fromId: 'ahmad', toId: 'hasan', amountMinor: 4125 },
    ]);
  });

  test('suggestTransfers clears all balances with ≤ n-1 transfers (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -100000, max: 100000 }), { minLength: 1, maxLength: 10 }), (raw) => {
        const nets = [...raw];
        nets[0] -= nets.reduce((s, x) => s + x, 0); // force the sum to 0
        const order = nets.map((_, i) => `m${i}`);
        const ts = suggestTransfers(nets.map((n, i) => bal(order[i], n)), order);
        const left = new Map(order.map((id, i) => [id, nets[i]]));
        for (const t of ts) {
          expect(t.amountMinor).toBeGreaterThan(0);
          expect(t.fromId).not.toBe(t.toId);
          left.set(t.fromId, left.get(t.fromId)! + t.amountMinor);
          left.set(t.toId, left.get(t.toId)! - t.amountMinor);
        }
        expect([...left.values()].every((v) => v === 0)).toBe(true);
        const nonZero = nets.filter((n) => n !== 0).length;
        expect(ts.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      }),
    );
  });

  test('suggestTransfers deterministic on ties (joinOrder)', () => {
    const order = ['a', 'b', 'c', 'd'];
    const bs = [bal('d', -100), bal('b', 100), bal('c', -100), bal('a', 100)]; // shuffled input
    const expected = [
      { fromId: 'c', toId: 'a', amountMinor: 100 },
      { fromId: 'd', toId: 'b', amountMinor: 100 },
    ];
    expect(suggestTransfers(bs, order)).toEqual(expected);
    expect(suggestTransfers([...bs].reverse(), order)).toEqual(expected);
  });

  test('no transfers when all zero', () => {
    expect(suggestTransfers([bal('a', 0), bal('b', 0)], ['a', 'b'])).toEqual([]);
  });

  test('single member group has no transfers', () => {
    expect(suggestTransfers([bal('a', 0)], ['a'])).toEqual([]);
  });
});

```

## app/tests/core/split.test.ts

```ts
import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { splitExpense } from '../../src/core/split';

const ids = ['a', 'b', 'c'];
const split = (amountMinor: number, seq: number, participantIds: string[], order = ids) =>
  Object.fromEntries(splitExpense({ amountMinor, seq, participantIds }, order));

describe('splitExpense', () => {
  test('even split', () => {
    const r = splitExpense({ amountMinor: 120000, seq: 0, participantIds: ['a', 'b', 'c', 'd'] }, ['a', 'b', 'c', 'd']);
    expect([...r.values()]).toEqual([30000, 30000, 30000, 30000]);
  });

  test('remainder rotates by seq', () => {
    expect(split(100, 0, ids)).toEqual({ a: 34, b: 33, c: 33 });
    expect(split(100, 1, ids)).toEqual({ a: 33, b: 34, c: 33 });
    expect(split(100, 2, ids)).toEqual({ a: 33, b: 33, c: 34 });
    expect(split(100, 3, ids)).toEqual({ a: 34, b: 33, c: 33 });
  });

  test('remainder 2 of 3 with seq=2 → c and a get +1', () => {
    expect(split(101, 2, ids)).toEqual({ a: 34, b: 33, c: 34 });
  });

  test('order follows memberOrder, not participantIds order', () => {
    const r = splitExpense({ amountMinor: 100, seq: 0, participantIds: ['c', 'a', 'b'] }, ids);
    expect([...r.keys()]).toEqual(['a', 'b', 'c']);
    expect(Object.fromEntries(r)).toEqual({ a: 34, b: 33, c: 33 });
  });

  test('subset of members keeps memberOrder and ignores non-participants', () => {
    const r = splitExpense({ amountMinor: 11, seq: 0, participantIds: ['c', 'a'] }, ids);
    expect([...r.keys()]).toEqual(['a', 'c']);
    expect(Object.fromEntries(r)).toEqual({ a: 6, c: 5 });
  });

  test('property: shares sum to amount and differ by at most 1', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 10_000_000 }), fc.integer({ min: 1, max: 30 }), fc.nat(), (A, n, seq) => {
      const mids = Array.from({ length: n }, (_, i) => 'm' + i);
      const s = [...splitExpense({ amountMinor: A, seq, participantIds: mids }, mids).values()];
      return s.reduce((x, y) => x + y, 0) === A && Math.max(...s) - Math.min(...s) <= 1;
    }));
  });

  test('throws on empty participants', () => {
    expect(() => splitExpense({ amountMinor: 100, seq: 0, participantIds: [] }, ids)).toThrow();
  });

  test('throws on participant not in memberOrder', () => {
    expect(() => splitExpense({ amountMinor: 100, seq: 0, participantIds: ['a', 'z'] }, ids)).toThrow();
  });

  test('throws on duplicate participantIds', () => {
    expect(() => splitExpense({ amountMinor: 100, seq: 0, participantIds: ['a', 'a'] }, ids)).toThrow();
  });

  test('throws on non-positive or non-safe-integer amount', () => {
    for (const amountMinor of [0, -5, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => splitExpense({ amountMinor, seq: 0, participantIds: ['a'] }, ids)).toThrow();
    }
  });
});

```

## app/tests/core/whatsapp.test.ts

```ts
import { describe, expect, test } from 'vitest';
import type { MemberBalance } from '../../src/core/balances';
import { formatAmount } from '../../src/core/money';
import type { Transfer } from '../../src/core/settle';
import { groupSummaryMessage, memberMessage, waLink } from '../../src/core/whatsapp';

const names = new Map([['h', 'حسن'], ['a', 'أحمد'], ['l', 'علي'], ['m', 'محمد']]);
const bal = (memberId: string, paid: number, share: number, net: number): MemberBalance => ({ memberId, paid, share, sent: 0, received: 0, net });
const balances = [bal('h', 205000, 137625, 67375), bal('a', 48500, 52625, -4125), bal('l', 15000, 52625, -37625), bal('m', 22000, 47625, -25625)];
const transfers: Transfer[] = [
  { fromId: 'l', toId: 'h', amountMinor: 37625 },
  { fromId: 'm', toId: 'h', amountMinor: 25625 },
  { fromId: 'a', toId: 'h', amountMinor: 4125 },
];
const f = (n: number, lang: 'ar' | 'en') => formatAmount(n, 'KWD', lang);

describe('waLink', () => {
  test('digits only, text is URL-encoded', () => {
    const link = waLink('+96555551234', 'مرحبا');
    expect(link.startsWith('https://wa.me/96555551234?text=')).toBe(true);
    expect(link).toBe(`https://wa.me/96555551234?text=${encodeURIComponent('مرحبا')}`);
  });
  test('missing or blank phone gives a number-less link', () => {
    expect(waLink(undefined, 'hi there')).toBe('https://wa.me/?text=hi%20there');
    expect(waLink('  ', 'x')).toBe('https://wa.me/?text=x');
  });
});

describe('memberMessage', () => {
  test('Arabic: debtor sees paid, share, what they owe and to whom', () => {
    const msg = memberMessage('رحلة الشاليه', balances[2], transfers, names, 'KWD', 'ar');
    expect(msg).toContain('رحلة الشاليه');
    expect(msg).toContain(f(15000, 'ar'));
    expect(msg).toContain(f(52625, 'ar'));
    expect(msg).toContain('عليك');
    expect(msg).toContain(f(37625, 'ar'));
    expect(msg).toContain('حسن');
    expect(msg).not.toContain(f(25625, 'ar'));
  });
  test('Arabic: creditor sees what is owed to them and from whom', () => {
    const msg = memberMessage('رحلة الشاليه', balances[0], transfers, names, 'KWD', 'ar');
    expect(msg).toContain('لك');
    expect(msg).toContain(f(67375, 'ar'));
    for (const n of ['علي', 'محمد', 'أحمد']) expect(msg).toContain(n);
    expect(msg).toContain(f(4125, 'ar'));
  });
  test('English wording', () => {
    const msg = memberMessage('Chalet', balances[1], transfers, names, 'KWD', 'en');
    expect(msg).toContain('Chalet');
    expect(msg).toContain('You owe');
    expect(msg).toContain(f(4125, 'en'));
    expect(msg).toContain('حسن');
  });
  test('settled member', () => {
    const msg = memberMessage('G', bal('h', 10, 10, 0), [], names, 'KWD', 'ar');
    expect(msg).toContain('متسوٍّ');
    expect(msg).not.toContain('عليك');
    expect(memberMessage('G', bal('h', 10, 10, 0), [], names, 'KWD', 'en')).toContain('settled');
  });
});

describe('groupSummaryMessage', () => {
  test('total, every member net, every transfer', () => {
    const msg = groupSummaryMessage('رحلة الشاليه', balances, transfers, names, 'KWD', 'ar');
    expect(msg).toContain('رحلة الشاليه');
    expect(msg).toContain(f(290500, 'ar'));
    for (const n of ['حسن', 'أحمد', 'علي', 'محمد']) expect(msg).toContain(n);
    for (const t of transfers) expect(msg).toContain(f(t.amountMinor, 'ar'));
    expect(msg).toContain(f(67375, 'ar'));
  });
  test('all settled', () => {
    const msg = groupSummaryMessage('G', [bal('h', 0, 0, 0)], [], names, 'KWD', 'en');
    expect(msg).toContain('settled');
  });
});

```

## app/tests/data/cloud.test.ts

```ts
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDropboxFiles, createDropboxStore, dropboxArg } from '../../src/data/cloud/dropbox';
import { createRedirectAuth, finishRedirect, pkceChallenge, redirectUri } from '../../src/data/cloud/redirectAuth';
import type { Snapshot } from '../../src/core/merge';

const SNAP: Snapshot = { schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 5 };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const auth = () => createRedirectAuth({
  id: 'dropbox',
  clientId: () => 'app-key',
  authorizeUrl: 'https://auth.example/authorize',
  tokenUrl: 'https://auth.example/token',
  scope: 'a b',
  authorizeParams: { token_access_type: 'offline' },
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('PKCE redirect sign-in', () => {
  it('computes the RFC 7636 S256 challenge', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('signIn sends the user to the authorize URL with PKCE and a remembered state', async () => {
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, origin: 'https://site.test', assign } as Location);
    void auth().signIn('connect');
    await vi.waitFor(() => expect(assign).toHaveBeenCalled());
    const url = new URL(assign.mock.calls[0][0] as string);
    const pending = JSON.parse(localStorage.getItem('hesba.oauth.pending')!) as { state: string; verifier: string; purpose: string };
    expect(url.origin + url.pathname).toBe('https://auth.example/authorize');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'app-key', response_type: 'code', scope: 'a b', state: pending.state,
      code_challenge_method: 'S256', token_access_type: 'offline', redirect_uri: new URL(import.meta.env.BASE_URL, 'https://site.test').href,
    });
    expect(url.searchParams.get('code_challenge')).toBe(await pkceChallenge(pending.verifier));
    expect(pending.purpose).toBe('connect');
  });

  it('finishRedirect exchanges the code only when the state matches, and cleans the address bar', async () => {
    const a = auth();
    localStorage.setItem('hesba.oauth.pending', JSON.stringify({ provider: 'dropbox', verifier: 'v', state: 's1', purpose: 'pinReset', at: Date.now() }));
    const replace = vi.spyOn(history, 'replaceState');
    fetchMock.mockResolvedValue(json(200, { access_token: 'AT', expires_in: 14400, refresh_token: 'RT' }));
    const loc = { search: '?code=C&state=s1', pathname: '/hesba/', hash: '' } as Location;

    expect(await finishRedirect([a], loc)).toEqual({ provider: 'dropbox', purpose: 'pinReset', ok: true });
    expect(replace).toHaveBeenCalledWith(null, '', '/hesba/');
    const body = new URLSearchParams(fetchMock.mock.calls[0][1].body as URLSearchParams);
    expect(Object.fromEntries(body)).toMatchObject({ grant_type: 'authorization_code', code: 'C', code_verifier: 'v', client_id: 'app-key', redirect_uri: redirectUri() });
    expect(await a.getToken()).toBe('AT');
    expect(localStorage.getItem('hesba.oauth.pending')).toBeNull();
  });

  it('ignores an answer whose state does not match (no token request)', async () => {
    localStorage.setItem('hesba.oauth.pending', JSON.stringify({ provider: 'dropbox', verifier: 'v', state: 'mine', purpose: 'connect', at: Date.now() }));
    const loc = { search: '?code=C&state=forged', pathname: '/hesba/', hash: '' } as Location;
    expect(await finishRedirect([auth()], loc)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a denied consent as a failed outcome', async () => {
    localStorage.setItem('hesba.oauth.pending', JSON.stringify({ provider: 'dropbox', verifier: 'v', state: 's', purpose: 'connect', at: Date.now() }));
    const loc = { search: '?error=access_denied&state=s', pathname: '/hesba/', hash: '' } as Location;
    expect(await finishRedirect([auth()], loc)).toEqual({ provider: 'dropbox', purpose: 'connect', ok: false, error: 'access_denied' });
  });

  it('refreshes an expired access token with the refresh token (once for parallel callers)', async () => {
    localStorage.setItem('hesba.token.dropbox', JSON.stringify({ access: 'old', exp: Date.now() - 1, refresh: 'RT' }));
    fetchMock.mockResolvedValue(json(200, { access_token: 'new', expires_in: 3600 }));
    const a = auth();
    expect(await Promise.all([a.getToken(), a.getToken()])).toEqual(['new', 'new']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem('hesba.token.dropbox')!)).toMatchObject({ access: 'new', refresh: 'RT' });
  });

  it('a rejected refresh token means "sign in again" (401) and forgets the session', async () => {
    localStorage.setItem('hesba.token.dropbox', JSON.stringify({ access: 'old', exp: Date.now() - 1, refresh: 'RT' }));
    fetchMock.mockResolvedValue(json(400, { error: 'invalid_grant' }));
    const a = auth();
    await expect(a.getToken()).rejects.toMatchObject({ status: 401 });
    expect(a.hasSession()).toBe(false);
  });

  it('with no session at all, getToken asks for sign-in without any network call', async () => {
    await expect(auth().getToken()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Dropbox files', () => {
  const files = createDropboxFiles(async () => 'TOK');
  const arg = (call: unknown[]) => JSON.parse((((call[1] as RequestInit).headers) as Record<string, string>)['Dropbox-API-Arg']!) as object;

  it('Dropbox-API-Arg is ASCII: Arabic names are sent as \\u escapes and still parse back', () => {
    const header = dropboxArg({ path: '/سفر - 2026-12-08.json' });
    expect(header).toMatch(/^[\x20-\x7e]+$/);
    expect(JSON.parse(header)).toEqual({ path: '/سفر - 2026-12-08.json' });
  });

  it('lists json files of the app folder across pages', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { entries: [{ '.tag': 'file', id: 'id:1', name: 'سفر - 2026-12-08.json', rev: 'r1' }, { '.tag': 'folder', id: 'id:d', name: 'x.json' }], cursor: 'C', has_more: true }))
      .mockResolvedValueOnce(json(200, { entries: [{ '.tag': 'file', id: 'id:2', name: 'pic.png', rev: 'r2' }], cursor: 'C2', has_more: false }));
    expect(await files.list()).toEqual([{ id: 'id:1', name: 'سفر - 2026-12-08.json', version: 'r1' }]);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.dropboxapi.com/2/files/list_folder');
    expect(JSON.parse((fetchMock.mock.calls[1]![1] as RequestInit).body as string)).toEqual({ cursor: 'C' });
  });

  it('reads by id, and treats path/not_found as gone', async () => {
    fetchMock.mockResolvedValueOnce(json(200, SNAP));
    expect(await files.read({ id: 'id:1', name: 'a.json' })).toEqual(SNAP);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://content.dropboxapi.com/2/files/download');
    expect(arg(fetchMock.mock.calls[0]!)).toEqual({ path: 'id:1' });
    fetchMock.mockResolvedValueOnce(json(409, { error_summary: 'path/not_found/..' }));
    expect(await files.read({ id: 'id:1', name: 'a.json' })).toBeNull();
  });

  it('creates new files without overwriting, updates by id, renames and deletes', async () => {
    const meta = { '.tag': 'file', id: 'id:9', name: 'سفر - 2026-12-08.json', rev: 'r9' };
    fetchMock
      .mockResolvedValueOnce(json(200, meta))
      .mockResolvedValueOnce(json(200, meta))
      .mockResolvedValueOnce(json(200, { metadata: { ...meta, name: 'b.json' } }))
      .mockResolvedValueOnce(json(200, {}));
    expect(await files.create('سفر - 2026-12-08.json', '{}')).toEqual({ id: 'id:9', name: 'سفر - 2026-12-08.json', version: 'r9' });
    expect(arg(fetchMock.mock.calls[0]!)).toEqual({ path: '/سفر - 2026-12-08.json', mode: 'add', autorename: true, mute: true });
    await files.update({ id: 'id:9', name: 'x' }, '{"a":1}');
    expect(arg(fetchMock.mock.calls[1]!)).toEqual({ path: 'id:9', mode: 'overwrite', mute: true });
    expect((fetchMock.mock.calls[1]![1] as RequestInit).body).toBe('{"a":1}');
    expect(await files.rename({ id: 'id:9', name: 'x' }, 'b.json')).toMatchObject({ name: 'b.json' });
    expect(JSON.parse((fetchMock.mock.calls[2]![1] as RequestInit).body as string)).toEqual({ from_path: 'id:9', to_path: '/b.json', autorename: false });
    await files.remove({ id: 'id:9', name: 'b.json' });
    expect(fetchMock.mock.calls[3]![0]).toBe('https://api.dropboxapi.com/2/files/delete_v2');
  });

  it('an old token without files.metadata.read surfaces as 401 (sign in again)', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { error_summary: 'missing_scope/..' }));
    await expect(createDropboxStore(async () => 'TOK').read()).rejects.toMatchObject({ status: 401 });
  });
});

describe('active provider', () => {
  it('a device that used Google before multi-cloud keeps syncing with Google', async () => {
    vi.resetModules();
    const { setSetting } = await import('../../src/data/repo');
    const { db } = await import('../../src/data/db');
    await db.delete(); await db.open();
    await setSetting('googleSignedIn', true);
    const { loadActiveProvider } = await import('../../src/data/cloud');
    expect(await loadActiveProvider()).toBe('google');
  });
});

```

## app/tests/data/googleAuth.test.ts

```ts
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'hesba.gtoken';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const fresh = async () => {
  vi.resetModules();
  return import('../../src/data/googleAuth');
};

describe('Google token storage', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('a token saved before a relaunch (localStorage) is still used while it has not expired', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'tok', exp: Date.now() + 30 * 60_000, scope: SCOPE }));
    const { getToken } = await fresh();
    await expect(getToken()).resolves.toBe('tok');
  });

  it('an expired token is rejected with 401 and removed from storage', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'old', exp: Date.now() - 1000, scope: SCOPE }));
    const { getToken } = await fresh();
    await expect(getToken()).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('a token from the hidden-folder version (drive.appdata, or no scope saved) asks for sign-in again', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'a', exp: Date.now() + 30 * 60_000 }));
    let m = await fresh();
    await expect(m.getToken()).rejects.toMatchObject({ status: 401 });
    localStorage.setItem(KEY, JSON.stringify({ token: 'b', exp: Date.now() + 30 * 60_000, scope: 'https://www.googleapis.com/auth/drive.appdata' }));
    m = await fresh();
    await expect(m.getToken()).rejects.toMatchObject({ status: 401 });
  });
});

```

## app/tests/data/persist.test.ts

```ts
import { describe, expect, it, vi } from 'vitest';
import { requestPersistentStorage } from '../../src/data/persist';

describe('requestPersistentStorage', () => {
  it('returns unsupported when the Storage API is missing', async () => {
    expect(await requestPersistentStorage(undefined)).toBe('unsupported');
  });

  it('does not ask again when already persisted', async () => {
    const persist = vi.fn(async () => true);
    const r = await requestPersistentStorage({ persisted: async () => true, persist });
    expect(r).toBe('persisted');
    expect(persist).not.toHaveBeenCalled();
  });

  it('asks and reports the browser decision', async () => {
    expect(await requestPersistentStorage({ persisted: async () => false, persist: async () => true })).toBe('persisted');
    expect(await requestPersistentStorage({ persisted: async () => false, persist: async () => false })).toBe('denied');
  });

  it('treats a throwing browser as denied', async () => {
    const r = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => { throw new Error('nope'); },
    });
    expect(r).toBe('denied');
  });
});

```

## app/tests/data/repo.test.ts

```ts
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { defaultParticipants } from '../../src/core/membership';
import { db } from '../../src/data/db';
import {
  repo, normalizePhone, RepoError, changeBus, getDeviceId, getSetting, setSetting,
  isCurrencyLocked, listGroups, listMembers, listExpenses, listSettlements, previewJoinFromStart, getGroup,
} from '../../src/data/repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const G = { name: 'Trip', icon: '🏝', color: '#ff5e7a', currency: 'KWD' };
const exp = (groupId: string, payerId: string, participantIds: string[], extra: object = {}) => ({
  groupId, payerId, participantIds, amountMinor: 3000, description: 'x', category: 'food' as const,
  occurredAt: Date.now(), forAll: true, ...extra,
});

describe('normalizePhone', () => {
  it('adds +965 and strips spaces', () => {
    expect(normalizePhone('5555 1234')).toBe('+96555551234');
    // As contact apps hand it over: no-break space, direction marks, dots.
    expect(normalizePhone('\u202a+965\u00a06660.4341\u202c')).toBe('+96566604341');
  });
  it('handles 00 prefix, +, dashes, parentheses, Arabic digits', () => {
    expect(normalizePhone('0044 (20) 7946-0958')).toBe('+442079460958');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhone('٥٥٥٥ ١٢٣٤')).toBe('+96555551234');
    expect(normalizePhone('۵۵۵۵۱۲۳۴')).toBe('+96555551234');
  });
});

describe('groups', () => {
  it('creates with rev 1 and blocks currency change once an expense exists', async () => {
    const g = await repo.createGroup(G);
    expect(g.rev).toBe(1);
    expect(g.deleted).toBe(false);
    const m = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.updateGroup(g.id, { currency: 'USD' }); // allowed: no expenses
    await repo.updateGroup(g.id, { currency: 'KWD' });
    const e = await repo.saveExpense(exp(g.id, m.id, [m.id]));
    await expect(repo.updateGroup(g.id, { currency: 'USD' })).rejects.toThrow();
    await repo.deleteExpense(e.id);
    await expect(repo.updateGroup(g.id, { currency: 'USD' })).rejects.toThrow(); // soft-deleted still counts
    await repo.updateGroup(g.id, { name: 'Renamed', currency: 'KWD' });
    const cur = await getGroup(g.id);
    expect(cur?.name).toBe('Renamed');
    expect(cur?.rev).toBeGreaterThan(2);
  });
  it('ignores protected keys and touches strictly increasing updatedAt', async () => {
    const g = await repo.createGroup(G);
    await repo.updateGroup(g.id, { id: 'zzz', rev: 99, deleted: true } as never);
    const a = (await getGroup(g.id))!;
    expect(a.id).toBe(g.id);
    expect(a.deleted).toBe(false);
    expect(a.rev).toBe(2);
    await repo.updateGroup(g.id, { name: 'B' });
    const b = (await getGroup(g.id))!;
    expect(b.updatedAt).toBeGreaterThan(a.updatedAt);
    expect((await listGroups()).length).toBe(1);
  });
});

describe('deleteGroup', () => {
  it('soft-deletes the group and every record in it, leaving other groups alone', async () => {
    const g = await repo.createGroup(G);
    const other = await repo.createGroup({ ...G, name: 'Other' });
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const keep = await repo.addMember(other.id, { name: 'K' }, 'now');
    await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    await repo.addSettlement({ groupId: g.id, fromId: b.id, toId: a.id, amountMinor: 1500, occurredAt: Date.now() });
    const before = (await getGroup(g.id))!;

    await repo.deleteGroup(g.id);

    const after = (await getGroup(g.id))!;
    expect(after.deleted).toBe(true);
    expect(after.rev).toBeGreaterThan(before.rev); // newer, so the delete wins when synced
    expect((await listGroups()).map((x) => x.id)).toEqual([other.id]);
    expect(await listMembers(g.id)).toEqual([]);
    expect(await listExpenses(g.id)).toEqual([]);
    expect(await listSettlements(g.id)).toEqual([]);
    expect((await listMembers(g.id, { includeDeleted: true })).every((m) => m.deleted)).toBe(true);
    expect((await listMembers(other.id)).map((m) => m.id)).toEqual([keep.id]);
  });
});

describe('restoreGroup', () => {
  it('brings back the group and what was deleted with it, but not what was deleted on its own earlier', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const kept = await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    const old = await repo.saveExpense(exp(g.id, b.id, [a.id, b.id]));
    await repo.deleteExpense(old.id);
    // The single expense was deleted two minutes before the trip.
    const o = (await db.expenses.get(old.id))!;
    await db.expenses.put({ ...o, updatedAt: o.updatedAt - 120_000 });
    await repo.deleteGroup(g.id);
    const deleted = (await getGroup(g.id))!;

    await repo.restoreGroup(g.id);

    const back = (await getGroup(g.id))!;
    expect(back.deleted).toBe(false);
    expect(back.rev).toBeGreaterThan(deleted.rev); // newer than the delete, so it wins on other devices
    expect((await listMembers(g.id)).map((m) => m.id)).toEqual([a.id, b.id]);
    expect((await listExpenses(g.id)).map((e) => e.id)).toEqual([kept.id]);
  });

  it('importing a backup brings its trips back, whether deleted here later or already deleted in the file', async () => {
    const g = await repo.createGroup(G);
    const m = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.saveExpense(exp(g.id, m.id, [m.id]));
    const before = await repo.exportSnapshot(); // the trip, alive
    await repo.deleteGroup(g.id);
    const afterDelete = await repo.exportSnapshot(); // the trip, deleted (like hesba-deleted.json)
    const other = await repo.createGroup({ ...G, name: 'Other' });

    expect((await repo.importBackup(before)).map((x) => x.id)).toEqual([g.id]);
    expect((await listGroups()).map((x) => x.id).sort()).toEqual([g.id, other.id].sort());
    expect(await listExpenses(g.id)).toHaveLength(1);

    await repo.deleteGroup(g.id);
    expect((await repo.importBackup(afterDelete)).map((x) => x.id)).toEqual([g.id]);
    expect(await listMembers(g.id)).toHaveLength(1);
    // Nothing deleted in the file: a plain merge, nothing to report.
    expect(await repo.importBackup(afterDelete)).toEqual([]);
  });

  it('does nothing to a trip that is not deleted', async () => {
    const g = await repo.createGroup(G);
    await repo.restoreGroup(g.id);
    expect((await getGroup(g.id))!.rev).toBe(1);
  });
});

describe('members', () => {
  it('assigns joinOrder and normalizes phone', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A', phone: '5555 1234' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B', phone: '  ' }, 'now');
    expect([a.joinOrder, b.joinOrder]).toEqual([0, 1]);
    expect(a.phone).toBe('+96555551234');
    expect(b.phone).toBeUndefined();
  });
  it("'fromStart' joins forAll expenses and is present from the start (joinedAt 0)", async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const e1 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    const e2 = await repo.saveExpense(exp(g.id, a.id, [a.id], { forAll: false }));
    expect(await previewJoinFromStart(g.id)).toBe(1);
    const b = await repo.addMember(g.id, { name: 'B' }, 'fromStart');
    expect(b.joinedAt).toBe(0);
    const es = await listExpenses(g.id);
    const r1 = es.find((x) => x.id === e1.id)!;
    const r2 = es.find((x) => x.id === e2.id)!;
    expect(r1.participantIds).toContain(b.id);
    expect(r1.rev).toBe(2);
    expect(r2.participantIds).not.toContain(b.id);
  });
  it('a member added before any expense exists is present from the start (back-dated expenses include them)', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    expect([a.joinedAt, b.joinedAt]).toEqual([0, 0]);
    const yesterday = Date.now() - 86_400_000;
    expect(defaultParticipants(await listMembers(g.id), yesterday)).toEqual([a.id, b.id]);
  });
  it("'now' after an expense exists (even a deleted one) keeps the current time", async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    await repo.deleteExpense(e.id);
    const before = Date.now();
    const c = await repo.addMember(g.id, { name: 'C' }, 'now');
    expect(c.joinedAt).toBeGreaterThanOrEqual(before);
  });
  it('updateMember renames, normalizes phone and clears it when blank', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.updateMember(a.id, { name: 'AA', phone: '٥٥٥٥ ١٢٣٤' });
    let m = (await listMembers(g.id))[0];
    expect([m.name, m.phone, m.rev]).toEqual(['AA', '+96555551234', 2]);
    await repo.updateMember(a.id, { name: 'AA', phone: ' ' });
    m = (await db.members.get(a.id))!;
    expect('phone' in m).toBe(false);
    expect(m.rev).toBe(3);
  });
  it('leave and rejoin removes leftAt', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.leaveMember(a.id, 12345);
    expect((await listMembers(g.id))[0].leftAt).toBe(12345);
    await repo.rejoinMember(a.id);
    const raw = (await db.members.get(a.id))!;
    expect('leftAt' in raw).toBe(false);
    expect(raw.rev).toBe(3);
    expect(raw.updatedAt).toBeGreaterThan(a.updatedAt);
  });
  it('deleteMember throws when referenced, soft-deletes otherwise', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const c = await repo.addMember(g.id, { name: 'C' }, 'now');
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    await expect(repo.deleteMember(a.id)).rejects.toMatchObject({ code: 'MEMBER_HAS_RECORDS' });
    await repo.deleteExpense(e.id);
    await expect(repo.deleteMember(b.id)).rejects.toBeInstanceOf(RepoError);
    await repo.deleteMember(c.id);
    expect((await db.members.get(c.id))!.deleted).toBe(true);
    expect((await listMembers(g.id)).map((m) => m.id)).not.toContain(c.id);
    expect((await listMembers(g.id, { includeDeleted: true })).map((m) => m.id)).toContain(c.id);
  });
});

describe('currency lock', () => {
  it('is locked by a soft-deleted expense, matching updateGroup', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    expect(await isCurrencyLocked(g.id)).toBe(false);
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    await repo.deleteExpense(e.id);
    expect(await isCurrencyLocked(g.id)).toBe(true);
    await expect(repo.updateGroup(g.id, { currency: 'USD' })).rejects.toMatchObject({ code: 'CURRENCY_LOCKED' });
  });
});

describe('expenses', () => {
  it('seq increments, edit keeps seq, delete/restore round trip', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const e0 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    const e1 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    expect([e0.seq, e1.seq]).toEqual([0, 1]);
    await repo.deleteExpense(e1.id);
    const e2 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    expect(e2.seq).toBe(2);
    const edited = await repo.saveExpense({ ...exp(g.id, a.id, [a.id]), id: e0.id, amountMinor: 500 });
    expect(edited.seq).toBe(0);
    expect(edited.rev).toBe(2);
    expect(edited.amountMinor).toBe(500);
    expect((await listExpenses(g.id)).map((x) => x.id)).not.toContain(e1.id);
    await repo.restoreExpense(e1.id);
    const back = (await listExpenses(g.id)).find((x) => x.id === e1.id)!;
    expect(back.deleted).toBe(false);
    expect(back.rev).toBe(3);
  });
  it('validates input', async () => {
    const g = await repo.createGroup(G);
    const g2 = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const o = await repo.addMember(g2.id, { name: 'O' }, 'now');
    const bad = [
      exp(g.id, a.id, [a.id], { amountMinor: 0 }),
      exp(g.id, a.id, [a.id], { amountMinor: 1.5 }),
      exp(g.id, a.id, []),
      exp(g.id, o.id, [a.id]),
      exp(g.id, a.id, [o.id]),
    ];
    for (const b of bad) await expect(repo.saveExpense(b)).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
  });
  it('editing an expense keeps a participant/payer deleted since (synced delete), but never adds a deleted member', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const c = await repo.addMember(g.id, { name: 'C' }, 'now');
    const e = await repo.saveExpense(exp(g.id, b.id, [a.id, b.id], { amountMinor: 1001 }));
    // Another device deleted B and C (a synced tombstone); this device still has the expense.
    await db.members.update(b.id, { deleted: true });
    await db.members.update(c.id, { deleted: true });

    const edited = await repo.saveExpense({ ...exp(g.id, b.id, [a.id, b.id], { amountMinor: 1001 }), id: e.id, description: 'renamed' });
    expect(edited.description).toBe('renamed');
    expect(edited.payerId).toBe(b.id);
    expect(edited.participantIds).toEqual([a.id, b.id]);
    expect(edited.seq).toBe(e.seq);

    // Adding a deleted member who was not on the expense is refused, on edit and on a new expense.
    await expect(repo.saveExpense({ ...exp(g.id, b.id, [a.id, b.id, c.id]), id: e.id }))
      .rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    await expect(repo.saveExpense({ ...exp(g.id, c.id, [a.id]), id: e.id })).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    await expect(repo.saveExpense(exp(g.id, a.id, [a.id, b.id]))).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    await expect(repo.saveExpense(exp(g.id, b.id, [a.id]))).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
  });
});

describe('expenses: per-role deleted checks', () => {
  it('a deleted payer-only member cannot be newly a participant, and a deleted participant-only cannot be newly payer', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const p = await repo.addMember(g.id, { name: 'P' }, 'now');
    const q = await repo.addMember(g.id, { name: 'Q' }, 'now');
    const e = await repo.saveExpense(exp(g.id, p.id, [a.id, q.id]));
    await db.members.update(p.id, { deleted: true });
    await db.members.update(q.id, { deleted: true });
    // Unchanged roles still pass.
    await expect(repo.saveExpense({ ...exp(g.id, p.id, [a.id, q.id]), id: e.id })).resolves.toBeTruthy();
    // Payer-only P newly a participant: refused.
    await expect(repo.saveExpense({ ...exp(g.id, p.id, [a.id, q.id, p.id]), id: e.id }))
      .rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    // Participant-only Q newly the payer: refused.
    await expect(repo.saveExpense({ ...exp(g.id, q.id, [a.id, q.id]), id: e.id }))
      .rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
  });
});

describe('settlements', () => {
  it('adds and soft-deletes', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const s = await repo.addSettlement({ groupId: g.id, fromId: a.id, toId: b.id, amountMinor: 100, occurredAt: 1 });
    expect(s.rev).toBe(1);
    expect(await listSettlements(g.id)).toHaveLength(1);
    await repo.deleteSettlement(s.id);
    expect(await listSettlements(g.id)).toHaveLength(0);
    expect(await listSettlements(g.id, { includeDeleted: true })).toHaveLength(1);
  });
});

describe('snapshot', () => {
  it('export then import into an empty db returns same data', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    await repo.deleteExpense(e.id);
    await repo.addSettlement({ groupId: g.id, fromId: a.id, toId: b.id, amountMinor: 5, occurredAt: 2 });
    const snap = await repo.exportSnapshot();
    expect(snap.schema).toBe(1);
    expect(snap.expenses[0].deleted).toBe(true);
    await db.delete();
    await db.open();
    await repo.importSnapshot(snap);
    const again = await repo.exportSnapshot();
    expect({ ...again, exportedAt: 0 }).toEqual({ ...snap, exportedAt: 0 });
  });
  it('import fires hesba:changed only if something changed', async () => {
    const g = await repo.createGroup(G);
    const snap = await repo.exportSnapshot();
    let n = 0;
    const h = () => n++;
    changeBus.addEventListener('hesba:changed', h);
    await repo.importSnapshot(snap);
    expect(n).toBe(0);
    await repo.importSnapshot({ ...snap, groups: [{ ...g, name: 'Newer', rev: 5, updatedAt: g.updatedAt + 10 }] });
    expect(n).toBe(1);
    changeBus.removeEventListener('hesba:changed', h);
  });
});

describe('events and settings', () => {
  it('writes emit hesba:changed; settings do not', async () => {
    let n = 0;
    const h = () => n++;
    changeBus.addEventListener('hesba:changed', h);
    await repo.createGroup(G);
    expect(n).toBe(1);
    await setSetting('theme', 'dark');
    expect(await getSetting<string>('theme')).toBe('dark');
    expect(n).toBe(1);
    changeBus.removeEventListener('hesba:changed', h);
  });
  it('deviceId is stable', async () => {
    const d = await getDeviceId();
    expect(d).toMatch(/[0-9a-f-]{36}/);
    expect(await getDeviceId()).toBe(d);
  });
});

```

## app/tests/data/sync.test.ts

```ts
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '../../src/core/merge';
import { openDb, type HesbaDB } from '../../src/data/db';
import { createDriveFiles, createDriveStore } from '../../src/data/drive';
import { createRepo, type Repo } from '../../src/data/repo';
import { createSync, isValidSnapshot, RemoteError, type RemoteStore } from '../../src/data/sync';
import { loadFinance } from '../../src/ui/balances/finance';

/** One in-memory "Drive file" shared by both devices; failures can be injected. */
interface FakeStore {
  file: Snapshot | null; reads: number; writes: number; failRead: unknown; failWrite: unknown; delay: number; store: RemoteStore;
}
function fakeStore(): FakeStore {
  const s: FakeStore = {
    file: null as Snapshot | null,
    reads: 0,
    writes: 0,
    failRead: null as unknown,
    failWrite: null as unknown,
    delay: 0,
    store: {
      async read() {
        s.reads++;
        if (s.delay) await new Promise((r) => setTimeout(r, s.delay));
        if (s.failRead) throw s.failRead;
        return s.file === null ? null : (JSON.parse(JSON.stringify(s.file)) as Snapshot);
      },
      async write(x: Snapshot) {
        s.writes++;
        if (s.failWrite) throw s.failWrite;
        s.file = JSON.parse(JSON.stringify(x)) as Snapshot;
      },
    },
  };
  return s;
}

const G = { name: 'Trip', icon: '🏝', color: '#ff5e7a', currency: 'KWD' };
let dbA: HesbaDB, dbB: HesbaDB, A: Repo, B: Repo;

beforeEach(async () => {
  dbA = openDb('dev-A');
  dbB = openDb('dev-B');
  await Promise.all([dbA.open(), dbB.open()]);
  A = createRepo(dbA, new EventTarget());
  B = createRepo(dbB, new EventTarget());
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await Promise.all([dbA.delete(), dbB.delete()]);
});

describe('two devices', () => {
  it('merges edits made offline on both devices into both sides', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);

    const g = await A.createGroup(G);
    await A.addMember(g.id, { name: 'A-member' }, 'now');
    await sa.syncNow();
    await sb.syncNow(); // B receives the group

    // Both go offline and edit different records.
    const aMember = (await B.listMembers(g.id))[0]!;
    await B.updateMember(aMember.id, { name: 'renamed on B' });
    await A.updateGroup(g.id, { name: 'renamed on A' });

    await sa.syncNow();
    await sb.syncNow();
    await sa.syncNow();

    for (const r of [A, B]) {
      expect((await r.getGroup(g.id))!.name).toBe('renamed on A');
      expect((await r.listMembers(g.id))[0]!.name).toBe('renamed on B');
    }
    expect(sa.state$.get()).toBe('ok');
    expect(typeof (await A.getSetting<number>('lastSyncAt'))).toBe('number');
  });

  it('member deleted on A while B adds an expense with them: finance works on both and sums to 0', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);
    const g = await A.createGroup(G);
    const p = await A.addMember(g.id, { name: 'P' }, 'now');
    const x = await A.addMember(g.id, { name: 'X' }, 'now');
    await sa.syncNow();
    await sb.syncNow();
    // Offline on both: A deletes X (no records on A), B records an expense that includes X.
    await A.deleteMember(x.id);
    await B.saveExpense({ groupId: g.id, payerId: p.id, participantIds: [p.id, x.id], amountMinor: 1000, description: 'd', category: 'food', occurredAt: Date.now(), forAll: true });
    await sa.syncNow();
    await sb.syncNow();
    await sa.syncNow();
    for (const r of [A, B]) {
      const { finance } = await loadFinance(r, g.id);
      expect(finance.balances.reduce((s, b) => s + b.net, 0)).toBe(0);
      expect(finance.balances.find((b) => b.memberId === x.id)?.net).toBe(-500);
      expect(finance.deletedIds.has(x.id)).toBe(true);
    }
  });

  it('a newer edit is never overwritten by an older one', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);
    const g = await A.createGroup(G);
    await sa.syncNow();
    await sb.syncNow();
    await B.updateGroup(g.id, { name: 'older' });
    await new Promise((r) => setTimeout(r, 5));
    await A.updateGroup(g.id, { name: 'newer' });
    await sa.syncNow(); // newer reaches Drive first
    await sb.syncNow(); // older device syncs later
    await sa.syncNow();
    expect((await A.getGroup(g.id))!.name).toBe('newer');
    expect((await B.getGroup(g.id))!.name).toBe('newer');
    expect(remote.file!.groups[0]!.name).toBe('newer');
  });

  it('a record deleted on one device stays deleted on the other', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);
    const g = await A.createGroup(G);
    const m = await A.addMember(g.id, { name: 'x' }, 'now');
    const e = await A.saveExpense({ groupId: g.id, payerId: m.id, participantIds: [m.id], amountMinor: 1000, description: 'd', category: 'food', occurredAt: Date.now(), forAll: true });
    await sa.syncNow();
    await sb.syncNow();
    await A.deleteExpense(e.id);
    await sa.syncNow();
    await sb.syncNow(); // B still had it live; must not resurrect it
    await sa.syncNow();
    expect(await A.listExpenses(g.id)).toHaveLength(0);
    expect(await B.listExpenses(g.id)).toHaveLength(0);
    expect(remote.file!.expenses[0]!.deleted).toBe(true);
  });
});

describe('failures leave local data untouched', () => {
  async function seeded() {
    const g = await A.createGroup(G);
    await A.addMember(g.id, { name: 'm' }, 'now');
    return { g, before: await A.exportSnapshot() };
  }

  it('network failure (TypeError) -> offline', async () => {
    const remote = fakeStore();
    remote.failRead = new TypeError('Failed to fetch');
    const { before } = await seeded();
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('offline');
    expect(await A.exportSnapshot()).toEqual({ ...before, exportedAt: expect.any(Number) });
    expect(remote.writes).toBe(0);
  });

  it('navigator.onLine === false -> offline without touching the network', async () => {
    const remote = fakeStore();
    vi.stubGlobal('navigator', { onLine: false });
    await seeded();
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('offline');
    expect(remote.reads).toBe(0);
  });

  it('HTTP 401 and 403 -> needsLogin', async () => {
    for (const status of [401, 403]) {
      const remote = fakeStore();
      remote.failRead = new RemoteError(status);
      await seeded();
      const s = createSync(remote.store, A);
      await s.syncNow();
      expect(s.state$.get()).toBe('needsLogin');
    }
  });

  it('other HTTP errors -> error', async () => {
    const remote = fakeStore();
    remote.failWrite = new RemoteError(500);
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('error');
  });

  it.each([
    ['wrong schema', { schema: 2, groups: [], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['non-array collection', { schema: 1, groups: {}, members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['record without id', { schema: 1, groups: [{ updatedAt: 1, rev: 1, deleted: false }], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['record with string updatedAt', { schema: 1, groups: [{ id: 'x', updatedAt: '5', rev: 1, deleted: false }], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['record with non-boolean deleted', { schema: 1, groups: [{ id: 'x', updatedAt: 5, rev: 1, deleted: 0 }], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['not an object', 'garbage'],
  ])('invalid remote (%s) -> error, nothing written anywhere', async (_n, bad) => {
    const remote = fakeStore();
    remote.file = bad as unknown as Snapshot;
    const { before } = await seeded();
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('error');
    expect(remote.writes).toBe(0);
    expect(remote.file).toBe(bad);
    expect(await A.exportSnapshot()).toEqual({ ...before, exportedAt: expect.any(Number) });
  });
});

describe('serialization', () => {
  it('calls during a run collapse into exactly one follow-up run', async () => {
    const remote = fakeStore();
    remote.delay = 10;
    await A.createGroup(G);
    const s = createSync(remote.store, A);
    const seen: string[] = [];
    s.state$.subscribe((v) => seen.push(v));
    await Promise.all([s.syncNow(), s.syncNow(), s.syncNow(), s.syncNow()]);
    expect(remote.reads).toBe(2);
    expect(seen.filter((v) => v === 'syncing')).toHaveLength(2);
    expect(s.state$.get()).toBe('ok');
  });
});

describe('edit during a sync', () => {
  it('survives locally and is uploaded by the follow-up run', async () => {
    const remote = fakeStore();
    const g = await A.createGroup(G);
    const s = createSync(remote.store, A);
    const origRead = remote.store.read;
    let edited = false;
    remote.store.read = async () => {
      const r = await origRead();
      if (!edited) { edited = true; await A.updateGroup(g.id, { name: 'edited mid-sync' }); }
      return r;
    };
    await s.syncNow();
    await s.syncNow();
    expect((await A.getGroup(g.id))!.name).toBe('edited mid-sync');
    expect(remote.file!.groups[0]!.name).toBe('edited mid-sync');
  });
});

describe('isValidSnapshot', () => {
  it('accepts a real export', async () => {
    await A.createGroup(G);
    expect(isValidSnapshot(await A.exportSnapshot())).toBe(true);
  });
});

describe('drive files', () => {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const files = () => createDriveFiles(async () => 'tok');

  it('lists only the json files the app created (not trashed, not folders), following pages', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [{ id: 'A', name: 'سفر - 2026-12-08.json', version: '3' }, { id: 'X', name: 'photo.png' }], nextPageToken: 'P2' }))
      .mockResolvedValueOnce(json({ files: [{ id: 'B', name: 'hesba-deleted.json', version: '1' }] }));
    expect(await files().list()).toEqual([
      { id: 'A', name: 'سفر - 2026-12-08.json', version: '3' },
      { id: 'B', name: 'hesba-deleted.json', version: '1' },
    ]);
    const url = decodeURIComponent(String(f.mock.calls[0]![0]));
    expect(url).toContain("mimeType!='application/vnd.google-apps.folder' and trashed=false");
    expect(url).not.toContain('appDataFolder');
    expect(String(f.mock.calls[1]![0])).toContain('pageToken=P2');
    expect((f.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('creates a file inside the visible Hesba folder, making the folder when it is missing', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [] })) // find folder
      .mockResolvedValueOnce(json({ id: 'DIR' })) // create folder
      .mockResolvedValueOnce(json({ id: 'F1', name: 'سفر - 2026-12-08.json', version: '1' }));
    expect(await files().create('سفر - 2026-12-08.json', '{}')).toMatchObject({ id: 'F1' });
    expect(decodeURIComponent(String(f.mock.calls[0]![0]))).toContain("name='Hesba' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    expect(JSON.parse(f.mock.calls[1]![1]!.body as string)).toEqual({ name: 'Hesba', mimeType: 'application/vnd.google-apps.folder' });
    const meta = JSON.parse(await ((f.mock.calls[2]![1]!.body as FormData).get('metadata') as Blob).text()) as object;
    expect(meta).toMatchObject({ name: 'سفر - 2026-12-08.json', parents: ['DIR'] });
  });

  it('reuses an existing Hesba folder', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [{ id: 'DIR' }] }))
      .mockResolvedValueOnce(json({ id: 'F2', name: 'a.json' }));
    await files().create('a.json', '{}');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('updates, renames and trashes (never deletes for good)', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ id: 'F', name: 'b.json', version: '2' }));
    const ref = { id: 'F', name: 'a.json' };
    await files().update(ref, '{"x":1}');
    await files().rename(ref, 'b.json');
    await files().remove(ref);
    expect(String(f.mock.calls[0]![0])).toContain('/upload/drive/v3/files/F?uploadType=media');
    expect(f.mock.calls[0]![1]).toMatchObject({ method: 'PATCH', body: '{"x":1}' });
    expect(JSON.parse(f.mock.calls[1]![1]!.body as string)).toEqual({ name: 'b.json' });
    expect(JSON.parse(f.mock.calls[2]![1]!.body as string)).toEqual({ trashed: true });
  });

  it('read: a gone file is null; 404 on update and 401 anywhere become RemoteError', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response('', { status: 401 }));
    expect(await files().read({ id: 'F', name: 'a.json' })).toBeNull();
    await expect(files().update({ id: 'F', name: 'a.json' }, '{}')).rejects.toMatchObject({ status: 404 });
    await expect(files().list()).rejects.toMatchObject({ status: 401 });
    const needs = new RemoteError(401);
    await expect(createDriveStore('c', async () => { throw needs; }).read()).rejects.toBe(needs);
  });
});

```

## app/tests/data/tripFiles.test.ts

```ts
import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../src/core/merge';
import type { Expense, Group, Member } from '../../src/core/types';
import { createTripFilesStore, DELETED_FILE, LEGACY_FILE, splitByTrip, tripFileName, type FileRef, type FileStore } from '../../src/data/cloud/tripFiles';
import { RemoteError } from '../../src/data/sync';

/** An in-memory cloud folder that counts each operation. */
function memoryFolder() {
  const files = new Map<string, { name: string; text: string; version: number }>();
  const ops = { create: 0, update: 0, rename: 0, remove: 0, read: 0 };
  let n = 0;
  const ref = (id: string): FileRef => ({ id, name: files.get(id)!.name, version: String(files.get(id)!.version) });
  const fs: FileStore = {
    async list() { return [...files.keys()].map(ref); },
    async read(f) { ops.read++; const x = files.get(f.id); return x ? JSON.parse(x.text) : null; },
    async create(name, text) { ops.create++; const id = `f${++n}`; files.set(id, { name, text, version: 1 }); return ref(id); },
    async update(f, text) {
      ops.update++;
      const x = files.get(f.id);
      if (!x) throw new RemoteError(404);
      x.text = text; x.version++; return ref(f.id);
    },
    async rename(f, name) {
      ops.rename++;
      if ([...files.values()].some((x) => x.name === name)) throw new RemoteError(409, 'to/conflict');
      files.get(f.id)!.name = name; return ref(f.id);
    },
    async remove(f) { ops.remove++; files.delete(f.id); },
  };
  const names = () => [...files.values()].map((x) => x.name).sort();
  const content = (name: string) => JSON.parse([...files.values()].find((x) => x.name === name)!.text) as Snapshot;
  return { fs, files, ops, names, content };
}

const DAY = Date.UTC(2026, 11, 8, 9);
const group = (id: string, name: string, extra: Partial<Group> = {}): Group =>
  ({ id, name, icon: '🏝', color: '#f00', currency: 'KWD', createdAt: DAY, updatedAt: DAY, rev: 1, deleted: false, ...extra });
const member = (id: string, groupId: string, extra: Partial<Member> = {}): Member =>
  ({ id, groupId, name: id, joinOrder: 0, joinedAt: 0, updatedAt: DAY, rev: 1, deleted: false, ...extra });
const expense = (id: string, groupId: string, extra: Partial<Expense> = {}): Expense =>
  ({ id, groupId, payerId: 'm', amountMinor: 100, description: '', category: 'food', occurredAt: DAY, forAll: true, participantIds: ['m'], seq: 0, updatedAt: DAY, rev: 1, deleted: false, ...extra });
const snap = (p: Partial<Snapshot>): Snapshot => ({ schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 0, ...p });

describe('tripFileName', () => {
  it('is "<name> - <creation date>.json", keeping Arabic and dropping characters no system accepts', () => {
    expect(tripFileName({ name: 'سفر', createdAt: DAY })).toBe('سفر - 2026-12-08.json');
    expect(tripFileName({ name: ' a/b:c*?"<>|  d ', createdAt: DAY })).toBe('a b c d - 2026-12-08.json');
    expect(tripFileName({ name: '...', createdAt: DAY })).toBe('Hesba - 2026-12-08.json');
    expect(tripFileName({ name: 'x'.repeat(200), createdAt: DAY })).toBe(`${'x'.repeat(60)} - 2026-12-08.json`);
  });
});

describe('splitByTrip', () => {
  it('gives each live trip its own complete file and puts deleted trips in hesba-deleted.json', () => {
    const parts = splitByTrip(snap({
      groups: [group('g1', 'Trip'), group('g2', 'Trip', { createdAt: DAY + 1 }), group('g3', 'Gone', { deleted: true })],
      members: [member('m1', 'g1'), member('m2', 'g2'), member('m3', 'g3', { deleted: true })],
      expenses: [expense('e1', 'g1', { updatedAt: DAY + 50 })],
    }));
    expect(parts.map((p) => p.name)).toEqual(['Trip - 2026-12-08.json', 'Trip - 2026-12-08 (2).json', DELETED_FILE]);
    expect(parts[0]!.snapshot).toMatchObject({ groups: [{ id: 'g1' }], members: [{ id: 'm1' }], expenses: [{ id: 'e1' }], exportedAt: DAY + 50 });
    expect(parts[2]!.snapshot).toMatchObject({ groups: [{ id: 'g3' }], members: [{ id: 'm3' }] });
  });
});

describe('trip files store', () => {
  const s1 = snap({ groups: [group('g1', 'سفر')], members: [member('m1', 'g1')] });

  it('writes one file per trip and reads them back merged', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    expect(await st.read()).toBeNull();
    const s = snap({ ...s1, groups: [...s1.groups, group('g2', 'Beach')] });
    await st.write(s);
    expect(f.names()).toEqual(['Beach - 2026-12-08.json', 'سفر - 2026-12-08.json']);
    const back = await createTripFilesStore(f.fs).read();
    expect(back?.groups.map((g) => g.id).sort()).toEqual(['g1', 'g2']);
  });

  it('does not upload a trip that did not change', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.write({ ...s1, exportedAt: 999 });
    expect(f.ops).toMatchObject({ create: 1, update: 0 });
  });

  it('renaming a trip renames its file (matched by trip id, not by name)', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.write(snap({ ...s1, groups: [group('g1', 'Paris', { updatedAt: DAY + 5, rev: 2 })] }));
    expect(f.names()).toEqual(['Paris - 2026-12-08.json']);
    expect(f.content('Paris - 2026-12-08.json').groups[0]!.name).toBe('Paris');
  });

  it('moves the old all-in-one file into per-trip files, then removes it', async () => {
    const f = memoryFolder();
    await f.fs.create(LEGACY_FILE, JSON.stringify(s1));
    const st = createTripFilesStore(f.fs);
    const remote = await st.read();
    expect(remote?.groups[0]!.id).toBe('g1');
    await st.write(remote!);
    expect(f.names()).toEqual(['سفر - 2026-12-08.json']);
  });

  it('a deleted trip leaves its file for hesba-deleted.json', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.write(snap({ groups: [group('g1', 'سفر', { deleted: true, updatedAt: DAY + 9, rev: 2 })], members: [member('m1', 'g1', { deleted: true, updatedAt: DAY + 9 })] }));
    expect(f.names()).toEqual([DELETED_FILE]);
    expect(f.content(DELETED_FILE).groups[0]).toMatchObject({ id: 'g1', deleted: true });
  });

  it('leaves files that are not ours alone, and recreates a trip file removed by hand', async () => {
    const f = memoryFolder();
    await f.fs.create('notes.json', '{"hello":1}');
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    const id = [...f.files].find(([, x]) => x.name.startsWith('سفر'))![0];
    f.files.delete(id);
    await st.write(snap({ ...s1, members: [member('m1', 'g1', { name: 'new', updatedAt: DAY + 1 })] }));
    expect(f.names()).toEqual(['notes.json', 'سفر - 2026-12-08.json']);
  });

  it('keeps one file when two devices created the same trip file, removing the duplicate', async () => {
    const f = memoryFolder();
    await f.fs.create('سفر - 2026-12-08.json', JSON.stringify(s1));
    await f.fs.create('سفر - 2026-12-08 (1).json', JSON.stringify(s1));
    const st = createTripFilesStore(f.fs);
    await st.write((await st.read())!);
    expect(f.names()).toEqual(['سفر - 2026-12-08.json']);
  });

  it('reads only files whose version changed since the last read', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.read();
    expect(f.ops.read).toBe(0);
  });
});

```

## app/tests/e2e/backup.spec.ts

```ts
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

```

## app/tests/e2e/deleted-member.spec.ts

```ts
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

```

## app/tests/e2e/expenses.spec.ts

```ts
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

```

## app/tests/e2e/full-trip.spec.ts

```ts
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

```

## app/tests/e2e/groups.spec.ts

```ts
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

```

## app/tests/e2e/guide.spec.ts

```ts
import { expect, test } from '@playwright/test';

test('the top bar guide button opens the guide; Arabic headings and contents jump links work', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('link', { name: 'دليل المستخدم' }).click();
  await expect(page).toHaveURL(/#\/guide$/);
  await expect(page.getByRole('heading', { level: 1, name: 'دليل المستخدم' })).toBeVisible();
  for (const h of ['البدء وتثبيت البرنامج', 'كيف يُحسب الفلس الزائد', 'التسوية وتسجيل التحويل', 'القفل بالرقم السري', 'الأسئلة الشائعة']) {
    await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
  }
  await expect(page.getByText('إضافة إلى الشاشة الرئيسية').first()).toBeVisible();
  // Contents link scrolls in place without leaving the guide route.
  await page.getByRole('navigation', { name: 'المحتويات' }).getByRole('link', { name: 'الأسئلة الشائعة' }).click();
  await expect(page).toHaveURL(/#\/guide$/);
  await expect(page.getByRole('heading', { level: 2, name: 'الأسئلة الشائعة' })).toBeInViewport();
});

test('the guide follows the app language', async ({ page }) => {
  await page.goto('./#/settings');
  await page.getByRole('tab', { name: 'English' }).click();
  await page.getByRole('link', { name: 'User guide' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'User guide' })).toBeVisible();
  for (const h of ['Getting started and installing', 'How the extra fils are shared', 'PIN lock', 'Frequently asked questions']) {
    await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
  }
  await expect(page.getByText('Add to Home Screen').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
});

```

## app/tests/e2e/hesba-global.d.ts

```ts
export {};

declare global {
  interface Window {
    /** Dev-only hook exposed by src/main.tsx for seeding and inspecting data. */
    __hesba: {
      repo: typeof import('../../src/data/repo').repo;
      listGroups: typeof import('../../src/data/repo').listGroups;
      listMembers: typeof import('../../src/data/repo').listMembers;
      listExpenses: typeof import('../../src/data/repo').listExpenses;
      listSettlements: typeof import('../../src/data/repo').listSettlements;
      setUpdateReady: typeof import('../../src/ui/update/updateState').setUpdateReady;
    };
  }
}

```

## app/tests/e2e/install.spec.ts

```ts
import { expect, test } from '@playwright/test';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';

test('share sheet: QR code, the link, WhatsApp and copy', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('./#/settings');
  await page.getByTestId('share-app').click();
  const url = new URL('./', baseURL).href;
  await expect(page.getByTestId('share-qr')).toBeVisible();
  await expect(page.getByTestId('share-url')).toHaveText(url);
  const wa = page.getByRole('link', { name: 'إرسال عبر واتساب' });
  expect(decodeURIComponent((await wa.getAttribute('href'))!)).toContain(url);
  await page.getByRole('button', { name: 'نسخ الرابط' }).click();
  await expect(page.getByText('تم نسخ الرابط')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
});

test('install: the browser dialog opens from our button when available, and the app then shows as installed', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __prompted: number }).__prompted = 0;
    window.addEventListener('load', () => {
      const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => { (window as unknown as { __prompted: number }).__prompted++; },
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      });
      window.dispatchEvent(e);
    });
  });
  await page.goto('./#/settings');
  await page.getByTestId('install-app').click();
  await expect(page.getByTestId('app-installed')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __prompted: number }).__prompted)).toBe(1);
});

test('install on Android without the dialog shows the steps; the home hint can be hidden for good', async ({ page }) => {
  await page.goto('./');
  const hint = page.getByTestId('install-hint');
  await expect(hint).toBeVisible();
  await hint.getByRole('button', { name: 'ثبّت التطبيق' }).click();
  await expect(page.getByTestId('install-steps-android')).toBeVisible();
  await page.keyboard.press('Escape');
  await hint.getByRole('button', { name: 'إخفاء' }).click();
  await expect(hint).toBeHidden();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'مجموعاتي' })).toBeVisible();
  await expect(page.getByTestId('install-hint')).toBeHidden();
});

test.describe('on iPhone Safari', () => {
  test.use({ userAgent: IPHONE, viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the install button explains Add to Home Screen', async ({ page }) => {
    await page.goto('./#/settings');
    await page.getByTestId('install-app').click();
    const steps = page.getByTestId('install-steps-ios');
    await expect(steps).toBeVisible();
    await expect(steps).toContainText('إضافة إلى الشاشة الرئيسية');
  });
});

```

## app/tests/e2e/lock.spec.ts

```ts
import { expect, test, type Page } from '@playwright/test';

async function setPin(page: Page, pin: string) {
  await page.goto('./#/settings');
  await page.getByRole('button', { name: 'تعيين رقم سري' }).click();
  await page.getByLabel('الرقم الجديد', { exact: true }).fill(pin);
  await page.getByLabel('أعد كتابة الرقم الجديد').fill(pin);
  await page.getByRole('button', { name: 'حفظ', exact: true }).click();
  await expect(page.getByText('القفل مفعّل')).toBeVisible();
}

test('set a PIN, reload: locked with no app behind it; wrong PIN is refused; right PIN unlocks', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const { repo } = window.__hesba;
    await repo.createGroup({ name: 'مجموعة سرية', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
  });
  await setPin(page, '2468');

  await page.reload();
  const lock = page.getByTestId('lock-screen');
  await expect(lock).toBeVisible();
  // Nothing of the app is rendered while locked.
  await expect(page.getByText('مجموعة سرية')).toHaveCount(0);
  await expect(page.locator('header')).toHaveCount(0);

  await page.keyboard.type('1111');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lock-error')).toHaveText('الرقم غير صحيح');
  await expect(lock).toBeVisible();
  await expect(page.getByText('مجموعة سرية')).toHaveCount(0);

  // The on-screen keypad works too (Western digits, also in Arabic).
  for (const d of '2468') await lock.getByRole('button', { name: d, exact: true }).click();
  await lock.getByRole('button', { name: 'فتح' }).click();
  await expect(lock).toHaveCount(0);
  await expect(page.locator('header')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.getByText('مجموعة سرية')).toBeVisible();
});

test('forgot PIN without Google sync warns, needs the confirm word, then wipes local data and the PIN', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(async () => {
    const { repo } = window.__hesba;
    await repo.createGroup({ name: 'ستُحذف', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
  });
  await setPin(page, '1357');
  await page.reload();

  await page.getByRole('button', { name: 'نسيت الرقم؟' }).click();
  await expect(page.getByTestId('lock-wipe')).toContainText('حذف كل بيانات حسبة');
  // The destructive button is not even offered until the warning is acknowledged.
  await expect(page.getByRole('button', { name: 'حذف كل البيانات وإلغاء الرقم' })).toHaveCount(0);
  await page.getByRole('button', { name: 'أفهم، متابعة' }).click();
  const wipe = page.getByRole('button', { name: 'حذف كل البيانات وإلغاء الرقم' });
  await expect(wipe).toBeDisabled();
  await page.getByLabel(/للتأكيد اكتب الكلمة/).fill('خطأ');
  await expect(wipe).toBeDisabled();
  await page.getByLabel(/للتأكيد اكتب الكلمة/).fill('حذف');
  await wipe.click();

  await expect(page.getByTestId('lock-screen')).toHaveCount(0);
  // Back in the app (still on Settings after the reload), with the PIN gone.
  await expect(page.getByRole('button', { name: 'تعيين رقم سري' })).toBeVisible();
  await expect(page.getByText('ستُحذف')).toHaveCount(0);
  expect(await page.evaluate(async () => (await window.__hesba.repo.listGroups()).length)).toBe(0);
});

```

## app/tests/e2e/report.spec.ts

```ts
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

```

## app/tests/e2e/settle.spec.ts

```ts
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

```

## app/tests/e2e/update.spec.ts

```ts
import { expect, test } from '@playwright/test';

test('a new version shows "Update now", waits while a sheet is open, and Update now reloads', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'مجموعاتي' })).toBeVisible();
  await expect(page.getByTestId('update-banner')).toHaveCount(0);

  // The user is in the middle of creating a trip when the new version arrives: no banner yet.
  await page.getByRole('button', { name: 'مجموعة جديدة' }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.evaluate(() => window.__hesba.setUpdateReady(async () => { (window as unknown as { __updated: boolean }).__updated = true; }));
  await page.waitForTimeout(300);
  await expect(page.getByTestId('update-banner')).toHaveCount(0);

  // Sheet closed: the banner appears.
  await page.getByRole('button', { name: 'إغلاق' }).click();
  const banner = page.getByTestId('update-banner');
  await expect(banner).toContainText('إصدار جديد من حسبة جاهز');

  // Later hides it; a newer version brings it back; Update now activates.
  await banner.getByRole('button', { name: 'لاحقاً' }).click();
  await expect(banner).toHaveCount(0);
  await page.evaluate(() => window.__hesba.setUpdateReady(async () => { (window as unknown as { __updated: boolean }).__updated = true; }));
  await page.getByTestId('update-now').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __updated?: boolean }).__updated)).toBe(true);
});

test('settings shows the version and its release day and date (yyyy/mm/dd)', async ({ page }) => {
  await page.goto('./#/settings');
  const v = page.getByTestId('app-version');
  await expect(v).toContainText('V 1.0');
  await expect(v).toContainText(/صدر في يوم (الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت) \d{4}\/\d{2}\/\d{2}/);
  await v.scrollIntoViewIfNeeded();
  await v.screenshot({ path: process.env.VERSION_SHOT ?? 'test-results/version.png' });
});

```

## app/tests/export/excel.test.ts

```ts
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { Expense, Group, Member, Settlement } from '../../src/core/types';
import { buildWorkbook, workbookFileName } from '../../src/export/excel';

const base = { updatedAt: 1, rev: 1, deleted: false };
const group: Group = { ...base, id: 'g', name: 'رحلة الشاليه', icon: '🏖️', color: '#ff5e7a', currency: 'KWD', createdAt: 1 };
const mk = (id: string, name: string, joinOrder: number, extra: Partial<Member> = {}): Member =>
  ({ ...base, id, groupId: 'g', name, joinOrder, joinedAt: 1_700_000_000_000, ...extra });
const members = [mk('a', 'حسن Hasan', 0, { phone: '+96555551234' }), mk('b', 'أحمد', 1), mk('c', 'Ali علي', 2, { leftAt: 1_700_100_000_000 }), mk('x', 'محذوف', 3, { deleted: true })];
const ex = (id: string, seq: number, payerId: string, amountMinor: number, ids: string[], extra: Partial<Expense> = {}): Expense =>
  ({ ...base, id, groupId: 'g', seq, payerId, amountMinor, description: `مصروف ${id}`, category: 'food', occurredAt: 1_700_000_000_000, forAll: false, participantIds: ids, ...extra });
const expenses = [ex('e1', 0, 'a', 12500, ['a', 'b', 'c'], { forAll: true }), ex('e2', 1, 'b', 3333, ['a', 'b']), ex('e3', 2, 'a', 99999, ['a', 'b'], { deleted: true })];
const settlements: Settlement[] = [{ ...base, id: 's1', groupId: 'g', fromId: 'c', toId: 'a', amountMinor: 1000, occurredAt: 1_700_000_000_000, note: 'نقداً' }];

async function load(lang: 'ar' | 'en', g: Group = group) {
  const blob = await buildWorkbook(g, members, expenses, settlements, lang);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

describe('buildWorkbook', () => {
  it('has 4 sheets, RTL for Arabic and LTR for English', async () => {
    const ar = await load('ar');
    expect(ar.worksheets.map((w) => w.name)).toEqual(['المصاريف', 'الأرصدة', 'التسوية', 'الأفراد']);
    expect(ar.worksheets[0].views[0].rightToLeft).toBe(true);
    const en = await load('en');
    expect(en.worksheets.map((w) => w.name)).toEqual(['Expenses', 'Balances', 'Settlement', 'Members']);
    expect(en.worksheets[0].views[0].rightToLeft).toBe(false);
  });

  it('writes amounts as numbers in major units with 0.000 for KWD; total equals the sum', async () => {
    const ws = (await load('ar')).worksheets[0];
    const c = ws.getRow(2).getCell(5);
    expect(c.value).toBe(12.5);
    expect(typeof c.value).toBe('number');
    expect(c.numFmt).toBe('0.000');
    expect(ws.rowCount).toBe(4); // header + 2 live expenses + total (deleted excluded)
    expect(ws.getRow(4).getCell(5).value).toBeCloseTo(15.833, 9);
    expect(ws.getRow(4).getCell(5).numFmt).toBe('0.000');
    expect(ws.getRow(2).getCell(2).value).toBe('مصروف e1');
    expect(ws.getRow(2).getCell(4).value).toBe('حسن Hasan');
  });

  it('balances net column sums to zero and excludes deleted members', async () => {
    const ws = (await load('ar')).worksheets[1];
    const nets = [2, 3, 4].map((r) => ws.getRow(r).getCell(6).value as number);
    expect(nets.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
    expect(ws.getRow(5).getCell(6).value).toBe(0);
    expect(ws.rowCount).toBe(5);
  });

  it('lists suggested and completed transfers, and members without deleted ones', async () => {
    const wb = await load('en');
    const st = wb.worksheets[2];
    const texts = st.getColumn(1).values.filter(Boolean);
    expect(texts).toContain('Transfers to settle up');
    expect(texts).toContain('Completed settlements');
    expect(texts).toContain('Ali علي');
    const ms = wb.worksheets[3];
    expect(ms.rowCount).toBe(4);
    expect(ms.getRow(2).getCell(2).value).toBe('+96555551234');
  });

  it('a deleted member with activity (synced from another device) is listed with a marker and nets sum to 0', async () => {
    const withX = [...expenses, ex('e4', 3, 'a', 1000, ['a', 'x'])];
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await (await buildWorkbook(group, members, withX, settlements, 'en')).arrayBuffer());
    const bs = wb.worksheets[1];
    const names = bs.getColumn(1).values.filter(Boolean);
    expect(names).toContain('محذوف (deleted)');
    const nets = [2, 3, 4, 5].map((r) => bs.getRow(r).getCell(6).value as number);
    expect(nets.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
    expect(wb.worksheets[3].rowCount).toBe(4); // still not in the Members sheet
  });

  it('a member who joined from the start (joinedAt 0) shows the group creation date', async () => {
    const g = { ...group, createdAt: Date.UTC(2026, 0, 2, 12) };
    const blob = await buildWorkbook(g, [mk('a', 'A', 0, { joinedAt: 0 })], [], [], 'en');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await blob.arrayBuffer());
    expect((wb.worksheets[3].getRow(2).getCell(3).value as Date).getUTCFullYear()).toBe(2026);
  });

  it('uses 0.00 for 2-decimal and 0 for 0-decimal currencies', async () => {
    expect((await load('en', { ...group, currency: 'USD' })).worksheets[0].getRow(2).getCell(5).numFmt).toBe('0.00');
    const jpy = (await load('en', { ...group, currency: 'JPY' })).worksheets[0].getRow(2).getCell(5);
    expect(jpy.numFmt).toBe('0');
    expect(jpy.value).toBe(12500);
  });
});

describe('workbookFileName', () => {
  it('formats the date and sanitizes invalid characters', () => {
    expect(workbookFileName('رحلة الشاليه', new Date(2026, 11, 6))).toBe('Hesba-رحلة الشاليه-2026-12-06.xlsx');
    expect(workbookFileName('a/b\\c:d*e?f"g<h>i|j', new Date(2026, 0, 5))).toBe('Hesba-a-b-c-d-e-f-g-h-i-j-2026-01-05.xlsx');
  });
});

```

## app/tests/guide.test.ts

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inlineRuns, parseGuide } from '../src/guide/markdown';

describe('guide markdown', () => {
  it('parses sections, headings, lists, paragraphs', () => {
    const doc = parseGuide('# T\n\n## A\n\nhello\nworld\n\n### H\n1. one\n2. two\n\n- x\n- y\n\n## B\ntext');
    expect(doc.title).toBe('T');
    expect(doc.sections.map((s) => s.title)).toEqual(['A', 'B']);
    expect(doc.sections[0].blocks).toEqual([
      { type: 'p', text: 'hello world' },
      { type: 'h3', text: 'H' },
      { type: 'ol', items: ['one', 'two'] },
      { type: 'ul', items: ['x', 'y'] },
    ]);
  });

  it('splits bold runs', () => {
    expect(inlineRuns('a **b** c')).toEqual([{ text: 'a ', bold: false }, { text: 'b', bold: true }, { text: ' c', bold: false }]);
  });

  it('both languages cover the same sections in the same order', () => {
    const ar = parseGuide(readFileSync('src/guide/ar.md', 'utf8'));
    const en = parseGuide(readFileSync('src/guide/en.md', 'utf8'));
    expect(ar.sections).toHaveLength(13);
    expect(en.sections).toHaveLength(13);
    expect(ar.sections.map((s) => s.blocks.map((b) => b.type))).toEqual(en.sections.map((s) => s.blocks.map((b) => b.type)));
  });
});

```

## app/tests/ui/contacts.test.ts

```ts
import { describe, expect, it } from 'vitest';
import { canPickContact, isAppleTouchDevice, pickContact } from '../../src/ui/members/contacts';

const nav = (result: unknown) => ({ contacts: { select: async () => { if (result instanceof Error) throw result; return result as never; } } });

describe('contact picker', () => {
  it('is available only when navigator.contacts.select exists', () => {
    expect(canPickContact({})).toBe(false);
    expect(canPickContact(nav([]))).toBe(true);
  });
  it('returns the chosen name and first non-empty number', async () => {
    expect(await pickContact(nav([{ name: ['محمد الصراف'], tel: [' ', '+965 6660 4341'] }])))
      .toEqual({ name: 'محمد الصراف', phone: '+965 6660 4341' });
  });
  it('returns null when unsupported, cancelled, failing or without a number', async () => {
    expect(await pickContact({})).toBeNull();
    expect(await pickContact(nav([]))).toBeNull();
    expect(await pickContact(nav(new Error('cancelled')))).toBeNull();
    expect(await pickContact(nav([{ name: ['A'], tel: [] }]))).toBeNull();
  });
  it('detects iPhone / iPad', () => {
    expect(isAppleTouchDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true);
    expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true); // iPadOS
    expect(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isAppleTouchDevice('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0)).toBe(false);
  });
});

```

## app/tests/ui/install.test.ts

```ts
// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectPlatform, isStandalone } from '../../src/ui/install/installState';
import { qrPath } from '../../src/ui/install/qr';

const IPHONE_SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0';

describe('detectPlatform', () => {
  it('iPhone Safari vs other iPhone browsers', () => {
    expect(detectPlatform({ userAgent: IPHONE_SAFARI })).toEqual({ platform: 'ios', iosSafari: true });
    expect(detectPlatform({ userAgent: IPHONE_CHROME })).toEqual({ platform: 'ios', iosSafari: false });
  });
  it('an iPad that reports itself as a Mac is still iOS (touch screen)', () => {
    expect(detectPlatform({ userAgent: IPAD, maxTouchPoints: 5 }).platform).toBe('ios');
    expect(detectPlatform({ userAgent: IPAD, maxTouchPoints: 0 }).platform).toBe('desktop');
  });
  it('Android and desktop', () => {
    expect(detectPlatform({ userAgent: ANDROID }).platform).toBe('android');
    expect(detectPlatform({ userAgent: WINDOWS }).platform).toBe('desktop');
  });
});

describe('install prompt', () => {
  beforeEach(() => { vi.resetModules(); });

  it('keeps the browser event, opens it from our button once, and marks the app installed when accepted', async () => {
    const m = await import('../../src/ui/install/installState');
    m.listenForInstall(window);
    expect(await m.promptInstall()).toBe('unavailable');

    const prompt = vi.fn(async () => {});
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(m.install$.get().canPrompt).toBe(true);

    expect(await m.promptInstall()).toBe('accepted');
    expect(prompt).toHaveBeenCalledOnce();
    expect(m.install$.get()).toEqual({ canPrompt: false, installed: true });
    expect(await m.promptInstall()).toBe('unavailable'); // the event cannot be reused
  });

  it('standalone display mode counts as installed', () => {
    const win = { matchMedia: () => ({ matches: true }), navigator: {} } as unknown as Window;
    expect(isStandalone(win)).toBe(true);
  });
});

describe('QR code', () => {
  it('draws a square code with a quiet zone and dark modules', () => {
    const { size, d } = qrPath('https://hasan-alsarraf.github.io/hesba/');
    expect(size).toBeGreaterThanOrEqual(21 + 8);
    expect(d).toMatch(/^M4 4h1v1h-1z/); // the top-left finder pattern starts right after the quiet zone
  });
});

```

## app/tests/ui/lock.test.ts

```ts
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/data/db';
import { getSetting, repo } from '../../src/data/repo';
import {
  AUTO_LOCK_MS, clearPin, delayForFailures, hasPin$, initLock, lockNow, lockStatus$, lockoutRemaining,
  matchesWipeWord, removePin, setPin, tryUnlock, watchVisibility, wipeLocalData,
} from '../../src/ui/lock/lockStore';

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  await initLock();
});

describe('lock store', () => {
  it('starts unlocked when no PIN exists, and locked after reload when one does', async () => {
    expect(lockStatus$.get()).toBe('unlocked');
    expect(await setPin('1234')).toBe('ok');
    expect(hasPin$.get()).toBe(true);
    // Setting a PIN does not lock the current session...
    expect(lockStatus$.get()).toBe('unlocked');
    // ...but the next app open does, and the PIN is not stored as text.
    await initLock();
    expect(lockStatus$.get()).toBe('locked');
    const row = await getSetting<{ hash: string; salt: string }>('pin');
    expect(JSON.stringify(row)).not.toContain('1234');
  });

  it('wrong PIN keeps it locked, right PIN (also in Arabic digits) unlocks', async () => {
    await setPin('1234');
    await initLock();
    expect(await tryUnlock('9999')).toBe('wrong');
    expect(lockStatus$.get()).toBe('locked');
    expect(await tryUnlock('١٢٣٤')).toBe('ok');
    expect(lockStatus$.get()).toBe('unlocked');
  });

  it('adds an increasing delay after 5 wrong tries, kept across reloads', async () => {
    await setPin('1234');
    await initLock();
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) expect(await tryUnlock('0000', t0)).toBe('wrong');
    expect(await tryUnlock('0000', t0)).toBe('delayed');
    expect(lockoutRemaining(t0)).toBe(30_000);
    // Even the right PIN is refused during the delay, and it survives re-reading state.
    expect(await tryUnlock('1234', t0 + 1000)).toBe('delayed');
    expect(lockStatus$.get()).toBe('locked');
    expect(await tryUnlock('1234', t0 + 30_001)).toBe('ok');
    expect(delayForFailures(10)).toBe(60_000);
    expect(delayForFailures(6)).toBe(0);
  });

  it('change requires the current PIN; remove requires it too', async () => {
    await setPin('1234');
    expect(await setPin('5678', '0000')).toBe('wrong');
    expect(await setPin('12', '1234')).toBe('invalid');
    expect(await setPin('5678', '1234')).toBe('ok');
    expect(await removePin('1234')).toBe('wrong');
    expect(hasPin$.get()).toBe(true);
    expect(await removePin('5678')).toBe('ok');
    expect(hasPin$.get()).toBe(false);
    await initLock();
    expect(lockStatus$.get()).toBe('unlocked');
  });

  it('locks after 2 minutes in the background but not after a short switch', async () => {
    await setPin('1234');
    let now = 0;
    const stop = watchVisibility(() => now);
    const setVisibility = (v: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: v });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    setVisibility('hidden');
    now = AUTO_LOCK_MS - 1;
    setVisibility('visible');
    expect(lockStatus$.get()).toBe('unlocked');
    setVisibility('hidden');
    now += AUTO_LOCK_MS;
    setVisibility('visible');
    expect(lockStatus$.get()).toBe('locked');
    stop();
  });

  it('lockNow does nothing without a PIN', () => {
    lockNow();
    expect(lockStatus$.get()).toBe('unlocked');
  });

  it('clearPin (Google reset) removes the PIN and unlocks, keeping the data', async () => {
    const g = await repo.createGroup({ name: 'رحلة', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    await setPin('1234');
    await initLock();
    await clearPin();
    expect(lockStatus$.get()).toBe('unlocked');
    expect(await getSetting('pin')).toBeNull();
    expect((await repo.getGroup(g.id))?.name).toBe('رحلة');
  });
});

describe('forgot PIN without Google: the one sanctioned wipe', () => {
  it('requires the exact confirm word per language', () => {
    expect(matchesWipeWord('حذف', 'ar')).toBe(true);
    expect(matchesWipeWord(' delete ', 'en')).toBe(true);
    expect(matchesWipeWord('delet', 'en')).toBe(false);
    expect(matchesWipeWord('', 'ar')).toBe(false);
    expect(matchesWipeWord('DELETE', 'ar')).toBe(false);
  });

  it('deletes all local data and the PIN, leaving a fresh empty database', async () => {
    const g = await repo.createGroup({ name: 'رحلة', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    const m = await repo.addMember(g.id, { name: 'حسن', phone: '' }, 'now');
    await repo.saveExpense({ groupId: g.id, payerId: m.id, amountMinor: 1000, description: 'x', category: 'food', occurredAt: 1, forAll: true, participantIds: [m.id] });
    await setPin('1234');
    localStorage.setItem('hesba.gtoken', JSON.stringify({ token: 'tok', exp: Date.now() + 60_000 }));

    await wipeLocalData();
    expect(localStorage.getItem('hesba.gtoken')).toBeNull();
    await db.open(); // what a reload does

    expect(await db.groups.count()).toBe(0);
    expect(await db.members.count()).toBe(0);
    expect(await db.expenses.count()).toBe(0);
    expect(await getSetting('pin')).toBeUndefined();
    await initLock();
    expect(lockStatus$.get()).toBe('unlocked');
  });
});

```

## app/tests/ui/recordTransfer.test.tsx

```tsx
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { repo } from '../../src/data/repo';
import '../../src/i18n';
import type { Group, Member } from '../../src/core/types';
import { ToastProvider } from '../../src/ui/components/Toast';
import { deriveFinance } from '../../src/ui/balances/finance';
import { RecordTransferDialog } from '../../src/ui/settle/RecordTransferDialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const group = { id: 'g', name: 'G', icon: '', color: '', currency: 'USD', createdAt: 0, updatedAt: 0, rev: 1, deleted: false } as Group;
const mk = (id: string, joinOrder: number): Member =>
  ({ id, groupId: 'g', name: id, joinOrder, joinedAt: 0, updatedAt: 0, rev: 1, deleted: false });

function show(members: Member[]) {
  act(() => root.render(
    <ToastProvider>
      <RecordTransferDialog open onClose={() => {}} group={group} members={members} finance={deriveFinance(members, [], [])} />
    </ToastProvider>,
  ));
}
const sel = (id: string) => document.getElementById(id) as HTMLSelectElement;

it('resets a selection whose party disappeared while the dialog is open', () => {
  const [a, b, c] = [mk('A', 0), mk('B', 1), mk('C', 2)];
  show([a, b, c]);
  expect(sel('transfer-from').value).toBe('A');
  expect(sel('transfer-to').value).toBe('B');
  // A sync removes the currently selected "from" party.
  show([b, c]);
  const opts = [...sel('transfer-from').options].map((o) => o.value);
  expect(opts).toEqual(['B', 'C']);
  expect(opts).toContain(sel('transfer-from').value);
  expect(opts).toContain(sel('transfer-to').value);
  // What is saved is a visible option, never the stale id.
  const add = vi.spyOn(repo, 'addSettlement').mockResolvedValue({} as never);
  const amount = document.getElementById('transfer-amount') as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(amount, '5');
    amount.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const form = document.getElementById('record-transfer-form') as HTMLFormElement;
  act(() => { form.requestSubmit(); });
  // No balances, so the excess warning shows first; confirm.
  act(() => { form.requestSubmit(); });
  expect(add).toHaveBeenCalledTimes(1);
  const arg = add.mock.calls[0][0];
  expect(['B', 'C']).toContain(arg.fromId);
  expect(['B', 'C']).toContain(arg.toId);
  expect(arg.fromId).not.toBe(arg.toId);
});

```

## app/tests/ui/settings.test.ts

```ts
// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../src/data/db';
import { getSetting, setSetting } from '../../src/data/repo';
import i18n from '../../src/i18n';
import { getSnapshot, loadSettings, setLanguage, setTheme } from '../../src/ui/settings/settingsStore';

const html = () => document.documentElement;

function mockColorScheme(light: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('light') ? light : !light,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('settings store', () => {
  it('defaults to Arabic, RTL and auto theme (dark when the system is dark)', async () => {
    mockColorScheme(false);
    await loadSettings();
    expect(getSnapshot()).toMatchObject({ language: 'ar', theme: 'auto' });
    expect(html().lang).toBe('ar');
    expect(html().dir).toBe('rtl');
    expect(html().dataset.theme).toBe('dark');
    expect(i18n.language).toBe('ar');
  });

  it('switching language flips lang/dir immediately and persists', async () => {
    await loadSettings();
    const p = setLanguage('en');
    expect(html().lang).toBe('en');
    expect(html().dir).toBe('ltr');
    expect(i18n.language).toBe('en');
    await p;
    expect(await getSetting('language')).toBe('en');
    await setLanguage('ar');
    expect(html().dir).toBe('rtl');
  });

  it('theme: explicit values apply directly, auto follows prefers-color-scheme', async () => {
    mockColorScheme(true);
    await loadSettings();
    expect(html().dataset.theme).toBe('light');
    await setTheme('dark');
    expect(html().dataset.theme).toBe('dark');
    expect(await getSetting('theme')).toBe('dark');
    await setTheme('light');
    expect(html().dataset.theme).toBe('light');
  });

  it('loads persisted values and ignores invalid ones', async () => {
    await setSetting('language', 'en');
    await setSetting('theme', 'light');
    await loadSettings();
    expect(getSnapshot()).toMatchObject({ language: 'en', theme: 'light' });
    expect(html().dir).toBe('ltr');
    await setSetting('language', 'fr');
    await setSetting('theme', 'neon');
    await loadSettings();
    expect(getSnapshot()).toMatchObject({ language: 'ar', theme: 'auto' });
  });
});

describe('boot mirror', () => {
  it('seeds the initial state and i18n language from localStorage before IndexedDB loads', async () => {
    localStorage.setItem('hesba.boot', JSON.stringify({ language: 'en', theme: 'light' }));
    vi.resetModules();
    const store = await import('../../src/ui/settings/settingsStore');
    const freshI18n = (await import('../../src/i18n')).default;
    expect(store.getSnapshot()).toEqual({ language: 'en', theme: 'light' });
    expect(freshI18n.language).toBe('en');
  });

  it('ignores a corrupt mirror', async () => {
    localStorage.setItem('hesba.boot', '{not json');
    vi.resetModules();
    const store = await import('../../src/ui/settings/settingsStore');
    expect(store.getSnapshot()).toEqual({ language: 'ar', theme: 'auto' });
  });
});

```

## app/tests/ui/sheet.test.tsx

```tsx
// @vitest-environment jsdom
import { act, useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import '../../src/i18n';
import { Sheet } from '../../src/ui/components/Sheet';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

let bump: () => void = () => {};
function Parent() {
  const [n, setN] = useState(0);
  useEffect(() => {
    bump = () => setN((x) => x + 1);
  }, []);
  // A new inline onClose on every render, like the real callers.
  return (
    <Sheet open onClose={() => {}} title={`t${n}`}>
      <input data-testid="field" />
    </Sheet>
  );
}

it('keeps focus in an input when the parent re-renders with a new inline onClose', () => {
  act(() => root.render(<Parent />));
  const input = document.querySelector<HTMLInputElement>('[data-testid="field"]')!;
  input.focus();
  expect(document.activeElement).toBe(input);
  act(() => bump());
  act(() => bump());
  expect(document.activeElement).toBe(input);
});

```

## app/tests/ui/update.test.ts

```ts
import { describe, expect, it, vi } from 'vitest';
import { applyUpdate, postponeUpdate, setUpdateReady, subscribeUpdate, updateReady } from '../../src/ui/update/updateState';

describe('update state', () => {
  it('reports a waiting version, hides on Later, and Update now activates it', async () => {
    const seen: boolean[] = [];
    const off = subscribeUpdate(() => seen.push(updateReady()));
    expect(updateReady()).toBe(false);
    const activate = vi.fn(async () => {});
    setUpdateReady(activate);
    expect(updateReady()).toBe(true);
    postponeUpdate();
    expect(updateReady()).toBe(false);
    expect(activate).not.toHaveBeenCalled();
    setUpdateReady(activate);
    await applyUpdate();
    expect(activate).toHaveBeenCalledTimes(1);
    expect(updateReady()).toBe(false);
    off();
    expect(seen).toEqual([true, false, true, false]);
  });
});

```

## app/tsconfig.app.json

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.app.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023", "DOM"],
    "module": "esnext",
    "types": ["vite/client", "node", "vite-plugin-pwa/client"],
    "allowArbitraryExtensions": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,

    /* Bundler mode */
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",

    /* Linting */
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src", "tests"]
}

```

## app/tsconfig.json

```json
{
  "files": [],
  "references": [
    { "path": "./tsconfig.app.json" },
    { "path": "./tsconfig.node.json" }
  ]
}

```

## app/tsconfig.node.json

```json
{
  "compilerOptions": {
    "tsBuildInfoFile": "./node_modules/.tmp/tsconfig.node.tsbuildinfo",
    "target": "es2023",
    "lib": ["ES2023"],
    "types": ["node"],
    "skipLibCheck": true,

    /* Bundler mode */
    "module": "nodenext",
    "allowImportingTsExtensions": true,
    "verbatimModuleSyntax": true,
    "moduleDetection": "force",
    "noEmit": true,

    /* Linting */
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "erasableSyntaxOnly": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["vite.config.ts"]
}

```

## app/vite.config.ts

```ts
import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

const isVitest = Boolean(process.env.VITEST)

/** Shown in Settings: "V 1.0" from package.json (raise it there for each release), and the build time. */
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
const APP_VERSION = pkg.version.split('.').slice(0, 2).join('.')
const BUILD_TIME = Date.now()

// https://vite.dev/config/
export default defineConfig({
  base: '/hesba/',
  define: { __APP_VERSION__: JSON.stringify(APP_VERSION), __BUILD_TIME__: JSON.stringify(BUILD_TIME) },
  build: {
    rolldownOptions: {
      output: {
        // Split stable vendor code from app code (better caching across app updates).
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/ },
            { name: 'vendor', test: /node_modules[\\/]/ },
          ],
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    // The PWA plugin only matters for dev/build; keep it out of unit tests.
    !isVitest &&
      VitePWA({
        // 'prompt': a new version waits until the user taps "Update now" (src/ui/update), never
        // reloading under someone typing an expense. We register the worker ourselves.
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: ['favicon.ico', 'icons/apple-touch-icon-v2.png', 'icons/favicon-32-v2.png'],
        manifest: {
          name: 'Hesba',
          short_name: 'حسبة',
          description: 'تقسيم مصاريف الرحلات المشتركة بالتساوي',
          lang: 'ar',
          dir: 'rtl',
          theme_color: '#ff5e7a',
          background_color: '#17110f',
          display: 'standalone',
          orientation: 'portrait',
          start_url: './',
          scope: './',
          icons: [
            { src: 'icons/icon-192-v2.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/maskable-512-v2.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // Precache the app shell and the bundled IBM Plex Sans Arabic files (Arabic + Latin subsets,
          // woff2) so it works offline. Other subsets (Cyrillic...) are never needed for our text.
          globPatterns: [
            '**/*.{js,css,html,png,ico,svg,webmanifest}',
            '**/ibm-plex-sans-arabic-{arabic,latin,latin-ext}-*.woff2',
          ],
          navigateFallback: 'index.html',
        },
      }),
  ],
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
})

```

## export_all_codes.py

```python
#!/usr/bin/env python3
"""Export every source file of Hesba into all_codes.txt and all_codes.md (repo root).

Walks app/src, app/tests, the repo-root files and the app root config files
(extensions: .ts .tsx .css .json .md .py .bat .yml), skipping node_modules,
dist, .git and generated folders. Output is UTF-8 with a deterministic order.
"""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
EXTS = {".ts", ".tsx", ".css", ".json", ".md", ".py", ".bat", ".yml"}
SKIP_DIRS = {"node_modules", "dist", ".git", ".superpowers", "test-results",
             "playwright-report", "dev-dist", "coverage", "assets"}
SKIP_FILES = {"package-lock.json", "all_codes.txt", "all_codes.md"}
LANG = {".ts": "ts", ".tsx": "tsx", ".css": "css", ".json": "json", ".md": "markdown",
        ".py": "python", ".bat": "bat", ".yml": "yaml"}


def wanted(path: Path) -> bool:
    return path.suffix.lower() in EXTS and path.name not in SKIP_FILES


def walk(folder: Path):
    for p in folder.rglob("*"):
        rel_parts = p.relative_to(ROOT).parts
        if any(part in SKIP_DIRS for part in rel_parts[:-1]) or (p.is_dir() and p.name in SKIP_DIRS):
            continue
        if p.is_file() and wanted(p):
            yield p


def collect() -> list[Path]:
    found: set[Path] = set()
    for sub in ("app/src", "app/tests", ".github"):
        d = ROOT / sub
        if d.is_dir():
            found.update(walk(d))
    for base in (ROOT, ROOT / "app"):  # root files and app root config files (not recursive)
        for p in base.iterdir():
            if p.is_file() and wanted(p):
                found.add(p)
    return sorted(found, key=lambda p: p.relative_to(ROOT).as_posix())


def fence_for(text: str) -> str:
    """A backtick fence longer than any run of backticks inside the text."""
    longest = run = 0
    for ch in text:
        run = run + 1 if ch == "`" else 0
        longest = max(longest, run)
    return "`" * max(3, longest + 1)


def main() -> int:
    files = collect()
    txt, md = [], ["# Hesba: all code\n"]
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        text = p.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n")
        txt.append(f"{'=' * 80}\n{rel}\n{'=' * 80}\n{text}\n")
        fence = fence_for(text)
        md.append(f"\n## {rel}\n\n{fence}{LANG[p.suffix.lower()]}\n{text}\n{fence}\n")
    (ROOT / "all_codes.txt").write_text("\n".join(txt), encoding="utf-8", newline="\n")
    (ROOT / "all_codes.md").write_text("".join(md), encoding="utf-8", newline="\n")
    print(f"Exported {len(files)} files to all_codes.txt and all_codes.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())

```
