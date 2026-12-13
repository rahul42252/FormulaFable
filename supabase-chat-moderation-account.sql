-- Formula Fable: Chat Auth/RLS, Account Status, Moderation Panel, Audit Log & Account Lifecycle
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New Query -> Run:
-- https://supabase.com/dashboard/project/tcxnzzggcytocposhvje/sql/new

-- ============================================================================
-- 1. EXTEND public.profiles WITH ROLE, ACCOUNT STATUS & MODERATION FIELDS
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(trim(username)) >= 1 and char_length(username) <= 28),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists role text not null default 'user',
  add column if not exists account_status text not null default 'active',
  add column if not exists status_reason text not null default '',
  add column if not exists status_until timestamptz,
  add column if not exists muted_until timestamptz,
  add column if not exists pending_warning_reason text,
  add column if not exists pending_warning_at timestamptz,
  add column if not exists created_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_role_check') then
    alter table public.profiles
      add constraint profiles_role_check check (role in ('user', 'admin'));
  end if;

  if not exists (select 1 from pg_constraint where conname = 'profiles_account_status_check') then
    alter table public.profiles
      add constraint profiles_account_status_check check (account_status in ('active', 'deactivated', 'suspended', 'banned'));
  end if;
end $$;

-- Backfill profile join date from auth.users.created_at when older
update public.profiles p
set created_at = coalesce(u.created_at, p.created_at, now())
from auth.users u
where u.id = p.id
  and u.created_at is not null
  and p.created_at > u.created_at;

create index if not exists profiles_role_idx on public.profiles (role);
create index if not exists profiles_status_idx on public.profiles (account_status);
create index if not exists profiles_username_lower_prefix_idx
  on public.profiles (lower(username) text_pattern_ops);

-- Keep new user registration trigger defaulting safely to user/active
create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_name text;
  candidate text;
begin
  base_name := left(
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      'Player_' || substr(new.id::text, 1, 6)
    ),
    28
  );
  candidate := base_name;

  if exists (select 1 from public.profiles p where lower(p.username) = lower(candidate) and p.id <> new.id) then
    candidate := left(base_name, 22) || '_' || substr(new.id::text, 1, 5);
  end if;

  insert into public.profiles (id, username, role, account_status, created_at, updated_at)
  values (new.id, candidate, 'user', 'active', coalesce(new.created_at, now()), now())
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();


-- ============================================================================
-- 2. SECURITY-DEFINER ROLE & ACCOUNT STATUS HELPER FUNCTIONS
-- ============================================================================
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
        and p.account_status = 'active'
    );
$$;

create or replace function public.is_account_active()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and (
          p.account_status = 'active'
          or (
            p.account_status = 'suspended'
            and p.status_until is not null
            and p.status_until <= now()
          )
        )
    );
$$;

create or replace function public.is_not_muted()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and (p.muted_until is null or p.muted_until <= now())
    );
$$;

-- Protect restricted moderation columns against direct client tampering
create or replace function public.profiles_guard_restricted_columns()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if current_setting('app.bypass_profile_guard', true) = '1' then
    return new;
  end if;

  -- Allow service_role / SQL Editor maintenance calls when auth.uid() is null
  if auth.uid() is null then
    return new;
  end if;

  if new.role is distinct from old.role
    or new.account_status is distinct from old.account_status
    or new.status_reason is distinct from old.status_reason
    or new.status_until is distinct from old.status_until
    or new.muted_until is distinct from old.muted_until
    or new.pending_warning_reason is distinct from old.pending_warning_reason
    or new.pending_warning_at is distinct from old.pending_warning_at
  then
    raise exception 'Permission denied: cannot modify restricted role or moderation fields directly.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_guard_restricted_columns on public.profiles;
create trigger trg_profiles_guard_restricted_columns
  before update on public.profiles
  for each row execute function public.profiles_guard_restricted_columns();

grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_account_active() to authenticated;
grant execute on function public.is_not_muted() to authenticated;


-- ============================================================================
-- 3. CHAT TABLE (global_chat_messages): SOFT DELETE, TRIM/300 CHARS, RATE LIMIT, RLS
-- ============================================================================
create table if not exists public.global_chat_messages (
  id text primary key default gen_random_uuid()::text,
  tab_id text not null default '',
  user_id uuid references auth.users(id) on delete set null,
  username text not null default 'Player',
  name text not null default 'Player',
  text text not null,
  created_at timestamptz not null default now(),
  is_deleted boolean not null default false,
  deleted_by uuid references auth.users(id) on delete set null,
  deleted_at timestamptz
);

alter table public.global_chat_messages
  add column if not exists tab_id text not null default '',
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists username text not null default 'Player',
  add column if not exists name text not null default 'Player',
  add column if not exists is_deleted boolean not null default false,
  add column if not exists deleted_by uuid references auth.users(id) on delete set null,
  add column if not exists deleted_at timestamptz;

-- Backfill username snapshot on any older chat rows
update public.global_chat_messages m
set username = coalesce(
  nullif(trim(m.username), ''),
  nullif(trim(m.name), ''),
  'Player'
)
where m.username is null or trim(m.username) = '' or m.username = 'Player';

-- Clean any legacy empty/over-long texts before adding check constraint
delete from public.global_chat_messages where text is null or char_length(trim(text)) = 0;
update public.global_chat_messages set text = left(trim(text), 300) where char_length(trim(text)) > 300 or text <> trim(text);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'global_chat_text_length_check') then
    alter table public.global_chat_messages
      add constraint global_chat_text_length_check
      check (char_length(trim(text)) >= 1 and char_length(text) <= 300);
  end if;
end $$;

create index if not exists global_chat_created_at_idx on public.global_chat_messages (created_at desc);
create index if not exists global_chat_user_created_idx on public.global_chat_messages (user_id, created_at desc);
create index if not exists global_chat_username_prefix_idx on public.global_chat_messages (lower(username) text_pattern_ops);

