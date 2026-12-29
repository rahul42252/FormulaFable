// Observe the task already chosen by the game. Never load a level, submit a
// formula, change the engine or write to the campaign save.
(() => {
  const dialog=document.getElementById('lesson');
  const el=id=>document.getElementById('lesson-'+id);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const key=name=>'ff-tutorial:v1:'+(CloudLB?.getCurrentUser?.()?.id || 'guest')+':'+name;
  const memory=new Map();
  function read(name){
    try{return localStorage.getItem(key(name))}catch{return memory.get(key(name))}
  }
  function write(name,value){
    memory.set(key(name),value);
    try{localStorage.setItem(key(name),value)}catch{}
  }
  function settings(){
    el('auto').checked=read('auto')!=='off';
    el('disable').checked=!el('auto').checked;
  }
  el('auto').onchange=()=>{write('auto',el('auto').checked?'on':'off');settings()};
  el('disable').onchange=()=>{write('auto',el('disable').checked?'off':'on');settings()};
  document.getElementById('ux-dashboard').addEventListener('click',settings);
  window.__syncTutorialPreference = settings;
  settings();

  let lesson, misses=0, position=0, duration=0, frame, last, playing=false;
  let previous='';
  const seconds=16;
  function table(clip,phase){
    const rows=phase===3&&clip.after?clip.after:clip.rows;
    const grid=el('table');
    grid.replaceChildren();
    const head=grid.insertRow();
    for(const letter of ['',...'HIJ'.slice(0,rows[0].length)]){
      const cell=document.createElement('th');
      cell.textContent=letter;
      head.append(cell);
    }
    const selected=new Set();
    for(const m of clip.formula.matchAll(/([HIJ])(\d+)(?::([HIJ])(\d+))?/g)){
      for(let c=m[1].charCodeAt(0);c<=(m[3]||m[1]).charCodeAt(0);c++)
        for(let r=+m[2];r<=+(m[4]||m[2]);r++)selected.add(String.fromCharCode(c)+r);
    }
    rows.forEach((row,i)=>{
      const tr=grid.insertRow();
      const label=document.createElement('th');
      label.textContent=i+8;
      tr.append(label);
      row.forEach((value,j)=>{
        const td=tr.insertCell();
        td.textContent=value;
        if(phase>0&&(clip.after||selected.has('HIJ'[j]+(i+8))))td.className='lit';
      });
    });
  }
  function paint(){
    const idx=Math.min(lesson.clips.length-1,Math.floor(position/seconds));
    const t=position-idx*seconds;
    const clip=lesson.clips[idx];
    const phase=t<2?0:t<5?1:t<10?2:3;
    const finished=position>=duration;
    if(finished&&previous!=='done'){
      const task=getCurrentLevel();
      el('task').textContent='Your turn · '+task.description;
    }else if(!finished&&previous==='done'){
      el('task').textContent=getCurrentLevel().title;
    }
    const step=finished?'done':idx+':'+phase;
    if(previous!==step){
      previous=step;
      el('title').textContent=clip.key+(lesson.clips.length>1?' · '+(idx+1)+'/'+lesson.clips.length:'');
      el('tip').textContent=phase===0?'Follow along with Filo on a separate sample sheet.':
        phase===1?(clip.after?'Look at the selected data before the change.':'Follow the highlighted cells in the example.') :
        phase===3&&lesson.check&&idx===lesson.clips.length-1?((lesson.bonus?'Repair tip: ':'Your turn: ')+lesson.check):clip.tip;
      el('result').textContent=phase===3?(clip.after?'✓ Applied':clip.result):'—';
      el('label').textContent=clip.after?'Preview':'Result';
      dialog.dataset.phase=phase;
      table(clip,phase);
    }
    const length=phase<2?0:(reduced.matches || document.documentElement.dataset.reduceMotion==="true")?clip.formula.length:Math.ceil(clip.formula.length*Math.min(1,(t-5)/4));
    const formula=clip.formula.slice(0,length);
    if(el('formula').textContent!==formula)el('formula').textContent=formula;
    el('seek').value=position;
    el('clock').textContent=Math.floor(position)+' / '+duration+'s';
  }
  function pause(){
    cancelAnimationFrame(frame);
    playing=false;
    el('pause').textContent='Play';
  }
  function tick(now){
    position=Math.min(duration,position+Math.max(0,now-last)/1000);
    last=now;
    paint();
    if(position>=duration)pause();
    else frame=requestAnimationFrame(tick);
  }
  function play(){
    pause();
    if(position>=duration)position=0;
    playing=true;
    el('pause').textContent='Pause';
    last=performance.now();
    frame=requestAnimationFrame(tick);
  }
  el('pause').onclick=()=>playing?pause():play();
  el('replay').onclick=()=>{position=0;play()};
  el('seek').oninput=()=>{position=+el('seek').value;last=performance.now();paint()};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  el('play').onclick=el('skip').onclick=()=>dialog.close();
  dialog.onclose=()=>{if(!dialog.open)pause()};
  function show(){
    if(!lesson||gameScreen.hidden||currentMode!=='campaign'||dialog.open)return;
    settings();
    position=0;
    previous='';
    duration=seconds*lesson.clips.length;
    el('seek').max=duration;
    el('location').textContent='WORLD '+(currentWorldIndex+1)+'  /  LEVEL '+(currentLevelIndex+1);
    el('task').textContent=getCurrentLevel().title;
    paint();
    dialog.showModal();
    window.FFAnalytics?.feature('tutorial');
    write('seen:'+lesson.id,'1');
    lesson.keys.forEach(k=>write('skill:'+k,'1'));
    if((reduced.matches || document.documentElement.dataset.reduceMotion==="true")){position=9;paint();pause()}
    else play();
  }
  el('watch').onclick=show;
  window.addEventListener('ff:miss',()=>{
    if(lesson&&currentMode==='campaign'&&++misses===2){
      el('watch').textContent='▶ Stuck? Review the tutorial';
      el('watch').classList.add('suggest');
    }
  });
  function refresh(){
    pause();
    if(dialog.open)dialog.close();
    lesson=null;
    misses=0;
    el('watch').hidden=true;
    if(gameScreen.hidden||currentMode!=='campaign')return;
    const world=getCurrentWorld(), level=getCurrentLevel();
    lesson=window.FableLessons.build(world.worldNumber,level);
    if(!lesson)return;
    el('watch').hidden=false;
    el('watch').classList.remove('suggest');
    el('watch').textContent='▶ Watch tutorial';
    const solved=gameState.levelScores.has(levelKey(world.worldNumber,level.levelNumber));
    if(!solved&&read('auto')!=='off'&&!read('seen:'+lesson.id)&&
      lesson.keys.some(k=>!read('skill:'+k))&&!document.querySelector('dialog[open]'))show();
  }
  // The game switches screens before or after setting the title depending on entry point.
  let queued=false;
  function schedule(){
    if(queued)return;
    queued=true;
    queueMicrotask(()=>{queued=false;refresh()});
  }
  new MutationObserver(schedule).observe(taskTitle,{childList:true});
  new MutationObserver(schedule).observe(gameScreen,{attributes:true,attributeFilter:['hidden']});
  refresh();
})();
