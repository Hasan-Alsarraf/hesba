# Hesba (حسبة): خطة التنفيذ

> **لمن ينفّذ (Claude Code):** استخدم مهارة `superpowers:executing-plans` (أو `superpowers:subagent-driven-development`) لتنفيذ الخطة مهمة تلو مهمة. الخطوات بصيغة `- [ ]` للتتبع. اقرأ `docs/specs.md` قبل البدء: الخطة مبنية عليها.

**الهدف:** تطبيق ويب قابل للتثبيت (PWA) لتقسيم المصاريف المشتركة بالتساوي بين أفراد مجموعة، يعمل بلا إنترنت ويُزامن مع Google Drive.

**المعمارية:** منطق الحساب كله في `src/core` كدوال نقية بلا واجهة ولا قاعدة بيانات، ومختبر بالكامل. فوقه طبقة بيانات `src/data` (Dexie/IndexedDB + مزامنة Drive)، ثم واجهة React في `src/ui`. الأنصبة والأرصدة تُحسب دائماً من المصاريف والتسويات ولا تُخزَّن.

**التقنيات:** React 19 + TypeScript (strict) + Vite، vite-plugin-pwa، Dexie 4، Tailwind CSS 4، Motion، i18next + react-i18next، ExcelJS، Vitest + fast-check، Playwright، خط IBM Plex Sans Arabic (@fontsource).

**الوثيقة:** `docs/specs.md`

**مكان المشروع:** `C:\Users\Hasan\Desktop\Hesba` (الكود داخل `Hesba\app`). يُفتح في VS Code. Node.js 20 أو أحدث.

## قيود عامة (تنطبق على كل مهمة)
- كل المبالغ أعداد صحيحة بأصغر وحدة (`number` صحيح، لا كسور). يُمنع `parseFloat` على المبالغ خارج `money.ts`.
- منازل العملة: KWD/BHD/OMR/JOD/IQD/LYD/TND = 3، JPY/KRW = 0، غيرها = 2. العملة الافتراضية KWD.
- مفتاح الدولة الافتراضي للهاتف: `+965`.
- كل نص ظاهر للمستخدم يمر عبر i18next (ملفّا `ar.json` و`en.json`). العربية هي اللغة الافتراضية، و`dir` يتبع اللغة.
- لا حذف فعلي للسجلات: `deleted: true`، و`updatedAt` و`rev` يُحدَّثان مع كل تعديل.
- ألوان الاتجاه B (الداكن): الخلفية `#17110f`، البطاقات `#241a17`، الخطوط `#35261f`، النص `#fbefe9`، النص الخافت `#b49d94`، التدرج `#ff5e7a → #ffb066`، السالب `#ff8696`، الموجب `#ffc371`. الفاتح: الخلفية `#fff7f2`، البطاقات `#ffffff`، النص `#2a120a`، مع نفس التدرج.
- احترام `prefers-reduced-motion`.
- نطاق Google الوحيد: `https://www.googleapis.com/auth/drive.appdata`. اسم الملف في Drive: `hesba-data.json`.
- لا تتبع ولا تحليلات خارجية.
- كل Commit ينتهي بأسطر الإسناد المطلوبة في الجلسة.

## نقاط مراجعة خاصة (Review Focus)
1. **إدخال مبالغ بأرقام عربية وفاصلة عربية** مثل `١٢٫٥٠٠`: يجب أن تُقرأ 12500 فلس. ← اختبار في المهمة 1.
2. **تعديل مصروف قديم بعد تسجيل تسويات:** تُعاد الأرصدة ولا يختفي أثر التسويات المسجلة. ← اختبار في المهمة 3.
3. **التعديل على الجهازين بلا إنترنت ثم المزامنة:** لا يضيع تعديل أحدث، والمحذوف لا يعود. ← اختبار في المهمة 5.
4. **فرد يغادر ثم يُضاف مصروف جديد:** لا يظهر ضمن المشاركين الافتراضيين، لكنه يبقى في التسوية. ← اختبار في المهمة 4 والمهمة 8.
5. **أسماء عربية في ملف Excel والتقرير:** تُعرض متصلة وبالاتجاه الصحيح. ← فحص في المهمة 11.

---

### المهمة 0: تجربة تسجيل دخول Google على الآيفون (Spike، كود يُرمى)

**الهدف:** التأكد قبل البناء من أن تسجيل الدخول بـ Google وكتابة ملف في `appDataFolder` وقراءته تعمل من البرنامج المثبّت على شاشة آيفون حسن الرئيسية.

