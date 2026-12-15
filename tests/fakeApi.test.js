import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeApi } from '../assets/js/forum/fakeApi.js';
import { normalizeInviteCode } from '../assets/js/lib/inviteCode.js';

const firstRoom = async (api) => (await api.listRooms())[0];

test('seeded room pages the latest 50, then older pages by id', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  assert.equal(room.name, 'Fő chat');
  const page = await api.listMessages(room.id, { limit: 50 });
  assert.deepEqual([page[0].id, page.at(-1).id, page.length], [71, 120, 50]);
  const older = await api.listMessages(room.id, { before: 71, limit: 50 });
  assert.deepEqual([older[0].id, older.at(-1).id, older.length], [21, 70, 50]);
});

test('a reply points at any message in the room and stays in the main list', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const q = await api.sendMessage({ roomId: room.id, body: 'kérdés' });
  const a = await api.sendMessage({ roomId: room.id, body: 'válasz', replyTo: q.id });
  const b = await api.sendMessage({ roomId: room.id, body: 'válasz a válaszra', replyTo: a.id });
  assert.deepEqual([a.reply_to, b.reply_to], [q.id, a.id]);
  const main = await api.listMessages(room.id, { limit: 3 });
  assert.deepEqual(main.map((m) => m.body), ['kérdés', 'válasz', 'válasz a válaszra']);
  await assert.rejects(api.sendMessage({ roomId: room.id, body: 'x', replyTo: 424242 }), { code: 'invalid_reply' });
  assert.equal((await api.getMessage(q.id)).body, 'kérdés');
  assert.equal(await api.getMessage(99999), null);
});

test('sendMessage notifies subscribers and is authored by me', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const seen = [];
  const off = api.subscribe({ onMessage: (m) => seen.push(m) });
  const me = await api.me();
  const msg = await api.sendMessage({ roomId: room.id, body: 'helló' });
  assert.equal(msg.user_id, me.id);
  assert.deepEqual(seen.map((m) => m.body), ['helló']);
  off();
  await api.sendMessage({ roomId: room.id, body: 'csend' });
  assert.equal(seen.length, 1);
});

test('non-member demo has no role and sees nothing until redeeming', async () => {
  const api = createFakeApi({ member: false });
  assert.equal((await api.me()).role, null);
  await assert.rejects(api.listRooms(), { code: 'not_member' });
  await assert.rejects(api.redeemInvite('nope'), { code: 'invite_invalid' });
  await api.redeemInvite('ABCD-2345');
  assert.equal((await api.me()).role, 'member');
});

test('there is one main chat: no rooms to create or delete', async () => {
  const api = createFakeApi();
  const rooms = await api.listRooms();
  assert.deepEqual(rooms.map((r) => r.name), ['Fő chat']);
  assert.equal(api.createRoom, undefined);
  assert.equal(api.deleteRoom, undefined);
});

test('profile edits validate names and pictures', async () => {
  const api = createFakeApi();
  await assert.rejects(api.updateProfile({ username: 'BENCE' }), { code: 'username_taken' });
  await assert.rejects(api.updateProfile({ username: 'kyoo', avatarUrl: 'https://evil.example/x.png' }), { code: 'avatar_invalid' });
  await api.updateProfile({ username: 'Kyoo_2' });
  assert.equal((await api.me()).username, 'Kyoo_2');
});

test('deleteMessage: nobody replied → gone; replied to → placeholder, replies stay', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const lone = await api.sendMessage({ roomId: room.id, body: 'egyedül' });
  const removed = [];
  api.subscribe({ onMessageDelete: (id) => removed.push(id) });
  await api.deleteMessage(lone.id);
  assert.deepEqual(removed, [lone.id]);
  assert.ok(!(await api.listMessages(room.id, { limit: 200 })).some((m) => m.id === lone.id));

  const orig = await api.sendMessage({ roomId: room.id, body: 'eredeti', imagePath: 'x/y/z.png' });
  const reply = await api.sendMessage({ roomId: room.id, body: 'válasz', replyTo: orig.id });
  const path = await api.deleteMessage(orig.id);
  assert.equal(path, 'x/y/z.png');
  const list = await api.listMessages(room.id, { limit: 200 });
  const kept = list.find((m) => m.id === orig.id);
  assert.deepEqual([kept.deleted, kept.body, kept.image_path], [true, '', null]);
  assert.equal(list.find((m) => m.id === reply.id).reply_to, orig.id);
});

test("cannot delete someone else's message unless admin", async () => {
  const guest = createFakeApi({ member: false });
  await guest.redeemInvite('ABCD-2345');
  const room = (await guest.listRooms())[0];
  const theirs = (await guest.listMessages(room.id, { limit: 1 }))[0];
  await assert.rejects(guest.deleteMessage(theirs.id), { code: 'not_allowed' });
});

