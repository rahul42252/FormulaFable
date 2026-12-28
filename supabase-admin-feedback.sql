-- Formula Fable anonymous, voluntary feedback inbox (additive; run after backend admin SQL).
-- No names, email addresses, account IDs, analytics IDs, page URLs or IP addresses collected in this table.
-- Public clients may only submit one bounded report per request; raw tables and admin RPCs are private.
begin;

create table if not exists public.ff_feedback_reports (
  id uuid primary key,
  category text not null check (category in ('bug','challenge','feature','other')),
  subject text not null check (char_length(subject) between 3 and 120),
  details text not null check (char_length(details) between 10 and 2000),
  status text not null default 'open' check (status in ('open','in_progress','resolved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ff_feedback_recent_idx on public.ff_feedback_reports(created_at desc,id desc);
create index if not exists ff_feedback_status_idx on public.ff_feedback_reports(status,created_at desc,id desc);
create index if not exists ff_feedback_category_idx on public.ff_feedback_reports(category,created_at desc,id desc);
create table if not exists public.ff_feedback_budget (
  day date primary key,
  reports integer not null default 0 check (reports between 0 and 100),
  minute_slot bigint not null default 0,
  minute_reports integer not null default 0 check (minute_reports between 0 and 10)
);
alter table public.ff_feedback_reports enable row level security;
alter table public.ff_feedback_budget enable row level security;
revoke all on public.ff_feedback_reports, public.ff_feedback_budget from public, anon, authenticated;

create or replace function public.ff_prune_feedback_v1()
returns void language sql security definer set search_path=pg_catalog,public,pg_temp as $$
  delete from public.ff_feedback_reports where created_at < now() - interval '180 days';
  delete from public.ff_feedback_budget where day < (now() at time zone 'UTC')::date - 180;
$$;
revoke all on function public.ff_prune_feedback_v1() from public, anon, authenticated;

create or replace function public.ff_submit_feedback_v1(p_request_id uuid,p_category text,p_subject text,p_details text,p_website text default '')
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  d date := (now() at time zone 'UTC')::date;
  m bigint := floor(extract(epoch from now()) / 60)::bigint;
  b public.ff_feedback_budget%rowtype;
  prev public.ff_feedback_reports%rowtype;
  inserted integer;
  subject_clean text := btrim(p_subject);
  details_clean text := btrim(p_details);
begin
  if p_request_id is null or p_category is null or p_category not in ('bug','challenge','feature','other')
    or p_subject is null or p_details is null or coalesce(p_website,'')<>''
    or char_length(subject_clean) not between 3 and 120 or octet_length(p_subject)>480
    or char_length(details_clean) not between 10 and 2000 or octet_length(p_details)>8000 then
    raise exception 'Invalid feedback report' using errcode='22023';
  end if;
  -- Serialize accepted submissions and retries; a daily and per-minute ceiling bounds storage.
  insert into public.ff_feedback_budget(day,minute_slot) values(d,m) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=1 then perform public.ff_prune_feedback_v1(); end if;
  select * into b from public.ff_feedback_budget where day=d for update;
  select * into prev from public.ff_feedback_reports where id=p_request_id;
  if found then
    if prev.category=p_category and prev.subject=subject_clean and prev.details=details_clean then
      return jsonb_build_object('ok',true,'reference',p_request_id);
    end if;
    raise exception 'Feedback reference cannot be reused for different text' using errcode='22023';
  end if;
  if b.reports>=100 or (b.minute_slot=m and b.minute_reports>=10) then
    return jsonb_build_object('ok',false,'reason','busy');
  end if;
  insert into public.ff_feedback_reports(id,category,subject,details) values(p_request_id,p_category,subject_clean,details_clean)
  on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then
    -- Extremely rare cross-day retries; never reveal rows with a mismatched payload.
    select * into prev from public.ff_feedback_reports where id=p_request_id;
    if found and prev.category=p_category and prev.subject=subject_clean and prev.details=details_clean then
      return jsonb_build_object('ok',true,'reference',p_request_id);
    end if;
    raise exception 'Feedback reference cannot be reused for different text' using errcode='22023';
  end if;
  update public.ff_feedback_budget set reports=reports+1, minute_slot=m,
    minute_reports=case when minute_slot=m then minute_reports+1 else 1 end where day=d;
  return jsonb_build_object('ok',true,'reference',p_request_id);
end;
$$;
revoke all on function public.ff_submit_feedback_v1(uuid,text,text,text,text) from public, anon, authenticated;
grant execute on function public.ff_submit_feedback_v1(uuid,text,text,text,text) to anon, authenticated;

create or replace function public.ff_admin_feedback_list_v1(p_status text default 'all',p_category text default 'all',p_offset integer default 0,p_limit integer default 25)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  counts jsonb;
  total integer;
  items jsonb;
  cutoff timestamptz := now() - interval '180 days';
begin
  if not coalesce(public.is_formula_admin(),false) then
    raise exception 'Admin permission required' using errcode='42501';
  end if;
  if p_status is null or p_status not in ('all','open','in_progress','resolved')
    or p_category is null or p_category not in ('all','bug','challenge','feature','other')
    or p_offset is null or p_offset not between 0 and 18100 or p_limit is null or p_limit not between 1 and 50 then
    raise exception 'Invalid feedback filters' using errcode='22023';
  end if;
  perform public.ff_prune_feedback_v1();
  select jsonb_build_object('open',count(*) filter (where status='open'),
    'in_progress',count(*) filter (where status='in_progress'), 'resolved',count(*) filter (where status='resolved'))
    into counts from public.ff_feedback_reports where created_at >= cutoff;
  select count(*) into total from public.ff_feedback_reports
    where created_at >= cutoff and (p_status='all' or status=p_status) and (p_category='all' or category=p_category);
  select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id desc),'[]'::jsonb) into items from (
    select id,category,subject,details,status,created_at,updated_at from public.ff_feedback_reports
    where created_at >= cutoff and (p_status='all' or status=p_status) and (p_category='all' or category=p_category)
    order by created_at desc,id desc offset p_offset limit p_limit
  ) r;
  return jsonb_build_object('counts',counts,'total',total,'reports',items);
end;
$$;
revoke all on function public.ff_admin_feedback_list_v1(text,text,integer,integer) from public, anon, authenticated;
grant execute on function public.ff_admin_feedback_list_v1(text,text,integer,integer) to authenticated;

create or replace function public.ff_admin_feedback_status_v1(p_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  r public.ff_feedback_reports%rowtype;
begin
  if not coalesce(public.is_formula_admin(),false) then
    raise exception 'Admin permission required' using errcode='42501';
  end if;
  if p_id is null or p_status is null or p_status not in ('open','in_progress','resolved') then
    raise exception 'Invalid report status' using errcode='22023';
  end if;
  update public.ff_feedback_reports set status=p_status,
    updated_at=case when status=p_status then updated_at else now() end
    where id=p_id and created_at >= now()-interval '180 days' returning * into r;
  if not found then raise exception 'Report not found' using errcode='22023'; end if;
  return jsonb_build_object('ok',true,'status',r.status,'updated_at',r.updated_at);
end;
$$;
revoke all on function public.ff_admin_feedback_status_v1(uuid,text) from public, anon, authenticated;
grant execute on function public.ff_admin_feedback_status_v1(uuid,text) to authenticated;

commit;
