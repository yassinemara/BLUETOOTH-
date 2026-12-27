@echo off
chcp 65001 > nul
title توليد مفتاح التوقيع الرقمي - المطور ياسين وائل
echo ==========================================================================
echo توليد مفتاح التوقيع الرقمي (Release Keystore) لتطبيق البلوتوث المطور
echo المطور: ياسين وائل (Developer Yassin Wael)
echo ==========================================================================
echo.

set KEYSTORE_PATH=android\app\release-key.jks
set KEY_ALIAS=yassinwael_bluetooth
set KEY_PASS=YassinWael@2026SecurePass
set STORE_PASS=YassinWael@2026SecurePass

where keytool >nul 2>nul
if %ERRORLEVEL% equ 0 (
    echo جاري إنشاء مفتاح التوقيع الرقمي المعتمد...
    keytool -genkeypair -v -keystore "%KEYSTORE_PATH%" -alias "%KEY_ALIAS%" -keyalg RSA -keysize 2048 -validity 10000 -storepass "%STORE_PASS%" -keypass "%KEY_PASS%" -dname "CN=Yassin Wael, OU=Mobile Engineering, O=Yassin Wael Apps, L=Cairo, ST=Cairo, C=EG"
    echo.
    echo تم إنشاء المفتاح بنجاح! سيتم الآن بناء الـ APK الموقع تلقائياً.
) else (
    echo يرجى التأكد من تثبيت Java JDK واستخدام keytool.
)

pause
