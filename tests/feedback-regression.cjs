// Mock all network calls: no real report or admin changes are made.
const {chromium} = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.cwd(), base = 'https://rahul42252.github.io/FormulaFable/';
function localFile(r, u) {
  if (u.hostname !== 'rahul42252.github.io' || !u.pathname.startsWith('/FormulaFable/')) return false;
  const f = path.join(root, u.pathname.slice('/FormulaFable/'.length) || 'index.html');
  if (!fs.existsSync(f) || !fs.statSync(f).isFile()) return false;
  return r.fulfill({path:f});
}
(async()=>{
  const browser = await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
  try {
    for(const width of [320,390,1366]) {
      const p=await browser.newPage({viewport:{width,height:900}});const requests=[],errs=[];
      p.on('pageerror',e=>errs.push(e.message));
      if(width===390) await p.addInitScript(()=>localStorage.setItem('ff-ui:theme','dark'));
      await p.route('**/*',r=>{
        const u=new URL(r.request().url());
        if(u.pathname.endsWith('/rpc/ff_submit_feedback_v2')){
          const data=r.request().postDataJSON();requests.push({data,headers:r.request().headers()});
          return requests.length===1?(width===390?r.fulfill({json:{ok:false,reason:'busy'}}):r.fulfill({status:503,json:{ok:false}})):r.fulfill({json:{ok:true,reference:data.p_request_id,linked:data.p_link_account}});
        }
        const local=localFile(r,u);if(local)return local;
        if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});
        return r.abort();
      });
      await p.goto(base,{waitUntil:'domcontentloaded'});
      await p.waitForTimeout(400);
      assert.equal(requests.length,0);
      await p.locator('#feedback-fab').click();
      await p.locator('#ff-report-dialog').waitFor({state:'visible'});
      assert(await p.locator('#ff-report-dialog a[href="https://forms.gle/e9k3Tpp6qdzx6zwF9"]').isVisible());
      assert(await p.locator('#ff-report-dialog a[href="mailto:formulafable@gmail.com"]').isVisible());
      assert.equal(requests.length,0);
      await p.locator('#ff-report-send').click();
      assert.match(await p.locator('#ff-report-status').innerText(),/choose a category/i);
      assert.equal(requests.length,0);
      await p.locator('#ff-report-category').selectOption('challenge');
      await p.locator('#ff-report-subject').fill('Mock report title');
      await p.locator('#ff-report-details').fill('Mock report details, expected answer differs.');
      await p.locator('#ff-report-send').click();
      await p.waitForFunction(()=>/could not be confirmed|inbox is busy/.test(document.querySelector('#ff-report-status').textContent));
      assert.match(await p.locator('#ff-report-status').innerText(),/original feedback form/);
      assert.equal(await p.locator('#ff-report-details').inputValue(),'Mock report details, expected answer differs.');
      await p.locator('#ff-report-send').click();
      await p.waitForFunction(()=>document.querySelector('#ff-report-status').textContent.includes('Reference:'));
      assert.equal(requests.length,2);assert.deepEqual(requests[0].data,requests[1].data);
      assert.deepEqual(Object.keys(requests[0].data).sort(),['p_category','p_details','p_link_account','p_request_id','p_secret_hash','p_subject','p_website']);
      assert.equal(requests[0].headers.authorization,`Bearer ${requests[0].headers.apikey}`);
      assert.equal(await p.locator('#ff-report-details').inputValue(),'');
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      await p.locator('#ff-report-close').click();
      assert.equal(await p.locator('#ff-report-dialog').isVisible(),false);
      // Existing contact support remains exposed and its email fields remain unchanged.
      assert.equal(await p.locator('#footer-contact-support-btn').count(),1);
      assert.equal(await p.locator('#support-email-input').count(),1);
      assert.deepEqual(errs,[]);
      console.log('PLAYER PASS',width,'explicit submit only; validation; original form + support fallback; response retry idempotency; minimal anonymous payload; no overflow'); await p.close();
    }
    for(const width of [320,390,1366]){
      const p=await browser.newPage({viewport:{width,height:900}});const calls=[],updates=[],errs=[];
      p.on('pageerror',e=>errs.push(e.message));
      if(width===390) await p.addInitScript(()=>localStorage.setItem('ff-ui:theme','dark'));
      const report={id:'00000000-0000-4000-8000-000000000aaa',category:'bug',subject:'<img src=x onerror=alert(1)> Mock report',details:'<script>alert(1)</script> Mock details',status:'open',created_at:'2026-12-28T10:00:00Z',updated_at:'2026-12-28T10:00:00Z'};
      await p.addInitScript(()=>sessionStorage.setItem('formula_fable_admin_session_v1',JSON.stringify({mode:'supabase',accessToken:'mock-admin',user:{id:'test',email:'qa@example.invalid',role:'superadmin'}})));
      await p.route('**/*',r=>{
        const u=new URL(r.request().url());
        const local=localFile(r,u);if(local)return local;
        if(u.pathname.endsWith('/rpc/ff_admin_feedback_list_v2')){
          const body=r.request().postDataJSON();calls.push(body);assert.equal(r.request().headers().authorization,'Bearer mock-admin');
          const matches=(body.p_status==='all'||body.p_status===report.status)&&(body.p_category==='all'||body.p_category===report.category);
          const rows=matches?[{...report}]:[];
          return r.fulfill({json:{counts:{open:report.status==='open'?1:0,in_progress:report.status==='in_progress'?1:0,resolved:report.status==='resolved'?1:0},total:rows.length,reports:rows}});
        }
        if(u.pathname.endsWith('/rpc/ff_admin_feedback_status_v1')){
          const body=r.request().postDataJSON();updates.push(body);assert.equal(r.request().headers().authorization,'Bearer mock-admin');
          report.status=body.p_status;
          return r.fulfill({json:{ok:true,status:report.status}});
        }
        if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});
        return r.abort();
      });
      await p.goto(base+'admin.html',{waitUntil:'domcontentloaded'});
      assert.equal(calls.length,0);await p.locator('[data-tab="feedback"]').click();
      await p.locator('.af-report').waitFor({state:'visible'});
      assert.equal(await p.locator('#af-count-open').innerText(),'1');
      assert.equal(await p.locator('.af-report h3').innerText(),report.subject);
      assert.equal(await p.locator('.af-report img,.af-report script').count(),0);
      await p.locator('.af-report summary').click();
      assert.equal(await p.locator('.af-report .af-details p').innerText(),report.details);
      await p.locator('.af-report select').selectOption('in_progress');await p.getByRole('button',{name:'Save status'}).click();
      await p.waitForFunction(()=>document.querySelector('#af-count-in_progress').textContent==='1');
      assert.equal(updates[0].p_status,'in_progress');
      await p.locator('.af-report select').selectOption('resolved');await p.getByRole('button',{name:'Save status'}).click();
      await p.waitForFunction(()=>document.querySelector('#af-count-resolved').textContent==='1');
      assert.equal(updates[1].p_status,'resolved');
      await p.locator('#af-status-filter').selectOption('open');
      await p.waitForFunction(()=>document.querySelector('#af-list').textContent.includes('No reports match'));
      await p.locator('#af-status-filter').selectOption('all');await p.locator('.af-report').waitFor({state:'visible'});
      await p.locator('#af-category-filter').selectOption('feature');
      await p.waitForFunction(()=>document.querySelector('#af-list').textContent.includes('No reports match'));
      await p.locator('#af-category-filter').selectOption('all');await p.locator('.af-report').waitFor({state:'visible'});
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      await p.locator('#admin-logout-btn').click();assert.equal(await p.locator('.af-report').count(),0);
      assert.deepEqual(errs,[]);
      console.log('ADMIN PASS',width,'private mock read; safe rendering; statuses and filters; logout clears report data; no overflow'); await p.close();
    }
    const p=await browser.newPage();let exposures=0;await p.route('**/*',r=>{const u=new URL(r.request().url());const local=localFile(r,u);if(local)return local;if(u.pathname.includes('ff_admin_feedback'))exposures++;return r.abort();});
    await p.goto(base+'admin.html');assert.equal(await p.locator('[data-tab="feedback"]').isVisible(),false);assert.equal(exposures,0);await p.close();console.log('Unauthenticated admin view hidden; no report requests.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
