// In-memory stand-in for api.js (forum.html?demo). Same methods, same shapes, no network.
// Deterministic seed so tests and screenshots are stable.
import { validateRoomName } from '../lib/roomName.js';
import { normalizeInviteCode } from '../lib/inviteCode.js';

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
    async profiles() { return new Map(users.map((u) => [u.id, clone(u)])); },
    subscribe(handlers) {
      subs.add(handlers);
      return () => subs.delete(handlers);
    },
    async imageUrl(path) { return path; },
    async signOut() {},
    // Demo helper: a message "from someone else", as if it arrived live.
    simulateIncoming(roomId, userId = 'u-bence', body = 'na, mi újság?') {
      emit('onMessage', push(roomId, userId, body));
    },
  };
}
