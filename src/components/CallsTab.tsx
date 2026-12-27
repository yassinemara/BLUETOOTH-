import { useState } from "react";
import { Phone, Video, Trash2, ArrowUpRight, ArrowDownLeft, PhoneCall, Plus, X, Search } from "lucide-react";
import { CallRecord, Contact } from "../types";
import { matchPhoneNumberOrName } from "../utils/phoneMatcher";
import LazyAvatar from "./LazyAvatar";

interface CallsTabProps {
  callHistory: CallRecord[];
  onClearHistory: () => void;
  onStartCall: (name: string, avatar: string, type: "voice" | "video", contactId?: string) => void;
  contacts: Contact[];
  allServerUsers?: any[];
}

export default function CallsTab({ callHistory, onClearHistory, onStartCall, contacts, allServerUsers = [] }: CallsTabProps) {
  const [showNewCallModal, setShowNewCallModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const cleanQuery = searchQuery.trim();

  const filteredContacts = contacts.filter((c) =>
    matchPhoneNumberOrName(c.name, c.id, cleanQuery)
  );

  const extraServerUsers = allServerUsers.filter((u: any) => {
    if (!cleanQuery) return false;
    const existsInLocal = contacts.some((c) => c.id === u.phone);
    return !existsInLocal && matchPhoneNumberOrName(u.name, u.phone, cleanQuery);
  });

  // Group call records by contact (using phone or name)
  const groupedCallsMap = new Map<string, {
    contactName: string;
    contactAvatar: string;
    contactPhone?: string;
    count: number;
    latestCall: CallRecord;
    missedCount: number;
    outgoingCount: number;
    incomingCount: number;
  }>();

  callHistory.forEach((call) => {
    const key = call.contactPhone || call.contactName;
    if (!groupedCallsMap.has(key)) {
      groupedCallsMap.set(key, {
        contactName: call.contactName,
        contactAvatar: call.contactAvatar,
        contactPhone: call.contactPhone,
        count: 1,
        latestCall: call,
        missedCount: call.direction === "missed" ? 1 : 0,
        outgoingCount: call.direction === "outgoing" ? 1 : 0,
        incomingCount: call.direction === "incoming" ? 1 : 0,
      });
    } else {
      const existing = groupedCallsMap.get(key)!;
      existing.count += 1;
      if (call.direction === "missed") existing.missedCount += 1;
      if (call.direction === "outgoing") existing.outgoingCount += 1;
      if (call.direction === "incoming") existing.incomingCount += 1;
    }
  });

  const groupedCallsList = Array.from(groupedCallsMap.values());

  return (
    <div className="space-y-6 max-w-xl mx-auto p-4 pb-20 text-right" dir="rtl">
      {/* Header action */}
      <div className="flex justify-between items-center px-1">
        <button
          onClick={() => {
            setSearchQuery("");
            setShowNewCallModal(true);
          }}
          className="px-3 py-1.5 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md"
          id="new-call-trigger-btn"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>اتصال جديد</span>
        </button>

        {callHistory.length > 0 && (
          <button
            onClick={onClearHistory}
            className="text-xs text-red-600 hover:text-red-700 flex items-center gap-1 hover:underline transition-all font-semibold"
            id="clear-calls-btn"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>مسح السجل</span>
          </button>
        )}
      </div>

      {/* List */}
      <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100 shadow-sm overflow-hidden">
        {groupedCallsList.length === 0 ? (
          <div className="p-12 text-center text-xs text-gray-500 space-y-2">
            <div className="p-3 bg-emerald-50 text-[#128c7e] border border-emerald-100/40 rounded-full w-fit mx-auto mb-2">
              <PhoneCall className="w-7 h-7 animate-bounce" />
            </div>
            <p className="font-bold text-gray-900">لا توجد مكالمات بعد</p>
            <p className="text-[10px] max-w-xs mx-auto leading-relaxed">
              اضغط على زر "اتصال جديد" بالأعلى أو افتح دردشة مع مساعد جيميناي أو أصدقائك لبدء مكالمة صوتية أو مرئية في الحال!
            </p>
          </div>
        ) : (
          groupedCallsList.map((item, index) => {
            const { latestCall } = item;
            return (
              <div
                key={`${item.contactName}-${index}`}
                className="flex items-center justify-between p-3.5 hover:bg-gray-50/80 transition-colors text-right"
              >
                <div className="flex items-center gap-3.5">
                  {/* Contact Avatar */}
                  <div className="relative shrink-0">
                    <img
                      src={item.contactAvatar}
                      alt={item.contactName}
                      className="w-11 h-11 rounded-full object-cover border border-gray-100 shadow-xs"
                    />
                    {item.count > 1 && (
                      <span className="absolute -top-1 -right-1 bg-emerald-600 text-white text-[10px] font-extrabold px-1.5 py-0.2 rounded-full border border-white shadow-xs">
                        {item.count}
                      </span>
                    )}
                  </div>

                  {/* Call Info details */}
                  <div className="space-y-1 text-right">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-xs font-bold text-gray-900">{item.contactName}</h4>
                      {item.count > 1 && (
                        <span className="text-[11px] font-extrabold text-[#128c7e] bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                          ({item.count})
                        </span>
                      )}
                    </div>

                    {/* Direction Badge and Timestamp */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] flex-row-reverse justify-end">
                      {/* Latest direction icon & text */}
                      <div className="flex items-center gap-1">
                        {latestCall.direction === "outgoing" && (
                          <span className="flex items-center gap-0.5 text-emerald-600 font-bold bg-emerald-50 px-1.5 py-0.5 rounded-md border border-emerald-100">
                            <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                            <span>صادرة</span>
                          </span>
                        )}
                        {latestCall.direction === "incoming" && (
                          <span className="flex items-center gap-0.5 text-blue-600 font-bold bg-blue-50 px-1.5 py-0.5 rounded-md border border-blue-100">
                            <ArrowDownLeft className="w-3 h-3 text-blue-600" />
                            <span>واردة</span>
                          </span>
                        )}
                        {latestCall.direction === "missed" && (
                          <span className="flex items-center gap-0.5 text-red-600 font-bold bg-red-50 px-1.5 py-0.5 rounded-md border border-red-100">
                            <ArrowDownLeft className="w-3 h-3 text-red-500" />
                            <span>فائتة</span>
                          </span>
                        )}
                      </div>

                      {/* Breakdown badges if multiple call types */}
                      {item.count > 1 && (
                        <div className="flex items-center gap-1">
                          {item.missedCount > 0 && latestCall.direction !== "missed" && (
                            <span className="text-[9px] text-red-600 bg-red-50 px-1 py-0.5 rounded font-bold border border-red-100">
                              {item.missedCount} فائتة
                            </span>
                          )}
                          {item.outgoingCount > 0 && latestCall.direction !== "outgoing" && (
                            <span className="text-[9px] text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded font-bold border border-emerald-100">
                              {item.outgoingCount} صادرة
                            </span>
                          )}
                          {item.incomingCount > 0 && latestCall.direction !== "incoming" && (
                            <span className="text-[9px] text-blue-600 bg-blue-50 px-1 py-0.5 rounded font-bold border border-blue-100">
                              {item.incomingCount} واردة
                            </span>
                          )}
                        </div>
                      )}

                      <span className="text-gray-400">•</span>
                      <span className="text-gray-500 font-mono">{latestCall.timestamp}</span>
                      {latestCall.duration && (
                        <>
                          <span className="text-gray-400">•</span>
                          <span className="text-gray-500">{latestCall.duration}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Call Trigger Buttons */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onStartCall(item.contactName, item.contactAvatar, "voice", item.contactPhone)}
                    className="p-2 hover:bg-emerald-50 rounded-full text-[#075e54] transition-colors"
                    title="مكالمة صوتية"
                    id={`voice-dial-btn-${index}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => onStartCall(item.contactName, item.contactAvatar, "video", item.contactPhone)}
                    className="p-2 hover:bg-blue-50 rounded-full text-blue-600 transition-colors"
                    title="مكالمة فيديو"
                    id={`video-dial-btn-${index}`}
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3 text-[10px] text-gray-500 text-center leading-relaxed shadow-sm">
        تظهر جميع المكالمات الصوتية والمرئية التي تجريها في التطبيق هنا بالتفاصيل والمدد المستغرقة.
      </div>

      {/* NEW CALL MODAL */}
      {showNewCallModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 text-right" dir="rtl">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl border border-gray-100 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <button
                onClick={() => setShowNewCallModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <h3 className="text-sm font-bold text-gray-800">بدء اتصال جديد</h3>
            </div>

            {/* Search */}
            <div className="relative">
              <input
                type="text"
                placeholder="ابحث عن جهة اتصال..."
                className="w-full border border-gray-200 rounded-xl py-2 px-3 pr-8 text-xs focus:outline-none focus:border-[#075e54] text-gray-800"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <Search className="w-4 h-4 text-gray-400 absolute right-2.5 top-2.5" />
            </div>

            {/* Contacts List */}
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {cleanQuery.length > 0 && (
                <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-center space-y-1.5 mb-2">
                  <p className="text-xs font-bold text-emerald-900">الاتصال مباشرة بالرقم الذي كتبته</p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      onClick={() => {
                        onStartCall(cleanQuery, "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80", "voice", cleanQuery);
                        setShowNewCallModal(false);
                      }}
                      className="px-3 py-1.5 bg-[#128c7e] hover:bg-[#075e54] text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-xs transition-all"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>صوتية ({cleanQuery})</span>
                    </button>
                    <button
                      onClick={() => {
                        onStartCall(cleanQuery, "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80", "video", cleanQuery);
                        setShowNewCallModal(false);
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg flex items-center gap-1 shadow-xs transition-all"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>فيديو ({cleanQuery})</span>
                    </button>
                  </div>
                </div>
              )}

              {filteredContacts.length === 0 && extraServerUsers.length === 0 && !cleanQuery ? (
                <p className="text-center text-xs text-gray-400 py-4">لا توجد جهات اتصال مطابقة</p>
              ) : (
                <>
                  {filteredContacts.map((contact) => (
                    <div
                      key={contact.id}
                      className="flex items-center justify-between p-2 hover:bg-gray-50 rounded-xl transition-colors border border-transparent hover:border-gray-100"
                    >
                      <div className="flex items-center gap-2.5">
                        <LazyAvatar
                          src={contact.avatar}
                          alt={contact.name}
                          fallbackName={contact.name}
                          sizeClassName="w-9 h-9"
                        />
                        <div>
                          <h4 className="text-xs font-bold text-gray-800">{contact.name}</h4>
                          <p className="text-[10px] text-gray-400">{contact.statusText}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            onStartCall(contact.name, contact.avatar, "voice", contact.id);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-emerald-50 hover:bg-emerald-100 text-[#075e54] rounded-lg transition-colors"
                          title="مكالمة صوتية"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            onStartCall(contact.name, contact.avatar, "video", contact.id);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition-colors"
                          title="مكالمة مرئية"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {extraServerUsers.map((u: any) => (
                    <div
                      key={u.phone}
                      className="flex items-center justify-between p-2 bg-emerald-50/40 rounded-xl transition-colors border border-emerald-100"
                    >
                      <div className="flex items-center gap-2.5">
                        <LazyAvatar
                          src={u.avatar}
                          alt={u.name}
                          fallbackName={u.name}
                          sizeClassName="w-9 h-9"
                        />
                        <div>
                          <h4 className="text-xs font-bold text-gray-800">{u.name}</h4>
                          <p className="text-[10px] text-gray-500 font-mono">{u.phone}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            onStartCall(u.name, u.avatar, "voice", u.phone);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-emerald-50 hover:bg-emerald-100 text-[#075e54] rounded-lg transition-colors"
                          title="مكالمة صوتية"
                        >
                          <Phone className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            onStartCall(u.name, u.avatar, "video", u.phone);
                            setShowNewCallModal(false);
                          }}
                          className="p-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg transition-colors"
                          title="مكالمة مرئية"
                        >
                          <Video className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
