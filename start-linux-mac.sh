#!/bin/bash
# ========================================================
# تشغيل التطبيق على لينكس والماك (Linux / macOS Launcher)
# المطور: ياسين وائل (Developer Yassin Wael)
# ========================================================
echo "========================================================"
echo " تطبيق واتساب وبلوتوث المطور - Developer Yassin Wael"
echo "========================================================"
echo "جاري الفحص والتشغيل..."

if command -v npm &> /dev/null; then
  echo "تشغيل السيرفر المحلي مع Node.js..."
  npm run dev
elif command -v xdg-open &> /dev/null; then
  xdg-open index.html
elif command -v open &> /dev/null; then
  open index.html
else
  echo "يرجى فتح ملف index.html في متصفحك المفضل."
fi
