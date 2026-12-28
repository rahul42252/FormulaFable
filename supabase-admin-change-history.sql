-- Formula Fable: atomic, private history of the live global app_config.
-- Run after supabase-backend-admin.sql. Existing config/progress is not changed.
-- Every actual change captures exact before/after JSON in the same transaction,
-- including old admin clients that save via ordinary app_config REST upserts.
-- Retain at most 100 changes and 24 MiB of logical snapshot JSON (newest first).
-- A single change larger than this budget is rejected rather than saved without its rollback snapshot.
begin;

create table if not exists public.ff_config_history (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default clock_timestamp(),
  actor_id uuid,
  action text not null check (action in ('save','initialise','delete','restore')),
  restored_from bigint,
  before_config jsonb,
  after_config jsonb,
  changed_keys text[] not null default '{}',
  snapshot_bytes bigint not null check (snapshot_bytes between 0 and 25165824)
);
alter table public.ff_config_history enable row level security;
-- No table policies or publication. Access only through admin-guarded RPCs.
revoke all on public.ff_config_history from public, anon, authenticated;
revoke all on sequence public.ff_config_history_id_seq from public, anon, authenticated;

-- Server-owned revision avoids trusting the clock in a stale browser, and the
-- existing Realtime app_config publication still delivers the live updated row.
create or replace function public.ff_config_revision_v1()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.id = 'global' then
    if jsonb_typeof(new.config) is distinct from 'object' then
      raise exception 'Configuration must be a JSON object.' using errcode = '22023';
    end if;
    if tg_op = 'UPDATE' then
      new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
    else
      new.updated_at := clock_timestamp();
    end if;
    if auth.uid() is not null then new.updated_by := auth.uid(); end if;
  end if;
  return new;
end;
$$;
revoke all on function public.ff_config_revision_v1() from public, anon, authenticated;

drop trigger if exists ff_config_revision on public.app_config;
create trigger ff_config_revision before insert or update on public.app_config
for each row execute function public.ff_config_revision_v1();

create or replace function public.ff_capture_config_history_v1()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  prior jsonb;
  next_config jsonb;
  op text;
  actor uuid;
  restore_id bigint;
  restore_tag text;
  size_bytes bigint;
  keys text[];
begin
  if tg_op <> 'INSERT' then
    if old.id = 'global' then prior := old.config; end if;
  end if;
  if tg_op <> 'DELETE' then
    if new.id = 'global' then next_config := new.config; end if;
  end if;
  if prior is not distinct from next_config then return null; end if;

  actor := auth.uid();
  if actor is null and tg_op <> 'DELETE' then actor := new.updated_by; end if;
  op := case when prior is null then 'initialise' when next_config is null then 'delete' else 'save' end;
  restore_tag := current_setting('formula_fable.config_restore_from',true);
  if restore_tag is not null and restore_tag ~ '^[0-9]{1,18}$' then
    restore_id := restore_tag::bigint;
    op := 'restore';
  end if;
  size_bytes := coalesce(octet_length(prior::text),0)::bigint + coalesce(octet_length(next_config::text),0)::bigint;
  if size_bytes > 25165824 then
    raise exception 'Configuration change exceeds the 24 MiB rollback storage budget; reduce the size before saving.' using errcode='22023';
  end if;
  select coalesce(array_agg(k order by k),array[]::text[]) into keys
  from (
    select jsonb_object_keys(case when jsonb_typeof(prior)='object' then prior else '{}'::jsonb end) k
    union
    select jsonb_object_keys(case when jsonb_typeof(next_config)='object' then next_config else '{}'::jsonb end) k
  ) changed
  where (prior -> k) is distinct from (next_config -> k);
  insert into public.ff_config_history(actor_id,action,restored_from,before_config,after_config,changed_keys,snapshot_bytes)
    values(actor,op,restore_id,prior,next_config,keys,size_bytes);
  -- Serialize ordinary saves via the global app_config row's own write lock.
  -- Chronological retention also accounts for unusually large override payloads.
  delete from public.ff_config_history h using (
    select id, row_number() over(order by id desc) as seq,
      sum(snapshot_bytes) over(order by id desc rows unbounded preceding) as bytes
    from public.ff_config_history
  ) ranked where ranked.id=h.id and (ranked.seq>100 or ranked.bytes>25165824);
  return null;
