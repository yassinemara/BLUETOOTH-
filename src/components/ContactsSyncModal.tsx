import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  ArrowLeft, 
  Search, 
  RefreshCw, 
  Users, 
  UserPlus, 
  Smartphone, 
  Sparkles, 
  CheckCircle2, 
  Share2, 
  ShieldCheck, 
  X,
  MessageSquare
} from 'lucide-react';
import { SyncedContact } from '../types';
import LazyAvatar from './LazyAvatar';

interface ContactsSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  permissionGranted: boolean;
  onRequestPermission: () => void;
  syncedContacts: SyncedContact[];
  isSyncing: boolean;
  onResync: () => void;
  onSelectContact: (phone: string, name?: string, avatar?: string) => void;
  onNewGroup?: () => void;
  onInviteFriend: (name: string, phone: string) => void;
}

export const ContactsSyncModal: React.FC<ContactsSyncModalProps> = ({
  isOpen,
  onClose,
  permissionGranted,
  onRequestPermission,
  syncedContacts,
  isSyncing,
  onResync,
  onSelectContact,
  onNewGroup,
  onInviteFriend,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "app_users" | "invite">("all");

  const filteredContacts = useMemo(() => {
    let list = syncedContacts;

    if (activeFilter === "app_users") {
      list = list.filter((c) => c.isAppUser || c.isGemini);
    } else if (activeFilter === "invite") {
      list = list.filter((c) => !c.isAppUser && !c.isGemini);
    }

    if (!searchQuery.trim()) return list;

    const q = searchQuery.trim().toLowerCase();
    const normalize = (s: string) =>
      s.toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    const normQ = normalize(q);

    return list.filter((c) => {
      const matchName = normalize(c.name).includes(normQ);
      const matchPhone = c.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '')) || c.phone.includes(q);
      return matchName || matchPhone;
    });
  }, [syncedContacts, searchQuery, activeFilter]);

  const appUsers = useMemo(() => {
    return filteredContacts.filter((c) => c.isAppUser || c.isGemini);
  }, [filteredContacts]);

  const inviteContacts = useMemo(() => {
    return filteredContacts.filter((c) => !c.isAppUser && !c.isGemini);
  }, [filteredContacts]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs font-sans">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[92vh] border border-gray-100"
          dir="rtl"
        >
          {/* If Permission is Not Granted Yet: Show WhatsApp Permission Request Dialog */}
          {!permissionGranted ? (
            <div className="p-6 text-center flex flex-col items-center space-y-4">
              <div className="w-16 h-16 bg-emerald-100 text-[#128c7e] rounded-full flex items-center justify-center shadow-inner mt-2">
                <Users className="w-8 h-8 stroke-[2.2]" />
              </div>

              <div className="space-y-2">
                <h3 className="text-base font-bold text-gray-900">
                  السماح لتطبيق WhatsApp بالوصول إلى جهات اتصالك؟
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed px-2">
                  يتيح هذا لتطبيق WhatsApp مزامنة جهات اتصالك بسرعة لمساعدتك في التواصل مع الأصدقاء الذين يستخدمون التطبيق، وعرضهم في قائمتك.
                </p>
              </div>

              {/* Benefits list */}
              <div className="w-full bg-slate-50 border border-slate-100 rounded-xl p-3.5 space-y-2.5 text-right text-xs text-slate-700">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-medium">التعرف الفوري على الأصدقاء المسجلين في واتساب</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-purple-600 shrink-0" />
                  <span className="font-medium">دردشة وتجربة فورية مع المساعد الذكي Gemini AI</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-medium">حماية الخصوصية وتشفير البيانات محلياً</span>
                </div>
              </div>

              {/* Action buttons */}
              <div className="w-full pt-2 flex flex-col gap-2">
                <button
                  onClick={onRequestPermission}
                  disabled={isSyncing}
                  className="w-full bg-[#128c7e] hover:bg-[#075e54] text-white py-3 rounded-xl font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                >
                  {isSyncing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري المزامنة مع جهات الاتصال...</span>
                    </>
                  ) : (
                    <>
                      <Smartphone className="w-4 h-4" />
                      <span>سماح ومزامنة جهات الاتصال 📱</span>
                    </>
                  )}
                </button>
                <button
                  onClick={onClose}
                  className="w-full py-2.5 text-xs text-gray-500 hover:text-gray-800 font-semibold transition-colors cursor-pointer"
                >
                  ليس الآن
                </button>
              </div>
            </div>
          ) : (
            /* Permission is Granted: Show WhatsApp Select Contact / Synced List */
            <>
              {/* WhatsApp Styled Header */}
              <div className="bg-[#075e54] text-white p-3.5 flex items-center justify-between shadow-sm shrink-0">
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={onClose}
                    className="p-1 hover:bg-white/10 rounded-full transition-colors"
                    title="رجوع"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <h3 className="text-sm font-bold">تحديد جهة اتصال</h3>
                    <p className="text-[10px] text-emerald-100 font-medium">
                      {syncedContacts.length} جهة اتصال ({syncedContacts.filter(c => c.isAppUser || c.isGemini).length} تستخدم التطبيق)
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={onResync}
                    disabled={isSyncing}
                    className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-white"
                    title="إعادة مزامنة جهات الاتصال"
                  >
                    <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-emerald-300' : ''}`} />
                  </button>
                  <button
                    onClick={onClose}
                    className="p-1.5 hover:bg-white/10 rounded-full transition-colors text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Search Bar */}
              <div className="p-3 bg-slate-50 border-b border-gray-100 shrink-0">
                <div className="relative flex items-center bg-white rounded-xl px-3 py-2 border border-gray-200/80 shadow-xs focus-within:border-[#128c7e] transition-all">
                  <Search className="w-4 h-4 text-gray-400 shrink-0 ml-2" />
                  <input
                    type="text"
                    placeholder="ابحث بالاسم أو رقم الهاتف..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="flex-1 bg-transparent border-none outline-none text-xs text-gray-800 text-right font-medium"
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="text-[10px] font-bold text-gray-400 hover:text-gray-600 px-1"
                    >
                      مسح
                    </button>
                  )}
                </div>

                {/* Filter Chips */}
                <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-1 text-[11px] font-bold">
                  <button
                    onClick={() => setActiveFilter("all")}
                    className={`px-3 py-1 rounded-full transition-colors shrink-0 ${
                      activeFilter === "all" ? "bg-[#128c7e] text-white" : "bg-white text-gray-600 border border-gray-200"
                    }`}
                  >
                    الكل ({syncedContacts.length})
                  </button>
                  <button
                    onClick={() => setActiveFilter("app_users")}
                    className={`px-3 py-1 rounded-full transition-colors shrink-0 flex items-center gap-1 ${
                      activeFilter === "app_users" ? "bg-[#128c7e] text-white" : "bg-white text-gray-600 border border-gray-200"
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                    مسجل في واتساب ({syncedContacts.filter(c => c.isAppUser || c.isGemini).length})
                  </button>
                  <button
                    onClick={() => setActiveFilter("invite")}
                    className={`px-3 py-1 rounded-full transition-colors shrink-0 ${
                      activeFilter === "invite" ? "bg-[#128c7e] text-white" : "bg-white text-gray-600 border border-gray-200"
                    }`}
                  >
                    دعوة ({syncedContacts.filter(c => !c.isAppUser && !c.isGemini).length})
                  </button>
                </div>
              </div>

              {/* Quick Actions (New Group, etc.) */}
              {onNewGroup && (
                <div className="px-3 pt-2 pb-1 border-b border-gray-100 flex items-center gap-2">
                  <button
                    onClick={() => {
                      onClose();
                      onNewGroup();
                    }}
                    className="flex-1 py-2 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-2"
                  >
                    <UserPlus className="w-4 h-4 text-emerald-600" />
                    <span>إنشاء مجموعة جديدة</span>
                  </button>
                </div>
              )}

              {/* Contacts List */}
              <div className="flex-1 overflow-y-auto p-3 space-y-4 min-h-[300px] custom-scrollbar">
                {/* SECTION 1: Contacts on WhatsApp (Registered Users + Gemini AI) */}
                {appUsers.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                        جهات اتصال مسجلة في واتساب ({appUsers.length})
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {appUsers.map((c) => {
                        const isGemini = c.isGemini || c.id === "gemini_ai";
                        return (
                          <div
                            key={c.id}
                            onClick={() => {
                              onSelectContact(c.phone, c.name, c.avatar);
                              onClose();
                            }}
                            className={`flex items-center justify-between p-2.5 rounded-xl border transition-all cursor-pointer shadow-2xs group ${
                              isGemini
                                ? "bg-gradient-to-r from-purple-50 via-indigo-50/60 to-purple-50 border-purple-200 hover:border-purple-400"
                                : "bg-white border-gray-100 hover:border-emerald-200 hover:bg-slate-50"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className="relative">
                                <LazyAvatar
                                  src={c.avatar || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80"}
                                  alt={c.name}
                                  fallbackName={c.name}
                                  sizeClassName="w-10 h-10"
                                  className={isGemini ? "border-2 border-purple-400" : "border border-gray-200"}
                                />
                                {c.isOnline && (
                                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#25d366] border-2 border-white rounded-full" />
                                )}
                              </div>
                              <div className="text-right space-y-0.5">
                                <div className="flex items-center gap-1.5">
                                  <h4 className={`text-xs font-bold ${isGemini ? 'text-purple-950 font-sans' : 'text-gray-900'}`}>
                                    {c.name}
                                  </h4>
                                  {isGemini ? (
                                    <span className="bg-purple-600 text-white text-[9px] px-1.5 py-0.2 rounded-full font-bold flex items-center gap-0.5">
                                      <Sparkles className="w-2.5 h-2.5" /> AI
                                    </span>
                                  ) : (
                                    <span className="bg-emerald-100 text-emerald-800 text-[8.5px] px-1.5 py-0.2 rounded-full font-semibold">
                                      يستخدم واتساب
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-gray-500 font-mono" dir="ltr">
                                  {c.phone === "gemini_ai" ? "Gemini AI Assistant" : c.phone}
                                </p>
                              </div>
                            </div>

                            <button
                              className={`text-[11px] font-bold px-3 py-1.5 rounded-lg transition-all shadow-xs flex items-center gap-1 ${
                                isGemini
                                  ? "bg-purple-600 hover:bg-purple-700 text-white"
                                  : "bg-[#128c7e] group-hover:bg-[#075e54] text-white"
                              }`}
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>محادثة</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* SECTION 2: Invite to WhatsApp */}
                {inviteContacts.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-gray-100">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                        دعوة أصدقاء إلى واتساب ({inviteContacts.length})
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {inviteContacts.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-gray-100 hover:bg-slate-50 transition-all shadow-2xs"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center font-bold text-xs border border-gray-200">
                              {c.name ? c.name.slice(0, 1) : "?"}
                            </div>
                            <div className="text-right space-y-0.5">
                              <h4 className="text-xs font-bold text-gray-800">{c.name}</h4>
                              <p className="text-[10px] text-gray-400 font-mono" dir="ltr">
                                {c.phone}
                              </p>
                            </div>
                          </div>

                          <button
                            onClick={() => onInviteFriend(c.name, c.phone)}
                            className="bg-slate-100 hover:bg-emerald-100 text-slate-700 hover:text-emerald-800 text-[11px] font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 border border-slate-200"
                          >
                            <Share2 className="w-3 h-3" />
                            <span>دعوة</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Empty Search Result */}
                {filteredContacts.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-12 text-center text-gray-400 space-y-2">
                    <Users className="w-10 h-10 text-gray-300" />
                    <p className="text-xs font-bold text-gray-600">لم يتم العثور على جهات اتصال مطابقة</p>
                    <p className="text-[10px] text-gray-400">تأكد من كتابة الاسم أو الرقم بشكل صحيح أو اضغط إعادة المزامنة.</p>
                    <button
                      onClick={onResync}
                      className="mt-2 px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-lg text-xs font-bold hover:bg-emerald-200 transition-colors flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>إعادة المزامنة الآن</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default ContactsSyncModal;
