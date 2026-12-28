const { chromium } = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = process.cwd();
const base = 'https://rahul42252.github.io/FormulaFable/';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--disable-background-networking', '--disable-sync'] });
  try {
    const guest = await browser.newPage();
    await guest.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = path.join(root, url.pathname.replace('/FormulaFable/', ''));
      if (url.hostname === 'rahul42252.github.io' && fs.existsSync(file) && fs.statSync(file).isFile()) return route.fulfill({ path: file });
      return route.abort();
    });
    await guest.goto(base + 'admin.html');
    assert.equal(await guest.locator('[data-tab="system-health"]').isVisible(), false);
    await guest.close();
    for (const width of [320, 390, 1366]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      let requests = [], failing = false, pending = false, errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        sessionStorage.setItem('formula_fable_admin_session_v1', JSON.stringify({ mode:'supabase', accessToken:'mock-admin', user:{ id:'test', email:'qa@example.invalid', role:'superadmin' } }));
        window.__healthWs = [];
        window.__healthFailure = false;
        window.WebSocket = class {
          constructor() { this.readyState = 0; setTimeout(() => { if (window.__healthFailure) this.onerror?.(); else { this.readyState = 1; this.onopen?.(); } }, 5); }
          send(data) { window.__healthWs.push(JSON.parse(data)); setTimeout(() => this.onmessage?.({ data: JSON.stringify({topic:'phoenix',event:'phx_reply',payload:{status:'ok'},ref:'admin-health'}) }),5); }
          close() { this.readyState = 3; window.__healthWs.push('closed'); }
        };
      });
      await page.route('**/*', route => {
        const req = route.request(), url = new URL(req.url());
        if (url.hostname === 'rahul42252.github.io' && url.pathname.startsWith('/FormulaFable/')) {
          if (url.searchParams.has('health-check')) { requests.push(req.method() + ' pages'); return failing ? route.abort() : route.fulfill({ contentType:'text/html',body:'<button id="play-btn">Play</button><script src="./app.js?v=76"></script>' }); }
          const file = path.join(root,url.pathname.slice('/FormulaFable/'.length)||'index.html');
          if(fs.existsSync(file)&&fs.statSync(file).isFile()) return route.fulfill({path:file});
        }
        if (url.hostname === 'api.github.com') {
          requests.push(req.method() + ' workflows');
          assert.equal(req.headers()['authorization'], undefined);
          return route.fulfill({ status: failing ? 403 : 200, json: { workflow_runs: [
            {name:'pages build and deployment',head_branch:'main',head_sha:'123456789123456789',updated_at:'2026-12-28T15:00:00Z',status:pending?'in_progress':'completed',conclusion:pending?null:'success'},
            {name:'Deploy Formula Fable to itch.io',head_branch:'main',head_sha:'987654321987654321',status:'completed',conclusion:pending?'failure':'success'},
          ] } });
        }
        if(url.hostname.endsWith('supabase.co')) {
          if (url.pathname.endsWith('/auth/v1/settings')) {
            requests.push(req.method()+' auth');
            assert.notEqual(req.headers().authorization,'Bearer mock-admin');
            return route.fulfill({status:failing?503:200,json:{external:{email:true}}});
          }
          if(url.pathname.endsWith('/rest/v1/app_config') && url.searchParams.get('select')==='id') {
            requests.push(req.method()+' database');
            assert.notEqual(req.headers().authorization,'Bearer mock-admin');
            return route.fulfill({status:200,json:failing?[]:[{id:'global'}]});
          }
          return route.fulfill({json:[]});
        }
        return route.abort();
      });
      await page.goto(base+'admin.html');
      await page.click('[data-tab="system-health"]');
      assert.equal(await page.locator('[data-health-probe][data-state="idle"]').count(),6);
      assert.equal(requests.length,0,'no probes just by opening tab');
      await page.click('#health-check-btn');
      await page.waitForFunction(() => document.getElementById('health-summary').textContent.includes('6 healthy'));
      assert.deepEqual(requests.slice().sort(), ['GET auth','GET database','GET pages','GET workflows']);
      assert.equal(await page.locator('[data-health-probe][data-state="ok"]').count(),6);
      assert.match(await page.locator('[data-health-probe="pages"]').innerText(),/app\.js v76/);
      assert.deepEqual(await page.evaluate(()=>window.__healthWs), [{topic:'phoenix',event:'heartbeat',payload:{},ref:'admin-health'},'closed']);
      await page.locator('.ff-theme').last().selectOption('dark');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      await page.waitForTimeout(200);
      assert.equal(requests.length,4,'no background polling');
      if(width===390){
        failing=true; await page.evaluate(()=>window.__healthFailure=true);
        await page.click('#health-check-btn');
        await page.waitForFunction(()=>document.getElementById('health-summary').textContent.includes('2 failed · 4 unverified'));
        assert.equal(await page.locator('[data-health-probe="auth"]').getAttribute('data-state'),'fail');
        assert.equal(await page.locator('[data-health-probe="database"]').getAttribute('data-state'),'fail');
        assert.equal(await page.locator('[data-health-probe="realtime"]').getAttribute('data-state'),'unknown');
        assert.equal(await page.locator('[data-health-probe="pages-release"]').getAttribute('data-state'),'unknown');
        assert.equal(await page.locator('[data-health-probe="itch-release"]').getAttribute('data-state'),'unknown');
        assert.equal(await page.locator('#health-check-btn').isEnabled(),true);
        failing=false; pending=true; await page.evaluate(()=>window.__healthFailure=false);
        await page.click('#health-check-btn');
        await page.waitForFunction(()=>document.getElementById('health-summary').textContent.includes('1 in progress'));
        assert.equal(await page.locator('[data-health-probe="pages-release"]').getAttribute('data-state'),'pending');
        assert.equal(await page.locator('[data-health-probe="itch-release"]').getAttribute('data-state'),'fail');
      }
      assert.deepEqual(errors,[]);
      console.log('ADMIN HEALTH PASS',width);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error=>{ console.error(error); process.exitCode=1; });
