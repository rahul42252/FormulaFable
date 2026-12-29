/* Isolated local learning tracker QA: real campaign submissions, device-day
   rollover and per-account rewards. External HTTP and realtime are mocked. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.cwd(),base='https://rahul42252.github.io/FormulaFable/',today='2026-12-29';
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
try{
 async function open(width,theme,signed=false,seed=false){
  const page=await browser.newPage({viewport:{width,height:900},colorScheme:theme,reducedMotion:'reduce',timezoneId:'Asia/Kolkata'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(9000);
  await page.clock.install({time:new Date('2026-12-29T09:00:00Z')});
  await page.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await page.addInitScript(({signed,seed,today})=>{
   if(signed) localStorage.setItem('formula_quest_sb_session_v1',JSON.stringify({access_token:'mock-token',user:{id:'mock-user',email:'player@example.invalid',user_metadata:{full_name:'Alex Test',username:'Alex Test'}}}));
   if(seed&&!localStorage.getItem('ff-ui:learning:guest'))localStorage.setItem('ff-ui:learning:guest',JSON.stringify({days:{[today]:{wins:0,levels:[],clean:false,correct:0,activeSeconds:295}},skills:{},seconds:295,xp:0}));
  },{signed,seed,today});
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
     const f=path.join(root,u.pathname.slice('/FormulaFable/'.length)||'index.html');
     if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
   }
   if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});
   return r.abort();
  });
  await page.goto(base);
  await page.locator('#ux-missions .ff-daily-goals').waitFor();
  return{page,errors};
 }
 const getStats=(p,key='guest')=>p.evaluate(key=>JSON.parse(localStorage.getItem('ff-ui:learning:'+key)||'null'),key);
 const fit=async p=>{const geo=await p.locator('#ux-missions').evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,inner:innerWidth,scroll:e.scrollWidth,client:e.clientWidth}});assert(geo.x>=-1&&geo.right<=geo.inner+1&&geo.scroll<=geo.client+2,JSON.stringify(geo));};
 for(const width of [320,390,1366])for(const theme of ['light','dark']){
  const {page:p,errors}=await open(width,theme,false,false);
  const card=p.locator('#ux-missions');assert.match(await card.innerText(),/Daily goals/);assert.match(await card.innerText(),/0 \/ 3 complete/);
  assert.equal(await card.getByRole('progressbar',{name:'Solve 3 different campaign levels'}).getAttribute('aria-valuenow'),'0');
  await fit(p);assert.deepEqual(errors,[]);
  if(process.env.FF_GOAL_QA_DIR)await card.screenshot({path:path.join(process.env.FF_GOAL_QA_DIR,'goal-'+width+'-'+theme+'.png')});
  console.log('DAILY GOALS LAYOUT PASS',width,theme);await p.close();
 }
 const {page:p,errors}=await open(390,'dark',false,true);
 const card=p.locator('#ux-missions');
 const campaignBar=card.getByRole('progressbar',{name:'Solve 3 different campaign levels'});
 const hintBar=card.getByRole('progressbar',{name:'Solve a campaign level without hints'});
 await p.click('#first-play-btn');await p.locator('#game-screen').waitFor({state:'visible'});
 if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip');
 // Genuine active gameplay crosses the configured five-minute target.
 await p.locator('#formula-input').focus();await p.clock.runFor(5500);
 const active=await getStats(p);assert(active.days[today].activeSeconds>=300);assert.equal(active.days[today].goalMet,true);
 const formulas=['=SUM(B2:B5)','=AVERAGE(B2:B6)','=MAX(B2:B6)-MIN(B2:B6)'];
 for(let i=0;i<formulas.length;i++){
  await p.fill('#formula-input',formulas[i]);await p.click('#submit-btn');
  await p.locator('#feedback-box.feedback-box--success').waitFor();
  const stats=await getStats(p);assert.equal(stats.days[today].levels.length,i+1);
  assert.equal(stats.xp,i===2?125:75);assert.equal(await p.evaluate(()=>getTotalScore()),100*(i+1));
  if(i<2){await p.click('#next-level-btn');if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip')}
 }
 // Duplicate event on the same level cannot re-grant XP.
 await p.evaluate(()=>window.dispatchEvent(new CustomEvent('ff:solve',{detail:{key:'W1-L3',clean:true}})));
 assert.equal((await getStats(p)).xp,125);
 await p.click('#world-map-btn');await p.click('#map-home-btn');await p.locator('#start-screen').waitFor({state:'visible'});
 assert.equal(await campaignBar.getAttribute('aria-valuenow'),'3');assert.equal(await hintBar.getAttribute('aria-valuenow'),'1');
 assert.match(await card.innerText(),/2 \/ 3 complete/);assert.match(await card.innerText(),/125 XP earned today/);
 assert.match(await p.locator('#study-time').innerText(),/Daily time goal reached/);
 assert.match(await p.locator('#goal-days').innerText(),/1-day goal streak/);
 await p.click('#ux-dashboard');assert.match(await p.locator('#ux-content .ff-daily-goals').innerText(),/125 XP earned today/);await p.click('#ux-close');
 await p.reload();await card.waitFor();assert.match(await card.innerText(),/125 XP earned today/);assert.equal((await getStats(p)).xp,125);
 // Device-local midnight rollover refreshes the home card and leaves campaign/XP unchanged.
 await p.clock.setSystemTime(new Date('2026-12-30T09:00:00Z'));await p.clock.runFor(5500);
 assert.equal(await campaignBar.getAttribute('aria-valuenow'),'0');assert.match(await card.innerText(),/0 XP earned today/);
 assert.match(await card.innerText(),/125 XP/);assert.equal(await p.evaluate(()=>getTotalScore()),300);assert.equal((await getStats(p)).xp,125);
 await fit(p);assert.deepEqual(errors,[]);console.log('DAILY GOALS 3 actual solves, 125 local XP, no duplicate award, time goal/streak, dashboard/reload/rollover PASS');
 await p.close();
 // Existing guest goal storage must not be credited to a signed-in account.
 const {page:q,errors:signedErrors}=await open(390,'light',true,true);
 assert.match(await q.locator('#ux-missions').innerText(),/0 \/ 3 complete/);
 assert.match(await q.locator('#ux-player').innerText(),/Alex Test/);
 await q.click('#first-play-btn');if(await q.locator('#lesson-skip').isVisible())await q.click('#lesson-skip');
 await q.fill('#formula-input','=SUM(B2:B5)');await q.click('#submit-btn');await q.locator('#feedback-box.feedback-box--success').waitFor();
 assert.equal((await getStats(q,'mock-user')).xp,75);assert.equal((await getStats(q,'guest')).xp,0);
 assert.equal(await q.evaluate(()=>getTotalScore()),100);assert.deepEqual(signedErrors,[]);
 console.log('DAILY GOALS signed-in local account separation and actual campaign score PASS');await q.close();
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
