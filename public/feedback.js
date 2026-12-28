/* First-party player reports: send only when the player submits the form. */
(() => {
  const dialog = document.getElementById('ff-report-dialog');
  const form = document.getElementById('ff-report-form');
  if (!dialog?.showModal || !form || !window.crypto?.randomUUID || !crypto.subtle || !window.FORMULA_FABLE_SUPABASE) return;
  const el = id => document.getElementById('ff-report-' + id);
  const status = el('status'), send = el('send'), reset = el('reset');
  const trackerBase = 'https://rahul42252.github.io/FormulaFable/feedback-ticket.html';
  let sending = false, completed = false, request = null, cooldownUntil = 0, ticketLink = '', openedAccount = null;

  function showStatus(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
    status.hidden = false;
  }
  function clearCopy() { el('copy-fallback').hidden = true; el('copy-value').value = ''; }
  function account() {
    const cloud = window.FormulaQuestCloudLB;
    const user = cloud?.getCurrentUser?.(), token = cloud?.getAccessToken?.();
    return user?.id && token ? { id: user.id, token } : null;
  }
  function syncAccount() {
    const current = account();
    if (!current || openedAccount !== current.id) el('link-account').checked = false;
    openedAccount = current?.id || null;
    el('link-wrap').hidden = !current;
    return current;
  }
  function startFresh() {
    form.reset();
    status.hidden = true;
    status.textContent = '';
    completed = false;
    request = null;
    ticketLink = '';
    el('ticket-actions').hidden = true;
    clearCopy();
    el('fields').disabled = false;
    send.hidden = false;
    reset.hidden = true;
    syncAccount();
  }
  function open(event) {
    // Modifier-click still follows the original external forms link.
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button > 0) return;
    event.preventDefault();
    if (!dialog.open) { syncAccount(); dialog.showModal(); }
  }
  ['feedback-fab', 'guide-feedback-link'].forEach(id => document.getElementById(id)?.addEventListener('click', open));
  el('close').addEventListener('click', () => { clearCopy(); dialog.close(); });
  reset.addEventListener('click', startFresh);
  dialog.addEventListener('cancel', e => { if (sending) e.preventDefault(); else clearCopy(); });
  el('details').addEventListener('input', () => { el('length').textContent = `${el('details').value.length} / 2000`; });
  form.addEventListener('reset', () => { el('length').textContent = '0 / 2000'; });
  el('open-ticket').addEventListener('click', () => {
    if (ticketLink) window.open(ticketLink, '_blank', 'noopener,noreferrer');
  });
  el('copy-link').addEventListener('click', async () => {
    if (!ticketLink) return;
    try {
      await navigator.clipboard.writeText(ticketLink);
      clearCopy(); el('copy-status').textContent = 'Private link copied. Keep it somewhere safe.';
    } catch {
      el('copy-fallback').hidden = false;
      el('copy-value').value = ticketLink;
      el('copy-value').focus(); el('copy-value').select();
      el('copy-status').textContent = 'Copy the selected private link manually.';
    }
  });
  const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2,'0')).join('');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || completed) return;
    const category = el('category').value;
    const subject = el('subject').value.trim();
    const details = el('details').value.trim();
    if (!['bug', 'challenge', 'feature', 'other'].includes(category) || subject.length < 3 || subject.length > 120 || details.length < 10 || details.length > 2000) {
      showStatus('Choose a category, enter a subject (3–120 characters) and describe the issue (10–2000 characters).', true);
      return;
    }
    if (Date.now() < cooldownUntil) {
      showStatus('Please wait a moment before sending another report.', true);
      return;
    }
    if (el('website').value) return;
    const optedIn = el('link-account').checked;
    const signedIn = account();
    if (optedIn && (!signedIn || signedIn.id !== openedAccount)) {
      syncAccount();
      showStatus('Your account changed. Review the optional account alert box and try again.', true);
      return;
    }
    // Optional link uses only the verified JWT, never user-entered account IDs.
    // Without explicit opt-in use the public project key even if the player is signed in.
    const body = { p_category: category, p_subject: subject, p_details: details, p_website: '', p_link_account: optedIn };
    const fingerprint = JSON.stringify([body,optedIn ? signedIn.id : null]);
    const { url, anonKey } = window.FORMULA_FABLE_SUPABASE;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 15000);
    sending = true;
    el('fields').disabled = true;
    el('close').disabled = true;
    send.disabled = true;
    showStatus('Sending your report…');
    try {
      // A 32-byte random secret (encoded as 64 hex characters) never leaves memory on submission.
      // The server receives only its SHA-256 hash, and the same report ID/hash is reused after a lost response.
      if (request?.fingerprint !== fingerprint) {
        const secret = hex(crypto.getRandomValues(new Uint8Array(32)));
        const digest = hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret))));
        request = { fingerprint, id: crypto.randomUUID(), secret, digest };
      }
      body.p_request_id = request.id;
      body.p_secret_hash = request.digest;
      const response = await fetch(url.replace(/\/+$/, '') + '/rest/v1/rpc/ff_submit_feedback_v2', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${optedIn ? signedIn.token : anonKey}` },
        body: JSON.stringify(body), signal: abort.signal, cache:'no-store', referrerPolicy:'no-referrer', credentials:'omit',
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.ok !== true || payload.reference !== request.id || payload.linked !== optedIn) {
        const busy = response.status === 429 || payload?.reason === 'busy';
        showStatus(busy ? 'The report inbox is busy. Please try again later or use the original feedback form below. Your text is still here.' : optedIn && [401,403].includes(response.status) ? 'Your account alert could not be authorized. Sign in again to retry, or uncheck the optional alert box to send a new anonymous report.' : 'Your report could not be confirmed. Retry safely, or use the original feedback form below. Your text is still here.', true);
        return;
      }
      completed = true;
      cooldownUntil = Date.now() + 30000;
      ticketLink = trackerBase + '#' + request.id + '.' + request.secret;
      showStatus(`Thank you! Your report is in the private team inbox. Reference: ${payload.reference}.${optedIn ? ' You opted in to in-game reply alerts.' : ''} Save your separate private tracking link to view the status and replies.`);
      send.hidden = true;
      reset.hidden = false;
      el('ticket-actions').hidden = false;
      el('copy-status').textContent = '';
      // Do not retain message text after confirmation; only the private link stays in memory until reset/page close.
      form.reset();
      request = null;
    } catch {
      showStatus('Your report could not be confirmed. Retry safely, or use the original feedback form below. Your text is still here.', true);
    } finally {
      clearTimeout(timeout);
      sending = false;
      el('fields').disabled = completed;
      el('close').disabled = false;
      send.disabled = false;
    }
  });
})();