**الملفات:** `spike/drive-test/index.html` (صفحة واحدة) و`spike/drive-test/manifest.webmanifest`.

- [ ] **الخطوة 1:** إرشاد حسن خطوة بخطوة لإنشاء مشروع في Google Cloud Console، وتفعيل Google Drive API، وشاشة الموافقة (External، وضع Testing مع إضافة بريده كمستخدم اختبار)، وإنشاء OAuth Client ID من نوع Web application بمصدر JavaScript المعتمد `https://<github-user>.github.io`. يحفظ حسن الـ Client ID.
- [ ] **الخطوة 2:** إنشاء مستودع GitHub عام `hesba` وتفعيل Pages (من GitHub Actions)، ونشر صفحة الـ Spike على `/hesba/spike/`.
- [ ] **الخطوة 3:** في الصفحة: زر "دخول" يستخدم `google.accounts.oauth2.initTokenClient` بالنطاق أعلاه، وزر "اكتب" يرفع `{"t": Date.now()}` إلى `hesba-data.json` في `appDataFolder` (multipart upload)، وزر "اقرأ" يعرض المحتوى.
- [ ] **الخطوة 4:** يضيف حسن الصفحة إلى الشاشة الرئيسية من Safari ويجرّب: دخول ← كتابة ← قراءة، ثم يغلق التطبيق ويفتحه ويقرأ مجدداً، ثم يقرأ من اللابتوب.
- [ ] **الخطوة 5 (القرار):** إن نجح كل شيء، تبقى المزامنة على Drive. وإن فشلت النافذة المنبثقة داخل التطبيق المثبّت، جرّب `ux_mode` بإعادة توجيه (redirect). وإن بقي الفشل، يُسجَّل القرار في `docs/decisions.md` بالتحول إلى Supabase، ويُعدَّل نقل الملف في المهمة 12 فقط، فدالة الدمج تبقى كما هي.

---

### المهمة 1: إعداد المشروع وأدوات المبالغ

**الملفات:**
- إنشاء: `app/` (Vite React-TS)، `app/src/core/money.ts`، `app/src/core/types.ts`
- اختبار: `app/tests/core/money.test.ts`
- إنشاء: `Hesba/.gitignore`، `Hesba/README.md`

**الواجهات (Produces):**
```ts
// types.ts
export type Id = string;
export interface Base { id: Id; updatedAt: number; rev: number; deleted: boolean }
export interface Group extends Base { name: string; icon: string; color: string; currency: string; createdAt: number; archivedAt?: number }
export interface Member extends Base { groupId: Id; name: string; phone?: string; joinOrder: number; joinedAt: number; leftAt?: number }
export interface Expense extends Base { groupId: Id; seq: number; payerId: Id; amountMinor: number; description: string; category: Category; occurredAt: number; forAll: boolean; participantIds: Id[] }
export interface Settlement extends Base { groupId: Id; fromId: Id; toId: Id; amountMinor: number; occurredAt: number; note?: string }
export type Category = 'food'|'lodging'|'transport'|'fuel'|'groceries'|'activities'|'other';
// money.ts
export function currencyDecimals(code: string): number;
export function parseAmount(input: string, currency: string): number | null; // null إن كان غير صالح أو ≤ 0
export function formatAmount(minor: number, currency: string, locale: 'ar'|'en'): string;
```

- [ ] **الخطوة 1:** `npm create vite@latest app -- --template react-ts`، ثم تثبيت التبعيات المذكورة في رأس الخطة، وVitest، وضبط `strict: true`. ثم `git init` في `Hesba`.
- [ ] **الخطوة 2: اختبارات فاشلة**
```ts
test('KWD has 3 decimals', () => expect(currencyDecimals('KWD')).toBe(3));
test('USD has 2, JPY 0', () => { expect(currencyDecimals('USD')).toBe(2); expect(currencyDecimals('JPY')).toBe(0); });
test('parses latin', () => expect(parseAmount('12.5', 'KWD')).toBe(12500));
test('parses arabic digits and separator', () => expect(parseAmount('١٢٫٥٠٠', 'KWD')).toBe(12500));
test('parses comma decimal', () => expect(parseAmount('3,25', 'USD')).toBe(325));
test('rejects too many decimals', () => expect(parseAmount('1.2345', 'KWD')).toBeNull());
test('rejects zero/negative/garbage', () => { ['0','-5','abc','',' '].forEach(s => expect(parseAmount(s,'KWD')).toBeNull()); });
test('formats', () => expect(formatAmount(12500, 'KWD', 'en')).toBe('12.500 KWD'));
```
- [ ] **الخطوة 3:** تشغيل `npx vitest run tests/core/money.test.ts`. المتوقع: فشل.
- [ ] **الخطوة 4:** التنفيذ. يحوّل `parseAmount` الأرقام العربية والهندية إلى لاتينية، ويقبل `.` و`٫` و`,` فاصلاً عشرياً، ويحسب بالنص (فصل الجزء الصحيح والعشري وإكمال الأصفار)، لا بـ `parseFloat`. ويستخدم `formatAmount` القيمة `Intl.NumberFormat` بـ `minimumFractionDigits = decimals`، ويضيف رمز العملة نصياً (`د.ك` للعربية في KWD، والرمز ISO لغيرها).
- [ ] **الخطوة 5:** تشغيل الاختبارات. المتوقع: نجاح.
- [ ] **الخطوة 6:** Commit: `feat(core): money utilities and domain types`

