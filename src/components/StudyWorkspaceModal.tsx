import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Timer,
  CheckSquare,
  PenTool,
  FileText,
  Layers,
  Calendar,
  BookOpen,
  HelpCircle,
  BarChart3,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Download,
  Printer,
  Shuffle,
  Undo2,
  Eraser,
  Check,
} from 'lucide-react';
import {
  DEFAULT_STUDY_WORKSPACE,
  saveStudyWorkspace,
  subscribeStudyWorkspace,
  type StudyWorkspaceData,
  type WhiteboardStroke,
} from '../services/firestoreChatService';
import {
  exportChatAsTxt,
  printChatOrSummaryPdf,
  triggerRippleEffect,
} from '../utils/chatHelpers';

export interface SimpleChatMessageForStudy {
  id: string;
  text: string;
  sender: 'me' | 'them';
  senderName?: string;
  timestamp: string;
  createdAt?: number;
  isPinned?: boolean;
}

interface StudyWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  chatKey: string;
  chatTitle: string;
  parentType: 'chats' | 'groups' | null;
  parentId: string | null;
  myUid: string | null;
  isCloudReady: boolean;
  messages: SimpleChatMessageForStudy[];
  onNotify?: (msg: string) => void;
}

type StudyTab = 'pomodoro' | 'tasks' | 'board' | 'cards' | 'summaries';

function playSoftBell() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.52);
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch {}
}

