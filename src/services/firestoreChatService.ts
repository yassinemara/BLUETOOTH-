import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  compressAvatarToFit,
  getDirectChatId,
  hashPhoneDigits,
  makeSafeFirestoreId,
} from '../utils/mediaCompressor';

export interface PublicPeerProfile {
  uid: string;
  displayName: string;
  handle: string;
  avatar: string;
  isOnline: boolean;
  updatedAtMs?: number;
}

export interface MessageReplyRef {
  messageId: string;
  senderName: string;
  textSnippet: string;
}

export interface PollOption {
  id: string;
  text: string;
  voterUids: string[];
}

export interface PollData {
  question: string;
  options: PollOption[];
  allowMultiple?: boolean;
}

export interface FirestoreChatThread {
  chatId: string;
  participants: string[];
  lastMessage: string;
  lastSenderUid?: string;
  typingUid?: string;
  channels?: string[];
  updatedAtMs: number;
}

export interface FirestoreChatMessage {
  messageId: string;
  chatId?: string;
  groupId?: string;
  senderUid: string;
  senderName: string;
  text: string;
  mediaDataUrl?: string;
  mediaType: 'none' | 'image' | 'video' | 'audio' | 'document';
  channel?: string;
  replyTo?: MessageReplyRef;
  reactions?: Record<string, string[]>;
  isPinned?: boolean;
  pinnedByUid?: string;
  pollJson?: string;
  mentions?: string[];
  hiddenForUids?: string[];
  isEdited: boolean;
  deleted: boolean;
  createdAtMs: number;
  fromCache?: boolean;
  hasPendingWrites?: boolean;
}

export interface FirestoreGroupRoom {
  groupId: string;
  name: string;
  creatorUid: string;
  avatar: string;
  memberUids: string[];
  lastMessage: string;
  typingUid?: string;
  channels?: string[];
  updatedAtMs: number;
}

export interface FirestoreCallSession {
  callId: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromAvatar: string;
  participants: string[];
  callType: 'voice' | 'video';
  status: 'ringing' | 'connected' | 'ended';
  offer?: RTCSessionDescriptionInit;
  answer?: RTCSessionDescriptionInit;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface FirestoreIceCandidate {
  candidateId: string;
  senderUid: string;
  candidate: RTCIceCandidateInit;
  createdAtMs: number;
}

export interface StudyPomodoroState {
  mode: 'focus' | 'break';
  durationSec: number;
  remainingSec: number;
  isRunning: boolean;
  updatedAtMs: number;
  completedSessions: number;
  studyMinutesTotal: number;
}

export interface StudyExamCountdown {
  title: string;
  targetDateMs: number;
}

export interface StudyTodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAtMs: number;
}

export interface StudyFlashcardItem {
  id: string;
  question: string;
  answer: string;
}

export interface StudyScheduleSlot {
  day: string;
  subject: string;
  time: string;
}

export interface WhiteboardStroke {
  color: string;
  width: number;
  points: { x: number; y: number }[];
}

export interface StudyWorkspaceData {
  workspaceId: string;
  pomodoro: StudyPomodoroState;
  examCountdown?: StudyExamCountdown;
  notes: string;
  todos: StudyTodoItem[];
  flashcards: StudyFlashcardItem[];
  schedule: StudyScheduleSlot[];
  whiteboardStrokes: WhiteboardStroke[];
  updatedByUid: string;
  updatedAtMs: number;
}

export const DEFAULT_STUDY_WORKSPACE: StudyWorkspaceData = {
  workspaceId: 'study',
  pomodoro: {
    mode: 'focus',
    durationSec: 25 * 60,
    remainingSec: 25 * 60,
    isRunning: false,
    updatedAtMs: Date.now(),
    completedSessions: 0,
    studyMinutesTotal: 0,
  },
  notes: '',
  todos: [],
  flashcards: [],
  schedule: [
    { day: 'السبت', subject: 'مراجعة عامة', time: '05:00 م' },
    { day: 'الأحد', subject: 'حل تمارين', time: '06:00 م' },
    { day: 'الإثنين', subject: 'تلخيص دروس', time: '05:00 م' },
    { day: 'الثلاثاء', subject: 'اختبار تجريبي', time: '07:00 م' },
    { day: 'الأربعاء', subject: 'مذاكرة مركزة', time: '05:30 م' },
    { day: 'الخميس', subject: 'مراجعة نهائية', time: '04:00 م' },
    { day: 'الجمعة', subject: 'راحة وتنظيم', time: '08:00 م' },
  ],
  whiteboardStrokes: [],
  updatedByUid: 'local',
  updatedAtMs: Date.now(),
};

function isOfflineUnavailableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network')
  );
}

function tsToMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return Date.now();
}

