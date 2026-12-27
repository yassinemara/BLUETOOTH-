import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email'),
  phone: text('phone').unique(),
  name: text('name').notNull(),
  avatar: text('avatar'),
  recoveryCode: text('recovery_code'),
  lastSeen: bigint('last_seen', { mode: 'number' }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const groups = pgTable('groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  avatar: text('avatar'),
  creatorPhone: text('creator_phone').notNull(),
  members: jsonb('members').$type<string[]>().notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const messages = pgTable('messages', {
  id: text('id').primaryKey(),
  chatId: text('chat_id').notNull(),
  senderPhone: text('sender_phone').notNull(),
  senderName: text('sender_name'),
  receiver: text('receiver').notNull(),
  text: text('text').notNull(),
  timestampLabel: text('timestamp_label').notNull(),
  mediaUrl: text('media_url'),
  mediaType: text('media_type'),
  isGroup: boolean('is_group').default(false).notNull(),
  isEdited: boolean('is_edited').default(false).notNull(),
  serverTimestamp: bigint('server_timestamp', { mode: 'number' }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const calls = pgTable('calls', {
  id: text('id').primaryKey(),
  fromPhone: text('from_phone').notNull(),
  toPhone: text('to_phone').notNull(),
  fromName: text('from_name'),
  fromAvatar: text('from_avatar'),
  callType: text('call_type').notNull(),
  status: text('status').notNull(),
  offerSdp: jsonb('offer_sdp').$type<Record<string, unknown> | null>(),
  answerSdp: jsonb('answer_sdp').$type<Record<string, unknown> | null>(),
  iceCandidates: jsonb('ice_candidates').$type<Array<{ from: string; candidate: unknown }>>(),
  serverTimestamp: bigint('server_timestamp', { mode: 'number' }).notNull(),
  acceptedAt: bigint('accepted_at', { mode: 'number' }),
  createdAt: timestamp('created_at').defaultNow(),
});

export const musicTracks = pgTable('music_tracks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  prompt: text('prompt').notNull(),
  model: text('model').notNull(),
  lyrics: text('lyrics'),
  mimeType: text('mime_type'),
  audioDataUrl: text('audio_data_url').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  musicTracks: many(musicTracks),
}));

export const musicTracksRelations = relations(musicTracks, ({ one }) => ({
  author: one(users, {
    fields: [musicTracks.userId],
    references: [users.id],
  }),
}));