create or replace function public.global_chat_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_username text;
begin
  new.id := coalesce(nullif(trim(new.id), ''), gen_random_uuid()::text);
  new.text := trim(coalesce(new.text, ''));

  if char_length(new.text) < 1 then
    raise exception 'Message cannot be empty.';
  end if;
  if char_length(new.text) > 300 then
    raise exception 'Message cannot exceed 300 characters.';
  end if;

  -- Authenticated user inserts: snapshot username server-side & enforce 1 msg / 2 sec rate limit
  if v_uid is not null then
    if exists (
      select 1
      from public.global_chat_messages m
      where m.user_id = v_uid
        and m.created_at > now() - interval '2 seconds'
    ) then
      raise exception 'Rate limit: please wait 2 seconds between messages.' using errcode = 'P0001';
    end if;

    select p.username into v_username
    from public.profiles p
    where p.id = v_uid;

    v_username := left(coalesce(nullif(trim(v_username), ''), nullif(trim(new.username), ''), nullif(trim(new.name), ''), 'Player'), 40);
    new.user_id := v_uid;
    new.username := v_username;
    new.name := v_username;
    new.created_at := now();
    new.is_deleted := false;
    new.deleted_by := null;
    new.deleted_at := null;
  else
    v_username := left(coalesce(nullif(trim(new.username), ''), nullif(trim(new.name), ''), 'Player'), 40);
    new.username := v_username;
    new.name := v_username;
    new.created_at := coalesce(new.created_at, now());
  end if;

  return new;
end;
$$;

drop trigger if exists trg_global_chat_before_insert on public.global_chat_messages;
create trigger trg_global_chat_before_insert
  before insert on public.global_chat_messages
  for each row execute function public.global_chat_before_insert();

alter table public.global_chat_messages enable row level security;

-- Drop any legacy permissive/anon policies safely
do $$
declare
  pol record;
begin
  for pol in
    select policyname
    from pg_policies
    where schemaname = 'public' and tablename = 'global_chat_messages'
  loop
    execute format('drop policy if exists %I on public.global_chat_messages', pol.policyname);
  end loop;
end $$;

-- Active authenticated users can read non-deleted messages (except deactivated users; anonymized deleted-user messages remain visible)
create policy "Active users can read non-deleted chat messages"
  on public.global_chat_messages
  for select
  to authenticated
  using (
    public.is_account_active()
    and is_deleted = false
    and (
      user_id is null
      or exists (
        select 1
        from public.profiles p
        where p.id = global_chat_messages.user_id
          and p.account_status <> 'deactivated'
      )
    )
  );

-- Admins can read all chat messages including soft-deleted ones
create policy "Admins can read all chat messages"
  on public.global_chat_messages
  for select
  to authenticated
  using (public.is_admin());

-- Active non-muted users can insert messages only as themselves
create policy "Active unmuted users can send chat messages"
  on public.global_chat_messages
  for insert
  to authenticated
  with check (
    public.is_account_active()
    and public.is_not_muted()
    and auth.uid() is not null
    and user_id = auth.uid()
    and is_deleted = false
  );

-- Only admins can soft-delete/update messages
create policy "Admins can update chat messages"
  on public.global_chat_messages
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke delete on public.global_chat_messages from anon, authenticated;


-- ============================================================================
-- 4. APPEND-ONLY MODERATION AUDIT LOG TABLE (moderation_actions)
-- ============================================================================
create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  target_user_id uuid,
  target_username text not null,
  action text not null check (
    action in ('warn', 'mute', 'suspend', 'ban', 'unmute', 'unsuspend', 'unban', 'delete_message')
  ),
  reason text not null check (char_length(trim(reason)) >= 1 and char_length(reason) <= 500),
  duration text,
  expires_at timestamptz,
  message_id text references public.global_chat_messages(id) on delete set null,
  admin_id uuid,
  admin_username text not null default 'Admin',
  created_at timestamptz not null default now()
);

-- Keep audit log rows strictly immutable when auth.users rows are deleted
alter table if exists public.moderation_actions
  drop constraint if exists moderation_actions_target_user_id_fkey,
  drop constraint if exists moderation_actions_admin_id_fkey;

create index if not exists moderation_actions_target_idx
  on public.moderation_actions (target_user_id, created_at desc);
create index if not exists moderation_actions_created_idx
  on public.moderation_actions (created_at desc);
create index if not exists moderation_actions_action_idx
  on public.moderation_actions (action, created_at desc);

create or replace function public.moderation_actions_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'moderation_actions is append-only: updates and deletes are not permitted.';
end;
$$;

drop trigger if exists trg_moderation_actions_no_update on public.moderation_actions;
create trigger trg_moderation_actions_no_update
  before update on public.moderation_actions
  for each row execute function public.moderation_actions_append_only();

drop trigger if exists trg_moderation_actions_no_delete on public.moderation_actions;
create trigger trg_moderation_actions_no_delete
  before delete on public.moderation_actions
  for each row execute function public.moderation_actions_append_only();

revoke update, delete on public.moderation_actions from anon, authenticated;

alter table public.moderation_actions enable row level security;

drop policy if exists "Only admins can read moderation_actions" on public.moderation_actions;
create policy "Only admins can read moderation_actions"
  on public.moderation_actions
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Only admins can insert moderation_actions" on public.moderation_actions;
create policy "Only admins can insert moderation_actions"
  on public.moderation_actions
  for insert
  to authenticated
  with check (
    public.is_admin()
    and admin_id = auth.uid()
    and (target_user_id is null or target_user_id <> auth.uid())
    and not exists (
      select 1
      from public.profiles tp
      where tp.id = moderation_actions.target_user_id
        and tp.role = 'admin'
    )
  );


-- ============================================================================
-- 5. HARDEN EXISTING RLS POLICIES & SEARCH RPCs FOR ACCOUNT STATUS
-- ============================================================================
-- 5a. public.profiles policies
alter table public.profiles enable row level security;