export async function upsertUserProfileToFirestore(
  uid: string,
  profile: {
    displayName: string;
    phone: string;
    email?: string | null;
    avatar?: string;
    recoveryCode?: string;
  },
): Promise<void> {
  const safeUid = makeSafeFirestoreId(uid);
  const safeName = (profile.displayName || 'مستخدم').trim().slice(0, 80) || 'مستخدم';
  const safePhone = (profile.phone || safeUid).trim().slice(0, 32);
  const phoneHash = await hashPhoneDigits(safePhone);
  const safeAvatar = await compressAvatarToFit(profile.avatar || '');
  const safeEmail = (profile.email || '').trim().slice(0, 160);
  const safeRecovery = (profile.recoveryCode || '').trim().slice(0, 16);

  const userPath = `users/${safeUid}`;
  try {
    const userRef = doc(db, 'users', safeUid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: safeUid,
        displayName: safeName,
        phone: safePhone,
        phoneHash,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeEmail) payload.email = safeEmail;
      if (safeAvatar) payload.avatar = safeAvatar;
      if (safeRecovery.length >= 4) payload.recoveryCode = safeRecovery;
      await setDoc(userRef, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName: safeName,
        phone: safePhone,
        phoneHash,
        updatedAt: serverTimestamp(),
      };
      if (safeEmail) updatePayload.email = safeEmail;
      if (safeAvatar) updatePayload.avatar = safeAvatar;
      if (safeRecovery.length >= 4) updatePayload.recoveryCode = safeRecovery;
      await updateDoc(userRef, updatePayload);
    }
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }
  }

  const publicPath = `publicProfiles/${safeUid}`;
  try {
    const pubRef = doc(db, 'publicProfiles', safeUid);
    const pubSnap = await getDoc(pubRef);
    const handle = `u_${safeUid.slice(0, 12)}`;
    if (!pubSnap.exists()) {
      const pubPayload: Record<string, unknown> = {
        uid: safeUid,
        displayName: safeName,
        handle,
        isOnline: true,
        isPublic: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeAvatar) pubPayload.avatar = safeAvatar;
      await setDoc(pubRef, pubPayload);
    } else {
      const pubUpdate: Record<string, unknown> = {
        displayName: safeName,
        handle,
        isOnline: true,
        isPublic: true,
        updatedAt: serverTimestamp(),
      };
      if (safeAvatar) pubUpdate.avatar = safeAvatar;
      await updateDoc(pubRef, pubUpdate);
    }
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.WRITE, publicPath);
    }
  }

  if (phoneHash.length === 64) {
    const lookupPath = `phoneLookup/${phoneHash}`;
    try {
      const lookupRef = doc(db, 'phoneLookup', phoneHash);
      const lookupSnap = await getDoc(lookupRef);
      if (!lookupSnap.exists()) {
        const lookupPayload: Record<string, unknown> = {
          phoneHash,
          uid: safeUid,
          displayName: safeName,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (safeAvatar) lookupPayload.avatar = safeAvatar;
        await setDoc(lookupRef, lookupPayload);
      } else if (lookupSnap.data()?.uid === safeUid) {
        const lookupUpdate: Record<string, unknown> = {
          displayName: safeName,
          updatedAt: serverTimestamp(),
        };
        if (safeAvatar) lookupUpdate.avatar = safeAvatar;
        await updateDoc(lookupRef, lookupUpdate);
      }
    } catch (error) {
      if (!isOfflineUnavailableError(error)) {
        handleFirestoreError(error, OperationType.WRITE, lookupPath);
      }
    }
  }
}

export async function setProfileOnlineStatus(uid: string, isOnline: boolean): Promise<void> {
  if (!uid) return;
  const safeUid = makeSafeFirestoreId(uid);
  const path = `publicProfiles/${safeUid}`;
  try {
    const pubRef = doc(db, 'publicProfiles', safeUid);
    const snap = await getDoc(pubRef);
    if (!snap.exists()) return;
    await updateDoc(pubRef, {
      isOnline,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      console.warn('setProfileOnlineStatus skipped:', error);
    }
  }
}

export async function lookupUidByPhone(
  phoneOrUid: string,
): Promise<{ uid: string; displayName: string; avatar: string } | null> {
  const trimmed = (phoneOrUid || '').trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_\-]{10,128}$/.test(trimmed) && !trimmed.startsWith('+')) {
    const directPath = `publicProfiles/${trimmed}`;
    try {
      const snap = await getDoc(doc(db, 'publicProfiles', trimmed));
      if (snap.exists()) {
        const data = snap.data();
        return {
          uid: data.uid,
          displayName: data.displayName || trimmed,
          avatar: data.avatar || '',
        };
      }
    } catch (error) {
      if (!isOfflineUnavailableError(error)) {
        handleFirestoreError(error, OperationType.GET, directPath);
      }
    }
  }

  const phoneHash = await hashPhoneDigits(trimmed);
  const lookupPath = `phoneLookup/${phoneHash}`;
  try {
    const snap = await getDoc(doc(db, 'phoneLookup', phoneHash));
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        displayName: data.displayName || trimmed,
        avatar: data.avatar || '',
      };
    }
    return null;
  } catch (error) {
    if (isOfflineUnavailableError(error)) return null;
    handleFirestoreError(error, OperationType.GET, lookupPath);
  }
}

