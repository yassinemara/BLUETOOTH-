import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import LazyAvatar from "./LazyAvatar";
import {
  ArrowLeft,
  Phone,
  Video,
  MoreVertical,
  Smile,
  Paperclip,
  Send,
  CheckCheck,
  Check,
  Volume2,
  VolumeX,
  LogOut,
  Trash2,
  Sparkles,
  RefreshCw,
  Signal,
  Image as ImageIcon,
  Music,
  FileText,
  Download,
  UploadCloud,
  Loader2,
  Mic,
  Clock,
  HardDrive,
  Play,
  Pause,
  Edit2,
  X,
  Lock,
  ChevronDown,
  Info,
  File,
  CheckCircle2,
  Forward,
  Reply,
  Share2,
  Copy,
  Search,
  Film,
  BellOff,
  Bell,
  ShieldCheck,
  Monitor,
} from "lucide-react";
import { Message, Contact } from "../types";
import E2EEKeyModal from "./E2EEKeyModal";
import CachedMediaImage from "./CachedMediaImage";
import {
  encryptMessageText,
  decryptMessageText,
  isMessageEncrypted,
} from "../utils/crypto";

// Subcomponent to decrypt and render End-to-End Encrypted message text
function EncryptedMessageText({ text, contactId }: { text: string; contactId: string }) {
  const [decryptedText, setDecryptedText] = useState<string>(text);
  const [isEncryptedFlag, setIsEncryptedFlag] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (text && text.startsWith("🔒 [E2EE:")) {
      setIsEncryptedFlag(true);
      decryptMessageText(text, contactId).then((res) => {
        if (active) setDecryptedText(res);
      });
    } else {
      setIsEncryptedFlag(false);
      setDecryptedText(text);
    }
    return () => {
      active = false;
    };
  }, [text, contactId]);

  return (
    <p className="whitespace-pre-wrap select-text pr-2 py-0.5">
      {decryptedText}
      {isEncryptedFlag && (
        <span
          className="inline-flex items-center gap-0.5 mr-1.5 text-[9px] text-emerald-800 font-bold bg-emerald-100/90 px-1.5 py-0.2 rounded border border-emerald-300 select-none align-middle"
          title="رسالة مشفرة طرف إلى طرف (E2EE) بـ AES-256"
        >
          🔒 E2EE
        </span>
      )}
    </p>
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
  onSendMessage: (text: string, mediaUrl?: string, mediaType?: "image" | "video" | "audio" | "document") => void;
  onDeleteMessage?: (messageId: string) => void;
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
  isPinnedToDesktop?: boolean;
  onToggleDesktopPin?: () => void;
}

