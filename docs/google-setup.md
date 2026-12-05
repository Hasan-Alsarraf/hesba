# إعداد Google وGitHub للتجربة (المهمة 0)

هذه خطوات يقوم بها حسن بنفسه (حوالي 15 دقيقة). استبدل `<github-user>` باسم حسابك في GitHub.

## أ. مستودع GitHub وصفحات GitHub Pages
1. ادخل github.com ← **New repository** ← الاسم `hesba` ← **Public** ← Create.
2. من المستودع: **Settings ← Pages ← Source: GitHub Actions**.
3. اربط المجلد المحلي بالمستودع (من PowerShell داخل `Hesba`):
   `git remote add origin https://github.com/<github-user>/hesba.git`
4. ملف النشر `.github/workflows/deploy.yml` (يُنشأ في المهمة 14) ينشر البرنامج على `https://<github-user>.github.io/hesba/` وصفحة التجربة على `/hesba/spike/`.

## ب. مشروع Google Cloud
1. افتح console.cloud.google.com ← أعلى الصفحة: **Select a project ← New Project** ← الاسم `Hesba` ← Create.
2. **APIs & Services ← Library** ← ابحث `Google Drive API` ← **Enable**.
3. **APIs & Services ← OAuth consent screen** (أو Google Auth Platform ← Branding):
   - User type: **External**، اسم التطبيق `Hesba`، بريد الدعم بريدك.
   - **Audience / Test users ← Add users** ← أضف بريدك في Gmail. اترك الحالة **Testing**.
   - **Data access ← Add scopes** ← أضف `.../auth/drive.appdata` فقط.
4. **Credentials ← Create credentials ← OAuth client ID**:
   - Application type: **Web application**، الاسم `Hesba Web`.
   - **Authorized JavaScript origins:** `https://<github-user>.github.io` و`http://localhost:5173`
   - **Authorized redirect URIs:** `https://<github-user>.github.io/hesba/spike/` (لخيار إعادة التوجيه).
   - Create ← انسخ **Client ID** واحفظه. ضعه لاحقاً في `app/.env` بالسطر:
     `VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com`

> في وضع Testing تنتهي صلاحية الموافقة كل 7 أيام فتُطلب إعادة الدخول. هذا طبيعي ولا يمس البيانات.

## ج. التجربة على الآيفون
1. افتح `https://<github-user>.github.io/hesba/spike/` في Safari ← الصق الـ Client ID.
2. **مشاركة ← إضافة إلى الشاشة الرئيسية**، ثم افتحها من الأيقونة.
3. جرّب: **دخول ← اكتب ← اقرأ**. أغلق التطبيق وافتحه ثم **اقرأ** مرة أخرى (قد يطلب دخولاً جديداً، هذا متوقع).
4. افتح الصفحة نفسها على اللابتوب ← دخول ← اقرأ: يجب أن يظهر نفس الرقم.
5. إن لم تعمل نافذة "دخول" داخل التطبيق المثبّت، جرّب زر **دخول (إعادة توجيه)**.

## د. القرار
- نجح كل شيء ← تبقى المزامنة على Google Drive (الوضع الحالي في الكود).
- فشل الخياران ← يُسجَّل في `docs/decisions.md` التحول إلى Supabase، ويُستبدل `app/src/data/drive.ts` فقط.
