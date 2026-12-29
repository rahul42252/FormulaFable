-- Authoritative 90-day username cooldown and private administrator history.
-- Existing profiles receive their current username baseline, NOT an invented
-- change date. Initial profile creation does not start the 90-day clock.
begin;

create table if not exists public.ff_username_change_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_username text not null,
  last_changed_at timestamptz
);
create table if not exists public.ff_username_change_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  previous_username text not null,
  new_username text not null,
  changed_at timestamptz not null default now(),
  actor_type text not null check (actor_type in ('player','administrator','system')),
  actor_label text not null check (char_length(actor_label) between 1 and 100),
  check (previous_username <> new_username)
);
create index if not exists ff_username_change_history_user_time on public.ff_username_change_history(user_id,changed_at desc);
create index if not exists ff_username_change_history_time on public.ff_username_change_history(changed_at);
alter table public.ff_username_change_state enable row level security;
alter table public.ff_username_change_history enable row level security;
revoke all on public.ff_username_change_state,public.ff_username_change_history from public,anon,authenticated;

-- Baseline only. Existing change history is unavailable, so all current
-- accounts remain eligible until their first real post-migration change.
insert into public.ff_username_change_state (user_id,last_username)
select id,username from public.profiles
on conflict (user_id) do nothing;

create or replace function public.ff_prune_username_history_v1()
returns void language sql security definer set search_path=public,pg_temp as $$
  delete from public.ff_username_change_history where changed_at < now() - interval '365 days';
$$;
revoke all on function public.ff_prune_username_history_v1() from public,anon,authenticated;

-- Private state table cannot be altered through profile REST calls. A row lock
-- prevents simultaneous requests from both consuming the same eligibility.
-- Applies to direct profile updates, upserts and admin changes; changing only
-- capitalization counts as a real visible change, exact no-op never does.
-- AFTER INSERT is intentional: BEFORE INSERT on an UPSERT runs even when the
-- existing profile is updated. An initial actual insert sets a baseline only.
create or replace function public.ff_enforce_username_cooldown_v1()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_previous text;
  v_state public.ff_username_change_state%rowtype;
  v_next timestamptz;
  v_actor uuid := auth.uid();
  v_actor_type text;
  v_actor_label text;
