const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.env.FF_TEST_ROOT||process.cwd();
const native=process.env.FF_TEST_NATIVE==='1';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
for(const [width,height,theme] of [[320,640,'light'],[390,844,'dark'],[844,390,'dark'],[1366,900,'light']]){
 const p=await b.newPage({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,reducedMotion:'reduce'}),errors=[];
 p.on('pageerror',e=>errors.push(e.message));await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));await p.addInitScript(n=>{localStorage.setItem('ff-anonymous-analytics-v1','off');if(n){localStorage.setItem('ff-update-last-check',String(Date.now()));window.Capacitor={isNativePlatform:()=>true,Plugins:{App:{addListener:async()=>({})},FormulaFableUpdates:{check:async()=>({available:false,versionName:'1.0-test.5'})}}}}},native);
 await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname==='localhost'){const f=path.join(root,u.pathname==='/'?'index.html':u.pathname.slice(1));if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort()});
 await p.goto('https://localhost/',{waitUntil:'domcontentloaded'});if(native)await p.locator('#ff-native-launch').waitFor({state:'hidden'});
 await p.evaluate(theme=>{const el=document.getElementById('ux-theme');el.value=theme;el.dispatchEvent(new Event('change'))},theme);
 const msg='Important: scheduled maintenance tomorrow.';
 const bar=p.locator('#remote-announcement-bar'),button=p.locator('#remote-announcement-dismiss'),label=p.locator('#remote-announcement-text');
 await p.evaluate(({msg,native})=>{if(native)document.documentElement.style.setProperty('--ff-native-safe-top','30px');applyRemoteConfig({announcementBanner:msg,announcementTone:'warning'});},{msg,native});
 await bar.waitFor({state:'visible'});assert.equal(await label.textContent(),msg);assert.equal(await bar.evaluate(e=>e.classList.contains('remote-announcement-bar--warning')),true);
 const box=await button.boundingBox();assert(box.width>=44&&box.height>=44);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 if(native&&width===390)await p.screenshot({path:'/tmp/ff-announcement-dismiss-dark.png'});
 await button.click();await bar.waitFor({state:'hidden'});
 await p.evaluate(msg=>applyRemoteConfig({announcementBanner:msg,announcementTone:'warning'}),msg);assert.equal(await bar.isVisible(),false);
 await p.reload({waitUntil:'domcontentloaded'});if(native)await p.locator('#ff-native-launch').waitFor({state:'hidden'});await p.evaluate(msg=>applyRemoteConfig({announcementBanner:msg,announcementTone:'warning'}),msg);assert.equal(await bar.isVisible(),false);
 await p.evaluate(()=>applyRemoteConfig({announcementBanner:'Tournament registration opens today.',announcementTone:'success'}));await bar.waitFor({state:'visible'});await button.click();assert.equal(await bar.isVisible(),false);
 await p.evaluate(()=>applyRemoteConfig({announcementBanner:'',maintenanceMode:true,maintenanceMessage:'Scheduled maintenance'}));assert.equal(await bar.isVisible(),false);assert(await p.locator('#maintenance-overlay').isVisible());assert.deepEqual(errors,[]);
 console.log('PASS',native?'Android':'web',width,theme,'dismissed notice stays dismissed, new notice appears, maintenance unaffected');await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
