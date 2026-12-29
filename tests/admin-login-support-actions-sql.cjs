/* Private PGlite fixture. No real users, credentials, email, or network. */
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
const a='00000000-0000-0000-0000-000000000001',u='00000000-0000-0000-0000-000000000002',
 v='00000000-0000-0000-0000-000000000003',b='00000000-0000-0000-0000-000000000004';
(async()=>{const db=new PGlite();try {
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function public.is_formula_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select auth.uid() in ('${a}'::uuid,'${b}'::uuid)$$;
 create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),last_sign_in_at timestamptz,email_confirmed_at timestamptz,confirmation_sent_at timestamptz,recovery_sent_at timestamptz,banned_until timestamptz,encrypted_password text,recovery_token text);
 create table public.profiles(id uuid primary key references auth.users(id),username text,account_status text,status_until timestamptz);
 insert into auth.users(id,email,email_confirmed_at,encrypted_password,recovery_token) values
 ('${a}','admin@example.invalid',now(),'test-secret','test-token'),('${u}','player@example.invalid',now(),'mock-secret','mock-token'),('${v}','other@example.invalid',null,'mock2','mock3'),('${b}','admin2@example.invalid',now(),'mock4','mock5');
 insert into public.profiles(id,username,account_status) values ('${a}','CaseAdmin','active'),('${u}','PlayerTest','active'),('${v}','Other','active'),('${b}','OtherAdmin','active');`);
 for(const f of ['supabase-admin-login-assistance.sql','supabase-admin-login-assistance-actions.sql','supabase-admin-login-assistance-actions.sql','supabase-admin-login-assistance-username.sql','supabase-admin-login-assistance-username.sql']) await db.exec(fs.readFileSync(f,'utf8'));
 const one=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
 const role=async(r,uid='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);if(r)await db.exec('set role '+r)};
 const begin=(email,action,note='Player requested support',confirm=true)=>one('select public.ff_admin_begin_login_support_v1($1,$2,$3,$4)',[email,action,note,confirm]);
 const begin2=(mode,query,uid,email,action,note='Player requested support',confirm=true)=>one('select public.ff_admin_begin_login_support_v2($1,$2,$3,$4,$5,$6,$7)',[mode,query,uid,email,action,note,confirm]);
 const end=(req,status)=>one('select public.ff_admin_finish_login_mail_v1($1,$2)',[req,status]);
 const lookup=(mode,value)=>one('select public.ff_admin_login_assistance_v2($1,$2)',[mode,value]);
 const owner=()=>one('select public.ff_my_email_assistance_v1()');
 await role('anon');await assert.rejects(begin('player@example.invalid','password_reset'),/permission denied/i);await assert.rejects(owner(),/permission denied/i);await assert.rejects(begin2('username','PlayerTest',u,'player@example.invalid','password_reset'),/permission denied/i);
 await role('authenticated',u);
 await assert.rejects(begin('player@example.invalid','email_change'),/Admin access required/i);
 await assert.rejects(lookup('email','player@example.invalid'),/Admin access required/i);await assert.rejects(begin2('username','PlayerTest',u,'player@example.invalid','password_reset'),/Admin access required/i);
 assert.equal((await owner()).pending,false);
 for(const tab of ['ff_login_support_audit','ff_login_email_history'])await assert.rejects(one('select count(*) from '+tab),/permission denied/i);
 await role('authenticated',a);
 const init=await lookup('email','player@example.invalid');
 assert.deepEqual(init.action_target,{account_id:u,email:'player@example.invalid'});
 assert.deepEqual((await lookup('username','PlayerTest')).action_target,init.action_target);
 assert.equal((await begin2('username','PlayerTest',v,'other@example.invalid','password_reset')).status,'ineligible');
 assert.equal((await begin2('username','PlayerTest',u,'other@example.invalid','password_reset')).status,'ineligible');
 assert.equal((await begin2('email','other@example.invalid',u,'player@example.invalid','password_reset')).status,'ineligible');assert.deepEqual(init.email_history,[]);assert.deepEqual(init.support_actions,[]);assert.equal(init.email_assistance.pending,false);
 assert.equal((await begin('unknown@example.invalid','password_reset')).status,'ineligible');
 assert.equal((await begin('other@example.invalid','password_reset')).status,'ineligible');
 await assert.rejects(begin('player@example.invalid','password_reset','',true),/confirmation and a short support reason/i);
 await assert.rejects(begin('player@example.invalid','password_reset','Valid note',false),/confirmation and a short support reason/i);
 assert.equal((await begin('player@example.invalid','email_verification')).status,'ineligible');
 const verify=await begin2('username','Other',v,'other@example.invalid','email_verification','Player cannot locate verification email');
 assert.equal(verify.status,'prepared');
 assert.equal((await begin('other@example.invalid','email_verification')).status,'rate_limited');
 assert.equal((await end(verify.request_id,'accepted')).status,'accepted');
 await role('');await db.query('update auth.users set email_confirmed_at=now() where id=$1',[v]);
 await role('authenticated',a);
 const verified=await lookup('email','other@example.invalid');assert.equal(verified.email_history[0].event_type,'email_verified');
 assert.equal(verified.email_history[0].new_email,'other@example.invalid');assert.equal(verified.email_history[0].previous_email,null);assert.ok(verified.email_history[0].email_confirmed_at);
 assert.equal(verified.email_history[0].assisted_by,'CaseAdmin');
 const prepare=await begin2('username','PlayerTest',u,'PLAYER@example.invalid','password_reset','Player asked to reset password');
 assert.equal(prepare.status,'prepared');assert.ok(prepare.request_id);assert(!JSON.stringify(prepare).includes('player@example.invalid'));
 assert.equal((await begin('player@example.invalid','password_reset')).status,'rate_limited');
 await role('authenticated',b);assert.equal((await end(prepare.request_id,'accepted')).status,'not_found');
 await role('authenticated',a);
 assert.equal((await end(prepare.request_id,'accepted')).status,'accepted');
 assert.equal((await end(prepare.request_id,'accepted')).status,'accepted');
 assert.equal((await end(prepare.request_id,'rejected')).status,'already_finalized');
 const req=await begin2('username','PlayerTest',u,'player@example.invalid','email_change','Player wants to replace their email');
 assert.equal(req.status,'pending');assert.equal((await begin('player@example.invalid','email_change')).status,'already_pending');
 const logs=await lookup('username','PlayerTest');assert.equal(logs.email_assistance.pending,true);assert.equal(logs.support_actions.length,2);
 assert.ok(logs.support_actions.some(x=>x.actor_label==='CaseAdmin'&&x.reason==='Player asked to reset password'&&x.result==='accepted'));
 assert.ok(!JSON.stringify(logs).includes('mock-secret'));assert.ok(!JSON.stringify(logs).includes('mock-token'));
 await role('authenticated',u);
 const pending=await owner();assert.deepEqual(Object.keys(pending).sort(),['ok','pending','requested_at','expires_at'].sort());assert.equal(pending.pending,true);
 await role('authenticated',v);assert.equal((await owner()).pending,false);
 await role('');assert.equal(await one('select email from auth.users where id=$1',[u]),'player@example.invalid');
 // Simulate the auth service itself successfully changing primary email.
 await db.query('update auth.users set email=$1 where id=$2',['newplayer@example.invalid',u]);
 await role('authenticated',u);assert.equal((await owner()).pending,false);
 await role('authenticated',a);
 assert.equal((await lookup('email','player@example.invalid')).status,'not_found');
 assert.equal((await begin2('username','PlayerTest',u,'player@example.invalid','password_reset')).status,'ineligible');
 const changed=await lookup('email','newplayer@example.invalid');assert.equal(changed.email_history.length,1);
 assert.deepEqual(changed.email_history.map(h=>[h.previous_email,h.new_email,h.assisted_by,h.assistance_reason]),[['player@example.invalid','newplayer@example.invalid','CaseAdmin','Player wants to replace their email']]);
 assert.ok(changed.support_actions.some(x=>x.action==='email_change'&&x.result==='completed'));
 assert.equal((await begin('player@example.invalid','password_reset')).status,'ineligible');
 // No-op email updates do not duplicate history; non-assisted changes show no admin attribution.
 await role('');await db.query('update auth.users set email=email where id=$1',[u]);await db.query('update auth.users set email=$1 where id=$2',['later@example.invalid',u]);
 await role('authenticated',a);const later=await lookup('email','later@example.invalid');assert.equal(later.email_history.length,2);assert.equal(later.email_history[0].assisted_by,null);
 // Expired private metadata disappears and is pruned on admin lookup.
 await role('');await db.exec("update public.ff_login_email_history set changed_at=now()-interval '181 days';update public.ff_login_support_audit set created_at=now()-interval '181 days'");
 await role('authenticated',a);const after=await lookup('email','later@example.invalid');assert.deepEqual(after.email_history,[]);assert.deepEqual(after.support_actions,[]);
 await role('');assert.equal(String(await one('select count(*) from public.ff_login_email_history')),'0');assert.equal(String(await one('select count(*) from public.ff_login_support_audit')),'0');
 assert.equal(await one("select encrypted_password from auth.users where id=$1",[u]),'mock-secret');assert.equal(await one("select recovery_token from auth.users where id=$1",[u]),'mock-token');
 // Suspended account cannot initiate either action.
 await db.query("update public.profiles set account_status='suspended' where id=$1",[u]);await role('authenticated',a);assert.equal((await begin('later@example.invalid','password_reset')).status,'ineligible');assert.equal((await begin('later@example.invalid','email_change')).status,'ineligible');
 console.log('LOGIN SUPPORT SQL PASS: exact current confirmed active account, admin guard, required note + confirm, per-user rate limit, immutable audit outcome, isolated owner pending request, actual email changes only, full private history, no raw table access, 180-day prune, no authentication override or password/token changes.');
} finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
