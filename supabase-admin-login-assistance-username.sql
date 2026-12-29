-- Admin-only exact username or email support targeting. No customer changes or emails.
begin;
create or replace function public.ff_admin_login_assistance_v2(p_mode text,p_query text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_base jsonb; v_id uuid; v_email text; v_history jsonb; v_audit jsonb; v_pending jsonb;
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
    else null end,
    case when p_mode='email' then
      (select u.email from auth.users u where lower(u.email)=lower(btrim(p_query)) limit 1)
    when p_mode='username' then
      (select u.email from public.profiles p join auth.users u on u.id=p.id where lower(p.username)=lower(btrim(p_query)) limit 1)
    else null end
  into v_base,v_id,v_email;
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
    'action_target',jsonb_build_object('account_id',v_id,'email',v_email),
    'email_assistance',coalesce(v_pending,jsonb_build_object('pending',false,'requested_at',null,'expires_at',null)));
end;
$$;
revoke all on function public.ff_admin_login_assistance_v2(text,text) from public,anon,authenticated;
grant execute on function public.ff_admin_login_assistance_v2(text,text) to authenticated;

-- Verify the exact lookup identity before reserving any action.
-- The prior function still enforces account status, confirmation, notes and rate limits.
create or replace function public.ff_admin_begin_login_support_v2(
 p_mode text,p_query text,p_user_id uuid,p_email text,p_action text,p_reason text,p_confirm boolean
)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_admin uuid:=auth.uid(); v_ids uuid[]; v_current text;
begin
 if v_admin is null or not coalesce(public.is_formula_admin(),false) then
   raise exception 'Admin access required' using errcode='42501';
 end if;
 if p_user_id is null or p_mode is null or p_mode not in ('username','email') or p_confirm is distinct from true then
   return jsonb_build_object('ok',false,'status','ineligible');
 end if;
 perform pg_advisory_xact_lock(hashtextextended('ff-login-support-admin:'||v_admin::text,0));
 perform pg_advisory_xact_lock(hashtextextended('ff-login-support-account:'||p_user_id::text,0));
 select u.email into v_current from auth.users u join public.profiles p on p.id=u.id
   where u.id=p_user_id and
     ((p_mode='username' and lower(p.username)=lower(btrim(p_query))) or
      (p_mode='email' and lower(u.email)=lower(btrim(p_query))))
   for share of u,p;
 if v_current is null or lower(v_current) is distinct from lower(btrim(p_email)) then
   return jsonb_build_object('ok',false,'status','ineligible');
 end if;
 select array_agg(id) into v_ids from (
   select u.id from auth.users u join public.profiles p on p.id=u.id
   where (p_mode='username' and lower(p.username)=lower(btrim(p_query)))
      or (p_mode='email' and lower(u.email)=lower(btrim(p_query)))
   limit 2
 ) m;
 if coalesce(cardinality(v_ids),0)<>1 or v_ids[1] is distinct from p_user_id then
   return jsonb_build_object('ok',false,'status','ineligible');
 end if;
 return public.ff_admin_begin_login_support_v1(v_current,p_action,p_reason,p_confirm);
end;
$$;
revoke all on function public.ff_admin_begin_login_support_v2(text,text,uuid,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.ff_admin_begin_login_support_v2(text,text,uuid,text,text,text,boolean) to authenticated;

commit;
