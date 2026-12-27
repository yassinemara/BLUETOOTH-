import React from "react";
import { Check, CheckCheck, Clock } from "lucide-react";

export interface NativeChatBubbleProps {
  id?: string;
  text: string;
  timestamp: string;
  isOutgoing: boolean;
  status?: "pending" | "sent" | "delivered" | "read";
  encrypted?: boolean;
  senderName?: string;
  onLongPress?: () => void;
  onClick?: () => void;
}

export const NativeChatBubble: React.FC<NativeChatBubbleProps> = ({
  id,
  text,
  timestamp,
  isOutgoing,
  status = "sent",
  encrypted = true,
  senderName,
  onLongPress,
  onClick,
}) => {
  return (
    <div
      id={id ? `bubble-${id}` : undefined}
      onClick={onClick}
      onContextMenu={(e) => {
        if (onLongPress) {
          e.preventDefault();
          onLongPress();
        }
      }}
      className={`relative my-1 max-w-[85%] sm:max-w-[75%] md:max-w-[65%] rounded-2xl px-3.5 py-2 shadow-xs transition-all select-text cursor-pointer active:scale-[0.99] ${
        isOutgoing
          ? "mr-auto bg-[#E7FFDB] dark:bg-[#005C4B] text-gray-900 dark:text-gray-100 rounded-tr-xs border border-emerald-100 dark:border-emerald-900/40"
          : "ml-auto bg-white dark:bg-[#202C33] text-gray-900 dark:text-gray-100 rounded-tl-xs border border-gray-100 dark:border-gray-800"
      }`}
      dir="rtl"
    >
      {/* Group Sender Name if available */}
      {senderName && !isOutgoing && (
        <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mb-0.5">
          {senderName}
        </div>
      )}

      {/* Message Text */}
      <div className="text-sm md:text-base leading-relaxed break-words whitespace-pre-wrap font-sans">
        {text}
      </div>

      {/* Message Footer: Time, Status, and E2EE Indicator */}
      <div className="flex items-center justify-end mt-1 gap-1.5 text-[10px] text-gray-500 dark:text-gray-400 select-none">
        {encrypted && (
          <span className="text-[9px] opacity-70" title="مشفرة من طرف لطرف E2EE">
            🔒
          </span>
        )}
        <span className="font-mono">{timestamp}</span>

        {isOutgoing && (
          <span className="inline-flex items-center">
            {status === "pending" && (
              <Clock className="w-3 h-3 text-gray-400 animate-pulse" />
            )}
            {status === "sent" && <Check className="w-3.5 h-3.5 text-gray-400" />}
            {status === "delivered" && (
              <CheckCheck className="w-3.5 h-3.5 text-gray-400" />
            )}
            {status === "read" && (
              <CheckCheck className="w-3.5 h-3.5 text-sky-500 font-bold stroke-[2.5]" />
            )}
          </span>
        )}
      </div>
    </div>
  );
};

export default NativeChatBubble;
