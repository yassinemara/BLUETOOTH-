/**
 * Hybrid AI Study Bot Service
 * Routing strategy:
 * - "auto":
 *   - Web browser / preview: calls server-side /api/ai-study (gemini-helium)
 *   - Standalone native Android APK: calls Google Gemini REST API
 *     directly (`https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent`)
 *     using the key saved locally in device settings (`bt_wa_gemini_api_key`).
 *   - On offline / missing key / timeout: falls back to loaded local engine
 *     (WebGPU WebLLM or CPU/WASM Transformers.js) -> zero-RAM Study Workspace engine.
 * - "online": Calls Gemini explicitly (server route in web, direct REST in APK).
 * - "offline": Uses loaded local engine or the zero-RAM offline engine only.
 */

import { webLlmService } from "./webLlmService";
import {
  DEFAULT_STUDY_WORKSPACE,
  saveStudyWorkspace,
  type StudyFlashcardItem,
  type StudyWorkspaceData,
} from "./firestoreChatService";

export type AiRoutingMode = "auto" | "online" | "offline";
export type AiDialect = "egyptian" | "fusha";
export type AiStudyActionType = "chat" | "summary" | "quiz" | "flashcards";
export type AiReplySource = "gemini" | "webllm" | "wasm" | "offline";

export interface GeminiBotMessage {
  role: "user" | "model";
  text: string;
}

export interface AiStudyQuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AiStudyReply {
  text: string;
  source: AiReplySource;
  actionType: AiStudyActionType;
  flashcards?: StudyFlashcardItem[];
  quiz?: AiStudyQuizItem[];
  fallbackNote?: string;
}

export interface StudyBotRequestOptions {
  actionType?: AiStudyActionType;
  routingMode?: AiRoutingMode;
  dialect?: AiDialect;
  studyContextSummary?: string;
  studyWorkspaceJson?: string;
  timeoutMs?: number;
}

const ROUTING_MODE_KEY = "bt_wa_ai_routing_mode";
const DIALECT_KEY = "bt_wa_ai_dialect";
const LEGACY_API_KEY_STORAGE = "bt_wa_gemini_api_key";

export function getAiRoutingMode(): AiRoutingMode {
  try {
    const val = localStorage.getItem(ROUTING_MODE_KEY);
    if (val === "online" || val === "offline" || val === "auto") return val;
  } catch {
    // Ignore storage read errors
  }
  return "auto";
}

