// A click on the official download page is counted only when the same-origin
// game visitor explicitly enabled expanded anonymous analytics. No APK install
// or device identifier is inferred from a click.
(() => {
  if(location.hostname!=='rahul42252.github.io'||!crypto?.randomUUID)return;
  let sent=false;
  document.querySelectorAll('a.download').forEach(link=>link.addEventListener('click',()=>{
    if(sent)return;
    try{if(localStorage.getItem('ff-anonymous-analytics-v2')!=='on')return;}catch{return;}
    sent=true;
    window.FormulaQuestCloudLB?.recordAnonymousAnalytics({p_session:crypto.randomUUID(),p_platform:'download',p_device:innerWidth<=600?'phone':innerWidth<=1024?'tablet':'desktop',p_events:[{kind:'feature',feature:'apk_download'}]});
  }));
})();
