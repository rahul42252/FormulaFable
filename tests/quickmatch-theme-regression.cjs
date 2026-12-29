/* Browser QA against the real loading view; all external network requests blocked. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const rgb=css=>css.match(/[\d.]+/g).slice(0,3).map(Number);
const lum=css=>rgb(css).map(n=>{let v=n/255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4}).reduce((a,n,i)=>a+n*[0.2126,0.7152,0.0722][i],0);
const contrast=(fg,bg)=>{let a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
 try{
  for(const width of [320,390,1366])for(const theme of ['light','dark']){
   const p=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.clock.install();
   await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.hostname==='game.test'&&r.request().method()==='GET'){
      const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
      if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
    }
    return r.abort();
   });
   await p.goto('http://game.test/');
   await p.evaluate(theme=>{const el=document.getElementById('ux-theme');el.value=theme;el.dispatchEvent(new Event('change'))},theme);
   await p.click('#home-online-btn');
   await p.click('#mp-quick-btn');
   await p.locator('#mp-quickmatch-view').waitFor({state:'visible'});
   await p.clock.runFor(3000);
   const c=await p.evaluate(()=>{
     const css=s=>getComputedStyle(document.querySelector(s));
     const box=css('.mp-qm-box'),meta=css('.mp-qm-meta'),spinner=css('.mp-qm-spinner');
     const rect=s=>document.querySelector(s).getBoundingClientRect();
     return {theme:document.documentElement.dataset.theme,card:box.backgroundColor,title:css('.mp-qm-title').color,subtitle:css('#mp-qm-subtitle').color,badge:meta.backgroundColor,status:css('#mp-qm-status').color,timer:css('#mp-qm-timer').color,spinner:spinner.borderTopColor,animation:spinner.animationName,window:innerWidth,scroll:document.documentElement.scrollWidth,cardRect:{x:rect('.mp-qm-box').x,right:rect('.mp-qm-box').right},metaRect:{x:rect('.mp-qm-meta').x,right:rect('.mp-qm-meta').right},countdown:document.querySelector('#mp-qm-timer').textContent};
   });
   assert.equal(c.theme,theme);
   for(const [name,fg,bg,min] of [['title',c.title,c.card,4.5],['subtitle',c.subtitle,c.card,4.5],['status',c.status,c.badge,4.5],['countdown',c.timer,c.badge,4.5],['spinner',c.spinner,c.card,3]]){
     assert(contrast(fg,bg)>=min,`${width} ${theme} ${name} contrast ${contrast(fg,bg).toFixed(2)} < ${min}`);
   }
   assert.equal(c.animation,'none');assert.equal(c.scroll,width);assert(c.cardRect.x>=0&&c.cardRect.right<=width+1);assert(c.metaRect.x>=c.cardRect.x&&c.metaRect.right<=c.cardRect.right+1);assert.match(c.countdown,/^[0-9]+s until bot$/);
   assert.deepEqual(errors,[]);
   if(width===390&&theme==='dark')await p.screenshot({path:'/tmp/ff-qm-dark-390.png'});
   console.log('QUICK MATCH THEME PASS',width,theme,JSON.stringify({title:contrast(c.title,c.card).toFixed(2),subtitle:contrast(c.subtitle,c.card).toFixed(2),status:contrast(c.status,c.badge).toFixed(2),timer:contrast(c.timer,c.badge).toFixed(2),spinner:contrast(c.spinner,c.card).toFixed(2),countdown:c.countdown}));
   await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
