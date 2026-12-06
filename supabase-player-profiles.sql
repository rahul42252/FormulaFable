-- Formula Fable: Public Player Profiles, Privacy Settings, Bio & 1v1 Duel Stats
-- Paste this into Supabase Dashboard -> SQL Editor -> New Query -> Run:
-- https://supabase.com/dashboard/project/tcxnzzggcytocposhvje/sql/new

-- 1. Extend public.profiles with optional public bio, favorite formula, privacy toggle, and coarse activity timestamp
alter table if exists public.profiles
  add column if not exists bio text not null default '',
  add column if not exists favorite_formula text not null default '',
  add column if not exists profile_visibility text not null default 'everyone',
  add column if not exists last_active_at timestamptz not null default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_bio_length_check'
  ) then
    alter table public.profiles
      add constraint profiles_bio_length_check check (char_length(bio) <= 80);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'profiles_favorite_formula_length_check'
  ) then
    alter table public.profiles
      add constraint profiles_favorite_formula_length_check check (char_length(favorite_formula) <= 24);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'profiles_visibility_check'
  ) then
    alter table public.profiles
      add constraint profiles_visibility_check check (profile_visibility in ('everyone', 'friends'));
  end if;
end $$;


-- 2. 1v1 Duel Matches Table (stores finished head-to-head results for Duel W/L & Head-to-Head stats)
create table if not exists public.duel_matches (
  id uuid primary key default gen_random_uuid(),
  match_key text not null unique,
  room_code text not null,
  function_key text not null default '__RANDOM__',
  rounds_count integer not null default 5,
  player1_id uuid not null references auth.users(id) on delete cascade,
  player2_id uuid not null references auth.users(id) on delete cascade,
  player1_score integer not null default 0,
  player2_score integer not null default 0,
  player1_finished boolean not null default false,
  player2_finished boolean not null default false,
  winner_id uuid references auth.users(id) on delete set null,
  played_at timestamptz not null default now(),
  constraint duel_matches_canonical_order check (player1_id < player2_id)
);

create index if not exists duel_matches_p1_idx on public.duel_matches (player1_id, played_at desc);
create index if not exists duel_matches_p2_idx on public.duel_matches (player2_id, played_at desc);

alter table public.duel_matches enable row level security;

drop policy if exists "Participants can view own duel matches" on public.duel_matches;
create policy "Participants can view own duel matches"
  on public.duel_matches
  for select
  to authenticated
  using (auth.uid() = player1_id or auth.uid() = player2_id);


