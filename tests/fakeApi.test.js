import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeApi } from '../assets/js/forum/fakeApi.js';
import { normalizeInviteCode } from '../assets/js/lib/inviteCode.js';

const firstRoom = async (api) => (await api.listRooms())[0];

test('seeded room pages the latest 50, then older pages by id', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  assert.equal(room.name, 'általános');
  const page = await api.listMessages(room.id, { limit: 50 });
  assert.deepEqual([page[0].id, page.at(-1).id, page.length], [71, 120, 50]);
  const older = await api.listMessages(room.id, { before: 71, limit: 50 });
  assert.deepEqual([older[0].id, older.at(-1).id, older.length], [21, 70, 50]);
});

test('main list holds top-level messages; parentId lists a thread', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const parent = await api.sendMessage({ roomId: room.id, body: 'szál' });
  await api.sendMessage({ roomId: room.id, body: 'válasz', parentId: parent.id });
  const main = await api.listMessages(room.id, { limit: 5 });
  assert.ok(main.every((m) => m.parent_id === null));
  const thread = await api.listMessages(room.id, { parentId: parent.id });
  assert.deepEqual(thread.map((m) => m.body), ['válasz']);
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

test('createRoom validates and rejects duplicates', async () => {
  const api = createFakeApi();
  await assert.rejects(api.createRoom('x'), { code: 'room_invalid' });
  await assert.rejects(api.createRoom('Általános'), { code: 'room_taken' });
  const r = await api.createRoom('  filmek ');
  assert.equal(r.name, 'filmek');
});

test('deleteMessage: no replies → gone; with replies → placeholder, replies stay', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const lone = await api.sendMessage({ roomId: room.id, body: 'egyedül' });
  const removed = [];
  api.subscribe({ onMessageDelete: (id) => removed.push(id) });
  await api.deleteMessage(lone.id);
  assert.deepEqual(removed, [lone.id]);
  assert.ok(!(await api.listMessages(room.id, { limit: 200 })).some((m) => m.id === lone.id));

  const parent = await api.sendMessage({ roomId: room.id, body: 'szülő', imagePath: 'x/y/z.png' });
  const reply = await api.sendMessage({ roomId: room.id, body: 'válasz', parentId: parent.id });
  const path = await api.deleteMessage(parent.id);
  assert.equal(path, 'x/y/z.png');
  const kept = (await api.listMessages(room.id, { limit: 200 })).find((m) => m.id === parent.id);
  assert.deepEqual([kept.deleted, kept.body, kept.image_path], [true, '', null]);
  assert.equal((await api.listMessages(room.id, { parentId: parent.id }))[0].id, reply.id);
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

test('replyCounts counts replies for the given parents', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const p = await api.sendMessage({ roomId: room.id, body: 'kérdés' });
  await api.sendMessage({ roomId: room.id, body: 'a', parentId: p.id });
  await api.sendMessage({ roomId: room.id, body: 'b', parentId: p.id });
  const counts = await api.replyCounts([p.id, 1]);
  assert.equal(counts.get(p.id), 2);
  assert.equal(counts.get(1), undefined);
});

test('uploadImage validates type and size, returns a path in my folder', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  await assert.rejects(api.uploadImage(room.id, { type: 'application/pdf', size: 10 }), { code: 'image_invalid' });
  const path = await api.uploadImage(room.id, { type: 'image/png', size: 100, name: 'a.png' });
  assert.match(path, new RegExp(`^${room.id}/u-kyoo/[0-9a-f-]{36}\\.png$`));
});

test('unread: after markRead only new top-level messages from others count', async () => {
  const api = createFakeApi();
  const room = await firstRoom(api);
  const latest = (await api.listMessages(room.id, { limit: 1 }))[0];
  await api.markRead(room.id, latest.id);
  assert.equal((await api.unreadCounts()).get(room.id) ?? 0, 0);
  api.simulateIncoming(room.id, 'u-bence', 'új');
  await api.sendMessage({ roomId: room.id, body: 'saját' });
  const parent = latest.id;
  api.simulateIncoming(room.id, 'u-anna', 'szálban', parent);
  assert.equal((await api.unreadCounts()).get(room.id), 1);
});

test('presence reports who is online and relays typing', async () => {
  const api = createFakeApi();
  const synced = [];
  const typing = [];
  const p = api.presence({ onSync: (list) => synced.push(list), onTyping: (t) => typing.push(t) });
  assert.ok(synced.at(-1).some((u) => u.id === 'u-kyoo'));
  api.simulateTyping('r-zene', 'u-anna');
  assert.deepEqual(typing.at(-1), { roomId: 'r-zene', userId: 'u-anna' });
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

test('createInvite returns a valid code listed as active; revoke marks it', async () => {
  const api = createFakeApi();
  const code = await api.createInvite();
  assert.equal(normalizeInviteCode(code), code);
  let row = (await api.myInvites()).find((i) => i.code === code);
  assert.deepEqual([row.used_by_name, row.revoked_at], [null, null]);
  await api.revokeInvite(code);
  row = (await api.myInvites()).find((i) => i.code === code);
  assert.ok(row.revoked_at);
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
