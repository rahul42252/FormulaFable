-- Read-only, narrowly scoped account diagnostics for the existing Admin Panel.
-- Apply after supabase-backend-admin.sql and supabase-chat-moderation-account.sql.
-- No auth state, profiles, tokens, passwords, email messages or permissions on
-- existing tables are changed. The response never discloses account email or ID.
begin;

create or replace function public.ff_admin_login_assistance_v1(
  p_mode text,
  p_query text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_query text := btrim(coalesce(p_query, ''));
  v_ids uuid[];
  v_result jsonb;
begin
  if not coalesce(public.is_formula_admin(), false) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  if p_mode is null or p_mode not in ('email','username')
     or char_length(v_query) < 1 or char_length(v_query) > 254
     or v_query ~ '[[:cntrl:]]' then
    raise exception 'Enter an exact email or username' using errcode = '22023';
  end if;

  -- Equality only. Never return lists, approximate matches or wildcard results.
  if p_mode = 'email' then
    if v_query !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
      raise exception 'Enter a complete email address' using errcode = '22023';
    end if;
    select array_agg(candidate.id) into v_ids
      from (
        select u.id from auth.users u
        where lower(u.email) = lower(v_query)
        limit 2
      ) candidate;
  else
    if char_length(v_query) > 28 then
      raise exception 'Enter a complete username (1–28 characters)' using errcode = '22023';
    end if;
    select array_agg(candidate.id) into v_ids
      from (
        select p.id
        from public.profiles p
        join auth.users u on u.id = p.id
        where lower(p.username) = lower(v_query)
        limit 2
      ) candidate;
  end if;

  if coalesce(cardinality(v_ids), 0) = 0 then
    return jsonb_build_object('ok', true, 'status', 'not_found');
  elsif cardinality(v_ids) > 1 then
    return jsonb_build_object('ok', true, 'status', 'ambiguous');
  end if;

  -- Return only the minimum metadata needed for a login support case.
  -- No email, raw metadata, UUID, private status reason, secrets, tokens,
  -- recovery links, MFA data, IP address, session details or provider payloads.
  select jsonb_build_object(
    'username', p.username,
    'created_at', u.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'email_present', coalesce(nullif(u.email, '') is not null, false),
    'email_confirmed_at', u.email_confirmed_at,
    'confirmation_requested_at', u.confirmation_sent_at,
    'recovery_requested_at', u.recovery_sent_at,
    'auth_restricted', coalesce(u.banned_until > now(), false),
    'auth_restricted_until', case when u.banned_until > now() then u.banned_until else null end,
    'game_account_status', coalesce(p.account_status, 'missing'),
    'game_status_until', case when p.account_status = 'suspended' then p.status_until else null end
  ) into v_result
    from auth.users u
    left join public.profiles p on p.id = u.id
    where u.id = v_ids[1];

  if v_result is null then
    return jsonb_build_object('ok', true, 'status', 'not_found');
  end if;
  return jsonb_build_object('ok', true, 'status', 'found', 'account', v_result);
end;
$$;

revoke all on function public.ff_admin_login_assistance_v1(text,text) from public, anon, authenticated;
grant execute on function public.ff_admin_login_assistance_v1(text,text) to authenticated;
commit;
