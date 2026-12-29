const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH || 'playwright-core');
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const root=process.argv[2]||path.resolve(__dirname,'..'), mode=process.argv[3]||'first_wins', fault=process.argv[4]||'drop';
const clients=new Map(), drop={claim:0,advance:0}, presenceCalls={A:[],B:[]}, maxPresence={A:0,B:0}, violations=[];
function attachWS(ws,label){
  const client={ws,label,rooms:new Map()}; clients.set(ws,client);
  const send=(c,packet)=>{try{c.ws.send(JSON.stringify(packet))}catch{}};
  function snapshot(topic){
    const state={};
    for(const c of clients.values()){const entry=c.rooms.get(topic); if(entry?.meta) state[entry.key]={metas:[entry.meta]}}
    for(const c of clients.values())if(c.rooms.has(topic))send(c,{topic,event:'presence_state',payload:state});
  }
  ws.onMessage(raw=>{
    let p;try{p=JSON.parse(raw)}catch{return}
    if(p.event==='phx_join'){
      client.rooms.set(p.topic,{key:p.payload.config?.presence?.key||label,meta:null});
      send(client,{topic:p.topic,event:'phx_reply',payload:{status:'ok',response:{}},ref:p.ref});
      snapshot(p.topic);
    }else if(p.event==='presence'){
      const room=client.rooms.get(p.topic); if(!room)return;
      presenceCalls[label].push(Date.now());presenceCalls[label]=presenceCalls[label].filter(t=>Date.now()-t<30000);
      maxPresence[label]=Math.max(maxPresence[label],presenceCalls[label].length);
      if(presenceCalls[label].length>5){
        violations.push({label,count:presenceCalls[label].length});
        send(client,{topic:p.topic,event:'system',payload:{status:'error',message:'ClientPresenceRateLimitReached'}});
        send(client,{topic:p.topic,event:'phx_close',payload:{}});
        client.rooms.delete(p.topic);snapshot(p.topic);return;
      }
      room.meta={...p.payload.payload,phx_ref:label+'-'+p.ref};snapshot(p.topic)
    }else if(p.event==='broadcast'){
      let ev=p.payload.event,d=p.payload.payload;
      for(const c of clients.values())if(c.rooms.has(p.topic)){
        if(fault==='drop'&&c.label==='A'&&client.label==='B'&&(
            ev==='duel_round_claim'&&d.roundIndex===1 || ev==='duel_advance_round'&&d.nextRound===2)){
          if(ev==='duel_round_claim')drop.claim++; else drop.advance++;continue;
        }
        send(c,{topic:p.topic,event:'broadcast',payload:p.payload});
      }
    }else if(p.event==='phx_leave'){client.rooms.delete(p.topic);snapshot(p.topic);}
  });
  ws.onClose(()=>{const topics=[...client.rooms.keys()];clients.delete(ws);topics.forEach(snapshot)});
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
 try{
  const A=await b.newPage({viewport:{width:390,height:844}}),B=await b.newPage({viewport:{width:1366,height:900}});let errors=[];
  for(const [p,label] of [[A,'A'],[B,'B']]){
   p.setDefaultTimeout(10000);p.on('pageerror',e=>errors.push(label+': '+e.message));
   if(fault!=='live') await p.routeWebSocket('**/*',ws=>attachWS(ws,label));
   await p.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.hostname==='game.test'&&r.request().method()==='GET'){
      let f=path.join(root,u.pathname==='/'?'index.html':u.pathname);
      if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
    }
    return r.abort();
   });
  }
  await Promise.all([A.goto('http://game.test/'),B.goto('http://game.test/')]);
  await Promise.all([A,B].map(p=>p.waitForFunction(()=>/\d+ Online/.test(document.querySelector('.js-online-count')?.textContent||''))));
  if(fault==='live')await new Promise(r=>setTimeout(r,4000));
  await A.evaluate(theme=>{const el=document.getElementById('ux-theme');el.value=theme;el.dispatchEvent(new Event('change'))},'dark');await B.evaluate(theme=>{const el=document.getElementById('ux-theme');el.value=theme;el.dispatchEvent(new Event('change'))},'light');
  await A.click('#home-online-btn');await B.click('#home-online-btn');
  await A.click('#mp-create-btn');
  const room=await A.locator('#mp-room-code-display').innerText();await B.fill('#mp-join-code-input',room);await B.click('#mp-join-btn');
  await Promise.all([A,B].map(p=>p.waitForFunction(()=>document.querySelector('#mp-room-players').children.length===2)));
  await A.selectOption('#mp-fn-select','SUM');await A.selectOption('#mp-mode-select',mode);await A.click('#mp-start-match-btn');
  await Promise.all([A,B].map(p=>p.waitForFunction(()=>currentMode==='multiplayer'&&getCurrentLevel()&&document.querySelector('#mp-overlay').hidden)));
  const state=p=>p.evaluate(()=>({round:mpRun.round,score:mpRun.totalScore,wins:mpRun.roundWins,claim:mpRun.roundWinner?.winnerName||null,title:getCurrentLevel()?.title,formula:getCurrentLevel()?.solution,cells:JSON.stringify(getCurrentLevel()?.cells),res:!document.querySelector('#mp-results-view').hidden&&!document.querySelector('#mp-overlay').hidden,feed:document.querySelector('#feedback-box')?.innerText?.slice(0,100)}));
  const submit=async(p,formula)=>{await p.click('#ux-expand');await p.fill('#ux-long',formula);await p.click('#ux-apply');await p.click('#submit-btn')};
  let rounds=[];
  for(let i=0;i<5;i++){
    const before=await Promise.all([state(A),state(B)]);
    assert.equal(before[0].round,i);assert.equal(before[1].round,i);assert.equal(before[0].formula,before[1].formula);assert.equal(before[0].cells,before[1].cells);
    const winner=i%2===0?A:B;
    await submit(winner,before[0].formula);
    if(mode==='bonus_race'){
      await new Promise(r=>setTimeout(r,1000));
      const loser=winner===A?B:A;
      await submit(loser,before[0].formula);
    }
    await Promise.all([A,B].map(p=>p.waitForFunction(old=>mpRun.round>old||(!document.querySelector('#mp-results-view').hidden&&!document.querySelector('#mp-overlay').hidden),i,{timeout:16000})));
    const after=await Promise.all([state(A),state(B)]);
    rounds.push({round:i+1,after:after.map(z=>({round:z.round+1,score:z.score,wins:z.wins,results:z.res}))});console.log(JSON.stringify(rounds.at(-1)));
    if(after.some(z=>z.res)){assert(after.every(z=>z.res));break;}
  }
  await Promise.all([A,B].map(p=>p.locator('#mp-results-view').waitFor({state:'visible',timeout:8000})));
  const result=await Promise.all([A,B].map(state));
  assert.equal(result[0].wins,3);assert.equal(result[1].wins,2);
  if(fault==='drop'){assert(drop.claim>0);assert(drop.advance>0)}
  assert.deepEqual(errors,[]);assert.deepEqual(violations,[]);console.log(JSON.stringify({maxPresence,violations}));
  console.log(JSON.stringify({PASS:true,mode,fault,drop,final:result.map(z=>({score:z.score,wins:z.wins})),resultTitles:await Promise.all([A,B].map(p=>p.locator('#mp-winner-title').innerText()))}));
 }finally{await b.close()}
})().catch(e=>{console.error('TEST FAILED:',e.stack);process.exitCode=1});
