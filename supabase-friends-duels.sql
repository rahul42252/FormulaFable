-- Formula Fable: Friends & Duel Invites SQL Setup
-- Paste this entire file into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- https://supabase.com/dashboard/project/tcxnzzggcytocposhvje/sql/new

-- 1. Public Usernames Directory (no emails or private auth fields stored here)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null check (char_length(trim(username)) >= 1 and char_length(username) <= 28),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

create index if not exists profiles_username_lower_prefix_idx
  on public.profiles (lower(username) text_pattern_ops);

alter table public.profiles enable row level security;

drop policy if exists "Authenticated users can read public usernames" on public.profiles;
create policy "Authenticated users can read public usernames"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() is not null);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Automatically create a public profile row whenever a user registers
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

  insert into public.profiles (id, username)
  values (new.id, candidate)
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

-- Backfill existing auth accounts safely without exposing emails
with existing_users as (
  select
    u.id,
    left(
      coalesce(
        nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
        'Player_' || substr(u.id::text, 1, 6)
      ),
      28
    ) as base_name,
    row_number() over (
      partition by lower(
        left(
          coalesce(
            nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
            'Player_' || substr(u.id::text, 1, 6)
          ),
          28
        )
      )
      order by u.created_at, u.id
    ) as rn
  from auth.users u
)
insert into public.profiles (id, username)
select
  id,
  case
    when rn = 1 then base_name
    else left(base_name, 22) || '_' || substr(id::text, 1, 5)
  end
from existing_users
on conflict (id) do nothing;


-- 2. Friendships Table
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id)
);

-- Prevent duplicate friendships in either direction (A->B or B->A)
create unique index if not exists friendships_pair_unique_idx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists friendships_requester_idx
  on public.friendships (requester_id, status);

create index if not exists friendships_addressee_idx
  on public.friendships (addressee_id, status);

alter table public.friendships enable row level security;

drop policy if exists "Users can view own friendships" on public.friendships;
create policy "Users can view own friendships"
  on public.friendships
  for select
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "Users can send friend requests as requester" on public.friendships;
create policy "Users can send friend requests as requester"
  on public.friendships
  for insert
  to authenticated
  with check (
    auth.uid() = requester_id
    and status = 'pending'
    and requester_id <> addressee_id
  );

drop policy if exists "Only addressee can accept pending request" on public.friendships;
create policy "Only addressee can accept pending request"
  on public.friendships
  for update
  to authenticated
  using (auth.uid() = addressee_id and status = 'pending')
  with check (auth.uid() = addressee_id and status = 'accepted');

drop policy if exists "Either participant can decline or unfriend" on public.friendships;
create policy "Either participant can decline or unfriend"
  on public.friendships
  for delete
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

alter table public.friendships replica identity full;


-- 3. Duel Invites Table (bridges friends straight into existing Realtime room duels)
create table if not exists public.duel_invites (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  room_code text not null check (char_length(trim(room_code)) between 2 and 12),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'expired')),
  expires_at timestamptz not null default (now() + interval '2 minutes'),
  created_at timestamptz not null default now(),
  constraint duel_invites_no_self check (sender_id <> receiver_id)
);

create index if not exists duel_invites_receiver_idx
  on public.duel_invites (receiver_id, status, expires_at desc);

create index if not exists duel_invites_sender_idx
  on public.duel_invites (sender_id, status, expires_at desc);

alter table public.duel_invites enable row level security;

drop policy if exists "Participants can view own duel invites" on public.duel_invites;
create policy "Participants can view own duel invites"
  on public.duel_invites
  for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists "Friends can send duel invites" on public.duel_invites;
create policy "Friends can send duel invites"
  on public.duel_invites
  for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and status = 'pending'
    and sender_id <> receiver_id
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
  using (auth.uid() = receiver_id and status = 'pending')
  with check (
    auth.uid() = receiver_id
    and (
      (status = 'accepted' and expires_at > now())
      or status in ('declined', 'expired')
    )
  );

drop policy if exists "Sender can expire pending duel invite" on public.duel_invites;
create policy "Sender can expire pending duel invite"
  on public.duel_invites
  for update
  to authenticated
  using (auth.uid() = sender_id and status = 'pending')
  with check (auth.uid() = sender_id and status = 'expired');

drop policy if exists "Participants can delete own duel invites" on public.duel_invites;
create policy "Participants can delete own duel invites"
  on public.duel_invites
  for delete
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

alter table public.duel_invites replica identity full;


-- 4. Enable Supabase Realtime on friendships and duel_invites
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'friendships'
  ) then
    alter publication supabase_realtime add table public.friendships;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'duel_invites'
  ) then
    alter publication supabase_realtime add table public.duel_invites;
  end if;
end $$;

-- 5. Safe RPC helper to cancel pending friend request, decline, or unfriend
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

revoke all on function public.delete_friendship(uuid, uuid) from public;
grant execute on function public.delete_friendship(uuid, uuid) to authenticated;
