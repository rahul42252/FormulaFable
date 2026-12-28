// Browser test mocks every network request and admin/player record. No external writes or messages.
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const root=process.cwd(),base='https://rahul42252.github.io/FormulaFable/';
const publicId='00000000-0000-4000-8000-000000000abc';
const mockText='<img src=x onerror=alert(1)> <script>alert(1)</script> Mock plain reply';
const ts='2026-12-28T10:00:00Z';
const localFile=(r,u)=>{if(u.hostname!=='rahul42252.github.io'||!u.pathname.startsWith('/FormulaFable/'))return false;const f=path.join(root,u.pathname.slice('/FormulaFable/'.length)||'index.html');return fs.existsSync(f)&&fs.statSync(f).isFile()?r.fulfill({path:f}):false;};
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
 for(const width of [320,390,1366]) {
  const p=await browser.newPage({viewport:{width,height:900}});const sent=[],errs=[];let trackingLink,secret,ref;
  p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copiedTicket=text;}}}));
  await p.route('**/*',r=>{const u=new URL(r.request().url());const local=localFile(r,u);if(local)return local;
    if(u.pathname.endsWith('/rpc/ff_submit_feedback_v2')){const body=r.request().postDataJSON(); sent.push({body,headers:r.request().headers(),url:r.request().url()});return sent.length===1?r.fulfill({status:503,json:{}}):r.fulfill({json:{ok:true,reference:body.p_request_id,linked:body.p_link_account}});}
    if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort();});
  await p.goto(base);assert.equal(sent.length,0);
  if(width!==320)await p.evaluate(()=>{window.FormulaQuestCloudLB.getCurrentUser=()=>({id:'mock-only-user'});window.FormulaQuestCloudLB.getAccessToken=()=> 'mock-only-jwt';});
  await p.click('#feedback-fab');await p.locator('#ff-report-dialog').waitFor({state:'visible'});
  assert.equal(await p.locator('#ff-report-link-wrap').isVisible(),width!==320);assert.equal(await p.locator('#ff-report-link-account').isChecked(),false);
  if(width===390)await p.locator('#ff-report-link-account').check();
  await p.fill('#ff-report-subject','Mock title');await p.fill('#ff-report-details','Mock feedback details deliberately fictional.');await p.click('#ff-report-send');
  await p.waitForFunction(()=>document.querySelector('#ff-report-status').textContent.includes('could not be confirmed'));
  await p.click('#ff-report-send');await p.locator('#ff-report-ticket-actions').waitFor({state:'visible'});
  assert.equal(sent.length,2);assert.deepEqual(sent[0].body,sent[1].body);assert.equal(sent[0].body.p_link_account,width===390);
  assert.equal(sent[0].headers.authorization,`Bearer ${width===390?'mock-only-jwt':sent[0].headers.apikey}`);
  assert.equal('p_access_secret' in sent[0].body,false);assert.equal('p_linked_user' in sent[0].body,false);
  assert(!JSON.stringify(sent[0].body).includes('mock-only-user'));
  await p.click('#ff-report-copy-link');trackingLink=await p.evaluate(()=>window.__copiedTicket);
  assert.match(trackingLink,/^https:\/\/rahul42252.github.io\/FormulaFable\/feedback-ticket\.html#[0-9a-f-]{36}\.[0-9a-f]{64}$/);
  [ref,secret]=new URL(trackingLink).hash.slice(1).split('.');assert.equal(ref,sent[0].body.p_request_id);assert.equal(createHash('sha256').update(secret).digest('hex'),sent[0].body.p_secret_hash);
  assert(!JSON.stringify(sent).includes(secret));assert(!((await p.content()).includes(secret)));assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes(window.__copiedTicket)),false);
  await p.close();
  // Standalone viewer: no SDK or outside requests, no secret in URL/referer, only private POST.
  const t=await browser.newPage({viewport:{width,height:900}});const requests=[],errors=[];t.on('pageerror',e=>errors.push(e.message));
  await t.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copiedTicket=text;}}}));
  await t.route('**/*',r=>{const u=new URL(r.request().url());requests.push({url:r.request().url(),headers:r.request().headers(),body:r.request().postData(),method:r.request().method()});const local=localFile(r,u);if(local)return local;
    if(u.pathname.endsWith('/rpc/ff_feedback_ticket_v1')){const body=r.request().postDataJSON();assert.deepEqual(body,{p_report_id:ref,p_access_secret:secret});return r.fulfill({json:{ok:true,ticket:{reference:ref,category:'bug',subject:'<script>Mock title</script>',details:'Mock original',status:'resolved',created_at:ts,updated_at:ts,expires_at:'2027-06-26T10:00:00Z'},replies:[{message:mockText,created_at:ts}]}});}
    return r.abort();});
  await t.goto(trackingLink);await t.locator('#ticket-content').waitFor({state:'visible'});
  assert.equal(new URL(t.url()).hash,'');assert.equal(new URL(t.url()).search,'');assert.equal(await t.locator('#ticket-state').innerText(),'Resolved');assert.equal(await t.locator('.reply .message').innerText(),mockText);assert.equal(await t.locator('.reply img,.reply script').count(),0);
  assert.equal(await t.locator('script').count(),1);assert.equal(await t.evaluate(()=>document.documentElement.scrollWidth),width);
  for(const req of requests){assert(!req.url.includes(secret));assert(!(req.headers.referer||'').includes(secret));if(req.body?.includes(secret)) assert(req.url.endsWith('/rpc/ff_feedback_ticket_v1')&&req.method==='POST');assert(['rahul42252.github.io','tcxnzzggcytocposhvje.supabase.co'].includes(new URL(req.url).hostname));}
  assert.equal(requests.filter(r=>r.url.endsWith('/rpc/ff_feedback_ticket_v1')).length,1);
  await t.click('#ticket-copy');assert.equal(await t.evaluate(()=>window.__copiedTicket),trackingLink);
  await t.click('#ticket-refresh');await t.waitForFunction(()=>document.querySelector('#ticket-status').textContent==='Ticket up to date.');
  assert.equal(requests.filter(r=>r.url.endsWith('/rpc/ff_feedback_ticket_v1')).length,2);assert.equal(await t.evaluate(()=>JSON.stringify(localStorage).includes(window.__copiedTicket)||JSON.stringify(sessionStorage).includes(window.__copiedTicket)),false);assert.deepEqual(errors,[]);
  await t.close();assert.deepEqual(errs,[]);console.log('PLAYER/TRACKER PASS',width,'guest or signed-in unchecked/opt-in; idempotent hash only; copy private link; fragment cleared; only intended POST secret; status/replies; safe text');
 }
 for(const width of [320,390,1366]){
  const p=await browser.newPage({viewport:{width,height:900}});const sends=[],errs=[];let replies=[];
  p.on('pageerror',e=>errs.push(e.message));await p.addInitScript(()=>sessionStorage.setItem('formula_fable_admin_session_v1',JSON.stringify({mode:'supabase',accessToken:'mock-admin',user:{id:'test',email:'qa@example.invalid',role:'superadmin'}})));
  const report={id:publicId,category:'bug',subject:'Mock new report',details:'Mock details',status:'open',created_at:ts,updated_at:ts,tracking_enabled:true,alerts_enabled:true,reply_count:0};
  const legacy={...report,id:'00000000-0000-4000-8000-000000000bbb',subject:'Legacy report',tracking_enabled:false,alerts_enabled:false};
  await p.route('**/*',r=>{const u=new URL(r.request().url());const local=localFile(r,u);if(local)return local;
   if(u.pathname.endsWith('/rpc/ff_admin_feedback_list_v2'))return r.fulfill({json:{counts:{open:2,in_progress:0,resolved:0},total:2,reports:[report,legacy]}});
   if(u.pathname.endsWith('/rpc/ff_admin_feedback_thread_v1')){assert.equal(r.request().postDataJSON().p_report_id,publicId);return r.fulfill({json:{ok:true,replies,alerts_enabled:true}});}
   if(u.pathname.endsWith('/rpc/ff_admin_feedback_reply_v1')){const data=r.request().postDataJSON();sends.push(data);assert.equal(r.request().headers().authorization,'Bearer mock-admin');if(sends.length===1)return r.fulfill({status:503,json:{}});const reply={id:data.p_reply_id,message:data.p_message,created_at:ts,notified:width!==390};replies=[reply];return r.fulfill({json:{ok:true,reply}});}
   if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort();});
  await p.goto(base+'admin.html');await p.click('[data-tab=feedback]');await p.locator('.af-report').first().waitFor({state:'visible'});assert.equal(await p.getByRole('button',{name:'Reply to player (0)',exact:true}).count(),1);assert.match(await p.locator('.af-report').nth(1).innerText(),/Older report/);
  await p.getByRole('button',{name:'Reply to player (0)',exact:true}).click();await p.locator('.af-reply-input').waitFor({state:'visible'});await p.locator('.af-reply-input').fill(mockText);assert.equal(sends.length,0);
  await p.getByRole('button',{name:'Preview reply',exact:true}).click();assert.equal(sends.length,0);assert.equal(await p.locator('.af-reply-preview-text').innerText(),mockText);assert.equal(await p.locator('.af-reply-preview script,.af-reply-preview img').count(),0);
  await p.getByRole('button',{name:'Send reply to player',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#af-status').textContent.includes('Could not confirm'));
  await p.getByRole('button',{name:'Send reply to player',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#af-status').textContent.includes('Reply'));
  assert.equal(sends.length,2);assert.deepEqual(sends[0],sends[1]);assert.equal(sends[0].p_message,mockText);assert.equal(await p.locator('.af-reply-entry p').innerText(),mockText);assert.equal(await p.locator('.af-reply-entry img,.af-reply-entry script').count(),0);
  assert.match(await p.locator('#af-status').innerText(),width===390?/alert was not sent/:/alert was added/);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  await p.click('#admin-logout-btn');assert.equal(await p.locator('.af-report').count(),0);assert.deepEqual(errs,[]);await p.close();console.log('ADMIN REPLY PASS',width,'legacy nonreplyable; preview does not send; explicit send only; idempotent retry; plain text; optional alert failure distinguished; logout clears');
 }
 const empty=await browser.newPage();let reads=0;await empty.route('**/*',r=>{const u=new URL(r.request().url());const local=localFile(r,u);if(local)return local;if(u.pathname.includes('ff_feedback_ticket_v1'))reads++;return r.abort();});await empty.goto(base+'feedback-ticket.html#'+publicId);await empty.waitForFunction(()=>document.querySelector('#ticket-status').textContent.includes('public reference alone'));assert.equal(reads,0);assert.equal(new URL(empty.url()).hash,'');await empty.close();console.log('Reference-only invalid tracker PASS; no remote reads.');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
