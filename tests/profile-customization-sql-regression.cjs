// Local PostgreSQL-compatible regression. No production connections or accounts.
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
(async()=>{
 const db=new PGlite();try{
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
    create function public.is_admin() returns boolean language sql stable as $$ select false $$;
    create table public.profiles(id uuid primary key,username text,bio text,favorite_formula text,profile_visibility text,last_active_at timestamptz,updated_at timestamptz,account_status text);
    create table public.friendships(id uuid primary key default gen_random_uuid(),requester_id uuid,addressee_id uuid,status text);
    create table public.player_progress(user_id uuid primary key,progress jsonb,updated_at timestamptz);
    create table public.leaderboard(player_id text,mode text,score integer,time_sec numeric);
    insert into auth.users values('${A}'),('${B}');
    insert into public.profiles values('${A}','A','','','everyone',now(),now(),'active'),('${B}','B','','','everyone',now(),now(),'active');`);
  const base=fs.readFileSync('supabase-player-profiles.sql','utf8');
  const start=base.indexOf('create table if not exists public.duel_matches');
  const end=base.indexOf('-- 3. Secure RPC',start);
  await db.exec(base.slice(start,end));
  const privacy=fs.readFileSync('supabase-chat-moderation-account.sql','utf8');
  const pStart=privacy.indexOf('create or replace function public.get_player_public_profile(');
  const pEnd=privacy.indexOf('$$;',pStart)+3;
  assert(pStart>=0&&pEnd>pStart);
  await db.exec(privacy.slice(pStart,pEnd));
  await db.exec('grant execute on function public.get_player_public_profile(uuid) to anon,authenticated');
  await db.exec(`insert into public.duel_matches(match_key,room_code,player1_id,player2_id,player1_score,player2_score,player1_finished,player2_finished,winner_id)
    values('human-head-to-head','QA','${A}','${B}',300,100,true,true,'${A}')`);
  const q=async(sql,args=[])=> (await db.query(sql,args)).rows[0].r;
  const who=async(role,id='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);if(role)await db.exec('set role '+role)};
  const profile=id=>q('select public.get_player_public_profile($1) r',[id]);
  await who('authenticated',A);
  let original=await profile(B); assert.equal(original.duel_summary.h2h.played,1);assert.equal(original.duel_summary.h2h.viewer_wins,1);
  await who(null);
  const migration=fs.readFileSync('supabase-bot-duels.sql','utf8');
  await db.exec(migration);await db.exec(migration);
  const record=(id,myScore,botScore,myWins,botWins,rounds=5,mode='first_wins')=>q('select public.record_bot_duel_match($1,$2,$3,$4,$5,$6,$7,$8) r',[id,myScore,botScore,myWins,botWins,rounds,mode,'__RANDOM__']);
  await who('anon');await assert.rejects(record('bot-1760000000000-aaa',450,300,3,2));
  await who('authenticated');assert.equal((await record('bot-1760000000000-aaa',450,300,3,2)).ok,false);
  await who('authenticated',A);
  const winId='bot-1760000000000-aaa';
  const win=await record(winId,450,300,3,2);assert.deepEqual(win,{ok:true,already_recorded:false,outcome:'win'});
  const replay=await record(winId,450,300,3,2);assert.deepEqual(replay,{ok:true,already_recorded:true,outcome:'win'});
  assert.equal((await record(winId,999,0,5,0)).ok,false);
  assert.equal((await record('bot-1760000000000-bbb',400,500,1,4)).outcome,'loss');
  assert.equal((await record('bot-1760000000000-ccc',250,250,2,2,5,'bonus_race')).outcome,'tie');
  assert.equal((await record('bot-1760000000000-ddd',200,500,3,2)).outcome,'win'); // win count first, like podium
  for(const args of [['not-a-bot',450,300,3,2],['bot-1760000000000-e01',-1,0,0,0],['bot-1760000000000-e02',99999,0,3,2],['bot-1760000000000-e03',450,300,4,4],['bot-1760000000000-e04',450,300,3,2,21],['bot-1760000000000-e05',450,300,3,2,5,'invalid']]){
   assert.equal((await record(...args)).ok,false);
  }
  let a=await profile(A);assert.deepEqual([a.duel_summary.played,a.duel_summary.wins,a.duel_summary.losses,a.duel_summary.ties],[5,3,1,1]);
  let b=await profile(B);assert.deepEqual(b.duel_summary,original.duel_summary);
  assert.equal((await db.query('select count(*)::int n from public.bot_duel_matches')).rows[0].n,4);
  await assert.rejects(db.query("insert into public.bot_duel_matches(player_id,match_id,my_score,bot_score,my_wins,bot_wins,rounds_count,duel_mode,function_key,outcome) values($1,'bot-1760000000000-evil',300,100,3,2,5,'first_wins','__RANDOM__','win')",[B]));
  await who('authenticated',B);
  assert.equal((await db.query('select count(*)::int n from public.bot_duel_matches')).rows[0].n,0);
  assert.equal((await record(winId,100,300,1,3)).outcome,'loss'); // same match id, different authenticated owner only
  b=await profile(B);assert.deepEqual([b.duel_summary.played,b.duel_summary.wins,b.duel_summary.losses],[2,0,2]);
  a=await profile(A);assert.equal(a.duel_summary.played,5);assert.equal(a.duel_summary.h2h.played,1);assert.equal(a.duel_summary.h2h.target_wins,1);
  await who(null);await db.query("update public.profiles set profile_visibility='friends' where id=$1",[A]);
  await who('authenticated',B);a=await profile(A);assert.equal(a.can_view_stats,false);assert.equal(a.duel_summary,undefined);
  await who(null);await db.query("insert into public.friendships(requester_id,addressee_id,status) values($1,$2,'accepted')",[A,B]);
  await who('authenticated',B);a=await profile(A);assert.equal(a.can_view_stats,true);assert.equal(a.duel_summary.played,5);assert.equal(a.duel_summary.h2h.played,1);
  await who(null);await db.query("update public.profiles set account_status='deactivated' where id=$1",[A]);
  await who('authenticated',B);assert.deepEqual(await profile(A),{found:false});
  // Upgrade the existing deployed RPC additively.
  await who(null);await db.query("update public.profiles set account_status='active',profile_visibility='everyone' where id=$1",[A]);
  await db.query("insert into public.player_progress(user_id,progress,updated_at) values($1,$2,now())",[A,{levelScores:{"W1-L1":2000},unlockedBadges:["first-formula","if-master","lookup-legend"]}]);
  const custom=fs.readFileSync('supabase-profile-customization.sql','utf8');
  await db.exec(custom);await db.exec(custom);
  const v2=id=>q('select public.ff_player_profile_v2($1) r',[id]);
  const save=(avatar,country,frame,title,badges)=>q('select public.ff_save_profile_customization_v1($1,$2,$3,$4,$5) r',[avatar,country,frame,title,badges]);
  await who('anon');await assert.rejects(save('spark','IN','classic','auto',[]));
  assert.equal((await v2(A)).profile_customization.country,'');
  await who('authenticated',A);
  assert.equal((await save('gem','IN','emerald','analyst',['if-master'])).ok,true);
  assert.equal((await save('gem','IN','platinum','grandmaster',['if-master'])).ok,false);
  assert.equal((await save('gem','IN','emerald','analyst',['fake'])).ok,false);
  assert.equal((await save('gem','IN','emerald','analyst',['if-master','if-master'])).ok,false);
  await assert.rejects(db.query("select * from public.ff_profile_customization"));
  let upgraded=await v2(A);assert.equal(upgraded.profile_customization.country,'IN');assert.equal(upgraded.bot_duel_summary.played,4);assert.equal(upgraded.human_duel_summary.played,1);assert(upgraded.joined_date);
  await who('anon');upgraded=await v2(A);assert.equal(upgraded.profile_customization.avatar,'gem');assert.equal(upgraded.email,undefined);
  await who(null);await db.query("update public.profiles set profile_visibility='friends' where id=$1",[A]);
  await who('anon');upgraded=await v2(A);assert.equal(upgraded.can_view_stats,false);assert.equal(upgraded.profile_customization,undefined);assert.equal(upgraded.bot_duel_summary,undefined);assert.equal(upgraded.joined_date,undefined);
  await who('authenticated',B);assert.equal((await v2(A)).profile_customization.country,'IN');
  await who('authenticated',A);assert.equal((await save('gem','','classic','auto',[])).ok,true);assert.equal((await v2(A)).profile_customization.country,'');
  console.log('PROFILE CUSTOMIZATION SQL PASS: additive, anonymous denial, server-validated earned rewards, owner-only storage, friend privacy, joined date, separated human/bot stats');
  // Existing authenticated owner records are capped at 100 per rolling day.
  await who(null);
  await db.query(`insert into public.bot_duel_matches(player_id,match_id,my_score,bot_score,my_wins,bot_wins,rounds_count,duel_mode,function_key,outcome)
    select $1,'bot-1760000000010-'||i,450,300,3,2,5,'first_wins','__RANDOM__','win' from generate_series(1,96) i`,[A]);
  await who('authenticated',A);assert.equal((await record('bot-1760000000000-cap',450,300,3,2)).ok,false);assert.equal((await record(winId,450,300,3,2)).already_recorded,true);
  await who(null);await db.query('delete from auth.users where id=$1',[A]);
  assert.equal((await db.query('select count(*)::int n from public.bot_duel_matches where player_id=$1',[A])).rows[0].n,0);
  assert.equal((await db.query('select count(*)::int n from public.bot_duel_matches where player_id=$1',[B])).rows[0].n,1);
  console.log('BOT DUEL SQL PASS: actual privacy-aware profile function migration, idempotence, all outcomes, score/win/round bounds, anonymous denial, owner-only RLS, human H2H unchanged, friends/deactivation privacy, daily cap, deletion cascade');
 }finally{await db.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
