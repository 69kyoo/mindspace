-- mindspace forum: membership by invite (codes from admins), one main chat, messages, reactions, storage, realtime.
-- Run after schema.sql. Idempotent. Every rule that matters lives here: the browser is untrusted.

-- ===========================================================================
-- Membership
-- ===========================================================================
create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('admin', 'member')),
  invited_by uuid references auth.users (id) on delete set null,
  joined_at timestamptz not null default now()
);

create table if not exists public.banned (
  user_id uuid primary key references auth.users (id) on delete cascade,
  banned_at timestamptz not null default now()
);

create table if not exists public.invites (
  code text primary key check (code ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$'),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz, -- null: no end date
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);
-- Codes used to lapse after 7 days. Now a code works until it is used or revoked, and the
-- membership it opens lasts until a ban.
alter table public.invites alter column expires_at drop not null;
alter table public.invites alter column expires_at drop default;
update public.invites set expires_at = null where used_by is null and revoked_at is null;

create or replace function public.is_member()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.user_id = (select auth.uid()))
     and not exists (select 1 from public.banned b where b.user_id = (select auth.uid()));
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_member()
     and exists (select 1 from public.members m where m.user_id = (select auth.uid()) and m.role = 'admin');
$$;

revoke all on function public.is_member() from public;
revoke all on function public.is_admin() from public;
grant execute on function public.is_member() to authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.members enable row level security;
alter table public.banned enable row level security;
alter table public.invites enable row level security;
revoke all on table public.members, public.banned, public.invites from anon, authenticated;
grant select on table public.members to authenticated;

drop policy if exists "Members see the member list" on public.members;
create policy "Members see the member list" on public.members for select to authenticated
  using (public.is_member());

-- Profiles: only members (and the owner) see them. Replaces the schema.sql policy.
drop policy if exists "Profiles are visible to signed-in users" on public.profiles;
drop policy if exists "Profiles are visible to members and their owner" on public.profiles;
create policy "Profiles are visible to members and their owner" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_member());

-- Signup trigger: like schema.sql, but keeps an avatar URL only from Discord's CDN.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base text;
  candidate text;
  avatar text := meta ->> 'avatar_url';
  tries int := 0;
begin
  base := coalesce(
    nullif(meta ->> 'username', ''),
    nullif(meta -> 'custom_claims' ->> 'global_name', ''),
    nullif(meta ->> 'full_name', ''),
    nullif(meta ->> 'name', ''),
    'tag'
  );
  base := regexp_replace(base, '[^[:alnum:]_-]', '', 'g');
  if char_length(base) < 3 then
    base := rpad(coalesce(nullif(base, ''), 'tag'), 3, '_');
  end if;
  base := left(base, 20);

  candidate := base;
  while exists (select 1 from public.profiles p where lower(p.username) = lower(candidate)) loop
    tries := tries + 1;
    candidate := left(base, 15) || '_' || lpad((floor(random() * 10000))::int::text, 4, '0');
    if tries > 50 then
      candidate := left(base, 11) || '_' || left(replace(new.id::text, '-', ''), 8);
      exit;
    end if;
  end loop;

  if avatar is null or avatar !~ '^https://cdn\.discordapp\.com/[A-Za-z0-9/._-]+$' then
    avatar := null;
  end if;

  insert into public.profiles (id, username, avatar_url) values (new.id, candidate, avatar);
  return new;
end;
$$;

-- ===========================================================================
-- Invite RPCs
-- ===========================================================================
create or replace function public.normalize_invite(code text)
returns text language sql immutable set search_path = '' as $$
  select case when c ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$' then left(c, 4) || '-' || right(c, 4) end
  from (select upper(regexp_replace(coalesce(code, ''), '[\s-]', '', 'g')) as c) x;
$$;

create or replace function public.check_invite(code text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.invites i
    where i.code = public.normalize_invite(check_invite.code)
      and i.used_by is null and i.revoked_at is null and (i.expires_at is null or i.expires_at > now())
  );
$$;

create or replace function public.redeem_invite(code text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  inv public.invites;
begin
  if me is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.banned b where b.user_id = me) then raise exception 'banned'; end if;
  if exists (select 1 from public.members m where m.user_id = me) then raise exception 'already_member'; end if;

  select * into inv from public.invites i
  where i.code = public.normalize_invite(redeem_invite.code)
  for update;

  if inv.code is null or inv.used_by is not null or inv.revoked_at is not null or inv.expires_at <= now() then
    -- (a null expires_at compares as unknown: no end date)
    raise exception 'invite_invalid';
  end if;

  update public.invites set used_by = me, used_at = now() where invites.code = inv.code;
  insert into public.members (user_id, role, invited_by) values (me, 'member', inv.created_by);
