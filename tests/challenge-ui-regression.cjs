// Local mock browser: exercise actual challenge entry points and preserve game logic.
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),base='https://rahul42252.github.io/FormulaFable/';
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
 for(const width of [320,390,768,1000,1440])for(const theme of ((width===390||width===1440)?['light','dark']:['light'])){
  const p=await browser.newPage({viewport:{width,height:width<1000?844:900},reducedMotion:'reduce'}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await p.addInitScript(t=>{localStorage.setItem('ff-ui:theme',t);localStorage.setItem('ff-anonymous-analytics-v1','off');},theme);
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){const local=path.join(root,u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(local)&&fs.statSync(local).isFile()){if(local.endsWith('/index.html')){let html=fs.readFileSync(local,'utf8');if(!html.includes('public/ui-challenge.css'))html=html.replace('</head>','<link rel="stylesheet" href="./public/ui-challenge.css"></head>');return r.fulfill({body:html,contentType:'text/html'});}return r.fulfill({path:local});}}if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort();});
  await p.goto(base,{waitUntil:'domcontentloaded'});await p.click('#play-btn');await p.click('#map-continue-btn');await p.locator('#lesson-skip').waitFor({state:'visible',timeout:10000});
  assert(await p.locator('#lesson').isVisible());await p.click('#lesson-skip');assert(!(await p.locator('#lesson').isVisible()));
  await p.locator('#formula-input').waitFor({state:'visible'});
  assert.equal(await p.locator('#active-cell-ref').innerText(),'B6');assert.equal(await p.locator('#target-cell-ref').innerText(),'B6');assert.equal(await p.locator('#task-title').innerText(),'Total Store Sales');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  const visible=await p.evaluate(()=>{const a=document.querySelector('#formula-input').getBoundingClientRect(),b=document.querySelector('#submit-btn').getBoundingClientRect(),s=document.querySelector('#game-screen .sheet-panel').getBoundingClientRect();return{input:a.width,inputHeight:a.height,submit:b.width,submitHeight:b.height,submitBottom:b.bottom,sheet:s.width}});
  assert(visible.input>=130&&visible.inputHeight>=44&&visible.submitHeight>=44&&visible.submitBottom<=650,JSON.stringify(visible));
  if(width<1000){assert(await p.locator('#ux-mobile').isVisible());assert.match(await p.locator('#ux-mobile').innerText(),/Target B6/);assert(await p.getByRole('button',{name:'Task help',exact:true}).isVisible());}else assert.equal(await p.locator('#ux-mobile').isVisible(),false);
  const clip=await p.evaluate(()=>{const a=document.querySelector('[data-cell-id="A2"]');return [a.clientWidth,a.scrollWidth]});assert(clip[0]>=clip[1],`First store label clips: ${clip}`);
  const screenshotDir=process.env.CHALLENGE_QA_DIR;if(screenshotDir)await p.screenshot({path:path.join(screenshotDir,`challenge-${width}-${theme}.png`)});
  // All existing controls remain clickable and the mobile visual jump is read-only.
  if(width<1000){await p.getByRole('button',{name:'Task help',exact:true}).click();assert(await p.locator('#hint-btn').isVisible());await p.locator('#hint-btn').scrollIntoViewIfNeeded();await p.evaluate(()=>document.getElementById('ff-scroll-viewport').scrollTop=0);}
  await p.click('#ux-expand');assert(await p.locator('#ux-editor').isVisible());await p.fill('#ux-long','=SUM(B2:B5)');await p.click('#ux-apply');
  assert.equal(await p.locator('#formula-input').inputValue(),'=SUM(B2:B5)');await p.click('#submit-btn');
  await p.locator('#feedback-box.feedback-box--success').waitFor({state:'visible'});assert.match(await p.locator('#feedback-box').innerText(),/Correct!/);
  assert.equal(await p.locator('#total-score').innerText(),'100');
  await p.locator('#challenge-mobile-feedback.challenge-reward').waitFor({state:'visible'});
  assert.equal(await p.locator('.challenge-reward-points strong').innerText(),'+100 pts');
  assert.match(await p.locator('.challenge-reward-result').innerText(),/B6 evaluated to 1500/);
  assert.equal(await p.locator('#challenge-mobile-feedback').evaluate(e=>e.classList.contains('challenge-reward-arrive')),false);
  if(screenshotDir) await p.screenshot({path:path.join(screenshotDir,`reward-${width}-${theme}.png`)});
  if(width<1000){assert(await p.locator('#challenge-mobile-feedback').isVisible());await p.getByRole('button',{name:'View result ↓',exact:true}).click();assert(await p.locator('#next-level-btn').isVisible());}
  await p.locator('.challenge-reward-continue').click();if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip');assert.match(await p.locator('#topbar-level').innerText(),/Level 2/);assert.equal(await p.locator('#challenge-mobile-feedback').isVisible(),false);
  // Practice entry and actual offline scenario solve; setup jump still targets original controls.
  await p.click('#world-map-btn');await p.click('#map-practice-btn');
  if(await p.locator('#lesson-skip').isVisible())await p.click('#lesson-skip');await p.locator('#practice-controls').waitFor({state:'visible'});
  if(width<1000){await p.getByRole('button',{name:'Practice setup',exact:true}).click();assert(await p.locator('#practice-fn-select').isVisible());}
  const title=await p.locator('#task-title').innerText();const formula=await p.evaluate(t=>Object.values(window.OFFLINE_SCENARIOS).flat().find(x=>x.title===t)?.solution,title);assert(formula,`No offline scenario found: ${title}`);await p.locator('#formula-input').fill(formula);await p.click('#submit-btn');await p.locator('#feedback-box.feedback-box--success').waitFor({state:'visible'});assert.match(await p.locator('#feedback-box').innerText(),/Correct!/);await p.locator('#challenge-mobile-feedback.challenge-reward').waitFor({state:'visible'});assert.equal(await p.locator('.challenge-reward-points').isVisible(),false);assert.match(await p.locator('.challenge-reward-kicker').innerText(),/practice solved/i);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.deepEqual(errors,[]);console.log('CHALLENGE UI PASS',width,theme,visible,'tutorial, formula solve 100 points, mobile help/result, next level, practice setup and solve');await p.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
