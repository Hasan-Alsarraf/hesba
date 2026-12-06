# Hesba (حسبة)

تطبيق ويب قابل للتثبيت (PWA) لتقسيم المصاريف المشتركة بالتساوي، يعمل بلا إنترنت ويُزامن مع Google Drive. الكود داخل `app/`.

An installable, offline-first PWA for splitting shared expenses equally (Arabic-first). Code lives in `app/`.

## التشغيل / Running

```
cd app
npm install
npm run dev       # خادم التطوير / dev server (http://localhost:5173/hesba/)
npm test          # اختبارات الحساب والبيانات / unit tests (Vitest)
npm run e2e       # اختبارات الواجهة / UI tests (Playwright; first run: npx playwright install chromium)
npm run build     # البناء / production build into app/dist
```

لتفعيل المزامنة محلياً أنشئ `app/.env` بالسطر `VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com` (انظر `app/.env.example`).

## الإعداد لأول مرة / First-time setup

1. أنشئ مستودعاً عاماً باسم `hesba` على GitHub، ثم اربطه: `git remote add origin https://github.com/<user>/hesba.git`
2. في المستودع: **Settings ← Pages ← Source: GitHub Actions**.
3. أنشئ مشروع Google Cloud واحصل على Client ID (الخطوات في [`docs/google-setup.md`](docs/google-setup.md)).
4. في المستودع: **Settings ← Secrets and variables ← Actions ← Variables** أضف متغيراً باسم `VITE_GOOGLE_CLIENT_ID` وقيمته الـ Client ID.
5. أضف `https://<user>.github.io` إلى **Authorized JavaScript origins** في Google.

## النشر بنقرة واحدة / One-click release

شغّل `Build-Installer.bat` (نقرتان على الملف). يقوم بالتالي ويتوقف برسالة عربية عند أي فشل:

`npm ci` ← `npm test` ← `npx playwright test` ← `npm run build` ← `python export_all_codes.py` ← `git commit` + `git push` إلى `main`.

الدفع إلى `main` يطلق `.github/workflows/deploy.yml` الذي يشغّل الاختبارات السريعة ويبني ويرفع `app/dist` إلى GitHub Pages
(اختبارات Playwright لا تعمل في GitHub Actions، فهي تعمل محلياً داخل الملف). بعد الرفع يفتح الملف الرابط
`https://<user>.github.io/hesba/` وينشئ اختصار `Hesba` على سطح المكتب بأيقونة `Hesba.ico`.
يجب أن تكون على الفرع `main`.

`export_all_codes.py` يكتب `all_codes.txt` و`all_codes.md` في الجذر (كل الأكواد في ملف واحد)، ويُحدَّثان مع كل نشر.

## التثبيت / Installing

- **الآيفون:** افتح الرابط في Safari ← مشاركة ← **إضافة إلى الشاشة الرئيسية**.
- **ويندوز:** افتح الرابط في Edge أو Chrome ← أيقونة **تثبيت التطبيق** في شريط العنوان.

## فحوصات يدوية / Manual checks

هذه لا تغطيها الاختبارات الآلية:

- [ ] تثبيت التطبيق على الآيفون وفتحه من الأيقونة.
- [ ] وضع الطيران: إدخال مصروف بلا إنترنت، ثم إعادة الاتصال والتأكد من وصوله للابتوب (مزامنة Drive).
- [ ] تسجيل الدخول بحساب Google داخل التطبيق المثبّت على الآيفون.
- [ ] واتساب: فتح الرسالة من الأرصدة والتسوية على الآيفون.
- [ ] تصدير Excel وفتحه في Excel: الأسماء العربية متصلة والاتجاه من اليمين.
- [ ] تقرير PDF: مشاركة ← "حفظ كـ PDF" وقراءة العربية.
- [ ] القفل بالرقم السري بعد إغلاق التطبيق وإعادة فتحه.

التفاصيل في `docs/specs.md` و`docs/plan.md`. / See `docs/specs.md` and `docs/plan.md`.
