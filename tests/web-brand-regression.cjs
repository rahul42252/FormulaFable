const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),base='https://rahul42252.github.io/FormulaFable/';
(async()=>{const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
try{
 for(const width of [320,390,1366])for(const colorScheme of ['light','dark']){
  const p=await browser.newPage({viewport:{width,height:900},colorScheme,reducedMotion:'reduce'});
  await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin==='https://rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){const f=path.join(root,u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort();});
  const check=async loc=>{await loc.waitFor({state:'visible'});await loc.evaluate(e=>e.decode());assert.equal(await loc.getAttribute('src'),'./public/android-wayfinder.svg');const b=await loc.boundingBox();assert(b.width>=24&&b.height>=24&&b.x>=0&&b.x+b.width<=width+1,JSON.stringify(b));assert.equal(await loc.evaluate(e=>e.naturalWidth>0),true)};
  await p.goto(base);await check(p.locator('.home-brand .brand-badge img'));
  assert.equal(await p.locator('.home-android-download-link').isVisible(),true);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);assert.equal(await p.locator('link[rel=icon][type="image/svg+xml"]').getAttribute('href'),'./public/android-wayfinder.svg');
  if(width===390&&colorScheme==='dark')await p.screenshot({path:'/tmp/ff-wayfinder-web.png'});
  await p.click('#play-btn');await check(p.locator('#world-map-screen .topbar__logo'));
  assert.equal(await p.locator('#world-map-screen .topbar__logo').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  await p.locator('#world-map-screen .ff-brand-home').focus();
  await p.keyboard.press('Enter');assert(await p.locator('#start-screen').isVisible());
  // All game screens use the same button and screen transition.
  for(const screen of ['how-to-play-screen','game-screen','leaderboard-screen','shop-screen','friends-screen']){
   await p.evaluate(id=>{if(id==="game-screen")openWorldLevel(0,0);else switchScreen(document.getElementById(id));},screen);
   if(screen==="game-screen"&&await p.locator("#lesson[open]").isVisible())await p.click("#lesson-skip");
   const home=p.locator('#'+screen+' .ff-brand-home');await home.waitFor({state:'visible'});
   const r=await home.boundingBox();assert(r.height>=44&&r.x>=0&&r.x+r.width<=width+1,JSON.stringify(r));
   await home.click();assert(await p.locator('#start-screen').isVisible());
  }

  for(const file of ['privacy.html','terms.html','reset-password.html','admin.html']){
    await p.goto(base+file);await check(p.locator('.brand-row img,.brand-badge img,.admin-brand .topbar__logo').filter({visible:true}).first());
  }
  console.log('BRAND PASS',width,colorScheme);await p.close();
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
