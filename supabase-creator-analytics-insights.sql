-- Analytics insights v2. Additive and idempotent; no existing session rows rewritten.
-- Source/version and milestone events are fixed enums, never URLs, IPs, identities or text.
begin;
alter table public.ff_analytics_sessions drop constraint if exists ff_analytics_sessions_platform_check;
alter table public.ff_analytics_sessions add constraint ff_analytics_sessions_platform_check
  check(platform in ('itch','pages','facebook','other','android','download'));

-- Daily aggregate cohort counters: no device IDs, no raw session links.
create table if not exists public.ff_analytics_cohort_daily (
  day date primary key,
  joined integer not null default 0 check(joined>=0),
  d1 integer not null default 0 check(d1>=0),
  d7 integer not null default 0 check(d7>=0),
  d30 integer not null default 0 check(d30>=0)
);
alter table public.ff_analytics_cohort_daily enable row level security;
revoke all on public.ff_analytics_cohort_daily from public,anon,authenticated;
create or replace function public.ff_rollup_cohort_v2() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare d date := (new.occurred_at at time zone 'UTC')::date;
begin
  if new.kind<>'feature' or new.feature not in ('cohort_new','cohort_d1','cohort_d7','cohort_d30') then return new; end if;
  if new.feature='cohort_d1' then d:=d-1; elsif new.feature='cohort_d7' then d:=d-7; elsif new.feature='cohort_d30' then d:=d-30; end if;
  insert into public.ff_analytics_cohort_daily(day,joined,d1,d7,d30)
    values(d,(new.feature='cohort_new')::int,(new.feature='cohort_d1')::int,(new.feature='cohort_d7')::int,(new.feature='cohort_d30')::int)
  on conflict(day) do update set joined=ff_analytics_cohort_daily.joined+excluded.joined,
    d1=ff_analytics_cohort_daily.d1+excluded.d1,d7=ff_analytics_cohort_daily.d7+excluded.d7,d30=ff_analytics_cohort_daily.d30+excluded.d30;
  delete from public.ff_analytics_cohort_daily where day < (now() at time zone 'UTC')::date-90;
  return new;
end;
$$;
revoke all on function public.ff_rollup_cohort_v2() from public,anon,authenticated;
drop trigger if exists ff_analytics_cohort_rollup on public.ff_analytics_events;
create trigger ff_analytics_cohort_rollup after insert on public.ff_analytics_events
for each row execute function public.ff_rollup_cohort_v2();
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
    or p_platform not in ('itch','pages','facebook','other','android','download') or p_device not in ('phone','tablet','desktop')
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
    if s.platform='download' and (k<>'feature' or f<>'apk_download') then continue; end if;
    if k='feature' then
      if w<>0 or l<>0 or (f not in ('campaign','practice','daily','timed','duel','lobby','tutorial','interview','pro','teams','rewards','review','shop','friends','leaderboard','learning_plan','learning_stats','badges','live_chat','how_to_play','source_itch','source_instagram','source_youtube','source_linkedin','source_facebook','source_search','source_direct','source_other','cohort_new','cohort_d1','cohort_d7','cohort_d30','signup_requested','quick_search','quick_cancel','wait_0_3','wait_4_7','wait_8_10','wait_over_10','duel_human_start','duel_bot_start','duel_human_end','duel_bot_end','duel_human_win','duel_bot_win','duel_human_abandon','duel_bot_abandon','android_landing','apk_download') and f !~ '^android_version_[0-9]{1,2}_[0-9]{1,2}_(rc_[0-9]{1,2}|stable|unknown)$') then continue; end if;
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
    select * from public.ff_analytics_sessions where platform<>'download' and started_at>=from_day::timestamp at time zone 'UTC'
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
    'days',n,'from',from_day,'to',to_day,'firstSession',(select min(started_at) from public.ff_analytics_sessions where platform<>'download'),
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

-- Existing v1 remains available to older clients; v2 returns aggregates only.
create or replace function public.ff_admin_analytics_v2(p_days integer default 7)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare b jsonb; out jsonb; n int:=case when p_days=30 then 30 else 7 end;
  today date:=(now() at time zone 'UTC')::date; start_day date;
