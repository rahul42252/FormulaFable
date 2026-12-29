const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.FF_GAME_ROOT||path.join(__dirname,'..'));
const clients=new Map(), outgoing=[];
function attachWS(ws,label){
  const c={ws,label,rooms:new Map()};clients.set(ws,c);
  const send=(c,packet)=>{try{c.ws.send(JSON.stringify(packet))}catch{}};
  c.send=send;
  function snapshot(topic){
    const state={};
    for(const cl of clients.values()){const entry=cl.rooms.get(topic);if(entry?.meta)state[entry.key]={metas:[entry.meta]}}
    for(const cl of clients.values())if(cl.rooms.has(topic))send(cl,{topic,event:'presence_state',payload:state});
  }
  ws.onMessage(raw=>{
    let p;try{p=JSON.parse(raw)}catch{return}
    outgoing.push({label,...p});
    if(p.event==='phx_join'){
      c.rooms.set(p.topic,{key:p.payload.config?.presence?.key||label,meta:null});
      send(c,{topic:p.topic,event:'phx_reply',payload:{status:'ok',response:{}},ref:p.ref});
      snapshot(p.topic);
    }else if(p.event==='presence'){
      const room=c.rooms.get(p.topic);if(!room)return;
      room.meta={...p.payload.payload,phx_ref:label+'-'+p.ref};snapshot(p.topic)
    }else if(p.event==='broadcast'){
      for(const cl of clients.values())if(cl.rooms.has(p.topic)){
        if(cl.label==='lost-commit-peer'&&p.payload.event==='quick_match_commit')continue;
        send(cl,{topic:p.topic,event:'broadcast',payload:p.payload});
      }
    }else if(p.event==='phx_leave'){c.rooms.delete(p.topic);snapshot(p.topic)}
  });
  ws.onClose(()=>{const topics=[...c.rooms.keys()];clients.delete(ws);topics.forEach(snapshot)});
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
 try{
  const errors=[];
  async function page(label,width=390,clock=false){
   const p=await b.newPage({viewport:{width,height:844}});
   if(clock)await p.clock.install();
   p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(label+': '+e.message));
   await p.routeWebSocket('**/*',ws=>attachWS(ws,label));
   await p.route('**/*',async r=>{
    let u=new URL(r.request().url());
    if(u.hostname==='game.test'&&r.request().method()==='GET'){
     let f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
     if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
    }
    return r.abort();
   });
   await p.goto('http://game.test/');
   await p.waitForFunction(()=>/\d+ Online/.test(document.querySelector('.js-online-count')?.textContent||''));
   return p;
  }
  async function startSearch(p,mode='first_wins'){
   await p.click('#home-online-btn');
   await p.selectOption('#mp-quick-mode-select',mode);
   await p.click('#mp-quick-btn');
   await p.locator('#mp-quickmatch-view').waitFor({state:'visible'});
  }
  const state=p=>p.evaluate(()=>({bot:mpRun?.isBotPractice||false,mode:mpRun?.duelMode,round:mpRun?.round,wins:mpRun?.roundWins,botWins:mpRun?.botWins,score:mpRun?.totalScore,botScore:mpRun?.botScore,finished:mpRun?.matchFinished,claimed:mpRun?.roundClaimed,room:window.FormulaFableRealtime.getRoomCode(),formula:getCurrentLevel()?.solution,winTitle:document.querySelector('#mp-winner-title')?.textContent,subtitle:document.querySelector('#mp-modal-subtitle')?.textContent,standings:document.querySelector('#mp-live-standings')?.innerText}));
  const solve=async(p)=>{const f=(await state(p)).formula;await p.click('#ux-expand');await p.fill('#ux-long',f);await p.click('#ux-apply');await p.click('#submit-btn')};
  const A=await page('solo',390,true);
  await A.evaluate(()=>{window.qaRecordCalls=[];window.qaHumanRecordCalls=[];window.qaWinCalls=0;window.FormulaQuestCloudLB.getCurrentUser=()=>({id:'fake-qa-user',email:'qa@example.invalid'});window.FormulaQuestCloudLB.recordDuelMatch=async payload=>{window.qaHumanRecordCalls.push(payload);return{ok:true}};window.FormulaQuestCloudLB.recordBotDuelMatch=async payload=>{window.qaRecordCalls.push(payload);return{ok:window.qaRecordCalls.length>1}};window.addEventListener('ff:win',()=>window.qaWinCalls++);window.qaBefore={score:getTotalScore(),badges:[...gameState.unlockedBadges]}})
  await startSearch(A);
  const searchStart=Date.now();
  await A.clock.runFor(9000);
  assert.equal((await state(A)).bot,false,'bot must not start before ten seconds');
  await A.clock.runFor(1100);
  await A.waitForFunction(()=>mpRun?.isBotPractice);
  const initial=await state(A);
  assert.equal(initial.room,null);assert.equal(initial.round,0);assert.equal(initial.mode,'first_wins');assert(initial.standings.includes('Formula Fable Bot'));
  assert((await A.locator('#mp-live-room-pill').innerText()).toLowerCase().includes('bot duel'));
  assert(await A.locator('#mp-intro-view').isVisible());await A.clock.runFor(5100);
  await A.locator('#mp-intro-view').waitFor({state:'hidden'});
  // No fake presence or duel traffic from bot practice; online count unaffected.
  for(let i=0;i<3;i++){
   const before=await state(A);assert.equal(before.round,i);await solve(A);
   assert(await A.locator('#mp-round-review').isVisible());assert.match(await A.locator('#mp-review-title').innerText(),/You won/);
   assert.equal(await A.locator('#mp-review-scores .mp-review-score').count(),2);
   assert.equal(await A.locator('#mp-review-formula').innerText(),before.formula);
   assert.match(await A.locator('#mp-review-scores').innerText(),/Formula Fable Bot/);
   assert.match(await A.locator('#mp-review-scores').innerText(),new RegExp(String((await state(A)).score)+" pts"));
   await A.clock.runFor(4500);assert.equal((await state(A)).round,i);assert(await A.locator('#mp-round-review').isVisible());
   await A.clock.runFor(650);
   if(i<2) await A.waitForFunction(n=>mpRun.round===n,i+1);
  }
  await A.locator('#mp-results-view').waitFor({state:'visible'});
  let end=await state(A);assert(end.finished);assert.equal(end.wins,3);assert.equal(end.botWins,0);
  assert(end.subtitle.includes('duel stats and badges'));
  await A.clock.runFor(30200);
  assert(await A.locator('#mp-overlay').isVisible(),'Final results stay visible after 30 seconds');
  assert(await A.locator('#mp-results-view').isVisible());
  for(const sel of ['#mp-modal-title','#mp-winner-title']){const m=await A.locator(sel).evaluate(e=>{const r=document.createRange();r.selectNodeContents(e);return [r.getClientRects().length,e.scrollWidth<=e.clientWidth+1]});assert.deepEqual(m,[1,true],sel)}
  const rewards=await A.evaluate(()=>({score:getTotalScore(),badges:[...gameState.unlockedBadges],before:window.qaBefore,recordCalls:window.qaRecordCalls,humanRecordCalls:window.qaHumanRecordCalls,winCalls:window.qaWinCalls}));
  assert.equal(rewards.score,rewards.before.score);assert(rewards.badges.includes('duel-victory'));assert(rewards.badges.includes('duel-arena'));assert(rewards.badges.includes('duel-triple'));assert.equal(rewards.recordCalls.length,2);assert.deepEqual(rewards.recordCalls[0],rewards.recordCalls[1]);assert.equal(rewards.recordCalls[0].myScore,end.score);assert.equal(rewards.recordCalls[0].myWins,3);assert.equal(rewards.recordCalls[0].botWins,0);assert.deepEqual(rewards.humanRecordCalls,[]);assert.equal(rewards.winCalls,1);
  const soloTraffic=outgoing.filter(p=>p.label==='solo');
  assert(!soloTraffic.some(p=>p.event==='presence'&&JSON.stringify(p.payload).includes('Formula Fable Bot')));
  assert(!soloTraffic.some(p=>p.event==='broadcast'&&p.payload.event?.startsWith('duel_')));
  console.log('BOT FALLBACK AND SAME DUEL REWARDS PASS',JSON.stringify({elapsedCheck:10.1,rounds:3,end:{score:end.score,wins:end.wins,botWins:end.botWins},rewardWrites:rewards.recordCalls.length}));
  // Play again must start a bot rematch, not create a real room.
  await A.click('#mp-play-again-btn');assert((await state(A)).bot);assert.equal((await state(A)).round,0);assert.equal((await state(A)).room,null);
  await A.clock.runFor(5100);
  await A.clock.runFor(28500);
  assert.equal((await state(A)).botWins,0,'bot must give mobile learners at least 30 seconds');
  for(let i=0;i<108;i++){if((await state(A)).botWins>0)break;await A.clock.runFor(250)}
  assert((await state(A)).botWins>0,'bot should solve within the 55 second maximum');
  assert(await A.locator('#mp-round-review').isVisible());assert.match(await A.locator('#mp-review-title').innerText(),/Formula Fable Bot won/);
  assert.equal(await A.locator('#mp-review-formula').innerText(),(await state(A)).formula);
  assert.match(await A.locator('#mp-review-scores').innerText(),new RegExp(String((await state(A)).botScore)+" pts"));
  await A.clock.runFor(350);await A.screenshot({path:'/tmp/ff-bot-round-result.png'});
  await A.clock.runFor(4150);assert.equal((await state(A)).round,0);
  await A.clock.runFor(750);assert.equal((await state(A)).round,1);
  console.log('BOT REMATCH AND AUTO-SOLVE PASS',JSON.stringify(await state(A)));
  await A.close();

  // Cancel prior timeout; restart then inject a prior-attempt found packet.
  const C=await page('cancel',390,true);
  await startSearch(C);
  await C.clock.runFor(1000);
  const old=outgoing.findLast(p=>p.label==='cancel'&&p.event==='presence'&&p.payload?.payload?.qmSearchId)?.payload.payload;
  assert(old);
  await C.click('#mp-qm-cancel-btn');await C.clock.runFor(12000);assert.equal((await state(C)).bot,false);
  await C.click('#mp-quick-btn');await C.clock.runFor(100);
  const cl=[...clients.values()].find(x=>x.label==='cancel');
  cl.send(cl,{topic:'realtime:ff-room-QUICKMATCH',event:'broadcast',payload:{event:'quick_match_found',payload:{targetTabs:['old-peer',old.tabId],searchIds:{'old-peer':'old',[old.tabId]:old.qmSearchId},roomCode:'QMSTALE',matchPayload:{matchId:'old',seed:42,isQuickMatch:true},players:{'old-peer':'Old'}}}});
  await C.clock.runFor(1000);assert.equal((await state(C)).bot,false);assert.equal((await state(C)).room,'QUICKMATCH');
  await C.clock.runFor(9200);await C.waitForFunction(()=>mpRun?.isBotPractice);
  assert.equal((await state(C)).room,null);
  console.log('CANCEL, RESTART, STALE OFFER PASS');
  await C.close();

  // Two actual browser clients complete quick matching through mock realtime.
  const D=await page('human1',390),E=await page('human2',1366);
  await startSearch(D);await startSearch(E);
  await Promise.all([D,E].map(p=>p.waitForFunction(()=>mpRun&&!mpRun.isBotPractice&&currentMode==='multiplayer'&&!mpRun.introPending)));
  const [d,e]=await Promise.all([D,E].map(state));
  assert.equal(d.room,e.room);assert(d.room.startsWith('QM'));assert.equal(d.formula,e.formula);
  assert(!d.bot&&!e.bot);
  await solve(D);await Promise.all([D,E].map(p=>p.locator('#mp-round-review').waitFor({state:'visible'})));
  assert.match(await D.locator('#mp-review-title').innerText(),/You won/);
  assert.match(await E.locator('#mp-review-title').innerText(),/won!/);
  assert.equal(await E.locator('#mp-review-formula').innerText(),d.formula);
  await E.waitForFunction(()=>[...document.querySelectorAll('#mp-review-scores .mp-review-points')].some(x=>parseInt(x.textContent)>0));
  await D.waitForTimeout(4000);assert.equal((await state(D)).round,0);assert.equal((await state(E)).round,0);
  await Promise.all([D,E].map(p=>p.waitForFunction(()=>mpRun.round===1)));
  console.log('HUMAN MATCH PRIORITY AND ROUND SYNCHRONIZATION PASS',JSON.stringify({roomMatches:true,bothRound2:true}));
  // Win two more rounds to clinch, then require both players to opt in.
  await solve(D);await Promise.all([D,E].map(p=>p.waitForFunction(()=>mpRun.round===2)));
  await solve(D);await Promise.all([D,E].map(p=>p.locator('#mp-results-view').waitFor({state:'visible'})));
  const previous=await D.evaluate(()=>mpRun.matchId);
  await D.click('#mp-play-again-btn');await D.waitForTimeout(700);
  assert(await E.locator('#mp-results-view').isVisible());assert.equal(await E.evaluate(()=>mpRun.matchId),previous);
  assert(await D.locator('#mp-results-view').isVisible());
  await E.click('#mp-play-again-btn');await Promise.all([D,E].map(p=>p.waitForFunction(id=>mpRun.matchId!==id,previous)));
  assert.equal(await D.evaluate(()=>mpRun.matchId),await E.evaluate(()=>mpRun.matchId));
  console.log('PERSISTENT HUMAN RESULTS AND TWO-SIDED REMATCH PASS');
  await D.close();await E.close();
  // A peer's final commit is intentionally lost: neither side may be
  // stuck in a fake human duel, or start the bot before ten seconds.
  const F=await page('lost-commit-host',390,true),G=await page('lost-commit-peer',390,true);
  await startSearch(F);await startSearch(G);
  await F.clock.runFor(1000);await G.clock.runFor(1000);
  // Host has agreed to a live match but its peer never joins that room.
  assert.equal((await state(F)).bot,false);assert.equal((await state(G)).bot,false);
  await F.clock.runFor(7000);await G.clock.runFor(7000);
  assert.equal((await state(F)).bot,false);assert.equal((await state(G)).bot,false);
  await F.clock.runFor(4500);await G.clock.runFor(4500);
  await Promise.all([F,G].map(p=>p.waitForFunction(()=>mpRun?.isBotPractice)));
  assert.equal((await state(F)).room,null);assert.equal((await state(G)).room,null);
  console.log('DROPPED FINAL COMMIT RECOVERY PASS');
  await F.close();await G.close();

  // Bonus race, bot wins first then player catches up before five seconds.
  const H=await page('bonus',320,true);
  await startSearch(H,'bonus_race');
  const within=async(p,sel)=>p.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1});
  assert(await within(H,'#mp-qm-timer'));
  await H.clock.runFor(10100);await H.waitForFunction(()=>mpRun?.isBotPractice);
  assert.equal((await state(H)).mode,'bonus_race');
  assert(await H.locator('#mp-intro-view').isVisible());
  await H.clock.runFor(5100);
  assert(await within(H,'#mp-live-room-pill'));
  await H.clock.runFor(28000);
  assert.equal((await state(H)).claimed,false,'bonus-race bot must also allow at least 30 seconds');
  for(let i=0;i<28;i++){
    if((await state(H)).claimed)break;
    await H.clock.runFor(1000);
  }
  const claimed=await state(H);assert(claimed.claimed);assert.equal(claimed.botWins,1);assert(claimed.botScore>50);
  assert.equal(await H.locator('#mp-round-review').isVisible(),false,'answer must stay hidden during bonus catch-up');
  await solve(H);const caught=await state(H);assert.equal(caught.wins,0);assert(caught.score>0);assert.equal(caught.round,0);
  assert(await H.locator('#mp-round-review').isVisible());assert.match(await H.locator('#mp-review-title').innerText(),/Formula Fable Bot won/);
  assert.match(await H.locator('#mp-review-scores').innerText(),new RegExp(String(caught.score)+" pts"));
  assert(await within(H,'#mp-round-review .mp-review-card'));
  await H.clock.runFor(4500);assert.equal((await state(H)).round,0);
  await H.clock.runFor(650);assert.equal((await state(H)).round,1);
  console.log('BONUS RACE CATCHUP AND 320PX LAYOUT PASS');
  // Round 2: let the catch-up window expire naturally, then the review must
  // still remain visible for five seconds without revealing the answer early.
  for(let i=0;i<224;i++){if((await state(H)).claimed)break;await H.clock.runFor(250)}
  assert((await state(H)).claimed);assert.equal(await H.locator('#mp-round-review').isVisible(),false);
  await H.clock.runFor(4500);assert.equal(await H.locator('#mp-round-review').isVisible(),false);
  await H.clock.runFor(650);assert(await H.locator('#mp-round-review').isVisible());
  assert.equal((await state(H)).round,1);await H.clock.runFor(4300);assert.equal((await state(H)).round,1);
  await H.clock.runFor(800);assert.equal((await state(H)).round,2);
  console.log('BONUS RACE EXPIRATION AND FULL ROUND REVIEW PASS');
  // The logo must honor the same quit confirmation as the existing Duel button.
  const home=H.locator('#game-screen .ff-brand-home');
  await home.click();
  assert(await H.locator('#mp-quit-confirm-overlay').isVisible());
  assert.match(await H.locator('#mp-quit-confirm-text').innerText(),/return to Home/);
  await H.click('#mp-quit-cancel-btn');assert.equal((await state(H)).round,2);
  assert(await H.locator('#game-screen').isVisible());
  await home.click();await H.click('#mp-quit-confirm-btn');
  assert(await H.locator('#start-screen').isVisible());assert.equal((await state(H)).bot,false);
  await H.clock.runFor(60000);assert(await H.locator('#start-screen').isVisible());
  assert.equal((await state(H)).room,null);
  console.log('LOGO HOME DUEL CONFIRMATION AND TIMER CLEANUP PASS');

  await H.close();
  assert.deepEqual(errors,[]);
  console.log('ALL QUICK MATCH TESTS PASSED');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1})