test('editMessage changes body and sets edited_at; only own', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const m = await api.sendMessage({ roomId: room.id, body: 'elírás' });
  const e = await api.editMessage(m.id, 'javítva');
  assert.equal(e.body, 'javítva');
  assert.ok(e.edited_at);
  const other = (await api.listMessages(room.id, { limit: 3 })).find((x) => x.user_id !== 'u-kyoo');
  await assert.rejects(api.editMessage(other.id, 'x'), { code: 'not_allowed' });
});

test('reactions: idempotent add, remove own, listed per message', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const m = await api.sendMessage({ roomId: room.id, body: 'reagálj' });
  await api.react(m.id, '👍');
  await api.react(m.id, '👍');
  let rows = await api.listReactions([m.id]);
  assert.equal(rows.filter((r) => r.emoji === '👍').length, 1);
  await api.unreact(m.id, '👍');
  rows = await api.listReactions([m.id]);
  assert.equal(rows.length, 0);
  await assert.rejects(api.react(m.id, '💩'), { code: 'check' });
});

test('uploadImage validates type and size, returns a path in my folder', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  await assert.rejects(api.uploadImage(room.id, { type: 'application/pdf', size: 10 }), { code: 'image_invalid' });
  const path = await api.uploadImage(room.id, { type: 'image/png', size: 100, name: 'a.png' });
  assert.match(path, new RegExp(`^${room.id}/u-kyoo/[0-9a-f-]{36}\\.png$`));
});

test('unread: after markRead only new messages from others count, replies included', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const latest = (await api.listMessages(room.id, { limit: 1 }))[0];
  await api.markRead(room.id, latest.id);
  assert.equal((await api.unreadCounts()).get(room.id) ?? 0, 0);
  api.simulateIncoming(room.id, 'u-bence', 'új');
  await api.sendMessage({ roomId: room.id, body: 'saját' });
  api.simulateIncoming(room.id, 'u-anna', 'válasz', latest.id);
  assert.equal((await api.unreadCounts()).get(room.id), 2);
});

test('presence reports who is online and relays typing', async () => {
  const api = createFakeApi();
  const synced = [];
  const typing = [];
  const p = api.presence({ onSync: (list) => synced.push(list), onTyping: (t) => typing.push(t) });
  assert.ok(synced.at(-1).some((u) => u.id === 'u-kyoo'));
  api.simulateTyping('r-fo', 'u-anna');
  assert.deepEqual(typing.at(-1), { roomId: 'r-fo', userId: 'u-anna' });
  p.leave();
});

test('updateProfile validates the name and refuses a taken one (case-insensitive)', async () => {
  const api = createFakeApi();
  await assert.rejects(api.updateProfile({ username: 'a b' }), { code: 'username_invalid' });
  await assert.rejects(api.updateProfile({ username: 'BENCE' }), { code: 'username_taken' });
  await assert.rejects(api.updateProfile({ username: 'kyoo', avatarUrl: 'https://evil.example/x.png' }), { code: 'avatar_invalid' });
  await api.updateProfile({ username: 'Kyoo_2' });
  assert.equal((await api.me()).username, 'Kyoo_2');
});

test('an admin code never expires: listed as active with no end date; revoke marks it', async () => {
  const api = createFakeApi();
  const code = await api.createInvite();
  assert.equal(normalizeInviteCode(code), code);
  let row = (await api.myInvites()).find((i) => i.code === code);
  assert.deepEqual([row.used_by_name, row.revoked_at, row.expires_at], [null, null, null]);
  // a code made two weeks ago still works
  assert.equal((await api.myInvites()).find((i) => i.code === 'KYOO-RG7P').expires_at, null);
  await api.revokeInvite(code);
  row = (await api.myInvites()).find((i) => i.code === code);
  assert.ok(row.revoked_at);
});

test('only admins make, see and revoke invite codes', async () => {
  const api = createFakeApi({ member: false });
  await api.redeemInvite('ABCD-2345');
  await assert.rejects(api.createInvite(), { code: 'not_allowed' });
  await assert.rejects(api.myInvites(), { code: 'not_allowed' });
  await assert.rejects(api.revokeInvite('BENC-2345'), { code: 'not_allowed' });
});

test('a redeemed membership lasts until a ban, however much time passes', async () => {
  let t = new Date('2026-12-15T12:00:00Z');
  const api = createFakeApi({ member: false, now: () => t });
  await api.redeemInvite('ABCD-2345');
  t = new Date('2027-06-15T12:00:00Z');
  assert.equal((await api.me()).role, 'member');
  assert.equal((await api.listRooms()).length, 1);
});

