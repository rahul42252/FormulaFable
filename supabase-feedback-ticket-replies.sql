-- Formula Fable ticket access and replies. Additive to supabase-admin-feedback.sql.
-- Old v1 reports never receive a tracking key. New submissions atomically register a SHA-256 hash,
-- not the raw 256-bit secret. Public access requires the secret for that exact report.
begin;

create table if not exists public.ff_feedback_ticket_keys (
  report_id uuid primary key references public.ff_feedback_reports(id) on delete cascade,
  secret_hash bytea not null unique check (octet_length(secret_hash)=32),
  linked_user_id uuid references auth.users(id) on delete set null
);
create table if not exists public.ff_feedback_replies (
  id uuid primary key,
  report_id uuid not null references public.ff_feedback_ticket_keys(report_id) on delete cascade,
  message text not null check (char_length(message) between 1 and 1000),
  created_at timestamptz not null default now(),
  notified boolean not null default false
);
create index if not exists ff_feedback_replies_ticket_idx on public.ff_feedback_replies(report_id,created_at,id);
alter table public.ff_feedback_ticket_keys enable row level security;
alter table public.ff_feedback_replies enable row level security;
revoke all on public.ff_feedback_ticket_keys, public.ff_feedback_replies from public, anon, authenticated;

-- Same global submission budget and validation as v1, plus atomic capability registration.
-- Authenticated clients only attach their verified account if they explicitly choose p_link_account.
create or replace function public.ff_submit_feedback_v2(p_request_id uuid,p_category text,p_subject text,p_details text,p_secret_hash text,p_link_account boolean default false,p_website text default '')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  d date := (now() at time zone 'UTC')::date;
  m bigint := floor(extract(epoch from now()) / 60)::bigint;
  b public.ff_feedback_budget%rowtype;
  prev public.ff_feedback_reports%rowtype;
  k public.ff_feedback_ticket_keys%rowtype;
  inserted integer;
  subject_clean text := btrim(p_subject);
  details_clean text := btrim(p_details);
  digest_value bytea;
  linked_user uuid;
begin
  if p_request_id is null or p_category is null or p_category not in ('bug','challenge','feature','other')
    or p_subject is null or p_details is null or coalesce(p_website,'')<>''
    or char_length(subject_clean) not between 3 and 120 or octet_length(p_subject)>480
    or char_length(details_clean) not between 10 and 2000 or octet_length(p_details)>8000
    or p_secret_hash is null or octet_length(p_secret_hash)<>64 or p_secret_hash !~ '^[0-9a-f]{64}$'
    or p_link_account is null then
    raise exception 'Invalid feedback report' using errcode='22023';
  end if;
  digest_value := decode(p_secret_hash,'hex');
  if p_link_account then
    linked_user := auth.uid();
    if linked_user is null then raise exception 'Sign in to enable account alerts' using errcode='42501'; end if;
  end if;
  insert into public.ff_feedback_budget(day,minute_slot) values(d,m) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=1 then perform public.ff_prune_feedback_v1(); end if;
  select * into b from public.ff_feedback_budget where day=d for update;
  select * into prev from public.ff_feedback_reports where id=p_request_id;
  if found then
    select * into k from public.ff_feedback_ticket_keys where report_id=p_request_id;
    if found and prev.category=p_category and prev.subject=subject_clean and prev.details=details_clean
       and k.secret_hash=digest_value and k.linked_user_id is not distinct from linked_user then
      return jsonb_build_object('ok',true,'reference',p_request_id,'linked',linked_user is not null);
    end if;
    -- Never grant tracking to a v1 report or permit a new secret/account on a v2 report.
    raise exception 'Feedback reference cannot be reused' using errcode='22023';
  end if;
  if b.reports>=100 or (b.minute_slot=m and b.minute_reports>=10) then
    return jsonb_build_object('ok',false,'reason','busy');
  end if;
  insert into public.ff_feedback_reports(id,category,subject,details) values(p_request_id,p_category,subject_clean,details_clean)
  on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then
    select * into prev from public.ff_feedback_reports where id=p_request_id;
    select * into k from public.ff_feedback_ticket_keys where report_id=p_request_id;
    if found and prev.category=p_category and prev.subject=subject_clean and prev.details=details_clean
       and k.secret_hash=digest_value and k.linked_user_id is not distinct from linked_user then
      return jsonb_build_object('ok',true,'reference',p_request_id,'linked',linked_user is not null);
    end if;
    raise exception 'Feedback reference cannot be reused' using errcode='22023';
  end if;
  -- A key cannot be reused for another report; a uniqueness failure rolls back the entire submission.
  insert into public.ff_feedback_ticket_keys(report_id,secret_hash,linked_user_id) values(p_request_id,digest_value,linked_user);
  update public.ff_feedback_budget set reports=reports+1, minute_slot=m,
    minute_reports=case when minute_slot=m then minute_reports+1 else 1 end where day=d;
  return jsonb_build_object('ok',true,'reference',p_request_id,'linked',linked_user is not null);