---

### المهمة 2: تقسيم المصروف

**الملفات:** إنشاء `app/src/core/split.ts`. اختبار `app/tests/core/split.test.ts`.

**الواجهات:**
- Consumes: `Expense`, `Member` (المهمة 1)
- Produces: `export function splitExpense(e: Pick<Expense,'amountMinor'|'seq'|'participantIds'>, memberOrder: Id[]): Map<Id, number>`. تُرتَّب `participantIds` حسب ترتيبها في `memberOrder` (ترتيب الانضمام) قبل التوزيع.

- [ ] **الخطوة 1: اختبارات فاشلة**
```ts
test('even split', () => { /* 120000 على 4 → 30000 لكل واحد */ });
test('remainder rotates by seq', () => {
  // A=100، 3 مشاركين [a,b,c]: الأساس 33، الباقي 1
  // seq=0 → a يأخذ 34؛ seq=1 → b؛ seq=2 → c؛ seq=3 → a
});
test('remainder 2 of 3 with seq=2 → c and a get +1', () => {});
test('order follows memberOrder, not participantIds order', () => {});
test('property: shares sum to amount and differ by at most 1', () => {
  fc.assert(fc.property(fc.integer({min:1,max:10_000_000}), fc.integer({min:1,max:30}), fc.nat(), (A,n,seq) => {
    const ids = Array.from({length:n},(_,i)=>'m'+i);
    const s = [...splitExpense({amountMinor:A,seq,participantIds:ids}, ids).values()];
    return s.reduce((x,y)=>x+y,0)===A && Math.max(...s)-Math.min(...s)<=1;
  }));
});
test('throws on empty participants', () => {});
```
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ: `base = Math.floor(A/n)` و`r = A % n`. يأخذ المشاركون ذوو الفهارس `(seq + k) % n` حيث `k = 0..r-1` فلساً إضافياً.
- [ ] **الخطوة 4:** تشغيل الاختبارات. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(core): equal split with rotating remainder`

---

### المهمة 3: الأرصدة والتسوية

**الملفات:** إنشاء `app/src/core/balances.ts` و`app/src/core/settle.ts`. اختبار `app/tests/core/balances.test.ts` و`settle.test.ts`.

**الواجهات:**
- Consumes: `splitExpense` (المهمة 2)
- Produces:
```ts
export interface MemberBalance { memberId: Id; paid: number; share: number; sent: number; received: number; net: number }
export function computeBalances(members: Member[], expenses: Expense[], settlements: Settlement[]): MemberBalance[]; // يتجاهل deleted
export interface Transfer { fromId: Id; toId: Id; amountMinor: number }
export function suggestTransfers(balances: MemberBalance[], memberOrder: Id[]): Transfer[];
```
`net = paid − share + sent − received`. من أرسل تسوية ينقص ما عليه، ومن استلمها ينقص ما له. وبذلك يصير net الموجب = له، والسالب = عليه.

- [ ] **الخطوة 1: اختبارات فاشلة**
```ts
test('sample trip from mockup', () => {
  // حسن 120.000 للجميع، أحمد 48.500 للجميع، علي 15.000 (حسن،أحمد،علي)، محمد 22.000 للجميع
  // المتوقع: الصافي مجموعه 0 ولكل فرد قيمة محددة تُحسب يدوياً ويُثبَّت في الاختبار
});
test('net sums to zero (property, random groups/expenses/settlements)', () => {});
test('deleted expenses ignored', () => {});
test('settlement moves net toward zero', () => { /* علي عليه 37625، يرسل 37625 لحسن → صافي علي 0 */ });
test('editing old expense after settlement keeps settlement effect', () => {}); // نقطة المراجعة 2
test('suggestTransfers clears all balances with ≤ n-1 transfers (property)', () => {});
test('suggestTransfers deterministic on ties (joinOrder)', () => {});
test('no transfers when all zero', () => {});
```
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ: `suggestTransfers` خوارزمية جشعة تطابق أكبر دائن مع أكبر مدين وتحوّل `min(credit, debt)`. عند التساوي يُرتَّب حسب `memberOrder`.
- [ ] **الخطوة 4:** تشغيل الاختبارات. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(core): balances and settle-up suggestions`

