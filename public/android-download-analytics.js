// Optional first-party click/referral counts. No persistent identifier or raw referrer URL.
(()=>{
 if(location.hostname!=='rahul42252.github.io'||!globalThis.crypto?.randomUUID)return;
 const box=document.getElementById('download-stats-choice'),key='ff-download-analytics-v1';
 if(!box)return;
 box.closest('label').hidden=false;
 try{box.checked=localStorage.getItem(key)==='on';}catch{}
 box.addEventListener('change',()=>{try{localStorage.setItem(key,box.checked?'on':'off');}catch{}});
 const choices={itch:'itch',itchio:'itch','itch.io':'itch',instagram:'instagram',ig:'instagram',youtube:'youtube',yt:'youtube',linkedin:'linkedin',facebook:'facebook',fb:'facebook',google:'search',bing:'search',search:'search'};
 function source(){
   try{const u=new URLSearchParams(location.search).get('utm_source')?.toLowerCase();if(u&&Object.prototype.hasOwnProperty.call(choices,u))return choices[u];
   if(!document.referrer)return 'direct';const h=new URL(document.referrer).hostname.toLowerCase();
   for(const [domain,label] of [['itch.io','itch'],['itch.zone','itch'],['instagram.com','instagram'],['youtube.com','youtube'],['youtu.be','youtube'],['linkedin.com','linkedin'],['facebook.com','facebook'],['google.com','search'],['bing.com','search']])if(h===domain||h.endsWith('.'+domain))return label;
   }catch{}return 'other';
 }
 let sent=false;
 document.querySelectorAll('a.download').forEach(link=>link.addEventListener('click',()=>{
   if(sent||!box.checked)return;
   sent=true;window.FormulaQuestCloudLB?.recordAnonymousAnalytics({p_session:crypto.randomUUID(),p_platform:'download',p_device:innerWidth<=600?'phone':innerWidth<=1024?'tablet':'desktop',p_events:[{kind:'feature',feature:'apk_download'},{kind:'feature',feature:'source_'+source()}]});
 }));
})();