drop policy if exists "Authenticated users can read public usernames" on public.profiles;
drop policy if exists "Active users and owners can read profiles" on public.profiles;
create policy "Active users and owners can read profiles"
  on public.profiles
  for select
  to authenticated
  using (
    public.is_admin()
    or auth.uid() = id
    or (public.is_account_active() and account_status <> 'deactivated')
  );

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (
    auth.uid() = id
    and role = 'user'
    and account_status = 'active'
    and status_reason = ''
    and status_until is null
    and muted_until is null
  );

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id and public.is_account_active())
  with check (auth.uid() = id and public.is_account_active());

drop policy if exists "Admins can manage profiles" on public.profiles;
drop policy if exists "Admins can read all profiles" on public.profiles;
create policy "Admins can read all profiles"
  on public.profiles
  for select
  to authenticated
  using (public.is_admin());

-- 5b. public.friendships policies (enforce active account on writes)
drop policy if exists "Users can send friend requests as requester" on public.friendships;
create policy "Users can send friend requests as requester"
  on public.friendships
  for insert
  to authenticated
  with check (
    public.is_account_active()
    and auth.uid() = requester_id
    and status = 'pending'
    and requester_id <> addressee_id
    and exists (
      select 1 from public.profiles ap
      where ap.id = addressee_id
        and ap.account_status = 'active'
    )
  );

drop policy if exists "Only addressee can accept pending request" on public.friendships;
create policy "Only addressee can accept pending request"
  on public.friendships
  for update
  to authenticated
  using (public.is_account_active() and auth.uid() = addressee_id and status = 'pending')
  with check (public.is_account_active() and auth.uid() = addressee_id and status = 'accepted');

drop policy if exists "Either participant can decline or unfriend" on public.friendships;
create policy "Either participant can decline or unfriend"
  on public.friendships
  for delete
  to authenticated
  using (public.is_account_active() and (auth.uid() = requester_id or auth.uid() = addressee_id));

create or replace function public.delete_friendship(
  p_friendship_id uuid default null,
  p_other_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_viewer uuid := auth.uid();
  v_deleted_count integer := 0;
begin
  if v_viewer is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;
  if not public.is_account_active() then
    return jsonb_build_object('ok', false, 'message', 'Your account is currently restricted or deactivated.');
  end if;

  delete from public.friendships f
  where (f.requester_id = v_viewer or f.addressee_id = v_viewer)
    and (
      (p_friendship_id is not null and f.id = p_friendship_id)
      or (
        p_other_user_id is not null
        and (
          (f.requester_id = v_viewer and f.addressee_id = p_other_user_id)
          or (f.requester_id = p_other_user_id and f.addressee_id = v_viewer)
        )
      )
    );

  get diagnostics v_deleted_count = row_count;
  return jsonb_build_object(
    'ok', true,
    'deleted_count', v_deleted_count,
    'already_gone', v_deleted_count = 0
  );
end;
$$;

-- 5c. public.duel_invites policies (enforce active account on writes)
drop policy if exists "Friends can send duel invites" on public.duel_invites;
create policy "Friends can send duel invites"
  on public.duel_invites
  for insert
  to authenticated
  with check (
    public.is_account_active()
    and auth.uid() = sender_id
    and status = 'pending'
    and sender_id <> receiver_id
    and exists (
      select 1 from public.profiles rp
      where rp.id = receiver_id
        and rp.account_status = 'active'
    )
    and exists (
      select 1
      from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = auth.uid() and f.addressee_id = receiver_id)
          or (f.addressee_id = auth.uid() and f.requester_id = receiver_id)
        )
    )
  );

drop policy if exists "Receiver can respond to duel invite" on public.duel_invites;
create policy "Receiver can respond to duel invite"
  on public.duel_invites
  for update
  to authenticated
  using (public.is_account_active() and auth.uid() = receiver_id and status = 'pending')
  with check (
    public.is_account_active()
    and auth.uid() = receiver_id
    and (
      (status = 'accepted' and expires_at > now())
      or status in ('declined', 'expired')
    )
  );

