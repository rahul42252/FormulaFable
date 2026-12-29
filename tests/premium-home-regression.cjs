const {chromium} = require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const root = process.cwd(), base = 'https://rahul42252.github.io/FormulaFable/';
const output = process.env.SCREENSHOT_DIR;
if(output) fs.mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
 try{
  for(const width of [320,390,768,1024,1440]) for(const appearance of ['light','dark']){
   const page=await browser.newPage({viewport:{width,height:900},colorScheme:appearance,reducedMotion:'reduce'});
   await page.routeWebSocket('**/*',ws=>{ws.onMessage(()=>{});}); // Never connect to live Realtime.
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
      const f=path.join(root,u.pathname.slice('/FormulaFable/'.length)||'index.html');
      if(fs.existsSync(f)&&fs.statSync(f).isFile()) return route.fulfill({path:f});
    }
    if(u.hostname.endsWith('supabase.co'))return route.fulfill({json:[]});return route.abort();
   });
   await page.goto(base);
   await page.waitForTimeout(400);
   assert.equal(await page.locator('#start-screen').isVisible(),true);
   const h1=page.locator('#home-headline');
   assert.match(await h1.innerText(),/Learn Excel/);
   assert.equal(await page.locator('#play-btn').isVisible(),true);
   assert.equal(await page.locator('#resume-btn').isVisible(),false);
   assert.equal(await page.locator('#first-play-btn').isVisible(),true);
   assert.equal(await page.locator('#first-play-btn').innerText(),'Start first challenge');
   assert.equal(await page.locator('#play-btn').innerText(),'Explore all worlds');
   assert.equal(await page.locator('#home-world-count').innerText(),'100');
   assert.equal(await page.locator('#home-level-count').innerText(),'600');
   assert.equal(await page.locator('#home-badge-count').innerText(),'50');
   const layout=await page.evaluate(()=>{
     const screen=document.querySelector('#start-screen'),b=screen.getBoundingClientRect(),ct=document.querySelector('#first-play-btn').getBoundingClientRect();
     const controls=[...screen.querySelectorAll('.start-top-right button,.home-launch-actions button,.start-actions button,.home-resource-actions button,.home-meta .ux-controls button,.home-meta .ux-controls select')].filter(el=>el.getClientRects().length);
     return {width:document.documentElement.scrollWidth,screenWidth:b.width,ctaTop:ct.top,ctaBottom:ct.bottom,controlMinimum:Math.min(...controls.map(el=>el.getBoundingClientRect().height)),overflow:controls.filter(el=>el.getBoundingClientRect().left<0||el.getBoundingClientRect().right>innerWidth+2).map(el=>el.id||el.className)}
   });
   assert.equal(layout.width,width);assert.equal(layout.screenWidth,width);assert.equal(layout.overflow.length,0);assert(layout.controlMinimum>=43,JSON.stringify(layout));assert(layout.ctaBottom<650,JSON.stringify(layout));
   assert.equal(await page.locator('#analytics-consent').isVisible(),true);
   if(output&&[390,1440].includes(width)) await page.screenshot({path:path.join(output,`home-${width}-${appearance}.png`)});
   if(width===390&&appearance==='light'){
     await page.click('#how-to-play-btn');assert.equal(await page.locator('#how-to-play-screen').isVisible(),true);
     await page.click('#how-to-play-back-btn');assert.equal(await page.locator('#start-screen').isVisible(),true);
     await page.click('#review-open');assert.equal(await page.locator('#review-dialog').isVisible(),true);
     await page.click('#review-close');assert.equal(await page.locator('#review-dialog').isVisible(),false);
     await page.click('#study-edit');assert.equal(await page.locator('#study-dialog').isVisible(),true);await page.click('#study-cancel');
     await page.click('#play-btn');assert.equal(await page.locator('#world-map-screen').isVisible(),true);
   }
   console.log('HOME PASS',width,appearance,JSON.stringify(layout));assert.deepEqual(errors,[]);
   await page.close();
  }
  for(const [width,signed] of [[390,false],[1440,true],[390,true]]){
   const page=await browser.newPage({viewport:{width,height:900},colorScheme:'light',reducedMotion:'reduce'});
   await page.routeWebSocket('**/*',ws=>{ws.onMessage(()=>{});}); // Never connect to live Realtime.
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.addInitScript(signed=>{
    localStorage.setItem('formula_quest_state_v2',JSON.stringify({levelScores:{'W1-L1':100,'W1-L2':100},highestUnlockedWorldIndex:0,lastPlayed:{worldIndex:0,levelIndex:3},currentStreak:2,bestStreak:2}));
    if(signed)localStorage.setItem('formula_quest_sb_session_v1',JSON.stringify({access_token:'mock-token',user:{id:'mock-user',email:'player@example.invalid',user_metadata:{full_name:'Alex Example',username:'Alex Example'}}}));
   },signed);
   await page.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
      const f=path.join(root,u.pathname.slice('/FormulaFable/'.length)||'index.html');
      if(fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});
    }
    if(u.hostname.endsWith('supabase.co'))return route.fulfill({json:[]});return route.abort();
   });
   await page.goto(base);await page.waitForTimeout(600);
   assert.equal(await page.locator('#resume-btn').isVisible(),true);
   assert.equal(await page.locator('#first-play-btn').isVisible(),false);
   assert.match(await page.locator('#resume-btn').innerText(),/Continue playing/);
   assert.match(await page.locator('#resume-btn').innerText(),/World 1 · Level 4/);
   assert.equal(await page.locator('#play-btn').innerText(),'Explore all worlds');
   assert.equal(await page.locator('#start-screen .auth-user-pill').isVisible(),signed);
   assert.equal(await page.locator('#open-auth-btn').isVisible(),!signed);
   if(signed){assert.match(await page.locator('#start-screen .auth-user-name').innerText(),/Alex Example/);}
   if(output)await page.screenshot({path:path.join(output,`home-resume-${width}-${signed?'signed':'guest'}.png`)});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
   await page.click('#resume-btn');assert.equal(await page.locator('#game-screen').isVisible(),true);
   assert.deepEqual(errors,[]);console.log('RESUME PASS',width,signed);await page.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
