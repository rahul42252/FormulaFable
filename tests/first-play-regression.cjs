/* First campaign entry through real controls; no external network or account writes. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.cwd(),base='http://game.test/';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
try{
 for(const width of [320,390,1366])for(const colorScheme of ['light','dark']){
  const p=await b.newPage({viewport:{width,height:844},colorScheme,reducedMotion:colorScheme==='dark'?'reduce':'no-preference'});p.setDefaultTimeout(8000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='game.test'){
    const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f})
  }return r.abort()});
  await p.goto(base);
  const first=p.locator('#first-play-btn');await first.waitFor({state:'visible'});
  assert.equal(await p.locator('#play-btn').innerText(),'Explore all worlds');
  assert.equal(await p.locator('#resume-btn').isVisible(),false);
  assert.equal(await p.evaluate(()=>gameState.levelScores.size),0);
  // Map can still be explored without creating a fake saved campaign.
  await p.click('#play-btn');await p.locator('#world-map-screen').waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>Boolean(gameState.lastPlayed)),false);
  await p.click('#map-home-btn');await first.waitFor({state:'visible'});
  await first.click();await p.locator('#game-screen').waitFor({state:'visible'});
  await p.locator('#lesson-skip').waitFor({state:'visible'});
  assert.match(await p.locator('#lesson-title').innerText(),/SUM/);
  assert.equal(await p.evaluate(()=>gameState.levelScores.size),0);
  assert.equal(await p.evaluate(()=>getTotalScore()),0);
  assert.equal(await p.evaluate(()=>gameState.unlockedBadges.size),0);
  // Tutorial can be skipped; the coach is on the real worksheet, no answer prefilled.
  await p.click(colorScheme==='dark'?'#lesson-skip':'#lesson-play');
  const coach=p.locator('#first-challenge-coach');await coach.waitFor({state:'visible'});
  assert.equal(await coach.locator('li').count(),3);
  assert.equal(await p.locator('#world-select').inputValue(),'0');
  assert.equal(await p.locator('#active-cell-ref').innerText(),'B6');
  assert.equal(await p.locator('#formula-input').inputValue(),'');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  const fit=await coach.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&e.scrollWidth<=e.clientWidth+2});assert(fit,'coach must fit');
  if(process.env.FIRST_PLAY_QA_DIR)await p.locator('#game-screen .formula-bar-wrap').screenshot({path:path.join(process.env.FIRST_PLAY_QA_DIR,'coach-'+width+'-'+colorScheme+'.png')});
  if(width===320){await coach.getByRole('button',{name:'Hide guide'}).click();assert.equal(await coach.isVisible(),false)}
  // Solve actual workbook, verify points only from normal valid submission.
  await p.fill('#formula-input','=SUM(B2:B5)');await p.click('#submit-btn');
  await p.locator('#feedback-box.feedback-box--success').waitFor();
  assert.equal(await p.evaluate(()=>gameState.levelScores.get('W1-L1')),100);
  assert.equal(await p.evaluate(()=>getTotalScore()),100);
  assert.equal(await coach.isVisible(),false);
  await p.click('#next-level-btn');if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip');
  assert.equal(await p.evaluate(()=>currentLevelIndex),1);
  if(colorScheme==='dark')assert.equal(await p.evaluate(()=>challengeArrivalAnimation),null);
  assert.equal(await p.evaluate(()=>gameState.levelScores.size),1);
  await p.click('#world-map-btn');await p.click('#map-home-btn');
  assert.equal(await first.isVisible(),false);await p.locator('#resume-btn').waitFor({state:'visible'});
  assert.match(await p.locator('#resume-btn').innerText(),/World 1 · Level 2/);
  await p.reload();await p.locator('#resume-btn').waitFor({state:'visible'});assert.equal(await first.isVisible(),false);
  assert.equal(await p.evaluate(()=>gameState.levelScores.get('W1-L1')),100);
  await p.click('#resume-btn');assert.equal(await p.evaluate(()=>currentLevelIndex),1);
  assert.equal(await p.locator('#first-challenge-coach').count(),0);
  assert.deepEqual(errors,[]);
  console.log('FIRST PLAY PASS',width,colorScheme,'map choice, optional tutorial, actual formula solve, real score, returning resume');
  await p.close();
 }
 const p=await b.newPage();await p.addInitScript(()=>localStorage.setItem('ff-tutorial:v1:guest:auto','off'));
 await p.routeWebSocket('**/*',w=>w.onMessage(()=>{}));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='game.test'){
  const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f})}return r.abort()});
 await p.goto(base);await p.click('#first-play-btn');await p.locator('#first-challenge-coach').waitFor({state:'visible'});
 assert.equal(await p.locator('#lesson').isVisible(),false);assert.equal(await p.locator('#lesson-watch').isVisible(),true);
 await p.click('#lesson-watch');await p.locator('#lesson-skip').waitFor({state:'visible'});await p.click('#lesson-skip');
 await p.close();console.log('FIRST PLAY tutorial preference respected; manual tutorial still available PASS');
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
