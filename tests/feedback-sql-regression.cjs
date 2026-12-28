// Isolated PostgreSQL (PGlite); never contacts the production database.
// PGLITE_PATH=/path/to/@electric-sql/pglite node tests/feedback-sql-regression.cjs
const {PGlite} = require(process.env.PGLITE_PATH || '@electric-sql/pglite');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
(async()=>{
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated;
    create or replace function public.is_formula_admin() returns boolean language sql stable security definer set search_path=pg_catalog,public as $$ select current_setting('request.jwt.claim.sub',true)='test-admin' $$;`);
    await db.exec(fs.readFileSync('supabase-admin-feedback.sql','utf8'));
    await db.exec(fs.readFileSync('supabase-admin-feedback.sql','utf8')); // idempotency
    const value = async (sql,params=[]) => (await db.query(sql,params)).rows[0].r;
    const submit = (id,kind='bug',title='Spreadsheet error',text='Mock detail only, no live submission.',website='') => value('select public.ff_submit_feedback_v1($1,$2,$3,$4,$5) r',[id,kind,title,text,website]);
    const list = (s='all',c='all',o=0,l=25) => value('select public.ff_admin_feedback_list_v1($1,$2,$3,$4) r',[s,c,o,l]);
    const status = (id,s) => value('select public.ff_admin_feedback_status_v1($1,$2) r',[id,s]);
    await db.exec('set role anon');
    const id=randomUUID();
    assert.deepEqual(await submit(id),{ok:true,reference:id});
    assert.deepEqual(await submit(id),{ok:true,reference:id});
    await assert.rejects(submit(id,'bug','Different subject'));
    await assert.rejects(submit(randomUUID(),'invalid'));
    await assert.rejects(submit(randomUUID(),'bug','x'));
    await assert.rejects(submit(randomUUID(),'bug','Valid subject','x'.repeat(2001)));
    await assert.rejects(submit(randomUUID(),'bug','Valid subject','Valid text sample','bot'));
    await assert.rejects(list()); await assert.rejects(status(id,'resolved'));
    await assert.rejects(db.query('select * from public.ff_feedback_reports'));
    await assert.rejects(db.query('delete from public.ff_feedback_reports'));
    // Per-minute global cap (the first report and nine distinct reports).
    for(let i=0;i<9;i++) assert.equal((await submit(randomUUID(),'feature',`Mock feature ${i}`)).ok,true);
    assert.deepEqual(await submit(randomUUID()),{ok:false,reason:'busy'});
    assert.deepEqual(await submit(id),{ok:true,reference:id}); // retry is safe even when capped
    await db.exec("reset role; update public.ff_feedback_budget set reports=100,minute_reports=0; set role anon");
    assert.deepEqual(await submit(randomUUID()),{ok:false,reason:'busy'});
    await db.exec("reset role; set role authenticated; select set_config('request.jwt.claim.sub','nonadmin',false)");
    await assert.rejects(list()); await assert.rejects(status(id,'resolved'));
    await assert.rejects(db.query('select * from public.ff_feedback_reports'));
    await db.exec("select set_config('request.jwt.claim.sub','test-admin',false)");
    const all=await list(); assert.equal(all.total,10);assert.equal(all.counts.open,10);assert.equal(all.reports.length,10);
    assert.equal((await list('all','feature',0,2)).total,9);assert.equal((await list('all','feature',0,2)).reports.length,2);
    assert.notEqual((await list('all','feature',0,2)).reports[0].id,(await list('all','feature',2,2)).reports[0].id);
    assert.equal((await list('all','bug')).reports[0].id,id);
    assert.equal((await status(id,'in_progress')).status,'in_progress');assert.equal((await list('in_progress')).total,1);
    assert.equal((await status(id,'resolved')).status,'resolved');assert.equal((await list('resolved')).total,1);
    assert.equal((await list('open')).counts.resolved,1);assert.equal((await list('open')).total,9);
    await assert.rejects(status(id,'broken')); await assert.rejects(status(randomUUID(),'open'));
    await assert.rejects(list('invalid')); await assert.rejects(list('all','all',-1));
    await assert.rejects(db.query('select * from public.ff_feedback_reports')); // admin only via guarded RPCs
    await db.exec('reset role');
    const old=randomUUID(); await db.query("insert into public.ff_feedback_reports(id,category,subject,details,created_at) values($1,'bug','Expired mock','Mock details should expire',now()-interval '181 days')",[old]);
    await db.exec('set role authenticated'); assert.equal((await list()).total,10);
    await db.exec('reset role'); assert.equal((await db.query('select count(*)::int n from public.ff_feedback_reports where id=$1',[old])).rows[0].n,0);
    console.log('SQL PASS: additive/idempotent migration; guest write-only; validation/honeypot, retry idempotency, minute/day limits, non-admin denied, admin filters/pagination/status, raw reads denied, 180-day pruning');
  } finally {await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