---

### المهمة 4: الانضمام والمغادرة

**الملفات:** إنشاء `app/src/core/membership.ts`. اختبار `app/tests/core/membership.test.ts`.

**الواجهات:**
```ts
export function activeMembers(members: Member[], at: number): Member[]; // joinedAt ≤ at و(leftAt غير موجود أو > at) وغير محذوف
export function defaultParticipants(members: Member[], at: number): Id[];
export function joinFromStartImpact(expenses: Expense[], newMemberId: Id): { affected: Expense[]; updated: Expense[] }; // يضيفه لكل forAll && !deleted
export function canHardDelete(memberId: Id, expenses: Expense[], settlements: Settlement[]): boolean;
```
- [ ] **الخطوة 1: اختبارات فاشلة:** فرد غادر لا يظهر في `defaultParticipants` بعد `leftAt` لكنه يظهر قبلها؛ و`joinFromStartImpact` لا يمس المصاريف ذات `forAll=false` ولا المحذوفة، ويرفع `rev` ويحدّث `updatedAt` للمعدَّلة؛ و`canHardDelete` يعيد false إن كان الفرد دافعاً أو مشاركاً أو طرفاً في تسوية.
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ.
- [ ] **الخطوة 4:** تشغيل الاختبارات. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(core): membership join/leave rules`

---

### المهمة 5: دمج النسخ (أساس المزامنة)

**الملفات:** إنشاء `app/src/core/merge.ts`. اختبار `app/tests/core/merge.test.ts`.

**الواجهات:**
```ts
export interface Snapshot { schema: 1; groups: Group[]; members: Member[]; expenses: Expense[]; settlements: Settlement[]; exportedAt: number }
export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot;
```
القاعدة لكل سجل بنفس `id`: يفوز الأعلى `updatedAt`، ثم الأعلى `rev` عند التساوي، ثم الأكبر نصياً في `JSON.stringify` لضمان الحتمية.

- [ ] **الخطوة 1: اختبارات فاشلة:** الدمج تبادلي (`merge(a,b)` = `merge(b,a)`)، وثابت (`merge(a,a)` = a)، وتجميعي (اختبارات خصائص بـ fast-check)؛ وسجل حُذف في أحد الطرفين بتاريخ أحدث يبقى محذوفاً (نقطة المراجعة 3)؛ وسجلات جديدة من الطرفين تجتمع؛ ورفض `schema` غير معروف برمي خطأ.
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ.
- [ ] **الخطوة 4:** تشغيل الاختبارات. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(core): record-level snapshot merge`

---

### المهمة 6: قاعدة البيانات المحلية

**الملفات:** إنشاء `app/src/data/db.ts` و`app/src/data/repo.ts`. اختبار `app/tests/data/repo.test.ts` (باستخدام `fake-indexeddb`).

**الواجهات:**
```ts
// db.ts: Dexie باسم 'hesba'، الجداول: groups, members(groupId), expenses(groupId,seq), settlements(groupId), settings
export const repo: {
  createGroup(input: {name:string; icon:string; color:string; currency:string}): Promise<Group>;
  updateGroup(id: Id, patch: Partial<Group>): Promise<void>;   // يمنع تغيير currency إن وُجد مصروف
  addMember(groupId: Id, input:{name:string; phone?:string}, mode:'now'|'fromStart'): Promise<Member>;
  leaveMember(id: Id, at: number): Promise<void>; rejoinMember(id: Id): Promise<void>;
  deleteMember(id: Id): Promise<void>;                            // يرمي إن canHardDelete=false
  saveExpense(input: Omit<Expense, keyof Base|'seq'> & {id?: Id}): Promise<Expense>; // seq = max+1 عند الإنشاء
  deleteExpense(id: Id): Promise<void>; restoreExpense(id: Id): Promise<void>;
  addSettlement(input: Omit<Settlement, keyof Base>): Promise<Settlement>; deleteSettlement(id: Id): Promise<void>;
  exportSnapshot(): Promise<Snapshot>; importSnapshot(s: Snapshot): Promise<void>; // import = merge ثم كتابة
};
export function normalizePhone(raw: string): string; // يضيف +965 إن لم يبدأ بـ + أو 00، ويحذف المسافات
```
كل كتابة تمر بدالة `touch()` التي تضبط `updatedAt = Date.now()` و`rev += 1`، وتطلق حدث `hesba:changed` (تستخدمه المزامنة).

