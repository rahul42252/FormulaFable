/* Offline PGlite only; no real credentials, account changes or mail. */
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
const a='00000000-0000-0000-0000-000000000001',u='00000000-0000-0000-0000-000000000002',v='00000000-0000-0000-0000-000000000003',b='00000000-0000-0000-0000-000000000004';
(async()=>{const db=new PGlite();try{
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function public.is_formula_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select auth.uid() in ('${a}'::uuid,'${b}'::uuid)$$;
create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),last_sign_in_at timestamptz,email_confirmed_at timestamptz,confirmation_sent_at timestamptz,recovery_sent_at timestamptz,banned_until timestamptz,encrypted_password text,recovery_token text);
create table public.profiles(id uuid primary key references auth.users(id),username text,account_status text,status_until timestamptz);
insert into auth.users(id,email,email_confirmed_at) values ('${a}','admin@example.invalid',now()),('${u}','old@example.invalid',now()),('${v}','other@example.invalid',now()),('${b}','admin2@example.invalid',now());
insert into public.profiles values ('${a}','Admin','active',null),('${u}','Player','active',null),('${v}','Other','active',null),('${b}','Admin2','active',null);`);
for(const f of ['supabase-admin-login-assistance.sql','supabase-admin-login-assistance-actions.sql','supabase-admin-login-assistance-username.sql','supabase-admin-assisted-email-recovery.sql','supabase-admin-assisted-email-recovery.sql'])await db.exec(fs.readFileSync(f,'utf8'));
const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const role=async(r,uid='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);if(r)await db.exec('set role '+r);};
const propose=(email='replacement@example.invalid',uid=u)=>one("select public.ff_admin_propose_email_recovery_v1('username','Player',$1,'old@example.invalid',$2,'Cannot receive mail',true)",[uid,email]);
const mine=()=>one('select public.ff_my_email_recovery_v1()');
const hash='a'.repeat(64),wrong='b'.repeat(64);
const issue=(id,actor,isAdmin,digest=hash)=>one('select public.ff_email_recovery_issue_v1($1,$2,$3,$4)',[id,actor,isAdmin,digest]);
const claim=(id,actor,digest=hash)=>one('select public.ff_email_recovery_claim_v1($1,$2,$3)',[id,actor,digest]);
const finish=(id,actor)=>one('select public.ff_email_recovery_finish_v1($1,$2)',[id,actor]);
await role('anon');await assert.rejects(propose(),/permission denied/);await assert.rejects(mine(),/permission denied/);
await role('authenticated',u);await assert.rejects(propose(),/Admin access required/);await assert.rejects(one('select * from public.ff_email_recovery_requests'),/permission denied/);
await role('authenticated',a);assert.equal((await propose('other@example.invalid')).status,'email_unavailable');assert.equal((await propose('replacement@example.invalid',v)).status,'ineligible');
const req=await propose();assert.equal(req.status,'pending');const id=req.request_id;await assert.rejects(issue(id,a,true),/permission denied/);
assert.equal((await propose('third@example.invalid')).status,'already_pending');
await role('');assert.equal(await one('select email from auth.users where id=$1',[u]),'old@example.invalid');
await role('authenticated',v);assert.deepEqual(await mine(),{ok:true,pending:false});await assert.rejects(claim(id,v),/permission denied/);
await role('authenticated',u);const own=await mine();assert.equal(own.proposed_email,'replacement@example.invalid');assert(!JSON.stringify(own).includes(hash));assert.deepEqual(Object.keys(own).sort(),['ok','pending','request_id','proposed_email','expires_at','code_sent'].sort());
await role('service_role');assert.equal((await issue(id,b,true)).status,'unavailable');assert.equal((await issue(id,v,false)).status,'unavailable');assert.equal((await issue(id,a,true)).status,'issued');assert.equal((await issue(id,u,false)).status,'rate_limited');assert.equal((await claim(id,v)).status,'unavailable');assert.equal((await claim(id,u,wrong)).status,'invalid_code');assert.equal((await claim(id,u)).status,'claimed');assert.equal((await claim(id,u)).status,'unavailable');assert.equal((await finish(id,u)).status,'unconfirmed');
await role('');assert.equal(await one('select email from auth.users where id=$1',[u]),'old@example.invalid');
await db.query('update auth.users set email=$1,email_confirmed_at=now() where id=$2',['replacement@example.invalid',u]); // mock trusted Auth admin update only after claim
await role('service_role');assert.equal((await finish(id,u)).status,'completed');
await role('authenticated',a);const hist=await one("select public.ff_admin_login_assistance_v2('username','Player')");assert.equal(hist.email_history.find(h=>h.event_type==='email_changed').assistance_reason,'Cannot receive mail');assert.equal(hist.email_history.find(h=>h.event_type==='email_changed').new_email,'replacement@example.invalid');
await role('authenticated',u);assert.deepEqual(await mine(),{ok:true,pending:false});
await role('');assert.equal(await one('select code_hash from public.ff_email_recovery_requests where id=$1',[id]),null);
console.log('ASSISTED EMAIL RECOVERY SQL PASS: admin-only proposal, exact account, collision guard, old login unchanged, own pending only, service-role-only code issuance and claim, cooldown, wrong/foreign/reused code rejected, verified Auth change and private audit.');
}finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
