export type Language = "ar" | "en";

export interface Translations {
  appName: string;
  chats: string;
  status: string;
  calls: string;
  settings: string;
  myAccount: string;
  appearanceAndSound: string;
  darkMode: string;
  enabled: string;
  disabled: string;
  lockApp: string;
  patternSettings: string;
  enableNotifications: string;
  shareApp: string;
  logout: string;
  language: string;
  arabic: string;
  english: string;
  switchLanguage: string;
  search: string;
  typeMessage: string;
  online: string;
  offline: string;
  connected: string;
  downloadApp: string;
  pwaInstall: string;
  installAppTitle: string;
  installAppDesc: string;
  toastLangChanged: string;
}

export const translations: Record<Language, Translations> = {
  ar: {
    appName: "Bluetooth",
    chats: "الدردشات",
    status: "الحالة",
    calls: "المكالمات",
    settings: "الإعدادات",
    myAccount: "حسابي 👤",
    appearanceAndSound: "تخصيص المظهر والصوت 🎨",
    darkMode: "الوضع الداكن (Dark Mode)",
    enabled: "مفعل",
    disabled: "معطل",
    lockApp: "قفل التطبيق بالنقش 🔒",
    patternSettings: "إدارة وإعدادات النقش ⚙️",
    enableNotifications: "تفعيل الإشعارات حية والاهتزاز 🔔",
    shareApp: "مشاركة التطبيق 🔗",
    logout: "تسجيل الخروج 🚪",
    language: "اللغة (Language) 🌐",
    arabic: "العربية 🇪🇬",
    english: "English 🇬🇧",
    switchLanguage: "تغيير اللغة 🌐",
    search: "بحث في المحادثات...",
    typeMessage: "اكتب رسالة هنا...",
    online: "متصل الآن",
    offline: "غير متصل",
    connected: "متصل شبكياً",
    downloadApp: "تحميل التطبيق 📱",
    pwaInstall: "تثبيت كـ تطبيق ⚡",
    installAppTitle: "تثبيت تطبيق Bluetooth",
    installAppDesc: "قم بتثبيت التطبيق على الشاشة الرئيسية للعمل بسرعة وسلاسة بدون إنترنت.",
    toastLangChanged: "تم تغيير لغة التطبيق إلى العربية بنجاح! 🇪🇬",
  },
  en: {
    appName: "Bluetooth",
    chats: "Chats",
    status: "Status",
    calls: "Calls",
    settings: "Settings",
    myAccount: "My Account 👤",
    appearanceAndSound: "Appearance & Sound 🎨",
    darkMode: "Dark Mode",
    enabled: "Enabled",
    disabled: "Disabled",
    lockApp: "Lock App with Pattern 🔒",
    patternSettings: "Pattern Settings ⚙️",
    enableNotifications: "Enable Live Notifications 🔔",
    shareApp: "Share App 🔗",
    logout: "Logout 🚪",
    language: "Language 🌐",
    arabic: "العربية 🇪🇬",
    english: "English 🇬🇧",
    switchLanguage: "Change Language 🌐",
    search: "Search chats...",
    typeMessage: "Type a message...",
    online: "Online",
    offline: "Offline",
    connected: "Network Connected",
    downloadApp: "Download App 📱",
    pwaInstall: "Install App (PWA) ⚡",
    installAppTitle: "Install Bluetooth App",
    installAppDesc: "Install the app on your home screen for fast, smooth offline operation.",
    toastLangChanged: "App language switched to English successfully! 🇬🇧",
  },
};
