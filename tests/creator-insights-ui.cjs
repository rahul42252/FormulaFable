const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
 for(const width of [320,390,768,1366]){
  const p=await b.newPage({viewport:{width,height:900}}),errors=[],calls=[];
  p.on('pageerror',e=>errors.push(e.message));await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await p.addInitScript(()=>sessionStorage.setItem('formula_fable_admin_session_v1',JSON.stringify({mode:'supabase',accessToken:'mock-admin',user:{id:'test',email:'qa@example.invalid',role:'superadmin'}})));
  await p.route('**/*',r=>{const u=new URL(r.request().url());
   if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){const f=path.resolve(u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}
   if(u.pathname.endsWith('/rpc/ff_admin_analytics_v2')){
    const days=r.request().postDataJSON().p_days;calls.push(days);
    return r.fulfill({json:{days,from:'2026-12-22',to:'2026-12-29',sessions:days===7?12:20,started:8,solving:5,repeatSolving:3,w3Started:2,w4Started:1,w4Gated:2,gated:0,savedProfiles:18,savedSolvers:15,features:[{feature:'campaign',sessions:8},{feature:'source_youtube',sessions:3}],levels:[{world:1,level:1,starts:8,solves:4,misses:3,hints:1},{world:2,level:1,starts:6,solves:5,misses:4,hints:5}],history:[],daily:[{day:'2026-12-28',sessions:7,solving:3},{day:'2026-12-29',sessions:5,solving:2}],platforms:[{label:'android',sessions:3},{label:'itch',sessions:9}],devices:[{label:'phone',sessions:8}],insights:{version:2,sources:[{label:'source_youtube',sessions:3}],versionMix:[{label:'android_version_1_0_rc_3',sessions:3}],detailEvents:{apk_download:4,quick_search:5,quick_cancel:1,duel_bot_start:4,duel_bot_end:3,duel_bot_win:2,wait_8_10:3},hours:Array.from({length:24},(_,hour)=>({hour,sessions:hour===11?12:0})),signups:[{day:'2026-12-28',signups:2},{day:'2026-12-29',signups:1}],retention:[{milestone:1,eligible:10,returned:4},{milestone:7,eligible:5,returned:2},{milestone:30,eligible:0,returned:0}],profileCountries:[{label:'IN',profiles:5}],registeredHuman:{human:2,both_finished:1},registeredBot:{matches:4,wins:3},previousWeek:6}}});
   }
   if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort();
  });
  await p.goto(base+'admin.html');await p.click('[data-tab="creator-analytics"]');await p.locator('#ca-body').waitFor({state:'visible'});
  assert.match(await p.locator('#cai-summary').innerText(),/\+100%/);
  assert.match(await p.locator('#cai-retention').innerText(),/40.0%/);
  assert.match(await p.locator('#cai-sources').innerText(),/YouTube/);
  assert.match(await p.locator('#cai-android').innerText(),/1.0-rc.3/);
  assert.match(await p.locator('#cai-country').innerText(),/India/);
  assert.equal(await p.locator('#cai-hours rect').count(),24);
  await p.locator('#cai-hours rect').nth(11).focus();assert.match(await p.locator('#cai-hour-detail').innerText(),/11:00 UTC · 12 sessions/i);
  await p.selectOption('#cai-trend-select','signups');await p.locator('#cai-trend circle').first().focus();assert.match(await p.locator('#cai-trend-detail').innerText(),/2 registrations/i);
  await p.selectOption('#cai-level-sort','hint');assert.match(await p.locator('#ca-levels tr').first().innerText(),/W2/);
  await p.selectOption('#ca-world','1');assert.equal(await p.locator('#ca-levels tr').count(),1);
  await p.selectOption('#ca-days','30');await p.waitForFunction(()=>document.getElementById('cai-period').textContent==='30-day view');assert.deepEqual(calls,[7,30]);
  for(const theme of ['light','dark']){await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);if(width===390||width===1366)await p.locator('#tab-creator-analytics').screenshot({path:'/private/tmp/ff-analytics-insights-'+width+'-'+theme+'.png'});}
  assert.deepEqual(errors,[]);await p.close();console.log('INSIGHTS UI PASS',width,'interactive trend/hour, dynamic dates/world/sort, dark/light, no overflow');
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
