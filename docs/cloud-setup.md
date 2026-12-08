# تفعيل المزامنة السحابية للجميع (Google Drive وDropbox)

هذه خطوات يقوم بها **صاحب البرنامج مرة واحدة فقط** (حسن). بعدها يستطيع أي شخص يفتح الرابط أن يربط البرنامج بحسابه هو، وتبقى بيانات كل شخص في حسابه فقط.

لكل خدمة تحصل في النهاية على **معرّف عام** (Client ID / App key). هذا المعرّف **ليس سراً**، ويُوضع في GitHub بأمر واحد. لا تُرسل أي كلمة سر أو "Client secret" لأحد، ولا يحتاجها البرنامج.

العناوين الثابتة التي ستُطلب منك:

| ما يُطلب | القيمة |
|---|---|
| عنوان البرنامج (Home page) | `https://hasan-alsarraf.github.io/hesba/` |
| عنوان الرجوع (Redirect URI) | `https://hasan-alsarraf.github.io/hesba/` |
| المصدر (JavaScript origin) | `https://hasan-alsarraf.github.io` |
| سياسة الخصوصية | `https://hasan-alsarraf.github.io/hesba/privacy.html` |

> للتجربة على اللابتوب يمكنك أيضاً إضافة `http://localhost:5173/hesba/` (وللمصدر في Google: `http://localhost:5173`).

---

## 1) Google Drive

مشروع Google Cloud موجود من قبل (انظر `docs/google-setup.md`). إن لم يكن، أنشئه من console.cloud.google.com باسم `Hesba` وفعّل **Google Drive API**.

1. افتح **console.cloud.google.com** ← اختر مشروع `Hesba` ← **Google Auth Platform** (أو APIs & Services ← OAuth consent screen).
2. **Branding:**
   - App name: `Hesba` (هذا الاسم يظهر للمستخدم في رسالة «الانتقال إلى Hesba»).
   - User support email: بريدك.
   - App home page: `https://hasan-alsarraf.github.io/hesba/`
   - Privacy policy: `https://hasan-alsarraf.github.io/hesba/privacy.html`
   - Save.
3. **Data access ← Add or remove scopes** ← تأكد أن الموجود فقط: `.../auth/drive.file` (يرى البرنامج ما ينشئه فقط: مجلد Hesba الظاهر) ← Save.
4. **Clients ← Create client** (أو افتح العميل الموجود):
   - Application type: **Web application**.
   - Authorized JavaScript origins: `https://hasan-alsarraf.github.io`
   - Create ← انسخ **Client ID** (ينتهي بـ `.apps.googleusercontent.com`).
5. **Audience ← Publishing status ← Publish app** ← Confirm. صار **In production**.
   - بدون هذا الإجراء يقتصر الاستخدام على 100 شخص تضيف بريدهم يدوياً، وتنتهي الموافقة كل 7 أيام.
   - بعد النشر قد يرى المستخدم رسالة «Google لم يتحقق من هذا التطبيق». يتجاوزها بـ «خيارات متقدمة ← الانتقال إلى Hesba» (الشرح موجود داخل البرنامج). لإزالة الرسالة نهائياً اطلب **Verification** من نفس الصفحة (مجاني، ويحتاج صفحة الخصوصية الموجودة الآن).

## 2) Dropbox

1. افتح **https://www.dropbox.com/developers/apps** وسجّل الدخول ← **Create app**.
2. اختر:
   - **Scoped access**
   - **App folder** (مهم: يجعل البرنامج لا يرى إلا مجلده)
   - الاسم: `Hesba` (إن كان مأخوذاً اختر مثل `Hesba-Trips`، ويصبح مجلد المستخدم `Apps/Hesba-Trips`).
   - Create app.
3. تبويب **Permissions** ← فعّل `files.metadata.read` و`files.content.read` و`files.content.write` ← **Submit** أسفل الصفحة.
4. تبويب **Settings**:
   - **OAuth 2 ← Redirect URIs** ← أضف `https://hasan-alsarraf.github.io/hesba/` ← Add.
   - **Allow public clients (Implicit Grant & PKCE)**: اتركه **Allow**.
   - انسخ **App key** (لا تحتاج App secret).
5. ملاحظة: التطبيق الجديد في وضع **Development** يسمح حتى 500 مستخدم. عند الحاجة لأكثر اضغط **Apply for production** في نفس الصفحة.

---

## 3) وضع المعرّفات في البرنامج

أرسل لي المعرّفين (أو ما جهز منها) وسأضعها، أو نفّذ بنفسك من PowerShell داخل مجلد `Hesba`:

```powershell
gh variable set VITE_GOOGLE_CLIENT_ID --repo Hasan-Alsarraf/hesba --body "xxxx.apps.googleusercontent.com"
gh variable set VITE_DROPBOX_CLIENT_ID --repo Hasan-Alsarraf/hesba --body "مفتاح Dropbox"
gh workflow run deploy.yml --repo Hasan-Alsarraf/hesba
```

بعد دقيقة من انتهاء النشر تظهر الخدمة مفعّلة في **الإعدادات ← المزامنة والنسخ الاحتياطي**. الخدمة التي لم يُضبط معرّفها تظهر مع عبارة «لم تُفعّل بعد».

## 4) تجربة سريعة بعد التفعيل

1. افتح البرنامج ← الإعدادات ← اختر الخدمة ← اقرأ الخطوات ← اضغط زر الربط.
2. بعد الرجوع يجب أن تظهر «تم ربط …» ثم «متزامن».
3. أضف مصروفاً، وانتظر ثوانٍ، ثم افتح البرنامج على جهاز آخر واربط نفس الخدمة بنفس الحساب: يظهر المصروف.
4. في Dropbox ستجد داخل `Apps/Hesba` ملفاً لكل رحلة باسمها وتاريخ إنشائها، مثل `سفر - 2026-12-08.json`، والرحلات المحذوفة في `hesba-deleted.json`.
