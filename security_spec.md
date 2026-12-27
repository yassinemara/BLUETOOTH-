# Security Specification — Zero-Cost Bluetooth WhatsApp (Firebase Spark Plan)

## 1. Data Invariants
1. **Owner-Only PII Isolation**: Raw emails, phone numbers, and recovery codes live solely in `/users/{userId}` and are readable/writable strictly by `request.auth.uid == userId` (`allow list: if false`). Peer discovery uses `/publicProfiles/{userId}` (non-PII `displayName`, `handle`, `avatar`, `isOnline`) and one-way SHA-256 `/phoneLookup/{phoneHash}` (`allow get` only, `allow list: if false`).
2. **Master Gate Relational Sync**:
   - `/chats/{chatId}/messages/{messageId}` requires the parent `/chats/{chatId}` document to exist and include `request.auth.uid` in `participants`.
   - `/groups/{groupId}/messages/{messageId}` requires `/groups/{groupId}/members/{request.auth.uid}` to exist, and `groupMemberUids` on the message must equal the parent group's `memberUids`.
   - `/calls/{callId}/candidates/{candidateId}` requires `/calls/{callId}` to exist, include `request.auth.uid` in `participants`, and not be in terminal state `'ended'`.
3. **Immutable Identity & Server Timestamps**: `uid`, `senderUid`, `creatorUid`, `fromUid`, `createdAt == request.time`, and `updatedAt == request.time` are strictly enforced by standalone `isValid*()` helpers and `diff().affectedKeys().hasOnly(...)` action branches.
4. **Terminal State Locking**: Once a `/calls/{callId}` document reaches `status == 'ended'`, all subsequent updates and ICE candidate writes are rejected.
5. **Payload Size & Spark Quota Guarding**: All IDs match `^[a-zA-Z0-9_\-]+$` (max 128 chars), Base64 `mediaDataUrl` is capped at `380000` chars (<=380KB), `avatar` at `200000` chars, and `participants` strictly `size() == 2` (`groupMemberUids.size() <= 25`).
6. **Participant-Scoped Interactive Mutations & Study Workspace**: Message updates by non-senders (e.g., `reactions`, `isPinned`/`pinnedByUid`, `pollJson`, `hiddenForUids`) are strictly isolated to their exact field sets (`hasOnly`). Shared `/chats/{chatId}/workspace/study` and `/groups/{groupId}/workspace/study` documents require parent membership, enforce `docId == 'study'`, and bound all JSON payloads (`whiteboardJson <= 150000`, `flashcardsJson <= 35000`, `todosJson <= 25000`, `notes <= 15000`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)
1. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting `setDoc` on `/users/{uid}`.
2. **PII Cross-User Read**: User B attempting `getDoc` on `/users/{userA_uid}` or `getDocs` on `/users`.
3. **Phone Lookup Scraping**: Any signed-in user attempting `getDocs` (`list`) on `/phoneLookup`.
4. **Identity Spoofing in Chat Message**: User B sending a message into `/chats/{chatId}/messages/{msgId}` with `senderUid: userA_uid`.
5. **Shadow / Ghost Field Injection**: User A creating a message with an extra undeclared field `{ isVerified: true }` or `{ isAdmin: true }`.
6. **Client Timestamp Forgery**: Creating a chat or message with `createdAt` set to a client-supplied timestamp instead of `serverTimestamp()` (`request.time`).
7. **ID Poisoning**: Creating `/chats/{malformed_1500_char_id}` or path ID containing `$` / `.` characters.
8. **Denial-of-Wallet Oversized Base64**: Sending a message with `mediaDataUrl` > 380,000 bytes (e.g. 950KB Base64 string).
9. **Unauthorized Chat Eavesdropping**: User C (not in `participants`) attempting `getDoc` or `list` on `/chats/{chatId_AB}/messages`.
10. **Group Privilege Escalation**: A `'member'` (non-creator/non-admin) attempting to overwrite `/groups/{groupId}` `creatorUid` or inject extra `memberUids`.
11. **Terminal Call Resurrection**: Updating `/calls/{callId}` from `status: 'ended'` back to `'connected'` or modifying `offer`/`answer` after hangup.
12. **Blanket List Query Bypass**: Querying `/chats` or `/calls` without filtering by `where('participants', 'array-contains', request.auth.uid)`.
13. **Study Workspace Non-Member Tampering / Oversized Whiteboard**: Outsider writing `/chats/{chatId}/workspace/study` or injecting `whiteboardJson > 150KB`.
14. **Cross-Sender Message Text Alteration**: Recipient attempting to alter `text` or `deleted` instead of only permitted `reactions`/`isPinned`/`pollJson`/`hiddenForUids`.
