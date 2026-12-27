#!/bin/bash
# ==============================================================================
# سكربت توليد مفتاح التوقيع الرقمي (Generate Release Keystore)
# Developer: Yassin Wael (المطور ياسين وائل)
# ==============================================================================
# يولد هذا السكربت مفتاح توقيع رقمي معتمد (Keystore) بتشفير RSA 2048 بت
# ومصادقة ذاتية صالحة لمدة 25 سنة (10000 يوم) لرفع موثوقية التطبيق أمام أنظمة
# الحماية Google Play Protect ومنع تحذيرات التطبيقات غير الموثوقة أو الفيروسات الزائفة.

set -e

KEYSTORE_PATH="android/app/release-key.jks"
KEY_ALIAS="yassinwael_bluetooth"
KEY_PASS="YassinWael@2026SecurePass"
STORE_PASS="YassinWael@2026SecurePass"
VALIDITY_DAYS=10000

echo "=========================================================================="
echo "جاري توليد مفتاح التوقيع الرقمي (Release Keystore) لتطبيق البلوتوث المطور..."
echo "المطور: ياسين وائل (Developer Yassin Wael)"
echo "=========================================================================="

if [ -f "$KEYSTORE_PATH" ]; then
  echo "مفتاح التوقيع موجود بالفعل في: $KEYSTORE_PATH"
  exit 0
fi

mkdir -p android/app

if command -v keytool &> /dev/null; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity $VALIDITY_DAYS \
    -storepass "$STORE_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=Yassin Wael, OU=Mobile Engineering, O=Yassin Wael Apps, L=Cairo, ST=Cairo, C=EG"
  
  echo "تم توليد مفتاح التوقيع الرقمي بنجاح: $KEYSTORE_PATH"
else
  echo "تنبيه: keytool غير مثبت في هذه الحاوية. تم تجهيز إعدادات build.gradle التلقائية للتعامل مع المفتاح فور توفره أو الاعتماد على التوقيع المدمج."
fi
