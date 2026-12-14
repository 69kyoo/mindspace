// Everything that changes state goes through here; components only call actions.
import * as S from './state.js';
import { mergeMessage, removeMessage } from '../lib/messageList.js';
import { takePendingInvite } from '../lib/pendingInvite.js';
import { authErrorMessage } from '../lib/authErrors.js';

let api;
let loginUrl = 'index.html';
let unsubscribe = null;
let subscribedOnce = false;

export const getApi = () => api;

export function init(apiImpl, opts = {}) {
  api = apiImpl;
  loginUrl = opts.loginUrl ?? loginUrl;
}

const setRoomMessages = (roomId, fn) => {
  S.messagesByRoom.value = { ...S.messagesByRoom.value, [roomId]: fn(S.messagesByRoom.value[roomId] ?? []) };
};

export async function boot() {
  try {
    const session = await api.session();
    if (!session) return location.replace(loginUrl);
    let me = await api.me();
    if (!me.role) {
      const pending = takePendingInvite(localStorage);
      if (pending) {
        try {
          await api.redeemInvite(pending);
          me = await api.me();
        } catch (err) {
          S.notice.value = authErrorMessage(err);
        }
      }
    }
    S.me.value = me;
    if (!me.role) {
      S.phase.value = 'invite';
      return;
    }
    await enterChat();
  } catch (err) {
    S.notice.value = authErrorMessage(err);
    S.phase.value = 'error';
  }
}

export async function redeem(code) {
  await api.redeemInvite(code);
  S.me.value = await api.me();
  S.notice.value = '';
  await enterChat();
}

async function enterChat() {
  const [rooms, profiles] = await Promise.all([api.listRooms(), api.profiles()]);
  S.rooms.value = rooms;
  S.profiles.value = profiles;
  unsubscribe?.();
  unsubscribe = api.subscribe({
    onMessage: applyMessage,
    onMessageDelete: dropMessage,
    onRoom: applyRoom,
    onStatus,
  });
  S.phase.value = 'chat';
  const fromHash = new URLSearchParams(location.hash.slice(1)).get('r');
  const first = rooms.find((r) => r.id === fromHash) ?? rooms[0];
  if (first) openRoom(first.id);
}

function onStatus(status) {
  if (status === 'SUBSCRIBED') {
    if (subscribedOnce && S.currentRoomId.value) loadLatest(S.currentRoomId.value); // catch up after a drop
    subscribedOnce = true;
    if (S.notice.value === OFFLINE) S.notice.value = '';
  } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
    if (subscribedOnce) S.notice.value = OFFLINE;
  }
}
const OFFLINE = 'Megszakadt a kapcsolat. Újracsatlakozás…';

export function openRoom(id) {
  S.currentRoomId.value = id;
  S.drawerOpen.value = false;
  S.threadParentId.value = null;
  history.replaceState(null, '', `#r=${id}`);
  if (!S.messagesByRoom.value[id]) loadLatest(id);
}

export async function loadLatest(roomId) {
  try {
    const list = await api.listMessages(roomId, { limit: 50 });
    const had = S.messagesByRoom.value[roomId];
    setRoomMessages(roomId, (cur) => list.reduce(mergeMessage, cur));
    if (!had) S.olderLeft.value = { ...S.olderLeft.value, [roomId]: list.length === 50 };
  } catch (err) {
    S.notice.value = authErrorMessage(err);
  }
}

export async function loadOlder(roomId) {
  const cur = S.messagesByRoom.value[roomId] ?? [];
  if (!cur.length) return;
  const list = await api.listMessages(roomId, { before: cur[0].id, limit: 50 });
  setRoomMessages(roomId, (c) => list.reduce(mergeMessage, c));
  S.olderLeft.value = { ...S.olderLeft.value, [roomId]: list.length === 50 };
}

export async function send(body, { parentId = null, imagePath = null } = {}) {
  const roomId = S.currentRoomId.value;
  const msg = await api.sendMessage({ roomId, body, parentId, imagePath });
  applyMessage(msg);
  return msg;
}

export function applyMessage(msg) {
  if (!S.profiles.value.has(msg.user_id)) refreshProfiles();
  if (msg.parent_id == null) {
    if (S.messagesByRoom.value[msg.room_id]) setRoomMessages(msg.room_id, (cur) => mergeMessage(cur, msg));
  } else if (S.threadParentId.value === msg.parent_id) {
    S.threadMessages.value = mergeMessage(S.threadMessages.value, msg);
  }
}

function dropMessage(id) {
  const next = {};
  for (const [roomId, list] of Object.entries(S.messagesByRoom.value)) next[roomId] = removeMessage(list, id);
  S.messagesByRoom.value = next;
  S.threadMessages.value = removeMessage(S.threadMessages.value, id);
}

let profilesInFlight = null;
export function refreshProfiles() {
  profilesInFlight ??= api.profiles()
    .then((p) => { S.profiles.value = p; })
    .catch(() => {})
    .finally(() => { profilesInFlight = null; });
  return profilesInFlight;
}

function applyRoom({ type, room }) {
  if (type === 'DELETE') {
    S.rooms.value = S.rooms.value.filter((r) => r.id !== room.id);
    if (S.currentRoomId.value === room.id && S.rooms.value[0]) openRoom(S.rooms.value[0].id);
  } else if (!S.rooms.value.some((r) => r.id === room.id)) {
    S.rooms.value = [...S.rooms.value, room];
  }
}

export async function createRoom(name) {
  const room = await api.createRoom(name);
  applyRoom({ type: 'INSERT', room });
  openRoom(room.id);
}

export async function deleteRoom(id) {
  await api.deleteRoom(id);
  applyRoom({ type: 'DELETE', room: { id } });
}

export async function signOut() {
  unsubscribe?.();
  await api.signOut();
  location.replace(loginUrl);
}
