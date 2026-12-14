-- mindspace: user profiles for the chat forum.
-- Idempotent: safe to run more than once (Supabase SQL editor or Management API).

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  avatar_url text,
  created_at timestamptz not null default now(),
  constraint username_length check (char_length(username) between 3 and 20)
);

create unique index if not exists profiles_username_lower_key
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

-- Explicit grants: do not rely on the project's "grant API access to new tables" default.
-- Anonymous visitors get nothing; signed-in users may only read profiles.
-- Names and avatars are set by the signup trigger. Direct edits stay off until a rename
-- flow exists that validates names and avatar URLs (otherwise: look-alike names, tracking URLs).
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

-- Who may read profiles is decided in forum.sql (members and the owner only).
drop policy if exists "Profiles are visible to signed-in users" on public.profiles;

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Lets the registration form check a name before signing up (without exposing profiles).
create or replace function public.username_available(name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles p where lower(p.username) = lower(trim(name))
  );
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Creates the profile when a user signs up (email form or Discord).
-- Never fails on a name clash: it appends _1234-style suffixes instead.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base text;
  candidate text;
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

  -- Avatar URLs are kept only from Discord's CDN (signup metadata is user-controlled).
  insert into public.profiles (id, username, avatar_url)
  values (new.id, candidate,
          case when meta ->> 'avatar_url' ~ '^https://cdn\.discordapp\.com/[A-Za-z0-9/._-]+$'
               then meta ->> 'avatar_url' end);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
