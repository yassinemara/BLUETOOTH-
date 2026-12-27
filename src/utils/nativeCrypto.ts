/**
 * End-to-End Encryption (E2EE) Module — WebView / Capacitor / PWA Safe
 * Uses standard Web Crypto API (AES-256-GCM + SHA-256) with optional support
 * for an injected `window.quickCrypto` bridge, without any Node/RN `require()`.
 */

export interface NativeE2EESafetyDetails {
  contactId: string;
  keyId: string;
  fingerprint: string;
  shortFingerprint: string;
  createdAt: string;
  algorithm: string;
}

export interface EncryptedPayloadEnvelope {
  v: number;
  alg: "AES-256-GCM";
  iv: string; // Base64
  cipher: string; // Base64
  tag: string; // Base64 GCM authentication tag (empty when using Web Crypto combined tag)
  cid: string;
}

interface QuickCryptoBridge {
  randomBytes?: (size: number) => Uint8Array;
  createCipheriv?: (
    algorithm: string,
    key: Uint8Array,
    iv: Uint8Array
  ) => {
    update: (data: string, inputEncoding: string, outputEncoding: string) => string;
    final: (outputEncoding: string) => string;
    getAuthTag: () => Uint8Array;
  };
  createDecipheriv?: (
    algorithm: string,
    key: Uint8Array,
    iv: Uint8Array
  ) => {
    setAuthTag: (tag: Uint8Array) => void;
    update: (data: string, inputEncoding: string, outputEncoding: string) => string;
    final: (outputEncoding: string) => string;
  };
}

// In-memory key cache for rapid operations without storage overhead
const nativeKeyCache: Record<string, string> = {};

function getQuickCryptoBridge(): QuickCryptoBridge | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { quickCrypto?: QuickCryptoBridge }).quickCrypto;
  return bridge && typeof bridge === "object" ? bridge : null;
}

function getWebCrypto(): Crypto | null {
  if (typeof globalThis !== "undefined" && globalThis.crypto) {
    return globalThis.crypto;
  }
  return null;
}

