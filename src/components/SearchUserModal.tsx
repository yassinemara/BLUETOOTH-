import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { MessageSquare, Search, UserPlus, X } from "lucide-react";
import LazyAvatar from "./LazyAvatar";

export interface SearchableUserItem {
  phone: string;
  name: string;
  avatar?: string;
  isOnline?: boolean;
}

interface SearchUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  searchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  users: SearchableUserItem[];
  currentUserPhone?: string;
  existingContactIds: string[];
  matchPhoneNumberOrName: (name: string, phone: string, query: string) => boolean;
  onSelectContact: (phone: string, name?: string, avatar?: string) => void;
}

export const SearchUserModal: React.FC<SearchUserModalProps> = ({
  isOpen,
  onClose,
  searchQuery,
  onChangeSearchQuery,
  users,
  currentUserPhone,
  existingContactIds,
  matchPhoneNumberOrName,
  onSelectContact,
}) => {
  const cleanQuery = searchQuery.trim();
  const filtered = users.filter((u) => {
    if (u.phone === currentUserPhone) return false;
    if (!cleanQuery) return true;
    return matchPhoneNumberOrName(u.name, u.phone, cleanQuery);
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 z-50 font-sans"
          dir="rtl"
        >
          <motion.div
            initial={{ scale: 0.95, y: 15 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 15 }}
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[80vh]"
          >
            {/* Header */}
            <div className="bg-[#075e54] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold">بحث وإضافة جهة اتصال جديدة</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 hover:bg-[#054c44]/50 rounded-full transition-colors text-white/90 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search Input */}
            <div className="p-4 border-b border-gray-100 bg-gray-50">
              <div className="relative">
                <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="أدخل رقم الهاتف أو اسم المستخدم للبحث..."
                  value={searchQuery}
                  onChange={(e) => onChangeSearchQuery(e.target.value)}
                  className="w-full pr-10 pl-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#075e54] focus:ring-1 focus:ring-[#075e54] transition-all text-right font-medium"
                  autoFocus
                />
              </div>
            </div>

            {/* Users List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1 min-h-[200px]">
              <div className="space-y-2">
                {cleanQuery.length > 0 && (
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200/80 text-center space-y-2 mb-2">
                    <p className="text-xs font-bold text-emerald-900">
                      بدء محادثة سريعة مع الرقم الذي كتبته
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectContact(cleanQuery)}
                      className="w-full bg-[#128c7e] hover:bg-[#075e54] text-white font-bold text-xs py-2 px-3 rounded-lg transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>فتح محادثة مع "{cleanQuery}"</span>
                    </button>
                  </div>
                )}

                {filtered.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center text-gray-400">
                    <UserPlus className="w-10 h-10 text-gray-300 mb-2" />
                    <p className="text-xs font-bold">
                      لم يتم العثور على مستخدمين مسجلين بهذا الاسم
                    </p>
                    <p className="text-[10px] text-gray-400 mt-1">
                      يمكنك دائماً استخدام زر المحادثة المباشرة بالأعلى لمراسلة أي رقم مباشرة.
                    </p>
                  </div>
                ) : (
                  filtered.map((u) => {
                    const alreadyInChat = existingContactIds.includes(u.phone);
                    return (
                      <div
                        key={u.phone}
                        onClick={() => onSelectContact(u.phone, u.name, u.avatar)}
                        className="flex items-center justify-between p-3 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors border border-transparent hover:border-gray-100"
                      >
                        <div className="flex items-center gap-3">
                          <LazyAvatar
                            src={u.avatar || ""}
                            alt={u.name}
                            fallbackName={u.name}
                            sizeClassName="w-10 h-10"
                            className="border border-gray-100"
                          />
                          <div className="space-y-0.5 text-right">
                            <h4 className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {u.isOnline && (
                                <span className="w-2 h-2 bg-[#25d366] rounded-full" />
                              )}
                            </h4>
                            <p className="text-[10px] text-gray-400 font-mono font-medium">
                              {u.phone}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          className="text-xs text-[#128c7e] font-extrabold bg-[#e6f4f1] px-3 py-1.5 rounded-lg hover:bg-[#128c7e] hover:text-white transition-all cursor-pointer"
                        >
                          {alreadyInChat ? "عرض الدردشة" : "دردشة"}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SearchUserModal;
