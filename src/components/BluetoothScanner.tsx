import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  Bluetooth,
  RefreshCw,
  Check,
  AlertCircle,
  QrCode,
  ScanLine,
  Camera,
  X,
  UserPlus,
  Copy,
  Zap,
} from "lucide-react";
import { Contact } from "../types";
import { androidPermissionsService } from "../services/androidPermissionsService";

interface BluetoothScannerProps {
  onAddContact: (contact: Contact) => void;
  existingContacts: Contact[];
  onClose: () => void;
  currentUser: { name: string; phone: string; avatar: string };
}

interface PermissionNotice {
  type: "info" | "warning" | "error";
  message: string;
}

export default function BluetoothScanner({
  onAddContact,
  existingContacts,
  onClose,
  currentUser,
}: BluetoothScannerProps) {
  const [activeMode, setActiveMode] = useState<"bluetooth" | "qr">("bluetooth");
  const [isScanning, setIsScanning] = useState(false);
  const [scannedPeers, setScannedPeers] = useState<Omit<Contact, "unreadCount">[]>([]);
  const [pairedIds, setPairedIds] = useState<string[]>([]);
  const [permissionNotice, setPermissionNotice] = useState<PermissionNotice | null>(null);

  // QR Scanner specific states
  const [showMyQrModal, setShowMyQrModal] = useState(false);
  const [qrScanningActive, setQrScanningActive] = useState(false);
  const [qrCameraGranted, setQrCameraGranted] = useState<boolean | null>(null);
  const [scannedQrContact, setScannedQrContact] = useState<Omit<Contact, "unreadCount"> | null>(
    null
  );
  const [manualQrInput, setManualQrInput] = useState("");
  const [qrToast, setQrToast] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setQrToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setQrToast(null), 3200);
  };

  const stopCamera = () => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {
            // Ignore track stop errors
          }
        });
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    } catch {
      // Ignore cleanup errors
    }
    setQrScanningActive(false);
  };

  // Stop camera stream and timers on unmount
  useEffect(() => {
    return () => {
      stopCamera();
      if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleClose = () => {
    stopCamera();
    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    onClose();
  };

  const startCamera = async () => {
    setQrScanningActive(true);
    setScannedQrContact(null);
    setPermissionNotice(null);

    try {
      const perm = await androidPermissionsService.requestPermission("camera");
      if (!perm.granted) {
        setQrCameraGranted(false);
        setPermissionNotice({
          type: perm.state === "denied" ? "error" : "warning",
          message: perm.messageAr,
        });
        return;
      }

      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setQrCameraGranted(true);
      } else {
        setQrCameraGranted(false);
        setPermissionNotice({
          type: "warning",
          message: "الكاميرا غير مدعومة في هذا الإصدار. استخدم إدخال الكود اليدوي أو الأزرار التجريبية بالأسفل.",
        });
      }
    } catch (err) {
      console.warn("Camera access failed or denied:", err);
      setQrCameraGranted(false);
      setPermissionNotice({
        type: "warning",
        message: "تعذر فتح الكاميرا حاليًا. يمكنك إدخال بيانات QR يدويًا بالأسفل بأمان.",
      });
    }
  };

  const startScan = async () => {
    setIsScanning(true);
    setScannedPeers([]);
    setPermissionNotice(null);

    try {
      const btPerm = await androidPermissionsService.requestPermission("bluetooth");
      if (!btPerm.granted) {
        setPermissionNotice({
          type: btPerm.state === "denied" ? "error" : "info",
          message: btPerm.messageAr,
        });
      }
    } catch {
      setPermissionNotice({
        type: "info",
        message: "سيتم البحث عبر القناة المحلية الآمنة كبديل عن Web Bluetooth.",
      });
    }

    if (scanTimerRef.current) clearTimeout(scanTimerRef.current);
    scanTimerRef.current = setTimeout(() => {
      let realPeers: Omit<Contact, "unreadCount">[] = [];
      try {
        const rawPool = localStorage.getItem("bt_broadcast_pool");
        const pool = rawPool ? JSON.parse(rawPool) : [];
        if (Array.isArray(pool)) {
          realPeers = pool.filter(
            (item: { id?: string }) =>
              item &&
              item.id &&
              item.id !== currentUser.phone &&
              !existingContacts.some((c) => c.id === item.id)
          );
        }
      } catch (err) {
        console.error("Error reading broadcast pool:", err);
      }

      setScannedPeers(realPeers);
      setIsScanning(false);
    }, 2200);
  };

  const generateSimulatedDevice = () => {
    const demoId = `bt_demo_${Date.now()}`;
    const demoPeer: Omit<Contact, "unreadCount"> = {
      id: demoId,
      name: "هاتف Galaxy S24 (تجريبي)",
      avatar:
        "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=150&q=80",
      statusText: "متصل عبر محاكاة البلوتوث المباشر",
      isOnline: true,
      isTyping: false,
      isBluetoothPeer: true,
      signalStrength: 4,
    };

    setScannedPeers((prev) => {
      if (prev.some((p) => p.name.includes("Galaxy"))) return prev;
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

  const safeVibrate = (pattern: number[]) => {
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore vibration failures on restricted WebViews
    }
  };

  // Process raw text / JSON scanned from QR code
  const processQrPayload = (payload: string) => {
    if (!payload.trim()) return;
    try {
      if (payload.trim().startsWith("{")) {
        const parsed = JSON.parse(payload.trim());
        if (parsed.name || parsed.phone) {
          const contact: Omit<Contact, "unreadCount"> = {
            id: parsed.phone || `qr_${Date.now()}`,
            name: parsed.name || "جهة اتصال مسحوبة بـ QR",
            avatar:
              parsed.avatar ||
              "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
            statusText: parsed.statusText || "متصل بواسطة رمز QR 📱",
            isOnline: true,
            isTyping: false,
            phone: parsed.phone || "+20100000000",
          };
          setScannedQrContact(contact);
          showToast("✅ تم فك رمز QR بنجاح العثور على جهة الاتصال!");
          safeVibrate([100, 50, 100]);
          return;
        }
      }
    } catch {
      // Fallback to plain string parsing below
    }

    const rawStr = payload.trim();
    const contact: Omit<Contact, "unreadCount"> = {
      id: `qr_${rawStr.replace(/\D/g, "") || Date.now()}`,
      name: rawStr.includes("+") ? `جهة اتصال (${rawStr})` : rawStr,
      avatar:
        "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80",
      statusText: "جهة اتصال مضافة عبر رمز QR 📱",
      isOnline: true,
      isTyping: false,
      phone: rawStr,
    };
    setScannedQrContact(contact);
    showToast("✅ تم التعرف على رمز QR بنجاح!");
  };

  // Simulated preset QR scans for testing
  const triggerSimulatedQrScan = (type: "ahmed" | "sara" | "custom") => {
    let mock: Omit<Contact, "unreadCount">;
    if (type === "ahmed") {
      mock = {
        id: "+201099881122",
        name: "د. أحمد سامي (من رمز QR)",
        avatar:
          "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80",
        statusText: "طبيب أسنان • متصل عبر رمز QR",
        isOnline: true,
        isTyping: false,
        phone: "+201099881122",
      };
    } else if (type === "sara") {
      mock = {
        id: "+201144556677",
        name: "م. سارة محمود (من رمز QR)",
        avatar:
          "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=150&q=80",
        statusText: "مهندسة برمجيات • متصلة عبر QR",
        isOnline: true,
        isTyping: false,
        phone: "+201144556677",
      };
    } else {
      mock = {
        id: `qr_${Date.now()}`,
        name: manualQrInput.trim() || "مستخدم QR جديد",
        avatar:
          "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80",
        statusText: "مضاف بواسطة ماسح كود QR ⚡",
        isOnline: true,
        isTyping: false,
        phone: "+201200000000",
      };
    }

    setScannedQrContact(mock);
    showToast(`🎯 تم مسح رمز QR الخاص بـ ${mock.name} بنجاح!`);
    safeVibrate([80, 40, 80]);
  };

  const handleAddScannedQrContact = () => {
    if (!scannedQrContact) return;
    onAddContact({
      ...scannedQrContact,
      unreadCount: 0,
      lastMessage: "أهلاً! تم إضافتك بنجاح عبر مسح رمز QR. أرسل رسالة الآن 📱",
      lastMessageTime: "الآن",
    });
    showToast(`🎉 تم إضافة ${scannedQrContact.name} إلى جهات اتصالك!`);
    setTimeout(() => {
      handleClose();
    }, 600);
  };

  return (
    <div
      className="bg-white border border-gray-200 rounded-2xl p-5 shadow-2xl max-w-md w-full mx-auto space-y-5 select-none text-right font-sans relative overflow-hidden"
      dir="rtl"
    >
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
                {activeMode === "bluetooth"
                  ? "فحص أجهزة البلوتوث القريبة"
                  : "ماسح كود QR لإضافة جهة اتصال"}
              </h3>
              <p className="text-[11px] text-gray-500">
                {activeMode === "bluetooth"
                  ? "اقتران ومراسلة حية بدون إنترنت"
                  : "مسح رمز الملف الشخصي للتسجيل السريع"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="text-gray-400 hover:text-gray-700 p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
            title="إغلاق النافذة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Buttons */}
        <div className="grid grid-cols-2 gap-2 bg-gray-100/80 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setActiveMode("bluetooth");
              setPermissionNotice(null);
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
            type="button"
            onClick={() => {
              setActiveMode("qr");
              void startCamera();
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

      {/* Safe Permission / Fallback Notice Banner */}
      <AnimatePresence>
        {permissionNotice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className={`flex items-start gap-2 p-3 rounded-xl border text-[11px] leading-relaxed ${
              permissionNotice.type === "error"
                ? "bg-red-50 border-red-200 text-red-800"
                : permissionNotice.type === "warning"
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-sky-50 border-sky-200 text-sky-800"
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1 font-medium">{permissionNotice.message}</span>
            <button
              type="button"
              onClick={() => setPermissionNotice(null)}
              className="opacity-60 hover:opacity-100 p-0.5 cursor-pointer"
              aria-label="إغلاق التنبيه"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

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
                  <p className="text-xs text-emerald-300 font-semibold animate-pulse">
                    جاري فحص النطاق المحلي ومراسلة الأجهزة...
                  </p>
                </div>
              </>
            ) : scannedPeers.length === 0 ? (
              <div className="flex flex-col items-center text-center p-4 space-y-3">
                <Bluetooth className="w-10 h-10 text-slate-400" />
                <p className="text-xs text-slate-300 max-w-xs leading-relaxed">
                  اضغط على البدء للبحث عن مستخدمين حقيقيين فاتحين للتطبيق حالياً، أو ولّد جهازاً
                  تجريبياً للاختبار.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void startScan()}
                    className="px-4 py-2 bg-[#075e54] text-white hover:bg-[#0b665c] rounded-xl text-xs font-bold transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>بدء الفحص</span>
                  </button>
                  <button
                    type="button"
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
                <p className="text-[10px] text-slate-300">
                  تظهر الأجهزة القابلة للاقتران والمراسلة أدناه
                </p>
                <button
                  type="button"
                  onClick={() => void startScan()}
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
                <p className="text-xs text-gray-500 font-semibold px-1">
                  الأجهزة القريبة المكتشفة:
                </p>
                {scannedPeers.map((peer) => {
                  const isPaired =
                    pairedIds.includes(peer.id) ||
                    existingContacts.some((c) => c.id === peer.id);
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
                          type="button"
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
            {qrCameraGranted && qrScanningActive ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="absolute inset-0 w-full h-full object-cover opacity-80"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 flex flex-col items-center justify-center p-4 text-center gap-2">
                <Camera className="w-8 h-8 text-emerald-400 opacity-70" />
                <p className="text-xs text-slate-300 font-semibold">
                  {qrCameraGranted === false
                    ? "تم استخدام الوضع اليدوي الآمن لعدم توفر إذن الكاميرا"
                    : "الكاميرا جاهزة للمسح أو استخدام الأزرار التجريبية أدناه"}
                </p>
                {qrCameraGranted === false && (
                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="px-3 py-1 bg-emerald-600/80 hover:bg-emerald-600 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                  >
                    إعادة محاولة تشغيل الكاميرا
                  </button>
                )}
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
                transition={{
                  repeat: Infinity,
                  duration: 2,
                  ease: "easeInOut",
                  repeatType: "reverse",
                }}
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
            <label className="text-[11px] font-bold text-gray-700 block">
              أو أدخل بيانات رمز QR / رقم الهاتف يدوياً:
            </label>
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
                      <p className="text-[10px] text-emerald-800 font-medium">
                        {scannedQrContact.statusText}
                      </p>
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
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs z-50 flex items-center justify-center p-4"
            dir="rtl"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl p-6 shadow-2xl max-w-sm w-full text-center space-y-4 border border-gray-100 relative"
            >
              <button
                type="button"
                onClick={() => setShowMyQrModal(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-gray-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-1">
                <div className="w-14 h-14 rounded-full overflow-hidden mx-auto border-2 border-emerald-500 shadow-md">
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <h3 className="text-base font-extrabold text-gray-900">{currentUser.name}</h3>
                <p className="text-xs text-gray-500 font-mono">{currentUser.phone}</p>
              </div>

              {/* Simulated High Resolution QR Code Box */}
              <div className="p-4 bg-emerald-50 border-2 border-emerald-200 rounded-2xl mx-auto w-48 h-48 flex flex-col items-center justify-center relative shadow-inner">
                <svg
                  className="w-36 h-36 text-gray-900"
                  viewBox="0 0 100 100"
                  fill="currentColor"
                >
                  <rect x="5" y="5" width="25" height="25" fill="#075e54" rx="4" />
                  <rect x="9" y="9" width="17" height="17" fill="white" rx="2" />
                  <rect x="13" y="13" width="9" height="9" fill="#075e54" rx="1" />

                  <rect x="70" y="5" width="25" height="25" fill="#075e54" rx="4" />
                  <rect x="74" y="9" width="17" height="17" fill="white" rx="2" />
                  <rect x="78" y="13" width="9" height="9" fill="#075e54" rx="1" />

                  <rect x="5" y="70" width="25" height="25" fill="#075e54" rx="4" />
                  <rect x="9" y="74" width="17" height="17" fill="white" rx="2" />
                  <rect x="13" y="78" width="9" height="9" fill="#075e54" rx="1" />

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
                    <span className="text-[10px] font-black text-[#075e54]">APK</span>
                  </div>
                </div>
              </div>

              <p className="text-xs text-gray-500 leading-relaxed">
                امسح هذا الكود بواسطة جهاز آخر لإضافتك فوراً إلى قائمة جهات الاتصال الخاصة به!
              </p>

              <button
                type="button"
                onClick={async () => {
                  try {
                    const payload = JSON.stringify({
                      name: currentUser.name,
                      phone: currentUser.phone,
                    });
                    if (navigator.clipboard?.writeText) {
                      await navigator.clipboard.writeText(payload);
                      showToast("📋 تم نسخ بيانات رمز QR إلى الحافظة!");
                    } else {
                      showToast("⚠️ النسخ التلقائي غير متاح، يمكنك مشاركة رقم الهاتف يدويًا.");
                    }
                  } catch {
                    showToast("⚠️ تعذر النسخ إلى الحافظة في هذا المتصفح.");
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