end;
$$;

create or replace function public.create_invite()
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea;
  c text;
begin
  if not public.is_member() then raise exception 'not_member'; end if;
  if not public.is_admin() then raise exception 'not_allowed'; end if; -- only admins invite
  if (select count(*) from public.invites i
      where i.used_by is null and i.revoked_at is null and (i.expires_at is null or i.expires_at > now())) >= 50 then
    raise exception 'too_many_invites';
  end if;
  loop
    bytes := extensions.gen_random_bytes(8);
    c := '';
    for k in 0..7 loop
      c := c || substr(alphabet, (get_byte(bytes, k) % 31) + 1, 1);
    end loop;
    c := left(c, 4) || '-' || right(c, 4);
    exit when not exists (select 1 from public.invites i where i.code = c);
  end loop;
  insert into public.invites (code, created_by) values (c, auth.uid());
  return c;
end;
$$;

create or replace function public.revoke_invite(code text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  update public.invites i set revoked_at = now()
  where i.code = public.normalize_invite(revoke_invite.code)
    and i.used_by is null and i.revoked_at is null;
end;
$$;

-- Every code, for admins only. (The SQL function changes language, so it is dropped first.)
drop function if exists public.my_invites();
create function public.my_invites()
returns table (code text, created_at timestamptz, expires_at timestamptz, created_by_name text,
               used_by_name text, used_at timestamptz, revoked_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  return query
    select i.code, i.created_at, i.expires_at, pc.username, pu.username, i.used_at, i.revoked_at
    from public.invites i
    left join public.profiles pc on pc.id = i.created_by
    left join public.profiles pu on pu.id = i.used_by
    order by i.created_at desc
    limit 200;
end;
$$;

create or replace function public.kick_member(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() or target = auth.uid() then raise exception 'not_allowed'; end if;
  delete from public.members m where m.user_id = target;
  insert into public.banned (user_id) values (target) on conflict do nothing;
  update public.invites i set revoked_at = now()
  where i.created_by = target and i.used_by is null and i.revoked_at is null;
end;
$$;

create or replace function public.unban_member(target uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  delete from public.banned b where b.user_id = target;
end;
$$;

create or replace function public.admin_overview()
returns table (user_id uuid, username text, role text, invited_by_name text, joined_at timestamptz, banned boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  return query
    select p.id, p.username, m.role, pi.username, m.joined_at, (b.user_id is not null)
    from public.profiles p
    left join public.members m on m.user_id = p.id
    left join public.profiles pi on pi.id = m.invited_by
    left join public.banned b on b.user_id = p.id
    where m.user_id is not null or b.user_id is not null
    order by m.joined_at nulls last, p.username;
end;
$$;

-- ===========================================================================
-- Profile edits (validated; direct UPDATE stays revoked)
-- ===========================================================================
create or replace function public.update_profile(new_username text, new_avatar text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  name text := btrim(new_username);
begin
  if not public.is_member() then raise exception 'not_member'; end if;
  if name is null or name !~ '^[[:alnum:]_-]{3,20}$' then raise exception 'username_invalid'; end if;
  if exists (select 1 from public.profiles p where lower(p.username) = lower(name) and p.id <> me) then
    raise exception 'username_taken';
  end if;
  if new_avatar is not null
     and new_avatar !~ ('^' || me::text || '/[0-9a-f-]{36}\.(png|jpg|jpeg|gif|webp)$')
     and new_avatar !~ '^https://cdn\.discordapp\.com/[A-Za-z0-9/._-]+$' then
    raise exception 'avatar_invalid';
  end if;
  update public.profiles set username = name, avatar_url = new_avatar where id = me;
exception when unique_violation then
  raise exception 'username_taken';
end;
$$;

-- ===========================================================================
-- Rooms, messages, reactions, read markers
-- ===========================================================================
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 24 and name ~ '^[[:alnum:] _-]+$' and name = btrim(name)),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists rooms_name_lower_key on public.rooms (lower(name));

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  reply_to bigint references public.messages (id) on delete set null,
  body text not null default '' check (char_length(body) <= 4000),
  image_path text,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted boolean not null default false,
  constraint message_not_empty check (deleted or char_length(btrim(body)) > 0 or image_path is not null)
);
create index if not exists messages_room_id_idx on public.messages (room_id, id desc);

-- Threads became plain replies: a reply points at any message of its room. Old thread replies
-- keep pointing at what they answered; the thread column goes.
alter table public.messages add column if not exists reply_to bigint references public.messages (id) on delete set null;
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'messages' and column_name = 'parent_id') then
    update public.messages set reply_to = parent_id where parent_id is not null and reply_to is null;
    alter table public.messages drop column parent_id;
  end if;
end $$;
create index if not exists messages_reply_idx on public.messages (reply_to) where reply_to is not null;

-- Pins: admins pin messages through pin_message(); nobody writes these columns directly.
alter table public.messages add column if not exists pinned_at timestamptz;
alter table public.messages add column if not exists pinned_by uuid references auth.users (id) on delete set null;
create index if not exists messages_pinned_idx on public.messages (pinned_at desc) where pinned_at is not null;
create index if not exists messages_user_idx on public.messages (user_id);

create table if not exists public.reactions (
  message_id bigint not null references public.messages (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '😢', '🔥')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, emoji)
);

create table if not exists public.room_reads (
  user_id uuid not null references auth.users (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  last_read_id bigint not null default 0,
  primary key (user_id, room_id)
);

alter table public.rooms enable row level security;
alter table public.messages enable row level security;
alter table public.reactions enable row level security;
alter table public.room_reads enable row level security;
revoke all on table public.rooms, public.messages, public.reactions, public.room_reads from anon, authenticated;
grant select on table public.rooms to authenticated; -- one main chat: rooms are neither made nor deleted
grant select on table public.messages to authenticated;
grant insert (room_id, body, reply_to, image_path) on table public.messages to authenticated;
grant update (body) on table public.messages to authenticated;
grant select, delete on table public.reactions to authenticated;
grant insert (message_id, emoji) on table public.reactions to authenticated;

drop policy if exists "Members see rooms" on public.rooms;
create policy "Members see rooms" on public.rooms for select to authenticated using (public.is_member());
drop policy if exists "Members create rooms" on public.rooms;
drop policy if exists "Admins delete rooms" on public.rooms;

drop policy if exists "Members read messages" on public.messages;
create policy "Members read messages" on public.messages for select to authenticated using (public.is_member());
drop policy if exists "Members post as themselves" on public.messages;
create policy "Members post as themselves" on public.messages for insert to authenticated
  with check (
    public.is_member() and user_id = (select auth.uid()) and not deleted
    and (image_path is null or image_path ~ ('^' || room_id::text || '/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(png|jpg|jpeg|gif|webp)$'))
  );
drop policy if exists "Owners edit their messages" on public.messages;
create policy "Owners edit their messages" on public.messages for update to authenticated
  using (public.is_member() and user_id = (select auth.uid()) and not deleted)
  with check (user_id = (select auth.uid()) and not deleted);

drop policy if exists "Members read reactions" on public.reactions;
create policy "Members read reactions" on public.reactions for select to authenticated using (public.is_member());
drop policy if exists "Members react as themselves" on public.reactions;
create policy "Members react as themselves" on public.reactions for insert to authenticated
  with check (
    public.is_member() and user_id = (select auth.uid())
    and exists (select 1 from public.messages m where m.id = message_id and not m.deleted)
  );
drop policy if exists "Members remove own reactions" on public.reactions;
create policy "Members remove own reactions" on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- A reply stays in the room of the message it answers; edits are stamped.
create or replace function public.messages_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  p public.messages;
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.edited_at := null;
    if new.reply_to is not null then
      select * into p from public.messages where id = new.reply_to;
      if p.id is null or p.room_id <> new.room_id then
        raise exception 'invalid_reply';
      end if;
    end if;
  elsif new.body is distinct from old.body and not new.deleted then
    new.edited_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert or update on public.messages
  for each row execute function public.messages_guard();

-- Owner or admin. Nobody replied: the row goes (reactions cascade). Replied to: a placeholder stays.
-- Returns the image path so the client removes the file through the Storage API.
create or replace function public.delete_message(id bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare
  m public.messages;
begin
  select * into m from public.messages where messages.id = delete_message.id;
  if m.id is null or not public.is_member() or (m.user_id <> auth.uid() and not public.is_admin()) then
    raise exception 'not_allowed';
  end if;
  if exists (select 1 from public.messages r where r.reply_to = m.id) then
    update public.messages set deleted = true, body = '', image_path = null, pinned_at = null, pinned_by = null
    where messages.id = m.id;
    delete from public.reactions where message_id = m.id;
  else
    delete from public.messages where messages.id = m.id;
  end if;
  return m.image_path;
end;
$$;

create or replace function public.pin_message(id bigint, pin boolean)
returns public.messages language plpgsql security definer set search_path = '' as $$
declare
  m public.messages;
begin
  if not public.is_admin() then raise exception 'not_allowed'; end if;
  update public.messages set pinned_at = case when pin then now() end, pinned_by = case when pin then auth.uid() end
  where messages.id = pin_message.id and not messages.deleted
  returning * into m;
  if m.id is null then raise exception 'not_allowed'; end if;
  return m;
end;
$$;

-- ===========================================================================
-- Profile cards: a short bio and the card's look. Badges are not stored: every viewer
-- computes them from member_stats(), and anything locked falls back to the default.
-- The id lists below must match assets/js/lib/profileCard.js (a test checks it).
-- ===========================================================================
alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles add column if not exists card jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profile_bio_length;
alter table public.profiles add constraint profile_bio_length check (char_length(bio) <= 160);
alter table public.profiles drop constraint if exists profile_card_shape;
alter table public.profiles add constraint profile_card_shape
  check (jsonb_typeof(card) = 'object' and octet_length(card::text) <= 2000);

create or replace function public.update_card(new_bio text, new_card jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  effects text[] := array['none', 'scan', 'aurora', 'stars', 'pulse', 'glitch', 'halo'];
  frames text[] := array['none', 'ring', 'orbit', 'radar', 'beat', 'eclipse', 'crown'];
  names text[] := array['plain', 'glow', 'shimmer', 'neon', 'chrome'];
  tints text[] := array['white', 'ice', 'amber', 'violet', 'ember', 'jade'];
  badges text[] := array['founder', 'pioneer', 'first-word', 'talker', 'voice', 'legend', 'gatekeeper',
                         'recruiter', 'architect', 'liked', 'icon', 'veteran', 'ancient'];
  trimmed text := btrim(coalesce(new_bio, ''));
  k text;
  v jsonb;
  allowed text[];
begin
  if not public.is_member() then raise exception 'not_member'; end if;
  if char_length(trimmed) > 160 then raise exception 'bio_too_long'; end if;
  if new_card is null or jsonb_typeof(new_card) <> 'object' then raise exception 'card_invalid'; end if;
  for k, v in select * from jsonb_each(new_card) loop
    allowed := case k when 'effect' then effects when 'frame' then frames when 'name' then names
                      when 'tint' then tints else null end;
    if allowed is not null then
      if jsonb_typeof(v) <> 'string' or not ((v #>> '{}') = any (allowed)) then raise exception 'card_invalid'; end if;
    elsif k = 'featured' then
      if jsonb_typeof(v) <> 'array' or jsonb_array_length(v) > 3
         or exists (select 1 from jsonb_array_elements(v) e
                    where jsonb_typeof(e) <> 'string' or not ((e #>> '{}') = any (badges))) then
        raise exception 'card_invalid';
      end if;
    elsif k = 'tagline' then
      if jsonb_typeof(v) <> 'string' or char_length(v #>> '{}') > 40 then raise exception 'card_invalid'; end if;
    else
      raise exception 'card_invalid';
    end if;
  end loop;
  update public.profiles set bio = trimmed, card = new_card where id = auth.uid();
end;
$$;

-- What badges are computed from. Members only. (rooms_created became replies_given: the
-- return type changed, so the function is dropped first.)
drop function if exists public.member_stats();
create function public.member_stats()
returns table (user_id uuid, role text, joined_at timestamptz, join_rank int, messages int,
               reactions_received int, invites_used int, replies_given int)
language sql stable security definer set search_path = '' as $$
  select m.user_id, m.role, m.joined_at,
    (row_number() over (order by m.joined_at, m.user_id))::int,
    (select count(*) from public.messages x where x.user_id = m.user_id and not x.deleted)::int,
    (select count(*) from public.reactions r join public.messages x on x.id = r.message_id
      where x.user_id = m.user_id and r.user_id <> m.user_id)::int,
    (select count(*) from public.invites i where i.created_by = m.user_id and i.used_by is not null)::int,
    (select count(*) from public.messages x where x.user_id = m.user_id and x.reply_to is not null and not x.deleted)::int
  from public.members m
  where public.is_member();
$$;

create or replace function public.mark_read(room uuid, last_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'not_member'; end if;
  insert into public.room_reads (user_id, room_id, last_read_id) values (auth.uid(), room, last_id)
  on conflict (user_id, room_id) do update set last_read_id = greatest(room_reads.last_read_id, excluded.last_read_id);
end;
$$;

create or replace function public.unread_counts()
returns table (room_id uuid, unread int)
language sql stable security definer set search_path = '' as $$
  select r.id, count(m.id)::int
  from public.rooms r
  left join public.room_reads rr on rr.room_id = r.id and rr.user_id = auth.uid()
  join public.messages m on m.room_id = r.id
    and not m.deleted
    and m.user_id <> auth.uid()
    and m.id > coalesce(rr.last_read_id, 0)
  where public.is_member()
  group by r.id;
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'normalize_invite(text)', 'check_invite(text)', 'redeem_invite(text)', 'create_invite()',
    'revoke_invite(text)', 'my_invites()', 'kick_member(uuid)', 'unban_member(uuid)', 'admin_overview()',
    'update_profile(text, text)', 'update_card(text, jsonb)', 'member_stats()', 'delete_message(bigint)', 'pin_message(bigint, boolean)', 'mark_read(uuid, bigint)', 'unread_counts()'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant execute on function public.check_invite(text) to anon;

-- ===========================================================================
-- Storage: private buckets, members only
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('chat', 'chat', false, 5242880, array['image/png', 'image/jpeg', 'image/gif', 'image/webp']),
  ('avatars', 'avatars', false, 5242880, array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Members read forum files" on storage.objects;
create policy "Members read forum files" on storage.objects for select to authenticated
  using (bucket_id in ('chat', 'avatars') and public.is_member());
drop policy if exists "Members upload chat images to their folder" on storage.objects;
create policy "Members upload chat images to their folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and public.is_member() and (storage.foldername(name))[2] = (select auth.uid())::text);
drop policy if exists "Owners or admins delete chat images" on storage.objects;
create policy "Owners or admins delete chat images" on storage.objects for delete to authenticated
  using (bucket_id = 'chat' and ((storage.foldername(name))[2] = (select auth.uid())::text or public.is_admin()));
drop policy if exists "Members upload their avatar" on storage.objects;
create policy "Members upload their avatar" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and public.is_member() and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Owners delete their avatar" on storage.objects;
create policy "Owners delete their avatar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ===========================================================================
-- Realtime: database changes + private channels (presence, typing) for members only.
-- Also turn OFF "Allow public access" in Realtime settings so every channel is private.
-- ===========================================================================
do $$
declare t text;
begin
  foreach t in array array['messages', 'reactions', 'rooms', 'profiles'] loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

drop policy if exists "Members use private channels" on realtime.messages;
create policy "Members use private channels" on realtime.messages for select to authenticated
  using (public.is_member());
drop policy if exists "Members send on private channels" on realtime.messages;
create policy "Members send on private channels" on realtime.messages for insert to authenticated
  with check (public.is_member());

-- ===========================================================================
-- Bootstrap: the owner is the first admin; the one main chat.
-- Keyed on the owner's fixed account id (a username can be changed and taken over), and only
-- while there is no admin at all, so re-running this file never hands out admin rights.
-- ===========================================================================
insert into public.members (user_id, role)
select u.id, 'admin' from auth.users u
where u.id = 'be5ec644-851d-405d-9e2a-a72690a16909'
  and not exists (select 1 from public.members m where m.role = 'admin')
on conflict (user_id) do update set role = 'admin';

-- Earlier there were several rooms: everything moves into the oldest one, which becomes the
-- main chat (message ids keep the order; the others go, their read markers with them).
do $$
declare main uuid;
begin
  select r.id into main from public.rooms r order by r.created_at, r.id limit 1;
  if main is null then
    insert into public.rooms (name, created_by)
    select 'Fő chat', u.id from auth.users u where u.id = 'be5ec644-851d-405d-9e2a-a72690a16909'
    returning id into main;
  end if;
  if main is not null then
    update public.rooms set name = 'Fő chat' where id = main and name <> 'Fő chat';
    update public.messages set room_id = main where room_id <> main;
    delete from public.rooms where id <> main;
  end if;
end $$;
