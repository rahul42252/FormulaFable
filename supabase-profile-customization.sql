-- Additive, backwards-compatible profile personalization. Existing profile RPC
-- remains the authority for account visibility and moderation.
begin;
create table if not exists public.ff_profile_customization (
  user_id uuid primary key references auth.users(id) on delete cascade,
  avatar text not null default 'spark' check (avatar in ('spark','grid','compass','bolt','leaf','gem')),
  country text not null default '' check (country = '' or country ~ '^[A-Z]{2}$'),
  frame text not null default 'classic' check (frame in ('classic','emerald','gold','platinum')),
  title text not null default 'auto' check (title in ('auto','explorer','analyst','strategist','master','grandmaster')),
  featured_badges text[] not null default '{}'::text[] check (cardinality(featured_badges) <= 3),
  updated_at timestamptz not null default now()
);
alter table public.ff_profile_customization enable row level security;
revoke all on public.ff_profile_customization from public, anon, authenticated;

create or replace function public.ff_save_profile_customization_v1(p_avatar text,p_country text,p_frame text,p_title text,p_badges text[])
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  me uuid := auth.uid();
  p jsonb;
  prog jsonb;
  earned jsonb;
  n integer;
  points integer;
begin
  if me is null then return jsonb_build_object('ok',false,'message','Sign in to save your profile.'); end if;
  p := public.get_player_public_profile(me);
  if not coalesce((p->>'found')::boolean,false) then return jsonb_build_object('ok',false,'message','Profile unavailable.'); end if;
  prog := coalesce(p->'progress_summary','{}'::jsonb);
  earned := coalesce(prog->'unlocked_badges','[]'::jsonb);
  n := jsonb_array_length(earned);
  points := coalesce((prog->>'total_score')::integer,0);
  if p_avatar is null or p_avatar not in ('spark','grid','compass','bolt','leaf','gem')
     or p_country is null or (p_country <> '' and p_country !~ '^[A-Z]{2}$')
     or p_frame is null or p_frame not in ('classic','emerald','gold','platinum')
     or (p_frame='emerald' and n<3) or (p_frame='gold' and n<10) or (p_frame='platinum' and n<25)
     or p_title is null or p_title not in ('auto','explorer','analyst','strategist','master','grandmaster')
     or (p_title='analyst' and points<1000) or (p_title='strategist' and points<5000)
     or (p_title='master' and points<15000) or (p_title='grandmaster' and points<40000)
     or p_badges is null or cardinality(p_badges)>3
     or exists(select 1 from unnest(p_badges) b where b is null or length(b)>80 or not (earned ? b))
     or (select count(distinct b) from unnest(p_badges) b) <> cardinality(p_badges)
  then return jsonb_build_object('ok',false,'message','Choose unlocked titles, frames and earned badges only.'); end if;
  insert into public.ff_profile_customization(user_id,avatar,country,frame,title,featured_badges)
  values(me,p_avatar,p_country,p_frame,p_title,p_badges)
  on conflict(user_id) do update set avatar=excluded.avatar,country=excluded.country,frame=excluded.frame,title=excluded.title,featured_badges=excluded.featured_badges,updated_at=now();
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.ff_save_profile_customization_v1(text,text,text,text,text[]) from public,anon;
grant execute on function public.ff_save_profile_customization_v1(text,text,text,text,text[]) to authenticated;

create or replace function public.ff_player_profile_v2(target_user_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p jsonb := public.get_player_public_profile(target_user_id);
  c public.ff_profile_customization%rowtype;
  b_played integer := 0;
  b_wins integer := 0;
  b_losses integer := 0;
  b_ties integer := 0;
  joined date;
  duel jsonb;
  fastest numeric;
begin
  if not coalesce((p->>'found')::boolean,false) then return p; end if;
  if not coalesce((p->>'can_view_stats')::boolean,false) then return p; end if;
  select * into c from public.ff_profile_customization where user_id=target_user_id;
  select (created_at at time zone 'UTC')::date into joined from auth.users where id=target_user_id;
  select count(*)::integer,count(*) filter(where outcome='win')::integer,
      count(*) filter(where outcome='loss')::integer,count(*) filter(where outcome='tie')::integer
    into b_played,b_wins,b_losses,b_ties
    from public.bot_duel_matches where player_id=target_user_id;
  select min(time_sec) into fastest from public.leaderboard where player_id=target_user_id::text and mode='Timed Mode' and time_sec>0 and score>0;
  duel := coalesce(p->'duel_summary','{}'::jsonb);
  return p || jsonb_build_object(
    'profile_customization',jsonb_build_object('avatar',coalesce(c.avatar,'spark'),'country',coalesce(c.country,''),'frame',coalesce(c.frame,'classic'),'title',coalesce(c.title,'auto'),'featured_badges',coalesce(to_jsonb(c.featured_badges),'[]'::jsonb)),
    'joined_date',joined,'fastest_timed_sec',fastest,
    'bot_duel_summary',jsonb_build_object('played',b_played,'wins',b_wins,'losses',b_losses,'ties',b_ties),
    'human_duel_summary',jsonb_build_object('played',greatest(0,coalesce((duel->>'played')::integer,0)-b_played),'wins',greatest(0,coalesce((duel->>'wins')::integer,0)-b_wins),'losses',greatest(0,coalesce((duel->>'losses')::integer,0)-b_losses),'ties',greatest(0,coalesce((duel->>'ties')::integer,0)-b_ties))
  );
end $$;
revoke all on function public.ff_player_profile_v2(uuid) from public;
grant execute on function public.ff_player_profile_v2(uuid) to anon,authenticated;
commit;
