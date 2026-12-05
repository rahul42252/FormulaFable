-- Formula Fable: Backend Admin Control & Remote Frontend Config SQL
-- Paste into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- https://supabase.com/dashboard/project/tcxnzzggcytocposhvje/sql/new

-- 1. Admin Users Table
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  role text not null default 'superadmin',
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "Admins can view own admin record" on public.admin_users;
create policy "Admins can view own admin record"
  on public.admin_users
  for select
  to authenticated
  using (auth.uid() = user_id);

-- Helper: checks whether current signed-in user is an admin
create or replace function public.is_formula_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users a
    where a.user_id = auth.uid()
  );
$$;

-- 2. Remote Frontend Config Table (controls all modes, features, banners, scoring, custom content)
create table if not exists public.app_config (
  id text primary key default 'global',
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.app_config enable row level security;

drop policy if exists "Everyone can read public app_config" on public.app_config;
create policy "Everyone can read public app_config"
  on public.app_config
  for select
  to anon, authenticated
  using (id = 'global');

drop policy if exists "Admins can insert app_config" on public.app_config;
create policy "Admins can insert app_config"
  on public.app_config
  for insert
  to authenticated
  with check (public.is_formula_admin());

drop policy if exists "Admins can update app_config" on public.app_config;
create policy "Admins can update app_config"
  on public.app_config
  for update
  to authenticated
  using (public.is_formula_admin())
  with check (public.is_formula_admin());

drop policy if exists "Admins can delete app_config" on public.app_config;
create policy "Admins can delete app_config"
  on public.app_config
  for delete
  to authenticated
  using (public.is_formula_admin());

insert into public.app_config (id, config)
values (
  'global',
  '{
    "maintenanceMode": false,
    "maintenanceMessage": "Formula Fable is undergoing quick maintenance. Please check back in a few minutes.",
    "announcementBanner": "",
    "announcementTone": "info",
    "features": {
      "campaign": true,
      "practice": true,
      "dailyChallenge": true,
      "timedMode": true,
      "multiplayerDuel": true,
      "friends": true,
      "globalChat": true,
      "leaderboard": true,
      "autocomplete": true,
      "sound": true,
      "requireLoginForWorld3": true
    },
    "rules": {
      "baseLevelPoints": 100,
      "hintPenalty": 20,
      "maxSpeedBonus": 50,
      "speedDecayPerSec": 1.5,
      "duelInviteExpirySec": 120,
      "defaultDuelRounds": 5,
      "unlockAllWorlds": false
    },
    "disabledWorlds": [],
    "levelOverrides": {},
    "customPracticeScenarios": {},
    "dailyOverride": null
  }'::jsonb
)
on conflict (id) do nothing;

alter table public.app_config replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'app_config'
  ) then
    alter publication supabase_realtime add table public.app_config;
  end if;
end $$;

-- 3. Additive Admin RLS Policies (do not remove or weaken existing player policies)
drop policy if exists "Admins can manage profiles" on public.profiles;
create policy "Admins can manage profiles"
  on public.profiles
  for all
  to authenticated
  using (public.is_formula_admin())
  with check (public.is_formula_admin());

drop policy if exists "Admins can manage player_progress" on public.player_progress;
create policy "Admins can manage player_progress"
  on public.player_progress
  for all
  to authenticated
  using (public.is_formula_admin())
  with check (public.is_formula_admin());

drop policy if exists "Admins can manage leaderboard" on public.leaderboard;
create policy "Admins can manage leaderboard"
  on public.leaderboard
  for all
  to authenticated
  using (public.is_formula_admin())
  with check (public.is_formula_admin());

drop policy if exists "Admins can manage friendships" on public.friendships;
create policy "Admins can manage friendships"
  on public.friendships
  for all
  to authenticated
  using (public.is_formula_admin())
  with check (public.is_formula_admin());

drop policy if exists "Admins can manage duel_invites" on public.duel_invites;
create policy "Admins can manage duel_invites"
  on public.duel_invites
  for all
  to authenticated
  using (public.is_formula_admin())
  with check (public.is_formula_admin());

drop policy if exists "Admins can manage global_chat_messages" on public.global_chat_messages;
create policy "Admins can manage global_chat_messages"
  on public.global_chat_messages
  for all
  to authenticated
  using (public.is_formula_admin())
  with check (public.is_formula_admin());

