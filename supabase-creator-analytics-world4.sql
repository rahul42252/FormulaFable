-- Optional reporting-only migration for the World 4 guest login threshold.
-- Requires the existing creator analytics schema. Preserves legacy World 3 counts,
-- adds actual World 4 gate/start counts, and retains the existing admin-only grant.
-- No table or row changes at install, no new telemetry collection.
begin;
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
