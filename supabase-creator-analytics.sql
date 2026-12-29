-- Formula Fable creator analytics: additive private schema; no existing rows changed.
begin;
create table if not exists public.ff_analytics_sessions (
  id uuid primary key,
  started_at timestamptz not null default now(),
  platform text not null check (platform in ('itch','pages','facebook','other')),
  device text not null check (device in ('phone','tablet','desktop')),
  event_count integer not null default 0 check (event_count between 0 and 150)
);
create table if not exists public.ff_analytics_events (
  session_id uuid not null references public.ff_analytics_sessions(id) on delete cascade,
  kind text not null check (kind in ('start','solve','miss','hint','gate','feature')),
  world smallint not null default 0 check (world between 0 and 100),
  level smallint not null default 0 check (level between 0 and 6),
  feature text not null default '',
  occurred_at timestamptz not null default now(),
  primary key (session_id,kind,world,level,feature)
);
create table if not exists public.ff_analytics_budget (
  day date primary key,
  sessions integer not null default 0,
  events integer not null default 0,
  capped boolean not null default false
);
create index if not exists ff_analytics_sessions_started_idx on public.ff_analytics_sessions(started_at);
alter table public.ff_analytics_sessions enable row level security;
alter table public.ff_analytics_events enable row level security;
alter table public.ff_analytics_budget enable row level security;
revoke all on public.ff_analytics_sessions, public.ff_analytics_events, public.ff_analytics_budget from public, anon, authenticated;

create or replace function public.ff_prune_analytics_v1()
returns void language sql security definer set search_path=public,pg_temp as $$
  delete from public.ff_analytics_sessions where started_at < now() - interval '30 days';
  delete from public.ff_analytics_budget where day < (now() at time zone 'UTC')::date - 30;
$$;
revoke all on function public.ff_prune_analytics_v1() from public, anon, authenticated;

-- Anonymous session-scoped writes only. Browser cannot read raw rows or set timestamps.
create or replace function public.ff_record_analytics_v1(p_session uuid,p_platform text,p_device text,p_events jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  d date := (now() at time zone 'UTC')::date;
  b public.ff_analytics_budget%rowtype;
  s public.ff_analytics_sessions%rowtype;
  e jsonb; k text; w integer; l integer; f text;
  inserted integer := 0; delta integer := 0;
begin
  if p_session is null or p_platform is null or p_device is null
    or p_platform not in ('itch','pages','facebook','other') or p_device not in ('phone','tablet','desktop')
    or p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events)>20
    or octet_length(p_events::text)>5000 then
    raise exception 'Invalid analytics payload' using errcode='22023';
  end if;
  insert into public.ff_analytics_budget(day) values(d) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=1 then perform public.ff_prune_analytics_v1(); end if;
  select * into b from public.ff_analytics_budget where day=d for update;
  select * into s from public.ff_analytics_sessions where id=p_session for update;
  if not found then
    if b.sessions>=500 then
      update public.ff_analytics_budget set capped=true where day=d;
      return jsonb_build_object('ok',true,'capped',true,'recorded',0);
    end if;
    insert into public.ff_analytics_sessions(id,platform,device) values(p_session,p_platform,p_device)
      on conflict do nothing returning * into s;
    if found then
      update public.ff_analytics_budget set sessions=sessions+1 where day=d;
    else
      select * into s from public.ff_analytics_sessions where id=p_session for update;
    end if;
  end if;
  if s.started_at < now() - interval '1 day' then
    return jsonb_build_object('ok',true,'expired',true,'recorded',0);
  end if;
  for e in select value from jsonb_array_elements(p_events) loop
    if jsonb_typeof(e)<>'object' then continue; end if;
    k:=e->>'kind'; f:=coalesce(e->>'feature','');
    if coalesce(e->>'world','0') !~ '^[0-9]{1,3}$' or coalesce(e->>'level','0') !~ '^[0-9]{1,2}$' then continue; end if;
    w:=coalesce(e->>'world','0')::int; l:=coalesce(e->>'level','0')::int;
    if k='feature' then
      if w<>0 or l<>0 or f not in ('campaign','practice','daily','timed','duel','lobby','tutorial','interview','pro','teams','rewards','review','shop','friends','leaderboard','learning_plan','learning_stats','badges','live_chat','how_to_play') then continue; end if;
    elsif k='gate' then
      if w not between 3 and 100 or l<>0 or f<>'' then continue; end if;
    elsif k in ('start','solve','miss','hint') then
      if w not between 1 and 100 or l not between 1 and 6 or f<>'' then continue; end if;
    else continue;
    end if;
    if s.event_count+delta>=150 or b.events+delta>=12000 then
      update public.ff_analytics_budget set capped=true where day=d;
      exit;
    end if;
    insert into public.ff_analytics_events(session_id,kind,world,level,feature)
      values(p_session,k,w,l,f) on conflict do nothing;
    get diagnostics inserted = row_count;
    delta:=delta+inserted;
  end loop;
  update public.ff_analytics_sessions set event_count=event_count+delta where id=p_session;
  update public.ff_analytics_budget set events=events+delta where day=d;
  return jsonb_build_object('ok',true,'recorded',delta);
