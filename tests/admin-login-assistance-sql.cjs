/* PGlite fixture only: no network, production rows, or credentials. */
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
const aid='00000000-0000-0000-0000-000000000001',
  uid='00000000-0000-0000-0000-000000000002',
  uid2='00000000-0000-0000-0000-000000000003',
  orphan='00000000-0000-0000-0000-000000000004';
(async()=>{
 const db=new PGlite();
 try {
  await db.exec(`create role anon;create role authenticated;create schema auth;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   create function public.is_formula_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select auth.uid()='${aid}'::uuid$$;
   create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),last_sign_in_at timestamptz,email_confirmed_at timestamptz,confirmation_sent_at timestamptz,recovery_sent_at timestamptz,banned_until timestamptz,encrypted_password text,confirmation_token text,recovery_token text,raw_user_meta_data jsonb);
   create table public.profiles(id uuid primary key references auth.users(id),username text,account_status text,status_until timestamptz,status_reason text);
   insert into auth.users(id,email,last_sign_in_at,email_confirmed_at,confirmation_sent_at,recovery_sent_at,banned_until,encrypted_password,confirmation_token,recovery_token,raw_user_meta_data)
     values ('${aid}','admin@example.invalid',now(),now(),now(),null,null,'secret-a','secret-b','secret-c', '{"notAllowed":"secret-meta"}'),
     ('${uid}','player@example.invalid',now(),now(),now(),now(),now()+interval '1 day','secret-password','secret-confirmation','secret-recovery','{"notAllowed":"secret-meta"}'),
     ('${uid2}','player2@example.invalid',null,null,now(),null,null,'secret-two','secret-two','secret-two','{}'),
     ('${orphan}','orphan@example.invalid',null,null,null,null,null,'secret-three','secret-three','secret-three','{}');
   insert into public.profiles values ('${aid}','Admin','active',null,''),('${uid}','Example_Player','suspended',now()+interval '1 hour','private moderation reason'),('${uid2}','DuplicateName','active',null,'');
  `);
  await db.exec(fs.readFileSync('supabase-admin-login-assistance.sql','utf8'));
  // Reapplication must not alter data or fail.
  await db.exec(fs.readFileSync('supabase-admin-login-assistance.sql','utf8'));
  const one=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
  const lookup=(mode,query)=>one('select public.ff_admin_login_assistance_v1($1,$2)',[mode,query]);
  const role=async(r,u='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);if(r)await db.exec('set role '+r)};
  await role('anon');await assert.rejects(()=>lookup('email','player@example.invalid'),/permission denied/i);
  await role('authenticated',uid);await assert.rejects(()=>lookup('username','Admin'),/Admin access required/i);
  await role('authenticated',aid);
  const a=await lookup('email','  PLAYER@example.invalid  ');
  assert.equal(a.status,'found');assert.equal(a.account.username,'Example_Player');
  assert.equal(a.account.auth_restricted,true);assert.equal(a.account.email_present,true);assert.equal(a.account.game_account_status,'suspended');
  for(const key of ['created_at','last_sign_in_at','email_confirmed_at','confirmation_requested_at','recovery_requested_at','auth_restricted_until','game_status_until']) assert.ok(a.account[key],key);
  assert.deepEqual(Object.keys(a.account).sort(),['username','created_at','last_sign_in_at','email_present','email_confirmed_at','confirmation_requested_at','recovery_requested_at','auth_restricted','auth_restricted_until','game_account_status','game_status_until'].sort());
  const serialized=JSON.stringify(a);
  for(const value of [uid,'player@example.invalid','secret','private moderation reason','notAllowed'])assert.ok(!serialized.includes(value),value);
  assert.deepEqual(await lookup('username','example_player'),a);
  for(const partial of ['Example','%','_','player','example%',"x' OR 1=1 --"])assert.equal((await lookup('username',partial)).status,'not_found',partial);
  await assert.rejects(()=>lookup('email','player'),/complete email address/i);
  await assert.rejects(()=>lookup('email','%'),/complete email address/i);
  await assert.rejects(()=>lookup('username',' '),/Enter an exact email or username/i);
  await assert.rejects(()=>lookup('username','x'.repeat(29)),/complete username/i);
  await assert.rejects(()=>lookup('invalid','test'),/Enter an exact email or username/i);
  const miss=await lookup('email','unknown@example.invalid');assert.deepEqual(miss,{ok:true,status:'not_found'});
  const orphanRecord=await lookup('email','orphan@example.invalid');assert.equal(orphanRecord.account.game_account_status,'missing');assert.equal(orphanRecord.account.last_sign_in_at,null);
  const unconfirmed=await lookup('email','player2@example.invalid');assert.equal(unconfirmed.account.email_confirmed_at,null);assert.equal(unconfirmed.account.auth_restricted,false);
  await role('');await db.exec("update public.profiles set username='example_player' where id='"+uid2+"'");
  await role('authenticated',aid);assert.deepEqual(await lookup('username','example_player'),{ok:true,status:'ambiguous'});
  // Authenticated regular clients gain no direct read access to auth records.
  await role('authenticated',uid);await assert.rejects(()=>one('select encrypted_password from auth.users limit 1'),/permission denied/i);
  await role('');const before=await one("select count(*) from auth.users");assert.equal(String(before),'4');
  assert.equal(await one("select encrypted_password from auth.users where id=$1",[uid]),'secret-password');
  console.log('LOGIN ASSISTANCE SQL PASS: admin-only, exact-only, ambiguous safely, minimal whitelisted fields, no passwords/tokens/email/id/reason, missing profile, active restriction, no auth mutation, idempotent migration.');
 } finally {await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
