/* Runs in ephemeral PGlite; never connects to live data. */
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const base=fs.readFileSync(path.join(__dirname,'..','supabase-creator-analytics.sql'),'utf8');
const migration=fs.readFileSync(path.join(__dirname,'..','supabase-creator-analytics-world4.sql'),'utf8');
const admin='00000000-0000-0000-0000-000000000101', nonadmin='00000000-0000-0000-0000-000000000102';
const ids=['00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000203'];
(async()=>{
  const db=new PGlite();
  try{
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth; grant usage on schema auth to anon,authenticated;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create table public.admin_users(user_id uuid primary key); insert into public.admin_users values ('${admin}');
      create function public.is_formula_admin() returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.admin_users where user_id=auth.uid())$$;
      create table public.player_progress(user_id uuid primary key,progress jsonb);
    `);
    // Install the exact pre-upgrade analytics report by removing only the added keys.
    await db.exec(base.replace(/    'w4Started',.*?\n/,''));
    const one=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
    const role=async(role,uid='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);if(role)await db.exec('set role '+role)};
    const record=(id,events)=>one("select public.ff_record_analytics_v1($1,'pages','phone',$2::jsonb)",[id,JSON.stringify(events)]);
    const report=()=>one('select public.ff_admin_analytics_v1(7)');
    await role('anon');
    await record(ids[0],[{kind:'gate',world:3},{kind:'start',world:3,level:1}]);
    await record(ids[1],[{kind:'gate',world:4},{kind:'start',world:4,level:1},{kind:'start',world:4,level:2}]);
    await record(ids[2],[{kind:'gate',world:4},{kind:'gate',world:4},{kind:'gate',world:5}]);
    await assert.rejects(()=>report(),/permission denied/i);
    await role('authenticated',nonadmin);await assert.rejects(()=>report(),/Admin access required/);
    await role('authenticated',admin);
    const old=await report();assert.equal(old.gated,1);assert.equal(old.w3Started,1);assert.equal(old.worlds.find(w=>w.world===4).starts,1);assert.equal(old.w4Gated,undefined);
    await role('');
    const count=await one('select count(*)::int from public.ff_analytics_events');
    await db.exec(migration);await db.exec(migration);
    assert.equal(await one('select count(*)::int from public.ff_analytics_events'),count);
    await role('anon');await assert.rejects(()=>report(),/permission denied/i);await assert.rejects(()=>one('select count(*) from public.ff_analytics_events'),/permission denied/i);
    await role('authenticated',nonadmin);await assert.rejects(()=>report(),/Admin access required/);
    await role('authenticated',admin);const next=await report();assert.equal(next.gated,1);assert.equal(next.w3Started,1);assert.equal(next.w4Gated,2);assert.equal(next.w4Started,1);
    assert.deepEqual(next.worlds,old.worlds);
    console.log('WORLD4 REPORT SQL PASS unchanged history count, precise W3 and W4 metrics, unchanged admin-only access, idempotent deployment');
  }finally{await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
