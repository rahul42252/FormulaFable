const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
 const p=await b.newPage({viewport:{width:390,height:844}}),received=[],errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/rpc/ff_record_analytics_v1')){received.push({payload:r.request().postDataJSON(),headers:r.request().headers()});return r.fulfill({json:{ok:true,recorded:1}});}if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){const f=path.resolve(u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}return r.abort()});
 await p.addInitScript(()=>{try{localStorage.setItem('ff-anonymous-analytics-v1','on')}catch{}});
 await p.goto(base+'?utm_source=youtube&utm_campaign=private-test');await p.waitForTimeout(1500);assert.equal(received.length,0,'legacy on must not authorize new data');
 await p.getByRole('button',{name:'Share anonymous stats',exact:true}).click();await p.waitForTimeout(1600);
 const events=()=>received.flatMap(r=>r.payload.p_events);
 assert(events().some(e=>e.feature==='source_youtube'));assert(events().some(e=>e.feature==='cohort_new'));
 assert(!JSON.stringify(received.map(r=>r.payload)).includes('private-test'));assert(!JSON.stringify(received.map(r=>r.payload)).includes('utm_'));
 const old=received.length;await p.evaluate(()=>{const key='ff-analytics-cohort-v2',c=JSON.parse(localStorage.getItem(key));c.first=Math.floor(Date.now()/86400000)-1;localStorage.setItem(key,JSON.stringify(c))});await p.reload();await p.waitForTimeout(1500);
 assert(received.slice(old).flatMap(r=>r.payload.p_events).some(e=>e.feature==='cohort_d1'));
 const before=events().filter(e=>e.feature==='cohort_d1').length;await p.reload();await p.waitForTimeout(1500);assert.equal(events().filter(e=>e.feature==='cohort_d1').length,before);
 await p.goto(base+'android.html');await p.evaluate(()=>document.querySelectorAll('a.download').forEach(a=>a.addEventListener('click',e=>e.preventDefault())));await p.locator('a.download').first().click({noWaitAfter:true}).catch(()=>{});await p.waitForTimeout(1000);
 assert(received.some(r=>r.payload.p_platform==='download'&&r.payload.p_events.some(e=>e.feature==='apk_download')));
 await p.goto(base);await p.evaluate(()=>window.FFAnalytics.choosePreference(false));await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>localStorage.getItem('ff-analytics-cohort-v2')),null);
 const count=received.length;await p.evaluate(()=>window.FFAnalytics.feature('duel_bot_win'));await p.waitForTimeout(1500);assert.equal(received.length,count);
 assert(received.every(r=>Object.keys(r.payload).sort().join(',')==='p_device,p_events,p_platform,p_session'));
 assert.deepEqual(errors,[]);await p.close();
 const native=await b.newPage({viewport:{width:390,height:844}}),nativeCalls=[];
 await native.addInitScript(()=>{window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android'};window.FFNativeSettings={version:'1.0-rc.3'};localStorage.setItem('ff-anonymous-analytics-v2','on')});
 await native.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await native.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname.endsWith('/rpc/ff_record_analytics_v1')){nativeCalls.push(r.request().postDataJSON());return r.fulfill({json:{ok:true}})}if(u.hostname==='rahul42252.github.io'){const f=path.resolve(u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}return r.abort()});
 await native.goto(base);await native.waitForTimeout(1700);assert(nativeCalls.some(r=>r.p_platform==='android'&&r.p_events.some(e=>e.feature==='android_version_1_0_rc_3')));await native.close();
 console.log('INSIGHTS TELEMETRY PASS explicit expanded consent, no URL parameters, one local retention milestone, opt-in APK click, opt-out, native platform and version.');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
