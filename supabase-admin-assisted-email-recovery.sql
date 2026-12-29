-- Assisted recovery for loss of access to the old inbox. A proposed address is
-- NOT the active login until authenticated owner + fresh password + new inbox proof.
-- Do not turn off Supabase's normal secure-email-change setting.
begin;
create table if not exists public.ff_email_recovery_requests (
 id uuid primary key default gen_random_uuid(),
 audit_id uuid not null unique references public.ff_login_support_audit(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 old_email text not null, new_email text not null,
 state text not null default 'pending' check(state in ('pending','claimed','completed','cancelled','failed')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '24 hours',
 code_hash text, code_expires_at timestamptz,
 attempts int not null default 0, sends int not null default 0,
 last_sent_at timestamptz, claimed_at timestamptz
);
alter table public.ff_email_recovery_requests enable row level security;
revoke all on public.ff_email_recovery_requests from public,anon,authenticated;
create index if not exists ff_email_recovery_user on public.ff_email_recovery_requests(user_id,created_at desc);
create or replace function public.ff_prune_login_support_v1()
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 update public.ff_email_recovery_requests set code_hash=null,code_expires_at=null
   where code_hash is not null and (code_expires_at<=now() or expires_at<=now() or state<>'pending');
 delete from public.ff_login_email_history where changed_at<now()-interval '180 days';
 delete from public.ff_login_support_audit where created_at<now()-interval '180 days';
end;
$$;
revoke all on function public.ff_prune_login_support_v1() from public,anon,authenticated;

-- Admin role and exact account identity are rechecked by existing v2 before
-- reserving the same audited 24h request. No arbitrary recipient is accepted.
create or replace function public.ff_admin_propose_email_recovery_v1(
 p_mode text,p_query text,p_user_id uuid,p_email text,p_new_email text,p_reason text,p_confirm boolean
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r jsonb; v_new text:=lower(btrim(coalesce(p_new_email,''))); v_audit uuid; v_req uuid;
begin
 if auth.uid() is null or not coalesce(public.is_formula_admin(),false) then raise exception 'Admin access required' using errcode='42501'; end if;
 if p_confirm is distinct from true or char_length(v_new) not between 3 and 254 or v_new !~ '^[^[:space:]@]+@[^[:space:]@]+$' or v_new ~ '[[:cntrl:]]' or lower(btrim(p_email))=v_new then
   return jsonb_build_object('ok',false,'status','invalid_email');
 end if;
 perform pg_advisory_xact_lock(hashtextextended('ff-email-recovery-target:'||v_new,0));
 if exists(select 1 from auth.users where lower(email)=v_new)
 or exists(select 1 from public.ff_email_recovery_requests where lower(new_email)=v_new and state in ('pending','claimed') and expires_at>now()) then
   return jsonb_build_object('ok',false,'status','email_unavailable');
 end if;
 r:=public.ff_admin_begin_login_support_v2(p_mode,p_query,p_user_id,p_email,'email_change',p_reason,p_confirm);
 if r->>'status'<>'pending' or r->>'ok'<>'true' then return r; end if;
 select id into v_audit from public.ff_login_support_audit where user_id=p_user_id and admin_id=auth.uid() and action='email_change' and result='pending' order by created_at desc limit 1;
 if v_audit is null then raise exception 'Missing audit reservation'; end if;
 insert into public.ff_email_recovery_requests(audit_id,user_id,old_email,new_email) values(v_audit,p_user_id,lower(btrim(p_email)),v_new) returning id into v_req;
 return jsonb_build_object('ok',true,'status','pending','request_id',v_req);
end;
$$;
revoke all on function public.ff_admin_propose_email_recovery_v1(text,text,uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.ff_admin_propose_email_recovery_v1(text,text,uuid,text,text,text,boolean) to authenticated;

-- Private admin recovery status, exact account binding; no code or token returned.
create or replace function public.ff_admin_email_recovery_status_v1(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.ff_email_recovery_requests%rowtype;
begin
 if not coalesce(public.is_formula_admin(),false) then raise exception 'Admin access required' using errcode='42501'; end if;
 select * into r from public.ff_email_recovery_requests where user_id=p_user_id order by created_at desc limit 1;
 if not found then return jsonb_build_object('ok',true,'pending',false); end if;
 return jsonb_build_object('ok',true,'pending',r.state in ('pending','claimed') and r.expires_at>now(),'state',case when r.state in ('pending','claimed') and r.expires_at<=now() then 'expired' else r.state end,'previous_email',r.old_email,'proposed_email',r.new_email,'created_at',r.created_at,'expires_at',r.expires_at,'last_sent_at',r.last_sent_at);
end;
$$;
revoke all on function public.ff_admin_email_recovery_status_v1(uuid) from public,anon,authenticated;
grant execute on function public.ff_admin_email_recovery_status_v1(uuid) to authenticated;

-- Player can see only their own current proposed address and expiry.
create or replace function public.ff_my_email_recovery_v1()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare r public.ff_email_recovery_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into r from public.ff_email_recovery_requests where user_id=auth.uid() and state='pending' and expires_at>now() order by created_at desc limit 1;
 if not found then return jsonb_build_object('ok',true,'pending',false); end if;
 return jsonb_build_object('ok',true,'pending',true,'request_id',r.id,'proposed_email',r.new_email,'expires_at',r.expires_at,'code_sent',r.last_sent_at is not null);
end;
$$;
revoke all on function public.ff_my_email_recovery_v1() from public,anon,authenticated;
grant execute on function public.ff_my_email_recovery_v1() to authenticated;

-- Service role only. The Edge Function authenticates and re-verifies password
-- before owner sends or claims; database validates exact request/account.
create or replace function public.ff_email_recovery_issue_v1(p_id uuid,p_actor uuid,p_admin boolean,p_digest text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.ff_email_recovery_requests%rowtype; v_allowed boolean;
begin
 select * into r from public.ff_email_recovery_requests where id=p_id for update;
 if not found or r.state<>'pending' or r.expires_at<=now() or p_digest !~ '^[a-f0-9]{64}$' then return jsonb_build_object('ok',false,'status','unavailable'); end if;
 if p_admin then
   select exists(select 1 from public.ff_login_support_audit where id=r.audit_id and admin_id=p_actor) into v_allowed;
 else v_allowed:=r.user_id=p_actor; end if;
 if not coalesce(v_allowed,false) or not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=r.user_id and lower(u.email)=r.old_email and u.email_confirmed_at is not null and coalesce(u.banned_until<=now(),true) and p.account_status='active') then return jsonb_build_object('ok',false,'status','unavailable'); end if;
 if r.sends>=3 or (r.last_sent_at is not null and r.last_sent_at>now()-interval '60 seconds') then return jsonb_build_object('ok',false,'status','rate_limited'); end if;
 update public.ff_email_recovery_requests set code_hash=p_digest,code_expires_at=least(expires_at,now()+interval '15 minutes'),attempts=0,sends=sends+1,last_sent_at=now() where id=r.id;
 return jsonb_build_object('ok',true,'status','issued','email',r.new_email,'send_number',r.sends+1);
end;
$$;
revoke all on function public.ff_email_recovery_issue_v1(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.ff_email_recovery_issue_v1(uuid,uuid,boolean,text) to service_role;

create or replace function public.ff_email_recovery_claim_v1(p_id uuid,p_owner uuid,p_digest text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.ff_email_recovery_requests%rowtype;
begin
 select * into r from public.ff_email_recovery_requests where id=p_id and user_id=p_owner for update;
 if not found or r.state<>'pending' or r.expires_at<=now() or r.code_expires_at<=now() or r.code_hash is null or r.attempts>=5 then return jsonb_build_object('ok',false,'status','unavailable'); end if;
 if p_digest is distinct from r.code_hash then
   update public.ff_email_recovery_requests set attempts=attempts+1 where id=p_id;
   return jsonb_build_object('ok',false,'status','invalid_code');
 end if;
 if not exists(select 1 from auth.users u join public.profiles p on p.id=u.id where u.id=r.user_id and lower(u.email)=r.old_email and u.email_confirmed_at is not null and coalesce(u.banned_until<=now(),true) and p.account_status='active')
 or exists(select 1 from auth.users where lower(email)=r.new_email) then return jsonb_build_object('ok',false,'status','unavailable'); end if;
 update public.ff_email_recovery_requests set state='claimed',claimed_at=now(),code_hash=null,code_expires_at=null where id=p_id;
 return jsonb_build_object('ok',true,'status','claimed','old_email',r.old_email,'new_email',r.new_email);
end;
$$;
revoke all on function public.ff_email_recovery_claim_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ff_email_recovery_claim_v1(uuid,uuid,text) to service_role;

-- Mark success only after auth actually records the confirmed new primary email.
create or replace function public.ff_email_recovery_finish_v1(p_id uuid,p_owner uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r public.ff_email_recovery_requests%rowtype;
begin
 select * into r from public.ff_email_recovery_requests where id=p_id and user_id=p_owner for update;
 if not found or r.state not in ('claimed','completed') then return jsonb_build_object('ok',false,'status','unavailable'); end if;
 if exists(select 1 from auth.users where id=r.user_id and lower(email)=r.new_email and email_confirmed_at is not null) then
   update public.ff_email_recovery_requests set state='completed',code_hash=null where id=r.id;
   update public.ff_login_support_audit set result='completed',updated_at=now() where id=r.audit_id;
   return jsonb_build_object('ok',true,'status','completed');
 end if;
 return jsonb_build_object('ok',false,'status','unconfirmed');
end;
$$;
revoke all on function public.ff_email_recovery_finish_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.ff_email_recovery_finish_v1(uuid,uuid) to service_role;
-- Existing auth history trigger records the actual email change. Link only to
-- a claimed proposed-address request, or an ordinary assistance request.
create or replace function public.ff_log_auth_email_change_v1()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_assist uuid;
begin
 if old.email is not distinct from new.email and old.email_confirmed_at is not distinct from new.email_confirmed_at then return new; end if;
 begin
   if old.email is distinct from new.email then
     select a.id into v_assist from public.ff_login_support_audit a
       left join public.ff_email_recovery_requests r on r.audit_id=a.id
       where a.user_id=new.id and a.action='email_change' and a.result='pending' and a.expires_at>now()
       and (r.id is null or (r.state='claimed' and lower(new.email)=r.new_email))
       order by a.created_at desc limit 1 for update of a;
     insert into public.ff_login_email_history(user_id,event_type,previous_email,new_email,email_confirmed_at,assistance_id)
       values(new.id,'email_changed',old.email,new.email,new.email_confirmed_at,v_assist);
     if v_assist is not null then
       update public.ff_login_support_audit set result='completed',updated_at=now() where id=v_assist;
       update public.ff_email_recovery_requests set state='completed',code_hash=null,code_expires_at=null where audit_id=v_assist;
     end if;
     update public.ff_email_recovery_requests set state='cancelled',code_hash=null,code_expires_at=null where user_id=new.id and state in ('pending','claimed') and lower(new.email) is distinct from old_email;
   end if;
   if new.email_confirmed_at is not null and old.email_confirmed_at is distinct from new.email_confirmed_at then
     if v_assist is null then select id into v_assist from public.ff_login_support_audit where user_id=new.id and action='email_verification' and created_at>now()-interval '24 hours' order by created_at desc limit 1; end if;
     insert into public.ff_login_email_history(user_id,event_type,previous_email,new_email,email_confirmed_at,assistance_id)
       values(new.id,'email_verified',null,new.email,new.email_confirmed_at,v_assist);
   end if;
   perform public.ff_prune_login_support_v1();
 exception when others then raise warning 'Formula Fable account support email-history recording unavailable';
 end;
 return new;
end;
$$;
revoke all on function public.ff_log_auth_email_change_v1() from public,anon,authenticated;
commit;
