import React, { useEffect, useState } from "react";
import { nativeBiometricService, BiometricAvailability } from "../services/nativeBiometricService";
import { Fingerprint, ShieldCheck, CheckCircle2, Lock, AlertCircle, Sparkles } from "lucide-react";

export interface NativeBiometricLockScreenProps {
  isFirstTime?: boolean;
  userName?: string;
  userAvatar?: string;
  onUnlock: () => void;
  onRegisterComplete?: () => void;
  onFallbackToPin?: () => void;
}

export const NativeBiometricLockScreen: React.FC<NativeBiometricLockScreenProps> = ({
  isFirstTime = false,
  userName = "المستخدم",
  userAvatar,
  onUnlock,
  onRegisterComplete,
  onFallbackToPin,
}) => {
  const [sensorInfo, setSensorInfo] = useState<BiometricAvailability>({ available: false });
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>("");

  useEffect(() => {
    // Check hardware biometrics availability on mount
    nativeBiometricService.isSensorAvailable().then((info) => {
      setSensorInfo(info);
      // Auto-trigger biometric prompt on startup if not first time
      if (!isFirstTime && info.available) {
        handleAuthenticate();
      }
    });
  }, []);

  const handleAuthenticate = async () => {
    if (isAuthenticating || authSuccess) return;

    setIsAuthenticating(true);
    setErrorMessage("");

    try {
      const promptText = isFirstTime
        ? "تسجيل بصمة الإصبع لتأمين المحادثات"
        : "تأكيد بصمة الإصبع للدخول للتطبيق";

      const result = await nativeBiometricService.promptBiometric(promptText, "إلغاء");

      if (result.success) {
        setAuthSuccess(true);
        if (isFirstTime) {
          if (onRegisterComplete) onRegisterComplete();
          else onUnlock();
        } else {
          setTimeout(() => {
            onUnlock();
          }, 600);
        }
      } else {
        setErrorMessage(result.error || "فشل التحقق من البصمة. يرجى المحاولة مرة أخرى.");
      }
    } catch (err: any) {
      setErrorMessage(err?.message || "حدث خطأ أثناء فحص البصمة.");
    } finally {
      setIsAuthenticating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-100 flex items-center justify-center bg-slate-950/95 backdrop-blur-md p-4 text-white font-sans select-none"
      dir="rtl"
    >
      <div className="relative w-full max-w-sm bg-slate-900 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl text-center overflow-hidden">
        {/* Top Badge */}
        <div className="flex justify-center mb-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold shadow-inner">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>
              {sensorInfo.biometryType === "FaceID"
                ? "حماية التعرف على الوجه Face ID"
                : "حماية البصمة البيومترية Biometrics"}
            </span>
          </div>
        </div>

        {/* User Info Avatar */}
        {userAvatar ? (
          <div className="relative inline-block mb-3">
            <img
              src={userAvatar}
              alt={userName}
              className="w-16 h-16 rounded-full object-cover border-2 border-emerald-500 shadow-md mx-auto"
            />
            <div className="absolute -bottom-1 -right-1 p-1 bg-emerald-600 rounded-full text-white">
              <Lock className="w-3.5 h-3.5" />
            </div>
          </div>
        ) : (
          <div className="w-16 h-16 rounded-full bg-emerald-950 border-2 border-emerald-500/50 flex items-center justify-center mx-auto mb-3 text-emerald-400 shadow-lg">
            <Lock className="w-8 h-8" />
          </div>
        )}

        {/* Title */}
        <h2 className="text-xl font-bold text-white mb-1">
          {isFirstTime ? "تفعيل القفل بالبصمة" : `مرحباً ${userName}`}
        </h2>
        <p className="text-xs text-slate-300 mb-6 leading-relaxed">
          {isFirstTime
            ? "اضغط لتسجيل بصمة الإصبع البيومترية لتأمين محادثاتك وسجلاتك."
            : "التطبيق محمي بنظام البصمة المشفرة. اضغط للمسح وتأكيد الهوية."}
        </p>

        {/* Biometric Sensor Trigger Button */}
        <div className="flex flex-col items-center justify-center my-4">
          <button
            type="button"
            onClick={handleAuthenticate}
            disabled={isAuthenticating || authSuccess}
            className={`relative w-28 h-28 rounded-3xl flex items-center justify-center border-2 transition-all duration-300 cursor-pointer active:scale-95 shadow-xl ${
              authSuccess
                ? "bg-emerald-600/30 border-emerald-400 shadow-emerald-500/50"
                : isAuthenticating
                ? "bg-emerald-950/80 border-emerald-500 animate-pulse shadow-emerald-500/40"
                : "bg-slate-800/90 border-emerald-500/40 hover:border-emerald-400 hover:bg-slate-800"
            }`}
          >
            {authSuccess ? (
              <CheckCircle2 className="w-14 h-14 text-emerald-400 drop-shadow-[0_0_8px_#34d399]" />
            ) : (
              <Fingerprint
                className={`w-14 h-14 transition-colors ${
                  isAuthenticating
                    ? "text-emerald-400 animate-pulse drop-shadow-[0_0_12px_#10b981]"
                    : "text-emerald-400"
                }`}
              />
            )}
          </button>

          <span className="mt-3 text-xs text-emerald-400 font-medium">
            {authSuccess
              ? "تمت المصادقة بنجاح! ✓"
              : isAuthenticating
              ? "جاري التحقق من المستشعر..."
              : "المس المستشعر للمصادقة"}
          </span>
        </div>

        {/* Error Notification */}
        {errorMessage && (
          <div className="mt-4 p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-300 text-xs flex items-center justify-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={handleAuthenticate}
            disabled={isAuthenticating || authSuccess}
            className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-500 active:scale-98 disabled:opacity-50 text-white rounded-xl font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <Fingerprint className="w-4 h-4" />
            <span>{isFirstTime ? "تسجيل البصمة الآن" : "استخدام البصمة البيومترية"}</span>
          </button>

          {onFallbackToPin && (
            <button
              type="button"
              onClick={onFallbackToPin}
              className="w-full py-2.5 px-4 bg-slate-800/80 hover:bg-slate-700 text-slate-300 rounded-xl font-semibold text-xs border border-slate-700 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>استخدام رمز PIN البديل 🔢</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default NativeBiometricLockScreen;
