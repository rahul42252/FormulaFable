const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
for(const width of [320,360,390,768,1366]){
 const p=await browser.newPage({viewport:{width,height:900},isMobile:width<768,hasTouch:width<768,reducedMotion:'reduce'});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){const f=path.join(process.cwd(),u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}return r.abort()});
 await p.goto('https://rahul42252.github.io/FormulaFable/index.html');const card=p.locator('.home-header .home-android-download-link');await card.waitFor({state:'visible'});assert.equal(await card.getAttribute('href'),'https://rahul42252.github.io/FormulaFable/android.html');assert((await card.boundingBox()).height>=44);assert.equal(await p.locator('.home-android-download').count(),0);
 const header=await p.locator('.home-header').boundingBox(),brand=await p.locator('.home-brand').boundingBox(),download=await card.boundingBox(),hero=await p.locator('.home-hero').boundingBox();
 assert(download.x>=header.x&&download.x+download.width<=header.x+header.width+1);assert(download.y>=header.y&&download.y+download.height<=hero.y);if(width<=700){assert(brand.x+brand.width<=download.x+1);assert(Math.abs(brand.y+brand.height/2-download.y-download.height/2)<3);}
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);await p.goto(await card.getAttribute('href'));
 await p.locator('h1').waitFor();assert.equal(await p.title(),'Download Formula Fable for Android');assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 for(const btn of await p.locator('a.download').all()){assert.equal(await btn.getAttribute('href'),'https://github.com/rahul42252/FormulaFable/releases/download/android-v10/FormulaFable-Android.apk');const r=await btn.boundingBox();assert(r.width>0&&r.height>=44&&r.x>=0&&r.x+r.width<=width+1)}
 const pic=await p.locator('.phone img').evaluate(e=>({loaded:e.complete&&e.naturalWidth>0,w:e.getBoundingClientRect().width}));assert(pic.loaded&&pic.w>0);
 for(const q of await p.locator('details').all()){await q.locator('summary').click();assert(await q.evaluate(e=>e.open));await q.locator('summary').click();assert.equal(await q.evaluate(e=>e.open),false);}
 assert.deepEqual(errors,[]);if(process.env.FF_SCREENSHOT_DIR&&[390,1366].includes(width)){await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:path.join(process.env.FF_SCREENSHOT_DIR,'ff-android-landing-'+width+'.png'),fullPage:true});}
 console.log('PASS',width,'landing, download link, FAQ, viewport, image, compact header link');await p.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
