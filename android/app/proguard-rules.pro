# ProGuard Configuration for Bluetooth App
# Developer: Yassin Wael (المطور ياسين وائل)
# ==============================================================================
# يضمن هذا الملف حماية الكود ومنع تعارض نظام التشفير مع ملفات التطبيق (Manifest)
# وتثبيته كـ Official Package دون إظهار أي تحذيرات أمنية أو أخطاء تعذر التعرف على الحزمة

# 1. الحفاظ التام على فئات Capacitor / Java / Cordova والـ Native Plugins
-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    public <methods>;
}
-keep class org.apache.cordova.** { *; }
-keep interface org.apache.cordova.** { *; }

# 2. حماية وتثبيت واجهة JavaScript Interface لـ WebView لمنع تعارض قنوات الصوت والتشفير
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface

# 3. حماية فئات تشفير Java / Crypto ومنع تعارض أنظمة التشفير (Cipher / AES / Keystore)
-keep class javax.crypto.** { *; }
-keep interface javax.crypto.** { *; }
-keep class java.security.** { *; }
-keep interface java.security.** { *; }
-keep class org.bouncycastle.** { *; }

# 4. الحفاظ على فئات البلوتوث والصوت والمكالمات (Bluetooth / Audio / WebRTC / Biometrics)
-keep class android.bluetooth.** { *; }
-keep class android.media.** { *; }
-keep class androidx.biometric.** { *; }
-keep class androidx.core.** { *; }
-keep class org.webrtc.** { *; }
-keep class com.yassinwael.bluetooth.** { *; }

# 5. الحفاظ على المكونات المعرفة في AndroidManifest.xml (Activity / Service / Receiver)
-keep public class * extends android.app.Activity
-keep public class * extends android.app.Application
-keep public class * extends android.app.Service
-keep public class * extends android.content.BroadcastReceiver
-keep public class * extends android.content.ContentProvider

# 6. منع إظهار تحذيرات المكتبات الخارجية لضمان اكتمال البناء والتثبيت دون توقف
-dontwarn com.getcapacitor.**
-dontwarn androidx.**
-dontwarn android.support.**
-dontwarn org.apache.cordova.**
-dontwarn org.webrtc.**

# 7. الحفاظ على أسطر تتبع الأخطاء والتوقيع والتعليقات التوضيحية
-keepattributes SourceFile,LineNumberTable,JavascriptInterface,InnerClasses,EnclosingMethod,Signature
-keepattributes *Annotation*
-dontoptimize
-dontobfuscate