end;
$$;
revoke all on function public.ff_submit_feedback_v2(uuid,text,text,text,text,boolean,text) from public,anon,authenticated;
grant execute on function public.ff_submit_feedback_v2(uuid,text,text,text,text,boolean,text) to anon,authenticated;

-- A bearer secret is accepted only in a POST request body; never returned or persisted.
-- Wrong-secret, wrong-ID, legacy-report and expired-report responses are indistinguishable.
create or replace function public.ff_feedback_ticket_v1(p_report_id uuid,p_access_secret text)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  ticket jsonb;
  replies jsonb;
begin
  if p_report_id is null or p_access_secret is null or octet_length(p_access_secret)<>64 or p_access_secret !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok',false,'reason','not_found');
  end if;
  select jsonb_build_object('reference',r.id,'category',r.category,'subject',r.subject,'details',r.details,
                            'status',r.status,'created_at',r.created_at,'updated_at',r.updated_at,
                            'expires_at',r.created_at+interval '180 days')
  into ticket from public.ff_feedback_reports r join public.ff_feedback_ticket_keys k on k.report_id=r.id
  where r.id=p_report_id and k.secret_hash=sha256(convert_to(p_access_secret,'UTF8')) and r.created_at >= now()-interval '180 days';
  if not found then return jsonb_build_object('ok',false,'reason','not_found'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('message',message,'created_at',created_at) order by created_at,id),'[]'::jsonb)
  into replies from public.ff_feedback_replies where report_id=p_report_id;
  return jsonb_build_object('ok',true,'ticket',ticket,'replies',replies);
end;
$$;
revoke all on function public.ff_feedback_ticket_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.ff_feedback_ticket_v1(uuid,text) to anon,authenticated;

-- Admin inbox v2 includes only booleans and reply counts, never the hash or linked user's identity.
-- Existing v1 list and status endpoints remain usable by cached clients.
create or replace function public.ff_admin_feedback_list_v2(p_status text default 'all',p_category text default 'all',p_offset integer default 0,p_limit integer default 25)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare result jsonb; reports jsonb;
begin
  if not coalesce(public.is_formula_admin(),false) then raise exception 'Admin permission required' using errcode='42501'; end if;
  result:=public.ff_admin_feedback_list_v1(p_status,p_category,p_offset,p_limit);
  select coalesce(jsonb_agg(item || jsonb_build_object(
    'tracking_enabled',k.report_id is not null,
    'alerts_enabled',k.linked_user_id is not null,
    'reply_count',(select count(*) from public.ff_feedback_replies q where q.report_id=k.report_id)
  ) order by ordinality),'[]'::jsonb)
  into reports from jsonb_array_elements(result->'reports') with ordinality as t(item,ordinality)
  left join public.ff_feedback_ticket_keys k on k.report_id=(item->>'id')::uuid;
  return jsonb_set(result,'{reports}',reports);
