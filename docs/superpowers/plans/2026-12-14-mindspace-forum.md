# Mindspace Forum Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the lobby with a complete invite-only live chat forum (rooms, threads, reactions, mentions, images, presence, profiles, admin) on the existing static GitHub Pages + Supabase site.

**Architecture:** Security lives in Postgres (`supabase/forum.sql`: tables, RLS, `security definer` RPCs, storage and realtime policies) — the browser is untrusted. The client is a no-build Preact + htm + signals app (`assets/js/forum/`) talking to Supabase only through one module (`api.js`), which also has an in-memory fake (`?demo`) so the UI can be checked in a browser without real credentials. Pure logic sits in `assets/js/lib/` and is unit-tested with `node --test`; the database is tested by a scripted suite against the live project with throwaway users.

**Tech Stack:** Preact 11.3.0, htm 3.1.1, @preact/signals 2.12.0 (esm.sh, `?external=preact`), @supabase/supabase-js 2.120.0, Postgres/RLS, Supabase Realtime (postgres_changes, presence, broadcast on private channels), Supabase Storage, Node 24 test runner.

**Spec:** `docs/superpowers/specs/2026-12-14-mindspace-forum-design.md` (builds on `2026-12-14-mindspace-login-design.md`)

## Global Constraints

- Everything free (Supabase free tier, GitHub Pages). No build step; relative paths; site root is `https://mindspace.richardatkari.hu/`.
- All UI text Hungarian. Look: black `#000`, Geist, thin UI, faint brain in the background (reuse `startBrain(canvas, { budget: 9000 })`).
- **Every data access requires membership**, enforced in Postgres (RLS / RPC checks), never only in the UI. Non-member and banned accounts read and write nothing except their own profile row and the invite RPCs.
- The project has no automatic table grants: every table/function needs explicit `grant`s.
- Invite code: single use, valid **7 days**, any member can create; admin sees who invited whom, can revoke.
- Kick: membership removed, account **banned** (cannot redeem again until unbanned), their unused codes revoked, their messages stay.
- Delete message: no replies → row gone (reactions + image file too); has replies → placeholder "Az üzenetet törölték", body and image really removed, replies stay.
- Avatar: only own storage path or `https://cdn.discordapp.com/…`, validated server-side.
- Username rule unchanged: `^[\p{L}\p{N}_-]{3,20}$`, unique case-insensitively.
- Never commit secrets; test credentials live only in the scratchpad.

## Review Focus