- [ ] **الخطوة 1: اختبارات فاشلة:** إنشاء مجموعة ثم تغيير عملتها بعد مصروف يرمي خطأ؛ و`addMember(...,'fromStart')` يحدّث المصاريف forAll؛ و`deleteMember` لفرد له مصروف يرمي خطأ؛ و`deleteExpense` ثم `restoreExpense` يعيده؛ و`seq` يتزايد؛ و`normalizePhone('5555 1234')` = `'+96555551234'`؛ و`exportSnapshot` ثم `importSnapshot` على قاعدة فارغة يعيد نفس البيانات.
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ.
- [ ] **الخطوة 4:** تشغيل الاختبارات. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(data): local IndexedDB repository`

---

### المهمة 7: هيكل الواجهة، الثيم، اللغتان، PWA

**الملفات:** إنشاء `app/src/ui/App.tsx` و`app/src/ui/theme.css` و`app/src/ui/components/` (`Card`, `Sheet`, `Avatar`, `Tabs`, `Fab`, `Toast`) و`app/src/i18n/{index.ts,ar.json,en.json}` و`app/src/ui/settings/SettingsPage.tsx`. تعديل `vite.config.ts` (PWA: الاسم `Hesba`، الاسم المختصر `حسبة`، `theme_color #ff5e7a`، `background_color #17110f`، `display: standalone`، والأيقونات 192/512/maskable مولّدة من `Hesba.ico` الأصلية بتصميم الدائرة المقسّمة، و`base: '/hesba/'`).

**الواجهات:**
- Produces: `useSettings()` تعيد `{language, theme, setLanguage, setTheme}` محفوظة في جدول `settings`. وموجّه بسيط (react-router بنمط hash) بالمسارات: `/`، `/g/:id/(expenses|balances|settle)`، `/g/:id/members`، `/g/:id/report`، `/settings`، `/guide`.

- [ ] **الخطوة 1:** متغيرات CSS للثيمين بالقيم في "قيود عامة"، وتبديل `data-theme` على `<html>`، و`dir`/`lang` حسب اللغة.
- [ ] **الخطوة 2:** مكونات أساسية بحركات Motion: انتقال الصفحات (fade + slide 14px، مدة 0.35s)، ودخول عناصر القوائم بتتابع (70ms)، و`Sheet` منزلقة من الأسفل بنابض، و`Fab` تدور 90° عند الضغط. كل ذلك يتوقف عند `prefers-reduced-motion`.
- [ ] **الخطوة 3:** صفحة الإعدادات: اللغة (عربي/English)، والثيم (داكن/فاتح/تلقائي).
- [ ] **الخطوة 4: فحص:** `npm run dev`، والتبديل بين اللغتين يقلب الاتجاه فوراً، والثيم يتبدل، و`npm run build` ينجح ويولّد `manifest.webmanifest` و`sw.js`.
- [ ] **الخطوة 5:** Commit: `feat(ui): app shell, theme B, i18n, PWA`

---

### المهمة 8: المجموعات والأفراد

**الملفات:** إنشاء `app/src/ui/groups/{GroupsPage,GroupForm}.tsx` و`app/src/ui/members/{MembersPage,MemberForm,JoinModeDialog}.tsx`. اختبار `app/tests/e2e/groups.spec.ts` (Playwright).

