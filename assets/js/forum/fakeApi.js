// In-memory stand-in for api.js (forum.html?demo). Same methods, same shapes, no network.
// Deterministic seed so tests and screenshots are stable.
import { normalizeInviteCode, INVITE_ALPHABET } from '../lib/inviteCode.js';
import { validateUpload } from '../lib/upload.js';
import { EMOJI } from '../lib/reactions.js';
import { isValidCard, BIO_MAX } from '../lib/profileCard.js';

const fail = (code) => Promise.reject({ code });
const clone = (x) => structuredClone(x);

const LINES = [
  'ki jön ma este?', 'én! 🔥', 'nálam van a hangszóró', 'valaki látta az új albumot?',
  'szerintem a második fele jobb', 'holnap edzés 6-kor', 'oké, ott leszek', 'hozok kaját',
  'ez a link nagyon jó: https://example.com/cikk', 'haha igen', 'mikor indulunk?', '8 körül',
];

export function createFakeApi({ member = true, password = true, now = () => new Date() } = {}) {
  const users = [
    { id: 'u-kyoo', username: 'kyoo', avatar_url: null, bio: 'Ezt a teret én építettem. Érezd otthon magad.',
      card: { effect: 'halo', frame: 'crown', name: 'chrome', tint: 'white', featured: ['founder', 'pioneer'], tagline: 'a tér őrzője' } },
    { id: 'u-bence', username: 'bence', avatar_url: null, bio: 'Hangszóró, bakelit, késő esti beszélgetések.',
      card: { effect: 'pulse', frame: 'radar', name: 'shimmer', tint: 'amber', featured: ['pioneer', 'architect'], tagline: 'zene mindenek felett' } },
    { id: 'u-anna', username: 'anna', avatar_url: null, bio: '',
      card: { effect: 'stars', frame: 'orbit', name: 'glow', tint: 'violet', featured: [], tagline: '' } },
  ];
  const joined = { 'u-kyoo': '2026-12-01T10:00:00Z', 'u-bence': '2026-12-02T09:00:00Z', 'u-anna': '2026-12-08T18:00:00Z' };
  const meId = 'u-kyoo';
  const members = new Map(member ? [[meId, 'admin'], ['u-bence', 'member'], ['u-anna', 'member']] : [['u-bence', 'admin'], ['u-anna', 'member']]);
  const banned = new Set();
  const invitedBy = new Map([['u-bence', meId], ['u-anna', 'u-bence']]);
  const day = 864e5;
  const invites = [
    { code: 'BENC-2345', created_by: 'u-bence', created_at: new Date(now() - 2 * day).toISOString(), used_by: null, used_at: null, revoked_at: null },
    { code: 'ANNA-6789', created_by: 'u-bence', created_at: new Date(now() - 9 * day).toISOString(), used_by: 'u-anna', used_at: new Date(now() - 8 * day).toISOString(), revoked_at: null },
    { code: 'KYOO-RG7P', created_by: meId, created_at: new Date(now() - 12 * day).toISOString(), used_by: null, used_at: null, revoked_at: null },
  ];
  const nameOf = (id) => users.find((u) => u.id === id)?.username ?? null;
  // one main chat for everyone
  const rooms = [{ id: 'r-fo', name: 'Fő chat', created_by: meId, created_at: '2026-12-01T10:00:00Z' }];
  const messages = [];
  let nextId = 1;
  const start = now().getTime() - 3 * 864e5;
  const push = (room_id, user_id, body, extra = {}, at) => {
    const m = {
      id: nextId++, room_id, user_id, reply_to: null, body, image_path: null,
      created_at: new Date(at ?? now().getTime()).toISOString(), edited_at: null, deleted: false,
      pinned_at: null, pinned_by: null, ...extra,
    };
    messages.push(m);
    return m;
  };
  for (let i = 0; i < 120; i++) push('r-fo', users[i % 3].id, LINES[i % LINES.length], {}, start + i * 30 * 60e3);
  Object.assign(messages[6], { body: 'Üdv a mindspace-ben! Itt minden beszélgetés egy helyen van. Kérdés? @kyoo', user_id: meId,
    pinned_at: new Date(start + 7 * 30 * 60e3).toISOString(), pinned_by: meId });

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
    async redeemInvite(code) {
      if (banned.has(meId)) return fail('banned');
      if (isMember()) return fail('already_member');
      if (!normalizeInviteCode(code)) return fail('invite_invalid');
      members.set(meId, 'member');
    },
    async listRooms() {
      return guard() ?? clone(rooms).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    // before: the page older than an id; around: a page that holds that id (jumping to an old message)
    async listMessages(roomId, { before, around, limit = 50 } = {}) {
      if (guard()) return guard();
      let list = messages.filter((m) => m.room_id === roomId);
      if (around != null) {
        const older = list.filter((m) => m.id <= around).slice(-Math.ceil(limit / 2));
        const newer = list.filter((m) => m.id > around).slice(0, limit - older.length);
        return clone([...older, ...newer]);
      }
      if (before) list = list.filter((m) => m.id < before);
      return clone(list.slice(-limit));
    },
    async pinMessage(id, on) {
      if (members.get(meId) !== 'admin') return fail('not_allowed');
      const m = messages.find((x) => x.id === id);
      if (!m || m.deleted) return fail('not_allowed');
      Object.assign(m, on ? { pinned_at: now().toISOString(), pinned_by: meId } : { pinned_at: null, pinned_by: null });
      emit('onMessage', m);
      return clone(m);
    },
    async listPinned(roomId) {
      if (guard()) return guard();
      return clone(messages.filter((m) => m.room_id === roomId && m.pinned_at && !m.deleted)
        .sort((a, b) => b.pinned_at.localeCompare(a.pinned_at) || b.id - a.id));
    },
    async searchMessages(roomId, query, { limit = 30 } = {}) {
      if (guard()) return guard();
      const q = String(query ?? '').trim().toLowerCase();
      if (q.length < 2) return [];
      return clone(messages.filter((m) => m.room_id === roomId && !m.deleted && m.body.toLowerCase().includes(q))
        .sort((a, b) => b.id - a.id).slice(0, limit));
    },
    async getMessage(id) {
      if (guard()) return guard();
      const m = messages.find((x) => x.id === id);
      return m ? clone(m) : null;
    },
    async sendMessage({ roomId, body, replyTo = null, imagePath = null }) {
      if (guard()) return guard();
      const text = String(body ?? '');
      if (!text.trim() && !imagePath) return fail('message_empty');
      if (text.length > 4000) return fail('message_too_long');
      if (replyTo != null && !messages.some((x) => x.id === replyTo && x.room_id === roomId)) return fail('invalid_reply');
      const m = push(roomId, meId, text, { reply_to: replyTo, image_path: imagePath });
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
      if (messages.some((x) => x.reply_to === id)) {
        Object.assign(m, { deleted: true, body: '', image_path: null, pinned_at: null, pinned_by: null });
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
        if (m.deleted || m.user_id === meId) continue;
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
    async updateProfile({ username, avatarUrl } = {}) {
      const me = users.find((u) => u.id === meId);
      const name = username ?? me.username;
      if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(name)) return fail('username_invalid');
      if (users.some((u) => u.id !== meId && u.username.toLowerCase() === name.toLowerCase())) return fail('username_taken');
      const avatar = avatarUrl === undefined ? me.avatar_url : avatarUrl;
      if (avatar && !avatar.startsWith('https://cdn.discordapp.com/') && !avatar.startsWith(`${meId}/`) && !avatar.startsWith('blob:')) {
        return fail('avatar_invalid');
      }
      Object.assign(me, { username: name, avatar_url: avatar });
      emit('onProfile', me);
    },
    async updateCard({ bio = '', card = {} } = {}) {
      if (guard()) return guard();
      const text = String(bio).trim();
      if (text.length > BIO_MAX) return fail('bio_too_long');
      if (!isValidCard(card)) return fail('card_invalid');
      const me = users.find((u) => u.id === meId);
      Object.assign(me, { bio: text, card: clone(card) });
      emit('onProfile', me);
    },
    async memberStats() {
      if (guard()) return guard();
      const ids = users.filter((u) => members.has(u.id)).map((u) => u.id)
        .sort((a, b) => joined[a].localeCompare(joined[b]));
      return new Map(ids.map((id, i) => [id, {
        user_id: id, role: members.get(id), joined_at: joined[id], join_rank: i + 1,
        messages: messages.filter((m) => m.user_id === id && !m.deleted).length,
        reactions_received: reactions.filter((r) => r.user_id !== id && messages.find((m) => m.id === r.message_id)?.user_id === id).length,
        invites_used: invites.filter((x) => x.created_by === id && x.used_by).length,
        replies_given: messages.filter((m) => m.user_id === id && m.reply_to != null && !m.deleted).length,
      }]));
    },
    async uploadAvatar(file) {
      if (validateUpload(file)) return fail('image_invalid');
      const path = `${meId}/${crypto.randomUUID()}.png`;
      if (typeof Blob !== 'undefined' && file instanceof Blob) blobs.set(path, URL.createObjectURL(file));
      return path;
    },
    async removeAvatar() {},
    // Only admins make codes. A code has no end date: it works until used or revoked.
    async createInvite() {
      if (members.get(meId) !== 'admin') return fail('not_allowed');
      const active = invites.filter((i) => !i.used_by && !i.revoked_at);
      if (active.length >= 50) return fail('too_many_invites');
      const pick = () => Array.from({ length: 4 }, () => INVITE_ALPHABET[Math.floor(Math.random() * INVITE_ALPHABET.length)]).join('');
      const code = `${pick()}-${pick()}`;
      invites.unshift({ code, created_by: meId, created_at: now().toISOString(), used_by: null, used_at: null, revoked_at: null });
      return code;
    },
    async revokeInvite(code) {
      const i = invites.find((x) => x.code === code);
      if (members.get(meId) !== 'admin' || !i) return fail('not_allowed');
      if (!i.used_by && !i.revoked_at) i.revoked_at = now().toISOString();
    },
    async myInvites() {
      if (members.get(meId) !== 'admin') return fail('not_allowed');
      return invites.map((i) => ({
        code: i.code, created_at: i.created_at, expires_at: null,
        created_by_name: nameOf(i.created_by), used_by_name: nameOf(i.used_by), used_at: i.used_at, revoked_at: i.revoked_at,
      }));
    },
    async adminOverview() {
      if (members.get(meId) !== 'admin') return fail('not_allowed');
      return users.filter((u) => members.has(u.id) || banned.has(u.id)).map((u) => ({
        user_id: u.id, username: u.username, role: members.get(u.id) ?? null,
        invited_by_name: nameOf(invitedBy.get(u.id)), joined_at: '2026-12-01T10:00:00Z', banned: banned.has(u.id),
      }));
    },
    async kickMember(userId) {
      if (members.get(meId) !== 'admin' || userId === meId) return fail('not_allowed');
      members.delete(userId);
      banned.add(userId);
      for (const i of invites) if (i.created_by === userId && !i.used_by && !i.revoked_at) i.revoked_at = now().toISOString();
    },
    async unbanMember(userId) {
      if (members.get(meId) !== 'admin') return fail('not_allowed');
      banned.delete(userId);
    },
    async profiles() { return new Map(users.map((u) => [u.id, clone(u)])); },
    subscribe(handlers) {
      subs.add(handlers);
      handlers.onStatus?.('SUBSCRIBED');
      return () => subs.delete(handlers);
    },
    // Demo helper: the connection drops, n messages arrive meanwhile (not delivered live), it comes back.
    simulateOutage(roomId, n = 80, userId = 'u-bence') {
      emit('onStatus', 'CLOSED');
      for (let i = 1; i <= n; i++) push(roomId, userId, `kimaradt ${i}`);
      emit('onStatus', 'SUBSCRIBED');
    },
    async imageUrl(path) { return blobs.get(path) ?? path; },
    async account() { return { email: 'kyoo@pelda.hu', needsPassword: !password }; },
    async setPassword(next) { if (next.length < 8) return fail('weak_password'); password = true; },
    async signOut() {},
    // Demo helper: a message "from someone else", as if it arrived live.
    simulateIncoming(roomId, userId = 'u-bence', body = 'na, mi újság?', replyTo = null) {
      emit('onMessage', push(roomId, userId, body, { reply_to: replyTo }));
    },
  };
}
