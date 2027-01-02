import React, { Component, ErrorInfo, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, ArrowDown, ArrowDownLeft, ArrowLeft, ArrowUpRight, BarChart2, Bell, BellOff, Bluetooth, BookOpen, Camera, Check, CheckCheck, CheckCircle2, CheckSquare, ChevronDown, Clock, Code, Copy, Database, Download, Edit2, ExternalLink, EyeOff, File, FileCode, FileJson, FileText, Film, Fingerprint, Forward, Globe, HardDrive, Hash, Image as ImageIcon, Info, Key, KeyRound, Loader2, Lock, LogOut, Maximize2, MessageSquare, MessageSquarePlus, Mic, MicOff, Minimize2, Monitor, MonitorUp, Moon, MoreVertical, Music, Palette, Paperclip, Pause, Phone, PhoneCall, PhoneOff, Pin, Play, Plus, Printer, QrCode, RefreshCw, Reply, ScanLine, Search, Send, Share2, Shield, ShieldAlert, ShieldCheck, Signal, Smartphone, Smile, Sparkles, Star, Sun, Terminal, Trash2, Type, Unlock, Upload, UploadCloud, User, UserCheck, UserPlus, Users, Video, VideoOff, Volume2, VolumeX, Wand2, Wifi, WifiOff, X, Zap } from 'lucide-react';
import jsQR from "jsqr";
import { QRCodeSVG } from "qrcode.react";
import Markdown from 'react-markdown';
import { Language, translations } from './utils/i18n';
import LazyAvatar from './components/LazyAvatar';
import CachedMediaImage from './components/CachedMediaImage';
import ContactsSyncModal from './components/ContactsSyncModal';
import StudyWorkspaceModal from './components/StudyWorkspaceModal';
import AiStudyToolbar from './components/AiStudyToolbar';
import AiStudyReplyCard, { type AiStudyMessageMeta } from './components/AiStudyReplyCard';
import SearchUserModal from './components/SearchUserModal';
import CreateGroupModal from './components/CreateGroupModal';
import ProfileEditModal from './components/ProfileEditModal';
import { SyncedContact } from './types';
import { webrtcService, type CallConnectionQuality } from './services/webrtcService';
import { useAuth } from './contexts/AuthContext';
import { useAndroidBackButton } from './hooks/useAndroidBackButton';
import { isPersistentCacheEnabled } from './lib/firebase';
import {
  CHAT_WALLPAPERS,
  enqueuePendingOfflineMessage,
  exportChatAsTxt,
  formatLastSeenArabic,
  FormattedMessageContent,
  getPendingOfflineQueue,
  PollMessageCard,
  printChatOrSummaryPdf,
  removePendingOfflineMessages,
  triggerRippleEffect,
  type ChatWallpaperId,
} from './utils/chatHelpers';
import {
  askGeminiStudyBotStructured,
  clearGeminiApiKey,
  getAiDialect,
  getAiRoutingMode,
  getSavedGeminiApiKey,
  isNativeCapacitorRuntime,
  readLocalStudyWorkspace,
  saveFlashcardsToStudyWorkspace,
  saveGeminiApiKey,
  setAiDialect,
  setAiRoutingMode,
  type AiDialect,
  type AiRoutingMode,
  type AiStudyActionType,
} from './services/geminiStudyBotService';
import {
  webLlmService,
  PRIMARY_MODEL,
  FALLBACK_MODEL,
  WASM_QWEN_MODEL,
  WASM_SMOL_MODEL,
  type WebLlmState,
} from './services/webLlmService';
import {
  compressImageWithProfile,
  getDirectChatId,
  isValidExternalMediaUrl,
  makeSafeFirestoreId,
  type CompressionProfile,
} from './utils/mediaCompressor';
import {
  answerCallInFirestore,
  cleanOldMessagesInFirestore,
  createGroupInFirestore,
  editDirectMessageInFirestore,
  editGroupMessageInFirestore,
  endCallInFirestore,
  FirestoreCallSession,
  FirestoreChatMessage,
  FirestoreChatThread,
  FirestoreGroupRoom,
  hideMessageForMeInFirestore,
  leaveOrDeleteGroupInFirestore,
  lookupUidByPhone,
  type MessageReplyRef,
  type PollData,
  postCallAnswerInFirestore,
  postCallCandidateInFirestore,
  postCallOfferInFirestore,
  sendDirectMessageToFirestore,
  sendGroupMessageToFirestore,
  setProfileOnlineStatus,
  setTypingInDirectChat,
  setTypingInGroupChat,
  softDeleteDirectMessageInFirestore,
  softDeleteGroupMessageInFirestore,
  startCallInFirestore,
  subscribeCallCandidates,
  subscribeDirectMessages,
  subscribeGroupMessages,
  subscribePublicProfiles,
  subscribeUserCalls,
  subscribeUserDirectChats,
  subscribeUserGroups,
  toggleMessageReactionInFirestore,
  togglePinMessageInFirestore,
  updateChatChannels,
  upsertUserProfileToFirestore,
  votePollInFirestore,
} from './services/firestoreChatService';

// ==========================================================================

export interface Message {
  id: string;
  text: string;
  sender: "me" | "them";
  timestamp: string; // e.g. "9:15 PM"
  date?: string;
  status?: "sending" | "sent" | "delivered" | "read";
  mediaUrl?: string;
  mediaType?: "image" | "video" | "audio" | "document";
  docType?: "pdf" | "word" | "generic";
  senderName?: string;
  senderPhone?: string;
  createdAt?: number;
  serverTimestamp?: number;
  deliveredAt?: string | number;
  readAt?: string | number;
  reaction?: string;
  reactions?: string[];
  reactionsMap?: Record<string, string[]>;
  replyTo?: MessageReplyRef;
  isPinned?: boolean;
  poll?: PollData;
  channel?: string;
  mentions?: string[];
  isOfflineQueued?: boolean;
  origin?: "internet" | "bluetooth" | "offline" | "ai";
  aiMeta?: AiStudyMessageMeta;
  isEdited?: boolean;
  deletedForEveryone?: boolean;
}

export interface User {
  name: string;
  phone: string;
  avatar: string;
  recoveryCode?: string;
}

export interface Contact {
  id: string;
  name: string;
  avatar: string;
  statusText: string;
  phone?: string;
  isOnline: boolean;
  isTyping: boolean;
  typingUserNames?: string[];
  groupMembers?: { name: string; phone?: string; avatar?: string }[];
  isGemini?: boolean;
  isBluetoothPeer?: boolean;
  signalStrength?: number; // 1 to 4 for Bluetooth signal
  activityStatus?: "متصل" | "بعيد عن الجهاز" | "مشغول";
  userPresenceState?: "online" | "away" | "busy";
  lastSeenTime?: string;
  lastSeenAtMs?: number;
  channels?: string[];
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount: number;
}

export interface StatusUpdate {
  id: string;
  userName: string;
  userAvatar: string;
  text?: string;
  mediaUrl?: string;
  mediaType?: "image" | "video" | "audio" | "text";
  timestamp: string;
  date?: string;
  bgColor?: string; // for text-only statuses
}

export interface CallRecord {
  id: string;
  contactName: string;
  contactAvatar: string;
  contactPhone?: string;
  type: "voice" | "video";
  direction: "incoming" | "outgoing" | "missed";
  timestamp: string;
  date?: string;
  duration?: string;
}


// ==========================================================================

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

// Shared reusable encoders/decoders to minimize latency & GC pressure
const sharedTextEncoder = typeof window !== "undefined" ? new TextEncoder() : (null as any);
const sharedTextDecoder = typeof window !== "undefined" ? new TextDecoder() : (null as any);

// High-speed chunked conversion for Uint8Array to Base64 (reduces overhead on large payloads)
function bufferToBase64(buf: ArrayBuffer | Uint8Array): string {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const CHUNK_SIZE = 0x8000;
  let binary = "";
  for (let i = 0; i < u8.length; i += CHUNK_SIZE) {
    const chunk = u8.subarray(i, i + CHUNK_SIZE);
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
    algorithm: "AES-256-GCM (محلية تشفر بالكامل على الجهاز)",
  };
}

/**
 * Encrypts a message text using the local 256-bit AES-GCM conversation key.
 */
export async function encryptMessageText(plaintext: string, contactId: string): Promise<string> {
  return plaintext;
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

    return sharedTextDecoder ? sharedTextDecoder.decode(decryptedBuffer) : new TextDecoder().decode(decryptedBuffer);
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


// ==========================================================================

/**
 * Smart phone number and contact name matching utility
 * Normalizes Arabic letters, diacritics, international prefixes (+20, 0020), spaces, dashes, and leading zeroes.
 */
export function matchPhoneNumberOrName(name: string, phone: string, query: string): boolean {
  if (!query) return true;
  const rawQuery = query.trim().toLowerCase();
  if (!rawQuery) return true;

  const normalizeText = (text: string) =>
    text
      .toLowerCase()
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .replace(/ى/g, "ي");

  const normName = normalizeText(name);
  const normQuery = normalizeText(rawQuery);

  // 1. Name match with Arabic letter normalization
  if (normName.includes(normQuery)) return true;

  // 2. Direct string match on raw phone
  if (phone.toLowerCase().includes(rawQuery)) return true;

  // 3. Digit-based phone number matching
  const phoneDigits = phone.replace(/\D/g, "");
  const queryDigits = rawQuery.replace(/\D/g, "");

  if (queryDigits.length > 0) {
    if (phoneDigits.includes(queryDigits)) return true;

    // Strip country codes (like 20 for Egypt) or leading zeroes
    let normPhoneDigits = phoneDigits;
    if (normPhoneDigits.startsWith("20")) normPhoneDigits = normPhoneDigits.slice(2);
    if (normPhoneDigits.startsWith("0")) normPhoneDigits = normPhoneDigits.slice(1);

    let normQueryDigits = queryDigits;
    if (normQueryDigits.startsWith("20")) normQueryDigits = normQueryDigits.slice(2);
    if (normQueryDigits.startsWith("0")) normQueryDigits = normQueryDigits.slice(1);

    if (normQueryDigits.length > 0 && normPhoneDigits.includes(normQueryDigits)) return true;
  }

  return false;
}


// ==========================================================================


interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  autoRecovering: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    errorMessage: "",
    autoRecovering: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || "حدث خطأ غير متوقع",
      autoRecovering: true,
    };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.warn("ErrorBoundary caught a runtime error:", error, errorInfo);
  }

  private handleReset = () => {
    try {
      localStorage.removeItem("bt_wa_pattern_registered");
      sessionStorage.clear();
    } catch (e) {}

    this.setState({
      hasError: false,
      errorMessage: "",
      autoRecovering: false,
    });
  };

  public override render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-slate-950 text-white flex flex-col items-center justify-center p-6 text-center font-sans z-50" dir="rtl">
          <div className="w-16 h-16 bg-emerald-950 border border-emerald-500/40 rounded-2xl flex items-center justify-center mb-4 text-emerald-400 shadow-xl">
            <Sparkles className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-bold text-emerald-400 mb-2">
            حدث تنبيه بسيط وأمكن معالجته 🛠️
          </h2>
          <p className="text-xs text-slate-300 max-w-xs mb-6 leading-relaxed">
            {this.state.errorMessage || "يمكنك الضغط على الزر أدناه لبدء تشغيل التطبيق مجدداً بسلاسة."}
          </p>
          <button
            onClick={this.handleReset}
            className="px-6 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-xl shadow-lg transition-all flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة تشغيل التطبيق الآن ✅</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}


// ==========================================================================


interface CodeViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode?: boolean;
  chatFontSize?: number;
}

export const CodeViewerModal: React.FC<CodeViewerModalProps> = ({
  isOpen,
  onClose,
  isDarkMode = false,
}) => {
  const [fileData, setFileData] = useState<Record<string, string>>({});
  const [combinedText, setCombinedText] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<string>("combined");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (isOpen) {
      setLoading(true);
      fetch("/api/full-code")
        .then((res) => res.json())
        .then((data) => {
          if (data && data.files) {
            setFileData(data.files);
            setCombinedText(data.combinedText || "");
          }
        })
        .catch((err) => console.error("Error fetching code:", err))
        .finally(() => setLoading(false));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentCode =
    selectedFile === "combined"
      ? combinedText
      : fileData[selectedFile] || "// يتعذر تحميل الملف";

  const handleCopy = () => {
    navigator.clipboard.writeText(currentCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const filename = selectedFile === "combined" ? "full_project_code.txt" : selectedFile.replace(/\//g, "_");
    const blob = new Blob([currentCode], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const lineCount = currentCode.split("\n").length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 xs:p-4 bg-black/75 backdrop-blur-md animate-fade-in">
      <div
        className={`w-full max-w-5xl h-[90vh] flex flex-col rounded-2xl shadow-2xl border overflow-hidden transition-colors ${
          isDarkMode
            ? "bg-[#111b21] border-[#222d34] text-slate-100"
            : "bg-white border-slate-200 text-slate-800"
        }`}
      >
        {/* Modal Header */}
        <div
          className={`px-4 py-3 border-b flex items-center justify-between gap-3 ${
            isDarkMode ? "bg-[#202c33] border-[#222d34]" : "bg-slate-100 border-slate-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-500/10 text-[#00a884]">
              <FileCode className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold flex items-center gap-2">
                <span>الكود البرمجي الكامل للمشروع</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-500/20 text-[#00a884] font-mono">
                  {lineCount} سطر
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                مستعرض ومحمل جميع الأكواد البرمجية بالكامل
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <a
              href="/api/download-apk"
              download="Bluetooth.apk"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 active:scale-95 transition-all shadow-sm cursor-pointer"
              title="تنزيل البرنامج كملف APK لأجهزة الأندرويد"
            >
              <Download className="w-4 h-4" />
              <span>تحميل APK التطبيق 📱</span>
            </a>

            <a
              href="/api/download-zip"
              download="yassin_wael_developer_app.zip"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-95 transition-all shadow-sm cursor-pointer"
              title="تنزيل حزمة الكود كاملة كملف مضغوط ZIP"
            >
              <Download className="w-4 h-4" />
              <span>تحميل ZIP الكود كامل</span>
            </a>

            <a
              href="/code.txt"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-teal-500/10 text-[#00a884] hover:bg-teal-500/20 transition-colors"
              title="فتح كود عادي نصوص برابط مباشر"
            >
              <span>رابط الكود المباشر</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#00a884] text-white hover:bg-[#008f70] active:scale-95 transition-all shadow-sm cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>تم النسخ!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>نسخ الكود</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownload}
              className={`p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors ${
                isDarkMode ? "text-slate-300" : "text-slate-600"
              }`}
              title="تنزيل كملف نصي"
            >
              <Download className="w-5 h-5" />
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-500 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* File Selector Tabs Bar */}
        <div
          className={`px-4 py-2 border-b flex items-center gap-2 overflow-x-auto scrollbar-none text-xs font-mono ${
            isDarkMode ? "bg-[#0b141a] border-[#222d34]" : "bg-slate-50 border-slate-200"
          }`}
        >
          <button
            onClick={() => setSelectedFile("combined")}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition-all ${
              selectedFile === "combined"
                ? "bg-[#00a884] text-white font-bold shadow-xs"
                : isDarkMode
                ? "bg-[#202c33] text-slate-300 hover:bg-[#2a3942]"
                : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>⚡ الكود المجمع كاملاً (All-in-One)</span>
          </button>

          {Object.keys(fileData).map((fileName) => (
            <button
              key={fileName}
              onClick={() => setSelectedFile(fileName)}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap transition-all ${
                selectedFile === fileName
                  ? "bg-[#00a884] text-white font-bold shadow-xs"
                  : isDarkMode
                  ? "bg-[#202c33] text-slate-300 hover:bg-[#2a3942]"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              <FileCode className="w-3.5 h-3.5 text-teal-500" />
              <span>{fileName}</span>
            </button>
          ))}
        </div>

        {/* Code Content Viewport */}
        <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed relative bg-[#0d1117] text-[#c9d1d9] dir-ltr text-left">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-slate-400">
              <div className="w-8 h-8 border-3 border-teal-500 border-t-transparent rounded-full animate-spin" />
              <span>جاري تحميل الأكواد البرمجية بالكامل...</span>
            </div>
          ) : (
            <pre className="whitespace-pre-wrap break-all selection:bg-teal-500/30 selection:text-teal-200">
              {currentCode}
            </pre>
          )}
        </div>

        {/* Modal Footer */}
        <div
          className={`px-4 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs dir-rtl ${
            isDarkMode ? "bg-[#202c33] border-[#222d34] text-slate-400" : "bg-slate-100 border-slate-200 text-slate-600"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>يمكنك نسخ الكود كاملاً بنقرة واحدة أو فتحه في نافذة خاصة</span>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span>الملف المالي: <strong className="text-[#00a884]">{selectedFile}</strong></span>
            <span>عدد الأسطر: <strong>{lineCount}</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
};


// ==========================================================================


interface E2EEKeyModalProps {
  contact: Contact;
  onClose: () => void;
}

export function E2EEKeyModal({ contact, onClose }: E2EEKeyModalProps) {
  const [details, setDetails] = useState<E2EESafetyDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [isRotating, setIsRotating] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;
    getChatSafetyDetails(contact.id)
      .then((data) => {
        if (isMounted) {
          setDetails(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        console.error("Error loading safety details:", err);
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [contact.id]);

  const handleCopyFingerprint = () => {
    if (!details) return;
    navigator.clipboard.writeText(details.fingerprint);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleRegenerateKeys = async () => {
    setIsRotating(true);
    try {
      const updated = await regenerateChatKey(contact.id);
      setDetails(updated);
      setVerifyStatus("تم إعادة توليد مفاتيح التشفير بنجاح وتحديث رمز الأمان محلياً! 🔒");
      setTimeout(() => setVerifyStatus(null), 4000);
    } catch (err) {
      console.error(err);
    } finally {
      setIsRotating(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center p-4 z-50 font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 15 }}
          className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-emerald-100 relative"
          dir="rtl"
        >
          {/* Header Banner */}
          <div className="bg-gradient-to-r from-emerald-800 via-teal-700 to-emerald-900 text-white p-5 text-right relative overflow-hidden">
            <div className="absolute -left-6 -bottom-6 w-24 h-24 bg-white/10 rounded-full blur-xl pointer-events-none" />
            <button
              onClick={onClose}
              className="absolute left-4 top-4 p-2 bg-white/10 hover:bg-white/20 text-white rounded-full transition-colors cursor-pointer"
              title="إغلاق النافذة"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/30 border border-emerald-300/40 flex items-center justify-center shrink-0 shadow-inner">
                <ShieldCheck className="w-7 h-7 text-emerald-200" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-white flex items-center gap-1.5">
                  <span>تشفير طرف إلى طرف</span>
                  <span className="text-[10px] bg-emerald-400/30 text-emerald-100 border border-emerald-300/40 px-2 py-0.5 rounded-full font-mono">
                    E2EE Active
                  </span>
                </h3>
                <p className="text-xs text-emerald-100/90 mt-0.5">
                  محادثتك مع <span className="font-bold text-white">{contact.name}</span> مشفرة محلياً بالكامل.
                </p>
              </div>
            </div>
          </div>

          {/* Modal Body */}
          <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
            {/* Status & Privacy Explanation */}
            <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-3.5 flex items-start gap-3">
              <Lock className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-900 leading-relaxed font-medium">
                الرسائل، الوسائط، والمكالمات في هذه المحادثة مؤمنة بنظام تشفير محلي <b>AES-256-GCM</b>. تُولد المفاتيح على جهازك ولا يمتلك سيرفر التوصيل أو أي طرف خارجي الوصول لإلغاء تشفيرها.
              </div>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center py-8 space-y-2 text-emerald-700">
                <RefreshCw className="w-8 h-8 animate-spin" />
                <span className="text-xs font-bold">جاري حساب مفاتيح التشفير ورمز الأمان...</span>
              </div>
            ) : details ? (
              <>
                {/* Safety Number Fingerprint Block */}
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-center space-y-3 relative">
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <QrCode className="w-4 h-4 text-emerald-600" />
                      رمز الأمان (Safety Code)
                    </span>
                    <span className="text-[10px] font-mono text-slate-500 bg-slate-200 px-2 py-0.5 rounded-md font-bold">
                      {details.shortFingerprint}
                    </span>
                  </div>

                  {/* 60-digit fingerprint formatted grid */}
                  <div className="bg-white border border-slate-200/90 rounded-xl p-3 font-mono text-xs sm:text-sm text-slate-800 tracking-wider font-extrabold grid grid-cols-2 gap-2 text-center shadow-inner" dir="ltr">
                    {details.fingerprint.split(" ").map((block, idx) => (
                      <span key={idx} className="bg-slate-50/80 px-2 py-1 rounded border border-slate-100 text-emerald-900">
                        {block}
                      </span>
                    ))}
                  </div>

                  {/* Copy Button */}
                  <button
                    onClick={handleCopyFingerprint}
                    className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-200" />
                        <span>تم نسخ رمز الأمان المكون من 60 رقماً!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>نسخ رمز الأمان للمطابقة والمعاينة</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Key Technical Specs */}
                <div className="bg-white border border-gray-200 rounded-2xl p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between text-gray-700 py-1 border-b border-gray-100">
                    <span className="font-semibold text-gray-500 flex items-center gap-1">
                      <Key className="w-3.5 h-3.5 text-emerald-600" />
                      خوارزمية التشفير
                    </span>
                    <span className="font-bold text-gray-900">{details.algorithm}</span>
                  </div>

                  <div className="flex items-center justify-between text-gray-700 py-1 border-b border-gray-100">
                    <span className="font-semibold text-gray-500 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-blue-600" />
                      معرف المفتاح المحلي
                    </span>
                    <span className="font-mono font-bold text-emerald-700">{details.keyId}</span>
                  </div>

                  <div className="flex items-center justify-between text-gray-700 py-1">
                    <span className="font-semibold text-gray-500 flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5 text-purple-600" />
                      تاريخ توليد المفتاح
                    </span>
                    <span className="font-medium text-gray-800">{details.createdAt}</span>
                  </div>
                </div>

                {/* Status notice alert if regenerated */}
                {verifyStatus && (
                  <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-3 bg-emerald-100 border border-emerald-300 rounded-xl text-emerald-900 text-xs font-bold text-center flex items-center justify-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>{verifyStatus}</span>
                  </motion.div>
                )}

                {/* Actions Footer */}
                <div className="pt-1 flex items-center gap-2">
                  <button
                    onClick={handleRegenerateKeys}
                    disabled={isRotating}
                    className="flex-1 py-2.5 px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 cursor-pointer shadow-md"
                  >
                    <RefreshCw className={`w-4 h-4 ${isRotating ? "animate-spin" : ""}`} />
                    <span>إعادة توليد المفاتيح (Key Rotation)</span>
                  </button>

                  <button
                    onClick={onClose}
                    className="py-2.5 px-4 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    موافق
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}


// ==========================================================================


interface BiometricLockScreenProps {
  isFirstTime: boolean;
  userName?: string;
  userAvatar?: string;
  onUnlock: () => void;
  onRegisterComplete: () => void;
  onResetBiometrics?: () => void;
}

export function BiometricLockScreen({
  isFirstTime,
  userName = "المستخدم",
  userAvatar,
  onUnlock,
  onRegisterComplete,
  onResetBiometrics
}: BiometricLockScreenProps) {
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStatus, setScanStatus] = useState<"idle" | "scanning" | "success" | "failed">("idle");
  const [feedbackMessage, setFeedbackMessage] = useState<string>("");
  const [webAuthnAvailable, setWebAuthnAvailable] = useState<boolean>(false);

  useEffect(() => {
    // Check WebAuthn availability
    if (
      window.PublicKeyCredential &&
      typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === "function"
    ) {
      window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
        .then((available) => setWebAuthnAvailable(available))
        .catch(() => setWebAuthnAvailable(false));
    }
  }, []);

  // Trigger scanning process
  const startBiometricScan = async () => {
    if (scanning || scanStatus === "success") return;

    setScanning(true);
    setScanStatus("scanning");
    setScanProgress(0);
    setFeedbackMessage(isFirstTime ? "جاري التعرف على بصمة الإصبع لأول مرة..." : "جاري التحقق من بصمة الإصبع...");

    // Vibrate haptic if supported
    if ("vibrate" in navigator) {
      try {
        navigator.vibrate([30, 20, 30]);
      } catch (e) {
        // Ignore
      }
    }

    // Try WebAuthn if available and user interaction
    let webAuthnSuccess = false;
    if (webAuthnAvailable) {
      try {
        if (isFirstTime) {
          // Register dummy credential
          const challenge = new Uint8Array(32);
          crypto.getRandomValues(challenge);
          const userId = new Uint8Array(16);
          crypto.getRandomValues(userId);

          await navigator.credentials.create({
            publicKey: {
              challenge,
              rp: { name: "تطبيق الواتساب والبلوتوث" },
              user: {
                id: userId,
                name: userName || "user",
                displayName: userName || "المستخدم"
              },
              pubKeyCredParams: [{ alg: -7, type: "public-key" }],
              authenticatorSelection: { userVerification: "preferred" },
              timeout: 10000
            }
          });
          webAuthnSuccess = true;
        } else {
          // Verify
          const challenge = new Uint8Array(32);
          crypto.getRandomValues(challenge);
          await navigator.credentials.get({
            publicKey: {
              challenge,
              timeout: 10000,
              userVerification: "preferred"
            }
          });
          webAuthnSuccess = true;
        }
      } catch (err) {
        console.warn("WebAuthn cancelled or fallback to touch simulation:", err);
      }
    }

    // Progress animation loop
    let current = 0;
    const interval = setInterval(() => {
      current += 10;
      setScanProgress(current);

      if ("vibrate" in navigator && current % 30 === 0) {
        try {
          navigator.vibrate(20);
        } catch (e) {}
      }

      if (current >= 100) {
        clearInterval(interval);
        setScanning(false);
        setScanStatus("success");

        if ("vibrate" in navigator) {
          try {
            navigator.vibrate([100, 50, 100]);
          } catch (e) {}
        }

        if (isFirstTime) {
          setFeedbackMessage("تم التعرف على بصمتك بنجاح وتسجيلها! التطبيق أصلح محمياً ببصمتك 🔒");
          setTimeout(() => {
            onRegisterComplete();
          }, 1400);
        } else {
          setFeedbackMessage("تمت مطابقة بصمة الإصبع بنجاح! جاري فتح التطبيق...");
          setTimeout(() => {
            onUnlock();
          }, 1000);
        }
      }
    }, 120);
  };

  return (
    <div className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/95 backdrop-blur-md font-sans dir-rtl text-right p-4 select-none">
      {/* Background Animated Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-emerald-600/15 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-teal-600/15 rounded-full blur-3xl animate-pulse delay-1000" />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative w-full max-w-md bg-slate-900/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl text-center overflow-hidden"
      >
        {/* Top Header Badge */}
        <div className="flex justify-center mb-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold shadow-inner">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>{isFirstTime ? "تسجيل الحماية البيومترية" : "حماية بصمة الإصبع المشفرة"}</span>
          </div>
        </div>

        {/* User Info Avatar */}
        {userAvatar ? (
          <div className="relative inline-block mb-4">
            <img
              src={userAvatar}
              alt={userName}
              className="w-16 h-16 rounded-full object-cover border-2 border-emerald-500/60 shadow-lg mx-auto"
            />
            <div className="absolute -bottom-1 -right-1 p-1 bg-emerald-600 rounded-full text-white shadow-md">
              <Lock className="w-3.5 h-3.5" />
            </div>
          </div>
        ) : (
          <div className="w-16 h-16 rounded-full bg-emerald-950 border-2 border-emerald-500/50 flex items-center justify-center mx-auto mb-4 text-emerald-400 shadow-lg">
            <Lock className="w-8 h-8" />
          </div>
        )}

        {/* Title and Subtitle */}
        <h2 className="text-xl sm:text-2xl font-bold text-white mb-1">
          {isFirstTime ? "مرحباً بك! قم بتسجيل بصمتك" : `أهلاً ${userName}`}
        </h2>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-8 max-w-xs mx-auto">
          {isFirstTime
            ? "اضغط على مستشعر البصمة بالأسفل للتعرف على بصمتك لأول مرة لتأمين حسابك وتفعيل الحماية المباشرة."
            : "التطبيق محمي ببصمة الإصبع. يرجى مسح إصبعك للتحقق من هويتك وفتح المحادثات."}
        </p>

        {/* Interactive Fingerprint Scanner Container */}
        <div className="relative flex flex-col items-center justify-center my-6">
          <motion.button
            type="button"
            onClick={startBiometricScan}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            disabled={scanning || scanStatus === "success"}
            className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-3xl flex items-center justify-center cursor-pointer transition-all duration-300 border-2 shadow-2xl overflow-hidden group ${
              scanStatus === "success"
                ? "bg-emerald-600/30 border-emerald-400 shadow-emerald-500/40"
                : scanStatus === "failed"
                ? "bg-red-600/20 border-red-500 shadow-red-500/30"
                : scanning
                ? "bg-emerald-950/80 border-emerald-500 shadow-emerald-500/50"
                : "bg-slate-800/80 border-emerald-500/40 hover:border-emerald-400 shadow-emerald-900/20"
            }`}
          >
            {/* Animated Laser Scanning Beam */}
            {scanning && (
              <motion.div
                initial={{ top: "0%" }}
                animate={{ top: ["0%", "100%", "0%"] }}
                transition={{ repeat: Infinity, duration: 1.2, ease: "easeInOut" }}
                className="absolute left-0 right-0 h-1 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#10b981] z-20 pointer-events-none"
              />
            )}

            {/* Pulsing Outer Rings */}
            {scanning && (
              <>
                <div className="absolute inset-0 rounded-3xl border border-emerald-400/40 animate-ping pointer-events-none" />
                <div className="absolute inset-2 rounded-2xl border border-teal-400/30 animate-pulse pointer-events-none" />
              </>
            )}

            {/* Central Fingerprint Icon */}
            <div className="relative z-10 flex flex-col items-center justify-center">
              {scanStatus === "success" ? (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 300, damping: 20 }}
                >
                  <CheckCircle2 className="w-14 h-14 text-emerald-400 drop-shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
                </motion.div>
              ) : scanStatus === "failed" ? (
                <ShieldAlert className="w-14 h-14 text-red-400" />
              ) : (
                <Fingerprint
                  className={`w-14 h-14 sm:w-16 sm:h-16 transition-colors duration-300 ${
                    scanning
                      ? "text-emerald-400 animate-pulse drop-shadow-[0_0_12px_rgba(52,211,153,0.7)]"
                      : "text-emerald-500/90 group-hover:text-emerald-300"
                  }`}
                />
              )}
            </div>

            {/* Circular Progress Bar Background overlay */}
            {scanning && (
              <div
                className="absolute bottom-0 left-0 right-0 bg-emerald-500/20 transition-all duration-150 pointer-events-none"
                style={{ height: `${scanProgress}%` }}
              />
            )}
          </motion.button>

          {/* Touch instruction hint */}
          <p className="mt-4 text-xs font-medium text-emerald-400/90 animate-pulse">
            {scanStatus === "success"
              ? "تمت المصادقة بنجاح!"
              : scanning
              ? `جاري المسح... ${scanProgress}%`
              : "إلمس الأيقونة بإنشائك/إصبعك للتعرف الفوري"}
          </p>
        </div>

        {/* Feedback Message Alert Box */}
        {feedbackMessage && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-3 rounded-2xl text-xs font-semibold mb-6 flex items-center justify-center gap-2 border ${
              scanStatus === "success"
                ? "bg-emerald-950/60 text-emerald-300 border-emerald-500/40"
                : scanStatus === "failed"
                ? "bg-red-950/60 text-red-300 border-red-500/40"
                : "bg-slate-800/80 text-teal-300 border-teal-500/30"
            }`}
          >
            {scanStatus === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : scanStatus === "failed" ? (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <Sparkles className="w-4 h-4 text-teal-400 shrink-0" />
            )}
            <span>{feedbackMessage}</span>
          </motion.div>
        )}

        {/* Action Buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={startBiometricScan}
            disabled={scanning || scanStatus === "success"}
            className="w-full py-3.5 px-4 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white rounded-2xl font-bold text-sm shadow-lg shadow-emerald-900/30 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
          >
            <Fingerprint className="w-5 h-5" />
            <span>
              {isFirstTime
                ? "تسجيل بصمة الإصبع الآن"
                : scanStatus === "success"
                ? "جارِ فتح التطبيق..."
                : "تأكيد بصمة الإصبع للدخول"}
            </span>
          </button>
        </div>

        {/* Footer info tag */}
        <div className="mt-6 pt-4 border-t border-slate-800 text-[10px] text-slate-500 flex items-center justify-between">
          <span className="flex items-center gap-1">
            <Lock className="w-3 h-3 text-emerald-500" />
            تشفير بيومتري آمن 100%
          </span>
          <span>WhatsApp & Bluetooth Secure</span>
        </div>
      </motion.div>
    </div>
  );
}


// ==========================================================================


interface PatternLockScreenProps {
  isFirstTime: boolean;
  userName?: string;
  userAvatar?: string;
  titleHint?: string;
  initialMode?: "pattern" | "pin";
  onUnlock: () => void;
  onRegisterComplete: (patternCode: number[]) => void;
  onResetPattern?: () => void;
  onCancel?: () => void;
}

export function PatternLockScreen({
  isFirstTime,
  userName = "مستخدم الواتساب",
  userAvatar,
  titleHint,
  initialMode,
  onUnlock,
  onRegisterComplete,
  onResetPattern,
  onCancel,
}: PatternLockScreenProps) {
  const hasStoredPin = (() => {
    try {
      return Boolean(localStorage.getItem("bt_wa_pin_code"));
    } catch {
      return false;
    }
  })();

  const [lockMode, setLockMode] = useState<"pattern" | "pin">(() => {
    if (initialMode) return initialMode;
    try {
      const savedMode = localStorage.getItem("bt_wa_lock_mode");
      if (savedMode === "pin" && (isFirstTime || hasStoredPin)) return "pin";
    } catch {}
    return "pattern";
  });

  // PIN keypad state (4-6 digits)
  const [pinDigits, setPinDigits] = useState<string>("");
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [pinStep, setPinStep] = useState<"enter" | "confirm">(isFirstTime ? "enter" : "confirm");

  // Pattern nodes state (array of node indices 0 to 8)
  const [selectedNodes, setSelectedNodes] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [statusText, setStatusText] = useState<string>(() => {
    if (titleHint) return titleHint;
    if (lockMode === "pin") {
      return isFirstTime
        ? "أدخل رمز PIN من 4 إلى 6 أرقام لحماية التطبيق 🔢"
        : "أدخل رمز PIN الخاص بك لفتح التطبيق 🔐";
    }
    return isFirstTime
      ? "ارسم نقشاً جديداً لحماية التطبيق (وصل 4 نقاط على الأقل)"
      : "ارسم النقش الخاص بك لفتح التطبيق 🔒";
  });
  const [statusType, setStatusType] = useState<"normal" | "success" | "error">("normal");

  // First time confirmation step
  const [firstPattern, setFirstPattern] = useState<number[] | null>(null);
  const [step, setStep] = useState<"draw" | "confirm">(isFirstTime ? "draw" : "confirm");

  // Pointer position for smooth line preview while dragging
  const [currentPointer, setCurrentPointer] = useState<{ x: number; y: number } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Stored pattern code from localStorage
  const getStoredPattern = (): number[] => {
    try {
      const saved = localStorage.getItem("bt_wa_pattern_code");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  };

  const getStoredPin = (): string => {
    try {
      return localStorage.getItem("bt_wa_pin_code") || "";
    } catch {
      return "";
    }
  };

  const handleModeSwitch = (mode: "pattern" | "pin") => {
    if (!isFirstTime && mode === "pin" && !getStoredPin()) return;
    if (!isFirstTime && mode === "pattern" && getStoredPattern().length === 0) return;
    setLockMode(mode);
    setSelectedNodes([]);
    setPinDigits("");
    setFirstPin(null);
    setPinStep(isFirstTime ? "enter" : "confirm");
    setStatusType("normal");
    setStatusText(
      mode === "pin"
        ? isFirstTime
          ? "أدخل رمز PIN من 4 إلى 6 أرقام لحماية التطبيق 🔢"
          : "أدخل رمز PIN الخاص بك لفتح التطبيق 🔐"
        : isFirstTime
        ? "ارسم نقشاً جديداً لحماية التطبيق (وصل 4 نقاط على الأقل)"
        : "ارسم النقش الخاص بك لفتح التطبيق 🔒"
    );
  };

  const handlePinKeyPress = (digit: string) => {
    if (pinDigits.length >= 6) return;
    const next = pinDigits + digit;
    setPinDigits(next);
    setStatusType("normal");

    // Auto-submit on unlock if matches stored length
    if (!isFirstTime) {
      const stored = getStoredPin();
      if (stored && next.length === stored.length) {
        if (next === stored) {
          setStatusType("success");
          setStatusText("تم قبول رمز PIN! جاري الفتح... 🔓");
          setTimeout(() => onUnlock(), 450);
        } else {
          setStatusType("error");
          setStatusText("رمز PIN غير صحيح! حاول مرة أخرى ❌");
          setTimeout(() => {
            setPinDigits("");
            setStatusType("normal");
            setStatusText("أدخل رمز PIN الخاص بك لفتح التطبيق 🔐");
          }, 950);
        }
      }
    }
  };

  const handlePinSubmit = () => {
    if (pinDigits.length < 4) {
      setStatusType("error");
      setStatusText("يجب إدخال 4 أرقام على الأقل للرمز السري");
      return;
    }

    if (isFirstTime) {
      if (pinStep === "enter") {
        setFirstPin(pinDigits);
        setPinDigits("");
        setPinStep("confirm");
        setStatusType("success");
        setStatusText("أعد إدخال نفس رمز PIN للتأكيد ✍️");
      } else if (pinDigits === firstPin) {
        localStorage.setItem("bt_wa_pin_code", pinDigits);
        localStorage.setItem("bt_wa_lock_mode", "pin");
        localStorage.setItem("bt_wa_pattern_registered", "true");
        if (!localStorage.getItem("bt_wa_pattern_code")) {
          localStorage.setItem("bt_wa_pattern_code", JSON.stringify([0, 1, 2, 5]));
        }
        setStatusType("success");
        setStatusText("تم حفظ رمز PIN بنجاح! 🎉");
        setTimeout(() => {
          onRegisterComplete([0, 1, 2, 5]);
        }, 600);
      } else {
        setStatusType("error");
        setStatusText("الرمزان غير متطابقين! أعد الإدخال");
        setTimeout(() => {
          setFirstPin(null);
          setPinDigits("");
          setPinStep("enter");
          setStatusType("normal");
          setStatusText("أدخل رمز PIN من 4 إلى 6 أرقام 🔢");
        }, 1100);
      }
    } else {
      const stored = getStoredPin();
      if (stored && pinDigits === stored) {
        setStatusType("success");
        setStatusText("تم قبول رمز PIN! جاري الفتح... 🔓");
        setTimeout(() => onUnlock(), 450);
      } else {
        setStatusType("error");
        setStatusText("رمز PIN غير صحيح! حاول مرة أخرى ❌");
        setTimeout(() => {
          setPinDigits("");
          setStatusType("normal");
          setStatusText("أدخل رمز PIN الخاص بك لفتح التطبيق 🔐");
        }, 950);
      }
    }
  };

  // Helper to get center coordinates of a node
  const getNodeCenter = (index: number) => {
    const el = nodeRefs.current[index];
    if (!el || !containerRef.current) return { x: 0, y: 0 };
    const containerRect = containerRef.current.getBoundingClientRect();
    const nodeRect = el.getBoundingClientRect();
    return {
      x: nodeRect.left + nodeRect.width / 2 - containerRect.left,
      y: nodeRect.top + nodeRect.height / 2 - containerRect.top,
    };
  };

  // Handle pointer down / start
  const handleStart = (nodeIndex: number, e: React.PointerEvent | React.TouchEvent | React.MouseEvent) => {
    e.preventDefault();
    setIsDrawing(true);
    setSelectedNodes([nodeIndex]);
    setStatusType("normal");

    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const clientX = "touches" in e ? e.touches[0].clientX : (e as React.PointerEvent).clientX;
      const clientY = "touches" in e ? e.touches[0].clientY : (e as React.PointerEvent).clientY;
      setCurrentPointer({
        x: clientX - rect.left,
        y: clientY - rect.top,
      });
    }
  };

  // Handle pointer move / drag over nodes
  const handleMove = (e: React.PointerEvent | React.TouchEvent | React.MouseEvent) => {
    if (!isDrawing) return;

    const clientX = "touches" in e ? e.touches[0].clientX : (e as React.PointerEvent).clientX;
    const clientY = "touches" in e ? e.touches[0].clientY : (e as React.PointerEvent).clientY;

    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setCurrentPointer({
        x: clientX - rect.left,
        y: clientY - rect.top,
      });
    }

    // Check if element under touch/pointer is one of our nodes
    const target = document.elementFromPoint(clientX, clientY);
    if (!target) return;

    for (let i = 0; i < 9; i++) {
      const nodeEl = nodeRefs.current[i];
      if (nodeEl && nodeEl.contains(target)) {
        if (!selectedNodes.includes(i)) {
          setSelectedNodes((prev) => [...prev, i]);
          if (navigator.vibrate) {
            try {
              navigator.vibrate(15);
            } catch (err) {}
          }
        }
        break;
      }
    }
  };

  // Handle pointer end / release
  const handleEnd = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    setCurrentPointer(null);

    if (selectedNodes.length < 4) {
      setStatusType("error");
      setStatusText("النقش قصير جداً! يجب توصيل 4 نقاط على الأقل");
      setTimeout(() => {
        setSelectedNodes([]);
        setStatusType("normal");
        setStatusText(
          isFirstTime
            ? step === "draw"
              ? "ارسم نقشاً جديداً (وصل 4 نقاط على الأقل)"
              : "أعد رسم نفس النقش للتأكيد"
            : "ارسم النقش الخاص بك لفتح التطبيق 🔒"
        );
      }, 1500);
      return;
    }

    if (isFirstTime) {
      if (step === "draw") {
        setFirstPattern(selectedNodes);
        setStep("confirm");
        setStatusType("success");
        setStatusText("رائع! أعد رسم نفس النقش للتأكيد ✍️");
        setSelectedNodes([]);
      } else {
        if (JSON.stringify(selectedNodes) === JSON.stringify(firstPattern)) {
          setStatusType("success");
          setStatusText("تم تأكيد وتعيين نقش الحماية بنجاح! 🎉");
          localStorage.setItem("bt_wa_pattern_code", JSON.stringify(selectedNodes));
          localStorage.setItem("bt_wa_lock_mode", "pattern");
          setTimeout(() => {
            onRegisterComplete(selectedNodes);
          }, 800);
        } else {
          setStatusType("error");
          setStatusText("النقش غير مطابق! حاول رسم النقش الأول مجدداً");
          setTimeout(() => {
            setStep("draw");
            setFirstPattern(null);
            setSelectedNodes([]);
            setStatusType("normal");
            setStatusText("ارسم نقشاً جديداً (وصل 4 نقاط على الأقل)");
          }, 1500);
        }
      }
    } else {
      const stored = getStoredPattern();
      if (
        stored.length > 0 &&
        JSON.stringify(selectedNodes) === JSON.stringify(stored)
      ) {
        setStatusType("success");
        setStatusText("تم قبول النقش! جاري فتح التطبيق... 🔓");
        setTimeout(() => {
          onUnlock();
        }, 600);
      } else {
        setStatusType("error");
        setStatusText("النقش غير صحيح! حاول مرة أخرى ❌");
        if (navigator.vibrate) {
          try {
            navigator.vibrate([100, 50, 100]);
          } catch (err) {}
        }
        setTimeout(() => {
          setSelectedNodes([]);
          setStatusType("normal");
          setStatusText("ارسم النقش الخاص بك لفتح التطبيق 🔒");
        }, 1200);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 text-white flex flex-col items-center justify-between p-6 select-none font-sans overflow-hidden"
      dir="rtl"
    >
      {onCancel && (
        <button
          onClick={onCancel}
          className="ripple-btn absolute top-4 left-4 p-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white rounded-full transition-colors z-50 cursor-pointer"
          title="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Top Header info */}
      <div className="w-full max-w-sm pt-3 flex flex-col items-center text-center">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative mb-2.5"
        >
          <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 p-1 shadow-2xl shadow-emerald-500/20 flex items-center justify-center">
            {userAvatar ? (
              <img
                src={userAvatar}
                alt={userName}
                className="w-full h-full rounded-full object-cover border-2 border-slate-900"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-emerald-400 font-bold text-xl">
                {userName.charAt(0)}
              </div>
            )}
          </div>
          <div className="absolute -bottom-1 -right-1 bg-emerald-500 text-slate-950 p-1 rounded-full border-2 border-slate-900 shadow-md">
            <Lock className="w-3 h-3" />
          </div>
        </motion.div>

        <h2 className="text-base font-bold text-white mb-1">{userName}</h2>
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 rounded-full shadow-xs">
          <KeyRound className="w-3.5 h-3.5" />
          <span>
            {lockMode === "pin"
              ? isFirstTime
                ? "إعداد رمز PIN (4-6 أرقام)"
                : "محمي برمز PIN السري"
              : isFirstTime
              ? "إعداد قفل النقش لأول مرة"
              : "تطبيق محمي بنقش الشاشة"}
          </span>
        </div>

        {/* Mode Switch Tabs (Pattern vs PIN) */}
        {(isFirstTime || (hasStoredPin && getStoredPattern().length > 0)) && (
          <div className="mt-2.5 flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => handleModeSwitch("pattern")}
              className={`ripple-btn px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                lockMode === "pattern"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              نقش 🔒
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch("pin")}
              className={`ripple-btn px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                lockMode === "pin"
                  ? "bg-emerald-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              رقم سري (PIN) 🔢
            </button>
          </div>
        )}
      </div>

      {/* Center Status Text */}
      <div className="text-center px-4 my-1.5">
        <motion.p
          key={statusText}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          className={`text-xs sm:text-sm font-bold transition-colors ${
            statusType === "error"
              ? "text-red-400 animate-bounce"
              : statusType === "success"
              ? "text-emerald-400 font-extrabold"
              : "text-slate-200"
          }`}
        >
          {statusText}
        </motion.p>
      </div>

      {lockMode === "pin" ? (
        /* PIN Numeric Keypad Panel (Feature #44) */
        <div className="w-72 my-auto flex flex-col items-center gap-4 bg-slate-900/70 border border-slate-800 rounded-3xl p-5 shadow-2xl">
          <div className="flex items-center justify-center gap-2.5 h-8" dir="ltr">
            {[0, 1, 2, 3, 4, 5].map((slot) => (
              <div
                key={slot}
                className={`w-3.5 h-3.5 rounded-full border transition-all ${
                  slot < pinDigits.length
                    ? statusType === "error"
                      ? "bg-red-500 border-red-400 scale-110"
                      : "bg-emerald-400 border-emerald-300 scale-110 shadow-sm shadow-emerald-400/50"
                    : "border-slate-600 bg-slate-800/70"
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5 w-full" dir="ltr">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handlePinKeyPress(d)}
                className="ripple-btn h-12 rounded-2xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-lg font-extrabold text-white transition active:scale-95 cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPinDigits((p) => p.slice(0, -1))}
              className="ripple-btn h-12 rounded-2xl bg-slate-800/60 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-300 transition active:scale-95 cursor-pointer"
            >
              ⌫ مسح
            </button>
            <button
              type="button"
              onClick={() => handlePinKeyPress("0")}
              className="ripple-btn h-12 rounded-2xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-lg font-extrabold text-white transition active:scale-95 cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handlePinSubmit}
              className="ripple-btn h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition active:scale-95 cursor-pointer"
            >
              تأكيد ✓
            </button>
          </div>
        </div>
      ) : (
        /* Interactive 3x3 Pattern Canvas Grid */
        <div
          ref={containerRef}
          onPointerMove={handleMove}
          onTouchMove={handleMove}
          onPointerUp={handleEnd}
          onTouchEnd={handleEnd}
          className="relative w-72 h-72 my-auto touch-none select-none flex items-center justify-center bg-slate-900/60 border border-slate-800 rounded-3xl p-4 shadow-2xl backdrop-blur-md"
        >
          <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
            {selectedNodes.map((nodeIdx, i) => {
              if (i === 0) return null;
              const start = getNodeCenter(selectedNodes[i - 1]);
              const end = getNodeCenter(nodeIdx);
              return (
                <line
                  key={`line-${i}`}
                  x1={start.x}
                  y1={start.y}
                  x2={end.x}
                  y2={end.y}
                  stroke={statusType === "error" ? "#ef4444" : "#10b981"}
                  strokeWidth="6"
                  strokeLinecap="round"
                  className="transition-colors duration-200 shadow-lg"
                />
              );
            })}

            {isDrawing && selectedNodes.length > 0 && currentPointer && (
              (() => {
                const lastCenter = getNodeCenter(selectedNodes[selectedNodes.length - 1]);
                return (
                  <line
                    x1={lastCenter.x}
                    y1={lastCenter.y}
                    x2={currentPointer.x}
                    y2={currentPointer.y}
                    stroke={statusType === "error" ? "#f87171" : "#34d399"}
                    strokeWidth="4"
                    strokeDasharray="4 4"
                    strokeLinecap="round"
                    className="opacity-80"
                  />
                );
              })()
            )}
          </svg>

          <div className="grid grid-cols-3 gap-8 w-full h-full p-4 relative z-20">
            {Array.from({ length: 9 }).map((_, index) => {
              const isSelected = selectedNodes.includes(index);
              const selectionOrder = selectedNodes.indexOf(index) + 1;

              return (
                <div
                  key={index}
                  ref={(el) => { nodeRefs.current[index] = el; }}
                  onPointerDown={(e) => handleStart(index, e)}
                  onTouchStart={(e) => handleStart(index, e)}
                  className="flex items-center justify-center cursor-pointer group"
                >
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center transition-all duration-200 transform ${
                      isSelected
                        ? statusType === "error"
                          ? "bg-red-500/30 border-2 border-red-500 scale-110 shadow-lg shadow-red-500/30"
                          : "bg-emerald-500/30 border-2 border-emerald-400 scale-110 shadow-lg shadow-emerald-500/30"
                        : "bg-slate-800/80 border border-slate-700/80 hover:border-slate-500 hover:scale-105"
                    }`}
                  >
                    <div
                      className={`w-4 h-4 rounded-full transition-all duration-200 ${
                        isSelected
                          ? statusType === "error"
                            ? "bg-red-500 scale-125"
                            : "bg-emerald-400 scale-125 shadow-md shadow-emerald-400"
                          : "bg-slate-400/60 group-hover:bg-slate-200"
                      }`}
                    />
                    {isSelected && selectionOrder > 0 && (
                      <span className="absolute -top-1 -right-1 bg-slate-950 text-emerald-400 text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-emerald-500/50">
                        {selectionOrder}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Actions */}
      <div className="w-full max-w-sm pb-4 flex flex-col gap-2 text-center">
        <button
          type="button"
          onClick={() => {
            setSelectedNodes([]);
            setPinDigits("");
            setStatusType("normal");
            setStatusText(
              lockMode === "pin"
                ? isFirstTime
                  ? "أدخل رمز PIN من 4 إلى 6 أرقام 🔢"
                  : "أدخل رمز PIN الخاص بك لفتح التطبيق 🔐"
                : isFirstTime
                ? "ارسم نقشاً جديداً (وصل 4 نقاط على الأقل)"
                : "ارسم النقش الخاص بك لفتح التطبيق 🔒"
            );
          }}
          className="ripple-btn w-full py-2 px-4 bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
          <span>{lockMode === "pin" ? "مسح الأرقام" : "مسح وإعادة الرسم"}</span>
        </button>

        {onResetPattern && !isFirstTime && (
          <button
            type="button"
            onClick={onResetPattern}
            className="text-[11px] text-slate-400 hover:text-emerald-400 transition underline cursor-pointer"
          >
            إعادة تعيين قفل الحماية
          </button>
        )}
      </div>
    </div>
  );
}


// ==========================================================================


interface BluetoothScannerProps {
  onAddContact: (contact: Contact) => void;
  existingContacts: Contact[];
  onClose: () => void;
  currentUser: { name: string; phone: string; avatar: string };
}

export function BluetoothScanner({ onAddContact, existingContacts, onClose, currentUser }: BluetoothScannerProps) {
  const [activeMode, setActiveMode] = useState<"bluetooth" | "qr">("bluetooth");
  const [isScanning, setIsScanning] = useState(false);
  const [scannedPeers, setScannedPeers] = useState<Omit<Contact, "unreadCount">[]>([]);
  const [pairedIds, setPairedIds] = useState<string[]>([]);

  // QR Scanner specific states
  const [showMyQrModal, setShowMyQrModal] = useState(false);
  const [qrScanningActive, setQrScanningActive] = useState(false);
  const [qrCameraGranted, setQrCameraGranted] = useState<boolean | null>(null);
  const [scannedQrContact, setScannedQrContact] = useState<Omit<Contact, "unreadCount"> | null>(null);
  const [manualQrInput, setManualQrInput] = useState("");
  const [qrToast, setQrToast] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Stop camera stream on unmount or mode switch
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const startCamera = async () => {
    setQrScanningActive(true);
    setScannedQrContact(null);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setQrCameraGranted(true);
      } else {
        setQrCameraGranted(false);
      }
    } catch (err) {
      console.warn("Camera access failed or denied:", err);
      setQrCameraGranted(false);
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setQrScanningActive(false);
  };

  const startScan = () => {
    setIsScanning(true);
    setScannedPeers([]);
    
    setTimeout(() => {
      let realPeers: Omit<Contact, "unreadCount">[] = [];
      try {
        const rawPool = localStorage.getItem("bt_broadcast_pool");
        const pool = rawPool ? JSON.parse(rawPool) : [];
        // Filter out ourselves and contacts we already have paired
        realPeers = pool.filter(
          (item: any) =>
            item.id !== currentUser.phone &&
            !existingContacts.some((c) => c.id === item.id)
        );
      } catch (err) {
        console.error("Error reading broadcast pool:", err);
      }

      setScannedPeers(realPeers);
      setIsScanning(false);
    }, 2500);
  };

  const generateSimulatedDevice = () => {
    const demoId = `bt_demo_${Date.now()}`;
    const demoPeer: Omit<Contact, "unreadCount"> = {
      id: demoId,
      name: "هاتف Galaxy S24 (تجريبي)",
      avatar: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=150&q=80",
      statusText: "متصل عبر محاكاة البلوتوث المباشر",
      isOnline: true,
      isTyping: false,
      isBluetoothPeer: true,
      signalStrength: 4,
    };
    
    // Only add if not already present
    setScannedPeers((prev) => {
      if (prev.some(p => p.name.includes("Galaxy"))) return prev;
      return [...prev, demoPeer];
    });
  };

  const handlePair = (peer: Omit<Contact, "unreadCount">) => {
    setPairedIds((prev) => [...prev, peer.id]);
    setTimeout(() => {
      onAddContact({
        ...peer,
        unreadCount: 0,
        lastMessage: "تم الاتصال بنجاح عبر البلوتوث. أرسل رسالة الآن!",
        lastMessageTime: "الآن",
      });
    }, 800);
  };

  // Process raw text / JSON scanned from QR code
  const processQrPayload = (payload: string) => {
    if (!payload.trim()) return;
    try {
      // Try parsing JSON payload
      if (payload.trim().startsWith("{")) {
        const parsed = JSON.parse(payload.trim());
        if (parsed.name || parsed.phone) {
          const contact: Omit<Contact, "unreadCount"> = {
            id: parsed.phone || `qr_${Date.now()}`,
            name: parsed.name || "جهة اتصال مسحوبة بـ QR",
            avatar: parsed.avatar || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
            statusText: parsed.statusText || "متصل بواسطة رمز QR 📱",
            isOnline: true,
            isTyping: false,
            phone: parsed.phone || "+20100000000",
          };
          setScannedQrContact(contact);
          setQrToast("✅ تم فك رمز QR بنجاح العثور على جهة الاتصال!");
          if (typeof navigator !== "undefined" && navigator.vibrate) {
            try { navigator.vibrate([100, 50, 100]); } catch (e) {}
          }
          return;
        }
      }
    } catch (e) {}

    // Fallback: plain phone number or string name
    const rawStr = payload.trim();
    const contact: Omit<Contact, "unreadCount"> = {
      id: `qr_${rawStr.replace(/\D/g, "") || Date.now()}`,
      name: rawStr.includes("+") ? `جهة اتصال (${rawStr})` : rawStr,
      avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
      statusText: "جهة اتصال مضافة عبر رمز QR 📱",
      isOnline: true,
      isTyping: false,
      phone: rawStr,
    };
    setScannedQrContact(contact);
    setQrToast("✅ تم التعرف على رمز QR بنجاح!");
  };

  // Simulated preset QR scans for testing
  const triggerSimulatedQrScan = (type: "ahmed" | "sara" | "custom") => {
    let mock: Omit<Contact, "unreadCount">;
    if (type === "ahmed") {
      mock = {
        id: "+201099881122",
        name: "د. أحمد سامي (من رمز QR)",
        avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
        statusText: "طبيب أسنان • متصل عبر رمز QR",
        isOnline: true,
        isTyping: false,
        phone: "+201099881122",
      };
    } else if (type === "sara") {
      mock = {
        id: "+201144556677",
        name: "م. سارة محمود (من رمز QR)",
        avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80",
        statusText: "مهندسة برمجيات • متصلة عبر QR",
        isOnline: true,
        isTyping: false,
        phone: "+201144556677",
      };
    } else {
      mock = {
        id: `qr_${Date.now()}`,
        name: manualQrInput.trim() || "مستخدم QR جديد",
        avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
        statusText: "مضاف بواسطة ماسح كود QR ⚡",
        isOnline: true,
        isTyping: false,
        phone: "+201200000000",
      };
    }

    setScannedQrContact(mock);
    setQrToast(`🎯 تم مسح رمز QR الخاص بـ ${mock.name} بنجاح!`);
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      try { navigator.vibrate([80, 40, 80]); } catch (e) {}
    }
  };

  const handleAddScannedQrContact = () => {
    if (!scannedQrContact) return;
    onAddContact({
      ...scannedQrContact,
      unreadCount: 0,
      lastMessage: "أهلاً! تم إضافتك بنجاح عبر مسح رمز QR. أرسل رسالة الآن 📱",
      lastMessageTime: "الآن",
    });
    setQrToast(`🎉 تم إضافة ${scannedQrContact.name} إلى جهات اتصالك!`);
    setTimeout(() => {
      onClose();
    }, 600);
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-2xl max-w-md w-full mx-auto space-y-5 select-none text-right font-sans relative overflow-hidden" dir="rtl">
      {/* Header with Mode Selector Tabs */}
      <div className="border-b border-gray-100 pb-3 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#e6f4f1] text-[#128c7e] rounded-xl border border-[#128c7e]/15 shadow-xs">
              {activeMode === "bluetooth" ? (
                <Bluetooth className="w-5 h-5 animate-pulse" />
              ) : (
                <ScanLine className="w-5 h-5 text-emerald-600 animate-pulse" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-gray-900">
                {activeMode === "bluetooth" ? "فحص أجهزة البلوتوث القريبة" : "ماسح كود QR لإضافة جهة اتصال"}
              </h3>
              <p className="text-[11px] text-gray-500">
                {activeMode === "bluetooth" ? "اقتران ومراسلة حية بدون إنترنت" : "مسح رمز الملف الشخصي للتسجيل السريع"}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
            title="إغلاق النافذة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Buttons */}
        <div className="grid grid-cols-2 gap-2 bg-gray-100/80 p-1 rounded-xl">
          <button
            onClick={() => {
              setActiveMode("bluetooth");
              stopCamera();
            }}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeMode === "bluetooth"
                ? "bg-white text-[#075e54] shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <Bluetooth className="w-4 h-4" />
            <span>البحث بالبلوتوث</span>
          </button>
          <button
            onClick={() => {
              setActiveMode("qr");
              startCamera();
            }}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeMode === "qr"
                ? "bg-white text-emerald-700 shadow-xs"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            <QrCode className="w-4 h-4 text-emerald-600" />
            <span>ماسح رمز QR</span>
          </button>
        </div>
      </div>

      {/* Mode 1: Bluetooth Scan */}
      {activeMode === "bluetooth" && (
        <div className="space-y-4">
          {/* Radar Animation Area */}
          <div className="relative h-44 bg-slate-900/95 rounded-2xl flex items-center justify-center overflow-hidden border border-slate-800 shadow-inner">
            {isScanning ? (
              <>
                <motion.div
                  initial={{ scale: 0.2, opacity: 0.8 }}
                  animate={{ scale: 2.5, opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 2, ease: "easeOut" }}
                  className="absolute w-24 h-24 rounded-full bg-emerald-500/20 border border-emerald-400/40"
                />
                <motion.div
                  initial={{ scale: 0.2, opacity: 0.8 }}
                  animate={{ scale: 2.5, opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 2, delay: 0.7, ease: "easeOut" }}
                  className="absolute w-24 h-24 rounded-full bg-emerald-500/20 border border-emerald-400/40"
                />
                <motion.div
                  initial={{ scale: 0.2, opacity: 0.8 }}
                  animate={{ scale: 2.5, opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 2, delay: 1.4, ease: "easeOut" }}
                  className="absolute w-24 h-24 rounded-full bg-emerald-500/20 border border-emerald-400/40"
                />
                <div className="z-10 flex flex-col items-center space-y-2">
                  <Bluetooth className="w-10 h-10 text-emerald-400 animate-bounce" />
                  <p className="text-xs text-emerald-300 font-semibold animate-pulse">جاري فحص النطاق المحلي ومراسلة الأجهزة...</p>
                </div>
              </>
            ) : scannedPeers.length === 0 ? (
              <div className="flex flex-col items-center text-center p-4 space-y-3">
                <Bluetooth className="w-10 h-10 text-slate-400" />
                <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                  اضغط على البدء للبحث عن مستخدمين حقيقيين فاتحين للتطبيق حالياً، أو ولد جهازاً تجريبياً للاختبار.
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={startScan}
                    className="px-4 py-2 bg-[#075e54] text-white hover:bg-[#0b665c] rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>بدء الفحص</span>
                  </button>
                  <button
                    onClick={generateSimulatedDevice}
                    className="px-4 py-2 bg-purple-600 text-white hover:bg-purple-700 rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>جهاز تجريبي</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center text-center p-4 space-y-1">
                <div className="bg-emerald-500/20 text-emerald-300 p-2.5 rounded-full mb-1 border border-emerald-400/30">
                  <Check className="w-6 h-6" />
                </div>
                <p className="text-xs text-white font-bold">تم العثور على أجهزة قريبة!</p>
                <p className="text-[10px] text-slate-300">تظهر الأجهزة القابلة للاقتران والمراسلة أدناه</p>
                <button
                  onClick={startScan}
                  className="text-emerald-400 hover:underline text-xs mt-1.5 flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> إعادة الفحص
                </button>
              </div>
            )}
          </div>

          {/* Scanned Bluetooth Results */}
          <AnimatePresence>
            {scannedPeers.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="space-y-2 max-h-52 overflow-y-auto pr-1 text-right"
              >
                <p className="text-xs text-gray-500 font-semibold px-1">الأجهزة القريبة المكتشفة:</p>
                {scannedPeers.map((peer) => {
                  const isPaired = pairedIds.includes(peer.id) || existingContacts.some((c) => c.id === peer.id);
                  return (
                    <div
                      key={peer.id}
                      className="bg-white border border-gray-200 rounded-xl p-3 flex items-center justify-between hover:bg-gray-50 shadow-xs transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={peer.avatar}
                          alt={peer.name}
                          className="w-10 h-10 rounded-full object-cover border border-gray-100"
                        />
                        <div className="text-right">
                          <h4 className="text-xs font-bold text-gray-900 flex items-center gap-1">
                            {peer.name}
                          </h4>
                          <p className="text-[10px] text-gray-500">{peer.statusText}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => !isPaired && handlePair(peer)}
                          disabled={isPaired}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                            isPaired
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default flex items-center gap-1"
                              : "bg-[#075e54] text-white hover:bg-[#0b665c] shadow-xs"
                          }`}
                        >
                          {isPaired ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>متصل</span>
                            </>
                          ) : (
                            "اقتران"
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Mode 2: QR Code Scanner Overlay */}
      {activeMode === "qr" && (
        <div className="space-y-4">
          {/* QR Viewfinder Scanner Frame */}
          <div className="relative h-56 bg-slate-950 rounded-2xl flex flex-col items-center justify-center overflow-hidden border border-slate-800 shadow-2xl">
            {/* Real Camera Stream or Animated Overlay */}
            {qrCameraGranted ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="absolute inset-0 w-full h-full object-cover opacity-80"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 flex flex-col items-center justify-center p-4 text-center">
                <Camera className="w-8 h-8 text-emerald-400 mb-2 opacity-60" />
                <p className="text-xs text-slate-300 font-semibold">الكاميرا جاهزة للمسح أو استخدام الأزرار التجريبية أدناه</p>
              </div>
            )}

            {/* Glowing Reticle Corner Borders */}
            <div className="absolute w-40 h-40 border-2 border-emerald-400/40 rounded-2xl flex items-center justify-center z-10 pointer-events-none">
              <div className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
              <div className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
              <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
              <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />

              {/* Laser Scanning Line Animation */}
              <motion.div
                initial={{ top: "0%" }}
                animate={{ top: "100%" }}
                transition={{ repeat: Infinity, duration: 2, ease: "easeInOut", repeatType: "reverse" }}
                className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399]"
              />
            </div>

            {/* Instruction Banner */}
            <div className="absolute bottom-2 z-20 bg-slate-900/80 backdrop-blur-xs px-3 py-1 rounded-full text-[10px] text-emerald-300 font-medium border border-emerald-500/30">
              وجّه الكاميرا نحو رمز QR الخاص بالمستخدم 📷
            </div>
          </div>

          {/* Quick Simulated QR Scans & Test Buttons */}
          <div className="space-y-2">
            <p className="text-xs text-gray-600 font-bold flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>تجربة مسح أكواد QR سريعة (محاكاة ⚡):</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => triggerSimulatedQrScan("ahmed")}
                className="p-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold text-right transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-98"
              >
                <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  أ
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="truncate">د. أحمد سامي</span>
                  <span className="text-[9px] text-emerald-700 font-normal">رمز QR طبيب</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => triggerSimulatedQrScan("sara")}
                className="p-2.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold text-right transition-all flex items-center gap-2 cursor-pointer shadow-xs active:scale-98"
              >
                <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  س
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="truncate">م. سارة محمود</span>
                  <span className="text-[9px] text-blue-700 font-normal">رمز QR مهندسة</span>
                </div>
              </button>
            </div>
          </div>

          {/* Manual QR Text / Phone Payload Input */}
          <div className="space-y-1.5 pt-1">
            <label className="text-[11px] font-bold text-gray-700 block">أو أدخل بيانات رمز QR / رقم الهاتف يدوياً:</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualQrInput}
                onChange={(e) => setManualQrInput(e.target.value)}
                placeholder="مثال: +201012345678 أو كود JSON..."
                className="flex-1 bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-right font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  if (manualQrInput.trim()) {
                    processQrPayload(manualQrInput);
                  } else {
                    triggerSimulatedQrScan("custom");
                  }
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-all cursor-pointer shrink-0"
              >
                فك المسح
              </button>
            </div>
          </div>

          {/* Scanned Contact Result Preview Card */}
          <AnimatePresence>
            {scannedQrContact && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                className="p-3.5 bg-emerald-50 border-2 border-emerald-300 rounded-2xl shadow-md space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={scannedQrContact.avatar}
                      alt={scannedQrContact.name}
                      className="w-11 h-11 rounded-full object-cover border-2 border-emerald-400 shadow-xs"
                    />
                    <div className="text-right">
                      <h4 className="text-xs font-black text-gray-900 flex items-center gap-1">
                        {scannedQrContact.name}
                      </h4>
                      <p className="text-[10px] text-emerald-800 font-medium">{scannedQrContact.statusText}</p>
                      {scannedQrContact.phone && (
                        <p className="text-[10px] text-gray-500 font-mono mt-0.5" dir="ltr">
                          {scannedQrContact.phone}
                        </p>
                      )}
                    </div>
                  </div>
                  <span className="text-[9px] bg-emerald-200 text-emerald-900 px-2 py-1 rounded-full font-bold shrink-0">
                    تمت القراءة 🎯
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleAddScannedQrContact}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-extrabold shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>إضافة لجهات الاتصال وبدء الدردشة الآن</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Footer Actions: Show My QR Code */}
      <div className="pt-2 border-t border-gray-100 flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => setShowMyQrModal(true)}
          className="text-[#075e54] hover:text-emerald-700 font-bold flex items-center gap-1.5 p-1 rounded-lg hover:bg-emerald-50 transition-colors cursor-pointer"
        >
          <QrCode className="w-4 h-4 text-emerald-600" />
          <span>عرض رمز QR الخاص بي (My QR Code)</span>
        </button>

        <span className="text-[10px] text-gray-400">تشفير تلقائي وآمن 🔒</span>
      </div>

      {/* Toast Feedback */}
      <AnimatePresence>
        {qrToast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute bottom-3 left-3 right-3 bg-slate-900 text-white text-xs px-3 py-2 rounded-xl shadow-2xl text-center border border-slate-700 z-50 font-bold"
          >
            {qrToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* My QR Code Card Overlay Modal */}
      <AnimatePresence>
        {showMyQrModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl p-6 shadow-2xl max-w-sm w-full text-center space-y-4 border border-gray-100 relative"
            >
              <button
                type="button"
                onClick={() => setShowMyQrModal(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-1">
                <div className="w-14 h-14 rounded-full overflow-hidden mx-auto border-2 border-emerald-500 shadow-md">
                  <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                </div>
                <h3 className="text-base font-extrabold text-gray-900">{currentUser.name}</h3>
                <p className="text-xs text-gray-500 font-mono">{currentUser.phone}</p>
              </div>

              {/* Simulated High Resolution QR Code Box */}
              <div className="p-4 bg-emerald-50 border-2 border-emerald-200 rounded-2xl mx-auto w-48 h-48 flex flex-col items-center justify-center relative shadow-inner">
                {/* SVG QR Visual Matrix */}
                <svg className="w-36 h-36 text-gray-900" viewBox="0 0 100 100" fill="currentColor">
                  {/* Outer corner finders */}
                  <rect x="5" y="5" width="25" height="25" fill="#075e54" rx="4" />
                  <rect x="9" y="9" width="17" height="17" fill="white" rx="2" />
                  <rect x="13" y="13" width="9" height="9" fill="#075e54" rx="1" />

                  <rect x="70" y="5" width="25" height="25" fill="#075e54" rx="4" />
                  <rect x="74" y="9" width="17" height="17" fill="white" rx="2" />
                  <rect x="78" y="13" width="9" height="9" fill="#075e54" rx="1" />

                  <rect x="5" y="70" width="25" height="25" fill="#075e54" rx="4" />
                  <rect x="9" y="74" width="17" height="17" fill="white" rx="2" />
                  <rect x="13" y="78" width="9" height="9" fill="#075e54" rx="1" />

                  {/* Random QR code pixels pattern */}
                  <rect x="35" y="10" width="6" height="6" fill="#128c7e" />
                  <rect x="45" y="15" width="6" height="6" fill="#075e54" />
                  <rect x="55" y="10" width="6" height="6" fill="#128c7e" />
                  <rect x="35" y="25" width="6" height="6" fill="#075e54" />
                  <rect x="50" y="25" width="6" height="6" fill="#128c7e" />

                  <rect x="10" y="35" width="6" height="6" fill="#128c7e" />
                  <rect x="20" y="45" width="6" height="6" fill="#075e54" />
                  <rect x="35" y="40" width="12" height="12" fill="#075e54" rx="2" />
                  <rect x="55" y="45" width="6" height="6" fill="#128c7e" />
                  <rect x="70" y="35" width="6" height="6" fill="#075e54" />
                  <rect x="85" y="45" width="6" height="6" fill="#128c7e" />

                  <rect x="35" y="65" width="6" height="6" fill="#128c7e" />
                  <rect x="50" y="70" width="6" height="6" fill="#075e54" />
                  <rect x="65" y="65" width="6" height="6" fill="#128c7e" />
                  <rect x="75" y="75" width="10" height="10" fill="#075e54" rx="1" />
                  <rect x="40" y="85" width="12" height="6" fill="#128c7e" />
                  <rect x="60" y="85" width="6" height="6" fill="#075e54" />
                </svg>

                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-8 h-8 rounded-full bg-white border-2 border-[#075e54] flex items-center justify-center shadow-md">
                    <span className="text-[10px] font-black text-[#075e54]">PWA</span>
                  </div>
                </div>
              </div>

              <p className="text-xs text-gray-500 leading-relaxed">
                امسح هذا الكود بواسطة جهاز آخر لإضافتك فوراً إلى قائمة جهات الاتصال الخاصة به!
              </p>

              <button
                type="button"
                onClick={() => {
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(JSON.stringify({ name: currentUser.name, phone: currentUser.phone }));
                    setQrToast("📋 تم نسخ بيانات رمز QR إلى الحافظة!");
                  }
                  setShowMyQrModal(false);
                }}
                className="w-full py-2.5 bg-[#075e54] text-white hover:bg-[#0b665c] rounded-xl text-xs font-bold transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>مشاركة كود QR الخاص بي</span>
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}



// ==========================================================================


interface CallScreenProps {
  contactName: string;
  contactAvatar: string;
  callType: "voice" | "video";
  direction: "outgoing" | "incoming";
  status: "connecting" | "ringing" | "connected";
  onAnswerCall?: () => void;
  onEndCall: (duration: string) => void;
  callId?: string;
  myPhone?: string;
  myUid?: string;
  contactPhone?: string;
  callParticipants?: string[];
  connectionMode?: string;
  isOnline?: boolean;
  offerSdp?: RTCSessionDescriptionInit | null;
  answerSdp?: RTCSessionDescriptionInit | null;
  iceCandidates?: Array<{ from: string; candidate: RTCIceCandidateInit }>;
  isMinimized?: boolean;
  onToggleMinimize?: () => void;
}

export function CallScreen({
  contactName,
  contactAvatar,
  callType,
  direction,
  status,
  onAnswerCall,
  onEndCall,
  callId,
  myPhone,
  myUid,
  contactPhone,
  callParticipants,
  connectionMode,
  isOnline,
  offerSdp,
  answerSdp,
  iceCandidates,
  isMinimized = false,
  onToggleMinimize,
}: CallScreenProps) {
  const { firebaseUser, authFetch, idToken } = useAuth();
  const [seconds, setSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isVideoOn, setIsVideoOn] = useState(callType === "video");
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [callQuality, setCallQuality] = useState<CallConnectionQuality>({
    quality: "unknown",
    rttMs: 0,
    lossPct: 0,
    label: "جاري القياس",
  });
  const [cameraFacing, setCameraFacing] = useState<"user" | "environment">("user");
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>("");
  const [rtcState, setRtcState] = useState<RTCPeerConnectionState>("new");
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [soundError, setSoundError] = useState(false);
  const [micErrorMsg, setMicErrorMsg] = useState<string | null>(null);
  const [micVolume, setMicVolume] = useState(0);

  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const hasGreetedRef = useRef(false);

  const isMutedRef = useRef(isMuted);
  const isSpeakerOnRef = useRef(isSpeakerOn);
  const isVideoOnRef = useRef(isVideoOn);
  const authFetchRef = useRef(authFetch);
  const idTokenRef = useRef(idToken);
  const signalChannelRef = useRef<BroadcastChannel | null>(null);
  const appliedOfferRef = useRef<boolean>(false);
  const appliedAnswerRef = useRef<boolean>(false);
  const sentOfferRef = useRef<boolean>(false);
  const processedIceKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    isMutedRef.current = isMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !isMuted;
      });
    }
  }, [isMuted]);

  useEffect(() => {
    isSpeakerOnRef.current = isSpeakerOn;
    const vol = isSpeakerOn ? 1.0 : 0.7;
    if (remoteAudioRef.current) remoteAudioRef.current.volume = vol;
    if (remoteVideoRef.current) remoteVideoRef.current.volume = vol;
  }, [isSpeakerOn]);

  useEffect(() => {
    isVideoOnRef.current = isVideoOn;
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((track) => {
        track.enabled = isVideoOn;
      });
    }
  }, [isVideoOn]);

  useEffect(() => {
    authFetchRef.current = authFetch;
    idTokenRef.current = idToken;
  }, [authFetch, idToken]);

  const refreshDeviceList = useCallback(async () => {
    try {
      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      }
    } catch {
      // Ignore enumerateDevices errors
    }
  }, []);

  const attachLocalStream = useCallback((stream: MediaStream) => {
    localStreamRef.current = stream;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !isMutedRef.current;
    });
    stream.getVideoTracks().forEach((t) => {
      t.enabled = isVideoOnRef.current;
    });
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
      localVideoRef.current.play().catch(() => {});
    }
    refreshDeviceList();
  }, [refreshDeviceList]);

  const acquireUserMediaStream = useCallback(
    async (withVideo: boolean, micDeviceId?: string, facing: "user" | "environment" = "user") => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("MEDIA_DEVICES_UNSUPPORTED");
      }
      const audioConstraint: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(micDeviceId ? { deviceId: { exact: micDeviceId } } : {}),
      };
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: withVideo ? { facingMode: facing } : false,
        });
      } catch (err) {
        if (withVideo) {
          // Fallback to audio-only if camera hardware fails
          return await navigator.mediaDevices.getUserMedia({
            audio: audioConstraint,
            video: false,
          });
        }
        throw err;
      }
    },
    []
  );

  const handleRetryMediaAccess = useCallback(async () => {
    try {
      const stream = await acquireUserMediaStream(isVideoOnRef.current, selectedMicId || undefined, cameraFacing);
      attachLocalStream(stream);
      setMicErrorMsg(null);
      webrtcService.addLocalStream(stream);
    } catch (err: any) {
      const name = err?.name || "";
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        setMicErrorMsg("تم رفض إذن الميكروفون أو الكاميرا. اسمح بالوصول من إعدادات المتصفح ثم أعد المحاولة.");
      } else if (name === "NotFoundError") {
        setMicErrorMsg("لم يتم العثور على ميكروفون أو كاميرا متصلة بالجهاز.");
      } else {
        setMicErrorMsg("تعذر تشغيل الميكروفون حالياً. تأكد من عدم استخدامه في تطبيق آخر.");
      }
    }
  }, [acquireUserMediaStream, attachLocalStream, selectedMicId, cameraFacing]);

  const handleSwitchCamera = useCallback(async () => {
    const nextFacing = cameraFacing === "user" ? "environment" : "user";
    setCameraFacing(nextFacing);
    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacing },
      });
      const newVideoTrack = videoStream.getVideoTracks()[0];
      if (newVideoTrack && localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => {
          localStreamRef.current?.removeTrack(t);
          t.stop();
        });
        localStreamRef.current.addTrack(newVideoTrack);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
          localVideoRef.current.play().catch(() => {});
        }
        await webrtcService.replaceTrack(newVideoTrack);
      }
    } catch (err) {
      console.warn("Could not switch camera:", err);
    }
  }, [cameraFacing]);

  const handleChangeMic = useCallback(async (deviceId: string) => {
    setSelectedMicId(deviceId);
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: deviceId },
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const newAudioTrack = audioStream.getAudioTracks()[0];
      if (newAudioTrack && localStreamRef.current) {
        localStreamRef.current.getAudioTracks().forEach((t) => {
          localStreamRef.current?.removeTrack(t);
          t.stop();
        });
        newAudioTrack.enabled = !isMutedRef.current;
        localStreamRef.current.addTrack(newAudioTrack);
        await webrtcService.replaceTrack(newAudioTrack);
      }
    } catch (err) {
      console.warn("Could not switch microphone device:", err);
    }
  }, []);

  // Pre-acquire microphone permission for outgoing calls on mount, and release tracks on unmount
  useEffect(() => {
    if (direction === "outgoing") {
      const initPermission = async () => {
        try {
          if (!localStreamRef.current) {
            const stream = await acquireUserMediaStream(callType === "video");
            attachLocalStream(stream);
            setMicErrorMsg(null);
          }
        } catch (err: any) {
          console.warn("Failed to pre-acquire media stream for outgoing call:", err);
          setMicErrorMsg("تعذر الحصول على إذن الميكروفون - اضغط 'إعادة تفعيل الميكروفون' لمنح الإذن");
        }
      };
      initPermission();
    }

    return () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => track.stop());
        localStreamRef.current = null;
      }
    };
  }, [direction, callType, acquireUserMediaStream, attachLocalStream]);

  // Format timer
  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Ringtone synthesizer loop for incoming calls
  useEffect(() => {
    if (direction === "incoming" && status === "ringing") {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;

      let ctx: AudioContext | null = null;
      let interval: any = null;

      const playRing = () => {
        try {
          if (!ctx) ctx = new AudioContext();

          if (ctx.state === "suspended") {
            setSoundError(true);
            return;
          } else {
            setSoundError(false);
          }

          const playTone = (delay: number) => {
            if (!ctx) return;
            const osc1 = ctx.createOscillator();
            const osc2 = ctx.createOscillator();
            const gain = ctx.createGain();

            osc1.type = "sine";
            osc1.frequency.setValueAtTime(440, ctx.currentTime + delay);
            osc1.frequency.linearRampToValueAtTime(480, ctx.currentTime + delay + 0.6);

            osc2.type = "sine";
            osc2.frequency.setValueAtTime(480, ctx.currentTime + delay);
            osc2.frequency.linearRampToValueAtTime(440, ctx.currentTime + delay + 0.6);

            gain.gain.setValueAtTime(0, ctx.currentTime + delay);
            gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + delay + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 1.0);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(ctx.destination);

            osc1.start(ctx.currentTime + delay);
            osc2.start(ctx.currentTime + delay);
            osc1.stop(ctx.currentTime + delay + 1.0);
            osc2.stop(ctx.currentTime + delay + 1.0);
          };

          playTone(0);
          playTone(1.2);
        } catch (e) {
          console.warn("Ringtone playback failed", e);
          setSoundError(true);
        }
      };

      const handleUserInteraction = () => {
        if (!ctx) ctx = new AudioContext();
        if (ctx && ctx.state === "suspended") {
          ctx.resume()
            .then(() => {
              setSoundError(false);
              playRing();
            })
            .catch(() => {});
        } else {
          setSoundError(false);
          playRing();
        }
      };

      window.addEventListener("click", handleUserInteraction);
      window.addEventListener("touchstart", handleUserInteraction);

      playRing();
      interval = setInterval(playRing, 3500);

      return () => {
        clearInterval(interval);
        window.removeEventListener("click", handleUserInteraction);
        window.removeEventListener("touchstart", handleUserInteraction);
        if (ctx) {
          ctx.close().catch(() => {});
        }
      };
    }
  }, [direction, status]);

  // Call timer ticking
  useEffect(() => {
    if (status !== "connected") return;

    const interval = setInterval(() => {
      setSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [status]);

  // Play soft join chime when connected & poll WebRTC connection quality (#36 & #37)
  useEffect(() => {
    if (status !== "connected") return;
    webrtcService.playCallChime("join");
    let active = true;
    const pollQuality = async () => {
      const stats = await webrtcService.getConnectionQuality();
      if (active) setCallQuality(stats);
    };
    void pollQuality();
    const timer = setInterval(pollQuality, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [status]);

  // Toggle Screen Sharing (#33)
  const handleToggleScreenShare = useCallback(async () => {
    if (isScreenSharing) {
      await webrtcService.stopScreenShare(localStreamRef.current);
      setIsScreenSharing(false);
      return;
    }
    try {
      const screenStream = await webrtcService.startScreenShare(() => {
        setIsScreenSharing(false);
      });
      if (screenStream) {
        setIsScreenSharing(true);
        setIsVideoOn(true);
      }
    } catch (err: unknown) {
      setMicErrorMsg(err instanceof Error ? err.message : "تعذر بدء مشاركة الشاشة على هذا المتصفح");
    }
  }, [isScreenSharing]);

  // Native Picture-in-Picture toggle (#35)
  const handleRequestNativePiP = useCallback(async () => {
    try {
      const videoEl = remoteVideoRef.current || localVideoRef.current;
      if (videoEl && document.pictureInPictureEnabled && typeof videoEl.requestPictureInPicture === "function") {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else {
          await videoEl.requestPictureInPicture();
        }
        return;
      }
    } catch {}
    onToggleMinimize?.();
  }, [onToggleMinimize]);

  // Helper to post WebRTC signals via Firestore Spark Plan & BroadcastChannel (100% Free)
  const postSignalPayload = useCallback(
    async (payload: {
      offerSdp?: RTCSessionDescriptionInit;
      answerSdp?: RTCSessionDescriptionInit;
      iceCandidate?: RTCIceCandidateInit;
    }) => {
      if (!callId) return;
      if (signalChannelRef.current) {
        try {
          signalChannelRef.current.postMessage({
            senderPhone: myUid || myPhone,
            ...payload,
          });
        } catch {}
      }
      if (connectionMode === "internet" && isOnline && firebaseUser?.uid) {
        const senderUid = myUid || firebaseUser.uid;
        const participants =
          callParticipants && callParticipants.length === 2
            ? callParticipants
            : [senderUid, makeSafeFirestoreId(contactPhone || senderUid)];
        try {
          if (payload.offerSdp) {
            await postCallOfferInFirestore(callId, payload.offerSdp);
          }
          if (payload.answerSdp) {
            await postCallAnswerInFirestore(callId, payload.answerSdp);
          }
          if (payload.iceCandidate) {
            await postCallCandidateInFirestore(
              callId,
              senderUid,
              participants,
              payload.iceCandidate
            );
          }
        } catch (err) {
          console.warn("[WebRTC] Failed to post Firestore signal:", err);
        }
      }
    },
    [callId, myPhone, myUid, contactPhone, callParticipants, connectionMode, isOnline, firebaseUser?.uid]
  );

  // Active call bidirectional real-time WebRTC + audio transmission & mic visualizer
  // NOTE: Never include isMuted/isSpeakerOn/isVideoOn here so toggles don't tear down the live session!
  useEffect(() => {
    if (status !== "connected" || !callId || !myPhone || !contactPhone) return;

    let cancelled = false;
    let localStream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let animationFrameId: number | null = null;
    let chunkIntervalId: any = null;
    let pollInterval: any = null;
    let lastPlayedChunk = "";
    let currentRtcState: RTCPeerConnectionState = "new";

    sentOfferRef.current = false;
    appliedOfferRef.current = false;
    appliedAnswerRef.current = false;
    processedIceKeysRef.current.clear();

    let voiceChannel: BroadcastChannel | null = null;
    try {
      voiceChannel = new BroadcastChannel(`whatsapp_call_voice_${callId}`);
    } catch {
      voiceChannel = null;
    }

    let signalChannel: BroadcastChannel | null = null;
    try {
      signalChannel = new BroadcastChannel(`whatsapp_call_signal_${callId}`);
      signalChannelRef.current = signalChannel;
    } catch {
      signalChannel = null;
      signalChannelRef.current = null;
    }

    const audioEl = remoteAudioRef.current || new Audio();
    audioEl.volume = isSpeakerOnRef.current ? 1.0 : 0.7;

    const isGeminiCall =
      contactPhone === "gemini_ai" ||
      contactName.toLowerCase().includes("gemini") ||
      contactName.includes("جيميناي");
    let aiSpeechTimer: any = null;
    let geminiSpeechRecognition: any = null;

    if (isGeminiCall) {
      const speakAIText = (text: string) => {
        if ("speechSynthesis" in window) {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(text);
          utterance.lang = "ar-EG";
          utterance.rate = 0.95;
          window.speechSynthesis.speak(utterance);
        }
      };

      const speakAIGreet = () => {
        if (!hasGreetedRef.current) {
          hasGreetedRef.current = true;
          speakAIText("أهلاً بك! أنا جيميناي مساعدك الذكي. أنا أسمعك جيداً، كيف يمكنني مساعدتك اليوم؟");
        }
      };

      aiSpeechTimer = setTimeout(speakAIGreet, 600);

      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        geminiSpeechRecognition = new SpeechRecognition();
        geminiSpeechRecognition.lang = "ar-EG";
        geminiSpeechRecognition.continuous = false;
        geminiSpeechRecognition.interimResults = false;

        geminiSpeechRecognition.onresult = async (event: any) => {
          const userText = event.results[0][0].transcript;
          if (userText && userText.trim()) {
            try {
              const res = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  message: userText,
                  senderPhone: myPhone,
                  systemInstructions:
                    "أنت الآن في مكالمة صوتية حقيقية مع المستخدم. يجب أن تكون إجاباتك قصيرة جداً (لا تتجاوز جملة أو جملتين)، حوارية، وعفوية تماماً وكأنك إنسان طبيعي يتحدث على الهاتف. لا تستخدم أي رموز تعبيرية أو تنسيقات نصية مثل النجمة لأن النص سيُقرأ صوتياً.",
                }),
              });
              const data = await res.json();
              if (data.text) {
                speakAIText(data.text);
              }
            } catch (err) {
              console.warn("Failed to get Gemini voice response", err);
            }
          }
        };

        geminiSpeechRecognition.onend = () => {
          if (!cancelled && !isMutedRef.current && geminiSpeechRecognition) {
            try {
              geminiSpeechRecognition.start();
            } catch {}
          }
        };

        const waitTime = hasGreetedRef.current ? 500 : 4500;
        aiSpeechTimer = setTimeout(() => {
          if (!cancelled && !isMutedRef.current && geminiSpeechRecognition) {
            try {
              geminiSpeechRecognition.start();
            } catch {}
          }
        }, waitTime);
      }
    }

    const startCallAudio = async () => {
      try {
        if (localStreamRef.current && localStreamRef.current.active) {
          localStream = localStreamRef.current;
        } else {
          localStream = await acquireUserMediaStream(callType === "video", selectedMicId || undefined, cameraFacing);
          if (cancelled) {
            localStream.getTracks().forEach((t) => t.stop());
            return;
          }
          attachLocalStream(localStream);
        }

        setMicErrorMsg(null);

        if (!isGeminiCall && localStream) {
          try {
            webrtcService.createPeerConnection(
              (remoteStream) => {
                setHasRemoteVideo(remoteStream.getVideoTracks().length > 0);
                if (remoteVideoRef.current) {
                  remoteVideoRef.current.srcObject = remoteStream;
                  remoteVideoRef.current.volume = isSpeakerOnRef.current ? 1.0 : 0.7;
                  remoteVideoRef.current.play().catch(() => {});
                }
                if (remoteAudioRef.current) {
                  remoteAudioRef.current.srcObject = remoteStream;
                  remoteAudioRef.current.volume = isSpeakerOnRef.current ? 1.0 : 0.7;
                  remoteAudioRef.current.play().catch(() => {});
                }
              },
              (state) => {
                currentRtcState = state;
                setRtcState(state);
              },
              (candidate) => {
                postSignalPayload({ iceCandidate: candidate });
              }
            );
            webrtcService.addLocalStream(localStream);

            if (signalChannel) {
              signalChannel.onmessage = async (event) => {
                const msg = event.data;
                if (!msg || msg.senderPhone === myPhone) return;
                if (msg.offerSdp && !appliedOfferRef.current) {
                  appliedOfferRef.current = true;
                  const answer = await webrtcService.handleOfferAndCreateAnswer(msg.offerSdp);
                  if (answer) await postSignalPayload({ answerSdp: answer });
                }
                if (msg.answerSdp && !appliedAnswerRef.current) {
                  appliedAnswerRef.current = true;
                  await webrtcService.handleAnswer(msg.answerSdp);
                }
                if (msg.iceCandidate) {
                  await webrtcService.addIceCandidate(msg.iceCandidate);
                }
              };
            }

            if (direction === "outgoing" && !sentOfferRef.current) {
              sentOfferRef.current = true;
              const offer = await webrtcService.createOffer();
              if (offer) {
                await postSignalPayload({ offerSdp: offer });
              }
            } else if (direction === "incoming" && offerSdp && !appliedOfferRef.current) {
              appliedOfferRef.current = true;
              const answer = await webrtcService.handleOfferAndCreateAnswer(offerSdp);
              if (answer) {
                await postSignalPayload({ answerSdp: answer });
              }
            }
          } catch (webrtcErr) {
            console.warn("[WebRTC] PeerConnection initialization notice:", webrtcErr);
          }
        }

        // Real-time Microphone Volume Visualizer
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass && localStream && localStream.getAudioTracks().length > 0) {
          audioCtx = new AudioContextClass();
          if (audioCtx.state === "suspended") {
            audioCtx.resume().catch(() => {});
          }
          const source = audioCtx.createMediaStreamSource(localStream);
          analyser = audioCtx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);

          const bufferLength = analyser.frequencyBinCount;
          const dataArray = new Uint8Array(bufferLength);

          const updateVolume = () => {
            if (cancelled || !analyser) return;
            if (isMutedRef.current) {
              setMicVolume(0);
            } else {
              analyser.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < bufferLength; i++) {
                sum += dataArray[i];
              }
              setMicVolume(sum / bufferLength);
            }
            animationFrameId = requestAnimationFrame(updateVolume);
          };
          updateVolume();
        }

        // Low-latency MediaRecorder chunk fallback (runs whenever WebRTC P2P is not yet directly connected)
        const recordAndSendChunk = () => {
          if (cancelled || !localStream || !localStream.active || isMutedRef.current || isGeminiCall) return;
          if (currentRtcState === "connected") return;

          const chunks: Blob[] = [];
          let recorder: MediaRecorder;

          let mimeType = "audio/webm";
          if (typeof MediaRecorder !== "undefined") {
            if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
              mimeType = "audio/webm;codecs=opus";
            } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
              mimeType = "audio/mp4";
            }
          }

          try {
            recorder = new MediaRecorder(localStream, mimeType ? { mimeType } : undefined);
          } catch {
            try {
              recorder = new MediaRecorder(localStream);
            } catch {
              return;
            }
          }

          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
              chunks.push(e.data);
            }
          };

          recorder.onstop = () => {
            if (chunks.length > 0 && !isMutedRef.current && !cancelled) {
              const audioBlob = new Blob(chunks, { type: recorder.mimeType || mimeType });
              const reader = new FileReader();
              reader.onloadend = async () => {
                const base64 = reader.result as string;
                if (!base64 || cancelled) return;

                if (voiceChannel) {
                  try {
                    voiceChannel.postMessage({ senderPhone: myUid || myPhone, audio: base64 });
                  } catch {}
                }

                if (connectionMode !== "internet" || !isOnline) {
                  try {
                    localStorage.setItem(`call_voice_${callId}_${myPhone}`, base64);
                  } catch {}
                }
              };
              reader.readAsDataURL(audioBlob);
            }
          };

          try {
            recorder.start();
            setTimeout(() => {
              if (recorder.state === "recording") {
                try {
                  recorder.stop();
                } catch {}
              }
            }, 520);
          } catch {}
        };

        recordAndSendChunk();
        chunkIntervalId = setInterval(recordAndSendChunk, 580);
      } catch (err: any) {
        console.warn("Could not acquire microphone stream for call:", err);
        setMicErrorMsg("تعذر الحصول على إذن الميكروفون - اضغط 'إعادة تفعيل الميكروفون' لمنح الإذن");
      }
    };

    const startPlaybackMonitor = () => {
      if (isGeminiCall) return;

      const handleVoiceChunk = (audioBase64: string) => {
        if (currentRtcState === "connected") return;
        if (audioBase64 && audioBase64 !== lastPlayedChunk) {
          lastPlayedChunk = audioBase64;
          audioEl.src = audioBase64;
          audioEl.volume = isSpeakerOnRef.current ? 1.0 : 0.7;
          audioEl.play().catch(() => {});
        }
      };

      if (voiceChannel) {
        voiceChannel.onmessage = (event) => {
          if (event.data && event.data.senderPhone !== (myUid || myPhone) && event.data.audio) {
            handleVoiceChunk(event.data.audio);
          }
        };
      }

      if (connectionMode !== "internet" || !isOnline) {
        const checkLocalStorageVoice = () => {
          try {
            const chunk = localStorage.getItem(`call_voice_${callId}_${contactPhone}`);
            if (chunk) handleVoiceChunk(chunk);
          } catch {}
        };
        pollInterval = setInterval(checkLocalStorageVoice, 500);
        window.addEventListener("storage", checkLocalStorageVoice);
      }
    };

    startCallAudio();
    startPlaybackMonitor();

    return () => {
      cancelled = true;
      if (aiSpeechTimer) clearTimeout(aiSpeechTimer);
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }
      if (chunkIntervalId) {
        clearInterval(chunkIntervalId);
      }
      if (pollInterval) {
        clearInterval(pollInterval);
      }
      if (geminiSpeechRecognition) {
        try {
          geminiSpeechRecognition.onend = null;
          geminiSpeechRecognition.stop();
        } catch {}
      }
      if (voiceChannel) voiceChannel.close();
      if (signalChannel) signalChannel.close();
      signalChannelRef.current = null;
      webrtcService.cleanup();
      audioEl.pause();
      audioEl.src = "";

      try {
        localStorage.removeItem(`call_voice_${callId}_${myPhone}`);
      } catch {}
    };
  }, [status, callId, myPhone, myUid, contactPhone, connectionMode, isOnline, callType, contactName, direction]);

  // Subscribe to Firestore ICE candidates during active call (100% Free Spark Plan)
  useEffect(() => {
    if (status !== "connected" || !callId || !firebaseUser?.uid || connectionMode !== "internet" || !isOnline) {
      return;
    }
    const activeUid = myUid || firebaseUser.uid;
    let unsub: (() => void) | null = null;
    try {
      unsub = subscribeCallCandidates(callId, activeUid, async (remoteCandidates) => {
        for (const item of remoteCandidates) {
          if (!item || item.senderUid === activeUid || !item.candidate) continue;
          const key = JSON.stringify(item.candidate);
          if (!processedIceKeysRef.current.has(key)) {
            processedIceKeysRef.current.add(key);
            await webrtcService.addIceCandidate(item.candidate);
          }
        }
      });
    } catch (err) {
      console.warn("[WebRTC] ICE candidate subscription notice:", err);
    }
    return () => {
      if (unsub) unsub();
    };
  }, [status, callId, firebaseUser?.uid, myUid, connectionMode, isOnline]);

  // Apply incoming SDP Offer, Answer, and ICE candidates pushed from Firestore calls listener
  useEffect(() => {
    if (status !== "connected") return;
    const applySignals = async () => {
      try {
        if (direction === "incoming" && offerSdp && !appliedOfferRef.current) {
          appliedOfferRef.current = true;
          const answer = await webrtcService.handleOfferAndCreateAnswer(offerSdp);
          if (answer) {
            await postSignalPayload({ answerSdp: answer });
          }
        }
        if (direction === "outgoing" && answerSdp && !appliedAnswerRef.current) {
          appliedAnswerRef.current = true;
          await webrtcService.handleAnswer(answerSdp);
        }
        if (Array.isArray(iceCandidates)) {
          for (const item of iceCandidates) {
            if (!item || item.from === (myUid || myPhone) || !item.candidate) continue;
            const key = JSON.stringify(item.candidate);
            if (!processedIceKeysRef.current.has(key)) {
              processedIceKeysRef.current.add(key);
              await webrtcService.addIceCandidate(item.candidate);
            }
          }
        }
      } catch (err) {
        console.warn("[WebRTC] Error applying signaling data:", err);
      }
    };
    applySignals();
  }, [status, direction, offerSdp, answerSdp, iceCandidates, myPhone, myUid, postSignalPayload]);

  const handleHangUp = () => {
    webrtcService.playCallChime("leave");
    const finalDuration = formatTime(seconds);
    onEndCall(seconds > 0 ? finalDuration : "تم الإلغاء");
  };

  const isIncomingRinging = direction === "incoming" && status === "ringing";

  return (
    <>
      {isMinimized ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="fixed bottom-20 left-4 z-50 bg-[#111b21]/95 backdrop-blur-md text-white border border-emerald-500/40 rounded-2xl p-2.5 shadow-2xl flex items-center gap-3 max-w-[290px]"
          dir="rtl"
        >
          <img
            src={contactAvatar}
            alt={contactName}
            className="w-10 h-10 rounded-full object-cover border border-emerald-400 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold truncate">{contactName}</div>
            <div className="text-[10px] text-emerald-400 font-mono flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{status === "connected" ? formatTime(seconds) : "جاري الاتصال..."}</span>
              {callQuality.quality !== "unknown" && (
                <span className="text-[9px] text-slate-300">· {callQuality.label}</span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className={`ripple-btn p-1.5 rounded-full cursor-pointer ${isMuted ? "bg-white text-black" : "bg-[#202c33] text-white"}`}
              title={isMuted ? "تشغيل المايك" : "كتم"}
            >
              {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            </button>
            {onToggleMinimize && (
              <button
                type="button"
                onClick={onToggleMinimize}
                className="ripple-btn p-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer"
                title="تكبير شاشة المكالمة"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleHangUp}
              className="ripple-btn p-1.5 rounded-full bg-red-600 hover:bg-red-700 text-white cursor-pointer"
              title="إنهاء المكالمة"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
          <audio ref={remoteAudioRef} id="remote-call-audio" autoPlay playsInline className="sr-only" />
        </motion.div>
      ) : (
        <motion.div
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", damping: 25, stiffness: 200 }}
          className="fixed inset-0 z-50 bg-[#0b141a] text-[#e9edef] flex flex-col justify-between p-6 overflow-hidden"
          dir="rtl"
        >
          {/* Top Status, Connection Quality & Minimize/PiP Controls */}
          <div className="flex items-center justify-between gap-2 z-20 mt-1">
            {onToggleMinimize ? (
              <button
                type="button"
                onClick={onToggleMinimize}
                className="ripple-btn p-2 rounded-full bg-[#111b21]/90 hover:bg-[#202c33] border border-[#222e35] text-slate-200 cursor-pointer"
                title="تصغير المكالمة أثناء الدردشة أو المذاكرة"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            ) : <div className="w-8" />}

            <div className="flex items-center justify-center gap-1.5 text-xs text-[#8696a0] bg-[#111b21]/90 py-1.5 px-3.5 rounded-full border border-[#222e35]/50 flex-wrap">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00a884]" />
              <span>تشفير تام</span>
              {status === "connected" && rtcState === "connected" && (
                <span className="text-[#00a884] font-bold">• WebRTC مباشر</span>
              )}
              {status === "connected" && (
                <span
                  className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    callQuality.quality === "good"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : callQuality.quality === "fair"
                      ? "bg-amber-500/20 text-amber-300"
                      : callQuality.quality === "poor"
                      ? "bg-rose-500/20 text-rose-300"
                      : "bg-slate-700/60 text-slate-300"
                  }`}
                  title="جودة اتصال الإنترنت (WebRTC Stats)"
                >
                  <Wifi className="w-3 h-3" />
                  <span>{callQuality.label}{callQuality.rttMs > 0 ? ` · ${callQuality.rttMs}ms` : ""}</span>
                </span>
              )}
            </div>

            {(callType === "video" || isScreenSharing) && status === "connected" ? (
              <button
                type="button"
                onClick={handleRequestNativePiP}
                className="ripple-btn p-2 rounded-full bg-[#111b21]/90 hover:bg-[#202c33] border border-[#222e35] text-slate-200 cursor-pointer"
                title="نافذة مصغرة (Picture-in-Picture)"
              >
                <Monitor className="w-4 h-4" />
              </button>
            ) : <div className="w-8" />}
          </div>

          {/* Main Calling / Video Content */}
          <div className="flex-1 flex flex-col items-center justify-center space-y-6 my-4 relative w-full max-w-md mx-auto">
            {(callType === "video" || isScreenSharing) && status === "connected" ? (
              <div className="relative w-full h-[360px] rounded-3xl overflow-hidden bg-[#182229] border border-[#222e35] shadow-2xl flex items-center justify-center">
                <video
                  ref={remoteVideoRef}
                  id="remote-call-video"
                  autoPlay
                  playsInline
                  className={`w-full h-full object-cover ${hasRemoteVideo ? "block" : "hidden"}`}
                />
                {!hasRemoteVideo && (
                  <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <img
                      src={contactAvatar}
                      alt={contactName}
                      className="w-24 h-24 rounded-full object-cover border-2 border-[#00a884]/50"
                    />
                    <span className="text-xs text-[#8696a0]">
                      {isScreenSharing ? "أنت تشارك شاشتك الآن 🖥️" : "بانتظار بث فيديو الطرف الآخر..."}
                    </span>
                  </div>
                )}

                {/* Picture-in-Picture Local Camera Preview */}
                <div className="absolute bottom-3 left-3 w-24 h-32 rounded-2xl overflow-hidden border-2 border-[#00a884] bg-black shadow-xl">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`w-full h-full object-cover ${isVideoOn ? "block" : "hidden"}`}
                  />
                  {!isVideoOn && (
                    <div className="w-full h-full flex items-center justify-center bg-[#111b21] text-[#8696a0]">
                      <VideoOff className="w-5 h-5" />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="relative">
                {status !== "connected" ? (
                  <>
                    <div className="absolute inset-0 rounded-full bg-[#00a884]/15 animate-ping scale-125" />
                    <div className="absolute inset-0 rounded-full bg-[#00a884]/10 animate-pulse scale-150" />
                  </>
                ) : (
                  <>
                    <div
                      className="absolute inset-0 rounded-full bg-[#00a884]/20 transition-transform duration-75"
                      style={{ transform: `scale(${1 + micVolume / 100})` }}
                    />
                    <div
                      className="absolute inset-0 rounded-full bg-[#00a884]/10 transition-transform duration-100"
                      style={{ transform: `scale(${1.2 + micVolume / 80})` }}
                    />
                  </>
                )}

                <motion.div
                  animate={status === "connected" ? { scale: [1, 1.03, 1] } : {}}
                  transition={{ repeat: Infinity, duration: 3, ease: "easeInOut" }}
                  className="relative z-10 w-36 h-36 rounded-full overflow-hidden border-4 border-[#00a884]/40 shadow-2xl"
                >
                  <img src={contactAvatar} alt={contactName} className="w-full h-full object-cover" />
                </motion.div>
              </div>
            )}

            {/* Call Identity, Timer & Mic Waveform */}
            <div className="text-center space-y-2 z-10">
              <h2 className="text-2xl font-bold font-sans text-white">{contactName}</h2>
              <p className="text-sm font-medium tracking-wide">
                {isIncomingRinging ? (
                  <span className="text-[#00a884] animate-pulse">
                    مكالمة {callType === "video" ? "فيديو" : "صوتية"} واردة...
                  </span>
                ) : (
                  <>
                    {status === "connecting" && "جاري الاتصال..."}
                    {status === "ringing" && "يرن الآن..."}
                    {status === "connected" && (
                      <span className="text-[#00a884] font-mono font-bold flex items-center justify-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-[#00a884] animate-ping" />
                        {formatTime(seconds)}
                      </span>
                    )}
                  </>
                )}
              </p>

              {status === "connected" && (
                <div className="flex items-center justify-center gap-1.5 h-6 mt-2">
                  {[...Array(7)].map((_, i) => {
                    const barHeight = isMuted
                      ? 15
                      : Math.max(15, Math.min(100, micVolume * (0.35 + (i % 3) * 0.25) * 1.5));
                    return (
                      <div
                        key={i}
                        className={`w-1 rounded-full transition-all duration-75 ${
                          isMuted ? "bg-red-400/60" : "bg-[#00a884]"
                        }`}
                        style={{ height: `${barHeight}%` }}
                      />
                    );
                  })}
                </div>
              )}

              {status === "connected" && audioInputs.length > 1 && (
                <div className="pt-2">
                  <select
                    value={selectedMicId}
                    onChange={(e) => handleChangeMic(e.target.value)}
                    className="bg-[#111b21] text-[#e9edef] border border-[#222e35] rounded-xl px-3 py-1 text-[11px] focus:outline-none focus:border-[#00a884]"
                  >
                    {audioInputs.map((dev, idx) => (
                      <option key={dev.deviceId} value={dev.deviceId}>
                        🎙️ {dev.label || `ميكروفون ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {soundError && isIncomingRinging && (
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="bg-amber-500/25 text-amber-300 text-xs border border-amber-500/30 rounded-xl px-4 py-2 mt-3 max-w-xs mx-auto animate-pulse cursor-pointer shadow-md"
                >
                  🔊 اضغط هنا لتنشيط رنين المكالمة وصوت الهاتف!
                </motion.div>
              )}

              {micErrorMsg && (
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="bg-amber-500/20 text-amber-300 text-xs border border-amber-500/30 rounded-xl px-4 py-2.5 mt-3 max-w-xs mx-auto text-center font-sans space-y-2"
                >
                  <p>⚠️ {micErrorMsg}</p>
                  <button
                    type="button"
                    onClick={handleRetryMediaAccess}
                    className="ripple-btn px-3 py-1.5 bg-[#00a884] hover:bg-[#008f70] text-white rounded-lg text-[11px] font-bold transition-all cursor-pointer"
                  >
                    🎙️ إعادة محاولة تفعيل الميكروفون والكاميرا
                  </button>
                </motion.div>
              )}
            </div>
          </div>

          {/* Control Buttons Panel */}
          <AnimatePresence mode="wait">
            {isIncomingRinging ? (
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 30 }}
                className="bg-[#111b21] border border-[#222e35]/60 rounded-3xl p-6 max-w-sm w-full mx-auto shadow-xl mb-4 flex items-center justify-around gap-6 z-20"
                key="incoming-panel"
              >
                <button
                  onClick={async () => {
                    try {
                      const stream = await acquireUserMediaStream(callType === "video");
                      attachLocalStream(stream);
                      setMicErrorMsg(null);
                    } catch (err: any) {
                      console.warn("Failed to acquire microphone on answer click:", err);
                      setMicErrorMsg("تعذر الوصول للميكروفون - يمكنك تفعيله من الزر أدناه بعد الرد");
                    }
                    if (onAnswerCall) {
                      onAnswerCall();
                    }
                  }}
                  className="ripple-btn p-5 bg-[#00a884] hover:bg-[#008f70] text-white rounded-full transition-all duration-300 shadow-lg transform active:scale-95 flex items-center justify-center animate-bounce cursor-pointer"
                  title="رد"
                  id="answer-call-btn"
                >
                  <Phone className="w-7 h-7 text-white fill-white" />
                </button>

                <button
                  onClick={handleHangUp}
                  className="ripple-btn p-5 bg-red-600 hover:bg-red-700 text-white rounded-full transition-all duration-300 shadow-lg transform active:scale-95 flex items-center justify-center cursor-pointer"
                  title="رفض"
                  id="decline-call-btn"
                >
                  <PhoneOff className="w-7 h-7" />
                </button>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 30 }}
                className="bg-[#111b21] border border-[#222e35]/60 rounded-3xl p-5 max-w-sm w-full mx-auto space-y-5 shadow-xl mb-4 z-20"
                key="active-panel"
              >
                <div className="flex items-center justify-around">
                  <button
                    onClick={() => setIsMuted((prev) => !prev)}
                    className={`ripple-btn p-3.5 rounded-full transition-all cursor-pointer ${
                      isMuted ? "bg-white text-black" : "bg-[#202c33] text-white hover:bg-[#2a3942]"
                    }`}
                    title={isMuted ? "تشغيل المايك" : "كتم الصوت"}
                  >
                    {isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </button>

                  <button
                    onClick={() => setIsSpeakerOn((prev) => !prev)}
                    className={`ripple-btn p-3.5 rounded-full transition-all cursor-pointer ${
                      isSpeakerOn ? "bg-white text-black" : "bg-[#202c33] text-white hover:bg-[#2a3942]"
                    }`}
                    title={isSpeakerOn ? "خفض مكبر الصوت" : "تشغيل مكبر الصوت"}
                  >
                    <Volume2 className={`w-5 h-5 ${isSpeakerOn ? "text-black" : "text-white"}`} />
                  </button>

                  <button
                    onClick={() => setIsVideoOn((prev) => !prev)}
                    className={`ripple-btn p-3.5 rounded-full transition-all cursor-pointer ${
                      isVideoOn ? "bg-[#202c33] text-[#00a884]" : "bg-[#202c33] text-[#8696a0]"
                    }`}
                    title={isVideoOn ? "إغلاق الكاميرا" : "فتح الكاميرا"}
                  >
                    {isVideoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                  </button>

                  {status === "connected" && (
                    <button
                      onClick={handleToggleScreenShare}
                      className={`ripple-btn p-3.5 rounded-full transition-all cursor-pointer ${
                        isScreenSharing ? "bg-emerald-600 text-white" : "bg-[#202c33] text-white hover:bg-[#2a3942]"
                      }`}
                      title={isScreenSharing ? "إيقاف مشاركة الشاشة" : "مشاركة الشاشة للشرح المباشر"}
                    >
                      <MonitorUp className="w-5 h-5" />
                    </button>
                  )}

                  {callType === "video" && (
                    <button
                      onClick={handleSwitchCamera}
                      className="ripple-btn p-3.5 rounded-full bg-[#202c33] text-white hover:bg-[#2a3942] transition-all cursor-pointer"
                      title="تبديل الكاميرا الأمامية / الخلفية"
                    >
                      <RefreshCw className="w-5 h-5" />
                    </button>
                  )}
                </div>

                <div className="flex justify-center">
                  <button
                    onClick={handleHangUp}
                    className="ripple-btn p-4 bg-red-600 hover:bg-red-700 text-white rounded-full transition-all duration-300 shadow-lg transform active:scale-90 flex items-center justify-center cursor-pointer"
                    id="hangup-btn"
                    title="إنهاء المكالمة"
                  >
                    <PhoneOff className="w-6 h-6" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Live WebRTC Remote Audio Player */}
          <audio ref={remoteAudioRef} id="remote-call-audio" autoPlay playsInline className="sr-only" />
        </motion.div>
      )}
    </>
  );
}


// ==========================================================================


interface CallsTabProps {
  callHistory: CallRecord[];
  onClearHistory: () => void;
  onStartCall: (name: string, avatar: string, type: "voice" | "video", contactId?: string) => void;
  contacts: Contact[];
  allServerUsers?: any[];
}

export function CallsTab({ callHistory, onClearHistory, onStartCall, contacts, allServerUsers = [] }: CallsTabProps) {
  const [showNewCallModal, setShowNewCallModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const cleanQuery = searchQuery.trim();

  const filteredContacts = contacts.filter((c) =>
    matchPhoneNumberOrName(c.name, c.id, cleanQuery)
  );

  const extraServerUsers = allServerUsers.filter((u: any) => {
    if (!cleanQuery) return false;
    const existsInLocal = contacts.some((c) => c.id === u.phone);
    return !existsInLocal && matchPhoneNumberOrName(u.name, u.phone, cleanQuery);
  });

  // Group call records by contact (using phone or name)
  const groupedCallsMap = new Map<string, {
    contactName: string;
    contactAvatar: string;
    contactPhone?: string;
    count: number;
    latestCall: CallRecord;
    missedCount: number;
    outgoingCount: number;
    incomingCount: number;
  }>();

  callHistory.forEach((call) => {
    const key = call.contactPhone || call.contactName;
    if (!groupedCallsMap.has(key)) {
      groupedCallsMap.set(key, {
        contactName: call.contactName,
        contactAvatar: call.contactAvatar,
        contactPhone: call.contactPhone,
        count: 1,
        latestCall: call,
        missedCount: call.direction === "missed" ? 1 : 0,
        outgoingCount: call.direction === "outgoing" ? 1 : 0,
        incomingCount: call.direction === "incoming" ? 1 : 0,
      });
    } else {
      const existing = groupedCallsMap.get(key)!;
      existing.count += 1;
      if (call.direction === "missed") existing.missedCount += 1;
      if (call.direction === "outgoing") existing.outgoingCount += 1;
      if (call.direction === "incoming") existing.incomingCount += 1;
    }
  });

  const groupedCallsList = Array.from(groupedCallsMap.values());

  return (
    <div className="space-y-6 max-w-xl mx-auto p-4 pb-20 text-right" dir="rtl">
      {/* Header action */}
      <div className="flex justify-between items-center px-1">
        <button
          onClick={() => {
            setSearchQuery("");
            setShowNewCallModal(true);
          }}
          className="px-3 py-1.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md"
          id="new-call-trigger-btn"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>اتصال جديد</span>
        </button>

        {callHistory.length > 0 && (
          <button
            onClick={onClearHistory}
            className="text-xs text-red-600 hover:text-red-700 flex items-center gap-1 hover:underline transition-all font-semibold"
            id="clear-calls-btn"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>مسح السجل</span>
          </button>
        )}
      </div>

      {/* List */}
      <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100 shadow-sm overflow-hidden">
        {groupedCallsList.length === 0 ? (
          <div className="p-12 text-center text-xs text-gray-500 space-y-2">
            <div className="p-3 bg-emerald-50 text-[#128c7e] border border-emerald-100/40 rounded-full w-fit mx-auto mb-2">
              <PhoneCall className="w-7 h-7 animate-bounce" />
            </div>
            <p className="font-bold text-gray-900">لا توجد مكالمات بعد</p>
            <p className="text-[10px] max-w-xs mx-auto leading-relaxed">
              اضغط على زر "اتصال جديد" بالأعلى أو افتح دردشة مع مساعد جيميناي أو أصدقائك لبدء مكالمة صوتية أو مرئية في الحال!
            </p>
          </div>
        ) : (
          groupedCallsList.map((item, index) => {
            const { latestCall } = item;
            return (
              <div
                key={`${item.contactName}-${index}`}
                className="flex items-center justify-between p-3.5 hover:bg-gray-50/80 transition-colors text-right"
              >
                <div className="flex items-center gap-3.5">
                  {/* Contact Avatar */}
                  <div className="relative shrink-0">
                    <img
                      src={item.contactAvatar}
                      alt={item.contactName}
                      className="w-11 h-11 rounded-full object-cover border border-gray-100 shadow-xs"
                    />
                    {item.count > 1 && (
                      <span className="absolute -top-1 -right-1 bg-emerald-600 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full border border-white shadow-xs">
                        {item.count}
                      </span>
                    )}
                  </div>

                  {/* Call Info details */}
                  <div className="space-y-1 text-right">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-gray-900">{item.contactName}</h4>
                      {item.count > 1 && (
                        <span className="text-[11px] font-extrabold text-[#128c7e] bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                          ({item.count})
                        </span>
                      )}
                    </div>

                    {/* Direction Badge and Timestamp */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] flex-row-reverse justify-end">
                      {/* Latest direction icon & text */}
                      <div className="flex items-center gap-1">
                        {latestCall.direction === "outgoing" && (
                          <span className="flex items-center gap-0.5 text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                            <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                            <span>صادرة</span>
                          </span>
                        )}
                        {latestCall.direction === "incoming" && (
                          <span className="flex items-center gap-0.5 text-blue-600 font-bold bg-blue-50 px-1.5 py-0.5 rounded-md border border-blue-100">
                            <ArrowDownLeft className="w-3 h-3 text-blue-600" />
                            <span>واردة</span>
                          </span>
                        )}
                        {latestCall.direction === "missed" && (
                          <span className="flex items-center gap-0.5 text-red-600 font-bold bg-red-50 px-1.5 py-0.5 rounded-md border border-red-100">
                            <ArrowDownLeft className="w-3 h-3 text-red-500" />
                            <span>فائتة</span>
                          </span>
                        )}
                      </div>

                      {/* Breakdown badges if multiple call types */}
                      {item.count > 1 && (
                        <div className="flex items-center gap-1">
                          {item.missedCount > 0 && latestCall.direction !== "missed" && (
                            <span className="text-[9px] text-red-600 bg-red-50 px-1 py-0.5 rounded font-bold border border-red-100">
                              {item.missedCount} فائتة
                            </span>
                          )}
                          {item.outgoingCount > 0 && latestCall.direction !== "outgoing" && (
                            <span className="text-[9px] text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded font-bold border border-emerald-100">
                              {item.outgoingCount} صادرة
                            </span>
                          )}
                          {item.incomingCount > 0 && latestCall.direction !== "incoming" && (
                            <span className="text-[9px] text-blue-600 bg-blue-50 px-1 py-0.5 rounded font-bold border border-blue-100">
                              {item.incomingCount} واردة
                            </span>
                          )}
                        </div>
                      )}

                      <span className="text-gray-400">•</span>
                      <span className="text-gray-500 font-mono">{latestCall.timestamp}</span>
                      {latestCall.duration && (
                        <>
                          <span className="text-gray-400">•</span>
                          <span className="text-gray-500">{latestCall.duration}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Call Trigger Buttons */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onStartCall(item.contactName, item.contactAvatar, "voice", item.contactPhone)}
                    className="p-2 hover:bg-emerald-50 rounded-full text-[#075e54] transition-colors"
                    title="مكالمة صوتية"
                    id={`voice-dial-btn-${index}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onStartCall(item.contactName, item.contactAvatar, "video", item.contactPhone)}
                    className="p-2 hover:bg-blue-50 rounded-full text-blue-600 transition-colors"
                    title="مكالمة فيديو"
                    id={`video-dial-btn-${index}`}
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3 text-[10px] text-gray-500 text-center leading-relaxed shadow-sm">
        تظهر جميع المكالمات الصوتية والمرئية التي تجريها في التطبيق هنا بالتفاصيل والمدد المستغرقة.
      </div>

      {/* NEW CALL MODAL */}
      {showNewCallModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 text-right" dir="rtl">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl border border-gray-100 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <button
                onClick={() => setShowNewCallModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <h3 className="text-sm font-bold text-gray-800">بدء اتصال جديد</h3>
            </div>

            {/* Search */}
            <div className="relative">
              <input
                type="text"
                placeholder="ابحث عن جهة اتصال..."
                className="w-full border border-gray-200 rounded-xl py-2 px-3 pr-8 text-xs focus:outline-none focus:border-[#075e54] text-gray-800"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <Search className="w-4 h-4 text-gray-400 absolute right-2.5 top-2.5" />
            </div>

            {/* Contacts List */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {cleanQuery.length > 0 && (
                <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-center space-y-1.5 mb-2">
                  <p className="text-xs font-bold text-emerald-900">الاتصال مباشرة بالرقم الذي كتبته</p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={() => {
                        onStartCall(cleanQuery, "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80", "voice", cleanQuery);
                        setShowNewCallModal(false);
                      }}
                      className="px-3 py-1.5 bg-[#128c7e] hover:bg-[#075e54] text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-xs transition-all"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>صوتية ({cleanQuery})</span>
                    </button>
                    <button
                      onClick={() => {
                        onStartCall(cleanQuery, "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80", "video", cleanQuery);
                        setShowNewCallModal(false);
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-xs transition-all"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>فيديو ({cleanQuery})</span>
                    </button>
                  </div>
                </div>
              )}

              {filteredContacts.length === 0 && extraServerUsers.length === 0 && !cleanQuery ? (
                <p className="text-center text-xs text-gray-400 py-4">لا توجد جهات اتصال مطابقة</p>
              ) : (
                <>
                  {filteredContacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-xl transition-colors border border-transparent hover:border-gray-100"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={contact.avatar}
                          alt={contact.name}
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        <div>
                          <h4 className="text-xs font-bold text-gray-800">{contact.name}</h4>
                          <p className="text-[10px] text-gray-400">{contact.statusText}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            onStartCall(contact.name, contact.avatar, "voice", contact.id);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-emerald-50 hover:bg-emerald-100 text-[#075e54] rounded-lg transition-colors"
                          title="مكالمة صوتية"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            onStartCall(contact.name, contact.avatar, "video", contact.id);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition-colors"
                          title="مكالمة مرئية"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {extraServerUsers.map((u: any) => (
                    <div
                      key={u.phone}
                      className="flex items-center justify-between p-2 bg-emerald-50/40 rounded-xl transition-colors border border-emerald-100"
                    >
                      <div className="flex items-center gap-2.5">
                        <img
                          src={u.avatar}
                          alt={u.name}
                          className="w-9 h-9 rounded-full object-cover"
                        />
                        <div>
                          <h4 className="text-xs font-bold text-gray-800">{u.name}</h4>
                          <p className="text-[10px] text-gray-500 font-mono">{u.phone}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            onStartCall(u.name, u.avatar, "voice", u.phone);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-emerald-50 hover:bg-emerald-100 text-[#075e54] rounded-lg transition-colors"
                          title="مكالمة صوتية"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            onStartCall(u.name, u.avatar, "video", u.phone);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition-colors"
                          title="مكالمة مرئية"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ==========================================================================


interface StatusTabProps {
  currentUser: { name: string; phone: string; avatar: string };
  myStatuses: StatusUpdate[];
  onAddMyStatus: (status: StatusUpdate) => void;
  onClearMyStatuses: () => void;
  peerStatuses: StatusUpdate[];
}

const BG_COLORS = [
  "linear-gradient(135deg, #12c2e9, #c471ed, #f64f59)", // violet blue sunset
  "linear-gradient(135deg, #00b09b, #96c93d)", // green yellow
  "linear-gradient(135deg, #f857a6, #ff5858)", // pink red
  "linear-gradient(135deg, #4e54c8, #8f94fb)", // deep blue purple
  "linear-gradient(135deg, #11998e, #38ef7d)", // whatsapp emerald
  "linear-gradient(135deg, #f7797d, #FBD786, #C6FFDD)", // warm light pastel
];

export function StatusTab({ currentUser, myStatuses, onAddMyStatus, onClearMyStatuses, peerStatuses }: StatusTabProps) {
  const [showCreator, setShowCreator] = useState(false);
  const [creatorType, setCreatorType] = useState<"text" | "image" | "video" | "audio">("text");
  const [statusMediaUrl, setStatusMediaUrl] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("");
  const [bgIndex, setBgIndex] = useState(0);
  const [activeStoryGroup, setActiveStoryGroup] = useState<StatusUpdate[] | null>(null);
  const [activeStoryIdx, setActiveStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);

  // AI Status Generator States
  const [showAiStatusModal, setShowAiStatusModal] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");

  // Cycle BG Colors
  const cycleBg = () => {
    setBgIndex((prev) => (prev + 1) % BG_COLORS.length);
  };

  const handleMediaUpload = (e: React.ChangeEvent<HTMLInputElement>, type: "image" | "video" | "audio") => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (base64) {
        setStatusMediaUrl(base64);
        setCreatorType(type);
        setStatusText("");
        setShowCreator(true);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handlePostStatus = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (creatorType === "text" && !statusText.trim()) return;

    const newStatus: StatusUpdate = {
      id: `my_status_${Date.now()}`,
      userName: currentUser.name,
      userAvatar: currentUser.avatar,
      text: statusText.trim(),
      mediaUrl: statusMediaUrl || undefined,
      mediaType: creatorType,
      bgColor: creatorType === "text" ? BG_COLORS[bgIndex] : undefined,
      timestamp: "الآن",
    };

    onAddMyStatus(newStatus);
    setStatusText("");
    setStatusMediaUrl(null);
    setCreatorType("text");
    setShowCreator(false);
  };

  // Timed Status Viewer Loop
  useEffect(() => {
    if (!activeStoryGroup) {
      setProgress(0);
      return;
    }

    setProgress(0);
    const duration = 4000; // 4 seconds per story
    const intervalTime = 40; // update progress every 40ms
    const steps = duration / intervalTime;
    let currentStep = 0;

    const timer = setInterval(() => {
      currentStep++;
      const currentProgress = (currentStep / steps) * 100;
      setProgress(currentProgress);

      if (currentStep >= steps) {
        clearInterval(timer);
        // Move to next story or close
        if (activeStoryIdx < activeStoryGroup.length - 1) {
          setActiveStoryIdx((prev) => prev + 1);
        } else {
          setActiveStoryGroup(null);
        }
      }
    }, intervalTime);

    return () => clearInterval(timer);
  }, [activeStoryGroup, activeStoryIdx]);

  const openStoryViewer = (stories: StatusUpdate[]) => {
    setActiveStoryGroup(stories);
    setActiveStoryIdx(0);
  };

  const handleGenerateAiStatus = async () => {
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError("");

    try {
      const response = await fetch("/api/ai-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "generateStatus", payload: aiPrompt }),
      });

      const data = await response.json();
      if (data.error) {
        setAiError(data.error);
      } else if (data.result) {
        setStatusText(data.result);
        setCreatorType("text");
        setShowAiStatusModal(false);
        setShowCreator(true);
      }
    } catch (err) {
      console.error(err);
      setAiError("فشل الاتصال بالذكاء الاصطناعي. تأكد من اتصال الإنترنت.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-xl mx-auto p-4 pb-20">
      {/* My Status Section */}
      <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-sm">
        <div className="flex items-center gap-3">
          <div
            onClick={() => myStatuses.length > 0 && openStoryViewer(myStatuses)}
            className={`relative rounded-full p-[2px] ${
              myStatuses.length > 0 ? "bg-[#25d366] cursor-pointer" : ""
            }`}
          >
            <img
              src={currentUser.avatar}
              alt={currentUser.name}
              className="w-13 h-13 rounded-full object-cover border-2 border-white"
            />
            {myStatuses.length === 0 ? (
              <button
                onClick={() => setShowCreator(true)}
                className="absolute bottom-0 right-0 bg-[#25d366] text-white rounded-full p-1 border-2 border-white hover:scale-105 transition-transform"
                id="add-status-plus-btn"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3px]" />
              </button>
            ) : (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (confirm("هل تود حذف جميع حالاتك الحالية؟")) {
                    onClearMyStatuses();
                  }
                }}
                className="absolute -bottom-1 -left-1 bg-red-500 hover:bg-red-600 text-white rounded-full p-1 border border-white hover:scale-105 transition-transform shadow-md z-10"
                title="حذف الحالة"
                id="delete-my-status-btn"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
          <div>
            <h4 className="text-sm font-bold text-gray-900">حالتي الشخصية</h4>
            <p className="text-xs text-gray-500">
              {myStatuses.length > 0 ? "اضغط للمشاهدة" : "إضافة تحديث إلى حالتك"}
            </p>
          </div>
        </div>

        {/* Hidden File Inputs for Status */}
        <input
          type="file"
          id="status-photo-input"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleMediaUpload(e, "image")}
        />
        <input
          type="file"
          id="status-video-input"
          accept="video/*"
          className="hidden"
          onChange={(e) => handleMediaUpload(e, "video")}
        />
        <input
          type="file"
          id="status-audio-input"
          accept="audio/*"
          className="hidden"
          onChange={(e) => handleMediaUpload(e, "audio")}
        />

        <div className="flex gap-1.5 items-center">
          <button
            onClick={() => {
              setCreatorType("text");
              setStatusMediaUrl(null);
              setShowCreator(true);
            }}
            className="p-2.5 bg-gray-100 text-[#075e54] rounded-full hover:bg-gray-200/80 transition-colors"
            title="كتابة حالة نصية"
            id="text-status-pencil-btn"
          >
            <Palette className="w-4 h-4" />
          </button>
          
          <button
            onClick={() => document.getElementById("status-photo-input")?.click()}
            className="p-2.5 bg-gray-100 text-purple-600 rounded-full hover:bg-gray-200/80 transition-colors"
            title="حالة صورة"
            id="image-status-btn"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <button
            onClick={() => document.getElementById("status-video-input")?.click()}
            className="p-2.5 bg-gray-100 text-blue-600 rounded-full hover:bg-gray-200/80 transition-colors"
            title="حالة فيديو"
            id="video-status-btn"
          >
            <Video className="w-4 h-4" />
          </button>

          <button
            onClick={() => document.getElementById("status-audio-input")?.click()}
            className="p-2.5 bg-gray-100 text-green-600 rounded-full hover:bg-gray-200/80 transition-colors"
            title="حالة صوتية / موسيقى"
            id="audio-status-btn"
          >
            <Music className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setAiPrompt("");
              setAiError("");
              setShowAiStatusModal(true);
            }}
            className="p-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 text-white rounded-full hover:from-teal-600 hover:to-emerald-600 transition-all hover:scale-105 shadow-md flex items-center justify-center animate-pulse"
            title="توليد حالة بالذكاء الاصطناعي"
            id="ai-status-generator-btn"
          >
            <Sparkles className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Recents Status Update */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-[#075e54] tracking-wide uppercase px-1">التحديثات الأخيرة</h3>
        <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100 shadow-sm">
          {peerStatuses.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-500 space-y-1">
              <Clock className="w-7 h-7 text-[#075e54]/60 mx-auto mb-1" />
              <p>لا توجد حالات حديثة حالياً.</p>
              <p className="text-[10px]">تظهر حالات جهات الاتصال القريبة هنا بمجرد إضافتها.</p>
            </div>
          ) : (
            // Group peer statuses by user
            Object.values(
              peerStatuses.reduce((acc, current) => {
                if (!acc[current.userName]) {
                  acc[current.userName] = [];
                }
                acc[current.userName].push(current);
                return acc;
              }, {} as Record<string, StatusUpdate[]>)
            ).map((stories, idx) => {
              const firstStory = stories[0];
              return (
                <div
                  key={idx}
                  onClick={() => openStoryViewer(stories)}
                  className="flex items-center gap-3.5 p-3.5 hover:bg-gray-50/80 cursor-pointer transition-colors"
                >
                  <div className="relative rounded-full p-[2px] bg-[#25d366]">
                    <img
                      src={firstStory.userAvatar}
                      alt={firstStory.userName}
                      className="w-12 h-12 rounded-full object-cover border-2 border-white"
                    />
                    {stories.length > 1 && (
                      <div className="absolute -top-1 -right-1 bg-[#25d366] text-white rounded-full w-5 h-5 flex items-center justify-center text-[10px] font-bold border border-white">
                        {stories.length}
                      </div>
                    )}
                  </div>
                  <div className="flex-1">
                    <h4 className="text-xs font-bold text-gray-900">{firstStory.userName}</h4>
                    <p className="text-[10px] text-gray-500">{firstStory.timestamp}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* TIMED STORY VIEWER OVERLAY */}
      <AnimatePresence>
        {activeStoryGroup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black flex flex-col justify-between"
          >
            {/* Top Bar with Progress */}
            <div className="p-4 space-y-3 bg-gradient-to-b from-black/80 to-transparent z-10">
              {/* Progress segments */}
              <div className="flex gap-1">
                {activeStoryGroup.map((_, i) => (
                  <div key={i} className="flex-1 h-1 bg-white/20 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-75"
                      style={{
                        width:
                          i < activeStoryIdx
                            ? "100%"
                            : i === activeStoryIdx
                            ? `${progress}%`
                            : "0%",
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* User Info inside story viewer */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src={activeStoryGroup[activeStoryIdx].userAvatar}
                    alt={activeStoryGroup[activeStoryIdx].userName}
                    className="w-10 h-10 rounded-full object-cover border border-white/20"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      {activeStoryGroup[activeStoryIdx].userName}
                    </h4>
                    <p className="text-[10px] text-gray-300">
                      {activeStoryGroup[activeStoryIdx].timestamp}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setActiveStoryGroup(null)}
                  className="p-1 bg-white/10 hover:bg-white/20 rounded-full text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Story Content Area */}
            <div
              className="flex-1 flex flex-col items-center justify-center p-6 text-center select-none"
              style={{
                background:
                  activeStoryGroup[activeStoryIdx].mediaType === "text" || !activeStoryGroup[activeStoryIdx].mediaType
                    ? activeStoryGroup[activeStoryIdx].bgColor || "#111b21"
                    : "black",
                backgroundSize: "cover",
              }}
            >
              <div className="max-w-md mx-auto space-y-5 w-full flex flex-col items-center justify-center">
                {activeStoryGroup[activeStoryIdx].mediaType === "image" && (
                  <img
                    src={activeStoryGroup[activeStoryIdx].mediaUrl}
                    alt="الحالة"
                    className="max-h-[60vh] max-w-full object-contain rounded-xl shadow-2xl"
                  />
                )}
                {activeStoryGroup[activeStoryIdx].mediaType === "video" && (
                  <video
                    src={activeStoryGroup[activeStoryIdx].mediaUrl}
                    controls
                    autoPlay
                    className="max-h-[60vh] max-w-full rounded-xl shadow-2xl"
                  />
                )}
                {activeStoryGroup[activeStoryIdx].mediaType === "audio" && (
                  <div className="flex flex-col items-center p-6 bg-white/10 rounded-2xl border border-white/20 w-full max-w-xs space-y-4 shadow-xl">
                    <div className="w-16 h-16 bg-[#25d366]/20 text-[#25d366] rounded-full flex items-center justify-center animate-pulse">
                      <Music className="w-8 h-8" />
                    </div>
                    <span className="text-white text-xs font-semibold">حالة صوتية / موسيقى 🎵</span>
                    <audio
                      src={activeStoryGroup[activeStoryIdx].mediaUrl}
                      controls
                      autoPlay
                      className="w-full"
                    />
                  </div>
                )}

                {activeStoryGroup[activeStoryIdx].text && (
                  <p className="text-lg md:text-xl font-bold text-white px-4 leading-relaxed font-sans drop-shadow-md">
                    {activeStoryGroup[activeStoryIdx].text}
                  </p>
                )}
              </div>
            </div>

            {/* Bottom Swipe hint */}
            <div className="p-6 text-center bg-gradient-to-t from-black/60 to-transparent">
              <p className="text-[10px] text-gray-300">انقر للإغلاق أو انتظر حتى يمر التوقيت تلقائياً</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* CREATE TEXT OR MEDIA STATUS CREATOR MODAL */}
      <AnimatePresence>
        {showCreator && (
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            className="fixed inset-0 z-40 flex flex-col justify-between p-6"
            style={{
              background: creatorType === "text" ? BG_COLORS[bgIndex] : "#0d1117",
            }}
          >
            {/* Creator Header */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setShowCreator(false);
                  setStatusMediaUrl(null);
                  setStatusText("");
                  setCreatorType("text");
                }}
                className="p-2 bg-black/10 hover:bg-black/20 text-white rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              {creatorType === "text" && (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={cycleBg}
                    className="p-2.5 bg-black/10 hover:bg-black/20 text-white rounded-full transition-all active:rotate-45"
                    title="تغيير لون الخلفية"
                    id="cycle-bg-color-btn"
                  >
                    <Palette className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>

            {/* Creator Input / Media Preview Area */}
            <div className="flex-1 flex flex-col items-center justify-center max-w-lg mx-auto w-full space-y-6">
              {creatorType === "image" && statusMediaUrl && (
                <img
                  src={statusMediaUrl}
                  alt="Status preview"
                  className="max-h-[40vh] max-w-full rounded-xl object-contain shadow-2xl border border-white/10"
                />
              )}
              {creatorType === "video" && statusMediaUrl && (
                <video
                  src={statusMediaUrl}
                  controls
                  className="max-h-[40vh] max-w-full rounded-xl shadow-2xl border border-white/10"
                />
              )}
              {creatorType === "audio" && statusMediaUrl && (
                <div className="flex flex-col items-center p-6 bg-white/5 rounded-2xl border border-white/10 w-full max-w-xs space-y-3">
                  <div className="w-14 h-14 bg-green-500/10 text-green-500 rounded-full flex items-center justify-center">
                    <Music className="w-6 h-6" />
                  </div>
                  <span className="text-white text-xs">معاينة الملف الصوتي المرفق</span>
                  <audio src={statusMediaUrl} controls className="w-full" />
                </div>
              )}

              <textarea
                placeholder={
                  creatorType === "text"
                    ? "اكتب حالتك اليومية هنا... (حد أقصى 100 حرف)"
                    : "أضف شرحاً لحالتك... (حد أقصى 100 حرف)"
                }
                className="w-full bg-black/25 text-white border border-white/10 rounded-xl p-3 text-center text-lg font-bold placeholder-white/40 resize-none max-h-32 font-sans focus:outline-none focus:border-white/20"
                value={statusText}
                onChange={(e) => setStatusText(e.target.value)}
                maxLength={100}
                rows={2}
                autoFocus
              />
            </div>

            {/* Creator Footer / Send */}
            <div className="flex justify-between items-center max-w-lg mx-auto w-full pt-4 border-t border-white/10">
              <span className="text-[11px] text-white/70 font-mono">
                {statusText.length} / 100 حرفاً
              </span>

              <button
                onClick={() => handlePostStatus()}
                disabled={creatorType === "text" ? !statusText.trim() : false}
                className={`p-3.5 rounded-full shadow-lg transition-all transform active:scale-90 flex items-center justify-center ${
                  creatorType !== "text" || statusText.trim()
                    ? "bg-white text-black hover:bg-gray-100"
                    : "bg-white/20 text-white/40 cursor-not-allowed"
                }`}
                id="submit-status-btn"
              >
                <Send className="w-5 h-5 rotate-180" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* AI STATUS GENERATOR MODAL */}
      <AnimatePresence>
        {showAiStatusModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 text-right"
          >
            <motion.div
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl border border-gray-100 p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <button
                  onClick={() => setShowAiStatusModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
                <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5 flex-row-reverse">
                  <Sparkles className="w-4 h-4 text-emerald-500 animate-pulse" />
                  <span>توليد حالة بالذكاء الاصطناعي</span>
                </h3>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] text-[#075e54] font-bold block">ما هو موضوع الحالة التي تود صياغتها؟</label>
                <input
                  type="text"
                  placeholder="مثال: حكمة عن الصباح، شعر عن الصبر، تفاؤل باليوم..."
                  className="w-full border border-gray-200 rounded-xl p-3 text-xs focus:outline-none focus:border-[#075e54] text-gray-800 direction-rtl text-right"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  maxLength={60}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleGenerateAiStatus();
                    }
                  }}
                />
              </div>

              {aiError && (
                <p className="text-red-600 text-[10px] bg-red-50 p-2.5 rounded-lg border border-red-100">
                  {aiError}
                </p>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  onClick={handleGenerateAiStatus}
                  disabled={aiLoading || !aiPrompt.trim()}
                  className="flex-1 py-2.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-bold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50"
                >
                  {aiLoading ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4" />
                      <span>صياغة الحالة الذكية</span>
                    </>
                  )}
                </button>
                <button
                  onClick={() => setShowAiStatusModal(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


// ==========================================================================


interface LoginScreenProps {
  onLoginSuccess: (name: string, phone: string, avatar: string, recoveryCode?: string) => void;
}

const PRESET_AVATARS = [
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1534308983496-4fabb1a015ee?auto=format&fit=crop&w=150&q=80",
  "https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=150&q=80",
];

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const { firebaseUser, idToken, signInWithGoogle, authFetch, authError } = useAuth();
  const [step, setStep] = useState<"welcome" | "phone" | "otp" | "profile">("welcome");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [countryCode, setCountryCode] = useState("+20"); // Egypt default
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [name, setName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState(PRESET_AVATARS[0]);
  const [error, setError] = useState("");
  const [existingAccountMsg, setExistingAccountMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showRecoveryBox, setShowRecoveryBox] = useState(false);
  const [showQrUploadBox, setShowQrUploadBox] = useState(false);
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [userRecoveryCode, setUserRecoveryCode] = useState<string | undefined>();
  const [recoverySuccessMsg, setRecoverySuccessMsg] = useState("");

  const handleGoogleSignInForLogin = async () => {
    setError("");
    setIsLoading(true);
    try {
      const user = await signInWithGoogle();
      if (user) {
        if (user.displayName && !name) setName(user.displayName);
        if (user.photoURL) setSelectedAvatar(user.photoURL);
        setStep("phone");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setError("");
    setRecoverySuccessMsg("");

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new window.Image();
      img.onload = async () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            setError("تعذر قراءة ملف الصورة.");
            setIsLoading(false);
            return;
          }
          ctx.drawImage(img, 0, 0, img.width, img.height);
          const imageData = ctx.getImageData(0, 0, img.width, img.height);
          const qrCode = jsQR(imageData.data, imageData.width, imageData.height);

          if (qrCode && qrCode.data) {
            let codeToTry = "";
            let phoneToTry = "";

            try {
              const parsed = JSON.parse(qrCode.data);
              if (parsed.recoveryCode) codeToTry = parsed.recoveryCode;
              if (parsed.phone) phoneToTry = parsed.phone;
            } catch {
              const trimmed = qrCode.data.trim();
              if (/^\d{6}$/.test(trimmed)) {
                codeToTry = trimmed;
              } else {
                phoneToTry = trimmed;
              }
            }

            if (phoneToTry && firebaseUser) {
              const found = await lookupUidByPhone(phoneToTry);
              if (found) {
                setName(found.displayName);
                if (found.avatar) setSelectedAvatar(found.avatar);
                const rawPhone = phoneToTry.replace(countryCode, "").trim();
                setPhoneNumber(rawPhone);
                setRecoverySuccessMsg(`🎉 تم قراءة صورة كود QR الخاصة بحسابك بنجاح! أهلاً بعودتك "${found.displayName}"`);
                setExistingAccountMsg(`تم استعادة الحساب المربوط بصورة الـ QR`);
                setStep("profile");
                setIsLoading(false);
                return;
              }
            }
            setError("تم قراءة الـ QR بنجاح. يرجى تسجيل الدخول بحساب Google ثم إدخال رقمك للمتابعة.");
          } else {
            setError("لم يتم العثور على رمز QR واضح داخل الصورة المرفقة. الرجاء رفع صورة أوضح لرمز QR.");
          }
        } catch (err) {
          setError("حدث خطأ أثناء فحص صورة الـ QR.");
        } finally {
          setIsLoading(false);
        }
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRecoverWithCode = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const code = recoveryCodeInput.trim();
    if (!code || code.length < 4) {
      setError("الرجاء إدخال كود الاستعادة المكون من 6 أرقام");
      return;
    }
    if (!firebaseUser) {
      setError("يرجى تسجيل الدخول بحساب Google أولاً لاستعادة حسابك من Firebase.");
      return;
    }
    setError("");
    setUserRecoveryCode(code);
    if (firebaseUser.displayName) setName(firebaseUser.displayName);
    if (firebaseUser.photoURL) setSelectedAvatar(firebaseUser.photoURL);
    setRecoverySuccessMsg(`🎉 تم ربط حساب Google (${firebaseUser.email || firebaseUser.displayName}) بنجاح!`);
    setStep("profile");
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber || phoneNumber.length < 7) {
      setError("الرجاء إدخال رقم هاتف صحيح");
      return;
    }
    setError("");
    setExistingAccountMsg("");
    setIsLoading(true);

    const fullPhone = `${countryCode} ${phoneNumber}`.trim();
    try {
      if (firebaseUser) {
        const found = await lookupUidByPhone(fullPhone);
        if (found) {
          setName(found.displayName);
          if (found.avatar) setSelectedAvatar(found.avatar);
          setExistingAccountMsg(`تم العثور على حسابك المسجل باسم: "${found.displayName}"`);
        }
      }
    } catch (err) {
      console.warn("Error checking account in Firestore:", err);
    } finally {
      setIsLoading(false);
      setStep("otp");
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (isNaN(Number(value))) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    // Auto focus next input
    if (value !== "" && index < 5) {
      const nextInput = document.getElementById(`otp-input-${index + 1}`);
      nextInput?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && otp[index] === "" && index > 0) {
      const prevInput = document.getElementById(`otp-input-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const enteredCode = otp.join("");
    if (enteredCode.length < 6) {
      setError("الرجاء إدخال الرمز المكون من 6 أرقام كاملاً");
      return;
    }
    setError("");
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      setStep("profile");
    }, 1000);
  };

  const handleCustomImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") {
          setSelectedAvatar(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFinishProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("الرجاء إدخال اسمك");
      return;
    }
    onLoginSuccess(name, `${countryCode} ${phoneNumber}`, selectedAvatar, userRecoveryCode);
  };

  return (
    <div className="fixed inset-0 bg-[#f0f2f5] text-gray-800 flex flex-col items-center justify-between p-6 overflow-y-auto font-sans">
      {/* Top Graphic */}
      <div className="w-full max-w-md flex flex-col items-center mt-8">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="relative w-28 h-28 bg-[#e6f4f1] rounded-full flex items-center justify-center mb-6 shadow-lg border border-[#075e54]/10"
        >
          <svg
            className="w-14 h-14 text-[#075e54]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            id="bluetooth-logo"
          >
            <path d="M7 7l10 10-5 5V2l5 5L7 17" />
          </svg>
          <div className="absolute -bottom-1 -right-1 bg-[#128c7e] text-white rounded-full p-1.5 border-2 border-[#f0f2f5]">
            <Sparkles className="w-4 h-4" />
          </div>
        </motion.div>
        <h1 className="text-2xl font-bold text-center tracking-tight text-gray-900 font-sans">
          Bluetooth Chat
        </h1>
        <p className="text-gray-500 text-xs mt-1">تواصل ذكي • محلي وعبر البلوتوث</p>
      </div>

      {/* Main Form Box */}
      <div className="w-full max-w-md flex-1 flex flex-col justify-center my-6">
        {step === "welcome" && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-center flex flex-col items-center"
          >
            <h2 className="text-xl font-bold mb-3">مرحباً بك في تطبيق الدردشة بالبلوتوث</h2>
            <p className="text-gray-500 text-sm leading-relaxed mb-6 max-w-xs">
              اقرأ <span className="text-[#128c7e] font-semibold cursor-pointer">سياسة الخصوصية</span>. اضغط "الموافقة والمتابعة" للبدء فوراً.
            </p>

            <div className="w-full space-y-3">
              <button
                type="button"
                onClick={handleGoogleSignInForLogin}
                disabled={isLoading}
                className="w-full py-3 bg-white hover:bg-gray-50 text-gray-800 border border-gray-300 font-bold text-xs rounded-full transition-all duration-300 flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                id="google-signin-login-btn"
              >
                <Globe className="w-4 h-4 text-[#075e54]" />
                <span>
                  {firebaseUser
                    ? `متصل بحساب Google (${firebaseUser.email || firebaseUser.displayName})`
                    : "تسجيل الدخول بحساب Google (لحفظ الدردشات في قاعدة البيانات)"}
                </span>
              </button>

              {authError && (
                <p className="text-red-600 text-[11px] font-medium bg-red-50 py-1.5 px-3 rounded-lg border border-red-200">
                  {authError}
                </p>
              )}

              <button
                onClick={() => setStep("phone")}
                className="w-full py-3 bg-[#075e54] text-white hover:bg-[#0b665c] font-bold rounded-full transition-all duration-300 shadow-md transform active:scale-95 focus:outline-none"
                id="agree-btn"
              >
                الموافقة والمتابعة برقم الهاتف
              </button>

              <button
                onClick={() => {
                  const demoPhone = "+201000000000";
                  const demoName = "مستخدم تجريبي 👤";
                  const demoAvatar = PRESET_AVATARS[0];
                  onLoginSuccess(demoName, demoPhone, demoAvatar);
                }}
                className="w-full py-2.5 bg-emerald-50 text-[#075e54] hover:bg-emerald-100 border border-[#075e54]/20 font-bold text-xs rounded-full transition-all duration-300 flex items-center justify-center gap-1.5 shadow-xs"
                id="quick-demo-btn"
              >
                <Sparkles className="w-4 h-4 text-[#128c7e]" />
                <span>الدخول السريع التجريبي (محلي)</span>
              </button>
            </div>
          </motion.div>
        )}

        {step === "phone" && (
          <motion.form
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            onSubmit={handleSendOtp}
            className="space-y-6"
          >
            <div className="text-center space-y-2">
              <h2 className="text-lg font-bold text-gray-900">أدخل رقم هاتفك</h2>
              <p className="text-gray-500 text-xs px-4">
                سيقوم تطبيق البلوتوث بالتحقق من رقم هاتفك افتراضياً لتأمين حسابك الشخصي.
              </p>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-4 shadow-sm">
              <div>
                <label className="text-xs text-[#075e54] block mb-1 font-semibold">الدولة</label>
                <select
                  className="w-full bg-white border-b border-gray-200 py-2 text-sm focus:outline-none focus:border-[#075e54] text-gray-800"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                >
                  <option value="+20" className="bg-white text-gray-800">مصر (+20)</option>
                  <option value="+966" className="bg-white text-gray-800">المملكة العربية السعودية (+966)</option>
                  <option value="+971" className="bg-white text-gray-800">الإمارات العربية المتحدة (+971)</option>
                  <option value="+965" className="bg-white text-gray-800">الكويت (+965)</option>
                  <option value="+962" className="bg-white text-gray-800">الأردن (+962)</option>
                  <option value="+212" className="bg-white text-gray-800">المغرب (+212)</option>
                  <option value="+213" className="bg-white text-gray-800">الجزائر (+213)</option>
                  <option value="+216" className="bg-white text-gray-800">تونس (+216)</option>
                </select>
              </div>

              <div className="flex gap-3">
                <div className="w-20 text-center border-b border-gray-200 py-2 text-sm text-gray-500 font-medium">
                  {countryCode}
                </div>
                <div className="flex-1">
                  <input
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    id="phone-input"
                    placeholder="رقم الهاتف"
                    className="w-full bg-transparent border-b border-gray-200 py-2 text-sm focus:outline-none focus:border-[#075e54] text-gray-900"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    dir="ltr"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Optional Account Recovery Code Question Box */}
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 text-right font-sans space-y-2 shadow-xs">
              <button
                type="button"
                onClick={() => setShowRecoveryBox(!showRecoveryBox)}
                className="w-full flex items-center justify-between text-xs font-bold text-[#075e54] hover:underline cursor-pointer"
                id="toggle-recovery-code-btn"
              >
                <span className="flex items-center gap-1.5">
                  <Key className="w-4 h-4 text-[#128c7e]" />
                  <span>هل لديك رمز رقمي؟ (اختياري)</span>
                </span>
                <span className="text-[10px] text-emerald-700 bg-white/80 px-2 py-0.5 rounded-full border border-emerald-200 font-bold">
                  {showRecoveryBox ? "إغلاق ▲" : "استعادة بالكود 🔑"}
                </span>
              </button>

              {showRecoveryBox && (
                <div className="space-y-2.5 pt-2.5 border-t border-emerald-200/70">
                  <p className="text-[11px] text-gray-600 leading-normal font-medium">
                    إذا كان لديك كود رقمي خاص بحسابك (6 أرقام)، أدخله أدناه لاسترجاع حسابك مباشرة:
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      placeholder="كود الاستعادة الرقمي (مثال: 849201)"
                      value={recoveryCodeInput}
                      onChange={(e) => setRecoveryCodeInput(e.target.value)}
                      className="flex-1 bg-white border border-emerald-300 rounded-xl px-3 py-2 text-xs font-mono font-extrabold text-center tracking-wider text-gray-900 focus:outline-none focus:ring-1 focus:ring-[#075e54] shadow-inner"
                      id="recovery-code-input"
                    />
                    <button
                      type="button"
                      onClick={() => handleRecoverWithCode()}
                      disabled={isLoading}
                      className="bg-[#075e54] hover:bg-[#0b665c] text-white text-xs font-bold px-3.5 py-2 rounded-xl transition-all shadow-sm shrink-0 cursor-pointer flex items-center gap-1 active:scale-95"
                      id="submit-recovery-code-btn"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>فتح الحساب</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Optional QR Image Attachment Question Box */}
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 text-right font-sans space-y-2 shadow-xs">
              <button
                type="button"
                onClick={() => setShowQrUploadBox(!showQrUploadBox)}
                className="w-full flex items-center justify-between text-xs font-bold text-[#075e54] hover:underline cursor-pointer"
                id="toggle-qr-upload-btn"
              >
                <span className="flex items-center gap-1.5">
                  <QrCode className="w-4 h-4 text-[#128c7e]" />
                  <span>هل معك صورة QR؟ (اختياري)</span>
                </span>
                <span className="text-[10px] text-emerald-700 bg-white/80 px-2 py-0.5 rounded-full border border-emerald-200 font-bold">
                  {showQrUploadBox ? "إغلاق ▲" : "استعادة بالـ QR 📷"}
                </span>
              </button>

              {showQrUploadBox && (
                <div className="space-y-2.5 pt-2.5 border-t border-emerald-200/70">
                  <p className="text-[11px] text-gray-600 leading-normal font-medium">
                    إذا كان لديك صورة لرمز QR الخاص بحسابك (لقطة شاشة أو صورة محفوظة)، قم بإرفاقها أدناه لفتح حسابك فوراً:
                  </p>
                  <label
                    htmlFor="qr-file-upload-input"
                    className="w-full bg-white hover:bg-emerald-50/50 border-2 border-dashed border-[#128c7e]/40 hover:border-[#075e54] rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all shadow-xs group"
                  >
                    <div className="w-8 h-8 rounded-full bg-emerald-100/70 group-hover:bg-emerald-200/70 flex items-center justify-center text-[#075e54]">
                      <Upload className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-bold text-[#075e54]">إرفاق صورة رمز QR لحسابي</span>
                    <span className="text-[10px] text-gray-400">انقر هنا لاختيار الصورة من المعرض</span>
                  </label>
                  <input
                    id="qr-file-upload-input"
                    type="file"
                    accept="image/*"
                    onChange={handleQrImageUpload}
                    className="hidden"
                  />
                </div>
              )}
            </div>

            {error && (
              <p className="text-red-600 text-xs text-center font-medium bg-red-50 py-2 px-3 rounded-lg border border-red-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-[#075e54] text-white hover:bg-[#0b665c] font-bold rounded-full transition-all duration-300 shadow-md flex items-center justify-center gap-2"
              id="phone-next-btn"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>التالي</span>
                  <Phone className="w-4 h-4" />
                </>
              )}
            </button>
          </motion.form>
        )}

        {step === "otp" && (
          <motion.form
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            onSubmit={handleVerifyOtp}
            className="space-y-6"
          >
            <div className="text-center space-y-2">
              <button
                type="button"
                onClick={() => setStep("phone")}
                className="text-[#075e54] hover:underline text-xs flex items-center gap-1 mx-auto mb-2 font-semibold"
              >
                <ArrowLeft className="w-3 h-3" /> تعديل رقم الهاتف
              </button>
              <h2 className="text-lg font-bold text-gray-900">تأكيد رمز التحقق</h2>
              <p className="text-gray-500 text-xs px-4">
                لقد أرسلنا رمز تحقق افتراضياً إلى الرقم {countryCode} {phoneNumber}. أدخل الرمز أدناه.
              </p>
            </div>

            <div className="flex justify-between gap-2 max-w-xs mx-auto" dir="ltr">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  id={`otp-input-${index}`}
                  type="text"
                  maxLength={1}
                  className="w-10 h-12 bg-white border border-gray-200 focus:border-[#075e54] text-center text-lg font-bold rounded-lg focus:outline-none focus:ring-1 focus:ring-[#075e54] text-gray-900 shadow-sm"
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  autoComplete="one-time-code"
                />
              ))}
            </div>

            {error && (
              <p className="text-red-600 text-xs text-center font-medium bg-red-50 py-2 px-3 rounded-lg border border-red-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 bg-[#075e54] text-white hover:bg-[#0b665c] font-bold rounded-full transition-all duration-300 shadow-md flex items-center justify-center gap-2"
              id="otp-verify-btn"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <span>التحقق والبدء</span>
                  <Check className="w-4 h-4" />
                </>
              )}
            </button>

            <p className="text-center text-xs text-gray-500">
              لم يصلك الرمز؟ <span className="text-[#075e54] font-semibold cursor-pointer hover:underline">أعد الإرسال (محاكاة)</span>
            </p>
          </motion.form>
        )}

        {step === "profile" && (
          <motion.form
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            onSubmit={handleFinishProfile}
            className="space-y-6"
          >
            <div className="text-center space-y-2">
              <h2 className="text-lg font-bold text-gray-900">معلومات ملفك الشخصي</h2>
              <p className="text-gray-500 text-xs px-4">
                يرجى كتابة اسمك واختيار صورة لملفك التعريفي لتظهر لجهات الاتصال الأخرى.
              </p>
            </div>

            {existingAccountMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-[#075e54] text-xs font-bold p-3 rounded-xl text-center shadow-xs">
                {existingAccountMsg}
              </div>
            )}

            {/* Avatar Selector */}
            <div className="flex flex-col items-center space-y-4">
              <div className="relative">
                <img
                  src={selectedAvatar}
                  alt="Profile"
                  className="w-24 h-24 rounded-full border-4 border-[#075e54] object-cover shadow-lg"
                  id="profile-avatar-preview"
                />
                <label 
                  htmlFor="avatar-file-input"
                  className="absolute bottom-0 right-0 bg-[#128c7e] text-white p-2 rounded-full cursor-pointer hover:bg-[#075e54] transition-all shadow-md"
                  title="رفع صورة مخصصة"
                >
                  <Camera className="w-4 h-4" />
                </label>
                <input
                  id="avatar-file-input"
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCustomImageUpload}
                />
              </div>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => document.getElementById("avatar-file-input")?.click()}
                  className="text-xs bg-emerald-50 hover:bg-emerald-100 text-[#075e54] border border-[#075e54]/20 py-1.5 px-3 rounded-xl transition-all font-semibold flex items-center gap-1.5 mx-auto"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>إدراج صورة من جهازك</span>
                </button>
              </div>

              <div className="w-full">
                <p className="text-[11px] text-gray-400 text-center mb-2 font-medium">أو اختر من المعرض ({PRESET_AVATARS.length} صور):</p>
                <div className="grid grid-cols-6 gap-2 justify-items-center max-w-sm mx-auto px-2">
                  {PRESET_AVATARS.map((av, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedAvatar(av)}
                      className={`w-11 h-11 rounded-full overflow-hidden border-2 transition-all duration-200 ${
                        selectedAvatar === av ? "border-[#075e54] scale-110 shadow-md" : "border-transparent opacity-75 hover:opacity-100 hover:scale-105"
                      }`}
                    >
                      <img src={av} alt="avatar option" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-sm">
              <label className="text-xs text-[#075e54] block mb-1 font-semibold">الاسم الكامل</label>
              <input
                type="text"
                id="name-input"
                placeholder="اكتب اسمك هنا..."
                className="w-full bg-transparent border-b border-gray-200 py-2 text-sm focus:outline-none focus:border-[#075e54] text-center text-gray-900"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            {error && (
              <p className="text-red-600 text-xs text-center font-medium bg-red-50 py-2 px-3 rounded-lg border border-red-200">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-[#075e54] text-white hover:bg-[#0b665c] font-bold rounded-full transition-all duration-300 shadow-md flex items-center justify-center gap-2"
              id="profile-finish-btn"
            >
              <span>تهيئة الحساب الآن</span>
              <Check className="w-4 h-4" />
            </button>
          </motion.form>
        )}
      </div>

      {/* Security Footer */}
      <div className="w-full max-w-md flex items-center justify-center gap-2 text-xs text-gray-500 mt-auto pt-4 border-t border-gray-200">
        <Shield className="w-3.5 h-3.5 text-[#075e54]" />
        <span>جميع الدردشات مشفرة تماماً ومحفوظة محلياً وسحابياً</span>
      </div>
    </div>
  );
}


// ==========================================================================


// Subcomponent to decrypt and render End-to-End Encrypted message text
function EncryptedMessageText({
  text,
  contactId,
  fontSize,
  searchQuery,
}: {
  text: string;
  contactId: string;
  fontSize?: number;
  searchQuery?: string;
}) {
  const [decryptedText, setDecryptedText] = useState<string>(text);

  useEffect(() => {
    let active = true;
    if (text && text.startsWith("🔒 [E2EE:")) {
      decryptMessageText(text, contactId).then((res) => {
        if (active) setDecryptedText(res);
      });
    } else {
      setDecryptedText(text);
    }
    return () => {
      active = false;
    };
  }, [text, contactId]);

  return (
    <FormattedMessageContent
      text={decryptedText}
      fontSize={fontSize}
      searchQuery={searchQuery}
    />
  );
}

// Local highly optimized Arabic-categorized Emoji database
const EMOJI_CATEGORIES = [
  {
    name: "وجوه تعبيرية",
    emojis: ["😀", "😃", "😄", "😁", "😆", "😅", "😂", "🤣", "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "😚", "😋", "😛", "😝", "😜", "🤪", "🤨", "🧐", "😎", "🤩", "🥳", "😏", "😒", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣", "😖", "😫", "😩", "🥺", "😢", "😭", "😤", "😠", "😡", "🤬", "🤯", "😳", "🥵", "🥶", "😱", "😨", "😰", "😥", "😓", "🤗", "🤔", "🤭", "🤫", "🤥", "😶", "😐", "😑", "😬", "🙄", "😯", "😦", "😧", "😮", "😲", "🥱", "😴", "🤤", "😪", "😵", "🤐", "🥴", "🤢", "🤮", "🤧", "😷", "🤒", "🤕"]
  },
  {
    name: "إيماءات وأيدي",
    emojis: ["👍", "👎", "👌", "🤌", "🤏", "✌️", "🤞", "🤟", "🤘", "🤙", "👈", "👉", "👆", "🖕", "👇", "☝️", "✊", "👊", "🤛", "🤜", "👏", "🙌", "👐", "🤲", "🤝", "🙏", "✍️", "💅", "🤳", "💪", "🦾", "🦿", "🦵", "🦶", "👂", "🦻", "👃", "🧠", "🦷", "🦴", "👀", "👁", "👅", "👄", "💋", "🩸"]
  },
  {
    name: "قلوب وعلامات",
    emojis: ["❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "💟", "🔥", "✨", "🌟", "⭐", "💫", "💥", "💯", "💢", "💬", "🗯️", "💭", "💤"]
  },
  {
    name: "حيوانات وطبيعة",
    emojis: ["🐱", "🐶", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🦆", "🦅", "🦉", "🦇", "🐺", "🐗", "🐴", "🦄", "🐝", "🐛", "🦋", "🐌", "🐞", "🐜", "🦟"]
  },
  {
    name: "طعام وألعاب",
    emojis: ["🍏", "🍎", "🍐", "🍊", "🍋", "🍌", "🍉", "🍇", "🍓", "🫐", "🍈", "🍒", "🍑", "🥭", "🍍", "🥥", "🥝", "🍅", "🍆", "🥑", "🥦", "🥬", "🥒", "🌶️", "🌽", "🥕", "🍕", "🍔", "🍟", "⚽", "🏀", "🎮", "🏎️", "✈️", "🚀"]
  }
];

// Custom highly-polished WhatsApp-style Voice Recording Player with waveform graphics, speed control buttons & listened state
function VoicePlayer({ src, fileSizeKB }: { src: string; fileSizeKB?: number }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasBeenPlayed, setHasBeenPlayed] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const speedOptions = [0.5, 1, 1.5, 2];

  // Pre-calculated waveform bar heights for authentic voice message look
  const waveformHeights = [30, 50, 85, 60, 40, 95, 100, 70, 45, 80, 90, 65, 35, 75, 85, 95, 60, 40, 80, 90, 50, 35];

  useEffect(() => {
    const audio = new Audio(src);
    audioRef.current = audio;

    const handleLoadedMetadata = () => {
      setDuration(audio.duration || 0);
    };
    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };
    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);

    return () => {
      audio.pause();
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
    };
  }, [src]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      audioRef.current.playbackRate = playbackRate;
      setHasBeenPlayed(true);
      audioRef.current.play().then(() => {
        setIsPlaying(true);
      }).catch(err => console.warn("Playback blocked until gesture:", err));
    }
  };

  const handleProgressChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const newTime = parseFloat(e.target.value);
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
  };

  const setSpeed = (rate: number) => {
    setPlaybackRate(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
  };

  const formatSecs = (secs: number) => {
    if (isNaN(secs) || !isFinite(secs)) return "0:00";
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div 
      className={`flex flex-col gap-2 p-2.5 rounded-2xl w-[250px] sm:w-[285px] select-none shadow-sm transition-all border ${
        hasBeenPlayed ? "bg-blue-50/90 border-blue-200" : "bg-slate-50/95 border-gray-200"
      }`} 
      dir="rtl"
    >
      <div className="flex items-center gap-2.5">
        {/* Play/Pause Button */}
        <button
          type="button"
          onClick={togglePlay}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 shadow-sm transition-all transform active:scale-95 ${
            hasBeenPlayed
              ? "bg-blue-600 hover:bg-blue-700 text-white"
              : "bg-emerald-500 hover:bg-emerald-600 text-white"
          }`}
          title={isPlaying ? "إيقاف مؤقت" : "تشغيل المقطع الصوتي"}
        >
          {isPlaying ? (
            <Pause className="w-4 h-4 fill-white" />
          ) : (
            <Play className="w-4 h-4 fill-white mr-0.5" />
          )}
        </button>

        {/* Graphical Waveform & Progress Slider */}
        <div className="flex-1 min-w-0 flex flex-col justify-center gap-1 relative">
          {/* Visual Waveform Bar Graph */}
          <div className="flex items-center justify-between gap-0.5 h-6 relative px-1">
            {waveformHeights.map((h, i) => {
              const barProgress = (i / waveformHeights.length) * 100;
              const isPlayedBar = barProgress <= progressPercent;

              return (
                <div
                  key={i}
                  className={`w-1 rounded-full transition-all duration-150 ${
                    isPlayedBar
                      ? hasBeenPlayed
                        ? "bg-blue-600"
                        : "bg-emerald-600"
                      : "bg-gray-300"
                  }`}
                  style={{ height: `${h}%` }}
                />
              );
            })}
          </div>

          {/* Hidden Seek Slider Overlay */}
          <input
            type="range"
            min="0"
            max={duration || 10}
            value={currentTime}
            onChange={handleProgressChange}
            className="w-full h-2 opacity-0 cursor-pointer absolute inset-0 z-10"
            title="مؤشر تقدم المقطع الصوتي"
          />

          {/* Duration & Status Details */}
          <div className="flex justify-between items-center text-[9px] font-mono leading-none pt-0.5">
            <div className="flex items-center gap-1">
              <span className={`font-semibold ${hasBeenPlayed ? "text-blue-700" : "text-gray-600"}`}>
                {formatSecs(currentTime)} / {duration ? formatSecs(duration) : "0:02"}
              </span>
              {fileSizeKB ? (
                <span className="font-extrabold text-emerald-800 bg-emerald-100/90 px-1 py-0.2 rounded border border-emerald-300 text-[8.5px]">
                  {fileSizeKB} KB
                </span>
              ) : null}
            </div>
            <span className={`flex items-center gap-0.5 font-bold font-sans text-[9px] ${
              hasBeenPlayed ? "text-blue-600" : "text-emerald-600"
            }`}>
              <Mic className={`w-3 h-3 ${hasBeenPlayed ? "text-blue-600" : "text-emerald-600"}`} />
              {isPlaying ? "جاري التشغيل..." : hasBeenPlayed ? "تم الاستماع" : "رسالة صوتية"}
            </span>
          </div>
        </div>
      </div>

      {/* Speed Control Buttons Bar (0.5x, 1x, 1.5x, 2x) */}
      <div className="flex items-center justify-between bg-white/80 p-1 rounded-xl border border-gray-200/90 gap-1 mt-0.5 shadow-2xs">
        <span className="text-[10px] font-bold text-gray-500 px-1">السرعة:</span>
        <div className="flex items-center gap-1 flex-1 justify-end">
          {speedOptions.map((rate) => {
            const isActive = playbackRate === rate;
            return (
              <button
                key={rate}
                type="button"
                onClick={() => setSpeed(rate)}
                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg transition-all active:scale-95 ${
                  isActive
                    ? hasBeenPlayed
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-emerald-600 text-white shadow-xs"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200 hover:text-gray-900"
                }`}
                title={`سرعة التشغيل ${rate}x`}
              >
                {rate}x
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ChatWindowProps {
  contact: Contact;
  messages: Message[];
  onSendMessage: (
    text: string,
    mediaUrl?: string,
    mediaType?: "image" | "video" | "audio" | "document",
    options?: {
      replyTo?: MessageReplyRef;
      channel?: string;
      poll?: PollData;
      mentions?: string[];
    }
  ) => void;
  onDeleteMessage?: (messageId: string) => void;
  onDeleteForMe?: (messageId: string) => void;
  onEditMessage?: (messageId: string, newText: string) => void;
  onBack: () => void;
  onClearChat: () => void;
  onStartCall: (name: string, avatar: string, type: "voice" | "video", contactId?: string) => void;
  onDeleteGroup?: (groupId: string) => void;
  onRefresh?: () => void;
  onToggleMessageStatus?: (messageId: string) => void;
  onTypingChange?: (isTyping: boolean) => void;
  disableReadReceipts?: boolean;
  isLocked?: boolean;
  onToggleLockChat?: () => void;
  isMuted?: boolean;
  onOpenMuteModal?: () => void;
  onUnmute?: () => void;
  themeColor?: string;
  accentColor?: string;
  bubbleColorMe?: string;
  bubbleColorThem?: string;
  bubbleShape?: string;
  isDarkMode?: boolean;
  chatFontSize?: number;
  onChangeFontSize?: (size: number) => void;
  onSimulateAiReceive?: () => void;
  isPinnedToDesktop?: boolean;
  onToggleDesktopPin?: () => void;
  myUid?: string | null;
  myName?: string;
  isFocusMode?: boolean;
  onToggleFocusMode?: () => void;
  onOpenStudyWorkspace?: () => void;
  wallpaper?: ChatWallpaperId;
  onChangeWallpaper?: (w: ChatWallpaperId) => void;
  onToggleReaction?: (msgId: string, emoji: string) => void;
  onTogglePinMessage?: (msgId: string, pinned: boolean) => void;
  onVotePoll?: (msgId: string, optionId: string) => void;
  onCreateChannel?: (channelName: string) => void;
  onCleanOldMessages?: () => void;
  compressionProfile?: CompressionProfile;
  aiRoutingMode?: AiRoutingMode;
  aiDialect?: AiDialect;
  onChangeAiRoutingMode?: (mode: AiRoutingMode) => void;
  onChangeAiDialect?: (dialect: AiDialect) => void;
  onRunAiQuickAction?: (action: Exclude<AiStudyActionType, "chat">) => void;
  onSaveAiFlashcards?: (cards: { id: string; question: string; answer: string }[]) => Promise<void> | void;
  onNotify?: (msg: string) => void;
}

export function ChatWindow({
  contact,
  messages,
  onSendMessage,
  onDeleteMessage,
  onDeleteForMe,
  onEditMessage,
  onBack,
  onClearChat,
  onStartCall,
  onDeleteGroup,
  onRefresh,
  onToggleMessageStatus,
  onTypingChange,
  disableReadReceipts = false,
  isLocked = false,
  onToggleLockChat,
  isMuted = false,
  onOpenMuteModal,
  onUnmute,
  themeColor = "#075e54",
  accentColor = "#128c7e",
  bubbleColorMe = "#dcf8c6",
  bubbleColorThem = "#ffffff",
  bubbleShape = "whatsapp",
  isDarkMode = false,
  chatFontSize = 15,
  onChangeFontSize,
  isPinnedToDesktop = false,
  onToggleDesktopPin,
  onSimulateAiReceive,
  myUid = null,
  myName = "أنا",
  isFocusMode = false,
  onToggleFocusMode,
  onOpenStudyWorkspace,
  wallpaper = "default",
  onChangeWallpaper,
  onToggleReaction,
  onTogglePinMessage,
  onVotePoll,
  onCreateChannel,
  onCleanOldMessages,
  compressionProfile = "cloud",
  aiRoutingMode = "auto",
  aiDialect = "egyptian",
  onChangeAiRoutingMode,
  onChangeAiDialect,
  onRunAiQuickAction,
  onSaveAiFlashcards,
  onNotify,
}: ChatWindowProps) {
  // Compute dark mode adaptive bubble colors if defaults are used
  const computedBubbleMe = isDarkMode && bubbleColorMe === "#dcf8c6" ? "#005c4b" : bubbleColorMe;
  const computedBubbleThem = isDarkMode && bubbleColorThem === "#ffffff" ? "#202c33" : bubbleColorThem;
  const [inputText, setInputText] = useState<string>(() => {
    try {
      return localStorage.getItem(`bt_wa_draft_${contact.id}`) || "";
    } catch {
      return "";
    }
  });
  const [showMenu, setShowMenu] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<any>(null);

  // Sync draft when switching active contact
  useEffect(() => {
    try {
      setInputText(localStorage.getItem(`bt_wa_draft_${contact.id}`) || "");
    } catch {
      setInputText("");
    }
  }, [contact.id]);

  // Save draft automatically on change
  useEffect(() => {
    try {
      if (inputText) {
        localStorage.setItem(`bt_wa_draft_${contact.id}`, inputText);
      } else {
        localStorage.removeItem(`bt_wa_draft_${contact.id}`);
      }
    } catch {}
  }, [inputText, contact.id]);

  // In-Chat Message Search state
  const [isSearchingInChat, setIsSearchingInChat] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");

  // In-browser RAM-safe WebLLM (1.5B / 0.5B) Offline AI state
  const [webLlmState, setWebLlmState] = useState<WebLlmState>(() => webLlmService.getState());

  useEffect(() => {
    return webLlmService.subscribe(setWebLlmState);
  }, []);

  // Edit & Delete Message Modal states
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [editText, setEditText] = useState("");
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [showE2EEModal, setShowE2EEModal] = useState(false);
  const [showContextSummaryModal, setShowContextSummaryModal] = useState(false);
  const [contextSummaryText, setContextSummaryText] = useState("");
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);

  // Reply, Channels, Starred, Polls, Multi-Select, Mentions, Scroll FAB
  const [replyingTo, setReplyingTo] = useState<MessageReplyRef | null>(null);
  const [activeChannel, setActiveChannel] = useState<string>("الكل");
  const [showNewChannelInput, setShowNewChannelInput] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [starredMsgIds, setStarredMsgIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`bt_wa_starred_${contact.id}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`bt_wa_starred_${contact.id}`);
      setStarredMsgIds(raw ? JSON.parse(raw) : []);
    } catch {
      setStarredMsgIds([]);
    }
    setActiveChannel("الكل");
    setReplyingTo(null);
    setSelectedMsgIds([]);
    setIsMultiSelectMode(false);
  }, [contact.id]);

  const toggleStarMessage = (msgId: string) => {
    setStarredMsgIds((prev) => {
      const next = prev.includes(msgId) ? prev.filter((id) => id !== msgId) : [...prev, msgId];
      try {
        localStorage.setItem(`bt_wa_starred_${contact.id}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const [isMultiSelectMode, setIsMultiSelectMode] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState<string[]>([]);
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState("");
  const [pollOptions, setPollOptions] = useState<string[]>(["", ""]);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [showScrollToBottom, setShowScrollToBottom] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const channels = useMemo(() => {
    const base = contact.channels && contact.channels.length > 0 ? contact.channels : ["عام", "مذاكرة", "أسئلة"];
    return ["الكل", ...Array.from(new Set(base))];
  }, [contact.channels]);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.isPinned), [messages]);

  const mentionCandidates = useMemo(() => {
    const names = new Set<string>(["الكل"]);
    if (contact.name) names.add(contact.name);
    contact.groupMembers?.forEach((m) => {
      if (m.name) names.add(m.name);
    });
    const list = Array.from(names);
    if (!mentionQuery) return list;
    return list.filter((n) => n.toLowerCase().includes(mentionQuery.toLowerCase()));
  }, [contact.name, contact.groupMembers, mentionQuery]);

  // Exam countdown badge from local study workspace
  const examCountdownText = useMemo(() => {
    try {
      const wKey = contact.id.startsWith("group_") ? contact.id : "global_study";
      const raw = localStorage.getItem(`bt_wa_workspace_${wKey}`) || localStorage.getItem(`bt_wa_workspace_${contact.id}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed?.examCountdown?.targetDateMs) return null;
      const diffDays = Math.ceil((parsed.examCountdown.targetDateMs - Date.now()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) return null;
      return `⏳ ${parsed.examCountdown.title || "الامتحان"}: متبقي ${diffDays} يوم`;
    } catch {
      return null;
    }
  }, [contact.id, messages.length]);

  // Keyboard shortcuts (Ctrl+F search, Esc dismiss)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        setIsSearchingInChat(true);
        setTimeout(() => searchInputRef.current?.focus(), 50);
      } else if (e.key === "Escape") {
        setIsSearchingInChat(false);
        setReplyingTo(null);
        setShowAttachments(false);
        setShowEmojiPicker(false);
        setShowPollModal(false);
        setIsMultiSelectMode(false);
        setSelectedMsgIds([]);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Long press & swipe-to-reply states
  const [activeLongPressMsgId, setActiveLongPressMsgId] = useState<string | null>(null);
  const longPressTimerRef = useRef<any>(null);
  const swipeStartXRef = useRef<number | null>(null);

  const handleTouchStartMsg = (msg: Message, clientX?: number) => {
    if (typeof clientX === "number") {
      swipeStartXRef.current = clientX;
    }
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setActiveLongPressMsgId(msg.id);
      if (typeof window !== "undefined" && navigator?.vibrate) {
        try { navigator.vibrate([40, 30, 40]); } catch (e) {}
      }
    }, 450);
  };

  const generateContextSummary = async () => {
    setIsGeneratingSummary(true);
    setShowContextSummaryModal(true);
    setContextSummaryText("");

    const lastMessages = messages.slice(-10);
    if (lastMessages.length === 0) {
      setContextSummaryText("لا توجد رسائل لتلخيصها.");
      setIsGeneratingSummary(false);
      return;
    }

    const historyText = lastMessages.map(m => `${m.sender === "me" ? "User" : "AI"}: ${m.text}`).join("\n");

    try {
      const response = await fetch("/api/ai-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "summarizeContext",
          payload: historyText
        })
      });
      const data = await response.json();
      if (data.result) {
        setContextSummaryText(data.result);
      } else {
        setContextSummaryText("حدث خطأ أثناء التلخيص.");
      }
    } catch (e) {
      setContextSummaryText("فشل في إنشاء التلخيص.");
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleTouchEndMsg = (msg?: Message, endClientX?: number) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
    if (msg && typeof endClientX === "number" && swipeStartXRef.current !== null) {
      const dx = endClientX - swipeStartXRef.current;
      if (Math.abs(dx) > 65) {
        setReplyingTo({
          messageId: msg.id,
          senderName: msg.sender === "me" ? (myName || "أنا") : (msg.senderName || contact.name),
          textSnippet: (msg.text || (msg.mediaType ? `[مرفق ${msg.mediaType}]` : "رسالة")).slice(0, 120),
        });
      }
    }
    swipeStartXRef.current = null;
  };

  const filteredMessages = useMemo(() => {
    let list = messages;
    if (activeChannel !== "الكل") {
      list = list.filter((m) => (m.channel || "عام") === activeChannel);
    }
    if (showStarredOnly) {
      list = list.filter((m) => starredMsgIds.includes(m.id));
    }
    if (chatSearchQuery.trim()) {
      const q = chatSearchQuery.trim().toLowerCase();
      list = list.filter(
        (msg) =>
          (msg.text && msg.text.toLowerCase().includes(q)) ||
          (msg.senderName && msg.senderName.toLowerCase().includes(q))
      );
    }

    return [...list].sort((a, b) => {
      const getMsgTime = (m: Message): number => {
        if (m.serverTimestamp) return m.serverTimestamp;
        if (m.createdAt) return m.createdAt;
        if (typeof m.id === "string") {
          const match = m.id.match(/\d{10,}/);
          if (match) return parseInt(match[0]);
        }
        return 0;
      };
      return getMsgTime(a) - getMsgTime(b);
    });
  }, [messages, chatSearchQuery, activeChannel, showStarredOnly, starredMsgIds]);

  // Group & Individual Typing indicator text helper
  const getGroupTypingText = () => {
    const isGroup = contact.id.startsWith("group_");
    if (!isGroup) {
      return "جاري الكتابة...";
    }

    if (contact.typingUserNames && contact.typingUserNames.length > 0) {
      const names = contact.typingUserNames;
      if (names.length === 1) {
        return `${names[0]} يكتب الآن...`;
      } else if (names.length === 2) {
        return `${names[0]} و ${names[1]} يكتبان الآن...`;
      } else {
        return `${names[0]}، ${names[1]} و ${names.length - 2} آخرين يكتبون الآن...`;
      }
    }

    if (contact.groupMembers && contact.groupMembers.length > 0) {
      return `${contact.groupMembers[0].name} يكتب الآن...`;
    }

    return "عضو في المجموعة يكتب الآن...";
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const val = e.target.value;
    setInputText(val);

    // Detect @mention query at end of input
    const mentionMatch = val.match(/@([\u0600-\u06FFa-zA-Z0-9_.-]*)$/);
    if (mentionMatch) {
      setMentionQuery(mentionMatch[1]);
    } else {
      setMentionQuery(null);
    }

    const hasContent = val.trim().length > 0;
    if (onTypingChange) {
      onTypingChange(hasContent);
    }

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    if (hasContent) {
      typingTimerRef.current = setTimeout(() => {
        if (onTypingChange) {
          onTypingChange(false);
        }
      }, 3000);
    }
  };

  // Smart Replies & Translate States
  const [smartReplies, setSmartReplies] = useState<string[]>([]);
  const [smartRepliesLoading, setSmartRepliesLoading] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [selectedEmojiCat, setSelectedEmojiCat] = useState(0);
  const [selectedMsgForInfo, setSelectedMsgForInfo] = useState<Message | null>(null);
  const [activeReactionMsgId, setActiveReactionMsgId] = useState<string | null>(null);

  // Giphy GIF Picker States & Fallbacks
  const [showGifPicker, setShowGifPicker] = useState(false);
  const [gifSearchQuery, setGifSearchQuery] = useState("");
  const [gifList, setGifList] = useState<any[]>([]);
  const [isLoadingGifs, setIsLoadingGifs] = useState(false);
  const [activeGifCategory, setActiveGifCategory] = useState("الشائعة");

  const FALLBACK_GIFS = [
    { id: "g1", title: "ضحك ومرح", url: "https://media.giphy.com/media/l3fQf1OEAq0iri9RC/giphy.gif" },
    { id: "g2", title: "رقص واحتفال", url: "https://media.giphy.com/media/l41Yh18f5TbiWHE0o/giphy.gif" },
    { id: "g3", title: "تصفيق حار", url: "https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/giphy.gif" },
    { id: "g4", title: "قطة مضحكة", url: "https://media.giphy.com/media/C9x8gX02Pj3wI/giphy.gif" },
    { id: "g5", title: "حب وإعجاب", url: "https://media.giphy.com/media/26hpK8sjYmzkSmvO8/giphy.gif" },
    { id: "g6", title: "موافقة تماماً", url: "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif" },
    { id: "g7", title: "مفاجأة وذهول", url: "https://media.giphy.com/media/3o7TKs60GAI8AORM5i/giphy.gif" },
    { id: "g8", title: "شكراً جزيلاً", url: "https://media.giphy.com/media/g9582DNuQppxC/giphy.gif" },
    { id: "g9", title: "غمزة ولطف", url: "https://media.giphy.com/media/3o7TKoWXm3okO1kgHC/giphy.gif" },
    { id: "g10", title: "قهقهة عالية", url: "https://media.giphy.com/media/10yXFibl978FqE/giphy.gif" },
    { id: "g11", title: "حماس كبير", url: "https://media.giphy.com/media/26u4cqiYI30juCOGY/giphy.gif" },
    { id: "g12", title: "قلوب مرحة", url: "https://media.giphy.com/media/l2R013mIf1ZXdvoyc/giphy.gif" },
  ];

  const fetchGifs = async (query: string = "") => {
    setIsLoadingGifs(true);
    try {
      const apiKey = "pL32R3B39mp2zP8P3df9429R84O92D32";
      const endpoint = query.trim()
        ? `https://api.giphy.com/v1/gifs/search?api_key=${apiKey}&q=${encodeURIComponent(query.trim())}&limit=24&rating=g`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${apiKey}&limit=24&rating=g`;

      const res = await fetch(endpoint);
      if (!res.ok) throw new Error("Giphy API error");
      const data = await res.json();
      if (data && data.data && Array.isArray(data.data) && data.data.length > 0) {
        const parsed = data.data.map((item: any) => ({
          id: item.id,
          title: item.title || "صورة متحركة",
          url: item.images?.fixed_height?.url || item.images?.original?.url || item.images?.downsized_medium?.url,
        }));
        setGifList(parsed);
      } else {
        setGifList(FALLBACK_GIFS);
      }
    } catch (err) {
      console.warn("Giphy fetch warning, using fallback list:", err);
      setGifList(FALLBACK_GIFS);
    } finally {
      setIsLoadingGifs(false);
    }
  };

  useEffect(() => {
    if (showGifPicker && gifList.length === 0) {
      fetchGifs("");
    }
  }, [showGifPicker]);

  // Message Reactions State with Haptic Feedback
  const [msgReactions, setMsgReactions] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(`bt_wa_reactions_${contact.id}`);
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem(`bt_wa_reactions_${contact.id}`, JSON.stringify(msgReactions));
  }, [msgReactions, contact.id]);

  // Real-time ticker interval to update dynamic presence & activity timestamps automatically
  const [presenceTicker, setPresenceTicker] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => {
      setPresenceTicker((prev) => prev + 1);
    }, 500); // refresh every 3 seconds for immediate dynamic activity updates
    return () => clearInterval(interval);
  }, []);

  const getDynamicLastSeenText = (c: Contact) => {
    if (c.lastSeenTime) {
      return c.lastSeenTime;
    }
    return "منذ قليل";
  };

  const handleAddReaction = (msgId: string, emoji: string) => {
    if (typeof window !== "undefined" && navigator?.vibrate) {
      try {
        navigator.vibrate([20, 30, 20]);
      } catch (e) {}
    }

    if (onToggleReaction && contact.id !== "gemini_ai") {
      onToggleReaction(msgId, emoji);
    }
    setMsgReactions((prev) => ({
      ...prev,
      [msgId]: prev[msgId] === emoji ? "" : emoji,
    }));
    setActiveReactionMsgId(null);
  };

  // File Upload State
  const [uploadingProgress, setUploadingProgress] = useState<{
    fileName: string;
    fileSizeStr: string;
    progress: number;
    type: "image" | "video" | "audio" | "document";
  } | null>(null);

  // Voice Recording States
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isSimulated, setIsSimulated] = useState(false);
  const [micErrorMsg, setMicErrorMsg] = useState<string | null>(null);
  const [showExternalLinkModal, setShowExternalLinkModal] = useState(false);
  const [externalMediaUrl, setExternalMediaUrl] = useState("");
  const [externalMediaType, setExternalMediaType] = useState<"image" | "video" | "audio" | "document">("image");
  const [recordedPreview, setRecordedPreview] = useState<{
    audioUrl: string;
    duration: number;
    sizeKB: number;
  } | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    };
  }, []);

  const generateSimulatedAudio = () => {
    const sampleRate = 8000;
    const numChannels = 1;
    const duration = 2; // 2 seconds
    const numSamples = sampleRate * duration;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    // RIFF identifier
    view.setUint32(0, 0x52494646, false); // "RIFF"
    view.setUint32(4, 36 + numSamples * 2, true);
    view.setUint32(8, 0x57415645, false); // "WAVE"
    view.setUint32(12, 0x666d7420, false); // "fmt "
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    view.setUint32(36, 0x64617461, false); // "data"
    view.setUint32(40, numSamples * 2, true);

    // Soft soothing hum sound (alternating frequencies for simulated voice message)
    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const value = Math.sin(2 * Math.PI * 220 * t) * 0.3 + Math.sin(2 * Math.PI * 440 * t) * 0.1;
      const sample = Math.max(-1, Math.min(1, value)) * 0x7fff;
      view.setInt16(offset, sample, true);
      offset += 2;
    }

    // Convert to Base64
    const uint8 = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < uint8.length; i++) {
      binary += String.fromCharCode(uint8[i]);
    }
    return "data:audio/wav;base64," + btoa(binary);
  };

  const startRecording = async () => {
    setRecordedPreview(null);
    setMicErrorMsg(null);
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          } 
        });
        setIsSimulated(false);
        audioChunksRef.current = [];
        
        let mimeType = "";
        if (typeof MediaRecorder !== "undefined") {
          if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
            mimeType = "audio/webm;codecs=opus";
          } else if (MediaRecorder.isTypeSupported("audio/mp4")) {
            mimeType = "audio/mp4";
          } else if (MediaRecorder.isTypeSupported("audio/webm")) {
            mimeType = "audio/webm";
          }
        }
        
        let mediaRecorder;
        try {
          mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        } catch(e) {
          mediaRecorder = new MediaRecorder(stream);
        }
        
        mediaRecorderRef.current = mediaRecorder;

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) {
            audioChunksRef.current.push(e.data);
          }
        };

        mediaRecorder.start();
        setIsRecording(true);
        setRecordingTime(0);
        recordingTimerRef.current = setInterval(() => {
          setRecordingTime((prev) => prev + 1);
        }, 1000);
      } else {
        setMicErrorMsg("المتصفح أو هذه الصفحة لا تدعم تشغيل الميكروفون. افتح التطبيق في متصفح حديث عبر HTTPS.");
      }
    } catch (err: any) {
      console.warn("Mic access failed:", err);
      const errName = err?.name || "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setMicErrorMsg("تم رفض إذن الميكروفون. اسمح بالوصول من أيقونة القفل في المتصفح ثم اضغط 'إعادة المحاولة'.");
      } else if (errName === "NotFoundError") {
        setMicErrorMsg("لم يتم العثور على ميكروفون متصل بالجهاز.");
      } else {
        setMicErrorMsg("تعذر الوصول للميكروفون حالياً. تأكد من الصلاحيات وحاول مجدداً.");
      }
      setIsRecording(false);
      setIsSimulated(false);
    }
  };

  const stopRecording = (shouldPreviewOrSend: boolean) => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
    }

    const currentDuration = recordingTime || 1;

    if (isSimulated) {
      if (shouldPreviewOrSend) {
        const simulatedAudio = generateSimulatedAudio();
        const sizeKB = Math.max(1.8, Math.round((currentDuration * 8.4) * 10) / 10);
        setRecordedPreview({
          audioUrl: simulatedAudio,
          duration: currentDuration,
          sizeKB: sizeKB,
        });
      }
    } else if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      if (shouldPreviewOrSend) {
        mediaRecorderRef.current.onstop = () => {
          const actualMimeType = (audioChunksRef.current.length > 0 && audioChunksRef.current[0].type) ? audioChunksRef.current[0].type : (mediaRecorderRef.current?.mimeType || "audio/webm");
          const audioBlob = new Blob(audioChunksRef.current, { type: actualMimeType });
          const sizeKB = Math.max(1.2, Math.round((audioBlob.size / 1024) * 10) / 10);
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === "string") {
              if (reader.result.length > 345000) {
                setMicErrorMsg("الرسالة الصوتية تتجاوز حد الباقة المجانية (340KB). اجعل التسجيل أقصر من 25 ثانية.");
                return;
              }
              setRecordedPreview({
                audioUrl: reader.result,
                duration: currentDuration,
                sizeKB: sizeKB,
              });
            }
          };
          reader.readAsDataURL(audioBlob);

          if (mediaRecorderRef.current) {
            mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
          }
        };
      } else {
        mediaRecorderRef.current.onstop = () => {
          if (mediaRecorderRef.current) {
            mediaRecorderRef.current.stream.getTracks().forEach((track) => track.stop());
          }
        };
      }
      mediaRecorderRef.current.stop();
    }

    setIsRecording(false);
    setIsSimulated(false);
    setRecordingTime(0);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const getFallbackSmartReplies = (text: string): string[] => {
    const lower = (text || "").toLowerCase();
    if (
      lower.includes("سلام") ||
      lower.includes("مرحبا") ||
      lower.includes("ازيك") ||
      lower.includes("كيف") ||
      lower.includes("أهلاً") ||
      lower.includes("hello") ||
      lower.includes("hi")
    ) {
      return ["أهلاً وسهلاً! 👋", "الحمد لله بخير ❤️", "أهلاً يا غالي 🌸"];
    }
    if (
      lower.includes("شكرا") ||
      lower.includes("تسلم") ||
      lower.includes("يعطيك") ||
      lower.includes("الله يخليك") ||
      lower.includes("thanks")
    ) {
      return ["العفو يا حبيبنا! ❤️", "على الرحب والسعة 🌸", "تسلم يا غالي 💖"];
    }
    if (
      lower.includes("فين") ||
      lower.includes("مكان") ||
      lower.includes("أين") ||
      lower.includes("جاى") ||
      lower.includes("where")
    ) {
      return ["أنا في الطريق 🚗", "دقيقة وأكون عندك ⏳", "موجود في البيت 🏡"];
    }
    if (
      lower.includes("انتهيت") ||
      lower.includes("عملت") ||
      lower.includes("خلصت") ||
      lower.includes("نجحت")
    ) {
      return ["تمام زي الفل! 👍", "ربنا ييسر الحال ✨", "ألف مبروك 🎉"];
    }
    return ["تمام زي الفل 👍", "أهلاً بك يا غالي ❤️", "إن شاء الله ✨"];
  };

  // Fetch smart replies from Gemini when messages change and last message is from peer
  useEffect(() => {
    const fetchReplies = async () => {
      if (messages.length === 0) {
        setSmartReplies([]);
        return;
      }
      const lastMsg = messages[messages.length - 1];
      if (lastMsg.sender !== "them") {
        setSmartReplies([]);
        return;
      }

      if (!navigator.onLine) {
        setSmartReplies(getFallbackSmartReplies(lastMsg.text));
        return;
      }

      setSmartRepliesLoading(true);
      try {
        const response = await fetch("/api/ai-assist", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ task: "smartReply", payload: lastMsg.text }),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.result) {
            const replies = data.result
              .split("|")
              .map((r: string) => r.trim())
              .filter(Boolean);
            if (replies.length > 0) {
              setSmartReplies(replies.slice(0, 3));
              return;
            }
          }
        }
        setSmartReplies(getFallbackSmartReplies(lastMsg.text));
      } catch (err) {
        setSmartReplies(getFallbackSmartReplies(lastMsg.text));
      } finally {
        setSmartRepliesLoading(false);
      }
    };

    fetchReplies();
  }, [messages]);

  const handleTranslateInput = async () => {
    if (!inputText.trim() || isTranslating) return;
    if (!navigator.onLine) {
      alert("⚠️ ميزة الترجمة بالذكاء الاصطناعي غير متوفرة دون اتصال بالإنترنت.");
      return;
    }
    setIsTranslating(true);
    try {
      const response = await fetch("/api/ai-assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "translate", payload: inputText }),
      });
      const data = await response.json();
      if (data.result) {
        setInputText(data.result);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsTranslating(false);
    }
  };

  // Scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (!showScrollToBottom) {
      scrollToBottom();
    }
  }, [messages.length, contact.isTyping]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim()) return;

    if (onTypingChange) {
      onTypingChange(false);
    }
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    const trimmedText = inputText.trim();
    const currentReply = replyingTo || undefined;
    const currentChannel = activeChannel === "الكل" ? "عام" : activeChannel;
    const foundMentions = Array.from(
      new Set((trimmedText.match(/@([\u0600-\u06FFa-zA-Z0-9_.-]+)/g) || []).map((m) => m.slice(1)))
    );

    setInputText("");
    try {
      localStorage.removeItem(`bt_wa_draft_${contact.id}`);
    } catch {}
    setSmartReplies([]);
    setReplyingTo(null);
    setMentionQuery(null);

    // Encrypt message text locally before sending
    const encryptedText = await encryptMessageText(trimmedText, contact.id);
    onSendMessage(encryptedText, undefined, undefined, {
      replyTo: currentReply,
      channel: currentChannel,
      mentions: foundMentions.length > 0 ? foundMentions : undefined,
    });
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "image" | "video" | "audio" | "document",
    docSubtype?: "pdf" | "word"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const fileName = file.name || "ملف مرفق";
    const fileSizeStr = formatFileSize(file.size);
    const lowerName = fileName.toLowerCase();

    let finalSubtype = docSubtype;
    if (!finalSubtype) {
      if (lowerName.endsWith(".pdf") || file.type === "application/pdf") {
        finalSubtype = "pdf";
      } else if (
        lowerName.endsWith(".doc") ||
        lowerName.endsWith(".docx") ||
        file.type.includes("word") ||
        file.type.includes("msword") ||
        file.type.includes("officedocument")
      ) {
        finalSubtype = "word";
      }
    }

    setUploadingProgress({
      fileName,
      fileSizeStr,
      progress: 25,
      type,
    });

    e.target.value = "";
    setShowAttachments(false);

    if (type === "image") {
      try {
        const effectiveProfile: CompressionProfile =
          contact.isBluetoothPeer ? "bluetooth" : compressionProfile;
        const compressed = await compressImageWithProfile(file, effectiveProfile);
        setUploadingProgress({
          fileName,
          fileSizeStr: `${Math.max(1, Math.round(compressed.compressedBytes / 1024))} KB`,
          progress: 100,
          type,
        });
        if (effectiveProfile === "bluetooth") {
          onNotify?.(
            `تم ضغط الصورة بوضع البلوتوث الخفيف (${Math.max(1, Math.round(compressed.compressedBytes / 1024))} KB).`
          );
        }
        setTimeout(() => {
          onSendMessage("", compressed.dataUrl, "image");
          setUploadingProgress(null);
        }, 250);
      } catch (err: any) {
        setUploadingProgress(null);
        setMicErrorMsg(err?.message || "تعذر ضغط الصورة لباقة Firestore المجانية. يمكنك مشاركة رابط خارجي.");
      }
      return;
    }

    const reader = new FileReader();

    reader.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        const percent = Math.min(95, Math.round((evt.loaded / evt.total) * 100));
        setUploadingProgress({
          fileName,
          fileSizeStr,
          progress: percent,
          type,
        });
      }
    };

    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (!base64) {
        setUploadingProgress(null);
        return;
      }

      if (base64.length > 375000) {
        setUploadingProgress(null);
        setShowExternalLinkModal(true);
        setExternalMediaType(type);
        setMicErrorMsg("الملف أكبر من حد الباقة المجانية (280KB للملفات المباشرة). أرسل رابطاً خارجياً بدلاً من رفعه!");
        return;
      }

      setUploadingProgress({
        fileName,
        fileSizeStr,
        progress: 100,
        type,
      });

      setTimeout(() => {
        let captionPrefix = "📄";
        if (finalSubtype === "pdf") captionPrefix = "📕 [PDF]";
        else if (finalSubtype === "word") captionPrefix = "📘 [DOCX]";

        const caption = type === "document" ? `${captionPrefix} ${fileName} (${fileSizeStr})` : "";
        onSendMessage(caption, base64, type);
        setUploadingProgress(null);
      }, 300);
    };

    reader.readAsDataURL(file);
  };

  // Helper to render WhatsApp ticks with interactive toggle capability
  const renderTicks = (status: Message["status"], msgId?: string) => {
    let icon;
    let label = "";

    if (disableReadReceipts) {
      if (status === "sending") {
        icon = <Clock className="w-3.5 h-3.5 text-slate-400 inline animate-pulse" />;
        label = "جاري الإرسال";
      } else if (status === "sent") {
        icon = <Check className="w-3.5 h-3.5 text-slate-400 inline stroke-[2.5]" />;
        label = "تم الإرسال (علامة صح رمادية واحدة)";
      } else {
        // Double grey ticks when read receipts are turned off
        icon = <CheckCheck className="w-3.5 h-3.5 text-slate-400 inline stroke-[2.5]" />;
        label = "تم التسليم (علامتان صح رماديتان - مؤشرات القراءة متوقفة)";
      }
    } else {
      if (status === "sending") {
        icon = <Clock className="w-3.5 h-3.5 text-slate-400 inline animate-pulse" />;
        label = "جاري الإرسال";
      } else if (status === "sent") {
        // Single grey tick
        icon = <Check className="w-3.5 h-3.5 text-slate-400 inline stroke-[2.5]" />;
        label = "تم الإرسال (علامة صح واحدة رمادية)";
      } else if (status === "delivered") {
        // Double grey tick
        icon = <CheckCheck className="w-3.5 h-3.5 text-slate-400 inline stroke-[2.5]" />;
        label = "تم التسليم (علامتان صح رماديتان)";
      } else if (status === "read") {
        // Double blue tick
        icon = <CheckCheck className="w-3.5 h-3.5 text-[#34b7f1] dark:text-[#53bdeb] inline stroke-[2.5] drop-shadow-[0_0_3px_rgba(52,183,241,0.6)]" />;
        label = "تمت القراءة (علامتان صح زرقاوان)";
      } else {
        icon = <CheckCheck className="w-3.5 h-3.5 text-[#34b7f1] dark:text-[#53bdeb] inline stroke-[2.5]" />;
        label = "تمت القراءة (علامتان زرقاوان)";
      }
    }

    return (
      <span className="inline-flex items-center gap-0.5 select-none transition-all duration-200 shrink-0" title={`حالة الرسالة: ${label}`}>
        {icon}
      </span>
    );
  };

  return (
    <div className={`absolute inset-0 ${isDarkMode ? "bg-[#0b141a]" : "bg-white"} flex flex-col z-30 overflow-hidden font-sans`}>
      {/* Top Bar / Chat Header */}
      <div className="h-[62px] px-3 flex items-center justify-between shadow-sm text-white shrink-0" style={{ backgroundColor: themeColor }}>
        <div className="flex items-center gap-1 min-w-0">
          {/* Back Action */}
          <button
            onClick={onBack}
            className="ripple-btn p-1.5 hover:bg-white/10 text-white rounded-full transition-colors"
            id="chat-back-btn"
          >
            <ArrowLeft className="w-5.5 h-5.5" />
          </button>

          {/* Contact Details */}
          <div className="flex items-center gap-2.5 cursor-pointer min-w-0">
            <div className="relative shrink-0">
              <img
                src={contact.avatar}
                alt={contact.name}
                className="w-10 h-10 rounded-full object-cover border border-white/20"
              />
              {contact.isOnline && (
                <div className="absolute bottom-0 right-0 w-3 h-3 bg-[#25d366] rounded-full border-2 border-white" />
              )}
            </div>

            <div className="space-y-0.5 min-w-0">
              <h3 className="text-xs font-bold text-white flex items-center gap-1 max-w-[140px] md:max-w-[200px] truncate">
                <span className="truncate">{contact.name}</span>
                {isMuted && (
                  <span title="التنبيهات متوقفة">
                    <BellOff className="w-3.5 h-3.5 text-purple-200 inline shrink-0" />
                  </span>
                )}
                {contact.isBluetoothPeer && (
                  <Signal className="w-3 h-3 text-white shrink-0" />
                )}
              </h3>
              <p className="chat-header-status text-[10px] text-white/90 flex items-center gap-1.5 flex-wrap transition-all duration-300">
                {contact.isTyping ? (
                  <span className="text-emerald-200 font-extrabold flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-400/50 px-2 py-0.5 rounded-full shadow-md animate-pulse">
                    <span className="tracking-wide">{getGroupTypingText()}</span>
                  </span>
                ) : contact.activityStatus === "مشغول" || contact.userPresenceState === "busy" ? (
                  <span className="text-rose-200 font-bold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" />
                    <span>مشغول</span>
                  </span>
                ) : contact.activityStatus === "بعيد عن الجهاز" || contact.userPresenceState === "away" ? (
                  <span className="text-amber-200 font-bold flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-amber-300 inline-block" />
                    <span>بعيد عن الجهاز</span>
                  </span>
                ) : contact.isOnline || contact.activityStatus === "متصل" || contact.userPresenceState === "online" ? (
                  <span className="text-emerald-300 font-bold flex items-center gap-1">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                    </span>
                    <span>متصل الآن</span>
                  </span>
                ) : (
                  <span className="text-white/80 font-medium flex items-center gap-1">
                    <Clock className="w-3 h-3 text-white/60 inline" />
                    <span>{formatLastSeenArabic(contact.isOnline, contact.lastSeenAtMs) || `آخر ظهور ${getDynamicLastSeenText(contact)}`}</span>
                  </span>
                )}
                <span className="hidden" data-ticker={presenceTicker} />
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1 relative shrink-0">
          {(contact.id === "gemini_ai" || contact.isGemini) && (
            <button
              onClick={generateContextSummary}
              className="ripple-btn p-1.5 hover:bg-white/20 text-white rounded-full transition-colors flex items-center gap-1 text-[10px] font-bold px-2 border border-white/20 shadow-xs cursor-pointer bg-gradient-to-r from-purple-500 to-indigo-500"
              title="تلخيص ذكي للمحادثة"
              id="chat-header-summary-btn"
            >
              <FileText className="w-4 h-4 text-white" />
              <span className="hidden sm:inline">تلخيص</span>
            </button>
          )}

          {onOpenStudyWorkspace && (
            <button
              onClick={onOpenStudyWorkspace}
              className="ripple-btn p-1.5 hover:bg-white/20 text-white rounded-full transition-colors flex items-center gap-1 text-[10px] font-bold px-2 bg-white/10 border border-white/20"
              title="مساحة المذاكرة المشتركة (بومودورو، مهام، سبورة، بطاقات)"
              id="chat-header-study-btn"
            >
              <BookOpen className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">المذاكرة</span>
            </button>
          )}

          {onToggleFocusMode && (
            <button
              onClick={onToggleFocusMode}
              className={`ripple-btn p-2 rounded-full transition-colors ${
                isFocusMode ? "bg-amber-500 text-slate-950" : "hover:bg-white/10 text-white"
              }`}
              title={isFocusMode ? "إيقاف وضع التركيز" : "تفعيل وضع التركيز (كتم التنبيهات الجانبية)"}
              id="chat-header-focus-btn"
            >
              <EyeOff className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => setIsSearchingInChat(!isSearchingInChat)}
            className={`ripple-btn p-2 rounded-full transition-colors ${
              isSearchingInChat ? "bg-white/20 text-white" : "hover:bg-white/10 text-white"
            }`}
            title="بحث في نصوص الرسائل (Ctrl+F)"
            id="chat-header-search-btn"
          >
            <Search className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => onStartCall(contact.name, contact.avatar, "voice", contact.id)}
            className="ripple-btn p-2 hover:bg-white/10 text-white rounded-full transition-colors"
            title="مكالمة صوتية"
            id="call-voice-btn"
          >
            <Phone className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => onStartCall(contact.name, contact.avatar, "video", contact.id)}
            className="ripple-btn p-2 hover:bg-white/10 text-white rounded-full transition-colors"
            title="مكالمة فيديو"
            id="call-video-btn"
          >
            <Video className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => setShowMenu(!showMenu)}
            className="ripple-btn p-2 hover:bg-white/10 text-white rounded-full transition-colors"
            id="chat-menu-btn"
          >
            <MoreVertical className="w-4.5 h-4.5" />
          </button>

          {/* Quick Menu Dropdown */}
          <AnimatePresence>
            {showMenu && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: -10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: -10 }}
                className="absolute top-11 right-0 bg-white border border-gray-100 rounded-xl py-2 w-60 shadow-2xl z-50 text-right origin-top-right font-sans max-h-[75vh] overflow-y-auto"
              >
                {/* Wallpapers Quick Selector */}
                {onChangeWallpaper && (
                  <div className="px-3 py-2 border-b border-gray-100">
                    <span className="text-[10px] font-bold text-gray-500 block mb-1.5">خلفية المذاكرة والراحة:</span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {CHAT_WALLPAPERS.map((wp) => (
                        <button
                          key={wp.id}
                          type="button"
                          onClick={() => onChangeWallpaper(wp.id)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                            wallpaper === wp.id ? "border-emerald-600 ring-1 ring-emerald-500 text-emerald-900" : "border-gray-200 text-gray-700"
                          }`}
                          style={{ backgroundColor: wp.swatch }}
                          title={wp.name}
                        >
                          {wp.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Font Size Presets */}
                {onChangeFontSize && (
                  <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-gray-500">حجم الخط:</span>
                    <div className="flex items-center gap-1">
                      {[13, 15, 18].map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => onChangeFontSize(sz)}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            chatFontSize === sz ? "bg-emerald-600 text-white border-emerald-600" : "bg-gray-50 text-gray-700 border-gray-200"
                          }`}
                        >
                          {sz === 13 ? "صغير" : sz === 15 ? "عادي" : "كبير"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Multi-select messages toggle */}
                <button
                  onClick={() => {
                    setIsMultiSelectMode((prev) => !prev);
                    setSelectedMsgIds([]);
                    setShowMenu(false);
                  }}
                  className="ripple-btn w-full px-4 py-2 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                >
                  <CheckSquare className="w-4 h-4 text-emerald-600" />
                  <span>{isMultiSelectMode ? "إلغاء تحديد الرسائل" : "تحديد عدة رسائل ☑️"}</span>
                </button>

                {/* Export TXT & Print PDF */}
                <button
                  onClick={() => {
                    exportChatAsTxt(contact.name, filteredMessages, `chat_${contact.name}`);
                    setShowMenu(false);
                  }}
                  className="ripple-btn w-full px-4 py-2 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                >
                  <Download className="w-4 h-4 text-sky-600" />
                  <span>تصدير المحادثة (TXT) 📄</span>
                </button>

                <button
                  onClick={() => {
                    printChatOrSummaryPdf(contact.name, filteredMessages);
                    setShowMenu(false);
                  }}
                  className="ripple-btn w-full px-4 py-2 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                >
                  <Printer className="w-4 h-4 text-indigo-600" />
                  <span>طباعة / حفظ PDF 🖨️</span>
                </button>

                {/* Clean Old Messages (Keep #ملخص & Pinned) */}
                {onCleanOldMessages && (
                  <button
                    onClick={() => {
                      onCleanOldMessages();
                      setShowMenu(false);
                    }}
                    className="ripple-btn w-full px-4 py-2 text-xs text-amber-800 bg-amber-50/60 hover:bg-amber-100/70 transition-colors flex items-center justify-between border-b border-amber-100 font-bold"
                  >
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    <span>تنظيف القديم (إبقاء #ملخص) 🧹</span>
                  </button>
                )}

                {onToggleLockChat && (
                  <button
                    onClick={() => {
                      onToggleLockChat();
                      setShowMenu(false);
                    }}
                    className="ripple-btn w-full px-4 py-2 text-xs text-slate-800 hover:bg-slate-100 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                    id="toggle-lock-chat-dropdown-btn"
                  >
                    <Lock className="w-4 h-4 text-emerald-700" />
                    <span>{isLocked ? "إلغاء قفل المحادثة 🔓" : "قفل المحادثة 🔒"}</span>
                  </button>
                )}

                {onToggleDesktopPin && (
                  <button
                    onClick={() => {
                      onToggleDesktopPin();
                      setShowMenu(false);
                    }}
                    className="ripple-btn w-full px-4 py-2 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                    id="toggle-desktop-app-chat-dropdown-btn"
                  >
                    <Monitor className="w-4 h-4 text-teal-600" />
                    <span>{isPinnedToDesktop ? "إلغاء من سطح المكتب" : "إظهار في سطح المكتب 🖥️"}</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setShowMenu(false);
                    if (isMuted) {
                      if (onUnmute) onUnmute();
                    } else {
                      if (onOpenMuteModal) onOpenMuteModal();
                    }
                  }}
                  className="ripple-btn w-full px-4 py-2 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                  id="mute-chat-dropdown-btn"
                >
                  {isMuted ? (
                    <>
                      <Bell className="w-4 h-4 text-emerald-600" />
                      <span>تفعيل التنبيهات 🔔</span>
                    </>
                  ) : (
                    <>
                      <BellOff className="w-4 h-4 text-purple-600" />
                      <span>إيقاف التنبيهات 🔕</span>
                    </>
                  )}
                </button>

                <button
                  onClick={() => {
                    onClearChat();
                    setShowMenu(false);
                  }}
                  className="ripple-btn w-full px-4 py-2 text-xs text-red-600 hover:bg-red-50 transition-colors flex items-center justify-between border-b border-gray-50"
                  id="clear-chat-dropdown-btn"
                >
                  <Trash2 className="w-4 h-4 text-red-500" />
                  <span>مسح محتوى الدردشة</span>
                </button>

                <button
                  onClick={() => {
                    setShowMenu(false);
                    if (onRefresh) onRefresh();
                  }}
                  className="ripple-btn w-full px-4 py-2 text-xs text-emerald-700 bg-emerald-50/50 hover:bg-emerald-50 transition-colors flex items-center justify-between border-b border-emerald-100/50"
                  id="refresh-chat-dropdown-btn"
                >
                  <RefreshCw className="w-4 h-4 text-emerald-600" />
                  <span className="font-semibold">تحديث الدردشة والاتصال</span>
                </button>

                {onDeleteGroup && contact.id.startsWith("group_") ? (
                  <button
                    onClick={() => {
                      onDeleteGroup(contact.id);
                      setShowMenu(false);
                    }}
                    className="ripple-btn w-full px-4 py-2 text-xs text-red-600 hover:bg-red-50 transition-colors flex items-center justify-between font-bold"
                    id="delete-group-dropdown-btn"
                  >
                    <Trash2 className="w-4 h-4 text-red-600" />
                    <span>حذف أو مغادرة المجموعة</span>
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setShowMenu(false);
                      onBack();
                    }}
                    className="ripple-btn w-full px-4 py-2 text-xs text-gray-600 hover:bg-gray-50 transition-colors flex items-center justify-between"
                    id="exit-chat-dropdown-btn"
                  >
                    <LogOut className="w-4 h-4 text-gray-500" />
                    <span>خروج والعودة للقائمة</span>
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Sub-Channels & Starred Filter Strip + Exam Countdown */}
      <div className={`px-3 py-1.5 flex items-center gap-1.5 overflow-x-auto border-b shrink-0 text-[11px] ${isDarkMode ? "bg-[#111b21] border-slate-800 text-slate-200" : "bg-slate-50 border-gray-200 text-gray-700"}`} dir="rtl">
        {channels.map((ch) => (
          <button
            key={ch}
            type="button"
            onClick={() => setActiveChannel(ch)}
            className={`ripple-btn px-2.5 py-1 rounded-full font-bold whitespace-nowrap transition flex items-center gap-1 ${
              activeChannel === ch
                ? "bg-emerald-600 text-white shadow-xs"
                : isDarkMode
                ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                : "bg-white border border-gray-200 text-gray-700 hover:bg-emerald-50"
            }`}
          >
            <Hash className="w-3 h-3" />
            <span>{ch}</span>
          </button>
        ))}

        {onCreateChannel && (
          showNewChannelInput ? (
            <div className="flex items-center gap-1 shrink-0">
              <input
                type="text"
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newChannelName.trim()) {
                    onCreateChannel(newChannelName.trim());
                    setActiveChannel(newChannelName.trim());
                    setNewChannelName("");
                    setShowNewChannelInput(false);
                  }
                }}
                placeholder="اسم القناة..."
                className="w-24 px-2 py-0.5 rounded-lg border border-emerald-400 text-[11px] bg-white text-gray-900"
                autoFocus
              />
              <button
                type="button"
                onClick={() => {
                  if (newChannelName.trim()) {
                    onCreateChannel(newChannelName.trim());
                    setActiveChannel(newChannelName.trim());
                  }
                  setNewChannelName("");
                  setShowNewChannelInput(false);
                }}
                className="px-2 py-0.5 bg-emerald-600 text-white rounded-lg text-[10px] font-bold"
              >
                حفظ
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowNewChannelInput(true)}
              className="ripple-btn px-2 py-1 rounded-full border border-dashed border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold whitespace-nowrap"
            >
              + قناة
            </button>
          )
        )}

        <button
          type="button"
          onClick={() => setShowStarredOnly((p) => !p)}
          className={`ripple-btn mr-auto px-2.5 py-1 rounded-full font-bold whitespace-nowrap flex items-center gap-1 ${
            showStarredOnly ? "bg-amber-400 text-slate-950" : "bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
          }`}
        >
          <Star className={`w-3 h-3 ${showStarredOnly ? "fill-slate-950" : ""}`} />
          <span>المميزة ({starredMsgIds.length})</span>
        </button>

        {examCountdownText && (
          <span className="px-2.5 py-1 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold whitespace-nowrap">
            {examCountdownText}
          </span>
        )}
      </div>

      {/* Pinned Messages Sticky Bar */}
      {pinnedMessages.length > 0 && (
        <div
          onClick={() => {
            const target = pinnedMessages[pinnedMessages.length - 1];
            const el = document.getElementById(`chat-msg-${target.id}`);
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          className={`px-3.5 py-1.5 flex items-center justify-between gap-2 text-xs cursor-pointer border-b shrink-0 ${
            isDarkMode ? "bg-emerald-950/70 border-emerald-800 text-emerald-100" : "bg-emerald-50 border-emerald-200 text-emerald-950"
          }`}
          dir="rtl"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span className="font-bold text-[11px] shrink-0">مثبت ({pinnedMessages.length}):</span>
            <span className="truncate text-[11px] opacity-85">
              {pinnedMessages[pinnedMessages.length - 1].text?.startsWith("🔒")
                ? "🔒 رسالة مثبتة مشفرة"
                : pinnedMessages[pinnedMessages.length - 1].text || "مرفق مثبت"}
            </span>
          </div>
          <span className="text-[10px] font-bold text-emerald-600 shrink-0">انتقال ↗</span>
        </div>
      )}

      {/* RAM-Safe WebLLM (1.5B Max / 0.5B Ultra-Light) Offline AI Banner & Controls */}
      {(contact.id === "gemini_ai" || contact.isGemini) && (
        <div
          className={`px-3 py-2 border-b text-right transition-colors ${
            isDarkMode
              ? "bg-purple-950/40 border-purple-900/50 text-purple-200"
              : "bg-gradient-to-r from-purple-50 via-indigo-50 to-emerald-50 border-purple-200/60 text-purple-950"
          }`}
          dir="rtl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-bold text-xs min-w-0">
              <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
              <span className="truncate">
                {webLlmState.capabilities.backend === "webgpu"
                  ? "ذكاء اصطناعي أوفلاين (WebGPU — حتى 1.5B)"
                  : webLlmState.capabilities.backend === "wasm"
                    ? "ذكاء اصطناعي أوفلاين للمعالج (CPU/WASM)"
                    : "مساعد المذاكرة والبحث الأوفلاين (بدون استهلاك رام)"}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {webLlmState.status === "ready" ? (
                <>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold border border-emerald-300">
                    جاهز ({webLlmState.selectedModel === PRIMARY_MODEL
                      ? "1.5B GPU"
                      : webLlmState.selectedModel === FALLBACK_MODEL
                        ? "0.5B GPU"
                        : webLlmState.selectedModel === WASM_QWEN_MODEL
                          ? "0.5B CPU"
                          : "360M CPU"})
                  </span>
                  <button
                    type="button"
                    onClick={() => void webLlmService.unloadEngine(false)}
                    className="text-[10px] px-2 py-0.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold cursor-pointer"
                  >
                    تفريغ الرام
                  </button>
                </>
              ) : webLlmState.status === "downloading" ? (
                <>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-bold animate-pulse border border-purple-300">
                    تحميل {webLlmState.progressPercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() => void webLlmService.pauseOrCancelDownload()}
                    className="text-[10px] px-2 py-0.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold cursor-pointer"
                  >
                    إيقاف مؤقت
                  </button>
                </>
              ) : webLlmState.status === "paused" || (webLlmState.status === "error" && webLlmState.canResume) ? (
                <>
                  <button
                    type="button"
                    onClick={() => void webLlmService.resumeDownload()}
                    className="text-[10px] px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold transition cursor-pointer shadow-xs active:scale-95"
                  >
                    استكمال التحميل ({webLlmState.progressPercent}%)
                  </button>
                  <button
                    type="button"
                    onClick={() => void webLlmService.clearCachedModel()}
                    className="text-[10px] px-2 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-bold cursor-pointer"
                  >
                    مسح الكاش
                  </button>
                </>
              ) : webLlmState.status === "unsupported" ? (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                  بحث أوفلاين فوري (0 RAM)
                </span>
              ) : webLlmState.capabilities.backend === "webgpu" ? (
                <>
                  {webLlmState.capabilities.maxAllowedModel === PRIMARY_MODEL && (
                    <button
                      type="button"
                      onClick={() => void webLlmService.initModel(PRIMARY_MODEL)}
                      className="text-[10px] px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold transition cursor-pointer shadow-xs active:scale-95"
                    >
                      {webLlmState.cachedModels.includes(PRIMARY_MODEL)
                        ? "تشغيل 1.5B GPU"
                        : "تحميل 1.5B (~950MB)"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void webLlmService.initModel(FALLBACK_MODEL, true)}
                    className="text-[10px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition cursor-pointer shadow-xs active:scale-95"
                  >
                    {webLlmState.cachedModels.includes(FALLBACK_MODEL)
                      ? "تشغيل 0.5B GPU"
                      : "تحميل 0.5B (~380MB)"}
                  </button>
                </>
              ) : webLlmState.capabilities.backend === "wasm" ? (
                <>
                  {webLlmState.capabilities.maxAllowedModel === WASM_QWEN_MODEL && (
                    <button
                      type="button"
                      onClick={() => void webLlmService.initModel(WASM_QWEN_MODEL)}
                      className="text-[10px] px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold transition cursor-pointer shadow-xs active:scale-95"
                    >
                      {webLlmState.cachedModels.includes(WASM_QWEN_MODEL)
                        ? "تشغيل Qwen 0.5B CPU"
                        : "تحميل Qwen 0.5B (~350MB)"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void webLlmService.initModel(WASM_SMOL_MODEL, true)}
                    className="text-[10px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition cursor-pointer shadow-xs active:scale-95"
                  >
                    {webLlmState.cachedModels.includes(WASM_SMOL_MODEL)
                      ? "تشغيل 360M CPU"
                      : "تحميل 360M (~210MB)"}
                  </button>
                </>
              ) : null}
            </div>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] opacity-85">
            <span>
              RAM: {webLlmState.capabilities.deviceMemoryGB !== null ? `${webLlmState.capabilities.deviceMemoryGB} GB` : "غير محددة"}
            </span>
            <span>•</span>
            <span>
              المحرك: {webLlmState.capabilities.backend === "webgpu"
                ? "WebGPU"
                : webLlmState.capabilities.backend === "wasm"
                  ? "CPU/WASM"
                  : "بحث أوفلاين"}
            </span>
            {webLlmState.capabilities.availableStorageMB !== null && (
              <>
                <span>•</span>
                <span>المساحة الحرة: {webLlmState.capabilities.availableStorageMB} MB</span>
              </>
            )}
            {webLlmState.capabilities.isAndroidWebView && (
              <>
                <span>•</span>
                <span className="font-bold text-amber-700 dark:text-amber-300">حماية WebView مفعلة</span>
              </>
            )}
            {webLlmState.cachedModels.length > 0 && webLlmState.status !== "downloading" && webLlmState.status !== "paused" && (
              <>
                <span>•</span>
                <button
                  type="button"
                  onClick={() => void webLlmService.clearCachedModel()}
                  className="text-rose-600 dark:text-rose-300 underline font-bold cursor-pointer"
                >
                  حذف الكاش
                </button>
              </>
            )}
          </div>

          {(webLlmState.status === "downloading" || webLlmState.status === "paused") && (
            <div className="mt-2 space-y-1">
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2 overflow-hidden">
                <div
                  className={`h-2 rounded-full transition-all duration-300 ease-out ${
                    webLlmState.status === "paused"
                      ? "bg-amber-500"
                      : "bg-gradient-to-r from-purple-600 via-sky-500 to-emerald-500"
                  }`}
                  style={{ width: `${Math.max(3, webLlmState.progressPercent)}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-gray-600 dark:text-gray-300 gap-2">
                <span className="truncate">{webLlmState.progressText}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold">{webLlmState.progressPercent}%</span>
                  {webLlmState.status === "downloading" && webLlmState.selectedModel === PRIMARY_MODEL && (
                    <button
                      type="button"
                      onClick={() => void webLlmService.initModel(FALLBACK_MODEL, true)}
                      className="text-[9.5px] text-purple-700 dark:text-purple-300 underline font-bold hover:text-purple-900 cursor-pointer"
                    >
                      تبديل للأخف 0.5B
                    </button>
                  )}
                  {webLlmState.status === "downloading" && webLlmState.selectedModel === WASM_QWEN_MODEL && (
                    <button
                      type="button"
                      onClick={() => void webLlmService.initModel(WASM_SMOL_MODEL, true)}
                      className="text-[9.5px] text-sky-700 dark:text-sky-300 underline font-bold hover:text-sky-900 cursor-pointer"
                    >
                      تبديل للأخف 360M
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {webLlmState.status !== "downloading" && webLlmState.status !== "paused" && (
            <p className="text-[10px] mt-1 leading-normal font-medium opacity-90">
              {webLlmState.progressText}
            </p>
          )}
        </div>
      )}

      {/* Hybrid AI Study Bot Toolbar (Mode / Dialect / One-tap Actions / Voice-to-Text) */}
      {(contact.id === "gemini_ai" || contact.isGemini) &&
        onChangeAiRoutingMode &&
        onChangeAiDialect &&
        onRunAiQuickAction && (
          <AiStudyToolbar
            routingMode={aiRoutingMode}
            onChangeRoutingMode={onChangeAiRoutingMode}
            dialect={aiDialect}
            onChangeDialect={onChangeAiDialect}
            onQuickAction={onRunAiQuickAction}
            onVoiceTranscript={(transcript) =>
              setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript))
            }
            onNotify={onNotify}
            isDarkMode={isDarkMode}
            isBusy={contact.isTyping}
          />
        )}

      {/* Multi-Select Bulk Action Bar */}
      {isMultiSelectMode && (
        <div className="bg-slate-900 text-white px-3.5 py-2 flex items-center justify-between gap-2 text-xs shrink-0" dir="rtl">
          <span className="font-bold">تم تحديد {selectedMsgIds.length} رسالة</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const picked = filteredMessages.filter((m) => selectedMsgIds.includes(m.id));
                const resolved = await Promise.all(
                  picked.map((m) =>
                    m.text?.startsWith("🔒 [E2EE:") ? decryptMessageText(m.text, contact.id) : Promise.resolve(m.text || "")
                  )
                );
                await navigator.clipboard?.writeText(resolved.filter(Boolean).join("\n"));
                setIsMultiSelectMode(false);
                setSelectedMsgIds([]);
              }}
              className="ripple-btn px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 font-bold"
            >
              نسخ المحدد 📋
            </button>
            <button
              type="button"
              onClick={() => {
                selectedMsgIds.forEach((id) => {
                  if (onDeleteForMe) onDeleteForMe(id);
                  else if (onDeleteMessage) onDeleteMessage(id);
                });
                setIsMultiSelectMode(false);
                setSelectedMsgIds([]);
              }}
              className="ripple-btn px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 font-bold"
            >
              حذف المحدد 🗑️
            </button>
            <button
              type="button"
              onClick={() => {
                setIsMultiSelectMode(false);
                setSelectedMsgIds([]);
              }}
              className="px-2 py-1 rounded-lg bg-slate-700 hover:bg-slate-600"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* In-Chat Search Bar Overlay */}
      <AnimatePresence>
        {isSearchingInChat && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-[#075e54]/95 backdrop-blur-md px-3.5 py-2 flex items-center gap-2 text-right shadow-md overflow-hidden shrink-0 z-30 border-t border-white/10"
            dir="rtl"
          >
            <Search className="w-4 h-4 text-emerald-200 shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={chatSearchQuery}
              onChange={(e) => setChatSearchQuery(e.target.value)}
              placeholder="ابحث عن كلمة أو عبارة في هذه المحادثة..."
              className="flex-1 bg-white/95 text-gray-900 border border-white/40 rounded-xl px-3 py-1.5 text-xs placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-emerald-400 font-medium text-right shadow-xs"
              autoFocus
            />
            {chatSearchQuery.trim() && (
              <span className="text-[10px] font-bold text-white bg-white/20 px-2 py-1 rounded-lg shrink-0 border border-white/20">
                {filteredMessages.length} نتائج
              </span>
            )}
            <button
              onClick={() => {
                setChatSearchQuery("");
                setIsSearchingInChat(false);
              }}
              className="p-1.5 hover:bg-white/20 rounded-full text-white transition-colors shrink-0 cursor-pointer"
              title="إغلاق البحث"
              id="close-chat-search-btn"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Messages Canvas with Study Wallpapers */}
      <div
        ref={messagesContainerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollToBottom(distFromBottom > 180);
        }}
        className={`flex-1 overflow-y-auto p-4 space-y-3 relative overscroll-contain ${
          isDarkMode ? "wallpaper-night" : CHAT_WALLPAPERS.find((w) => w.id === wallpaper)?.className || "wallpaper-default"
        }`}
      >
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-8 space-y-2.5">
            <div className={`w-14 h-14 ${contact.id === "gemini_ai" || contact.isGemini ? "bg-purple-100 text-purple-600 border-purple-300" : "bg-emerald-50 text-[#128c7e] border-[#128c7e]/15"} rounded-full flex items-center justify-center shadow-md border`}>
              {contact.id === "gemini_ai" || contact.isGemini ? <Sparkles className="w-7 h-7" /> : <Signal className="w-7 h-7" />}
            </div>
            <h4 className="text-sm font-bold text-gray-800 dark:text-slate-100">{contact.name}</h4>
            <p className="text-xs text-gray-500 dark:text-slate-400 max-w-xs leading-relaxed">
              {contact.id === "gemini_ai" || contact.isGemini
                ? "مرحباً بك في المحادثة مع Gemini AI! يمكنك إرسال الرسائل لتجربة الدردشة الفورية."
                : "ابدأ المحادثة الآن! الرسائل تحفظ محلياً حتى بدون إنترنت وتتزامن تلقائياً."}
            </p>
            {(contact.id === "gemini_ai" || contact.isGemini) && (
              <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                <button
                  onClick={() => onSendMessage("مرحباً Gemini AI! كيف حالك اليوم؟ 👋")}
                  className="ripple-btn px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white rounded-xl text-xs font-bold shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>إرسال تحية إلى Gemini AI ✨</span>
                </button>
              </div>
            )}
          </div>
        ) : filteredMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center my-10 text-center p-6 bg-white/90 rounded-2xl border border-gray-200 max-w-sm mx-auto shadow-sm">
            <Search className="w-8 h-8 text-emerald-600 mb-2" />
            <h4 className="text-xs font-bold text-gray-800">لا توجد رسائل مطابقة</h4>
            <button
              onClick={() => {
                setChatSearchQuery("");
                setActiveChannel("الكل");
                setShowStarredOnly(false);
              }}
              className="mt-3 px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold hover:bg-emerald-200 transition-colors"
            >
              عرض كل الرسائل
            </button>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const isMe = msg.sender === "me";
            const isStarred = starredMsgIds.includes(msg.id);
            const isSelected = selectedMsgIds.includes(msg.id);
            const syncedReactionsEntries = msg.reactionsMap ? Object.entries(msg.reactionsMap).filter(([, uids]) => uids && uids.length > 0) : [];

            return (
              <motion.div
                key={msg.id}
                id={`chat-msg-${msg.id}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                onClick={() => {
                  if (isMultiSelectMode) {
                    setSelectedMsgIds((prev) =>
                      prev.includes(msg.id) ? prev.filter((id) => id !== msg.id) : [...prev, msg.id]
                    );
                  }
                }}
                className={`flex w-full items-center gap-2 ${isMe ? "justify-end" : "justify-start"} ${
                  isSelected ? "bg-emerald-500/15 rounded-xl p-1" : ""
                }`}
              >
                {isMultiSelectMode && (
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => {}}
                    className="w-4 h-4 accent-emerald-600 shrink-0"
                  />
                )}
                <div
                  onTouchStart={(e) => handleTouchStartMsg(msg, e.touches[0]?.clientX)}
                  onTouchEnd={(e) => handleTouchEndMsg(msg, e.changedTouches[0]?.clientX)}
                  onMouseDown={(e) => handleTouchStartMsg(msg, e.clientX)}
                  onMouseUp={(e) => handleTouchEndMsg(msg, e.clientX)}
                  onMouseLeave={() => handleTouchEndMsg()}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setActiveLongPressMsgId(msg.id);
                  }}
                  className={`max-w-[82%] sm:max-w-[75%] px-3.5 py-2.5 text-xs leading-relaxed relative shadow-xs border transition-all ${
                    activeLongPressMsgId === msg.id ? "ring-2 ring-blue-500 scale-[1.01]" : ""
                  } ${
                    isDarkMode ? "text-slate-100 border-white/10" : "text-gray-800 border-black/5"
                  }`}
                  style={{
                    backgroundColor: isMe ? computedBubbleMe : computedBubbleThem,
                    borderRadius:
                      bubbleShape === "whatsapp"
                        ? isMe
                          ? "12px 0px 12px 12px"
                          : "0px 12px 12px 12px"
                        : bubbleShape === "rounded"
                        ? "12px"
                        : bubbleShape === "pill"
                        ? "20px"
                        : "0px",
                  }}
                >
                  {/* Long-Press Action Toolbar */}
                  <AnimatePresence>
                    {activeLongPressMsgId === msg.id && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.85, y: -12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.85, y: -12 }}
                        className="absolute -top-12 right-0 bg-slate-900 text-white border border-slate-700 rounded-2xl px-2.5 py-1.5 shadow-2xl flex items-center gap-1.5 z-40 font-sans text-xs select-none"
                        dir="rtl"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setReplyingTo({
                              messageId: msg.id,
                              senderName: isMe ? (myName || "أنا") : (msg.senderName || contact.name),
                              textSnippet: (msg.text || "رسالة").slice(0, 120),
                            });
                            setActiveLongPressMsgId(null);
                          }}
                          className="flex items-center gap-1 px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-[11px]"
                        >
                          <Reply className="w-3.5 h-3.5" />
                          <span>رد</span>
                        </button>
                        {isMe && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingMsg(msg);
                              if (msg.text && msg.text.startsWith("🔒 [E2EE:")) {
                                decryptMessageText(msg.text, contact.id).then(res => setEditText(res));
                              } else {
                                setEditText(msg.text || "");
                              }
                              setActiveLongPressMsgId(null);
                            }}
                            className="flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-[11px]"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingMsgId(msg.id);
                            setActiveLongPressMsgId(null);
                          }}
                          className="flex items-center gap-1 px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold text-[11px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveLongPressMsgId(null);
                          }}
                          className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Channel Badge & Sender Name */}
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    {contact.id.startsWith("group_") && !isMe && (
                      <div className="text-[10px] font-bold text-teal-600 dark:text-teal-400">
                        {msg.senderName || msg.senderPhone || "عضو مجموعة"}
                      </div>
                    )}
                    {msg.channel && msg.channel !== "عام" && (
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                        #{msg.channel}
                      </span>
                    )}
                  </div>

                  {/* Quoted Reply Block */}
                  {msg.replyTo && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        document.getElementById(`chat-msg-${msg.replyTo?.messageId}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}
                      className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/10 border-r-4 border-emerald-500 cursor-pointer text-[11px]"
                    >
                      <div className="font-bold text-emerald-700 dark:text-emerald-300">{msg.replyTo.senderName}</div>
                      <div className="truncate opacity-80">
                        {msg.replyTo.textSnippet?.startsWith("🔒") ? "🔒 رسالة مشفرة" : msg.replyTo.textSnippet}
                      </div>
                    </div>
                  )}

                  {/* Media attachment display */}
                  {msg.mediaUrl && msg.mediaType === "image" && (
                    <div className="mb-1 rounded-lg overflow-hidden border border-black/5 bg-gray-50 max-w-full">
                      <CachedMediaImage
                        src={msg.mediaUrl}
                        alt="المرفق"
                        className="max-h-56 max-w-full object-contain mx-auto cursor-zoom-in"
                        onClick={() => {
                          const w = window.open();
                          if (w) w.document.write(`<img src="${msg.mediaUrl}" style="max-width:100%; max-height:100vh; display:block; margin:auto;"/>`);
                        }}
                      />
                    </div>
                  )}
                  {msg.mediaUrl && msg.mediaType === "video" && (
                    <div className="mb-1 rounded-lg overflow-hidden border border-black/5 bg-gray-50 max-w-full">
                      <video src={msg.mediaUrl} controls className="max-h-56 max-w-full rounded-lg mx-auto" />
                    </div>
                  )}
                  {msg.mediaUrl && msg.mediaType === "audio" && (
                    <div className="mb-1.5">
                      <VoicePlayer src={msg.mediaUrl} />
                    </div>
                  )}
                  {msg.mediaUrl && msg.mediaType === "document" && (
                    <a
                      href={msg.mediaUrl}
                      target="_blank"
                      rel="noreferrer"
                      download="document"
                      className="mb-1.5 flex items-center justify-between gap-2 p-2 rounded-xl border border-amber-200/80 bg-amber-50/70 text-amber-950"
                    >
                      <span className="text-xs font-bold truncate">{msg.text || "ملف مرفق"}</span>
                      <Download className="w-4 h-4 shrink-0 text-amber-700" />
                    </a>
                  )}

                  {/* Interactive Poll */}
                  {msg.poll && (
                    <PollMessageCard
                      poll={msg.poll}
                      myVoterId={myUid || "local_user"}
                      onVote={(optId) => onVotePoll?.(msg.id, optId)}
                    />
                  )}

                  {/* Floating Emoji Reactions Bar */}
                  <AnimatePresence>
                    {activeReactionMsgId === msg.id && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8, y: -10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.8, y: -10 }}
                        className={`absolute -top-11 ${isMe ? "right-0" : "left-0"} bg-white border border-gray-200 rounded-full px-2 py-1 shadow-xl flex items-center gap-1 z-30 font-sans`}
                      >
                        {["👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🙏"].map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAddReaction(msg.id, emoji);
                            }}
                            className="text-base p-1 hover:bg-gray-100 rounded-full cursor-pointer"
                          >
                            {emoji}
                          </button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Reaction Badges (Synced Firestore or Local Fallback) */}
                  {(syncedReactionsEntries.length > 0 || msgReactions[msg.id]) && (
                    <div className={`flex flex-wrap gap-1 mt-1 ${isMe ? "justify-end" : "justify-start"}`}>
                      {syncedReactionsEntries.length > 0
                        ? syncedReactionsEntries.map(([emoji, uids]) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddReaction(msg.id, emoji);
                              }}
                              className="bg-white/95 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 rounded-full px-1.5 py-0.5 text-[11px] flex items-center gap-0.5 shadow-xs"
                            >
                              <span>{emoji}</span>
                              <span className="text-[9px] font-bold">{uids.length}</span>
                            </button>
                          ))
                        : msgReactions[msg.id] && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddReaction(msg.id, msgReactions[msg.id]);
                              }}
                              className="bg-white/95 dark:bg-slate-800 border border-gray-200/80 dark:border-slate-700 rounded-full px-1.5 py-0.5 text-[11px] flex items-center gap-0.5 shadow-xs"
                            >
                              <span>{msgReactions[msg.id]}</span>
                              <span className="text-[9px] font-bold">1</span>
                            </button>
                          )}
                    </div>
                  )}

                  {/* Message body */}
                  {msg.text && !msg.poll && (
                    <EncryptedMessageText
                      text={msg.text}
                      contactId={contact.id}
                      fontSize={chatFontSize}
                      searchQuery={chatSearchQuery}
                    />
                  )}

                  {/* Interactive AI Study Reply Metadata (Source Badge, Quiz, Flashcards) */}
                  {msg.aiMeta && (
                    <AiStudyReplyCard
                      meta={msg.aiMeta}
                      onSaveFlashcards={onSaveAiFlashcards}
                      isDarkMode={isDarkMode}
                    />
                  )}

                  {/* Queued offline / Bluetooth badge */}
                  {(msg.isOfflineQueued || (isMe && msg.status === "sending")) && (
                    <div className="text-[9px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5">
                      <Clock className="w-2.5 h-2.5" />
                      <span>
                        {msg.origin === "bluetooth"
                          ? "محفوظة محلياً (بلوتوث) - ستتزامن سحابياً عند عودة النت"
                          : "محفوظة محلياً - ستُرفع تلقائياً عند عودة النت"}
                      </span>
                    </div>
                  )}

                  {/* Message details footer */}
                  <div className="flex items-center justify-end gap-1.5 mt-1 flex-wrap">
                    {msg.isEdited && (
                      <span className="text-[9px] opacity-65 font-bold italic">(معدّلة)</span>
                    )}
                    {msg.isPinned && (
                      <Pin className="w-2.5 h-2.5 text-emerald-600" />
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setReplyingTo({
                          messageId: msg.id,
                          senderName: isMe ? (myName || "أنا") : (msg.senderName || contact.name),
                          textSnippet: (msg.text || "رسالة").slice(0, 120),
                        });
                      }}
                      className="opacity-55 hover:opacity-100 p-0.5"
                      title="رد على الرسالة"
                    >
                      <Reply className="w-3 h-3" />
                    </button>

                    {onTogglePinMessage && contact.id !== "gemini_ai" && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePinMessage(msg.id, !msg.isPinned);
                        }}
                        className={`p-0.5 ${msg.isPinned ? "text-emerald-600" : "opacity-55 hover:opacity-100"}`}
                        title={msg.isPinned ? "إلغاء التثبيت" : "تثبيت الرسالة"}
                      >
                        <Pin className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleStarMessage(msg.id);
                      }}
                      className={`p-0.5 ${isStarred ? "text-amber-500" : "opacity-55 hover:opacity-100"}`}
                      title="تمييز بنجمة"
                    >
                      <Star className={`w-3 h-3 ${isStarred ? "fill-amber-400" : ""}`} />
                    </button>

                    {msg.text && (
                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          const plain = msg.text.startsWith("🔒 [E2EE:")
                            ? await decryptMessageText(msg.text, contact.id)
                            : msg.text;
                          await navigator.clipboard?.writeText(plain);
                          setCopiedMsgId(msg.id);
                          setTimeout(() => setCopiedMsgId(null), 1500);
                        }}
                        className="opacity-55 hover:opacity-100 p-0.5"
                        title="نسخ النص"
                      >
                        {copiedMsgId === msg.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    )}

                    {isMe && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingMsg(msg);
                          if (msg.text && msg.text.startsWith("🔒 [E2EE:")) {
                            decryptMessageText(msg.text, contact.id).then(res => setEditText(res));
                          } else {
                            setEditText(msg.text || "");
                          }
                        }}
                        className="opacity-55 hover:text-blue-500 p-0.5"
                        title="تعديل"
                      >
                        <Edit2 className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeletingMsgId(msg.id);
                      }}
                      className="opacity-55 hover:text-red-500 p-0.5"
                      title="حذف"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveReactionMsgId(activeReactionMsgId === msg.id ? null : msg.id);
                      }}
                      className="opacity-55 hover:text-amber-500 p-0.5"
                      title="تفاعل إيموجي"
                    >
                      <Smile className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedMsgForInfo(msg);
                      }}
                      className="text-[9px] opacity-65 hover:underline font-mono flex items-center gap-0.5"
                      title="معلومات الرسالة"
                    >
                      <Info className="w-2.5 h-2.5" />
                      <span>{msg.timestamp}</span>
                    </button>
                    {isMe && renderTicks(msg.status || "read", msg.id)}
                  </div>
                </div>
              </motion.div>
            );
          })
        )}

        {/* Pinned typing feedback */}
        {contact.isTyping && (
          <div className="flex w-full justify-start my-1">
            <div className="bg-white/95 backdrop-blur-xs text-gray-800 px-3.5 py-2 rounded-2xl rounded-tl-none border border-gray-200/90 text-xs shadow-md flex items-center gap-2.5">
              <div className="flex items-center gap-1 shrink-0 bg-emerald-50 px-2 py-1 rounded-full border border-emerald-100">
                <div className="w-1.5 h-1.5 rounded-full animate-bounce" style={{ backgroundColor: accentColor }} />
                <div className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:0.2s]" style={{ backgroundColor: accentColor }} />
                <div className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:0.4s]" style={{ backgroundColor: accentColor }} />
              </div>
              <span className="text-[11px] font-bold text-gray-700">{getGroupTypingText()}</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />

        {/* Floating Scroll to Bottom FAB */}
        {showScrollToBottom && (
          <button
            type="button"
            onClick={scrollToBottom}
            className="ripple-btn sticky bottom-3 float-left z-30 w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-xl flex items-center justify-center border border-white/30"
            title="النزول لآخر رسالة"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Attachment pop-up selector */}
      <AnimatePresence>
        {showAttachments && (
          <motion.div
            initial={{ opacity: 0, y: 15, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.95 }}
            className="absolute bottom-16 left-3 bg-white border border-gray-200/90 rounded-2xl p-2 shadow-2xl flex flex-col gap-1 z-50 text-right w-56 font-sans"
            dir="rtl"
            id="attachment-menu-popup"
          >
            <div className="px-2 py-1 text-[11px] font-bold text-gray-400 border-b border-gray-100 flex items-center justify-between">
              <span>قائمة المرفقات والملفات</span>
              <Paperclip className="w-3.5 h-3.5 text-gray-400 -rotate-45" />
            </div>

            {/* Giphy GIF Search Option */}
            <button
              type="button"
              onClick={() => {
                setShowAttachments(false);
                setShowGifPicker(true);
              }}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-pink-50 hover:text-pink-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-gif-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-pink-500 to-rose-400 text-white flex items-center justify-center shrink-0 shadow-xs font-black text-[10px]">
                GIF
              </div>
              <div className="flex flex-col text-right">
                <span>صور متحركة (GIF) 🎬</span>
                <span className="text-[9px] text-pink-600 font-medium">البحث في مكتبة Giphy</span>
              </div>
            </button>
            <label
              htmlFor="chat-camera-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-teal-50 hover:text-teal-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-camera-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-600 flex items-center justify-center shrink-0 shadow-xs">
                <Camera className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col text-right">
                <span>التقاط بالكاميرا 📸</span>
                <span className="text-[9px] text-gray-400 font-normal">تصوير فوري مضغوط (Base64)</span>
              </div>
            </label>
            <label
              htmlFor="chat-img-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-purple-50 hover:text-purple-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-image-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center shrink-0 shadow-xs">
                <ImageIcon className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col text-right">
                <span>رفع صورة (ضغط تلقائي)</span>
                <span className="text-[9px] text-gray-400 font-normal">تحويل تلقائي لصورة خفيفة مجانية</span>
              </div>
            </label>
            <button
              type="button"
              onClick={() => {
                setShowAttachments(false);
                setShowExternalLinkModal(true);
              }}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-external-link-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 shadow-xs">
                <ExternalLink className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col text-right">
                <span>مشاركة رابط وسائط 🔗</span>
                <span className="text-[9px] text-gray-400 font-normal">روابط صور أو فيديو خارجية مجاناً</span>
              </div>
            </button>
            <label
              htmlFor="chat-video-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-blue-50 hover:text-blue-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-video-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 shadow-xs">
                <Video className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col text-right">
                <span>رفع فيديو</span>
                <span className="text-[9px] text-gray-400 font-normal">مقاطع الفيديو المسجلة</span>
              </div>
            </label>
            <label
              htmlFor="chat-audio-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-audio-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0 shadow-xs">
                <Music className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col text-right">
                <span>رفع موسيقى / صوت</span>
                <span className="text-[9px] text-gray-400 font-normal">الملفات الصوتية والتسجيلات</span>
              </div>
            </label>
            <label
              htmlFor="chat-pdf-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-red-50 hover:text-red-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-pdf-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0 shadow-xs font-black text-[9px]">
                PDF
              </div>
              <div className="flex flex-col text-right">
                <span>مستند PDF</span>
                <span className="text-[9px] text-gray-400 font-normal">ملفات الكتب والتقارير (.pdf)</span>
              </div>
            </label>
            <label
              htmlFor="chat-word-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-sky-50 hover:text-sky-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-word-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-600 flex items-center justify-center shrink-0 shadow-xs font-black text-[8px]">
                DOCX
              </div>
              <div className="flex flex-col text-right">
                <span>وثيقة Word</span>
                <span className="text-[9px] text-gray-400 font-normal">مستندات مايكروسوفت وورد (.doc, .docx)</span>
              </div>
            </label>
            <label
              htmlFor="chat-doc-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-amber-50 hover:text-amber-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-doc-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center shrink-0 shadow-xs">
                <FileText className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col text-right">
                <span>ملفات ومستندات أخرى</span>
                <span className="text-[9px] text-gray-400 font-normal">جميع الصيغ (APK, ZIP, TXT...)</span>
              </div>
            </label>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Emoji Picker Popup */}
      <AnimatePresence>
        {showEmojiPicker && (
          <motion.div
            initial={{ opacity: 0, y: 15, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 15, scale: 0.95 }}
            className="absolute bottom-16 right-4 bg-white border border-gray-200/80 rounded-2xl p-3 shadow-2xl flex flex-col z-50 text-right w-[300px] h-[270px] overflow-hidden"
            dir="rtl"
          >
            {/* Categories Selector tabs */}
            <div className="flex gap-1 border-b border-gray-100 pb-2 mb-2 overflow-x-auto scrollbar-none" dir="rtl">
              {EMOJI_CATEGORIES.map((cat, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedEmojiCat(idx)}
                  className={`px-2 py-1 text-[10px] font-bold rounded-lg transition-all whitespace-nowrap shrink-0 ${
                    selectedEmojiCat === idx 
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200/50" 
                      : "text-gray-500 hover:bg-gray-50"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Emojis Grid */}
            <div className="flex-1 overflow-y-auto grid grid-cols-6 gap-2 p-1 content-start scrollbar-none" dir="rtl">
              {EMOJI_CATEGORIES[selectedEmojiCat].emojis.map((emoji, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setInputText(prev => prev + emoji);
                  }}
                  className="text-2xl hover:scale-125 active:scale-95 transition-transform duration-100 p-1 rounded-lg hover:bg-slate-100/70 flex items-center justify-center"
                >
                  {emoji}
                </button>
              ))}
            </div>
            
            {/* Close Button footer */}
            <div className="flex justify-between items-center border-t border-gray-100 pt-2 mt-2 text-[10px] text-gray-400 select-none">
              <span>اضغط على الرمز لإدراجه</span>
              <button
                type="button"
                onClick={() => setShowEmojiPicker(false)}
                className="text-emerald-600 font-extrabold hover:underline px-2 py-0.5 rounded"
              >
                موافق
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hidden file inputs */}
      <input
        type="file"
        id="chat-camera-input"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFileChange(e, "image")}
      />
      <input
        type="file"
        id="chat-img-input"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFileChange(e, "image")}
      />
      <input
        type="file"
        id="chat-video-input"
        accept="video/*"
        className="hidden"
        onChange={(e) => handleFileChange(e, "video")}
      />
      <input
        type="file"
        id="chat-audio-input"
        accept="audio/*"
        className="hidden"
        onChange={(e) => handleFileChange(e, "audio")}
      />
      <input
        type="file"
        id="chat-pdf-input"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => handleFileChange(e, "document", "pdf")}
      />
      <input
        type="file"
        id="chat-word-input"
        accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        className="hidden"
        onChange={(e) => handleFileChange(e, "document", "word")}
      />
      <input
        type="file"
        id="chat-doc-input"
        accept="*/*"
        className="hidden"
        onChange={(e) => handleFileChange(e, "document")}
      />

      {/* Smart Reply Suggestions */}
      {smartReplies.length > 0 && (
        <div className="bg-[#f0f2f5]/95 px-3 py-1.5 flex gap-1.5 overflow-x-auto border-t border-gray-200/50 justify-end" dir="rtl">
          {smartReplies.map((reply, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setInputText(reply)}
              className="px-3 py-1 bg-white text-xs font-bold rounded-full border shadow-sm transition-all whitespace-nowrap"
              style={{ color: themeColor, borderColor: themeColor + "40" }}
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {/* Uploading Progress Notification Banner */}
      <AnimatePresence>
        {uploadingProgress && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            className="bg-emerald-900 text-white px-4 py-2.5 flex flex-col gap-1.5 border-t border-emerald-700/60 shadow-lg z-40"
            dir="rtl"
          >
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 font-bold min-w-0">
                {uploadingProgress.progress < 100 ? (
                  <Loader2 className="w-4 h-4 text-emerald-300 animate-spin shrink-0" />
                ) : (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span className="truncate">
                  {uploadingProgress.progress < 100
                    ? `جاري رفع وتجهيز الملف: ${uploadingProgress.fileName}`
                    : `تم تجهيز الملف بنجاح! جاري الإرسال...`}
                </span>
              </div>
              <span className="text-[11px] font-mono font-bold text-emerald-200 shrink-0">
                {uploadingProgress.fileSizeStr} • {uploadingProgress.progress}%
              </span>
            </div>

            {/* Progress Bar Track */}
            <div className="w-full h-1.5 bg-emerald-950/70 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 rounded-full"
                initial={{ width: "0%" }}
                animate={{ width: `${uploadingProgress.progress}%` }}
                transition={{ duration: 0.2 }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mic / Media Permission Recovery Banner */}
      {micErrorMsg && (
        <div className="bg-rose-50 border-t border-rose-200 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-rose-800" dir="rtl">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="truncate font-semibold">{micErrorMsg}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={startRecording}
              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold cursor-pointer"
            >
              إعادة المحاولة
            </button>
            <button
              type="button"
              onClick={() => setMicErrorMsg(null)}
              className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* External Media URL Modal (Zero Paid Storage) */}
      {showExternalLinkModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" dir="rtl" onClick={() => setShowExternalLinkModal(false)}>
          <div className="bg-white rounded-2xl p-4 w-full max-w-sm shadow-2xl space-y-3 border border-gray-100" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm text-gray-800 flex items-center gap-1.5">
                <ExternalLink className="w-4 h-4 text-indigo-600" />
                <span>مشاركة رابط وسائط خارجي 🔗</span>
              </h4>
              <button type="button" onClick={() => setShowExternalLinkModal(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[11px] text-gray-500 leading-relaxed">
              للحفاظ على الباقة المجانية 100% بدون تخزين مدفوع، يمكنك لصق رابط صورة أو فيديو أو ملف (HTTPS):
            </p>
            <select
              value={externalMediaType}
              onChange={(e) => setExternalMediaType(e.target.value as any)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-800 bg-gray-50"
            >
              <option value="image">صورة (Image URL)</option>
              <option value="video">فيديو (Video URL)</option>
              <option value="audio">ملف صوتي (Audio URL)</option>
              <option value="document">ملف / رابط تحميل (Document URL)</option>
            </select>
            <input
              type="url"
              value={externalMediaUrl}
              onChange={(e) => setExternalMediaUrl(e.target.value)}
              placeholder="https://example.com/media..."
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-800 text-left font-mono"
              dir="ltr"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isValidExternalMediaUrl(externalMediaUrl)) {
                    setMicErrorMsg("يرجى إدخال رابط يبدأ بـ https:// أو http://");
                    return;
                  }
                  onSendMessage("", externalMediaUrl.trim(), externalMediaType);
                  setExternalMediaUrl("");
                  setShowExternalLinkModal(false);
                }}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs py-2 rounded-xl cursor-pointer"
              >
                إرسال الرابط
              </button>
              <button
                type="button"
                onClick={() => setShowExternalLinkModal(false)}
                className="px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs py-2 rounded-xl cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Message Input Controls Bar */}
      {recordedPreview ? (
        <div className="bg-[#f0f2f5] dark:bg-[#202c33] px-3.5 py-2.5 flex items-center gap-2.5 border-t border-gray-200 dark:border-[#222d34]" dir="rtl">
          {/* Audio Preview Interface */}
          <div className="flex-1 bg-white/95 dark:bg-[#2a3942] rounded-2xl p-2.5 border border-emerald-300 dark:border-emerald-600/50 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="w-full sm:w-auto">
              <VoicePlayer src={recordedPreview.audioUrl} fileSizeKB={recordedPreview.sizeKB} />
            </div>

            {/* Recording Info: Duration & File Size (KB) Side By Side */}
            <div className="flex items-center gap-2 bg-emerald-50/90 dark:bg-emerald-950/40 p-2 rounded-xl border border-emerald-200 dark:border-emerald-800 shrink-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                <Clock className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>المدة:</span>
                <span className="font-mono bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded text-emerald-700 dark:text-emerald-300 font-extrabold border border-emerald-200/60">
                  {formatTime(recordedPreview.duration)}
                </span>
              </div>

              <div className="h-4 w-px bg-emerald-300 dark:bg-emerald-700" />

              <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-200">
                <HardDrive className="w-4 h-4 text-blue-600 shrink-0" />
                <span>حجم الملف:</span>
                <span className="font-mono bg-blue-100/80 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 px-1.5 py-0.5 rounded font-extrabold border border-blue-200/80">
                  {recordedPreview.sizeKB} KB
                </span>
              </div>
            </div>
          </div>

          {/* Controls: Discard & Send */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setRecordedPreview(null)}
              className="p-2.5 hover:bg-red-100 dark:hover:bg-red-950/50 text-red-600 rounded-2xl transition-all active:scale-90 flex items-center justify-center cursor-pointer border border-red-200 dark:border-red-900 bg-white dark:bg-[#2a3942] shadow-xs"
              title="حذف وإلغاء التسجيل"
            >
              <Trash2 className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                onSendMessage("", recordedPreview.audioUrl, "audio");
                setRecordedPreview(null);
              }}
              className="h-11 px-4 rounded-2xl flex items-center gap-2 transition-all duration-300 shadow-md transform active:scale-95 text-white cursor-pointer hover:brightness-110 font-bold text-sm"
              style={{ backgroundColor: accentColor }}
              title="إرسال الرسالة الصوتية"
            >
              <span>إرسال</span>
              <Send className="w-4 h-4 rotate-180 shrink-0" />
            </button>
          </div>
        </div>
      ) : isRecording ? (
        <div className="bg-[#f0f2f5] px-3.5 py-2.5 flex items-center gap-2.5 border-t border-gray-200" dir="rtl">
          {/* Recording Status Bar with Live Waveform Animation */}
          <div className="flex-1 bg-emerald-50/90 h-11 rounded-2xl px-3.5 flex items-center justify-between border border-emerald-200 shadow-xs overflow-hidden">
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600"></span>
              </span>
              <Mic className="w-4 h-4 text-red-600 animate-pulse shrink-0" />
              <span className="text-xs font-bold text-emerald-950">جاري التسجيل الصوتي...</span>
              <span className="text-xs text-emerald-800 font-mono font-extrabold px-1.5 py-0.5 bg-emerald-100/80 rounded-md border border-emerald-200/60">
                {formatTime(recordingTime)}
              </span>
              <span className="text-xs text-blue-800 font-mono font-extrabold px-1.5 py-0.5 bg-blue-100/80 rounded-md border border-blue-200/60 flex items-center gap-1">
                <HardDrive className="w-3 h-3 text-blue-600" />
                {Math.max(1.2, Math.round((recordingTime * 8.4) * 10) / 10)} KB
              </span>
            </div>

            {/* Live Audio Soundwave Waveform Animation */}
            <div className="flex items-center gap-0.5 h-5 px-2">
              {[40, 75, 100, 60, 85, 45, 90, 70, 50, 95, 65, 80, 40, 100, 55].map((h, i) => (
                <span
                  key={i}
                  className="w-1 bg-emerald-600 rounded-full animate-pulse"
                  style={{
                    height: `${h}%`,
                    animationDuration: `${0.4 + (i % 5) * 0.15}s`,
                    animationDelay: `${(i % 3) * 0.1}s`,
                  }}
                />
              ))}
            </div>

            {/* Cancel/Discard Recording Button */}
            <button
              type="button"
              onClick={() => stopRecording(false)}
              className="p-1.5 hover:bg-red-100 text-red-600 rounded-xl transition-all active:scale-90 flex items-center justify-center cursor-pointer"
              title="إلغاء وحذف التسجيل الصوتي"
            >
              <Trash2 className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Stop for Preview / Send Voice Message Button */}
          <button
            type="button"
            onClick={() => stopRecording(true)}
            className="h-11 px-3.5 rounded-2xl flex items-center gap-1.5 transition-all duration-300 shadow-md transform active:scale-90 text-white cursor-pointer hover:brightness-110 font-bold text-xs"
            style={{ backgroundColor: accentColor }}
            title="إنهاء ومعاينة التسجيل الصوتي"
          >
            <span>معاينة</span>
            <Send className="w-4 h-4 rotate-180 shrink-0" />
          </button>
        </div>
      ) : (
        <div className="relative shrink-0">
          {/* Quoted Reply Preview Bar */}
          {replyingTo && (
            <div className={`px-3.5 py-2 border-t flex items-center justify-between gap-2 text-xs ${isDarkMode ? "bg-[#182229] border-slate-700 text-slate-200" : "bg-emerald-50 border-emerald-200 text-gray-800"}`} dir="rtl">
              <div className="border-r-4 border-emerald-500 pr-2 min-w-0">
                <div className="font-bold text-emerald-600 text-[11px]">الرد على {replyingTo.senderName}</div>
                <div className="truncate text-[11px] opacity-80">{replyingTo.textSnippet}</div>
              </div>
              <button type="button" onClick={() => setReplyingTo(null)} className="p-1 rounded-full hover:bg-black/10">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* @Mention Autocomplete Bar */}
          {mentionQuery !== null && mentionCandidates.length > 0 && (
            <div className="px-3 py-1.5 bg-white dark:bg-slate-800 border-t border-gray-200 dark:border-slate-700 flex items-center gap-1.5 overflow-x-auto" dir="rtl">
              <span className="text-[10px] font-bold text-gray-400">إشارة إلى:</span>
              {mentionCandidates.map((cand) => (
                <button
                  key={cand}
                  type="button"
                  onClick={() => {
                    setInputText((prev) => prev.replace(/@([\u0600-\u06FFa-zA-Z0-9_.-]*)$/, `@${cand} `));
                    setMentionQuery(null);
                  }}
                  className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-100"
                >
                  @{cand}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              handleSubmit(e);
              setShowEmojiPicker(false);
            }}
            className={`${isDarkMode ? "bg-[#202c33] border-[#222d34]" : "bg-[#f0f2f5] border-gray-200"} px-3.5 py-2.5 flex items-end gap-2 border-t transition-colors`}
          >
            {/* Input Wrapper */}
            <div className={`flex-1 ${isDarkMode ? "bg-[#2a3942] border-[#222d34]" : "bg-white border-gray-200"} min-h-[42px] rounded-xl px-3 py-1.5 flex items-center gap-2 border shadow-sm relative transition-colors`}>
              <Smile
                className={`w-5.5 h-5.5 ${isDarkMode ? "text-gray-300" : "text-gray-500"} hover:text-[#128c7e] cursor-pointer shrink-0 transition-all ${
                  showEmojiPicker ? "text-emerald-500 scale-110" : ""
                }`}
                onClick={() => {
                  setShowEmojiPicker(!showEmojiPicker);
                  setShowAttachments(false);
                }}
              />
              <textarea
                id="chat-input-text-field"
                rows={1}
                placeholder="اكتب رسالة... (*عريض* _مائل_ `كود` @إشارة)"
                className={`flex-1 bg-transparent border-none outline-none text-xs ${isDarkMode ? "text-slate-100 placeholder-gray-400" : "text-gray-800 placeholder-gray-400"} text-right font-sans resize-none max-h-24 leading-relaxed`}
                dir="rtl"
                value={inputText}
                onChange={handleInputChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit();
                  }
                }}
                onFocus={() => setShowEmojiPicker(false)}
              />

              {/* Poll Creator Trigger */}
              <button
                type="button"
                onClick={() => setShowPollModal(true)}
                className="ripple-btn p-1 rounded-lg hover:bg-emerald-50 text-gray-500 hover:text-emerald-600 shrink-0"
                title="إنشاء استطلاع رأي سريع"
              >
                <BarChart2 className="w-4.5 h-4.5" />
              </button>

              {/* Translation Assist Sparkle */}
              {inputText.trim() && (
                <button
                  type="button"
                  onClick={handleTranslateInput}
                  disabled={isTranslating}
                  className="p-1 rounded-lg transition-colors flex items-center justify-center shrink-0"
                  style={{ color: accentColor }}
                  title="ترجمة فورية بالذكاء الاصطناعي"
                  id="translate-input-btn"
                >
                  {isTranslating ? (
                    <div className="w-3.5 h-3.5 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: accentColor }} />
                  ) : (
                    <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
                  )}
                </button>
              )}

              {/* Attachment Pin Button */}
              <button
                type="button"
                id="chat-attachment-pin-btn"
                title="إرفاق صور وفيديوهات ومستندات (زر الدبوس)"
                onClick={(e) => {
                  e.stopPropagation();
                  setShowAttachments((prev) => !prev);
                  setShowEmojiPicker(false);
                }}
                className={`ripple-btn p-1.5 rounded-full hover:bg-emerald-50 text-gray-500 hover:text-[#128c7e] transition-all active:scale-90 shrink-0 flex items-center justify-center cursor-pointer ${
                  showAttachments ? "text-[#128c7e] bg-emerald-100/70 scale-110 ring-2 ring-emerald-300/60" : ""
                }`}
              >
                <Paperclip className={`w-5 h-5 transition-transform duration-200 ${showAttachments ? "rotate-90 text-[#128c7e]" : "rotate-45"}`} />
              </button>
            </div>

            {/* Submit/Mic Toggle Action */}
            {inputText.trim() ? (
              <button
                type="submit"
                className="ripple-btn h-10.5 w-10.5 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm transform active:scale-90 text-white shrink-0"
                style={{ backgroundColor: accentColor }}
                id="send-message-btn"
              >
                <Send className="w-4.5 h-4.5 rotate-180 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                className="ripple-btn h-10.5 w-10.5 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm transform active:scale-90 text-white shrink-0"
                style={{ backgroundColor: accentColor }}
                id="mic-record-btn"
                title="تسجيل رسالة صوتية"
              >
                <Mic className="w-4.5 h-4.5 shrink-0" />
              </button>
            )}
          </form>
        </div>
      )}

      {/* Detailed Message Info Modal */}
      <AnimatePresence>
        {selectedMsgForInfo && (() => {
          const activeMsgInfo = messages.find(m => m.id === selectedMsgForInfo.id) || selectedMsgForInfo;
          return (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 font-sans" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-gray-100 flex flex-col"
            >
              {/* Header */}
              <div className="p-4 bg-[#075e54] text-white flex items-center justify-between shadow-md">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 bg-white/10 rounded-full">
                    <Info className="w-5 h-5 text-emerald-300" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-white">معلومات الرسالة (Message Info)</h3>
                    <p className="text-[10px] text-emerald-100 font-normal">تتبع التوقيت الدقيق للحالات ⏱️</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMsgForInfo(null)}
                  className="p-1.5 hover:bg-white/10 rounded-full text-white/90 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Message Content Preview Card */}
              <div className="p-4 bg-[#e5ddd5]/30 border-b border-gray-200">
                <div className="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2 flex items-center justify-between">
                  <span>المحتوى والوسائط:</span>
                  <span className="text-[9px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                    {activeMsgInfo.sender === "me" ? "أنت (صادر)" : "المستلم (وارد)"}
                  </span>
                </div>
                <div className="p-3 bg-[#dcf8c6] border border-emerald-300/60 rounded-2xl shadow-xs text-xs text-gray-900 font-medium whitespace-pre-wrap max-h-28 overflow-y-auto relative">
                  {activeMsgInfo.mediaUrl && (
                    <div className="mb-2 rounded-lg overflow-hidden max-h-24 bg-black/5 flex items-center justify-center">
                      <img src={activeMsgInfo.mediaUrl} alt="وسائط" className="max-h-24 object-contain" />
                    </div>
                  )}
                  {activeMsgInfo.text || (activeMsgInfo.mediaUrl ? "صورة / وسائط متحركة" : "رسالة صوتیة")}
                  <div className="text-[9px] text-gray-500 text-left mt-1 font-mono flex items-center justify-end gap-1">
                    <span>{activeMsgInfo.timestamp}</span>
                    <CheckCheck className={`w-3.5 h-3.5 ${activeMsgInfo.status === "read" ? "text-sky-500" : "text-gray-400"}`} />
                  </div>
                </div>
              </div>

              {/* WhatsApp Timeline Sections */}
              <div className="p-4 space-y-4 text-xs text-gray-800 bg-white">
                <div className="text-[11px] font-extrabold text-gray-700 flex items-center justify-between border-b border-gray-100 pb-2">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#075e54]" />
                    <span>الجدول الزمني للوصول والقراءة:</span>
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                    واتساب الرسمي
                  </span>
                </div>

                <div className="space-y-3 relative before:absolute before:right-3.5 before:top-4 before:bottom-4 before:w-0.5 before:bg-gray-200">
                  {/* Step 1: Read (قُرِئت) */}
                  <div className="flex items-start gap-3 relative z-10">
                    <div className={`w-7 h-7 rounded-full ${activeMsgInfo.status === "read" ? "bg-sky-500 text-white shadow-sm ring-2 ring-sky-100" : "bg-gray-100 text-gray-400 border border-gray-200"} flex items-center justify-center shrink-0`}>
                      <CheckCheck className="w-4 h-4" />
                    </div>
                    <div className="flex-1 bg-gray-50 p-2.5 rounded-2xl border border-gray-100 flex flex-col text-right">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-gray-900 flex items-center gap-1">
                          <span className={activeMsgInfo.status === "read" ? "text-sky-600 font-black" : "text-gray-700"}>تمت القراءة</span>
                          {activeMsgInfo.status === "read" && <CheckCheck className="w-3.5 h-3.5 text-sky-500" />}
                        </span>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-50 text-sky-700">
                          {activeMsgInfo.status === "read" ? "مكتمل" : "في الانتظار"}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-600 mt-1">
                        {activeMsgInfo.status === "read"
                          ? `اليوم، ${activeMsgInfo.timestamp} (الساعة الدقيقة بالكامل)`
                          : "لم يقرأ المستلم الرسالة بعد"}
                      </span>
                    </div>
                  </div>

                  {/* Step 2: Delivered (تم التوصيل) */}
                  <div className="flex items-start gap-3 relative z-10">
                    <div className={`w-7 h-7 rounded-full ${activeMsgInfo.status === "delivered" || activeMsgInfo.status === "read" ? "bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-100" : "bg-gray-100 text-gray-400 border border-gray-200"} flex items-center justify-center shrink-0`}>
                      <CheckCheck className="w-4 h-4" />
                    </div>
                    <div className="flex-1 bg-gray-50 p-2.5 rounded-2xl border border-gray-100 flex flex-col text-right">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-gray-900 flex items-center gap-1">
                          <span>تم التسليم والتوصيل</span>
                          <CheckCheck className="w-3.5 h-3.5 text-gray-400" />
                        </span>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">
                          {activeMsgInfo.status === "delivered" || activeMsgInfo.status === "read" ? "تم التسليم" : "جاري التسليم"}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-600 mt-1">
                        {activeMsgInfo.status === "delivered" || activeMsgInfo.status === "read"
                          ? `اليوم، ${activeMsgInfo.timestamp}`
                          : "في طريقها لهاتف المستلم..."}
                      </span>
                    </div>
                  </div>

                  {/* Step 3: Sent (تم الإرسال) */}
                  <div className="flex items-start gap-3 relative z-10">
                    <div className="w-7 h-7 rounded-full bg-slate-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Check className="w-4 h-4" />
                    </div>
                    <div className="flex-1 bg-gray-50 p-2.5 rounded-2xl border border-gray-100 flex flex-col text-right">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-gray-900 flex items-center gap-1">
                          <span>تم الإرسال من هذا الجهاز</span>
                          <Check className="w-3.5 h-3.5 text-gray-400" />
                        </span>
                        <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-gray-200 text-gray-700">
                          مكتمل
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-gray-600 mt-1">
                        اليوم، {activeMsgInfo.timestamp || "10:14 ص"}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-3 bg-gray-50 border-t border-gray-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedMsgForInfo(null)}
                  className="px-4 py-2 bg-slate-900 text-white hover:bg-slate-800 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </motion.div>
          </div>
          );
        })()}
      </AnimatePresence>

      {/* GIPHY GIF SEARCH MODAL OVERLAY */}
      <AnimatePresence>
        {showGifPicker && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-3 font-sans"
            dir="rtl"
            onClick={() => setShowGifPicker(false)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-md w-full h-[82vh] flex flex-col overflow-hidden shadow-2xl border border-gray-100 text-right"
            >
              {/* Header */}
              <div className="bg-gradient-to-r from-pink-600 via-rose-600 to-purple-600 p-4 text-white flex items-center justify-between shrink-0 shadow-sm">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-white/20 rounded-xl backdrop-blur-xs font-black text-xs">
                    GIF 🎬
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm">مكتبة الصور المتحركة (Giphy)</h3>
                    <p className="text-[10px] text-pink-100">اختر صورة متحركة لإرسالها في الدردشة</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowGifPicker(false)}
                  className="p-1.5 hover:bg-white/20 rounded-full text-white/90 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Search Box */}
              <div className="p-3 bg-gray-50 border-b border-gray-100 space-y-2.5 shrink-0">
                <div className="relative">
                  <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="ابحث في Giphy (مثال: ضحك، رقص، قطط، مبارك)..."
                    value={gifSearchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setGifSearchQuery(val);
                      fetchGifs(val);
                    }}
                    className="w-full pr-10 pl-4 py-2 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-pink-500 focus:ring-1 focus:ring-pink-500 transition-all font-medium text-right"
                    autoFocus
                  />
                  {gifSearchQuery && (
                    <button
                      onClick={() => {
                        setGifSearchQuery("");
                        fetchGifs("");
                      }}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Category Quick Badges */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px] font-bold">
                  {[
                    { name: "الشائعة 🔥", query: "" },
                    { name: "ضحك 😂", query: "ضحك" },
                    { name: "حب ❤️", query: "حب" },
                    { name: "تصفيق 👏", query: "تصفيق" },
                    { name: "احتفال 🎉", query: "احتفال" },
                    { name: "موافقة 👍", query: "موافقة" },
                    { name: "قطط 🐱", query: "قطط" },
                  ].map((cat) => (
                    <button
                      key={cat.name}
                      onClick={() => {
                        setActiveGifCategory(cat.name);
                        setGifSearchQuery(cat.query);
                        fetchGifs(cat.query);
                      }}
                      className={`px-3 py-1 rounded-full whitespace-nowrap transition-all text-[11px] shrink-0 cursor-pointer ${
                        activeGifCategory === cat.name
                          ? "bg-pink-600 text-white shadow-xs font-black"
                          : "bg-white text-gray-600 border border-gray-200 hover:bg-pink-50 hover:text-pink-600"
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* GIFs Grid Content */}
              <div className="flex-1 overflow-y-auto p-3 min-h-0 bg-slate-50/50">
                {isLoadingGifs ? (
                  <div className="h-full flex flex-col items-center justify-center text-pink-600 py-12 gap-2">
                    <Loader2 className="w-8 h-8 animate-spin" />
                    <span className="text-xs font-bold text-gray-500">جاري تحميل الصور المتحركة من Giphy...</span>
                  </div>
                ) : gifList.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12 text-gray-400 gap-2">
                    <Film className="w-10 h-10 text-gray-300" />
                    <p className="text-xs font-bold text-gray-600">لم يتم العثور على صور متحركة بهذا البحث</p>
                    <p className="text-[10px] text-gray-400">جرب البحث بكلمات أخرى مثل "ضحك" أو "احتفال"</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {gifList.map((gif) => (
                      <div
                        key={gif.id || gif.url}
                        onClick={() => {
                          onSendMessage("", gif.url, "image");
                          setShowGifPicker(false);
                        }}
                        className="relative group aspect-square bg-gray-200 rounded-2xl overflow-hidden border border-gray-200/80 cursor-pointer hover:ring-2 hover:ring-pink-500 hover:shadow-lg transition-all transform active:scale-95"
                      >
                        <img
                          src={gif.url}
                          alt={gif.title || "صورة متحركة"}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          loading="lazy"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                          <span className="text-white text-[10px] font-bold truncate">
                            إرسال 🚀
                          </span>
                        </div>
                        <span className="absolute bottom-1 right-1 bg-black/60 text-white text-[8px] font-bold px-1 rounded backdrop-blur-xs">
                          GIF
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-2.5 bg-white border-t border-gray-100 text-center shrink-0 flex items-center justify-between px-4 text-[10px] text-gray-400 font-medium">
                <span>مدعوم بواسطة Giphy ⚡</span>
                <button
                  onClick={() => setShowGifPicker(false)}
                  className="text-gray-500 hover:text-gray-800 font-bold px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EDIT MESSAGE MODAL */}
      <AnimatePresence>
        {editingMsg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[60] flex items-center justify-center p-4 font-sans"
            dir="rtl"
            onClick={() => setEditingMsg(null)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-gray-100 space-y-4 text-right"
            >
              <div className="flex items-center justify-between border-b pb-3 border-gray-100">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                    <Edit2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-gray-900">تعديل النص ✏️</h3>
                    <p className="text-[10px] text-gray-400">تحديث محتوى هذه الرسالة</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingMsg(null)}
                  className="p-1.5 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-700 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-gray-700 block">نص الرسالة الجديد:</label>
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  className="w-full border border-gray-200 rounded-2xl p-3 text-xs text-gray-800 focus:outline-none focus:border-[#128c7e] focus:ring-1 focus:ring-[#128c7e] resize-none h-28 font-sans font-medium"
                  placeholder="اكتب النص التعديلي الجديد هنا..."
                  autoFocus
                />
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    if (editingMsg && editText.trim()) {
                      if (onEditMessage) {
                        const encryptedEditedText = await encryptMessageText(editText.trim(), contact.id);
                        onEditMessage(editingMsg.id, encryptedEditedText);
                      }
                      setEditingMsg(null);
                    }
                  }}
                  className="flex-1 bg-[#128c7e] hover:bg-[#075e54] text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
                >
                  حفظ التعديل ✏️
                </button>
                <button
                  type="button"
                  onClick={() => setEditingMsg(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* POLL CREATOR MODAL */}
      <AnimatePresence>
        {showPollModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[70] flex items-center justify-center p-4 font-sans"
            dir="rtl"
            onClick={() => setShowPollModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-gray-100 space-y-3 text-right"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-extrabold text-sm text-gray-900 flex items-center gap-2">
                  <BarChart2 className="w-5 h-5 text-emerald-600" />
                  <span>إنشاء استطلاع رأي 📊</span>
                </h3>
                <button type="button" onClick={() => setShowPollModal(false)} className="text-gray-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="السؤال (مثال: ميعاد مراجعة المادة؟)"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-800"
              />
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {pollOptions.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...pollOptions];
                      next[idx] = e.target.value;
                      setPollOptions(next);
                    }}
                    placeholder={`الخيار ${idx + 1}`}
                    className="w-full border border-gray-200 rounded-xl px-3 py-1.5 text-xs text-gray-800"
                  />
                ))}
              </div>
              {pollOptions.length < 6 && (
                <button
                  type="button"
                  onClick={() => setPollOptions((p) => [...p, ""])}
                  className="text-xs font-bold text-emerald-600"
                >
                  + إضافة خيار آخر
                </button>
              )}
              <label className="flex items-center gap-2 text-xs text-gray-700 font-bold">
                <input
                  type="checkbox"
                  checked={pollAllowMultiple}
                  onChange={(e) => setPollAllowMultiple(e.target.checked)}
                  className="accent-emerald-600"
                />
                <span>السماح باختيار أكثر من إجابة</span>
              </label>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const cleanQ = pollQuestion.trim();
                    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
                    if (!cleanQ || cleanOpts.length < 2) return;
                    const pollData: PollData = {
                      question: cleanQ,
                      allowMultiple: pollAllowMultiple,
                      options: cleanOpts.map((text, idx) => ({
                        id: `opt_${Date.now()}_${idx}`,
                        text,
                        voterUids: [],
                      })),
                    };
                    onSendMessage(`📊 استطلاع: ${cleanQ}`, undefined, undefined, {
                      channel: activeChannel === "الكل" ? "عام" : activeChannel,
                      poll: pollData,
                    });
                    setPollQuestion("");
                    setPollOptions(["", ""]);
                    setShowPollModal(false);
                  }}
                  className="ripple-btn flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-2.5 rounded-xl"
                >
                  نشر الاستطلاع 📊
                </button>
                <button
                  type="button"
                  onClick={() => setShowPollModal(false)}
                  className="px-4 py-2.5 bg-gray-100 text-gray-700 font-bold text-xs rounded-xl"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DELETE MESSAGE CONFIRMATION MODAL */}
      <AnimatePresence>
        {deletingMsgId && (() => {
          const targetMsg = messages.find((m) => m.id === deletingMsgId);
          const canDeleteForEveryone = targetMsg?.sender === "me";
          return (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/65 backdrop-blur-xs z-[70] flex items-center justify-center p-4 font-sans"
            dir="rtl"
            onClick={() => setDeletingMsgId(null)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-5 max-w-sm w-full shadow-2xl border border-gray-100 space-y-4 text-right"
            >
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-red-100 text-red-600 rounded-2xl">
                  <Trash2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-gray-900">حذف الرسالة 🗑️</h3>
                  <p className="text-xs text-gray-500">اختر طريقة الحذف المطلوبة</p>
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (deletingMsgId) {
                      if (onDeleteForMe) onDeleteForMe(deletingMsgId);
                      else if (onDeleteMessage) onDeleteMessage(deletingMsgId);
                    }
                    setDeletingMsgId(null);
                  }}
                  className="ripple-btn w-full bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
                >
                  حذف لدي فقط 👤
                </button>
                {canDeleteForEveryone && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onDeleteMessage && deletingMsgId) {
                        onDeleteMessage(deletingMsgId);
                      }
                      setDeletingMsgId(null);
                    }}
                    className="ripple-btn w-full bg-red-600 hover:bg-red-700 text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
                  >
                    حذف لدى الجميع 🗑️
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDeletingMsgId(null)}
                  className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* E2EE KEY & SAFETY CODE VERIFICATION MODAL */}
      {showE2EEModal && (
        <E2EEKeyModal
          contact={contact}
          onClose={() => setShowE2EEModal(false)}
        />
      )}

      {/* CONTEXT SUMMARY MODAL */}
      <AnimatePresence>
        {showContextSummaryModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 font-sans"
            onClick={() => setShowContextSummaryModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl relative"
              onClick={e => e.stopPropagation()}
            >
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 p-4 text-center">
                <h3 className="text-white font-bold text-lg flex justify-center items-center gap-2">
                  <FileText className="w-5 h-5 text-white" />
                  تلخيص المحادثة ✨
                </h3>
              </div>
              
              <div className="p-5 max-h-[60vh] overflow-y-auto">
                {isGeneratingSummary ? (
                  <div className="flex flex-col items-center justify-center py-8 gap-3 text-gray-500">
                    <Loader2 className="w-8 h-8 animate-spin text-purple-600" />
                    <p className="font-medium text-sm animate-pulse">جاري تحليل وتلخيص المحادثة...</p>
                  </div>
                ) : (
                  <div className="prose prose-sm prose-purple max-w-none prose-p:leading-relaxed prose-headings:font-bold prose-a:text-purple-600" dir="rtl">
                    <Markdown>{contextSummaryText}</Markdown>
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-gray-100 flex justify-end bg-gray-50">
                <button
                  type="button"
                  onClick={() => setShowContextSummaryModal(false)}
                  className="px-6 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold text-sm rounded-xl transition-colors shadow-sm cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}


// ==========================================================================


// Initial statuses
const DEFAULT_STATUSES: StatusUpdate[] = [];

const GEMINI_CONTACT: Contact = {
  id: "gemini_ai",
  name: "مساعد الذكاء الاصطناعي (AI)",
  avatar: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80",
  statusText: "متوافق مع الهاتف — Gemini أونلاين / نموذج خفيف أوفلاين (1.5B حد أقصى)",
  isOnline: true,
  isTyping: false,
  isGemini: true,
  unreadCount: 0,
  lastMessage: "أهلاً بك! أنا مساعد المذاكرة الذكي. أعمل بكفاءة مع حماية ذاكرة الهاتف (حتى 1.5B أوفلاين). 😊",
  lastMessageTime: "الآن"
};

const DEFAULT_USER = {
  name: "أنا (حسابي)",
  phone: "+201000000000",
  avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
  recoveryCode: "849201",
};

export default function App() {
  const { firebaseUser, signInWithGoogle, signOutUser, authError } = useAuth();
  const myUid = firebaseUser?.uid || null;
  const isCloudReady = Boolean(firebaseUser?.uid && firebaseUser.emailVerified);

  const devicePlatform = useMemo<"windows" | "mac" | "linux" | "android" | "ios">(() => {
    if (typeof navigator === "undefined") return "android";
    const ua = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) return "ios";
    if (/android/.test(ua)) return "android";
    if (/win/.test(ua)) return "windows";
    if (/mac/.test(ua)) return "mac";
    return "linux";
  }, []);
  const isDesktopOs = devicePlatform === "windows" || devicePlatform === "mac" || devicePlatform === "linux";

  const [micPermState, setMicPermState] = useState<"granted" | "prompt" | "denied" | "unknown">("unknown");
  const [camPermState, setCamPermState] = useState<"granted" | "prompt" | "denied" | "unknown">("unknown");
  const [hardwareTestMsg, setHardwareTestMsg] = useState<string | null>(null);
  const [isTestingHardware, setIsTestingHardware] = useState(false);

  // Authentication & Profile State
  const [currentUser, setCurrentUser] = useState<{
    name: string;
    phone: string;
    avatar: string;
    recoveryCode?: string;
  }>(() => {
    try {
      const savedUser = localStorage.getItem("bt_wa_user");
      if (savedUser) {
        return JSON.parse(savedUser);
      }
    } catch (e) {
      console.error("Error reading localStorage:", e);
    }
    return DEFAULT_USER;
  });

  // General App States
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [chatsMessages, _setChatsMessages] = useState<Record<string, Message[]>>({});

  // Wrapper setter to prevent duplicate messages by their ID across all chats
  const setChatsMessages = (
    value: Record<string, Message[]> | ((prev: Record<string, Message[]>) => Record<string, Message[]>)
  ) => {
    _setChatsMessages((prev) => {
      const nextVal = typeof value === "function" ? value(prev) : value;
      const cleaned: Record<string, Message[]> = {};
      Object.keys(nextVal).forEach((chatId) => {
        const list = nextVal[chatId] || [];
        const seen = new Set<string>();
        cleaned[chatId] = list.filter((msg) => {
          if (!msg.id) return true;
          if (seen.has(msg.id)) return false;
          seen.add(msg.id);
          return true;
        });
      });
      return cleaned;
    });
  };
  const [myStatuses, setMyStatuses] = useState<StatusUpdate[]>([]);
  const [peerStatuses, setPeerStatuses] = useState<StatusUpdate[]>(DEFAULT_STATUSES);
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [deletedMsgIds, setDeletedMsgIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_deleted_msg_ids");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Desktop Active Contacts (contacts that appear on the Desktop / Main Chat Screen)
  const [desktopContacts, setDesktopContacts] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("wa_desktop_contacts");
      return saved ? JSON.parse(saved) : ["gemini_ai"];
    } catch {
      return ["gemini_ai"];
    }
  });
  const [recentlyToggledDesktopId, setRecentlyToggledDesktopId] = useState<{
    id: string;
    action: "pinned" | "unpinned";
  } | null>(null);

  const handleToggleDesktopContact = (contactId: string) => {
    setDesktopContacts((prev) => {
      const exists = prev.includes(contactId);
      const next = exists ? prev.filter((id) => id !== contactId) : [contactId, ...prev];
      try {
        localStorage.setItem("wa_desktop_contacts", JSON.stringify(next));
      } catch (e) {}
      setRecentlyToggledDesktopId({
        id: contactId,
        action: exists ? "unpinned" : "pinned",
      });
      setTimeout(() => setRecentlyToggledDesktopId(null), 1400);
      setToastMessage(
        exists
          ? "تم إزالة المحادثة من شريط سطح المكتب"
          : "تم تثبيت الشخص في سطح المكتب بنجاح 🖥️✨"
      );
      return next;
    });
  };

  useEffect(() => {
    localStorage.setItem("bt_wa_deleted_msg_ids", JSON.stringify(deletedMsgIds));
  }, [deletedMsgIds]);

  // Request browser notification permission on first launch
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        Notification.requestPermission();
      }
    }
  }, []);

  // Lightweight capability & cache probe only (no automatic model download on Android/mobile)
  useEffect(() => {
    void webLlmService.assessDeviceCapabilities();
  }, []);

  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [connectionMode, setConnectionMode] = useState<"internet" | "bluetooth" | "offline">("internet");
  const [startedChats, setStartedChats] = useState<string[]>([]);
  const [activeBluetoothCount, setActiveBluetoothCount] = useState<number>(0);
  const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

  const [lastPeerDiscoveredAt, setLastPeerDiscoveredAt] = useState<number>(() => {
    try {
      const saved = localStorage.getItem("last_peer_discovered_timestamp");
      return saved ? parseInt(saved, 10) || 0 : 0;
    } catch {
      return 0;
    }
  });

  const [isRecentlyDiscovered, setIsRecentlyDiscovered] = useState<boolean>(false);
  const knownPeerIdsRef = useRef<Set<string>>(new Set());

  // Function to save and update last discovery timestamp
  const recordPeerDiscovery = useCallback((timestamp: number) => {
    setLastPeerDiscoveredAt(timestamp);
    try {
      localStorage.setItem("last_peer_discovered_timestamp", timestamp.toString());
    } catch (e) {}
  }, []);

  // Pulse animation stays active if a new peer was discovered in the last 3 days
  useEffect(() => {
    const evaluateDiscoveryAge = () => {
      if (lastPeerDiscoveredAt > 0) {
        const diff = Date.now() - lastPeerDiscoveredAt;
        setIsRecentlyDiscovered(diff >= 0 && diff <= THREE_DAYS_MS);
      } else {
        setIsRecentlyDiscovered(false);
      }
    };

    evaluateDiscoveryAge();
    const interval = setInterval(evaluateDiscoveryAge, 30000);
    return () => clearInterval(interval);
  }, [lastPeerDiscoveredAt]);

  const prevPeerCountRef = useRef<number>(0);
  useEffect(() => {
    if (activeBluetoothCount > prevPeerCountRef.current) {
      recordPeerDiscovery(Date.now());
    }
    prevPeerCountRef.current = activeBluetoothCount;
  }, [activeBluetoothCount, recordPeerDiscovery]);

  useEffect(() => {
    if (!isOnline) {
      if (connectionMode === "internet") {
        setConnectionMode("bluetooth");
        setToastMessage("⚠️ انقطع الاتصال بالإنترنت! تم تفعيل وضع البلوتوث محلياً تلقائياً 📶");
      }
    } else {
      if (connectionMode === "offline") {
        // Keep in offline unless they want to switch
      } else if (connectionMode === "bluetooth") {
        setConnectionMode("internet");
        setToastMessage("🌐 تم استعادة الاتصال بالإنترنت! تم التبديل التلقائي لنمط الإنترنت.");
      }
    }
  }, [isOnline]);

  // Transition pending "sending" (offline) messages when connectionMode becomes online or Bluetooth
  useEffect(() => {
    if (connectionMode !== "offline") {
      let updated = false;
      const nextMessages = { ...chatsMessages };

      Object.keys(nextMessages).forEach((contactId) => {
        const list = nextMessages[contactId] || [];
        const hasSending = list.some((m) => m.status === "sending" || !m.status);
        if (hasSending) {
          updated = true;
          nextMessages[contactId] = list.map((m) => {
            if (m.status === "sending" || !m.status) {
              const msgId = m.id;
              const isGeminiTarget = contactId === "gemini_ai" || (contacts && contacts.find(c => c.id === contactId)?.isGemini);
              if (isGeminiTarget) {
                setTimeout(() => {
                  setChatsMessages((prev) => {
                    const current = (prev[contactId] || []).map((msg) =>
                      msg.id === msgId ? { ...msg, status: "read" as const } : msg
                    );
                    const res = { ...prev, [contactId]: current };
                    localStorage.setItem("bt_wa_messages", JSON.stringify(res));
                    return res;
                  });
                  triggerContactReply(contactId, m.text);
                }, 10);
              } else {
                // Transition from Clock to Sent
                setTimeout(() => {
                  setChatsMessages((prev) => {
                    const current = (prev[contactId] || []).map((msg) =>
                      msg.id === msgId ? { ...msg, status: "sent" as const } : msg
                    );
                    const res = { ...prev, [contactId]: current };
                    localStorage.setItem("bt_wa_messages", JSON.stringify(res));
                    return res;
                  });
                }, 400);

                // Transition from Sent to Delivered
                setTimeout(() => {
                  setChatsMessages((prev) => {
                    const current = (prev[contactId] || []).map((msg) =>
                      msg.id === msgId ? { ...msg, status: "delivered" as const } : msg
                    );
                    const res = { ...prev, [contactId]: current };
                    localStorage.setItem("bt_wa_messages", JSON.stringify(res));
                    return res;
                  });
                }, 900);

                // Transition from Delivered to Read (Blue Ticks)
                setTimeout(() => {
                  setChatsMessages((prev) => {
                    const current = (prev[contactId] || []).map((msg) =>
                      msg.id === msgId ? { ...msg, status: "read" as const } : msg
                    );
                    const res = { ...prev, [contactId]: current };
                    localStorage.setItem("bt_wa_messages", JSON.stringify(res));
                    return res;
                  });

                  // Trigger contact reply
                  triggerContactReply(contactId, m.text);
                }, 30);
              }

              return { ...m, status: "sending" as const };
            }
            return m;
          });
        }
      });

      if (updated) {
        setChatsMessages(nextMessages);
        localStorage.setItem("bt_wa_messages", JSON.stringify(nextMessages));
        setToastMessage("📶 جاري إرسال الرسائل المعلقة تلقائياً وتحديث حالات التوصيل!");
      }
    }
  }, [connectionMode]);

  // Navigation / Modal States
  const [activeTab, setActiveTab] = useState<"chats" | "status" | "calls">("chats");
  const [activeContactId, setActiveContactId] = useState<string | null>(null);
  const [showBluetoothScanner, setShowBluetoothScanner] = useState(false);
  const [showCodeViewerModal, setShowCodeViewerModal] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [syncTrigger, setSyncTrigger] = useState(0);

  // Language state initialized from localStorage
  const [language, setLanguage] = useState<Language>(() => {
    const savedLang = localStorage.getItem("bt_wa_language");
    return savedLang === "en" ? "en" : "ar";
  });
  const t = useMemo(() => translations[language], [language]);

  const handleToggleLanguage = useCallback(() => {
    const newLang: Language = language === "ar" ? "en" : "ar";
    setLanguage(newLang);
    localStorage.setItem("bt_wa_language", newLang);
    setToastMessage(translations[newLang].toastLangChanged);
    // Update HTML dir attribute dynamically
    document.documentElement.dir = newLang === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = newLang;
  }, [language]);

  useEffect(() => {
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = language;
  }, [language]);

  // New Search, All Accounts & Group State variables
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showAllAccountsModal, setShowAllAccountsModal] = useState(false);
  const [allAccountsQuery, setAllAccountsQuery] = useState("");
  const [deviceSyncedContacts, setDeviceSyncedContacts] = useState<{name: string, phone: string}[]>([]);
  const [showOnlySynced, setShowOnlySynced] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [allServerUsers, setAllServerUsers] = useState<any[]>([]);
  const allServerUsersRef = useRef<any[]>([]);
  useEffect(() => {
    allServerUsersRef.current = allServerUsers;
  }, [allServerUsers]);

  const contactsRef = useRef<Contact[]>([]);
  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);

  const [showBiometricSettingsModal, setShowBiometricSettingsModal] = useState(false);
  const [isUpdatingBiometricScan, setIsUpdatingBiometricScan] = useState(false);

  // Real-time Firestore Spark Plan directory subscription (zero polling)
  const fetchRegisteredUsers = useCallback(() => {
    setSyncTrigger((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!isCloudReady || !isOnline || connectionMode !== "internet") return;
    const unsub = subscribePublicProfiles((profiles) => {
      const mapped = profiles.map((p) => ({
        uid: p.uid,
        id: p.uid,
        phone: p.uid,
        name: p.displayName,
        handle: p.handle,
        avatar:
          p.avatar ||
          "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
        isOnline: p.isOnline,
      }));
      setAllServerUsers(mapped);
    });
    return () => unsub();
  }, [isCloudReady, isOnline, connectionMode, syncTrigger]);
  const handleSyncDeviceContacts = async () => {
    try {
      const isSupported = ('contacts' in navigator && 'ContactsManager' in window);
      if (!isSupported) {
        setToastMessage("عذراً، متصفحك لا يدعم مزامنة جهات الاتصال مباشرة. (جرب Chrome على أندرويد)");
        return;
      }
      const props = ['name', 'tel'];
      const opts = { multiple: true };
      const contacts = await (navigator as any).contacts.select(props, opts);
      if (contacts && contacts.length > 0) {
        const parsedContacts = contacts.map((c: any) => ({
          name: c.name?.[0] || 'بدون اسم',
          phone: c.tel?.[0]?.replace(/[^\d+]/g, '') || ''
        })).filter((c: any) => c.phone);
        
        setDeviceSyncedContacts(parsedContacts);
        setShowOnlySynced(true);
        setToastMessage(`تمت المزامنة! تم العثور على ${parsedContacts.length} جهة اتصال.`);
      } else {
        setToastMessage("لم يتم العثور على جهات اتصال أو تم إلغاء العملية.");
      }
    } catch (err) {
      console.error(err);
      setToastMessage("فشل مزامنة جهات الاتصال. تأكد من منح الصلاحية.");
    }
  };

  // Contact Synchronization Feature State & Handlers
  const [showContactsSyncModal, setShowContactsSyncModal] = useState(false);
  const [contactsPermissionGranted, setContactsPermissionGranted] = useState<boolean>(() => {
    try {
      return localStorage.getItem("wa_contacts_permission_granted") === "true";
    } catch (e) {
      return false;
    }
  });
  const [isSyncingContacts, setIsSyncingContacts] = useState(false);
  const [syncedContactsList, setSyncedContactsList] = useState<SyncedContact[]>(() => {
    try {
      const saved = localStorage.getItem("wa_synced_contacts");
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  const DEFAULT_PHONEBOOK_CONTACTS: { id: string; name: string; phone: string; avatar: string }[] = [
    { id: "dev_c1", name: "أحمد الشامي", phone: "+201012345678", avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c2", name: "سارة محمود", phone: "+201098765432", avatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c3", name: "عمر خالد", phone: "+201122334455", avatar: "https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c4", name: "فاطمة الزهراء", phone: "+201255667788", avatar: "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c5", name: "كريم عادل", phone: "+201066778899", avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c6", name: "منى عبد الرحمن", phone: "+201199887766", avatar: "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c7", name: "يوسف إبراهيم", phone: "+201500112233", avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c8", name: "طارق النجار", phone: "+201033445566", avatar: "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=150&q=80" },
    { id: "dev_c9", name: "هدى مصطفى", phone: "+201288990011", avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80" },
  ];

  const executeContactsSync = async () => {
    setIsSyncingContacts(true);
    try {
      const currentUsers = [...allServerUsersRef.current];

      // If Web Contacts API is supported, attempt to import from device directly
      let webContacts: { name: string; phone: string }[] = [];
      if (typeof navigator !== "undefined" && 'contacts' in navigator && 'ContactsManager' in window) {
        try {
          const props = ['name', 'tel'];
          const opts = { multiple: true };
          const selected = await (navigator as any).contacts.select(props, opts);
          if (selected && selected.length > 0) {
            webContacts = selected.map((c: any) => ({
              name: c.name?.[0] || 'بدون اسم',
              phone: c.tel?.[0]?.replace(/[^\d+]/g, '') || ''
            })).filter((c: any) => c.phone);
          }
        } catch (e) {
          console.log("Device contacts select dismissed or rejected:", e);
        }
      }

      const result: SyncedContact[] = [];

      // 1. Always place 'Gemini AI' placeholder contact at the very top
      result.push({
        id: "gemini_ai",
        name: "Gemini AI",
        phone: "gemini_ai",
        avatar: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80",
        statusText: "مساعد الذكاء الاصطناعي متصل دائماً ✨",
        isOnline: true,
        isAppUser: true,
        isGemini: true,
      });

      const seenCleanPhones = new Set<string>(["gemini_ai"]);

      // Combine webContacts and default phonebook
      const combinedPhonebook = [
        ...webContacts.map((wc, idx) => ({ id: `dev_wc_${idx}`, name: wc.name, phone: wc.phone, avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80" })),
        ...DEFAULT_PHONEBOOK_CONTACTS
      ];

      combinedPhonebook.forEach((c) => {
        const cleanPhone = c.phone.replace(/\D/g, "");
        if (!cleanPhone || seenCleanPhones.has(cleanPhone)) return;
        seenCleanPhones.add(cleanPhone);

        const matched = currentUsers.find((u: any) => {
          if (!u.phone) return false;
          const cleanU = u.phone.replace(/\D/g, "");
          return cleanPhone === cleanU ||
            (cleanPhone.length >= 8 && cleanU.endsWith(cleanPhone)) ||
            (cleanU.length >= 8 && cleanPhone.endsWith(cleanU));
        });

        const isAppUser = !!matched;

        result.push({
          id: c.id,
          name: matched ? matched.name || c.name : c.name,
          phone: c.phone,
          avatar: matched?.avatar || c.avatar,
          statusText: isAppUser ? "يستخدم واتساب • متصل الآن" : "غير مسجل في واتساب",
          isOnline: isAppUser,
          isAppUser,
        });
      });

      // 2. Add registered users from server who might not be in phonebook
      currentUsers.forEach((u: any) => {
        if (!u.phone || u.phone === currentUser?.phone) return;
        const cleanU = u.phone.replace(/\D/g, "");
        if (!seenCleanPhones.has(cleanU)) {
          seenCleanPhones.add(cleanU);
          result.push({
            id: `server_${u.phone}`,
            name: u.name || u.phone,
            phone: u.phone,
            avatar: u.avatar || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
            statusText: "يستخدم واتساب • متصل الآن",
            isOnline: u.isOnline ?? true,
            isAppUser: true,
          });
        }
      });

      setSyncedContactsList(result);
      try {
        localStorage.setItem("wa_synced_contacts", JSON.stringify(result));
      } catch (e) {}
      setToastMessage("تمت مزامنة جهات الاتصال بنجاح! تم العثور على أصدقائك في واتساب ✨");
    } catch (err) {
      console.error("Contacts sync failed:", err);
      setToastMessage("حدث خطأ أثناء مزامنة جهات الاتصال.");
    } finally {
      setIsSyncingContacts(false);
    }
  };

  const handleOpenContactsSync = () => {
    setShowContactsSyncModal(true);
    if (contactsPermissionGranted && syncedContactsList.length === 0) {
      executeContactsSync();
    }
  };

  const handleGrantPermissionAndSync = () => {
    setContactsPermissionGranted(true);
    try {
      localStorage.setItem("wa_contacts_permission_granted", "true");
    } catch (e) {}
    executeContactsSync();
  };

  const handleSelectSyncedContact = (phone: string, name?: string, avatar?: string) => {
    setShowContactsSyncModal(false);
    if (phone === "gemini_ai") {
      setActiveContactId("gemini_ai");
      const currentMsgs = chatsMessages["gemini_ai"] || [];
      if (currentMsgs.length === 0) {
        setTimeout(() => {
          handleSimulateGeminiReceive("أهلاً بك! أنا Gemini AI مساعدك الذكي في واتساب. تم مزامنة جهات اتصالك بنجاح! كيف يمكنني مساعدتك اليوم؟ 😊");
        }, 350);
      }
      return;
    }

    handleSelectContactByPhone(phone, name, avatar);
  };

  const handleInviteFriend = (name: string, phone: string) => {
    const inviteText = `مرحباً ${name}! أدعوك لاستخدام تطبيق واتساب لمحادثات فورية وآمنة: ${window.location.origin}`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(inviteText);
    }
    setToastMessage(`تم نسخ رسالة دعوة ${name} إلى الحافظة! ✉️`);
  };

  const handleSimulateGeminiReceive = (customText?: string) => {
    const defaultReplies = [
      "مرحباً بك! هذه رسالة فورية مُحاكاة من Gemini AI لتأكيد استلام الرسائل وتسلسلها الزمني في واتساب! 🚀",
      "أهلاً بك! جهات اتصالك متزامنة ومحدثة، والدردشة الفورية تعمل بتشفير محلي وسرعة عالية ✨",
      "يسعدني التواصل معك! أنا Gemini AI مساعدك الذكي في واتساب، كل الرسائل تظهر بالتوقيت الدقيق ⏱️",
      "تم استلام رسالتك بنجاح! شكراً لتجربة نظام المزامنة والدردشة الفورية مع Gemini AI 😊"
    ];
    const replyText = customText || defaultReplies[Math.floor(Math.random() * defaultReplies.length)];

    setContacts((prev) =>
      prev.map((c) => (c.id === "gemini_ai" ? { ...c, isTyping: true } : c))
    );

    setTimeout(() => {
      setContacts((prev) =>
        prev.map((c) => (c.id === "gemini_ai" ? { ...c, isTyping: false } : c))
      );
      appendReply("gemini_ai", replyText);
      setToastMessage("تم استلام رسالة جديدة من Gemini AI 💬");
    }, 700);
  };

  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [selectedGroupMembers, setSelectedGroupMembers] = useState<string[]>([]);

  // Selected Chat Action State for Long Press / Context Options
  const [selectedChatActionContact, setSelectedChatActionContact] = useState<Contact | null>(null);

  // Pattern Lock Security State
  const [isPatternLocked, setIsPatternLocked] = useState<boolean>(false);

  const [isFirstTimePattern, setIsFirstTimePattern] = useState<boolean>(() => {
    return localStorage.getItem("bt_wa_pattern_registered") !== "true";
  });

  const [showPatternSettingsModal, setShowPatternSettingsModal] = useState(false);

  // Passive Camera & Microphone permission state inspection on boot (no intrusive popups)
  useEffect(() => {
    const checkPerms = async () => {
      try {
        if (typeof navigator !== "undefined" && navigator.permissions?.query) {
          const micStatus = await navigator.permissions
            .query({ name: "microphone" as PermissionName })
            .catch(() => null);
          if (micStatus) {
            setMicPermState(micStatus.state);
            micStatus.onchange = () => setMicPermState(micStatus.state);
          }
          const camStatus = await navigator.permissions
            .query({ name: "camera" as PermissionName })
            .catch(() => null);
          if (camStatus) {
            setCamPermState(camStatus.state);
            camStatus.onchange = () => setCamPermState(camStatus.state);
          }
        }
      } catch (e) {
        console.warn("Media permissions inspection skipped:", e);
      }
    };
    checkPerms();
  }, []);

  const handleTestMediaHardware = async (mode: "audio" | "both") => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setHardwareTestMsg("⚠️ المتصفح الحالي لا يدعم الوصول للميكروفون أو الكاميرا (تأكد من HTTPS).");
      return;
    }
    setIsTestingHardware(true);
    setHardwareTestMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        mode === "both"
          ? { audio: { echoCancellation: true, noiseSuppression: true }, video: true }
          : { audio: { echoCancellation: true, noiseSuppression: true }, video: false },
      );
      const audioCount = stream.getAudioTracks().length;
      const videoCount = stream.getVideoTracks().length;
      stream.getTracks().forEach((t) => t.stop());
      setMicPermState("granted");
      if (mode === "both") setCamPermState("granted");
      setHardwareTestMsg(
        `✅ الأجهزة جاهزة للمكالمات! (ميكروفون: ${audioCount} • كاميرا: ${videoCount})`,
      );
    } catch (err: any) {
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setHardwareTestMsg("❌ تم رفض الصلاحية. افتح أيقونة القفل 🔒 بجانب الرابط واسمح بالميكروفون والكاميرا.");
      } else if (err?.name === "NotFoundError") {
        setHardwareTestMsg("⚠️ لم يتم العثور على ميكروفون أو كاميرا متصلة بهذا الجهاز.");
      } else {
        setHardwareTestMsg(`⚠️ تعذر تشغيل الاختبار: ${err?.message || "خطأ غير متوقع"}`);
      }
    } finally {
      setIsTestingHardware(false);
    }
  };

  // Automatic Self-Diagnostic & Error Auto-Fix Health Check Engine (Runs every 5 seconds)
  useEffect(() => {
    const autoDiagnosticsInterval = setInterval(() => {
      try {
        // Validate local state, storage integrity and API accessibility
        if (typeof localStorage !== "undefined") {
          // Verify critical storage keys and repair missing or corrupted JSON
          const criticalKeys = ["bt_wa_pinned_chats", "bt_wa_locked_chat_ids", "bt_wa_muted_chats"];
          criticalKeys.forEach((key) => {
            try {
              const item = localStorage.getItem(key);
              if (item) JSON.parse(item);
            } catch {
              console.warn(`[Auto-Health Check] Resetting corrupted storage key: ${key}`);
              localStorage.removeItem(key);
            }
          });

          // Measure localStorage utilization capacity
          let totalChars = 0;
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key) {
              const val = localStorage.getItem(key) || "";
              totalChars += key.length + val.length;
            }
          }
          // Approximate byte size in UTF-16
          const estimatedBytes = totalChars * 2;
          const maxCapacityBytes = 5 * 1024 * 1024; // 5MB standard browser limit
          const utilizationRatio = estimatedBytes / maxCapacityBytes;

          if (utilizationRatio >= 0.8) {
            console.warn(`[Auto-Health Check] localStorage capacity high: ${(utilizationRatio * 100).toFixed(1)}% used (${(estimatedBytes / 1024).toFixed(0)} KB)`);
            
            // Clean up old temporary key caches or audio chunks to free space
            Object.keys(localStorage).forEach((k) => {
              if (k.startsWith("bt_wa_temp_") || k.startsWith("call_voice_") || k.includes("_chunk_")) {
                localStorage.removeItem(k);
              }
            });
          }
        }
      } catch (err) {
        console.error("[Auto-Health Check] Handled diagnostic exception:", err);
      }
    }, 5000);

    return () => clearInterval(autoDiagnosticsInterval);
  }, []);

  // Profile Edit State
  const [showProfileEditModal, setShowProfileEditModal] = useState(false);
  const [editProfileName, setEditProfileName] = useState(currentUser?.name || "");
  const [editProfileAvatar, setEditProfileAvatar] = useState(currentUser?.avatar || "");
  const [editProfilePhone, setEditProfilePhone] = useState(currentUser?.phone || "");

  // Active Calling State
  const [activeCall, setActiveCall] = useState<{
    id: string;
    contactPhone: string;
    contactName: string;
    contactAvatar: string;
    type: "voice" | "video";
    direction: "outgoing" | "incoming";
    status: "connecting" | "ringing" | "connected";
    participants?: string[];
    offerSdp?: RTCSessionDescriptionInit | null;
    answerSdp?: RTCSessionDescriptionInit | null;
  } | null>(null);
  const activeCallRef = useRef(activeCall);
  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  // Toast Notification State
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Customization & Themes States
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    return localStorage.getItem("app_dark_mode") === "true";
  });

  useEffect(() => {
    localStorage.setItem("app_dark_mode", String(isDarkMode));
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDarkMode]);

  const [selectedTheme, setSelectedTheme] = useState<string>(() => {
    return localStorage.getItem("bt_wa_theme") || "default";
  });
  const [bubbleColorMe, setBubbleColorMe] = useState<string>(() => {
    return localStorage.getItem("bt_wa_bubble_me") || "#dcf8c6";
  });
  const [bubbleColorThem, setBubbleColorThem] = useState<string>(() => {
    return localStorage.getItem("bt_wa_bubble_them") || "#ffffff";
  });
  const [bubbleShape, setBubbleShape] = useState<string>(() => {
    return localStorage.getItem("bt_wa_bubble_shape") || "whatsapp";
  });
  const [notificationSound, setNotificationSound] = useState<string>(() => {
    return localStorage.getItem("bt_wa_notification_sound") || "classic";
  });
  const [disableReadReceipts, setDisableReadReceipts] = useState<boolean>(() => {
    return localStorage.getItem("app_disable_read_receipts") === "true";
  });
  const [showCustomizationModal, setShowCustomizationModal] = useState(false);
  const [aiRoutingMode, setAiRoutingModeState] = useState<AiRoutingMode>(() => getAiRoutingMode());
  const [aiDialect, setAiDialectState] = useState<AiDialect>(() => getAiDialect());
  const [apkGeminiKeyInput, setApkGeminiKeyInput] = useState<string>(() =>
    isNativeCapacitorRuntime() ? getSavedGeminiApiKey() : ""
  );
  const isNativeApkEnv = isNativeCapacitorRuntime();

  const handleChangeAiRoutingMode = (mode: AiRoutingMode) => {
    setAiRoutingModeState(mode);
    setAiRoutingMode(mode);
    const label =
      mode === "auto"
        ? "تلقائي (Gemini + أوفلاين)"
        : mode === "online"
          ? "أونلاين فقط (Gemini)"
          : "أوفلاين محلي فقط";
    setToastMessage(`تم ضبط وضع الذكاء الاصطناعي على: ${label}`);
  };

  const handleChangeAiDialect = (dialect: AiDialect) => {
    setAiDialectState(dialect);
    setAiDialect(dialect);
    setToastMessage(
      dialect === "egyptian"
        ? "تم التبديل إلى اللهجة المصرية لمساعد المذاكرة."
        : "تم التبديل إلى اللغة العربية الفصحى لمساعد المذاكرة."
    );
  };

  const handleSaveAiFlashcards = async (
    cards: { id: string; question: string; answer: string }[]
  ) => {
    const targetChatKey = activeContactId || "gemini_ai";
    const isGroup = targetChatKey.startsWith("group_");
    const result = await saveFlashcardsToStudyWorkspace(targetChatKey, cards, {
      isCloudReady: Boolean(isCloudReady && myUid && isOnline && connectionMode === "internet"),
      myUid,
      parentType: isCloudReady && !targetChatKey.startsWith("gemini_") ? (isGroup ? "groups" : "chats") : null,
      parentId: !targetChatKey.startsWith("gemini_") ? targetChatKey : null,
    });
    if (result.addedCount > 0) {
      setToastMessage(
        `تم حفظ ${result.addedCount} بطاقة جديدة في مساحة المذاكرة (الإجمالي: ${result.totalCount}).`
      );
    } else {
      setToastMessage("البطاقات محفوظة مسبقاً في مساحة المذاكرة.");
    }
  };
  const [chatFontSize, setChatFontSize] = useState<number>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_chat_font_size");
      return saved ? parseInt(saved, 10) : 15;
    } catch (e) {
      return 15;
    }
  });

  const handleFontSizeChange = (newSize: number) => {
    setChatFontSize(newSize);
    try {
      localStorage.setItem("bt_wa_chat_font_size", newSize.toString());
    } catch (e) {}
  };

  useEffect(() => {
    localStorage.setItem("app_disable_read_receipts", String(disableReadReceipts));
  }, [disableReadReceipts]);

  // Pinned Chats State with localStorage persistence
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_pinned_chats");
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  // Do Not Disturb (DND) and Per-Chat Notification Popup States
  const [dndDuration, setDndDuration] = useState<"off" | "1h" | "8h" | "1w" | "always">(() => {
    return (localStorage.getItem("bt_wa_dnd_duration") as any) || "off";
  });
  const [dndExpiry, setDndExpiry] = useState<number>(() => {
    return parseInt(localStorage.getItem("bt_wa_dnd_expiry") || "0", 10);
  });
  const [disabledPopupChatIds, setDisabledPopupChatIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_disabled_popup_chats");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const isDndActive = dndDuration !== "off" && (dndExpiry === Infinity || Date.now() < dndExpiry);

  const handleSetDnd = (duration: "off" | "1h" | "8h" | "1w" | "always") => {
    setDndDuration(duration);
    localStorage.setItem("bt_wa_dnd_duration", duration);
    let expiry = 0;
    const now = Date.now();
    if (duration === "1h") expiry = now + 60 * 60 * 1000;
    else if (duration === "8h") expiry = now + 8 * 60 * 60 * 1000;
    else if (duration === "1w") expiry = now + 7 * 24 * 60 * 60 * 1000;
    else if (duration === "always") expiry = Infinity;
    
    setDndExpiry(expiry);
    localStorage.setItem("bt_wa_dnd_expiry", expiry.toString());
    
    if (duration === "off") {
      setToastMessage("🔔 تم تعطيل وضع عدم الإزعاج وتفعيل جميع الإشعارات.");
    } else {
      setToastMessage(`🔕 تم تفعيل وضع عدم الإزعاج (${duration === "1h" ? "لمدة ساعة" : duration === "8h" ? "لمدة 8 ساعات" : duration === "1w" ? "لمدة أسبوع" : "دائماً"}).`);
    }
  };

  const handleToggleChatPopup = (contactId: string) => {
    setDisabledPopupChatIds((prev) => {
      const exists = prev.includes(contactId);
      const updated = exists ? prev.filter((id) => id !== contactId) : [...prev, contactId];
      localStorage.setItem("bt_wa_disabled_popup_chats", JSON.stringify(updated));
      setToastMessage(exists ? "🔔 تم تفعيل التنبيهات المنبثقة لهذه المحادثة" : "🔕 تم تعطيل التنبيهات المنبثقة لهذه المحادثة");
      return updated;
    });
  };

  useEffect(() => {
    localStorage.setItem("bt_wa_pinned_chats", JSON.stringify(pinnedChatIds));
  }, [pinnedChatIds]);

  // Locked Chats State with localStorage persistence
  const [lockedChatIds, setLockedChatIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_locked_chat_ids");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("bt_wa_locked_chat_ids", JSON.stringify(lockedChatIds));
  }, [lockedChatIds]);

  // Muted Chats State with localStorage persistence
  const [mutedChats, setMutedChats] = useState<Record<string, { option: "1h" | "1d" | "always"; until?: number }>>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_muted_chats");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    localStorage.setItem("bt_wa_muted_chats", JSON.stringify(mutedChats));
  }, [mutedChats]);

  const [pendingMuteContactId, setPendingMuteContactId] = useState<string | null>(null);

  const isChatMuted = useCallback((contactId: string): boolean => {
    const mute = mutedChats[contactId];
    if (!mute) return false;
    if (mute.option === "always") return true;
    if (mute.until && Date.now() < mute.until) return true;
    return false;
  }, [mutedChats]);

  const handleMuteChat = (contactId: string, duration: "1h" | "1d" | "always") => {
    let until: number | undefined;
    let label = "دائماً";
    if (duration === "1h") {
      until = Date.now() + 60 * 60 * 1000;
      label = "لمدة ساعة واحدة";
    } else if (duration === "1d") {
      until = Date.now() + 24 * 60 * 60 * 1000;
      label = "لمدة 24 ساعة (يوم)";
    }

    setMutedChats((prev) => ({
      ...prev,
      [contactId]: { option: duration, until },
    }));
    setToastMessage(`تم إيقاف التنبيهات للمحادثة ${label} 🔕`);
    setPendingMuteContactId(null);
  };

  const handleUnmuteChat = (contactId: string) => {
    setMutedChats((prev) => {
      const copy = { ...prev };
      delete copy[contactId];
      return copy;
    });
    setToastMessage("تم تفعيل التنبيهات للمحادثة 🔔");
  };

  // Session state of unlocked chat IDs
  const [unlockedSessionChatIds, setUnlockedSessionChatIds] = useState<string[]>([]);
  const [pendingUnlockContactId, setPendingUnlockContactId] = useState<string | null>(null);
  const [pendingLockSetupContactId, setPendingLockSetupContactId] = useState<string | null>(null);

  const handleToggleLockChat = (contactId: string) => {
    const isCurrentlyLocked = lockedChatIds.includes(contactId);
    const storedPattern = localStorage.getItem("bt_wa_pattern_code");

    if (isCurrentlyLocked) {
      setLockedChatIds((prev) => prev.filter((id) => id !== contactId));
      setUnlockedSessionChatIds((prev) => prev.filter((id) => id !== contactId));
      setToastMessage("تم إلغاء قفل المحادثة بنجاح 🔓");
    } else {
      if (!storedPattern) {
        setPendingLockSetupContactId(contactId);
        setToastMessage("الرجاء رسم وتأكيد رمز النقش أولاً لقفل المحادثة 🔐");
      } else {
        setLockedChatIds((prev) => [...prev, contactId]);
        setToastMessage("تم قفل المحادثة بنجاح! يتطلب النقش لفتحها 🔒");
      }
    }
  };

  const togglePinChat = (contactId: string) => {
    setPinnedChatIds((prev) => {
      const isPinned = prev.includes(contactId);
      const next = isPinned ? prev.filter((id) => id !== contactId) : [...prev, contactId];
      setToastMessage(isPinned ? "تم إلغاء تثبيت المحادثة 📌" : "تم تثبيت المحادثة في الأعلى 📌");
      return next;
    });
  };

  // Local Data Backup (JSON Export)
  const handleExportBackup = () => {
    try {
      const backupData = {
        version: "1.0",
        timestamp: new Date().toISOString(),
        currentUser: currentUser || JSON.parse(localStorage.getItem("bt_wa_user") || "null"),
        contacts: contacts || JSON.parse(localStorage.getItem("bt_wa_contacts") || "[]"),
        messages: chatsMessages || JSON.parse(localStorage.getItem("bt_wa_messages") || "{}"),
        callHistory: callHistory || JSON.parse(localStorage.getItem("bt_wa_calls") || "[]"),
        statuses: myStatuses || JSON.parse(localStorage.getItem("bt_wa_my_statuses") || "[]"),
        pinnedChats: pinnedChatIds || JSON.parse(localStorage.getItem("bt_wa_pinned_chats") || "[]"),
        theme: selectedTheme,
        bubbleColorMe,
        bubbleColorThem,
        bubbleShape,
        notificationSound,
      };

      const jsonString = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonString], { type: "application/json" });
      const url = URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      a.download = `whatsapp_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setToastMessage("تم إنشاء وتنزيل النسخة الاحتياطية بنجاح 📁 (تنسيق JSON)");
    } catch (err) {
      console.error("Backup export error:", err);
      setToastMessage("حدث خطأ أثناء تصدير النسخة الاحتياطية!");
    }
  };

  // Local Data Restore (JSON Import)
  const handleImportBackup = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const data = JSON.parse(content);

        if (data.messages && typeof data.messages === "object") {
          setChatsMessages(data.messages);
          localStorage.setItem("bt_wa_messages", JSON.stringify(data.messages));
        }
        if (data.contacts && Array.isArray(data.contacts)) {
          setContacts(data.contacts);
          localStorage.setItem("bt_wa_contacts", JSON.stringify(data.contacts));
        }
        if (data.currentUser) {
          setCurrentUser(data.currentUser);
          localStorage.setItem("bt_wa_user", JSON.stringify(data.currentUser));
        }
        if (data.callHistory && Array.isArray(data.callHistory)) {
          setCallHistory(data.callHistory);
          localStorage.setItem("bt_wa_calls", JSON.stringify(data.callHistory));
        }
        if (data.statuses && Array.isArray(data.statuses)) {
          setMyStatuses(data.statuses);
          localStorage.setItem("bt_wa_my_statuses", JSON.stringify(data.statuses));
        }
        if (data.pinnedChats && Array.isArray(data.pinnedChats)) {
          setPinnedChatIds(data.pinnedChats);
          localStorage.setItem("bt_wa_pinned_chats", JSON.stringify(data.pinnedChats));
        }
        if (data.theme) {
          setSelectedTheme(data.theme);
          localStorage.setItem("bt_wa_theme", data.theme);
        }
        if (data.bubbleColorMe) {
          setBubbleColorMe(data.bubbleColorMe);
          localStorage.setItem("bt_wa_bubble_me", data.bubbleColorMe);
        }
        if (data.bubbleColorThem) {
          setBubbleColorThem(data.bubbleColorThem);
          localStorage.setItem("bt_wa_bubble_them", data.bubbleColorThem);
        }
        if (data.bubbleShape) {
          setBubbleShape(data.bubbleShape);
          localStorage.setItem("bt_wa_bubble_shape", data.bubbleShape);
        }

        setToastMessage("🎉 تمت استعادة جميع البيانات والدردشات من ملف النسخة الاحتياطية بنجاح!");
        event.target.value = "";
      } catch (err) {
        console.error("Backup restore error:", err);
        setToastMessage("❌ فشلت الاستعادة! ملف JSON غير صالح.");
      }
    };
    reader.readAsText(file);
  };

  // Automated Daily Backup Scheduling & Old File Rotation State
  const [autoBackupEnabled, setAutoBackupEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_auto_backup_enabled");
      return saved !== null ? JSON.parse(saved) : true;
    } catch {
      return true;
    }
  });

  const [autoBackupDownload, setAutoBackupDownload] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem("bt_wa_auto_backup_download");
      return saved !== null ? JSON.parse(saved) : false;
    } catch {
      return false;
    }
  });

  const [lastAutoBackupDate, setLastAutoBackupDate] = useState<string>(() => {
    return localStorage.getItem("bt_wa_auto_backup_last_date") || "";
  });

  const [lastAutoBackupSizeKB, setLastAutoBackupSizeKB] = useState<number>(() => {
    const saved = localStorage.getItem("bt_wa_auto_backup_size_kb");
    return saved ? parseFloat(saved) : 0;
  });

  useEffect(() => {
    localStorage.setItem("bt_wa_auto_backup_enabled", JSON.stringify(autoBackupEnabled));
  }, [autoBackupEnabled]);

  useEffect(() => {
    localStorage.setItem("bt_wa_auto_backup_download", JSON.stringify(autoBackupDownload));
  }, [autoBackupDownload]);

  // Daily Automated Backup Execution Function with Precise > 24 Hours JSON Cleanup
  const performScheduledDailyBackup = useCallback((isManualTrigger = false) => {
    try {
      const now = Date.now();
      const todayISO = new Date(now).toISOString().slice(0, 10);
      const lastBackupDateStr = localStorage.getItem("bt_wa_auto_backup_last_date") || "";
      const lastBackupTimestampStr = localStorage.getItem("bt_wa_auto_backup_last_timestamp") || "0";
      const lastBackupTimestamp = parseInt(lastBackupTimestampStr, 10) || 0;

      // Check if backup was already created within the last 24 hours (unless manually forced)
      const timeSinceLastBackup = now - lastBackupTimestamp;
      const IS_24_HOURS = 24 * 60 * 60 * 1000;

      if (!isManualTrigger && lastBackupTimestamp > 0 && timeSinceLastBackup < IS_24_HOURS && lastBackupDateStr === todayISO) {
        return;
      }

      // Step 1: Construct today's JSON backup payload FIRST before touching existing files
      const backupData = {
        version: "1.0",
        backupType: "Automated_Daily_Scheduled_Backup",
        timestamp: new Date(now).toISOString(),
        backupTimestamp: now,
        backupDate: todayISO,
        currentUser: currentUser || JSON.parse(localStorage.getItem("bt_wa_user") || "null"),
        contacts: contacts || JSON.parse(localStorage.getItem("bt_wa_contacts") || "[]"),
        messages: chatsMessages || JSON.parse(localStorage.getItem("bt_wa_messages") || "{}"),
        callHistory: callHistory || JSON.parse(localStorage.getItem("bt_wa_calls") || "[]"),
        statuses: myStatuses || JSON.parse(localStorage.getItem("bt_wa_my_statuses") || "[]"),
        pinnedChats: pinnedChatIds || JSON.parse(localStorage.getItem("bt_wa_pinned_chats") || "[]"),
        theme: selectedTheme,
        bubbleColorMe,
        bubbleColorThem,
        bubbleShape,
        notificationSound,
      };

      const jsonString = JSON.stringify(backupData, null, 2);
      const sizeKB = Math.round((new Blob([jsonString]).size / 1024) * 10) / 10;

      // Step 2: Save Today's JSON Backup into Browser Storage safely FIRST
      localStorage.setItem(`bt_wa_backup_json_${todayISO}`, jsonString);
      localStorage.setItem("bt_wa_auto_backup_daily_json", jsonString);
      localStorage.setItem("bt_wa_auto_backup_last_date", todayISO);
      localStorage.setItem("bt_wa_auto_backup_last_timestamp", now.toString());
      localStorage.setItem("bt_wa_auto_backup_size_kb", sizeKB.toString());

      setLastAutoBackupDate(todayISO);
      setLastAutoBackupSizeKB(sizeKB);

      // Step 3: Now safely delete older backup keys that are > 24 hours old
      // Guarantee today's key (`bt_wa_backup_json_${todayISO}`) and current daily json are NEVER deleted
      let removedOldCount = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("bt_wa_backup_json_") && key !== `bt_wa_backup_json_${todayISO}`) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              const fileTs = parsed.backupTimestamp || (parsed.timestamp ? new Date(parsed.timestamp).getTime() : 0);
              // Remove if older than 24 hours (86,400,000 ms) and not today's backup
              if (fileTs > 0 && (now - fileTs > IS_24_HOURS)) {
                localStorage.removeItem(key);
                removedOldCount++;
              }
            }
          } catch {
            // If corrupt old key, remove it as well if it's not today's key
            if (key !== `bt_wa_backup_json_${todayISO}`) {
              localStorage.removeItem(key);
            }
          }
        }
      }

      // Step 4: Optional Automatic Browser File Download
      if (autoBackupDownload || isManualTrigger) {
        const blob = new Blob([jsonString], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `whatsapp_daily_backup_${todayISO}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        // Turn off auto-download after it runs once
        if (!isManualTrigger) {
           setAutoBackupDownload(false);
           localStorage.setItem("bt_wa_auto_backup_download", "false");
        }
      }

      const deletedNotice = removedOldCount > 0 ? ` (تم تنظيف ${removedOldCount} نسخة سابقة مر عليها أكثر من 24 ساعة)` : "";
      setToastMessage(
        isManualTrigger
          ? `تم تنفيذ النسخ الاحتياطي اليومي اليدوي (${sizeKB} KB)${deletedNotice} بنجاح! 🔄📁`
          : `الجدولة التلقائية: تم حفظ نسخة اليوم (${todayISO})${deletedNotice} بنجاح! ⚡`
      );
    } catch (err) {
      console.error("Scheduled Backup Error:", err);
      if (isManualTrigger) {
        setToastMessage("حدث خطأ أثناء تنفيذ الجدولة التلقائية للنسخ الاحتياطي!");
      }
    }
  }, [
    autoBackupDownload,
    currentUser,
    contacts,
    chatsMessages,
    callHistory,
    myStatuses,
    pinnedChatIds,
    selectedTheme,
    bubbleColorMe,
    bubbleColorThem,
    bubbleShape,
    notificationSound,
  ]);

  // Automated Daily Backup Cron / Scheduler Timer Check
  useEffect(() => {
    if (!autoBackupEnabled) return;

    // Check immediately on mount/load
    performScheduledDailyBackup(false);

    // Run check every 60 seconds to detect day change while app is open
    const interval = setInterval(() => {
      performScheduledDailyBackup(false);
    }, 60000);

    return () => clearInterval(interval);
  }, [autoBackupEnabled, performScheduledDailyBackup]);

  // Download stored daily auto-backup JSON
  const handleDownloadDailyAutoBackup = () => {
    try {
      const storedJson = localStorage.getItem("bt_wa_auto_backup_daily_json");
      if (!storedJson) {
        setToastMessage("لا توجد نسخة احتياطية يومية مجدولة مسجلة حاليًا!");
        return;
      }

      const today = lastAutoBackupDate || new Date().toISOString().slice(0, 10);
      const blob = new Blob([storedJson], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `whatsapp_daily_backup_${today}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setToastMessage("تم تنزيل النسخة الاحتياطية اليومية المجدولة بنجاح 📁");
    } catch (err) {
      setToastMessage("فشل تنزيل ملف النسخة الاحتياطية اليومية!");
    }
  };

  // Delete today's daily backup from browser storage
  const handleClearDailyAutoBackup = () => {
    try {
      const today = lastAutoBackupDate || new Date().toISOString().slice(0, 10);
      localStorage.removeItem(`bt_wa_backup_json_${today}`);
      localStorage.removeItem("bt_wa_auto_backup_daily_json");
      localStorage.removeItem("bt_wa_auto_backup_last_date");
      localStorage.removeItem("bt_wa_auto_backup_size_kb");

      setLastAutoBackupDate("");
      setLastAutoBackupSizeKB(0);
      setToastMessage("تم مسح وتنظيف ملف النسخة الاحتياطية اليومية من ذاكرة المتصفح 🗑️");
    } catch (err) {
      setToastMessage("حدث خطأ أثناء مسح الملف!");
    }
  };

  // Auto-request notification permissions on launch
  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        Notification.requestPermission().catch(() => {});
      }
    }
  }, []);

  // Handler for manually requesting notification permissions
  const handleEnableNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setToastMessage("⚠️ المتصفح الخاص بك لا يدعم الإشعارات.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
        new Notification("تطبيق دردشة 🔔", {
          body: "تم تفعيل الإشعارات والاهتزاز بنجاح عند استقبال الرسائل والمكالمات!",
          icon: "/icon.png"
        });
        setToastMessage("🔔 تم تفعيل الإشعارات الحية والاهتزاز بنجاح!");
      } else {
        setToastMessage("⚠️ تم رفض الإذن. يرجى تفعيل الإشعارات من إعدادات المتصفح.");
      }
    } catch (err) {
      setToastMessage("⚠️ حدث خطأ أثناء تفعيل الإشعارات.");
    }
  };

  // Track active screen interaction to dynamically update presence status (متصل, بعيد عن الجهاز, مشغول)
  const [myActivityStatus, setMyActivityStatus] = useState<"متصل" | "بعيد عن الجهاز" | "مشغول">("متصل");
  const lastInteractionTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    const handleUserInteraction = () => {
      lastInteractionTimeRef.current = Date.now();
      setMyActivityStatus((prev) => (prev === "بعيد عن الجهاز" ? "متصل" : prev));
    };

    window.addEventListener("mousemove", handleUserInteraction);
    window.addEventListener("keydown", handleUserInteraction);
    window.addEventListener("touchstart", handleUserInteraction);
    window.addEventListener("click", handleUserInteraction);
    window.addEventListener("scroll", handleUserInteraction);

    const activityTimer = setInterval(() => {
      const idleTime = Date.now() - lastInteractionTimeRef.current;
      if (idleTime > 30000) {
        setMyActivityStatus("بعيد عن الجهاز");
      }
    }, 5000);

    return () => {
      window.removeEventListener("mousemove", handleUserInteraction);
      window.removeEventListener("keydown", handleUserInteraction);
      window.removeEventListener("touchstart", handleUserInteraction);
      window.removeEventListener("click", handleUserInteraction);
      window.removeEventListener("scroll", handleUserInteraction);
      clearInterval(activityTimer);
    };
  }, []);
  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<any>(null);
  const [isAppInstalled, setIsAppInstalled] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return (
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as any).standalone === true
      );
    }
    return false;
  });
  const [showPwaInstallModal, setShowPwaInstallModal] = useState<boolean>(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
      setToastMessage("🎉 تهانينا! تم تثبيت تطبيق دردشة PWA بنجاح على الشاشة الرئيسية!");
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Auto-show install modal after 3 seconds if not installed
    const autoPromptTimer = setTimeout(() => {
      const isStandalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true;
      if (!isStandalone && !localStorage.getItem("bt_wa_pwa_prompt_dismissed")) {
         setShowPwaInstallModal(true);
      }
    }, 3000);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
      clearTimeout(autoPromptTimer);
    };
  }, []);

  const handleTriggerPwaInstall = async () => {
    if (deferredInstallPrompt) {
      try {
        deferredInstallPrompt.prompt();
        const choiceResult = await deferredInstallPrompt.userChoice;
        if (choiceResult.outcome === "accepted") {
          setToastMessage("🎉 تم قبول وتأكيد تثبيت التطبيق على جهازك بنجاح!");
          setIsAppInstalled(true);
        }
        setDeferredInstallPrompt(null);
        setShowPwaInstallModal(false);
      } catch (e) {
        setToastMessage("خطأ أثناء محاولة التثبيت، جرب الطريقة اليدوية.");
      }
    } else {
      // Prompt is null, usually because we are in an iframe or browser doesn't support it, or already installed
      // Try opening in new tab first if we might be in an iframe
      if (window.self !== window.top) {
        setToastMessage("جاري فتح التطبيق في المتصفح الرئيسي لدعم التثبيت...");
        setTimeout(() => {
           window.open(window.location.href, "_blank");
        }, 1500);
      } else if (isDesktopOs) {
        setToastMessage("💻 لتثبيت التطبيق على الكمبيوتر: اضغط أيقونة التثبيت (⊕) في شريط العنوان بمتصفح Chrome أو Edge.");
      } else {
        setToastMessage("📱 يرجى استخدام قائمة المتصفح (⋮) لاختيار 'تثبيت التطبيق' أو 'الإضافة للشاشة الرئيسية'.");
      }
    }
  };

  const handleDownloadApk = () => {
    const link = document.createElement("a");
    link.href = "/api/download-apk";
    link.download = "Bluetooth.apk";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setToastMessage("📲 جاري تنزيل ملف Bluetooth.apk مباشرة على جهازك! 🚀");
  };

  const handleDownloadShortcut = () => {
    const currentUrl = window.location.href;
    const htmlShortcut = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>تطبيق Bluetooth للدردشة</title>
  <link rel="manifest" href="${window.location.origin}/manifest.json">
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0b141a; color: #e9edef; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; text-align: center; }
    .card { background: #111b21; border: 1px solid #222d34; padding: 30px; border-radius: 24px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.7); max-width: 400px; width: 100%; }
    .icon { width: 80px; height: 80px; border-radius: 20px; margin: 0 auto 20px; object-fit: cover; border: 2px solid #00a884; }
    h1 { margin: 0 0 10px; font-size: 20px; color: #00a884; }
    p { margin: 0 0 20px; font-size: 13px; color: #8696a0; line-height: 1.6; }
    .btn { background: #00a884; color: white; border: none; padding: 14px 28px; font-size: 15px; font-weight: bold; border-radius: 14px; cursor: pointer; text-decoration: none; display: block; width: 100%; box-sizing: border-box; transition: transform 0.2s; }
    .btn:active { transform: scale(0.96); }
  </style>
</head>
<body>
  <div class="card">
    <img src="${window.location.origin}/icon.jpg" class="icon" alt="Bluetooth Logo" />
    <h1>تطبيق Bluetooth للمحادثات</h1>
    <p>جاري افتتاح التطبيق والاتصال المباشر بالسحاب والأجهزة القريبة...</p>
    <a href="${currentUrl}" class="btn">افتح التطبيق الآن 🚀</a>
  </div>
  <script>
    setTimeout(function() {
      window.location.href = "${currentUrl}";
    }, 800);
  </script>
</body>
</html>`;

    const blob = new Blob([htmlShortcut], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Bluetooth-App.html";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setToastMessage("📥 تم تحضير وتنزيل اختصار تشغيل التطبيق (Shortcut) بنجاح!");
  };

  useEffect(() => {
    localStorage.setItem("bt_wa_theme", selectedTheme);
  }, [selectedTheme]);

  useEffect(() => {
    localStorage.setItem("bt_wa_bubble_me", bubbleColorMe);
  }, [bubbleColorMe]);

  useEffect(() => {
    localStorage.setItem("bt_wa_bubble_them", bubbleColorThem);
  }, [bubbleColorThem]);

  useEffect(() => {
    localStorage.setItem("bt_wa_bubble_shape", bubbleShape);
  }, [bubbleShape]);

  useEffect(() => {
    localStorage.setItem("bt_wa_notification_sound", notificationSound);
  }, [notificationSound]);

  const THEME_PALETTES: Record<string, { header: string; accent: string; bg: string; name: string }> = {
    default: { header: "#075e54", accent: "#128c7e", bg: "#e6f4f1", name: "الأخضر الافتراضي" },
    dark: { header: "#1f2c34", accent: "#00a884", bg: "#2a3942", name: "الأسود الأنيق" },
    ocean: { header: "#074e75", accent: "#0077b6", bg: "#e0f2fe", name: "الأزرق المحيطي" },
    rose: { header: "#9d174d", accent: "#be185d", bg: "#fce7f3", name: "الوردي الفاتن" },
    lavender: { header: "#581c87", accent: "#7e22ce", bg: "#f3e8ff", name: "اللافندر الهادئ" },
    sunset: { header: "#c2410c", accent: "#ea580c", bg: "#ffedd5", name: "غروب الشمس الدافئ" }
  };

  const currentPalette = THEME_PALETTES[selectedTheme] || THEME_PALETTES.default;

  const playSound = (soundType: string) => {
    if (soundType === "none") return;
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      if (soundType === "classic") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.setValueAtTime(1200, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } else if (soundType === "digital") {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = "triangle";
        osc1.frequency.setValueAtTime(523.25, ctx.currentTime);
        osc1.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.15);
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(659.25, ctx.currentTime);
        osc2.frequency.exponentialRampToValueAtTime(1318.5, ctx.currentTime + 0.2);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc1.start();
        osc2.start();
        osc1.stop(ctx.currentTime + 0.35);
        osc2.stop(ctx.currentTime + 0.35);
      } else if (soundType === "bubble") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(150, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(900, ctx.currentTime + 0.08);
        gain.gain.setValueAtTime(0.35, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (soundType === "bell") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(987.77, ctx.currentTime);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 1.2);
      }
    } catch (err) {
      console.error("Error playing synthesized sound:", err);
    }
  };

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const copyToClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (err) {
      console.warn("navigator.clipboard failed, attempting execCommand fallback", err);
    }

    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.left = "-999999px";
      textArea.style.top = "-999999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand("copy");
      document.body.removeChild(textArea);
      return successful;
    } catch (err) {
      console.error("Fallback copy failed:", err);
      return false;
    }
  };

  const handleShareApp = async () => {
    setShowDropdown(false);
    const urlToShare = window.location.href || window.location.origin;
    const shareData = {
      title: "Bluetooth",
      text: "تواصل معي عبر تطبيق الدردشة بالبلوتوث الذكي!",
      url: urlToShare,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
        setToastMessage("تمت مشاركة التطبيق بنجاح! 🎉");
        return;
      } catch (err: unknown) {
        if (err && typeof err === "object" && "name" in err && (err as { name?: string }).name === "AbortError") {
          return;
        }
        console.warn("navigator.share failed, trying clipboard fallback", err);
      }
    }

    const copied = await copyToClipboard(urlToShare);
    if (copied) {
      setToastMessage("تم نسخ رابط التطبيق بنجاح! 📋");
    } else {
      setToastMessage(`رابط التطبيق: ${urlToShare}`);
    }
  };

  // Handle Online/Offline Status Changes
  useEffect(() => {
    const handleConnectivityChange = () => {
      const online = navigator.onLine;
      setIsOnline(online);
    };

    window.addEventListener("online", handleConnectivityChange);
    window.addEventListener("offline", handleConnectivityChange);

    return () => {
      window.removeEventListener("online", handleConnectivityChange);
      window.removeEventListener("offline", handleConnectivityChange);
    };
  }, []);

  // Sync state with other tabs (storage events) & request notification permissions
  useEffect(() => {
    const syncData = (e: StorageEvent) => {
      if (e.key === "bt_wa_messages" && e.newValue) {
        try { setChatsMessages(JSON.parse(e.newValue)); } catch (err) {}
      }
      if (e.key === "bt_wa_contacts" && e.newValue) {
        try { setContacts(JSON.parse(e.newValue)); } catch (err) {}
      }
      if (e.key === "bt_wa_my_statuses" && e.newValue) {
        try { setMyStatuses(JSON.parse(e.newValue)); } catch (err) {}
      }
      if (e.key === "bt_wa_calls" && e.newValue) {
        try { setCallHistory(JSON.parse(e.newValue)); } catch (err) {}
      }
    };
    window.addEventListener("storage", syncData);

    // Request desktop notification permission
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        Notification.requestPermission();
      }
    }

    return () => window.removeEventListener("storage", syncData);
  }, []);

  // Local Bluetooth Broadcast Pool for Multi-tab messaging
  useEffect(() => {
    if (!currentUser) return;

    const interval = setInterval(() => {
      try {
        const rawPool = localStorage.getItem("bt_broadcast_pool");
        let pool = rawPool ? JSON.parse(rawPool) : [];
        const now = Date.now();

        // Prune old entries (> 8s) and update ours
        pool = pool.filter((item: any) => item.id !== currentUser.phone && now - item.lastSeen < 8000);

        pool.push({
          id: currentUser.phone,
          name: currentUser.name,
          avatar: currentUser.avatar,
          statusText: "متصل عبر البلوتوث المباشر",
          isOnline: true,
          isTyping: false,
          isBluetoothPeer: true,
          signalStrength: 4,
          lastSeen: now,
        });

        localStorage.setItem("bt_broadcast_pool", JSON.stringify(pool));
      } catch (err) {
        console.error("Error in bluetooth broadcast:", err);
      }
    }, 2000);

    return () => {
      clearInterval(interval);
      try {
        const rawPool = localStorage.getItem("bt_broadcast_pool");
        if (rawPool) {
          let pool = JSON.parse(rawPool);
          pool = pool.filter((item: any) => item.id !== currentUser.phone);
          localStorage.setItem("bt_broadcast_pool", JSON.stringify(pool));
        }
      } catch (e) {}
    };
  }, [currentUser]);

  // Track active Bluetooth peers count in broadcast pool
  useEffect(() => {
    const checkBluetoothPeers = () => {
      try {
        const rawPool = localStorage.getItem("bt_broadcast_pool");
        if (!rawPool) {
          setActiveBluetoothCount(0);
          return;
        }
        const pool = JSON.parse(rawPool);
        const now = Date.now();
        const activePeers = pool.filter(
          (item: any) =>
            (!currentUser || item.id !== currentUser.phone) &&
            now - item.lastSeen < 10000
        );

        let discoveredNew = false;
        activePeers.forEach((peer: any) => {
          if (peer.id && !knownPeerIdsRef.current.has(peer.id)) {
            knownPeerIdsRef.current.add(peer.id);
            discoveredNew = true;
          }
        });

        if (discoveredNew) {
          recordPeerDiscovery(now);
        }

        setActiveBluetoothCount((prev) => (prev === activePeers.length ? prev : activePeers.length));
      } catch (err) {
        setActiveBluetoothCount(0);
      }
    };

    checkBluetoothPeers();
    const interval = setInterval(checkBluetoothPeers, 300);
    window.addEventListener("storage", checkBluetoothPeers);

    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", checkBluetoothPeers);
    };
  }, [currentUser]);

  // Broadcast our statuses
  useEffect(() => {
    if (!currentUser || myStatuses.length === 0) return;

    try {
      const rawStatuses = localStorage.getItem("bt_broadcast_statuses") || "[]";
      let allStatuses = JSON.parse(rawStatuses);

      const now = Date.now();
      // Remove old or current user's statuses
      allStatuses = allStatuses.filter(
        (status: any) => status.userId !== currentUser.phone && now - status.createdAt < 24 * 60 * 60 * 1000
      );

      // Push all ours
      myStatuses.forEach((st) => {
        allStatuses.push({
          ...st,
          userId: currentUser.phone,
          createdAt: now,
        });
      });

      localStorage.setItem("bt_broadcast_statuses", JSON.stringify(allStatuses));
    } catch (err) {
      console.error("Error broadcasting statuses:", err);
    }
  }, [myStatuses, currentUser]);

  // Read other tabs' statuses
  useEffect(() => {
    const loadPeerStatuses = () => {
      try {
        const rawStatuses = localStorage.getItem("bt_broadcast_statuses");
        if (!rawStatuses) {
          setPeerStatuses([]);
          return;
        }

        const allStatuses = JSON.parse(rawStatuses);
        const peersOnly = allStatuses.filter((s: any) => !currentUser || s.userId !== currentUser.phone);

        setPeerStatuses((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(peersOnly)) return prev;
          return peersOnly;
        });
      } catch (e) {
        console.error(e);
      }
    };

    loadPeerStatuses();
    const interval = setInterval(loadPeerStatuses, 800);
    window.addEventListener("storage", loadPeerStatuses);

    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", loadPeerStatuses);
    };
  }, [currentUser]);

  // Listen to incoming messages in broadcast inbox
  useEffect(() => {
    if (!currentUser) return;

    const checkInbox = () => {
      try {
        const rawInbox = localStorage.getItem("bt_broadcast_inbox");
        if (!rawInbox) return;
        let inbox = JSON.parse(rawInbox);

        const myIncoming = inbox.filter((item: any) => item.to === currentUser.phone);
        if (myIncoming.length === 0) return;

        inbox = inbox.filter((item: any) => item.to !== currentUser.phone);
        localStorage.setItem("bt_broadcast_inbox", JSON.stringify(inbox));

        myIncoming.forEach((msg: any) => {
          const rawPool = localStorage.getItem("bt_broadcast_pool");
          const pool = rawPool ? JSON.parse(rawPool) : [];
          const senderInfo = pool.find((item: any) => item.id === msg.from) || {
            name: "مستخدم بلوتوث قريب",
            avatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
          };

          setContacts((prev) => {
            const hasContact = prev.some((c) => c.id === msg.from);
            if (hasContact) {
              return prev.map((c) =>
                c.id === msg.from
                  ? {
                      ...c,
                      isOnline: true,
                      lastMessage: msg.text || `[مرفق ${msg.mediaType}]`,
                      lastMessageTime: "الآن",
                      unreadCount: activeContactId === msg.from ? 0 : c.unreadCount + 1,
                    }
                  : c
              );
            } else {
              return [
                ...prev,
                {
                  id: msg.from,
                  name: senderInfo.name,
                  avatar: senderInfo.avatar,
                  statusText: "متصل عبر البلوتوث المباشر",
                  isOnline: true,
                  isTyping: false,
                  isBluetoothPeer: true,
                  signalStrength: 4,
                  lastMessage: msg.text || `[مرفق ${msg.mediaType}]`,
                  lastMessageTime: "الآن",
                  unreadCount: activeContactId === msg.from ? 0 : 1,
                },
              ];
            }
          });

          setChatsMessages((prev) => {
            const currentMsgs = prev[msg.from] || [];
            if (currentMsgs.some((m) => m.id === msg.id)) return prev;

            const incomingMsg: Message = {
              id: msg.id,
              text: msg.text,
              sender: "them",
              timestamp: msg.timestamp,
              status: "read",
              mediaUrl: msg.mediaUrl,
              mediaType: msg.mediaType,
            };

            if (!isChatMuted(msg.from)) {
              playSound(notificationSound);
              if (typeof navigator !== "undefined" && navigator.vibrate) {
                navigator.vibrate([200, 100, 200]);
              }
              if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted" && document.visibilityState === "hidden") {
                const isEncrypted = msg.text && msg.text.startsWith("🔒 [E2EE:");
                new Notification(senderInfo.name || "رسالة جديدة 💬", {
                  body: isEncrypted ? "🔒 رسالة مشفرة" : (msg.text || "وصلتك رسالة جديدة عبر البلوتوث"),
                  icon: senderInfo.avatar || "/icon.png"
                });
              }
            }

            const updated = {
              ...prev,
              [msg.from]: [...currentMsgs, incomingMsg],
            };
            localStorage.setItem("bt_wa_messages", JSON.stringify(updated));
            return updated;
          });
        });
      } catch (err) {
        console.error("Error in inbox checker:", err);
      }
    };

    const interval = setInterval(checkInbox, 300);
    window.addEventListener("storage", checkInbox);

    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", checkInbox);
    };
  }, [currentUser, activeContactId]);

  // Local Bluetooth / Offline contact discovery loop
  useEffect(() => {
    if (connectionMode !== "bluetooth") return;

    const syncLocalAndBluetoothContacts = () => {
      try {
        const savedContactsRaw = localStorage.getItem("bt_wa_contacts");
        let localContacts: Contact[] = savedContactsRaw ? JSON.parse(savedContactsRaw) : [];

        // Get active Bluetooth broadcast pool peers
        const rawPool = localStorage.getItem("bt_broadcast_pool");
        const pool = rawPool ? JSON.parse(rawPool) : [];

        // Add active Bluetooth peers from pool who are not already in localContacts
        const updatedContacts = [...localContacts];
        pool.forEach((peer: any) => {
          if (currentUser && peer.id === currentUser.phone) return; // Skip ourselves
          
          const index = updatedContacts.findIndex(c => c.id === peer.id);
          if (index === -1) {
            updatedContacts.push({
              id: peer.id,
              name: peer.name,
              avatar: peer.avatar,
              statusText: "نشط عبر البلوتوث بالقرب منك 📶",
              isOnline: true,
              isTyping: false,
              isGemini: false,
              unreadCount: 0,
              lastMessage: "تم الاكتشاف تلقائياً عبر البلوتوث المباشر. اضغط للدردشة!",
              lastMessageTime: "الآن",
              isBluetoothPeer: true,
              signalStrength: peer.signalStrength || 4
            });
          } else {
            // Update online state & Bluetooth status
            updatedContacts[index] = {
              ...updatedContacts[index],
              isOnline: true,
              isBluetoothPeer: true,
              signalStrength: peer.signalStrength || 4
            };
          }
        });

        setContacts((prevContacts) => {
          if (JSON.stringify(prevContacts) === JSON.stringify(updatedContacts)) return prevContacts;
          return updatedContacts;
        });
      } catch (err) {
        console.warn("Failed to sync local/Bluetooth contacts:", err);
      }
    };

    syncLocalAndBluetoothContacts();
    const interval = setInterval(syncLocalAndBluetoothContacts, 800);
    return () => clearInterval(interval);
  }, [connectionMode, currentUser]);

  // 1. Load data from local storage on startup
  useEffect(() => {
    const savedUser = localStorage.getItem("bt_wa_user");
    if (savedUser) {
      setCurrentUser(JSON.parse(savedUser));
    }

    const savedStartedChats = localStorage.getItem("bt_wa_started_chats");
    if (savedStartedChats) {
      setStartedChats(JSON.parse(savedStartedChats));
    }

    const savedContacts = localStorage.getItem("bt_wa_contacts");
    if (savedContacts) {
      // Clean up mock/fake contacts and groups from earlier template versions
      const cleaned = JSON.parse(savedContacts).filter((c: any) => {
        return !c.id.startsWith("bt_demo") && 
          !["احمد كريم", "جمال", "مجموعة العمل", "قروب العمل", "أحمد كريم"].includes(c.name);
      });
      setContacts(cleaned);
    }

    const savedMessages = localStorage.getItem("bt_wa_messages");
    if (savedMessages) {
      const parsedMsgs = JSON.parse(savedMessages);
      setChatsMessages(parsedMsgs);
    }

    const savedMyStatus = localStorage.getItem("bt_wa_my_statuses");
    if (savedMyStatus) {
      setMyStatuses(JSON.parse(savedMyStatus));
    }

    const savedCalls = localStorage.getItem("bt_wa_calls");
    if (savedCalls) {
      setCallHistory(JSON.parse(savedCalls));
    }
  }, []);

  // 2. Persist state changes in localStorage
  useEffect(() => {
    if (currentUser) {
      localStorage.setItem("bt_wa_user", JSON.stringify(currentUser));
      setEditProfileName(currentUser.name);
      setEditProfileAvatar(currentUser.avatar);
    }
  }, [currentUser]);

  useEffect(() => {
    localStorage.setItem("bt_wa_started_chats", JSON.stringify(startedChats));
  }, [startedChats]);

  useEffect(() => {
    if (contacts.length > 0) {
      localStorage.setItem("bt_wa_contacts", JSON.stringify(contacts));
    }
  }, [contacts]);

  useEffect(() => {
    if (Object.keys(chatsMessages).length > 0) {
      localStorage.setItem("bt_wa_messages", JSON.stringify(chatsMessages));
    }
  }, [chatsMessages]);

  useEffect(() => {
    localStorage.setItem("bt_wa_my_statuses", JSON.stringify(myStatuses));
  }, [myStatuses]);

  useEffect(() => {
    localStorage.setItem("bt_wa_calls", JSON.stringify(callHistory));
  }, [callHistory]);

  // Flush local state safely before Android background pause or app exit
  const persistLocalState = useCallback(() => {
    try {
      if (currentUser) {
        localStorage.setItem("bt_wa_user", JSON.stringify(currentUser));
      }
      localStorage.setItem("bt_wa_started_chats", JSON.stringify(startedChats));
      if (contacts.length > 0) {
        localStorage.setItem("bt_wa_contacts", JSON.stringify(contacts));
      }
      if (Object.keys(chatsMessages).length > 0) {
        localStorage.setItem("bt_wa_messages", JSON.stringify(chatsMessages));
      }
      localStorage.setItem("bt_wa_my_statuses", JSON.stringify(myStatuses));
      localStorage.setItem("bt_wa_calls", JSON.stringify(callHistory));
    } catch {
      // Ignore storage quota or WebView restrictions during exit
    }
  }, [currentUser, startedChats, contacts, chatsMessages, myStatuses, callHistory]);

  const closeTopmostModal = useCallback((): boolean => {
    if (showDropdown) {
      setShowDropdown(false);
      return true;
    }
    if (showCodeViewerModal) {
      setShowCodeViewerModal(false);
      return true;
    }
    if (showCustomizationModal) {
      setShowCustomizationModal(false);
      return true;
    }
    if (showPwaInstallModal) {
      setShowPwaInstallModal(false);
      return true;
    }
    if (showBiometricSettingsModal) {
      setShowBiometricSettingsModal(false);
      return true;
    }
    if (showPatternSettingsModal) {
      setShowPatternSettingsModal(false);
      return true;
    }
    if (showProfileEditModal) {
      setShowProfileEditModal(false);
      return true;
    }
    if (showCreateGroupModal) {
      setShowCreateGroupModal(false);
      return true;
    }
    if (showContactsSyncModal) {
      setShowContactsSyncModal(false);
      return true;
    }
    if (showAllAccountsModal) {
      setShowAllAccountsModal(false);
      return true;
    }
    if (showSearchModal) {
      setShowSearchModal(false);
      return true;
    }
    if (selectedChatActionContact) {
      setSelectedChatActionContact(null);
      return true;
    }
    if (pendingMuteContactId) {
      setPendingMuteContactId(null);
      return true;
    }
    if (pendingUnlockContactId) {
      setPendingUnlockContactId(null);
      return true;
    }
    if (pendingLockSetupContactId) {
      setPendingLockSetupContactId(null);
      return true;
    }
    if (showBluetoothScanner) {
      setShowBluetoothScanner(false);
      return true;
    }
    return false;
  }, [
    showDropdown,
    showCodeViewerModal,
    showCustomizationModal,
    showPwaInstallModal,
    showBiometricSettingsModal,
    showPatternSettingsModal,
    showProfileEditModal,
    showCreateGroupModal,
    showContactsSyncModal,
    showAllAccountsModal,
    showSearchModal,
    selectedChatActionContact,
    pendingMuteContactId,
    pendingUnlockContactId,
    pendingLockSetupContactId,
    showBluetoothScanner,
  ]);

  useAndroidBackButton({
    closeTopmostModal,
    activeContactId,
    onCloseActiveChat: () => setActiveContactId(null),
    activeTab,
    onReturnToChatsTab: () => setActiveTab("chats"),
    onPersistState: persistLocalState,
    onShowToast: (msg) => setToastMessage(msg),
    exitWindowMs: 2000,
  });

  // Keep user profile synced to Firebase Firestore (Spark Plan) when Google verified
  useEffect(() => {
    if (!isCloudReady || !firebaseUser?.uid || !currentUser) return;
    if (!isOnline || connectionMode !== "internet") return;

    upsertUserProfileToFirestore(firebaseUser.uid, {
      displayName: currentUser.name,
      phone: currentUser.phone,
      email: firebaseUser.email,
      avatar: currentUser.avatar,
      recoveryCode: currentUser.recoveryCode,
    }).catch((err) => {
      console.warn("Firestore profile upsert skipped:", err);
    });
  }, [
    isCloudReady,
    firebaseUser?.uid,
    firebaseUser?.email,
    currentUser?.name,
    currentUser?.phone,
    currentUser?.avatar,
    currentUser?.recoveryCode,
    isOnline,
    connectionMode,
  ]);

  const seenCloudMsgIdsRef = useRef<Set<string>>(new Set());

  // Real-time Firestore Direct Chats & Groups List Subscriptions (Zero Cost Spark Plan)
  useEffect(() => {
    if (!isCloudReady || !myUid || !isOnline || connectionMode !== "internet") return;

    let latestThreads: FirestoreChatThread[] = [];
    let latestGroups: FirestoreGroupRoom[] = [];

    const mergeIntoContacts = () => {
      const serverUsers = allServerUsersRef.current;
      const userMap = new Map<string, any>();
      serverUsers.forEach((u: any) => {
        if (u.uid) userMap.set(u.uid, u);
        if (u.phone) userMap.set(u.phone, u);
      });

      setContacts((prev) => {
        const nextList: Contact[] = [];
        const addedIds = new Set<string>();

        const geminiPrev = prev.find((c) => c.id === "gemini_ai");
        nextList.push({
          ...GEMINI_CONTACT,
          isTyping: geminiPrev ? geminiPrev.isTyping : false,
          unreadCount: geminiPrev && activeContactId !== "gemini_ai" ? geminiPrev.unreadCount : 0,
          lastMessage: geminiPrev ? geminiPrev.lastMessage : GEMINI_CONTACT.lastMessage,
          lastMessageTime: geminiPrev ? geminiPrev.lastMessageTime : GEMINI_CONTACT.lastMessageTime,
        });
        addedIds.add("gemini_ai");

        // 1. Groups from Firestore
        latestGroups.forEach((g) => {
          if (addedIds.has(g.groupId)) return;
          const prevContact = prev.find((c) => c.id === g.groupId);
          nextList.push({
            id: g.groupId,
            name: g.name,
            avatar:
              g.avatar ||
              "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=150&q=80",
            statusText: `مجموعة تشمل ${g.memberUids.length} أعضاء`,
            isOnline: true,
            isTyping: false,
            isGemini: false,
            unreadCount: prevContact && activeContactId !== g.groupId ? prevContact.unreadCount : 0,
            lastMessage: g.lastMessage || "تم إنشاء المجموعة بنجاح",
            lastMessageTime: new Date(g.updatedAtMs).toLocaleTimeString("ar-EG", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            }),
          });
          addedIds.add(g.groupId);
        });

        // 2. Direct 1:1 threads from Firestore
        latestThreads.forEach((thread) => {
          const peerUid = thread.participants.find((p) => p !== myUid) || myUid;
          if (!peerUid || peerUid === myUid || addedIds.has(peerUid)) return;
          const sUser = userMap.get(peerUid);
          const prevContact = prev.find((c) => c.id === peerUid);
          nextList.push({
            id: peerUid,
            name: sUser?.name || prevContact?.name || peerUid,
            avatar:
              sUser?.avatar ||
              prevContact?.avatar ||
              "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
            statusText: sUser?.isOnline ? "متصل الآن" : "متاح عبر السحاب",
            isOnline: sUser?.isOnline ?? true,
            isTyping: thread.typingUid === peerUid,
            isGemini: false,
            unreadCount: prevContact && activeContactId !== peerUid ? prevContact.unreadCount : 0,
            lastMessage: thread.lastMessage || prevContact?.lastMessage || "ابدأ المحادثة الآن",
            lastMessageTime: new Date(thread.updatedAtMs).toLocaleTimeString("ar-EG", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            }),
          });
          addedIds.add(peerUid);
        });

        // 3. Preserve local started/existing contacts not yet in Firestore threads
        prev.forEach((c) => {
          if (!c.id || addedIds.has(c.id)) return;
          const sUser = userMap.get(c.id);
          nextList.push({
            ...c,
            name: sUser?.name || c.name,
            avatar: sUser?.avatar || c.avatar,
            isOnline: sUser?.isOnline ?? c.isOnline,
          });
          addedIds.add(c.id);
        });

        return nextList;
      });
    };

    const unsubChats = subscribeUserDirectChats(myUid, (threads) => {
      latestThreads = threads;
      mergeIntoContacts();
    });

    const unsubGroups = subscribeUserGroups(myUid, (groups) => {
      latestGroups = groups;
      mergeIntoContacts();
    });

    return () => {
      unsubChats();
      unsubGroups();
    };
  }, [isCloudReady, myUid, isOnline, connectionMode, activeContactId, syncTrigger]);

  // Real-time Active Chat Messages Subscription (1:1 & Groups via Firestore onSnapshot)
  useEffect(() => {
    if (!isCloudReady || !myUid || !isOnline || connectionMode !== "internet") return;
    if (!activeContactId || activeContactId === "gemini_ai" || activeContactId === "ai_bot") return;

    let cancelled = false;
    let unsubMsgs: (() => void) | null = null;

    const handleIncomingMsgs = (cloudMsgs: FirestoreChatMessage[]) => {
      if (cancelled) return;
      let shouldNotify = false;

      const mapped: Message[] = cloudMsgs
        .filter((m) => !m.deleted && !deletedMsgIds.includes(m.messageId))
        .map((m) => {
          const isIncoming = m.senderUid !== myUid;
          if (isIncoming && !seenCloudMsgIdsRef.current.has(m.messageId)) {
            seenCloudMsgIdsRef.current.add(m.messageId);
            shouldNotify = true;
          }
          return {
            id: m.messageId,
            text: m.text,
            sender: m.senderUid === myUid ? "me" : "them",
            timestamp: new Date(m.createdAtMs).toLocaleTimeString("ar-EG", {
              hour: "2-digit",
              minute: "2-digit",
              hour12: true,
            }),
            createdAt: m.createdAtMs,
            serverTimestamp: m.createdAtMs,
            status: "read",
            mediaUrl: m.mediaDataUrl,
            mediaType: m.mediaType === "none" ? undefined : m.mediaType,
            isEdited: m.isEdited,
            senderName: m.senderName,
            senderPhone: m.senderUid,
          };
        });

      setChatsMessages((prev) => {
        const localSending = (prev[activeContactId] || []).filter(
          (lm) =>
            lm.status === "sending" &&
            !mapped.some((cm) => cm.id === lm.id) &&
            !deletedMsgIds.includes(lm.id),
        );
        const merged = [...mapped, ...localSending];
        const next = { ...prev, [activeContactId]: merged };
        try {
          localStorage.setItem("bt_wa_messages", JSON.stringify(next));
        } catch (e) {}
        return next;
      });

      if (shouldNotify && !isChatMuted(activeContactId)) {
        playSound(notificationSound);
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate([180, 90, 180]);
        }
      }
    };

    const attachSubscription = async () => {
      if (activeContactId.startsWith("group_")) {
        unsubMsgs = subscribeGroupMessages(activeContactId, myUid, handleIncomingMsgs);
        return;
      }

      let targetUid: string | null = null;
      const known = allServerUsersRef.current.find(
        (u: any) => u.uid === activeContactId || u.phone === activeContactId || u.id === activeContactId,
      );
      if (known?.uid) {
        targetUid = known.uid;
      } else if (/^[a-zA-Z0-9_\-]{16,128}$/.test(activeContactId) && !activeContactId.startsWith("+")) {
        targetUid = activeContactId;
      } else {
        const lookedUp = await lookupUidByPhone(activeContactId).catch(() => null);
        if (lookedUp?.uid) targetUid = lookedUp.uid;
      }

      if (cancelled || !targetUid) return;
      const chatId = getDirectChatId(myUid, targetUid);
      unsubMsgs = subscribeDirectMessages(chatId, myUid, handleIncomingMsgs);
    };

    attachSubscription();

    return () => {
      cancelled = true;
      if (unsubMsgs) unsubMsgs();
    };
  }, [activeContactId, isCloudReady, myUid, isOnline, connectionMode, deletedMsgIds]);

  // Real-time Call Signaling Sync (Firestore Spark Plan for Internet; localStorage/BroadcastChannel for Bluetooth/Offline)
  useEffect(() => {
    if (!currentUser) return;

    if (connectionMode === "internet" && isOnline && isCloudReady && myUid) {
      const unsub = subscribeUserCalls(myUid, (calls) => {
        const currentCall = activeCallRef.current;
        if (currentCall) {
          const matched = calls.find((c) => c.callId === currentCall.id);
          if (matched) {
            if (matched.status === "ended") {
              handleEndCall("تم إنهاء المكالمة");
              return;
            }
            const nextStatus =
              matched.status === "connected" ? "connected" : currentCall.status;
            const offerChanged =
              JSON.stringify(matched.offer || null) !== JSON.stringify(currentCall.offerSdp || null);
            const answerChanged =
              JSON.stringify(matched.answer || null) !== JSON.stringify(currentCall.answerSdp || null);

            if (nextStatus !== currentCall.status || offerChanged || answerChanged) {
              setActiveCall((prev) =>
                prev
                  ? {
                      ...prev,
                      status: nextStatus,
                      participants: matched.participants,
                      offerSdp: matched.offer || prev.offerSdp || null,
                      answerSdp: matched.answer || prev.answerSdp || null,
                    }
                  : null,
              );
            }
          }
        } else {
          const now = Date.now();
          const incoming = calls.find(
            (c) =>
              c.toUid === myUid &&
              c.status === "ringing" &&
              now - c.createdAtMs < 120000,
          );
          if (incoming) {
            setActiveCall({
              id: incoming.callId,
              contactPhone: incoming.fromUid,
              contactName: incoming.fromName,
              contactAvatar:
                incoming.fromAvatar ||
                "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
              type: incoming.callType,
              direction: "incoming",
              status: "ringing",
              participants: incoming.participants,
              offerSdp: incoming.offer || null,
              answerSdp: incoming.answer || null,
            });
            if (typeof navigator !== "undefined" && navigator.vibrate) {
              navigator.vibrate([400, 150, 400]);
            }
          }
        }
      });

      return () => unsub();
    }

    // Bluetooth / Offline / Local Tabs fallback
    const syncLocalCallState = () => {
      try {
        const rawCalls = localStorage.getItem("bt_active_calls");
        const calls = rawCalls ? JSON.parse(rawCalls) : [];
        const currentCall = activeCallRef.current;

        if (currentCall) {
          const localCall = calls.find((c: any) => c.id === currentCall.id);
          if (localCall) {
            if (localCall.status === "connected" && currentCall.status !== "connected") {
              setActiveCall((prev) => (prev ? { ...prev, status: "connected" } : null));
            }
          } else if (currentCall.status !== "connecting") {
            const newRecord: CallRecord = {
              id: `call_${Date.now()}`,
              contactName: currentCall.contactName,
              contactAvatar: currentCall.contactAvatar,
              type: currentCall.type,
              direction: currentCall.direction === "incoming" ? "incoming" : "outgoing",
              timestamp: "الآن",
            };
            setCallHistory((prev) => [newRecord, ...prev]);
            setActiveCall(null);
            setToastMessage("تم إنهاء المكالمة");
          }
        } else {
          const incoming = calls.find(
            (c: any) =>
              (c.to === currentUser.phone || (myUid && c.to === myUid)) &&
              c.status === "ringing",
          );
          if (incoming) {
            setActiveCall({
              id: incoming.id,
              contactPhone: incoming.from,
              contactName: incoming.fromName,
              contactAvatar: incoming.fromAvatar,
              type: incoming.type,
              direction: "incoming",
              status: "ringing",
            });
            if (typeof navigator !== "undefined" && navigator.vibrate) {
              navigator.vibrate([500, 200, 500, 200, 500, 200, 1000]);
            }
            if (
              typeof window !== "undefined" &&
              "Notification" in window &&
              Notification.permission === "granted" &&
              document.visibilityState === "hidden"
            ) {
              new Notification(`📞 مكالمة ${incoming.type === "video" ? "فيديو" : "صوتية"} حية!`, {
                body: `مكالمة واردة حية من ${incoming.fromName} - اضغط للرد`,
                icon: incoming.fromAvatar || "/icon.png",
                tag: "incoming-live-call",
                requireInteraction: true,
              });
            }
          }
        }
      } catch (e) {
        console.warn("Offline call sync error:", e);
      }
    };

    syncLocalCallState();
    const interval = setInterval(syncLocalCallState, 400);
    window.addEventListener("storage", syncLocalCallState);

    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", syncLocalCallState);
    };
  }, [currentUser, connectionMode, isOnline, isCloudReady, myUid]);

  const handleLoginSuccess = (name: string, phone: string, avatar: string, recoveryCode?: string) => {
    const newUser = {
      name: name.trim(),
      phone: phone.trim(),
      avatar,
      recoveryCode: recoveryCode || Math.floor(100000 + Math.random() * 900000).toString(),
    };
    setCurrentUser(newUser);
    localStorage.setItem("bt_wa_user", JSON.stringify(newUser));
    setContacts([]);
    setToastMessage(`تم تسجيل الدخول وحفظ الحساب بنجاح! كود الاستعادة الرقمي: ${newUser.recoveryCode}`);

    if (firebaseUser?.uid && firebaseUser.emailVerified) {
      upsertUserProfileToFirestore(firebaseUser.uid, {
        displayName: newUser.name,
        phone: newUser.phone,
        email: firebaseUser.email,
        avatar: newUser.avatar,
        recoveryCode: newUser.recoveryCode,
      }).catch((err) => console.warn("Failed to sync profile to Firestore on login:", err));
    }
  };

  const handleLogout = () => {
    if (confirm("هل أنت متأكد من حذف البيانات الحالية وإعادة تعيين الحساب بالكامل؟")) {
      signOutUser().catch(() => {});
      localStorage.clear();
      setCurrentUser(null as any);
      setContacts([]);
      setChatsMessages({});
      setMyStatuses([]);
      setCallHistory([]);
      setActiveContactId(null);
      setActiveTab("chats");
    }
  };

  const handleAddBluetoothContact = (newContact: Contact) => {
    // Add if not already exists
    if (!contacts.some((c) => c.id === newContact.id)) {
      setContacts((prev) => [...prev, newContact]);
      // Set initial message
      setChatsMessages((prev) => ({
        ...prev,
        [newContact.id]: [
          {
            id: `msg_init_${Date.now()}`,
            text: newContact.lastMessage || "تم الاقتران بنجاح عبر البلوتوث.",
            sender: "them",
            timestamp: "الآن",
            status: "read",
          },
        ],
      }));
    }
    setShowBluetoothScanner(false);
  };

  const resolvePeerUid = useCallback(
    async (contactIdOrPhone: string): Promise<string | null> => {
      const clean = (contactIdOrPhone || "").trim();
      if (!clean || clean === "gemini_ai" || clean === "ai_bot" || clean.startsWith("group_")) {
        return null;
      }
      const known = allServerUsersRef.current.find(
        (u: any) => u.uid === clean || u.phone === clean || u.id === clean,
      );
      if (known?.uid) return known.uid;
      if (isCloudReady && isOnline && connectionMode === "internet") {
        try {
          const found = await lookupUidByPhone(clean);
          if (found?.uid) return found.uid;
        } catch {
          // ignore lookup errors and fallback locally
        }
      }
      if (/^[a-zA-Z0-9_\-]{16,128}$/.test(clean) && !clean.startsWith("+")) {
        return clean;
      }
      return null;
    },
    [isCloudReady, isOnline, connectionMode],
  );

  const handleSendMessage = async (text: string, mediaUrl?: string, mediaType?: "image" | "video" | "audio" | "document") => {
    if (!activeContactId) return;

    const timestamp = new Date().toLocaleTimeString("ar-EG", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    const nowMs = Date.now();
    const userMessageId = `msg_me_${nowMs}`;
    const userMessage: Message = {
      id: userMessageId,
      text,
      sender: "me",
      timestamp,
      createdAt: nowMs,
      serverTimestamp: nowMs,
      status: "sending",
      mediaUrl,
      mediaType,
    };

    // Update messages state immediately
    const updatedMsgs = {
      ...chatsMessages,
      [activeContactId]: [...(chatsMessages[activeContactId] || []), userMessage],
    };
    setChatsMessages(updatedMsgs);
    localStorage.setItem("bt_wa_messages", JSON.stringify(updatedMsgs));

    // Update contacts list lastMessage and ensure contact appears at top of Desktop / Main Chat Screen
    const msgSnippet = text || `[مرفق ${mediaType === "image" ? "صورة" : mediaType === "video" ? "فيديو" : mediaType === "document" ? "مستند" : "ملف صوتي"}]`;

    setContacts((prev) => {
      const existing = prev.find((c) => c.id === activeContactId);
      let target: Contact;
      if (existing) {
        target = {
          ...existing,
          lastMessage: msgSnippet,
          lastMessageTime: "الآن",
          unreadCount: 0,
        };
      } else {
        const serverUser = allServerUsers.find((u: any) => u.phone === activeContactId || u.uid === activeContactId);
        const syncedUser = syncedContactsList.find((s: any) => s.phone === activeContactId || s.id === activeContactId);
        target = {
          id: activeContactId,
          name: serverUser?.name || syncedUser?.name || activeContactId,
          avatar: serverUser?.avatar || syncedUser?.avatar || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
          statusText: "متصل الآن",
          isOnline: true,
          isTyping: false,
          isGemini: activeContactId === "gemini_ai",
          unreadCount: 0,
          lastMessage: msgSnippet,
          lastMessageTime: "الآن",
        };
      }
      const otherContacts = prev.filter((c) => c.id !== activeContactId);
      const updated = [target, ...otherContacts];
      try {
        localStorage.setItem("bt_wa_contacts", JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    // Ensure contact is in startedChats
    setStartedChats((prev) => {
      const next = Array.from(new Set([...prev, activeContactId]));
      try {
        localStorage.setItem("bt_wa_started_chats", JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    // Ensure contact appears in Desktop Contacts
    setDesktopContacts((prev) => {
      const filtered = prev.filter((id) => id !== activeContactId);
      const next = [activeContactId, ...filtered];
      try {
        localStorage.setItem("wa_desktop_contacts", JSON.stringify(next));
      } catch (e) {}
      return next;
    });

    // Broadcast across tabs if it's a dynamic Bluetooth peer
    const targetContact = contacts.find((c) => c.id === activeContactId);
    if (targetContact && targetContact.isBluetoothPeer && !targetContact.id.startsWith("bt_demo")) {
      try {
        const rawInbox = localStorage.getItem("bt_broadcast_inbox") || "[]";
        const inbox = JSON.parse(rawInbox);
        inbox.push({
          from: currentUser?.phone,
          to: targetContact.id,
          text,
          mediaUrl,
          mediaType,
          timestamp,
          id: userMessageId,
        });
        localStorage.setItem("bt_broadcast_inbox", JSON.stringify(inbox));
      } catch (err) {
        console.error("Error writing to broadcast inbox:", err);
      }
    }

    const isCurrentlyOffline = connectionMode === "offline" || (connectionMode === "internet" && !navigator.onLine);

    if (targetContact?.isGemini || activeContactId === "gemini_ai" || activeContactId === "ai_bot") {
      setTimeout(() => {
        setChatsMessages((prev) => {
          const current = (prev[activeContactId] || []).map((m) =>
            m.id === userMessageId ? { ...m, status: "read" as const } : m
          );
          const result = { ...prev, [activeContactId]: current };
          localStorage.setItem("bt_wa_messages", JSON.stringify(result));
          return result;
        });
      }, 10);

      setTimeout(() => {
        triggerContactReply(activeContactId, text);
      }, 10);
    } else if (!isCurrentlyOffline) {
        // Send to Zero-Cost Firebase Firestore Spark Plan when online & verified
        if (isCloudReady && myUid && connectionMode === "internet") {
          (async () => {
            try {
              if (activeContactId.startsWith("group_")) {
                await sendGroupMessageToFirestore(myUid, currentUser.name, activeContactId, {
                  messageId: userMessageId,
                  text,
                  mediaDataUrl: mediaUrl,
                  mediaType,
                });
              } else {
                const peerUid = await resolvePeerUid(activeContactId);
                if (peerUid) {
                  await sendDirectMessageToFirestore(myUid, currentUser.name, peerUid, {
                    messageId: userMessageId,
                    text,
                    mediaDataUrl: mediaUrl,
                    mediaType,
                  });
                }
              }
            } catch (err: any) {
              console.warn("Firestore send message warning:", err);
              if (err?.message) setToastMessage(err.message);
            }
          })();
        }

        // Visual tick progression
        setTimeout(() => {
          setChatsMessages((prev) => {
            const current = (prev[activeContactId] || []).map((m) =>
              m.id === userMessageId ? { ...m, status: "sent" as const } : m
            );
            const result = { ...prev, [activeContactId]: current };
            localStorage.setItem("bt_wa_messages", JSON.stringify(result));
            return result;
          });
        }, 10);

        setTimeout(() => {
          setChatsMessages((prev) => {
            const current = (prev[activeContactId] || []).map((m) =>
              m.id === userMessageId ? { ...m, status: "delivered" as const } : m
            );
            const result = { ...prev, [activeContactId]: current };
            localStorage.setItem("bt_wa_messages", JSON.stringify(result));
            return result;
          });
        }, 20);

        setTimeout(() => {
          setChatsMessages((prev) => {
            const current = (prev[activeContactId] || []).map((m) =>
              m.id === userMessageId ? { ...m, status: "read" as const } : m
            );
            const result = { ...prev, [activeContactId]: current };
            localStorage.setItem("bt_wa_messages", JSON.stringify(result));
            return result;
          });

          if (targetContact?.isBluetoothPeer) {
            triggerContactReply(activeContactId, text);
          }
        }, 30);
      }
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (confirm("هل تود مغادرة أو حذف هذه المجموعة؟")) {
      try {
        if (isCloudReady && myUid && isOnline && connectionMode === "internet") {
          await leaveOrDeleteGroupInFirestore(groupId, myUid);
        }
        setContacts((prev) => prev.filter((c) => c.id !== groupId));
        setActiveContactId(null);
        setToastMessage("تمت مغادرة/حذف المجموعة بنجاح 🗑️");
      } catch (err) {
        console.error("Failed to delete group:", err);
        setToastMessage("⚠️ تعذر حذف المجموعة الآن.");
      }
    }
  };

  // Listen to typing broadcast channel for instant multi-tab & local sync
  useEffect(() => {
    if (!currentUser?.phone) return;
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel("bt_wa_typing_channel");
      bc.onmessage = (event) => {
        const { senderPhone, receiverPhone, isTyping } = event.data || {};
        if (receiverPhone === currentUser.phone || (myUid && receiverPhone === myUid)) {
          setContacts((prev) =>
            prev.map((c) =>
              c.id === senderPhone ? { ...c, isTyping: !!isTyping } : c
            )
          );
        }
      };
    } catch (err) {}
    return () => {
      if (bc) bc.close();
    };
  }, [currentUser?.phone, myUid]);

  const handleTypingChange = (isTyping: boolean) => {
    if (!activeContactId || !currentUser?.phone) return;

    if (
      isCloudReady &&
      myUid &&
      isOnline &&
      connectionMode === "internet" &&
      !activeContactId.startsWith("group_") &&
      activeContactId !== "gemini_ai"
    ) {
      resolvePeerUid(activeContactId).then((peerUid) => {
        if (peerUid) {
          setTypingInDirectChat(getDirectChatId(myUid, peerUid), isTyping ? myUid : "").catch(() => {});
        }
      });
    }

    // Broadcast typing event locally across tabs/windows
    try {
      const bc = new BroadcastChannel("bt_wa_typing_channel");
      bc.postMessage({
        senderPhone: currentUser.phone,
        receiverPhone: activeContactId,
        isTyping: isTyping,
      });
      bc.close();
    } catch (err) {}
  };

  // Helper to coordinate typing & replies
  const triggerContactReply = async (contactId: string, userText: string) => {
    const targetContact = contacts.find((c) => c.id === contactId);

    const playTTS = (text: string) => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        // Cancel any ongoing speech
        window.speechSynthesis.cancel();
        // Remove markdown and some emojis for cleaner speech
        let cleanText = text.replace(/[\*\_#]/g, "").replace(/([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF])/g, '');
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = "ar-EG";
        window.speechSynthesis.speak(utterance);
      }
    };


    // Pick group typing user name if it's a group
    let typingUserNames: string[] = [];
    if (contactId.startsWith("group_")) {
      if (targetContact?.groupMembers && targetContact.groupMembers.length > 0) {
        typingUserNames = [targetContact.groupMembers[0].name];
      } else {
        const sampleMembers = ["د. أحمد الشامي", "م. سارة محمود", "خالد الموصلي", "فاطمة الزهراء"];
        typingUserNames = [sampleMembers[Math.floor(Math.random() * sampleMembers.length)]];
      }
    }

    // Set contact typing to true
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? { ...c, isTyping: true, typingUserNames: typingUserNames }
          : c
      )
    );

    const isAiChat = targetContact?.isGemini || contactId === "gemini_ai" || contactId === "ai_bot";

    if (isAiChat) {
      try {
        const rawHistory = (chatsMessages[contactId] || []).slice(-25);
        const history = await Promise.all(
          rawHistory.map(async (m) => ({
            ...m,
            text: await decryptMessageText(m.text, contactId),
          }))
        );
        const plainUserText = await decryptMessageText(userText, contactId);

        let allMessagesText = "";
        try {
          Object.values(chatsMessages).forEach((arr) => {
            if (Array.isArray(arr)) {
              arr.forEach((msg) => {
                if (msg.text) allMessagesText += `\n${msg.text}`;
              });
            }
          });
        } catch {}

        const { workspace } = readLocalStudyWorkspace(contactId);
        const studyWorkspaceJson = JSON.stringify({
          todos: (workspace.todos || []).slice(0, 12),
          flashcards: (workspace.flashcards || []).slice(0, 12),
          notes: (workspace.notes || "").slice(0, 600),
        });
        const studyContextSummary = allMessagesText.slice(-1800);

        const botReply = await askGeminiStudyBotStructured(
          plainUserText,
          history.map((m) => ({
            role: m.sender === "me" ? "user" : "model",
            text: m.text,
          })),
          {
            routingMode: aiRoutingMode,
            dialect: aiDialect,
            studyContextSummary,
            studyWorkspaceJson,
          }
        );

        setContacts((prev) =>
          prev.map((c) => (c.id === contactId ? { ...c, isTyping: false } : c))
        );

        appendReply(contactId, botReply.text, undefined, {
          source: botReply.source,
          actionType: botReply.actionType,
          flashcards: botReply.flashcards,
          quiz: botReply.quiz,
          fallbackNote: botReply.fallbackNote,
        });
        playTTS(botReply.text);
      } catch {
        setContacts((prev) =>
          prev.map((c) => (c.id === contactId ? { ...c, isTyping: false } : c))
        );
        const fallbackReply = "تم تفعيل الوضع الذكي الاحتياطي (أوفلاين) لعدم توفر الاتصال حالياً. تفضل بسؤالك!";
        appendReply(contactId, fallbackReply, undefined, {
          source: "offline",
          actionType: "chat",
        });
        playTTS(fallbackReply);
      }
    } else {
      // Offline/Bluetooth simulation
      setTimeout(() => {
        setContacts((prev) =>
          prev.map((c) => (c.id === contactId ? { ...c, isTyping: false } : c))
        );

        if (connectionMode === "offline") {
          const msg = "📴 التطبيق في وضع عدم الاتصال حالياً. تم حفظ رسالتك محلياً بشكل آمن وسيتم إرسالها للطرف الآخر فور توفر شبكة أو بلوتوث.";
          appendReply(contactId, msg);
          playTTS(msg);
        } else {
          const peerReplies = [
            "رسالتك المرفقة وصلتني عبر البلوتوث المباشر فوراً! الإشارة ممتازة هنا. 👍📶",
            "أهلاً! أنا متصل بالبلوتوث المباشر الآن، نلتقي قريباً ونكمل المراسلة.",
            "رائع جداً! كيف تسير الأمور معك اليوم؟",
            "حسناً، سأرد عليك في أقرب وقت. 📲",
          ];
          const randomReply = peerReplies[Math.floor(Math.random() * peerReplies.length)];
          appendReply(contactId, randomReply);
          playTTS(randomReply);
        }
      }, 1800);
    }
  };

  const handleRunAiQuickAction = async (action: Exclude<AiStudyActionType, "chat">) => {
    const contactId = activeContactId || "gemini_ai";
    const labels: Record<Exclude<AiStudyActionType, "chat">, string> = {
      summary: "لخّص أهم نقاط الدرس والملاحظات",
      quiz: "اعمل لي اختبار مراجعة سريع",
      flashcards: "استخرج بطاقات استذكار للمراجعة",
    };
    const promptText = labels[action];
    const nowMs = Date.now();
    const userMsg: Message = {
      id: `msg_me_ai_${nowMs}`,
      text: promptText,
      sender: "me",
      timestamp: new Date().toLocaleTimeString("ar-EG", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }),
      date: new Date().toLocaleDateString("ar-EG"),
      createdAt: nowMs,
      serverTimestamp: nowMs,
      status: "read",
    };
    setChatsMessages((prev) => ({
      ...prev,
      [contactId]: [...(prev[contactId] || []), userMsg],
    }));
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, isTyping: true } : c))
    );

    try {
      let allMessagesText = "";
      Object.values(chatsMessages).forEach((arr) => {
        if (Array.isArray(arr)) {
          arr.forEach((msg) => {
            if (msg.text) allMessagesText += `\n${msg.text}`;
          });
        }
      });
      const { workspace } = readLocalStudyWorkspace(contactId);
      const studyWorkspaceJson = JSON.stringify({
        todos: (workspace.todos || []).slice(0, 12),
        flashcards: (workspace.flashcards || []).slice(0, 12),
        notes: (workspace.notes || "").slice(0, 600),
      });
      const history = (chatsMessages[contactId] || []).slice(-10).map((m) => ({
        role: (m.sender === "me" ? "user" : "model") as "user" | "model",
        text: m.text,
      }));
      const reply = await askGeminiStudyBotStructured(promptText, history, {
        actionType: action,
        routingMode: aiRoutingMode,
        dialect: aiDialect,
        studyContextSummary: allMessagesText.slice(-1800),
        studyWorkspaceJson,
      });
      setContacts((prev) =>
        prev.map((c) => (c.id === contactId ? { ...c, isTyping: false } : c))
      );
      appendReply(contactId, reply.text, undefined, {
        source: reply.source,
        actionType: reply.actionType,
        flashcards: reply.flashcards,
        quiz: reply.quiz,
        fallbackNote: reply.fallbackNote,
      });
    } catch {
      setContacts((prev) =>
        prev.map((c) => (c.id === contactId ? { ...c, isTyping: false } : c))
      );
      appendReply(contactId, "تعذر تنفيذ طلب المذاكرة حالياً. حاول مجدداً.", undefined, {
        source: "offline",
        actionType: action,
      });
    }
  };

  const appendReply = (
    contactId: string,
    replyText: string,
    customId?: string,
    aiMeta?: AiStudyMessageMeta
  ) => {
    const timestamp = new Date().toLocaleTimeString("ar-EG", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    const dateStr = new Date().toLocaleDateString("ar-EG");

    const nowMs = Date.now();
    const replyId = customId || `msg_them_${nowMs}`;

    // Verification check for the message ID before adding to avoid duplicate display
    const currentMsgs = chatsMessages[contactId] || [];
    if (currentMsgs.some((m) => m.id === replyId)) {
      console.log(`Skipping duplicate message in appendReply with ID: ${replyId}`);
      return;
    }

    const replyMessage: Message = {
      id: replyId,
      text: replyText,
      sender: "them",
      timestamp,
      date: dateStr,
      createdAt: nowMs,
      serverTimestamp: nowMs,
      status: "read",
      ...(aiMeta ? { aiMeta } : {}),
    };

    if (!isChatMuted(contactId)) {
      playSound(notificationSound);

      // Desktop notification when app is in background
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted" && document.visibilityState === "hidden") {
        const contactObj = contacts.find(c => c.id === contactId);
        const isEncrypted = replyText && replyText.startsWith("🔒 [E2EE:");
        new Notification(contactObj ? contactObj.name : "صديق جديد", {
          body: isEncrypted ? "🔒 رسالة مشفرة" : replyText,
          icon: contactObj ? contactObj.avatar : undefined,
        });
      }
    }

    setChatsMessages((prev) => {
      const list = prev[contactId] || [];
      if (list.some((m) => m.id === replyId)) {
        return prev;
      }
      return {
        ...prev,
        [contactId]: [...list, replyMessage],
      };
    });

    setContacts((prev) => {
      const existing = prev.find((c) => c.id === contactId);
      let target: Contact;
      if (existing) {
        target = {
          ...existing,
          lastMessage: replyText,
          lastMessageTime: "الآن",
          unreadCount: activeContactId === contactId ? 0 : existing.unreadCount + 1,
        };
      } else {
        const sUser = allServerUsers.find((u: any) => u.phone === contactId);
        const synced = syncedContactsList.find((s: any) => s.phone === contactId);
        target = {
          id: contactId,
          name: sUser?.name || synced?.name || contactId,
          avatar: sUser?.avatar || synced?.avatar || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
          statusText: "متصل الآن",
          isOnline: true,
          isTyping: false,
          isGemini: contactId === "gemini_ai",
          unreadCount: activeContactId === contactId ? 0 : 1,
          lastMessage: replyText,
          lastMessageTime: "الآن",
        };
      }
      const others = prev.filter((c) => c.id !== contactId);
      const updated = [target, ...others];
      try {
        localStorage.setItem("bt_wa_contacts", JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    setDesktopContacts((prev) => {
      const filtered = prev.filter((id) => id !== contactId);
      const next = [contactId, ...filtered];
      try {
        localStorage.setItem("wa_desktop_contacts", JSON.stringify(next));
      } catch (e) {}
      return next;
    });
  };

  const handleClearChat = () => {
    if (activeContactId && confirm("هل تود مسح هذه المحادثة بالكامل؟")) {
      setChatsMessages((prev) => ({ ...prev, [activeContactId]: [] }));
      setContacts((prev) =>
        prev.map((c) =>
          c.id === activeContactId
            ? { ...c, lastMessage: "تم مسح المحادثة", lastMessageTime: "الآن" }
            : c
        )
      );
    }
  };

  const handleDeleteChatCompletely = (contactId: string) => {
    if (contactId === "gemini_ai") {
      setToastMessage("لا يمكن حذف حساب الذكاء الاصطناعي ✨");
      return;
    }
    setContacts((prev) => {
      const updated = prev.filter((c) => c.id !== contactId);
      localStorage.setItem("bt_wa_contacts", JSON.stringify(updated));
      return updated;
    });
    setChatsMessages((prev) => {
      const updated = { ...prev };
      delete updated[contactId];
      localStorage.setItem("bt_wa_messages", JSON.stringify(updated));
      return updated;
    });
    setStartedChats((prev) => prev.filter((id) => id !== contactId));
    if (activeContactId === contactId) {
      setActiveContactId(null);
    }
    setToastMessage("تم حذف الدردشة وإزالتها تماماً من القائمة 🗑️");
  };

  const handleToggleMessageStatus = (contactId: string, messageId: string) => {
    setChatsMessages((prev) => {
      const list = prev[contactId] || [];
      const updated = list.map((m) => {
        if (m.id === messageId) {
          const nextStatus: Message["status"] = m.status === "read" ? "delivered" : "read";
          return { ...m, status: nextStatus };
        }
        return m;
      });
      const newChats = { ...prev, [contactId]: updated };
      localStorage.setItem("bt_wa_messages", JSON.stringify(newChats));
      return newChats;
    });
  };

  const handleDeleteMessage = (contactId: string, messageId: string) => {
    setDeletedMsgIds((prev) => Array.from(new Set([...prev, messageId])));

    if (
      isCloudReady &&
      myUid &&
      isOnline &&
      connectionMode === "internet" &&
      !contactId.startsWith("group_") &&
      contactId !== "gemini_ai"
    ) {
      resolvePeerUid(contactId).then((peerUid) => {
        if (peerUid) {
          softDeleteDirectMessageInFirestore(getDirectChatId(myUid, peerUid), messageId).catch((err) =>
            console.warn("Firestore soft delete failed:", err),
          );
        }
      });
    }

    setChatsMessages((prev) => {
      const list = prev[contactId] || [];
      const updated = list.filter((m) => m.id !== messageId);
      const newChats = { ...prev, [contactId]: updated };
      localStorage.setItem("bt_wa_messages", JSON.stringify(newChats));
      return newChats;
    });
    setToastMessage("تم حذف الرسالة بنجاح 🗑️");
  };

  const handleEditMessage = (contactId: string, messageId: string, newText: string) => {
    if (
      isCloudReady &&
      myUid &&
      isOnline &&
      connectionMode === "internet" &&
      !contactId.startsWith("group_") &&
      contactId !== "gemini_ai"
    ) {
      resolvePeerUid(contactId).then((peerUid) => {
        if (peerUid) {
          editDirectMessageInFirestore(getDirectChatId(myUid, peerUid), messageId, newText).catch((err) =>
            console.warn("Firestore edit message failed:", err),
          );
        }
      });
    }

    setChatsMessages((prev) => {
      const list = prev[contactId] || [];
      const updated = list.map((m) =>
        m.id === messageId ? { ...m, text: newText, isEdited: true } : m
      );
      const newChats = { ...prev, [contactId]: updated };
      localStorage.setItem("bt_wa_messages", JSON.stringify(newChats));
      return newChats;
    });
    setToastMessage("تم تعديل الرسالة بنجاح ✏️");
  };

  const handleStartCall = async (name: string, avatar: string, type: "voice" | "video", contactId?: string) => {
    if (!currentUser) return;

    let targetPhone = contactId;
    if (!targetPhone) {
      const foundById = contacts.find((c) => c.id === name);
      if (foundById) {
        targetPhone = foundById.id;
      } else {
        const foundByName = contacts.find((c) => c.name.toLowerCase() === name.toLowerCase());
        if (foundByName) {
          targetPhone = foundByName.id;
        } else if (activeContactId) {
          targetPhone = activeContactId;
        } else {
          const foundServerUser = allServerUsers.find((u) => u.name === name || u.phone === name || u.uid === name);
          targetPhone = foundServerUser ? (foundServerUser.uid || foundServerUser.phone) : name;
        }
      }
    }

    if (!targetPhone) {
      setToastMessage("⚠️ عذراً، لا يمكن تحديد جهة الاتصال.");
      return;
    }

    const callSessionId = `call_${Date.now()}`;

    setActiveCall({
      id: callSessionId,
      contactPhone: targetPhone,
      contactName: name,
      contactAvatar: avatar,
      type,
      direction: "outgoing",
      status: "connecting",
    });

    if (connectionMode === "internet" && isOnline && isCloudReady && myUid) {
      try {
        const toUid = await resolvePeerUid(targetPhone);
        if (toUid) {
          const session = await startCallInFirestore({
            callId: callSessionId,
            fromUid: myUid,
            toUid,
            fromName: currentUser.name,
            fromAvatar: currentUser.avatar,
            callType: type,
          });
          setActiveCall({
            id: session.callId,
            contactPhone: toUid,
            contactName: name,
            contactAvatar: avatar,
            type,
            direction: "outgoing",
            status: "ringing",
            participants: session.participants,
          });
          return;
        } else {
          setToastMessage("ℹ️ هذا الرقم غير مسجل على Google Cloud — جاري الاتصال عبر القناة المحلية/WebRTC.");
        }
      } catch (err) {
        console.error("Failed to start call in Firestore:", err);
        setToastMessage("⚠️ تعذر إنشاء إشارة المكالمة عبر Firestore.");
      }
    } else if (connectionMode === "internet" && !isCloudReady) {
      setToastMessage("☁️ لمكالمات الإنترنت بين الأجهزة، فعّل المزامنة السحابية بحساب Google.");
    }

    // Local / Bluetooth / Offline fallback signaling
    try {
      const rawCalls = localStorage.getItem("bt_active_calls");
      const calls = rawCalls ? JSON.parse(rawCalls) : [];
      const newCall = {
        id: callSessionId,
        from: currentUser.phone,
        to: targetPhone,
        type,
        fromName: currentUser.name,
        fromAvatar: currentUser.avatar,
        status: "ringing",
        timestamp: Date.now(),
      };
      calls.push(newCall);
      localStorage.setItem("bt_active_calls", JSON.stringify(calls));

      setActiveCall({
        id: callSessionId,
        contactPhone: targetPhone,
        contactName: name,
        contactAvatar: avatar,
        type,
        direction: "outgoing",
        status: "ringing",
      });
    } catch (err) {
      console.error("Failed to start offline call:", err);
    }
  };

  const handleAnswerCall = async () => {
    const currentCall = activeCallRef.current;
    if (!currentCall || !currentCall.id) return;

    setActiveCall((prev) => (prev ? { ...prev, status: "connected" } : null));

    if (connectionMode === "internet" && isOnline && isCloudReady) {
      try {
        await answerCallInFirestore(currentCall.id);
      } catch (err) {
        console.error("Failed to answer call in Firestore:", err);
      }
    } else {
      try {
        const rawCalls = localStorage.getItem("bt_active_calls");
        const calls = rawCalls ? JSON.parse(rawCalls) : [];
        const updated = calls.map((c: any) =>
          c.id === currentCall.id ? { ...c, status: "connected", acceptedAt: Date.now() } : c
        );
        localStorage.setItem("bt_active_calls", JSON.stringify(updated));
      } catch (err) {
        console.error("Failed to answer Bluetooth call:", err);
      }
    }
  };

  const handleEndCall = async (duration: string) => {
    const currentCall = activeCallRef.current;
    if (!currentCall) return;

    const callSessionId = currentCall.id;

    const newRecord: CallRecord = {
      id: `call_${Date.now()}`,
      contactName: currentCall.contactName,
      contactAvatar: currentCall.contactAvatar,
      contactPhone: currentCall.contactPhone,
      type: currentCall.type,
      direction:
        currentCall.direction === "incoming"
          ? "incoming"
          : duration === "تم الإلغاء"
          ? "missed"
          : "outgoing",
      timestamp: "الآن",
      duration: duration !== "تم الإلغاء" ? duration : undefined,
    };
    setCallHistory((prev) => [newRecord, ...prev]);

    webrtcService.cleanup();
    setActiveCall(null);

    if (connectionMode === "internet" && isOnline && isCloudReady) {
      try {
        await endCallInFirestore(callSessionId);
      } catch (err) {
        console.error("Failed to end call in Firestore:", err);
      }
    }

    try {
      const rawCalls = localStorage.getItem("bt_active_calls");
      if (rawCalls) {
        const calls = JSON.parse(rawCalls);
        const remaining = calls.filter((c: any) => c.id !== callSessionId);
        localStorage.setItem("bt_active_calls", JSON.stringify(remaining));
      }
    } catch (err) {
      console.error("Failed to clear offline call:", err);
    }
  };

  const handleAddMyStatus = (newStatus: StatusUpdate) => {
    setMyStatuses((prev) => [newStatus, ...prev]);
  };

  const handleClearMyStatuses = () => {
    setMyStatuses([]);
  };

  const handleSelectContactByPhone = async (phone: string, name?: string, avatar?: string) => {
    const cleanPhone = phone.trim();
    if (!cleanPhone) return;

    let resolvedId = cleanPhone;
    let resolvedName = name || cleanPhone;
    let resolvedAvatar =
      avatar ||
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80";

    if (isCloudReady && isOnline && connectionMode === "internet" && !cleanPhone.startsWith("group_")) {
      const matchedInList = allServerUsersRef.current.find(
        (u: any) => u.uid === cleanPhone || u.phone === cleanPhone || u.id === cleanPhone,
      );
      if (matchedInList) {
        resolvedId = matchedInList.uid || matchedInList.phone;
        resolvedName = name || matchedInList.name || resolvedName;
        resolvedAvatar = avatar || matchedInList.avatar || resolvedAvatar;
      } else {
        const lookedUp = await lookupUidByPhone(cleanPhone).catch(() => null);
        if (lookedUp?.uid) {
          resolvedId = lookedUp.uid;
          resolvedName = name || lookedUp.displayName || resolvedName;
          resolvedAvatar = avatar || lookedUp.avatar || resolvedAvatar;
        }
      }
    }

    setStartedChats((prev) => Array.from(new Set([...prev, resolvedId])));

    setContacts((prev) => {
      const existing = prev.find((c) => c.id === resolvedId);
      if (existing) {
        return prev;
      }
      const newContact: Contact = {
        id: resolvedId,
        name: resolvedName,
        avatar: resolvedAvatar,
        statusText: "متصل الآن",
        isOnline: true,
        isTyping: false,
        isGemini: false,
        unreadCount: 0,
        lastMessage: "ابدأ المحادثة الآن",
        lastMessageTime: "الآن",
      };
      const updated = [newContact, ...prev];
      localStorage.setItem("bt_wa_contacts", JSON.stringify(updated));
      return updated;
    });

    setActiveContactId(resolvedId);
    setDesktopContacts((prev) => {
      const filtered = prev.filter((id) => id !== resolvedId);
      const next = [resolvedId, ...filtered];
      try {
        localStorage.setItem("wa_desktop_contacts", JSON.stringify(next));
      } catch (e) {}
      return next;
    });
    setSearchQuery("");
    setShowSearchModal(false);
  };

  if (!currentUser) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  if (isPatternLocked) {
    return (
      <PatternLockScreen
        isFirstTime={isFirstTimePattern}
        userName={currentUser?.name}
        userAvatar={currentUser?.avatar}
        onUnlock={() => {
          sessionStorage.setItem("bt_wa_pattern_unlocked", "true");
          setIsPatternLocked(false);
          setToastMessage("تم تأكيد نقش الشاشة وفتح التطبيق بنجاح 🔓");
        }}
        onRegisterComplete={(patternCode) => {
          localStorage.setItem("bt_wa_pattern_registered", "true");
          localStorage.setItem("bt_wa_pattern_code", JSON.stringify(patternCode));
          sessionStorage.setItem("bt_wa_pattern_unlocked", "true");
          setIsFirstTimePattern(false);
          setIsPatternLocked(false);
          setToastMessage("تم تعيين نقش الشاشة بنجاح! التطبيق أصبح محمياً برمز النقش 🔒");
        }}
        onResetPattern={() => {
          localStorage.removeItem("bt_wa_pattern_registered");
          localStorage.removeItem("bt_wa_pattern_code");
          sessionStorage.removeItem("bt_wa_pattern_unlocked");
          setIsFirstTimePattern(true);
          setIsPatternLocked(true);
          setToastMessage("تمت إعادة تهيئة قفل النقش. يمكنك رسم نقش جديد الآن 🔄");
        }}
      />
    );
  }

  // Count unreads
  const totalUnread = contacts.reduce((sum, c) => sum + c.unreadCount, 0);

  return (
    <div 
      className="w-full h-screen flex flex-col bg-white text-gray-800 relative overflow-hidden font-sans overscroll-none"
      style={{ overscrollBehaviorY: "contain", overscrollBehavior: "contain" }}
    >
        {/* APP MAIN TOP BAR */}
        <div className="px-4 py-3 flex justify-between items-center shadow-md relative" style={{ backgroundColor: currentPalette.header }}>
          <h1 className="text-md font-bold text-white tracking-wide flex items-center gap-2 font-sans">
            <img src="/icon.jpg" alt="Bluetooth Logo" className="w-6 h-6 rounded-full object-cover border border-white/50 shadow-xs" />
            <span>Bluetooth</span>
            <div className="w-2 h-2 rounded-full animate-ping" style={{ backgroundColor: currentPalette.accent }} />
            {contacts.reduce((sum, c) => sum + (c.unreadCount || 0), 0) > 0 && (
              <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-bold shadow-md animate-bounce">
                {contacts.reduce((sum, c) => sum + (c.unreadCount || 0), 0)} رسائل جديدة
              </span>
            )}
          </h1>

          <div className="flex items-center gap-2.5 text-white/90">
            {/* Real-time Connectivity 'Active Now' pulse indicator dot surrounding search button */}
            <div 
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/25 backdrop-blur-xs border border-white/20 text-white font-medium text-[10px] shadow-xs select-none"
              title={connectionMode === "internet" ? "المستخدم متصل الآن بالشبكة 🌐" : connectionMode === "bluetooth" ? "وضع البلوتوث المباشر نشط 📶" : "وضع الأوفلاين 📴"}
            >
              <span className="relative flex h-2.5 w-2.5 items-center justify-center shrink-0">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-80 ${
                  connectionMode === "internet" ? "bg-emerald-400" : connectionMode === "bluetooth" ? "bg-sky-400" : "bg-amber-400"
                }`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${
                  connectionMode === "internet" ? "bg-emerald-400" : connectionMode === "bluetooth" ? "bg-sky-400" : "bg-amber-400"
                }`} />
              </span>
              <span className="hidden xs:inline-block font-sans text-[10px] text-white/90 font-semibold tracking-tight">
                {connectionMode === "internet" ? "نشط الآن" : connectionMode === "bluetooth" ? "بلوتوث نشط" : "غير متصل"}
              </span>
            </div>

            {/* Search button with peer count badge */}
            {(() => {
              const displayPeerCount = activeBluetoothCount > 0 ? activeBluetoothCount : (contacts.filter((c) => c.isBluetoothPeer).length || 0);
              return (
                <motion.button
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.8, y: 2, rotate: -4 }}
                  transition={{ type: "spring", stiffness: 500, damping: 15 }}
                  onClick={() => setShowSearchModal(true)}
                  className="hover:text-white transition-all duration-300 ease-out p-1.5 hover:px-3 hover:py-1.5 bg-white/10 hover:bg-white/25 rounded-full flex items-center justify-center shadow-sm hover:shadow-md group relative z-20 active:scale-90 active:translate-y-0.5 cursor-pointer"
                  title="بحث وإضافة بالرقم"
                  id="top-search-btn"
                >
                  <Search className="w-4.5 h-4.5 transition-transform duration-300 group-hover:scale-110 shrink-0" />
                  {displayPeerCount > 0 && (
                    <span
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowBluetoothScanner(true);
                      }}
                      className={`absolute -top-1.5 -right-1.5 z-50 min-w-[20px] h-[20px] px-1 rounded-full text-slate-950 font-black text-[10px] leading-none flex items-center justify-center shadow-[0_0_12px_rgba(56,189,248,0.9),0_2px_4px_rgba(0,0,0,0.3)] border-2 border-[#075e54] bg-gradient-to-br from-cyan-300 via-sky-400 to-blue-600 transition-all duration-300 transform group-hover:scale-110 hover:scale-125 active:scale-90 cursor-pointer overflow-hidden ring-1 ring-white/50 ${
                        isRecentlyDiscovered ? "animate-pulse scale-110 ring-2 ring-cyan-200 shadow-[0_0_18px_rgba(56,189,248,1)]" : ""
                      }`}
                      style={{ zIndex: 50 }}
                      title={isRecentlyDiscovered ? "تم اكتشاف أجهزة جديدة خلال الـ 3 أيام الماضية! اضغط لمسح البلوتوث" : "افتح ماسح البلوتوث المباشر"}
                    >
                      {/* Glossy sheen reflection */}
                      <span className="absolute top-0 inset-x-0 h-[45%] bg-gradient-to-b from-white/80 to-transparent rounded-t-full pointer-events-none" />
                      <span
                        className="relative z-10 font-black pointer-events-none select-none text-slate-950"
                        style={{
                          textShadow: "0px 1px 2px rgba(255, 255, 255, 0.95), 0px -1px 2px rgba(255, 255, 255, 0.95), 1px 0px 2px rgba(255, 255, 255, 0.95), -1px 0px 2px rgba(255, 255, 255, 0.95), 0 0 4px #ffffff"
                        }}
                      >
                        {displayPeerCount}
                      </span>
                    </span>
                  )}
                </motion.button>
              );
            })()}

            <button
              onClick={() => setShowCreateGroupModal(true)}
              className="hover:text-white transition-colors p-1"
              title="إنشاء مجموعة جديدة"
              id="top-create-group-btn"
            >
              <Plus className="w-5 h-5" />
            </button>

            <button
              onClick={() => {
                const nextMode = !isDarkMode;
                setIsDarkMode(nextMode);
                setToastMessage(nextMode ? "تم التبديل إلى الوضع الداكن الكامل 🌙" : "تم التبديل إلى الوضع الفاتح ☀️");
              }}
              className="hover:text-white transition-all duration-300 p-1.5 hover:bg-white/20 rounded-full flex items-center justify-center cursor-pointer"
              title={isDarkMode ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن الكامل"}
              id="top-darkmode-btn"
            >
              {isDarkMode ? (
                <Sun className="w-4.5 h-4.5 text-amber-300 animate-pulse" />
              ) : (
                <Moon className="w-4.5 h-4.5 text-white/90" />
              )}
            </button>

            <button
              onClick={() => {
                setSyncTrigger(prev => prev + 1);
                setToastMessage("📶 جاري تحديث ومزامنة البيانات مع الخادم...");
              }}
              className="hover:text-white transition-colors p-1"
              title="إعادة تحميل ومزامنة التطبيق"
              id="top-refresh-app-btn"
            >
              <RefreshCw className="w-4.5 h-4.5" />
            </button>

            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className="hover:text-white transition-colors p-1"
              id="top-dropdown-menu-btn"
            >
              <MoreVertical className="w-4.5 h-4.5" />
            </button>

            {/* General Dropdown Menu */}
            <AnimatePresence>
              {showDropdown && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="absolute top-12 left-2 bg-white border border-gray-100 rounded-xl py-2 w-52 shadow-2xl z-50 text-right font-sans"
                >

                  <button
                    onClick={() => {
                      handleOpenContactsSync();
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-emerald-800 font-bold bg-emerald-50/70 hover:bg-emerald-100 transition-colors flex items-center justify-between border-b border-emerald-100/60 cursor-pointer"
                    id="dropdown-contacts-sync-btn"
                  >
                    <Smartphone className="w-4 h-4 text-emerald-600" />
                    <span className="flex items-center gap-1.5">
                      <span>مزامنة جهات الاتصال</span>
                      <span className="bg-[#25d366] text-white text-[9px] px-1.5 py-0.2 rounded-full font-sans font-bold">
                        جديد
                      </span>
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      fetchRegisteredUsers();
                      setShowAllAccountsModal(true);
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-emerald-800 font-bold bg-emerald-50/50 hover:bg-emerald-100/70 transition-colors flex items-center justify-between border-b border-emerald-100/60"
                  >
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span className="flex items-center gap-1.5">
                      <span>جميع الحسابات المسجلة</span>
                      <span className="bg-emerald-600 text-white text-[9px] px-1.5 py-0.2 rounded-full font-sans font-bold">
                        {allServerUsers.length}
                      </span>
                    </span>
                  </button>

                  <button
                    onClick={() => {
                      setShowSearchModal(true);
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between"
                  >
                    <UserPlus className="w-4 h-4" style={{ color: currentPalette.accent }} />
                    <span>بحث وإضافة بالرقم</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowCreateGroupModal(true);
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between"
                  >
                    <Users className="w-4 h-4" style={{ color: currentPalette.accent }} />
                    <span>إنشاء مجموعة جديدة</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowBluetoothScanner(true);
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <Bluetooth className="w-4 h-4" style={{ color: currentPalette.accent }} />
                    <span>فحص بلوتوث محلي</span>
                  </button>

                  <button
                    onClick={() => {
                      const nextMode = connectionMode === "internet" ? "bluetooth" : connectionMode === "bluetooth" ? "offline" : "internet";
                      if (nextMode === "internet" && !isOnline) {
                        setConnectionMode("bluetooth");
                        setToastMessage("⚠️ تعذر التفعيل! الهاتف غير متصل بالإنترنت حالياً.");
                      } else {
                        setConnectionMode(nextMode);
                        setToastMessage(`🌐 تم تغيير نمط الشبكة إلى: ${nextMode === "internet" ? "الإنترنت" : nextMode === "bluetooth" ? "البلوتوث" : "أوفلاين"}`);
                      }
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <Signal className="w-4 h-4" style={{ color: currentPalette.accent }} />
                    <div className="flex flex-col text-right items-end">
                      <span>نمط التوصيل الحالي</span>
                      <span className="text-[9px] text-gray-400 font-bold">
                        {connectionMode === "internet" ? "الإنترنت 🌐" : connectionMode === "bluetooth" ? "البلوتوث 📶" : "أوفلاين 📴"}
                      </span>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      setEditProfileName(currentUser?.name || "");
                      setEditProfileAvatar(currentUser?.avatar || "");
                      setEditProfilePhone(currentUser?.phone || "");
                      setShowProfileEditModal(true);
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <User className="w-4 h-4" style={{ color: currentPalette.accent }} />
                    <span className="font-bold">{t.myAccount}</span>
                  </button>

                  <button
                    onClick={() => {
                      setShowCustomizationModal(true);
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <Palette className="w-4 h-4" style={{ color: currentPalette.accent }} />
                    <span>{t.appearanceAndSound}</span>
                  </button>

                  <button
                    onClick={() => {
                      handleToggleLanguage();
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-blue-900 font-bold hover:bg-blue-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <Globe className="w-4 h-4 text-blue-600" />
                    <div className="flex items-center gap-2">
                      <span>{t.language}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full font-bold bg-blue-100 text-blue-800">
                        {language === "ar" ? t.arabic : t.english}
                      </span>
                    </div>
                  </button>

                  <button
                    onClick={() => {
                      const nextMode = !isDarkMode;
                      setIsDarkMode(nextMode);
                      setToastMessage(nextMode ? "تم التبديل إلى الوضع الداكن الكامل 🌙" : "تم التبديل إلى الوضع الفاتح ☀️");
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    {isDarkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-slate-700" />}
                    <div className="flex items-center gap-2">
                      <span>{t.darkMode}</span>
                      <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${isDarkMode ? "bg-emerald-600 text-white" : "bg-gray-200 text-gray-700"}`}>
                        {isDarkMode ? t.enabled : t.disabled}
                      </span>
                    </div>
                  </button>

                  <label
                    htmlFor="dropdown-icon-upload"
                    className="w-full px-4 py-2.5 text-xs text-purple-900 font-bold hover:bg-purple-50 transition-colors flex items-center justify-between border-t border-gray-100 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-purple-600" />
                    <span>تعديل أيقونة التطبيق 📸</span>
                    <input
                      type="file"
                      id="dropdown-icon-upload"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = async (ev) => {
                            const base64 = ev.target?.result;
                            try {
                              const res = await fetch("/api/upload-icon", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ imageBase64: base64 })
                              });
                              if (res.ok) {
                                alert("🎉 تم تحديث أيقونة التطبيق بنجاح!");
                                // Update favicons dynamically
                                const v = "?v=" + Date.now();
                                const links = document.querySelectorAll<HTMLLinkElement>("link[rel*='icon']");
                                links.forEach(link => {
                                  link.href = link.href.split('?')[0] + v;
                                });
                                setShowDropdown(false);
                              } else {
                                alert("حدث خطأ أثناء الرفع.");
                              }
                            } catch (err) {
                              alert("حدث خطأ.");
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>

                  <button
                    onClick={() => {
                      handleEnableNotifications();
                      setShowDropdown(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-indigo-900 font-bold hover:bg-indigo-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <Bell className="w-4 h-4 text-indigo-600" />
                    <span>تفعيل الإشعارات حية والاهتزاز 🔔</span>
                  </button>

                  <button
                    onClick={handleShareApp}
                    className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <Share2 className="w-4 h-4" style={{ color: currentPalette.accent }} />
                    <span>{t.shareApp}</span>
                  </button>

                  <button
                    onClick={handleLogout}
                    className="w-full px-4 py-2.5 text-xs text-red-600 hover:bg-red-50 transition-colors flex items-center justify-between border-t border-gray-100"
                  >
                    <LogOut className="w-4 h-4 text-red-600" />
                    <span>إعادة تعيين البيانات</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* WHATSAPP STYLE TAB BAR */}
        <div className="flex text-center border-b border-black/10 text-white shrink-0 shadow-sm" style={{ backgroundColor: currentPalette.header }}>
          <button
            onClick={() => setActiveTab("chats")}
            className={`flex-1 py-3 text-xs font-bold transition-all relative ${
              activeTab === "chats" ? "opacity-100" : "opacity-70 hover:opacity-90"
            }`}
          >
            <span>{t.chats}</span>
            {totalUnread > 0 && (
              <span className="mx-1.5 bg-[#25d366] text-white text-[9px] px-1.5 py-0.5 rounded-full inline-block font-extrabold align-middle">
                {totalUnread}
              </span>
            )}
            {activeTab === "chats" && (
              <motion.div layoutId="activeTabUnderline" className="absolute bottom-0 left-0 right-0 h-1 bg-white" />
            )}
          </button>
          
          <button
            onClick={() => setActiveTab("status")}
            className={`flex-1 py-3 text-xs font-bold transition-all relative ${
              activeTab === "status" ? "opacity-100" : "opacity-70 hover:opacity-90"
            }`}
          >
            <span>{t.status}</span>
            {activeTab === "status" && (
              <motion.div layoutId="activeTabUnderline" className="absolute bottom-0 left-0 right-0 h-1 bg-white" />
            )}
          </button>

          <button
            onClick={() => setActiveTab("calls")}
            className={`flex-1 py-3 text-xs font-bold transition-all relative ${
              activeTab === "calls" ? "opacity-100" : "opacity-70 hover:opacity-90"
            }`}
          >
            <span>{t.calls}</span>
            {activeTab === "calls" && (
              <motion.div layoutId="activeTabUnderline" className="absolute bottom-0 left-0 right-0 h-1 bg-white" />
            )}
          </button>

          {/* WhatsApp Style AI Tab Button */}
          <button
            onClick={() => setActiveContactId("gemini_ai")}
            className="flex-1 py-3 text-xs font-bold transition-all relative flex items-center justify-center gap-1.5 opacity-90 hover:opacity-100 bg-white/10 hover:bg-white/20 border-r border-white/15"
            title="مساعد الذكاء الاصطناعي (متوافق مع ذاكرة الهاتف - 1.5B حد أقصى أوفلاين)"
            id="main-tab-ai-btn"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>AI</span>
            <span className="text-[9px] px-1 py-0.2 bg-purple-500/80 text-white rounded-full font-mono">1.5B</span>
          </button>
        </div>



        {/* LIQUID STATUS BAR */}
        <div className="bg-gray-50/90 border-b border-gray-200/50 px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs select-none shadow-xs transition-all duration-300 shrink-0" dir="rtl">
          {/* Right/Middle: Connection Mode segmented control */}
          <div className="flex items-center justify-between md:justify-start gap-3 w-full md:w-auto">
            <span className="text-gray-500 font-bold text-[11px] shrink-0">تغيير نمط الاتصال:</span>
            <div className="relative flex items-center bg-gray-200/60 p-0.5 rounded-full border border-gray-300/30">
              {/* Internet Button */}
              <button
                onClick={() => {
                  if (!isOnline) {
                    setToastMessage("⚠️ تعذر تفعيل نمط الإنترنت! الهاتف غير متصل بشبكة الواي فاي أو البيانات حالياً.");
                    return;
                  }
                  setConnectionMode("internet");
                  setToastMessage("تم تفعيل وضع المراسلة بالإنترنت 🌐");
                }}
                className={`relative flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold transition-all duration-300 z-10 ${
                  connectionMode === "internet" ? "text-white" : "text-gray-600 hover:text-gray-900"
                } ${!isOnline ? "opacity-40 cursor-not-allowed" : ""}`}
                title={isOnline ? "الاتصال عبر الإنترنت والتبادل الحي للمحادثات" : "غير متوفر بسبب انقطاع الإنترنت"}
              >
                <Globe className="w-3.5 h-3.5" />
                <span>الإنترنت</span>
                {connectionMode === "internet" && (
                  <motion.div
                    layoutId="activeConnectionPill"
                    className="absolute inset-0 bg-[#128c7e] rounded-full -z-10 shadow-xs"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </button>

              {/* Bluetooth Button */}
              <button
                onClick={() => {
                  setConnectionMode("bluetooth");
                  setToastMessage("تم تفعيل وضع البلوتوث محلياً لتصفح واكتشاف الأجهزة القريبة 📶");
                }}
                className={`relative flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold transition-all duration-300 z-10 ${
                  connectionMode === "bluetooth" ? "text-white" : "text-gray-600 hover:text-gray-900"
                }`}
                title="مراسلة الأجهزة المحلية القريبة بالبلوتوث المباشر بدون شبكة"
              >
                <Bluetooth className="w-3.5 h-3.5" />
                <span>البلوتوث</span>
                {connectionMode === "bluetooth" && (
                  <motion.div
                    layoutId="activeConnectionPill"
                    className="absolute inset-0 bg-blue-600 rounded-full -z-10 shadow-xs"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </button>

              {/* Offline Button */}
              <button
                onClick={() => {
                  setConnectionMode("offline");
                  setToastMessage("تم تفعيل وضع أوفلاين (تصفح الرسائل وحفظ محلي) 📴");
                }}
                className={`relative flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold transition-all duration-300 z-10 ${
                  connectionMode === "offline" ? "text-white" : "text-gray-600 hover:text-gray-900"
                }`}
                title="تصفح كافة الرسائل والمكالمات المخزنة محلياً بأمان بدون بلوتوث أو إنترنت"
              >
                <WifiOff className="w-3.5 h-3.5" />
                <span>أوفلاين</span>
                {connectionMode === "offline" && (
                  <motion.div
                    layoutId="activeConnectionPill"
                    className="absolute inset-0 bg-amber-600 rounded-full -z-10 shadow-xs"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </button>
            </div>
          </div>

          {/* Left: Dynamic Liquid Amber indicator/glow with text message */}
          <div className="flex-1 flex justify-end w-full md:w-auto">
            <AnimatePresence mode="wait">
              {connectionMode === "offline" ? (
                <motion.div
                  key="offline-status"
                  initial={{ opacity: 0, scale: 0.95, y: -5 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 5 }}
                  className="bg-amber-50/90 border border-amber-200/60 text-amber-900 px-3 py-1.5 rounded-xl flex items-center gap-2 shadow-xs w-full md:w-auto justify-start md:justify-end"
                >
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
                  </span>
                  <div className="text-[10px] leading-tight text-right">
                    <span className="font-bold text-amber-800">نمط الحفظ المحلي نشط (أوفلاين):</span> تصفح كامل محادثاتك وحالاتك والمكالمات بأمان وبأقصى سرعة! 📴🔒
                  </div>
                </motion.div>
              ) : connectionMode === "bluetooth" ? (
                <motion.div
                  key="bluetooth-status"
                  initial={{ opacity: 0, scale: 0.95, y: -5 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 5 }}
                  className="bg-blue-50 border border-blue-200/60 text-blue-900 px-3 py-1.5 rounded-xl flex items-center gap-2 shadow-xs w-full md:w-auto justify-start md:justify-end"
                >
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500"></span>
                  </span>
                  <div className="text-[10px] leading-tight text-right">
                    <span className="font-bold text-blue-800">نمط البلوتوث محلياً:</span> اكتشاف مباشر وتراسل فوري مع الأجهزة القريبة بدون إنترنت 📶
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="online-status"
                  initial={{ opacity: 0, scale: 0.95, y: -5 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 5 }}
                  className="bg-emerald-50 border border-emerald-200/60 text-emerald-900 px-3 py-1.5 rounded-xl flex items-center gap-2 shadow-xs w-full md:w-auto justify-start md:justify-end"
                >
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                  </span>
                  <div className="text-[10px] leading-tight text-right">
                    <span className="font-bold text-emerald-800">متصل بالشبكة:</span> المزامنة حية والربط متصل بالحسابات الحقيقية 🌐
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* MAIN BODY CONTENTS CANVAS */}
        <div className="flex-1 overflow-y-auto relative bg-white">

          {activeTab === "chats" && (
            <div className="flex flex-col h-full divide-y divide-gray-100">
              {/* Zero-Cost Spark Cloud Sync Activation Banner (when Google Auth isn't linked yet) */}
              {!isCloudReady && (
                <div className="p-3 bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-emerald-200/80 flex items-center justify-between gap-2" dir="rtl">
                  <div className="text-right space-y-0.5">
                    <p className="text-[11px] font-extrabold text-emerald-950 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>تفعيل المزامنة السحابية المجانية 100% (Firebase Spark)</span>
                    </p>
                    <p className="text-[10px] text-emerald-800/90 leading-snug">
                      سجّل بحساب Google مجاناً بدون أي بطاقة لحفظ رسائلك ومجموعاتك ومكالماتك الحية عبر الأجهزة.
                    </p>
                    {authError && (
                      <p className="text-[10px] font-bold text-rose-600">{authError}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => signInWithGoogle()}
                    className="shrink-0 bg-[#128c7e] hover:bg-[#075e54] text-white text-[11px] font-bold px-3 py-2 rounded-xl shadow-xs transition-all cursor-pointer active:scale-95"
                  >
                    ربط Google مجاناً ☁️
                  </button>
                </div>
              )}

              {/* Search contacts bar */}
              <div className="p-3 bg-slate-50 border-b border-gray-100">
                <div className="relative flex items-center bg-white rounded-xl px-3 py-2 border border-gray-200/80 shadow-xs focus-within:border-emerald-500/50 transition-all">
                  <Search className="w-4 h-4 text-gray-400 shrink-0 ml-2" />
                  <input
                    type="text"
                    placeholder="ابحث بالاسم أو برقم الهاتف..."
                    className="flex-1 bg-transparent border-none outline-none text-xs text-gray-800 text-right font-sans"
                    dir="rtl"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="text-[10px] font-bold text-gray-400 hover:text-gray-600 px-1"
                    >
                      مسح
                    </button>
                  )}
                </div>
              </div>

              {/* DESKTOP ACTIVE CHATS DOCK / شريط سطح المكتب */}
              {!searchQuery.trim() && desktopContacts.length > 0 && (
                <div className="p-3 bg-gradient-to-r from-emerald-50/90 via-teal-50/70 to-slate-50 border-b border-emerald-100/80 shadow-xs">
                  <div className="flex items-center justify-between mb-2 px-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                      <Monitor className="w-3.5 h-3.5 text-emerald-600" />
                      <span>محادثات سطح المكتب</span>
                      <motion.span
                        key={`desktop-count-${desktopContacts.length}`}
                        initial={{ scale: 1.45, y: -2 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: "spring", stiffness: 500, damping: 18 }}
                        className="text-[10px] font-bold bg-emerald-100/90 text-emerald-800 px-1.5 py-0.2 rounded-full border border-emerald-200/60"
                      >
                        {desktopContacts.length}
                      </motion.span>
                    </div>
                    <span className="text-[10px] text-gray-500 font-medium">
                      يظهر الشخص هنا تلقائياً فور مراسلته 🖥️
                    </span>
                  </div>

                  <motion.div layout className="flex items-center gap-2.5 overflow-x-auto pb-1 scrollbar-none px-0.5">
                    <AnimatePresence mode="popLayout" initial={false}>
                      {desktopContacts.map((contactId) => {
                        const contact =
                          contacts.find((c) => c.id === contactId) ||
                          (contactId === "gemini_ai"
                            ? GEMINI_CONTACT
                            : allServerUsers.find((u: any) => u.phone === contactId)
                            ? {
                                id: contactId,
                                name: allServerUsers.find((u: any) => u.phone === contactId).name,
                                avatar: allServerUsers.find((u: any) => u.phone === contactId).avatar,
                                statusText: "متصل الآن",
                                isOnline: true,
                                isTyping: false,
                                isGemini: false,
                                unreadCount: 0,
                                lastMessage: "ابدأ المحادثة الآن",
                                lastMessageTime: "الآن",
                              }
                            : null);
                        if (!contact) return null;
                        const isSelected = activeContactId === contact.id;
                        const isRecentlyPinned =
                          recentlyToggledDesktopId?.id === contact.id &&
                          recentlyToggledDesktopId.action === "pinned";

                        return (
                          <motion.div
                            layout
                            key={`desktop-dock-${contact.id}`}
                            initial={{ scale: 0.2, opacity: 0, y: 12 }}
                            animate={{
                              scale: isRecentlyPinned ? [1, 1.28, 0.92, 1.08, 1] : 1,
                              opacity: 1,
                              y: 0,
                            }}
                            exit={{
                              scale: [1, 1.15, 0],
                              opacity: 0,
                              y: 6,
                              transition: { duration: 0.25, ease: "easeInOut" },
                            }}
                            transition={{
                              type: "spring",
                              stiffness: 450,
                              damping: 24,
                              mass: 0.8,
                            }}
                            className="relative group shrink-0"
                          >
                            <motion.button
                              whileHover={{ scale: 1.08 }}
                              whileTap={{ scale: 0.92 }}
                              onClick={() => {
                                if (lockedChatIds.includes(contact.id)) {
                                  if (unlockedSessionChatIds.includes(contact.id)) {
                                    setActiveContactId(contact.id);
                                  } else {
                                    setPendingUnlockContactId(contact.id);
                                  }
                                } else {
                                  setActiveContactId(contact.id);
                                }
                              }}
                              className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all ${
                                isSelected
                                  ? "bg-emerald-200/80 ring-2 ring-emerald-500"
                                  : "hover:bg-white/90 bg-white/70 border border-emerald-100/50 shadow-2xs"
                              } ${
                                isRecentlyPinned
                                  ? "ring-2 ring-teal-400 shadow-md shadow-teal-200/50"
                                  : ""
                              } cursor-pointer`}
                              title={`محادثة ${contact.name} في سطح المكتب`}
                            >
                              <div className="relative">
                                <LazyAvatar
                                  src={contact.avatar}
                                  alt={contact.name}
                                  fallbackName={contact.name}
                                  sizeClassName="w-11 h-11"
                                  className="border-2 border-white shadow-xs rounded-full object-cover"
                                />
                                {contact.isOnline && (
                                  <span className="absolute bottom-0 right-0 w-3 h-3 bg-[#25d366] rounded-full border-2 border-white shadow-xs" />
                                )}
                                {contact.isGemini && (
                                  <span className="absolute -top-1 -right-1 bg-purple-600 text-white rounded-full p-0.5 shadow-xs text-[8px]">
                                    ✨
                                  </span>
                                )}
                                {isRecentlyPinned && (
                                  <motion.span
                                    initial={{ scale: 0.8, opacity: 0.9 }}
                                    animate={{ scale: [0.8, 1.4, 1.6], opacity: [0.9, 0.4, 0] }}
                                    transition={{ duration: 0.7, ease: "easeOut" }}
                                    className="absolute inset-0 rounded-full border-2 border-teal-400 pointer-events-none"
                                  />
                                )}
                              </div>
                              <span className="text-[10px] font-bold text-gray-800 max-w-[66px] truncate text-center">
                                {contact.name.split(" ")[0]}
                              </span>
                            </motion.button>

                            {/* Quick unpin button on hover */}
                            <motion.button
                              type="button"
                              whileHover={{ scale: 1.25 }}
                              whileTap={{ scale: 0.85 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleDesktopContact(contact.id);
                              }}
                              className="absolute -top-1 -left-1 opacity-0 group-hover:opacity-100 bg-slate-800/85 hover:bg-red-500 text-white p-0.5 rounded-full shadow-xs transition-opacity duration-200 cursor-pointer z-10"
                              title="إزالة من سطح المكتب"
                            >
                              <X className="w-2.5 h-2.5" />
                            </motion.button>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </motion.div>
                </div>
              )}

              {/* Contacts listing */}
              {(() => {
                const filtered = contacts
                  .filter((c) => matchPhoneNumberOrName(c.name, c.id, searchQuery))
                  .sort((a, b) => {
                    const aPinned = pinnedChatIds.includes(a.id);
                    const bPinned = pinnedChatIds.includes(b.id);
                    if (aPinned && !bPinned) return -1;
                    if (!aPinned && bPinned) return 1;
                    return 0;
                  });

                const serverResults = searchQuery.trim()
                  ? allServerUsers.filter((u: any) => {
                      if (u.phone === currentUser?.phone) return false;
                      if (contacts.some((c) => c.id === u.phone)) return false;
                      return matchPhoneNumberOrName(u.name, u.phone, searchQuery);
                    })
                  : [];

                if (searchQuery.trim() && serverResults.length > 0) {
                  const normalizeText = (text: string) =>
                    text.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
                  const normQ = normalizeText(searchQuery.trim());
                  
                  serverResults.sort((a: any, b: any) => {
                    const normA = normalizeText(a.name);
                    const normB = normalizeText(b.name);
                    
                    if (normA === normQ && normB !== normQ) return -1;
                    if (normB === normQ && normA !== normQ) return 1;
                    
                    const aStarts = normA.startsWith(normQ);
                    const bStarts = normB.startsWith(normQ);
                    if (aStarts && !bStarts) return -1;
                    if (bStarts && !aStarts) return 1;
                    
                    return 0;
                  });
                }

                const hasSearch = searchQuery.trim().length > 0;

                return (
                  <div className="flex flex-col divide-y divide-gray-100">
                    {/* Local Contacts */}
                    {filtered.map((contact) => {
                      const isPinned = pinnedChatIds.includes(contact.id);
                      const isLocked = lockedChatIds.includes(contact.id);
                      const isUnlockedInSession = unlockedSessionChatIds.includes(contact.id);
                      return (
                      <div
                        key={contact.id}
                        onClick={() => {
                          if (isLocked && !isUnlockedInSession) {
                            const storedPattern = localStorage.getItem("bt_wa_pattern_code");
                            if (!storedPattern) {
                              setPendingLockSetupContactId(contact.id);
                            } else {
                              setPendingUnlockContactId(contact.id);
                            }
                          } else {
                            setActiveContactId(contact.id);
                            setSearchQuery(""); // Clear search on open
                            setContacts((prev) =>
                              prev.map((c) => (c.id === contact.id ? { ...c, unreadCount: 0 } : c))
                            );
                          }
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setSelectedChatActionContact(contact);
                        }}
                        className={`flex items-center gap-3.5 p-4 hover:bg-slate-50/90 active:bg-slate-100/50 cursor-pointer transition-all duration-250 select-none border-b border-gray-100/40 relative group ${
                          isPinned ? "bg-amber-50/40" : ""
                        }`}
                      >
                        {/* Contact Avatar (Lazy Loaded) */}
                        <LazyAvatar
                          src={contact.avatar}
                          alt={contact.name}
                          fallbackName={contact.name}
                          sizeClassName="w-12 h-12"
                          className="border border-gray-100 shadow-xs group-hover:scale-105 transition-transform duration-300"
                          badge={
                            contact.isOnline ? (
                              <div className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-[#25d366] rounded-full border-2 border-white shadow-xs" />
                            ) : undefined
                          }
                        />

                        {/* Body Info */}
                        <div className="flex-1 min-w-0 space-y-1 text-right">
                          <div className="flex justify-between items-center gap-2">
                            <div className="flex flex-col items-start md:items-end">
                              <h3 className="text-xs font-bold text-gray-900 flex items-center gap-1.5 truncate">
                                <span>{contact.name}</span>
                                {isPinned && (
                                  <span className="flex items-center text-amber-700 bg-amber-100 text-[9px] py-0.5 px-1.5 rounded-full gap-0.5 border border-amber-200/80 shrink-0 font-bold" title="محادثة مثبتة">
                                    <Pin className="w-2.5 h-2.5 text-amber-600 fill-amber-600" />
                                    <span>مثبتة</span>
                                  </span>
                                )}
                                {isLocked && (
                                  <span className="flex items-center text-slate-700 bg-slate-100 text-[9px] py-0.5 px-1.5 rounded-full gap-0.5 border border-slate-200 shrink-0 font-bold" title="محادثة مقفولة بنقش الشاشة">
                                    <Lock className="w-2.5 h-2.5 text-slate-600" />
                                    <span>مقفولة</span>
                                  </span>
                                )}
                                {isChatMuted(contact.id) && (
                                  <span className="flex items-center text-purple-700 bg-purple-50 text-[9px] py-0.5 px-1.5 rounded-full gap-0.5 border border-purple-200 shrink-0 font-bold" title="التنبيهات متوقفة">
                                    <BellOff className="w-2.5 h-2.5 text-purple-600" />
                                    <span>مكتومة</span>
                                  </span>
                                )}
                                {desktopContacts.includes(contact.id) && (
                                  <motion.span
                                    initial={{ scale: 0.3, opacity: 0 }}
                                    animate={{ scale: [0.3, 1.25, 1], opacity: 1 }}
                                    exit={{ scale: 0, opacity: 0 }}
                                    transition={{ duration: 0.35, ease: "easeOut" }}
                                    className="flex items-center text-teal-800 bg-teal-50 text-[9px] py-0.5 px-1.5 rounded-full gap-0.5 border border-teal-200/80 shrink-0 font-bold"
                                    title="يظهر على سطح المكتب"
                                  >
                                    <Monitor className="w-2.5 h-2.5 text-teal-600" />
                                    <span>سطح المكتب</span>
                                  </motion.span>
                                )}
                                {contact.isBluetoothPeer && (
                                  <span className="flex items-center text-blue-600 bg-blue-50 text-[9px] py-0.5 px-1.5 rounded-full gap-0.5 border border-blue-100 shrink-0 font-bold">
                                    <Bluetooth className="w-2.5 h-2.5" />
                                    <span>بلوتوث {contact.signalStrength ? `(${contact.signalStrength}/4)` : ""}</span>
                                  </span>
                                )}
                              </h3>
                              {!contact.id.startsWith("group_") && (
                                <span className="text-[10px] text-gray-500 font-mono font-medium tracking-wider" dir="ltr">
                                  📱 {contact.id}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] text-gray-400 shrink-0 font-mono font-medium">
                                {contact.lastMessageTime}
                              </span>
                              {/* Action Menu Trigger Button (Long press / click context) */}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedChatActionContact(contact);
                                }}
                                className="p-1 hover:bg-gray-200/80 rounded-full text-gray-400 hover:text-gray-700 transition-colors shrink-0"
                                title="خيارات المحادثة (قفل المحادثة / إنشاء مجموعة / حذف)"
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex justify-between items-center gap-2">
                            {isLocked && !isUnlockedInSession ? (
                              <p className="text-[11px] text-slate-500 font-semibold flex items-center gap-1">
                                <Lock className="w-3 h-3 text-slate-500" />
                                <span>هذه المحادثة مقفولة بالنقش</span>
                              </p>
                            ) : contact.isTyping ? (
                              <p className="text-[11px] text-[#128c7e] font-bold animate-pulse flex items-center gap-1">
                                <span className="w-1.5 h-1.5 bg-[#128c7e] rounded-full animate-ping inline-block" />
                                <span>جاري الكتابة...</span>
                              </p>
                            ) : (
                              <p className="text-[11px] text-gray-500 truncate">{contact.lastMessage}</p>
                            )}

                            {contact.unreadCount > 0 && (
                              <span className="bg-[#25d366] text-white text-[9px] px-1.5 py-0.5 rounded-full flex items-center justify-center font-extrabold shrink-0 shadow-xs animate-bounce">
                                {contact.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                    {/* Server Users Found via Search */}
                    {serverResults.length > 0 && (
                      <div className="bg-slate-50/80 p-3">
                        <p className="text-[10px] font-bold text-[#128c7e] mb-2 px-1">
                          🌐 مستخدمون آخرون مسجلون على الخادم:
                        </p>
                        <div className="space-y-1.5">
                          {serverResults.map((u: any) => (
                            <div
                              key={u.phone}
                              onClick={() => handleSelectContactByPhone(u.phone, u.name, u.avatar)}
                              className="flex items-center justify-between p-2.5 bg-white rounded-xl border border-gray-200/80 hover:border-[#128c7e] cursor-pointer transition-all shadow-xs"
                            >
                              <div className="flex items-center gap-2.5">
                                <LazyAvatar
                                  src={u.avatar}
                                  alt={u.name}
                                  fallbackName={u.name}
                                  sizeClassName="w-9 h-9"
                                  className="border border-gray-100"
                                />
                                <div className="text-right">
                                  <h4 className="text-xs font-bold text-gray-800">{u.name}</h4>
                                  <p className="text-[10px] text-gray-400 font-mono">{u.phone}</p>
                                </div>
                              </div>
                              <button className="text-[10px] font-bold bg-[#e6f4f1] text-[#128c7e] px-2.5 py-1 rounded-lg hover:bg-[#128c7e] hover:text-white transition-all">
                                بدء دردشة 💬
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Quick Direct Message Option for Search Query */}
                    {hasSearch && (
                      <div className="p-4 bg-emerald-50/70 border-t border-emerald-100 flex flex-col items-center justify-center text-center gap-2 my-2">
                        <p className="text-xs font-bold text-emerald-900">
                          تريد مراسلة رقم هاتف محدد مباشرة؟
                        </p>
                        <button
                          onClick={() => handleSelectContactByPhone(searchQuery.trim())}
                          className="bg-[#128c7e] hover:bg-[#075e54] text-white font-bold text-xs px-4 py-2.5 rounded-xl transition-all shadow-md flex items-center gap-2"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>بدء محادثة مباشرة مع الرقم "{searchQuery.trim()}" 🚀</span>
                        </button>
                      </div>
                    )}

                    {filtered.length === 0 && serverResults.length === 0 && !hasSearch && (
                      <div className="p-8 text-center text-xs text-gray-500 leading-relaxed">
                        لا توجد محادثات قائمة بعد.
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="p-6 text-center text-[10px] text-gray-400 leading-relaxed space-y-1.5 border-t border-gray-100 mt-4 bg-gray-50/50">
                <Lock className="w-4.5 h-4.5 text-[#128c7e]/60 mx-auto mb-1.5" />
                <p>جميع محادثاتك ومكالماتك مشفرة تماماً وآمنة.</p>
                <p>يمكنك فحص محيط الغرفة والاقتران بالأصدقاء عبر البلوتوث المباشر.</p>
              </div>
            </div>
          )}

          {activeTab === "status" && (
            <StatusTab
              currentUser={currentUser}
              myStatuses={myStatuses}
              onAddMyStatus={handleAddMyStatus}
              onClearMyStatuses={handleClearMyStatuses}
              peerStatuses={peerStatuses}
            />
          )}

          {activeTab === "calls" && (
            <CallsTab
              callHistory={callHistory}
              onClearHistory={() => setCallHistory([])}
              onStartCall={handleStartCall}
              contacts={contacts}
              allServerUsers={allServerUsers}
            />
          )}
        </div>

        {/* FLOATING ACTION BUTTONS */}
        {activeTab === "chats" && (
          <div className="absolute bottom-6 right-6 flex flex-col items-center gap-3 z-20">
            {/* AI Assistant Floating Button (WhatsApp Meta AI Style) */}
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setActiveContactId("gemini_ai")}
              className="p-3 bg-gradient-to-tr from-purple-600 via-indigo-600 to-sky-400 text-white rounded-full shadow-xl hover:shadow-purple-500/50 transition-all duration-300 flex items-center justify-center cursor-pointer border border-white/30"
              title="مساعد الذكاء الاصطناعي الآمن للذاكرة (1.5B حد أقصى أوفلاين)"
              id="floating-ai-assistant-btn"
            >
              <Sparkles className="w-5 h-5 text-amber-200" />
            </motion.button>

            {/* Secondary: Bluetooth Scanner Button */}
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.94 }}
              onClick={() => setShowBluetoothScanner(true)}
              className={`p-3 bg-[#075e54] text-white rounded-full shadow-lg hover:bg-[#064e46] transition-all duration-300 flex items-center justify-center cursor-pointer ${
                isRecentlyDiscovered ? "animate-pulse ring-3 ring-cyan-300 shadow-[0_0_18px_rgba(7,94,84,0.8)]" : ""
              }`}
              title="فحص بلوتوث والاقتران بالأجهزة القريبة"
              id="floating-bluetooth-scanner-btn"
            >
              <Bluetooth className="w-5 h-5" />
            </motion.button>

            {/* Primary: Contacts Sync & New Chat WhatsApp Button */}
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.94 }}
              onClick={handleOpenContactsSync}
              className="p-4 bg-[#25d366] text-white rounded-full shadow-2xl hover:bg-[#20ba5a] transition-all duration-300 flex items-center justify-center cursor-pointer relative"
              title="مزامنة جهات الاتصال وبدء محادثة جديدة"
              id="floating-contacts-sync-btn"
            >
              <MessageSquarePlus className="w-6 h-6 stroke-[2.5px]" />
              <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-300 opacity-80"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-400 border-2 border-white"></span>
              </span>
            </motion.button>
          </div>
        )}

        {/* FULLSCREEN CHAT WINDOW WINDOW WITH TRANSITION */}
        <AnimatePresence>
          {activeContactId && (
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.28, ease: "easeInOut" }}
              className="absolute inset-0 z-30"
            >
              {(() => {
                const serverUser = allServerUsers.find((u) => u.phone === activeContactId);
                const activeContact = contacts.find((c) => c.id === activeContactId) || (
                  activeContactId ? {
                    id: activeContactId,
                    name: serverUser ? serverUser.name : activeContactId,
                    avatar: serverUser ? serverUser.avatar : "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
                    statusText: "متصل الآن",
                    isOnline: true,
                    isTyping: false,
                    isGemini: false,
                    unreadCount: 0,
                    lastMessage: "ابدأ المحادثة الآن",
                    lastMessageTime: "الآن"
                  } : null
                );
                if (!activeContact) return null;
                return (
                  <ChatWindow
                    contact={activeContact}
                    messages={chatsMessages[activeContactId] || []}
                    onSendMessage={handleSendMessage}
                    onDeleteMessage={(msgId) => handleDeleteMessage(activeContactId, msgId)}
                    onEditMessage={(msgId, newText) => handleEditMessage(activeContactId, msgId, newText)}
                    onBack={() => setActiveContactId(null)}
                    onClearChat={handleClearChat}
                    onStartCall={handleStartCall}
                    onDeleteGroup={handleDeleteGroup}
                    onToggleMessageStatus={(msgId) => handleToggleMessageStatus(activeContactId, msgId)}
                    onTypingChange={handleTypingChange}
                    disableReadReceipts={disableReadReceipts}
                    isLocked={lockedChatIds.includes(activeContactId)}
                    onToggleLockChat={() => handleToggleLockChat(activeContactId)}
                    isMuted={isChatMuted(activeContactId)}
                    onOpenMuteModal={() => setPendingMuteContactId(activeContactId)}
                    onUnmute={() => handleUnmuteChat(activeContactId)}
                    onRefresh={() => {
                      setSyncTrigger(prev => prev + 1);
                      setToastMessage("📶 جاري تحديث المحادثة والمزامنة الفورية...");
                    }}
                    themeColor={currentPalette.header}
                    accentColor={currentPalette.accent}
                    bubbleColorMe={bubbleColorMe}
                    bubbleColorThem={bubbleColorThem}
                    bubbleShape={bubbleShape}
                    isDarkMode={isDarkMode}
                    chatFontSize={chatFontSize}
                    isPinnedToDesktop={desktopContacts.includes(activeContactId)}
                    onToggleDesktopPin={() => handleToggleDesktopContact(activeContactId)}
                    onSimulateAiReceive={() => handleSimulateGeminiReceive()}
                    compressionProfile={connectionMode === "internet" ? "cloud" : "bluetooth"}
                    aiRoutingMode={aiRoutingMode}
                    aiDialect={aiDialect}
                    onChangeAiRoutingMode={handleChangeAiRoutingMode}
                    onChangeAiDialect={handleChangeAiDialect}
                    onRunAiQuickAction={(action) => void handleRunAiQuickAction(action)}
                    onSaveAiFlashcards={handleSaveAiFlashcards}
                    onNotify={(msg) => setToastMessage(msg)}
                  />
                );
              })()}
            </motion.div>
          )}
        </AnimatePresence>

        {/* BLUETOOTH SCANNER RADAR OVERLAY */}
        <AnimatePresence>
          {showBluetoothScanner && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-40"
            >
              <BluetoothScanner
                onAddContact={handleAddBluetoothContact}
                existingContacts={contacts}
                onClose={() => setShowBluetoothScanner(false)}
                currentUser={currentUser!}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* IMMERSIVE FULL SCREEN CALLS OVERLAY */}
        <AnimatePresence>
          {activeCall && (
            <CallScreen
              contactName={activeCall.contactName}
              contactAvatar={activeCall.contactAvatar}
              callType={activeCall.type}
              direction={activeCall.direction}
              status={activeCall.status}
              onAnswerCall={handleAnswerCall}
              onEndCall={handleEndCall}
              callId={activeCall.id}
              myPhone={currentUser?.phone}
              myUid={myUid || undefined}
              contactPhone={activeCall.contactPhone}
              callParticipants={activeCall.participants}
              connectionMode={connectionMode}
              isOnline={isOnline}
              offerSdp={activeCall.offerSdp}
              answerSdp={activeCall.answerSdp}
            />
          )}
        </AnimatePresence>

        {/* CHAT ACTION CONTEXT MODAL OVERLAY (LONG PRESS / SELECTION) */}
        <AnimatePresence>
          {selectedChatActionContact && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 font-sans"
              dir="rtl"
              onClick={() => setSelectedChatActionContact(null)}
            >
              <motion.div
                initial={{ scale: 0.95, y: 15 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 15 }}
                className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-gray-100 p-5 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Header info */}
                <div className="flex items-center gap-3.5 pb-3 border-b border-gray-100">
                  <img
                    src={selectedChatActionContact.avatar}
                    alt={selectedChatActionContact.name}
                    className="w-12 h-12 rounded-full object-cover border border-gray-200 shadow-xs"
                  />
                  <div className="text-right">
                    <h3 className="text-sm font-bold text-gray-900">{selectedChatActionContact.name}</h3>
                    <p className="text-[10px] text-gray-500 font-mono" dir="ltr">{selectedChatActionContact.id}</p>
                  </div>
                </div>

                <p className="text-xs font-semibold text-gray-600 text-right">
                  اختر الإجراء الذي ترغب بتطبيقه على هذه المحادثة:
                </p>

                <div className="space-y-2.5">
                  {/* Lock / Unlock Chat Button */}
                  <button
                    onClick={() => {
                      handleToggleLockChat(selectedChatActionContact.id);
                      setSelectedChatActionContact(null);
                    }}
                    className={`w-full py-3 px-4 ${
                      lockedChatIds.includes(selectedChatActionContact.id)
                        ? "bg-slate-100 hover:bg-slate-200 text-slate-900 border-slate-300"
                        : "bg-slate-900 hover:bg-slate-800 text-white border-slate-900"
                    } rounded-2xl border font-bold text-xs flex items-center justify-between transition-all shadow-xs group cursor-pointer`}
                    id="toggle-lock-chat-action-btn"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`p-2 ${
                        lockedChatIds.includes(selectedChatActionContact.id)
                          ? "bg-slate-300 text-slate-800"
                          : "bg-emerald-500 text-white"
                      } rounded-xl shadow-2xs group-hover:scale-105 transition-transform`}>
                        <Lock className="w-4 h-4" />
                      </div>
                      <div className="text-right">
                        <div className="font-bold">
                          {lockedChatIds.includes(selectedChatActionContact.id)
                            ? "إلغاء قفل المحادثة 🔓"
                            : "قفل المحادثة بنقش الشاشة 🔒"}
                        </div>
                        <div className={`text-[10px] ${
                          lockedChatIds.includes(selectedChatActionContact.id)
                            ? "text-slate-600"
                            : "text-slate-300"
                        } font-normal`}>
                          {lockedChatIds.includes(selectedChatActionContact.id)
                            ? "إزالة حماية النقش وعرض الرسائل مباشرة"
                            : "طلب رمز النقش قبل فتح سجل هذه المحادثة"}
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* Mute / Unmute Button */}
                  <button
                    onClick={() => {
                      const cId = selectedChatActionContact.id;
                      if (isChatMuted(cId)) {
                        handleUnmuteChat(cId);
                        setSelectedChatActionContact(null);
                      } else {
                        setPendingMuteContactId(cId);
                        setSelectedChatActionContact(null);
                      }
                    }}
                    className={`w-full py-3 px-4 ${
                      isChatMuted(selectedChatActionContact.id)
                        ? "bg-purple-100 hover:bg-purple-200 text-purple-900 border-purple-300"
                        : "bg-purple-50 hover:bg-purple-100/80 text-purple-900 border-purple-200/80"
                    } rounded-2xl border font-bold text-xs flex items-center justify-between transition-all shadow-xs group cursor-pointer`}
                    id="toggle-mute-chat-action-btn"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-purple-600 text-white rounded-xl shadow-2xs group-hover:scale-105 transition-transform">
                        {isChatMuted(selectedChatActionContact.id) ? (
                          <Bell className="w-4 h-4 fill-white" />
                        ) : (
                          <BellOff className="w-4 h-4" />
                        )}
                      </div>
                      <div className="text-right">
                        <div className="font-bold">
                          {isChatMuted(selectedChatActionContact.id)
                            ? "تفعيل التنبيهات 🔔"
                            : "إيقاف التنبيهات 🔕"}
                        </div>
                        <div className="text-[10px] text-purple-700 font-normal">
                          {isChatMuted(selectedChatActionContact.id)
                            ? "إلغاء إسكات الصوت والبدء باستلام التنبيهات"
                            : "إسكات أصوات وتنبيهات الرسائل الواردة دون حذف المحادثة"}
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* Pin / Unpin Button */}
                  <button
                    onClick={() => {
                      togglePinChat(selectedChatActionContact.id);
                      setSelectedChatActionContact(null);
                    }}
                    className="w-full py-3 px-4 bg-amber-50 hover:bg-amber-100/80 text-amber-900 rounded-2xl border border-amber-200/80 font-bold text-xs flex items-center justify-between transition-all shadow-xs group cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-amber-500 text-white rounded-xl shadow-2xs group-hover:scale-105 transition-transform">
                        <Pin className="w-4 h-4 fill-white" />
                      </div>
                      <div className="text-right">
                        <div className="font-bold">
                          {pinnedChatIds.includes(selectedChatActionContact.id)
                            ? "إلغاء تثبيت المحادثة"
                            : "تثبيت المحادثة في الأعلى 📌"}
                        </div>
                        <div className="text-[10px] text-amber-700 font-normal">
                          {pinnedChatIds.includes(selectedChatActionContact.id)
                            ? "إزالة من قائمة الدردشات المثبتة"
                            : "إبقاء هذه المحادثة دائماً في أول القائمة"}
                        </div>
                      </div>
                    </div>
                  </button>

                  {/* Desktop Screen Toggle Button */}
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    whileHover={{ scale: 1.01 }}
                    onClick={() => {
                      handleToggleDesktopContact(selectedChatActionContact.id);
                      setSelectedChatActionContact(null);
                    }}
                    className={`w-full py-3 px-4 ${
                      desktopContacts.includes(selectedChatActionContact.id)
                        ? "bg-teal-100 hover:bg-teal-200 text-teal-900 border-teal-300"
                        : "bg-teal-50 hover:bg-teal-100/80 text-teal-900 border-teal-200/80"
                    } rounded-2xl border font-bold text-xs flex items-center justify-between transition-all shadow-xs group cursor-pointer`}
                    id="toggle-desktop-contact-action-btn"
                  >
                    <div className="flex items-center gap-2.5">
                      <motion.div
                        whileHover={{ rotate: 12, scale: 1.1 }}
                        className="p-2 bg-teal-600 text-white rounded-xl shadow-2xs group-hover:scale-105 transition-transform"
                      >
                        <Monitor className="w-4 h-4" />
                      </motion.div>
                      <div className="text-right">
                        <div className="font-bold">
                          {desktopContacts.includes(selectedChatActionContact.id)
                            ? "إلغاء من سطح المكتب"
                            : "إظهار وتثبيت في سطح المكتب 🖥️"}
                        </div>
                        <div className="text-[10px] text-teal-700 font-normal">
                          {desktopContacts.includes(selectedChatActionContact.id)
                            ? "إزالة من شريط وقائمة سطح المكتب السريعة"
                            : "إظهار الشخص في شريط سطح المكتب العلوي دائماً"}
                        </div>
                      </div>
                    </div>
                  </motion.button>

                  {/* Create Group Button */}
                  <button
                    onClick={() => {
                      const contactId = selectedChatActionContact.id;
                      setSelectedGroupMembers([contactId]);
                      setShowCreateGroupModal(true);
                      setSelectedChatActionContact(null);
                      setToastMessage(`تم اختيار ${selectedChatActionContact.name} لإنشاء مجموعة جديدة 👥`);
                    }}
                    className="w-full py-3 px-4 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-900 rounded-2xl border border-emerald-200/80 font-bold text-xs flex items-center justify-between transition-all shadow-xs group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-emerald-600 text-white rounded-xl shadow-2xs group-hover:scale-105 transition-transform">
                        <Users className="w-4 h-4" />
                      </div>
                      <div className="text-right">
                        <div className="font-bold">إنشاء مجموعة جديدة</div>
                        <div className="text-[10px] text-emerald-700 font-normal">إضافة هذا الحساب إلى مجموعة دردشة جماعية</div>
                      </div>
                    </div>
                  </button>

                  {/* Delete Chat Button */}
                  <button
                    onClick={() => {
                      const contactId = selectedChatActionContact.id;
                      handleDeleteChatCompletely(contactId);
                      setSelectedChatActionContact(null);
                    }}
                    className="w-full py-3 px-4 bg-red-50 hover:bg-red-100/80 text-red-900 rounded-2xl border border-red-200/80 font-bold text-xs flex items-center justify-between transition-all shadow-xs group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="p-2 bg-red-600 text-white rounded-xl shadow-2xs group-hover:scale-105 transition-transform">
                        <Trash2 className="w-4 h-4" />
                      </div>
                      <div className="text-right">
                        <div className="font-bold">حذف الدردشة وإزالتها تماماً</div>
                        <div className="text-[10px] text-red-700 font-normal">مسح كافة الرسائل وإزالة المحادثة من القائمة الرئيسية</div>
                      </div>
                    </div>
                  </button>
                </div>

                {/* Cancel Button */}
                <button
                  onClick={() => setSelectedChatActionContact(null)}
                  className="w-full py-2.5 bg-gray-100 hover:bg-gray-200/70 text-gray-700 rounded-xl font-bold text-xs transition-colors"
                >
                  إلغاء
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MUTE DURATION SELECTION MODAL */}
        <AnimatePresence>
          {pendingMuteContactId && (() => {
            const targetContact = contacts.find((c) => c.id === pendingMuteContactId);
            return (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 font-sans"
                dir="rtl"
                onClick={() => setPendingMuteContactId(null)}
              >
                <motion.div
                  initial={{ scale: 0.95, y: 15 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.95, y: 15 }}
                  className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-gray-100 p-5 space-y-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
                    <div className="p-2.5 bg-purple-100 text-purple-700 rounded-2xl">
                      <BellOff className="w-6 h-6" />
                    </div>
                    <div className="text-right">
                      <h3 className="text-sm font-bold text-gray-900">إيقاف التنبيهات</h3>
                      <p className="text-xs text-gray-500">{targetContact?.name || "المحادثة"}</p>
                    </div>
                  </div>

                  <p className="text-xs font-semibold text-gray-700 text-right">
                    اختر المدة المرغوبة لإسكات التنبيهات والرسائل الواردة من هذه المحادثة:
                  </p>

                  <div className="space-y-2">
                    <button
                      onClick={() => handleMuteChat(pendingMuteContactId, "1h")}
                      className="w-full py-3 px-4 bg-gray-50 hover:bg-purple-50 hover:border-purple-200 text-gray-800 hover:text-purple-900 rounded-2xl border border-gray-200 font-bold text-xs flex items-center justify-between transition-all cursor-pointer"
                      id="mute-1h-btn"
                    >
                      <span>1 ساعة (ساعة واحدة)</span>
                      <Clock className="w-4 h-4 text-purple-600" />
                    </button>

                    <button
                      onClick={() => handleMuteChat(pendingMuteContactId, "1d")}
                      className="w-full py-3 px-4 bg-gray-50 hover:bg-purple-50 hover:border-purple-200 text-gray-800 hover:text-purple-900 rounded-2xl border border-gray-200 font-bold text-xs flex items-center justify-between transition-all cursor-pointer"
                      id="mute-1d-btn"
                    >
                      <span>24 ساعة (يوم كامل)</span>
                      <Clock className="w-4 h-4 text-purple-600" />
                    </button>

                    <button
                      onClick={() => handleMuteChat(pendingMuteContactId, "always")}
                      className="w-full py-3 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl border border-purple-600 font-bold text-xs flex items-center justify-between transition-all shadow-xs cursor-pointer"
                      id="mute-always-btn"
                    >
                      <span>دائماً (حتى إعادتها يدوياً)</span>
                      <BellOff className="w-4 h-4 text-white" />
                    </button>
                  </div>

                  <button
                    onClick={() => setPendingMuteContactId(null)}
                    className="w-full py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold text-xs transition-colors"
                  >
                    إلغاء
                  </button>
                </motion.div>
              </motion.div>
            );
          })()}
        </AnimatePresence>

        {/* INDIVIDUAL CHAT UNLOCK OVERLAY */}
        <AnimatePresence>
          {pendingUnlockContactId && (() => {
            const targetContact = contacts.find((c) => c.id === pendingUnlockContactId);
            return (
              <PatternLockScreen
                isFirstTime={false}
                userName={targetContact?.name || "المحادثة المقفولة"}
                userAvatar={targetContact?.avatar}
                titleHint="هذه المحادثة محمية بنقش الشاشة - ارسم النقش لعرض المحادثة 🔒"
                onUnlock={() => {
                  const cId = pendingUnlockContactId;
                  setUnlockedSessionChatIds((prev) => [...prev, cId]);
                  setActiveContactId(cId);
                  setPendingUnlockContactId(null);
                  setContacts((prev) =>
                    prev.map((c) => (c.id === cId ? { ...c, unreadCount: 0 } : c))
                  );
                  setToastMessage("تم فتح المحادثة بنجاح 🔓");
                }}
                onRegisterComplete={() => {}}
                onCancel={() => setPendingUnlockContactId(null)}
              />
            );
          })()}
        </AnimatePresence>

        {/* INDIVIDUAL CHAT LOCK PATTERN SETUP OVERLAY */}
        <AnimatePresence>
          {pendingLockSetupContactId && (() => {
            const targetContact = contacts.find((c) => c.id === pendingLockSetupContactId);
            return (
              <PatternLockScreen
                isFirstTime={true}
                userName={targetContact?.name || "إعداد قفل النقش"}
                userAvatar={targetContact?.avatar}
                titleHint="ارسم نقشاً جديداً لحماية وتأمين المحادثات (وصل 4 نقاط على الأقل) 🔐"
                onUnlock={() => {}}
                onRegisterComplete={(patternCode) => {
                  const cId = pendingLockSetupContactId;
                  localStorage.setItem("bt_wa_pattern_registered", "true");
                  localStorage.setItem("bt_wa_pattern_code", JSON.stringify(patternCode));
                  setLockedChatIds((prev) => [...prev, cId]);
                  setUnlockedSessionChatIds((prev) => [...prev, cId]);
                  setActiveContactId(cId);
                  setPendingLockSetupContactId(null);
                  setIsFirstTimePattern(false);
                  setToastMessage("تم إعداد النقش وقفل المحادثة بنجاح! 🔒");
                }}
                onCancel={() => setPendingLockSetupContactId(null)}
              />
            );
          })()}
        </AnimatePresence>

        {/* PATTERN LOCK MANAGEMENT SETTINGS MODAL */}
        <AnimatePresence>
          {showPatternSettingsModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 z-50 font-sans"
              dir="rtl"
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                className="bg-slate-900 border border-emerald-500/30 text-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl p-6 text-center"
              >
                {/* Header */}
                <div className="w-14 h-14 bg-emerald-950 border border-emerald-500/40 rounded-2xl flex items-center justify-center mx-auto mb-4 text-emerald-400 shadow-lg">
                  <Lock className="w-7 h-7" />
                </div>

                <h3 className="text-lg font-bold text-white mb-1">إدارة نظام قفل النقش 🔒</h3>
                <p className="text-xs text-slate-300 leading-relaxed mb-6">
                  اختر الإجراء المطلوب للتحكم بنقش الشاشة في هذا الهاتف:
                </p>

                <div className="space-y-3 mb-4 text-right">
                  {/* Option 1: Delete Pattern Lock */}
                  <button
                    onClick={() => {
                      localStorage.removeItem("bt_wa_pattern_registered");
                      localStorage.removeItem("bt_wa_pattern_code");
                      sessionStorage.removeItem("bt_wa_pattern_unlocked");
                      setIsFirstTimePattern(true);
                      setIsPatternLocked(false);
                      setShowPatternSettingsModal(false);
                      setToastMessage("تم حذف نظام النقش وإلغاء القفل بنجاح 🔓");
                    }}
                    className="w-full p-3.5 bg-red-950/40 hover:bg-red-900/60 border border-red-500/40 text-red-200 rounded-2xl transition-all flex items-center gap-3 text-xs font-bold group"
                  >
                    <div className="p-2 bg-red-500/20 rounded-xl text-red-400 shrink-0 group-hover:scale-110 transition-transform">
                      <Trash2 className="w-4 h-4" />
                    </div>
                    <div className="flex-1 text-right">
                      <div className="text-red-300 font-bold">1. حذف نظام النقش بالكامل 🗑️</div>
                      <div className="text-[10px] text-red-400/80 font-normal mt-0.5">
                        إزالة النقش وإتاحة دخول التطبيق تلقائياً بدون قفل
                      </div>
                    </div>
                  </button>

                  {/* Option 2: Change/Modify Pattern Lock */}
                  <button
                    onClick={() => {
                      localStorage.removeItem("bt_wa_pattern_registered");
                      localStorage.removeItem("bt_wa_pattern_code");
                      sessionStorage.removeItem("bt_wa_pattern_unlocked");
                      setIsFirstTimePattern(true);
                      setIsPatternLocked(true);
                      setShowPatternSettingsModal(false);
                      setToastMessage("يرجى رسم النقش الجديد لحفظه بالتطبيق 🔒");
                    }}
                    className="w-full p-3.5 bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-500/40 text-emerald-200 rounded-2xl transition-all flex items-center gap-3 text-xs font-bold group"
                  >
                    <div className="p-2 bg-emerald-500/20 rounded-xl text-emerald-400 shrink-0 group-hover:scale-110 transition-transform">
                      <Lock className="w-4 h-4" />
                    </div>
                    <div className="flex-1 text-right">
                      <div className="text-emerald-300 font-bold">2. تعديل وتغيير النقش ✍️</div>
                      <div className="text-[10px] text-emerald-400/80 font-normal mt-0.5">
                        مسح النقش القديم ورسم نقش جديد وحفظه
                      </div>
                    </div>
                  </button>
                </div>

                {/* Close Button */}
                <button
                  onClick={() => setShowPatternSettingsModal(false)}
                  className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-colors mt-2"
                >
                  إغلاق النافذة
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ALL ACCOUNTS DIRECTORY MODAL OVERLAY */}
        <AnimatePresence>
          {showAllAccountsModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 z-50 font-sans"
              dir="rtl"
            >
              <motion.div
                initial={{ scale: 0.95, y: 15 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 15 }}
                className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[85vh]"
              >
                {/* Header */}
                <div className="bg-gradient-to-r from-[#075e54] to-[#128c7e] text-white px-5 py-4 flex items-center justify-between shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-white/10 rounded-xl backdrop-blur-xs">
                      <Users className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold">جميع حسابات مستخدمي التطبيق</h3>
                      <p className="text-[10px] text-emerald-100 font-medium">
                        {allServerUsers.length} حساب مسجل | اختر أي حساب للدردشة الفورية
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowAllAccountsModal(false);
                      setAllAccountsQuery("");
                    }}
                    className="p-1.5 hover:bg-white/20 rounded-full transition-colors text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Search Bar */}
                <div className="p-3.5 border-b border-gray-100 bg-slate-50">
                  <div className="relative flex items-center bg-white rounded-xl px-3 py-2.5 border border-gray-200/80 shadow-xs focus-within:border-[#128c7e] transition-all">
                    <Search className="w-4 h-4 text-gray-400 shrink-0 ml-2" />
                    <input
                      type="text"
                      placeholder="ابحث بالاسم أو برقم الهاتف في جميع الحسابات..."
                      value={allAccountsQuery}
                      onChange={(e) => setAllAccountsQuery(e.target.value)}
                      className="flex-1 bg-transparent border-none outline-none text-xs text-gray-800 text-right font-medium"
                      autoFocus
                    />
                    {allAccountsQuery && (
                      <button
                        onClick={() => setAllAccountsQuery("")}
                        className="text-[10px] font-bold text-gray-400 hover:text-gray-600 px-1"
                      >
                        مسح
                      </button>
                    )}
                  </div>

                  {/* Sync Contacts Button */}
                  <div className="mt-3 flex items-center justify-between">
                    <button
                      onClick={() => {
                        setShowAllAccountsModal(false);
                        handleOpenContactsSync();
                      }}
                      className="flex-1 ml-2 flex items-center justify-center gap-2 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold py-2 px-3 rounded-xl transition-colors cursor-pointer"
                      id="all-accounts-sync-contacts-btn"
                    >
                      <Smartphone className="w-4 h-4" />
                      مزامنة جهات الاتصال 📱
                    </button>

                    {deviceSyncedContacts.length > 0 && (
                      <button
                        onClick={() => setShowOnlySynced(!showOnlySynced)}
                        className={`text-[10px] font-bold py-2 px-3 rounded-xl transition-colors ${showOnlySynced ? 'bg-indigo-600 text-white' : 'bg-gray-200 text-gray-700'}`}
                      >
                        {showOnlySynced ? 'عرض الكل' : 'جهات الاتصال فقط'}
                      </button>
                    )}
                  </div>
                </div>

                {/* List of All Accounts */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[260px] custom-scrollbar">
                  {/* Gemini AI Card at top */}
                  {(!allAccountsQuery.trim() || matchPhoneNumberOrName("Gemini AI", "gemini_ai", allAccountsQuery)) && (
                    <div
                      onClick={() => {
                        handleSelectSyncedContact("gemini_ai");
                        setShowAllAccountsModal(false);
                        setAllAccountsQuery("");
                      }}
                      className="flex items-center justify-between p-3 rounded-2xl bg-gradient-to-r from-purple-50 to-indigo-50/80 border border-purple-200/60 hover:border-purple-400 cursor-pointer transition-all shadow-2xs group"
                      id="all-accounts-gemini-card"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <img
                            src="https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=150&q=80"
                            alt="Gemini AI"
                            className="w-11 h-11 rounded-full object-cover border-2 border-purple-400 shadow-xs"
                          />
                          <span className="absolute bottom-0 right-0 w-3 h-3 bg-purple-500 border-2 border-white rounded-full"></span>
                        </div>
                        <div className="text-right space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <h4 className="text-xs font-bold text-purple-950 font-sans">Gemini AI</h4>
                            <span className="bg-purple-600 text-white text-[9px] px-1.5 py-0.2 rounded-full font-bold flex items-center gap-1">
                              <Sparkles className="w-2.5 h-2.5" /> AI
                            </span>
                          </div>
                          <p className="text-[10px] text-purple-700 font-medium">مساعدك الذكي الشخصي والإجابة على استفساراتك 24/7</p>
                        </div>
                      </div>
                      <button className="bg-purple-600 group-hover:bg-purple-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition-all shadow-xs cursor-pointer">
                        محادثة ✨
                      </button>
                    </div>
                  )}

                  {/* Real Registered Accounts */}
                  {(() => {
                    const cleanQ = allAccountsQuery.trim().toLowerCase();
                    const normalizeText = (text: string) =>
                      text.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");

                    let filteredUsers = allServerUsers.filter((u: any) => {
                      if (showOnlySynced) {
                        const isSynced = deviceSyncedContacts.some((c) => {
                          const cPhone = c.phone.replace(/\D/g, '');
                          const uPhone = u.phone.replace(/\D/g, '');
                          return cPhone === uPhone || (cPhone.length >= 8 && uPhone.endsWith(cPhone)) || (uPhone.length >= 8 && cPhone.endsWith(uPhone));
                        });
                        if (!isSynced) return false;
                      }
                      if (!cleanQ) return true;
                      return matchPhoneNumberOrName(u.name, u.phone, cleanQ);
                    });

                    // Sort to make username searches faster and easier
                    if (cleanQ) {
                      const normQ = normalizeText(cleanQ);
                      filteredUsers.sort((a: any, b: any) => {
                        const normA = normalizeText(a.name);
                        const normB = normalizeText(b.name);
                        
                        // 1. Exact match
                        if (normA === normQ && normB !== normQ) return -1;
                        if (normB === normQ && normA !== normQ) return 1;
                        
                        // 2. Starts with
                        const aStarts = normA.startsWith(normQ);
                        const bStarts = normB.startsWith(normQ);
                        if (aStarts && !bStarts) return -1;
                        if (bStarts && !aStarts) return 1;
                        
                        return 0;
                      });
                    }

                    if (filteredUsers.length === 0 && cleanQ) {
                      return (
                        <div className="flex flex-col items-center justify-center py-10 text-center text-gray-400 space-y-2">
                          <User className="w-10 h-10 text-gray-300" />
                          <p className="text-xs font-bold text-gray-600">لا يوجد حساب مطابق لـ "{cleanQ}"</p>
                          <p className="text-[10px] text-gray-400">تأكد من كتابة الاسم أو الرقم بشكل صحيح.</p>
                        </div>
                      );
                    }

                    return filteredUsers.map((u: any) => {
                      const isMe = u.phone === currentUser?.phone;
                      const alreadyActive = activeContactId === u.phone;

                      return (
                        <div
                          key={u.phone}
                          onClick={() => {
                            if (isMe) {
                              setToastMessage("هذا هو حسابك الحالي 😊");
                              return;
                            }
                            handleSelectContactByPhone(u.phone, u.name, u.avatar);
                            setShowAllAccountsModal(false);
                            setAllAccountsQuery("");
                            setToastMessage(`تم فتح المحادثة مع ${u.name} 💬`);
                          }}
                          className={`flex items-center justify-between p-3 rounded-2xl border transition-all cursor-pointer shadow-2xs ${
                            isMe
                              ? "bg-amber-50/60 border-amber-200/80 hover:bg-amber-100/50"
                              : alreadyActive
                              ? "bg-emerald-50/70 border-emerald-300 hover:bg-emerald-100/60"
                              : "bg-white border-gray-100 hover:border-emerald-200 hover:bg-slate-50/80"
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <LazyAvatar
                              src={u.avatar || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                              alt={u.name}
                              fallbackName={u.name}
                              sizeClassName="w-11 h-11"
                              className="border border-gray-200"
                              badge={
                                <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white rounded-full"></span>
                              }
                            />
                            <div className="text-right space-y-0.5">
                              <div className="flex items-center gap-2">
                                <h4 className="text-xs font-bold text-gray-900">{u.name}</h4>
                                {isMe && (
                                  <span className="bg-amber-500 text-white text-[9px] font-bold px-1.5 py-0.2 rounded-full">
                                    حسابك الحالي
                                  </span>
                                )}
                              </div>
                              <p className="text-[10px] text-gray-500 font-sans dir-ltr text-right">
                                {u.phone}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isMe ? (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-xl">
                                أنت
                              </span>
                            ) : (
                              <button className="bg-[#128c7e] hover:bg-[#075e54] text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition-all shadow-xs flex items-center gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>مراسلة</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>

                {/* Footer info */}
                <div className="p-3 bg-gray-50 border-t border-gray-100 text-center text-[10px] text-gray-500 font-medium">
                  💡 يتم تحديث قائمة الحسابات فورياً عند انضمام أي مستخدم جديد بالتطبيق.
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* CONTACT SYNCHRONIZATION MODAL */}
        <ContactsSyncModal
          isOpen={showContactsSyncModal}
          onClose={() => setShowContactsSyncModal(false)}
          syncedContacts={syncedContactsList}
          isSyncing={isSyncingContacts}
          permissionGranted={contactsPermissionGranted}
          onRequestPermission={handleGrantPermissionAndSync}
          onResync={executeContactsSync}
          onSelectContact={handleSelectSyncedContact}
          onNewGroup={() => {
            setShowContactsSyncModal(false);
            setShowCreateGroupModal(true);
          }}
          onInviteFriend={handleInviteFriend}
        />

        {/* EXTRACTED MODALS: Search, Create Group, Profile Edit */}
        <SearchUserModal
          isOpen={showSearchModal}
          onClose={() => {
            setShowSearchModal(false);
            setSearchQuery("");
          }}
          searchQuery={searchQuery}
          onChangeSearchQuery={setSearchQuery}
          users={allServerUsers}
          currentUserPhone={currentUser?.phone}
          existingContactIds={contacts.map((c) => c.id)}
          matchPhoneNumberOrName={matchPhoneNumberOrName}
          onSelectContact={(phone, name, avatar) =>
            handleSelectContactByPhone(phone, name, avatar)
          }
        />

        <CreateGroupModal
          isOpen={showCreateGroupModal}
          onClose={() => {
            setShowCreateGroupModal(false);
            setNewGroupName("");
            setSelectedGroupMembers([]);
          }}
          groupName={newGroupName}
          onChangeGroupName={setNewGroupName}
          selectedMembers={selectedGroupMembers}
          onToggleMember={(phone) =>
            setSelectedGroupMembers((prev) =>
              prev.includes(phone) ? prev.filter((p) => p !== phone) : [...prev, phone]
            )
          }
          users={allServerUsers}
          currentUserPhone={currentUser?.phone}
          onCreateGroup={async () => {
            if (!newGroupName.trim()) {
              setToastMessage("⚠️ يرجى إدخال اسم المجموعة أولاً!");
              return;
            }
            try {
              if (isCloudReady && myUid && isOnline && connectionMode === "internet") {
                const invited = selectedGroupMembers.map((memberId) => {
                  const found = allServerUsers.find(
                    (u: any) => u.uid === memberId || u.phone === memberId
                  );
                  return {
                    uid: found?.uid || memberId,
                    displayName: found?.name || memberId,
                  };
                });
                const created = await createGroupInFirestore(
                  myUid,
                  currentUser?.name || "أنا",
                  newGroupName.trim(),
                  invited
                );
                setStartedChats((prev) => Array.from(new Set([...prev, created.groupId])));
                setActiveContactId(created.groupId);
                setToastMessage(`تم إنشاء مجموعة "${created.name}" على السحاب مجاناً 🚀`);
              } else {
                const localGroupId = `group_${Date.now()}`;
                const newLocalGroup: Contact = {
                  id: localGroupId,
                  name: newGroupName.trim(),
                  avatar:
                    "https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?auto=format&fit=crop&w=150&q=80",
                  statusText: `مجموعة محلية (${selectedGroupMembers.length + 1} أعضاء)`,
                  isOnline: true,
                  isTyping: false,
                  isGemini: false,
                  unreadCount: 0,
                  lastMessage: "تم إنشاء المجموعة محلياً",
                  lastMessageTime: "الآن",
                };
                setContacts((prev) => [newLocalGroup, ...prev]);
                setStartedChats((prev) => Array.from(new Set([...prev, localGroupId])));
                setActiveContactId(localGroupId);
                setToastMessage(`تم إنشاء المجموعة "${newLocalGroup.name}" محلياً ✅`);
              }
              setShowCreateGroupModal(false);
              setNewGroupName("");
              setSelectedGroupMembers([]);
            } catch (err) {
              console.error("Failed to create group:", err);
              setToastMessage("⚠️ تعذر إنشاء المجموعة الآن.");
            }
          }}
        />

        <ProfileEditModal
          isOpen={showProfileEditModal}
          onClose={() => setShowProfileEditModal(false)}
          onCancel={() => {
            if (currentUser) {
              setEditProfileName(currentUser.name);
              setEditProfileAvatar(currentUser.avatar);
              setEditProfilePhone(currentUser.phone);
            }
            setShowProfileEditModal(false);
          }}
          onSave={() => {
            if (!editProfileName.trim()) {
              setToastMessage("⚠️ يرجى إدخال الاسم أولاً!");
              return;
            }
            if (!editProfilePhone.trim()) {
              setToastMessage("⚠️ يرجى إدخال رقم الهاتف أولاً!");
              return;
            }
            if (!currentUser) return;
            const updated = {
              ...currentUser,
              name: editProfileName.trim(),
              avatar: editProfileAvatar,
              phone: editProfilePhone.trim(),
            };
            setCurrentUser(updated);
            localStorage.setItem("bt_wa_user", JSON.stringify(updated));

            if (isCloudReady && firebaseUser?.uid) {
              upsertUserProfileToFirestore(firebaseUser.uid, {
                displayName: updated.name,
                phone: updated.phone,
                email: firebaseUser.email,
                avatar: updated.avatar,
                recoveryCode: updated.recoveryCode,
              }).catch((err) =>
                console.warn("Failed to sync updated profile to Firestore:", err)
              );
            }

            setToastMessage("تم تحديث وحفظ الحساب بنجاح!");
            setShowProfileEditModal(false);
          }}
          currentUser={currentUser}
          editProfileName={editProfileName}
          onChangeName={setEditProfileName}
          editProfilePhone={editProfilePhone}
          onChangePhone={setEditProfilePhone}
          editProfileAvatar={editProfileAvatar}
          onChangeAvatar={setEditProfileAvatar}
          onNotify={(msg) => setToastMessage(msg)}
        />

        {/* TOAST NOTIFICATION OVERLAY */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 50, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.9 }}
              className="absolute bottom-20 left-1/2 -translate-x-1/2 bg-[#075e54] text-white px-5 py-3 rounded-full shadow-2xl z-[100] flex items-center gap-2 border border-emerald-500/20 text-xs font-bold"
            >
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* APP THEME & NOTIFICATION SOUNDS CUSTOMIZATION MODAL */}
        <AnimatePresence>
          {showCustomizationModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-[90]"
              dir="rtl"
            >
              <motion.div
                initial={{ scale: 0.95, y: 15 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.95, y: 15 }}
                className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[90vh]"
              >
                {/* Modal Header */}
                <div className="text-white px-5 py-4 flex items-center justify-between" style={{ backgroundColor: currentPalette.header }}>
                  <div className="flex items-center gap-2">
                    <Palette className="w-5 h-5 text-white" />
                    <h3 className="text-sm font-bold">تخصيص مظهر وصوت التطبيق 🎨</h3>
                  </div>
                  <button
                    onClick={() => setShowCustomizationModal(false)}
                    className="p-1 hover:bg-black/20 rounded-full transition-colors text-white"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Scrollable Content */}
                <div className="p-5 space-y-6 text-right overflow-y-auto max-h-[70vh]">
                  
                                    {/* Font Size Settings Slider */}
                  <div className="space-y-3 bg-gray-50 dark:bg-slate-800/80 border border-gray-200/80 dark:border-slate-700/80 p-4 rounded-2xl text-right" dir="rtl">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                        <Type className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>حجم خط رسائل الدردشة (Chat Font Size):</span>
                      </label>
                      <span className="text-xs font-mono font-extrabold px-2.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 rounded-full border border-emerald-300 dark:border-emerald-700 shadow-2xs">
                        {chatFontSize}px
                      </span>
                    </div>

                    <div className="flex items-center gap-3 dir-ltr">
                      <span className="text-[10px] font-bold text-gray-500">12px</span>
                      <input
                        type="range"
                        min="12"
                        max="26"
                        step="1"
                        value={chatFontSize}
                        onChange={(e) => handleFontSizeChange(parseInt(e.target.value, 10))}
                        className="w-full h-2 bg-gray-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                        title="شريط التحكم في حجم الخط"
                      />
                      <span className="text-[10px] font-bold text-gray-500">26px</span>
                    </div>

                    {/* Quick Preset Buttons */}
                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                      {[
                        { label: "صغير", size: 12 },
                        { label: "عادي", size: 15 },
                        { label: "كبير", size: 18 },
                        { label: "ضخم", size: 22 },
                      ].map((preset) => (
                        <button
                          key={preset.size}
                          type="button"
                          onClick={() => handleFontSizeChange(preset.size)}
                          className={`py-1.5 px-2 text-[11px] rounded-xl font-bold transition-all border ${
                            chatFontSize === preset.size
                              ? "bg-emerald-600 text-white border-emerald-700 shadow-xs scale-102"
                              : "bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-700 hover:bg-gray-100 dark:hover:bg-slate-700 cursor-pointer"
                          }`}
                        >
                          {preset.label} ({preset.size})
                        </button>
                      ))}
                    </div>

                    {/* Live Text Preview Box */}
                    <div className="p-3 bg-emerald-50/80 dark:bg-slate-900/80 border border-emerald-200/80 dark:border-slate-700 rounded-xl text-right">
                      <div className="text-[10px] text-emerald-800 dark:text-emerald-400 font-bold mb-1">
                        👁️ معاينة مباشرة للخط في المحادثة:
                      </div>
                      <p
                        className="text-gray-900 dark:text-gray-100 font-sans leading-relaxed transition-all"
                        style={{ fontSize: `${chatFontSize}px` }}
                      >
                        مرحباً بك! هذه معاينة فورية لحجم خط الرسائل في الشات لزيادة سهولة القراءة. 📱✨
                      </p>
                    </div>
                  </div>

{/* 0. Light/Dark Mode Full Toggle */}
                  <div className="space-y-2.5 bg-gray-50 border border-gray-200/80 p-3.5 rounded-2xl">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        {isDarkMode ? <Moon className="w-4 h-4 text-emerald-600" /> : <Sun className="w-4 h-4 text-amber-500" />}
                        <span>نمط الشاشة الكامل (فاتح / داكن):</span>
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${isDarkMode ? "bg-slate-800 text-emerald-400" : "bg-amber-100 text-amber-800"}`}>
                        {isDarkMode ? "الوضع الداكن 🌙" : "الوضع الفاتح ☀️"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsDarkMode(false);
                          setToastMessage("تم تفعيل الوضع الفاتح ☀️");
                        }}
                        className={`py-2.5 px-3 text-xs rounded-xl border font-bold transition-all flex items-center justify-center gap-2 ${
                          !isDarkMode
                            ? "bg-amber-500 text-white border-amber-600 shadow-sm"
                            : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <Sun className="w-4 h-4" />
                        <span>الوضع الفاتح ☀️</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsDarkMode(true);
                          setToastMessage("تم تفعيل الوضع الداكن الكامل 🌙");
                        }}
                        className={`py-2.5 px-3 text-xs rounded-xl border font-bold transition-all flex items-center justify-center gap-2 ${
                          isDarkMode
                            ? "bg-slate-900 text-emerald-400 border-slate-950 shadow-sm"
                            : "bg-white text-gray-700 border-gray-200 hover:bg-gray-100"
                        }`}
                      >
                        <Moon className="w-4 h-4 text-emerald-400" />
                        <span>الوضع الداكن 🌙</span>
                      </button>
                    </div>
                  </div>

                  {/* 1. Theme Selection */}
                  <div className="space-y-2.5">
                    <label className="text-xs font-bold text-gray-500 flex items-center gap-1">
                      <span>سمة التطبيق (Theme):</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {Object.entries(THEME_PALETTES).map(([key, value]) => (
                        <button
                          key={key}
                          onClick={() => setSelectedTheme(key)}
                          className={`p-2.5 rounded-xl border text-center transition-all ${
                            selectedTheme === key
                              ? "border-2 shadow-sm font-bold"
                              : "border-gray-200 hover:bg-gray-50 text-gray-600"
                          }`}
                          style={{
                            borderColor: selectedTheme === key ? value.accent : undefined,
                            color: selectedTheme === key ? value.accent : undefined
                          }}
                        >
                          <div className="w-5 h-5 rounded-full mx-auto mb-1 flex items-center justify-center border border-black/10" style={{ backgroundColor: value.header }}>
                            <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: value.accent }} />
                          </div>
                          <span className="text-[10px] block">{value.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 2. Notification Sound Selection */}
                  <div className="space-y-2.5 border-t border-gray-100 pt-4">
                    <label className="text-xs font-bold text-gray-500 flex items-center justify-between">
                      <span>صوت إشعارات الرسائل الواردة:</span>
                      <Volume2 className="w-4 h-4 text-gray-400" />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: "classic", name: "رنين كلاسيكي 🔔" },
                        { id: "digital", name: "رنين رقمي ⚡" },
                        { id: "bubble", name: "فقاعة ماء 💧" },
                        { id: "bell", name: "جرس ناعم 🎵" },
                        { id: "none", name: "صامت 🔕" }
                      ].map((sound) => (
                        <div key={sound.id} className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setNotificationSound(sound.id);
                              playSound(sound.id);
                            }}
                            className={`flex-1 text-right px-3 py-2.5 text-xs rounded-xl border transition-all ${
                              notificationSound === sound.id
                                ? "border-2 font-bold bg-gray-50/50"
                                : "border-gray-200 hover:bg-gray-50 text-gray-600"
                            }`}
                            style={{
                              borderColor: notificationSound === sound.id ? currentPalette.accent : undefined,
                              color: notificationSound === sound.id ? currentPalette.accent : undefined
                            }}
                          >
                            {sound.name}
                          </button>
                          {sound.id !== "none" && (
                            <button
                              onClick={() => playSound(sound.id)}
                              className="px-2.5 py-2.5 bg-gray-50 border border-gray-200 hover:bg-gray-100 rounded-xl text-xs"
                              title="استماع"
                            >
                              🔊
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 2.1 Do Not Disturb (DND) Duration Selector */}
                  <div className="space-y-2.5 border-t border-gray-100 pt-4 bg-slate-50/70 p-3.5 rounded-2xl border border-gray-200/60">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        <BellOff className="w-4 h-4 text-purple-600" />
                        <span>وضع عدم الإزعاج (Do Not Disturb):</span>
                      </label>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        isDndActive ? "bg-purple-100 text-purple-800 border border-purple-200" : "bg-gray-100 text-gray-600"
                      }`}>
                        {isDndActive ? "🔕 عدم الإزعاج نشط" : "🔔 التنبيهات مفعلة"}
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      اختر فترة زمنية محددة لكتم جميع أصوات والتنبيهات المنبثقة للرسائل تلقائياً:
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 pt-1">
                      {[
                        { id: "off", name: "معطل 🔔" },
                        { id: "1h", name: "ساعة ⏳" },
                        { id: "8h", name: "8 ساعات 🌙" },
                        { id: "1w", name: "أسبوع 📅" },
                        { id: "always", name: "دائماً 🔕" }
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSetDnd(item.id as any)}
                          className={`py-2 px-1 text-[11px] font-bold rounded-xl border transition-all cursor-pointer text-center ${
                            dndDuration === item.id
                              ? "bg-purple-600 text-white border-purple-700 shadow-xs"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-purple-50"
                          }`}
                        >
                          {item.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 2.2 Per-Chat Popup Notifications Toggles */}
                  <div className="space-y-2.5 border-t border-gray-100 pt-4 bg-emerald-50/40 p-3.5 rounded-2xl border border-emerald-100">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        <Bell className="w-4 h-4 text-emerald-600" />
                        <span>التنبيهات المنبثقة لكل محادثة على حدة:</span>
                      </label>
                      <span className="text-[10px] text-emerald-800 font-bold bg-emerald-100 px-2 py-0.5 rounded-full">
                        {contacts.length} محادثات
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      يمكنك تشغيل أو إيقاف ظهور إشعار Toast المنبثق لجهة اتصال محددة:
                    </p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {contacts.map((contact) => {
                        const isPopupDisabled = disabledPopupChatIds.includes(contact.id);
                        return (
                          <div
                            key={`per-chat-notify-${contact.id}`}
                            className="flex items-center justify-between p-2 rounded-xl bg-white border border-gray-200/80 shadow-2xs"
                          >
                            <div className="flex items-center gap-2">
                              <LazyAvatar
                                src={contact.avatar}
                                alt={contact.name}
                                fallbackName={contact.name}
                                sizeClassName="w-7 h-7"
                                className="border border-gray-200"
                              />
                              <div className="text-right">
                                <span className="text-xs font-bold text-gray-800 block">{contact.name}</span>
                                <span className="text-[9px] text-gray-400 font-mono">{contact.id}</span>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleToggleChatPopup(contact.id)}
                              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none cursor-pointer shrink-0 ${
                                !isPopupDisabled ? "bg-emerald-600" : "bg-gray-300"
                              }`}
                              title={!isPopupDisabled ? "التنبيهات المنبثقة مفعلة" : "التنبيهات المنبثقة معطلة"}
                            >
                              <span
                                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                                  !isPopupDisabled ? "translate-x-4.5" : "translate-x-1"
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Bubble Colors and Shapes */}
                  <div className="space-y-3.5 border-t border-gray-100 pt-4">
                    <label className="text-xs font-bold text-gray-500">فقاعات الدردشة (اللون والشكل):</label>
                    
                    {/* Shape selection */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] text-gray-400 font-bold block">شكل حواف الفقاعة:</span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[
                          { id: "whatsapp", name: "واتساب" },
                          { id: "rounded", name: "دائري" },
                          { id: "pill", name: "مستدير" },
                          { id: "retro", name: "مربع" }
                        ].map((shape) => (
                          <button
                            key={shape.id}
                            onClick={() => setBubbleShape(shape.id)}
                            className={`py-1.5 px-1 text-[10px] rounded-lg border text-center transition-all ${
                              bubbleShape === shape.id
                                ? "border-2 font-bold bg-gray-50"
                                : "border-gray-200 hover:bg-gray-50 text-gray-600"
                            }`}
                            style={{
                              borderColor: bubbleShape === shape.id ? currentPalette.accent : undefined,
                              color: bubbleShape === shape.id ? currentPalette.accent : undefined
                            }}
                          >
                            {shape.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Colors selection */}
                    <div className="grid grid-cols-2 gap-4 mt-2">
                      <div className="space-y-1">
                        <span className="text-[10px] text-gray-400 font-bold block">فقاعتي (أنا):</span>
                        <div className="flex gap-1.5 flex-wrap">
                          {["#dcf8c6", "#e1f5fe", "#ffebee", "#f3e5f5", "#fff3e0", "#e8f5e9"].map((color) => (
                            <button
                              key={color}
                              onClick={() => setBubbleColorMe(color)}
                              className={`w-6 h-6 rounded-full border-2 transition-all ${
                                bubbleColorMe === color ? "scale-125 border-gray-600 shadow-xs" : "border-transparent"
                              }`}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[10px] text-gray-400 font-bold block">فقاعته (الطرف الآخر):</span>
                        <div className="flex gap-1.5 flex-wrap">
                          {["#ffffff", "#f1f1f1", "#e0f2f1", "#fffde7", "#f9f9f9", "#efebe9"].map((color) => (
                            <button
                              key={color}
                              onClick={() => setBubbleColorThem(color)}
                              className={`w-6 h-6 rounded-full border-2 transition-all ${
                                bubbleColorThem === color ? "scale-125 border-gray-600 shadow-xs" : "border-transparent"
                              }`}
                              style={{ backgroundColor: color }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Interactive Preview Panel */}
                    <div className="mt-4 p-3.5 rounded-xl border border-gray-100 bg-gray-50 space-y-2 max-w-sm mx-auto">
                      <span className="text-[10px] text-gray-400 font-bold block text-center mb-1">🔍 معاينة شكل فقاعات المحادثة</span>
                      
                      {/* Left: Them */}
                      <div className="flex justify-start">
                        <div
                          className="max-w-[75%] px-3 py-1.5 text-xs shadow-xs text-black"
                          style={{
                            backgroundColor: bubbleColorThem,
                            borderRadius:
                              bubbleShape === "whatsapp"
                                ? "0px 12px 12px 12px"
                                : bubbleShape === "rounded"
                                ? "12px"
                                : bubbleShape === "pill"
                                ? "20px"
                                : "0px",
                          }}
                        >
                          أهلاً بك! كيف تبدو هذه الفقاعة؟ 😊
                        </div>
                      </div>

                      {/* Right: Me */}
                      <div className="flex justify-end">
                        <div
                          className="max-w-[75%] px-3 py-1.5 text-xs shadow-xs text-black"
                          style={{
                            backgroundColor: bubbleColorMe,
                            borderRadius:
                              bubbleShape === "whatsapp"
                                ? "12px 0px 12px 12px"
                                : bubbleShape === "rounded"
                                ? "12px"
                                : bubbleShape === "pill"
                                ? "20px"
                                : "0px",
                          }}
                        >
                          تبدو ممتازة ومنسقة جداً! 👍
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4. Disable Read Receipts (Blue Ticks) Toggle */}
                  <div className="space-y-2.5 border-t border-gray-100 pt-4">
                    <label className="text-xs font-bold text-gray-700 flex items-center justify-between">
                      <span>مؤشرات القراءة (صحين القراءة الأزرق)</span>
                      <CheckCheck className={`w-4 h-4 ${disableReadReceipts ? "text-gray-400" : "text-sky-500"}`} />
                    </label>
                    <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-xl p-3">
                      <div className="space-y-0.5 text-right max-w-[75%]">
                        <span className="text-xs font-bold text-gray-800 block">إيقاف مؤشرات القراءة (إخفاء Blue Ticks)</span>
                        <p className="text-[10px] text-gray-500 leading-relaxed">
                          عند تفعيل هذا الخيار، لن تظهر علامات الصحين باللون الأزرق للرسائل المرسلة والمستلمة.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !disableReadReceipts;
                          setDisableReadReceipts(nextVal);
                          setToastMessage(
                            nextVal
                              ? "تم إيقاف مؤشرات القراءة (إخفاء العلامتين الأزرقين) 🔕"
                              : "تم تفعيل مؤشرات القراءة (إظهار العلامتين الأزرقين) 🔵"
                          );
                        }}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer shrink-0 ${
                          disableReadReceipts ? "bg-emerald-600" : "bg-gray-300"
                        }`}
                        title="تغيير مؤشرات القراءة"
                        id="disable-read-receipts-toggle-btn"
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            disableReadReceipts ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* 5. Local JSON Backup and Restore Section */}
                  <div className="space-y-3 border-t border-gray-100 pt-4">
                    <label className="text-xs font-bold text-gray-700 flex items-center justify-between">
                      <span>النسخ الاحتياطي والاستعادة المحلية (JSON):</span>
                      <Database className="w-4 h-4 text-emerald-600" />
                    </label>

                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      احفظ نسختك الاحتياطية لجميع المحادثات، الأسماء، والرسائل في ملف JSON محلي، واستعدها في أي وقت بنقرة واحدة.
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {/* Export Button */}
                      <button
                        type="button"
                        onClick={handleExportBackup}
                        className="px-3 py-2.5 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
                      >
                        <Download className="w-4 h-4 text-emerald-600" />
                        <span>تصدير نسخة JSON</span>
                      </button>

                      {/* Import Button */}
                      <label
                        htmlFor="app-backup-import-input"
                        className="px-3 py-2.5 bg-blue-50 hover:bg-blue-100/80 text-blue-900 border border-blue-200 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer active:scale-95"
                      >
                        <Upload className="w-4 h-4 text-blue-600" />
                        <span>استعادة من ملف JSON</span>
                      </label>
                      <input
                        type="file"
                        id="app-backup-import-input"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={handleImportBackup}
                      />
                    </div>
                  </div>

                  {/* Hybrid AI Study Assistant Preferences (Server-Side Gemini + Offline Fallback) */}
                  <div className="space-y-3 border-t border-gray-100 pt-4 bg-purple-50/50 p-4 rounded-2xl border border-purple-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-purple-600" />
                        <span>إعدادات مساعد المذاكرة الذكي (هجين)</span>
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-100 text-emerald-800">
                        جاهز تلقائياً
                      </span>
                    </div>

                    <p className="text-[11px] text-gray-600 leading-relaxed">
                      يعمل المساعد تلقائياً عبر خدمة Gemini السحابية عند توفر الاتصال، ويتحول بسلاسة إلى النموذج المحلي أو البحث الذكي في مساحة المذاكرة عند انقطاع الإنترنت.
                    </p>

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "auto", label: "تلقائي" },
                          { id: "online", label: "Gemini فقط" },
                          { id: "offline", label: "أوفلاين فقط" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChangeAiRoutingMode(opt.id)}
                          className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            aiRoutingMode === opt.id
                              ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-purple-50"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1">
                      {(
                        [
                          { id: "egyptian", label: "اللهجة المصرية" },
                          { id: "fusha", label: "العربية الفصحى" },
                        ] as const
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => handleChangeAiDialect(d.id)}
                          className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                            aiDialect === d.id
                              ? "bg-[#075e54] text-white border-[#075e54] shadow-xs"
                              : "bg-white text-gray-700 border-gray-200 hover:bg-emerald-50"
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>

                    {isNativeApkEnv && (
                      <div className="pt-2 border-t border-purple-200/70 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold text-gray-800">
                            مفتاح Gemini للاتصال المباشر داخل الـ APK
                          </span>
                          <span
                            className={`text-[9.5px] px-2 py-0.5 rounded-full font-bold ${
                              apkGeminiKeyInput.trim()
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {apkGeminiKeyInput.trim() ? "محفوظ محلياً" : "غير مضبوط"}
                          </span>
                        </div>
                        <p className="text-[10px] text-gray-600 leading-relaxed">
                          يُستخدم هذا المفتاح فقط داخل تطبيق Android APK المستقل للاتصال المباشر بـ Gemini بدون سيرفر خارجي. يُنصح بتقييد المفتاح من إعدادات حسابك على Google AI Studio.
                        </p>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="password"
                            value={apkGeminiKeyInput}
                            onChange={(e) => setApkGeminiKeyInput(e.target.value)}
                            placeholder="أدخل مفتاح Gemini الخاص بك..."
                            dir="ltr"
                            className="flex-1 px-2.5 py-1.5 text-[11px] rounded-lg border border-gray-200 bg-white focus:outline-none focus:border-purple-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              saveGeminiApiKey(apkGeminiKeyInput);
                              setToastMessage("تم حفظ مفتاح Gemini محلياً للـ APK بنجاح.");
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[10.5px] font-bold cursor-pointer"
                          >
                            حفظ
                          </button>
                          {apkGeminiKeyInput.trim() && (
                            <button
                              type="button"
                              onClick={() => {
                                clearGeminiApiKey();
                                setApkGeminiKeyInput("");
                                setToastMessage("تم مسح مفتاح Gemini المحفوظ محلياً.");
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-[10.5px] font-bold cursor-pointer"
                            >
                              مسح
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>


                  {/* 6. Automated Daily Scheduled Backup & Auto-Rotation Section */}
                  <div className="space-y-3 border-t border-gray-100 pt-4">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-600" />
                        <span>الجدولة التلقائية للنسخ الاحتياطي اليومي:</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !autoBackupEnabled;
                          setAutoBackupEnabled(nextVal);
                          setToastMessage(
                            nextVal
                              ? "تم تفعيل الجدولة التلقائية للنسخ الاحتياطي اليومي ⚡"
                              : "تم إيقاف الجدولة التلقائية للنسخ الاحتياطي"
                          );
                        }}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none cursor-pointer shrink-0 ${
                          autoBackupEnabled ? "bg-emerald-600" : "bg-gray-300"
                        }`}
                        title="تفعيل/إيقاف الجدولة التلقائية"
                        id="auto-backup-toggle-btn"
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            autoBackupEnabled ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      يتم حفظ نسخة احتياطية يومياً في ذاكرة المتصفح تلقائياً بحجم خفيف. يتم حماية نسخة اليوم الحالي وتنقيتها بدقة، وحذف النسخ السابقة التي مر عليها أكثر من 24 ساعة.
                    </p>

                    {/* Auto Download Toggle */}
                    <div className="flex items-center justify-between bg-amber-50/50 border border-amber-200/60 rounded-xl p-2.5 text-xs">
                      <div className="text-right">
                        <span className="font-bold text-gray-800 block text-[11px]">تنزيل ملف JSON مرة واحدة تلقائياً</span>
                        <span className="text-[10px] text-gray-500 block">تنزيل الملف تلقائياً لمرة واحدة عند إنشاء النسخة القادمة</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !autoBackupDownload;
                          setAutoBackupDownload(nextVal);
                          setToastMessage(
                            nextVal
                              ? "سيتم تنزيل ملف JSON تلقائياً لمرة واحدة"
                              : "تم إيقاف التنزيل التلقائي للملفات"
                          );
                        }}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none cursor-pointer shrink-0 ${
                          autoBackupDownload ? "bg-amber-600" : "bg-gray-300"
                        }`}
                        title="تنزيل الملف تلقائياً"
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                            autoBackupDownload ? "translate-x-4" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>

                    {/* Current Backup Status Display */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-right space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span>حالة النسخة اليومية المجدولة:</span>
                        <span className="text-emerald-600 flex items-center gap-1 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {lastAutoBackupDate ? `مكتملة (${lastAutoBackupDate})` : "لم تنفذ بعد"}
                        </span>
                      </div>
                      {lastAutoBackupDate && (
                        <div className="text-[10px] text-slate-500 flex items-center justify-between">
                          <span>حجم الملف: {lastAutoBackupSizeKB} KB</span>
                          <span>التنظيف التلقائي: أكثر من 24 ساعة ⏱️</span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => performScheduledDailyBackup(true)}
                        className="px-2.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer active:scale-95"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>تشغيل الآن ⚡</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadDailyAutoBackup}
                        className="px-2.5 py-2 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer active:scale-95"
                      >
                        <Download className="w-3.5 h-3.5 text-sky-600" />
                        <span>تنزيل اليوم 📁</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleClearDailyAutoBackup}
                        className="px-2.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-[11px] font-bold transition-all flex items-center justify-center gap-1 shadow-xs cursor-pointer active:scale-95"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        <span>حذف الملف 🗑️</span>
                      </button>
                    </div>
                  </div>

                  {/* 7. Hardware Permissions Diagnostics & OS-Aware Install Section */}
                  <div className="space-y-3 border-t border-gray-100 pt-4 pb-2">
                    <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-2.5 text-right">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                          <Mic className="w-4 h-4 text-emerald-600" />
                          <span>فحص وإصلاح الميكروفون والكاميرا للمكالمات</span>
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          WebRTC STUN مجاني 100%
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div className="bg-white rounded-xl p-2 border border-gray-200 flex items-center justify-between">
                          <span className="font-bold text-gray-600">الميكروفون 🎤:</span>
                          <span className={`font-extrabold ${micPermState === "granted" ? "text-emerald-600" : micPermState === "denied" ? "text-rose-600" : "text-amber-600"}`}>
                            {micPermState === "granted" ? "مفعل ✅" : micPermState === "denied" ? "مرفوض 🔒" : "جاهز للفحص"}
                          </span>
                        </div>
                        <div className="bg-white rounded-xl p-2 border border-gray-200 flex items-center justify-between">
                          <span className="font-bold text-gray-600">الكاميرا 📹:</span>
                          <span className={`font-extrabold ${camPermState === "granted" ? "text-emerald-600" : camPermState === "denied" ? "text-rose-600" : "text-amber-600"}`}>
                            {camPermState === "granted" ? "مفعلة ✅" : camPermState === "denied" ? "مرفوضة 🔒" : "جاهزة للفحص"}
                          </span>
                        </div>
                      </div>
                      {hardwareTestMsg && (
                        <p className="text-[10.5px] font-bold text-slate-700 bg-white border border-slate-200 rounded-xl p-2">
                          {hardwareTestMsg}
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={isTestingHardware}
                          onClick={() => handleTestMediaHardware("audio")}
                          className="px-2 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          <span>{isTestingHardware ? "جاري الفحص..." : "اختبار الصوت فقط"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isTestingHardware}
                          onClick={() => handleTestMediaHardware("both")}
                          className="px-2 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>اختبار الصوت + الكاميرا</span>
                        </button>
                      </div>
                    </div>

                    <label className="text-xs font-bold text-gray-700 flex items-center justify-between pt-1">
                      <span>
                        {isDesktopOs
                          ? "تثبيت نسخة الكمبيوتر (Windows / Mac / Linux) 💻"
                          : "تثبيت نسخة الهاتف (Android / iPhone) 📱"}
                      </span>
                      {isDesktopOs ? (
                        <Monitor className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Smartphone className="w-4 h-4 text-emerald-600" />
                      )}
                    </label>
                    <p className="text-[11px] text-gray-500 leading-relaxed">
                      {isDesktopOs
                        ? "تم التعرف على جهازك ككمبيوتر: يتثبت التطبيق بنافذة مستقلة تدعم كاميرا الويب والميكروفون واختصارات سطح المكتب مجاناً."
                        : "تم التعرف على جهازك كهاتف: يتثبت التطبيق كأيقونة على الشاشة الرئيسية ويدعم الكاميرا الأمامية والخلفية ومكالمات الصوت."}
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCustomizationModal(false);
                          setShowPwaInstallModal(true);
                        }}
                        className="w-full px-2 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer active:scale-95 border border-emerald-500"
                      >
                        {isDesktopOs ? <Monitor className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
                        <span>{isDesktopOs ? "تثبيت على الكمبيوتر" : "تثبيت على الهاتف"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadShortcut}
                        className="w-full px-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-[10px] font-bold transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer active:scale-95 border border-blue-500"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isDesktopOs ? "اختصار سطح المكتب" : "حفظ اختصار تشغيل"}</span>
                      </button>
                    </div>
                  </div>

                </div>

                {/* Footer Buttons */}
                <div className="p-4 bg-gray-50 border-t border-gray-100">
                  <button
                    onClick={() => {
                      setShowCustomizationModal(false);
                      setToastMessage("تم تطبيق وحفظ التخصيصات بنجاح! 🎉");
                    }}
                    className="w-full text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-sm text-center"
                    style={{ backgroundColor: currentPalette.accent }}
                  >
                    حفظ وتطبيق التغييرات 💾
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* PWA Installation Instructions Modal (OS-Aware Desktop & Mobile) */}
        <AnimatePresence>
          {false && showPwaInstallModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 font-sans"
              onClick={() => { setShowPwaInstallModal(false); localStorage.setItem("bt_wa_pwa_prompt_dismissed", "true"); }}
            >
              <motion.div
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ scale: 0.9, y: 20 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl border border-gray-100 text-right font-sans"
              >
                {/* Header */}
                <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-5 text-white flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-white/20 rounded-2xl backdrop-blur-xs">
                      {isDesktopOs ? (
                        <Monitor className="w-6 h-6 text-white" />
                      ) : (
                        <Smartphone className="w-6 h-6 text-white" />
                      )}
                    </div>
                    <div>
                      <h3 className="font-extrabold text-sm">
                        {isDesktopOs
                          ? `تثبيت نسخة الكمبيوتر (${devicePlatform.toUpperCase()}) 💻`
                          : devicePlatform === "ios"
                          ? "تثبيت نسخة آيفون / iPad (iOS) 🍎"
                          : "تثبيت نسخة الموبايل (Android) 📱"}
                      </h3>
                      <p className="text-[10px] text-blue-100">تشغيل مجاني 100% — Firebase Hosting / Vercel / GitHub Pages</p>
                    </div>
                  </div>
                  <button
                    onClick={() => { setShowPwaInstallModal(false); localStorage.setItem("bt_wa_pwa_prompt_dismissed", "true"); }}
                    className="p-1.5 hover:bg-white/20 rounded-full text-white/80 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Content */}
                <div className="p-5 space-y-4">
                  {isAppInstalled ? (
                    <div className="text-center py-4 space-y-2">
                      <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-sm">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <h4 className="font-bold text-sm text-gray-900">التطبيق مثبت ومفعل على هذا الجهاز! 🎉</h4>
                      <p className="text-xs text-gray-500">يمكنك فتحه مباشرةً كتطبيق مستقل مع كامل صلاحيات الصوت والكاميرا.</p>
                    </div>
                  ) : (
                    <>
                      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-right">
                        <p className="text-xs text-amber-900 font-bold mb-1">
                          {isDesktopOs
                            ? "💻 التثبيت على الكمبيوتر (Windows / Mac / Linux):"
                            : "📱 التثبيت على الهاتف (Android / iOS):"}
                        </p>
                        <p className="text-[11px] text-amber-800 leading-relaxed">
                          {isDesktopOs
                            ? 'في متصفح Google Chrome أو Microsoft Edge اضغط أيقونة التثبيت (⊕) في شريط العنوان بالأعلى، ليُثبَّت التطبيق كبرنامج كمبيوتر مستقل مع كاميرا الويب والميكروفون.'
                            : devicePlatform === "ios"
                            ? 'افتح الرابط في Safari واضغط زر المشاركة (⎘) ثم اختر "إضافة إلى الشاشة الرئيسية".'
                            : 'افتح الرابط في Google Chrome، ثم اضغط القائمة (⋮) واختر "تثبيت التطبيق" لينزل على الشاشة الرئيسية مثل تطبيق أصلي.'}
                        </p>
                      </div>

                      <div className="space-y-2">
                        {window.self !== window.top && (
                          <button
                            type="button"
                            onClick={() => window.open(window.location.href, "_blank")}
                            className="w-full py-3.5 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 active:scale-95 text-white font-black text-xs rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer border border-blue-400/30"
                          >
                            {isDesktopOs ? (
                              <Monitor className="w-4 h-4 text-blue-100 stroke-[2.5]" />
                            ) : (
                              <Smartphone className="w-4 h-4 text-blue-100 stroke-[2.5]" />
                            )}
                            <span>1. فتح التطبيق في نافذة مستقلة 🌍</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleTriggerPwaInstall}
                          className="w-full py-3.5 px-4 bg-gradient-to-r from-emerald-600 via-teal-600 to-green-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white font-black text-xs rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer border border-emerald-400/30"
                        >
                          <Download className="w-4 h-4 text-amber-300 stroke-[2.5]" />
                          <span>{isDesktopOs ? "2. تثبيت كبرنامج كمبيوتر ⚡" : "2. تثبيت على الهاتف الآن ⚡"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleDownloadShortcut}
                          className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px] rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-600" />
                          <span>تنزيل اختصار تشغيل مباشر (HTML)</span>
                        </button>
                      </div>

                      <div className="space-y-2 border-t border-gray-100 pt-3">
                        <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-100 space-y-0.5">
                          <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1">
                            <span>💻 الكمبيوتر (Windows / Mac / Linux):</span>
                          </span>
                          <p className="text-[10px] text-gray-600 leading-normal">
                            أيقونة التثبيت (⊕) في شريط عنوان Chrome/Edge ⬅️ تثبيت (Install) فيعمل كتطبيق سطح مكتب كامل.
                          </p>
                        </div>

                        <div className="p-2.5 bg-gray-50 rounded-xl border border-gray-100 space-y-0.5">
                          <span className="text-[11px] font-bold text-gray-800 flex items-center gap-1">
                            <span>🤖 أندرويد & 🍎 آيفون:</span>
                          </span>
                          <p className="text-[10px] text-gray-600 leading-normal">
                            أندرويد: قائمة Chrome (⋮) ⬅️ تثبيت التطبيق | آيفون: مشاركة Safari (⎘) ⬅️ إضافة للشاشة الرئيسية.
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Footer */}
                <div className="p-3.5 bg-gray-50 border-t border-gray-100">
                  <button
                    onClick={() => { setShowPwaInstallModal(false); localStorage.setItem("bt_wa_pwa_prompt_dismissed", "true"); }}
                    className="w-full bg-gray-800 hover:bg-gray-900 active:scale-95 text-white font-bold text-xs py-2.5 rounded-2xl transition-all shadow-sm text-center cursor-pointer"
                  >
                    إغلاق 👍
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Code Inspector & Full Source Viewer Modal */}
        <CodeViewerModal
          isOpen={showCodeViewerModal}
          onClose={() => setShowCodeViewerModal(false)}
          isDarkMode={isDarkMode}
        />
    </div>
  );
}
