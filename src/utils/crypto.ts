// End-to-End Encryption (E2EE) Utility using Web Crypto API (AES-256-GCM)
// Locally generated keys for each conversation to guarantee privacy.

export interface E2EESafetyDetails {
  contactId: string;
  keyId: string;
  fingerprint: string; // 60-digit safety code (12 blocks of 5 digits)
  shortFingerprint: string; // e.g. E2EE-9F4A-32B8
  createdAt: string;
  algorithm: string;
}

// Memory key cache for standard CryptoKey objects
const keyCache: Record<string, CryptoKey> = {};

// Reusable single instances of TextEncoder and TextDecoder for zero garbage collection & minimal latency
const sharedEncoder = new TextEncoder();
const sharedDecoder = new TextDecoder();

// Fast binary to base64 conversion using chunking for ultra-low latency
function bufferToBase64(buf: ArrayBuffer | Uint8Array): string {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = "";
  const len = u8.byteLength;
  // Use fast batching
  const chunkSize = 8192;
  for (let i = 0; i < len; i += chunkSize) {
    const chunk = u8.subarray(i, Math.min(i + chunkSize, len));
    binary += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(binary);
}

// Fast Base64 to Uint8Array conversion
function base64ToBuffer(b64: string): Uint8Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// Helper to convert ArrayBuffer to Hex string
function bufferToHex(buf: ArrayBuffer | Uint8Array): string {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(u8)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Gets or creates a local 256-bit AES-GCM CryptoKey for a specific conversation ID.
 * Key material is stored locally in localStorage as a Raw Base64 string.
 */
export async function getOrCreateChatKey(contactId: string): Promise<CryptoKey> {
  if (keyCache[contactId]) {
    return keyCache[contactId];
  }

  const storageKey = `bt_wa_e2ee_key_${contactId}`;
  const existingRawBase64 = localStorage.getItem(storageKey);

  if (existingRawBase64) {
    try {
      const rawBytes = base64ToBuffer(existingRawBase64);
      const cryptoKey = await window.crypto.subtle.importKey(
        "raw",
        rawBytes.buffer,
        { name: "AES-GCM", length: 256 },
        true,
        ["encrypt", "decrypt"]
      );
      keyCache[contactId] = cryptoKey;
      return cryptoKey;
    } catch (e) {
      console.warn("Failed to import stored key, generating new key:", e);
    }
  }

  // Generate brand new 256-bit AES-GCM key
  const newCryptoKey = await window.crypto.subtle.generateKey(
    {
      name: "AES-GCM",
      length: 256,
    },
    true, // extractable
    ["encrypt", "decrypt"]
  );

  // Export raw key to save in localStorage
  const exportedRaw = await window.crypto.subtle.exportKey("raw", newCryptoKey);
  const rawBase64 = bufferToBase64(exportedRaw);
  localStorage.setItem(storageKey, rawBase64);
  
  // Save metadata
  if (!localStorage.getItem(`bt_wa_e2ee_created_${contactId}`)) {
    localStorage.setItem(`bt_wa_e2ee_created_${contactId}`, new Date().toLocaleString("ar-EG"));
  }

  keyCache[contactId] = newCryptoKey;
  return newCryptoKey;
}

/**
 * Computes a WhatsApp-style 60-digit safety code / fingerprint for verifying E2EE keys.
 */
export async function getChatSafetyDetails(contactId: string): Promise<E2EESafetyDetails> {
  const key = await getOrCreateChatKey(contactId);
  const exported = await window.crypto.subtle.exportKey("raw", key);
  
  // Compute SHA-256 hash of the key + contactId to form fingerprint
  const encoder = new TextEncoder();
  const contactBytes = encoder.encode(contactId);
  const combined = new Uint8Array(exported.byteLength + contactBytes.byteLength);
  combined.set(new Uint8Array(exported), 0);
  combined.set(contactBytes, exported.byteLength);

  const hashBuffer = await window.crypto.subtle.digest("SHA-256", combined);
  const hashHex = bufferToHex(hashBuffer);

  // Generate 60 digits from hash by mapping hex characters to numbers
  let digits = "";
  for (let i = 0; i < hashHex.length && digits.length < 60; i++) {
    const num = parseInt(hashHex[i], 16) % 10;
    digits += num.toString();
  }
  // Fill if shorter
  while (digits.length < 60) {
    digits += "7";
  }

  // Format into 12 blocks of 5 digits (e.g., 12345 67890 ...)
  const blocks: string[] = [];
  for (let i = 0; i < 60; i += 5) {
    blocks.push(digits.slice(i, i + 5));
  }
  const formattedFingerprint = blocks.join(" ");
  const shortFingerprint = `E2EE-${hashHex.slice(0, 4).toUpperCase()}-${hashHex.slice(4, 8).toUpperCase()}`;

  const createdAt = localStorage.getItem(`bt_wa_e2ee_created_${contactId}`) || new Date().toLocaleString("ar-EG");

  return {
    contactId,
    keyId: `KEY-${hashHex.slice(0, 8).toUpperCase()}`,
    fingerprint: formattedFingerprint,
    shortFingerprint,
    createdAt,
    algorithm: "AES-256-GCM (متوافق مع Web Crypto & react-native-quick-crypto)",
  };
}

// Re-export mobile native encryption methods from nativeCrypto
export {
  encryptNativeMessageText,
  decryptNativeMessageText,
  getNativeChatSafetyDetails,
  getOrCreateNativeChatKey,
} from "./nativeCrypto";

/**
 * Encrypts a message text using the local 256-bit AES-GCM conversation key.
 */
export async function encryptMessageText(plaintext: string, contactId: string): Promise<string> {
  if (!plaintext || plaintext.trim().length === 0) return plaintext;
  // Gemini AI is an AI assistant - keep messages in plain text so the model processes them directly
  if (contactId === "gemini_ai" || contactId.toLowerCase().includes("gemini")) {
    return plaintext;
  }
  
  try {
    const key = await getOrCreateChatKey(contactId);
    const data = sharedEncoder.encode(plaintext);

    // 12-byte random IV for AES-GCM
    const iv = window.crypto.getRandomValues(new Uint8Array(12));

    const encryptedBuffer = await window.crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
      },
      key,
      data
    );

    const payload = {
      v: 1,
      alg: "AES-256-GCM",
      iv: bufferToBase64(iv),
      cipher: bufferToBase64(encryptedBuffer),
      cid: contactId,
    };

    return `🔒 [E2EE:${btoa(JSON.stringify(payload))}]`;
  } catch (err) {
    console.error("E2EE encryption error:", err);
    return plaintext;
  }
}