- [ ] **الخطوة 1: اختبار e2e فاشل:** إنشاء مجموعة "رحلة الشاليه" بـ KWD؛ وإضافة 4 أفراد؛ وإضافة خامس يُظهر حوار "من الآن / من البداية" مع عدد المصاريف المتأثرة؛ والمغادرة تُظهر الفرد بشارة "غادر" وزر "إعادة"؛ ومحاولة حذف فرد له مصروف تُظهر رسالة تقترح المغادرة.
- [ ] **الخطوة 2:** تشغيل `npx playwright test groups`. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ: بطاقات المجموعات بتدرج B (النشطة ثم المؤرشفة)، ونموذج المجموعة (الاسم، الأيقونة من 12 رمزاً، العملة من قائمة KWD أولاً ثم SAR, AED, QAR, BHD, OMR, USD, EUR, GBP, TRY, EGP, JOD)، والعملة مقفلة بعد أول مصروف.
- [ ] **الخطوة 4:** تشغيل الاختبار. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(ui): groups and members`

---

### المهمة 9: المصاريف

**الملفات:** إنشاء `app/src/ui/expenses/{ExpensesTab,ExpenseSheet,AmountPad,ParticipantPicker}.tsx`. اختبار `app/tests/e2e/expenses.spec.ts`.

- [ ] **الخطوة 1: اختبار e2e فاشل:** إضافة مصروف 120.000 بدفع "حسن" للجميع، فتُظهر المعاينة 30.000 لكل فرد؛ وإلغاء "محمد" من المشاركين يحدّث المعاينة إلى 40.000؛ ومبلغ صفر يمنع الحفظ ويهتز الحقل؛ وإلغاء كل المشاركين يمنع الحفظ؛ والحذف يُظهر Toast "تراجع" لمدة 5 ثوانٍ يعيد المصروف؛ وفرد غادر لا يظهر محدداً افتراضياً (نقطة المراجعة 4)؛ وإدخال `١٢٫٥` يُقبل.
- [ ] **الخطوة 2:** تشغيل الاختبار. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ: لوحة أرقام كبيرة مناسبة لليد الواحدة، والدافع كصور رمزية أفقية، والتصنيف بأيقونات، والتاريخ الافتراضي الآن. `forAll = true` إذا كانت قائمة المشاركين تساوي `defaultParticipants`. القائمة مجمّعة حسب اليوم، والبطاقة العلوية تعرض الإجمالي ونصيب الفرد التقريبي.
- [ ] **الخطوة 4:** تشغيل الاختبار. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(ui): expenses add/edit/delete/undo`

---

### المهمة 10: الأرصدة والتسوية وواتساب

**الملفات:** إنشاء `app/src/ui/balances/BalancesTab.tsx` و`app/src/ui/settle/{SettleTab,RecordTransferDialog}.tsx` و`app/src/core/whatsapp.ts`. اختبار `app/tests/core/whatsapp.test.ts` و`app/tests/e2e/settle.spec.ts`.

**الواجهات:**
```ts
export function memberMessage(groupName: string, b: MemberBalance, transfers: Transfer[], names: Map<Id,string>, currency: string, lang: 'ar'|'en'): string;
export function groupSummaryMessage(...same inputs for all...): string;
export function waLink(phone: string | undefined, text: string): string; // https://wa.me/<digits>?text=... أو https://wa.me/?text=... بلا رقم
```
- [ ] **الخطوة 1: اختبارات فاشلة:** `waLink('+96555551234','مرحبا')` يبدأ بـ `https://wa.me/96555551234?text=` والنص مرمّز URL؛ ورسالة الفرد تتضمن ما دفعه ونصيبه وما له أو عليه ولمن يحوّل وكم؛ وفي e2e: تبويب التسوية يُظهر 3 تحويلات لبيانات النموذج، و"تم التحويل" يسجّل تسوية ويختفي السطر، وتحويل أكبر من المستحق يُظهر تحذيراً قبل الحفظ.
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ: أشرطة الأرصدة تمتد بحركة (0.8s)، وزر واتساب بجانب كل فرد، وزر "مشاركة الملخص". التسويات المسجلة تظهر في قسم "تحويلات تمت" مع إمكانية الحذف.
- [ ] **الخطوة 4:** تشغيل الاختبارات. المتوقع: نجاح.
- [ ] **الخطوة 5:** Commit: `feat(ui): balances, settle-up, WhatsApp messages`

---

### المهمة 11: التصدير (Excel وPDF)

**الملفات:** إنشاء `app/src/export/excel.ts` و`app/src/ui/report/ReportPage.tsx` و`app/src/ui/report/print.css`. اختبار `app/tests/export/excel.test.ts`.

**الواجهات:** `export async function buildWorkbook(group: Group, members: Member[], expenses: Expense[], settlements: Settlement[], lang:'ar'|'en'): Promise<Blob>` بأربع أوراق: المصاريف، الأرصدة، التسوية المقترحة والمنفذة، الأفراد. اسم الملف: `Hesba-<اسم المجموعة>-<YYYY-MM-DD>.xlsx`.

