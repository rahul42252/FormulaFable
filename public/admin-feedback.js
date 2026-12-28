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
    const pendingReplies = new Map();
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
      node('list').querySelectorAll('select, button, textarea').forEach(el => { el.disabled = disabled; });
    }
    function clear() {
      generation++;
      pendingReplies.clear();
      offset = total = 0;
      node('list').replaceChildren();
      node('page').textContent = '';
      Object.keys(statusLabels).forEach(key => { node('count-' + key).textContent = '—'; });
      statusMessage('Select this tab to load recent reports.');
      controlsDisabled(false);
    }
    function addReplyPane(article, footer, report) {
      if (!report.tracking_enabled) {
        footer.append(make('small','Older report · private tracking unavailable','af-reply-notice'));
        return;
      }
      const open = make('button',`Reply to player (${Number(report.reply_count||0)})`,'btn btn--ghost btn--sm');open.type='button';
      footer.append(open);
      const pane=make('section',undefined,'af-reply-pane');pane.hidden=true;
      const alertInfo=make('p',report.alerts_enabled?'Player opted in to a generic in-game alert when you reply.':'The player can view your reply using their private tracking link. No alert/email is sent.','af-reply-notice');
      const thread=make('div',undefined,'af-reply-thread');
      const composer=make('div');composer.hidden=true;
      const label=make('label','Reply (plain text · up to 1,000 characters)');
      const message=make('textarea');message.className='practice-input af-reply-input';message.rows=4;message.maxLength=1000;message.placeholder='Write a helpful response to this player…';label.append(message);
      const count=make('p','0 / 1000','af-reply-notice');
      const previewButton=make('button','Preview reply','btn btn--ghost btn--sm');previewButton.type='button';
      const preview=make('section',undefined,'af-reply-preview');preview.hidden=true;
      const previewText=make('p',undefined,'af-reply-preview-text');
      const confirm=make('button','Send reply to player','btn btn--primary btn--sm');confirm.type='button';
      preview.append(make('h4','Player will receive this reply'),previewText,make('p','Check the exact text before sending. Do not include private information, passwords or secrets.','af-reply-notice'),confirm);
      composer.append(label,count,previewButton,preview);
      pane.append(make('h4','Private ticket conversation'),alertInfo,thread,composer);
      article.append(pane);
      let loaded=false, replies=[], previewed='';
      function drawReplies() {
        thread.replaceChildren();
        if (!replies.length) thread.append(make('p','No replies yet.','af-reply-notice'));
        replies.forEach(reply=>{
          const item=make('article',undefined,'af-reply-entry');item.append(make('span',`${dateLabel(reply.created_at)}${reply.notified?' · In-game alert sent':''}`,'af-reply-date'),make('p',reply.message));thread.append(item);
        });
        open.textContent=`Reply to player (${replies.length})`;
        composer.hidden=replies.length>=10;
        if (replies.length>=10) thread.append(make('p','This ticket has reached its 10-reply limit.','af-reply-notice'));
      }
      function invalidatePreview(){previewed='';preview.hidden=true;previewText.textContent='';count.textContent=`${message.value.length} / 1000`;}
      async function loadThread() {
        const current=++generation;
        controlsDisabled(true);thread.textContent='Loading ticket replies…';composer.hidden=true;
        try {
          const result=await apiReq('/api/admin/feedback/thread',{method:'POST',body:{id:report.id}});
          if(current!==generation||!isAuthenticated())return;
          if(!result?.ok||!Array.isArray(result.replies))throw new Error('Thread unavailable');
          replies=result.replies;loaded=true;
          report.alerts_enabled=result.alerts_enabled===true;
          alertInfo.textContent=report.alerts_enabled?'Player opted in to a generic in-game alert when you reply.':'The player can view your reply using their private tracking link. No alert/email is sent.';
          const pending=pendingReplies.get(report.id);if(pending)message.value=pending.text;
          invalidatePreview();drawReplies();
        } catch {if(current===generation){thread.textContent='Unable to load replies. Close and reopen to retry.';composer.hidden=true;}}
        finally {if(current===generation)controlsDisabled(false);}
      }
      open.addEventListener('click',()=>{if(!isAuthenticated()||busy)return;if(!pane.hidden){pane.hidden=true;return;}pane.hidden=false;if(!loaded)loadThread();});
      message.addEventListener('input',invalidatePreview);
      previewButton.addEventListener('click',()=>{
        if(busy||!isAuthenticated())return;
        const text=message.value.trim();
        if(text.length<1||text.length>1000){statusMessage('Enter a reply of 1–1000 characters.',true);return;}
        previewed=text;previewText.textContent=text;preview.hidden=false;confirm.focus();
      });
      confirm.addEventListener('click', async()=>{
        if(busy||!isAuthenticated()||!loaded||replies.length>=10||!previewed||previewed!==message.value.trim())return;
        let pending=pendingReplies.get(report.id);
        if(pending?.text!==previewed){pending={id:crypto.randomUUID(),text:previewed};pendingReplies.set(report.id,pending);}
        const current=++generation;
        controlsDisabled(true);statusMessage('Sending reply…');
        try {
          const result=await apiReq('/api/admin/feedback/reply',{method:'POST',body:{id:report.id,replyId:pending.id,message:pending.text}});
          if(current!==generation||!isAuthenticated())return;
          if(!result?.ok||result.reply?.id!==pending.id)throw new Error('Reply not confirmed');
          if(!replies.some(r=>r.id===result.reply.id))replies.push(result.reply);
          pendingReplies.delete(report.id);message.value='';invalidatePreview();drawReplies();
          statusMessage(result.reply.notified?'Reply sent. A generic in-game alert was added for the linked account.':report.alerts_enabled?'Reply saved. The optional in-game alert was not sent; the reply is available through the private tracking link.':'Reply saved. The player can read it with their private tracking link.');
        } catch {if(current===generation)statusMessage('Could not confirm the reply. Retry this same preview safely; changing the text creates a new reply.',true);}
        finally {if(current===generation)controlsDisabled(false);}
      });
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
        addReplyPane(article, footer, report);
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
