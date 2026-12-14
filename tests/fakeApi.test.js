import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeApi } from '../assets/js/forum/fakeApi.js';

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
