export interface Message {
  id: string;
  text: string;
  sender: "me" | "them";
  timestamp: string; // e.g. "9:15 PM"
  date?: string; // Optional full date string for grouping
  status?: "sending" | "sent" | "delivered" | "read";
  mediaUrl?: string;
  mediaType?: "image" | "video" | "audio" | "document";
  docType?: "pdf" | "word" | "generic";
  senderName?: string;
  senderPhone?: string;
  createdAt?: number;
  serverTimestamp?: number;
  deliveredAt?: string | number;
  readAt?: string | number;
  reaction?: string;
  reactions?: string[];
  isEdited?: boolean;
  deletedForEveryone?: boolean;
}

export interface User {
  name: string;
  phone: string;
  avatar: string;
  recoveryCode?: string;
}

export interface Contact {
  id: string;
  name: string;
  avatar: string;
  statusText: string;
  phone?: string;
  isOnline: boolean;
  isTyping: boolean;
  typingUserNames?: string[];
  groupMembers?: { name: string; phone?: string; avatar?: string }[];
  isGemini?: boolean;
  isBluetoothPeer?: boolean;
  signalStrength?: number; // 1 to 4 for Bluetooth signal
  activityStatus?: "متصل" | "بعيد عن الجهاز" | "مشغول";
  userPresenceState?: "online" | "away" | "busy";
  lastSeenTime?: string;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount: number;
}

export interface StatusUpdate {
  id: string;
  userName: string;
  userAvatar: string;
  text?: string;
  mediaUrl?: string;
  mediaType?: "image" | "video" | "audio" | "text";
  timestamp: string;
  bgColor?: string; // for text-only statuses
}

export interface CallRecord {
  id: string;
  contactName: string;
  contactAvatar: string;
  contactPhone?: string;
  type: "voice" | "video";
  direction: "incoming" | "outgoing" | "missed";
  timestamp: string;
  duration?: string;
}

export interface SyncedContact {
  id: string;
  name: string;
  phone: string;
  avatar?: string;
  statusText?: string;
  isOnline?: boolean;
  isAppUser: boolean;
  isGemini?: boolean;
}

