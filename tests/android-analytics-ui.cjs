const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
try{for(const width of [320,390,1366]){
 const p=await b.newPage({viewport:{width,height:900}}),errors=[],calls=[];
 p.on('pageerror',e=>errors.push(e.message));await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await p.addInitScript(()=>sessionStorage.setItem('formula_fable_admin_session_v1',JSON.stringify({mode:'supabase',accessToken:'mock-admin',user:{id:'test',email:'qa@example.invalid',role:'superadmin'}})));
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){const f=path.join(process.cwd(),u.pathname.slice('/FormulaFable/'.length));if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}
 if(u.pathname.endsWith('/rpc/ff_admin_android_analytics_v3')){const days=r.request().postDataJSON().p_days;calls.push(days);return r.fulfill({json:{days,from:'2026-12-24',to:'2026-12-30',downloadClicks:12,features:{android_first_observed:4,android_active_day:6,android_upgrade_observed:2,android_version_1_0_rc_8:8,android_maker_xiaomi:4,android_exit_checked:4,android_exit_crash:1},daily:[{day:'2026-12-30',android:8,web:5,android_solving:4,web_solving:2}],compare:[{platform:'android',sessions:8,started:6,solved:4},{platform:'web',sessions:5,started:4,solved:2}],retention:[{milestone:1,eligible:4,returned:2},{milestone:7,eligible:0,returned:0}]}});}
 if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort();});
 await p.goto('https://rahul42252.github.io/FormulaFable/admin.html');
 await p.click('[data-tab=android-analytics]');await p.locator('#aa-body').waitFor({state:'visible'});
 assert.match(await p.locator('#aa-kpis').innerText(),/Android sessions\s+8/);assert.match(await p.locator('#aa-versions').innerText(),/1.0-rc.8/);assert.match(await p.locator('#aa-retention').innerText(),/50.0%/);
 await p.selectOption('#aa-metric','web');assert.match(await p.locator('#aa-daily').innerText(),/5/);
 await p.selectOption('#aa-days','30');await p.waitForFunction(()=>document.querySelector('#aa-refresh')&&!document.querySelector('#aa-refresh').disabled);assert.deepEqual(calls,[7,30]);
 const [download]=await Promise.all([p.waitForEvent('download'),p.click('#aa-export')]);assert.equal(download.suggestedFilename(),'formula-fable-android-analytics.csv');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.deepEqual(errors,[]);await p.close();console.log('ADMIN ANDROID PASS',width);
}}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1});
