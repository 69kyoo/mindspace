// Everything that changes state goes through here; components only call actions.
import * as S from './state.js';
import { mergeMessage, removeMessage, resyncLatest } from '../lib/messageList.js';
import { serverUnread } from '../lib/unread.js';
import { takePendingInvite } from '../lib/pendingInvite.js';
import { authErrorMessage } from '../lib/authErrors.js';
import { createBus, presenceChange } from '../lib/events.js';
import { mentions } from '../lib/messageText.js';

/** Announces what really happened (see lib/events.js); nothing here depends on who listens. */
export const bus = createBus();

let api;
let loginUrl = 'index.html';
let unsubscribe = null;
let subscribedOnce = false;
let presence = null;
const lastMarked = new Map();   // roomId → last id sent to markRead
const counted = new Set();      // message ids already counted as unread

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
    S.account.value = await api.account();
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
  S.account.value = await api.account();
}

async function enterChat() {
  const [rooms, profiles] = await Promise.all([api.listRooms(), api.profiles()]);
  S.rooms.value = rooms;
  S.profiles.value = profiles;
  unsubscribe?.();
  unsubscribe = api.subscribe({
    onMessage: applyMessage,
    onMessageDelete: dropMessage,
    onReaction: applyReaction,
    onRoom: applyRoom,
    onProfile: applyProfile,
    onStatus,
  });
  presence?.leave();
  presence = api.presence({
    me: S.me.value,
    onSync: (list) => {
      const change = presenceChange(S.online.value, list), first = !S.online.value.length;
      S.online.value = list;
      if (!first && (change.joined.length || change.left.length)) bus.emit('presence', change);
    },
    onTyping: showTyping,
  });
  refreshUnread();
  refreshStats();
  S.phase.value = 'chat';
  // one main chat: the first (and only) room
  if (rooms[0]) {
    openRoom(rooms[0].id);
    loadPins();
  }
}

export function loadPins() {
  const roomId = S.currentRoomId.value;
  if (!roomId) return;
  api.listPinned(roomId).then((list) => { S.pins.value = list; }).catch(() => {});
}

// A pin or unpin arrives as an ordinary message update.
function applyPin(msg) {
  const rest = S.pins.value.filter((m) => m.id !== msg.id);
  const on = msg.pinned_at && !msg.deleted && msg.room_id === S.currentRoomId.value;
  const next = on ? [...rest, msg] : rest;
  if (!on && rest.length === S.pins.value.length) return;
  if (on && rest.length === S.pins.value.length) bus.emit('pin', { msg });
  S.pins.value = next.sort((a, b) => b.pinned_at.localeCompare(a.pinned_at) || b.id - a.id);
}

export async function pin(msg, on) {
  applyMessage(await api.pinMessage(msg.id, on));
}

let searchSeq = 0;
export async function runSearch(query) {
  const seq = ++searchSeq;
  S.search.value = { ...S.search.value, query, busy: true };
  try {
    const results = await api.searchMessages(S.currentRoomId.value, query);
    if (seq === searchSeq) S.search.value = { ...S.search.value, results, busy: false };
  } catch (err) {
    if (seq === searchSeq) S.search.value = { ...S.search.value, results: [], busy: false };
    S.notice.value = authErrorMessage(err);
  }
}
export function openSearch(query = '') {
  S.search.value = { open: true, query, results: null, busy: false };
  if (query) runSearch(query);
}
export function closeSearch() {
  searchSeq++;
  S.search.value = { open: false, query: '', results: null, busy: false };
}

