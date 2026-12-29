const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.FF_GAME_ROOT||path.join(__dirname,'..'));
const clients=new Map(),outgoing=[];
function attach(ws,label){
 let client={ws,label,rooms:new Map()};clients.set(ws,client);
 const send=(c,m)=>{try{c.ws.send(JSON.stringify(m))}catch{}};
 function presence(topic){
  const state={};for(const c of clients.values()){let e=c.rooms.get(topic);if(e?.meta)state[e.key]={metas:[e.meta]}}
  for(const c of clients.values())if(c.rooms.has(topic))send(c,{topic,event:'presence_state',payload:state});
 }
 ws.onMessage(raw=>{
  let m;try{m=JSON.parse(raw)}catch{return}
  outgoing.push({label,...m});
  if(m.event==='phx_join'){
   client.rooms.set(m.topic,{key:m.payload.config?.presence?.key||label});
   send(client,{topic:m.topic,event:'phx_reply',payload:{status:'ok',response:{}},ref:m.ref});presence(m.topic);
  }else if(m.event==='presence'){
   let room=client.rooms.get(m.topic);if(!room)return;room.meta={...m.payload.payload,phx_ref:label+'-'+m.ref};presence(m.topic);
  }else if(m.event==='broadcast'){
   for(const c of clients.values())if(c.rooms.has(m.topic))send(c,{topic:m.topic,event:'broadcast',payload:m.payload});
  }else if(m.event==='phx_leave'){client.rooms.delete(m.topic);presence(m.topic)}
 });
 ws.onClose(()=>{const topics=[...client.rooms.keys()];clients.delete(ws);topics.forEach(presence)});
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
 try{
  const errors=[];
  async function page(name,width,theme,clock=false,reduce=false){
   const p=await b.newPage({viewport:{width,height:844},reducedMotion:reduce?'reduce':'no-preference'});
   if(clock)await p.clock.install();
   p.on('pageerror',e=>errors.push(name+': '+e.message));p.setDefaultTimeout(12000);
   await p.routeWebSocket('**/*',ws=>attach(ws,name));
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(u.hostname==='game.test'&&r.request().method()==='GET'){
     let f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
     if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
    }
    return r.abort();
   });
   await p.goto('http://game.test/');await p.waitForFunction(()=>/\d+ Online/.test(document.querySelector('.js-online-count')?.textContent||''));
   await p.evaluate(theme=>{const el=document.getElementById('ux-theme');el.value=theme;el.dispatchEvent(new Event('change'))},theme);return p;
  }
  async function search(p){await p.click('#home-online-btn');await p.click('#mp-quick-btn')}
  async function within(p,sel){return p.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1})}
  const B=await page('bot',320,'dark',true,true);
  await B.evaluate(()=>{gameState.levelScores.set('W1-L1',100)});
  await search(B);await B.clock.runFor(9500);
  assert.equal(await B.locator('#mp-intro-view').isVisible(),false);
  await B.clock.runFor(650);await B.locator('#mp-intro-view').waitFor({state:'visible'});
  const bot=await B.locator('#mp-intro-view').innerText();
  assert.match(bot,/Formula Fable Bot/);assert.match(bot,/Standard difficulty/);assert.match(bot,/Level 2/);assert.match(bot,/ROUND 1 \/ 5/);
  assert.equal(await B.evaluate(()=>mpRun.botTimerId),null);
  assert.equal(await B.evaluate(()=>mpRun.intervalId),null);
  assert(await within(B,'#mp-intro-roster'));
  assert.equal(await B.locator('.duel-intro-card').first().evaluate(e=>getComputedStyle(e).animationName),'none');
  assert.equal(await B.evaluate(()=>window.FormulaFableRealtime.getRoomCode()),null);
  await B.clock.runFor(5050);await B.locator('#mp-intro-view').waitFor({state:'hidden'});
  assert(await B.evaluate(()=>mpRun.botTimerId!==null&&mpRun.intervalId!==null&&mpRun.round===0&&!mpRun.introPending));
  assert((await B.evaluate(()=>Date.now()-mpRun.questionStartMs))<1000);
  assert(!outgoing.some(m=>m.label==='bot'&&JSON.stringify(m.payload||{}).includes('Formula Fable Bot')));
  console.log('Bot intro: 10s fallback, 5s reveal, real local level, bot difficulty, timers wait, mobile dark/reduced-motion fit PASS');
  await B.close();

  const A=await page('human-a',390,'light'),H=await page('human-b',1366,'dark');
  const aId='00000000-0000-4000-8000-000000000001',hId='00000000-0000-4000-8000-000000000002';
  for(const [p,id,name] of [[A,aId,'Public Hero'],[H,hId,'Private Rival']])await p.evaluate(({id,name,aId,hId})=>{
    playerProfile.playerName=name;
    window.FormulaQuestCloudLB.getCurrentUser=()=>({id,email:'local@example.invalid'});
    window.FormulaQuestCloudLB.fetchPlayerPublicProfile=async target=>{
      await new Promise(r=>setTimeout(r,180));
      if(target===hId&&id===aId)return{ok:true,profile:{can_view_stats:false,
        profile_customization:{avatar:'gem',country:'US',frame:'platinum'},
        progress_summary:{completed_levels_count:599,highest_unlocked_world_index:99}}};
      return{ok:true,profile:{can_view_stats:true,
        profile_customization:{avatar:target===aId?'grid':'leaf',country:'IN',frame:'gold'},
        progress_summary:{completed_levels_count:target===aId?17:8,highest_unlocked_world_index:2}}};
    };
  },{id,name,aId,hId});
  await search(A);await search(H);
  await Promise.all([A,H].map(p=>p.locator('#mp-intro-view').waitFor({state:'visible'})));
  assert(await A.evaluate(()=>mpRun.introDeadline-mpRun.introOpenedAt>=5000));assert(await H.evaluate(()=>mpRun.introDeadline-mpRun.introOpenedAt>=5000));
  assert(await within(A,'#mp-intro-roster'));assert(await within(H,'#mp-intro-roster'));
  await A.getByText('Level private',{exact:true}).waitFor();
  await H.getByText('Level 18',{exact:true}).waitFor();
  const bCard=A.locator('.duel-intro-card').filter({hasText:'Private Rival'});
  assert.match(await bCard.innerText(),/Profile stats hidden/);
  assert.equal(await bCard.locator('.duel-intro-avatar').getAttribute('data-preset'),null);
  assert.equal(await bCard.locator('.duel-intro-flag').count(),0);
  const aCard=H.locator('.duel-intro-card').filter({hasText:'Public Hero'});
  assert.equal(await aCard.locator('.duel-intro-avatar').getAttribute('data-preset'),'grid');
  assert.equal(await aCard.locator('.duel-intro-avatar').getAttribute('data-frame'),'gold');
  assert.equal(await aCard.locator('.duel-intro-flag').innerText(),'🇮🇳');
  const who=await A.locator('#mp-intro-roster').innerText();assert.match(who,/Public Hero/);assert.match(who,/Private Rival/);
  await Promise.all([A,H].map(p=>p.locator('#mp-intro-view').waitFor({state:'hidden'})));
  const starts=await Promise.all([A,H].map(p=>p.evaluate(()=>({time:mpRun.questionStartMs,formula:getCurrentLevel().solution,match:mpRun.matchId}))));
  assert.equal(starts[0].match,starts[1].match);assert.equal(starts[0].formula,starts[1].formula);
  assert(Math.abs(starts[0].time-starts[1].time)<600,'clients must begin together');
  await A.click('#ux-expand');await A.fill('#ux-long',starts[0].formula);await A.click('#ux-apply');await A.click('#submit-btn');
  await Promise.all([A,H].map(p=>p.waitForFunction(()=>mpRun.round===1)));
  assert(!outgoing.some(m=>JSON.stringify(m.payload||{}).includes('profile_customization')));
  console.log('Human intro: both names, public avatar/flag/level, private opponent level and customization hidden, simultaneous round start delta='+Math.abs(starts[0].time-starts[1].time)+'ms, synchronized Round 2 PASS');
  await A.close();await H.close();

  const C=await page('cancel',390,'light',true);
  await search(C);await C.clock.runFor(10100);await C.locator('#mp-intro-view').waitFor({state:'visible'});
  await C.click('#mp-intro-cancel-btn');await C.clock.runFor(40000);
  assert(await C.evaluate(()=>mpRun===null));assert(await C.locator('#mp-setup-view').isVisible());
  console.log('Leave Match cancellation prevents future round and bot timer PASS');
  await C.close();
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