-- 3. Secure RPC to record a 1v1 duel match result without double-counting
create or replace function public.record_duel_match(
  p_opponent_id uuid,
  p_room_code text,
  p_match_id text,
  p_my_score integer,
  p_opp_score integer default 0,
  p_opp_finished boolean default false,
  p_rounds_count integer default 5,
  p_function_key text default '__RANDOM__'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
  v_p1 uuid;
  v_p2 uuid;
  v_me_is_p1 boolean;
  v_room text;
  v_mid text;
  v_match_key text;
  v_my_score integer := greatest(0, coalesce(p_my_score, 0));
  v_opp_score integer := greatest(0, coalesce(p_opp_score, 0));
  v_rounds integer := greatest(1, least(20, coalesce(p_rounds_count, 5)));
  v_fn text := left(coalesce(nullif(trim(p_function_key), ''), '__RANDOM__'), 32);
  v_row public.duel_matches%rowtype;
  v_winner uuid;
begin
  if v_me is null then
    return jsonb_build_object('ok', false, 'message', 'Authentication required.');
  end if;

  if p_opponent_id is null or p_opponent_id = v_me then
    return jsonb_build_object('ok', false, 'message', 'Valid opponent required.');
  end if;

  if v_me < p_opponent_id then
    v_p1 := v_me;
    v_p2 := p_opponent_id;
    v_me_is_p1 := true;
  else
    v_p1 := p_opponent_id;
    v_p2 := v_me;
    v_me_is_p1 := false;
  end if;

  v_room := upper(left(regexp_replace(coalesce(p_room_code, 'ARENA'), '[^A-Za-z0-9_-]', '', 'g'), 16));
  if v_room = '' then v_room := 'ARENA'; end if;

  v_mid := left(regexp_replace(coalesce(p_match_id, to_char(now(), 'YYYYMMDDHH24')), '[^A-Za-z0-9_-]', '', 'g'), 36);
  if v_mid = '' then v_mid := to_char(now(), 'YYYYMMDDHH24'); end if;

  v_match_key := v_p1::text || ':' || v_p2::text || ':' || v_room || ':' || v_mid;

  insert into public.duel_matches (
    match_key,
    room_code,
    function_key,
    rounds_count,
    player1_id,
    player2_id,
    player1_score,
    player2_score,
    player1_finished,
    player2_finished,
    winner_id,
    played_at
  )
  values (
    v_match_key,
    v_room,
    v_fn,
    v_rounds,
    v_p1,
    v_p2,
    case when v_me_is_p1 then v_my_score else v_opp_score end,
    case when v_me_is_p1 then v_opp_score else v_my_score end,
    case when v_me_is_p1 then true else coalesce(p_opp_finished, false) end,
    case when v_me_is_p1 then coalesce(p_opp_finished, false) else true end,
    null,
    now()
  )
  on conflict (match_key) do update set
    player1_score = case
      when v_me_is_p1 then excluded.player1_score
      when not public.duel_matches.player1_finished then excluded.player1_score
      else public.duel_matches.player1_score
    end,
    player2_score = case
      when not v_me_is_p1 then excluded.player2_score
      when not public.duel_matches.player2_finished then excluded.player2_score
      else public.duel_matches.player2_score
    end,
    player1_finished = public.duel_matches.player1_finished or excluded.player1_finished,
    player2_finished = public.duel_matches.player2_finished or excluded.player2_finished,
    played_at = now()
  returning * into v_row;

  if v_row.player1_finished and v_row.player2_finished then
    if v_row.player1_score > v_row.player2_score then
      v_winner := v_row.player1_id;
    elsif v_row.player2_score > v_row.player1_score then
      v_winner := v_row.player2_id;
    else
      v_winner := null;
    end if;

    update public.duel_matches
      set winner_id = v_winner
      where id = v_row.id
      returning * into v_row;
  end if;

  return jsonb_build_object(
    'ok', true,
    'match_key', v_row.match_key,
    'player1_finished', v_row.player1_finished,
    'player2_finished', v_row.player2_finished,
    'winner_id', v_row.winner_id
  );
end;
$$;

revoke all on function public.record_duel_match(uuid, text, text, integer, integer, boolean, integer, text) from public;
grant execute on function public.record_duel_match(uuid, text, text, integer, integer, boolean, integer, text) to authenticated;


-- 4. Secure RPC to fetch a player's safe public profile (respects privacy & never exposes emails)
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

  select id, username, bio, favorite_formula, profile_visibility, last_active_at, updated_at
    into v_prof
  from public.profiles
  where id = target_user_id;

  if not found then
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

revoke all on function public.get_player_public_profile(uuid) from public;
grant execute on function public.get_player_public_profile(uuid) to anon, authenticated;


-- 5. Secure Paginated Directory RPC for the full-page Friends & Players screen (never exposes emails)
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

revoke all on function public.list_players_directory(text, text, boolean, integer, integer) from public;
grant execute on function public.list_players_directory(text, text, boolean, integer, integer) to authenticated;

-- 6. Enable Realtime updates for player_progress so open devices sync scores immediately
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'player_progress'
  ) then
    alter table public.player_progress replica identity full;
    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'player_progress'
    ) then
      alter publication supabase_realtime add table public.player_progress;
    end if;
  end if;
end $$;
