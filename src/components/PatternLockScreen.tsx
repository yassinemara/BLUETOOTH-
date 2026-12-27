import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Shield, Lock, Unlock, RefreshCw, KeyRound, Check, AlertCircle, Trash2, X } from "lucide-react";

interface PatternLockScreenProps {
  isFirstTime: boolean;
  userName?: string;
  userAvatar?: string;
  titleHint?: string;
  onUnlock: () => void;
  onRegisterComplete: (patternCode: number[]) => void;
  onResetPattern?: () => void;
  onCancel?: () => void;
}

export default function PatternLockScreen({
  isFirstTime,
  userName = "مستخدم الواتساب",
  userAvatar,
  titleHint,
  onUnlock,
  onRegisterComplete,
  onResetPattern,
  onCancel,
}: PatternLockScreenProps) {
  // Pattern nodes state (array of node indices 0 to 8)
  const [selectedNodes, setSelectedNodes] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [statusText, setStatusText] = useState<string>(() => {
    if (titleHint) return titleHint;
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
          // Optional vibrate on touch if supported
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
        // Confirming step
        if (JSON.stringify(selectedNodes) === JSON.stringify(firstPattern)) {
          setStatusType("success");
          setStatusText("تم تأكيد وتعيين نقش الحماية بنجاح! 🎉");
          localStorage.setItem("bt_wa_pattern_code", JSON.stringify(selectedNodes));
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
      // Unlocking step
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
          className="absolute top-4 left-4 p-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white rounded-full transition-colors z-50 cursor-pointer"
          title="إغلاق"
        >
          <X className="w-5 h-5" />
        </button>
      )}

      {/* Top Header info */}
      <div className="w-full max-w-sm pt-4 flex flex-col items-center text-center">
        {/* Profile Avatar / Icon */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="relative mb-3"
        >
          <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-400 p-1 shadow-2xl shadow-emerald-500/20 flex items-center justify-center">
            {userAvatar ? (
              <img
                src={userAvatar}
                alt={userName}
                className="w-full h-full rounded-full object-cover border-2 border-slate-900"
              />
            ) : (
              <div className="w-full h-full rounded-full bg-slate-900 flex items-center justify-center text-emerald-400 font-bold text-2xl">
                {userName.charAt(0)}
              </div>
            )}
          </div>
          <div className="absolute -bottom-1 -right-1 bg-emerald-500 text-slate-950 p-1.5 rounded-full border-2 border-slate-900 shadow-md">
            <Lock className="w-3.5 h-3.5" />
          </div>
        </motion.div>

        <h2 className="text-lg font-bold text-white mb-1">{userName}</h2>
        <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-semibold bg-emerald-950/60 border border-emerald-500/30 px-3 py-1 rounded-full shadow-xs">
          <KeyRound className="w-3.5 h-3.5" />
          <span>{isFirstTime ? "إعداد قفل النقش لأول مرة" : "تطبيق محمي بنقش الشاشة"}</span>
        </div>
      </div>

      {/* Center Status Text */}
      <div className="text-center px-4 my-2">
        <motion.p
          key={statusText}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          className={`text-sm font-bold transition-colors ${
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

      {/* Interactive 3x3 Pattern Canvas Grid */}
      <div
        ref={containerRef}
        onPointerMove={handleMove}
        onTouchMove={handleMove}
        onPointerUp={handleEnd}
        onTouchEnd={handleEnd}
        className="relative w-72 h-72 my-auto touch-none select-none flex items-center justify-center bg-slate-900/60 border border-slate-800 rounded-3xl p-4 shadow-2xl backdrop-blur-md"
      >
        {/* SVG Lines Connector */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
          {/* Connected Lines */}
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

          {/* Active Dragging Line Preview */}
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

        {/* 3x3 Nodes Grid */}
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

      {/* Bottom Actions */}
      <div className="w-full max-w-sm pb-6 flex flex-col gap-2.5 text-center">
        <button
          type="button"
          onClick={() => {
            setSelectedNodes([]);
            setStatusType("normal");
            setStatusText(
              isFirstTime
                ? "ارسم نقشاً جديداً (وصل 4 نقاط على الأقل)"
                : "ارسم النقش الخاص بك لفتح التطبيق 🔒"
            );
          }}
          className="w-full py-2.5 px-4 bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 text-slate-300 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
          <span>مسح وإعادة الرسم</span>
        </button>

        <p className="text-[10px] text-slate-400/80">
          💡 حرك أصبعك أو الماوس بين النقاط للرسم وتوصيل النقش بكل سهولة.
        </p>
      </div>
    </div>
  );
}