export function setAiRoutingMode(mode: AiRoutingMode): void {
  try {
    localStorage.setItem(ROUTING_MODE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}

export function getAiDialect(): AiDialect {
  try {
    const val = localStorage.getItem(DIALECT_KEY);
    if (val === "fusha" || val === "egyptian") return val;
  } catch {
    // Ignore storage read errors
  }
  return "egyptian";
}

export function setAiDialect(dialect: AiDialect): void {
  try {
    localStorage.setItem(DIALECT_KEY, dialect);
  } catch {
    // Ignore storage write errors
  }
}

const GEMINI_DEFAULT_MODEL = "gemini-helium";
const buildGeminiGenerateContentUrl = (apiKey: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_DEFAULT_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

export function isNativeCapacitorRuntime(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  if (cap && typeof cap.isNativePlatform === "function") {
    try {
      return Boolean(cap.isNativePlatform());
    } catch {
      return false;
    }
  }
  return false;
}

export function getSavedGeminiApiKey(): string {
  try {
    return localStorage.getItem(LEGACY_API_KEY_STORAGE) || "";
  } catch {
    return "";
  }
}

export function hasSavedGeminiApiKey(): boolean {
  return getSavedGeminiApiKey().trim().length > 0;
}

export function saveGeminiApiKey(key: string): void {
  try {
    localStorage.setItem(LEGACY_API_KEY_STORAGE, key.trim());
  } catch {
    // Ignore
  }
}

export function clearGeminiApiKey(): void {
  try {
    localStorage.removeItem(LEGACY_API_KEY_STORAGE);
  } catch {
    // Ignore
  }
}

function extractRestOutputText(data: unknown): string {
  if (!data || typeof data !== "object") return "";
  const record = data as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };
  const parts = record.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    const joined = parts
      .map((p) => (typeof p?.text === "string" ? p.text : ""))
      .join("")
      .trim();
    if (joined) return joined;
  }
  return "";
}

function buildDirectGeminiPayload(
  userMessage: string,
  history: GeminiBotMessage[],
  actionType: AiStudyActionType,
  dialect: AiDialect,
  studyContext: string,
  studyWorkspaceJson: string
) {
  const dialectGuide =
    dialect === "egyptian"
      ? "تحدث باللهجة المصرية الودودة والطبيعية مع شرح علمي دقيق وواضح يسهل فهمه للطلاب."
      : "تحدث باللغة العربية الفصحى المبسطة والواضحة والمنظمة أكاديمياً.";

  let taskPrompt = userMessage.trim();
  if (actionType === "summary") {
    taskPrompt =
      taskPrompt ||
      "لخص أهم النقاط والمفاهيم الموجودة في سياق المحادثة ومساحة المذاكرة بشكل منظم ومختصر في نقاط واضحة.";
  } else if (actionType === "quiz") {
    taskPrompt =
      taskPrompt ||
      "أنشئ اختبار مراجعة سريع مكون من 3 إلى 4 أسئلة اختيار من متعدد بناءً على سياق المحادثة ومساحة المذاكرة.";
  } else if (actionType === "flashcards") {
    taskPrompt =
      taskPrompt ||
      "استخرج أهم 4 إلى 6 بطاقات استذكار (سؤال وجواب مختصر ودقيق) من سياق المحادثة ومساحة المذاكرة.";
  }

  const systemText = `أنت مساعد مذاكرة ذكي مدمج في تطبيق دردشة دراسية عربي.
${dialectGuide}
استخدم سياق المحادثات ومساحة المذاكرة المرفقة إذا كانت مفيدة وذات صلة.
عند طلب شرح أو تلخيص عادي، نسّق إجابتك بماركدوان واضح ونقاط مختصرة مريحة للقراءة على الهاتف.`;

  const contextBlock = [
    studyContext ? `[سياق المحادثات والملخصات]:\n${studyContext.slice(0, 4000)}` : "",
    studyWorkspaceJson ? `[بيانات مساحة المذاكرة]:\n${studyWorkspaceJson.slice(0, 3000)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const userText = contextBlock ? `${contextBlock}\n\n[طلب المستخدم]:\n${taskPrompt}` : taskPrompt;

  const historyContents =
    actionType === "chat"
      ? history
          .slice(-10)
          .filter((m) => m && typeof m.text === "string" && m.text.trim().length > 0)
          .map((m) => ({
            role: m.role === "model" ? "model" : "user",
            parts: [{ text: m.text.slice(0, 1200) }],
          }))
      : [];

  const contents = [
    ...historyContents,
    {
      role: "user",
      parts: [{ text: userText }],
    },
  ];

  const body: Record<string, unknown> = {
    contents,
    systemInstruction: {
      parts: [{ text: systemText }],
    },
  };

  if (actionType === "flashcards") {
    body.generationConfig = {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          summary: { type: "STRING" },
          flashcards: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                question: { type: "STRING" },
                answer: { type: "STRING" },
              },
              required: ["question", "answer"],
            },
          },
        },
        required: ["summary", "flashcards"],
      },
    };
  } else if (actionType === "quiz") {
    body.generationConfig = {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          summary: { type: "STRING" },
          quiz: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                question: { type: "STRING" },
                options: { type: "ARRAY", items: { type: "STRING" } },
                correctIndex: { type: "INTEGER" },
                explanation: { type: "STRING" },
              },
              required: ["question", "options", "correctIndex", "explanation"],
            },
          },
        },
        required: ["summary", "quiz"],
      },
    };
  }

  return body;
}

/**
 * Normalizes Arabic text for fuzzy offline keyword matching.
 */
export function normalizeArabicText(text: string): string {
  if (!text) return "";
  let str = text.trim().toLowerCase();
  str = str.replace(/[\u064B-\u0652]/g, "");
  str = str.replace(/[أإآٱ]/g, "ا");
  str = str.replace(/[ىئ]/g, "ي");
  str = str.replace(/ة/g, "ه");
  str = str.replace(/ؤ/g, "و");
  str = str.replace(/ء/g, "");
  return str;
}

/**
 * Reads the best matching local Study Workspace JSON for context or saving.
 */
export function readLocalStudyWorkspace(chatKey?: string): {
  chatKey: string;
  workspace: StudyWorkspaceData;
} {
  const candidates: string[] = [];
  if (chatKey) candidates.push(`bt_wa_workspace_${chatKey}`);

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("bt_wa_workspace_") && !candidates.includes(k)) {
        candidates.push(k);
      }
    }
  } catch {
    // Ignore storage iteration errors
  }

  for (const key of candidates) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          chatKey: key.replace(/^bt_wa_workspace_/, ""),
          workspace: { ...DEFAULT_STUDY_WORKSPACE, ...parsed },
        };
      }
    } catch {
      // Skip malformed entries
    }
  }

  return {
    chatKey: chatKey || "gemini_ai",
    workspace: { ...DEFAULT_STUDY_WORKSPACE },
  };
}

/**
 * Saves AI-generated flashcards straight into the active chat's Study Workspace
 * with deduplication by normalized question text. Optionally syncs to Firestore.
 */
export async function saveFlashcardsToStudyWorkspace(
  chatKey: string,
  newCards: StudyFlashcardItem[],
  cloudOpts?: {
    isCloudReady: boolean;
    myUid: string | null;
    parentType: "chats" | "groups" | null;
    parentId: string | null;
  }
): Promise<{ addedCount: number; totalCount: number; targetKey: string }> {
  const targetKey = chatKey || "gemini_ai";
  const storageKey = `bt_wa_workspace_${targetKey}`;

  let current: StudyWorkspaceData = { ...DEFAULT_STUDY_WORKSPACE };
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) {
      current = { ...DEFAULT_STUDY_WORKSPACE, ...JSON.parse(raw) };
    }
  } catch {
    // Use default workspace
  }

  const existingQuestions = new Set(
    (current.flashcards || []).map((c) => normalizeArabicText(c.question))
  );

  const cardsToAdd: StudyFlashcardItem[] = [];
  for (const card of newCards) {
    const q = (card.question || "").trim();
    const a = (card.answer || "").trim();
    if (!q || !a) continue;
    const normQ = normalizeArabicText(q);
    if (existingQuestions.has(normQ)) continue;
    existingQuestions.add(normQ);
    cardsToAdd.push({
      id: card.id || `fc_ai_${Date.now()}_${cardsToAdd.length}`,
      question: q,
      answer: a,
    });
  }

  if (cardsToAdd.length === 0) {
    return {
      addedCount: 0,
      totalCount: (current.flashcards || []).length,
      targetKey,
    };
  }

  const nextWorkspace: StudyWorkspaceData = {
    ...current,
    flashcards: [...(current.flashcards || []), ...cardsToAdd],
    updatedByUid: cloudOpts?.myUid || "local",
    updatedAtMs: Date.now(),
  };

  try {
    localStorage.setItem(storageKey, JSON.stringify(nextWorkspace));
  } catch {
    // Ignore storage quota errors
  }

  if (
    cloudOpts?.isCloudReady &&
    cloudOpts.myUid &&
    cloudOpts.parentType &&
    cloudOpts.parentId
  ) {
    try {
      await saveStudyWorkspace(
        cloudOpts.parentType,
        cloudOpts.parentId,
        cloudOpts.myUid,
        nextWorkspace
      );
    } catch {
      // Offline persistent cache will sync when reachable
    }
  }

  return {
    addedCount: cardsToAdd.length,
    totalCount: nextWorkspace.flashcards.length,
    targetKey,
  };
}

function extractWorkspaceObject(studyWorkspaceJson: string): StudyWorkspaceData | null {
  if (!studyWorkspaceJson) return null;
  try {
    return { ...DEFAULT_STUDY_WORKSPACE, ...JSON.parse(studyWorkspaceJson) };
  } catch {
    return null;
  }
}

/**
 * Smart Offline Fallback returning structured summaries, flashcards, or quiz cards
 * built from real local chat lines (#ملخص / notes) and Study Workspace items.
 */
export function generateSmartOfflineReply(
  userMessage: string,
  allMessagesText: string = "",
  studyWorkspaceJson: string = "",
  dialect: AiDialect = "egyptian",
  actionType: AiStudyActionType = "chat"
): AiStudyReply {
  const rawMsg = userMessage.trim();
  const normMsg = normalizeArabicText(rawMsg);
  const ws = extractWorkspaceObject(studyWorkspaceJson);
  const lines = allMessagesText
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 6 && !l.startsWith("🔒"));
  const summaryLines = lines.filter(
    (l) => l.includes("#ملخص") || l.includes("ملخص") || l.includes("تعريف") || l.includes("مهم")
  );
  const isEgyptian = dialect === "egyptian";

  const wantsFlashcards =
    actionType === "flashcards" ||
    normMsg.includes("بطاق") ||
    normMsg.includes("فلاش");
  const wantsQuiz =
    actionType === "quiz" ||
    normMsg.includes("اختبار") ||
    normMsg.includes("امتحان") ||
    normMsg.includes("سوال") ||
    normMsg.includes("اسئله");
  const wantsSummary =
    actionType === "summary" ||
    normMsg.includes("لخص") ||
    normMsg.includes("ملخص") ||
    normMsg.includes("تلخيص");

  // 1. Flashcards generation (offline)
  if (wantsFlashcards) {
    const cards: StudyFlashcardItem[] = [];
    if (ws?.flashcards?.length) {
      ws.flashcards.slice(0, 4).forEach((fc) => cards.push(fc));
    }
    const sourceLines = (summaryLines.length > 0 ? summaryLines : lines).slice(-4);
    sourceLines.forEach((line, idx) => {
      if (cards.length >= 6) return;
      const clean = line.replace("#ملخص", "").trim();
      const splitIdx = clean.indexOf(":") > 4 ? clean.indexOf(":") : clean.indexOf(" هو ");
      if (splitIdx > 4) {
        cards.push({
          id: `fc_off_${Date.now()}_${idx}`,
          question: isEgyptian
            ? `إيه المقصود بـ "${clean.slice(0, splitIdx).trim()}"؟`
            : `ما المقصود بمفهوم "${clean.slice(0, splitIdx).trim()}"؟`,
          answer: clean.slice(splitIdx + 1).replace(/^هو\s+/, "").trim(),
        });
      } else {
        cards.push({
          id: `fc_off_${Date.now()}_${idx}`,
          question: isEgyptian
            ? `فكّرني بالنقطة رقم ${idx + 1} من ملاحظات المحادثة؟`
            : `ما النقطة الرئيسية رقم ${idx + 1} من سجل المذاكرة؟`,
          answer: clean.slice(0, 180),
        });
      }
    });

    if (cards.length === 0) {
      return {
        text: isEgyptian
          ? "لسه مفيش ملاحظات أو بطاقات محفوظة محلياً عشان أطلع منها بطاقات جديدة. اكتب ملخص بسيط في الشات أو استخدم الوضع الأونلاين مع Gemini."
          : "لا توجد ملاحظات أو بطاقات محلية كافية لتوليد بطاقات جديدة. أضف بعض الملخصات أولاً أو فعّل الاتصال السحابي.",
        source: "offline",
        actionType: "flashcards",
        flashcards: [],
      };
    }

    return {
      text: isEgyptian
        ? `جهّزتلك ${cards.length} بطاقة استذكار من سجلك المحلي ومساحة المذاكرة 📚:`
        : `تم إعداد ${cards.length} بطاقات استذكار من سجلك المحلي ومساحة المذاكرة:`,
      source: "offline",
      actionType: "flashcards",
      flashcards: cards,
    };
  }

  // 2. Quiz generation (offline)
  if (wantsQuiz) {
    const fcPool = ws?.flashcards || [];
    const quiz: AiStudyQuizItem[] = [];

    if (fcPool.length >= 1) {
      const sample = fcPool.slice(0, 4);
      sample.forEach((fc, idx) => {
        const distractors = fcPool
          .filter((_, i) => i !== idx)
          .map((c) => c.answer)
          .slice(0, 3);
        while (distractors.length < 2) {
          distractors.push(
            isEgyptian ? "معلومة غير مذكورة في الملاحظات" : "إجابة غير واردة في الملاحظات"
          );
        }
        const options = [fc.answer, ...distractors.slice(0, 2)];
        quiz.push({
          question: fc.question,
          options,
          correctIndex: 0,
          explanation: isEgyptian
            ? `الإجابة دي جاية مباشرة من بطاقة الاستذكار المحفوظة عندك: ${fc.answer}`
            : `هذه الإجابة مستخرجة مباشرة من بطاقة الاستذكار المحفوظة لديك: ${fc.answer}`,
        });
      });
    }

    return {
      text:
        quiz.length > 0
          ? isEgyptian
            ? `يلا نراجع سوا! جهّزتلك ${quiz.length} أسئلة سريعة من بطاقاتك المحفوظة 🎯:`
            : `إليك اختبار مراجعة سريع مكون من ${quiz.length} أسئلة من بطاقاتك المحفوظة:`
          : isEgyptian
            ? "أضف بطاقات في مساحة المذاكرة أو اتصل بالإنترنت لتوليد اختبار متعدد الخيارات تلقائياً 🎯"
            : "أضف بطاقات إلى مساحة المذاكرة أو فعّل الاتصال بالإنترنت لتوليد اختبار تفاعلي تلقائياً.",
      source: "offline",
      actionType: "quiz",
      quiz,
    };
  }

  // 3. Summary generation (offline)
  if (wantsSummary) {
    const sections: string[] = [
      isEgyptian
        ? "📌 **ملخص سريع من ذاكرتك المحلية (أوفلاين)**"
        : "📌 **ملخص منظم من الذاكرة المحلية (وضع أوفلاين)**",
    ];
    const picks = (summaryLines.length > 0 ? summaryLines : lines).slice(-8);
    if (picks.length > 0) {
      sections.push(picks.map((l) => `• ${l.slice(0, 160)}`).join("\n"));
    } else {
      sections.push(
        isEgyptian
          ? "مفيش رسائل كفاية للتلخيص دلوقتي. ابعت شوية ملاحظات أو وسوم `#ملخص`!"
          : "لا توجد رسائل كافية للتلخيص حالياً. يمكنك إضافة ملاحظات بوسم `#ملخص`."
      );
    }
    if (ws) {
      const done = (ws.todos || []).filter((t) => t.done).length;
      const total = (ws.todos || []).length;
      const fcCount = (ws.flashcards || []).length;
      if (total > 0 || fcCount > 0) {
        sections.push(
          `📚 **مساحة المذاكرة**: ${done}/${total} مهام منجزة • ${fcCount} بطاقة استذكار.`
        );
      }
    }
    return {
      text: sections.join("\n\n"),
      source: "offline",
      actionType: "summary",
    };
  }

  // 4. Greetings
  if (
    normMsg.includes("سلام") ||
    normMsg.includes("مرحبا") ||
    normMsg.includes("اهلا") ||
    normMsg.includes("ازيك") ||
    normMsg.includes("صباح") ||
    normMsg.includes("مساء")
  ) {
    return {
      text: isEgyptian
        ? "أهلاً بيك يا بطل! أنا مساعد المذاكرة شغال معاك أوفلاين 100%. اطلب مني **ملخص الدرس** أو **اختبار سريع** أو **بطاقات مذاكرة** في أي وقت! 📚"
        : "أهلاً بك! مساعد المذاكرة جاهز للعمل دون إنترنت. يمكنك طلب **تلخيص الدرس** أو **اختبار سريع** أو **بطاقات استذكار**.",
      source: "offline",
      actionType: "chat",
    };
  }

  // 5. Fuzzy keyword search across local chat & workspace
  if (normMsg && lines.length > 0) {
    const words = normMsg.split(/\s+/).filter((w) => w.length > 2);
    const matched = lines.filter((l) => {
      const nl = normalizeArabicText(l);
      return nl.includes(normMsg) || words.some((w) => nl.includes(w));
    });
    if (matched.length > 0) {
      return {
        text:
          (isEgyptian
            ? "🔍 **لقيت المعلومات دي في رسائلك المحفوظة محلياً:**\n\n"
            : "🔍 **تم العثور على هذه النتائج في سجلك المحلي:**\n\n") +
          matched
            .slice(-4)
            .map((l) => `• ${l.slice(0, 180)}`)
            .join("\n"),
        source: "offline",
        actionType: "chat",
      };
    }
  }

  return {
    text: isEgyptian
      ? `أنا حالياً في **الوضع الأوفلاين الخفيف** ومش لاقي إجابة مباشرة عن "${rawMsg}" في سجلك المحلي. جرّب أزرار (ملخص الدرس / اختبار سريع / بطاقات مذاكرة) أو فعّل وضع **تلقائي / Gemini** لما النت يرجع! 💡`
      : `أعمل حالياً في **الوضع المحلي دون إنترنت** ولم أجد نتائج مطابقة لـ "${rawMsg}" في سجلك. يمكنك تجربة أدوات التلخيص والاختبارات أو التبديل إلى وضع **Gemini** عند توفر الاتصال.`,
    source: "offline",
    actionType: "chat",
  };
}

