/* Mocked browser regression only, no network requests or real player data.
   PLAYWRIGHT_CORE_PATH=/path/to/playwright-core node tests/config-history-regression.cjs */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),base='https://rahul42252.github.io/FormulaFable/';
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
  try {
    for(const [width,mode] of [[320,'supabase'],[390,'supabase'],[1366,'express']]){
      const p=await browser.newPage({viewport:{width,height:900}}),errors=[],writes=[];
      p.on('pageerror',e=>errors.push(e.message));
      await p.addInitScript(mode=>sessionStorage.setItem('formula_fable_admin_session_v1',JSON.stringify({mode,token:'mock-express-admin',accessToken:'mock-supabase-admin',user:{id:'mock-id',email:'qa@example.invalid',role:'superadmin'}})),mode);
      const before={announcementBanner:'<img src=x onerror="window.historyAttack=true">',features:{campaign:true},levelOverrides:{'1-1':{title:'Original'}}};
      const after={...before,announcementBanner:'New banner',levelOverrides:{'1-1':{title:'Modified'}}};
      let cfg=after,revision='2026-12-28T16:00:00.123456+00:00',entries=[{id:1,changed_at:revision,actor_id:'mock-admin-123',action:'save',restored_from:null,changed_keys:['announcementBanner','levelOverrides'],restorable:true}],snapshots={1:{before,after}},forceStale=width===320;
      await p.route('**/*',async route=>{
        const url=new URL(route.request().url()), pathname=url.pathname, req=route.request(), key=pathname.split('/').pop(), express=mode==='express'&&pathname.includes('/api/admin/');
        if(pathname.endsWith('/api/public-config'))return express||mode==='express'?route.fulfill({json:{config:cfg}}):route.fulfill({status:404,body:'not found'});
        if(pathname.endsWith('/ff_admin_config_history_v1')||pathname.endsWith('/api/admin/config-history')){
          assert.match(req.headers().authorization,/mock-(supabase|express)-admin/);
          return route.fulfill({json:{entries,currentUpdatedAt:revision}});
        }
        if(pathname.endsWith('/ff_admin_config_history_preview_v1')||pathname.endsWith('/config-history/preview')){
          const payload=req.postDataJSON(),id=payload.id??payload.p_history_id;
          assert.match(req.headers().authorization,/mock-(supabase|express)-admin/);
          return route.fulfill({json:{id,...snapshots[id],currentUpdatedAt:revision,restorable:JSON.stringify(cfg)!==JSON.stringify(snapshots[id].before)}});
        }
        if(pathname.endsWith('/ff_admin_config_history_restore_v1')||pathname.endsWith('/config-history/restore')){
          const payload=req.postDataJSON(),id=payload.id??payload.p_history_id,expected=payload.expectedUpdatedAt??payload.p_expected_updated_at;
          assert.equal(expected,revision);writes.push({id,expected});assert.match(req.headers().authorization,/mock-(supabase|express)-admin/);
          if (forceStale) {forceStale=false;return route.fulfill({status:409,json:{message:'Live configuration changed after preview.',error:'Live configuration changed after preview.'}})}
          cfg=snapshots[id].before;
          revision='2026-12-28T16:01:00.111111+00:00';
          snapshots[2]={before:after,after:cfg};
          entries=[{id:2,changed_at:revision,actor_id:'mock-admin-123',action:'restore',restored_from:id,changed_keys:['announcementBanner','levelOverrides'],restorable:true},...entries];
          return route.fulfill({json:{ok:true,config:cfg,updated_at:revision}});
        }
        if(pathname.endsWith('/rest/v1/app_config'))return route.fulfill({json:[{id:'global',config:cfg,updated_at:revision}]});
        if(pathname.endsWith('/api/admin/config'))return route.fulfill({json:{ok:true,config:cfg,updated_at:revision}});
        if(url.hostname==='rahul42252.github.io'&&pathname.startsWith('/FormulaFable/')&&!express){
          const f=path.join(root,pathname.slice('/FormulaFable/'.length));
          if(fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});
        }
        if(url.hostname.endsWith('supabase.co'))return route.fulfill({json:[]});
        if(express){const responses={analytics:{metrics:{}},users:{users:[]},leaderboard:{entries:[]},social:{friendships:[],duelInvites:[],usernames:{}},chat:{messages:[]}};return route.fulfill({json:{ok:true,...(responses[key]||{})}})}
        return route.abort();
      });
      await p.goto(base+'admin.html');await p.locator('[data-tab="config-history"]').waitFor({state:'visible'});
      if(width===390)await p.locator('#admin-app-view .ff-theme').selectOption('dark');
      await p.click('[data-tab="config-history"]');await p.getByRole('button',{name:'Preview / restore'}).first().waitFor({state:'visible'});
      assert.equal(await p.locator('#history-list tr').count(),1);
      await p.getByRole('button',{name:'Preview / restore'}).first().click();
      await p.locator('#history-detail').waitFor({state:'visible'});
      assert.match(await p.locator('#history-before').textContent(),/<img src=x/);
      assert.equal(await p.locator('#history-before img').count(),0);
      assert.equal(await p.evaluate(()=>window.historyAttack),undefined);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
      p.once('dialog',d=>d.dismiss());await p.click('#history-restore');assert.equal(writes.length,0);
      p.once('dialog',d=>{assert.match(d.message(),/full live configuration/);return d.accept()});
      await p.click('#history-restore');
      if(width===320){
        await p.waitForFunction(()=>document.getElementById('history-status').textContent.includes('changed after preview'));
        assert.equal(await p.locator('#history-detail').isVisible(),false);
        assert.equal(await p.locator('#history-restore').isDisabled(),true);
        await p.click('#history-refresh');await p.getByRole('button',{name:'Preview / restore'}).first().click();await p.locator('#history-detail').waitFor({state:'visible'});
        p.once('dialog',d=>d.accept());await p.click('#history-restore');
      }
      await p.waitForFunction(()=>document.getElementById('history-status').textContent.includes('restored the configuration')||document.getElementById('history-status').textContent.includes('Restored the configuration'));
      assert.equal(await p.locator('#history-list tr').count(),2);
      assert.match(await p.locator('#history-list tr').first().innerText(),/Restored/);
      assert.equal(await p.locator('#cfg-announcement-banner').inputValue(),before.announcementBanner);
      assert.equal(await p.locator('#history-detail').isVisible(),false);
      assert.deepEqual(errors,[]);
      await p.getByRole('button',{name:'Preview / restore'}).first().click();await p.locator('#history-detail').waitFor({state:'visible'});
      await p.click('#admin-logout-btn');assert.equal(await p.locator('#history-list tr').count(),0);assert.equal(await p.locator('#history-before').textContent(),'');
      assert.equal(await p.locator('#admin-login-view').isVisible(),true);
      console.log('UI PASS',width,mode,'preview, literal text, cancel-confirm, stale handling, successful restore, refreshed controls, logout clears');
      await p.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
