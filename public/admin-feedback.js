/* Private creator inbox. All report reads and status changes are admin-guarded RPCs. */
window.FFAdminFeedback = {
  init({ apiReq, isAuthenticated }) {
    const node = id => document.getElementById('af-' + id);
    const tab = document.querySelector('[data-tab="feedback"]');
    if (!tab || !node('list')) return;
    const statusLabels = { open: 'Open', in_progress: 'In Progress', resolved: 'Resolved' };
    const categoryLabels = { bug: 'Bug / Error', challenge: 'Challenge / Answer', feature: 'Feature Idea', other: 'General Feedback' };
    const pageSize = 25;
    let offset = 0, total = 0, generation = 0, busy = false;
    const make = (tag, text, className) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (text !== undefined) element.textContent = String(text);
      return element;
    };
    const dateLabel = value => {
      const date = new Date(value);
      return Number.isNaN(date.valueOf()) ? 'Unknown date' : date.toLocaleString();
    };
    const statusMessage = (message, error = false) => {
      node('status').textContent = message;
      node('status').dataset.error = String(error);
    };
    function controlsDisabled(disabled) {
      busy = disabled;
      node('refresh').disabled = disabled;
      node('previous').disabled = disabled || offset === 0;
      node('next').disabled = disabled || offset + pageSize >= total;
      node('status-filter').disabled = disabled;
      node('category-filter').disabled = disabled;
      node('list').querySelectorAll('select, button').forEach(el => { el.disabled = disabled; });
    }
    function clear() {
      generation++;
      offset = total = 0;
      node('list').replaceChildren();
      node('page').textContent = '';
      Object.keys(statusLabels).forEach(key => { node('count-' + key).textContent = '—'; });
      statusMessage('Select this tab to load recent reports.');
      controlsDisabled(false);
    }
    function render(data) {
      node('list').replaceChildren();
      total = Number(data.total) || 0;
      Object.keys(statusLabels).forEach(key => { node('count-' + key).textContent = Number(data.counts?.[key] || 0).toLocaleString(); });
      node('page').textContent = total ? `${Math.min(offset + 1, total)}–${Math.min(offset + pageSize, total)} of ${total.toLocaleString()} matching reports` : '0 matching reports';
      const reports = Array.isArray(data.reports) ? data.reports : [];
      if (reports.length === 0) {
        node('list').append(make('p', 'No reports match these filters.', 'af-empty'));
        return;
      }
      reports.forEach(report => {
        const article = make('article', undefined, 'af-report');
        const header = make('div', undefined, 'af-report-head');
        const title = make('div');
        const labelRow = make('div', undefined, 'af-labels');
        labelRow.append(make('span', categoryLabels[report.category] || 'Feedback', 'af-tag'), make('span', statusLabels[report.status] || 'Unknown status', 'af-tag af-tag-' + (statusLabels[report.status] ? report.status : 'unknown')));
        title.append(labelRow, make('h3', report.subject));
        header.append(title, make('div', `${dateLabel(report.created_at)}\nReference: ${report.id}`, 'af-reference'));
        const detail = make('details', undefined, 'af-details');
        detail.append(make('summary', 'Read report'), make('p', report.details));
        const footer = make('div', undefined, 'af-report-actions');
        const state = make('label', 'Status');
        const select = make('select', undefined, 'practice-select');
        select.setAttribute('aria-label', `Status for ${report.subject}`);
        Object.entries(statusLabels).forEach(([key, label]) => {
          const option = make('option', label); option.value = key; select.append(option);
        });
        select.value = report.status;
        state.append(select);
        const save = make('button', 'Save status', 'btn btn--primary btn--sm');
        save.type = 'button';
        save.addEventListener('click', async () => {
          if (!isAuthenticated() || busy) return;
          if (select.value === report.status) { statusMessage('This report already has that status.'); return; }
          const current = ++generation;
          controlsDisabled(true); statusMessage('Saving report status…');
          try {
            const result = await apiReq('/api/admin/feedback/status', { method: 'POST', body: { id: report.id, status: select.value } });
            if (current !== generation || !isAuthenticated()) return;
            if (!result?.ok) throw new Error('Status was not confirmed');
            await load('Status saved.');
          } catch {
            if (current === generation) {
              statusMessage('Could not save status. Check your admin session and retry.', true);
              controlsDisabled(false);
            }
          }
        });
        footer.append(state, save, make('small', `Updated ${dateLabel(report.updated_at)}`, 'af-updated'));
        article.append(header, detail, footer);
        node('list').append(article);
      });
    }
    async function load(successMessage = '') {
      if (!isAuthenticated()) { clear(); return; }
      const current = ++generation;
      controlsDisabled(true); statusMessage('Loading feedback…');
      try {
        const result = await apiReq('/api/admin/feedback/list', { method: 'POST', body: { status: node('status-filter').value, category: node('category-filter').value, offset, limit: pageSize } });
        if (current !== generation || !isAuthenticated()) return;
        if (!result?.ok || !Array.isArray(result.data?.reports)) throw new Error('Inbox response unavailable');
        if (offset > 0 && offset >= Number(result.data.total)) {
          offset = Math.max(0, Math.floor((Math.max(0, Number(result.data.total) - 1)) / pageSize) * pageSize);
          return await load(successMessage);
        }
        render(result.data);
        statusMessage(successMessage || 'Inbox up to date. Reports are private; expired reports are cleared on subsequent use after 180 days.');
      } catch {
        if (current !== generation) return;
        node('list').replaceChildren(); total = 0; node('page').textContent = '';
        Object.keys(statusLabels).forEach(key => { node('count-' + key).textContent = '—'; });
        statusMessage('Feedback inbox could not load. Check your admin login and feedback SQL migration.', true);
      } finally { if (current === generation) controlsDisabled(false); }
    }
    tab.addEventListener('click', () => load());
    node('refresh').addEventListener('click', () => load());
    ['status-filter','category-filter'].forEach(id => node(id).addEventListener('change', () => { offset = 0; load(); }));
    node('previous').addEventListener('click', () => { if (!busy && offset > 0) { offset -= pageSize; load(); } });
    node('next').addEventListener('click', () => { if (!busy && offset + pageSize < total) { offset += pageSize; load(); } });
    document.getElementById('admin-logout-btn')?.addEventListener('click', clear);
    // A transport-level 401 also hides the admin view; remove all cached report text.
    const adminView = document.getElementById('admin-app-view');
    new MutationObserver(() => { if (adminView.hidden) clear(); }).observe(adminView, { attributes: true, attributeFilter: ['hidden'] });
    clear();
  }
};
