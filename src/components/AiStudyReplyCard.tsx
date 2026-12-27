import React, { useState } from "react";
import { BookmarkPlus, Check, CheckCircle2, Eye, Sparkles, XCircle } from "lucide-react";
import type { StudyFlashcardItem } from "../services/firestoreChatService";
import type { AiReplySource, AiStudyQuizItem } from "../services/geminiStudyBotService";

export interface AiStudyMessageMeta {
  source: AiReplySource;
  actionType?: "chat" | "summary" | "quiz" | "flashcards";
  flashcards?: StudyFlashcardItem[];
  quiz?: AiStudyQuizItem[];
  fallbackNote?: string;
}

interface AiStudyReplyCardProps {
  meta: AiStudyMessageMeta;
  onSaveFlashcards?: (cards: StudyFlashcardItem[]) => Promise<void> | void;
  isDarkMode?: boolean;
}

export const AiStudyReplyCard: React.FC<AiStudyReplyCardProps> = ({
  meta,
  onSaveFlashcards,
  isDarkMode = false,
}) => {
  const [revealedCards, setRevealedCards] = useState<Record<string, boolean>>({});
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [savedFlashcards, setSavedFlashcards] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const sourceBadge =
    meta.source === "gemini"
      ? { label: "Gemini سحابي", cls: "bg-purple-100 text-purple-800 border-purple-200" }
      : meta.source === "webllm"
        ? { label: "نموذج محلي WebGPU", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" }
        : meta.source === "wasm"
          ? { label: "نموذج محلي CPU/WASM", cls: "bg-sky-100 text-sky-800 border-sky-200" }
          : { label: "بحث أوفلاين محلي", cls: "bg-amber-100 text-amber-800 border-amber-200" };

  const handleSaveAll = async () => {
    if (!meta.flashcards?.length || !onSaveFlashcards || savedFlashcards || isSaving) return;
    setIsSaving(true);
    try {
      await onSaveFlashcards(meta.flashcards);
      setSavedFlashcards(true);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="mt-2 space-y-2 text-right" dir="rtl">
      {/* Source badge & optional fallback note */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[9px] font-bold ${sourceBadge.cls}`}
        >
          <Sparkles className="w-2.5 h-2.5" />
          <span>{sourceBadge.label}</span>
        </span>
        {meta.fallbackNote && (
          <span className="text-[9.5px] opacity-75 leading-snug">{meta.fallbackNote}</span>
        )}
      </div>

      {/* Flashcards list */}
      {meta.flashcards && meta.flashcards.length > 0 && (
        <div
          className={`rounded-xl border p-2.5 space-y-2 ${
            isDarkMode ? "bg-[#111b21] border-[#2a3942]" : "bg-purple-50/60 border-purple-200"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold text-purple-700 dark:text-purple-300">
              بطاقات الاستذكار ({meta.flashcards.length})
            </span>
            {onSaveFlashcards && (
              <button
                type="button"
                disabled={savedFlashcards || isSaving}
                onClick={() => void handleSaveAll()}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition cursor-pointer ${
                  savedFlashcards
                    ? "bg-emerald-600 text-white"
                    : "bg-purple-600 hover:bg-purple-700 text-white"
                }`}
              >
                {savedFlashcards ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>تم الحفظ</span>
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="w-3 h-3" />
                    <span>{isSaving ? "جارٍ الحفظ..." : "حفظ في مساحة المذاكرة"}</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            {meta.flashcards.map((card, idx) => {
              const id = card.id || `card_${idx}`;
              const revealed = Boolean(revealedCards[id]);
              return (
                <div
                  key={id}
                  className={`rounded-lg border p-2 text-[11px] space-y-1 ${
                    isDarkMode ? "bg-[#202c33] border-[#2a3942]" : "bg-white border-purple-100"
                  }`}
                >
                  <p className="font-bold leading-snug">س{idx + 1}: {card.question}</p>
                  {revealed ? (
                    <p className="text-emerald-700 dark:text-emerald-300 leading-snug border-t border-black/5 pt-1">
                      {card.answer}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedCards((prev) => ({ ...prev, [id]: true }))
                      }
                      className="text-[10px] font-bold text-purple-600 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>إظهار الإجابة</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Quiz cards */}
      {meta.quiz && meta.quiz.length > 0 && (
        <div
          className={`rounded-xl border p-2.5 space-y-2.5 ${
            isDarkMode ? "bg-[#111b21] border-[#2a3942]" : "bg-emerald-50/60 border-emerald-200"
          }`}
        >
          <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 block">
            اختبار مراجعة تفاعلي ({meta.quiz.length} أسئلة)
          </span>

          {meta.quiz.map((q, qIdx) => {
            const chosen = selectedAnswers[qIdx];
            const answered = chosen !== undefined;
            return (
              <div
                key={qIdx}
                className={`rounded-lg border p-2 space-y-1.5 text-[11px] ${
                  isDarkMode ? "bg-[#202c33] border-[#2a3942]" : "bg-white border-emerald-100"
                }`}
              >
                <p className="font-bold leading-snug">
                  {qIdx + 1}. {q.question}
                </p>
                <div className="space-y-1">
                  {q.options.map((opt, oIdx) => {
                    const isSelected = chosen === oIdx;
                    const isCorrect = oIdx === q.correctIndex;
                    let btnStyle = isDarkMode
                      ? "bg-[#111b21] border-[#2a3942] hover:bg-[#2a3942]"
                      : "bg-gray-50 border-gray-200 hover:bg-gray-100";

                    if (answered) {
                      if (isCorrect) {
                        btnStyle = "bg-emerald-100 border-emerald-400 text-emerald-900 font-bold";
                      } else if (isSelected) {
                        btnStyle = "bg-rose-100 border-rose-400 text-rose-900 font-bold";
                      }
                    }

                    return (
                      <button
                        key={oIdx}
                        type="button"
                        onClick={() =>
                          !answered &&
                          setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                        }
                        className={`w-full text-right px-2.5 py-1.5 rounded-lg border text-[10.5px] flex items-center justify-between gap-2 transition cursor-pointer ${btnStyle}`}
                      >
                        <span>{opt}</span>
                        {answered && isCorrect && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        )}
                        {answered && isSelected && !isCorrect && (
                          <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
                {answered && q.explanation && (
                  <p className="text-[10px] opacity-85 border-t border-black/5 pt-1 leading-relaxed">
                    {q.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AiStudyReplyCard;
