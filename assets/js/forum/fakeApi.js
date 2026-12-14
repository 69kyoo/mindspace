// In-memory stand-in for api.js (forum.html?demo). Same methods, same shapes, no network.
// Deterministic seed so tests and screenshots are stable.
import { validateRoomName } from '../lib/roomName.js';
import { normalizeInviteCode } from '../lib/inviteCode.js';
import { validateUpload } from '../lib/upload.js';
import { EMOJI } from '../lib/reactions.js';

const fail = (code) => Promise.reject({ code });
const clone = (x) => structuredClone(x);

const LINES = [
  'ki jön ma este?', 'én! 🔥', 'nálam van a hangszóró', 'valaki látta az új albumot?',
  'szerintem a második fele jobb', 'holnap edzés 6-kor', 'oké, ott leszek', 'hozok kaját',
  'ez a link nagyon jó: https://example.com/cikk', 'haha igen', 'mikor indulunk?', '8 körül',
];

export function createFakeApi({ member = true, now = () => new Date() } = {}) {
  const users = [
    { id: 'u-kyoo', username: 'kyoo', avatar_url: null },
    { id: 'u-bence', username: 'bence', avatar_url: null },
    { id: 'u-anna', username: 'anna', avatar_url: null },
  ];
  const meId = 'u-kyoo';
  const members = new Map(member ? [[meId, 'admin'], ['u-bence', 'member'], ['u-anna', 'member']] : [['u-bence', 'admin'], ['u-anna', 'member']]);
  const rooms = [
    { id: 'r-altalanos', name: 'általános', created_by: meId, created_at: '2026-12-01T10:00:00Z' },
    { id: 'r-zene', name: 'zene', created_by: 'u-bence', created_at: '2026-12-02T10:00:00Z' },
    { id: 'r-jatekok', name: 'játékok', created_by: 'u-anna', created_at: '2026-12-03T10:00:00Z' },
  ];
  const messages = [];
  let nextId = 1;
  const start = now().getTime() - 3 * 864e5;
  const push = (room_id, user_id, body, extra = {}, at) => {
    const m = {
      id: nextId++, room_id, user_id, parent_id: null, body, image_path: null,
      created_at: new Date(at ?? now().getTime()).toISOString(), edited_at: null, deleted: false, ...extra,
    };
    messages.push(m);
    return m;
  };
  for (let i = 0; i < 120; i++) push('r-altalanos', users[i % 3].id, LINES[i % LINES.length], {}, start + i * 30 * 60e3);
  for (let i = 0; i < 6; i++) push('r-zene', users[(i + 1) % 3].id, LINES[(i + 3) % LINES.length], {}, start + i * 3600e3);

  const reactions = [];
  const reads = new Map();
  const presenceSubs = new Set();
  const blobs = new Map(); // demo image path → object URL
  const subs = new Set();
  const emit = (kind, payload) => { for (const s of subs) s[kind]?.(clone(payload)); };
  const isMember = () => members.has(meId);
  const guard = () => (isMember() ? null : fail('not_member'));

  return {
    demo: true,
    async session() { return { user: { id: meId } }; },
    async me() {
      const p = users.find((u) => u.id === meId);
      return { ...p, role: members.get(meId) ?? null };
    },
    async isBanned() { return false; },
    async redeemInvite(code) {
      if (isMember()) return fail('already_member');
      if (!normalizeInviteCode(code)) return fail('invite_invalid');
      members.set(meId, 'member');
    },
    async listRooms() {
      return guard() ?? clone(rooms).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async createRoom(name) {
      if (guard()) return guard();
      const n = String(name).trim();
      if (validateRoomName(n)) return fail('room_invalid');
      if (rooms.some((r) => r.name.toLowerCase() === n.toLowerCase())) return fail('room_taken');
      const room = { id: `r-${nextId++}`, name: n, created_by: meId, created_at: now().toISOString() };
      rooms.push(room);
      emit('onRoom', { type: 'INSERT', room });
      return clone(room);
    },
    async deleteRoom(id) {
      if (members.get(meId) !== 'admin') return fail('not_allowed');
      const i = rooms.findIndex((r) => r.id === id);
      if (i >= 0) rooms.splice(i, 1);
      emit('onRoom', { type: 'DELETE', room: { id } });
    },
    async listMessages(roomId, { before, parentId, limit = 50 } = {}) {
      if (guard()) return guard();
      let list = messages.filter((m) => m.room_id === roomId && (parentId ? m.parent_id === parentId : m.parent_id === null));
      if (before) list = list.filter((m) => m.id < before);
      return clone(parentId ? list : list.slice(-limit));
    },
    async sendMessage({ roomId, body, parentId = null, imagePath = null }) {
      if (guard()) return guard();
      const text = String(body ?? '');
      if (!text.trim() && !imagePath) return fail('message_empty');
      if (text.length > 4000) return fail('message_too_long');
      const m = push(roomId, meId, text, { parent_id: parentId, image_path: imagePath });
      emit('onMessage', m);
      return clone(m);
    },
    async editMessage(id, body) {
      const m = messages.find((x) => x.id === id);
      if (!m || m.user_id !== meId || m.deleted) return fail('not_allowed');
      if (!String(body).trim() && !m.image_path) return fail('message_empty');
      Object.assign(m, { body: String(body), edited_at: now().toISOString() });
      emit('onMessage', m);
      return clone(m);
    },
    async deleteMessage(id) {
      const m = messages.find((x) => x.id === id);
      if (!m || (m.user_id !== meId && members.get(meId) !== 'admin')) return fail('not_allowed');
      const path = m.image_path;
      for (let i = reactions.length - 1; i >= 0; i--) if (reactions[i].message_id === id) reactions.splice(i, 1);
      if (messages.some((x) => x.parent_id === id)) {
        Object.assign(m, { deleted: true, body: '', image_path: null });
        emit('onMessage', m);
      } else {
        messages.splice(messages.indexOf(m), 1);
        emit('onMessageDelete', id);
      }
      return path;
    },
    async react(messageId, emoji) {
      if (guard()) return guard();
      if (!EMOJI.includes(emoji)) return fail('check');
      if (reactions.some((r) => r.message_id === messageId && r.user_id === meId && r.emoji === emoji)) return;
      const row = { message_id: messageId, user_id: meId, emoji };
      reactions.push(row);
      emit('onReaction', { type: 'INSERT', row });
    },
    async unreact(messageId, emoji) {
      const i = reactions.findIndex((r) => r.message_id === messageId && r.user_id === meId && r.emoji === emoji);
      if (i < 0) return;
      const [row] = reactions.splice(i, 1);
      emit('onReaction', { type: 'DELETE', row });
    },
    async listReactions(messageIds) {
      const ids = new Set(messageIds);
      return clone(reactions.filter((r) => ids.has(r.message_id)));
    },
    async replyCounts(parentIds) {
      const ids = new Set(parentIds);
      const counts = new Map();
      for (const m of messages) if (ids.has(m.parent_id)) counts.set(m.parent_id, (counts.get(m.parent_id) ?? 0) + 1);
      return counts;
    },
    async uploadImage(roomId, file) {
      if (validateUpload(file)) return fail('image_invalid');
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[file.type];
      const path = `${roomId}/${meId}/${crypto.randomUUID()}.${ext}`;
      if (typeof Blob !== 'undefined' && file instanceof Blob) blobs.set(path, URL.createObjectURL(file));
      return path;
    },
    async removeImage() {},
    async markRead(roomId, lastId) {
      reads.set(roomId, Math.max(reads.get(roomId) ?? 0, lastId));
    },
    async unreadCounts() {
      const counts = new Map();
      for (const m of messages) {
        if (m.parent_id != null || m.deleted || m.user_id === meId) continue;
        if (m.id > (reads.get(m.room_id) ?? 0)) counts.set(m.room_id, (counts.get(m.room_id) ?? 0) + 1);
      }
      return counts;
    },
    presence({ onSync, onTyping }) {
      const sub = { onSync, onTyping };
      presenceSubs.add(sub);
      onSync?.(users.filter((u) => u.id !== 'u-anna').map(({ id, username }) => ({ id, username })));
      return { typing() {}, leave: () => presenceSubs.delete(sub) };
    },
    simulateTyping(roomId, userId = 'u-bence') {
      for (const s of presenceSubs) s.onTyping?.({ roomId, userId });
    },
    async profiles() { return new Map(users.map((u) => [u.id, clone(u)])); },
    subscribe(handlers) {
      subs.add(handlers);
      return () => subs.delete(handlers);
    },
    async imageUrl(path) { return blobs.get(path) ?? path; },
    async signOut() {},
    // Demo helper: a message "from someone else", as if it arrived live.
    simulateIncoming(roomId, userId = 'u-bence', body = 'na, mi újság?', parentId = null) {
      emit('onMessage', push(roomId, userId, body, { parent_id: parentId }));
    },
  };
}
