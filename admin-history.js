(function () {
  // No credentials here: all requests use the existing admin transport.
  window.createFormulaConfigHistory = function (request, onRestore) {
    const el = id => document.getElementById('history-' + id);
    const status = (message, error = false) => {
      el('status').textContent = message;
      el('status').classList.toggle('admin-status--error', error);
    };
    const text = (tag, value, cls) => {
      const node = document.createElement(tag);
      node.textContent = String(value ?? '');
      if (cls) node.className = cls;
      return node;
    };
    const labels = {save:'Saved',initialise:'Created',delete:'Deleted',restore:'Restored'};
    const keyLabels = {features:'Game features',rules:'Scoring / gameplay rules',disabledWorlds:'World availability',levelOverrides:'Level overrides',customPracticeScenarios:'Practice scenarios',dailyOverride:'Daily override',weekendEvent:'Weekend event',maintenanceMode:'Maintenance mode',maintenanceMessage:'Maintenance message',announcementBanner:'Announcement banner',announcementTone:'Announcement tone'};
    let generation = 0, preview = null, busy = false;
    function clearPreview() {
      preview = null;
      el('detail').hidden = true;
      el('before').textContent = '';
      el('after').textContent = '';
      el('restore').disabled = true;
      el('preview-note').textContent = '';
    }
    function setBusy(value) {
      busy = value;
      el('refresh').disabled = value;
      el('close').disabled = value;
      el('restore').disabled = value || !preview?.restorable;
      el('list').querySelectorAll('button').forEach(b => { b.disabled = value; });
    }
    function reset() {
      generation++;
      clearPreview();
      el('list').replaceChildren();
      setBusy(false);
      status('Select this tab to load saved configuration changes.');
    }
    async function load(message) {
      if (busy) return;
      const seq = ++generation;
      clearPreview();
      el('list').replaceChildren();
      setBusy(true);
      status('Loading configuration history…');
      try {
        const data = await request('/api/admin/config-history',{method:'POST',body:{}});
        if (seq !== generation) return;
        const entries = Array.isArray(data?.entries) ? data.entries : [];
        if (!entries.length) {
          const row = document.createElement('tr');
          const cell = text('td','No changes recorded yet. Your next actual configuration save will create the first entry.');
          cell.colSpan = 4;
          row.append(cell); el('list').append(row);
        }
        for (const entry of entries) {
          const row = document.createElement('tr');
          const date = new Date(entry.changed_at);
          const when = text('td',Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString());
          when.append(text('small',entry.actor_id ? 'Admin · '+String(entry.actor_id).slice(-8) : 'System / service admin','history-muted'));
          const op = text('td',labels[entry.action] || 'Changed');
          if (entry.restored_from != null) op.append(text('small','From #'+entry.restored_from,'history-muted'));
          const changed = text('td',(entry.changed_keys || []).map(k=>keyLabels[k] || k).join(', ') || 'Configuration');
          const action = document.createElement('td');
          const btn = text('button',entry.restorable ? 'Preview / restore' : 'View change','btn btn--ghost btn--sm');
          btn.type = 'button';
          btn.addEventListener('click',()=>openPreview(entry));
          action.append(btn);
          row.append(when,op,changed,action);
          el('list').append(row);
        }
        status(message || `${entries.length} saved change${entries.length===1?'':'s'}. Most recent first.`);
      } catch (err) {
        if (seq === generation) status('History unavailable: '+(err?.message || 'Could not load data')+'. Check the SQL migration and admin session.', true);
      } finally { if (seq === generation) setBusy(false); }
    }
    async function openPreview(entry) {
      if (busy) return;
      const seq = ++generation;
      clearPreview();
      setBusy(true);
      status('Loading selected snapshot…');
      try {
        const data = await request('/api/admin/config-history/preview',{method:'POST',body:{id:entry.id}});
        if (seq !== generation) return;
        preview = data;
        el('selected').textContent = 'Change #'+entry.id+' — '+(labels[entry.action]||'Changed');
        el('before').textContent = data.before == null ? 'No prior saved configuration.' : JSON.stringify(data.before,null,2);
        el('after').textContent = data.after == null ? 'No configuration remained after this change.' : JSON.stringify(data.after,null,2);
        el('preview-note').textContent = data.restorable ? 'Restoring replaces all live settings and content overrides with the exact “Before this change” snapshot. The current configuration will be saved in a new history entry.' : 'No different restorable prior configuration is available for this change.';
        el('detail').hidden = false;
        status('Review both snapshots before restoring.');
      } catch(err) { if (seq===generation) status(err?.message || 'Could not load snapshot.',true); }
      finally { if (seq===generation) setBusy(false); }
    }
    async function restore() {
      if (busy || !preview?.restorable || !preview.currentUpdatedAt) return;
      if (!window.confirm(`Restore the full live configuration from before change #${preview.id}? This will replace current game settings, level and scenario overrides, and discard unsaved edits. A new history entry preserves the current live configuration.`)) return;
      const seq = ++generation;
      const snapshot = preview;
      setBusy(true);
      status('Restoring the selected snapshot…');
      try {
        const data = await request('/api/admin/config-history/restore',{method:'POST',body:{id:snapshot.id,expectedUpdatedAt:snapshot.currentUpdatedAt}});
        if (seq !== generation) return;
        if (data?.ok !== true || !data.config) throw new Error('The server did not confirm restoration. Refresh before retrying.');
        onRestore(data.config);
        setBusy(false);
        await load(`Restored the configuration before change #${snapshot.id}. A new rollback entry was created.`);
      } catch(err) {
        if (seq===generation) {
          clearPreview();
          status((err?.message || 'Restore failed.')+' Refresh history and review again before retrying.',true);
        }
      } finally { if (seq===generation) setBusy(false); }
    }
    el('refresh').addEventListener('click',()=>load());
    el('restore').addEventListener('click',restore);
    el('close').addEventListener('click',()=>{clearPreview();status('Preview closed. No changes made.');});
    reset();
    return {load,reset};
  };
})();