// Jumps to any message of the main chat: older pages load until it is on the page.
export async function goTo(id) {
  const roomId = S.currentRoomId.value;
  if (jumpTo(id)) return true;
  for (let i = 0; i < 60; i++) {
    const cur = S.messagesByRoom.value[roomId] ?? [];
    if (cur.some((m) => m.id === id)) break;
    if (!cur.length || cur[0].id < id || !S.olderLeft.value[roomId]) return false;
    await loadOlder(roomId);
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return jumpTo(id, { instant: true }); // far back: no long smooth ride through the history
}

function refreshUnread() {
  api.unreadCounts().then((u) => { S.unread.value = serverUnread(u, S.currentRoomId.value); }).catch(() => {});
}

// After a dropped connection (or a long sleep in a background tab): other rooms are forgotten and
// reload when opened, the open room catches up (or restarts if the gap is too big), badges refetch.
function resync() {
  const cur = S.currentRoomId.value;
  const keep = (obj) => (cur && cur in obj ? { [cur]: obj[cur] } : {});
  S.messagesByRoom.value = keep(S.messagesByRoom.value);
  S.olderLeft.value = keep(S.olderLeft.value);
  if (cur) loadLatest(cur, { resync: true });
  refreshUnread();
}

let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') hiddenAt = Date.now();
  else if (S.phase.value === 'chat' && hiddenAt && Date.now() - hiddenAt > 60_000) resync();
});

function onStatus(status) {
  if (status === 'SUBSCRIBED') {
    if (subscribedOnce) resync(); // catch up after a drop
    subscribedOnce = true;
    if (S.notice.value === OFFLINE) S.notice.value = '';
    bus.emit('status', { ok: true });
  } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
    if (subscribedOnce) { S.notice.value = OFFLINE; bus.emit('status', { ok: false }); }
  }
}
const OFFLINE = 'Megszakadt a kapcsolat. Újracsatlakozás…';

export function openRoom(id) {
  S.currentRoomId.value = id;
  S.drawerOpen.value = false;
  if (S.replyTo.value?.room_id !== id) S.replyTo.value = null;
  if (!S.messagesByRoom.value[id]) loadLatest(id);
}

// Called when the newest message of the open room is on screen.
export function seen(roomId) {
  const list = S.messagesByRoom.value[roomId];
  const last = list?.at(-1);
  if (!last || document.visibilityState !== 'visible') return;
  if ((S.unread.value.get(roomId) ?? 0) !== 0) S.unread.value = new Map(S.unread.value).set(roomId, 0);
  if ((lastMarked.get(roomId) ?? 0) >= last.id) return;
  lastMarked.set(roomId, last.id);
  api.markRead(roomId, last.id).catch(() => lastMarked.delete(roomId));
}

let lastTypingSent = 0;
export function typing() {
  const now = Date.now();
  if (now - lastTypingSent < 2000 || !S.currentRoomId.value) return;
  lastTypingSent = now;
  presence?.typing(S.currentRoomId.value);
}

const typingTimers = new Map();
function showTyping({ roomId, userId }) {
  if (userId === S.me.value?.id) return;
  const name = S.profiles.value.get(userId)?.username;
  if (!name) return;
  bus.emit('typing', { userId });
  const key = `${roomId}/${name}`;
  clearTimeout(typingTimers.get(key));
  const cur = S.typingByRoom.value[roomId] ?? [];
  if (!cur.includes(name)) S.typingByRoom.value = { ...S.typingByRoom.value, [roomId]: [...cur, name] };
  typingTimers.set(key, setTimeout(() => {
    S.typingByRoom.value = { ...S.typingByRoom.value, [roomId]: (S.typingByRoom.value[roomId] ?? []).filter((n) => n !== name) };
  }, 4000));
}

function countUnread(msg) {
  if (msg.deleted || msg.user_id === S.me.value?.id) return;
  if (counted.has(msg.id) || msg.id <= (lastMarked.get(msg.room_id) ?? 0)) return;
  const known = S.messagesByRoom.value[msg.room_id]?.some((m) => m.id === msg.id);
  if (known) return;
  counted.add(msg.id);
  const viewing = msg.room_id === S.currentRoomId.value && document.visibilityState === 'visible';
  if (!viewing) S.unread.value = new Map(S.unread.value).set(msg.room_id, (S.unread.value.get(msg.room_id) ?? 0) + 1);
}

export async function loadLatest(roomId, { resync = false } = {}) {
  try {
    const list = await api.listMessages(roomId, { limit: 50 });
    hydrate(list);
    const had = S.messagesByRoom.value[roomId];
    let gap = false;
    setRoomMessages(roomId, (cur) => {
      if (!resync) return list.reduce(mergeMessage, cur);
      const r = resyncLatest(cur, list);
      gap = r.gap;
      return r.list;
    });
    if (!had || gap) S.olderLeft.value = { ...S.olderLeft.value, [roomId]: list.length === 50 };
  } catch (err) {
    S.notice.value = authErrorMessage(err);
  }
}