export const StudyWorkspaceModal: React.FC<StudyWorkspaceModalProps> = ({
  isOpen,
  onClose,
  chatKey,
  chatTitle,
  parentType,
  parentId,
  myUid,
  isCloudReady,
  messages,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<StudyTab>('pomodoro');
  const [workspace, setWorkspace] = useState<StudyWorkspaceData>(() => {
    try {
      const saved = localStorage.getItem(`bt_wa_workspace_${chatKey}`);
      return saved ? { ...DEFAULT_STUDY_WORKSPACE, ...JSON.parse(saved) } : DEFAULT_STUDY_WORKSPACE;
    } catch {
      return DEFAULT_STUDY_WORKSPACE;
    }
  });

  // Pomodoro tick state
  const [displaySec, setDisplaySec] = useState(workspace.pomodoro.remainingSec);

  // Inputs
  const [todoInput, setTodoInput] = useState('');
  const [examTitleInput, setExamTitleInput] = useState(workspace.examCountdown?.title || '');
  const [examDateInput, setExamDateInput] = useState(() =>
    workspace.examCountdown?.targetDateMs
      ? new Date(workspace.examCountdown.targetDateMs).toISOString().slice(0, 10)
      : '',
  );
  const [cardQ, setCardQ] = useState('');
  const [cardA, setCardA] = useState('');
  const [activeCardIdx, setActiveCardIdx] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // Quiz Me (#30)
  const [quizActive, setQuizActive] = useState(false);
  const [quizItem, setQuizItem] = useState<{ q: string; a: string } | null>(null);
  const [quizShowAnswer, setQuizShowAnswer] = useState(false);
  const [quizScore, setQuizScore] = useState({ correct: 0, total: 0 });

  // Whiteboard (#23)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const currentStrokeRef = useRef<WhiteboardStroke | null>(null);
  const [brushColor, setBrushColor] = useState('#10b981');
  const [brushWidth, setBrushWidth] = useState(3);
  const [isEraser, setIsEraser] = useState(false);

  // Persist locally & push to Firestore (even offline, persistentLocalCache queues cleanly!)
  const commitWorkspace = (updater: (prev: StudyWorkspaceData) => StudyWorkspaceData) => {
    setWorkspace((prev) => {
      const next = {
        ...updater(prev),
        updatedByUid: myUid || 'local',
        updatedAtMs: Date.now(),
      };
      try {
        localStorage.setItem(`bt_wa_workspace_${chatKey}`, JSON.stringify(next));
      } catch {}
      if (isCloudReady && myUid && parentType && parentId) {
        saveStudyWorkspace(parentType, parentId, myUid, next).catch(() => {});
      }
      return next;
    });
  };

  // Subscribe Firestore Study Workspace
  useEffect(() => {
    if (!isOpen) return;
    try {
      const saved = localStorage.getItem(`bt_wa_workspace_${chatKey}`);
      if (saved) {
        const parsed = { ...DEFAULT_STUDY_WORKSPACE, ...JSON.parse(saved) };
        setWorkspace(parsed);
        setDisplaySec(parsed.pomodoro.remainingSec);
      }
    } catch {}

    if (!isCloudReady || !myUid || !parentType || !parentId) return;
    const unsub = subscribeStudyWorkspace(parentType, parentId, (remoteData) => {
      setWorkspace((prev) => {
        if (remoteData.updatedAtMs < prev.updatedAtMs - 1500 && prev.updatedByUid === myUid) {
          return prev;
        }
        try {
          localStorage.setItem(`bt_wa_workspace_${chatKey}`, JSON.stringify(remoteData));
        } catch {}
        return remoteData;
      });
    });
    return () => unsub();
  }, [isOpen, chatKey, isCloudReady, myUid, parentType, parentId]);

  // Pomodoro ticker
  useEffect(() => {
    const p = workspace.pomodoro;
    if (!p.isRunning) {
      setDisplaySec(p.remainingSec);
      return;
    }
    const tick = () => {
      const elapsed = Math.floor((Date.now() - p.updatedAtMs) / 1000);
      const rem = Math.max(0, p.remainingSec - elapsed);
      setDisplaySec(rem);
      if (rem === 0) {
        playSoftBell();
        const nextMode = p.mode === 'focus' ? 'break' : 'focus';
        const nextDur = nextMode === 'focus' ? 25 * 60 : 5 * 60;
        const gainedMinutes = p.mode === 'focus' ? Math.round(p.durationSec / 60) : 0;
        onNotify?.(
          p.mode === 'focus'
            ? 'انتهت جلسة التركيز (25 دقيقة)! وقت راحة 5 دقائق ☕'
            : 'انتهت الاستراحة! هيا لجلسة مذاكرة جديدة 🎯',
        );
        commitWorkspace((curr) => ({
          ...curr,
          pomodoro: {
            mode: nextMode,
            durationSec: nextDur,
            remainingSec: nextDur,
            isRunning: false,
            updatedAtMs: Date.now(),
            completedSessions:
              p.mode === 'focus' ? (curr.pomodoro.completedSessions || 0) + 1 : curr.pomodoro.completedSessions || 0,
            studyMinutesTotal: (curr.pomodoro.studyMinutesTotal || 0) + gainedMinutes,
          },
        }));
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace.pomodoro]);

  // Redraw whiteboard whenever strokes or tab change
  useEffect(() => {
    if (!isOpen || activeTab !== 'board') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const drawStroke = (s: WhiteboardStroke) => {
      if (!s.points || s.points.length === 0) return;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      ctx.stroke();
    };

    (workspace.whiteboardStrokes || []).forEach(drawStroke);
  }, [isOpen, activeTab, workspace.whiteboardStrokes]);

  if (!isOpen) return null;

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * canvas.width),
      y: Math.round(((e.clientY - rect.top) / rect.height) * canvas.height),
    };
  };

  const handleBoardDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    currentStrokeRef.current = {
      color: isEraser ? '#ffffff' : brushColor,
      width: isEraser ? 16 : brushWidth,
      points: [pt],
    };
  };

  const handleBoardMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !currentStrokeRef.current || !canvasRef.current) return;
    const pt = getCanvasPoint(e);
    const stroke = currentStrokeRef.current;
    const prevPt = stroke.points[stroke.points.length - 1];
    stroke.points.push(pt);
    const ctx = canvasRef.current.getContext('2d');
    if (ctx && prevPt) {
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(prevPt.x, prevPt.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
  };

  const handleBoardUp = () => {
    if (!isDrawingRef.current || !currentStrokeRef.current) return;
    isDrawingRef.current = false;
    const finished = currentStrokeRef.current;
    currentStrokeRef.current = null;
    commitWorkspace((prev) => ({
      ...prev,
      whiteboardStrokes: [...(prev.whiteboardStrokes || []), finished].slice(-120),
    }));
  };

  // Auto Summaries (#28) & Activity Stats (#47)
  const summaryMessages = messages.filter(
    (m) => m.text && (m.text.includes('#ملخص') || m.isPinned),
  );
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayMsgsCount = messages.filter((m) => (m.createdAt || 0) >= todayStart.getTime()).length;
  const completedTodosCount = (workspace.todos || []).filter((t) => t.done).length;

  const minsStr = String(Math.floor(displaySec / 60)).padStart(2, '0');
  const secsStr = String(displaySec % 60).padStart(2, '0');

  // Exam countdown calc (#27)
  const examDaysLeft = workspace.examCountdown?.targetDateMs
    ? Math.ceil((workspace.examCountdown.targetDateMs - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  const pickRandomQuiz = () => {
    const cards = workspace.flashcards || [];
    const pool = [
      ...cards.map((c) => ({ q: c.question, a: c.answer })),
      ...summaryMessages.map((m) => ({
        q: `مراجعة من ${m.senderName || chatTitle}: اذكر الفكرة الرئيسية لـ`,
        a: m.text,
      })),
    ];
    if (pool.length === 0) {
      onNotify?.('أضف بطاقات استذكار أو رسائل تحتوي على #ملخص أولاً لتشغيل اختبار "اسألني".');
      return;
    }
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setQuizItem(picked);
    setQuizShowAnswer(false);
    setQuizActive(true);
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      dir="rtl"
    >
      <div className="bg-white dark:bg-[#111b21] w-full max-w-3xl max-h-[92vh] rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col overflow-hidden">
        {/* Top Bar */}
        <div className="px-4 py-3 bg-gradient-to-l from-emerald-700 to-teal-600 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-bold text-sm sm:text-base truncate">
                مساحة المذاكرة المشتركة · {chatTitle}
              </h3>
              <p className="text-[11px] text-emerald-100 truncate">
                تعمل لحظياً مجاناً وتدعم الحفظ دون إنترنت
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/20 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 dark:bg-[#182229] border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
          {[
            { id: 'pomodoro', label: 'بومودورو والامتحان', icon: Timer },
            { id: 'tasks', label: 'المهام والجدول', icon: CheckSquare },
            { id: 'board', label: 'السبورة والملاحظات', icon: PenTool },
            { id: 'cards', label: 'البطاقات واسألني', icon: Layers },
            { id: 'summaries', label: '#ملخص والإحصائيات', icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={(e) => {
                  triggerRippleEffect(e, !active);
                  setActiveTab(tab.id as StudyTab);
                }}
                className={`ripple-btn flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-white dark:bg-[#202c33] text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* TAB 1: POMODORO (#21) + EXAM COUNTDOWN (#27) */}
          {activeTab === 'pomodoro' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#182229] text-center space-y-4">
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      commitWorkspace((curr) => ({
                        ...curr,
                        pomodoro: {
                          ...curr.pomodoro,
                          mode: 'focus',
                          durationSec: 25 * 60,
                          remainingSec: 25 * 60,
                          isRunning: false,
                          updatedAtMs: Date.now(),
                        },
                      }))
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      workspace.pomodoro.mode === 'focus'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    تركيز 25 د
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commitWorkspace((curr) => ({
                        ...curr,
                        pomodoro: {
                          ...curr.pomodoro,
                          mode: 'break',
                          durationSec: 5 * 60,
                          remainingSec: 5 * 60,
                          isRunning: false,
                          updatedAtMs: Date.now(),
                        },
                      }))
                    }
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      workspace.pomodoro.mode === 'break'
                        ? 'bg-sky-600 text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    راحة 5 د
                  </button>
                </div>

                <div className="text-5xl font-black font-mono tracking-wider text-emerald-600 dark:text-emerald-400">
                  {minsStr}:{secsStr}
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={(e) => {
                      triggerRippleEffect(e);
                      if (workspace.pomodoro.isRunning) {
                        const elapsed = Math.floor((Date.now() - workspace.pomodoro.updatedAtMs) / 1000);
                        const rem = Math.max(0, workspace.pomodoro.remainingSec - elapsed);
                        commitWorkspace((curr) => ({
                          ...curr,
                          pomodoro: {
                            ...curr.pomodoro,
                            remainingSec: rem,
                            isRunning: false,
                            updatedAtMs: Date.now(),
                          },
                        }));
                      } else {
                        commitWorkspace((curr) => ({
                          ...curr,
                          pomodoro: {
                            ...curr.pomodoro,
                            remainingSec: displaySec || curr.pomodoro.durationSec,
                            isRunning: true,
                            updatedAtMs: Date.now(),
                          },
                        }));
                      }
                    }}
                    className="ripple-btn flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow"
                  >
                    {workspace.pomodoro.isRunning ? (
                      <>
                        <Pause className="w-4 h-4" /> إيقاف مؤقت
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" /> ابدأ المؤقت المشترك
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      commitWorkspace((curr) => ({
                        ...curr,
                        pomodoro: {
                          ...curr.pomodoro,
                          remainingSec: curr.pomodoro.durationSec,
                          isRunning: false,
                          updatedAtMs: Date.now(),
                        },
                      }))
                    }
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                    title="إعادة ضبط"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-around text-xs text-slate-600 dark:text-slate-300">
                  <span>الجلسات: <b>{workspace.pomodoro.completedSessions || 0}</b></span>
                  <span>دقائق المذاكرة: <b>{workspace.pomodoro.studyMinutesTotal || 0} د</b></span>
                </div>
              </div>

              {/* Exam Countdown (#27) */}
              <div className="p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#182229] space-y-3">
                <div className="flex items-center gap-2 font-bold text-sm text-amber-600 dark:text-amber-400">
                  <Calendar className="w-4 h-4" />
                  <span>العد التنازلي للامتحان القادم</span>
                </div>
                {examDaysLeft !== null && workspace.examCountdown?.title && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-center">
                    <div className="text-xs font-bold text-amber-700 dark:text-amber-300">
                      {workspace.examCountdown.title}
                    </div>
                    <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
                      {examDaysLeft > 0
                        ? `متبقي ${examDaysLeft} يوم`
                        : examDaysLeft === 0
                        ? 'اليوم هو موعد الامتحان! بالتوفيق 🌟'
                        : 'تم اجتياز الموعد'}
                    </div>
                  </div>
                )}
                <input
                  type="text"
                  value={examTitleInput}
                  onChange={(e) => setExamTitleInput(e.target.value)}
                  placeholder="اسم المادة / الامتحان (مثال: امتحان الفيزياء)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#202c33] text-xs"
                />
                <input
                  type="date"
                  value={examDateInput}
                  onChange={(e) => setExamDateInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#202c33] text-xs"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    triggerRippleEffect(e);
                    if (!examTitleInput.trim() || !examDateInput) return;
                    const ts = new Date(`${examDateInput}T09:00:00`).getTime();
                    commitWorkspace((curr) => ({
                      ...curr,
                      examCountdown: { title: examTitleInput.trim(), targetDateMs: ts },
                    }));
                    onNotify?.('تم حفظ موعد الامتحان ومشاركته في الشات 📅');
                  }}
                  className="ripple-btn w-full py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs"
                >
                  حفظ موعد الامتحان
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: SHARED TO-DO (#22) + WEEKLY SCHEDULE (#29) */}
          {activeTab === 'tasks' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-sm flex items-center gap-1.5">
                    <CheckSquare className="w-4 h-4 text-emerald-600" /> قائمة مهام اليوم
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    تم إنجاز {completedTodosCount} من {workspace.todos.length}
                  </span>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!todoInput.trim()) return;
                    const newTodo = {
                      id: `todo_${Date.now()}`,
                      text: todoInput.trim(),
                      done: false,
                      createdAtMs: Date.now(),
                    };
                    commitWorkspace((curr) => ({
                      ...curr,
                      todos: [newTodo, ...(curr.todos || [])].slice(0, 60),
                    }));
                    setTodoInput('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={todoInput}
                    onChange={(e) => setTodoInput(e.target.value)}
                    placeholder="أضف درساً أو مهمة جديدة..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202c33] text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold text-xs"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </form>

                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {workspace.todos.length === 0 && (
                    <p className="text-xs text-slate-400 text-center py-6">لا توجد مهام بعد</p>
                  )}
                  {workspace.todos.map((todo) => (
                    <div
                      key={todo.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#182229]"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          commitWorkspace((curr) => ({
                            ...curr,
                            todos: curr.todos.map((t) =>
                              t.id === todo.id ? { ...t, done: !t.done } : t,
                            ),
                          }))
                        }
                        className="flex items-center gap-2 text-right flex-1 text-xs"
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border ${
                            todo.done
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-400'
                          }`}
                        >
                          {todo.done && <Check className="w-3 h-3" />}
                        </span>
                        <span className={todo.done ? 'line-through opacity-50' : ''}>
                          {todo.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          commitWorkspace((curr) => ({
                            ...curr,
                            todos: curr.todos.filter((t) => t.id !== todo.id),
                          }))
                        }
                        className="text-rose-500 p-1 hover:bg-rose-500/10 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Weekly Schedule (#29) */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                <h4 className="font-bold text-sm flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-sky-600" /> جدول المذاكرة الأسبوعي
                </h4>
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {workspace.schedule.map((slot, idx) => (
                    <div
                      key={slot.day}
                      className="grid grid-cols-12 gap-1.5 items-center bg-slate-50 dark:bg-[#182229] p-2 rounded-xl"
                    >
                      <span className="col-span-3 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {slot.day}
                      </span>
                      <input
                        type="text"
                        value={slot.subject}
                        onChange={(e) => {
                          const val = e.target.value;
                          commitWorkspace((curr) => ({
                            ...curr,
                            schedule: curr.schedule.map((s, i) =>
                              i === idx ? { ...s, subject: val } : s,
                            ),
                          }));
                        }}
                        className="col-span-5 px-2 py-1 rounded-lg bg-white dark:bg-[#202c33] text-xs border border-slate-200 dark:border-slate-700"
                      />
                      <input
                        type="text"
                        value={slot.time}
                        onChange={(e) => {
                          const val = e.target.value;
                          commitWorkspace((curr) => ({
                            ...curr,
                            schedule: curr.schedule.map((s, i) =>
                              i === idx ? { ...s, time: val } : s,
                            ),
                          }));
                        }}
                        className="col-span-4 px-2 py-1 rounded-lg bg-white dark:bg-[#202c33] text-xs border border-slate-200 dark:border-slate-700"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: WHITEBOARD (#23) + SHARED NOTES (#24) */}
          {activeTab === 'board' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold text-xs flex items-center gap-1">
                    <PenTool className="w-4 h-4 text-emerald-600" /> سبورة بيضاء تفاعلية
                  </h4>
                  <div className="flex items-center gap-1.5">
                    {['#10b981', '#0ea5e9', '#ef4444', '#111827'].map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          setIsEraser(false);
                          setBrushColor(col);
                        }}
                        className={`w-5 h-5 rounded-full border-2 ${
                          !isEraser && brushColor === col
                            ? 'border-amber-400 scale-110'
                            : 'border-white'
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsEraser(!isEraser)}
                      className={`p-1.5 rounded-lg text-xs ${
                        isEraser ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                      title="ممحاة"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitWorkspace((curr) => ({
                          ...curr,
                          whiteboardStrokes: (curr.whiteboardStrokes || []).slice(0, -1),
                        }))
                      }
                      className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                      title="تراجع"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        commitWorkspace((curr) => ({ ...curr, whiteboardStrokes: [] }))
                      }
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-600"
                      title="مسح الكل"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <canvas
                  ref={canvasRef}
                  width={480}
                  height={280}
                  onPointerDown={handleBoardDown}
                  onPointerMove={handleBoardMove}
                  onPointerUp={handleBoardUp}
                  onPointerLeave={handleBoardUp}
                  className="w-full h-56 rounded-xl border border-slate-300 bg-white touch-none cursor-crosshair"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>سمك القلم:</span>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={brushWidth}
                    onChange={(e) => setBrushWidth(Number(e.target.value))}
                    className="w-32 accent-emerald-600"
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-col space-y-2">
                <h4 className="font-bold text-xs flex items-center gap-1">
                  <FileText className="w-4 h-4 text-sky-600" /> محرر الملاحظات المشترك
                </h4>
                <textarea
                  value={workspace.notes}
                  onChange={(e) => {
                    const val = e.target.value;
                    commitWorkspace((curr) => ({ ...curr, notes: val }));
                  }}
                  placeholder="اكتب ملخصاتكم وأفكاركم هنا — يتم الحفظ والمزامنة تلقائياً..."
                  className="flex-1 min-h-[220px] p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#182229] text-xs leading-relaxed resize-none focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}

          {/* TAB 4: FLASHCARDS (#25) + QUIZ ME (#30) */}
          {activeTab === 'cards' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-sm flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-emerald-600" /> بطاقات الاستذكار ({workspace.flashcards.length})
                </h4>
                <button
                  type="button"
                  onClick={(e) => {
                    triggerRippleEffect(e);
                    pickRandomQuiz();
                  }}
                  className="ripple-btn flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow"
                >
                  <HelpCircle className="w-4 h-4" /> اختبرني (اسألني)
                </button>
              </div>

              {quizActive && quizItem && (
                <div className="p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-700 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-indigo-700 dark:text-indigo-300">
                    <span>اختبار سريع · النتيجة: {quizScore.correct} / {quizScore.total}</span>
                    <button type="button" onClick={() => setQuizActive(false)} className="text-slate-500">
                      إغلاق
                    </button>
                  </div>
                  <p className="font-bold text-sm">{quizItem.q}</p>
                  {quizShowAnswer ? (
                    <div className="p-3 rounded-xl bg-white dark:bg-[#202c33] text-xs leading-relaxed">
                      <b className="text-emerald-600">الإجابة: </b>
                      {quizItem.a}
                      <div className="flex gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => {
                            setQuizScore((s) => ({ correct: s.correct + 1, total: s.total + 1 }));
                            pickRandomQuiz();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                        >
                          إجابتي صحيحة ✓
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setQuizScore((s) => ({ ...s, total: s.total + 1 }));
                            pickRandomQuiz();
                          }}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                        >
                          أحتاج مراجعتها ↻
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setQuizShowAnswer(true)}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                    >
                      اكشف الإجابة
                    </button>
                  )}
                </div>
              )}

              {workspace.flashcards.length > 0 && (
                <div className="space-y-2">
                  <div
                    onClick={() => setIsCardFlipped(!isCardFlipped)}
                    className="cursor-pointer min-h-[130px] p-5 rounded-2xl border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-[#182229] dark:to-[#111b21] flex flex-col items-center justify-center text-center transition hover:scale-[1.01]"
                  >
                    <span className="text-[10px] uppercase tracking-wide font-bold text-emerald-600 mb-1">
                      {isCardFlipped ? 'الإجابة (اضغط للرجوع للسؤال)' : 'السؤال (اضغط لقلب البطاقة)'}
                    </span>
                    <p className="text-sm sm:text-base font-bold">
                      {isCardFlipped
                        ? workspace.flashcards[activeCardIdx % workspace.flashcards.length]?.answer
                        : workspace.flashcards[activeCardIdx % workspace.flashcards.length]?.question}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCardFlipped(false);
                        setActiveCardIdx((i) => Math.max(0, i - 1));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                    >
                      السابقة
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCardFlipped(false);
                        setActiveCardIdx(Math.floor(Math.random() * workspace.flashcards.length));
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                    >
                      <Shuffle className="w-3.5 h-3.5" /> عشوائي ({(activeCardIdx % workspace.flashcards.length) + 1}/{workspace.flashcards.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCardFlipped(false);
                        setActiveCardIdx((i) => (i + 1) % workspace.flashcards.length);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"
                    >
                      التالية
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                <input
                  type="text"
                  value={cardQ}
                  onChange={(e) => setCardQ(e.target.value)}
                  placeholder="السؤال أو المصطلح..."
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202c33] text-xs"
                />
                <input
                  type="text"
                  value={cardA}
                  onChange={(e) => setCardA(e.target.value)}
                  placeholder="الإجابة المختصرة..."
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#202c33] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!cardQ.trim() || !cardA.trim()) return;
                    commitWorkspace((curr) => ({
                      ...curr,
                      flashcards: [
                        ...(curr.flashcards || []),
                        { id: `fc_${Date.now()}`, question: cardQ.trim(), answer: cardA.trim() },
                      ].slice(0, 80),
                    }));
                    setCardQ('');
                    setCardA('');
                  }}
                  className="sm:col-span-2 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  + إضافة بطاقة استذكار جديدة
                </button>
              </div>
            </div>
          )}

          {/* TAB 5: #ملخص ARCHIVE (#28) + EXPORT (#46) + STUDY STATS (#47) */}
          {activeTab === 'summaries' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-center">
                  <div className="text-lg font-black text-emerald-600">{todayMsgsCount}</div>
                  <div className="text-[11px] text-slate-500">رسائل اليوم</div>
                </div>
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-center">
                  <div className="text-lg font-black text-amber-600">{summaryMessages.length}</div>
                  <div className="text-[11px] text-slate-500">#ملخصات ومثبتات</div>
                </div>
                <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-center">
                  <div className="text-lg font-black text-sky-600">
                    {workspace.pomodoro.studyMinutesTotal || 0} د
                  </div>
                  <div className="text-[11px] text-slate-500">دقائق المذاكرة</div>
                </div>
                <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-center">
                  <div className="text-lg font-black text-purple-600">{completedTodosCount}</div>
                  <div className="text-[11px] text-slate-500">مهام منجزة</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-sm">أرشيف #ملخص والرسائل المثبتة</h4>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => exportChatAsTxt(`ملخصات ${chatTitle}`, summaryMessages, 'summary')}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    <Download className="w-3.5 h-3.5" /> تصدير TXT
                  </button>
                  <button
                    type="button"
                    onClick={() => printChatOrSummaryPdf(`ملخصات ${chatTitle}`, summaryMessages)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-700 text-white text-xs font-bold"
                  >
                    <Printer className="w-3.5 h-3.5" /> طباعة PDF
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-60 overflow-y-auto">
                {summaryMessages.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    اكتب #ملخص داخل أي رسالة في الشات أو ثبّت رسالة لتظهر هنا تلقائياً!
                  </p>
                ) : (
                  summaryMessages.map((m) => (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-[#182229] border border-slate-200 dark:border-slate-700 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] text-emerald-600 font-bold">
                        <span>{m.sender === 'me' ? 'أنا' : m.senderName || chatTitle}</span>
                        <span>{m.timestamp}</span>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudyWorkspaceModal;

