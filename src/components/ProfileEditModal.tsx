import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, Copy, Key, QrCode, User, X } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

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

interface ProfileEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCancel: () => void;
  onSave: () => void;
  currentUser: { name: string; phone: string; avatar: string; recoveryCode?: string } | null;
  editProfileName: string;
  onChangeName: (v: string) => void;
  editProfilePhone: string;
  onChangePhone: (v: string) => void;
  editProfileAvatar: string;
  onChangeAvatar: (v: string) => void;
  onNotify: (msg: string) => void;
}

export const ProfileEditModal: React.FC<ProfileEditModalProps> = ({
  isOpen,
  onClose,
  onCancel,
  onSave,
  currentUser,
  editProfileName,
  onChangeName,
  editProfilePhone,
  onChangePhone,
  editProfileAvatar,
  onChangeAvatar,
  onNotify,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-[100]"
        >
          <motion.div
            initial={{ scale: 0.95, y: 15 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 15 }}
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-gray-100 flex flex-col"
          >
            {/* Header */}
            <div className="bg-[#075e54] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold">حسابي ورمز QR الشخصي</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 hover:bg-[#054c44]/50 rounded-full transition-colors text-white/90 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form Content */}
            <div className="p-6 space-y-5 text-right overflow-y-auto max-h-[70vh]" dir="rtl">
              {/* Name Input */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 block">الاسم المستعار</label>
                <input
                  type="text"
                  placeholder="أدخل اسمك الجديد..."
                  value={editProfileName}
                  onChange={(e) => onChangeName(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#075e54] focus:ring-1 focus:ring-[#075e54] transition-all text-right font-medium"
                />
              </div>

              {/* Phone Info Input */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 block">
                  رقم الهاتف (الافتراضي للاتصال والحساب)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="أدخل رقم هاتفك الجديد..."
                  value={editProfilePhone}
                  onChange={(e) => onChangePhone(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#075e54] focus:ring-1 focus:ring-[#075e54] transition-all text-right font-mono font-bold"
                />
              </div>

              {/* Account Recovery Code Section */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-right space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-[#075e54] font-bold text-xs">
                    <Key className="w-4 h-4 text-[#128c7e]" />
                    <span>كود استعادة الحساب الرقمي الخاص بك</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const code = currentUser?.recoveryCode || "849201";
                      try {
                        await navigator.clipboard.writeText(code);
                        onNotify("تم نسخ كود استعادة الحساب الرقمي إلى الحافظة!");
                      } catch {
                        onNotify(`كود الاستعادة الخاص بك هو: ${code}`);
                      }
                    }}
                    className="bg-[#075e54] hover:bg-[#054c44] text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الكود</span>
                  </button>
                </div>
                <div className="bg-white border border-emerald-300 rounded-xl p-3 text-center shadow-xs">
                  <span className="text-2xl font-mono font-black tracking-widest text-[#075e54]">
                    {currentUser?.recoveryCode || "849201"}
                  </span>
                </div>
                <p className="text-[10.5px] text-emerald-800 font-medium leading-relaxed">
                  هذا الكود فريد وخاص بحسابك فقط! احتفظ به في مكان آمن لاسترجاع حسابك عند التسجيل
                  بـ (هل لديك رمز رقمي؟).
                </p>
              </div>

              {/* Account QR Code Section */}
              <div className="bg-gradient-to-b from-[#075e54]/5 to-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center space-y-3 shadow-xs">
                <div className="flex items-center justify-center gap-2 text-[#075e54] font-bold text-xs">
                  <QrCode className="w-4 h-4 text-[#128c7e]" />
                  <span>رمز QR الفريد الخاص بحسابك</span>
                </div>
                <div className="bg-white p-3.5 rounded-2xl inline-block shadow-md border border-emerald-100 mx-auto">
                  <QRCodeSVG
                    value={JSON.stringify({
                      type: "account_qr",
                      name: currentUser?.name || "",
                      phone: currentUser?.phone || "",
                      recoveryCode: currentUser?.recoveryCode || "849201",
                    })}
                    size={160}
                    level="H"
                    includeMargin={true}
                  />
                </div>
                <p className="text-[11px] text-gray-600 font-semibold px-2">
                  احفظ صورة هذا الرمز! يمكنك إرفاق صورتها عند التسجيل في خيار (هل معك صورة QR؟)
                  لفتح حسابك مباشرة.
                </p>
              </div>

              {/* Avatar Picker & Custom Upload */}
              <div className="space-y-4">
                <label className="text-xs font-bold text-gray-500 block">الصورة الشخصية</label>
                <div className="flex flex-col items-center gap-3">
                  <div className="relative">
                    <img
                      src={editProfileAvatar}
                      alt="Edit Avatar"
                      className="w-20 h-20 rounded-full border-4 border-[#128c7e] object-cover shadow-md"
                    />
                    <label
                      htmlFor="edit-avatar-file-input"
                      className="absolute bottom-0 right-0 bg-[#128c7e] text-white p-1.5 rounded-full cursor-pointer hover:bg-[#075e54] transition-all shadow"
                    >
                      <Camera className="w-3.5 h-3.5" />
                    </label>
                    <input
                      id="edit-avatar-file-input"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            if (typeof reader.result === "string") {
                              onChangeAvatar(reader.result);
                            }
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => document.getElementById("edit-avatar-file-input")?.click()}
                    className="text-[11px] bg-emerald-50 hover:bg-emerald-100 text-[#075e54] border border-[#075e54]/10 py-1 px-2.5 rounded-lg transition-all font-semibold cursor-pointer"
                  >
                    إدراج صورة من الجهاز
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] text-gray-400 font-medium">أو اختر من المعرض:</p>
                  <div className="grid grid-cols-6 gap-2 justify-items-center max-w-sm mx-auto">
                    {PRESET_AVATARS.map((url) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => onChangeAvatar(url)}
                        className={`relative rounded-full w-9 h-9 overflow-hidden border-2 transition-all cursor-pointer ${
                          editProfileAvatar === url
                            ? "border-[#128c7e] scale-110 shadow-md"
                            : "border-transparent opacity-75 hover:opacity-100"
                        }`}
                      >
                        <img
                          src={url}
                          alt="Avatar"
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex gap-3">
              <button
                type="button"
                onClick={onSave}
                className="flex-1 bg-[#128c7e] hover:bg-[#075e54] text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
              >
                حفظ التغييرات
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="flex-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 font-bold text-xs py-2.5 rounded-xl transition-all cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ProfileEditModal;
