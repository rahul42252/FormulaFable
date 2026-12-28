/* Standalone capability-based ticket viewer. No auth/analytics SDK, storage, or third-party scripts. */
(() => {
  'use strict';
  const fragment = location.hash.slice(1);
  let cleared = false;
  try { history.replaceState(null,'',location.pathname); cleared = location.hash === '' && location.search === ''; } catch {}
  const matched = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9a-f]{64})$/.exec(fragment);
  // Keep capability in this closure only, after successfully stripping the URL.
  const access = cleared && matched ? { id:matched[1], secret:matched[2] } : null;
  const canonical = 'https://rahul42252.github.io/FormulaFable/feedback-ticket.html';
  const endpoint = 'https://tcxnzzggcytocposhvje.supabase.co/rest/v1/rpc/ff_feedback_ticket_v1';
  // Existing public project key; no signed-in JWT or account context is requested.
  const projectKey = 'sb_publishable_CLAE0Il0hd0KGSdhDniBVQ_C6jn9F9i';
  const states = {open:'Open',in_progress:'In Progress',resolved:'Resolved'};
  const categories = {bug:'Bug / Error',challenge:'Challenge / Answer',feature:'Feature Idea',other:'General Feedback'};
  const el = id => document.getElementById('ticket-'+id);
  const make = (tag,text,className) => {const n=document.createElement(tag); if(text!==undefined)n.textContent=String(text); if(className)n.className=className; return n;};
  const date = raw => {const value = new Date(raw); return Number.isNaN(value.valueOf())?'Unknown date':value.toLocaleString();};
  let busy = false;
  function status(text,error=false) {el('status').textContent=text; el('status').dataset.error=String(error);}
  function clearReport() {el('content').hidden=true; ['subject','category','reference','dates','details','state'].forEach(id=>{el(id).textContent='';});el('replies').replaceChildren();}
  function privateLink() {return canonical+'#'+access.id+'.'+access.secret;}
  async function refresh() {
    if (!access || busy) return;
    busy=true; el('refresh').disabled=true; status('Loading your ticket…');
    const abort = new AbortController(), timer=setTimeout(()=>abort.abort(),12000);
    try {
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',apikey:projectKey,Authorization:`Bearer ${projectKey}`},body:JSON.stringify({p_report_id:access.id,p_access_secret:access.secret}),signal:abort.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
      const data=await response.json().catch(()=>null);
      if (!response.ok) throw new Error('Network or service error');
      if (data?.ok!==true || data.ticket?.reference!==access.id || !Array.isArray(data.replies)) {
        clearReport(); status('This ticket is unavailable. Check your saved private tracking link, or contact support using the public reference. Reports expire after 180 days.',true);return;
      }
      const t=data.ticket;
      el('state').textContent=states[t.status]||'Unknown status';
      el('state').dataset.state=states[t.status]?t.status:'unknown';
      el('category').textContent=categories[t.category]||'Feedback';
      el('subject').textContent=t.subject||'Feedback';
      el('reference').textContent='Public reference: '+t.reference;
      el('dates').textContent='Submitted '+date(t.created_at)+' · Updated '+date(t.updated_at)+' · Available until '+date(t.expires_at);
      el('details').textContent=t.details||'';
      el('replies').replaceChildren();
      if(!data.replies.length) el('replies').append(make('p','No replies yet. You can return to this private link later.','muted'));
      data.replies.forEach(reply=>{const item=make('article',undefined,'reply');item.append(make('h3','Formula Fable team'),make('time',date(reply.created_at),'date'),make('p',reply.message,'message'));el('replies').append(item);});
      el('content').hidden=false;status('Ticket up to date.');
    } catch {clearReport();status('The ticket service could not be reached. Refresh to try again.',true);}
    finally {clearTimeout(timer);busy=false;el('refresh').disabled=false;}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    if (!access) {status(cleared?'Open the private tracking link you saved when you submitted your report. A public reference alone cannot access a ticket.':'Open the private tracking link directly in a regular browser. This page could not safely clear the access fragment.',true);return;}
    el('actions').hidden=false;
    el('refresh').addEventListener('click',refresh);
    el('copy').addEventListener('click',async()=>{
      try {await navigator.clipboard.writeText(privateLink());el('copy-fallback').hidden=true;el('copy-value').value='';el('copy-status').textContent='Private link copied.';}
      catch {el('copy-fallback').hidden=false;el('copy-value').value=privateLink();el('copy-value').focus();el('copy-value').select();el('copy-status').textContent='Copy the selected private link manually.';}
    });
    refresh();
  },{once:true});
  // A manual copy fallback never survives a page navigation.
  window.addEventListener('pagehide',()=>{if(el('copy-value')){el('copy-value').value='';el('copy-fallback').hidden=true;}});
})();
