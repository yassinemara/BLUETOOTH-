import React, { useEffect, useRef, useState } from "react";
import { BookOpen, Layers, Mic, MicOff, Sparkles, Wifi, WifiOff, Zap } from "lucide-react";
import type {
  AiDialect,
  AiRoutingMode,
  AiStudyActionType,
} from "../services/geminiStudyBotService";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

interface AiStudyToolbarProps {
  routingMode: AiRoutingMode;
  onChangeRoutingMode: (mode: AiRoutingMode) => void;
  dialect: AiDialect;
  onChangeDialect: (dialect: AiDialect) => void;
  onQuickAction: (action: Exclude<AiStudyActionType, "chat">) => void;
  onVoiceTranscript: (text: string) => void;
  onNotify?: (msg: string) => void;
  isDarkMode?: boolean;
  isBusy?: boolean;
}

export const AiStudyToolbar: React.FC<AiStudyToolbarProps> = ({
  routingMode,
  onChangeRoutingMode,
  dialect,
  onChangeDialect,
  onQuickAction,
  onVoiceTranscript,
  onNotify,
  isDarkMode = false,
  isBusy = false,
}) => {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    };
  }, []);

  const toggleVoiceInput = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore
      }
      setIsListening(false);
      return;
    }

    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      onNotify?.(
        "تحويل الصوت إلى نص غير مدعوم في إصدار WebView الحالي. يمكنك الكتابة أو استخدام ميكروفون لوحة المفاتيح."
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = dialect === "egyptian" ? "ar-EG" : "ar-SA";
      rec.interimResults = false;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        try {
          const transcript = event.results?.[0]?.[0]?.transcript?.trim();
          if (transcript) {
            onVoiceTranscript(transcript);
            onNotify?.("تم تحويل سؤالك الصوتي إلى نص بنجاح.");
          }
        } catch {
          onNotify?.("تعذر قراءة النص الصوتي. حاول مجدداً.");
        }
      };

      rec.onerror = (evt) => {
        setIsListening(false);
        if (evt?.error === "not-allowed" || evt?.error === "service-not-allowed") {
          onNotify?.("تم رفض إذن الميكروفون للتعرف الصوتي. فعّله من إعدادات التطبيق.");
        } else if (evt?.error !== "aborted") {
          onNotify?.("تعذر التقاط الصوت الآن. يمكنك الكتابة مباشرة أو إعادة المحاولة.");
        }
      };

      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      onNotify?.("تعذر تشغيل الإملاء الصوتي في هذه البيئة. استخدم ميكروفون الكيبورد كبديل.");
    }
  };

  const baseBg = isDarkMode
    ? "bg-[#111b21] border-[#222d34] text-[#e9edef]"
    : "bg-white border-emerald-100 text-gray-800";

  const chipInactive = isDarkMode
    ? "bg-[#202c33] text-gray-300 border-[#2a3942] hover:bg-[#2a3942]"
    : "bg-gray-100 text-gray-700 border-gray-200 hover:bg-gray-200";

  const modes: { id: AiRoutingMode; label: string; icon: React.ReactNode }[] = [
    { id: "auto", label: "تلقائي", icon: <Zap className="w-3 h-3" /> },
    { id: "online", label: "Gemini", icon: <Wifi className="w-3 h-3" /> },
    { id: "offline", label: "أوفلاين", icon: <WifiOff className="w-3 h-3" /> },
  ];

  return (
    <div className={`px-3 py-2 border-b space-y-2 ${baseBg}`} dir="rtl">
      {/* Row 1: Routing mode & Dialect switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-black/5 dark:bg-white/5 p-0.5 rounded-xl">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeRoutingMode(m.id)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                routingMode === m.id
                  ? "bg-[#075e54] text-white shadow-xs"
                  : isDarkMode
                    ? "text-gray-300 hover:bg-white/10"
                    : "text-gray-600 hover:bg-black/5"
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-black/5 dark:bg-white/5 p-0.5 rounded-xl">
          <button
            type="button"
            onClick={() => onChangeDialect("egyptian")}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
              dialect === "egyptian"
                ? "bg-purple-600 text-white shadow-xs"
                : isDarkMode
                  ? "text-gray-300 hover:bg-white/10"
                  : "text-gray-600 hover:bg-black/5"
            }`}
          >
            مصري
          </button>
          <button
            type="button"
            onClick={() => onChangeDialect("fusha")}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
              dialect === "fusha"
                ? "bg-purple-600 text-white shadow-xs"
                : isDarkMode
                  ? "text-gray-300 hover:bg-white/10"
                  : "text-gray-600 hover:bg-black/5"
            }`}
          >
            فصحى
          </button>
        </div>
      </div>

      {/* Row 2: One-tap study actions & voice-to-text */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onQuickAction("summary")}
          className={`shrink-0 px-2.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${chipInactive}`}
        >
          <BookOpen className="w-3 h-3 text-emerald-600" />
          <span>ملخص الدرس</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onQuickAction("quiz")}
          className={`shrink-0 px-2.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${chipInactive}`}
        >
          <Sparkles className="w-3 h-3 text-amber-500" />
          <span>اختبار سريع</span>
        </button>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => onQuickAction("flashcards")}
          className={`shrink-0 px-2.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition cursor-pointer disabled:opacity-50 ${chipInactive}`}
        >
          <Layers className="w-3 h-3 text-purple-600" />
          <span>بطاقات مذاكرة</span>
        </button>

        <button
          type="button"
          onClick={toggleVoiceInput}
          className={`shrink-0 px-2.5 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
            isListening
              ? "bg-rose-600 border-rose-600 text-white animate-pulse"
              : chipInactive
          }`}
          title="اسأل بصوتك"
        >
          {isListening ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3 text-rose-500" />}
          <span>{isListening ? "جارٍ الاستماع..." : "سؤال صوتي"}</span>
        </button>
      </div>
    </div>
  );
};

export default AiStudyToolbar;
