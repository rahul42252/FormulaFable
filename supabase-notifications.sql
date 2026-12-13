-- Formula Fable: Real-Time Notifications, Preferences, Server Triggers, Admin Controls & 90-Day Retention
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New Query -> Run:
-- https://supabase.com/dashboard/project/tcxnzzggcytocposhvje/sql/new
--
-- Prerequisites already installed in project:
--   public.profiles (with role, account_status, created_at)
--   public.is_admin(), public.is_account_active()
--   public.moderation_actions, public.friendships, public.duel_invites, public.app_config

-- ============================================================================
-- 1. PER-ACCOUNT NOTIFICATION SETTINGS ON public.profiles
-- ============================================================================
alter table if exists public.profiles
  add column if not exists notif_toasts_enabled boolean not null default true,
  add column if not exists notif_sound_enabled boolean not null default true,
  add column if not exists notif_mute_promo boolean not null default false;


-- ============================================================================
-- 2. GLOBAL NOTIFICATION SETTINGS (ALLOWED LINK DOMAINS & BROADCAST LIMIT)
-- ============================================================================
create table if not exists public.notification_settings (
  id text primary key default 'global',
  allowed_domains jsonb not null default '["rahul42252.github.io","itch.io"]'::jsonb,
  daily_all_broadcast_limit integer not null default 5 check (daily_all_broadcast_limit between 1 and 100),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.notification_settings (id, allowed_domains, daily_all_broadcast_limit)
values ('global', '["rahul42252.github.io","itch.io"]'::jsonb, 5)
on conflict (id) do nothing;

alter table public.notification_settings enable row level security;

drop policy if exists "Authenticated users can read notification settings" on public.notification_settings;
create policy "Authenticated users can read notification settings"
  on public.notification_settings
  for select
  to authenticated
  using (id = 'global');

drop policy if exists "Only admins can insert notification settings" on public.notification_settings;
create policy "Only admins can insert notification settings"
  on public.notification_settings
  for insert
  to authenticated
  with check (public.is_admin() and id = 'global');

drop policy if exists "Only admins can update notification settings" on public.notification_settings;
create policy "Only admins can update notification settings"
  on public.notification_settings
  for update
  to authenticated
  using (public.is_admin() and id = 'global')
  with check (public.is_admin() and id = 'global');

revoke delete on public.notification_settings from anon, authenticated;


-- ============================================================================
-- 3. NOTIFICATIONS & READ TRACKING TABLES
-- ============================================================================
-- Note: profiles.last_country does not exist in this database, so audience is
-- strictly limited to ('all', 'user') and target_country is omitted.
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  type text not null check (
    type in (
      'announcement',
      'offer',
      'message',
      'maintenance',
      'event',
      'friend',
      'duel',
      'moderation',
      'achievement',
      'system'
    )
  ),
  title text not null check (char_length(trim(title)) >= 1 and char_length(title) <= 80),
  body text not null check (char_length(trim(body)) >= 1 and char_length(body) <= 500),
  priority text not null default 'normal' check (priority in ('normal', 'high')),
  audience text not null default 'all' check (audience in ('all', 'user')),
  target_user_id uuid references auth.users(id) on delete cascade,
  action_type text check (action_type is null or action_type in ('open_screen', 'open_url')),
  action_label text check (action_label is null or char_length(action_label) <= 40),
  action_target text check (action_target is null or char_length(action_target) <= 300),
  publish_at timestamptz not null default now(),
  expires_at timestamptz,
  is_active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  constraint notifications_audience_target_consistency check (
    (audience = 'all' and target_user_id is null)
    or (audience = 'user' and target_user_id is not null)
  )
);

create index if not exists notifications_audience_target_idx
  on public.notifications (audience, target_user_id, created_at desc);

create index if not exists notifications_target_user_idx
  on public.notifications (target_user_id, created_at desc);

create index if not exists notifications_created_at_idx
  on public.notifications (created_at desc);

create index if not exists notifications_active_publish_idx
  on public.notifications (is_active, publish_at desc, expires_at);

create unique index if not exists notifications_target_dedupe_uidx
  on public.notifications (target_user_id, ((metadata ->> 'dedupe_key')))
  where (target_user_id is not null and (metadata ? 'dedupe_key'));

create table if not exists public.notification_reads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  read_at timestamptz,
  dismissed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, notification_id)
);

create index if not exists notification_reads_user_notif_idx
  on public.notification_reads (user_id, notification_id);

create index if not exists notification_reads_notif_idx
  on public.notification_reads (notification_id);


-- ============================================================================
-- 4. APPEND-ONLY ADMIN NOTIFICATION AUDIT LOG (admin_actions)
-- ============================================================================
create table if not exists public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  admin_username text not null default 'Admin',
  action text not null check (
    action in ('send_notification', 'recall_notification', 'resend_notification', 'update_notif_settings')
  ),
  notification_id uuid,
  target_audience text not null default 'all',
  target_user_id uuid,
  target_username text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_actions_created_idx on public.admin_actions (created_at desc);
create index if not exists admin_actions_action_idx on public.admin_actions (action, created_at desc);

create or replace function public.admin_actions_append_only()
returns trigger
language plpgsql
as $$
begin
  raise exception 'admin_actions is append-only: updates and deletes are not permitted.';
end;
$$;

drop trigger if exists trg_admin_actions_no_update on public.admin_actions;
create trigger trg_admin_actions_no_update
  before update on public.admin_actions
  for each row execute function public.admin_actions_append_only();

