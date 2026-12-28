// Career practice is isolated from campaign state, scoring and cloud writes.
(() => {
  const roles=[
    {title:'Data analyst',questions:[
      ['Totals','Estimate our market size. How many people lived in the five listed states in July 2024 combined?','=SUM(C2:C6)','Sum the 2024 column only. These states are a sample, not a national total.'],
      ['Criteria','For a hiring brief, add only the December job gains. Ignore industries that lost jobs. Answer in thousands.','=SUMIF(C2:C7,">0")','Keep positive changes before summing. Negative entries represent job losses.'],
      ['Ratios','What was the combined population growth rate across these four states from 2023 to 2024? Give the unrounded fraction.','=(SUM(C2:C5)-SUM(B2:B5))/SUM(B2:B5)','Use the combined starting population as the denominator. Averaging state rates would weight small and large states equally.'],
      ['Lookups','Which listed industry had the largest monthly increase in payroll jobs in November? Return its name.','=INDEX(A2:A6,MATCH(MAX(C2:C6),C2:C6,0))','Find the highest November change, then use its position to select the industry.'],
      ['Criteria','How many of these markets had at least 10 million residents in 2023 and fewer than 20 million in 2024?','=COUNTIFS(B2:B7,">=10000000",C2:C7,"<20000000")','Apply the lower bound to 2023 and the upper bound to 2024. Both must hold for the same state.']
    ]},
    {title:'Finance associate',questions:[
      ['Totals','Calculate the change in Apple net sales from FY24 to FY25 across just the four categories shown. Answer in USD millions.','=SUM(B2:B5)-SUM(C2:C5)','Subtract the prior year total from the latest total. This extract excludes one category.'],
      ['Logic','Flag the Apple market in row 2. Return "Review" if FY25 sales fell below FY24, otherwise "OK".','=IF(B2<C2,"Review","OK")','The latest year is on the left. Compare each market with its own prior year.'],
      ['Ratios','Calculate the Microsoft net profit margin for the year in row 2. Return a percentage number rounded to two decimals, such as 18.25.','=ROUND(D2/B2*100,2)','Divide net income by revenue, convert to a percentage and round at the end.'],
      ['Lookups','Look up Microsoft’s FY25 accrued compensation using the label "Accrued pay". Return USD millions.','=VLOOKUP("Accrued pay",A2:C6,2,0)','Use an exact match. Column two contains the current year.'],
      ['Criteria','For the Apple assets shown, sum FY25 balances only where the FY24 balance was at least $30 billion. Answer in USD millions.','=SUMIF(C2:C6,">=30000",B2:B6)','The table uses millions, so the threshold is 30,000. Test FY24 and sum FY25.']
    ]},
    {title:'Operations coordinator',questions:[
      ['Totals','How much did inbound volume exceed outbound volume across these Los Angeles port months? Return the difference in TEUs.','=SUM(B2:B6)-SUM(C2:C6)','Subtract total exports from total imports. Column D already includes both directions.'],
      ['Logic','For the month in row 2, return "Peak" when international traffic reached 11 million passengers or more. Otherwise return "Normal".','=IF(C2>=11,"Peak","Normal")','Traffic is expressed in millions. Compare international passengers directly with 11.'],
      ['Ratios','What percentage of the listed export volume consisted of empty containers? Return a percentage number rounded to one decimal.','=ROUND(SUM(C2:C5)/SUM(D2:D5)*100,1)','Divide total empty exports by total exports before rounding.'],
      ['Lookups','Look up October domestic passenger volume using "Oct". Return the figure in millions.','=VLOOKUP("Oct",A2:C7,3,0)','Match the month exactly. Domestic volume is in the third column on this sheet.'],
      ['Criteria','For months with at least 450,000 loaded inbound TEUs, total the loaded outbound TEUs. Use the six listed months only.','=SUMIF(B2:B7,">=450000",C2:C7)','Test inbound volume in B, then sum the corresponding outbound figures in C.']
    ]}
  ];
  const {sheet}=window.FableInterviewData;
  function worksheet(sample){
    const {rows,unit,links,source}=sample;
    const letters=rows[0].map((_,i)=>'<th>'+'ABCD'[i]+'</th>').join('');
    const body=rows.map((row,j)=>'<tr><th>'+(j+1)+'</th>'+row.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('');
    const attribution=links.map(([label,url])=>'<a target="_blank" rel="noopener noreferrer" href="'+url+'">'+label+' ↗</a>').join(' ');
    return '<p class="career-unit">'+unit+'</p><table aria-label="Interview worksheet"><thead><tr><th></th>'+letters+'</tr></thead><tbody>'+body+'</tbody></table><div class="career-source">'+(source==='air'?'US BTS · ':'Source · ')+attribution+'</div>';
  }
  const by=id=>document.getElementById('career-'+id);
  const modal=document.createElement('dialog');
  modal.id='career';
  modal.setAttribute('aria-labelledby','career-title');
  modal.innerHTML='<header><h2 id="career-title">Career practice</h2><button id="career-close" aria-label="Close career practice">✕</button></header><nav aria-label="Career tools"><button data-tab="interview">Interview</button><button data-tab="pro">Pro</button><button data-tab="teams">Teams</button></nav><div id="career-body"></div>';
  document.body.append(modal);
  const content=by('body');
  const storage=()=> 'ff-career:v2:'+(window.FormulaQuestCloudLB?.getCurrentUser()?.id||'guest');
  let role=0,run=null,timer,history=[],owner,teamCode='',tab='interview';
  const options=()=>roles.map((r,i)=>'<option value="'+i+'" '+(role===i?'selected':'')+'>'+r.title+'</option>').join('');
  const roleSelect=()=>'<label>Job role<select id="career-role">'+options()+'</select></label>';
  const pace='<label>Time limit<select id="career-time"><option value="10">10 minutes</option><option value="5">5 minutes</option><option value="0">Untimed</option></select></label>';
  const hero=(tag,title,note)=>'<div class="career-hero"><small>'+tag+'</small><h3>'+title+'</h3><p>'+note+'</p></div>';
  const action=(id,label)=>'<button class="career-main" id="career-'+id+'">'+label+'</button>';
  const percent=r=>Math.round(r.answers.filter(a=>a.ok).length/r.answers.length*100);
  const seed=()=>Math.floor(Math.random()*9000)+1000;
  const clock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
  function view(html){
    content.innerHTML=html;
    modal.scrollTop=0;
  }
  function reset(){
    clearInterval(timer);
    run=null;
    owner=storage();
    try{
      history=JSON.parse(localStorage.getItem(owner)||'[]');
      if(!Array.isArray(history))history=[];
    }catch{history=[]}
    teamCode='';
    show('interview');
  }
  by('open').onclick=()=>{reset();modal.showModal()};
  by('close').onclick=()=>modal.close();
  modal.onclose=()=>{clearInterval(timer);run=null;content.replaceChildren()};
  for(const b of modal.querySelectorAll('[data-tab]'))b.onclick=()=>show(b.dataset.tab);
  function show(id){
    tab=id;
    modal.querySelector('nav').hidden=false;
    for(const b of modal.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',b.dataset.tab===id);
    if(id==='interview')interview();
    if(id==='pro')pro();
    if(id==='teams')teams();
  }
  function interview(){
    view(hero('MOCK INTERVIEW · 5 QUESTIONS','Can you solve a real work task?','Five different worksheets with published figures. Review the source and worked solution for each question.')+
      '<div class="career-row">'+roleSelect()+pace+'</div><p id="career-skills"></p>'+
      action('start','Start interview →')+'<p>One submission per question. Each formula is checked against a second sample of real records. Closing ends the attempt. Your campaign score and streak stay untouched.</p>');
    const update=()=>{
      role=Number(by('role').value);
      by('skills').textContent='Skills tested · '+[...new Set(roles[role].questions.map(q=>q[0]))].join(' · ');
    };
    by('role').onchange=update;
    update();
    by('start').onclick=()=>start(role,Number(by('time').value),seed());
  }

  function evaluate(rows,formula){
    const cells={};
    rows.forEach((row,i)=>row.forEach((value,j)=>cells['ABCD'[j]+(i+1)]=value));
    return evaluateScenarioWithHyperFormula({cells,targetCell:'E6',solution:formula});
  }
  function start(r,minutes,n,team='',ids=[0,1,2,3,4]){
    if(owner!==storage())return reset();
    role=r;
    run={role:r,n,team,minutes,ids,answers:[],started:Date.now()};
    modal.querySelector('nav').hidden=true;
    question();
    timer=setInterval(tick,500);
    tick();
  }
  function tick(){
    if(!run)return;
    if(owner!==storage())return reset();
    const elapsed=Math.floor((Date.now()-run.started)/1000);
    const remaining=run.minutes*60-elapsed;
    if(run.minutes&&remaining<=0)return finish(true);
    by('clock').textContent=run.minutes?clock(remaining)+' left':clock(elapsed)+' elapsed';
    by('clock').classList.toggle('career-warn',!!run.minutes&&remaining<60);
  }
  function question(){
    const i=run.answers.length;
    const q=roles[role].questions[run.ids[i]];
    const sample=sheet(role,run.ids[i],run.n);
    view('<div class="career-row"><small>'+roles[role].title+'</small><b id="career-clock" style="text-align:right"></b></div>'+
      '<progress value="'+(i+1)+'" max="'+run.ids.length+'"></progress><small>QUESTION '+(i+1)+' OF '+run.ids.length+'</small>'+
      '<h3>'+q[1]+'</h3>'+worksheet(sample)+
      '<form id="career-answer"><label>Your Excel formula<input id="career-formula" placeholder="=…" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300"></label><p id="career-error" role="alert"></p>'+
      '<div class="career-row"><button type="button" id="career-skip">Skip</button>'+action('submit',i+1===run.ids.length?'Finish & review':'Submit & next →')+'</div></form>');
    by('answer').onsubmit=e=>{e.preventDefault();answer(false)};
    by('skip').onclick=()=>answer(true);
    by('formula').focus({preventScroll:true});
  }
  function answer(skip){
    tick();
    if(!run)return;
    const formula=skip?'':by('formula').value.trim();
    const id=run.ids[run.answers.length];
    const solution=roles[role].questions[id][2];
    let ok=false;
    if(!skip){
      const rows=sheet(role,id,run.n).rows;
      const refs=formula.replace(/"[^"]*"/g,'').matchAll(/([A-D])\$?([2-7])\b/gi);
      const usesData=[...refs].some(([,col,row])=>+row<=rows.length&&'ABCD'.indexOf(col.toUpperCase())<rows[0].length);
      if(!formula.startsWith('=')||!usesData){
        by('error').textContent='Start with = and reference the data in rows 2–'+rows.length+'.';
        return;
      }
      try{
        ok=[rows,sheet(role,id,run.n,true).rows].every(rows=>matchesExpectedAnswer(evaluate(rows,formula),evaluate(rows,solution)));
      }catch{ok=false}
    }
    run.answers.push({id,ok,formula});
    if(run.answers.length===run.ids.length)return finish(false);
    question();
    tick();
  }
  function finish(expired){
    clearInterval(timer);
    if(owner!==storage())return reset();
    const result=run;
    run=null;
    const {answers,ids,team,minutes,n}=result;
    for(const id of ids.slice(answers.length))answers.push({id,ok:false,formula:''});
    const seconds=expired?minutes*60:Math.floor((Date.now()-result.started)/1000);
    const item={date:new Date().toISOString(),role,team,seconds,answers:answers.map(({id,ok})=>({id,ok}))};
    history=[item,...history].slice(0,100);
    let saved=true;
    try{localStorage.setItem(owner,JSON.stringify(history))}catch{saved=false}
    const misses=answers.filter(a=>!a.ok).map(a=>a.id);
    const score=percent(item);
    view(hero(expired?'TIME UP':team?'TEAM TRAINING':'SESSION COMPLETE',score+'% · '+(ids.length-misses.length)+' of '+ids.length+' correct',
      roles[role].title+' · '+clock(seconds)+(team?' · '+team:''))+
      '<p>'+(misses.length?'Expand a question to compare your formula with a worked example.':'Every answer passed both datasets. Try another role or a shorter timer.')+'</p>'+
      '<div id="career-feedback"></div><div class="career-row">'+
      (misses.length?action('retry','Retry missed'):'')+'<button id="career-report">Save CSV</button><button id="career-done">Done</button></div>'+
      '<p>'+(saved?'Results saved in this browser.':'Browser storage unavailable. Download the report to keep this result.')+'</p>');
    answers.forEach(({id,ok,formula},i)=>{
      const [skill,prompt,solution,tip]=roles[role].questions[id];
      const details=document.createElement('details');
      details.innerHTML='<summary class="'+(ok?'career-good':'')+'">'+(i+1)+'. '+skill+' · '+(ok?'Correct':formula?'Review':'Skipped')+'</summary>'+
        '<p>'+prompt+'</p>'+worksheet(sheet(role,id,n))+'<p>Your answer</p><code></code><p>Example solution</p><code>'+solution+'</code><p>'+tip+'</p>';
      details.querySelector('code').textContent=formula||'No answer';
      const expected=document.createElement('p');
      expected.textContent='Expected result · '+evaluate(sheet(role,id,n).rows,solution);
      details.append(expected);
      by('feedback').append(details);
    });
    if(misses.length)by('retry').onclick=()=>start(role,0,n,'',misses);
    by('report').onclick=()=>download([item]);
    by('done').onclick=()=>show(team?'teams':tab);
  }
  const csvHeader='Date UTC,Assignment,Role,Seconds,Score percent,Question,Skill,Outcome';
  // Local aggregation accepts only the five rows of a single team export.
  // Report data is self-reported and never uploaded or retained on disk here.
  async function combine(files,code,r,output){
    const sessions=new Map();
    let invalid=0;
    for(const file of files){
      try{
        if(file.size>8192)throw Error();
        const lines=(await file.text()).trim().split(/\r?\n/);
        if(lines.shift()!==csvHeader||lines.length!==5)throw Error();
        const rows=lines.map(s=>s.split(','));
        const [date,assignment,title,secs,score]=rows[0];
        if(assignment!==code||title!==roles[r].title||!/^\d+$/.test(secs)||
           new Date(date).toISOString()!==date)throw Error();
        const flags=rows.map((row,i)=>{
          if(row.length!==8||row.slice(0,5).join()!==rows[0].slice(0,5).join()||
            row[5]!==String(i+1)||row[6]!==roles[r].questions[i][0]||
            !['Correct','Review'].includes(row[7]))throw Error();
          return Number(row[7]==='Correct');
        });
        if(score!==String(flags.reduce((a,b)=>a+b,0)*20))throw Error();
        sessions.set(date,flags);
      }catch{invalid++}
    }
    const count=sessions.size;
    const totals=roles[r].questions.map((q,i)=>[q[0],[...sessions.values()].reduce((sum,flags)=>sum+flags[i],0)]);
    const average=count?Math.round(totals.reduce((sum,t)=>sum+t[1],0)*20/count):0;
    output.innerHTML='<p>'+count+' unique attempts · '+invalid+' rejected · '+(files.length-count-invalid)+' duplicate(s)</p>';
    if(!count)return;
    output.innerHTML+='<strong>Group average · '+average+'%</strong>'+
      totals.map(([skill,total],i)=>'<p>Q'+(i+1)+' · '+skill+' · '+total+'/'+count+' correct</p>').join('')+
      '<p>Self-reported scores. Duplicate timestamps count once. Close this panel to clear the summary.</p>';
  }
  function download(items){
    // Export only fixed labels and numeric results, never submitted formulas.
    const rows=[csvHeader];
    for(const r of items)for(const a of r.answers){
      const spec=roles[r.role];
      rows.push([r.date,r.team||'Individual',spec.title,r.seconds,percent(r),a.id+1,spec.questions[a.id][0],a.ok?'Correct':'Review'].join(','));
    }
    const url=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.download='Formula-Fable-training.csv';
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  function pro(){
    view(hero('PRO · FREE PREVIEW','Your practice coach','Explore skill reports and focused drills. All 100 campaign worlds stay free.')+
      roleSelect()+'<div id="career-analysis"></div>'+
      '<details><summary>Pro membership preview</summary><p>Proposed pricing · ₹99 monthly or ₹799 yearly. No checkout, subscription or payment is active in this preview.</p></details>');
    function analyse(){
      role=Number(by('role').value);
      const sessions=history.filter(h=>h.role===role);
      const stats=new Map();
      roles[role].questions.forEach(([skill],i)=>{
        if(!stats.has(skill))stats.set(skill,{skill,right:0,count:0,ids:[]});
        stats.get(skill).ids.push(i);
      });
      for(const s of sessions)for(const a of s.answers){
        const row=stats.get(roles[role].questions[a.id][0]);
        row.count++;
        if(a.ok)row.right++;
      }
      const sorted=[...stats.values()].sort((a,b)=>(a.count?a.right/a.count:2)-(b.count?b.right/b.count:2));
      const first=sorted[0];
      const message=!sessions.length?'Choose a skill for a quick drill. Finish an interview to see your results here.':
        first.count&&first.right<first.count?'Recommended drill · '+first.skill:'Keep practising or try a different role.';
      by('analysis').innerHTML='<strong>'+sessions.length+(sessions.length===1?' session':' sessions')+' on this device</strong><p>'+message+'</p>'+
        sorted.map((s,i)=>'<div class="career-box career-row"><b>'+s.skill+'</b><span>'+(s.count?s.right+'/'+s.count+' correct':'Untried')+'</span><button data-drill="'+i+'">Practise →</button></div>').join('')+
        (sessions.length?'<button id="career-export">Export role history</button>':'')+
        '<p>Based on up to 100 recent career sessions in this browser, including retries and team exercises.</p>';
      for(const btn of by('analysis').querySelectorAll('[data-drill]'))btn.onclick=()=>start(role,0,seed(),'',sorted[+btn.dataset.drill].ids);
      if(sessions.length)by('export').onclick=()=>download(sessions);
    }
    by('role').onchange=analyse;
    analyse();
  }
  function teams(){
    view(hero('TEAM TRAINING','Run a shared exercise','Create a code for the same five questions, data and time limit. Send it to your team, then ask each participant to return their CSV report.')+
      '<div class="career-row">'+roleSelect()+pace+'</div>'+action('create','Create assignment code')+
      '<div class="career-box"><label>Enter or paste an assignment code<input id="career-code" maxlength="18" autocomplete="off" placeholder="FF2-…"></label>'+
      '<p id="career-info" role="status"></p><div class="career-row"><button id="career-copy">Copy code</button>'+action('join','Start exercise')+'</div></div>'+
      '<div id="career-history"></div><p>Codes reproduce the exercise on another device running this version. Results stay local. There is no shared employee directory or automatic reporting.</p>');
    let selected;
    function parse(){
      by('copy').textContent='Copy code';
      const code=by('code').value.trim().toUpperCase();
      const parts=/^FF2-([123])-(0|5|10)-([1-9][0-9]{3})$/.exec(code);
      selected=null;
      by('history').replaceChildren();
      by('join').disabled=by('copy').disabled=!parts;
      if(!parts){
        by('info').textContent=code?'Check the assignment code.':'Create a code above or enter the one your trainer sent.';
        return;
      }
      teamCode=code;
      selected=[+parts[1]-1,+parts[2],+parts[3],code];
      by('role').value=String(selected[0]);
      by('time').value=String(selected[1]);
      by('info').textContent=roles[selected[0]].title+' · '+(selected[1]?selected[1]+' minutes':'Untimed');
      const items=history.filter(i=>i.team===code);
      if(items.length){
        by('history').innerHTML='<p>'+items.length+' local attempts · '+Math.round(items.reduce((a,r)=>a+percent(r),0)/items.length)+'% average</p><button id="career-team-export">Export assignment results</button>';
        by('team-export').onclick=()=>download(items);
      }
      const trainer=document.createElement('details');
      trainer.innerHTML='<summary>Combine team reports</summary><label>Load CSVs for this code<input type="file" multiple accept=".csv,text/csv"></label><p>Files are read only on this device.</p><div role="status"></div>';
      trainer.querySelector('input').onchange=e=>combine([...e.target.files],code,selected[0],trainer.querySelector('div'));
      by('history').append(trainer);
    }
    by('role').onchange=by('time').onchange=()=>{
      by('code').value='';
      teamCode='';
      parse();
    };
    by('code').value=teamCode;
    by('code').oninput=parse;
    by('create').onclick=()=>{
      by('code').value='FF2-'+(+by('role').value+1)+'-'+by('time').value+'-'+seed();
      parse();
    };
    by('join').onclick=()=>{if(selected)start(...selected)};
    by('copy').onclick=async()=>{
      try{await navigator.clipboard.writeText(teamCode);by('copy').textContent='Copied ✓'}
      catch{by('code').select();by('info').textContent='Copy the selected code using your keyboard.'}
    };
    parse();
  }
})();
