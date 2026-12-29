-- Formula Fable: count completed local bot duels in the player's own duel
-- statistics without creating synthetic users or affecting human head-to-head.
-- Apply after supabase-player-profiles.sql and supabase-chat-moderation-account.sql.
-- The transaction fails safely if the installed profile tally no longer matches
-- the audited implementation; it never reinstalls an older privacy function.
begin;

create table if not exists public.bot_duel_matches (
  player_id uuid not null references auth.users(id) on delete cascade,
  match_id text not null check (match_id ~ '^bot-[0-9]{10,16}-[a-z0-9]{1,12}$'),
  my_score integer not null check (my_score >= 0),
  bot_score integer not null check (bot_score >= 0),
  my_wins integer not null check (my_wins >= 0),
  bot_wins integer not null check (bot_wins >= 0),
  rounds_count integer not null check (rounds_count between 1 and 20),
  duel_mode text not null check (duel_mode in ('first_wins', 'bonus_race')),
  function_key text not null check (char_length(function_key) between 1 and 32),
  outcome text not null check (outcome in ('win', 'loss', 'tie')),
  played_at timestamptz not null default now(),
  primary key (player_id, match_id),
  constraint bot_duel_wins_bounded check (my_wins + bot_wins <= rounds_count),
  constraint bot_duel_scores_bounded check (my_score <= 2000 * rounds_count and bot_score <= 2000 * rounds_count)
);

create index if not exists bot_duel_matches_player_time_idx
  on public.bot_duel_matches (player_id, played_at desc);

alter table public.bot_duel_matches enable row level security;
revoke all on table public.bot_duel_matches from public, anon, authenticated;
grant select on table public.bot_duel_matches to authenticated;
drop policy if exists "Players read own bot duels" on public.bot_duel_matches;
create policy "Players read own bot duels"
  on public.bot_duel_matches for select to authenticated
  using (auth.uid() = player_id);

-- The browser is already the scoring authority for human duels. Bot scores
-- use the same trust model but a separate owner-only endpoint. Constrain the
-- result shape/ranges, and never permit arbitrary account/opponent IDs.
create or replace function public.record_bot_duel_match(
  p_match_id text,
  p_my_score integer,
  p_bot_score integer,
  p_my_wins integer,
  p_bot_wins integer,
  p_rounds_count integer,
  p_duel_mode text,
  p_function_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_me uuid := auth.uid();
  v_existing public.bot_duel_matches%rowtype;
  v_outcome text;
  v_recent integer;
begin
  if v_me is null then
    return jsonb_build_object('ok', false, 'permanent', true, 'message', 'Authentication required.');
  end if;
  if p_match_id is null or p_match_id !~ '^bot-[0-9]{10,16}-[a-z0-9]{1,12}$'
     or p_rounds_count is null or p_rounds_count not between 1 and 20
     or p_duel_mode is null or p_duel_mode not in ('first_wins','bonus_race')
     or p_function_key is null or char_length(p_function_key) not between 1 and 32
     or p_my_score is null or p_my_score not between 0 and (2000 * p_rounds_count)
     or p_bot_score is null or p_bot_score not between 0 and (2000 * p_rounds_count)
     or p_my_wins is null or p_my_wins not between 0 and p_rounds_count
     or p_bot_wins is null or p_bot_wins not between 0 and p_rounds_count
     or p_my_wins + p_bot_wins > p_rounds_count then
    return jsonb_build_object('ok', false, 'permanent', true, 'message', 'Invalid bot duel result.');
  end if;

  -- Serialize submissions for this account so concurrent calls cannot exceed
  -- the cap. The match ID is immutable and duplicates do not count twice.
  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 0));
  select * into v_existing
    from public.bot_duel_matches
    where player_id = v_me and match_id = p_match_id;
  if found then
    if v_existing.my_score = p_my_score and v_existing.bot_score = p_bot_score
       and v_existing.my_wins = p_my_wins and v_existing.bot_wins = p_bot_wins
       and v_existing.rounds_count = p_rounds_count and v_existing.duel_mode = p_duel_mode
       and v_existing.function_key = p_function_key then
      return jsonb_build_object('ok', true, 'already_recorded', true, 'outcome', v_existing.outcome);
    end if;
    return jsonb_build_object('ok', false, 'permanent', true, 'message', 'Match ID already used with a different result.');
  end if;

  select count(*) into v_recent
    from public.bot_duel_matches
    where player_id = v_me and played_at >= now() - interval '24 hours';
  if v_recent >= 100 then
    return jsonb_build_object('ok', false, 'permanent', true, 'message', 'Daily bot duel record limit reached.');
  end if;

  -- Match the visible duel podium ordering: round wins, then points.
  -- A bot loss never appears as a tie merely because it has no human user ID.
  v_outcome := case
    when p_my_wins > p_bot_wins then 'win'
    when p_my_wins < p_bot_wins then 'loss'
    when p_my_score > p_bot_score then 'win'
    when p_my_score < p_bot_score then 'loss'
    else 'tie'
  end;

  insert into public.bot_duel_matches (
    player_id, match_id, my_score, bot_score, my_wins, bot_wins,
    rounds_count, duel_mode, function_key, outcome
  ) values (
    v_me, p_match_id, p_my_score, p_bot_score, p_my_wins, p_bot_wins,
    p_rounds_count, p_duel_mode, p_function_key, v_outcome
  );
  return jsonb_build_object('ok', true, 'already_recorded', false, 'outcome', v_outcome);
end;
$$;

revoke all on function public.record_bot_duel_match(text, integer, integer, integer, integer, integer, text, text) from public, anon;
grant execute on function public.record_bot_duel_match(text, integer, integer, integer, integer, integer, text, text) to authenticated;

-- Change only the overall duel tally in the installed, privacy-aware profile
-- function. Human-vs-human H2H, visibility, moderation, and all other profile
-- fields remain exactly as installed. Reapplying this migration is safe.
do $migration$
declare
  v_function text;
  v_old text := $old$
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
$old$;
  v_new text := $new$
  select
    count(*)::integer,
    count(*) filter (where outcome = 'win')::integer,
    count(*) filter (where outcome = 'loss')::integer,
    count(*) filter (where outcome = 'tie')::integer
    into v_duel_played, v_duel_wins, v_duel_losses, v_duel_ties
  from (
    select case
      when winner_id = target_user_id then 'win'
      when winner_id is null then 'tie'
      else 'loss'
    end as outcome
    from public.duel_matches
    where player1_finished
      and player2_finished
      and (player1_id = target_user_id or player2_id = target_user_id)
    union all
    select outcome
    from public.bot_duel_matches
    where player_id = target_user_id
  ) all_duels;
$new$;
begin
  v_function := pg_get_functiondef('public.get_player_public_profile(uuid)'::regprocedure);
  if strpos(v_function, v_new) > 0 then
    return;
  end if;
  if strpos(v_function, v_old) = 0 then
    raise exception 'Unexpected get_player_public_profile duel tally; review migration before applying';
  end if;
  execute replace(v_function, v_old, v_new);
end;
$migration$;

notify pgrst, 'reload schema';
commit;