end;
$$;
revoke all on function public.ff_capture_config_history_v1() from public, anon, authenticated;

drop trigger if exists ff_capture_config_history on public.app_config;
create trigger ff_capture_config_history after insert or update or delete on public.app_config
for each row execute function public.ff_capture_config_history_v1();

-- Service role is only for the already-authenticated Express environment admin.
-- Ordinary authenticated sessions must pass the existing Formula Fable admin guard.
create or replace function public.ff_config_history_admin_v1()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.role()='service_role',false) or public.is_formula_admin();
$$;
revoke all on function public.ff_config_history_admin_v1() from public, anon, authenticated;

create or replace function public.ff_admin_config_history_v1()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.ff_config_history_admin_v1() then raise exception 'Admin access required.' using errcode='42501'; end if;
  select jsonb_build_object(
    'currentUpdatedAt',(select c.updated_at from public.app_config c where c.id='global'),
    'entries',coalesce((select jsonb_agg(to_jsonb(h) order by h.id desc) from (
      select id,changed_at,actor_id,action,restored_from,changed_keys,
        coalesce(jsonb_typeof(before_config)='object',false) as restorable
      from public.ff_config_history order by id desc limit 100
    ) h),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;

create or replace function public.ff_admin_config_history_preview_v1(p_history_id bigint)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.ff_config_history_admin_v1() then raise exception 'Admin access required.' using errcode='42501'; end if;
  select jsonb_build_object('id',h.id,'before',h.before_config,'after',h.after_config,
      'currentUpdatedAt',c.updated_at,
      'restorable',coalesce(jsonb_typeof(h.before_config)='object' and c.id='global' and c.config is distinct from h.before_config,false))
    into result from public.ff_config_history h left join public.app_config c on c.id='global'
    where h.id=p_history_id;
  if result is null then raise exception 'Snapshot no longer retained. Refresh history.' using errcode='22023'; end if;
  return result;
end;
$$;

create or replace function public.ff_admin_config_history_restore_v1(p_history_id bigint,p_expected_updated_at timestamptz,p_actor_id uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  snapshot jsonb;
  current_row public.app_config%rowtype;
  updated_row public.app_config%rowtype;
  actor uuid;
begin
  if not public.ff_config_history_admin_v1() then raise exception 'Admin access required.' using errcode='42501'; end if;
  select * into current_row from public.app_config where id='global' for update;
  if not found then raise exception 'Live configuration is missing; cannot restore safely.' using errcode='22023'; end if;
  if p_expected_updated_at is null or current_row.updated_at is distinct from p_expected_updated_at then
    raise exception 'The live configuration changed after preview. Refresh and review the snapshot again.' using errcode='40001';
  end if;
  select before_config into snapshot from public.ff_config_history where id=p_history_id;
  if not found or jsonb_typeof(snapshot) is distinct from 'object' then
    raise exception 'Snapshot is not restorable or is no longer retained.' using errcode='22023';
  end if;
  if snapshot = current_row.config then raise exception 'This snapshot is already the live configuration.' using errcode='22023'; end if;
  actor := auth.uid();
  if auth.role()='service_role' then actor := p_actor_id; end if;
  -- This local tag is read only by the atomic history trigger; rollback also
  -- writes an ordinary history entry with the pre-restore live snapshot.
  perform set_config('formula_fable.config_restore_from',p_history_id::text,true);
  update public.app_config set config=snapshot,updated_by=actor where id='global' returning * into updated_row;
  perform set_config('formula_fable.config_restore_from','',true);
  return jsonb_build_object('ok',true,'config',updated_row.config,'updated_at',updated_row.updated_at);
end;
$$;

revoke all on function public.ff_admin_config_history_v1() from public, anon, authenticated;
revoke all on function public.ff_admin_config_history_preview_v1(bigint) from public, anon, authenticated;
revoke all on function public.ff_admin_config_history_restore_v1(bigint,timestamptz,uuid) from public, anon, authenticated;
grant execute on function public.ff_admin_config_history_v1() to authenticated, service_role;
grant execute on function public.ff_admin_config_history_preview_v1(bigint) to authenticated, service_role;
grant execute on function public.ff_admin_config_history_restore_v1(bigint,timestamptz,uuid) to authenticated, service_role;
commit;