end;
$$;
revoke all on function public.ff_record_analytics_v1(uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.ff_record_analytics_v1(uuid,text,text,jsonb) to anon, authenticated;

-- Creator only. The existing admin table is the authorization boundary.
-- Cohorts use sessions opened in the selected UTC date window. No raw identifiers returned.
create or replace function public.ff_admin_analytics_v1(p_days integer default 7)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb; n integer; from_day date; to_day date;
begin
  if not public.is_formula_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  n:=case when p_days=30 then 30 else 7 end;
  to_day:=(now() at time zone 'UTC')::date;
  from_day:=to_day-(n-1);
  perform public.ff_prune_analytics_v1();
  with cohort as (
    select * from public.ff_analytics_sessions where started_at>=from_day::timestamp at time zone 'UTC'
  ), ev as (
    select e.* from public.ff_analytics_events e join cohort c on c.id=e.session_id
  ), attempts as (
    select session_id,world,level,bool_or(kind='start') as started,bool_or(kind='solve') as solved,
      bool_or(kind='miss') as missed,bool_or(kind='hint') as hinted
    from ev where kind in ('start','solve','miss','hint') group by session_id,world,level
  ), sf as (
    select c.id,c.started_at,c.device,c.platform,
      count(a.level) filter(where a.started) as starts,
      count(a.level) filter(where a.started and a.solved) as solves,
      coalesce(bool_or(a.started and a.world=3),false) as w3
    from cohort c left join attempts a on a.session_id=c.id group by c.id,c.started_at,c.device,c.platform
  ), levels as (
    select world,level,count(*) filter(where started) as starts,count(*) filter(where started and solved) as solves,
      count(*) filter(where started and missed) as misses,count(*) filter(where started and hinted) as hints
    from attempts group by world,level having count(*) filter(where started)>0
  ), worlds as (
    select world,count(distinct session_id) filter(where started) as starts,
      count(distinct session_id) filter(where started and solved) as solves
    from attempts group by world having count(*) filter(where started)>0
  ), features as (
    select feature,count(distinct session_id) as sessions from ev where kind='feature' group by feature
  ), history_keys as (
    select pp.user_id, (m.parts[1])::integer as world,(m.parts[2])::integer as level
    from public.player_progress pp
    cross join lateral jsonb_object_keys(case when jsonb_typeof(pp.progress->'levelScores')='object' then pp.progress->'levelScores' else '{}'::jsonb end) as k(key)
    cross join lateral regexp_match(k.key,'^W([0-9]{1,3})-L([1-6])$','i') as m(parts)
    where (m.parts[1])::integer between 1 and 100 and jsonb_typeof(pp.progress->'levelScores'->k.key)='number'
  ), hw as (
    select user_id,world,count(distinct level) as solved from history_keys group by user_id,world
  ), history as (
    select g.world,count(hw.user_id) as reached,count(hw.user_id) filter(where hw.solved=6) as completed
    from generate_series(1,100) g(world) left join hw on hw.world=g.world group by g.world
  ), daily as (
    select d.day::date as day, count(sf.id) as sessions,count(sf.id) filter(where sf.solves>0) as solving
    from generate_series(from_day::timestamp,to_day::timestamp,interval '1 day') d(day)
    left join sf on (sf.started_at at time zone 'UTC')::date=d.day::date group by d.day
  ), device_mix as (select device as label,count(*) as sessions from cohort group by device),
  platform_mix as (select platform as label,count(*) as sessions from cohort group by platform)
  select jsonb_build_object(
    'days',n,'from',from_day,'to',to_day,'firstSession',(select min(started_at) from public.ff_analytics_sessions),
    'sessions',(select count(*) from sf),'started',(select count(*) from sf where starts>0),
    'solving',(select count(*) from sf where solves>0),'repeatSolving',(select count(*) from sf where solves>=2),
    'w3Started',(select count(*) from sf where w3),'gated',(select count(distinct session_id) from ev where kind='gate' and world=3),
    'w4Started',coalesce((select starts from worlds where world=4),0),'w4Gated',(select count(distinct session_id) from ev where kind='gate' and world=4),
    'savedProfiles',(select count(*) from public.player_progress),
    'savedSolvers',(select count(distinct user_id) from history_keys),
    'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.world) from history h),'[]'::jsonb),
    'levels',coalesce((select jsonb_agg(to_jsonb(l) order by l.world,l.level) from levels l),'[]'::jsonb),
    'worlds',coalesce((select jsonb_agg(to_jsonb(w) order by w.world) from worlds w),'[]'::jsonb),
    'features',coalesce((select jsonb_agg(to_jsonb(f) order by f.sessions desc,f.feature) from features f),'[]'::jsonb),
    'daily',coalesce((select jsonb_agg(to_jsonb(d) order by d.day) from daily d),'[]'::jsonb),
    'devices',coalesce((select jsonb_agg(to_jsonb(d) order by d.sessions desc,d.label) from device_mix d),'[]'::jsonb),
    'platforms',coalesce((select jsonb_agg(to_jsonb(p) order by p.sessions desc,p.label) from platform_mix p),'[]'::jsonb),
    'cappedDays',(select count(*) from public.ff_analytics_budget where day>=from_day and capped)
  ) into result;
  return result;
end;
$$;
revoke all on function public.ff_admin_analytics_v1(integer) from public, anon, authenticated;
grant execute on function public.ff_admin_analytics_v1(integer) to authenticated;
commit;