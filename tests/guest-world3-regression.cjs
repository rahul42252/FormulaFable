/* Isolated mock of the browser, auth and backend; never contacts live Supabase. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/';
const mockUser={id:'00000000-0000-0000-0000-000000000123',email:'qa@example.invalid',user_metadata:{full_name:'QA Learner'}};
const mockSession={user:mockUser,access_token:'mock-token-not-live',refresh_token:'mock-refresh'};
async function setup(browser,{width,completed=11,score=100,loginGate=true,signed=false}){
  const p=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errs=[],saved=[],analytics=[];
  p.on('pageerror',e=>errs.push(e.message));
  await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await p.addInitScript(({completed,score,signed,mockSession})=>{
    const scores={};for(let i=0;i<completed;i++)scores[`W${Math.floor(i/6)+1}-L${i%6+1}`]=score;
    localStorage.setItem('formula_quest_state_v2',JSON.stringify({levelScores:scores,highestUnlockedWorldIndex:Math.floor(completed/6),lastPlayed:{worldIndex:Math.floor(completed/6),levelIndex:completed%6}}));
    if(signed)localStorage.setItem('formula_quest_sb_session_v1',JSON.stringify(mockSession));
  },{completed,score,signed,mockSession});
  await p.route('**/*',r=>{
    const u=new URL(r.request().url()), method=r.request().method();
    if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
      const f=path.join(process.cwd(),u.pathname.slice('/FormulaFable/'.length)||'index.html');
      if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
    }
    if(u.hostname.endsWith('supabase.co')){
      if(u.pathname==='/rest/v1/app_config')return r.fulfill({json:[{config:{features:{requireLoginForWorld3:loginGate},weekendEvent:{scheduleMode:'disabled'}}}]});
      if(u.pathname==='/auth/v1/token'||u.pathname==='/auth/v1/signup')return r.fulfill({json:mockSession});
      if(u.pathname==='/rest/v1/rpc/get_my_account_state')return r.fulfill({json:{ok:true,signed_in:true,account_status:'active',role:'player'}});
      if(u.pathname==='/rest/v1/profiles')return r.fulfill({json:[{id:mockUser.id,username:'QA Learner'}]});
      if(u.pathname==='/rest/v1/player_progress'&&method!=='GET'){
        saved.push(r.request().postDataJSON());return r.fulfill({status:201,body:''});
      }
      if(u.pathname.endsWith('/ff_record_analytics_v1')){analytics.push(...r.request().postDataJSON().p_events);return r.fulfill({json:{ok:true,recorded:1}})}
      return r.fulfill({json:[]});
    }
    return r.abort();
  });
  await p.goto(base);
  await p.waitForFunction(()=>document.querySelector('#play-btn').offsetWidth>0);
  return {p,errs,saved,analytics};
}
async function skipLesson(p){
  await p.waitForTimeout(100);
  if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip');
}
async function solve(p,w,l){
  await skipLesson(p);
  assert.equal(await p.locator('#world-select').inputValue(),String(w-1));
  const solution=await p.evaluate(([w,l])=>window.FORMULA_QUEST_WORLDS[w-1].levels[l-1].solution,[w,l]);
  await p.click('#ux-expand');await p.fill('#ux-long',solution);await p.click('#ux-apply');await p.click('#submit-btn');
  await p.waitForFunction(()=>document.querySelector('#feedback-box')?.classList.contains('feedback-box--success'));
}
async function signIn(p){
  await p.locator('#auth-overlay').waitFor({state:'visible'});
  await p.click('#auth-tab-login');
  await p.fill('#auth-email-input','qa@example.invalid');await p.fill('#auth-password-input','mock-password');
  await p.click('#auth-submit-btn');
  await p.locator('#auth-overlay').waitFor({state:'hidden'});
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
  try{
    for(const width of [390,1366]){
      const {p,errs,saved,analytics}=await setup(browser,{width});
      // W2's repair level must lead straight to W3 without prompting signup.
      await p.click('#analytics-consent button:first-of-type'); // opt in to mocked analytics only
      await p.click('#play-btn');await p.click('#map-continue-btn');
      await solve(p,2,6);
      await p.locator('#celebration-overlay').waitFor({state:'visible'});
      assert.equal(await p.locator('#celebration-guest-prompt').isVisible(),false);
      assert.equal(await p.locator('#task-guest-prompt').isVisible(),false);
      assert.match(await p.locator('#celebration-next-world-btn').innerText(),/World 3/);
      await p.click('#celebration-next-world-btn');
      for(let l=1;l<=6;l++){
        await solve(p,3,l);
        if(l<6){
          assert.equal(await p.locator('#auth-overlay').isVisible(),false);
          assert.equal(await p.locator('#task-guest-prompt').isVisible(),false);
          assert.equal(await p.locator('#celebration-overlay').isVisible(),false);
          await p.click('#next-level-btn');
        }
      }
      await p.locator('#celebration-overlay').waitFor({state:'visible'});
      assert.equal(await p.locator('#celebration-next-world-btn').isVisible(),false);
      assert.equal(await p.locator('#celebration-guest-prompt').isVisible(),true);
      assert.match(await p.locator('#celebration-guest-prompt-text').innerText(),/World 4/);
      assert.equal(await p.locator('#world-select option[value="3"]').isDisabled(),true);
      // User can view the map and replay all three guest worlds, but World 4 requires login.
      await p.click('#celebration-map-btn');
      const cards=p.locator('#ux-chapter-track-1 .world-card');
      assert.equal(await cards.nth(2).locator('button').innerText(),'Replay World');
      assert.equal(await cards.nth(3).locator('button').innerText(),'Login / Register to Unlock');
      await p.selectOption('#ux-jump','4');
      await cards.nth(3).locator('button').click();
      assert.match(await p.locator('#auth-context-banner').innerText(),/Worlds 1–3.*World 4/);
      assert.match(await p.locator('#auth-campaign-perk').innerText(),/Worlds 4–100/);
      await signIn(p);
      await p.waitForFunction(()=>document.querySelector('#ux-chapter-track-1 .world-card:nth-child(4) > button')?.textContent.includes('Start World 4'));
      await p.waitForTimeout(1000);
      const latest=saved.at(-1)?.progress;
      assert(latest,'guest progress must be sent to mocked cloud after sign-in');
      assert.equal(Object.keys(latest.levelScores).length,18);assert.equal(latest.highestUnlockedWorldIndex,3);
      assert.equal(latest.levelScores['W3-L6'],100);
      assert(analytics.some(x=>x.kind==='gate'&&x.world===4));
      assert(!analytics.some(x=>x.kind==='gate'&&x.world===3));
      await cards.nth(3).locator('button').click();await skipLesson(p);
      assert.equal(await p.locator('#world-select').inputValue(),'3');
      assert.deepEqual(errs,[]);
      await p.close();console.log('GUEST THREE WORLDS PASS',width,'W2→W3, six W3 levels incl repair, W4 gate and sign-in retains 18 completed challenges, actual analytics world');
    }
    // A zero-score guest still sees the W4 signup offer and persists their completion records.
    const {p,saved}=await setup(browser,{width:390,completed:17,score:0});
    await p.click('#play-btn');await p.click('#map-continue-btn');await skipLesson(p);
    await p.click('#show-solution-btn');
    await p.locator('#celebration-overlay').waitFor({state:'visible'});
    assert.equal(await p.locator('#celebration-guest-prompt').isVisible(),true);
    assert.match(await p.locator('#celebration-guest-prompt-text').innerText(),/World 4/);
    await p.click('#celebration-register-btn');await signIn(p);
    await p.locator('#next-world-btn').waitFor({state:'visible'});
    assert.match(await p.locator('#next-world-btn').innerText(),/World 4/);
    await p.waitForTimeout(500);assert.equal(Object.keys(saved.at(-1).progress.levelScores).length,18);
    await p.close();console.log('ZERO SCORE PASS guest local completion sync + immediate sheet continuation');

    // Existing admin toggle still intentionally permits guests to continue without an account.
    const override=await setup(browser,{width:390,completed:18,loginGate:false});
    await override.p.click('#play-btn');const fourth=override.p.locator('#ux-chapter-track-1 .world-card').nth(3);
    await override.p.waitForFunction(()=>document.querySelector('#ux-chapter-track-1 .world-card:nth-child(4) > button')?.textContent.includes('Start World 4'));
    assert.equal(await fourth.locator('button').innerText(),'Start World 4');
    await fourth.locator('button').click();await skipLesson(override.p);
    assert.equal(await override.p.locator('#world-select').inputValue(),'3');await override.p.close();console.log('LEGACY FLAG PASS disabling gate still permits World 4');

    // A previously registered player keeps existing unlocks and ordinary sequential progression.
    const existing=await setup(browser,{width:1366,completed:24,signed:true});
    await existing.p.click('#play-btn');
    const fifth=existing.p.locator('#ux-chapter-track-1 .world-card').nth(4);
    const sixth=existing.p.locator('#ux-chapter-track-1 .world-card').nth(5);
    assert.equal(await fifth.locator('button').innerText(),'Start World 5');
    assert.equal(await sixth.locator('button').isDisabled(),true);
    await existing.p.selectOption('#ux-jump','5');await fifth.locator('button').click();await skipLesson(existing.p);
    assert.equal(await existing.p.locator('#world-select').inputValue(),'4');
    assert.equal(Object.keys(await existing.p.evaluate(()=>JSON.parse(localStorage.getItem('formula_quest_state_v2')).levelScores)).length,24);
    await existing.p.close();console.log('REGISTERED PASS prior 24 completions and World 5 access retained, sequential World 6 lock unchanged');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
