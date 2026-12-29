-- Admin account assistance actions and private email history.
-- Apply AFTER supabase-admin-login-assistance.sql. No account email, password,
-- or authentication settings are changed by this migration or its admin RPCs.
-- The auth.users AFTER UPDATE trigger records only future primary-email changes.
begin;

create table if not exists public.ff_login_support_audit (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  admin_id uuid references auth.users(id) on delete set null,
  actor_label text not null check (char_length(actor_label) between 1 and 100),
  action text not null check (action in ('password_reset','email_change','email_verification')),
  reason text not null check (char_length(btrim(reason)) between 4 and 300),
  result text not null check (result in ('prepared','accepted','rejected','unknown','pending','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz
);
create index if not exists ff_login_support_audit_user_time on public.ff_login_support_audit(user_id, created_at desc);
create index if not exists ff_login_support_audit_admin_time on public.ff_login_support_audit(admin_id, created_at desc);
create index if not exists ff_login_support_audit_created on public.ff_login_support_audit(created_at);

create table if not exists public.ff_login_email_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Full historical email values are sensitive, retained here only for the
  -- explicitly requested private, exact-account administrator support view.
  event_type text not null default 'email_changed' check (event_type in ('email_changed','email_verified')),
  previous_email text,
  new_email text,
  email_confirmed_at timestamptz,
  changed_at timestamptz not null default now(),
  assistance_id uuid references public.ff_login_support_audit(id) on delete set null
);
create index if not exists ff_login_email_history_user_time on public.ff_login_email_history(user_id, changed_at desc);
create index if not exists ff_login_email_history_changed on public.ff_login_email_history(changed_at);
alter table public.ff_login_support_audit enable row level security;
alter table public.ff_login_email_history enable row level security;
-- No raw table privileges or RLS read/write policies for either client role.
revoke all on public.ff_login_support_audit, public.ff_login_email_history from public, anon, authenticated;

create or replace function public.ff_prune_login_support_v1()
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  delete from public.ff_login_email_history where changed_at < now() - interval '180 days';
  delete from public.ff_login_support_audit where created_at < now() - interval '180 days';
end;
$$;
revoke all on function public.ff_prune_login_support_v1() from public, anon, authenticated;

-- Both admin workflows begin with an explicit, audited action against an
-- exact current email of an active, confirmed account. The recipient cannot
-- be supplied as a different/new address. This does not send mail itself.
create or replace function public.ff_admin_begin_login_support_v1(
  p_email text, p_action text, p_reason text, p_confirm boolean
)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_admin uuid := auth.uid();
  v_email text := btrim(coalesce(p_email,''));
  v_reason text := btrim(coalesce(p_reason,''));
  v_ids uuid[];
  v_user uuid;
  v_id uuid;
  v_pending_at timestamptz;
  v_pending_until timestamptz;
  v_actor text;
begin
  if not coalesce(public.is_formula_admin(),false) or v_admin is null then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if p_confirm is distinct from true or p_action is null or p_action not in ('password_reset','email_change','email_verification')
     or char_length(v_email) not between 3 and 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$'
     or v_email ~ '[[:cntrl:]]'
     or char_length(v_reason) not between 4 and 300
     or v_reason ~ '[[:cntrl:]]' then
    raise exception 'Exact current email, explicit confirmation and a short support reason are required' using errcode='22023';
  end if;
  select array_agg(c.id) into v_ids from (
    select u.id from auth.users u where lower(u.email)=lower(v_email) limit 2
  ) c;
  if coalesce(cardinality(v_ids),0)<>1 then
    return jsonb_build_object('ok',false,'status','ineligible');
  end if;
  v_user:=v_ids[1];

  -- Serialize independent admin and account throttles; no other admin data
  -- becomes available to a player or an administrator's email provider.
  perform pg_advisory_xact_lock(hashtextextended('ff-login-support-admin:'||v_admin::text,0));
  perform pg_advisory_xact_lock(hashtextextended('ff-login-support-account:'||v_user::text,0));
  -- Re-check current email and account eligibility AFTER obtaining the locks.
  if not exists (
    select 1 from auth.users u join public.profiles p on p.id=u.id
    where u.id=v_user and lower(u.email)=lower(v_email)
      and ((p_action='email_verification' and u.email_confirmed_at is null)
        or (p_action in ('password_reset','email_change') and u.email_confirmed_at is not null))
      and coalesce(u.banned_until<=now(),true) and p.account_status='active'
  ) then
    return jsonb_build_object('ok',false,'status','ineligible');
  end if;
  -- Only one ongoing email-change assistance request per account.
  if p_action='email_change' then
    select created_at,expires_at into v_pending_at,v_pending_until
      from public.ff_login_support_audit
      where user_id=v_user and action='email_change' and result='pending' and expires_at>now()
      order by created_at desc limit 1;
    if found then
      return jsonb_build_object('ok',false,'status','already_pending','requested_at',v_pending_at,'expires_at',v_pending_until);
    end if;
  end if;
  -- Count reserved attempts too, even if the caller disconnects or mail fails.
  -- 5-minute reset cooldown, 3 attempts of each action per account/day,
  -- 20 total assistance actions per administrator/day.
  if (select count(*) from public.ff_login_support_audit where admin_id=v_admin and created_at>now()-interval '24 hours')>=20
    or (select count(*) from public.ff_login_support_audit where user_id=v_user and action=p_action and created_at>now()-interval '24 hours')>=3
    or (p_action in ('password_reset','email_verification') and exists (
      select 1 from public.ff_login_support_audit where user_id=v_user and action in ('password_reset','email_verification') and created_at>now()-interval '5 minutes'
    )) then
    return jsonb_build_object('ok',false,'status','rate_limited');
  end if;

  select coalesce(nullif(p.username,''),v_admin::text) into v_actor
    from public.profiles p where p.id=v_admin;
  v_actor:=left(coalesce(v_actor,v_admin::text),100);
  perform public.ff_prune_login_support_v1();
  if p_action in ('password_reset','email_verification') then
    insert into public.ff_login_support_audit(user_id,admin_id,actor_label,action,reason,result)
      values(v_user,v_admin,v_actor,p_action,v_reason,'prepared') returning id into v_id;
    -- Opaque audit ID, not account ID or any authentication token.
    return jsonb_build_object('ok',true,'status','prepared','request_id',v_id,'requested_at',now());
  end if;
  insert into public.ff_login_support_audit(user_id,admin_id,actor_label,action,reason,result,expires_at)
    values(v_user,v_admin,v_actor,p_action,v_reason,'pending',now()+interval '24 hours') returning id into v_id;
  return jsonb_build_object('ok',true,'status','pending','requested_at',now(),'expires_at',now()+interval '24 hours');
end;
$$;
revoke all on function public.ff_admin_begin_login_support_v1(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.ff_admin_begin_login_support_v1(text,text,text,boolean) to authenticated;

-- Audit the ordinary Auth recovery endpoint's outcome. Accepted means only
-- that the endpoint accepted the request, not that an email was delivered.
create or replace function public.ff_admin_finish_login_mail_v1(p_request uuid,p_result text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_row public.ff_login_support_audit%rowtype;
begin
  if not coalesce(public.is_formula_admin(),false) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if p_result is null or p_result not in ('accepted','rejected','unknown') then
    raise exception 'Unsupported mail request outcome' using errcode='22023';
  end if;
  select * into v_row from public.ff_login_support_audit
    where id=p_request and admin_id=auth.uid() and action in ('password_reset','email_verification') and created_at>now()-interval '15 minutes'
    for update;
  if not found then return jsonb_build_object('ok',false,'status','not_found'); end if;
  -- Finalized audit rows are immutable via this endpoint.
  if v_row.result='prepared' then
    update public.ff_login_support_audit set result=p_result,updated_at=now() where id=p_request;
    return jsonb_build_object('ok',true,'status',p_result);
  elsif v_row.result=p_result then
    return jsonb_build_object('ok',true,'status',v_row.result);
  end if;
  return jsonb_build_object('ok',false,'status','already_finalized');
end;
$$;
revoke all on function public.ff_admin_finish_login_mail_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.ff_admin_finish_login_mail_v1(uuid,text) to authenticated;

-- Owner-only notification for Settings. No destination, support note, admin
-- identity or historical email is ever returned to a player.
create or replace function public.ff_my_email_assistance_v1()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_created timestamptz; v_expires timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select created_at,expires_at into v_created,v_expires
    from public.ff_login_support_audit
    where user_id=auth.uid() and action='email_change' and result='pending' and expires_at>now()
    order by created_at desc limit 1;
  return jsonb_build_object('ok',true,'pending',coalesce(v_expires>now(),false),'requested_at',v_created,'expires_at',v_expires);
end;
$$;
revoke all on function public.ff_my_email_assistance_v1() from public,anon,authenticated;
grant execute on function public.ff_my_email_assistance_v1() to authenticated;

-- Record the actual primary email field change (normally after Supabase's
-- ownership verification). Never write to auth.users. Support history must
-- not block a legitimate authentication-owned change if the logging fails.
create or replace function public.ff_log_auth_email_change_v1()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_assist uuid;
begin
  if old.email is not distinct from new.email
    and old.email_confirmed_at is not distinct from new.email_confirmed_at then return new; end if;
  begin
    if old.email is distinct from new.email then
      select id into v_assist from public.ff_login_support_audit
        where user_id=new.id and action='email_change' and result='pending' and expires_at>now()
        order by created_at desc limit 1 for update;
      insert into public.ff_login_email_history(user_id,event_type,previous_email,new_email,email_confirmed_at,assistance_id)
        values(new.id,'email_changed',old.email,new.email,new.email_confirmed_at,v_assist);
      if v_assist is not null then
        update public.ff_login_support_audit set result='completed',updated_at=now() where id=v_assist;
      end if;
    end if;
    -- Record only a real authentication-owned confirmation timestamp change.
    -- The most recent verification request may be shown as support context,
    -- not proof that the particular resend caused the confirmation.
    if new.email_confirmed_at is not null and old.email_confirmed_at is distinct from new.email_confirmed_at then
      if v_assist is null then
        select id into v_assist from public.ff_login_support_audit
          where user_id=new.id and action='email_verification' and created_at>now()-interval '24 hours'
          order by created_at desc limit 1;
      end if;
      insert into public.ff_login_email_history(user_id,event_type,previous_email,new_email,email_confirmed_at,assistance_id)
        values(new.id,'email_verified',null,new.email,new.email_confirmed_at,v_assist);
    end if;
    perform public.ff_prune_login_support_v1();
  exception when others then
    -- Never emit email, token, SQL statement, or exception detail in logs.
    raise warning 'Formula Fable account support email-history recording unavailable';
  end;
  return new;
end;
$$;
revoke all on function public.ff_log_auth_email_change_v1() from public,anon,authenticated;
drop trigger if exists ff_auth_email_change_history on auth.users;
create trigger ff_auth_email_change_history
after update of email,email_confirmed_at on auth.users
for each row when (old.email is distinct from new.email or old.email_confirmed_at is distinct from new.email_confirmed_at)
execute function public.ff_log_auth_email_change_v1();

-- v2 deliberately preserves v1's exact-current-email/full-username lookup.
-- Full previous/new emails are visible ONLY inside this admin-gated result.
create or replace function public.ff_admin_login_assistance_v2(p_mode text,p_query text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_base jsonb; v_id uuid; v_history jsonb; v_audit jsonb; v_pending jsonb;
begin
  if not coalesce(public.is_formula_admin(),false) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  -- Read the v1 result and the exact matching account ID in a single
  -- statement/snapshot so an intervening email change cannot mix accounts.
  select public.ff_admin_login_assistance_v1(p_mode,p_query),
    case when p_mode='email' then
      (select u.id from auth.users u where lower(u.email)=lower(btrim(p_query)) limit 1)
    when p_mode='username' then
      (select p.id from public.profiles p join auth.users u on u.id=p.id where lower(p.username)=lower(btrim(p_query)) limit 1)
    else null end
  into v_base,v_id;
  if v_base->>'status'<>'found' then return v_base; end if;
  if v_id is null then return jsonb_build_object('ok',true,'status','not_found'); end if;
  perform public.ff_prune_login_support_v1();
  select coalesce(jsonb_agg(to_jsonb(h) order by h.changed_at desc),'[]'::jsonb) into v_history from (
    select h.event_type,h.previous_email,h.new_email,h.changed_at,h.email_confirmed_at,
      a.actor_label as assisted_by,a.reason as assistance_reason
      from public.ff_login_email_history h
      left join public.ff_login_support_audit a on a.id=h.assistance_id
      where h.user_id=v_id and h.changed_at>=now()-interval '180 days'
      order by h.changed_at desc,h.id desc limit 50
  ) h;
  select coalesce(jsonb_agg(to_jsonb(a) order by a.created_at desc),'[]'::jsonb) into v_audit from (
    select actor_label,action,reason,
      case when result='pending' and expires_at<=now() then 'expired' else result end as result,
      created_at,updated_at,expires_at
      from public.ff_login_support_audit where user_id=v_id and created_at>=now()-interval '180 days'
      order by created_at desc,id desc limit 50
  ) a;
  select jsonb_build_object('pending',true,'requested_at',created_at,'expires_at',expires_at)
    into v_pending from public.ff_login_support_audit
    where user_id=v_id and action='email_change' and result='pending' and expires_at>now()
    order by created_at desc limit 1;
  return v_base||jsonb_build_object('email_history',v_history,'support_actions',v_audit,
    'email_assistance',coalesce(v_pending,jsonb_build_object('pending',false,'requested_at',null,'expires_at',null)));
end;
$$;
revoke all on function public.ff_admin_login_assistance_v2(text,text) from public,anon,authenticated;
grant execute on function public.ff_admin_login_assistance_v2(text,text) to authenticated;
commit;