1. A non-member or kicked user calling the REST/Realtime/Storage APIs directly gets nothing (Task 2 backend tests: `outsider sees no rooms/messages/profiles/files`, `kicked member loses access and cannot redeem`).
2. Two tabs / two users: a message, edit, delete or reaction appears in the other without reload, and a message never shows twice (Task 1 `mergeMessage` dedupe test — the sender's own insert and its realtime echo merge into one; Task 2 backend test `realtime publication contains messages, reactions, rooms`; Task 8 live check with two signed-in tabs done by the user).
3. Long room (1000+ messages) on a phone: only the latest page loads, older pages on scroll-up, no duplicates at the seam (Task 1 `mergeMessage` sorted-insert test; Task 4 `api.listMessages(roomId, { before })` paging test in the fake).
4. Redeeming an expired / used / revoked / malformed code → specific Hungarian message, no membership (Task 2 backend tests; Task 1 `normalizeInviteCode` tests).
5. Discord sign-up with a code typed before the redirect → code redeemed automatically after return (Task 3 `pendingInvite` storage test; Task 4 InviteGate auto-redeem in demo).

---

### Task 1: Pure chat logic

**Files:**
- Create: `assets/js/lib/inviteCode.js`, `assets/js/lib/messageText.js`, `assets/js/lib/messageList.js`, `assets/js/lib/time.js`, `assets/js/lib/reactions.js`, `assets/js/lib/upload.js`, `assets/js/lib/roomName.js`
- Test: `tests/inviteCode.test.js`, `tests/messageText.test.js`, `tests/messageList.test.js`, `tests/time.test.js`, `tests/reactions.test.js`, `tests/upload.test.js`, `tests/roomName.test.js`

**Interfaces (Produces):**
- `normalizeInviteCode(input: string): string|null` — uppercases, strips spaces/dashes; alphabet is `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no I, L, O, 0, 1); returns `XXXX-XXXX` or `null`. The server generates codes from the same alphabet and stores them in the `XXXX-XXXX` form.
- `parseMessage(text: string, knownUsernames: string[]): Array<{type:'text'|'mention'|'link', value:string}>` — `@name` is a mention only if `name` (case-insensitive) is known; `https?://…` is a link.
- `mentions(text: string, username: string): boolean`
- `mergeMessage(list: Msg[], msg: Msg): Msg[]` — returns new array sorted by `id` ascending, replacing an existing item with the same `id`.
- `removeMessage(list: Msg[], id: number): Msg[]`
- `replyCounts(list: Msg[]): Map<number, number>` (parent_id → count of all replies, including deleted placeholders)
- `formatTime(iso: string, now: Date): string` — same day `"20:14"`, previous day `"tegnap 20:14"`, otherwise `"2026. 12. 10. 20:14"` (Europe/Budapest).
- `EMOJI: string[]` = `['👍','❤️','😂','😮','😢','🔥']`; `summarizeReactions(rows: {emoji,user_id}[], myId: string): {emoji,count,mine}[]` in `EMOJI` order, zero counts omitted.
- `validateUpload(file: {type:string,size:number}): string|null` — allowed `image/png, image/jpeg, image/gif, image/webp`, max `5 * 1024 * 1024`; messages `'Csak kép küldhető (PNG, JPG, GIF, WEBP).'`, `'A kép legfeljebb 5 MB lehet.'`
- `validateRoomName(name: string): string|null` — trimmed, 2–24 chars, `^[\p{L}\p{N} _-]+$`u; messages `'A szoba neve 2–24 karakter legyen.'`, `'Csak betűk, számok, szóköz, _ és - használható.'`

- [ ] **Step 1: Write failing tests** — at least: `normalizeInviteCode(' abcd efgh ') === 'ABCD-EFGH'`, `('ABCD-EFG') === null`, `('ABCD-EFG1') === null` (1 not in alphabet); `parseMessage('szia @Bence nézd https://x.hu', ['bence'])` → `[text 'szia ', mention 'Bence', text ' nézd ', link 'https://x.hu']`; `@nobody` stays text; `mergeMessage` inserts out-of-order ids sorted, replaces same id (edited body wins), never duplicates; `removeMessage` drops by id; `replyCounts` counts per parent; `formatTime` three cases with fixed `now`; `summarizeReactions` order/counts/mine; `validateUpload` rejects `application/pdf` and 6 MB, accepts 1 MB png; `validateRoomName` cases.
- [ ] **Step 2: Run `npm test`** — Expected: new tests FAIL (modules missing), old 18 PASS.
- [ ] **Step 3: Implement the seven modules** (no DOM, no imports from Supabase/Preact).
- [ ] **Step 4: Run `npm test`** — Expected: all PASS.
- [ ] **Step 5: Commit** `feat(forum): pure chat logic`

### Task 2: Database — membership, invites, chat tables, storage, realtime

**Files:**
- Create: `supabase/forum.sql` (idempotent; run after `schema.sql`), `tests/backend/forum.backend.mjs` (not part of `npm test`; run manually with env `MS_ADMIN_EMAIL`, `MS_ADMIN_PASSWORD` for a throwaway test admin)

**Interfaces (Produces, SQL):**
- Tables: `members(user_id uuid pk → auth.users on delete cascade, role text check in ('admin','member') default 'member', invited_by uuid, joined_at timestamptz default now())`; `banned(user_id uuid pk, banned_at)`; `invites(code text pk, created_by uuid not null, created_at, expires_at default now()+interval '7 days', used_by uuid, used_at, revoked_at)`; `rooms(id uuid pk default gen_random_uuid(), name text not null, created_by uuid, created_at)` + unique `lower(name)`; `messages(id bigint generated always as identity pk, room_id uuid → rooms on delete cascade, user_id uuid not null → profiles(id), parent_id bigint → messages(id) on delete cascade, body text not null default '' check (char_length(body) <= 4000), image_path text, created_at timestamptz default now(), edited_at timestamptz, deleted boolean default false)`; `reactions(message_id bigint → messages on delete cascade, user_id uuid, emoji text check (emoji in (…EMOJI…)), pk(message_id,user_id,emoji))`; `room_reads(user_id uuid, room_id uuid → rooms on delete cascade, last_read_id bigint default 0, pk(user_id, room_id))`.
- Helpers (`security definer`, `set search_path = ''`, `stable`): `is_member() boolean` (member and not banned), `is_admin() boolean`.
- RPCs (granted to `authenticated`; `check_invite` also to `anon`): `check_invite(code text) boolean`; `redeem_invite(code text) void` raising `invite_invalid` / `banned` / `already_member`; `create_invite() text` (member only; max 10 unused active per member, else `too_many_invites`); `revoke_invite(code text) void` (creator or admin); `kick_member(target uuid) void` (admin; not self); `unban_member(target uuid) void` (admin); `delete_message(id bigint) text` (owner or admin; returns the removed `image_path` or null; placeholder rule from Global Constraints); `update_profile(new_username text, new_avatar text) void` (member; username rule + uniqueness → `username_taken`; avatar rule); `mark_read(room uuid, last_id bigint) void`; `unread_counts() table(room_id uuid, unread int)` (top-level messages from others with id > last_read_id); `my_invites() table(code, created_at, expires_at, used_by_name, revoked_at)`; `admin_overview() table(user_id, username, role, invited_by_name, joined_at, banned)` (admin).
- RLS: `profiles` select → `id = auth.uid() or is_member()` (replace the old "signed-in users" policy); `rooms` select/insert member, delete admin; `messages` select member; insert member with `user_id = auth.uid()` and `deleted = false`; update only `body` (column grant) by owner when not deleted, trigger sets `edited_at`; no direct delete; `reactions` select member, insert/delete own; `members` select member; `invites` no direct access (RPCs only); `room_reads` own rows.
- Trigger: `handle_new_user` keeps working; avatar from Discord stays allowed.
- Storage: buckets `chat` and `avatars`, both private, `file_size_limit` 5 MB, mime `image/png,image/jpeg,image/gif,image/webp`. `chat` path `<room_id>/<user_id>/<uuid>.<ext>`: select member, insert member with folder[2] = uid, delete owner or admin. `avatars` path `<user_id>/<uuid>.<ext>`: select member, insert/delete own.
- Realtime: `alter publication supabase_realtime add table messages, reactions, rooms` (guarded); `realtime.messages` policies so only members can use private channels (select + insert for `authenticated` where `is_member()`).
- Bootstrap (separate block at the end): make `Richard` admin member; create room `általános` if none.

- [ ] **Step 1: Write `tests/backend/forum.backend.mjs`** with these checks (each prints PASS/FAIL): `outsider sees no rooms/messages/profiles of others`, `outsider cannot post`, `check_invite true for fresh code, false for junk`, `redeem with expired|used|revoked|malformed code fails with invite_invalid`, `redeem valid code → member, code marked used`, `member posts, edits own (edited_at set), cannot edit other's`, `member cannot delete other's, admin can`, `delete without replies removes row`, `delete with replies leaves placeholder (deleted=true, body='', image_path null)`, `reactions: add, duplicate ignored, remove own only`, `update_profile rejects bad name / taken name / foreign avatar URL, accepts own path and cdn.discordapp.com`, `kicked member loses access, codes revoked, cannot redeem again; unban allows redeem`, `unread_counts counts others' top-level messages after mark_read`, `storage: outsider cannot read chat file, member can`, `realtime publication contains messages, reactions, rooms`. Users: the test admin plus throwaway `mindspace-test-*@example.com` users with random passwords; prints a cleanup SQL line at the end.
- [ ] **Step 2: Create the test admin and run** — sign up the test admin from the script (`--bootstrap` flag prints its id), make it admin via the SQL editor, run the suite. Expected: FAIL (tables missing).
- [ ] **Step 3: Write `supabase/forum.sql`** per the Interfaces above.
- [ ] **Step 4: Apply** via the dashboard SQL editor; run the suite. Expected: all PASS.
- [ ] **Step 5: Clean up** test users (`delete from auth.users where email like 'mindspace-test-%@example.com'`) and their storage objects; commit `feat(forum): database, invites, storage and realtime policies`.

### Task 3: Login page — invite code

**Files:**
- Create: `assets/js/lib/pendingInvite.js`; Test: `tests/pendingInvite.test.js`
- Modify: `index.html` (field `Meghívókód` on the register tab, also shown under the Discord button on the register tab), `assets/js/auth.js`, `assets/js/lib/authErrors.js` (+ codes `invite_invalid` → `'Ez a meghívókód érvénytelen vagy lejárt.'`, `banned` → `'Ezt a fiókot kitiltották.'`, `already_member` → `'Már tag vagy.'`, `too_many_invites` → `'Túl sok aktív meghívód van. Vond vissza a régieket.'`), `tests/authErrors.test.js`

**Interfaces:**
- Produces: `savePendingInvite(storage, code: string): void`, `takePendingInvite(storage): string|null` (returns and removes; ignores entries older than 7 days), key `'mindspace.pendingInvite'`.
- Consumes: `normalizeInviteCode` (Task 1), RPC `check_invite` (Task 2).

- [ ] **Step 1: Failing tests** — `pendingInvite` round-trip with a fake storage object, take removes it, stale entry → null; new authErrors codes.
- [ ] **Step 2: `npm test`** — FAIL.
- [ ] **Step 3: Implement.** Register: validate code (normalize) → `rpc('check_invite')` false → `invite_invalid` message on the code field; else save pending code, then the existing signUp flow. Discord on register tab: if a code is filled and valid, save it before redirect. Login tab unchanged.
- [ ] **Step 4: `npm test`** PASS; browser check on localhost: register tab shows the code field, bad format shows the message without any network call.
- [ ] **Step 5: Commit** `feat(forum): invite code on registration`

### Task 4: Forum app shell, API layer, rooms and messages

**Files:**
- Create: `assets/js/forum/api.js` (real), `assets/js/forum/fakeApi.js` (demo), `assets/js/forum/state.js`, `assets/js/forum/app.js`, `assets/js/forum/components/{InviteGate,RoomList,MessageList,Message,Composer}.js`, `assets/css/chat.css`
- Modify: `forum.html` (import map gains preact/htm/signals; mounts `#app`), replace `assets/js/forum.js` with a 10-line entry that picks `api` or `fakeApi` (`?demo`) and renders `App`; delete `assets/css/forum.css`
- Test: `tests/fakeApi.test.js`

**Interfaces (Produces) — `api` and `fakeApi` expose the same async methods:**
`session(): {user}|null`, `me(): {id, username, avatar_url, role}|null` (null role = not a member), `isBanned(): boolean`, `redeemInvite(code)`, `listRooms(): Room[]`, `createRoom(name): Room`, `deleteRoom(id)`, `listMessages(roomId, {before?: number, parentId?: number, limit = 50}): Msg[]` (ascending), `sendMessage({roomId, body, parentId?, imagePath?}): Msg`, `editMessage(id, body)`, `deleteMessage(id)`, `react(id, emoji)`, `unreact(id, emoji)`, `listReactions(messageIds): Reaction[]`, `uploadImage(roomId, file): path`, `imageUrl(path): Promise<string>` (signed, cached 50 min), `profiles(): Map<id, Profile>`, `subscribe(handlers: {onMessage, onMessageDelete, onReaction, onRoom}): unsubscribe`, `presence({onSync, onTyping}): {typing(roomId), leave()}`, `unreadCounts(): Map<roomId, n>`, `markRead(roomId, lastId)`, `updateProfile(username, avatar)`, `uploadAvatar(file): path`, `createInvite(): code`, `myInvites()`, `revokeInvite(code)`, `adminOverview()`, `kick(userId)`, `unban(userId)`, `signOut()`. Errors are thrown as `{code, message}` so `authErrorMessage` can map them.
- `state.js` signals: `me, rooms, currentRoomId, messagesByRoom (Map<roomId, Msg[]>), threadParentId, profiles, reactionsByMessage, unread, online, typingByRoom`.

- [ ] **Step 1: Failing test** `tests/fakeApi.test.js`: fake seeded with 120 messages → `listMessages(room, {limit:50})` returns ids 71–120; `{before:71}` returns 21–70; `sendMessage` triggers `onMessage` subscribers; non-member `me().role === null`.
- [ ] **Step 2: `npm test`** — FAIL.
- [ ] **Step 3: Implement** `fakeApi.js` (in-memory, deterministic seed: rooms `általános`, `zene`, `játékok`; users kyoo/bence/anna), then `api.js` against Supabase (RPC/table names from Task 2; realtime channel `forum` private with postgres_changes on `messages`, `reactions`, `rooms`; separate private channel `presence` for presence + `typing` broadcast), `state.js`, `app.js` (states: loading → no session → redirect `index.html`; banned → "Ki lettél tiltva" + sign out; not member → `InviteGate` (auto-redeems `takePendingInvite`); member → chat layout), `RoomList` (unread badge, `+ új szoba` with `validateRoomName`), `MessageList` (latest 50, loads older on scroll to top keeping scroll position, groups consecutive messages by the same author within 5 minutes, day separators), `Message` (author, time via `formatTime`, `parseMessage` rendering, image), `Composer` (Enter sends, Shift+Enter newline, max 4000, disabled while sending).
- [ ] **Step 4: `npm test`** PASS; browser check `http://localhost:8080/forum.html?demo`: rooms list, messages render, sending appears, switching rooms, scroll-up loads older without jump, mobile (375 px) room drawer opens/closes, no console errors. `?demo&guest` shows InviteGate.
- [ ] **Step 5: Commit** `feat(forum): app shell, rooms and live messages`

### Task 5: Threads, reactions, mentions, images, edit/delete

**Files:**
- Create: `assets/js/forum/components/{ThreadPanel,ReactionBar,ImagePicker}.js`
- Modify: `Message.js`, `MessageList.js`, `Composer.js`, `app.js`, `chat.css`, `fakeApi.js`

**Interfaces:** consumes `api.*` from Task 4, `summarizeReactions`, `EMOJI`, `replyCounts`, `mentions`, `validateUpload`.

- [ ] **Step 1: Failing fakeApi tests** — `deleteMessage` on a message with replies leaves `{deleted:true, body:''}`, without replies removes it; `react` twice with same emoji is idempotent; `editMessage` sets `edited_at`.
- [ ] **Step 2: `npm test`** — FAIL.
- [ ] **Step 3: Implement.** Hover/long-press menu: Válasz szálban, reakció, Szerkesztés / Törlés (own; admin: Törlés on all) with confirm. Thread panel on the right (full screen on mobile) with parent + replies + its own composer; main list shows "↳ N válasz". Mentions of `me` highlighted (left border + tint). Image: 📎 button and paste/drop; preview; validate; upload then send; thumbnails max 320×240, click opens full size. Deleted placeholder text: "Az üzenetet törölték". "(szerkesztve)" label.
- [ ] **Step 4: `npm test`** PASS; browser check in `?demo`: open thread, reply, react, edit, delete both cases, mention highlight, image send.
- [ ] **Step 5: Commit** `feat(forum): threads, reactions, mentions, images, edit and delete`

### Task 6: Presence, typing, unread

**Files:** Create `assets/js/forum/components/OnlineList.js`; Modify `app.js`, `RoomList.js`, `Composer.js`, `fakeApi.js`, `chat.css`

- [ ] **Step 1: Failing fakeApi test** — `markRead(room, lastId)` then a new message from another user → `unreadCounts().get(room) === 1`; own messages never count.
- [ ] **Step 2: `npm test`** — FAIL.
- [ ] **Step 3: Implement.** Online list (sidebar bottom; on mobile inside the drawer) from presence; typing broadcast throttled to once per 2 s, shown "bence ír…" for 4 s; unread badge per room, cleared (and `markRead`) when the room is open and scrolled to bottom; document title `(3) mindspace`.
- [ ] **Step 4: `npm test`** PASS; browser check in `?demo` (the fake emits a scripted "bence ír…" and a message in another room): online list renders, typing line appears and clears, unread badge and tab title update.
- [ ] **Step 5: Commit** `feat(forum): presence, typing and unread counts`

### Task 7: Profile, invites, admin

**Files:** Create `assets/js/forum/components/{ProfileDialog,InvitesPanel,AdminPanel}.js`; Modify `app.js`, `fakeApi.js`, `chat.css`

- [ ] **Step 1: Failing fakeApi tests** — `updateProfile` rejects `'a b'` with `username_taken`/validation code, `createInvite` returns `XXXX-XXXX` that `normalizeInviteCode` accepts; `kick` makes `adminOverview` show banned.
- [ ] **Step 2: `npm test`** — FAIL.
- [ ] **Step 3: Implement.** Top bar: avatar + name → Profil (név, kép feltöltés, kijelentkezés). „Meghívók”: Új kód (copy button + share text "Gyere be a mindspace-be: https://mindspace.richardatkari.hu – kód: XXXX-XXXX"), list with status (aktív / felhasználva: név / lejárt / visszavonva), Visszavonás. Admin (role admin only): members table with who invited whom, Kitiltás / Visszaengedés; room delete is in RoomList for admin.
- [ ] **Step 4: `npm test`** PASS; browser check in `?demo` (demo user is admin).
- [ ] **Step 5: Commit** `feat(forum): profile, invites and admin panel`

### Task 8: Real-backend run, deploy, docs

- [ ] **Step 1:** Re-run `tests/backend/forum.backend.mjs` against live — all PASS; clean up.
- [ ] **Step 2:** Apply bootstrap block (Richard admin, room `általános`) — verify with `select * from members` / `rooms`.
- [ ] **Step 3:** Update `README.md` (forum features, `forum.sql`, invites, admin, `?demo`, backend test usage).
- [ ] **Step 4:** Push `main`; wait for Pages; open live `forum.html` without session → redirected to `index.html`; `?demo` works live; no console errors.
- [ ] **Step 5: Commit/push** `docs: forum README`.
