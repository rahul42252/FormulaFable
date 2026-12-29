/* Keyboard and touch-target QA using the real game entrypoint, no external services. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=process.cwd(),base='http://game.test/';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
for(const width of [320,390,1366])for(const theme of ['light','dark']){
 const p=await b.newPage({viewport:{width,height:844},colorScheme:theme,reducedMotion:'reduce',hasTouch:width<700});p.setDefaultTimeout(10000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='game.test'){const file=path.join(root,u.pathname==='/'?'index.html':u.pathname);if(fs.existsSync(file)&&fs.statSync(file).isFile())return r.fulfill({path:file});}return r.abort()});
 await p.goto(base);await p.locator('#play-btn').click();await p.click('#map-continue-btn');await p.locator('#lesson-skip').waitFor();await p.click('#lesson-skip');
 const grid=p.locator('#spreadsheet-grid');const selected=p.locator('td[data-cell-id=B6]');assert.equal(await grid.locator('td[tabindex="0"]').count(),1);assert.equal(await selected.getAttribute('aria-selected'),'true');
 assert.match(await selected.getAttribute('aria-label'),/B6, answer cell, empty/);assert.equal(await selected.getAttribute('aria-readonly'),'false');
 const seeded=p.locator('td[data-cell-id=B2]');assert.match(await seeded.getAttribute('aria-label'),/B2, .+, read only/);assert.equal(await seeded.getAttribute('aria-readonly'),'true');
 await selected.focus();await p.keyboard.press('ArrowLeft');assert.equal(await p.locator('#active-cell-ref').innerText(),'A6');assert.equal(await grid.locator('td[tabindex="0"]').count(),1);
 await p.keyboard.press('Tab');assert.equal(await p.locator('#active-cell-ref').innerText(),'B6');assert.equal(await selected.getAttribute('aria-selected'),'true');
 // Escape must leave the sheet instead of trapping a keyboard user.
 await p.keyboard.press('Escape');assert.equal(await grid.evaluate(e=>e.contains(document.activeElement)),false);
 // Excel-style tab at the final cell also exits, rather than wrapping forever.
 await p.evaluate(()=>selectCell(5,9,false));await p.locator('td[data-cell-id=F10]').focus();await p.keyboard.press('Tab');assert.equal(await grid.evaluate(e=>e.contains(document.activeElement)),false);
 // Settings offers normal Tab traversal; persisted and effective.
 await p.locator('#game-screen .ffs-open').click();await p.click('[data-settings-tab=gameplay]');await p.uncheck('#ffs-excel-tab');assert.equal(await p.evaluate(()=>localStorage.getItem('ff-ui:excel-tab')),'off');await p.click('#profile-close-btn');
 await p.evaluate(()=>selectCell(1,5,false));await selected.focus();await p.keyboard.press('Tab');assert.equal(await grid.evaluate(e=>e.contains(document.activeElement)),false);
 const bounds=await p.evaluate(()=>['#formula-input','#submit-btn','#game-screen .ffs-open'].map(s=>{let r=document.querySelector(s).getBoundingClientRect();return {s,w:r.width,h:r.height,x:r.x,right:r.right}}));
 for(const v of bounds){assert(v.h>=40&&v.x>=-1&&v.right<=width+1,JSON.stringify(v))}
 await p.locator('#formula-input').fill('=SUM(B2:B5)');await p.click('#submit-btn');await p.locator('#feedback-box.feedback-box--success').waitFor();assert.equal(await p.evaluate(()=>gameState.levelScores.get('W1-L1')),100);
 assert.match(await selected.getAttribute('aria-label'),/1500|1,500/);assert.deepEqual(errors,[]);
 console.log('ACCESSIBILITY PASS',width,theme,'one grid tab stop, value and target announcements, arrows, escape, Excel and standard Tab, real solve');
 await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
