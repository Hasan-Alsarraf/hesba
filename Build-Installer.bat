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
  echo   الخطوات الكاملة في الملف: docs\google-setup.md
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
  git commit -m "chore: release %TODAY%"
  if errorlevel 1 ( echo [فشل] فشل git commit. & goto :fail )
) else (
  echo لا توجد تغييرات جديدة للحفظ.
)
git push origin main
if errorlevel 1 (
  echo [فشل] فشل الرفع إلى GitHub. تحقق من تسجيل الدخول والاتصال.
  goto :fail
)

rem ---- 6. الرابط والاختصار ----
set "SITE="
for /f "usebackq delims=" %%U in (`powershell -NoProfile -Command "$u=(git remote get-url origin).Trim(); if($u -match '[:/]([^/:]+)/([^/]+?)(\.git)?$'){ 'https://'+$matches[1].ToLower()+'.github.io/'+$matches[2]+'/' }"`) do set "SITE=%%U"
if "%SITE%"=="" (
  echo [تنبيه] تعذّر استخراج رابط الموقع من عنوان المستودع. افتح الرابط يدوياً من تبويب Pages في GitHub.
  goto :done
)
set "HESBA_SITE=%SITE%"
set "HESBA_ICO=%~dp0Hesba.ico"
powershell -NoProfile -Command "$d=[Environment]::GetFolderPath('Desktop'); Set-Content -Path (Join-Path $d 'Hesba.url') -Encoding ASCII -Value @('[InternetShortcut]',('URL='+$env:HESBA_SITE),('IconFile='+$env:HESBA_ICO),'IconIndex=0')"
if errorlevel 1 ( echo [تنبيه] تعذّر إنشاء الاختصار على سطح المكتب. ) else ( echo تم إنشاء اختصار Hesba على سطح المكتب. )

echo.
echo تم الرفع. النشر على GitHub Pages يستغرق دقيقة أو دقيقتين.
echo الرابط: %SITE%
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