begin
  if not public.is_formula_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
  start_day:=today-(n-1);
  b:=public.ff_admin_analytics_v1(n);
  delete from public.ff_analytics_cohort_daily where day<today-90;
  with cohort as (
    select id,started_at,platform from public.ff_analytics_sessions
    where started_at>=start_day::timestamp at time zone 'UTC'
  ), events as (
    select e.* from public.ff_analytics_events e join cohort c on c.id=e.session_id
  ), feature_counts as (
    select feature as label,count(distinct session_id) as sessions
    from events where kind='feature' group by feature
  ), hours as (
    select g.hour,count(c.id) as sessions
    from generate_series(0,23) g(hour) left join cohort c on c.platform<>'download' and extract(hour from c.started_at at time zone 'UTC')=g.hour group by g.hour
  ), calendar as (
    select g.day::date as day, count(u.id) as signups from generate_series(start_day::timestamp,today::timestamp,'1 day') g(day)
    left join auth.users u on (u.created_at at time zone 'UTC')::date=g.day::date group by g.day
  ), retention as (
    select m.day as milestone,coalesce(sum(c.joined),0) as eligible,
      coalesce(sum(case m.day when 1 then c.d1 when 7 then c.d7 else c.d30 end),0) as returned
    from (values(1),(7),(30)) m(day) left join public.ff_analytics_cohort_daily c
      on c.day>=start_day-m.day and c.day<today-m.day
    group by m.day
  ), per_country as (
    select country as label,count(*) as profiles from public.ff_profile_customization
    where country<>'' group by country having count(*)>=5
  ), registered_duels as (
    select count(*) as human, count(*) filter(where player1_finished and player2_finished) as both_finished
    from public.duel_matches where played_at>=start_day::timestamp at time zone 'UTC'
  ), registered_bots as (
    select count(*) as matches,count(*) filter(where outcome='win') as wins,count(*) filter(where outcome='loss') as losses,count(*) filter(where outcome='tie') as ties
    from public.bot_duel_matches where played_at>=start_day::timestamp at time zone 'UTC'
  )
  select jsonb_build_object(
    'version',2,
    'sources',coalesce((select jsonb_agg(to_jsonb(f) order by f.sessions desc,f.label) from feature_counts f where label like 'source_%'),'[]'::jsonb),
    'versionMix',coalesce((select jsonb_agg(to_jsonb(f) order by f.sessions desc,f.label) from feature_counts f where label like 'android_version_%'),'[]'::jsonb),
    'detailEvents',coalesce((select jsonb_object_agg(label,sessions) from feature_counts where label like 'duel_%' or label like 'wait_%' or label like 'quick_%' or label in ('signup_requested','android_landing','apk_download')),'{}'::jsonb),
    'hours',(select jsonb_agg(to_jsonb(h) order by h.hour) from hours h),
    'signups',(select jsonb_agg(to_jsonb(c) order by c.day) from calendar c),
    'retention',(select jsonb_agg(to_jsonb(r) order by r.milestone) from retention r),
    'profileCountries',coalesce((select jsonb_agg(to_jsonb(p) order by p.profiles desc,p.label) from per_country p),'[]'::jsonb),
    'registeredHuman',(select to_jsonb(d) from registered_duels d),
    'registeredBot',(select to_jsonb(d) from registered_bots d),
    'previousWeek',case when n=7 and (select min(started_at) from public.ff_analytics_sessions where platform<>'download') <= (start_day-7)::timestamp at time zone 'UTC' then
      (select count(*) from public.ff_analytics_sessions where platform<>'download' and started_at>=(start_day-7)::timestamp at time zone 'UTC' and started_at<start_day::timestamp at time zone 'UTC') else null end
  ) into out;
  return b || jsonb_build_object('insights',out);
end;
$$;
revoke all on function public.ff_admin_analytics_v2(integer) from public,anon,authenticated;
grant execute on function public.ff_admin_analytics_v2(integer) to authenticated;
commit;