begin
  if tg_op='UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'Profile account identity cannot be changed' using errcode='22023';
    end if;
    if new.username is not distinct from old.username then return new; end if;
    new.username:=btrim(coalesce(new.username,''));
    if new.username=old.username then return new; end if;
    if char_length(new.username) not between 1 and 28 or new.username ~ '[[:cntrl:]]' then
      raise exception 'Username must be 1–28 characters without control characters' using errcode='22023';
    end if;
    -- Restore missing baseline if a profile predates migration.
    insert into public.ff_username_change_state(user_id,last_username)
      values(new.id,old.username) on conflict(user_id) do nothing;
  else
    -- This is a successful actual INSERT, not an upsert conflict. State
    -- survives profile-row deletion; recreation cannot reset the cooldown.
    if char_length(btrim(coalesce(new.username,''))) not between 1 and 28
       or new.username ~ '[[:cntrl:]]' then
      raise exception 'Username must be 1–28 characters without control characters' using errcode='22023';
    end if;
    insert into public.ff_username_change_state(user_id,last_username)
      values(new.id,new.username) on conflict(user_id) do nothing;
  end if;

  select * into v_state from public.ff_username_change_state where user_id=new.id for update;
  if v_state.last_username is not distinct from new.username then return new; end if;
  -- 90 x 24 hours, not three calendar months or a DST-dependent calendar day.
  v_next:=v_state.last_changed_at+interval '2160 hours';
  if v_next>now() then
    raise exception using errcode='P0001',
      message='You can change your username once every 90 days. Next change: '||to_char(v_next at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC.',
      detail=to_char(v_next at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"');
  end if;
  v_previous:=v_state.last_username;
  if v_actor=new.id then
    v_actor_type:='player';v_actor_label:=left(v_previous,100);
  elsif v_actor is not null and coalesce(public.is_formula_admin(),false) then
    v_actor_type:='administrator';
    select coalesce(nullif(p.username,''),v_actor::text) into v_actor_label from public.profiles p where p.id=v_actor;
    v_actor_label:=left(coalesce(v_actor_label,v_actor::text),100);
  else
    v_actor_type:='system';v_actor_label:='Database';
  end if;
  update public.ff_username_change_state
    set last_username=new.username,last_changed_at=now() where user_id=new.id;
  insert into public.ff_username_change_history(user_id,previous_username,new_username,changed_at,actor_type,actor_label)
    values(new.id,v_previous,new.username,now(),v_actor_type,v_actor_label);
  perform public.ff_prune_username_history_v1();
  return new;
end;
$$;
revoke all on function public.ff_enforce_username_cooldown_v1() from public,anon,authenticated;
drop trigger if exists ff_enforce_username_update on public.profiles;
create trigger ff_enforce_username_update before update of username,id on public.profiles
  for each row execute function public.ff_enforce_username_cooldown_v1();
drop trigger if exists ff_enforce_username_insert on public.profiles;
create trigger ff_enforce_username_insert after insert on public.profiles
  for each row execute function public.ff_enforce_username_cooldown_v1();

-- Preserve authoritative username on authenticated self-writes to the two
-- public-facing name snapshots. No historical scores/progress are rewritten,
-- no other columns change, and administrative maintenance is unaffected.
create or replace function public.ff_canonical_progress_name_v1()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_name text;
begin
  if auth.uid() is not null and new.user_id::text=auth.uid()::text then
    select username into v_name from public.profiles where id=auth.uid();
    if v_name is not null then
      new.player_name:=v_name;
      if jsonb_typeof(new.progress)='object' and new.progress ? 'playerName' then
        new.progress:=jsonb_set(new.progress,'{playerName}',to_jsonb(v_name),true);
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.ff_canonical_progress_name_v1() from public,anon,authenticated;
drop trigger if exists ff_canonical_progress_name on public.player_progress;
create trigger ff_canonical_progress_name before insert or update on public.player_progress
  for each row execute function public.ff_canonical_progress_name_v1();

create or replace function public.ff_canonical_leaderboard_name_v1()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_name text;
begin
  if auth.uid() is not null and new.player_id::text=auth.uid()::text then
    select username into v_name from public.profiles where id=auth.uid();
    if v_name is not null then new.name:=v_name; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.ff_canonical_leaderboard_name_v1() from public,anon,authenticated;
drop trigger if exists ff_canonical_leaderboard_name on public.leaderboard;
create trigger ff_canonical_leaderboard_name before insert or update on public.leaderboard
  for each row execute function public.ff_canonical_leaderboard_name_v1();

-- Owner view only: canonical current username and eligibility timestamps.
-- The private account username history is never included in a player result.
create or replace function public.ff_my_username_status_v1()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_name text; v_changed timestamptz; v_next timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select p.username,s.last_changed_at into v_name,v_changed
    from public.profiles p left join public.ff_username_change_state s on s.user_id=p.id where p.id=auth.uid();
  if not found then return jsonb_build_object('ok',false,'status','missing_profile'); end if;
  v_next:=v_changed+interval '2160 hours';
  return jsonb_build_object('ok',true,'username',v_name,'last_changed_at',v_changed,'next_eligible_at',v_next,'can_change',coalesce(v_next<=now(),true));
end;
$$;
revoke all on function public.ff_my_username_status_v1() from public,anon,authenticated;
grant execute on function public.ff_my_username_status_v1() to authenticated;

-- Separate, exact-account administrator RPC. Uses existing v1 diagnostics
-- guard; no raw table grants. History is recent 365 days and up to 50 records,
-- while the cooldown timestamp is retained independently.
create or replace function public.ff_admin_username_history_v1(p_mode text,p_query text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_base jsonb; v_id uuid; v_name text; v_changed timestamptz; v_history jsonb;
begin
  if not coalesce(public.is_formula_admin(),false) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  select public.ff_admin_login_assistance_v1(p_mode,p_query),
    case when p_mode='email' then
      (select u.id from auth.users u where lower(u.email)=lower(btrim(p_query)) limit 1)
    when p_mode='username' then
      (select p.id from public.profiles p join auth.users u on u.id=p.id where lower(p.username)=lower(btrim(p_query)) limit 1)
    else null end
  into v_base,v_id;
  if v_base->>'status'<>'found' then return jsonb_build_object('ok',true,'status',v_base->>'status'); end if;
  if v_id is null then return jsonb_build_object('ok',true,'status','not_found'); end if;
  perform public.ff_prune_username_history_v1();
  select p.username,s.last_changed_at into v_name,v_changed from public.profiles p
    left join public.ff_username_change_state s on s.user_id=p.id where p.id=v_id;
  select coalesce(jsonb_agg(to_jsonb(h) order by changed_at desc),'[]'::jsonb) into v_history from (
    select previous_username,new_username,changed_at,actor_type,actor_label
      from public.ff_username_change_history where user_id=v_id and changed_at>=now()-interval '365 days'
      order by changed_at desc,id desc limit 50
  ) h;
  return jsonb_build_object('ok',true,'status','found','username',v_name,
    'last_changed_at',v_changed,'next_eligible_at',v_changed+interval '2160 hours',
    'can_change',v_name is not null and coalesce(v_changed+interval '2160 hours'<=now(),true),'history',v_history);
end;
$$;
revoke all on function public.ff_admin_username_history_v1(text,text) from public,anon,authenticated;
grant execute on function public.ff_admin_username_history_v1(text,text) to authenticated;
commit;