export async function loadOlder(roomId) {
  const cur = S.messagesByRoom.value[roomId] ?? [];
  if (!cur.length) return;
  const list = await api.listMessages(roomId, { before: cur[0].id, limit: 50 });
  hydrate(list);
  setRoomMessages(roomId, (c) => list.reduce(mergeMessage, c));
  S.olderLeft.value = { ...S.olderLeft.value, [roomId]: list.length === 50 };
}

// Reactions for a page of messages (fire and forget).
function hydrate(list) {
  const ids = list.map((m) => m.id);
  if (!ids.length) return;
  api.listReactions(ids).then((rows) => {
    const next = new Map(S.reactionsByMessage.value);
    for (const id of ids) next.set(id, rows.filter((r) => r.message_id === id));
    S.reactionsByMessage.value = next;
  }).catch(() => {});
}

// Uploads the image first (if any), then posts. A failed post removes the orphan upload.
export async function send(body, { file = null } = {}) {
  const roomId = S.currentRoomId.value;
  const replyId = S.replyTo.value?.room_id === roomId ? S.replyTo.value.id : null;
  const imagePath = file ? await api.uploadImage(roomId, file) : null;
  try {
    const msg = await api.sendMessage({ roomId, body, replyTo: replyId, imagePath });
    if (S.replyTo.value?.id === replyId) S.replyTo.value = null;
    applyMessage(msg);
    return msg;
  } catch (err) {
    if (imagePath) api.removeImage(imagePath).catch(() => {});
    throw err;
  }
}

export async function edit(id, body) {
  applyMessage(await api.editMessage(id, body));
}

export async function remove(msg) {
  await api.deleteMessage(msg.id);
  // The realtime echo will confirm; apply now so it feels instant. Answered messages leave a placeholder.
  const answered = (S.messagesByRoom.value[msg.room_id] ?? []).some((m) => m.reply_to === msg.id);
  if (answered) applyMessage({ ...msg, deleted: true, body: '', image_path: null });
  else dropMessage(msg.id);
  if (S.replyTo.value?.id === msg.id) S.replyTo.value = null;
}

export function startReply(msg) {
  S.replyTo.value = msg;
  requestAnimationFrame(() => document.querySelector('.chat > .composer textarea')?.focus());
}
export function cancelReply() { S.replyTo.value = null; }

// The message a reply quotes: from the loaded page, else fetched once.
const quoting = new Set();
export function quoteOf(id, roomId) {
  const hit = (S.messagesByRoom.value[roomId] ?? []).find((m) => m.id === id) ?? S.quoted.value.get(id);
  if (hit !== undefined || quoting.has(id)) return hit;
  quoting.add(id);
  api.getMessage(id)
    .then((m) => { S.quoted.value = new Map(S.quoted.value).set(id, m); })
    .catch(() => {})
    .finally(() => quoting.delete(id));
  return undefined;
}

// Scrolls to a message of the open room and lets it light up for a moment.
export function jumpTo(id, { instant = false } = {}) {
  const el = document.querySelector(`.timeline [data-id="${id}"]`);
  if (!el) return false;
  const calm = instant || matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  return true;
}

export async function toggleReaction(messageId, emoji) {
  const myId = S.me.value.id;
  const rows = S.reactionsByMessage.value.get(messageId) ?? [];
  const mine = rows.some((r) => r.user_id === myId && r.emoji === emoji);
  const row = { message_id: messageId, user_id: myId, emoji };
  applyReaction({ type: mine ? 'DELETE' : 'INSERT', row });
  try {
    if (mine) await api.unreact(messageId, emoji);
    else await api.react(messageId, emoji);
  } catch (err) {
    applyReaction({ type: mine ? 'INSERT' : 'DELETE', row }); // undo
    S.notice.value = authErrorMessage(err);
  }
}

