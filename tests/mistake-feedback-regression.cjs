/* Real app UI, no live network or answer-service requests. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.FF_GAME_ROOT||process.cwd()),base='http://game.test/';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
try{
 for(const [width,theme] of [[320,'dark'],[390,'light'],[1366,'dark']]){
   const p=await b.newPage({viewport:{width,height:844},colorScheme:theme,reducedMotion:'reduce'});
   p.setDefaultTimeout(8000);const errors=[];let backend=0;
   p.on('pageerror',e=>errors.push(e.message));
   await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
   await p.route('**/*',r=>{
     const u=new URL(r.request().url());
     if(u.pathname.includes('/api/explain-mistake')){backend++;return r.abort()}
     if(u.hostname==='game.test'){const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f})}
     return r.abort()
   });
   await p.addInitScript(t=>{localStorage.setItem('ff-ui:theme',t);localStorage.setItem('ff-tutorial:v1:guest:auto','off');localStorage.setItem('ff-ui:filo','off');localStorage.setItem('formula_quest_muted','true');},theme);
   await p.goto(base);await p.click('#play-btn');
   if(await p.locator('#map-continue-btn').isVisible())await p.click('#map-continue-btn');
   if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip');
   await p.locator('#formula-input').waitFor();
   assert.equal(await p.locator('#target-cell-ref').innerText(),'B6');
   assert.equal(await p.locator('#total-score').innerText(),'0');
   const before=await p.evaluate(()=>({hints:hintsUsedCount,score:getTotalScore(),done:gameState.levelScores.size}));
   const target=()=>p.locator('[data-cell-id="B6"]').click();
   async function wrong(formula,title,explain,selectTarget=true){
      if(selectTarget)await target();
      if(formula!==null)await p.locator('#formula-input').fill(formula);
      await p.click('#submit-btn');
      await p.locator('#feedback-box.feedback-box--error').waitFor();
      const observed=await p.locator('#feedback-box').innerText();
      assert.match(observed,title,observed);
      if(width<1000)assert.match(await p.locator('#challenge-mobile-feedback').innerText(),title);
      await p.click('#explain-mistake-btn');
      assert.match(await p.locator('.mistake-explanation-box__heading').innerText(),/Formula Coach/i);
      const coach=await p.locator('#mistake-explanation-text').innerText();
      assert.match(coach,explain,coach);
      assert(!/1500|=SUM\(B2:B5\)/.test(observed+' '+coach),'coach revealed the target answer');
      assert.deepEqual(await p.evaluate(()=>({hints:hintsUsedCount,score:getTotalScore(),done:gameState.levelScores.size})),before);
      assert.equal(await p.locator('#submit-btn').isDisabled(),false);
   }
   await p.locator('[data-cell-id="C6"]').click();
   await wrong('=10',/selected cell/,/specific target cell/,false);
   await p.locator('[data-cell-id="B2"]').click();
   await wrong(null,/selected cell/,/specific target cell/,false);
   await wrong('123',/start with an Excel formula/,/equals sign/);
   await wrong('=SUM(B2:B4)',/input range/,/range differs/);
   await wrong('=AVERAGE(B2:B5)',/function calculates/,/valid Excel formula/);
   await wrong('=SUMM(B2:B5)',/name was not recognized/,/#NAME\?/);
   await wrong('=B2/0',/divisor/,/#DIV\/0!/);
   await wrong('=SUM(B2:B5',/parentheses/,/opening|missing|extra parenthesis/);
   await wrong('=B6+1',/circular references/,/circular dependency/);
   await wrong('="wrong"',/result type/,/different kind of result/);
   if(process.env.MISTAKE_QA_DIR)await p.locator('#mistake-explanation-box').screenshot({path:path.join(process.env.MISTAKE_QA_DIR,'formula-coach-'+width+'-'+theme+'.png')});
   await target();await p.locator('#formula-input').fill('=SUM(B2:B5)');await p.click('#submit-btn');
   await p.locator('#feedback-box.feedback-box--success').waitFor();
   assert.equal(await p.locator('#total-score').innerText(),'100','diagnostics changed scoring');
   assert.equal(await p.locator('#mistake-explanation-box').isVisible(),false);
   assert.equal(await p.locator('#mistake-actions').isVisible(),false);

   // Guest practice interactive rule: identify mismatched controls, never reveal values.
   await p.click('#world-map-btn');await p.click('#map-practice-btn');
   if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip');
   await p.selectOption('#practice-fn-select','CONDITIONAL_FORMAT');
   await p.locator('#cf-operator-select').waitFor();
   await p.click('#submit-btn');await p.locator('#feedback-box.feedback-box--error').waitFor();
   const rule=await p.locator('#feedback-box').innerText();
   assert.match(rule,/review your rule/i);assert.match(rule,/threshold/);
   assert(!/threshold \(|expected|fill color \(/i.test(rule));
   await p.click('#explain-mistake-btn');assert.match(await p.locator('#mistake-explanation-text').innerText(),/Conditional formatting/);
   assert(!/equals sign/i.test(await p.locator('#mistake-explanation-text').innerText()));
   await p.selectOption('#practice-fn-select','DATA_VALIDATION');
   await p.locator('#dv-allow-select').waitFor();
   await p.click('#submit-btn');assert.match(await p.locator('#feedback-box').innerText(),/rule type|source items/);
   await p.click('#explain-mistake-btn');
   assert.match(await p.locator('#mistake-explanation-text').innerText(),/Data validation/);
   assert(!/exact comma-separated items:/i.test(await p.locator('#feedback-box').innerText()));
   await p.selectOption('#practice-fn-select','PIVOT_TABLE');await p.locator('.pivot-zone').first().waitFor();
   await p.click('#submit-btn');assert.match(await p.locator('#feedback-box').innerText(),/Pivot layout/);
   await p.click('#explain-mistake-btn');assert.match(await p.locator('#mistake-explanation-text').innerText(),/Rows and columns/);
   await p.selectOption('#practice-fn-select','CHART_PICKER');await p.locator('.choice-card').first().waitFor();
   await p.click('#submit-btn');assert.match(await p.locator('#feedback-box').innerText(),/choose an option/);
   await p.click('#explain-mistake-btn');assert.match(await p.locator('#mistake-explanation-text').innerText(),/select one available action/);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   assert.equal(backend,0,'coach contacted explanation backend');
   assert.deepEqual(errors,[]);
   console.log('MISTAKE COACH PASS',width,theme,'real guest campaign syntax/ranges/errors/types, unchanged score, safe interactive feedback, no network');
   await p.close();
 }
 // The public duel entry creates a match with a virtual clock; a wrong
 // response must not show the coach, a hidden answer or enhanced clues.
 const p=await b.newPage({viewport:{width:390,height:844},colorScheme:'dark',reducedMotion:'reduce'});
 await p.clock.install();await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='game.test'){const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f})}return r.abort()});
 await p.goto(base);await p.click('#home-online-btn');await p.click('#mp-quick-btn');
 await p.clock.runFor(15500);
 await p.waitForFunction(()=>mpRun?.isBotPractice&&!mpRun.introPending);
 await p.locator('#formula-input').fill('=1/0');await p.click('#submit-btn');
 await p.locator('#feedback-box.feedback-box--error').waitFor();
 assert.match(await p.locator('#feedback-box').innerText(),/Not quite, try again/);
 assert.equal(await p.locator('#mistake-actions').isVisible(),false);
 assert.equal(await p.locator('#mistake-explanation-box').isVisible(),false);
 await p.evaluate(()=>handleExplainMistake());assert.equal(await p.locator('#mistake-explanation-box').isVisible(),false);
 assert.equal(await p.evaluate(()=>mpRun.totalScore),0);
 console.log('COMPETITIVE PASS real bot-duel wrong answer; no coach, score/round unchanged');
 await p.close();
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
