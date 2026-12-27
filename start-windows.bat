@echo off
chcp 65001 > nul
title تشغيل تطبيق واتساب المطور - ياسين وائل (Windows Launcher)
echo ========================================================
echo   تطبيق واتساب وبلوتوث المطور - Developer Yassin Wael
echo ========================================================
echo.
echo جاري فحص النظام وتشغيل بيئة العمل...
echo التطبيق آمن 100%% وموثق بواسطة المطور ياسين وائل.
echo.

if exist "package.json" (
  where node >nul 2>nul
  if %ERRORLEVEL% equ 0 (
    echo تم العثور على Node.js، جاري تشغيل السيرفر المحلي...
    npm run dev
    goto END
  )
)

echo جاري فتح التطبيق في المتصفح الافتراضي كـ Web App...
start index.html

:END
pause
