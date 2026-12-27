/**
 * Phase 0 Security TDD Test Suite for Firestore Security Rules.
 * Verifies that all "Dirty Dozen" adversarial payloads return PERMISSION_DENIED.
 * Run against Firebase Emulator Suite when rules-unit-testing is active.
 */

export interface DirtyDozenTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: { uid: string; email_verified: boolean };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unverified email user writing /users/{uid}',
    collectionPath: 'users/attacker_uid',
    operation: 'create',
    actor: { uid: 'attacker_uid', email_verified: false },
    payload: {
      uid: 'attacker_uid',
      displayName: 'Unverified',
      phone: '+201000000000',
      phoneHash: 'a'.repeat(64),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-user PII read on /users/{victim_uid}',
    collectionPath: 'users/victim_uid',
    operation: 'get',
    actor: { uid: 'attacker_uid', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Collection list scraping on /phoneLookup',
    collectionPath: 'phoneLookup',
    operation: 'list',
    actor: { uid: 'attacker_uid', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing senderUid in /chats/{chatId}/messages',
    collectionPath: 'chats/userA__attacker_uid/messages/msg_spoof',
    operation: 'create',
    actor: { uid: 'attacker_uid', email_verified: true },
    payload: {
      messageId: 'msg_spoof',
      chatId: 'userA__attacker_uid',
      senderUid: 'userA',
      senderName: 'Victim',
      participants: ['userA', 'attacker_uid'],
      text: 'Spoofed message',
      mediaType: 'none',
      isEdited: false,
      deleted: false,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow ghost field injection on message create',
    collectionPath: 'chats/userA__attacker_uid/messages/msg_ghost',
    operation: 'create',
    actor: { uid: 'attacker_uid', email_verified: true },
    payload: {
      messageId: 'msg_ghost',
      chatId: 'userA__attacker_uid',
      senderUid: 'attacker_uid',
      senderName: 'Attacker',
      participants: ['userA', 'attacker_uid'],
      text: 'Hello',
      mediaType: 'none',
      isEdited: false,
      deleted: false,
      isVerified: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Client timestamp forgery instead of request.time',
    collectionPath: 'chats/userA__attacker_uid',
    operation: 'create',
    actor: { uid: 'attacker_uid', email_verified: true },
    payload: {
      chatId: 'userA__attacker_uid',
      participants: ['attacker_uid', 'userA'],
      lastMessage: 'Hi',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID poisoning with oversized invalid document ID',
    collectionPath: `chats/${'x'.repeat(250)}`,
    operation: 'create',
    actor: { uid: 'attacker_uid', email_verified: true },
    payload: {
      chatId: 'x'.repeat(250),
      participants: ['attacker_uid', 'userA'],
      lastMessage: '',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Oversized Base64 media payload exceeding 380KB cap',
    collectionPath: 'chats/userA__attacker_uid/messages/msg_big',
    operation: 'create',
    actor: { uid: 'attacker_uid', email_verified: true },
    payload: {
      messageId: 'msg_big',
      chatId: 'userA__attacker_uid',
      senderUid: 'attacker_uid',
      senderName: 'Attacker',
      participants: ['userA', 'attacker_uid'],
      text: '',
      mediaDataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(450000),
      mediaType: 'image',
      isEdited: false,
      deleted: false,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Outsider reading private chat messages',
    collectionPath: 'chats/userA__userB/messages',
    operation: 'list',
    actor: { uid: 'outsider_uid', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Non-creator tampering with group creatorUid',
    collectionPath: 'groups/grp_1',
    operation: 'update',
    actor: { uid: 'member_uid', email_verified: true },
    payload: {
      creatorUid: 'member_uid',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Resurrecting ended WebRTC call session',
    collectionPath: 'calls/call_ended',
    operation: 'update',
    actor: { uid: 'attacker_uid', email_verified: true },
    payload: {
      status: 'connected',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket list query on /chats without participant constraint',
    collectionPath: 'chats',
    operation: 'list',
    actor: { uid: 'attacker_uid', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Outsider writing StudyWorkspace or exceeding whiteboard size cap',
    collectionPath: 'chats/userA__userB/workspace/study',
    operation: 'create',
    actor: { uid: 'outsider_uid', email_verified: true },
    payload: {
      workspaceId: 'study',
      updatedByUid: 'outsider_uid',
      whiteboardJson: 'x'.repeat(160000),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'Non-sender attempting to alter another user message text',
    collectionPath: 'chats/userA__userB/messages/msg_1',
    operation: 'update',
    actor: { uid: 'userB', email_verified: true },
    payload: {
      text: 'Tampered text',
      isEdited: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
];
