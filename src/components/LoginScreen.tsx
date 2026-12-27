import React, { useState } from "react";
import { motion } from "motion/react";
import { Phone, Check, ArrowLeft, Shield, Lock, Sparkles, Camera, Key, UserCheck, QrCode, Upload, Image as ImageIcon } from "lucide-react";
import jsQR from "jsqr";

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

export default function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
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

  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsLoading(true);
    setError("");
    setRecoverySuccessMsg("");

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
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

            if (codeToTry || phoneToTry) {
              const res = await fetch("/api/account/recover", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ recoveryCode: codeToTry, phone: phoneToTry }),
              });
              const data = await res.json();
              if (res.ok && data.success && data.user) {
                setName(data.user.name);
                if (data.user.avatar) setSelectedAvatar(data.user.avatar);
                if (data.user.phone) {
                  const rawPhone = data.user.phone.replace(countryCode, "").trim();
                  setPhoneNumber(rawPhone);
                }
                if (data.user.recoveryCode) {
                  setUserRecoveryCode(data.user.recoveryCode);
                }
                setRecoverySuccessMsg(`🎉 تم قراءة صورة كود QR الخاصة بحسابك بنجاح! أهلاً بعودتك "${data.user.name}"`);
                setExistingAccountMsg(`تم استعادة الحساب المربوط بصورة الـ QR`);
                setStep("profile");
                setIsLoading(false);
                return;
              }
            }
            setError("تم قراءة الـ QR بنجاح من الصورة ولكن لم يتم العثور على حساب مسجل بهذا الرمز.");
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
    setError("");
    setRecoverySuccessMsg("");
    setIsLoading(true);

    try {
      const res = await fetch("/api/account/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recoveryCode: code }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.user) {
        setName(data.user.name);
        if (data.user.avatar) setSelectedAvatar(data.user.avatar);
        if (data.user.phone) {
          const rawPhone = data.user.phone.replace(countryCode, "").trim();
          setPhoneNumber(rawPhone);
        }
        if (data.user.recoveryCode) {
          setUserRecoveryCode(data.user.recoveryCode);
        }
        setRecoverySuccessMsg(`🎉 تم العثور على حسابك بنجاح باستعمال كود الرقم! أهلاً بعودتك "${data.user.name}"`);
        setExistingAccountMsg(`تم استعادة الحساب المربوط بالكود: ${code}`);
        setStep("profile");
      } else {
        setError(data.error || "رمز الاستعادة الرقمي غير صحيح أو لا يوجد حساب مرتبط به.");
      }
    } catch (err) {
      setError("تعذر الاتصال بالخادم لمراجعة كود الاستعادة.");
    } finally {
      setIsLoading(false);
    }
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
      const res = await fetch(`/api/account?phone=${encodeURIComponent(fullPhone)}`);
      if (res.ok) {
        const data = await res.json();
        if (data.exists && data.user) {
          setName(data.user.name);
          if (data.user.avatar) setSelectedAvatar(data.user.avatar);
          setExistingAccountMsg(`تم العثور على حسابك المسجل باسم: "${data.user.name}"`);
        }
      }
    } catch (err) {
      console.warn("Error checking account:", err);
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

  const handleFinishProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("الرجاء إدخال اسمك");
      return;
    }
    
    setError("");
    setIsLoading(true);
    const fullPhone = `${countryCode} ${phoneNumber}`.trim();
    
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: fullPhone,
          name: name.trim(),
          avatar: selectedAvatar,
          recoveryCode: userRecoveryCode,
        }),
      });
      
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || data.error || "خطأ أثناء التسجيل");
        setIsLoading(false);
        return;
      }
      
      // Pass the server's recovery code back if it exists
      onLoginSuccess(name, fullPhone, selectedAvatar, data.user?.recoveryCode || userRecoveryCode);
    } catch (err) {
      setError("تعذر الاتصال بالخادم لمراجعة الحساب. يرجى المحاولة مرة أخرى.");
      setIsLoading(false);
    }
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
                onClick={() => setStep("phone")}
                className="w-full py-3 bg-[#075e54] text-white hover:bg-[#0b665c] font-bold rounded-full transition-all duration-300 shadow-md transform active:scale-95 focus:outline-none"
                id="agree-btn"
              >
                الموافقة والمتابعة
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
                <span>الدخول السريع التجريبي المباشر (1-Click)</span>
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
