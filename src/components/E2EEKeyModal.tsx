import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ShieldCheck,
  Lock,
  X,
  Key,
  QrCode,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  Info,
  Shield,
  Smartphone,
} from "lucide-react";
import { Contact } from "../types";
import {
  getChatSafetyDetails,
  regenerateChatKey,
  E2EESafetyDetails,
} from "../utils/crypto";

interface E2EEKeyModalProps {
  contact: Contact;
  onClose: () => void;
}

export default function E2EEKeyModal({ contact, onClose }: E2EEKeyModalProps) {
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