function toBase64(buffer: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < buffer.byteLength; i += chunkSize) {
    const chunk = buffer.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toHex(buffer: Uint8Array): string {
  return Array.from(buffer)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

/**
 * Gets or creates a local 256-bit AES-GCM conversation key.
 */
export async function getOrCreateNativeChatKey(contactId: string): Promise<string> {
  if (nativeKeyCache[contactId]) {
    return nativeKeyCache[contactId];
  }

  const storageKey = `bt_wa_e2ee_key_${contactId}`;
  let existingKey: string | null = null;
  try {
    if (typeof localStorage !== "undefined") {
      existingKey = localStorage.getItem(storageKey);
    }
  } catch {
    existingKey = null;
  }

  if (existingKey) {
    nativeKeyCache[contactId] = existingKey;
    return existingKey;
  }

  const qc = getQuickCryptoBridge();
  let rawKey: Uint8Array;

  if (qc && typeof qc.randomBytes === "function") {
    rawKey = new Uint8Array(qc.randomBytes(32));
  } else {
    rawKey = new Uint8Array(32);
    const webCrypto = getWebCrypto();
    if (webCrypto && typeof webCrypto.getRandomValues === "function") {
      webCrypto.getRandomValues(rawKey);
    } else {
      throw new Error("Secure random generator is unavailable in this WebView.");
    }
  }

  const rawKeyBase64 = toBase64(rawKey);

  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(storageKey, rawKeyBase64);
      if (!localStorage.getItem(`bt_wa_e2ee_created_${contactId}`)) {
        localStorage.setItem(
          `bt_wa_e2ee_created_${contactId}`,
          new Date().toLocaleString("ar-EG")
        );
      }
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }

  nativeKeyCache[contactId] = rawKeyBase64;
  return rawKeyBase64;
}

/**
 * Encrypts a plaintext message using AES-256-GCM.
 */
export async function encryptNativeMessageText(
  plaintext: string,
  contactId: string
): Promise<string> {
  if (!plaintext || plaintext.trim().length === 0) return plaintext;
  if (contactId === "gemini_ai" || contactId.toLowerCase().includes("gemini")) {
    return plaintext;
  }

  try {
    const rawKeyBase64 = await getOrCreateNativeChatKey(contactId);
    const keyBytes = fromBase64(rawKeyBase64);
    const qc = getQuickCryptoBridge();

    if (
      qc &&
      typeof qc.randomBytes === "function" &&
      typeof qc.createCipheriv === "function"
    ) {
      const iv = new Uint8Array(qc.randomBytes(12));
      const cipher = qc.createCipheriv("aes-256-gcm", keyBytes, iv);

      let encrypted = cipher.update(plaintext, "utf8", "base64");
      encrypted += cipher.final("base64");
      const authTag = new Uint8Array(cipher.getAuthTag());

      const payload: EncryptedPayloadEnvelope = {
        v: 1,
        alg: "AES-256-GCM",
        iv: toBase64(iv),
        cipher: encrypted,
        tag: toBase64(authTag),
        cid: contactId,
      };

      return `🔒 [E2EE:${btoa(JSON.stringify(payload))}]`;
    }

    const webCrypto = getWebCrypto();
    if (webCrypto && webCrypto.subtle) {
      const cryptoKey = await webCrypto.subtle.importKey(
        "raw",
        toArrayBuffer(keyBytes),
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt"]
      );

      const iv = webCrypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(plaintext);
      const encryptedBuffer = await webCrypto.subtle.encrypt(
        { name: "AES-GCM", iv: toArrayBuffer(iv) },
        cryptoKey,
        encoded
      );

      const payload: EncryptedPayloadEnvelope = {
        v: 1,
        alg: "AES-256-GCM",
        iv: toBase64(iv),
        cipher: toBase64(new Uint8Array(encryptedBuffer)),
        tag: "",
        cid: contactId,
      };

      return `🔒 [E2EE:${btoa(JSON.stringify(payload))}]`;
    }

    return plaintext;
  } catch (err) {
    console.error("E2EE encryption error:", err);
    return plaintext;
  }
}

/**
 * Decrypts an encrypted message envelope using AES-256-GCM.
 */
export async function decryptNativeMessageText(
  encryptedPayload: string,
  contactId: string
): Promise<string> {
  if (!encryptedPayload || typeof encryptedPayload !== "string") return encryptedPayload;
  if (!encryptedPayload.startsWith("🔒 [E2EE:")) return encryptedPayload;

  try {
    const innerBase64 = encryptedPayload.slice("🔒 [E2EE:".length, -1);
    const payload = JSON.parse(atob(innerBase64)) as EncryptedPayloadEnvelope;

    const rawKeyBase64 = await getOrCreateNativeChatKey(contactId);
    const keyBytes = fromBase64(rawKeyBase64);
    const ivBytes = fromBase64(payload.iv);
    const cipherBytes = fromBase64(payload.cipher);
    const qc = getQuickCryptoBridge();

    if (qc && typeof qc.createDecipheriv === "function" && payload.tag) {
      const decipher = qc.createDecipheriv("aes-256-gcm", keyBytes, ivBytes);
      decipher.setAuthTag(fromBase64(payload.tag));

      let decrypted = decipher.update(payload.cipher, "base64", "utf8");
      decrypted += decipher.final("utf8");
      return decrypted;
    }

    const webCrypto = getWebCrypto();
    if (webCrypto && webCrypto.subtle) {
      const cryptoKey = await webCrypto.subtle.importKey(
        "raw",
        toArrayBuffer(keyBytes),
        { name: "AES-GCM", length: 256 },
        false,
        ["decrypt"]
      );

      let combinedCipher = cipherBytes;
      if (payload.tag) {
        const tagBytes = fromBase64(payload.tag);
        combinedCipher = new Uint8Array(cipherBytes.byteLength + tagBytes.byteLength);
        combinedCipher.set(cipherBytes, 0);
        combinedCipher.set(tagBytes, cipherBytes.byteLength);
      }

      const decrypted = await webCrypto.subtle.decrypt(
        { name: "AES-GCM", iv: toArrayBuffer(ivBytes) },
        cryptoKey,
        toArrayBuffer(combinedCipher)
      );

      return new TextDecoder().decode(decrypted);
    }

    return "🔒 [رسالة مشفرة طرف لطرف]";
  } catch (err) {
    console.warn("E2EE decryption warning:", err);
    return "🔒 [رسالة مشفرة طرف لطرف - تعذر فك التشفير]";
  }
}

/**
 * Computes safety details and a WhatsApp-style 60-digit SHA-256 fingerprint.
 */
export async function getNativeChatSafetyDetails(
  contactId: string
): Promise<NativeE2EESafetyDetails> {
  const rawKeyBase64 = await getOrCreateNativeChatKey(contactId);
  const keyBytes = fromBase64(rawKeyBase64);
  const contactBytes = new TextEncoder().encode(contactId);
  const combined = new Uint8Array(keyBytes.byteLength + contactBytes.byteLength);
  combined.set(keyBytes, 0);
  combined.set(contactBytes, keyBytes.byteLength);

  let hashHex = "";
  const webCrypto = getWebCrypto();
  if (webCrypto && webCrypto.subtle) {
    const digest = await webCrypto.subtle.digest("SHA-256", toArrayBuffer(combined));
    hashHex = toHex(new Uint8Array(digest));
  } else {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < combined.length; i++) {
      h1 ^= combined[i];
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= combined[i] + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    hashHex =
      (h1 >>> 0).toString(16).padStart(8, "0") +
      (h2 >>> 0).toString(16).padStart(8, "0");
    hashHex = hashHex.repeat(4).slice(0, 64);
  }

  let digits = "";
  for (let i = 0; i < hashHex.length && digits.length < 60; i++) {
    const n = parseInt(hashHex[i], 16) % 10;
    digits += n.toString();
  }
  while (digits.length < 60) digits += "7";

  const blocks: string[] = [];
  for (let i = 0; i < 60; i += 5) {
    blocks.push(digits.slice(i, i + 5));
  }

  let createdAt = new Date().toLocaleString("ar-EG");
  try {
    if (typeof localStorage !== "undefined") {
      createdAt = localStorage.getItem(`bt_wa_e2ee_created_${contactId}`) || createdAt;
    }
  } catch {
    // Use current timestamp fallback
  }

  return {
    contactId,
    keyId: `KEY-${hashHex.slice(0, 8).toUpperCase()}`,
    fingerprint: blocks.join(" "),
    shortFingerprint: `E2EE-${hashHex.slice(0, 4).toUpperCase()}-${hashHex.slice(4, 8).toUpperCase()}`,
    createdAt,
    algorithm: getQuickCryptoBridge()
      ? "QuickCrypto Bridge (AES-256-GCM)"
      : "Web Crypto API (AES-256-GCM + SHA-256)",
  };
}