export default function ChatWindow({
  contact,
  messages,
  onSendMessage,
  onDeleteMessage,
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
  isPinnedToDesktop = false,
  onToggleDesktopPin,
}: ChatWindowProps) {
  // Compute dark mode adaptive bubble colors if defaults are used
  const computedBubbleMe = isDarkMode && bubbleColorMe === "#dcf8c6" ? "#005c4b" : bubbleColorMe;
  const computedBubbleThem = isDarkMode && bubbleColorThem === "#ffffff" ? "#202c33" : bubbleColorThem;
  const [inputText, setInputText] = useState("");
  const [showMenu, setShowMenu] = useState(false);
  const [showAttachments, setShowAttachments] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<any>(null);

  // In-Chat Message Search state
  const [isSearchingInChat, setIsSearchingInChat] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");

  // Edit & Delete Message Modal states
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [editText, setEditText] = useState("");
  const [deletingMsgId, setDeletingMsgId] = useState<string | null>(null);
  const [showE2EEModal, setShowE2EEModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareCopied, setShareCopied] = useState<string | null>(null);

  // Long press message action bar state
  const [activeLongPressMsgId, setActiveLongPressMsgId] = useState<string | null>(null);
  const longPressTimerRef = useRef<any>(null);

  const handleTouchStartMsg = (msg: Message) => {
    if (msg.sender !== "me") return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setActiveLongPressMsgId(msg.id);
      if (typeof window !== "undefined" && navigator?.vibrate) {
        try { navigator.vibrate([40, 30, 40]); } catch (e) {}
      }
    }, 450);
  };

  const handleTouchEndMsg = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
    }
  };

  const filteredMessages = React.useMemo(() => {
    if (!chatSearchQuery.trim()) return messages;
    const q = chatSearchQuery.trim().toLowerCase();
    return messages.filter(
      (msg) =>
        (msg.text && msg.text.toLowerCase().includes(q)) ||
        (msg.senderName && msg.senderName.toLowerCase().includes(q))
    );
  }, [messages, chatSearchQuery]);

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

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputText(val);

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
    }, 3000); // refresh every 3 seconds for immediate dynamic activity updates
    return () => clearInterval(interval);
  }, []);

  const getDynamicLastSeenText = (c: Contact) => {
    if (c.lastSeenTime) {
      return c.lastSeenTime;
    }
    return "منذ قليل";
  };

  const handleAddReaction = (msgId: string, emoji: string) => {
    // Trigger Haptic feedback (Vibration micro-animation)
    if (typeof window !== "undefined" && navigator?.vibrate) {
      try {
        navigator.vibrate([20, 30, 20]);
      } catch (e) {
        // Ignore unsupported browser vibration
      }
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
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setIsSimulated(false);
        audioChunksRef.current = [];
        const mediaRecorder = new MediaRecorder(stream);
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
        throw new Error("navigator.mediaDevices or getUserMedia not supported");
      }
    } catch (err) {
      console.log("Mic access not available, starting simulated recording mode.", err);
      // Fallback: Start simulated voice message mode
      setIsSimulated(true);
      setIsRecording(true);
      setRecordingTime(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingTime((prev) => prev + 1);
      }, 1000);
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
          const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorderRef.current?.mimeType || "audio/webm" });
          const sizeKB = Math.max(1.2, Math.round((audioBlob.size / 1024) * 10) / 10);
          const reader = new FileReader();
          reader.onloadend = () => {
            if (typeof reader.result === "string") {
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
    scrollToBottom();
  }, [messages, contact.isTyping]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    if (onTypingChange) {
      onTypingChange(false);
    }
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    const trimmedText = inputText.trim();
    setInputText("");
    setSmartReplies([]);

    // Encrypt message text locally before sending
    const encryptedText = await encryptMessageText(trimmedText, contact.id);
    onSendMessage(encryptedText);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleFileChange = (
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
      progress: 20,
      type,
    });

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
      setUploadingProgress({
        fileName,
        fileSizeStr,
        progress: 100,
        type,
      });

      setTimeout(() => {
        const base64 = event.target?.result as string;
        if (base64) {
          let captionPrefix = "📄";
          if (finalSubtype === "pdf") captionPrefix = "📕 [PDF]";
          else if (finalSubtype === "word") captionPrefix = "📘 [DOCX]";

          const caption = type === "document" ? `${captionPrefix} ${fileName} (${fileSizeStr})` : "";
          onSendMessage(caption, base64, type);
        }
        setUploadingProgress(null);
      }, 500);
    };

    reader.readAsDataURL(file);
    e.target.value = "";
    setShowAttachments(false);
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
    <div className="absolute inset-0 bg-white flex flex-col z-30 overflow-hidden font-sans">
      {/* Top Bar / Chat Header */}
      <div className="h-[62px] px-3 flex items-center justify-between shadow-sm text-white" style={{ backgroundColor: themeColor }}>
        <div className="flex items-center gap-1">
          {/* Back Action */}
          <button
            onClick={onBack}
            className="p-1.5 hover:bg-white/10 text-white rounded-full transition-colors"
            id="chat-back-btn"
          >
            <ArrowLeft className="w-5.5 h-5.5" />
          </button>

          {/* Contact Details */}
          <div className="flex items-center gap-2.5 cursor-pointer">
            <LazyAvatar
              src={contact.avatar}
              alt={contact.name}
              fallbackName={contact.name}
              sizeClassName="w-10 h-10"
              className="border border-white/20"
              badge={
                contact.isOnline ? (
                  <div className="absolute bottom-0 right-0 w-3 h-3 bg-[#25d366] rounded-full border-2 border-white" />
                ) : undefined
              }
            />

            <div className="space-y-0.5">
              <h3 className="text-xs font-bold text-white flex items-center gap-1 max-w-[150px] md:max-w-[200px] truncate">
                <span>{contact.name}</span>
                {isMuted && (
                  <span title="التنبيهات متوقفة">
                    <BellOff className="w-3.5 h-3.5 text-purple-200 inline shrink-0" />
                  </span>
                )}
                {contact.isBluetoothPeer && (
                  <Signal className="w-3 h-3 text-white" />
                )}
              </h3>
              <p className="chat-header-status text-[10px] text-white/90 flex items-center gap-1.5 flex-wrap transition-all duration-300">
                {contact.isTyping ? (
                  <span className="text-emerald-200 font-extrabold flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-400/50 px-2 py-0.5 rounded-full shadow-md animate-pulse transition-all duration-300 transform scale-100 opacity-100">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-80"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-300 shadow-xs"></span>
                    </span>
                    <span className="flex items-center gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-bounce" style={{ animationDelay: '300ms' }} />
                    </span>
                    <span className="tracking-wide">جاري الكتابة...</span>
                  </span>
                ) : contact.activityStatus === "مشغول" || contact.userPresenceState === "busy" ? (
                  <span className="text-rose-200 font-bold flex items-center gap-1 transition-all duration-300">
                    <span className="w-2 h-2 rounded-full bg-rose-400 inline-block shadow-xs" />
                    <span>مشغول</span>
                  </span>
                ) : contact.activityStatus === "بعيد عن الجهاز" || contact.userPresenceState === "away" ? (
                  <span className="text-amber-200 font-bold flex items-center gap-1 transition-all duration-300">
                    <span className="w-2 h-2 rounded-full bg-amber-300 inline-block shadow-xs" />
                    <span>بعيد عن الجهاز</span>
                  </span>
                ) : contact.isOnline || contact.activityStatus === "متصل" || contact.userPresenceState === "online" ? (
                  <span className="text-emerald-300 font-bold flex items-center gap-1 transition-all duration-300">
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400"></span>
                    </span>
                    <span>متصل الآن</span>
                  </span>
                ) : (
                  <span className="text-white/80 font-medium transition-all duration-300 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-white/60 inline" />
                    <span>آخر ظهور {getDynamicLastSeenText(contact)}</span>
                  </span>
                )}
                {/* Hidden ticker observer for forcing periodic re-renders every 3s */}
                <span className="hidden" data-ticker={presenceTicker} />
                {!contact.id.startsWith("group_") && (
                  <span className="text-[9px] bg-black/25 px-1 rounded text-white/90 font-mono" dir="ltr">
                    📱 {contact.id}
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 relative">
          <button
            onClick={() => setShowE2EEModal(true)}
            className="p-1.5 hover:bg-white/20 text-white rounded-full transition-colors flex items-center gap-1 text-[10px] font-bold px-2.5 border border-white/20 shadow-xs cursor-pointer"
            title="معاينة مفاتيح تشفير المحادثة بـ (AES-256-GCM)"
            id="chat-header-e2ee-btn"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            <span className="hidden sm:inline">E2EE مشفرة</span>
          </button>

          <button
            onClick={() => setIsSearchingInChat(!isSearchingInChat)}
            className={`p-2 rounded-full transition-colors ${
              isSearchingInChat ? "bg-white/20 text-white" : "hover:bg-white/10 text-white"
            }`}
            title="بحث في نصوص الرسائل"
            id="chat-header-search-btn"
          >
            <Search className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => onRefresh ? onRefresh() : window.location.reload()}
            className="p-2 hover:bg-white/10 text-white rounded-full transition-colors flex items-center justify-center animate-hover"
            title="تحديث الدردشة والاتصال"
            id="chat-header-refresh-btn"
          >
            <RefreshCw className="w-4.5 h-4.5 animate-pulse" />
          </button>

          <button
            onClick={() => onStartCall(contact.name, contact.avatar, "voice", contact.id)}
            className="p-2 hover:bg-white/10 text-white rounded-full transition-colors"
            title="مكالمة صوتية"
            id="call-voice-btn"
          >
            <Phone className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => onStartCall(contact.name, contact.avatar, "video", contact.id)}
            className="p-2 hover:bg-white/10 text-white rounded-full transition-colors"
            title="مكالمة فيديو"
            id="call-video-btn"
          >
            <Video className="w-4.5 h-4.5" />
          </button>

          {/* Share Chat & Contact Button */}
          <button
            onClick={() => {
              if (typeof navigator !== "undefined" && navigator.share) {
                navigator.share({
                  title: `محادثة ${contact.name} - تطبيق البلوتوث المطور`,
                  text: `تواصل معي ومع ${contact.name} عبر تطبيق البلوتوث المطور 🚀`,
                  url: `${window.location.origin}/?chat=${encodeURIComponent(contact.id)}`
                }).catch(() => {
                  setShowShareModal(true);
                });
              } else {
                setShowShareModal(true);
              }
            }}
            className="p-2 hover:bg-white/10 text-white rounded-full transition-colors"
            title="مشاركة رابط المحادثة أو جهة الاتصال والتطبيق"
            id="chat-header-share-btn"
          >
            <Share2 className="w-4.5 h-4.5" />
          </button>

          <button
            onClick={() => setShowMenu(!showMenu)}
            className="p-2 hover:bg-white/10 text-white rounded-full transition-colors"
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
                className="absolute top-11 right-0 bg-white border border-gray-100 rounded-xl py-2 w-52 shadow-2xl z-50 text-right origin-top-right font-sans"
              >
                {/* Share Option in Dropdown */}
                <button
                  onClick={() => {
                    setShowMenu(false);
                    setShowShareModal(true);
                  }}
                  className="w-full px-4 py-2.5 text-xs text-sky-700 bg-sky-50/50 hover:bg-sky-100/70 transition-colors flex items-center justify-between border-b border-sky-100 font-bold"
                  id="share-chat-dropdown-btn"
                >
                  <Share2 className="w-4 h-4 text-sky-600" />
                  <span>مشاركة المحادثة والتطبيق 📤</span>
                </button>

                {/* E2EE Key & Safety Code Option */}
                <button
                  onClick={() => {
                    setShowE2EEModal(true);
                    setShowMenu(false);
                  }}
                  className="w-full px-4 py-2.5 text-xs text-emerald-800 hover:bg-emerald-50 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                  id="e2ee-key-dropdown-btn"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>تشفير المحادثة ورمز الأمان 🔒</span>
                </button>
                {/* Lock Chat Option */}
                {onToggleLockChat && (
                  <button
                    onClick={() => {
                      onToggleLockChat();
                      setShowMenu(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-slate-800 hover:bg-slate-100 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
                    id="toggle-lock-chat-dropdown-btn"
                  >
                    <Lock className="w-4 h-4 text-emerald-700" />
                    <span>{isLocked ? "إلغاء قفل المحادثة 🔓" : "قفل المحادثة 🔒"}</span>
                  </button>
                )}

                {/* Desktop Toggle Option */}
                {onToggleDesktopPin && (
                  <motion.button
                    whileTap={{ scale: 0.95 }}
                    whileHover={{ scale: 1.01 }}
                    onClick={() => {
                      onToggleDesktopPin();
                      setShowMenu(false);
                    }}
                    className={`w-full px-4 py-2.5 text-xs ${
                      isPinnedToDesktop ? "text-teal-900 bg-teal-50" : "text-gray-800 hover:bg-gray-50"
                    } transition-colors flex items-center justify-between border-b border-gray-50 font-bold cursor-pointer`}
                    id="toggle-desktop-chat-dropdown-btn"
                  >
                    <motion.div
                      initial={false}
                      animate={{ scale: [1, 1.3, 1] }}
                      transition={{ duration: 0.3 }}
                      className="flex items-center gap-1.5"
                    >
                      <Monitor className="w-4 h-4 text-teal-600" />
                    </motion.div>
                    <span>{isPinnedToDesktop ? "إلغاء من سطح المكتب" : "إظهار في سطح المكتب 🖥️"}</span>
                  </motion.button>
                )}

                {/* Search Option in Dropdown */}
                <button
                  onClick={() => {
                    setIsSearchingInChat(true);
                    setShowMenu(false);
                  }}
                  className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50"
                  id="search-in-chat-dropdown-btn"
                >
                  <Search className="w-4 h-4 text-emerald-600" />
                  <span>بحث في هذه المحادثة</span>
                </button>
                {/* 1. Mute Notifications Button */}
                <button
                  onClick={() => {
                    setShowMenu(false);
                    if (isMuted) {
                      if (onUnmute) onUnmute();
                    } else {
                      if (onOpenMuteModal) onOpenMuteModal();
                    }
                  }}
                  className="w-full px-4 py-2.5 text-xs text-gray-800 hover:bg-gray-50 transition-colors flex items-center justify-between border-b border-gray-50 font-bold"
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

                {/* 2. Clear Chat Content */}
                <button
                  onClick={() => {
                    onClearChat();
                    setShowMenu(false);
                  }}
                  className="w-full px-4 py-2.5 text-xs text-red-600 hover:bg-red-50 transition-colors flex items-center justify-between border-b border-gray-50"
                  id="clear-chat-dropdown-btn"
                >
                  <Trash2 className="w-4 h-4 text-red-500" />
                  <span>مسح محتوى الدردشة</span>
                </button>

                {/* 3. Refresh Chat & Connection (Second-to-Last!) */}
                <button
                  onClick={() => {
                    setShowMenu(false);
                    if (onRefresh) {
                      onRefresh();
                    } else {
                      window.location.reload();
                    }
                  }}
                  className="w-full px-4 py-2.5 text-xs text-emerald-700 bg-emerald-50/50 hover:bg-emerald-50 transition-colors flex items-center justify-between border-b border-emerald-100/50"
                  id="refresh-chat-dropdown-btn"
                >
                  <RefreshCw className="w-4 h-4 text-emerald-600 animate-spin" style={{ animationDuration: "3s" }} />
                  <span className="font-semibold">تحديث الدردشة والاتصال</span>
                </button>

                {/* 4. Exit / Delete (Last Button!) */}
                {onDeleteGroup && contact.id.startsWith("group_") ? (
                  <button
                    onClick={() => {
                      onDeleteGroup(contact.id);
                      setShowMenu(false);
                    }}
                    className="w-full px-4 py-2.5 text-xs text-red-600 hover:bg-red-50 transition-colors flex items-center justify-between font-bold"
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
                    className="w-full px-4 py-2.5 text-xs text-gray-600 hover:bg-gray-50 transition-colors flex items-center justify-between"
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

      {/* Messages Canvas with WhatsApp Doodle backdrop */}
      <div
        className="flex-1 overflow-y-auto p-4 space-y-3 relative overscroll-contain"
        style={{
          backgroundImage: isDarkMode
            ? `radial-gradient(#202c33 0.5px, transparent 0.5px), radial-gradient(#202c33 0.5px, #0b141a 0.5px)`
            : `radial-gradient(#dfd5c6 0.5px, transparent 0.5px), radial-gradient(#dfd5c6 0.5px, #e5ddd5 0.5px)`,
          backgroundSize: "20px 20px",
          backgroundPosition: "0 0, 10px 10px",
        }}
      >
        {/* Connection status & E2EE header banner */}
        <div className="flex justify-center my-2">
          <button
            onClick={() => setShowE2EEModal(true)}
            className="bg-amber-50/95 hover:bg-amber-100/90 text-amber-900 border border-amber-200/90 text-[10px] sm:text-[11px] py-1.5 px-3.5 rounded-xl text-center max-w-sm shadow-xs font-sans flex items-center justify-center gap-1.5 transition-all active:scale-98 cursor-pointer group"
            title="انقر لمعاينة رمز الأمان ومفاتيح التشفير المحلية"
          >
            <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 group-hover:scale-110 transition-transform" />
            <span>الرسائل والمكالمات مشفرة تماماً بـ (End-to-End Encryption). انقر لمعاينة مفاتيح التشفير بـ AES-256 🔒</span>
          </button>
        </div>

        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-8 space-y-2">
            <div className="w-14 h-14 bg-emerald-50 text-[#128c7e] rounded-full flex items-center justify-center shadow-md border border-[#128c7e]/15">
              <Signal className="w-7 h-7" />
            </div>
            <h4 className="text-sm font-bold text-gray-800">{contact.name}</h4>
            <p className="text-xs text-gray-500 max-w-xs leading-relaxed">
              ابدأ المحادثة الآن! يمكنك إرسال الرسائل والصور والمقاطع الصوتية والمكالمات.
            </p>
          </div>
        ) : chatSearchQuery.trim() && filteredMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center my-10 text-center p-6 bg-white/90 rounded-2xl border border-gray-200 max-w-sm mx-auto shadow-sm">
            <Search className="w-8 h-8 text-emerald-600 mb-2" />
            <h4 className="text-xs font-bold text-gray-800">لم يتم العثور على نتائج</h4>
            <p className="text-[11px] text-gray-500 mt-1">
              لم نجد أي رسالة تحتوي على الكلمة "{chatSearchQuery}" في هذه المحادثة.
            </p>
            <button
              onClick={() => setChatSearchQuery("")}
              className="mt-3 px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold hover:bg-emerald-200 transition-colors"
            >
              مسح البحث
            </button>
          </div>
        ) : (
          filteredMessages.map((msg, index) => {
            const isMe = msg.sender === "me";
            // Check for date change
            const prevMsg = index > 0 ? filteredMessages[index - 1] : null;
            const msgDate = msg.date || "اليوم";
            const prevDate = prevMsg?.date || (prevMsg ? "اليوم" : null);
            const showDateHeader = msgDate !== prevDate;

            return (
              <React.Fragment key={msg.id + "-container"}>
                {showDateHeader && (
                  <div className="flex justify-center my-4 w-full">
                    <span className="bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm text-slate-500 dark:text-slate-300 text-xs font-medium px-3 py-1 rounded-xl shadow-sm border border-slate-200/50 dark:border-slate-700/50">
                      {msgDate}
                    </span>
                  </div>
                )}
                <motion.div
                key={msg.id}
                initial={
                  isMe
                    ? { opacity: 0, scale: 0.85, x: 25, y: 10 }
                    : { opacity: 0, scale: 0.85, x: -30, y: 10, rotate: -3 }
                }
                animate={
                  isMe
                    ? { opacity: 1, scale: [0.85, 1.05, 0.98, 1], x: [25, -4, 2, 0], y: 0 }
                    : {
                        opacity: 1,
                        scale: [0.85, 1.08, 0.96, 1.02, 1],
                        x: [-30, 8, -6, 3, 0],
                        y: 0,
                        rotate: [-3, 3, -1.5, 1, 0],
                      }
                }
                transition={{
                  duration: isMe ? 0.35 : 0.48,
                  ease: "easeOut",
                }}
                className={`flex w-full ${isMe ? "justify-end" : "justify-start"}`}
              >
                <div
                  onTouchStart={() => handleTouchStartMsg(msg)}
                  onTouchEnd={handleTouchEndMsg}
                  onTouchMove={handleTouchEndMsg}
                  onMouseDown={() => handleTouchStartMsg(msg)}
                  onMouseUp={handleTouchEndMsg}
                  onMouseLeave={handleTouchEndMsg}
                  onContextMenu={(e) => {
                    if (isMe) {
                      e.preventDefault();
                      setActiveLongPressMsgId(msg.id);
                      if (typeof window !== "undefined" && navigator?.vibrate) {
                        try { navigator.vibrate(50); } catch (err) {}
                      }
                    }
                  }}
                  className={`max-w-[75%] px-3.5 py-2.5 text-xs leading-relaxed relative shadow-xs border transition-all ${
                    activeLongPressMsgId === msg.id ? "ring-2 ring-blue-500 scale-[1.02]" : ""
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
                  {/* Long-Press Action Toolbar for current user message */}
                  <AnimatePresence>
                    {activeLongPressMsgId === msg.id && isMe && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.85, y: -12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.85, y: -12 }}
                        transition={{ type: "spring", stiffness: 450, damping: 25 }}
                        className="absolute -top-12 right-0 bg-slate-900 text-white border border-slate-700 rounded-2xl px-2.5 py-1.5 shadow-2xl flex items-center gap-1.5 z-40 font-sans text-xs select-none"
                        dir="rtl"
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingMsg(msg);
                            setEditText(msg.text || "");
                            setActiveLongPressMsgId(null);
                          }}
                          className="flex items-center gap-1 px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all active:scale-95 cursor-pointer shadow-xs text-[11px]"
                          title="تعديل هذه الرسالة"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeletingMsgId(msg.id);
                            setActiveLongPressMsgId(null);
                          }}
                          className="flex items-center gap-1 px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-all active:scale-95 cursor-pointer shadow-xs text-[11px]"
                          title="حذف هذه الرسالة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveReactionMsgId(activeReactionMsgId === msg.id ? null : msg.id);
                            setActiveLongPressMsgId(null);
                          }}
                          className="p-1 hover:bg-slate-800 rounded-lg text-amber-400 transition-colors cursor-pointer"
                          title="إضافة تفاعل"
                        >
                          <Smile className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveLongPressMsgId(null);
                          }}
                          className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors cursor-pointer"
                          title="إغلاق"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {/* Group Sender Name */}
                  {contact.id.startsWith("group_") && !isMe && (
                    <div className="text-[10px] font-bold text-teal-600 mb-1 block select-none text-right" dir="rtl">
                      {msg.senderName || msg.senderPhone || "عضو مجموعة"}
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
                      <video
                        src={msg.mediaUrl}
                        controls
                        className="max-h-56 max-w-full rounded-lg mx-auto"
                      />
                    </div>
                  )}
                  {msg.mediaUrl && msg.mediaType === "audio" && (
                    <div className="mb-1.5">
                      <VoicePlayer src={msg.mediaUrl} />
                    </div>
                  )}
                  {msg.mediaUrl && msg.mediaType === "document" && (() => {
                    const textLower = (msg.text || "").toLowerCase();
                    const urlLower = (msg.mediaUrl || "").toLowerCase();
                    const isPdf = textLower.includes("[pdf]") || textLower.endsWith(".pdf") || textLower.includes(".pdf ") || urlLower.includes("pdf");
                    const isWord = textLower.includes("[docx]") || textLower.includes("[doc]") || textLower.includes(".doc") || textLower.includes(".docx") || urlLower.includes("doc");

                    const rawName = msg.text
                      ? msg.text.replace(/^[📄📕📘]\s*(\[PDF\]|\[DOCX\])?\s*/i, "").split("(")[0].trim()
                      : "";

                    if (isPdf) {
                      return (
                        <div className="mb-2 p-2.5 rounded-xl border border-red-200/90 bg-red-50/85 flex items-center justify-between gap-3 text-right shadow-xs" dir="rtl">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-red-600 text-white flex flex-col items-center justify-center shrink-0 shadow-xs font-mono font-black text-[9px] leading-tight">
                              <FileText className="w-4 h-4 mb-0.5" />
                              <span>PDF</span>
                            </div>
                            <div className="flex flex-col min-w-0 text-right">
                              <span className="text-xs font-bold text-gray-900 truncate">
                                {rawName || "مستند PDF"}
                              </span>
                              <span className="text-[10px] text-red-700 font-medium truncate flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse shrink-0" />
                                مستند Adobe PDF • جاهز للمعاينة والتنزيل
                              </span>
                            </div>
                          </div>
                          <a
                            href={msg.mediaUrl}
                            download={rawName ? `${rawName}.pdf` : "document.pdf"}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 bg-red-600 hover:bg-red-700 active:scale-95 text-white rounded-lg transition-all shrink-0 flex items-center justify-center shadow-xs"
                            title="تحميل ملف PDF"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        </div>
                      );
                    }

                    if (isWord) {
                      return (
                        <div className="mb-2 p-2.5 rounded-xl border border-blue-200/90 bg-blue-50/85 flex items-center justify-between gap-3 text-right shadow-xs" dir="rtl">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex flex-col items-center justify-center shrink-0 shadow-xs font-mono font-black text-[8px] leading-tight">
                              <FileText className="w-4 h-4 mb-0.5" />
                              <span>DOCX</span>
                            </div>
                            <div className="flex flex-col min-w-0 text-right">
                              <span className="text-xs font-bold text-gray-900 truncate">
                                {rawName || "وثيقة Word"}
                              </span>
                              <span className="text-[10px] text-blue-700 font-medium truncate flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse shrink-0" />
                                وثيقة Microsoft Word • جاهزة للتنزيل
                              </span>
                            </div>
                          </div>
                          <a
                            href={msg.mediaUrl}
                            download={rawName ? `${rawName}.docx` : "document.docx"}
                            target="_blank"
                            rel="noreferrer"
                            className="p-2 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-lg transition-all shrink-0 flex items-center justify-center shadow-xs"
                            title="تحميل وثيقة Word"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        </div>
                      );
                    }

                    return (
                      <div className="mb-2 p-2.5 rounded-xl border border-amber-200/80 bg-amber-50/60 flex items-center justify-between gap-3 text-right" dir="rtl">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="flex flex-col min-w-0 text-right">
                            <span className="text-xs font-bold text-gray-800 truncate">{rawName || "مستند أو ملف مرفق"}</span>
                            <span className="text-[10px] text-gray-500 truncate">انقر لتنزيل أو فتح الملف</span>
                          </div>
                        </div>
                        <a
                          href={msg.mediaUrl}
                          download="document"
                          target="_blank"
                          rel="noreferrer"
                          className="p-2 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white rounded-lg transition-all shrink-0 flex items-center justify-center shadow-xs"
                          title="تنزيل المستند"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      </div>
                    );
                  })()}

                  {/* Floating Emoji Reactions Bar */}
                  <AnimatePresence>
                    {activeReactionMsgId === msg.id && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.8, y: -10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.8, y: -10 }}
                        transition={{ type: "spring", stiffness: 450, damping: 25 }}
                        className={`absolute -top-11 ${isMe ? "right-0" : "left-0"} bg-white border border-gray-200 rounded-full px-2 py-1 shadow-xl flex items-center gap-1 z-30 font-sans`}
                      >
                        {["👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🙏"].map((emoji) => (
                          <motion.button
                            key={emoji}
                            type="button"
                            whileHover={{ scale: 1.4, y: -5, rotate: [0, -10, 10, 0] }}
                            whileTap={{ scale: 0.75, rotate: -15 }}
                            transition={{ type: "spring", stiffness: 400, damping: 15 }}
                            onClick={() => handleAddReaction(msg.id, emoji)}
                            className="text-base p-1 hover:bg-gray-100 rounded-full cursor-pointer transition-colors active:bg-amber-100"
                            title={`تفاعل بـ ${emoji}`}
                          >
                            {emoji}
                          </motion.button>
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Reaction badge on bubble */}
                  {msgReactions[msg.id] && (
                    <motion.div
                      initial={{ scale: 0, y: 5 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: "spring", stiffness: 500, damping: 20 }}
                      className={`absolute -bottom-2.5 ${isMe ? "left-2" : "right-2"} bg-white/95 border border-gray-200/90 rounded-full px-1.5 py-0.5 shadow-md text-xs flex items-center gap-0.5 cursor-pointer hover:scale-110 transition-transform z-10`}
                      onClick={() => handleAddReaction(msg.id, msgReactions[msg.id])}
                      title="انقر لإلغاء أو تغيير التفاعل"
                    >
                      <span>{msgReactions[msg.id]}</span>
                      <span className="text-[8px] text-gray-400 font-bold">1</span>
                    </motion.div>
                  )}

                  {/* Message body */}
                  {msg.text && <EncryptedMessageText text={msg.text} contactId={contact.id} />}

                  {/* Message details footer */}
                  <div className="flex items-center justify-end gap-1.5 mt-1">
                    {msg.isEdited && (
                      <span className="text-[9px] text-gray-400 font-bold italic ml-0.5" title="تم تعديل هذه الرسالة">
                        (معدّلة)
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsg(msg);
                        setEditText(msg.text || "");
                      }}
                      className="text-gray-400 hover:text-blue-500 p-0.5 rounded transition-colors cursor-pointer"
                      title="تعديل هذه الرسالة"
                    >
                      <Edit2 className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingMsgId(msg.id)}
                      className="text-gray-400 hover:text-red-500 p-0.5 rounded transition-colors cursor-pointer"
                      title="حذف هذه الرسالة"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveReactionMsgId(activeReactionMsgId === msg.id ? null : msg.id)}
                      className="text-gray-400 hover:text-amber-500 p-0.5 rounded transition-colors cursor-pointer"
                      title="إضافة تفاعل إيموجي سريع"
                    >
                      <Smile className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedMsgForInfo(msg)}
                      className="text-[9px] text-gray-400 hover:text-emerald-700 hover:underline font-mono leading-none select-none flex items-center gap-1 cursor-pointer p-0.5 rounded transition-colors"
                      title="انقر لفتح شاشة معلومات الرسالة ووقت الوصول الفعلي"
                    >
                      <Info className="w-3 h-3 text-gray-400 hover:text-emerald-600" />
                      <span>{msg.timestamp}</span>
                    </button>
                    {isMe && renderTicks(msg.status || "read", msg.id)}
                  </div>
                </div>
              </motion.div>
              </React.Fragment>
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
              <span className="text-[11px] font-bold text-gray-700">
                {getGroupTypingText()}
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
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
              htmlFor="chat-img-input"
              onClick={() => setShowAttachments(false)}
              className="flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-purple-50 hover:text-purple-700 rounded-xl transition-all active:scale-95 text-right w-full cursor-pointer"
              id="upload-image-option-btn"
            >
              <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center shrink-0 shadow-xs">
                <ImageIcon className="w-4.5 h-4.5" />
              </div>
              <div className="flex flex-col text-right">
                <span>رفع صورة</span>
                <span className="text-[9px] text-gray-400 font-normal">معرض الصور واللقطات</span>
              </div>
            </label>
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
              className="h-11 px-4 rounded-2xl flex items-center gap-2 transition-all duration-300 shadow-md transform active:scale-95 text-white cursor-pointer hover:brightness-110 font-bold text-sm bg-emerald-600"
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
            className="h-11 px-3.5 rounded-2xl flex items-center gap-1.5 transition-all duration-300 shadow-md transform active:scale-90 text-white cursor-pointer hover:brightness-110 font-bold text-xs bg-emerald-600"
            title="إنهاء ومعاينة التسجيل الصوتي"
          >
            <span>معاينة</span>
            <Send className="w-4 h-4 rotate-180 shrink-0" />
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            handleSubmit(e);
            setShowEmojiPicker(false);
          }}
          className={`${isDarkMode ? "bg-[#202c33] border-[#222d34]" : "bg-[#f0f2f5] border-gray-200"} px-3.5 py-2.5 flex items-center gap-2 border-t transition-colors`}
        >
          {/* Input Wrapper */}
          <div className={`flex-1 ${isDarkMode ? "bg-[#2a3942] border-[#222d34]" : "bg-white border-gray-200"} h-10.5 rounded-xl px-3 flex items-center gap-2 border shadow-sm relative transition-colors`}>
            <Smile
              className={`w-5.5 h-5.5 ${isDarkMode ? "text-gray-300" : "text-gray-500"} hover:text-[#128c7e] cursor-pointer shrink-0 transition-all ${
                showEmojiPicker ? "text-emerald-500 scale-110" : ""
              }`}
              onClick={() => {
                setShowEmojiPicker(!showEmojiPicker);
                setShowAttachments(false);
              }}
            />
            <input
              type="text"
              id="chat-input-text-field"
              placeholder="اكتب رسالة..."
              className={`flex-1 bg-transparent border-none outline-none text-xs ${isDarkMode ? "text-slate-100 placeholder-gray-400" : "text-gray-800 placeholder-gray-400"} text-right font-sans`}
              dir="rtl"
              value={inputText}
              onChange={handleInputChange}
              onFocus={() => setShowEmojiPicker(false)}
            />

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
              className={`p-1.5 rounded-full hover:bg-emerald-50 text-gray-500 hover:text-[#128c7e] transition-all active:scale-90 shrink-0 flex items-center justify-center cursor-pointer ${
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
              className="h-10.5 w-10.5 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm transform active:scale-90 text-white"
              style={{ backgroundColor: accentColor }}
              id="send-message-btn"
            >
              <Send className="w-4.5 h-4.5 rotate-180 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              className="h-10.5 w-10.5 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm transform active:scale-90 text-white"
              style={{ backgroundColor: accentColor }}
              id="mic-record-btn"
              title="تسجيل رسالة صوتية"
            >
              <Mic className="w-4.5 h-4.5 shrink-0" />
            </button>
          )}
        </form>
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
                  onClick={() => {
                    if (editingMsg && editText.trim()) {
                      if (onEditMessage) {
                        onEditMessage(editingMsg.id, editText.trim());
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

      {/* DELETE MESSAGE CONFIRMATION MODAL */}
      <AnimatePresence>
        {deletingMsgId && (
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
                  <p className="text-xs text-gray-500">تأكيد عملية الحذف النهائي</p>
                </div>
              </div>

              <p className="text-xs text-gray-600 leading-relaxed font-medium bg-red-50/50 p-3 rounded-xl border border-red-100">
                هل أنت متأكد من حذف هذه الرسالة؟ سيتم مسحها تماماً ولن تظهر مرة أخرى.
              </p>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onDeleteMessage && deletingMsgId) {
                      onDeleteMessage(deletingMsgId);
                    }
                    setDeletingMsgId(null);
                  }}
                  className="flex-1 bg-red-600 hover:bg-red-700 text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-sm cursor-pointer active:scale-95"
                >
                  حذف الرسالة 🗑️
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingMsgId(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SHARE CHAT, CONTACT & APP MODAL */}
      <AnimatePresence>
        {showShareModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-[9999] font-sans"
            dir="rtl"
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl border border-gray-100 flex flex-col p-5 space-y-4"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-sky-100 text-sky-700 rounded-2xl">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-gray-900">مشاركة المحادثة والتطبيق 📤</h3>
                    <p className="text-[11px] text-gray-500">مشاركة مع التطبيقات الأخرى والأصدقاء</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowShareModal(false)}
                  className="p-1.5 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Contact Card Summary */}
              <div className="flex items-center gap-3 p-3 bg-slate-50 border border-gray-100 rounded-2xl">
                <LazyAvatar
                  src={contact.avatar}
                  alt={contact.name}
                  fallbackName={contact.name}
                  sizeClassName="w-11 h-11"
                  className="border border-gray-200"
                />
                <div className="text-right flex-1">
                  <h4 className="text-xs font-bold text-gray-900">{contact.name}</h4>
                  <p className="text-[10px] text-gray-500 font-mono">{contact.id}</p>
                </div>
              </div>

              {/* Quick Share Buttons */}
              <div className="space-y-2">
                {/* 1. Share via System Dialog */}
                {typeof navigator !== "undefined" && navigator.share && (
                  <button
                    onClick={() => {
                      navigator.share({
                        title: `محادثة مع ${contact.name}`,
                        text: `تواصل معي ومع ${contact.name} على تطبيق البلوتوث المطور!`,
                        url: `${window.location.origin}/?chat=${encodeURIComponent(contact.id)}`
                      }).catch(() => {});
                    }}
                    className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer active:scale-98"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>مشاركة عبر قائمة الهاتف (واتساب، تيليجرام...)</span>
                  </button>
                )}

                {/* 2. Copy Direct Chat Link */}
                <button
                  onClick={() => {
                    const chatUrl = `${window.location.origin}/?chat=${encodeURIComponent(contact.id)}`;
                    navigator.clipboard.writeText(chatUrl);
                    setShareCopied("chat");
                    setTimeout(() => setShareCopied(null), 2000);
                  }}
                  className="w-full py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-gray-800 rounded-xl text-xs font-bold flex items-center justify-between transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Paperclip className="w-4 h-4 text-sky-600" />
                    <span>نسخ رابط المحادثة المباشر</span>
                  </span>
                  {shareCopied === "chat" ? (
                    <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> تم النسخ!
                    </span>
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-gray-400" />
                  )}
                </button>

                {/* 3. Copy App Link */}
                <button
                  onClick={() => {
                    const appUrl = `${window.location.origin}/install`;
                    navigator.clipboard.writeText(appUrl);
                    setShareCopied("app");
                    setTimeout(() => setShareCopied(null), 2000);
                  }}
                  className="w-full py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-gray-800 rounded-xl text-xs font-bold flex items-center justify-between transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-purple-600" />
                    <span>نسخ رابط تحميل وتثبيت التطبيق</span>
                  </span>
                  {shareCopied === "app" ? (
                    <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> تم النسخ!
                    </span>
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-gray-400" />
                  )}
                </button>

                {/* 4. Copy Contact Info */}
                <button
                  onClick={() => {
                    const contactCard = `جهة اتصال: ${contact.name}\nرقم الهاتف / المعرف: ${contact.id}\nتطبيق البلوتوث المطور: ${window.location.origin}`;
                    navigator.clipboard.writeText(contactCard);
                    setShareCopied("contact");
                    setTimeout(() => setShareCopied(null), 2000);
                  }}
                  className="w-full py-2.5 px-3.5 bg-slate-100 hover:bg-slate-200 text-gray-800 rounded-xl text-xs font-bold flex items-center justify-between transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-emerald-600" />
                    <span>نسخ بطاقة جهة الاتصال</span>
                  </span>
                  {shareCopied === "contact" ? (
                    <span className="text-[10px] text-emerald-600 font-bold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> تم النسخ!
                    </span>
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-gray-400" />
                  )}
                </button>
              </div>

              {/* Social Media Quick Share */}
              <div className="pt-2 border-t border-gray-100">
                <span className="text-[10px] text-gray-400 font-bold block text-center mb-2">مشاركة سريعة عبر:</span>
                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(`تواصل معي عبر تطبيق البلوتوث المطور: ${window.location.origin}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[11px] font-bold text-center transition-all"
                  >
                    واتساب 💬
                  </a>
                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(window.location.origin)}&text=${encodeURIComponent(`تطبيق البلوتوث المطور للدردشة والمكالمات الحية!`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-1 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 rounded-xl text-[11px] font-bold text-center transition-all"
                  >
                    تيليجرام ✈️
                  </a>
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(window.location.origin)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-[11px] font-bold text-center transition-all"
                  >
                    فيسبوك 🌐
                  </a>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* E2EE KEY & SAFETY CODE VERIFICATION MODAL */}
      {showE2EEModal && (
        <E2EEKeyModal
          contact={contact}
          onClose={() => setShowE2EEModal(false)}
        />
      )}
    </div>
  );
}
