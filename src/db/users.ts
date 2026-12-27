import { and, asc, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { calls, groups, messages, musicTracks, users } from './schema.ts';

const DEFAULT_AVATAR =
  'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80';
const DEFAULT_GROUP_AVATAR =
  'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=150&q=80';

function generateRecoveryCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function getOrCreateUser(
  uid: string,
  email: string | null | undefined,
  name?: string | null,
  avatar?: string | null,
) {
  try {
    const cleanEmail = (email || '').trim();
    const fallbackName = (name || cleanEmail.split('@')[0] || 'مستخدم جديد').trim();
    const result = await db
      .insert(users)
      .values({
        uid,
        email: cleanEmail,
        name: fallbackName,
        avatar: avatar || DEFAULT_AVATAR,
        recoveryCode: generateRecoveryCode(),
        lastSeen: Date.now(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: cleanEmail,
          lastSeen: Date.now(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in getUserByUid:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserByPhone(phone: string) {
  try {
    const cleanPhone = phone.trim();
    const rows = await db.select().from(users).where(eq(users.phone, cleanPhone)).limit(1);
    if (!rows[0]) return null;
    if (!rows[0].recoveryCode) {
      const updated = await db
        .update(users)
        .set({ recoveryCode: generateRecoveryCode() })
        .where(eq(users.id, rows[0].id))
        .returning();
      return updated[0] || rows[0];
    }
    return rows[0];
  } catch (error) {
    console.error('Database query failed in getUserByPhone:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserByRecoveryCode(recoveryCode: string) {
  try {
    const cleanCode = recoveryCode.trim();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.recoveryCode, cleanCode))
      .limit(1);
    return rows[0] || null;
  } catch (error) {
    console.error('Database query failed in getUserByRecoveryCode:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function registerUserProfile(params: {
  uid: string;
  email: string;
  phone: string;
  name: string;
  avatar?: string;
  recoveryCode?: string;
}) {
  try {
    const cleanPhone = params.phone.trim();
    const cleanName = params.name.trim();
    const cleanAvatar = (params.avatar || DEFAULT_AVATAR).trim();
    const reqCode = params.recoveryCode ? params.recoveryCode.trim() : undefined;

    // Check case-insensitive duplicate name belonging to another phone
    const dupRows = await db
      .select()
      .from(users)
      .where(sql`lower(${users.name}) = lower(${cleanName})`)
      .limit(5);

    const conflict = dupRows.find((u) => u.phone && u.phone !== cleanPhone && u.uid !== params.uid);
    if (conflict) {
      return { conflictError: 'USERNAME_TAKEN' as const };
    }

    // Prevent claiming a phone number already bound to a different Firebase uid unless recoveryCode matches
    const phoneOwner = await db
      .select()
      .from(users)
      .where(eq(users.phone, cleanPhone))
      .limit(1);

    if (phoneOwner[0] && phoneOwner[0].uid !== params.uid) {
      if (!reqCode || phoneOwner[0].recoveryCode !== reqCode) {
        return { conflictError: 'PHONE_OWNED_BY_OTHER' as const };
      }
      // Transfer recovery ownership cleanly
      const updatedOwner = await db
        .update(users)
        .set({
          uid: params.uid,
          email: params.email,
          name: cleanName,
          avatar: cleanAvatar,
          lastSeen: Date.now(),
        })
        .where(eq(users.id, phoneOwner[0].id))
        .returning();
      return { user: updatedOwner[0], restored: true };
    }

    const existingUidUser = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    const finalCode =
      existingUidUser[0]?.recoveryCode || reqCode || generateRecoveryCode();

    const upserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        phone: cleanPhone,
        name: cleanName,
        avatar: cleanAvatar,
        recoveryCode: finalCode,
        lastSeen: Date.now(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: params.email,
          phone: cleanPhone,
          name: cleanName,
          avatar: cleanAvatar,
          recoveryCode: finalCode,
          lastSeen: Date.now(),
        },
      })
      .returning();

    return { user: upserted[0], restored: false };
  } catch (error) {
    console.error('Database query failed in registerUserProfile:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function touchUserLastSeen(uid: string, phone?: string) {
  try {
    const now = Date.now();
    await db
      .update(users)
      .set({ lastSeen: now, ...(phone ? { phone: phone.trim() } : {}) })
      .where(eq(users.uid, uid));
    return now;
  } catch (error) {
    console.error('Database query failed in touchUserLastSeen:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listUsers() {
  try {
    const rows = await db
      .select({
        phone: users.phone,
        name: users.name,
        avatar: users.avatar,
        lastSeen: users.lastSeen,
      })
      .from(users)
      .orderBy(desc(users.lastSeen));

    return rows.filter((u) => Boolean(u.phone));
  } catch (error) {
    console.error('Database query failed in listUsers:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getGroupsForPhone(phone: string) {
  try {
    const cleanPhone = phone.trim();
    const allGroups = await db.select().from(groups).orderBy(desc(groups.createdAt));
    return allGroups.filter(
      (g) => Array.isArray(g.members) && g.members.includes(cleanPhone),
    );
  } catch (error) {
    console.error('Database query failed in getGroupsForPhone:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createGroupRecord(params: {
  name: string;
  creatorPhone: string;
  members: string[];
  avatar?: string;
}) {
  try {
    const cleanCreator = params.creatorPhone.trim();
    const memberSet = Array.from(
      new Set([...params.members.map((m) => m.trim()).filter(Boolean), cleanCreator]),
    );
    const id = `group_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const inserted = await db
      .insert(groups)
      .values({
        id,
        name: params.name.trim(),
        creatorPhone: cleanCreator,
        members: memberSet,
        avatar: params.avatar || DEFAULT_GROUP_AVATAR,
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database query failed in createGroupRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteOrLeaveGroupRecord(groupId: string, actorPhone: string) {
  try {
    const cleanPhone = actorPhone.trim();
    const rows = await db.select().from(groups).where(eq(groups.id, groupId)).limit(1);
    const group = rows[0];
    if (!group) return { found: false as const };

    const isMember = Array.isArray(group.members) && group.members.includes(cleanPhone);
    if (group.creatorPhone !== cleanPhone && !isMember) {
      return { found: true as const, forbidden: true as const };
    }

    if (group.creatorPhone === cleanPhone) {
      await db.delete(groups).where(eq(groups.id, groupId));
    } else {
      const nextMembers = (group.members || []).filter((m) => m !== cleanPhone);
      if (nextMembers.length === 0) {
        await db.delete(groups).where(eq(groups.id, groupId));
      } else {
        await db
          .update(groups)
          .set({ members: nextMembers })
          .where(eq(groups.id, groupId));
      }
    }
    return { found: true as const, forbidden: false as const };
  } catch (error) {
    console.error('Database query failed in deleteOrLeaveGroupRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getMessagesForUser(
  phone: string,
  myGroupIds: string[],
  lastSyncMs: number,
) {
  try {
    const cleanPhone = phone.trim();
    const participantConditions = [
      eq(messages.senderPhone, cleanPhone),
      eq(messages.receiver, cleanPhone),
    ];

    if (myGroupIds.length > 0) {
      participantConditions.push(
        and(eq(messages.isGroup, true), inArray(messages.receiver, myGroupIds))!,
      );
    }

    const filterExpr =
      lastSyncMs > 0
        ? and(or(...participantConditions), gt(messages.serverTimestamp, lastSyncMs))
        : or(...participantConditions);

    const rows = await db
      .select()
      .from(messages)
      .where(filterExpr)
      .orderBy(asc(messages.serverTimestamp));

    return rows.map((m) => ({
      id: m.id,
      chatId: m.chatId,
      sender: m.senderPhone,
      senderName: m.senderName || undefined,
      receiver: m.receiver,
      text: m.text,
      timestamp: m.timestampLabel,
      mediaUrl: m.mediaUrl || undefined,
      mediaType: m.mediaType || undefined,
      isGroup: m.isGroup,
      isEdited: m.isEdited,
      serverTimestamp: m.serverTimestamp,
    }));
  } catch (error) {
    console.error('Database query failed in getMessagesForUser:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function insertMessageRecord(params: {
  id?: string;
  senderPhone: string;
  senderName?: string;
  receiver: string;
  text: string;
  mediaUrl?: string;
  mediaType?: string;
  isGroup: boolean;
}) {
  try {
    const cleanSender = params.senderPhone.trim();
    const cleanReceiver = params.receiver.trim();
    const now = Date.now();
    const id =
      params.id || `msg_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const chatId = params.isGroup
      ? cleanReceiver
      : [cleanSender, cleanReceiver].sort().join('__');
    const timestampLabel = new Date().toLocaleTimeString('ar-EG', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });

    const inserted = await db
      .insert(messages)
      .values({
        id,
        chatId,
        senderPhone: cleanSender,
        senderName: params.senderName?.trim() || null,
        receiver: cleanReceiver,
        text: params.text || '',
        timestampLabel,
        mediaUrl: params.mediaUrl || null,
        mediaType: params.mediaType || null,
        isGroup: !!params.isGroup,
        isEdited: false,
        serverTimestamp: now,
      })
      .onConflictDoUpdate({
        target: messages.id,
        set: {
          text: params.text || '',
          serverTimestamp: now,
        },
      })
      .returning();

    const m = inserted[0];
    return {
      id: m.id,
      chatId: m.chatId,
      sender: m.senderPhone,
      senderName: m.senderName || undefined,
      receiver: m.receiver,
      text: m.text,
      timestamp: m.timestampLabel,
      mediaUrl: m.mediaUrl || undefined,
      mediaType: m.mediaType || undefined,
      isGroup: m.isGroup,
      isEdited: m.isEdited,
      serverTimestamp: m.serverTimestamp,
    };
  } catch (error) {
    console.error('Database query failed in insertMessageRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function editMessageRecord(
  messageId: string,
  actorPhone: string,
  newText: string,
) {
  try {
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);
    const existing = rows[0];
    if (!existing) return { found: false as const };
    if (existing.senderPhone !== actorPhone.trim()) {
      return { found: true as const, forbidden: true as const };
    }

    await db
      .update(messages)
      .set({
        text: newText,
        isEdited: true,
        serverTimestamp: Date.now(),
      })
      .where(eq(messages.id, messageId));

    return { found: true as const, forbidden: false as const };
  } catch (error) {
    console.error('Database query failed in editMessageRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function deleteMessageRecord(messageId: string, actorPhone: string) {
  try {
    const cleanPhone = actorPhone.trim();
    const rows = await db
      .select()
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);
    const existing = rows[0];
    if (!existing) return { found: false as const };
    if (existing.senderPhone !== cleanPhone && existing.receiver !== cleanPhone) {
      return { found: true as const, forbidden: true as const };
    }

    await db.delete(messages).where(eq(messages.id, messageId));
    return { found: true as const, forbidden: false as const };
  } catch (error) {
    console.error('Database query failed in deleteMessageRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getActiveCallsForUser(phone: string) {
  try {
    const cleanPhone = phone.trim();
    const rows = await db
      .select()
      .from(calls)
      .where(
        and(
          or(eq(calls.fromPhone, cleanPhone), eq(calls.toPhone, cleanPhone)),
          sql`${calls.status} <> 'ended'`,
        ),
      )
      .orderBy(desc(calls.serverTimestamp));

    return rows.map((c) => ({
      id: c.id,
      from: c.fromPhone,
      to: c.toPhone,
      type: c.callType,
      fromName: c.fromName || 'مستخدم غير معروف',
      fromAvatar: c.fromAvatar || DEFAULT_AVATAR,
      status: c.status,
      offerSdp: c.offerSdp || null,
      answerSdp: c.answerSdp || null,
      iceCandidates: c.iceCandidates || [],
      timestamp: c.serverTimestamp,
      serverTimestamp: c.serverTimestamp,
      acceptedAt: c.acceptedAt || undefined,
    }));
  } catch (error) {
    console.error('Database query failed in getActiveCallsForUser:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function startCallRecord(params: {
  fromPhone: string;
  toPhone: string;
  type?: string;
  fromName?: string;
  fromAvatar?: string;
  offerSdp?: Record<string, unknown> | null;
}) {
  try {
    const cleanFrom = params.fromPhone.trim();
    const cleanTo = params.toPhone.trim();
    const now = Date.now();

    // End any previous active calls involving either participant
    await db
      .delete(calls)
      .where(
        or(
          eq(calls.fromPhone, cleanFrom),
          eq(calls.toPhone, cleanFrom),
          eq(calls.fromPhone, cleanTo),
          eq(calls.toPhone, cleanTo),
        ),
      );

    const id = `call_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const inserted = await db
      .insert(calls)
      .values({
        id,
        fromPhone: cleanFrom,
        toPhone: cleanTo,
        callType: params.type || 'voice',
        fromName: params.fromName || 'مستخدم غير معروف',
        fromAvatar: params.fromAvatar || DEFAULT_AVATAR,
        status: 'ringing',
        offerSdp: params.offerSdp || null,
        answerSdp: null,
        iceCandidates: [],
        serverTimestamp: now,
      })
      .returning();

    const c = inserted[0];
    return {
      id: c.id,
      from: c.fromPhone,
      to: c.toPhone,
      type: c.callType,
      fromName: c.fromName,
      fromAvatar: c.fromAvatar,
      status: c.status,
      offerSdp: c.offerSdp,
      answerSdp: c.answerSdp,
      iceCandidates: c.iceCandidates || [],
      timestamp: c.serverTimestamp,
      serverTimestamp: c.serverTimestamp,
    };
  } catch (error) {
    console.error('Database query failed in startCallRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function answerCallRecord(callId: string, actorPhone: string) {
  try {
    const cleanPhone = actorPhone.trim();
    const rows = await db.select().from(calls).where(eq(calls.id, callId)).limit(1);
    const existing = rows[0];
    if (!existing) return { found: false as const };
    if (existing.toPhone !== cleanPhone && existing.fromPhone !== cleanPhone) {
      return { found: true as const, forbidden: true as const };
    }

    const now = Date.now();
    const updated = await db
      .update(calls)
      .set({
        status: 'connected',
        acceptedAt: now,
        serverTimestamp: now,
      })
      .where(eq(calls.id, callId))
      .returning();

    const c = updated[0];
    return {
      found: true as const,
      forbidden: false as const,
      call: {
        id: c.id,
        from: c.fromPhone,
        to: c.toPhone,
        type: c.callType,
        fromName: c.fromName,
        fromAvatar: c.fromAvatar,
        status: c.status,
        offerSdp: c.offerSdp,
        answerSdp: c.answerSdp,
        iceCandidates: c.iceCandidates || [],
        acceptedAt: c.acceptedAt,
        serverTimestamp: c.serverTimestamp,
      },
    };
  } catch (error) {
    console.error('Database query failed in answerCallRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateCallSignalRecord(params: {
  callId: string;
  actorPhone: string;
  offerSdp?: Record<string, unknown> | null;
  answerSdp?: Record<string, unknown> | null;
  iceCandidate?: unknown;
}) {
  try {
    const cleanPhone = params.actorPhone.trim();
    const rows = await db
      .select()
      .from(calls)
      .where(eq(calls.id, params.callId))
      .limit(1);
    const existing = rows[0];
    if (!existing) return { found: false as const };
    if (existing.fromPhone !== cleanPhone && existing.toPhone !== cleanPhone) {
      return { found: true as const, forbidden: true as const };
    }

    const nextCandidates = Array.isArray(existing.iceCandidates)
      ? [...existing.iceCandidates]
      : [];
    if (params.iceCandidate) {
      nextCandidates.push({ from: cleanPhone, candidate: params.iceCandidate });
    }

    const updated = await db
      .update(calls)
      .set({
        ...(params.offerSdp !== undefined ? { offerSdp: params.offerSdp } : {}),
        ...(params.answerSdp !== undefined ? { answerSdp: params.answerSdp } : {}),
        iceCandidates: nextCandidates.slice(-40),
        serverTimestamp: Date.now(),
      })
      .where(eq(calls.id, params.callId))
      .returning();

    return { found: true as const, forbidden: false as const, call: updated[0] };
  } catch (error) {
    console.error('Database query failed in updateCallSignalRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function endCallRecord(callId: string, actorPhone: string) {
  try {
    const cleanPhone = actorPhone.trim();
    const rows = await db.select().from(calls).where(eq(calls.id, callId)).limit(1);
    const existing = rows[0];
    if (!existing) return { found: false as const };
    if (existing.fromPhone !== cleanPhone && existing.toPhone !== cleanPhone) {
      return { found: true as const, forbidden: true as const };
    }

    await db.delete(calls).where(eq(calls.id, callId));
    return { found: true as const, forbidden: false as const, call: existing };
  } catch (error) {
    console.error('Database query failed in endCallRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function saveMusicTrackRecord(params: {
  userId: number;
  prompt: string;
  model: string;
  lyrics: string;
  mimeType: string;
  audioDataUrl: string;
}) {
  try {
    const inserted = await db
      .insert(musicTracks)
      .values({
        userId: params.userId,
        prompt: params.prompt,
        model: params.model,
        lyrics: params.lyrics,
        mimeType: params.mimeType,
        audioDataUrl: params.audioDataUrl,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database query failed in saveMusicTrackRecord:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listUserMusicTracks(uid: string) {
  try {
    const rows = await db
      .select({
        id: musicTracks.id,
        prompt: musicTracks.prompt,
        model: musicTracks.model,
        lyrics: musicTracks.lyrics,
        mimeType: musicTracks.mimeType,
        audioDataUrl: musicTracks.audioDataUrl,
        createdAt: musicTracks.createdAt,
      })
      .from(musicTracks)
      .innerJoin(users, eq(musicTracks.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(musicTracks.createdAt))
      .limit(20);

    return rows;
  } catch (error) {
    console.error('Database query failed in listUserMusicTracks:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
