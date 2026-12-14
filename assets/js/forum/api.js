// The only module that talks to Supabase. Every method throws {code, message} on failure
// so authErrorMessage() can explain it in Hungarian. Shapes match fakeApi.js.
import { supabase } from '../supabaseClient.js';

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
      supabase.from('profiles').select('id, username, avatar_url').eq('id', id).maybeSingle(),
      supabase.from('members').select('role').eq('user_id', id).maybeSingle(),
    ]);
    fail(e1); fail(e2);
    return { id, username: p?.username ?? '', avatar_url: p?.avatar_url ?? null, role: m?.role ?? null };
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

  async createRoom(name) {
    const { data, error } = await supabase.from('rooms').insert({ name: String(name).trim() }).select().single();
    fail(error, { duplicate: 'room_taken', check: 'room_invalid' });
    return data;
  },

  async deleteRoom(id) {
    const { data, error } = await supabase.from('rooms').delete().eq('id', id).select('id');
    fail(error);
    if (!data?.length) throw { code: 'not_allowed' };
  },

  async listMessages(roomId, { before, parentId, limit = 50 } = {}) {
    let q = supabase.from('messages').select('*').eq('room_id', roomId);
    if (parentId) {
      const { data, error } = await q.eq('parent_id', parentId).order('id');
      fail(error);
      return data;
    }
    q = q.is('parent_id', null);
    if (before) q = q.lt('id', before);
    const { data, error } = await q.order('id', { ascending: false }).limit(limit);
    fail(error);
    return data.reverse();
  },

  async sendMessage({ roomId, body, parentId = null, imagePath = null }) {
    const { data, error } = await supabase.from('messages')
      .insert({ room_id: roomId, body: body ?? '', parent_id: parentId, image_path: imagePath })
      .select().single();
    fail(error, { check: 'message_empty' });
    return data;
  },

  async profiles() {
    const { data, error } = await supabase.from('profiles').select('id, username, avatar_url');
    fail(error);
    return new Map(data.map((p) => [p.id, p]));
  },

  // One private channel for database changes. onStatus('SUBSCRIBED') also fires after a
  // reconnect, so the app can refetch what it may have missed.
  subscribe({ onMessage, onMessageDelete, onReaction, onRoom, onStatus }) {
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

  async signOut() {
    await supabase.auth.signOut();
  },
};
