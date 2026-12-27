import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Plus, Palette, Send, X, Clock, Play, User, Image as ImageIcon, Video, Music, Sparkles, Trash2, Wand2 } from "lucide-react";
import { StatusUpdate } from "../types";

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

export default function StatusTab({ currentUser, myStatuses, onAddMyStatus, onClearMyStatuses, peerStatuses }: StatusTabProps) {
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