-- 4. Admin RPC Functions (strictly gated by public.is_formula_admin())
create or replace function public.admin_list_users()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  result jsonb;
begin
  if not public.is_formula_admin() then
    raise exception 'Unauthorized: admin access required';
  end if;

  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc), '[]'::jsonb)
  into result
  from (
    select
      u.id,
      u.email,
      u.created_at,
      u.last_sign_in_at,
      u.email_confirmed_at,
      u.banned_until,
      coalesce(p.username, u.raw_user_meta_data ->> 'full_name', pp.player_name, 'Excel Explorer') as username,
      pp.player_name,
      pp.progress,
      pp.updated_at as progress_updated_at
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.player_progress pp on pp.user_id = u.id
    order by u.created_at desc
  ) t;

  return result;
end;
$$;

create or replace function public.admin_get_analytics()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  res jsonb;
begin
  if not public.is_formula_admin() then
    raise exception 'Unauthorized: admin access required';
  end if;

  res := jsonb_build_object(
    'totalUsers', (select count(*) from auth.users),
    'confirmedUsers', (select count(*) from auth.users where email_confirmed_at is not null),
    'usersWithProgress', (select count(*) from public.player_progress),
    'totalProfiles', (select count(*) from public.profiles),
    'leaderboardEntries', (select count(*) from public.leaderboard),
    'acceptedFriendships', (select count(*) from public.friendships where status = 'accepted'),
    'pendingFriendships', (select count(*) from public.friendships where status = 'pending'),
    'totalDuelInvites', (select count(*) from public.duel_invites),
    'acceptedDuelInvites', (select count(*) from public.duel_invites where status = 'accepted'),
    'chatMessagesTotal', (select count(*) from public.global_chat_messages),
    'chatMessagesToday', (select count(*) from public.global_chat_messages where created_at >= date_trunc('day', now()))
  );

  return res;
end;
$$;

create or replace function public.admin_update_user_account(
  target_user_id uuid,
  new_username text default null,
  set_banned boolean default null,
  set_email_confirmed boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  clean_name text;
begin
  if not public.is_formula_admin() then
    raise exception 'Unauthorized: admin access required';
  end if;

  if new_username is not null and char_length(trim(new_username)) > 0 then
    clean_name := left(trim(new_username), 28);
    insert into public.profiles (id, username, updated_at)
    values (target_user_id, clean_name, now())
    on conflict (id) do update
      set username = excluded.username,
          updated_at = now();

    update auth.users
    set raw_user_meta_data = jsonb_set(
          coalesce(raw_user_meta_data, '{}'::jsonb),
          '{full_name}',
          to_jsonb(clean_name),
          true
        ),
        updated_at = now()
    where id = target_user_id;

    update public.player_progress
    set player_name = clean_name,
        updated_at = now()
    where user_id = target_user_id;
  end if;

  if set_banned is not null then
    update auth.users
    set banned_until = case when set_banned then now() + interval '100 years' else null end,
        updated_at = now()
    where id = target_user_id;
  end if;

  if set_email_confirmed = true then
    update auth.users
    set email_confirmed_at = coalesce(email_confirmed_at, now()),
        updated_at = now()
    where id = target_user_id;
  end if;

  return jsonb_build_object('ok', true, 'user_id', target_user_id);
end;
$$;

create or replace function public.admin_upsert_player_progress(
  target_user_id uuid,
  new_player_name text,
  new_progress jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_name text;
begin
  if not public.is_formula_admin() then
    raise exception 'Unauthorized: admin access required';
  end if;

  clean_name := left(coalesce(nullif(trim(new_player_name), ''), 'Excel Explorer'), 28);

  insert into public.player_progress (user_id, player_name, progress, updated_at)
  values (target_user_id, clean_name, coalesce(new_progress, '{}'::jsonb), now())
  on conflict (user_id) do update
    set player_name = excluded.player_name,
        progress = excluded.progress,
        updated_at = now();

  return jsonb_build_object('ok', true, 'user_id', target_user_id);
end;
$$;

grant execute on function public.is_formula_admin() to authenticated;
grant execute on function public.admin_list_users() to authenticated;
grant execute on function public.admin_get_analytics() to authenticated;
grant execute on function public.admin_update_user_account(uuid, text, boolean, boolean) to authenticated;
grant execute on function public.admin_upsert_player_progress(uuid, text, jsonb) to authenticated;

-- 5. IMPORTANT: Add your Admin account (replace email below with your own signed-up email and run!)
-- insert into public.admin_users (user_id, email, role)
-- select id, email, 'superadmin'
-- from auth.users
-- where lower(email) = lower('your-email@example.com')
-- on conflict (user_id) do nothing;
