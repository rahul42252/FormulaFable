(() => {
  const dialog=document.getElementById('club');
  const el=id=>document.getElementById('club-'+id);
  const make=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;return n};
  const tiers=[['Bronze',1],['Silver',250],['Gold',400],['Diamond',550],['Legend',700]];
  const division=points=>tiers.reduce((i,[,min],j)=>points>=min?j:i,-1);
  const awards=[[10,'Excel Fundamentals'],[25,'Intermediate Excel'],[50,'Advanced Excel'],
    [75,'Data Analysis'],[100,'Formula Fable Master']];
  const finished=()=>WORLDS.filter(w=>getWorldCompletedCount(w)===w.levels.length).length;
  const link='https://formulafable.itch.io/formula-fable';
  let request,certificate,caption,filename;
  function showTiers(active){
    el('tiers').replaceChildren(...tiers.map(([name,min],i)=>{
      const label=make('span',name);
      label.append(make('b',min+'+'));
      if(i===active)label.classList.add('current');
      return label;
    }));
  }

  function leagueEnabled(){
    return !document.getElementById('map-leaderboard-btn').hidden &&
      !document.getElementById('map-timed-btn').hidden;
  }
  async function league(){
    if(!leagueEnabled())return page('milestones');
    request?.abort();
    const controller=request=new AbortController();
    const monday=new Date();
    monday.setUTCHours(0,0,0,0);
    monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    const week=7*86400000;
    const format=new Intl.DateTimeFormat('en',{month:'short',day:'numeric',timeZone:'UTC'});
    el('week').textContent=format.format(monday)+' – '+format.format(+monday+week-1)+' · UTC';
    el('rank').textContent='Weekly sprint league';
    el('change').textContent='Checking standings…';
    el('run').hidden=document.getElementById('map-timed-btn').hidden;
    el('board').replaceChildren();
    showTiers(-1);
    const timer=setTimeout(()=>controller.abort(),12000);
    try{
      const account=CloudLB.getCurrentUser()?.id;
      const [current,previous]=await Promise.all([
        CloudLB.fetchSprintWeek(monday,new Date(+monday+week),controller.signal),
        account?CloudLB.fetchSprintWeek(new Date(+monday-week),monday,controller.signal).catch(()=>null):null
      ]);
      if(controller!==request)return;
      if(account!==CloudLB.getCurrentUser()?.id)return league();
      const {mine,standings}=current;
      el('change').textContent=account?'Finish a sprint to join this week’s standings.':'Sign in before a sprint to rank this week.';
      if(mine){
        const rank=standings.findIndex(r=>r.isUser);
        const d=division(mine.score);
        const prior=division(previous?.mine?.score||0);
        const change=prior<0?'':prior===d?'Same division as last week. ': (prior<d?'Up':'Down')+' from '+tiers[prior][0]+' last week. ';
        showTiers(d);
        el('rank').textContent=tiers[d][0]+' · '+mine.score+' pts'+(rank<0?'':' · #'+(rank+1));
        el('change').textContent=change+(tiers[d+1]?(tiers[d+1][1]-mine.score)+' more points in one sprint to reach '+tiers[d+1][0]+'.':'You reached the highest division!');
      }
      if(!standings.length)el('board').append(make('p','No qualifying sprints yet. Set the first score!'));
      standings.forEach((r,i)=>{
        const row=make('div','');
        row.className='club-row'+(r.isUser?' mine':'');
        row.append(make('b','#'+(i+1)),make('strong',r.name+(r.isUser?' · You':'')),
          make('small',r.seconds==null?'':r.seconds+'s'),make('b',r.score+' pts'));
        el('board').append(row);
      });
    }catch{
      if(controller===request)el('change').textContent='Standings unavailable. Refresh to try again.';
    }finally{clearTimeout(timer)}
  }
  function milestones(){
    const count=finished();
    const next=awards.find(([n])=>n>count);
    el('progress').textContent=count+' of '+WORLDS.length+' worlds complete';
    el('meter').value=count;
    el('next').textContent=next?(next[0]-count)+' more to earn '+next[1]+'.':'You earned all five certificates!';
    el('awards').replaceChildren(...awards.map(award=>{
      const [n,title]=award;
      const row=make('div','');
      row.className='club-row';
      row.append(make('span',n+' worlds'),make('b',title));
      if(count>=n){
        const view=make('button','View ↗');
        view.setAttribute('aria-label','View '+title);
        view.onclick=()=>page('card',award);
        row.append(view);
      }else row.append(make('span','Locked'));
      return row;
    }));
  }

  // Images are drawn on this device. The editable display name never updates a profile.
  function draw(){
    const canvas=el('art');
    const ctx=canvas.getContext('2d');
    const name=el('name').value.trim()||'Excel Explorer';
    const ink='#092f34',pine='#075c48',mint='#67f5ba',gold='#eec477';
    const date=new Date().toLocaleDateString('en-GB',{year:'numeric',month:'long',day:'numeric'});
    canvas.width=certificate?1500:1080;
    canvas.height=certificate?1000:1080;
    function box(x,y,w,h,fill,r=0){
      ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
    }
    function text(value,x,y,size,color,weight=700,width=900,align='center',family='Arial'){
      ctx.fillStyle=color;ctx.textAlign=align;
      do{ctx.font=weight+' '+size--+'px '+family}while(ctx.measureText(value).width>width&&size>16);
      ctx.fillText(value,x,y,width);
    }
    function seal(x,y){
      ctx.save();ctx.translate(x,y);
      for(let i=0;i<24;i++){ctx.rotate(Math.PI/12);box(-62,-62,124,124,gold,16)}
      ctx.beginPath();ctx.arc(0,0,60,0,Math.PI*2);ctx.fillStyle=pine;ctx.fill();
      text('ƒx',0,16,52,'white',700,110,'center','Georgia');ctx.restore();
    }
    if(certificate){
      const [n,title]=certificate;
      box(0,0,1500,1000,ink);box(24,24,1452,952,gold);box(28,28,1444,944,'#fffdf6');
      box(60,60,1380,880,'#e1d1a8');box(62,62,1376,876,'#fffdf6');
      seal(750,164);
      text('F O R M U L A   F A B L E',750,291,28,pine);
      text('Certificate of Completion',750,390,82,ink,400,1300,'center','Georgia');
      text('Presented to',750,475,31,pine,400);
      text(name,750,572,80,ink,700,1180,'center','Georgia');
      box(310,608,880,2,'#cda561');
      text('For completing '+n+' worlds and '+(n*6)+' campaign challenges',750,676,35,ink,400,1250);
      text(title,750,762,57,pine,700,1200);
      text('In-game achievement   /   Issued '+date,750,878,27,ink,400);
      caption='I earned '+title+' by completing '+n+' worlds in Formula Fable! '+link;
      filename='Formula-Fable-'+n+'-worlds.png';
    }else{
      const solved=getTotalCompletedCount(),count=finished(),score=getTotalScore();
      const gradient=ctx.createLinearGradient(0,0,1080,1080);
      gradient.addColorStop(0,'#0a2537');gradient.addColorStop(1,'#075343');
      box(0,0,1080,1080,gradient);
      for(let i=0;i<1080;i+=60){box(i,0,1,1080,'#ffffff0c');box(0,i,1080,1,'#ffffff0c')}
      box(70,68,78,78,mint,20);text('fx',109,123,46,ink);
      text('Formula Fable',174,125,50,'white',800,670,'left');
      text('EXCEL CHALLENGE',1000,116,24,mint,700,310,'right');
      text(name,76,277,68,'white',700,930,'left');
      text(score.toLocaleString('en-US'),65,471,174,mint,800,920,'left');
      text('TOTAL POINTS',78,533,32,'white',700,920,'left');
      const stats=[[count,'WORLDS'],[solved,'SOLVED'],[gameState.unlockedBadges.size,'BADGES']];
      stats.forEach(([n,title],i)=>{
        const x=72+318*i;
        box(x,604,298,191,'#ffffff14',24);
        text(String(n),x+149,705,77,'white');text(title,x+149,757,26,mint);
      });
      text('Can you beat my score?',76,921,60,gold,700,930,'left');
      text(link.slice('https://'.length),78,997,35,'white',400,930,'left');
      caption='I solved '+solved+' Excel challenges in Formula Fable and scored '+score+' points. Can you beat my score? '+link;
      filename='Formula-Fable-score.png';
    }
    canvas.setAttribute('aria-label',name+' · '+caption);
    el('status').textContent='';
  }
  function page(id,award=null){
    request?.abort();
    request=null;
    for(const section of dialog.querySelectorAll('section'))section.hidden=section!==el(id);
    for(const btn of dialog.querySelectorAll('[data-page]'))btn.setAttribute('aria-pressed',btn.dataset.page===(award?'milestones':id));
    certificate=award;
    if(id==='league')league();
    if(id==='milestones')milestones();
    if(id==='card'){
      el('back').hidden=el('pdf').hidden=!award;
      draw();
    }
    dialog.scrollTop=0;
  }
  for(const btn of document.querySelectorAll('.club-open'))btn.onclick=()=>{
    el('name').value=playerProfile.playerName||'Excel Explorer';
    dialog.showModal();
    dialog.querySelector('[data-page=league]').hidden=!leagueEnabled();
    page(leagueEnabled()?'league':'milestones');
  };
  for(const btn of dialog.querySelectorAll('[data-page]'))btn.onclick=()=>page(btn.dataset.page);
  el('close').onclick=()=>dialog.close();
  dialog.onclose=()=>{request?.abort();request=null};
  el('back').onclick=()=>page('milestones');
  el('refresh').onclick=league;
  el('run').onclick=()=>{
    if(!leagueEnabled())return page('milestones');
    dialog.close();
    document.getElementById('map-timed-btn').click();
  };
  el('name').oninput=draw;
  el('download').onclick=()=>Extras.downloadCanvasPng(el('art'),filename);
  el('pdf').onclick=()=>Extras.printCertificatePdf(el('art'),el('status'));
  el('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(caption);el('status').textContent='Caption copied.'}
    catch{el('status').textContent=caption}
  };
  el('share').onclick=async()=>{
    const status=el('status');
    try{
      const file=await new Promise(resolve=>el('art').toBlob(blob=>resolve(blob&&new File([blob],filename,{type:'image/png'}))));
      if(file&&navigator.canShare?.({files:[file]})){
        await navigator.share({files:[file],text:caption});
        status.textContent='Shared.';
        return;
      }
    }catch(error){if(error.name==='AbortError')return}
    Extras.downloadCanvasPng(el('art'),filename);
    status.textContent='Image downloaded. Attach it to your post and use Copy caption.';
  };
})();
