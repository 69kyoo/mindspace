// The only module that talks to Supabase. Every method throws {code, message} on failure
// so authErrorMessage() can explain it in Hungarian. Shapes match fakeApi.js.
import { supabase } from '../supabaseClient.js';
import { validateUpload } from '../lib/upload.js';
import { needsPassword } from '../lib/validation.js';

const PG_CODES = { '23505': 'duplicate', '23514': 'check', '42501': 'not_member' };

function fail(error, map = {}) {
  if (!error) return;
  const db = error.code === 'P0001' ? error.message : PG_CODES[error.code];
  throw { ...error, name: error.name, message: error.message, code: map[db] ?? db ?? error.code };
}

async function uid() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

const signed = new Map(); // `${bucket}/${path}` → { url, until }

export const api = {
  demo: false,

  async session() {
    const { data, error } = await supabase.auth.getSession();
    fail(error);
    return data.session;
  },

  async me() {
    const id = await uid();
    if (!id) return null;
    const [{ data: p, error: e1 }, { data: m, error: e2 }] = await Promise.all([
      supabase.from('profiles').select('id, username, avatar_url, bio, card').eq('id', id).maybeSingle(),
      supabase.from('members').select('role').eq('user_id', id).maybeSingle(),
    ]);
    fail(e1); fail(e2);
    return { id, username: p?.username ?? '', avatar_url: p?.avatar_url ?? null, bio: p?.bio ?? '', card: p?.card ?? {}, role: m?.role ?? null };
  },

  async redeemInvite(code) {
    const { error } = await supabase.rpc('redeem_invite', { code });
    fail(error);
  },

  async listRooms() {
    const { data, error } = await supabase.from('rooms').select('*').order('created_at');
    fail(error);
    return data;
  },

  // before: the page older than an id; around: a page that holds that id (jumping to an old message)
  async listMessages(roomId, { before, around, limit = 50 } = {}) {
    if (around != null) {
      const half = Math.ceil(limit / 2);
      const [{ data: older, error: e1 }, { data: newer, error: e2 }] = await Promise.all([
        supabase.from('messages').select('*').eq('room_id', roomId).lte('id', around).order('id', { ascending: false }).limit(half),
        supabase.from('messages').select('*').eq('room_id', roomId).gt('id', around).order('id').limit(limit - half),
      ]);
      fail(e1); fail(e2);
      return [...older.reverse(), ...newer];
    }
    let q = supabase.from('messages').select('*').eq('room_id', roomId);
    if (before) q = q.lt('id', before);
    const { data, error } = await q.order('id', { ascending: false }).limit(limit);
    fail(error);
    return data.reverse();
  },

  async getMessage(id) {
    const { data, error } = await supabase.from('messages').select('*').eq('id', id).maybeSingle();
    fail(error);
    return data;
  },

  async sendMessage({ roomId, body, replyTo = null, imagePath = null }) {
    const { data, error } = await supabase.from('messages')
      .insert({ room_id: roomId, body: body ?? '', reply_to: replyTo, image_path: imagePath })
      .select().single();
    fail(error, { check: 'message_empty' });
    return data;
  },

  async editMessage(id, body) {
    const { data, error } = await supabase.from('messages').update({ body }).eq('id', id).select().maybeSingle();
    fail(error, { check: 'message_empty' });
    if (!data) throw { code: 'not_allowed' };
    return data;
  },

  // Owner or admin. Returns the removed image's path after deleting the file as well.
  async deleteMessage(id) {
    const { data: path, error } = await supabase.rpc('delete_message', { id });
    fail(error);
    if (path) await supabase.storage.from('chat').remove([path]);
    return path;
  },

  // Admins only (pin_message checks); everyone sees the pins.
  async pinMessage(id, on) {
    const { data, error } = await supabase.rpc('pin_message', { id, pin: !!on });
    fail(error);
    return data;
  },

  async listPinned(roomId) {
    const { data, error } = await supabase.from('messages').select('*').eq('room_id', roomId)
      .not('pinned_at', 'is', null).eq('deleted', false).order('pinned_at', { ascending: false }).limit(50);
    fail(error);
    return data;
  },

  async searchMessages(roomId, query, { limit = 30 } = {}) {
    const q = String(query ?? '').trim();
    if (q.length < 2) return [];
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const { data, error } = await supabase.from('messages').select('*').eq('room_id', roomId).eq('deleted', false)
      .ilike('body', pattern).order('id', { ascending: false }).limit(limit);
    fail(error);
    return data;
  },

  async react(messageId, emoji) {
    const { error } = await supabase.from('reactions')
      .upsert({ message_id: messageId, emoji }, { onConflict: 'message_id,user_id,emoji', ignoreDuplicates: true });
    fail(error);
  },

  async unreact(messageId, emoji) {
    const id = await uid();
    const { error } = await supabase.from('reactions').delete()
      .eq('message_id', messageId).eq('user_id', id).eq('emoji', emoji);
    fail(error);
  },

  async listReactions(messageIds) {
    if (!messageIds.length) return [];
    const { data, error } = await supabase.from('reactions').select('message_id, user_id, emoji').in('message_id', messageIds);
    fail(error);
    return data;
  },

  async uploadImage(roomId, file) {
    if (validateUpload(file)) throw { code: 'image_invalid' };
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[file.type];
    const path = `${roomId}/${await uid()}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('chat').upload(path, file, { contentType: file.type, upsert: false });
    fail(error);
    return path;
  },

  async removeImage(path) {
    await supabase.storage.from('chat').remove([path]);
  },

  async markRead(roomId, lastId) {
    const { error } = await supabase.rpc('mark_read', { room: roomId, last_id: lastId });
    fail(error);
  },

  async unreadCounts() {
    const { data, error } = await supabase.rpc('unread_counts');
    fail(error);
    return new Map(data.map((r) => [r.room_id, r.unread]));
  },

  // Who is online (presence) and who is typing (broadcast), on a members-only private channel.
  presence({ me, onSync, onTyping }) {
    const ch = supabase.channel('forum-presence', {
      config: { private: true, presence: { key: me.id }, broadcast: { self: false } },
    });
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState();
      onSync?.(Object.values(state).map((metas) => metas[0]).filter(Boolean).map(({ id, username }) => ({ id, username })));
    });
    ch.on('broadcast', { event: 'typing' }, ({ payload }) => onTyping?.(payload));
    supabase.realtime.setAuth().then(() => ch.subscribe(async (status) => {
      if (status === 'SUBSCRIBED') await ch.track({ id: me.id, username: me.username });
    }));
    return {
      typing: (roomId) => ch.send({ type: 'broadcast', event: 'typing', payload: { roomId, userId: me.id } }),
      leave: () => supabase.removeChannel(ch),
    };
  },

  // Server validates both (update_profile): name rule + uniqueness, avatar = own storage path or the
  // Discord CDN address some older accounts still have.
  async updateProfile({ username, avatarUrl }) {
    const { error } = await supabase.rpc('update_profile', { new_username: username, new_avatar: avatarUrl ?? null });
    fail(error);
  },

  // Server validates (update_card): known effect/frame/name/tint/badge ids, bio ≤ 160, tagline ≤ 40.
  async updateCard({ bio, card }) {
    const { error } = await supabase.rpc('update_card', { new_bio: bio ?? '', new_card: card ?? {} });
    fail(error);
  },

  async memberStats() {
    const { data, error } = await supabase.rpc('member_stats');
    fail(error);
    return new Map(data.map((s) => [s.user_id, s]));
  },

  async uploadAvatar(file) {
    if (validateUpload(file)) throw { code: 'image_invalid' };
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[file.type];
    const path = `${await uid()}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('avatars').upload(path, file, { contentType: file.type, upsert: false });
    fail(error);
    return path;
  },

  async removeAvatar(path) {
    await supabase.storage.from('avatars').remove([path]);
  },

  async createInvite() {
    const { data, error } = await supabase.rpc('create_invite');
    fail(error);
    return data;
  },

  async revokeInvite(code) {
    const { error } = await supabase.rpc('revoke_invite', { code });
    fail(error);
  },

  async myInvites() {
    const { data, error } = await supabase.rpc('my_invites');
    fail(error);
    return data;
  },

  async adminOverview() {
    const { data, error } = await supabase.rpc('admin_overview');
    fail(error);
    return data;
  },

  async kickMember(userId) {
    const { error } = await supabase.rpc('kick_member', { target: userId });
    fail(error);
  },

  async unbanMember(userId) {
    const { error } = await supabase.rpc('unban_member', { target: userId });
    fail(error);
  },

  async profiles() {
    const { data, error } = await supabase.from('profiles').select('id, username, avatar_url, bio, card');
    fail(error);
    return new Map(data.map((p) => [p.id, p]));
  },

  // One private channel for database changes. onStatus('SUBSCRIBED') also fires after a
  // reconnect, so the app can refetch what it may have missed.
  subscribe({ onMessage, onMessageDelete, onReaction, onRoom, onProfile, onStatus }) {
    const ch = supabase.channel('forum-db', { config: { private: true } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p) => {
        if (p.eventType === 'DELETE') onMessageDelete?.(p.old.id);
        else onMessage?.(p.new);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reactions' }, (p) => {
        onReaction?.({ type: p.eventType, row: p.eventType === 'DELETE' ? p.old : p.new });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms' }, (p) => {
        onRoom?.({ type: p.eventType, room: p.eventType === 'DELETE' ? p.old : p.new });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (p) => {
        const { id, username, avatar_url, bio, card } = p.new;
        onProfile?.({ id, username, avatar_url, bio, card });
      });
    supabase.realtime.setAuth().then(() => ch.subscribe((status) => onStatus?.(status)));
    return () => supabase.removeChannel(ch);
  },

  async imageUrl(path, bucket = 'chat') {
    if (!path) return null;
    if (/^https:\/\//.test(path)) return path;
    const key = `${bucket}/${path}`;
    const hit = signed.get(key);
    if (hit && hit.until > Date.now()) return hit.url;
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
    fail(error);
    signed.set(key, { url: data.signedUrl, until: Date.now() + 50 * 60e3 });
    return data.signedUrl;
  },

  async account() {
    const { data } = await supabase.auth.getSession();
    return { email: data.session?.user.email ?? '', needsPassword: needsPassword(data.session?.user) };
  },
  // Also how an account without a password gets one; from then on e-mail + password signs it in.
  async setPassword(password) {
    const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } });
    fail(error);
  },

  async signOut() {
    await supabase.auth.signOut();
  },
};
