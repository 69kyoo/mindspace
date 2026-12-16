// Backend security suite for the forum (not part of `npm test`).
// Runs against the live Supabase project with throwaway users.
//
//   node tests/backend/forum.backend.mjs --bootstrap   creates a throwaway test admin account,
//        saves its credentials to $MS_CREDS (default: ./.ms-test-admin.json, git-ignored)
//        and prints the SQL that makes it an admin member.
//   node tests/backend/forum.backend.mjs               runs the suite (env MS_ADMIN_EMAIL /
//        MS_ADMIN_PASSWORD, or the creds file). Prints PASS/FAIL lines and a cleanup SQL line.
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const URL_ = 'https://snckdlmlojhizgzsvbkk.supabase.co';
const KEY = 'sb_publishable_XvHPEC5E7ff66YJE4oN4mQ_dMNAicKf';
const CREDS = process.env.MS_CREDS ?? '.ms-test-admin.json';
const tag = Date.now().toString(36);
let failures = 0;

const call = async (path, { token, headers, raw, ...opts } = {}) => {
  const r = await fetch(URL_ + path, {
    ...opts,
    headers: {
      apikey: KEY,
      ...(raw ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });
  const text = await r.text();
  let body; try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body };
};
const rpc = (name, args, token) => call(`/rest/v1/rpc/${name}`, { method: 'POST', token, body: JSON.stringify(args ?? {}) });
const rows = (path, token) => call(`/rest/v1/${path}`, { token });
const insert = (table, row, token, prefer = 'return=representation') =>
  call(`/rest/v1/${table}`, { method: 'POST', token, headers: { Prefer: prefer }, body: JSON.stringify(row) });
const patch = (path, row, token) =>
  call(`/rest/v1/${path}`, { method: 'PATCH', token, headers: { Prefer: 'return=representation' }, body: JSON.stringify(row) });
const del = (path, token) => call(`/rest/v1/${path}`, { method: 'DELETE', token, headers: { Prefer: 'return=representation' } });
const errMsg = (r) => (typeof r.body === 'object' ? r.body?.message ?? r.body?.code ?? '' : String(r.body));
const denied = (r) => r.status >= 400 || (Array.isArray(r.body) && r.body.length === 0);

const ok = (name, cond, extra = '') => {
  if (!cond) failures++;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${cond ? '' : '  ' + extra}`);
};

async function signup(prefix, data = {}) {
  const email = `mindspace-test-${prefix}-${tag}@example.com`;
  const password = randomBytes(12).toString('hex');
  const r = await call('/auth/v1/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, data: { username: `${prefix}_${tag}`.slice(0, 20), ...data } }),
  });
  if (!r.body?.access_token) throw new Error(`signup ${prefix} failed: ${r.status} ${JSON.stringify(r.body)}`);
  return { email, password, token: r.body.access_token, id: r.body.user.id };
}

async function login(email, password) {
  const r = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) });
  if (!r.body?.access_token) throw new Error(`login failed: ${r.status} ${JSON.stringify(r.body)}`);
  return { email, password, token: r.body.access_token, id: r.body.user.id };
}

// Minimal Phoenix client for Realtime: join a channel and collect events.
function channel(topic, token, { isPrivate = true, tables = ['messages'] } = {}) {
  const ws = new WebSocket(`${URL_.replace('https', 'wss')}/realtime/v1/websocket?apikey=${KEY}&vsn=1.0.0`);
  const events = [];
  let resolveJoin;
  const joined = new Promise((res) => { resolveJoin = res; });
  let subscribed = false;
  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    if (msg.event === 'phx_reply' && msg.ref === '1') {
      if (msg.payload.status !== 'ok') resolveJoin({ ok: false, why: JSON.stringify(msg.payload.response) });
    } else if (msg.event === 'system') {
      if (msg.payload.status === 'ok' && !subscribed) { subscribed = true; resolveJoin({ ok: true }); }
      else if (msg.payload.status === 'error') resolveJoin({ ok: false, why: msg.payload.message });
    } else if (msg.event === 'phx_error' || msg.event === 'phx_close') {
      resolveJoin({ ok: false, why: msg.event });
    } else if (msg.event === 'postgres_changes') {
      events.push(msg.payload.data);
    }
  };
  ws.onopen = () => ws.send(JSON.stringify({
    topic: `realtime:${topic}`, event: 'phx_join', ref: '1', join_ref: '1',
    payload: {
      access_token: token,
      config: {
        private: isPrivate, broadcast: { self: false }, presence: { key: '' },
        postgres_changes: tables.map((table) => ({ event: '*', schema: 'public', table })),
      },
    },
  }));
  const timeout = new Promise((res) => setTimeout(() => res({ ok: false, why: 'timeout' }), 8000));
  return { joined: Promise.race([joined, timeout]), events, close: () => ws.close() };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
  '1f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');
const upload = (bucket, path, token, type = 'image/png', bytes = PNG) =>
  call(`/storage/v1/object/${bucket}/${path}`, { method: 'POST', token, raw: true, headers: { 'Content-Type': type }, body: bytes });

// ---------------------------------------------------------------------------
if (process.argv.includes('--bootstrap')) {
  const a = await signup('admin');
  writeFileSync(CREDS, JSON.stringify({ email: a.email, password: a.password }));
  console.log(`saved ${CREDS}\nrun in the SQL editor:\ninsert into public.members (user_id, role) values ('${a.id}', 'admin');`);
  process.exitCode = 0;
} else {

const creds = process.env.MS_ADMIN_EMAIL
  ? { email: process.env.MS_ADMIN_EMAIL, password: process.env.MS_ADMIN_PASSWORD }
  : JSON.parse(readFileSync(CREDS, 'utf8'));
const A = await login(creds.email, creds.password);
const O = await signup('out');
const M1 = await signup('m1');
const M2 = await signup('m2');

// --- outsiders ------------------------------------------------------------
let r = await rows('rooms?select=id', O.token);
ok('outsider sees no rooms', r.status === 200 && r.body.length === 0, JSON.stringify(r.body));
r = await rows('messages?select=id', O.token);
ok('outsider sees no messages', r.status === 200 && r.body.length === 0, JSON.stringify(r.body));
r = await rows('profiles?select=id', O.token);
ok('outsider sees only own profile', r.body.length === 1 && r.body[0].id === O.id, JSON.stringify(r.body));
r = await rows('members?select=user_id', O.token);
ok('outsider sees no members', r.status === 200 && r.body.length === 0, JSON.stringify(r.body));
r = await rows('rooms?select=id', undefined);
ok('anonymous sees no rooms', denied(r), JSON.stringify(r.body));
r = await rpc('create_invite', {}, O.token);
ok('outsider cannot create invites', r.status >= 400 && errMsg(r) === 'not_member', errMsg(r));
r = await rows('invites?select=code', A.token);
ok('invites table is not directly readable', denied(r), JSON.stringify(r.body));

// --- invites ----------------------------------------------------------------
r = await rpc('check_invite', { code: 'ZZZZ-ZZZZ' });
ok('check_invite false for junk', r.body === false, JSON.stringify(r.body));
r = await rpc('create_invite', {}, A.token);
const code1 = r.body;
ok('admin creates invite XXXX-XXXX', /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/.test(code1), JSON.stringify(r.body));
r = await rpc('check_invite', { code: code1.toLowerCase().replace('-', ' ') });
ok('check_invite true for fresh code (any spacing/case)', r.body === true, JSON.stringify(r.body));
// one main chat: nobody creates or deletes rooms, not even an admin
r = await insert('rooms', { name: `teszt ${tag}`.slice(0, 24) }, O.token);
ok('outsider cannot create a room', r.status >= 400, JSON.stringify(r.body));
r = await insert('rooms', { name: `teszt ${tag}`.slice(0, 24) }, A.token);
ok('admin cannot create a room either', r.status >= 400, JSON.stringify(r.body));
r = await rows('rooms?select=id,name', A.token);
const room = r.body?.[0];
ok('exactly one room: the main chat', r.body?.length === 1 && room.name === 'Fő chat', JSON.stringify(r.body));
r = await del(`rooms?id=eq.${room.id}`, A.token);
r = await rows('rooms?select=id', A.token);
ok('the main chat cannot be deleted', r.body?.length === 1, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'kívülről' }, O.token);
ok('outsider cannot post', r.status >= 400, JSON.stringify(r.body));
r = await rpc('redeem_invite', { code: 'abc' }, O.token);
ok('malformed code → invite_invalid', errMsg(r) === 'invite_invalid', errMsg(r));
r = await rpc('redeem_invite', { code: code1 }, M1.token);
ok('redeem valid code → ok', r.status < 300, JSON.stringify(r.body));
r = await rows(`members?select=user_id,invited_by&user_id=eq.${M1.id}`, M1.token);
ok('redeemer is a member, invited by admin', r.body?.[0]?.invited_by === A.id, JSON.stringify(r.body));
r = await rpc('check_invite', { code: code1 });
ok('used code no longer valid', r.body === false, JSON.stringify(r.body));
r = await rpc('redeem_invite', { code: code1 }, M2.token);
ok('used code → invite_invalid', errMsg(r) === 'invite_invalid', errMsg(r));
r = await rpc('create_invite', {}, A.token);
const revoked = r.body;
await rpc('revoke_invite', { code: revoked }, A.token);
r = await rpc('redeem_invite', { code: revoked }, M2.token);
ok('revoked code → invite_invalid', errMsg(r) === 'invite_invalid', errMsg(r));
r = await rpc('create_invite', {}, M1.token);
ok('a member cannot make codes, only admins', errMsg(r) === 'not_allowed', errMsg(r));
r = await rpc('create_invite', {}, A.token);
const codeA = r.body;
r = await rpc('redeem_invite', { code: codeA }, M1.token);
ok('member redeeming again → already_member', errMsg(r) === 'already_member', errMsg(r));
r = await rpc('revoke_invite', { code: codeA }, O.token);
r = await rpc('revoke_invite', { code: codeA }, M1.token);
r = await rpc('check_invite', { code: codeA });
ok('only an admin revokes codes', r.body === true, JSON.stringify(r.body));
r = await rpc('my_invites', {}, M1.token);
ok('members cannot list codes', errMsg(r) === 'not_allowed', errMsg(r));
r = await rpc('my_invites', {}, A.token);
const listed = Array.isArray(r.body) && r.body.find((i) => i.code === codeA);
ok('admin lists every code; a new code has no end date', listed && listed.expires_at === null, JSON.stringify(r.body).slice(0, 160));

// --- messages -------------------------------------------------------------
r = await rows('rooms?select=id', M1.token);
ok('member sees rooms', r.body.some((x) => x.id === room.id), JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'szia' }, M1.token);
const m1msg = r.body?.[0];
ok('member posts as self', m1msg?.user_id === M1.id, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'hamis', user_id: A.id }, M1.token);
ok('cannot post as someone else', r.status >= 400, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: '   ' }, M1.token);
ok('empty message rejected', r.status >= 400, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'x'.repeat(4001) }, M1.token);
ok('over 4000 chars rejected', r.status >= 400, JSON.stringify(r.body).slice(0, 80));
r = await patch(`messages?id=eq.${m1msg.id}`, { body: 'szia!' }, M1.token);
ok('member edits own message, edited_at set', r.body?.[0]?.body === 'szia!' && !!r.body?.[0]?.edited_at, JSON.stringify(r.body));
r = await patch(`messages?id=eq.${m1msg.id}`, { deleted: true }, M1.token);
ok('cannot flip deleted flag directly', r.status >= 400, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'admin üzenet' }, A.token);
const aMsg = r.body?.[0];
r = await patch(`messages?id=eq.${aMsg.id}`, { body: 'feltörve' }, M1.token);
ok("cannot edit someone else's message", denied(r), JSON.stringify(r.body));
r = await del(`messages?id=eq.${aMsg.id}`, M1.token);
ok('no direct delete', denied(r), JSON.stringify(r.body));
r = await rpc('delete_message', { id: aMsg.id }, M1.token);
ok("member cannot delete someone else's message", errMsg(r) === 'not_allowed', errMsg(r));
r = await rpc('delete_message', { id: m1msg.id }, A.token);
r = await rows(`messages?select=id&id=eq.${m1msg.id}`, A.token);
ok('admin deletes; without replies the row is gone', r.body.length === 0, JSON.stringify(r.body));

// replies + placeholder delete
r = await insert('messages', { room_id: room.id, body: 'eredeti', image_path: `${room.id}/${M1.id}/${randomUUID()}.png` }, M1.token);
const parent = r.body?.[0];
ok('post with own image path', !!parent?.id, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'kép', image_path: `${room.id}/${A.id}/x.png` }, M1.token);
ok("cannot reference someone else's image path", r.status >= 400, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'válasz', reply_to: parent.id }, A.token);
const reply = r.body?.[0];
ok('reply points at the message it answers', reply?.reply_to === parent.id, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'válasz a válaszra', reply_to: reply.id }, M1.token);
ok('a reply can be answered too', r.body?.[0]?.reply_to === reply.id, JSON.stringify(r.body));
r = await insert('messages', { room_id: room.id, body: 'semmire', reply_to: 2147483000 }, A.token);
ok('no replies to messages that do not exist', errMsg(r) === 'invalid_reply', JSON.stringify(r.body));

// pins: admins only, through pin_message; the flag cannot be written directly
r = await rpc('pin_message', { id: reply.id, pin: true }, M1.token);
ok('member cannot pin', errMsg(r) === 'not_allowed', errMsg(r));
r = await patch(`messages?id=eq.${reply.id}`, { pinned_at: new Date().toISOString() }, A.token);
ok('pinned_at is not directly writable', r.status >= 400, JSON.stringify(r.body));
r = await rpc('pin_message', { id: reply.id, pin: true }, A.token);
ok('admin pins', !!r.body?.pinned_at && r.body.pinned_by === A.id, JSON.stringify(r.body));
r = await rows(`messages?select=id&pinned_at=not.is.null&id=eq.${reply.id}`, M1.token);
ok('members see the pin', r.body?.length === 1, JSON.stringify(r.body));
r = await rpc('pin_message', { id: reply.id, pin: false }, A.token);
ok('admin unpins', r.body?.pinned_at === null, JSON.stringify(r.body));
r = await rows(`messages?select=id&body=ilike.*VÁLASZ A V*&user_id=eq.${M1.id}`, M1.token);
ok('search by text (ilike) works for members', r.body?.length === 1, JSON.stringify(r.body));
r = await rpc('delete_message', { id: parent.id }, M1.token);
ok('delete_message returns the image path to remove', typeof r.body === 'string' && r.body.endsWith('.png'), JSON.stringify(r.body));
r = await rows(`messages?select=id,body,image_path,deleted&id=in.(${parent.id},${reply.id})&order=id`, M1.token);
ok('replied to: placeholder stays, body and image removed, reply stays',
  r.body.length === 2 && r.body[0].deleted === true && r.body[0].body === '' && r.body[0].image_path === null,
  JSON.stringify(r.body));
r = await patch(`messages?id=eq.${parent.id}`, { body: 'vissza' }, M1.token);
ok('deleted placeholder cannot be edited back', denied(r), JSON.stringify(r.body));

// --- reactions ------------------------------------------------------------
r = await insert('reactions', { message_id: aMsg.id, emoji: '👍' }, M1.token);
ok('react', r.status < 300, JSON.stringify(r.body));
r = await call('/rest/v1/reactions?on_conflict=message_id,user_id,emoji', {
  method: 'POST', token: M1.token, headers: { Prefer: 'resolution=ignore-duplicates' },
  body: JSON.stringify({ message_id: aMsg.id, emoji: '👍' }),
});
r = await rows(`reactions?select=user_id&message_id=eq.${aMsg.id}&emoji=eq.👍`, M1.token);
ok('duplicate reaction ignored', r.body.length === 1, JSON.stringify(r.body));
r = await insert('reactions', { message_id: aMsg.id, emoji: '💩' }, M1.token);
ok('unknown emoji rejected', r.status >= 400, JSON.stringify(r.body));
await insert('reactions', { message_id: aMsg.id, emoji: '🔥' }, A.token);
r = await del(`reactions?message_id=eq.${aMsg.id}&emoji=eq.🔥`, M1.token);
r = await rows(`reactions?select=user_id&message_id=eq.${aMsg.id}&emoji=eq.🔥`, A.token);
ok("cannot remove someone else's reaction", r.body.length === 1, JSON.stringify(r.body));
r = await insert('reactions', { message_id: aMsg.id, emoji: '😂', user_id: A.id }, M1.token);
ok('cannot react as someone else', r.status >= 400, JSON.stringify(r.body));

// --- profile --------------------------------------------------------------
r = await rpc('update_profile', { new_username: 'a b', new_avatar: null }, M1.token);
ok('bad username rejected', errMsg(r) === 'username_invalid', errMsg(r));
const adminName = (await rows(`profiles?select=username&id=eq.${A.id}`, A.token)).body[0].username;
r = await rpc('update_profile', { new_username: adminName.toUpperCase(), new_avatar: null }, M1.token);
ok('taken username rejected (case-insensitive)', errMsg(r) === 'username_taken', errMsg(r));
r = await rpc('update_profile', { new_username: `Ákos_${tag}`.slice(0, 20), new_avatar: 'https://evil.example/t.gif' }, M1.token);
ok('foreign avatar URL rejected', errMsg(r) === 'avatar_invalid', errMsg(r));
r = await rpc('update_profile', { new_username: `Ákos_${tag}`.slice(0, 20), new_avatar: `${M1.id}/${randomUUID()}.webp` }, M1.token);
ok('own avatar path + accented name accepted', r.status < 300, errMsg(r));
r = await rpc('update_profile', { new_username: `Ákos_${tag}`.slice(0, 20), new_avatar: 'https://cdn.discordapp.com/avatars/1/abc.png' }, M1.token);
ok('avatar of an older Discord account is still accepted', r.status < 300, errMsg(r));
r = await rpc('update_profile', { new_username: 'kivulallo', new_avatar: null }, O.token);
ok('outsider cannot update profile', errMsg(r) === 'not_member', errMsg(r));
const evil = await signup('ev', { avatar_url: 'https://evil.example/t.gif' });
r = await rows(`profiles?select=avatar_url&id=eq.${evil.id}`, evil.token);
ok('signup ignores foreign avatar_url metadata', r.body?.[0] && r.body[0].avatar_url === null, JSON.stringify(r.body));

// --- profile cards and stats ----------------------------------------------
const goodCard = { effect: 'aurora', frame: 'orbit', name: 'glow', tint: 'ice', featured: ['first-word'], tagline: 'helló' };
r = await rpc('update_card', { new_bio: '  rólam  ', new_card: goodCard }, M1.token);
ok('member saves a card', r.status < 300, errMsg(r));
r = await rows(`profiles?select=bio,card&id=eq.${M1.id}`, A.token);
ok('others see the card and the trimmed bio', r.body?.[0]?.bio === 'rólam' && r.body[0].card?.tint === 'ice', JSON.stringify(r.body));
for (const [what, card] of [
  ['unknown effect', { effect: 'tűz' }], ['unknown key', { color: 'red' }], ['four featured', { featured: ['a', 'b', 'c', 'd'] }],
  ['unknown badge', { featured: ['god'] }], ['long tagline', { tagline: 'x'.repeat(41) }], ['not an object', ['scan']],
]) {
  r = await rpc('update_card', { new_bio: '', new_card: card }, M1.token);
  ok(`card refused: ${what}`, errMsg(r) === 'card_invalid', errMsg(r));
}
r = await rpc('update_card', { new_bio: 'x'.repeat(161), new_card: {} }, M1.token);
ok('bio over 160 refused', errMsg(r) === 'bio_too_long', errMsg(r));
r = await patch(`profiles?id=eq.${M1.id}`, { bio: 'direkt' }, M1.token);
ok('no direct profile update', denied(r), JSON.stringify(r.body));
r = await rpc('update_card', { new_bio: '', new_card: goodCard }, O.token);
ok('outsider cannot save a card', errMsg(r) === 'not_member', errMsg(r));
r = await rpc('member_stats', {}, M1.token);
const mine = r.body?.find?.((x) => x.user_id === M1.id);
ok('member_stats lists members with counts', mine && mine.messages >= 1 && mine.replies_given >= 1 && mine.role === 'member' && mine.join_rank >= 1, JSON.stringify(r.body).slice(0, 200));
r = await rpc('member_stats', {}, O.token);
ok('member_stats is empty for outsiders', Array.isArray(r.body) && r.body.length === 0, JSON.stringify(r.body).slice(0, 80));

// --- unread ---------------------------------------------------------------
r = await rows(`messages?select=id&room_id=eq.${room.id}&order=id.desc&limit=1`, M1.token);
await rpc('mark_read', { room: room.id, last_id: r.body[0].id }, M1.token);
await insert('messages', { room_id: room.id, body: 'új' }, A.token);
await insert('messages', { room_id: room.id, body: 'saját' }, M1.token);
await insert('messages', { room_id: room.id, body: 'válasz', reply_to: aMsg.id }, A.token);
r = await rpc('unread_counts', {}, M1.token);
const unread = r.body?.find?.((x) => x.room_id === room.id)?.unread;
ok("unread counts others' new messages, replies included", unread === 2, JSON.stringify(r.body));

// --- storage --------------------------------------------------------------
const imgPath = `${room.id}/${M1.id}/${randomUUID()}.png`;
r = await upload('chat', imgPath, M1.token);
ok('member uploads chat image', r.status === 200, JSON.stringify(r.body));
r = await upload('chat', `${room.id}/${A.id}/${randomUUID()}.png`, M1.token);
ok("cannot upload into someone else's folder", r.status >= 400, JSON.stringify(r.body));
r = await upload('chat', `${room.id}/${M1.id}/${randomUUID()}.txt`, M1.token, 'text/plain', Buffer.from('hi'));
ok('non-image upload rejected', r.status >= 400, JSON.stringify(r.body));
r = await upload('chat', `${room.id}/${O.id}/${randomUUID()}.png`, O.token);
ok('outsider cannot upload', r.status >= 400, JSON.stringify(r.body));
r = await call(`/storage/v1/object/authenticated/chat/${imgPath}`, { token: O.token });
ok('outsider cannot read chat file', r.status >= 400, String(r.status));
r = await call(`/storage/v1/object/authenticated/chat/${imgPath}`, { token: A.token });
ok('member can read chat file', r.status === 200, String(r.status));
const avPath = `${M1.id}/${randomUUID()}.png`;
r = await upload('avatars', avPath, M1.token);
ok('member uploads own avatar', r.status === 200, JSON.stringify(r.body));
r = await upload('avatars', `${A.id}/${randomUUID()}.png`, M1.token);
ok("cannot upload someone else's avatar", r.status >= 400, JSON.stringify(r.body));

// --- realtime -------------------------------------------------------------
const chM = channel(`forum-${tag}`, M1.token);
const chO = channel(`forum-${tag}`, O.token);
const chPub = channel(`forum-${tag}`, O.token, { isPrivate: false });
const [jm, jo, jp] = await Promise.all([chM.joined, chO.joined, chPub.joined]);
ok('member joins private realtime channel', jm.ok, jm.why);
ok('outsider cannot join private channel', !jo.ok, 'joined');
ok('public channels are disabled', !jp.ok, 'joined');
await insert('messages', { room_id: room.id, body: 'élő' }, A.token);
await sleep(3000);
ok('realtime delivers new messages to members', chM.events.some((e) => e.record?.body === 'élő'), JSON.stringify(chM.events).slice(0, 120));
ok('realtime delivers nothing to outsiders', chO.events.length === 0 && chPub.events.length === 0, JSON.stringify(chO.events));
chM.close(); chO.close(); chPub.close();

// --- kick / ban -------------------------------------------------------------
r = await rpc('create_invite', {}, A.token);
await rpc('redeem_invite', { code: r.body }, M2.token);
r = await rpc('create_invite', {}, M2.token);
ok('the new member cannot make codes either', errMsg(r) === 'not_allowed', errMsg(r));
r = await rpc('create_invite', {}, A.token);
r = await rpc('kick_member', { target: M2.id }, M1.token);
ok('non-admin cannot kick', errMsg(r) === 'not_allowed', errMsg(r));
r = await rpc('kick_member', { target: A.id }, A.token);
ok('admin cannot kick self', errMsg(r) === 'not_allowed', errMsg(r));
r = await rpc('kick_member', { target: M2.id }, A.token);
ok('admin kicks', r.status < 300, errMsg(r));
r = await rows('messages?select=id', M2.token);
ok('kicked member loses access', r.body.length === 0, JSON.stringify(r.body).slice(0, 80));
r = await rpc('create_invite', {}, A.token);
const back = r.body;
r = await rpc('redeem_invite', { code: back }, M2.token);
ok('kicked member cannot redeem again → banned', errMsg(r) === 'banned', errMsg(r));
r = await rpc('admin_overview', {}, A.token);
ok('admin_overview shows banned and who invited whom',
  r.body?.find?.((x) => x.user_id === M2.id)?.banned === true && !!r.body.find((x) => x.user_id === M1.id)?.invited_by_name,
  JSON.stringify(r.body).slice(0, 160));
r = await rpc('admin_overview', {}, M1.token);
ok('admin_overview is admin-only', errMsg(r) === 'not_allowed', errMsg(r));
await rpc('unban_member', { target: M2.id }, A.token);
r = await rpc('redeem_invite', { code: back }, M2.token);
ok('after unban the member can redeem a new code', r.status < 300, errMsg(r));

// --- files: owners delete their own (the app removes a deleted message's image this way) ---
r = await call(`/storage/v1/object/chat/${imgPath}`, { method: 'DELETE', token: M1.token, raw: true });
// Checked as M1: A fetched it above and the storage CDN may keep that copy briefly.
const gone = await call(`/storage/v1/object/authenticated/chat/${imgPath}`, { token: M1.token });
ok('owner deletes own chat image (file really gone)', r.status < 300 && gone.status >= 400, `${r.status} ${JSON.stringify(r.body)} / after: ${gone.status}`);
r = await call(`/storage/v1/object/avatars/${avPath}`, { method: 'DELETE', token: M1.token, raw: true });
const goneAv = await call(`/storage/v1/object/authenticated/avatars/${avPath}`, { token: M1.token });
ok('owner deletes own avatar (file really gone)', r.status < 300 && goneAv.status >= 400, `${r.status} ${JSON.stringify(r.body)} / after: ${goneAv.status}`);

// The test messages live in the main chat; deleting the test accounts (cleanup SQL) removes them.
console.log(`\n${failures === 0 ? 'ALL PASS' : `${failures} FAILED`}`);
console.log("cleanup SQL: delete from auth.users where email like 'mindspace-test-%@example.com';");
process.exitCode = failures === 0 ? 0 : 1;
}
