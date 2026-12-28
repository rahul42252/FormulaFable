// Isolated PGlite SQL test. No production connection, reports, or messages.
const {PGlite}=require(process.env.PGLITE_PATH||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID,randomBytes,createHash}=require('node:crypto');
const secret=()=>randomBytes(32).toString('hex'),digest=s=>createHash('sha256').update(s,'utf8').digest('hex');
(async()=>{
 const db=new PGlite();try{
  const admin=randomUUID(),player=randomUUID(),player2=randomUUID();
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;create function public.is_formula_admin() returns boolean language sql stable security definer set search_path=pg_catalog,public as $$ select auth.uid()='${admin}'::uuid $$;insert into auth.users values('${admin}'),('${player}'),('${player2}');`);
  // Real existing notification table DDL, validator trigger and dedupe index, plus its settings table.
  const notifs=fs.readFileSync('supabase-notifications.sql','utf8');
  const extract=(a,b)=>notifs.slice(notifs.indexOf(a),notifs.indexOf(b,notifs.indexOf(a)));
  await db.exec(extract('create table if not exists public.notification_settings','alter table public.notification_settings enable row level security'));
  await db.exec(extract('create table if not exists public.notifications','create table if not exists public.notification_reads'));
  await db.exec(extract('create or replace function public.is_allowed_notification_url','-- 6. ROW LEVEL SECURITY'));
  await db.exec(fs.readFileSync('supabase-admin-feedback.sql','utf8'));
  const q=async(sql,args=[]) => (await db.query(sql,args)).rows[0].r;
  const who=async(role,id='')=>{await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);if(role)await db.exec('set role '+role);};
  const legacy=randomUUID(),oldSecret=secret();
  await who('anon');await q('select public.ff_submit_feedback_v1($1,$2,$3,$4,$5) r',[legacy,'bug','Legacy ticket','Legacy report mock details','']);
  await who(null);
  const migration=fs.readFileSync('supabase-feedback-ticket-replies.sql','utf8');await db.exec(migration);await db.exec(migration);
  const sub=async(id,s,linked=false,title='New ticket')=>q('select public.ff_submit_feedback_v2($1,$2,$3,$4,$5,$6,$7) r',[id,'bug',title,'New mock report details',digest(s),linked,'']);
  const read=(id,s)=>q('select public.ff_feedback_ticket_v1($1,$2) r',[id,s]);
  const list=()=>q('select public.ff_admin_feedback_list_v2() r');
  const thread=id=>q('select public.ff_admin_feedback_thread_v1($1) r',[id]);
  const reply=(id,rid,text)=>q('select public.ff_admin_feedback_reply_v1($1,$2,$3) r',[id,rid,text]);
  const missing={ok:false,reason:'not_found'};
  await who('anon');
  // Old reports cannot be claimed even with their original public reference and known exact text.
  await assert.rejects(q('select public.ff_submit_feedback_v2($1,$2,$3,$4,$5,$6,$7) r',[legacy,'bug','Legacy ticket','Legacy report mock details',digest(oldSecret),false,'']));
  assert.deepEqual(await read(legacy,oldSecret),missing);
  const guest=randomUUID(),gs=secret();assert.deepEqual(await sub(guest,gs),{ok:true,reference:guest,linked:false});assert.deepEqual(await sub(guest,gs),{ok:true,reference:guest,linked:false});
  await assert.rejects(sub(guest,secret())); await assert.rejects(sub(randomUUID(),gs));await assert.rejects(sub(randomUUID(),secret(),true));
  const other=randomUUID(),os=secret();await sub(other,os);
  assert.deepEqual(await read(guest,os),missing);assert.deepEqual(await read(other,gs),missing);assert.deepEqual(await read(guest,'x'),missing);assert.deepEqual(await read(randomUUID(),gs),missing);
  const view=await read(guest,gs);assert.equal(view.ticket.reference,guest);assert.deepEqual(view.replies,[]);assert(!JSON.stringify(view).includes(gs));assert(!JSON.stringify(view).includes(digest(gs)));assert(!JSON.stringify(view).includes('linked_user'));
  await assert.rejects(list());await assert.rejects(thread(guest));await assert.rejects(reply(guest,randomUUID(),'No.'));await assert.rejects(db.query('select * from public.ff_feedback_ticket_keys'));await assert.rejects(db.query('select * from public.ff_feedback_replies'));
  await who('authenticated',player);
  const linked=randomUUID(),ls=secret();assert.deepEqual(await sub(linked,ls,true),{ok:true,reference:linked,linked:true});assert.deepEqual(await sub(linked,ls,true),{ok:true,reference:linked,linked:true});
  const anonWhileSignedIn=randomUUID(),as=secret();await sub(anonWhileSignedIn,as,false);
  await assert.rejects(sub(anonWhileSignedIn,as,true));await assert.rejects(list());await assert.rejects(thread(linked));await assert.rejects(reply(linked,randomUUID(),'No.'));
  await assert.rejects(db.query('select * from public.ff_feedback_ticket_keys'));
  await who('authenticated',player2);await assert.rejects(sub(linked,ls,true));
  // The new submit endpoint and the original cached endpoint share one bounded budget.
  await who('anon');for(let i=0;i<5;i++)assert.equal((await sub(randomUUID(),secret(),false,'Cap test '+i)).ok,true);
  assert.deepEqual(await sub(randomUUID(),secret()),{ok:false,reason:'busy'});
  assert.deepEqual(await q('select public.ff_submit_feedback_v1($1,$2,$3,$4,$5) r',[randomUUID(),'bug','Capped old client','Mock details for cap','']),{ok:false,reason:'busy'});
  assert.deepEqual(await sub(guest,gs),{ok:true,reference:guest,linked:false});
  await who('authenticated',admin);
  const inbox=await list();assert.equal(inbox.reports.find(x=>x.id===legacy).tracking_enabled,false);assert.equal(inbox.reports.find(x=>x.id===linked).alerts_enabled,true);assert.equal(inbox.reports.find(x=>x.id===anonWhileSignedIn).alerts_enabled,false);assert(!JSON.stringify(inbox).includes(digest(ls)));assert(!JSON.stringify(inbox).includes(player));
  await assert.rejects(reply(legacy,randomUUID(),'No tracking.'));await assert.rejects(reply(guest,randomUUID(),'x'.repeat(1001)));
  const replyId=randomUUID(),content='Mock reply <img src=x onerror=alert(1)>.';
  const r=await reply(linked,replyId,content);assert.equal(r.reply.notified,true);assert.deepEqual(await reply(linked,replyId,content),r);await assert.rejects(reply(linked,replyId,'Changed'));await assert.rejects(reply(guest,replyId,content));
  assert.equal((await thread(linked)).replies.length,1);assert.equal((await list()).reports.find(x=>x.id===linked).reply_count,1);
  let guestReply=await reply(guest,randomUUID(),'Guest reply');assert.equal(guestReply.reply.notified,false);
  await q('select public.ff_admin_feedback_status_v1($1,$2) r',[linked,'resolved']);
  await who(null);const linkedRow=(await db.query('select encode(secret_hash,\'hex\') digest,linked_user_id from ff_feedback_ticket_keys where report_id=$1',[linked])).rows[0];assert.equal(linkedRow.digest,digest(ls));assert.equal(linkedRow.linked_user_id,player);
  const alert=(await db.query('select * from public.notifications')).rows;assert.equal(alert.length,1);assert.equal(alert[0].target_user_id,player);assert.equal(alert[0].audience,'user');assert.equal(alert[0].type,'system');assert(alert[0].body.includes(linked));assert(!alert[0].body.includes(content));assert(!JSON.stringify(alert).includes(ls));assert.equal(alert[0].action_target,null);
  // Deliberate notification failure does not lose the reply, and retry never duplicates it.
  await db.exec(`create function fail_test_notification() returns trigger language plpgsql as $$begin raise exception 'simulated notification error';end;$$;create trigger zz_fail_test_notification before insert on public.notifications for each row execute function fail_test_notification();`);
  await who('authenticated',admin);const failId=randomUUID();const failedAlert=await reply(linked,failId,'Mock reply despite failure');assert.equal(failedAlert.reply.notified,false);assert.deepEqual(await reply(linked,failId,'Mock reply despite failure'),failedAlert);assert.equal((await thread(linked)).replies.length,2);
  for(let i=0;i<9;i++)await reply(guest,randomUUID(),`Bounded reply ${i}`);await assert.rejects(reply(guest,randomUUID(),'Eleventh reply'));
  await who('anon');const pv=await read(linked,ls);assert.equal(pv.ticket.status,'resolved');assert.equal(pv.replies.length,2);assert.equal(pv.replies[0].message,content);assert(!JSON.stringify(pv).includes('notified'));assert(!JSON.stringify(pv).includes(player));
  await who(null);await db.query("update public.ff_feedback_reports set created_at=now()-interval '181 days' where id=$1",[linked]);await who('anon');assert.deepEqual(await read(linked,ls),missing);
  await who('authenticated',admin);await list();await who(null);assert.equal((await db.query('select count(*)::int n from ff_feedback_ticket_keys where report_id=$1',[linked])).rows[0].n,0);assert.equal((await db.query('select count(*)::int n from ff_feedback_replies where report_id=$1',[linked])).rows[0].n,0);
  console.log('TICKET SQL PASS: legacy isolation, atomic secret-hash v2, retry, wrong/cross-ticket denial, opt-in account-only, admin guard, targeted generic real-validator-compatible notification, notification failure retained, reply idempotency/cap, status, expiry cascade');
 }finally{await db.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