-- 5d. Hide deactivated accounts in public profile & players directory RPCs
create or replace function public.get_player_public_profile(target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_viewer uuid := auth.uid();
  v_prof record;
  v_prog jsonb := '{}'::jsonb;
  v_prog_updated timestamptz;
  v_last_seen timestamptz;
  v_activity_label text := 'Recently joined';
  v_rel record;
  v_rel_status text := 'none';
  v_rel_dir text := null;
  v_friendship_id uuid := null;
  v_is_self boolean := (v_viewer is not null and v_viewer = target_user_id);
  v_is_friend boolean := false;
  v_can_view_stats boolean := false;

  v_level_scores jsonb := '{}'::jsonb;
  v_completed_keys jsonb := '[]'::jsonb;
  v_level_sum integer := 0;
  v_weekend_bonus integer := 0;
  v_total_score integer := 0;
  v_no_assist_count integer := 0;
  v_badges jsonb := '[]'::jsonb;
  v_badges_count integer := 0;
  v_best_streak integer := 0;
  v_current_streak integer := 0;
  v_highest_world integer := 0;
  v_daily_streak integer := 0;
  v_best_daily_streak integer := 0;
  v_daily_points integer := 0;

  v_best_campaign integer := 0;
  v_best_timed_score integer := 0;
  v_best_timed_sec numeric := null;
  v_best_weekend integer := 0;
  v_campaign_rank integer := null;

  v_duel_played integer := 0;
  v_duel_wins integer := 0;
  v_duel_losses integer := 0;
  v_duel_ties integer := 0;
  v_h2h_played integer := 0;
  v_h2h_viewer_wins integer := 0;
  v_h2h_target_wins integer := 0;
  v_h2h_ties integer := 0;
begin
  if target_user_id is null then
    return jsonb_build_object('found', false);
  end if;

  select id, username, bio, favorite_formula, profile_visibility, last_active_at, updated_at, account_status
    into v_prof
  from public.profiles
  where id = target_user_id;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  if v_prof.account_status = 'deactivated' and not v_is_self and not public.is_admin() then
    return jsonb_build_object('found', false);
  end if;

  if v_is_self then
    v_rel_status := 'self';
  elsif v_viewer is not null then
    select id, requester_id, addressee_id, status
      into v_rel
    from public.friendships
    where (requester_id = v_viewer and addressee_id = target_user_id)
       or (requester_id = target_user_id and addressee_id = v_viewer)
    limit 1;

    if found then
      v_friendship_id := v_rel.id;
      v_rel_status := v_rel.status;
      if v_rel.status = 'accepted' then
        v_is_friend := true;
        v_rel_dir := 'accepted';
      elsif v_rel.requester_id = v_viewer then
        v_rel_dir := 'outgoing';
      else
        v_rel_dir := 'incoming';
      end if;
    end if;
  end if;

  v_can_view_stats := (
    v_is_self
    or coalesce(v_prof.profile_visibility, 'everyone') = 'everyone'
    or v_is_friend
  );

  select progress, updated_at
    into v_prog, v_prog_updated
  from public.player_progress
  where user_id = target_user_id
  limit 1;

  v_prog := coalesce(v_prog, '{}'::jsonb);

  v_last_seen := greatest(
    coalesce(v_prof.last_active_at, '-infinity'::timestamptz),
    coalesce(v_prof.updated_at, '-infinity'::timestamptz),
    coalesce(v_prog_updated, '-infinity'::timestamptz)
  );
  if v_last_seen > now() - interval '24 hours' then
    v_activity_label := 'Active today';
  elsif v_last_seen > now() - interval '7 days' then
    v_activity_label := 'Active this week';
  elsif v_last_seen > now() - interval '30 days' then
    v_activity_label := 'Active this month';
  else
    v_activity_label := 'Away for a bit';
  end if;

  if jsonb_typeof(v_prog->'unlockedBadges') = 'array' then
    v_badges := v_prog->'unlockedBadges';
    v_badges_count := jsonb_array_length(v_badges);
  end if;

  if not v_can_view_stats then
    return jsonb_build_object(
      'found', true,
      'user_id', v_prof.id,
      'username', v_prof.username,
      'bio', coalesce(v_prof.bio, ''),
      'favorite_formula', coalesce(v_prof.favorite_formula, ''),
      'profile_visibility', coalesce(v_prof.profile_visibility, 'everyone'),
      'activity_label', v_activity_label,
      'badges_count', v_badges_count,
      'relationship_status', v_rel_status,
      'relationship_direction', v_rel_dir,
      'friendship_id', v_friendship_id,
      'can_view_stats', false
    );
  end if;

  if jsonb_typeof(v_prog->'levelScores') = 'object' then
    v_level_scores := v_prog->'levelScores';
    select coalesce(jsonb_agg(e.key), '[]'::jsonb),
           coalesce(sum(floor(coalesce(nullif(e.value #>> '{}', '')::numeric, 0))), 0)::integer
      into v_completed_keys, v_level_sum
    from jsonb_each(v_level_scores) as e;
  end if;

  v_weekend_bonus := coalesce((v_prog->>'weekendBonusPoints')::integer, 0);
  v_total_score := greatest(0, v_level_sum + v_weekend_bonus);

  if jsonb_typeof(v_prog->'noAssistLevels') = 'array' then
    v_no_assist_count := jsonb_array_length(v_prog->'noAssistLevels');
  end if;

  v_best_streak := coalesce((v_prog->>'bestStreak')::integer, 0);
  v_current_streak := coalesce((v_prog->>'currentStreak')::integer, 0);
  v_highest_world := coalesce((v_prog->>'highestUnlockedWorldIndex')::integer, 0);
  v_daily_streak := coalesce((v_prog->'dailyState'->>'dailyStreak')::integer, 0);
  v_best_daily_streak := coalesce((v_prog->'dailyState'->>'bestDailyStreak')::integer, v_daily_streak);
  v_daily_points := coalesce((v_prog->'dailyState'->>'dailyTotalPoints')::integer, 0);

  select coalesce(max(score), 0)
    into v_best_campaign
  from public.leaderboard
  where player_id = target_user_id::text and mode = 'Campaign';

  select score, time_sec
    into v_best_timed_score, v_best_timed_sec
  from public.leaderboard
  where player_id = target_user_id::text and mode = 'Timed Mode'
  order by score desc, time_sec asc nulls last
  limit 1;

  select coalesce(max(score), 0)
    into v_best_weekend
  from public.leaderboard
  where player_id = target_user_id::text and mode = 'Weekend Sprint';

  if v_best_campaign > 0 then
    select count(*)::integer + 1
      into v_campaign_rank
    from (
      select player_id, max(score) as top_score
      from public.leaderboard
      where mode = 'Campaign'
        and player_id not like 'fq-%'
      group by player_id
    ) ranks
    where ranks.top_score > v_best_campaign;
  end if;

  select
    count(*)::integer,
    count(*) filter (where winner_id = target_user_id)::integer,
    count(*) filter (where winner_id is not null and winner_id <> target_user_id)::integer,
    count(*) filter (where winner_id is null)::integer
    into v_duel_played, v_duel_wins, v_duel_losses, v_duel_ties
  from public.duel_matches
  where player1_finished
    and player2_finished
    and (player1_id = target_user_id or player2_id = target_user_id);

  if v_viewer is not null and not v_is_self then
    select
      count(*)::integer,
      count(*) filter (where winner_id = v_viewer)::integer,
      count(*) filter (where winner_id = target_user_id)::integer,
      count(*) filter (where winner_id is null)::integer
      into v_h2h_played, v_h2h_viewer_wins, v_h2h_target_wins, v_h2h_ties
    from public.duel_matches
    where player1_finished
      and player2_finished
      and (
        (player1_id = v_viewer and player2_id = target_user_id)
        or (player1_id = target_user_id and player2_id = v_viewer)
      );
  end if;

  return jsonb_build_object(
    'found', true,
    'user_id', v_prof.id,
    'username', v_prof.username,
    'bio', coalesce(v_prof.bio, ''),
    'favorite_formula', coalesce(v_prof.favorite_formula, ''),
    'profile_visibility', coalesce(v_prof.profile_visibility, 'everyone'),
    'activity_label', v_activity_label,
    'relationship_status', v_rel_status,
    'relationship_direction', v_rel_dir,
    'friendship_id', v_friendship_id,
    'can_view_stats', true,
    'badges_count', v_badges_count,
    'progress_summary', jsonb_build_object(
      'total_score', greatest(v_total_score, v_best_campaign),
      'completed_level_keys', v_completed_keys,
      'completed_levels_count', jsonb_array_length(v_completed_keys),
      'no_assist_count', v_no_assist_count,
      'unlocked_badges', v_badges,
      'best_streak', v_best_streak,
      'current_streak', v_current_streak,
      'highest_unlocked_world_index', v_highest_world,
      'daily_streak', v_daily_streak,
      'best_daily_streak', v_best_daily_streak,
      'daily_total_points', v_daily_points
    ),
    'leaderboard_summary', jsonb_build_object(
      'best_campaign', v_best_campaign,
      'campaign_rank', v_campaign_rank,
      'best_timed_score', coalesce(v_best_timed_score, 0),
      'best_timed_sec', v_best_timed_sec,
      'best_weekend', v_best_weekend
    ),
    'duel_summary', jsonb_build_object(
      'played', v_duel_played,
      'wins', v_duel_wins,
      'losses', v_duel_losses,
      'ties', v_duel_ties,
      'win_rate', case when v_duel_played > 0 then round((v_duel_wins::numeric / v_duel_played::numeric) * 100)::integer else 0 end,
      'h2h', jsonb_build_object(
        'played', v_h2h_played,
        'viewer_wins', v_h2h_viewer_wins,
        'target_wins', v_h2h_target_wins,
        'ties', v_h2h_ties
      )
    )
  );
end;
$$;

create or replace function public.list_players_directory(
  p_query text default '',
  p_sort text default 'recent',
  p_active_only boolean default false,
  p_limit integer default 24,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_viewer uuid := auth.uid();
  v_query text := trim(coalesce(p_query, ''));
  v_like text;
  v_sort text := case when p_sort in ('recent', 'score', 'name') then p_sort else 'recent' end;
  v_limit integer := greatest(1, least(50, coalesce(p_limit, 24)));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_players jsonb := '[]'::jsonb;
  v_total integer := 0;
begin
  if v_viewer is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;
  if not public.is_account_active() then
    return jsonb_build_object('ok', false, 'message', 'Your account is not active.');
  end if;

  if v_query <> '' then
    v_like := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  else
    v_like := null;
  end if;

  with base as (
    select
      p.id as user_id,
      p.username,
      coalesce(p.bio, '') as bio,
      coalesce(p.favorite_formula, '') as favorite_formula,
      coalesce(p.profile_visibility, 'everyone') as profile_visibility,
      greatest(
        coalesce(p.last_active_at, '-infinity'::timestamptz),
        coalesce(p.updated_at, '-infinity'::timestamptz),
        coalesce(pp.updated_at, '-infinity'::timestamptz)
      ) as last_seen_at,
      coalesce(pp.progress, '{}'::jsonb) as prog,
      coalesce((
        select max(lb.score)::integer
        from public.leaderboard lb
        where lb.player_id = p.id::text and lb.mode = 'Campaign'
      ), 0) as best_campaign,
      f.id as friendship_id,
      f.status as rel_status,
      case
        when f.status = 'accepted' then 'accepted'
        when f.status = 'pending' and f.requester_id = v_viewer then 'outgoing'
        when f.status = 'pending' and f.addressee_id = v_viewer then 'incoming'
        else null
      end as rel_dir
    from public.profiles p
    left join public.player_progress pp on pp.user_id = p.id
    left join public.friendships f
      on (
        (f.requester_id = v_viewer and f.addressee_id = p.id)
        or (f.requester_id = p.id and f.addressee_id = v_viewer)
      )
    where p.id <> v_viewer
      and p.account_status <> 'deactivated'
      and p.account_status <> 'banned'
      and p.account_status <> 'suspended'
      and (v_like is null or p.username ilike v_like escape '\')
  ),
  computed as (
    select
      b.user_id,
      b.username,
      b.bio,
      b.favorite_formula,
      b.profile_visibility,
      b.last_seen_at,
      case
        when b.last_seen_at > now() - interval '24 hours' then 'Active today'
        when b.last_seen_at > now() - interval '7 days' then 'Active this week'
        when b.last_seen_at > now() - interval '30 days' then 'Active this month'
        else 'Away for a bit'
      end as activity_label,
      (b.profile_visibility = 'everyone' or b.rel_status = 'accepted') as can_view_stats,
      coalesce(b.rel_status, 'none') as relationship_status,
      b.rel_dir as relationship_direction,
      b.friendship_id,
      case
        when jsonb_typeof(b.prog->'unlockedBadges') = 'array' then jsonb_array_length(b.prog->'unlockedBadges')
        else 0
      end as badges_count,
      coalesce(b.prog->'unlockedBadges', '[]'::jsonb) as unlocked_badges,
      coalesce((b.prog->>'highestUnlockedWorldIndex')::integer, 0) as highest_unlocked_world_index,
      coalesce((b.prog->>'bestStreak')::integer, 0) as best_streak,
      case
        when jsonb_typeof(b.prog->'levelScores') = 'object' then
          (select count(*)::integer from jsonb_object_keys(b.prog->'levelScores'))
        else 0
      end as completed_levels_count,
      greatest(
        b.best_campaign,
        greatest(
          0,
          coalesce((b.prog->>'weekendBonusPoints')::integer, 0) + coalesce((
            select sum(floor(coalesce(nullif(e.value #>> '{}', '')::numeric, 0)))::integer
            from jsonb_each(case when jsonb_typeof(b.prog->'levelScores') = 'object' then b.prog->'levelScores' else '{}'::jsonb end) as e
          ), 0)
        )
      ) as effective_score
    from base b
    where (not p_active_only or b.last_seen_at > now() - interval '7 days')
  ),
  ordered as (
    select
      c.*,
      count(*) over()::integer as total_rows
    from computed c
    order by
      case when v_sort = 'score' then case when c.can_view_stats then c.effective_score else -1 end else 0 end desc,
      case when v_sort = 'recent' then c.last_seen_at end desc nulls last,
      lower(c.username) asc,
      c.user_id asc
    limit v_limit offset v_offset
  )
  select
    coalesce(max(total_rows), 0),
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', o.user_id,
          'username', o.username,
          'bio', o.bio,
          'favorite_formula', o.favorite_formula,
          'profile_visibility', o.profile_visibility,
          'activity_label', o.activity_label,
          'can_view_stats', o.can_view_stats,
          'relationship_status', o.relationship_status,
          'relationship_direction', o.relationship_direction,
          'friendship_id', o.friendship_id,
          'badges_count', o.badges_count,
          'unlocked_badges', case when o.can_view_stats then o.unlocked_badges else '[]'::jsonb end,
          'highest_unlocked_world_index', case when o.can_view_stats then o.highest_unlocked_world_index else 0 end,
          'best_streak', case when o.can_view_stats then o.best_streak else null end,
          'completed_levels_count', case when o.can_view_stats then o.completed_levels_count else null end,
          'total_score', case when o.can_view_stats then o.effective_score else null end
        )
      ),
      '[]'::jsonb
    )
  into v_total, v_players
  from ordered o;

  return jsonb_build_object(
    'ok', true,
    'players', v_players,
    'total_count', v_total,
    'has_more', (v_offset + jsonb_array_length(v_players)) < v_total
  );
end;
$$;


-- ============================================================================
-- 6. PLAYER SELF-SERVICE ACCOUNT LIFECYCLE RPCs
-- ============================================================================
create or replace function public.get_my_account_state()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'signed_in', false);
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'missing_profile', true);
  end if;

  -- Auto-lift expired suspensions cleanly (deactivated and banned never auto-lift)
  if v_prof.account_status = 'suspended'
     and v_prof.status_until is not null
     and v_prof.status_until <= now()
  then
    perform set_config('app.bypass_profile_guard', '1', true);
    update public.profiles
    set account_status = 'active',
        status_reason = '',
        status_until = null,
        updated_at = now()
    where id = v_uid
    returning * into v_prof;
  end if;

  return jsonb_build_object(
    'ok', true,
    'signed_in', true,
    'id', v_prof.id,
    'username', v_prof.username,
    'role', v_prof.role,
    'account_status', v_prof.account_status,
    'status_reason', coalesce(v_prof.status_reason, ''),
    'status_until', v_prof.status_until,
    'muted_until', case when v_prof.muted_until is not null and v_prof.muted_until > now() then v_prof.muted_until else null end,
    'pending_warning_reason', v_prof.pending_warning_reason,
    'pending_warning_at', v_prof.pending_warning_at,
    'created_at', v_prof.created_at
  );
end;
$$;

create or replace function public.acknowledge_my_warning()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;
  perform set_config('app.bypass_profile_guard', '1', true);
  update public.profiles
  set pending_warning_reason = null,
      pending_warning_at = null
  where id = v_uid;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.deactivate_own_account()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Profile not found.');
  end if;

  if v_prof.account_status = 'banned' then
    return jsonb_build_object('ok', false, 'message', 'Banned accounts cannot be deactivated.');
  end if;
  if v_prof.account_status = 'suspended' and (v_prof.status_until is null or v_prof.status_until > now()) then
    return jsonb_build_object('ok', false, 'message', 'Suspended accounts cannot be deactivated until the suspension ends.');
  end if;

  perform set_config('app.bypass_profile_guard', '1', true);
  update public.profiles
  set account_status = 'deactivated',
      status_reason = 'Account deactivated by owner',
      status_until = null,
      updated_at = now()
  where id = v_uid;

  return jsonb_build_object('ok', true, 'message', 'Account deactivated. Sign in anytime to reactivate.');
end;
$$;

create or replace function public.reactivate_own_account()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_prof public.profiles%rowtype;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;

  select * into v_prof from public.profiles where id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Profile not found.');
  end if;

  -- Banned or actively suspended accounts can NEVER reactivate to bypass moderation
  if v_prof.account_status = 'banned' then
    return jsonb_build_object('ok', false, 'message', 'Banned accounts cannot be reactivated.');
  end if;
  if v_prof.account_status = 'suspended' and (v_prof.status_until is null or v_prof.status_until > now()) then
    return jsonb_build_object('ok', false, 'message', 'Suspended accounts cannot be reactivated until the suspension expires.');
  end if;
  if v_prof.account_status <> 'deactivated' then
    return jsonb_build_object('ok', true, 'account_status', v_prof.account_status);
  end if;

  perform set_config('app.bypass_profile_guard', '1', true);
  update public.profiles
  set account_status = 'active',
      status_reason = '',
      status_until = null,
      updated_at = now()
  where id = v_uid;

  return jsonb_build_object('ok', true, 'account_status', 'active', 'message', 'Welcome back! Your account has been reactivated.');
end;
$$;

grant execute on function public.get_my_account_state() to authenticated;
grant execute on function public.acknowledge_my_warning() to authenticated;
grant execute on function public.deactivate_own_account() to authenticated;
grant execute on function public.reactivate_own_account() to authenticated;


-- ============================================================================
-- 7. ADMIN MODERATION PANEL RPCs (STRICTLY GATED BY public.is_admin())
-- ============================================================================
create or replace function public.admin_search_chat_messages(
  p_username_prefix text default '',
  p_keyword text default '',
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_include_deleted boolean default true,
  p_limit integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text := trim(coalesce(p_username_prefix, ''));
  v_kw text := trim(coalesce(p_keyword, ''));
  v_prefix_like text := null;
  v_kw_like text := null;
  v_limit integer := greatest(1, least(250, coalesce(p_limit, 100)));
  v_msgs jsonb := '[]'::jsonb;
  v_users jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if v_prefix <> '' then
    v_prefix_like := replace(replace(replace(v_prefix, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'username', p.username,
          'role', p.role,
          'account_status', p.account_status,
          'muted_until', p.muted_until,
          'status_until', p.status_until
        )
        order by lower(p.username) asc
      ),
      '[]'::jsonb
    )
    into v_users
    from (
      select id, username, role, account_status, muted_until, status_until
      from public.profiles
      where username ilike v_prefix_like escape '\'
      order by lower(username) asc
      limit 15
    ) p;
  end if;

  if v_kw <> '' then
    v_kw_like := '%' || replace(replace(replace(v_kw, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', r.id,
        'user_id', r.user_id,
        'username', r.username,
        'text', r.text,
        'created_at', r.created_at,
        'is_deleted', r.is_deleted,
        'deleted_by', r.deleted_by,
        'deleted_at', r.deleted_at
      )
      order by r.created_at desc
    ),
    '[]'::jsonb
  )
  into v_msgs
  from (
    select
      m.id,
      m.user_id,
      coalesce(nullif(m.username, ''), nullif(m.name, ''), 'Player') as username,
      m.text,
      m.created_at,
      m.is_deleted,
      m.deleted_by,
      m.deleted_at
    from public.global_chat_messages m
    where (p_include_deleted or m.is_deleted = false)
      and (v_prefix_like is null or coalesce(nullif(m.username, ''), m.name, '') ilike v_prefix_like escape '\')
      and (v_kw_like is null or m.text ilike v_kw_like escape '\')
      and (p_from is null or m.created_at >= p_from)
      and (p_to is null or m.created_at <= p_to)
    order by m.created_at desc
    limit v_limit
  ) r;

  return jsonb_build_object(
    'ok', true,
    'messages', v_msgs,
    'matched_users', v_users
  );
end;
$$;

create or replace function public.admin_get_user_moderation_detail(
  p_user_id uuid default null,
  p_username text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prof public.profiles%rowtype;
  v_msg_count integer := 0;
  v_actions jsonb := '[]'::jsonb;
  v_messages jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if p_user_id is not null then
    select * into v_prof from public.profiles where id = p_user_id;
  elsif p_username is not null and trim(p_username) <> '' then
    select * into v_prof
    from public.profiles
    where lower(username) = lower(trim(p_username))
    limit 1;
  end if;

  if not found then
    return jsonb_build_object('ok', false, 'message', 'User not found.');
  end if;

  select count(*)::integer into v_msg_count
  from public.global_chat_messages
  where user_id = v_prof.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'user_id', m.user_id,
        'username', coalesce(nullif(m.username, ''), m.name, v_prof.username),
        'text', m.text,
        'created_at', m.created_at,
        'is_deleted', m.is_deleted,
        'deleted_by', m.deleted_by,
        'deleted_at', m.deleted_at
      )
      order by m.created_at desc
    ),
    '[]'::jsonb
  )
  into v_messages
  from (
    select id, user_id, username, name, text, created_at, is_deleted, deleted_by, deleted_at
    from public.global_chat_messages
    where user_id = v_prof.id
    order by created_at desc
    limit 150
  ) m;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'action', a.action,
        'reason', a.reason,
        'duration', a.duration,
        'expires_at', a.expires_at,
        'message_id', a.message_id,
        'admin_id', a.admin_id,
        'admin_username', a.admin_username,
        'created_at', a.created_at
      )
      order by a.created_at desc
    ),
    '[]'::jsonb
  )
  into v_actions
  from (
    select id, action, reason, duration, expires_at, message_id, admin_id, admin_username, created_at
    from public.moderation_actions
    where target_user_id = v_prof.id
    order by created_at desc
    limit 100
  ) a;

  return jsonb_build_object(
    'ok', true,
    'user', jsonb_build_object(
      'id', v_prof.id,
      'username', v_prof.username,
      'role', v_prof.role,
      'account_status', v_prof.account_status,
      'status_reason', coalesce(v_prof.status_reason, ''),
      'status_until', v_prof.status_until,
      'muted_until', v_prof.muted_until,
      'created_at', v_prof.created_at,
      'message_count', v_msg_count
    ),
    'messages', v_messages,
    'actions', v_actions
  );
end;
$$;

create or replace function public.admin_moderate_user(
  p_target_user_id uuid,
  p_action text,
  p_reason text,
  p_duration_minutes integer default null,
  p_message_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_admin_name text;
  v_action text := lower(trim(coalesce(p_action, '')));
  v_reason text := trim(coalesce(p_reason, ''));
  v_target public.profiles%rowtype;
  v_target_uid uuid := p_target_user_id;
  v_target_username text;
  v_msg public.global_chat_messages%rowtype;
  v_duration_label text := null;
  v_expires_at timestamptz := null;
  v_mins integer := p_duration_minutes;
  v_log public.moderation_actions%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if v_action not in ('warn', 'mute', 'suspend', 'ban', 'unmute', 'unsuspend', 'unban', 'delete_message') then
    return jsonb_build_object('ok', false, 'message', 'Invalid moderation action.');
  end if;

  if char_length(v_reason) < 1 or char_length(v_reason) > 500 then
    return jsonb_build_object('ok', false, 'message', 'A reason (1-500 characters) is required.');
  end if;

  if v_action = 'delete_message' then
    if p_message_id is null or trim(p_message_id) = '' then
      return jsonb_build_object('ok', false, 'message', 'Message ID is required to delete a message.');
    end if;
    select * into v_msg from public.global_chat_messages where id = p_message_id;
    if not found then
      return jsonb_build_object('ok', false, 'message', 'Message not found.');
    end if;
    if v_target_uid is null then
      v_target_uid := v_msg.user_id;
    end if;
    v_target_username := coalesce(nullif(v_msg.username, ''), v_msg.name, '[deleted user]');
  end if;

  if v_target_uid is not null then
    if v_target_uid = v_admin_id then
      return jsonb_build_object('ok', false, 'message', 'Admins cannot take moderation action against themselves.');
    end if;
    select * into v_target from public.profiles where id = v_target_uid;
    if found then
      if v_target.role = 'admin' then
        return jsonb_build_object('ok', false, 'message', 'Admins cannot take moderation action against another admin.');
      end if;
      v_target_username := v_target.username;
    elsif v_action <> 'delete_message' then
      return jsonb_build_object('ok', false, 'message', 'Target user profile not found.');
    end if;
  elsif v_action <> 'delete_message' then
    return jsonb_build_object('ok', false, 'message', 'Target user ID is required.');
  end if;

  v_target_username := coalesce(nullif(v_target_username, ''), '[deleted user]');
  select username into v_admin_name from public.profiles where id = v_admin_id;
  v_admin_name := coalesce(nullif(v_admin_name, ''), 'Admin');

  if v_action in ('mute', 'suspend') then
    if v_mins is null or v_mins <= 0 or v_mins > 5256000 then
      return jsonb_build_object('ok', false, 'message', 'Specify a valid duration in minutes.');
    end if;
    v_expires_at := now() + make_interval(mins => v_mins);
    if v_mins = 60 then
      v_duration_label := '1 hour';
    elsif v_mins = 1440 then
      v_duration_label := '24 hours';
    elsif v_mins = 10080 then
      v_duration_label := '7 days';
    elsif v_mins % 1440 = 0 then
      v_duration_label := (v_mins / 1440)::text || ' days';
    elsif v_mins % 60 = 0 then
      v_duration_label := (v_mins / 60)::text || ' hours';
    else
      v_duration_label := v_mins::text || ' minutes';
    end if;
  elsif v_action = 'ban' then
    v_duration_label := 'permanent';
  end if;

  perform set_config('app.bypass_profile_guard', '1', true);

  if v_action = 'warn' then
    update public.profiles
    set pending_warning_reason = v_reason,
        pending_warning_at = now(),
        updated_at = now()
    where id = v_target_uid;
  elsif v_action = 'mute' then
    update public.profiles
    set muted_until = v_expires_at,
        updated_at = now()
    where id = v_target_uid;
  elsif v_action = 'unmute' then
    update public.profiles
    set muted_until = null,
        updated_at = now()
    where id = v_target_uid;
  elsif v_action = 'suspend' then
    update public.profiles
    set account_status = 'suspended',
        status_reason = v_reason,
        status_until = v_expires_at,
        updated_at = now()
    where id = v_target_uid;
  elsif v_action = 'unsuspend' then
    update public.profiles
    set account_status = 'active',
        status_reason = '',
        status_until = null,
        updated_at = now()
    where id = v_target_uid;
  elsif v_action = 'ban' then
    update public.profiles
    set account_status = 'banned',
        status_reason = v_reason,
        status_until = null,
        updated_at = now()
    where id = v_target_uid;
  elsif v_action = 'unban' then
    update public.profiles
    set account_status = 'active',
        status_reason = '',
        status_until = null,
        updated_at = now()
    where id = v_target_uid;
  elsif v_action = 'delete_message' then
    update public.global_chat_messages
    set is_deleted = true,
        deleted_by = v_admin_id,
        deleted_at = now()
    where id = p_message_id;
  end if;

  insert into public.moderation_actions (
    target_user_id,
    target_username,
    action,
    reason,
    duration,
    expires_at,
    message_id,
    admin_id,
    admin_username
  )
  values (
    v_target_uid,
    v_target_username,
    v_action,
    v_reason,
    v_duration_label,
    v_expires_at,
    case when v_action = 'delete_message' then p_message_id else null end,
    v_admin_id,
    v_admin_name
  )
  returning * into v_log;

  return jsonb_build_object(
    'ok', true,
    'action', row_to_json(v_log)
  );
end;
$$;

create or replace function public.admin_list_audit_log(
  p_action text default '',
  p_target_prefix text default '',
  p_limit integer default 150
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text := lower(trim(coalesce(p_action, '')));
  v_prefix text := trim(coalesce(p_target_prefix, ''));
  v_prefix_like text := null;
  v_limit integer := greatest(1, least(300, coalesce(p_limit, 150)));
  v_rows jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if v_prefix <> '' then
    v_prefix_like := replace(replace(replace(v_prefix, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'target_user_id', a.target_user_id,
        'target_username', a.target_username,
        'action', a.action,
        'reason', a.reason,
        'duration', a.duration,
        'expires_at', a.expires_at,
        'message_id', a.message_id,
        'admin_id', a.admin_id,
        'admin_username', a.admin_username,
        'created_at', a.created_at
      )
      order by a.created_at desc
    ),
    '[]'::jsonb
  )
  into v_rows
  from (
    select *
    from public.moderation_actions
    where (v_action = '' or action = v_action)
      and (v_prefix_like is null or target_username ilike v_prefix_like escape '\')
    order by created_at desc
    limit v_limit
  ) a;

  return jsonb_build_object('ok', true, 'logs', v_rows);
end;
$$;

grant execute on function public.admin_search_chat_messages(text, text, timestamptz, timestamptz, boolean, integer) to authenticated;
grant execute on function public.admin_get_user_moderation_detail(uuid, text) to authenticated;
grant execute on function public.admin_moderate_user(uuid, text, text, integer, text) to authenticated;
grant execute on function public.admin_list_audit_log(text, text, integer) to authenticated;


-- ============================================================================
-- 8. REALTIME PUBLICATION FOR LIVE CHAT, WARNINGS, MUTES, BANS & AUDIT LOG
-- ============================================================================
alter table public.profiles replica identity full;
alter table public.global_chat_messages replica identity full;
alter table public.moderation_actions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'global_chat_messages'
  ) then
    alter publication supabase_realtime add table public.global_chat_messages;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'moderation_actions'
  ) then
    alter publication supabase_realtime add table public.moderation_actions;
  end if;
end $$;
