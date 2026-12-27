/**
 * Dual-Profile Zero-Cost Media & Crypto Utilities
 * - "cloud": Balanced clarity within Firestore 1MB Spark-plan limits (~340KB encoded)
 * - "bluetooth": Ultra-light payload (~48–64KB encoded) + micro-thumbnail preview for fast offline transfers
 * Includes WebP-first encoding with automatic JPEG fallback for older Android WebViews.
 */

export type CompressionProfile = "cloud" | "bluetooth";

export interface CompressionProfileConfig {
  maxWidth: number;
  maxChars: number;
  initialQuality: number;
  minQuality: number;
  minWidth: number;
}

export interface CompressedImageResult {
  dataUrl: string;
  thumbnailDataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  profile: CompressionProfile;
}

export const MAX_CHAT_IMAGE_CHARS = 340000;
export const MAX_BLUETOOTH_IMAGE_CHARS = 64000;
export const MAX_THUMBNAIL_CHARS = 12000;
export const MAX_AVATAR_IMAGE_CHARS = 160000;
export const MAX_RAW_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB safety guard for mobile RAM

export const MEDIA_PROFILES: Record<CompressionProfile, CompressionProfileConfig> = {
  cloud: {
    maxWidth: 960,
    maxChars: MAX_CHAT_IMAGE_CHARS,
    initialQuality: 0.78,
    minQuality: 0.35,
    minWidth: 240,
  },
  bluetooth: {
    maxWidth: 480,
    maxChars: MAX_BLUETOOTH_IMAGE_CHARS,
    initialQuality: 0.56,
    minQuality: 0.25,
    minWidth: 160,
  },
};

export async function hashPhoneDigits(phone: string): Promise<string> {
  const digits = (phone || "").replace(/\D/g, "");
  const normalized = digits.length > 9 ? digits.slice(-10) : digits || phone.trim();
  const encoded = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function makeSafeFirestoreId(raw: string): string {
  const cleaned = (raw || "").replace(/[^a-zA-Z0-9_\-]/g, "_");
  return (cleaned || `id_${Date.now()}`).slice(0, 128);
}

export function getDirectChatId(uidA: string, uidB: string): string {
  const sorted = [makeSafeFirestoreId(uidA), makeSafeFirestoreId(uidB)].sort();
  return `${sorted[0]}__${sorted[1]}`.slice(0, 128);
}

export function isValidExternalMediaUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function encodeCanvasBestFormat(
  canvas: HTMLCanvasElement,
  quality: number
): { dataUrl: string; mimeType: string } {
  try {
    const webp = canvas.toDataURL("image/webp", quality);
    if (webp.startsWith("data:image/webp")) {
      return { dataUrl: webp, mimeType: "image/webp" };
    }
  } catch {
    // WebP unsupported on older WebView; fall back to JPEG below
  }
  const jpeg = canvas.toDataURL("image/jpeg", quality);
  return { dataUrl: jpeg, mimeType: "image/jpeg" };
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx < 0) return dataUrl.length;
  return Math.floor(((dataUrl.length - commaIdx - 1) * 3) / 4);
}

