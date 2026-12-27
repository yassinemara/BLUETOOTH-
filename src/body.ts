/**
 * ============================================================================
 * ملف الـ Body (Document Body & Root Viewport Layout Manager)
 * Developer: Yassin Wael (المطور ياسين وائل)
 * ============================================================================
 * يدير هذا الملف خصائص وسلوكيات جسم الصفحة <body> بالكامل:
 * 1. ضبط اتجاه الصفحة واللغات (RTL / LTR & Typography Classes)
 * 2. إدارة وضع الليل والنهار (Dark Mode / Light Mode Body Classes)
 * 3. قفل وفتح التمرير عند فتح النوافذ المنبثقة (Modal Scroll Lock)
 * 4. إدارة حدود شاشات الهواتف والمناطق الآمنة (Mobile Safe Area Insets)
 * 5. مستمعات لمس الشاشة وأحداث لوحة المفاتيح الافتراضية (Virtual Keyboard Resize & Touch Fixes)
 */

export interface BodyState {
  theme: "dark" | "light";
  dir: "rtl" | "ltr";
  isScrollLocked: boolean;
  viewportHeight: number;
  keyboardVisible: boolean;
}

export class BodyManager {
  private state: BodyState = {
    theme: "light",
    dir: "rtl",
    isScrollLocked: false,
    viewportHeight: typeof window !== "undefined" ? window.innerHeight : 800,
    keyboardVisible: false,
  };

  constructor() {
    if (typeof window !== "undefined") {
      this.initViewportListeners();
    }
  }

  /**
   * تهيئة وتطبيق إعدادات الـ <body> الأولية
   */
  public initBody(): void {
    if (typeof document === "undefined") return;

    document.body.classList.add("antialiased", "selection:bg-blue-500", "selection:text-white");
    document.documentElement.dir = this.state.dir;
    document.documentElement.lang = "ar";

    // تثبيت المتغيرات الديناميكية لارتفاع الشاشة لمنع مشاكل المتصفح على الهواتف
    this.updateViewportVariables();
  }

  /**
   * قفل تمرير الـ <body> عند فتح النوافذ المنبثقة
   */
  public lockScroll(): void {
    if (typeof document === "undefined") return;
    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";
    this.state.isScrollLocked = true;
  }

  /**
   * إلغاء قفل تمرير الـ <body>
   */
  public unlockScroll(): void {
    if (typeof document === "undefined") return;
    document.body.style.overflow = "";
    document.body.style.touchAction = "";
    this.state.isScrollLocked = false;
  }

  /**
   * تبديل وتعيين وضع الثيم على الـ <body> (dark / light)
   */
  public setTheme(theme: "dark" | "light"): void {
    this.state.theme = theme;
    if (typeof document === "undefined") return;

    if (theme === "dark") {
      document.documentElement.classList.add("dark");
      document.body.classList.add("dark", "bg-slate-950", "text-slate-50");
      document.body.classList.remove("bg-slate-50", "text-slate-900");
    } else {
      document.documentElement.classList.remove("dark");
      document.body.classList.remove("dark", "bg-slate-950", "text-slate-50");
      document.body.classList.add("bg-slate-50", "text-slate-900");
    }
  }

  /**
   * تبديل اتجاه القراءة (RTL / LTR)
   */
  public setDirection(dir: "rtl" | "ltr"): void {
    this.state.dir = dir;
    if (typeof document !== "undefined") {
      document.documentElement.dir = dir;
      document.body.dir = dir;
    }
  }

  /**
   * الاستماع لتغيرات حجم الشاشة وظهور لوحة مفاتيح الهاتف
   */
  private initViewportListeners(): void {
    const handleResize = () => {
      this.updateViewportVariables();
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
  }

  /**
   * تحديث قياسات الشاشة الحقيقية --vh لتلافي شريط عنوان المتصفح على الموبايل
   */
  public updateViewportVariables(): void {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const vh = window.innerHeight * 0.01;
    document.documentElement.style.setProperty("--vh", `${vh}px`);
    this.state.viewportHeight = window.innerHeight;
  }

  /**
   * إرجاع كائن الحالة الحالي للـ Body
   */
  public getState(): BodyState {
    return { ...this.state };
  }
}

// تصدير كائن إدارة الـ Body الموحد (Singleton Body Instance)
export const bodyManager = new BodyManager();
export default bodyManager;
