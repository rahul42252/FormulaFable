/* Dark-mode contrast regression. All pages use the real game HTML/CSS with
 * isolated fictional fixture states; no external network or production writes. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function color(s){
 const n=s.match(/[\d.]+/g)?.map(Number),scale=s.startsWith('color(srgb')?255:1;
 assert(n&&n.length>=3,'Unexpected computed color: '+s);
 return [n[0]*scale,n[1]*scale,n[2]*scale,n[3]??1];
}
function blend(a,b){return [0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3])).concat(1)}
function luminance(a){return a.slice(0,3).map(n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)}
function ratio(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)}
async function check(p,selector,theme,placeholder=false){
 const el=p.locator(selector+':visible').first();await el.waitFor({state:'visible'});
 const s=await el.evaluate((e,placeholder)=>{
  const st=getComputedStyle(e,placeholder?'::placeholder':null);
  let b=e;const chain=[];
  for(;b;b=b.parentElement){let c=getComputedStyle(b);chain.unshift({color:c.backgroundColor,image:c.backgroundImage});}
  return {fg:st.color,chain,opacity:st.opacity}
 },placeholder);
 let bg=theme==='dark'?[12,23,37,1]:[255,255,255,1];
 for(const x of s.chain)bg=blend(color(x.color),bg);
 const fg=color(s.fg);fg[3]*=Number(s.opacity);
 const cr=ratio(blend(fg,bg),bg);
 if(theme==='dark')assert(cr>=4.5,`${selector} contrast ${cr.toFixed(2)} < 4.5`);
 return cr;
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
 try{
  for(const width of [320,390,1366])for(const theme of ['light','dark']){
   const p=await b.newPage({viewport:{width,height:900},reducedMotion:'reduce'});p.setDefaultTimeout(5000);
   await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.hostname==='game.test'&&r.request().method()==='GET'){
     const f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
     if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
    }
    return r.abort();
   });
   await p.goto('http://game.test/');await p.evaluate(theme=>{const el=document.getElementById('ux-theme');el.value=theme;el.dispatchEvent(new Event('change'))},theme);
   const checkAll=async sels=>{for(const s of sels)await check(p,s,theme)};
   const show=async selector=>p.evaluate(sel=>{
    for(const e of document.querySelectorAll('.celebration-overlay'))e.hidden=true;
    for(const e of document.querySelectorAll('dialog[open]'))e.close();
    const t=document.querySelector(sel);
    if(t.tagName==='DIALOG')t.showModal();else if(t.classList.contains('screen')){for(const e of document.querySelectorAll('.screen')){e.hidden=e!==t;e.classList.toggle('screen--active',e===t)}}else t.hidden=false;
   },selector);
   const shot=async name=>{if(process.env.DARK_COMPONENT_QA_DIR&&width===390&&theme==='dark')await p.screenshot({path:path.join(process.env.DARK_COMPONENT_QA_DIR,name+'.png')})};
   await show('#mp-overlay');
   await p.evaluate(()=>{for(const e of document.querySelectorAll('#mp-overlay .mp-section'))e.hidden=e.id!=='mp-results-view';document.querySelector('#mp-winner-banner').hidden=false;document.querySelector('#mp-winner-title').textContent='You Won the Match!';document.querySelector('#mp-winner-detail').textContent='3W · 450 pts';const result=document.querySelector('#mp-results-players');const target=result||document.querySelector('#mp-results-view');let row=document.createElement('div');row.className='mp-roster-row mp-roster-row--you';row.innerHTML='<span>QA Player (You)</span><strong>450 pts</strong>';target.append(row);});
   for(const variant of ['win','loss','tie']){
    await p.evaluate(v=>document.querySelector('#mp-winner-banner').className='mp-winner-banner mp-winner-banner--'+v,variant);
    await checkAll(['#mp-winner-title','#mp-winner-detail','.mp-roster-row--you span','.mp-roster-row--you strong']);
    if(variant==='win')await shot('match-results');
   }
   await show('#duel-invite-overlay');await checkAll(['#duel-invite-timer']);await shot('duel-invite');
   await show('#player-profile-overlay');
   await p.evaluate(()=>{document.querySelector('#pp-stats-wrap').hidden=false;document.querySelector('#pp-worlds-bars').innerHTML='<div class="pp-world-mini pp-world-mini--done"><div class="pp-world-mini__top">World 1 <span>6/6</span></div><div class="pp-world-mini__title">Fundamentals</div></div>';document.querySelector('#pp-badges-grid').innerHTML='<span class="pp-badge-chip">First Steps</span><span class="pp-badge-chip pp-badge-chip--locked">Locked badge</span>';const h=document.querySelector('#pp-h2h-banner');h.hidden=false;h.textContent='1 win';});
   await checkAll(['#pp-activity-pill','.pp-mode-pill span','#pp-best-campaign','.pp-world-mini__title','.pp-world-mini__top','.pp-badge-chip','.pp-badge-chip--locked','#pp-h2h-banner']);await shot('player-profile');
   await p.evaluate(()=>{document.querySelector('#pp-stats-wrap').hidden=true;document.querySelector('#pp-private-notice').hidden=false;});await checkAll(['#pp-private-notice strong','#pp-private-text']);
   await show('#friends-screen');
   await p.evaluate(()=>{document.querySelector('#friends-search-results').innerHTML='<div class="friends-row friends-row--clickable friends-row--selected"><div class="friends-row__stack"><div class="friends-row__info"><button class="player-link-btn friends-row__name">QA Friend</button><span class="friends-row__tag">Friends</span></div><div class="friends-row__meta">100 pts · 1 solved</div></div></div>';});
   await checkAll(['.friends-row__name','.friends-row__tag','.friends-row__meta']);
   await p.locator('.friends-row__name:visible').first().hover();await checkAll(['.friends-row__name','.friends-row__meta']);
   await show('#chat-drawer');await p.evaluate(()=>{document.querySelector('#chat-messages').innerHTML='<div class="chat-msg"><div class="chat-msg__meta"><span class="chat-msg__author">QA Friend</span><span>10:15 AM</span></div><div>Hello!</div></div><div class="chat-msg chat-msg--you"><div class="chat-msg__meta"><span class="chat-msg__author">QA You</span><span>10:16 AM</span></div><div>Welcome</div></div>';});
   await checkAll(['.chat-drawer__title-group strong','.chat-msg__author','.chat-msg__meta span:last-child','.chat-msg > div:last-child','.chat-msg--you > div:last-child']);await shot('live-chat');
   await p.evaluate(()=>{document.querySelector('#chat-drawer').hidden=true;const el=document.createElement('div');el.id='qa-toasts';el.className='ff-toast-region';el.innerHTML=['','--high','--moderation','--maintenance'].map(v=>'<div class="ff-toast ff-toast'+v+'"><div class="ff-toast__body"><div class="ff-toast__title">New notification</div><div class="ff-toast__text">Sample details</div><div class="ff-toast__meta">Just now</div></div><button class="ff-toast__close">✕</button></div>').join('');document.body.append(el);});
   for(let i=1;i<=4;i++)await checkAll(['title','text','meta','close'].map(c=>'#qa-toasts > :nth-child('+i+') .ff-toast__'+c));await shot('notifications');await p.evaluate(()=>document.querySelector('#qa-toasts').remove());
   await show('#account-overlay');await p.evaluate(()=>document.querySelector('#deactivate-confirm-box').hidden=false);
   await checkAll(['.account-section-title','.account-section-desc','.account-confirm-text','.account-section-title--danger','.account-section-card--danger .account-section-desc','.account-section-card--danger .practice-label']);await shot('account-settings');
   await show('#account-restriction-overlay');await checkAll(['.restriction-details-box strong']);
   await show('#admin-panel-overlay');await p.evaluate(()=>{document.querySelector('#mod-feed-list').innerHTML='<div class="mod-msg-row"><div class="mod-msg-row__body">QA message</div></div><div class="mod-msg-row mod-msg-row--deleted"><div class="mod-msg-row__body">Deleted sample</div></div>';});
   await checkAll(['#mod-feed-title','#mod-feed-count','#mod-user-empty','.mod-msg-row__body','.mod-msg-row--deleted .mod-msg-row__body']);await shot('moderation');
   await p.evaluate(()=>{document.querySelector('#mod-monitor-view').hidden=true;document.querySelector('#mod-notif-view').hidden=false});
   await checkAll(['#mod-notif-quota-bar','#mod-notif-title-count','#mod-notif-body-count']);await check(p,'#mod-notif-body',theme,true);
   await show('#support-overlay');await checkAll(['.support-required']);await check(p,'#support-message-input',theme,true);
   await show('#ff-report-dialog');await check(p,'#ff-report-subject',theme,true);await check(p,'#ff-report-details',theme,true);
   await p.evaluate(()=>{document.querySelector('#ff-report-dialog').close();document.querySelector('#start-screen').hidden=false;document.querySelector('#start-screen').classList.add('screen--active');document.querySelector('#friends-screen').hidden=true;document.querySelector('#career-open').click()});
   await p.locator('#career-start').click();await check(p,'#career-formula',theme,true);
   console.log('DARK COMPONENT CONTRAST PASS',width,theme);
   await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