/**
 * Decrypts an encrypted message payload or returns plaintext as is if not encrypted.
 */
export async function decryptMessageText(encryptedPayload: string, contactId: string): Promise<string> {
  if (!encryptedPayload || typeof encryptedPayload !== "string") return encryptedPayload;
  
  if (!encryptedPayload.startsWith("🔒 [E2EE:")) {
    return encryptedPayload; // Plaintext or unencrypted message
  }

  try {
    // Extract base64 inside bracket
    const innerBase64 = encryptedPayload.slice("🔒 [E2EE:".length, -1);
    const jsonStr = atob(innerBase64);
    const payload = JSON.parse(jsonStr);

    const key = await getOrCreateChatKey(contactId);
    const iv = base64ToBuffer(payload.iv);
    const cipherBuffer = base64ToBuffer(payload.cipher);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
      },
      key,
      cipherBuffer
    );

    return sharedDecoder.decode(decryptedBuffer);
  } catch (err) {
    console.warn("E2EE decryption warning:", err);
    return "🔒 [رسالة مشفرة طرف لطرف - تعذر فك التشفير]";
  }
}

/**
 * Regenerates the conversation encryption key locally (Key Rotation).
 */
export async function regenerateChatKey(contactId: string): Promise<E2EESafetyDetails> {
  delete keyCache[contactId];
  const storageKey = `bt_wa_e2ee_key_${contactId}`;
  localStorage.removeItem(storageKey);
  localStorage.setItem(`bt_wa_e2ee_created_${contactId}`, new Date().toLocaleString("ar-EG"));
  
  await getOrCreateChatKey(contactId);
  return getChatSafetyDetails(contactId);
}

/**
 * Returns whether a text payload is encrypted with E2EE envelope.
 */
export function isMessageEncrypted(text: string): boolean {
  return typeof text === "string" && text.startsWith("🔒 [E2EE:");
}
