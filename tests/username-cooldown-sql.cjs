/* PGlite fixture; no network, production users, or private account reads. */
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
const admin='00000000-0000-0000-0000-000000000001',player='00000000-0000-0000-0000-000000000002',newPlayer='00000000-0000-0000-0000-000000000003',other='00000000-0000-0000-0000-000000000004';
(async()=>{const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function public.is_formula_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select auth.uid()='${admin}'::uuid$$;
 create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),last_sign_in_at timestamptz,email_confirmed_at timestamptz,confirmation_sent_at timestamptz,recovery_sent_at timestamptz,banned_until timestamptz);
 create table public.profiles(id uuid primary key references auth.users(id) on delete cascade,username text not null,updated_at timestamptz default now(),account_status text default 'active',status_until timestamptz);
 create unique index p_username on public.profiles(lower(username));
 create table public.player_progress(user_id uuid primary key references auth.users(id),player_name text,progress jsonb);
 create table public.leaderboard(id text primary key,player_id uuid references auth.users(id),name text,score int);
 alter table public.profiles enable row level security;grant select,insert,update,delete on public.profiles to authenticated;
 create policy p_select on public.profiles for select to authenticated using(true);
 create policy p_insert on public.profiles for insert to authenticated with check(id=auth.uid());
 create policy p_update on public.profiles for update to authenticated using(id=auth.uid() or public.is_formula_admin()) with check(id=auth.uid() or public.is_formula_admin());
 grant select,insert,update on public.player_progress,public.leaderboard to authenticated;
 insert into auth.users(id,email) values ('${admin}','admin@example.invalid'),('${player}','player@example.invalid'),('${newPlayer}','new@example.invalid'),('${other}','other@example.invalid');
 insert into public.profiles(id,username,updated_at) values ('${admin}','CaseAdmin','2026-01-01'),('${player}','OldName','2025-01-01'),('${other}','Taken','2025-02-01');
 insert into public.player_progress values ('${player}','PriorSnapshot','{"playerName":"PriorSnapshot","points":12}');
 insert into public.leaderboard values ('past','${player}','PriorSnapshot',100);`);
 await db.exec(fs.readFileSync('supabase-admin-login-assistance.sql','utf8'));
 const migration=fs.readFileSync('supabase-username-cooldown.sql','utf8');await db.exec(migration);await db.exec(migration);
 const one=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
 const role=async(r,u='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);if(r)await db.exec('set role '+r)};
 const status=()=>one('select public.ff_my_username_status_v1()');
 const history=(mode,query)=>one('select public.ff_admin_username_history_v1($1,$2)',[mode,query]);
 const change=(id,name)=>db.query('update public.profiles set username=$1 where id=$2',[name,id]);
 const upsert=(id,name)=>db.query('insert into public.profiles(id,username) values($1,$2) on conflict(id) do update set username=excluded.username',[id,name]);
 await role('anon');await assert.rejects(status(),/permission denied/i);await assert.rejects(history('username','OldName'),/permission denied/i);
 await role('authenticated',player);const initial=await status();assert.equal(initial.username,'OldName');assert.equal(initial.can_change,true);assert.equal(initial.last_changed_at,null);assert.equal(initial.next_eligible_at,null);
 await assert.rejects(history('username','OldName'),/Admin access required/i);
 for(const table of ['ff_username_change_state','ff_username_change_history'])await assert.rejects(one('select count(*) from public.'+table),/permission denied/i);
 // Username collision fails without consuming eligibility or logging a change.
 await assert.rejects(change(player,'Taken'),/duplicate key/i);assert.equal((await status()).can_change,true);
 // Existing-profile upsert changes once, exactly matching later upsert is no-op.
 await upsert(player,'FreshName');let locked=await status();assert.equal(locked.username,'FreshName');assert.equal(locked.can_change,false);
 assert.equal(Date.parse(locked.next_eligible_at)-Date.parse(locked.last_changed_at),90*86400*1000);
 await upsert(player,'FreshName');await change(player,' FreshName ');assert.equal((await status()).last_changed_at,locked.last_changed_at);
 await assert.rejects(change(player,'OtherName'),/once every 90 days/i);await assert.rejects(upsert(player,'FreshNAME'),/once every 90 days/i);
 // Forging profile.updated_at does not unlock the private cooldown.
 await db.query("update public.profiles set updated_at='2020-01-01' where id=$1",[player]);await assert.rejects(change(player,'Another'),/once every 90 days/i);
 // The stored progress and historical leaderboard entries were not changed at
 // migration; future authenticated self-writes receive canonical current name.
 assert.equal(await one("select player_name from public.player_progress where user_id=$1",[player]),'PriorSnapshot');
 await db.query("update public.player_progress set player_name='Alias',progress='{\"playerName\":\"Alias\",\"points\":99}' where user_id=$1",[player]);
 assert.equal(await one("select player_name from public.player_progress where user_id=$1",[player]),'FreshName');
 assert.equal(await one("select progress->>'playerName' from public.player_progress where user_id=$1",[player]),'FreshName');
 assert.equal(await one("select progress->>'points' from public.player_progress where user_id=$1",[player]),'99');
 assert.equal(await one("select name from public.leaderboard where id='past'"),'PriorSnapshot');
 await db.query("insert into public.leaderboard values('new',$1,'Alias',123)",[player]);assert.equal(await one("select name from public.leaderboard where id='new'"),'FreshName');assert.equal(await one("select score from public.leaderboard where id='new'"),123);
 await role('authenticated',admin);
 const h=await history('email','player@example.invalid');assert.equal(h.status,'found');assert.equal(h.username,'FreshName');assert.deepEqual(h.history.map(x=>[x.previous_username,x.new_username,x.actor_type]),[['OldName','FreshName','player']]);
 assert.equal((await history('username','FreshName')).history.length,1);
 assert.equal((await history('username','Fresh%')).status,'not_found');
 assert.equal((await history('username','OldName')).status,'not_found');
 // Admin actions obey the same cooldown; no direct override.
 await assert.rejects(change(player,'AdminRename'),/once every 90 days/i);
 // Admins retain normal ability to edit historical scores and progress;
 // the self-write projection guard does not overwrite another user's row.
 await db.query("update public.leaderboard set name='AdminCorrection',score=124 where id='new'");
 assert.equal(await one("select name from public.leaderboard where id='new'"),'AdminCorrection');
 await role('');await db.query("update public.ff_username_change_state set last_changed_at=now()-interval '2160 hours' where user_id=$1",[player]);
 await role('authenticated',admin);await change(player,'FreshNAME');const changed=await history('username','FreshNAME');
 assert.equal(changed.history.length,2);assert.equal(changed.history[0].actor_type,'administrator');assert.equal(changed.history[0].actor_label,'CaseAdmin');
 // Actual insert creates a baseline but does not count creation as a change.
 await role('authenticated',newPlayer);await upsert(newPlayer,'InitialName');assert.equal((await status()).can_change,true);assert.equal((await status()).last_changed_at,null);
 await upsert(newPlayer,'SecondName');assert.equal((await status()).can_change,false);await assert.rejects(upsert(newPlayer,'ThirdName'),/once every 90 days/i);
 // Deleting/recreating the profile itself (privileged maintenance) does not reset state.
 await role('');await db.query('delete from public.profiles where id=$1',[newPlayer]);await assert.rejects(upsert(newPlayer,'RecreatedAlias'),/once every 90 days/i);await upsert(newPlayer,'SecondName');
 await role('authenticated',newPlayer);assert.equal((await status()).can_change,false);
 // History pruning is independent of enforcement timestamp.
 await role('');await db.query("update public.ff_username_change_history set changed_at=now()-interval '366 days' where user_id=$1",[player]);
 await role('authenticated',admin);const pruned=await history('email','player@example.invalid');assert.deepEqual(pruned.history,[]);assert.equal(pruned.can_change,false);
 await role('');assert.equal(String(await one('select count(*) from public.ff_username_change_history where user_id=$1',[player])),'0');
 await role('authenticated',player);assert.equal((await status()).can_change,false);await assert.rejects(change(player,'StillLocked'),/once every 90 days/i);
 console.log('USERNAME COOLDOWN SQL PASS: initial+legacy eligibility, 90x24h authority, exact no-op/case-only semantics, duplicate rollback, direct update/upsert/admin guards, no updated_at bypass, profile recreation guard, canonical self-write names, private owner/admin read boundary, 365-day history pruning independent of cooldown.');
}finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