function applyReaction({ type, row }) {
  const rows = S.reactionsByMessage.value.get(row.message_id) ?? [];
  const same = (r) => r.user_id === row.user_id && r.emoji === row.emoji;
  let next;
  if (type === 'DELETE') next = rows.filter((r) => !same(r));
  else if (rows.some(same)) return;
  else next = [...rows, row];
  S.reactionsByMessage.value = new Map(S.reactionsByMessage.value).set(row.message_id, next);
  if (type !== 'DELETE') bus.emit('reaction', { row, mine: row.user_id === S.me.value?.id });
}

export function applyMessage(msg) {
  if (!S.profiles.value.has(msg.user_id)) refreshProfiles();
  applyPin(msg);
  countUnread(msg);
  const list = S.messagesByRoom.value[msg.room_id];
  const fresh = list && !msg.deleted && msg.id > (list.at(-1)?.id ?? 0); // not an edit, a pin or the echo of our own
  if (list) setRoomMessages(msg.room_id, (cur) => mergeMessage(cur, msg));
  if (S.quoted.value.has(msg.id)) S.quoted.value = new Map(S.quoted.value).set(msg.id, msg);
  if (fresh) {
    const mine = msg.user_id === S.me.value?.id;
    bus.emit('message', { msg, mine, mentionsMe: !mine && mentions(msg.body ?? '', S.me.value?.username ?? '') });
  }
}

function dropMessage(id) {
  if (S.pins.value.some((m) => m.id === id)) S.pins.value = S.pins.value.filter((m) => m.id !== id);
  const next = {};
  for (const [roomId, list] of Object.entries(S.messagesByRoom.value)) next[roomId] = removeMessage(list, id);
  S.messagesByRoom.value = next;
  if (S.quoted.value.has(id)) S.quoted.value = new Map(S.quoted.value).set(id, null);
}

function applyProfile(p) {
  const cur = S.profiles.value.get(p.id);
  S.profiles.value = new Map(S.profiles.value).set(p.id, { ...cur, ...p });
  if (p.id === S.me.value?.id) S.me.value = { ...S.me.value, ...p };
}

let statsAt = 0;
export function refreshStats(force = false) {
  if (!force && Date.now() - statsAt < 20_000) return;
  statsAt = Date.now();
  api.memberStats().then((s) => { S.stats.value = s; }).catch(() => { statsAt = 0; });
}

export function openCard(userId) {
  if (!userId) return;
  S.cardUserId.value = userId;
  S.dialog.value = 'card';
  refreshStats();
}

export async function saveCard({ bio, card }) {
  await api.updateCard({ bio, card });
  applyProfile({ id: S.me.value.id, bio: bio.trim(), card });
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
    if (S.currentRoomId.value === room.id && S.rooms.value[0]) { openRoom(S.rooms.value[0].id); loadPins(); }
  } else if (!S.rooms.value.some((r) => r.id === room.id)) {
    S.rooms.value = [...S.rooms.value, room];
  }
}

export async function setPassword(password) {
  await api.setPassword(password);
  S.account.value = await api.account();
}

export async function signOut() {
  if (S.account.value.needsPassword
    && !confirm('Ehhez a fiókhoz még nincs jelszó, ezért kilépés után nem tudsz visszajönni. Biztosan kilépsz?')) return;
  unsubscribe?.();
  presence?.leave();
  await api.signOut();
  location.replace(loginUrl);
}

// Saves name and/or a new picture. A replaced picture from our own storage is deleted afterwards.
export async function saveProfile({ username, file, clearAvatar = false }) {
  const before = S.me.value.avatar_url;
  let avatarUrl = clearAvatar ? null : before;
  let uploaded = null;
  if (file) avatarUrl = uploaded = await api.uploadAvatar(file);
  try {
    await api.updateProfile({ username, avatarUrl });
  } catch (err) {
    if (uploaded) api.removeAvatar(uploaded).catch(() => {});
    throw err;
  }
  if (before && before !== avatarUrl && !/^https:/.test(before)) api.removeAvatar(before).catch(() => {});
  S.me.value = { ...S.me.value, username, avatar_url: avatarUrl };
  S.profiles.value = new Map(S.profiles.value).set(S.me.value.id, { ...S.me.value });
}