export async function getPublicProfile(uid: string): Promise<PublicPeerProfile | null> {
  const safeUid = makeSafeFirestoreId(uid);
  const path = `publicProfiles/${safeUid}`;
  try {
    const snap = await getDoc(doc(db, 'publicProfiles', safeUid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: d.uid,
      displayName: d.displayName || safeUid,
      handle: d.handle || safeUid,
      avatar: d.avatar || '',
      isOnline: !!d.isOnline,
      updatedAtMs: tsToMs(d.updatedAt),
    };
  } catch (error) {
    if (isOfflineUnavailableError(error)) return null;
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePublicProfiles(
  onUpdate: (profiles: PublicPeerProfile[]) => void,
): Unsubscribe {
  const path = 'publicProfiles';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PublicPeerProfile[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: data.uid,
          displayName: data.displayName || d.id,
          handle: data.handle || d.id,
          avatar: data.avatar || '',
          isOnline: !!data.isOnline,
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      onUpdate(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeUserDirectChats(
  myUid: string,
  onUpdate: (chats: FirestoreChatThread[]) => void,
): Unsubscribe {
  const safeUid = makeSafeFirestoreId(myUid);
  const path = 'chats';
  const q = query(collection(db, path), where('participants', 'array-contains', safeUid), limit(60));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const threads: FirestoreChatThread[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          chatId: data.chatId || d.id,
          participants: Array.isArray(data.participants) ? data.participants : [],
          lastMessage: data.lastMessage || '',
          lastSenderUid: data.lastSenderUid,
          typingUid: data.typingUid,
          channels: Array.isArray(data.channels) ? data.channels : ['عام', 'مذاكرة', 'أسئلة'],
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      threads.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(threads);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

function mapDocToChatMessage(
  data: Record<string, unknown>,
  fallbackId: string,
  meta?: { fromCache?: boolean; hasPendingWrites?: boolean },
): FirestoreChatMessage {
  return {
    messageId: (data.messageId as string) || fallbackId,
    chatId: data.chatId as string | undefined,
    groupId: data.groupId as string | undefined,
    senderUid: (data.senderUid as string) || '',
    senderName: (data.senderName as string) || 'مستخدم',
    text: (data.text as string) || '',
    mediaDataUrl: data.mediaDataUrl as string | undefined,
    mediaType: (data.mediaType as FirestoreChatMessage['mediaType']) || 'none',
    channel: (data.channel as string) || 'عام',
    replyTo: data.replyTo as MessageReplyRef | undefined,
    reactions: (data.reactions as Record<string, string[]>) || undefined,
    isPinned: !!data.isPinned,
    pinnedByUid: data.pinnedByUid as string | undefined,
    pollJson: data.pollJson as string | undefined,
    mentions: Array.isArray(data.mentions) ? (data.mentions as string[]) : undefined,
    hiddenForUids: Array.isArray(data.hiddenForUids) ? (data.hiddenForUids as string[]) : undefined,
    isEdited: !!data.isEdited,
    deleted: !!data.deleted,
    createdAtMs: tsToMs(data.createdAt),
    fromCache: meta?.fromCache,
    hasPendingWrites: meta?.hasPendingWrites,
  };
}

export function subscribeDirectMessages(
  chatId: string,
  myUid: string,
  onUpdate: (messages: FirestoreChatMessage[]) => void,
): Unsubscribe {
  const safeChatId = makeSafeFirestoreId(chatId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `chats/${safeChatId}/messages`;
  const q = query(
    collection(db, 'chats', safeChatId, 'messages'),
    where('participants', 'array-contains', safeUid),
    limit(200),
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const msgs: FirestoreChatMessage[] = snapshot.docs.map((d) =>
        mapDocToChatMessage(d.data() as Record<string, unknown>, d.id, {
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: d.metadata.hasPendingWrites,
        }),
      );
      msgs.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onUpdate(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function ensureDirectChatExists(
  myUid: string,
  peerUid: string,
): Promise<{ chatId: string; participants: string[] }> {
  const safeMe = makeSafeFirestoreId(myUid);
  const safePeer = makeSafeFirestoreId(peerUid);
  const chatId = getDirectChatId(safeMe, safePeer);
  const participants = [safeMe, safePeer].sort();
  const path = `chats/${chatId}`;

  try {
    const chatRef = doc(db, 'chats', chatId);
    const snap = await getDoc(chatRef);
    if (!snap.exists()) {
      await setDoc(chatRef, {
        chatId,
        participants,
        lastMessage: '',
        channels: ['عام', 'مذاكرة', 'أسئلة'],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { chatId, participants };
  } catch (error) {
    if (isOfflineUnavailableError(error)) {
      return { chatId, participants };
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface SendMessageOptions {
  messageId: string;
  text: string;
  mediaDataUrl?: string;
  mediaType?: 'image' | 'video' | 'audio' | 'document';
  channel?: string;
  replyTo?: MessageReplyRef;
  pollJson?: string;
  mentions?: string[];
}

export async function sendDirectMessageToFirestore(
  myUid: string,
  myName: string,
  peerUid: string,
  payload: SendMessageOptions,
): Promise<string> {
  const safeMe = makeSafeFirestoreId(myUid);
  const safeName = (myName || 'أنا').trim().slice(0, 80) || 'أنا';
  const safeMsgId = makeSafeFirestoreId(payload.messageId);
  const safeText = (payload.text || '').slice(0, 4000);
  const mediaType = payload.mediaType || 'none';

  if (payload.mediaDataUrl && payload.mediaDataUrl.length > 380000) {
    throw new Error(
      'حجم المرفق يتجاوز حد الباقة المجانية (380KB). يرجى اختيار صورة أصغر أو مشاركة رابط خارجي.',
    );
  }

  const { chatId, participants } = await ensureDirectChatExists(safeMe, peerUid);
  const msgPath = `chats/${chatId}/messages/${safeMsgId}`;

  try {
    const msgData: Record<string, unknown> = {
      messageId: safeMsgId,
      chatId,
      senderUid: safeMe,
      senderName: safeName,
      participants,
      text: safeText,
      mediaType,
      isEdited: false,
      deleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.mediaDataUrl) msgData.mediaDataUrl = payload.mediaDataUrl;
    if (payload.channel) msgData.channel = payload.channel.slice(0, 40);
    if (payload.replyTo) {
      msgData.replyTo = {
        messageId: makeSafeFirestoreId(payload.replyTo.messageId),
        senderName: payload.replyTo.senderName.slice(0, 80),
        textSnippet: payload.replyTo.textSnippet.slice(0, 240),
      };
    }
    if (payload.pollJson) msgData.pollJson = payload.pollJson.slice(0, 4000);
    if (payload.mentions && payload.mentions.length > 0) {
      msgData.mentions = payload.mentions.slice(0, 10);
    }

    await setDoc(doc(db, 'chats', chatId, 'messages', safeMsgId), msgData);

    const snippet =
      (safeText.startsWith('🔒 [E2EE:') ? '🔒 رسالة مشفرة' : safeText) ||
      (payload.pollJson ? '📊 استطلاع رأي' : `[مرفق ${mediaType}]`);
    await updateDoc(doc(db, 'chats', chatId), {
      lastMessage: snippet.slice(0, 500),
      lastSenderUid: safeMe,
      updatedAt: serverTimestamp(),
    });
    return chatId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function editDirectMessageInFirestore(
  chatId: string,
  messageId: string,
  newText: string,
): Promise<void> {
  const safeChatId = makeSafeFirestoreId(chatId);
  const safeMsgId = makeSafeFirestoreId(messageId);
  const path = `chats/${safeChatId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'chats', safeChatId, 'messages', safeMsgId), {
      text: (newText || '').slice(0, 4000),
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function editGroupMessageInFirestore(
  groupId: string,
  messageId: string,
  newText: string,
): Promise<void> {
  const safeGroupId = makeSafeFirestoreId(groupId);
  const safeMsgId = makeSafeFirestoreId(messageId);
  const path = `groups/${safeGroupId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'groups', safeGroupId, 'messages', safeMsgId), {
      text: (newText || '').slice(0, 4000),
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteDirectMessageInFirestore(
  chatId: string,
  messageId: string,
): Promise<void> {
  const safeChatId = makeSafeFirestoreId(chatId);
  const safeMsgId = makeSafeFirestoreId(messageId);
  const path = `chats/${safeChatId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'chats', safeChatId, 'messages', safeMsgId), {
      deleted: true,
      text: 'تم حذف هذه الرسالة',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function softDeleteGroupMessageInFirestore(
  groupId: string,
  messageId: string,
): Promise<void> {
  const safeGroupId = makeSafeFirestoreId(groupId);
  const safeMsgId = makeSafeFirestoreId(messageId);
  const path = `groups/${safeGroupId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'groups', safeGroupId, 'messages', safeMsgId), {
      deleted: true,
      text: 'تم حذف هذه الرسالة',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function hideMessageForMeInFirestore(
  parentType: 'chats' | 'groups',
  parentId: string,
  messageId: string,
  myUid: string,
): Promise<void> {
  const safeParent = makeSafeFirestoreId(parentId);
  const safeMsg = makeSafeFirestoreId(messageId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `${parentType}/${safeParent}/messages/${safeMsg}`;
  try {
    const ref = doc(db, parentType, safeParent, 'messages', safeMsg);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const prevHidden: string[] = Array.isArray(snap.data()?.hiddenForUids)
      ? snap.data()?.hiddenForUids
      : [];
    if (prevHidden.includes(safeUid)) return;
    await updateDoc(ref, {
      hiddenForUids: [...prevHidden, safeUid].slice(0, 25),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function toggleMessageReactionInFirestore(
  parentType: 'chats' | 'groups',
  parentId: string,
  messageId: string,
  emoji: string,
  myUid: string,
): Promise<void> {
  const safeParent = makeSafeFirestoreId(parentId);
  const safeMsg = makeSafeFirestoreId(messageId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `${parentType}/${safeParent}/messages/${safeMsg}`;
  try {
    const ref = doc(db, parentType, safeParent, 'messages', safeMsg);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const currentReactions: Record<string, string[]> = { ...(snap.data()?.reactions || {}) };
    const existingList = Array.isArray(currentReactions[emoji]) ? [...currentReactions[emoji]] : [];
    const hasReacted = existingList.includes(safeUid);
    if (hasReacted) {
      const filtered = existingList.filter((u) => u !== safeUid);
      if (filtered.length === 0) {
        delete currentReactions[emoji];
      } else {
        currentReactions[emoji] = filtered;
      }
    } else {
      currentReactions[emoji] = [...existingList, safeUid].slice(0, 25);
    }
    await updateDoc(ref, {
      reactions: currentReactions,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function togglePinMessageInFirestore(
  parentType: 'chats' | 'groups',
  parentId: string,
  messageId: string,
  pinned: boolean,
  myUid: string,
): Promise<void> {
  const safeParent = makeSafeFirestoreId(parentId);
  const safeMsg = makeSafeFirestoreId(messageId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `${parentType}/${safeParent}/messages/${safeMsg}`;
  try {
    await updateDoc(doc(db, parentType, safeParent, 'messages', safeMsg), {
      isPinned: pinned,
      pinnedByUid: safeUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function votePollInFirestore(
  parentType: 'chats' | 'groups',
  parentId: string,
  messageId: string,
  optionId: string,
  myUid: string,
): Promise<void> {
  const safeParent = makeSafeFirestoreId(parentId);
  const safeMsg = makeSafeFirestoreId(messageId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `${parentType}/${safeParent}/messages/${safeMsg}`;
  try {
    const ref = doc(db, parentType, safeParent, 'messages', safeMsg);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const rawPoll = snap.data()?.pollJson;
    if (!rawPoll) return;
    const poll = JSON.parse(rawPoll) as PollData;
    const updatedOptions = poll.options.map((opt) => {
      const voters = Array.isArray(opt.voterUids) ? opt.voterUids : [];
      if (opt.id === optionId) {
        const exists = voters.includes(safeUid);
        return {
          ...opt,
          voterUids: exists ? voters.filter((u) => u !== safeUid) : [...voters, safeUid],
        };
      }
      return poll.allowMultiple
        ? opt
        : { ...opt, voterUids: voters.filter((u) => u !== safeUid) };
    });
    await updateDoc(ref, {
      pollJson: JSON.stringify({ ...poll, options: updatedOptions }).slice(0, 4000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function updateChatChannels(
  parentType: 'chats' | 'groups',
  parentId: string,
  channels: string[],
): Promise<void> {
  const safeParent = makeSafeFirestoreId(parentId);
  const path = `${parentType}/${safeParent}`;
  try {
    await updateDoc(doc(db, parentType, safeParent), {
      channels: channels.map((c) => c.slice(0, 40)).slice(0, 15),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
}

export async function setTypingInDirectChat(
  chatId: string,
  typingUid: string,
): Promise<void> {
  const safeChatId = makeSafeFirestoreId(chatId);
  const path = `chats/${safeChatId}`;
  try {
    await updateDoc(doc(db, 'chats', safeChatId), {
      typingUid: (typingUid || '').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      console.warn('setTypingInDirectChat error:', path, error);
    }
  }
}

export async function setTypingInGroupChat(
  groupId: string,
  typingUid: string,
): Promise<void> {
  const safeGroupId = makeSafeFirestoreId(groupId);
  const path = `groups/${safeGroupId}`;
  try {
    await updateDoc(doc(db, 'groups', safeGroupId), {
      typingUid: (typingUid || '').slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      console.warn('setTypingInGroupChat error:', path, error);
    }
  }
}

export async function cleanOldMessagesInFirestore(
  parentType: 'chats' | 'groups',
  parentId: string,
  myUid: string,
  keepLatestCount = 30,
): Promise<number> {
  const safeParent = makeSafeFirestoreId(parentId);
  const safeUid = makeSafeFirestoreId(myUid);
  const field = parentType === 'chats' ? 'participants' : 'groupMemberUids';
  const q = query(
    collection(db, parentType, safeParent, 'messages'),
    where(field, 'array-contains', safeUid),
    limit(200),
  );
  try {
    const snap = await getDocs(q);
    const docsSorted = snap.docs
      .map((d) => ({ id: d.id, data: d.data(), createdAtMs: tsToMs(d.data().createdAt) }))
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
    if (docsSorted.length <= keepLatestCount) return 0;

    const candidates = docsSorted.slice(0, docsSorted.length - keepLatestCount);
    let cleaned = 0;
    for (const item of candidates) {
      const txt = String(item.data.text || '');
      if (txt.includes('#ملخص') || item.data.isPinned) continue;
      if (item.data.senderUid === safeUid) {
        await deleteDoc(doc(db, parentType, safeParent, 'messages', item.id));
        cleaned++;
      } else {
        await hideMessageForMeInFirestore(parentType, safeParent, item.id, safeUid);
        cleaned++;
      }
    }
    return cleaned;
  } catch (error) {
    if (isOfflineUnavailableError(error)) return 0;
    handleFirestoreError(error, OperationType.DELETE, `${parentType}/${safeParent}/messages`);
  }
}

export async function createGroupInFirestore(
  creatorUid: string,
  creatorName: string,
  groupName: string,
  invitedMembers: { uid: string; displayName: string }[],
  avatar?: string,
): Promise<FirestoreGroupRoom> {
  const safeCreator = makeSafeFirestoreId(creatorUid);
  const safeGroupId = makeSafeFirestoreId(`group_${Date.now()}_${safeCreator.slice(0, 6)}`);
  const safeGroupName = (groupName || 'مجموعة جديدة').trim().slice(0, 100);
  const safeAvatar = await compressAvatarToFit(avatar || '');

  const uniqueMap = new Map<string, { uid: string; displayName: string; role: 'admin' | 'member' }>();
  uniqueMap.set(safeCreator, {
    uid: safeCreator,
    displayName: (creatorName || 'منشئ المجموعة').trim().slice(0, 80),
    role: 'admin',
  });
  for (const m of invitedMembers) {
    if (uniqueMap.size >= 25) break;
    const mUid = makeSafeFirestoreId(m.uid);
    if (!uniqueMap.has(mUid)) {
      uniqueMap.set(mUid, {
        uid: mUid,
        displayName: (m.displayName || mUid).trim().slice(0, 80),
        role: 'member',
      });
    }
  }

  const memberUids = Array.from(uniqueMap.keys());
  const batch = writeBatch(db);
  const now = serverTimestamp();

  const groupData: Record<string, unknown> = {
    groupId: safeGroupId,
    name: safeGroupName,
    creatorUid: safeCreator,
    memberUids,
    channels: ['عام', 'مذاكرة', 'أسئلة'],
    lastMessage: 'تم إنشاء المجموعة بنجاح',
    createdAt: now,
    updatedAt: now,
  };
  if (safeAvatar) groupData.avatar = safeAvatar;

  batch.set(doc(db, 'groups', safeGroupId), groupData);

  for (const member of uniqueMap.values()) {
    batch.set(doc(db, 'groups', safeGroupId, 'members', member.uid), {
      uid: member.uid,
      displayName: member.displayName,
      role: member.role,
      addedByUid: safeCreator,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'users', member.uid, 'groupRefs', safeGroupId), {
      groupId: safeGroupId,
      ownerUid: member.uid,
      addedByUid: safeCreator,
      role: member.role,
      createdAt: now,
      updatedAt: now,
    });
  }

  const path = `groups/${safeGroupId}`;
  try {
    await batch.commit();
    return {
      groupId: safeGroupId,
      name: safeGroupName,
      creatorUid: safeCreator,
      avatar: safeAvatar,
      memberUids,
      channels: ['عام', 'مذاكرة', 'أسئلة'],
      lastMessage: 'تم إنشاء المجموعة بنجاح',
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserGroups(
  myUid: string,
  onUpdate: (groups: FirestoreGroupRoom[]) => void,
): Unsubscribe {
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `users/${safeUid}/groupRefs`;
  const q = query(collection(db, 'users', safeUid, 'groupRefs'), where('ownerUid', '==', safeUid));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    async (snapshot) => {
      const groupIds = snapshot.docs.map((d) => d.data().groupId || d.id);
      const loaded: FirestoreGroupRoom[] = [];
      for (const gid of groupIds) {
        const gPath = `groups/${gid}`;
        try {
          const gSnap = await getDoc(doc(db, 'groups', gid));
          if (gSnap.exists()) {
            const d = gSnap.data();
            loaded.push({
              groupId: d.groupId || gid,
              name: d.name || 'مجموعة',
              creatorUid: d.creatorUid,
              avatar: d.avatar || '',
              memberUids: Array.isArray(d.memberUids) ? d.memberUids : [safeUid],
              lastMessage: d.lastMessage || '',
              typingUid: d.typingUid,
              channels: Array.isArray(d.channels) ? d.channels : ['عام', 'مذاكرة', 'أسئلة'],
              updatedAtMs: tsToMs(d.updatedAt),
            });
          }
        } catch (error) {
          if (!isOfflineUnavailableError(error)) {
            handleFirestoreError(error, OperationType.GET, gPath);
          }
        }
      }
      loaded.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(loaded);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeGroupMessages(
  groupId: string,
  myUid: string,
  onUpdate: (messages: FirestoreChatMessage[]) => void,
): Unsubscribe {
  const safeGroupId = makeSafeFirestoreId(groupId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `groups/${safeGroupId}/messages`;
  const q = query(
    collection(db, 'groups', safeGroupId, 'messages'),
    where('groupMemberUids', 'array-contains', safeUid),
    limit(200),
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const msgs: FirestoreChatMessage[] = snapshot.docs.map((d) =>
        mapDocToChatMessage(d.data() as Record<string, unknown>, d.id, {
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: d.metadata.hasPendingWrites,
        }),
      );
      msgs.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onUpdate(msgs);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export async function sendGroupMessageToFirestore(
  myUid: string,
  myName: string,
  groupId: string,
  payload: SendMessageOptions,
): Promise<void> {
  const safeMe = makeSafeFirestoreId(myUid);
  const safeGroupId = makeSafeFirestoreId(groupId);
  const safeMsgId = makeSafeFirestoreId(payload.messageId);
  const safeName = (myName || 'أنا').trim().slice(0, 80) || 'أنا';
  const safeText = (payload.text || '').slice(0, 4000);
  const mediaType = payload.mediaType || 'none';

  if (payload.mediaDataUrl && payload.mediaDataUrl.length > 380000) {
    throw new Error(
      'حجم المرفق يتجاوز حد الباقة المجانية (380KB). يرجى اختيار صورة أصغر أو رابط خارجي.',
    );
  }

  const groupPath = `groups/${safeGroupId}`;
  let memberUids: string[] = [safeMe];
  try {
    const groupSnap = await getDoc(doc(db, 'groups', safeGroupId));
    if (!groupSnap.exists()) return;
    const rawMembers = groupSnap.data()?.memberUids;
    if (Array.isArray(rawMembers) && rawMembers.length > 0) {
      memberUids = rawMembers.slice(0, 25);
    }
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.GET, groupPath);
    }
  }

  const msgPath = `groups/${safeGroupId}/messages/${safeMsgId}`;
  try {
    const msgData: Record<string, unknown> = {
      messageId: safeMsgId,
      groupId: safeGroupId,
      senderUid: safeMe,
      senderName: safeName,
      groupMemberUids: memberUids,
      text: safeText,
      mediaType,
      isEdited: false,
      deleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (payload.mediaDataUrl) msgData.mediaDataUrl = payload.mediaDataUrl;
    if (payload.channel) msgData.channel = payload.channel.slice(0, 40);
    if (payload.replyTo) {
      msgData.replyTo = {
        messageId: makeSafeFirestoreId(payload.replyTo.messageId),
        senderName: payload.replyTo.senderName.slice(0, 80),
        textSnippet: payload.replyTo.textSnippet.slice(0, 240),
      };
    }
    if (payload.pollJson) msgData.pollJson = payload.pollJson.slice(0, 4000);
    if (payload.mentions && payload.mentions.length > 0) {
      msgData.mentions = payload.mentions.slice(0, 10);
    }

    await setDoc(doc(db, 'groups', safeGroupId, 'messages', safeMsgId), msgData);
    const snippet =
      (safeText.startsWith('🔒 [E2EE:') ? '🔒 رسالة مشفرة' : safeText) ||
      (payload.pollJson ? '📊 استطلاع رأي' : `[مرفق ${mediaType}]`);
    await updateDoc(doc(db, 'groups', safeGroupId), {
      lastMessage: snippet.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, msgPath);
  }
}

export async function leaveOrDeleteGroupInFirestore(
  groupId: string,
  myUid: string,
): Promise<void> {
  const safeGroupId = makeSafeFirestoreId(groupId);
  const safeUid = makeSafeFirestoreId(myUid);

  try {
    const gSnap = await getDoc(doc(db, 'groups', safeGroupId));
    const isCreator = gSnap.exists() && gSnap.data()?.creatorUid === safeUid;
    await deleteDoc(doc(db, 'users', safeUid, 'groupRefs', safeGroupId));
    await deleteDoc(doc(db, 'groups', safeGroupId, 'members', safeUid));
    if (isCreator) {
      await deleteDoc(doc(db, 'groups', safeGroupId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${safeGroupId}`);
  }
}

// --- Shared Study Workspace Sync (/chats/{id}/workspace/study & /groups/{id}/workspace/study) ---

export function subscribeStudyWorkspace(
  parentType: 'chats' | 'groups',
  parentId: string,
  onUpdate: (data: StudyWorkspaceData) => void,
): Unsubscribe {
  const safeParent = makeSafeFirestoreId(parentId);
  const path = `${parentType}/${safeParent}/workspace/study`;
  return onSnapshot(
    doc(db, parentType, safeParent, 'workspace', 'study'),
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_STUDY_WORKSPACE);
        return;
      }
      const d = snap.data();
      let todos: StudyTodoItem[] = [];
      let flashcards: StudyFlashcardItem[] = [];
      let schedule: StudyScheduleSlot[] = DEFAULT_STUDY_WORKSPACE.schedule;
      let whiteboardStrokes: WhiteboardStroke[] = [];
      try { if (d.todosJson) todos = JSON.parse(d.todosJson); } catch {}
      try { if (d.flashcardsJson) flashcards = JSON.parse(d.flashcardsJson); } catch {}
      try { if (d.scheduleJson) schedule = JSON.parse(d.scheduleJson); } catch {}
      try { if (d.whiteboardJson) whiteboardStrokes = JSON.parse(d.whiteboardJson); } catch {}

      onUpdate({
        workspaceId: 'study',
        pomodoro: d.pomodoro || DEFAULT_STUDY_WORKSPACE.pomodoro,
        examCountdown: d.examCountdown,
        notes: d.notes || '',
        todos,
        flashcards,
        schedule,
        whiteboardStrokes,
        updatedByUid: d.updatedByUid || 'unknown',
        updatedAtMs: tsToMs(d.updatedAt),
      });
    },
    (error) => {
      if (!isOfflineUnavailableError(error)) {
        console.warn('StudyWorkspace snapshot warning:', path, error);
      }
    },
  );
}

export async function saveStudyWorkspace(
  parentType: 'chats' | 'groups',
  parentId: string,
  myUid: string,
  workspace: StudyWorkspaceData,
): Promise<void> {
  const safeParent = makeSafeFirestoreId(parentId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `${parentType}/${safeParent}/workspace/study`;
  const ref = doc(db, parentType, safeParent, 'workspace', 'study');

  const todosJson = JSON.stringify(workspace.todos || []).slice(0, 25000);
  const flashcardsJson = JSON.stringify(workspace.flashcards || []).slice(0, 35000);
  const scheduleJson = JSON.stringify(workspace.schedule || []).slice(0, 10000);
  const whiteboardJson = JSON.stringify(workspace.whiteboardStrokes || []).slice(0, 150000);
  const notes = (workspace.notes || '').slice(0, 15000);

  const sharedFields: Record<string, unknown> = {
    pomodoro: workspace.pomodoro,
    notes,
    todosJson,
    flashcardsJson,
    scheduleJson,
    whiteboardJson,
    updatedByUid: safeUid,
    updatedAt: serverTimestamp(),
  };
  if (workspace.examCountdown) {
    sharedFields.examCountdown = {
      title: workspace.examCountdown.title.slice(0, 100),
      targetDateMs: Number(workspace.examCountdown.targetDateMs),
    };
  }

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        workspaceId: 'study',
        ...sharedFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, sharedFields);
    }
  } catch (error) {
    if (!isOfflineUnavailableError(error)) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

// --- WebRTC Call Signaling via Firestore (Zero Paid Servers) ---

export async function startCallInFirestore(params: {
  callId: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  fromAvatar?: string;
  callType: 'voice' | 'video';
}): Promise<FirestoreCallSession> {
  const safeCallId = makeSafeFirestoreId(params.callId);
  const safeFrom = makeSafeFirestoreId(params.fromUid);
  const safeTo = makeSafeFirestoreId(params.toUid);
  const safeName = (params.fromName || 'متصل').trim().slice(0, 80);
  const safeAvatar = await compressAvatarToFit(params.fromAvatar || '');
  const participants = [safeFrom, safeTo];

  const path = `calls/${safeCallId}`;
  try {
    const callData: Record<string, unknown> = {
      callId: safeCallId,
      fromUid: safeFrom,
      toUid: safeTo,
      fromName: safeName,
      participants,
      callType: params.callType,
      status: 'ringing',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (safeAvatar) callData.fromAvatar = safeAvatar;

    await setDoc(doc(db, 'calls', safeCallId), callData);
    return {
      callId: safeCallId,
      fromUid: safeFrom,
      toUid: safeTo,
      fromName: safeName,
      fromAvatar: safeAvatar,
      participants,
      callType: params.callType,
      status: 'ringing',
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function answerCallInFirestore(callId: string): Promise<void> {
  const safeCallId = makeSafeFirestoreId(callId);
  const path = `calls/${safeCallId}`;
  try {
    const snap = await getDoc(doc(db, 'calls', safeCallId));
    if (!snap.exists() || snap.data()?.status === 'ended') return;
    await updateDoc(doc(db, 'calls', safeCallId), {
      status: 'connected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function endCallInFirestore(callId: string): Promise<void> {
  const safeCallId = makeSafeFirestoreId(callId);
  const path = `calls/${safeCallId}`;
  try {
    const snap = await getDoc(doc(db, 'calls', safeCallId));
    if (!snap.exists() || snap.data()?.status === 'ended') return;
    await updateDoc(doc(db, 'calls', safeCallId), {
      status: 'ended',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function postCallOfferInFirestore(
  callId: string,
  offer: RTCSessionDescriptionInit,
): Promise<void> {
  const safeCallId = makeSafeFirestoreId(callId);
  const path = `calls/${safeCallId}`;
  try {
    const snap = await getDoc(doc(db, 'calls', safeCallId));
    if (!snap.exists() || snap.data()?.status === 'ended') return;
    await updateDoc(doc(db, 'calls', safeCallId), {
      offer: {
        type: offer.type,
        sdp: (offer.sdp || '').slice(0, 32000),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function postCallAnswerInFirestore(
  callId: string,
  answer: RTCSessionDescriptionInit,
): Promise<void> {
  const safeCallId = makeSafeFirestoreId(callId);
  const path = `calls/${safeCallId}`;
  try {
    const snap = await getDoc(doc(db, 'calls', safeCallId));
    if (!snap.exists() || snap.data()?.status === 'ended') return;
    await updateDoc(doc(db, 'calls', safeCallId), {
      answer: {
        type: answer.type,
        sdp: (answer.sdp || '').slice(0, 32000),
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function postCallCandidateInFirestore(
  callId: string,
  senderUid: string,
  participants: string[],
  candidate: RTCIceCandidateInit,
): Promise<void> {
  const safeCallId = makeSafeFirestoreId(callId);
  const safeSender = makeSafeFirestoreId(senderUid);
  const candidateId = makeSafeFirestoreId(`ice_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `calls/${safeCallId}/candidates/${candidateId}`;

  try {
    const callSnap = await getDoc(doc(db, 'calls', safeCallId));
    if (!callSnap.exists() || callSnap.data()?.status === 'ended') return;
    const callParticipants = Array.isArray(callSnap.data()?.participants)
      ? callSnap.data()?.participants
      : participants;

    const candMap: Record<string, unknown> = {
      candidate: (candidate.candidate || '').slice(0, 4096),
    };
    if (candidate.sdpMid != null) candMap.sdpMid = String(candidate.sdpMid).slice(0, 64);
    if (typeof candidate.sdpMLineIndex === 'number') {
      candMap.sdpMLineIndex = candidate.sdpMLineIndex;
    }
    if ((candidate as { usernameFragment?: string | null }).usernameFragment != null) {
      candMap.usernameFragment = String(
        (candidate as { usernameFragment?: string | null }).usernameFragment,
      ).slice(0, 128);
    }

    await setDoc(doc(db, 'calls', safeCallId, 'candidates', candidateId), {
      candidateId,
      senderUid: safeSender,
      participants: callParticipants,
      candidate: candMap,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserCalls(
  myUid: string,
  onCalls: (calls: FirestoreCallSession[]) => void,
): Unsubscribe {
  const safeUid = makeSafeFirestoreId(myUid);
  const path = 'calls';
  const q = query(
    collection(db, path),
    where('participants', 'array-contains', safeUid),
    limit(20),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: FirestoreCallSession[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          callId: data.callId || d.id,
          fromUid: data.fromUid,
          toUid: data.toUid,
          fromName: data.fromName || 'متصل',
          fromAvatar: data.fromAvatar || '',
          participants: Array.isArray(data.participants) ? data.participants : [],
          callType: data.callType === 'video' ? 'video' : 'voice',
          status: data.status || 'ended',
          offer: data.offer,
          answer: data.answer,
          createdAtMs: tsToMs(data.createdAt),
          updatedAtMs: tsToMs(data.updatedAt),
        };
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onCalls(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeCallCandidates(
  callId: string,
  myUid: string,
  onCandidates: (candidates: FirestoreIceCandidate[]) => void,
): Unsubscribe {
  const safeCallId = makeSafeFirestoreId(callId);
  const safeUid = makeSafeFirestoreId(myUid);
  const path = `calls/${safeCallId}/candidates`;
  const q = query(
    collection(db, 'calls', safeCallId, 'candidates'),
    where('participants', 'array-contains', safeUid),
    limit(120),
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: FirestoreIceCandidate[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          candidateId: data.candidateId || d.id,
          senderUid: data.senderUid,
          candidate: data.candidate,
          createdAtMs: tsToMs(data.createdAt),
        };
      });
      list.sort((a, b) => a.createdAtMs - b.createdAtMs);
      onCandidates(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}