test('admins pin and unpin messages; everyone lists the pins, newest pin first', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const seen = [];
  api.subscribe({ onMessage: (m) => seen.push(m) });
  const [a, b] = await api.listMessages(room.id, { limit: 2 });
  await api.pinMessage(a.id, true);
  await api.pinMessage(b.id, true);
  assert.ok(seen.at(-1).pinned_at);
  assert.deepEqual((await api.listPinned(room.id)).map((m) => m.id), [b.id, a.id, 7]); // 7: the seeded welcome
  await api.pinMessage(b.id, false);
  assert.deepEqual((await api.listPinned(room.id)).map((m) => m.id), [a.id, 7]);
  assert.equal(seen.at(-1).pinned_at, null);

  const guest = createFakeApi({ member: false });
  await guest.redeemInvite('ABCD-2345');
  await assert.rejects(guest.pinMessage(a.id, true), { code: 'not_allowed' });
});

test('searchMessages finds text case-insensitively, newest first, skips deleted and short queries', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const m = await api.sendMessage({ roomId: room.id, body: 'A Nagy Kaland holnap' });
  const gone = await api.sendMessage({ roomId: room.id, body: 'nagy kaland, törlendő' });
  await api.deleteMessage(gone.id);
  const hits = await api.searchMessages(room.id, 'nagy kaland');
  assert.deepEqual(hits.map((h) => h.id), [m.id]);
  assert.deepEqual(await api.searchMessages(room.id, ' n '), []);
  const many = await api.searchMessages(room.id, 'ki jön');
  assert.ok(many.length > 1 && many.every((h, i) => i === 0 || h.id < many[i - 1].id));
});

test('getMessagesAround loads the page that holds an old message', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const page = await api.listMessages(room.id, { around: 5, limit: 50 });
  assert.ok(page.some((m) => m.id === 5));
  assert.ok(page.every((m, i) => i === 0 || m.id > page[i - 1].id));
});

test('kick bans the member and revokes their codes; unban lifts the ban', async () => {
  const api = createFakeApi();
  await api.kickMember('u-bence');
  let row = (await api.adminOverview()).find((r) => r.user_id === 'u-bence');
  assert.deepEqual([row.banned, row.role], [true, null]);
  assert.ok((await api.myInvites()).filter((i) => i.created_by_name === 'bence').every((i) => i.revoked_at || i.used_at));
  await assert.rejects(api.kickMember('u-kyoo'), { code: 'not_allowed' });
  await api.unbanMember('u-bence');
  // Like the SQL: neither member nor banned → no longer listed (they can rejoin with a new code).
  assert.equal((await api.adminOverview()).find((r) => r.user_id === 'u-bence'), undefined);
});

test('updateCard stores a valid card and bio, refuses unknown values and long bios', async () => {
  const api = createFakeApi();
  await api.updateCard({ bio: 'szia', card: { effect: 'aurora', frame: 'orbit', name: 'glow', tint: 'ice', featured: ['founder'], tagline: 'itt vagyok' } });
  const me = (await api.profiles()).get('u-kyoo');
  assert.equal(me.bio, 'szia');
  assert.deepEqual(me.card, { effect: 'aurora', frame: 'orbit', name: 'glow', tint: 'ice', featured: ['founder'], tagline: 'itt vagyok' });
  await assert.rejects(api.updateCard({ bio: '', card: { effect: 'tűzijáték' } }), { code: 'card_invalid' });
  await assert.rejects(api.updateCard({ bio: 'x'.repeat(161), card: {} }), { code: 'bio_too_long' });
});

test('profile changes reach subscribers', async () => {
  const api = createFakeApi();
  const seen = [];
  api.subscribe({ onProfile: (p) => seen.push(p) });
  await api.updateCard({ bio: 'új', card: {} });
  assert.equal(seen.at(-1).bio, 'új');
});

test('memberStats counts messages, reactions from others, used invites, replies and join order', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const before = (await api.memberStats()).get('u-bence');
  const m = (await api.listMessages(room.id, { limit: 10 })).find((x) => x.user_id === 'u-bence');
  await api.react(m.id, '🔥');
  const stats = await api.memberStats();
  const bence = stats.get('u-bence');
  assert.equal(bence.reactions_received, before.reactions_received + 1);
  assert.equal(bence.invites_used, 1);
  assert.equal(bence.rooms_created, undefined);
  await api.sendMessage({ roomId: room.id, body: 'erre', replyTo: m.id });
  assert.equal((await api.memberStats()).get('u-kyoo').replies_given, stats.get('u-kyoo').replies_given + 1);
  assert.ok(bence.messages >= 40);
  assert.equal(stats.get('u-kyoo').role, 'admin');
  assert.deepEqual([...stats.values()].map((s) => s.join_rank).sort(), [1, 2, 3]);
});