drop trigger if exists trg_admin_actions_no_delete on public.admin_actions;
create trigger trg_admin_actions_no_delete
  before delete on public.admin_actions
  for each row execute function public.admin_actions_append_only();

revoke update, delete on public.admin_actions from anon, authenticated;

alter table public.admin_actions enable row level security;

drop policy if exists "Only admins can read admin_actions" on public.admin_actions;
create policy "Only admins can read admin_actions"
  on public.admin_actions
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Only admins can insert admin_actions" on public.admin_actions;
create policy "Only admins can insert admin_actions"
  on public.admin_actions
  for insert
  to authenticated
  with check (public.is_admin() and admin_id = auth.uid());


-- ============================================================================
-- 5. VALIDATION HELPERS & TRIGGERS ON public.notifications
-- ============================================================================
create or replace function public.is_allowed_notification_url(p_url text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_url text := trim(coalesce(p_url, ''));
  v_authority text;
  v_host text;
  v_domains jsonb;
  v_dom text;
begin
  if v_url = '' or v_url !~* '^https://[^/@\s?#]+' then
    return false;
  end if;

  -- Reject embedded credentials or whitespace
  if v_url ~ '\s' or split_part(regexp_replace(v_url, '^https://', '', 'i'), '/', 1) ~ '@' then
    return false;
  end if;

  v_authority := split_part(regexp_replace(v_url, '^https://', '', 'i'), '/', 1);
  v_authority := split_part(v_authority, '?', 1);
  v_authority := split_part(v_authority, '#', 1);
  v_host := lower(split_part(v_authority, ':', 1));

  if v_host = '' then
    return false;
  end if;

  select allowed_domains into v_domains
  from public.notification_settings
  where id = 'global'
  limit 1;

  v_domains := coalesce(v_domains, '[]'::jsonb);
  if jsonb_typeof(v_domains) <> 'array' then
    return false;
  end if;

  for v_dom in
    select lower(trim(value))
    from jsonb_array_elements_text(v_domains) as value
  loop
    v_dom := regexp_replace(v_dom, '^\*\.', '');
    v_dom := regexp_replace(v_dom, '^https?://', '');
    v_dom := split_part(v_dom, '/', 1);
    if v_dom <> '' and (v_host = v_dom or right(v_host, char_length(v_dom) + 1) = '.' || v_dom) then
      return true;
    end if;
  end loop;

  return false;
end;
$$;

create or replace function public.notifications_validate_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := 5;
  v_today_count integer := 0;
  v_is_bypass boolean := (current_setting('app.notif_system_bypass', true) = '1');
begin
  new.title := trim(coalesce(new.title, ''));
  new.body := trim(coalesce(new.body, ''));
  new.priority := coalesce(nullif(lower(trim(new.priority)), ''), 'normal');
  new.audience := coalesce(nullif(lower(trim(new.audience)), ''), 'all');
  new.action_type := nullif(lower(trim(coalesce(new.action_type, ''))), '');
  new.action_label := nullif(trim(coalesce(new.action_label, '')), '');
  new.action_target := nullif(trim(coalesce(new.action_target, '')), '');
  new.publish_at := coalesce(new.publish_at, now());

  if char_length(new.title) < 1 or char_length(new.title) > 80 then
    raise exception 'Notification title must be 1-80 characters.';
  end if;

  if char_length(new.body) < 1 or char_length(new.body) > 500 then
    raise exception 'Notification body must be 1-500 characters.';
  end if;

  if new.audience = 'all' then
    new.target_user_id := null;
  elsif new.audience = 'user' then
    if new.target_user_id is null then
      raise exception 'Target user is required when audience is "user".';
    end if;
  else
    raise exception 'Invalid notification audience.';
  end if;

  if new.action_type is null then
    new.action_label := null;
    new.action_target := null;
  elsif tg_op = 'INSERT' or new.is_active = true then
    if new.action_type = 'open_screen' then
      if new.action_target is null or new.action_target not in ('world_map', 'shop', 'daily_challenge', 'friends', 'profile', 'leaderboard') then
        raise exception 'Unsupported in-game screen target.';
      end if;
    elsif new.action_type = 'open_url' then
      if not public.is_allowed_notification_url(new.action_target) then
        raise exception 'Action URL must use https:// on an admin-allowlisted domain.';
      end if;
    else
      raise exception 'Invalid action_type.';
    end if;
  end if;

  -- Enforce daily All-Players broadcast limit on admin inserts
  if tg_op = 'INSERT' and new.audience = 'all' and not v_is_bypass then
    select coalesce(daily_all_broadcast_limit, 5) into v_limit
    from public.notification_settings
    where id = 'global'
    limit 1;

    select count(*)::integer into v_today_count
    from public.notifications n
    where n.audience = 'all'
      and n.created_by is not null
      and n.created_at >= date_trunc('day', now() at time zone 'UTC');

    if v_today_count >= greatest(1, coalesce(v_limit, 5)) then
      raise exception 'Daily "All players" broadcast limit (% / day) reached.', v_limit;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_notifications_validate on public.notifications;
create trigger trg_notifications_validate
  before insert or update on public.notifications
  for each row execute function public.notifications_validate_before_write();


-- ============================================================================
-- 6. ROW LEVEL SECURITY ON notifications AND notification_reads
-- ============================================================================
alter table public.notifications enable row level security;

drop policy if exists "Signed-in users can read matching active notifications" on public.notifications;
create policy "Signed-in users can read matching active notifications"
  on public.notifications
  for select
  to authenticated
  using (
    auth.uid() is not null
    and is_active = true
    and publish_at <= now()
    and (expires_at is null or expires_at > now())
    and (
      audience = 'all'
      or (audience = 'user' and target_user_id = auth.uid())
    )
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and notifications.created_at >= p.created_at
    )
  );

