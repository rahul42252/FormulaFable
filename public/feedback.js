/* First-party player reports: send only when the player submits the form. */
(() => {
  const dialog = document.getElementById('ff-report-dialog');
  const form = document.getElementById('ff-report-form');
  if (!dialog?.showModal || !form || !window.crypto?.randomUUID || !window.FORMULA_FABLE_SUPABASE) return;
  const el = id => document.getElementById('ff-report-' + id);
  const status = el('status'), send = el('send'), reset = el('reset');
  let sending = false, completed = false, request = null, cooldownUntil = 0;

  function showStatus(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
    status.hidden = false;
  }
  function startFresh() {
    form.reset();
    status.hidden = true;
    status.textContent = '';
    completed = false;
    request = null;
    el('fields').disabled = false;
    send.hidden = false;
    reset.hidden = true;
  }
  function open(event) {
    // Modifier-click still follows the original external forms link.
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.button > 0) return;
    event.preventDefault();
    if (!dialog.open) dialog.showModal();
  }
  ['feedback-fab', 'guide-feedback-link'].forEach(id => document.getElementById(id)?.addEventListener('click', open));
  el('close').addEventListener('click', () => dialog.close());
  reset.addEventListener('click', startFresh);
  dialog.addEventListener('cancel', e => { if (sending) e.preventDefault(); });
  el('details').addEventListener('input', () => { el('length').textContent = `${el('details').value.length} / 2000`; });
  form.addEventListener('reset', () => { el('length').textContent = '0 / 2000'; });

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
    // Keep the same in-memory request ID if a response is lost; edits always get a fresh ID.
    const body = { p_category: category, p_subject: subject, p_details: details, p_website: '' };
    const fingerprint = JSON.stringify(body);
    if (request?.fingerprint !== fingerprint) request = { fingerprint, id: crypto.randomUUID() };
    body.p_request_id = request.id;
    const { url, anonKey } = window.FORMULA_FABLE_SUPABASE;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 15000);
    sending = true;
    el('fields').disabled = true;
    el('close').disabled = true;
    send.disabled = true;
    showStatus('Sending your report…');
    try {
      // Use only the public project key: neither user JWT nor account data is attached.
      const response = await fetch(url.replace(/\/+$/, '') + '/rest/v1/rpc/ff_submit_feedback_v1', {
        method: 'POST', headers: { 'Content-Type': 'application/json', apikey: anonKey, Authorization: `Bearer ${anonKey}` },
        body: JSON.stringify(body), signal: abort.signal,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || payload?.ok !== true || payload.reference !== request.id) {
        const busy = response.status === 429 || payload?.reason === 'busy';
        showStatus(busy ? 'The report inbox is busy. Please try again later or use the original feedback form below. Your text is still here.' : 'Your report could not be confirmed. Retry safely, or use the original feedback form below. Your text is still here.', true);
        return;
      }
      completed = true;
      cooldownUntil = Date.now() + 30000;
      showStatus(`Thank you! Your report is in the private team inbox. Reference: ${payload.reference}. Save this reference if you need to contact support later.`);
      send.hidden = true;
      reset.hidden = false;
      // Do not retain message text after confirmation (including while the modal remains open).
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
