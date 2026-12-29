/* Creator insights: only aggregate RPC values. All charts and labels use DOM
   text nodes, no external libraries, tracking scripts or raw account access. */
(() => {
  "use strict";
  const $=id=>document.getElementById('cai-'+id);
  const n=v=>Math.max(0,Number(v)||0);
  const fmt=v=>n(v).toLocaleString();
  const pct=(a,b)=>n(b)>0?(100*n(a)/n(b)).toFixed(n(b)<10?0:1)+'%':'—';
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
  const empty=(e,s)=>e.replaceChildren(node('p','ca-muted',s));
  const stat=(label,value,detail)=>{const e=node('article','cai-stat');e.append(node('small','',label),node('strong','',value),node('small','',detail));return e};
  function bars(target,rows,denominator,emptyText='No observations for this period.'){
    target.replaceChildren();
    if(!rows.length){empty(target,emptyText);return;}
    const max=n(denominator)||Math.max(1,...rows.map(r=>n(r.value)));
    rows.forEach(r=>{
      const item=node('div','cai-metric'),track=node('div','cai-track'),fill=node('i');
      fill.style.width=Math.min(100,100*n(r.value)/max)+'%';track.append(fill);
      item.append(node('span','',r.label),track,node('b','',r.detail??fmt(r.value)));target.append(item);
    });
  }
  const svgNS='http://www.w3.org/2000/svg';
  function shape(tag,attrs={},label){const el=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));if(label!==undefined)el.textContent=label;return el}
  function interactive(el,label,detail){
    el.setAttribute('tabindex','0');el.setAttribute('role','img');el.setAttribute('aria-label',label);
    el.append(shape('title',{},label));['focus','pointerenter','click'].forEach(ev=>el.addEventListener(ev,()=>detail.textContent=label));
    el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();detail.textContent=label;}});
  }
  function chart(target,items,detail,type,metric){
    target.replaceChildren();
    if(!items.length){empty(target,'No data yet for this metric.');detail.textContent='';return;}
    const W=520,H=182,left=34,bottom=28,top=12,right=12,plotW=W-left-right,plotH=H-top-bottom;
    const max=Math.max(1,...items.map(x=>n(x.value))),ceil=Math.max(1,Math.ceil(max/4)*4);
    const x=i=>left+(type==='bars'?(i+.5)*plotW/items.length:items.length===1?plotW/2:i*plotW/(items.length-1)),y=v=>top+plotH*(1-n(v)/ceil);
    const svg=shape('svg',{viewBox:'0 0 '+W+' '+H,role:'group','aria-label':metric+' chart, select a point to see its value'});
    for(let k=0;k<=4;k++){const v=ceil*k/4,yy=y(v);svg.append(shape('line',{class:'grid',x1:left,x2:W-right,y1:yy,y2:yy}),shape('text',{x:left-5,y:yy+3,'text-anchor':'end'},String(Math.round(v))));}
    if(type==='line'){
      const points=items.map((r,i)=>x(i)+','+y(r.value)).join(' ');
      svg.append(shape('polygon',{points:x(0)+','+y(0)+' '+points+' '+x(items.length-1)+','+y(0),class:'area'}),shape('polyline',{points,class:'line'}));
    }
    const step=Math.max(1,Math.ceil(items.length/6));
    items.forEach((r,i)=>{
      const el=type==='bars'?shape('rect',{class:'cai-bin',x:x(i)-Math.max(3,plotW/items.length*.34),width:Math.max(6,plotW/items.length*.68),y:y(r.value),height:Math.max(2,y(0)-y(r.value)),rx:2}):shape('circle',{cx:x(i),cy:y(r.value),r:items.length>16?4:5});
      interactive(el,r.longLabel+' · '+fmt(r.value)+' '+metric.toLowerCase(),detail);svg.append(el);
      if(i%step===0||i===items.length-1)svg.append(shape('text',{x:x(i),y:H-9,'text-anchor':'middle'},r.label));
    });
    target.append(svg);detail.textContent='Select a point to see its exact value.';
  }
  let data=null;
  function redrawTrend(){
    if(!data)return;
    const metric=$('trend-select').value;
    const rows=metric==='signups'?data.insights?.signups:data.daily;
    const label={sessions:'Sessions',solving:'Solving sessions',signups:'Registrations'}[metric];
    chart($('trend'),(rows||[]).map(r=>({label:String(r.day).slice(5),longLabel:String(r.day)+' UTC',value:r[metric]})),$('trend-detail'),'line',label);
  }
  $('trend-select')?.addEventListener('change',redrawTrend);
  const sourceNames={source_itch:'itch.io',source_instagram:'Instagram',source_youtube:'YouTube',source_linkedin:'LinkedIn',source_facebook:'Facebook',source_search:'Search',source_direct:'Direct / no referrer',source_other:'Other referrer'};
  const countryName=code=>{try{return new Intl.DisplayNames(['en'],{type:'region'}).of(code)||code;}catch{return code}};
  function render(d){
    data=d;
    const i=d.insights||null, e=i?.detailEvents||{}, total=n(d.sessions);
    const regs=(i?.signups||[]).reduce((sum,r)=>sum+n(r.signups),0);
    const candidate=(d.levels||[]).filter(r=>n(r.starts)>=5&&n(r.starts)>n(r.solves)).slice().sort((a,b)=>n(b.starts)-n(b.solves)-(n(a.starts)-n(a.solves)))[0];
    $('period').textContent=(d.days||7)+'-day view';
    const trend=d.days===7&&i?.previousWeek!=null?n(i.previousWeek):null;
    $('summary').replaceChildren(
      stat('Campaign activation',pct(d.solving,d.started),fmt(d.solving)+' sessions with a solve out of '+fmt(d.started)+' starters.'),
      stat('Opt-in session growth',trend===null?'Not enough history':trend===0?(total?'New activity':'No change'):((total-trend>=0?'+':'')+((total-trend)*100/trend).toFixed(0)+'%'),trend===null?(d.days===30?'Switch to 7-day view for weekly comparison.':'Comparison requires a full preceding 7-day period.'):fmt(total)+' vs '+fmt(trend)+' prior-week sessions; today is partial.'),
      stat('Challenge to review',candidate?'W'+candidate.world+' · L'+candidate.level:'Not enough data',candidate?fmt(n(candidate.starts)-n(candidate.solves))+' starts without a recorded solve.':'Review after a challenge has at least five starts.')
    );
    redrawTrend();
    chart($('hours'),(i?.hours||[]).map(r=>({label:String(r.hour).padStart(2,'0'),longLabel:String(r.hour).padStart(2,'0')+':00 UTC',value:r.sessions})),$('hour-detail'),'bars','Sessions');
    bars($('journey'),[{label:'Game sessions',value:total},{label:'Campaign started',value:d.started},{label:'Completed a challenge',value:d.solving},{label:'World 3 opened',value:d.w3Started},{label:'World 4 gate prompt',value:d.w4Gated},{label:'Signup request sent',value:e.signup_requested}],total);
    $('journey').append(node('p','cai-meter-note',i?'Account records created in period: '+fmt(regs)+' (not linked to anonymous sessions).':'Account signup report becomes available after the reporting migration.'));
    const ret=$('retention');ret.replaceChildren();
    if(!i)empty(ret,'Return reporting is not available on this backend yet.');
    else{
      const grid=node('div','cai-retention');
      for(const m of [1,7,30]){
        const r=(i.retention||[]).find(x=>Number(x.milestone)===m)||{};
        const eligible=n(r.eligible),returned=n(r.returned);
        grid.append(stat('Day '+m,eligible===0||returned>eligible?'—':pct(returned,eligible),eligible===0?'No matured cohort':returned>eligible?'Sample mismatch':fmt(returned)+' / '+fmt(eligible)+(eligible<5?' · small sample':'')));
      }
      ret.append(grid,node('p','cai-meter-note','Starts with new consent; prior visits cannot be reconstructed. Only anonymous cohort totals are stored.'));
    }
    if(!i)empty($('sources'),'New referral categories are not yet available.');
    else{
      const sourceRows=(i.sources||[]).map(r=>({label:sourceNames[r.label]||'Other',value:r.sessions,detail:fmt(r.sessions)+' · '+pct(r.sessions,total)}));
      const unknown=Math.max(0,total-sourceRows.reduce((sum,r)=>sum+n(r.value),0));
      if(unknown)sourceRows.push({label:'Not recorded / older builds',value:unknown,detail:fmt(unknown)});
      bars($('sources'),sourceRows,total,'No opted-in game visits.');
    }
    const androidCount=n((d.platforms||[]).find(r=>r.label==='android')?.sessions);
    $('android').replaceChildren(stat('Android sessions',fmt(androidCount),pct(androidCount,total)+' of opt-in game sessions'),stat('Official APK link clicks',i?fmt(e.apk_download):'—','Clicks are not confirmed installations.'));
    if(i && i.versionMix?.length){
      const block=node('div');
      bars(block,i.versionMix.map(r=>({label:r.label.replace('android_version_','').replace(/^0_0_unknown$/,'Unknown').replace('_rc_','-rc.').replace(/_/g,'.').replace('.stable',''),value:r.sessions})),androidCount);
      $('android').append(block);
    }else $('android').append(node('p','cai-meter-note','Version reporting starts with an updated Android client. Older APKs are not measured.'));
    if(!i){empty($('duels'),'Detailed duel reporting becomes available after migration.');empty($('wait'),'No measured search times.');empty($('country'),'No country aggregate available.');return;}
    const dr=[];
    for(const [key,name] of [['human','Live'],['bot','Bot']]){
      dr.push({label:name+' match started',value:e['duel_'+key+'_start']},{label:name+' match completed',value:e['duel_'+key+'_end']},{label:name+' wins',value:e['duel_'+key+'_win']},{label:name+' explicit exits',value:e['duel_'+key+'_abandon']});
    }
    bars($('duels'),dr,total);
    const rh=i.registeredHuman||{},rb=i.registeredBot||{};
    $('duels').append(node('p','cai-meter-note','Registered records: '+fmt(rh.human)+' live matches ('+fmt(rh.both_finished)+' both finished); '+fmt(rb.matches)+' bot matches · '+pct(rb.wins,rb.matches)+' bot win rate. Separate from opt-in counts.'));
    const waits=[['0–3s','wait_0_3'],['4–7s','wait_4_7'],['8–10s','wait_8_10'],['Over 10s','wait_over_10']].map(([label,key])=>({label,value:e[key]}));
    bars($('wait'),waits,n(e.quick_search));$('wait').append(node('p','cai-meter-note',fmt(e.quick_search)+' sessions searched; '+fmt(e.quick_cancel)+' cancelled. The same session can enter multiple buckets.'));
    bars($('country'),(i.profileCountries||[]).map(r=>({label:countryName(r.label),value:r.profiles})),null,'Not enough self-selected profiles to show a country group.');
  }
  function renderFriction(entries,sort){
    const el=$('friction');if(!el)return;
    const rows=entries.filter(r=>sort!=='rate'||n(r.starts)>=5).slice(0,6).map(r=>{
      const label='World '+r.world+' · Level '+r.level;
      return {label,value:sort==='hint'?n(r.hints):sort==='miss'?n(r.misses):sort==='rate'?100*(1-n(r.solves)/n(r.starts)):Math.max(0,n(r.starts)-n(r.solves)),detail:sort==='rate'?pct(r.solves,r.starts)+' solved':undefined};
    });
    bars(el,rows,sort==='rate'?100:null,'No qualifying challenge data.');
    el.append(node('p','cai-friction-caption','Top six observed levels for the selected world and sort metric. Select another world to update immediately.'));
  }
  window.FFAdminInsights={render,renderFriction};
})();
