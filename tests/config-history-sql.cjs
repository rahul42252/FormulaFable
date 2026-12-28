/* Ephemeral PostgreSQL regression. Never connects to production.
   PGLITE_PATH=/path/to/@electric-sql/pglite node tests/config-history-sql.cjs */
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const sql=fs.readFileSync(path.join(__dirname,'..','supabase-admin-change-history.sql'),'utf8');
const admin='00000000-0000-0000-0000-000000000101',player='00000000-0000-0000-0000-000000000102';
const a={announcementBanner:'First',features:{campaign:true},levelOverrides:{'1-1':{title:'Old'}},customPracticeScenarios:{SUM:[{title:'Before'}]},dailyOverride:null};
const b={...a,announcementBanner:'Second',features:{campaign:false},levelOverrides:{'1-1':{title:'New'}},dailyOverride:{dateKey:'2026-12-28',scenario:{title:'Test only'}}};
(async()=>{
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; grant usage on schema auth to anon,authenticated,service_role;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.role() returns text language sql stable as $$ select nullif(current_setting('request.jwt.claim.role',true),'') $$;
      create table public.admin_users (user_id uuid primary key);
      insert into public.admin_users values ('${admin}');
      create function public.is_formula_admin() returns boolean language sql stable security definer set search_path=public as $$ select exists(select 1 from public.admin_users where user_id=auth.uid()) $$;
      create table public.app_config(id text primary key default 'global',config jsonb not null default '{}'::jsonb,updated_at timestamptz not null default now(),updated_by uuid);
      alter table public.app_config enable row level security;
      grant select on public.app_config to anon,authenticated;
      grant insert,update,delete on public.app_config to authenticated,service_role;
      create policy read_global on public.app_config for select to anon,authenticated using(id='global');
      create policy admin_write on public.app_config for all to authenticated using(public.is_formula_admin()) with check(public.is_formula_admin());
    `);
    await db.query("insert into public.app_config(id,config) values('global',$1::jsonb)",[JSON.stringify(a)]);
    const one=async(q,args=[])=>Object.values((await db.query(q,args)).rows[0])[0];
    const role=async(role,uid='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.role',$1,false),set_config('request.jwt.claim.sub',$2,false)",[role,uid]);if(role)await db.exec('set role '+role);};
    const history=()=>one('select public.ff_admin_config_history_v1()');
    const preview=id=>one('select public.ff_admin_config_history_preview_v1($1)',[id]);
    const restore=(id,time)=>one('select public.ff_admin_config_history_restore_v1($1,$2)',[id,time]);
    const current=()=>one("select config from public.app_config where id='global'");
    await db.exec(sql);await db.exec(sql);  // idempotent migration
    assert.deepEqual(await current(),a);
    assert.equal(await one('select count(*)::int from public.ff_config_history'),0);
    await role('anon');
    await assert.rejects(()=>history(),/permission denied/i);
    await assert.rejects(()=>preview(1),/permission denied/i);
    await assert.rejects(()=>restore(1,new Date()),/permission denied/i);
    await assert.rejects(()=>one('select count(*) from public.ff_config_history'),/permission denied/i);
    assert.deepEqual(await current(),a);
    await role('authenticated',player);
    await assert.rejects(()=>history(),/Admin access required/i);
    await assert.rejects(()=>preview(1),/Admin access required/i);
    await assert.rejects(()=>restore(1,new Date()),/Admin access required/i);
    await assert.rejects(()=>one('select count(*) from public.ff_config_history'),/permission denied/i);
    await role('authenticated',admin);
    await assert.rejects(()=>one('select count(*) from public.ff_config_history'),/permission denied/i);
    await db.query("insert into public.app_config(id,config,updated_by) values('global',$1::jsonb,$2) on conflict(id) do update set config=excluded.config,updated_by=excluded.updated_by",[JSON.stringify(b),player]);
    const h=await history();assert.equal(h.entries.length,1);assert.equal(h.entries[0].actor_id,admin);assert.equal(h.entries[0].action,'save');assert.deepEqual(h.entries[0].changed_keys,['announcementBanner','dailyOverride','features','levelOverrides']);assert(!('before_config' in h.entries[0]));
    const original=h.entries[0].id, old=await preview(original);
    assert.deepEqual(old.before,a);assert.deepEqual(old.after,b);assert.equal(old.restorable,true);
    await db.query("update public.app_config set config=$1::jsonb where id='global'",[JSON.stringify(b)]); // no-op save changes only revision
    assert.equal((await history()).entries.length,1);
    await assert.rejects(()=>restore(original,old.currentUpdatedAt),/changed after preview/i);
    assert.deepEqual(await current(),b);
    const fresh=await preview(original), restored=await restore(original,fresh.currentUpdatedAt);
    assert.deepEqual(restored.config,a);assert.deepEqual(await current(),a);
    const after=await history();assert.equal(after.entries.length,2);assert.equal(after.entries[0].action,'restore');assert.equal(after.entries[0].restored_from,original);
    const undo=await preview(after.entries[0].id);assert.deepEqual(undo.before,b);assert.deepEqual(undo.after,a);assert.equal(undo.restorable,true);
    await restore(after.entries[0].id,undo.currentUpdatedAt);assert.deepEqual(await current(),b);assert.equal((await history()).entries.length,3);
    await db.exec('begin');
    await db.query("update public.app_config set config=$1::jsonb where id='global'",[JSON.stringify(a)]);
    assert.equal((await history()).entries.length,4);
    await db.exec('rollback');
    assert.equal((await history()).entries.length,3);assert.deepEqual(await current(),b);
    await role('service_role');assert.equal((await history()).entries.length,3);
    await role('authenticated',admin);
    for(let i=0;i<103;i++)await db.query("update public.app_config set config=jsonb_build_object('sequence',$1::int) where id='global'",[i]);
    const retained=await history();assert.equal(retained.entries.length,100);assert.equal(retained.entries[0].action,'save');assert.equal(retained.entries.some(e=>e.id===original),false);
    await assert.rejects(()=>preview(original),/no longer retained/i);
    await role('');assert.equal(await one('select count(*)::int from public.ff_config_history'),100);
    assert.equal(await one('select coalesce(sum(snapshot_bytes),0)::bigint <= 25165824 from public.ff_config_history'),true);
    console.log('SQL PASS: idempotent, existing data untouched, RLS/RPC guard, direct upsert capture, exact snapshots, actor, stale rejection, logged restore and undo, transaction rollback, pruning');
  } finally {await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
