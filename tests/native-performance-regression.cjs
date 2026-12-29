const { chromium }=require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core'), fs=require('fs'), path=require('path'),assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
 try {
 for(const [kind,width,theme] of (process.env.NATIVE_BASELINE_WWW?[['baseline',390,'dark'],['optimized',390,'dark'],['optimized',320,'light'],['optimized',360,'dark'],['optimized',720,'light']]:[['optimized',390,'dark'],['optimized',320,'light'],['optimized',360,'dark'],['optimized',720,'light']])){
 const root=kind==='baseline'?process.env.NATIVE_BASELINE_WWW:process.env.NATIVE_WWW;
 const page=await b.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true,colorScheme:theme,reducedMotion:'no-preference'});
 await page.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
 localStorage.setItem('ff-anonymous-analytics-v2','off');localStorage.setItem('ff-update-last-check',String(Date.now()));
 window.Capacitor={isNativePlatform:()=>true,getPlatform:()=> 'android',Plugins:{App:{addListener:async()=>({})},FormulaFableUpdates:{check:async()=>({available:false,versionName:'1.0-rc.7'})}}};
 window.ffTasks=[];new PerformanceObserver(l=>window.ffTasks.push(...l.getEntries().map(e=>Math.round(e.duration)))).observe({entryTypes:['longtask']});
 });
 await page.route('**/*',route=>{
 const u=new URL(route.request().url());if(u.hostname==='localhost'){const f=path.join(root,u.pathname==='/'?'index.html':u.pathname.slice(1));if(fs.existsSync(f)&&fs.statSync(f).isFile())return route.fulfill({path:f});}if(u.hostname.endsWith('supabase.co'))return route.fulfill({json:[]});return route.abort();
 });
 const session=await page.context().newCDPSession(page); await session.send('Emulation.setCPUThrottlingRate',{rate:4});
 const started=Date.now();await page.goto('https://localhost/',{waitUntil:'domcontentloaded'});
 await page.locator('#ff-native-launch').waitFor({state:'hidden',timeout:9000});
 const startup=Date.now()-started;
 const before=await page.evaluate(()=>({cards:document.querySelectorAll('.world-card').length,bankBytes:(localStorage.getItem('formula_quest_practice_bank_v1')||'').length,longTasks:ffTasks.slice()}));
 await page.locator('#play-btn').click();await page.locator('#world-map-screen').waitFor({state:'visible'});
 assert.equal(await page.locator('.world-card').count(),100);
 const rail=page.locator('details[open] .ux-cards').first();
 await rail.evaluate(e=>{e.scrollLeft=e.scrollWidth});await page.waitForTimeout(500);
 assert.match(await page.locator('details[open] .ux-rail-range').first().innerText(),/10 worlds/);
 await page.evaluate(()=>window.ffCard=document.querySelector('.world-card'));
 await page.locator('#map-home-btn').click();
 await page.locator('#play-btn').click();
 await page.locator('#world-map-screen').waitFor({state:'visible'});
 const keepsCard=await page.evaluate(()=>window.ffCard===document.querySelector('.world-card'));
 if(kind==='optimized')assert(keepsCard,'Map should reuse the existing cards');
 await page.locator('#map-home-btn').click();
 await page.locator('#start-multiplayer-btn').click();
 await page.locator('#mp-setup-view').waitFor({state:'visible'});
 const metrics=await page.locator('#mp-modal-title').evaluate(e=>{const r=document.createRange();r.selectNodeContents(e);return {lines:r.getClientRects().length,text:e.textContent,overflow:e.scrollWidth>e.clientWidth+1,blur:getComputedStyle(document.querySelector('#mp-overlay')).backdropFilter};});
 if(kind==='optimized'){assert.equal(metrics.lines,1);assert.equal(metrics.overflow,false);assert.equal(metrics.blur,'none');assert.equal(before.bankBytes,0);}
 await page.waitForTimeout(400);if(process.env.SCREENSHOT_DIR)await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,'ff-'+kind+'-'+width+'-'+theme+'.png')});
 await page.locator('#mp-close-btn').click();
 await page.locator('#first-play-btn').click();await page.locator('#game-screen').waitFor({state:'visible'});
 assert(await page.locator('#formula-input').isVisible());
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({kind,width,theme,startup,before,keepsCard,metrics,allLongTasks:await page.evaluate(()=>ffTasks)}));
 await page.close();
 }
 } finally {await b.close();}
})().catch(e=>{console.error(e);process.exit(1)});