end;
$$;
revoke all on function public.ff_admin_feedback_list_v2(text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.ff_admin_feedback_list_v2(text,text,integer,integer) to authenticated;

create or replace function public.ff_admin_feedback_thread_v1(p_report_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,public,pg_temp as $$
declare linked boolean; replies jsonb;
begin
  if not coalesce(public.is_formula_admin(),false) then raise exception 'Admin permission required' using errcode='42501'; end if;
  select k.linked_user_id is not null into linked from public.ff_feedback_ticket_keys k join public.ff_feedback_reports r on r.id=k.report_id
    where k.report_id=p_report_id and r.created_at >= now()-interval '180 days';
  if not found then raise exception 'Ticket tracking is unavailable' using errcode='22023'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'message',message,'created_at',created_at,'notified',notified) order by created_at,id),'[]'::jsonb)
    into replies from public.ff_feedback_replies where report_id=p_report_id;
  return jsonb_build_object('ok',true,'alerts_enabled',linked,'replies',replies);
end;
$$;
revoke all on function public.ff_admin_feedback_thread_v1(uuid) from public,anon,authenticated;
grant execute on function public.ff_admin_feedback_thread_v1(uuid) to authenticated;

-- Explicit administrator send, with an idempotent reply reference and up to 10 replies per ticket.
-- A linked account receives only a generic notification. A notification failure never loses the reply.
create or replace function public.ff_admin_feedback_reply_v1(p_report_id uuid,p_reply_id uuid,p_message text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  r public.ff_feedback_reports%rowtype;
  k public.ff_feedback_ticket_keys%rowtype;
  q public.ff_feedback_replies%rowtype;
  clean text:=btrim(p_message);
  notification_id uuid;
begin
  if not coalesce(public.is_formula_admin(),false) then raise exception 'Admin permission required' using errcode='42501'; end if;
  if p_report_id is null or p_reply_id is null or p_message is null or char_length(clean) not between 1 and 1000 or octet_length(p_message)>4000 then
    raise exception 'Invalid reply' using errcode='22023';
  end if;
  -- Serialize sends and cap enforcement per report, and prevent concurrent expiry/pruning races.
  select * into r from public.ff_feedback_reports where id=p_report_id and created_at >= now()-interval '180 days' for update;
  if not found then raise exception 'Ticket tracking is unavailable' using errcode='22023'; end if;
  select * into k from public.ff_feedback_ticket_keys where report_id=p_report_id;
  if not found then raise exception 'Ticket tracking is unavailable' using errcode='22023'; end if;
  select * into q from public.ff_feedback_replies where id=p_reply_id;
  if found then
    if q.report_id<>p_report_id or q.message<>clean then raise exception 'Reply reference cannot be reused' using errcode='22023'; end if;
    return jsonb_build_object('ok',true,'reply',jsonb_build_object('id',q.id,'message',q.message,'created_at',q.created_at,'notified',q.notified));
  end if;
  if (select count(*) from public.ff_feedback_replies where report_id=p_report_id)>=10 then
    raise exception 'Ticket has reached the 10-reply limit' using errcode='22023';
  end if;
  insert into public.ff_feedback_replies(id,report_id,message) values(p_reply_id,p_report_id,clean) returning * into q;
  update public.ff_feedback_reports set updated_at=now() where id=p_report_id;
  if k.linked_user_id is not null then
    begin
      -- Do not include subject, player text, admin reply text, access secret or private tracking URL.
      -- A generic targeted alert uses existing notification RLS and expiry, not an additional permission.
      insert into public.notifications(type,title,body,priority,audience,target_user_id,publish_at,expires_at,is_active,metadata)
      values('system','Feedback reply available', 'Formula Fable replied to your feedback (reference '||p_report_id::text||'). Open your saved private tracking link to read the reply.',
        'normal','user',k.linked_user_id,now(),least(now()+interval '90 days',r.created_at+interval '180 days'),true,
        jsonb_build_object('dedupe_key','feedback_reply_'||p_reply_id::text))
      on conflict do nothing returning id into notification_id;
      if notification_id is not null then
        update public.ff_feedback_replies set notified=true where id=p_reply_id returning * into q;
      end if;
    exception when others then
      -- Preserve the reply even if the existing optional notification backend is unavailable.
      null;
    end;
  end if;
  return jsonb_build_object('ok',true,'reply',jsonb_build_object('id',q.id,'message',q.message,'created_at',q.created_at,'notified',q.notified));
end;
$$;
revoke all on function public.ff_admin_feedback_reply_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ff_admin_feedback_reply_v1(uuid,uuid,text) to authenticated;

commit;