- [ ] **الخطوة 1: اختبارات فاشلة:** قراءة الملف الناتج بـ ExcelJS: 4 أوراق؛ و`views[0].rightToLeft === true` للعربية؛ والمبالغ أرقام (لا نص) بتنسيق `0.000` لـ KWD؛ وصف الإجمالي يساوي مجموع المصاريف؛ ومجموع عمود الصافي = 0.
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ. صفحة التقرير بتنسيق A4 للطباعة (رأس بتدرج B، جداول، تاريخ التصدير)، وزر "حفظ PDF" يستدعي `window.print()`. على الآيفون تُحفظ PDF من نافذة المشاركة، ويُكتب ذلك في الدليل. التنزيل على الآيفون عبر `navigator.share({files})` إن توفر، وإلا رابط تنزيل.
- [ ] **الخطوة 4:** تشغيل الاختبارات، ثم **فحص يدوي** (نقطة المراجعة 5): فتح ملف Excel في Excel على ويندوز، والتقرير في Edge ← طباعة ← PDF. الأسماء العربية متصلة وصحيحة الاتجاه.
- [ ] **الخطوة 5:** Commit: `feat(export): Excel workbook and printable PDF report`

---

### المهمة 12: المزامنة مع Google Drive والنسخ الاحتياطي

**الملفات:** إنشاء `app/src/data/drive.ts` و`app/src/data/sync.ts` و`app/src/ui/settings/SyncSection.tsx` و`app/src/ui/components/SyncBadge.tsx`. اختبار `app/tests/data/sync.test.ts` (بنقل Drive وهمي).

**الواجهات:**
```ts
export interface RemoteStore { read(): Promise<Snapshot | null>; write(s: Snapshot): Promise<void> }
export function createDriveStore(clientId: string, getToken: () => Promise<string>): RemoteStore; // drive.appdata، ملف hesba-data.json
export type SyncState = 'idle'|'syncing'|'ok'|'offline'|'needsLogin'|'error';
export function createSync(store: RemoteStore, repo: typeof import('./repo').repo): { syncNow(): Promise<void>; state$: Subscribable<SyncState> };
```
تدفق `syncNow`: `local = repo.exportSnapshot()` ← `remote = store.read()` ← `merged = mergeSnapshots(local, remote ?? empty)` ← `repo.importSnapshot(merged)` ← `store.write(merged)`. تُستدعى عند الفتح، وبعد `hesba:changed` بتأخير 3 ثوانٍ، وعند عودة الإنترنت (`online`)، وبالزر اليدوي. الـ Client ID في `app/.env` باسم `VITE_GOOGLE_CLIENT_ID` (ليس سراً، لكنه خارج الكود).

- [ ] **الخطوة 1: اختبارات فاشلة:** جهازان (قاعدتان وهميتان) يعدّلان سجلات مختلفة بلا اتصال ثم يزامنان، فتجتمع التعديلات في الطرفين؛ وسجل حُذف في جهاز يبقى محذوفاً في الآخر؛ وانقطاع الشبكة يجعل الحالة `offline` ولا يغيّر البيانات المحلية؛ وخطأ 401 يجعلها `needsLogin`.
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ، ومعه قسم الإعدادات: دخول/خروج Google، وآخر مزامنة، و"تصدير نسخة كاملة" (JSON عبر المشاركة أو التنزيل)، و"استيراد نسخة" (يدمج ولا يمسح).
- [ ] **الخطوة 4:** تشغيل الاختبارات، ثم **فحص يدوي:** مصروف من الآيفون يظهر على اللابتوب بعد فتح البرنامج.
- [ ] **الخطوة 5:** Commit: `feat(sync): Google Drive appData sync and manual backup`

---

### المهمة 13: القفل بالرقم السري ودليل المستخدم

**الملفات:** إنشاء `app/src/core/pin.ts` و`app/src/ui/lock/LockScreen.tsx` و`app/src/guide/{GuidePage.tsx,ar.md,en.md}`. اختبار `app/tests/core/pin.test.ts`.

**الواجهات:** `hashPin(pin: string, salt?: Uint8Array): Promise<{hash: string; salt: string}>` و`verifyPin(pin: string, stored: {hash;salt}): Promise<boolean>` عبر WebCrypto PBKDF2-SHA256 بـ 150000 تكرار.

