import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Users, X } from "lucide-react";
import LazyAvatar from "./LazyAvatar";

export interface GroupCandidateUser {
  phone: string;
  name: string;
  avatar?: string;
  isOnline?: boolean;
  uid?: string;
}

interface CreateGroupModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupName: string;
  onChangeGroupName: (val: string) => void;
  selectedMembers: string[];
  onToggleMember: (phone: string) => void;
  users: GroupCandidateUser[];
  currentUserPhone?: string;
  onCreateGroup: () => void | Promise<void>;
}

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  isOpen,
  onClose,
  groupName,
  onChangeGroupName,
  selectedMembers,
  onToggleMember,
  users,
  currentUserPhone,
  onCreateGroup,
}) => {
  const candidates = users.filter((u) => u.phone !== currentUserPhone);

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
            className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-gray-100 flex flex-col max-h-[85vh]"
          >
            {/* Header */}
            <div className="bg-[#075e54] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-white" />
                <h3 className="text-sm font-bold">إنشاء مجموعة جديدة</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1 hover:bg-[#054c44]/50 rounded-full transition-colors text-white/90 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Group Details Input */}
            <div className="p-4 border-b border-gray-100 bg-gray-50 space-y-3">
              <div className="space-y-1 text-right">
                <label className="text-[10px] font-bold text-gray-500">اسم المجموعة</label>
                <input
                  type="text"
                  placeholder="أدخل اسم المجموعة هنا..."
                  value={groupName}
                  onChange={(e) => onChangeGroupName(e.target.value)}
                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:border-[#075e54] focus:ring-1 focus:ring-[#075e54] transition-all text-right font-medium"
                />
              </div>
            </div>

            {/* Selector for Group Members */}
            <div className="p-3 bg-gray-50/50 border-b border-gray-100 text-right">
              <span className="text-[10px] font-bold text-gray-500">
                حدد أعضاء المجموعة: ({selectedMembers.length} محدد)
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1 min-h-[150px]">
              {candidates.map((u) => {
                const isChecked = selectedMembers.includes(u.phone);
                return (
                  <div
                    key={u.phone}
                    onClick={() => onToggleMember(u.phone)}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors border border-transparent hover:border-gray-100"
                  >
                    <div className="flex items-center gap-3">
                      <LazyAvatar
                        src={u.avatar || ""}
                        alt={u.name}
                        fallbackName={u.name}
                        sizeClassName="w-9 h-9"
                        className="border border-gray-100"
                      />
                      <div className="space-y-0.5 text-right">
                        <h4 className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                          <span>{u.name}</span>
                          {u.isOnline && <span className="w-1.5 h-1.5 bg-[#25d366] rounded-full" />}
                        </h4>
                        <p className="text-[10px] text-gray-400 font-mono font-medium">
                          {u.phone}
                        </p>
                      </div>
                    </div>

                    <input
                      type="checkbox"
                      checked={isChecked}
                      readOnly
                      className="w-4 h-4 rounded text-[#128c7e] focus:ring-[#128c7e] border-gray-300"
                    />
                  </div>
                );
              })}
              {candidates.length === 0 && (
                <p className="text-xs text-gray-400 text-center py-8">
                  لا يوجد مستخدمون آخرون مسجلون لتتمكن من إضافتهم.
                </p>
              )}
            </div>

            {/* Footer Action */}
            <div className="p-4 bg-gray-50 border-t border-gray-100 flex gap-3">
              <button
                type="button"
                onClick={() => void onCreateGroup()}
                className="flex-1 bg-[#128c7e] hover:bg-[#075e54] text-white font-bold text-xs py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
              >
                إنشاء المجموعة
              </button>
              <button
                type="button"
                onClick={onClose}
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

export default CreateGroupModal;
