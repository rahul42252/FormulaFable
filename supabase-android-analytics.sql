-- Android reporting v3: additive, privacy-preserving, opt-in; no raw identifying properties.
begin;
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
    if s.platform='download' and (k<>'feature' or f not in ('apk_download','source_itch','source_instagram','source_youtube','source_linkedin','source_facebook','source_search','source_direct','source_other')) then continue; end if;
    if k='feature' then
      if w<>0 or l<>0 or (f not in ('campaign','practice','daily','timed','duel','lobby','tutorial','interview','pro','teams','rewards','review','shop','friends','leaderboard','learning_plan','learning_stats','badges','live_chat','how_to_play','source_itch','source_instagram','source_youtube','source_linkedin','source_facebook','source_search','source_direct','source_other','cohort_new','cohort_d1','cohort_d7','cohort_d30','signup_requested','quick_search','quick_cancel','wait_0_3','wait_4_7','wait_8_10','wait_over_10','duel_human_start','duel_bot_start','duel_human_end','duel_bot_end','duel_human_win','duel_bot_win','duel_human_abandon','duel_bot_abandon','android_landing','apk_download') and f !~ '^android_version_[0-9]{1,2}_[0-9]{1,2}_(rc_[0-9]{1,2}|stable|unknown)$' and not (s.platform='android' and f in ('android_first_observed','android_upgrade_observed','android_active_day','android_return_d1','android_return_d7','android_return_d30','android_start_lt1','android_start_1_3','android_start_3_5','android_start_gt5','android_stall_observed','android_exit_crash','android_exit_anr','android_exit_checked','android_login_failed','android_network_offline','android_duel_disconnect','android_update_requested','android_update_ready','android_update_failed','android_active_1','android_active_5','android_active_15','android_active_30','android_os_7_9','android_os_10_12','android_os_13_15','android_os_16_plus','android_maker_xiaomi','android_maker_samsung','android_maker_oppo','android_maker_vivo','android_maker_motorola','android_maker_google','android_maker_other','android_ram_under4','android_ram_4_6','android_ram_over6'))) then continue; end if;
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



create table if not exists public.ff_android_cohort_daily (
 day date primary key, joined integer not null default 0 check(joined>=0),
 d1 integer not null default 0 check(d1>=0), d7 integer not null default 0 check(d7>=0),
 d30 integer not null default 0 check(d30>=0)
);
alter table public.ff_android_cohort_daily enable row level security;
revoke all on public.ff_android_cohort_daily from public,anon,authenticated;
create or replace function public.ff_android_rollup_v3() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare d date := (new.occurred_at at time zone 'UTC')::date;
begin
 if new.kind<>'feature' or new.feature not in ('android_first_observed','android_return_d1','android_return_d7','android_return_d30')
 or not exists(select 1 from public.ff_analytics_sessions where id=new.session_id and platform='android') then return new; end if;
 if new.feature='android_return_d1' then d:=d-1; elsif new.feature='android_return_d7' then d:=d-7; elsif new.feature='android_return_d30' then d:=d-30; end if;
 insert into public.ff_android_cohort_daily(day,joined,d1,d7,d30) values(d,(new.feature='android_first_observed')::int,(new.feature='android_return_d1')::int,(new.feature='android_return_d7')::int,(new.feature='android_return_d30')::int)
 on conflict(day) do update set joined=ff_android_cohort_daily.joined+excluded.joined,d1=ff_android_cohort_daily.d1+excluded.d1,d7=ff_android_cohort_daily.d7+excluded.d7,d30=ff_android_cohort_daily.d30+excluded.d30;
 delete from public.ff_android_cohort_daily where day<(now() at time zone 'UTC')::date-90;
 return new;
end; $$;
revoke all on function public.ff_android_rollup_v3() from public,anon,authenticated;
drop trigger if exists ff_android_rollup on public.ff_analytics_events;
create trigger ff_android_rollup after insert on public.ff_analytics_events for each row execute function public.ff_android_rollup_v3();
create or replace function public.ff_admin_android_analytics_v3(p_days integer default 7)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare n int:=case when p_days=30 then 30 else 7 end;
 today date:=(now() at time zone 'UTC')::date; start_day date; result jsonb;
begin
 if not public.is_formula_admin() then raise exception 'Admin access required' using errcode='42501'; end if;
 start_day:=today-(n-1); perform public.ff_prune_analytics_v1();
 delete from public.ff_android_cohort_daily where day<today-90;
 with sessions as (select id,platform,(started_at at time zone 'UTC')::date as day from public.ff_analytics_sessions where started_at >= start_day::timestamp at time zone 'UTC'),
 flags as (select s.id,s.platform,s.day,coalesce(bool_or(e.kind='start'),false) as starter,coalesce(bool_or(e.kind='solve'),false) as solver
 from sessions s left join public.ff_analytics_events e on e.session_id=s.id group by s.id,s.platform,s.day),
 features as (select e.feature,count(distinct e.session_id) as sessions from public.ff_analytics_events e join sessions s on s.id=e.session_id where s.platform='android' and e.kind='feature' and (e.feature like 'android_%' or e.feature like 'duel_%') group by e.feature),
 days as (select g.day::date as day,count(f.id) filter(where f.platform='android') as android,count(f.id) filter(where f.platform not in ('android','download')) as web,
 count(f.id) filter(where f.platform='android' and f.solver) as android_solving,count(f.id) filter(where f.platform not in ('android','download') and f.solver) as web_solving
 from generate_series(start_day::timestamp,today::timestamp,'1 day') g(day) left join flags f on f.day=g.day::date group by g.day),
 compare as (select case when platform='android' then 'android' else 'web' end as platform,count(*) as sessions,count(*) filter(where starter) as started,count(*) filter(where solver) as solved from flags where platform<>'download' group by 1),
 retention as (select m.day as milestone,coalesce(sum(c.joined),0) as eligible,coalesce(sum(case m.day when 1 then c.d1 when 7 then c.d7 else c.d30 end),0) as returned from (values(1),(7),(30)) m(day) left join public.ff_android_cohort_daily c on c.day>=start_day-m.day and c.day<today-m.day group by m.day)
 select jsonb_build_object('days',n,'from',start_day,'to',today,
 'downloadClicks',(select count(distinct e.session_id) from public.ff_analytics_events e join sessions s on s.id=e.session_id where e.feature='apk_download' and s.platform='download'),
 'features',coalesce((select jsonb_object_agg(feature,sessions) from features),'{}'::jsonb),
 'downloadSources',coalesce((select jsonb_object_agg(src.feature,src.n) from (select e.feature,count(distinct e.session_id) as n from public.ff_analytics_events e join sessions s on s.id=e.session_id where s.platform='download' and e.feature like 'source_%' and exists(select 1 from public.ff_analytics_events a where a.session_id=s.id and a.feature='apk_download') group by e.feature) src),'{}'::jsonb),
 'daily',coalesce((select jsonb_agg(to_jsonb(d) order by d.day) from days d),'[]'::jsonb),
 'compare',coalesce((select jsonb_agg(to_jsonb(c) order by c.platform) from compare c),'[]'::jsonb),
 'retention',coalesce((select jsonb_agg(to_jsonb(r) order by r.milestone) from retention r),'[]'::jsonb),
 'cappedDays',(select count(*) from public.ff_analytics_budget where day>=start_day and capped)) into result;
 return result;
end; $$;
revoke all on function public.ff_admin_android_analytics_v3(integer) from public,anon,authenticated;
grant execute on function public.ff_admin_android_analytics_v3(integer) to authenticated;
commit;