- [ ] **الخطوة 1: اختبارات فاشلة:** الرقم الصحيح يتحقق والخاطئ لا، والتجزئة ليست الرقم نفسه.
- [ ] **الخطوة 2:** تشغيل الاختبارات. المتوقع: فشل.
- [ ] **الخطوة 3:** التنفيذ: قفل عند الفتح وبعد دقيقتين في الخلفية (`visibilitychange`). عند "نسيت الرقم": مع Google مسجّل يكفي إعادة الدخول لمسح الرقم. وبدونه تحذير صريح بأن المسح يحذف البيانات المحلية إن لم تكن لها نسخة.
- [ ] **الخطوة 4:** **الدليل** بأقسام: البدء وتثبيت البرنامج (آيفون Safari ← مشاركة ← إضافة للشاشة الرئيسية، وويندوز Edge ← تثبيت)، وإنشاء مجموعة، والأفراد (انضمام من الآن أو البداية، ومغادرة)، وإضافة مصروف وتحديد المشاركين، وكيف يُحسب الفلس الزائد، والأرصدة، والتسوية وتسجيل التحويل، وواتساب، والتصدير، والمزامنة والنسخ الاحتياطي، والقفل، والأسئلة الشائعة. زر "دليل المستخدم" ظاهر في الشريط العلوي.
- [ ] **الخطوة 5:** تشغيل الاختبارات. المتوقع: نجاح. ثم Commit: `feat: PIN lock and user guide`

---

### المهمة 14: التغليف والنشر والأدوات

**الملفات:** إنشاء `Hesba/export_all_codes.py` و`Hesba/Build-Installer.bat` و`.github/workflows/deploy.yml` و`app/tests/e2e/full-trip.spec.ts`.

- [ ] **الخطوة 1: اختبار e2e شامل:** رحلة كاملة: 4 أفراد، و8 مصاريف (منها مصروف لثلاثة فقط)، وانضمام فرد خامس من البداية، ومغادرة فرد، وتسجيل كل التحويلات المقترحة، فتنتهي كل الأرصدة صفراً، وينجح تصدير Excel.
- [ ] **الخطوة 2:** `export_all_codes.py`: يمشي على `app/src` و`app/tests` والملفات الجذرية (`.ts .tsx .css .json .md .py .bat .yml`)، ويتجاهل `node_modules dist .git`، ويكتب `all_codes.txt` و`all_codes.md` في الجذر، لكل ملف المسار النسبي ثم المحتوى (في md داخل كتلة كود بلغة الامتداد). فحص: التشغيل ينتج الملفين ويحتويان `src/core/split.ts`.
- [ ] **الخطوة 3:** `Build-Installer.bat`، بنقرة واحدة: يتحقق من وجود Node وgit، ثم `npm ci` ← `npm test` ← `npx playwright test` (يتوقف عند أي فشل برسالة عربية واضحة) ← `npm run build` ← `python export_all_codes.py` ← `git add/commit/push` إلى `main` (يطلق `deploy.yml` لنشر `app/dist` على GitHub Pages) ← يفتح رابط البرنامج في المتصفح، وينشئ اختصار `Hesba.url` على سطح المكتب بأيقونة `Hesba.ico`.
- [ ] **الخطوة 4:** `deploy.yml`: يعمل عند push إلى main، ويبني في `app` وينشر بـ `actions/deploy-pages`.
- [ ] **الخطوة 5:** **تحقق نهائي:** تشغيل `Build-Installer.bat`، وفتح الرابط على الآيفون وتثبيته، وإدخال مصروف بلا إنترنت (وضع الطيران) ثم إعادة الاتصال والتأكد من وصوله للابتوب.
- [ ] **الخطوة 6:** Commit: `chore: build, deploy, code export`

---

## تغطية الوثيقة (مراجعة ذاتية)
| بند في الوثيقة | المهمة |
|---|---|
| المجموعات والعملة المقفلة | 6، 8 |
| الأفراد: إضافة من الآن/البداية، مغادرة، حذف | 4، 6، 8 |
| المصروف والمشاركون والدفع عن الغير | 2، 9 |
| الفلس الزائد بالدور | 2 |
| الأرصدة والتسوية وتسجيل التحويلات | 3، 10 |
| واتساب | 10 |
| Excel وPDF | 11 |
| الحفظ المحلي والعمل بلا إنترنت | 6، 7، 14 |
| مزامنة Drive والنسخ اليدوي | 0، 5، 12 |
| الاتجاه B، داكن/فاتح، عربي/إنجليزي، حركات | 7 |
| دليل المستخدم | 13 |
| القفل بالرقم السري | 13 |
| الحالات الاستثنائية (جدول 8) | 1، 4، 6، 9، 10، 12، 13 |
| export_all_codes.py وBuild-Installer.bat والاختبارات | 14 |