/**
 * Primary Hybrid AI Study Bot Entrypoint.
 * Returns structured metadata (`source`, `flashcards`, `quiz`, `fallbackNote`).
 */
export async function askGeminiStudyBotStructured(
  userMessage: string,
  history: GeminiBotMessage[] = [],
  options: StudyBotRequestOptions = {}
): Promise<AiStudyReply> {
  const routingMode = options.routingMode || getAiRoutingMode();
  const dialect = options.dialect || getAiDialect();
  const actionType = options.actionType || "chat";
  const studyContextSummary = options.studyContextSummary || "";
  const studyWorkspaceJson = options.studyWorkspaceJson || "";
  const timeoutMs = options.timeoutMs ?? 15000;

  const tryLocalEngine = async (fallbackPrefix?: string): Promise<AiStudyReply | null> => {
    if (!webLlmService.isReady()) return null;
    const activeBackend = webLlmService.getActiveBackend();
    try {
      const localHistory = history.slice(-6).map((m) => ({
        role: (m.role === "model" ? "assistant" : "user") as "user" | "assistant",
        content: m.text,
      }));
      const dialectPrefix =
        dialect === "egyptian"
          ? "أجب باللهجة المصرية البسيطة والودودة: "
          : "أجب باللغة العربية الفصحى الواضحة والمنظمة: ";
      const reply = await webLlmService.generateChatResponse(
        `${dialectPrefix}${userMessage}`,
        localHistory,
        studyContextSummary
      );
      return {
        text: reply,
        source: activeBackend === "wasm" ? "wasm" : "webllm",
        actionType,
        fallbackNote: fallbackPrefix,
      };
    } catch {
      return null;
    }
  };

  // Explicit Offline Local mode
  if (routingMode === "offline") {
    const localReply = actionType === "chat" ? await tryLocalEngine() : null;
    if (localReply) return localReply;
    return generateSmartOfflineReply(
      userMessage,
      studyContextSummary,
      studyWorkspaceJson,
      dialect,
      actionType
    );
  }

  const isBrowserOnline =
    typeof navigator === "undefined" ? true : navigator.onLine !== false;

  if (!isBrowserOnline && routingMode === "online") {
    return {
      text: "⚠️ جهازك غير متصل بالإنترنت حالياً. يمكنك التبديل إلى وضع **تلقائي** أو **أوفلاين** لمتابعة المذاكرة محلياً.",
      source: "offline",
      actionType,
    };
  }

  let failureReason = "";

  if (isBrowserOnline) {
    const isNativeApk = isNativeCapacitorRuntime();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (isNativeApk) {
        // Standalone Android APK: direct Gemini REST API call using user's saved key
        const apiKey = getSavedGeminiApiKey().trim();
        if (!apiKey) {
          failureReason =
            "لم يتم حفظ مفتاح Gemini داخل إعدادات الـ APK بعد — تم التحويل تلقائياً للوضع المحلي.";
          if (routingMode === "online") {
            return {
              text: "⚠️ لإجراء اتصال مباشر من داخل الـ APK، أضف مفتاح Gemini المجاني الخاص بك في الإعدادات أو بدّل إلى وضع **تلقائي / أوفلاين**.",
              source: "offline",
              actionType,
            };
          }
        } else {
          const payload = buildDirectGeminiPayload(
            userMessage,
            history,
            actionType,
            dialect,
            studyContextSummary,
            studyWorkspaceJson
          );
          const res = await fetch(buildGeminiGenerateContentUrl(apiKey), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          const data = await res.json().catch(() => null);

          if (res.ok && data) {
            const rawText = extractRestOutputText(data);
            if (actionType === "flashcards" && rawText) {
              try {
                const parsed = JSON.parse(rawText) as {
                  summary?: string;
                  flashcards?: { question: string; answer: string }[];
                };
                return {
                  text:
                    parsed.summary ||
                    `تم إعداد ${parsed.flashcards?.length || 0} بطاقات استذكار 📚:`,
                  source: "gemini",
                  actionType,
                  flashcards: Array.isArray(parsed.flashcards)
                    ? parsed.flashcards
                        .filter((c) => c?.question && c?.answer)
                        .map((c, idx) => ({
                          id: `fc_ai_${Date.now()}_${idx}`,
                          question: String(c.question).trim(),
                          answer: String(c.answer).trim(),
                        }))
                    : undefined,
                };
              } catch {
                return { text: rawText, source: "gemini", actionType };
              }
            }

            if (actionType === "quiz" && rawText) {
              try {
                const parsed = JSON.parse(rawText) as {
                  summary?: string;
                  quiz?: AiStudyQuizItem[];
                };
                return {
                  text:
                    parsed.summary ||
                    `إليك اختبار مراجعة سريع (${parsed.quiz?.length || 0} أسئلة) 🎯:`,
                  source: "gemini",
                  actionType,
                  quiz: Array.isArray(parsed.quiz)
                    ? parsed.quiz
                        .filter((q) => q?.question && Array.isArray(q.options) && q.options.length >= 2)
                        .map((q) => ({
                          question: String(q.question).trim(),
                          options: q.options.map((o) => String(o).trim()),
                          correctIndex:
                            typeof q.correctIndex === "number" &&
                            q.correctIndex >= 0 &&
                            q.correctIndex < q.options.length
                              ? q.correctIndex
                              : 0,
                          explanation: String(q.explanation || "").trim(),
                        }))
                    : undefined,
                };
              } catch {
                return { text: rawText, source: "gemini", actionType };
              }
            }

            if (rawText) {
              return { text: rawText, source: "gemini", actionType };
            }
          }

          failureReason =
            res.status === 400 || res.status === 403
              ? "مفتاح Gemini غير صالح أو مقيّد — راجع المفتاح المحفوظ في الإعدادات."
              : res.status === 429
                ? "تم الوصول مؤقتاً للحد المجاني لطلبات Gemini."
                : "تعذر الوصول إلى خوادم Gemini حالياً، تم التحويل للوضع المحلي.";

          if (routingMode === "online") {
            return {
              text: `⚠️ ${failureReason}`,
              source: "offline",
              actionType,
            };
          }
        }
      } else {
        // Web browser / preview: use server-side proxy route
        const res = await fetch("/api/ai-study", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: userMessage,
            actionType,
            dialect,
            studyContext: studyContextSummary,
            studyWorkspaceJson,
            history: history.slice(-10),
          }),
          signal: controller.signal,
        });

        const data = await res.json().catch(() => null);

        if (res.ok && data && typeof data.text === "string") {
          return {
            text: data.text,
            source: "gemini",
            actionType: data.actionType || actionType,
            flashcards: Array.isArray(data.flashcards) ? data.flashcards : undefined,
            quiz: Array.isArray(data.quiz) ? data.quiz : undefined,
          };
        }

        failureReason =
          data?.messageAr ||
          (res.status === 429
            ? "تم الوصول مؤقتاً للحد المتاح لطلبات Gemini."
            : "تعذر الوصول إلى خدمة Gemini السحابية.");

        if (routingMode === "online") {
          return {
            text: `⚠️ ${failureReason}`,
            source: "offline",
            actionType,
          };
        }
      }
    } catch (err: unknown) {
      const isAbort = (err as { name?: string } | null)?.name === "AbortError";
      failureReason = isAbort
        ? "انتهت مهلة الاتصال، تم التحويل للوضع المحلي."
        : "تعذر الاتصال بخدمة Gemini — تم التحويل للوضع المحلي تلقائياً.";

      if (routingMode === "online") {
        return {
          text: `⚠️ ${failureReason}`,
          source: "offline",
          actionType,
        };
      }
    } finally {
      clearTimeout(timer);
    }
  } else {
    failureReason = "لا يوجد اتصال بالإنترنت — تم الرد بالوضع المحلي تلقائياً.";
  }

  // Auto mode fallback chain: loaded local model (WebGPU or CPU/WASM) -> zero-RAM offline engine
  const fallbackLocal =
    actionType === "chat" ? await tryLocalEngine(failureReason) : null;
  if (fallbackLocal) return fallbackLocal;

  const offlineReply = generateSmartOfflineReply(
    userMessage,
    studyContextSummary,
    studyWorkspaceJson,
    dialect,
    actionType
  );
  return {
    ...offlineReply,
    fallbackNote: failureReason || undefined,
  };
}

/**
 * Backwards-compatible plain string wrapper.
 */
export async function askGeminiStudyBot(
  userMessage: string,
  history: GeminiBotMessage[] = [],
  _legacyApiKey: string = "",
  studyContextSummary: string = "",
  studyWorkspaceJson: string = ""
): Promise<string> {
  const result = await askGeminiStudyBotStructured(userMessage, history, {
    studyContextSummary,
    studyWorkspaceJson,
  });
  return result.text;
}