function releaseCanvas(canvas: HTMLCanvasElement): void {
  try {
    canvas.width = 0;
    canvas.height = 0;
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Compresses an image file using explicit "cloud" (Firestore Spark) or "bluetooth"
 * (ultra-light offline transfer) profiles and returns a micro-thumbnail preview.
 */
export function compressImageWithProfile(
  file: File,
  profile: CompressionProfile = "cloud"
): Promise<CompressedImageResult> {
  const config = MEDIA_PROFILES[profile];

  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      reject(new Error("صيغة الملف غير مدعومة. يرجى اختيار صورة صالحة (JPG / PNG / WebP)."));
      return;
    }
    if (file.size > MAX_RAW_IMAGE_BYTES) {
      reject(new Error("حجم الصورة الأصلي كبير جداً للهاتف (الحد الأقصى 15 ميجابايت)."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة."));
    reader.onload = (ev) => {
      const src = ev.target?.result;
      if (typeof src !== "string") {
        reject(new Error("صيغة الصورة غير صالحة."));
        return;
      }

      const img = new window.Image();
      img.onerror = () => reject(new Error("تعذر فك ترميز الصورة على هذا الجهاز."));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          releaseCanvas(canvas);
          reject(new Error("تعذر تهيئة محرك ضغط الصور داخل WebView."));
          return;
        }

        const scale = img.width > config.maxWidth ? config.maxWidth / img.width : 1;
        let width = Math.max(1, Math.round(img.width * scale));
        let height = Math.max(1, Math.round(img.height * scale));
        let quality = config.initialQuality;
        let bestEncoded = { dataUrl: "", mimeType: "image/jpeg" };

        for (let attempt = 0; attempt < 7; attempt++) {
          canvas.width = width;
          canvas.height = height;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          bestEncoded = encodeCanvasBestFormat(canvas, quality);

          if (bestEncoded.dataUrl.length <= config.maxChars) {
            break;
          }

          quality = Math.max(config.minQuality, quality - 0.1);
          width = Math.max(config.minWidth, Math.round(width * 0.78));
          height = Math.max(
            Math.round((config.minWidth * img.height) / Math.max(1, img.width)),
            Math.round(height * 0.78)
          );
        }

        if (!bestEncoded.dataUrl || bestEncoded.dataUrl.length > config.maxChars) {
          releaseCanvas(canvas);
          reject(
            new Error(
              profile === "bluetooth"
                ? "الصورة لا تزال كبيرة للنقل عبر البلوتوث. اختر صورة أبسط أو أرسلها عند عودة الإنترنت."
                : "حجم الصورة لا يزال كبيراً لباقة Firestore المجانية. اختر صورة أصغر أو شارك رابطاً خارجياً."
            )
          );
          return;
        }

        // Generate tiny micro-thumbnail for instant chat rendering on low-RAM WebViews
        let thumbnailDataUrl = "";
        try {
          const thumbWidth = Math.min(160, width);
          const thumbHeight = Math.max(
            1,
            Math.round((thumbWidth * img.height) / Math.max(1, img.width))
          );
          canvas.width = thumbWidth;
          canvas.height = thumbHeight;
          ctx.clearRect(0, 0, thumbWidth, thumbHeight);
          ctx.drawImage(img, 0, 0, thumbWidth, thumbHeight);
          const thumb = encodeCanvasBestFormat(canvas, 0.45);
          if (thumb.dataUrl.length <= MAX_THUMBNAIL_CHARS) {
            thumbnailDataUrl = thumb.dataUrl;
          }
        } catch {
          thumbnailDataUrl = "";
        } finally {
          releaseCanvas(canvas);
        }

        resolve({
          dataUrl: bestEncoded.dataUrl,
          thumbnailDataUrl,
          mimeType: bestEncoded.mimeType,
          width,
          height,
          originalBytes: file.size,
          compressedBytes: estimateBase64Bytes(bestEncoded.dataUrl),
          profile,
        });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Backwards-compatible wrapper used by existing upload handlers.
 */
export function compressImageFileToBase64(
  file: File,
  options: { maxWidth?: number; maxChars?: number; profile?: CompressionProfile } = {}
): Promise<string> {
  const inferredProfile: CompressionProfile =
    options.profile ||
    ((options.maxChars ?? MAX_CHAT_IMAGE_CHARS) <= MAX_BLUETOOTH_IMAGE_CHARS
      ? "bluetooth"
      : "cloud");

  return compressImageWithProfile(file, inferredProfile).then((res) => res.dataUrl);
}

export async function compressAvatarToFit(avatar: string): Promise<string> {
  if (!avatar) return "";
  if (!avatar.startsWith("data:image/")) {
    return avatar.slice(0, 2000);
  }
  if (avatar.length <= MAX_AVATAR_IMAGE_CHARS) {
    return avatar;
  }

  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 200;
      canvas.height = 200;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        releaseCanvas(canvas);
        resolve("");
        return;
      }
      ctx.drawImage(img, 0, 0, 200, 200);
      const encoded = encodeCanvasBestFormat(canvas, 0.62);
      releaseCanvas(canvas);
      resolve(encoded.dataUrl.length <= MAX_AVATAR_IMAGE_CHARS ? encoded.dataUrl : "");
    };
    img.onerror = () => resolve("");
    img.src = avatar;
  });
}
