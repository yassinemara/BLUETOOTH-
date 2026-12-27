/**
 * ============================================================================
 * ملف الـ Head (Document Head & Metadata Manager)
 * Developer: Yassin Wael (المطور ياسين وائل)
 * ============================================================================
 * يدير هذا الملف جميع عناصر رأس الصفحة <head> برمجياً وديناميكياً:
 * 1. عنوان الصفحة وعلامات الـ Meta (Title, Description, Viewport)
 * 2. وسوم الـ PWA وألوان النظام وشريط الحالة (Theme Color, Apple Mobile Web App)
 * 3. الأيقونات والروابط (Favicon, Apple Touch Icon, Manifest Link)
 * 4. وسوم التواصل الاجتماعي (OpenGraph & Twitter Cards)
 */

export interface MetaTagConfig {
  name?: string;
  property?: string;
  content: string;
}

export interface HeadConfig {
  title: string;
  description: string;
  themeColor: string;
  favicon: string;
  manifestUrl: string;
  appleTouchIcon: string;
  dir: "rtl" | "ltr";
  lang: string;
}

export class HeadManager {
  private config: HeadConfig = {
    title: "Bluetooth - تطبيق المحادثات المتقدم | المطور ياسين وائل",
    description: "تطبيق Bluetooth للمحادثات الفورية والتواصل عبر البلوتوث والسحاب مع دعم التشغيل الكامل بدون إنترنت",
    themeColor: "#2563eb",
    favicon: "/icon.png",
    manifestUrl: "/manifest.json",
    appleTouchIcon: "/icon.png",
    dir: "rtl",
    lang: "ar",
  };

  /**
   * تعيين وتحديث عنوان الصفحة <title>
   */
  public setTitle(newTitle: string): void {
    this.config.title = newTitle;
    if (typeof document !== "undefined") {
      document.title = newTitle;
    }
  }

  /**
   * الحصول على العنوان الحالي
   */
  public getTitle(): string {
    if (typeof document !== "undefined") {
      return document.title || this.config.title;
    }
    return this.config.title;
  }

  /**
   * تحديث وسم ميتا محدد داخل <head>
   */
  public setMetaTag(attribute: "name" | "property", key: string, content: string): void {
    if (typeof document === "undefined") return;

    let tag = document.querySelector(`meta[${attribute}="${key}"]`);
    if (!tag) {
      tag = document.createElement("meta");
      tag.setAttribute(attribute, key);
      document.head.appendChild(tag);
    }
    tag.setAttribute("content", content);
  }

  /**
   * تحديث لون الثيم الخاص بالنظام والموبايل (theme-color)
   */
  public setThemeColor(colorHex: string): void {
    this.config.themeColor = colorHex;
    this.setMetaTag("name", "theme-color", colorHex);
    this.setMetaTag("name", "msapplication-TileColor", colorHex);
  }

  /**
   * تحديث وصف التطبيق (description)
   */
  public setDescription(desc: string): void {
    this.config.description = desc;
    this.setMetaTag("name", "description", desc);
    this.setMetaTag("property", "og:description", desc);
  }

  /**
   * إدراج وسم <link> في الـ <head> (مثل ملفات الـ CSS أو الخطوط أو الأيقونات)
   */
  public addLink(rel: string, href: string, type?: string, sizes?: string): void {
    if (typeof document === "undefined") return;

    let link = document.querySelector(`link[rel="${rel}"][href="${href}"]`) as HTMLLinkElement;
    if (!link) {
      link = document.createElement("link");
      link.rel = rel;
      link.href = href;
      if (type) link.type = type;
      if (sizes) link.sizes.value = sizes;
      document.head.appendChild(link);
    }
  }

  /**
   * تطبيق إعدادات الـ Head الافتراضية بالكامل
   */
  public applyAll(): void {
    this.setTitle(this.config.title);
    this.setDescription(this.config.description);
    this.setThemeColor(this.config.themeColor);
    this.addLink("icon", this.config.favicon, "image/png", "192x192");
    this.addLink("manifest", this.config.manifestUrl);
    this.addLink("apple-touch-icon", this.config.appleTouchIcon, undefined, "180x180");
  }

  /**
   * إرجاع جميع الإعدادات الحالية للـ Head
   */
  public getConfig(): HeadConfig {
    return { ...this.config };
  }
}

// تصدير كائن إدارة الـ Head الموحد (Singleton Head Instance)
export const headManager = new HeadManager();
export default headManager;