drop policy if exists "Admins can read all notifications" on public.notifications;
create policy "Admins can read all notifications"
  on public.notifications
  for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Only admins can insert notifications" on public.notifications;
create policy "Only admins can insert notifications"
  on public.notifications
  for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Only admins can update notifications" on public.notifications;
create policy "Only admins can update notifications"
  on public.notifications
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke delete on public.notifications from anon, authenticated;

alter table public.notification_reads enable row level security;

drop policy if exists "Users can read own notification_reads" on public.notification_reads;
create policy "Users can read own notification_reads"
  on public.notification_reads
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own notification_reads" on public.notification_reads;
create policy "Users can insert own notification_reads"
  on public.notification_reads
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own notification_reads" on public.notification_reads;
create policy "Users can update own notification_reads"
  on public.notification_reads
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own notification_reads" on public.notification_reads;
create policy "Users can delete own notification_reads"
  on public.notification_reads
  for delete
  to authenticated
  using (auth.uid() = user_id);


-- ============================================================================
-- 7. INTERNAL SYSTEM NOTIFICATION HELPER & SERVER TRIGGERS
-- ============================================================================
create or replace function public._insert_system_notification(
  p_target_user_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_priority text default 'normal',
  p_action_type text default null,
  p_action_label text default null,
  p_action_target text default null,
  p_expires_at timestamptz default null,
  p_metadata jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_target_user_id is null then
    return null;
  end if;

  perform set_config('app.notif_system_bypass', '1', true);

  insert into public.notifications (
    type,
    title,
    body,
    priority,
    audience,
    target_user_id,
    action_type,
    action_label,
    action_target,
    publish_at,
    expires_at,
    is_active,
    created_by,
    metadata
  )
  values (
    p_type,
    left(trim(p_title), 80),
    left(trim(p_body), 500),
    case when p_priority = 'high' then 'high' else 'normal' end,
    'user',
    p_target_user_id,
    p_action_type,
    case when p_action_label is not null then left(trim(p_action_label), 40) else null end,
    case when p_action_target is not null then left(trim(p_action_target), 300) else null end,
    now(),
    p_expires_at,
    true,
    null,
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict do nothing
  returning id into v_id;

  return v_id;
end;
$$;

-- Trigger 7a: Friend request received / accepted
create or replace function public.trg_notify_friendships()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    select username into v_actor_name from public.profiles where id = new.requester_id;
    v_actor_name := coalesce(nullif(trim(v_actor_name), ''), 'A player');
    perform public._insert_system_notification(
      new.addressee_id,
      'friend',
      'New Friend Request',
      left(v_actor_name || ' sent you a friend request.', 500),
      'normal',
      'open_screen',
      'View Requests',
      'friends',
      null,
      jsonb_build_object('source', 'friendship', 'friendship_id', new.id)
    );
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    select username into v_actor_name from public.profiles where id = new.addressee_id;
    v_actor_name := coalesce(nullif(trim(v_actor_name), ''), 'Your friend');
    perform public._insert_system_notification(
      new.requester_id,
      'friend',
      'Friend Request Accepted',
      left(v_actor_name || ' accepted your friend request!', 500),
      'normal',
      'open_screen',
      'Open Friends',
      'friends',
      null,
      jsonb_build_object('source', 'friendship_accept', 'friendship_id', new.id)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_friendships_notify on public.friendships;
create trigger trg_friendships_notify
  after insert or update on public.friendships
  for each row execute function public.trg_notify_friendships();

-- Trigger 7b: Duel invite received
create or replace function public.trg_notify_duel_invites()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    select username into v_sender_name from public.profiles where id = new.sender_id;
    v_sender_name := coalesce(nullif(trim(v_sender_name), ''), 'A friend');
    perform public._insert_system_notification(
      new.receiver_id,
      'duel',
      '1v1 Duel Challenge!',
      left(v_sender_name || ' challenged you to a 1v1 Duel (Room ' || coalesce(new.room_code, 'ARENA') || ').', 500),
      'high',
      'open_screen',
      'View Invite',
      'friends',
      coalesce(new.expires_at, now() + interval '5 minutes'),
      jsonb_build_object('source', 'duel_invite', 'invite_id', new.id, 'room_code', new.room_code)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_duel_invites_notify on public.duel_invites;
create trigger trg_duel_invites_notify
  after insert on public.duel_invites
  for each row execute function public.trg_notify_duel_invites();

-- Trigger 7c: Moderation actions (warn, mute, unmute, suspend, unsuspend, ban, unban, delete_message)
create or replace function public.trg_notify_moderation_actions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_title text;
  v_detail text;
  v_expiry_part text := '';
begin
  if new.target_user_id is null then
    return new;
  end if;

  case new.action
    when 'warn' then v_title := 'Moderator Warning';
    when 'mute' then v_title := 'Chat Muted';
    when 'unmute' then v_title := 'Chat Unmuted';
    when 'suspend' then v_title := 'Account Suspended';
    when 'unsuspend' then v_title := 'Suspension Lifted';
    when 'ban' then v_title := 'Account Banned';
    when 'unban' then v_title := 'Account Unbanned';
    when 'delete_message' then v_title := 'Chat Message Removed';
    else v_title := 'Account Moderation Notice';
  end case;

  if new.expires_at is not null then
    v_expiry_part := ' · Until ' || to_char(new.expires_at at time zone 'UTC', 'Mon DD, YYYY HH24:MI UTC');
  elsif new.duration is not null and trim(new.duration) <> '' then
    v_expiry_part := ' · Duration: ' || trim(new.duration);
  end if;

  v_detail := left('Reason: ' || trim(coalesce(new.reason, 'Community guidelines')) || v_expiry_part, 500);

  perform public._insert_system_notification(
    new.target_user_id,
    'moderation',
    v_title,
    v_detail,
    'high',
    null,
    null,
    null,
    null,
    jsonb_build_object('source', 'moderation_action', 'moderation_action_id', new.id, 'action', new.action)
  );
  return new;
end;
$$;

drop trigger if exists trg_moderation_actions_notify on public.moderation_actions;
create trigger trg_moderation_actions_notify
  after insert on public.moderation_actions
  for each row execute function public.trg_notify_moderation_actions();

-- Trigger 7d: Account reactivation (deactivated -> active)
create or replace function public.trg_notify_profile_reactivation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.account_status = 'deactivated' and new.account_status = 'active' then
    perform public._insert_system_notification(
      new.id,
      'system',
      'Account Reactivated',
      'Welcome back! Your Formula Fable account is active again.',
      'normal',
      'open_screen',
      'Open World Map',
      'world_map',
      null,
      jsonb_build_object('source', 'reactivation')
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_reactivation_notify on public.profiles;
create trigger trg_profiles_reactivation_notify
  after update on public.profiles
  for each row execute function public.trg_notify_profile_reactivation();


-- ============================================================================
-- 8. PLAYER-FACING NOTIFICATION RPCs & SETTINGS
-- ============================================================================
create or replace function public.create_self_notification(
  p_type text,
  p_title text,
  p_body text,
  p_action_target text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_type text := lower(trim(coalesce(p_type, '')));
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_target text := nullif(trim(coalesce(p_action_target, '')), '');
  v_hour_count integer := 0;
  v_id uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;
  if not public.is_account_active() then
    return jsonb_build_object('ok', false, 'message', 'Account must be active.');
  end if;
  if v_type not in ('achievement', 'system') then
    return jsonb_build_object('ok', false, 'message', 'Only achievement or system self-notifications are allowed.');
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 80 then
    return jsonb_build_object('ok', false, 'message', 'Title must be 1-80 characters.');
  end if;
  if char_length(v_body) < 1 or char_length(v_body) > 500 then
    return jsonb_build_object('ok', false, 'message', 'Body must be 1-500 characters.');
  end if;
  if v_target is not null and v_target not in ('world_map', 'shop', 'daily_challenge', 'friends', 'profile', 'leaderboard') then
    v_target := null;
  end if;

  select count(*)::integer into v_hour_count
  from public.notifications n
  where n.target_user_id = v_uid
    and n.audience = 'user'
    and n.metadata ->> 'source' = 'self'
    and n.created_at > now() - interval '1 hour';

  if v_hour_count >= 10 then
    return jsonb_build_object('ok', false, 'rate_limited', true, 'message', 'Rate limit reached (10 self-notifications/hour).');
  end if;

  v_id := public._insert_system_notification(
    v_uid,
    v_type,
    v_title,
    v_body,
    'normal',
    case when v_target is not null then 'open_screen' else null end,
    case when v_target is not null then 'View' else null end,
    v_target,
    null,
    jsonb_build_object('source', 'self')
  );

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function public.ensure_daily_challenge_notification(
  p_date_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_today text := coalesce(nullif(trim(p_date_key), ''), to_char(now() at time zone 'UTC', 'YYYY-MM-DD'));
  v_id uuid;
begin
  if v_uid is null or not public.is_account_active() then
    return jsonb_build_object('ok', false);
  end if;
  if v_today !~ '^\d{4}-\d{2}-\d{2}$' then
    v_today := to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
  end if;

  v_id := public._insert_system_notification(
    v_uid,
    'event',
    'New Daily Challenge Live!',
    left('Today''s Daily Challenge (' || v_today || ') is ready. Solve it now to extend your daily streak!', 500),
    'normal',
    'open_screen',
    'Play Daily',
    'daily_challenge',
    now() + interval '24 hours',
    jsonb_build_object('source', 'daily_challenge', 'dedupe_key', 'daily:' || v_today)
  );

  return jsonb_build_object('ok', true, 'created', v_id is not null, 'id', v_id);
end;
$$;

create or replace function public.get_unread_count()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null then 0
    else (
      select count(*)::integer
      from public.notifications n
      join public.profiles p on p.id = auth.uid()
      left join public.notification_reads r
        on r.notification_id = n.id
       and r.user_id = auth.uid()
      where n.is_active = true
        and n.publish_at <= now()
        and (n.expires_at is null or n.expires_at > now())
        and n.created_at >= p.created_at
        and (
          n.audience = 'all'
          or (n.audience = 'user' and n.target_user_id = auth.uid())
        )
        and r.id is null
    )
  end;
$$;

create or replace function public.get_my_notifications(
  p_tab text default 'unread',
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_tab text := case when lower(trim(coalesce(p_tab, 'unread'))) = 'read' then 'read' else 'unread' end;
  v_limit integer := greatest(1, least(50, coalesce(p_limit, 20)));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
  v_items jsonb := '[]'::jsonb;
  v_total integer := 0;
  v_unread integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;

  v_unread := public.get_unread_count();

  select count(*)::integer into v_total
  from public.notifications n
  join public.profiles p on p.id = v_uid
  left join public.notification_reads r
    on r.notification_id = n.id
   and r.user_id = v_uid
  where n.is_active = true
    and n.publish_at <= now()
    and (n.expires_at is null or n.expires_at > now())
    and n.created_at >= p.created_at
    and (
      n.audience = 'all'
      or (n.audience = 'user' and n.target_user_id = v_uid)
    )
    and (
      (v_tab = 'unread' and r.id is null)
      or (v_tab = 'read' and r.id is not null and r.read_at is not null and r.dismissed_at is null)
    );

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'type', q.type,
        'title', q.title,
        'body', q.body,
        'priority', q.priority,
        'audience', q.audience,
        'action_type', q.action_type,
        'action_label', q.action_label,
        'action_target', q.action_target,
        'publish_at', q.publish_at,
        'expires_at', q.expires_at,
        'created_at', q.created_at,
        'effective_at', q.effective_at,
        'read_at', q.read_at,
        'is_read', (q.read_at is not null)
      )
      order by q.sort_ts desc, q.created_at desc
    ),
    '[]'::jsonb
  )
  into v_items
  from (
    select
      n.id,
      n.type,
      n.title,
      n.body,
      n.priority,
      n.audience,
      n.action_type,
      n.action_label,
      n.action_target,
      n.publish_at,
      n.expires_at,
      n.created_at,
      greatest(n.publish_at, n.created_at) as effective_at,
      r.read_at,
      case
        when v_tab = 'read' then coalesce(r.read_at, n.publish_at, n.created_at)
        else greatest(n.publish_at, n.created_at)
      end as sort_ts
    from public.notifications n
    join public.profiles p on p.id = v_uid
    left join public.notification_reads r
      on r.notification_id = n.id
     and r.user_id = v_uid
    where n.is_active = true
      and n.publish_at <= now()
      and (n.expires_at is null or n.expires_at > now())
      and n.created_at >= p.created_at
      and (
        n.audience = 'all'
        or (n.audience = 'user' and n.target_user_id = v_uid)
      )
      and (
        (v_tab = 'unread' and r.id is null)
        or (v_tab = 'read' and r.id is not null and r.read_at is not null and r.dismissed_at is null)
      )
    order by sort_ts desc, n.created_at desc
    limit v_limit
    offset v_offset
  ) q;

  return jsonb_build_object(
    'ok', true,
    'tab', v_tab,
    'items', v_items,
    'unread_count', v_unread,
    'total', v_total,
    'has_more', (v_offset + v_limit) < v_total
  );
end;
$$;

create or replace function public.mark_notification_read(p_notification_id uuid)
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
  if not exists (
    select 1
    from public.notifications n
    join public.profiles p on p.id = v_uid
    where n.id = p_notification_id
      and n.is_active = true
      and n.publish_at <= now()
      and (n.expires_at is null or n.expires_at > now())
      and n.created_at >= p.created_at
      and (n.audience = 'all' or (n.audience = 'user' and n.target_user_id = v_uid))
  ) then
    return jsonb_build_object('ok', false, 'message', 'Notification not found.');
  end if;

  insert into public.notification_reads (user_id, notification_id, read_at)
  values (v_uid, p_notification_id, now())
  on conflict (user_id, notification_id)
  do update set read_at = coalesce(public.notification_reads.read_at, now());

  return jsonb_build_object('ok', true, 'unread_count', public.get_unread_count());
end;
$$;

create or replace function public.mark_notification_unread(p_notification_id uuid)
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

  -- Unread means no read row
  delete from public.notification_reads
  where user_id = v_uid
    and notification_id = p_notification_id;

  return jsonb_build_object('ok', true, 'unread_count', public.get_unread_count());
end;
$$;

create or replace function public.dismiss_notification(p_notification_id uuid)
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

  insert into public.notification_reads (user_id, notification_id, read_at, dismissed_at)
  values (v_uid, p_notification_id, now(), now())
  on conflict (user_id, notification_id)
  do update set
    read_at = coalesce(public.notification_reads.read_at, now()),
    dismissed_at = coalesce(public.notification_reads.dismissed_at, now());

  return jsonb_build_object('ok', true, 'unread_count', public.get_unread_count());
end;
$$;

create or replace function public.mark_all_notifications_read()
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

  insert into public.notification_reads (user_id, notification_id, read_at)
  select v_uid, n.id, now()
  from public.notifications n
  join public.profiles p on p.id = v_uid
  left join public.notification_reads r
    on r.notification_id = n.id
   and r.user_id = v_uid
  where n.is_active = true
    and n.publish_at <= now()
    and (n.expires_at is null or n.expires_at > now())
    and n.created_at >= p.created_at
    and (n.audience = 'all' or (n.audience = 'user' and n.target_user_id = v_uid))
    and r.id is null
  on conflict (user_id, notification_id) do nothing;

  return jsonb_build_object('ok', true, 'unread_count', 0);
end;
$$;

create or replace function public.get_my_notification_settings()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_toasts boolean := true;
  v_sound boolean := true;
  v_mute_promo boolean := false;
  v_domains jsonb := '[]'::jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false);
  end if;

  select notif_toasts_enabled, notif_sound_enabled, notif_mute_promo
    into v_toasts, v_sound, v_mute_promo
  from public.profiles
  where id = v_uid;

  select allowed_domains into v_domains
  from public.notification_settings
  where id = 'global'
  limit 1;

  return jsonb_build_object(
    'ok', true,
    'notif_toasts_enabled', coalesce(v_toasts, true),
    'notif_sound_enabled', coalesce(v_sound, true),
    'notif_mute_promo', coalesce(v_mute_promo, false),
    'allowed_domains', coalesce(v_domains, '[]'::jsonb)
  );
end;
$$;

create or replace function public.update_my_notification_settings(
  p_toasts_enabled boolean,
  p_sound_enabled boolean,
  p_mute_promo boolean
)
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

  update public.profiles
  set notif_toasts_enabled = coalesce(p_toasts_enabled, true),
      notif_sound_enabled = coalesce(p_sound_enabled, true),
      notif_mute_promo = coalesce(p_mute_promo, false),
      updated_at = now()
  where id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'notif_toasts_enabled', coalesce(p_toasts_enabled, true),
    'notif_sound_enabled', coalesce(p_sound_enabled, true),
    'notif_mute_promo', coalesce(p_mute_promo, false)
  );
end;
$$;

grant execute on function public.create_self_notification(text, text, text, text) to authenticated;
grant execute on function public.ensure_daily_challenge_notification(text) to authenticated;
grant execute on function public.get_unread_count() to authenticated;
grant execute on function public.get_my_notifications(text, integer, integer) to authenticated;
grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_notification_unread(uuid) to authenticated;
grant execute on function public.dismiss_notification(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;
grant execute on function public.get_my_notification_settings() to authenticated;
grant execute on function public.update_my_notification_settings(boolean, boolean, boolean) to authenticated;


-- ============================================================================
-- 9. ADMIN NOTIFICATION RPCs (STRICTLY GATED BY public.is_admin())
-- ============================================================================
create or replace function public.admin_get_notification_meta()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_domains jsonb := '[]'::jsonb;
  v_limit integer := 5;
  v_used integer := 0;
  v_active_players integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  select allowed_domains, daily_all_broadcast_limit
    into v_domains, v_limit
  from public.notification_settings
  where id = 'global'
  limit 1;

  select count(*)::integer into v_used
  from public.notifications n
  where n.audience = 'all'
    and n.created_by is not null
    and n.created_at >= date_trunc('day', now() at time zone 'UTC');

  select count(*)::integer into v_active_players
  from public.profiles p
  where p.account_status = 'active';

  return jsonb_build_object(
    'ok', true,
    'allowed_domains', coalesce(v_domains, '[]'::jsonb),
    'daily_all_broadcast_limit', coalesce(v_limit, 5),
    'daily_all_used', v_used,
    'active_player_count', v_active_players
  );
end;
$$;

create or replace function public.admin_update_notification_settings(
  p_allowed_domains text[],
  p_daily_all_limit integer default 5
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_admin_name text;
  v_clean text[] := '{}';
  v_d text;
  v_limit integer := greatest(1, least(100, coalesce(p_daily_all_limit, 5)));
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if p_allowed_domains is not null then
    foreach v_d in array p_allowed_domains loop
      v_d := lower(trim(coalesce(v_d, '')));
      v_d := regexp_replace(v_d, '^https?://', '');
      v_d := regexp_replace(v_d, '^\*\.', '');
      v_d := split_part(split_part(v_d, '/', 1), ':', 1);
      if v_d <> '' and v_d ~ '^[a-z0-9.-]+\.[a-z]{2,}$' and not (v_d = any(v_clean)) then
        v_clean := array_append(v_clean, v_d);
      end if;
    end loop;
  end if;

  insert into public.notification_settings (id, allowed_domains, daily_all_broadcast_limit, updated_at, updated_by)
  values ('global', to_jsonb(v_clean), v_limit, now(), v_admin_id)
  on conflict (id) do update
  set allowed_domains = to_jsonb(v_clean),
      daily_all_broadcast_limit = v_limit,
      updated_at = now(),
      updated_by = v_admin_id;

  select username into v_admin_name from public.profiles where id = v_admin_id;

  insert into public.admin_actions (
    admin_id, admin_username, action, target_audience, details
  ) values (
    v_admin_id,
    coalesce(nullif(v_admin_name, ''), 'Admin'),
    'update_notif_settings',
    'global',
    jsonb_build_object('allowed_domains', to_jsonb(v_clean), 'daily_all_broadcast_limit', v_limit)
  );

  return jsonb_build_object(
    'ok', true,
    'allowed_domains', to_jsonb(v_clean),
    'daily_all_broadcast_limit', v_limit
  );
end;
$$;

create or replace function public.admin_send_notification(
  p_type text,
  p_title text,
  p_body text,
  p_priority text default 'normal',
  p_audience text default 'all',
  p_target_user_id uuid default null,
  p_action_type text default null,
  p_action_label text default null,
  p_action_target text default null,
  p_publish_at timestamptz default null,
  p_expires_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_admin_name text;
  v_type text := lower(trim(coalesce(p_type, '')));
  v_audience text := lower(trim(coalesce(p_audience, 'all')));
  v_target_username text := null;
  v_row public.notifications%rowtype;
  v_recip_count integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  if v_type not in ('announcement', 'offer', 'message', 'maintenance', 'event') then
    return jsonb_build_object('ok', false, 'message', 'Type must be announcement, offer, message, maintenance, or event.');
  end if;

  if v_audience not in ('all', 'user') then
    return jsonb_build_object('ok', false, 'message', 'Audience must be "all" or "user".');
  end if;

  if p_expires_at is not null and p_expires_at <= coalesce(p_publish_at, now()) then
    return jsonb_build_object('ok', false, 'message', 'Expiry time must be later than publish time.');
  end if;

  if v_audience = 'user' then
    if p_target_user_id is null then
      return jsonb_build_object('ok', false, 'message', 'Select a target user.');
    end if;
    select username into v_target_username from public.profiles where id = p_target_user_id;
    if not found then
      return jsonb_build_object('ok', false, 'message', 'Target user not found.');
    end if;
    v_recip_count := 1;
  else
    select count(*)::integer into v_recip_count from public.profiles where account_status = 'active';
  end if;

  insert into public.notifications (
    type,
    title,
    body,
    priority,
    audience,
    target_user_id,
    action_type,
    action_label,
    action_target,
    publish_at,
    expires_at,
    is_active,
    created_by,
    metadata
  )
  values (
    v_type,
    p_title,
    p_body,
    coalesce(nullif(lower(trim(p_priority)), ''), 'normal'),
    v_audience,
    case when v_audience = 'user' then p_target_user_id else null end,
    p_action_type,
    p_action_label,
    p_action_target,
    coalesce(p_publish_at, now()),
    p_expires_at,
    true,
    v_admin_id,
    jsonb_build_object('source', 'admin')
  )
  returning * into v_row;

  select username into v_admin_name from public.profiles where id = v_admin_id;

  insert into public.admin_actions (
    admin_id,
    admin_username,
    action,
    notification_id,
    target_audience,
    target_user_id,
    target_username,
    details
  )
  values (
    v_admin_id,
    coalesce(nullif(v_admin_name, ''), 'Admin'),
    'send_notification',
    v_row.id,
    v_row.audience,
    v_row.target_user_id,
    v_target_username,
    jsonb_build_object(
      'type', v_row.type,
      'title', v_row.title,
      'priority', v_row.priority,
      'publish_at', v_row.publish_at,
      'expires_at', v_row.expires_at
    )
  );

  return jsonb_build_object(
    'ok', true,
    'notification', row_to_json(v_row),
    'recipient_count', v_recip_count
  );
exception when others then
  return jsonb_build_object('ok', false, 'message', sqlerrm);
end;
$$;

create or replace function public.admin_recall_notification(p_notification_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_admin_name text;
  v_row public.notifications%rowtype;
  v_target_name text;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  select * into v_row from public.notifications where id = p_notification_id;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Notification not found.');
  end if;

  update public.notifications
  set is_active = false
  where id = p_notification_id
  returning * into v_row;

  if v_row.target_user_id is not null then
    select username into v_target_name from public.profiles where id = v_row.target_user_id;
  end if;
  select username into v_admin_name from public.profiles where id = v_admin_id;

  insert into public.admin_actions (
    admin_id, admin_username, action, notification_id, target_audience, target_user_id, target_username, details
  )
  values (
    v_admin_id,
    coalesce(nullif(v_admin_name, ''), 'Admin'),
    'recall_notification',
    v_row.id,
    v_row.audience,
    v_row.target_user_id,
    v_target_name,
    jsonb_build_object('type', v_row.type, 'title', v_row.title)
  );

  return jsonb_build_object('ok', true, 'notification', row_to_json(v_row));
end;
$$;

create or replace function public.admin_resend_notification(p_notification_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid := auth.uid();
  v_admin_name text;
  v_src public.notifications%rowtype;
  v_new public.notifications%rowtype;
  v_target_name text;
  v_duration interval;
  v_next_exp timestamptz := null;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  select * into v_src from public.notifications where id = p_notification_id;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'Source notification not found.');
  end if;

  if v_src.expires_at is not null then
    v_duration := v_src.expires_at - v_src.publish_at;
    if v_duration > interval '0 seconds' then
      v_next_exp := now() + v_duration;
    end if;
  end if;

  insert into public.notifications (
    type,
    title,
    body,
    priority,
    audience,
    target_user_id,
    action_type,
    action_label,
    action_target,
    publish_at,
    expires_at,
    is_active,
    created_by,
    metadata
  )
  values (
    v_src.type,
    v_src.title,
    v_src.body,
    v_src.priority,
    v_src.audience,
    v_src.target_user_id,
    v_src.action_type,
    v_src.action_label,
    v_src.action_target,
    now(),
    v_next_exp,
    true,
    v_admin_id,
    jsonb_build_object('source', 'admin_resend', 'resent_from', v_src.id)
  )
  returning * into v_new;

  if v_new.target_user_id is not null then
    select username into v_target_name from public.profiles where id = v_new.target_user_id;
  end if;
  select username into v_admin_name from public.profiles where id = v_admin_id;

  insert into public.admin_actions (
    admin_id, admin_username, action, notification_id, target_audience, target_user_id, target_username, details
  )
  values (
    v_admin_id,
    coalesce(nullif(v_admin_name, ''), 'Admin'),
    'resend_notification',
    v_new.id,
    v_new.audience,
    v_new.target_user_id,
    v_target_name,
    jsonb_build_object('type', v_new.type, 'title', v_new.title, 'resent_from', v_src.id)
  );

  return jsonb_build_object('ok', true, 'notification', row_to_json(v_new));
exception when others then
  return jsonb_build_object('ok', false, 'message', sqlerrm);
end;
$$;

create or replace function public.admin_list_notifications(
  p_limit integer default 100
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_limit integer := greatest(1, least(250, coalesce(p_limit, 100)));
  v_items jsonb := '[]'::jsonb;
  v_audit jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'type', q.type,
        'title', q.title,
        'body', q.body,
        'priority', q.priority,
        'audience', q.audience,
        'target_user_id', q.target_user_id,
        'target_username', q.target_username,
        'action_type', q.action_type,
        'action_label', q.action_label,
        'action_target', q.action_target,
        'publish_at', q.publish_at,
        'expires_at', q.expires_at,
        'is_active', q.is_active,
        'created_by', q.created_by,
        'created_at', q.created_at,
        'status', q.computed_status,
        'recipient_count', q.recipient_count,
        'read_count', q.read_count,
        'read_pct', case
          when q.recipient_count > 0 then round((q.read_count::numeric / q.recipient_count::numeric) * 100)::integer
          else 0
        end
      )
      order by q.created_at desc
    ),
    '[]'::jsonb
  )
  into v_items
  from (
    select
      n.*,
      tp.username as target_username,
      case
        when not n.is_active then 'recalled'
        when n.expires_at is not null and n.expires_at <= now() then 'expired'
        when n.publish_at > now() then 'scheduled'
        else 'active'
      end as computed_status,
      case
        when n.audience = 'user' then (
          select count(*)::integer from public.profiles p where p.id = n.target_user_id
        )
        else (
          select count(*)::integer from public.profiles p where p.created_at <= n.created_at
        )
      end as recipient_count,
      (
        select count(*)::integer
        from public.notification_reads r
        where r.notification_id = n.id
          and r.read_at is not null
      ) as read_count
    from public.notifications n
    left join public.profiles tp on tp.id = n.target_user_id
    where n.created_by is not null
       or (n.metadata ->> 'source') in ('admin', 'admin_resend')
    order by n.created_at desc
    limit v_limit
  ) q;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', a.id,
        'admin_id', a.admin_id,
        'admin_username', a.admin_username,
        'action', a.action,
        'notification_id', a.notification_id,
        'target_audience', a.target_audience,
        'target_user_id', a.target_user_id,
        'target_username', a.target_username,
        'details', a.details,
        'created_at', a.created_at
      )
      order by a.created_at desc
    ),
    '[]'::jsonb
  )
  into v_audit
  from (
    select * from public.admin_actions order by created_at desc limit 100
  ) a;

  return jsonb_build_object(
    'ok', true,
    'notifications', v_items,
    'audit_actions', v_audit
  );
end;
$$;

-- Scoped summary for Moderation User View: recent notifications + read boolean only (no private dismiss details)
create or replace function public.admin_get_user_notifications(
  p_user_id uuid,
  p_limit integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_limit integer := greatest(1, least(60, coalesce(p_limit, 25)));
  v_prof public.profiles%rowtype;
  v_items jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Unauthorized: admin role required.';
  end if;

  select * into v_prof from public.profiles where id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'User not found.');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', q.id,
        'type', q.type,
        'title', q.title,
        'audience', q.audience,
        'priority', q.priority,
        'is_active', q.is_active,
        'publish_at', q.publish_at,
        'expires_at', q.expires_at,
        'created_at', q.created_at,
        'is_read', q.is_read
      )
      order by q.created_at desc
    ),
    '[]'::jsonb
  )
  into v_items
  from (
    select
      n.id,
      n.type,
      n.title,
      n.audience,
      n.priority,
      n.is_active,
      n.publish_at,
      n.expires_at,
      n.created_at,
      (r.read_at is not null) as is_read
    from public.notifications n
    left join public.notification_reads r
      on r.notification_id = n.id
     and r.user_id = p_user_id
    where n.created_at >= v_prof.created_at
      and (n.audience = 'all' or (n.audience = 'user' and n.target_user_id = p_user_id))
    order by n.created_at desc
    limit v_limit
  ) q;

  return jsonb_build_object('ok', true, 'notifications', v_items);
