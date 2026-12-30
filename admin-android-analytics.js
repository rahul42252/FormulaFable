/* Only aggregate numeric report rows. No user identifiers or raw diagnostic strings. */
(()=>{
'use strict';
const $=id=>document.getElementById('aa-'+id), n=x=>Math.max(0,Number(x)||0),fmt=x=>n(x).toLocaleString(), pct=(a,b)=>n(b)>0?(100*n(a)/n(b)).toFixed(1)+'%':'—';
const node=(t,c,s)=>{const e=document.createElement(t);if(c)e.className=c;if(s!==undefined)e.textContent=String(s);return e;};
let data=null;
const val=k=>n(data?.features?.[k]);
const android=()=>data?.compare?.find(r=>r.platform==='android')||{};
function bars(id,rows,limit){
 const el=$(id);el.replaceChildren();
 if(!rows.length){el.append(node('p','ca-muted','No observations yet.'));return;}
 const max=Math.max(1,n(limit),...rows.map(r=>n(r[1])));
 for(const [label,value,detail] of rows){const row=node('div','cai-metric'),track=node('div','cai-track'),fill=node('i');fill.style.width=100*n(value)/max+'%';track.append(fill);row.append(node('span','',label),track,node('b','',detail??fmt(value)));el.append(row);}
}
function stat(label,value,detail){const e=node('article','ca-kpi');e.append(node('small','',label),node('strong','',value),node('span','',detail));return e;}
const grouped=(prefix,labels)=>Object.entries(labels).map(([k,l])=>[l,val(prefix+k)]);
function daily(){if(!data)return;const metric=$('metric').value;bars('daily',(data.daily||[]).map(d=>[d.day,d[metric]]));}
function render(d){
 data=d;const a=android(),total=n(a.sessions),first=val('android_first_observed'),up=val('android_upgrade_observed');
 $('kpis').replaceChildren(stat('Android sessions',fmt(total),'Recorded opt-in sessions'),stat('First observed launches',fmt(first),'New tracking, not fresh installs'),stat('Active install-days',fmt(val('android_active_day')),'One per consenting local profile per UTC day'),stat('Observed upgrades',fmt(up),'Version increase detected after opt-in'));
 bars('acquisition',[['Official APK link clicks',d.downloadClicks],['First observed launches',first],['Campaign starter sessions',a.started],['Solving sessions',a.solved],['Update requested',val('android_update_requested')],['Installer ready',val('android_update_ready')],['New version observed',up]]);
 const sourceLabels={source_itch:'itch.io',source_instagram:'Instagram',source_youtube:'YouTube',source_linkedin:'LinkedIn',source_facebook:'Facebook',source_search:'Search',source_direct:'Direct / no referrer',source_other:'Other'};
 bars('download-sources',Object.entries(d.downloadSources||{}).filter(([k])=>Object.hasOwn(sourceLabels,k)).map(([k,v])=>[sourceLabels[k],v]),d.downloadClicks);
 bars('compare',(d.compare||[]).flatMap(c=>[[c.platform==='android'?'Android sessions':'Web sessions',c.sessions],[c.platform==='android'?'Android solving':'Web solving',c.solved,pct(c.solved,c.sessions)+' · '+fmt(c.solved)]]));
 daily();
 bars('retention',(d.retention||[]).map(r=>['Day '+r.milestone,n(r.eligible)>0&&n(r.returned)<=n(r.eligible)?100*n(r.returned)/n(r.eligible):0,n(r.eligible)>0&&n(r.returned)<=n(r.eligible)?pct(r.returned,r.eligible)+' · '+fmt(r.returned)+'/'+fmt(r.eligible):'Not enough data']),100);
 bars('versions',Object.entries(d.features||{}).filter(([k])=>/^android_version_[0-9]{1,2}_[0-9]{1,2}_(rc_[0-9]{1,2}|stable|unknown)$/.test(k)).map(([k,v])=>[k.slice(16).replace('_rc_','-rc.').replace(/_/g,'.').replace('.stable',''),v]),total);
 bars('device',[...grouped('android_os_',{'7_9':'Android 7–9','10_12':'Android 10–12','13_15':'Android 13–15','16_plus':'Android 16+'}),...grouped('android_maker_',{xiaomi:'Xiaomi / Redmi',samsung:'Samsung',oppo:'OPPO',vivo:'vivo',motorola:'Motorola',google:'Google',other:'Other'}),...grouped('android_ram_',{under4:'RAM under 4 GB','4_6':'RAM around 4–6 GB',over6:'RAM above 6 GB'})],total);
 bars('speed',[...grouped('android_start_', {lt1:'Startup <1 s','1_3':'Startup 1–3 s','3_5':'Startup 3–5 s',gt5:'Startup 5+ s'}),...grouped('android_active_',{'1':'Active ≥1 min','5':'Active ≥5 min','15':'Active ≥15 min','30':'Active ≥30 min'})],total);
 bars('health',grouped('android_', {exit_checked:'Prior app exit checked',exit_crash:'Prior crash observed',exit_anr:'Prior app not responding',stall_observed:'Rendering stall observed',login_failed:'Login failed',network_offline:'Offline transition',duel_disconnect:'Duel disconnect',update_failed:'Update failure'}),total);
 $('export').disabled=false;
}
$('metric').addEventListener('change',daily);
function exportCsv(){
 if(!data)return;
 const safe=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
 const rows=[['Category','Metric','Count'],['Acquisition','Official APK clicks',n(data.downloadClicks)],...Object.entries(data.downloadSources||{}).filter(([k])=>/^source_[a-z]+$/.test(k)).map(([k,v])=>['Download sources',k,n(v)]),...Object.entries(data.features||{}).filter(([k])=>/^(android|duel)_[a-z0-9_]+$/.test(k)).map(([k,v])=>['Events',k,n(v)]),...(data.daily||[]).flatMap(r=>['android','web','android_solving','web_solving'].map(k=>['Daily',r.day+' '+k,n(r[k])])),...(data.retention||[]).flatMap(r=>[['Retention','Day '+r.milestone+' eligible',n(r.eligible)],['Retention','Day '+r.milestone+' returned',n(r.returned)]])];
 const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(safe).join(',')).join('\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='formula-fable-android-analytics.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
window.FFAndroidReport={render,exportCsv};
})();