end;
$$;

grant execute on function public.admin_get_notification_meta() to authenticated;
grant execute on function public.admin_update_notification_settings(text[], integer) to authenticated;
grant execute on function public.admin_send_notification(text, text, text, text, text, uuid, text, text, text, timestamptz, timestamptz) to authenticated;
grant execute on function public.admin_recall_notification(uuid) to authenticated;
grant execute on function public.admin_resend_notification(uuid) to authenticated;
grant execute on function public.admin_list_notifications(integer) to authenticated;
grant execute on function public.admin_get_user_notifications(uuid, integer) to authenticated;


-- ============================================================================
-- 10. RETENTION CLEANUP (DELETE NOTIFICATIONS & READ ROWS OLDER THAN 90 DAYS)
-- ============================================================================
create or replace function public.cleanup_old_notifications()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reads_deleted integer := 0;
  v_notifs_deleted integer := 0;
begin
  delete from public.notification_reads
  where coalesce(dismissed_at, read_at, created_at) < now() - interval '90 days';
  get diagnostics v_reads_deleted = row_count;

  delete from public.notifications
  where created_at < now() - interval '90 days'
    and (expires_at is null or expires_at < now() - interval '90 days');
  get diagnostics v_notifs_deleted = row_count;

  return jsonb_build_object(
    'ok', true,
    'reads_deleted', v_reads_deleted,
    'notifications_deleted', v_notifs_deleted
  );
end;
$$;

revoke all on function public.cleanup_old_notifications() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid)
    from cron.job
    where jobname = 'formula-fable-cleanup-notifications';

    perform cron.schedule(
      'formula-fable-cleanup-notifications',
      '15 3 * * *',
      $cron$select public.cleanup_old_notifications();$cron$
    );
  end if;
exception when others then
  null;
end $$;


-- ============================================================================
-- 11. REALTIME PUBLICATION FOR INSTANT NOTIFICATIONS & BADGE UPDATES
-- ============================================================================
alter table public.notifications replica identity full;
alter table public.notification_reads replica identity full;
alter table public.notification_settings replica identity full;
alter table public.admin_actions replica identity full;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notification_reads'
  ) then
    alter publication supabase_realtime add table public.notification_reads;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notification_settings'
  ) then
    alter publication supabase_realtime add table public.notification_settings;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'admin_actions'
  ) then
    alter publication supabase_realtime add table public.admin_actions;
  end if;
end $$;
