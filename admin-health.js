(function (global) {
  'use strict';
  // Public status probes only. No credentials, stored player data, presence, or scheduled checks.
  const GITHUB_API = 'https://api.github.com/repos/rahul42252/FormulaFable/actions/runs?branch=main&per_page=30';
  const PAGES = 'https://rahul42252.github.io/FormulaFable/';
  const TIMEOUT = 8000;
  const labels = { idle: 'Not checked', checking: 'Checking…', ok: 'Healthy', slow: 'Slow', fail: 'Failed', unknown: 'Unverified', pending: 'In progress' };
  let initialized = false;
  function init({ supabaseUrl, apiKey }) {
    if (initialized) return;
    const panel = document.getElementById('tab-system-health');
    if (!panel) return;
    initialized = true;
    const button = document.getElementById('health-check-btn');
    const summary = document.getElementById('health-summary');
    const rows = [...panel.querySelectorAll('[data-health-probe]')];
    const results = new Map();
    let busy = false;
    const sbHeaders = { apikey: apiKey, Authorization: 'Bearer ' + apiKey };
    const elapsed = start => Math.round(performance.now() - start);
    const result = (state, detail, ms = null) => ({ state, detail, ms });
    const success = (detail, ms) => result(ms >= 1800 ? 'slow' : 'ok', detail, ms);
    function show(key, value) {
      const row = rows.find(r => r.dataset.healthProbe === key);
      if (!row) return;
      results.set(key, value);
      row.dataset.state = value.state;
      row.querySelector('.health-state').textContent = labels[value.state];
      row.querySelector('.health-detail').textContent = value.detail;
      row.querySelector('.health-time').textContent = Number.isFinite(value.ms) ? value.ms + ' ms' : '';
    }
    async function fetchTimed(url, headers, inspect) {
      const controller = new AbortController();
      const start = performance.now();
      const timer = setTimeout(() => controller.abort(), TIMEOUT);
      try {
        const response = await fetch(url, { cache: 'no-store', credentials: 'omit', headers, signal: controller.signal });
        return await inspect(response, start);
      } catch (err) {
        return result('unknown', err?.name === 'AbortError' ? 'Timed out from this browser. Check the service and internet connection.' : 'Could not reach or verify this service from your browser. Network or cross-origin restrictions may apply.', elapsed(start));
      } finally { clearTimeout(timer); }
    }
    function httpFailure(response, start) {
      const ms = elapsed(start);
      if (response.status === 429) return result('unknown', 'Service rate limit reached. Try again later.', ms);
      if (response.status >= 500) return result('fail', 'Service returned HTTP ' + response.status + '.', ms);
      return result('fail', 'Unexpected HTTP ' + response.status + '. Check access and service configuration.', ms);
    }
    async function auth() {
      return fetchTimed(supabaseUrl + '/auth/v1/settings', sbHeaders, async (response, start) => {
        if (!response.ok) return httpFailure(response, start);
        const settings = await response.json();
        if (!settings || typeof settings !== 'object' || (!('external' in settings) && !('disable_signup' in settings))) return result('unknown', 'Auth endpoint returned an unexpected response.', elapsed(start));
        return success('Auth settings endpoint responded. No account sign-in was attempted.', elapsed(start));
      });
    }
    async function database() {
      return fetchTimed(supabaseUrl + '/rest/v1/app_config?id=eq.global&select=id&limit=1', sbHeaders, async (response, start) => {
        if (!response.ok) return httpFailure(response, start);
        const rows = await response.json();
        if (!Array.isArray(rows) || rows[0]?.id !== 'global') return result('fail', 'Database responded but the global game configuration is not readable.', elapsed(start));
        return success('Public global configuration ID is readable through the database API.', elapsed(start));
      });
    }
    function realtime() {
      return new Promise(resolve => {
        const start = performance.now();
        let socket, done = false;
        const finish = (state, detail) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (socket) {
            socket.onopen = socket.onclose = socket.onerror = socket.onmessage = null;
            try { socket.close(); } catch { /* already closed */ }
          }
          const ms = elapsed(start);
          resolve(state === 'ok' ? success(detail, ms) : result(state, detail, ms));
        };
        const timer = setTimeout(() => finish('unknown', 'No heartbeat response before timeout. Check Realtime service or network restrictions.'), TIMEOUT);
        try {
          const base = supabaseUrl.replace(/^http/, 'ws').replace(/\/+$/, '');
          socket = new WebSocket(base + '/realtime/v1/websocket?apikey=' + encodeURIComponent(apiKey) + '&vsn=1.0.0');
          socket.onopen = () => {
            try { socket.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: 'admin-health' })); }
            catch { finish('unknown', 'Connection opened, but heartbeat could not be sent.'); }
          };
          socket.onmessage = event => {
            let msg;
            try { msg = JSON.parse(event.data); } catch { return; }
            if (msg.topic !== 'phoenix' || msg.ref !== 'admin-health' || msg.event !== 'phx_reply') return;
            if (msg.payload?.status === 'ok') finish('ok', 'Realtime WebSocket heartbeat succeeded. No lobby, presence or match was created.');
            else finish('fail', 'Realtime answered but rejected the heartbeat.');
          };
          socket.onerror = () => finish('unknown', 'WebSocket connection could not be verified. Realtime or a network firewall may be unavailable.');
          socket.onclose = () => finish('fail', 'Realtime connection closed before confirming the heartbeat.');
        } catch { finish('unknown', 'WebSocket is unavailable in this browser.'); }
      });
    }
    async function pages() {
      return fetchTimed(PAGES + 'index.html?health-check=' + Date.now(), {}, async (response, start) => {
        if (!response.ok) return httpFailure(response, start);
        const html = await response.text();
        if (!/id=["']play-btn["']/.test(html)) return result('unknown', 'Pages returned HTML, but the Formula Fable game marker was not verified.', elapsed(start));
        // Reading static HTML verifies hosting and file delivery, not execution or player sign-in.
        const appVersion = html.match(/src=["'][^"']*\/app\.js\?v=([\w.-]+)["']/)?.[1];
        return success('Live game HTML received' + (appVersion ? ' (app.js v' + appVersion + ')' : '') + '. This is not a full gameplay test.', elapsed(start));
      });
    }
    function classifyRun(run, label, ms) {
      if (!run) return result('unknown', 'No matching ' + label + ' run in the latest 30 main-branch runs. Open GitHub Actions to check.', ms);
      const sha = typeof run.head_sha === 'string' && /^[a-f0-9]{7,40}$/i.test(run.head_sha) ? run.head_sha.slice(0, 7) : 'unknown commit';
      const date = Date.parse(run.updated_at);
      const updated = Number.isNaN(date) ? '' : ' · ' + new Date(date).toLocaleString();
      const reference = 'Commit ' + sha + updated + '.';
      if (run.status !== 'completed') return result('pending', 'Latest workflow has not completed. ' + reference, ms);
      if (run.conclusion === 'success') return result('ok', 'Latest workflow reported success. ' + reference + ' This does not verify live gameplay.', ms);
      if (['failure', 'timed_out', 'startup_failure', 'action_required'].includes(run.conclusion)) return result('fail', 'Latest workflow: ' + run.conclusion.replaceAll('_', ' ') + '. ' + reference, ms);
      return result('unknown', 'Latest workflow ended without a verified successful release. ' + reference, ms);
    }
    async function deployments() {
      const checks = await fetchTimed(GITHUB_API, {}, async (response, start) => {
        const ms = elapsed(start);
        if (!response.ok) return { fallback: result('unknown', 'GitHub Actions could not be verified (HTTP ' + response.status + '). The API may be rate-limited or private. Open the workflow link.', ms) };
        const payload = await response.json();
        if (!Array.isArray(payload.workflow_runs)) return { fallback: result('unknown', 'Unexpected GitHub response. Open the workflow link.', elapsed(start)) };
        const byName = name => payload.workflow_runs.find(run => run.name === name && run.head_branch === 'main');
        return {
          pagesRelease: classifyRun(byName('pages build and deployment'), 'Pages', elapsed(start)),
          itchRelease: classifyRun(byName('Deploy Formula Fable to itch.io'), 'itch.io', elapsed(start)),
        };
      });
      const fallback = checks.fallback || (checks.state ? checks : result('unknown', 'Deployment status could not be verified.'));
      show('pages-release', checks.pagesRelease || fallback);
      show('itch-release', checks.itchRelease || fallback);
    }
    async function run() {
      if (busy || panel.hidden || document.getElementById('admin-app-view')?.hidden) return;
      busy = true;
      button.disabled = true;
      panel.setAttribute('aria-busy', 'true');
      rows.forEach(row => show(row.dataset.healthProbe, result('checking', 'Waiting for service response…')));
      summary.textContent = 'Running read-only checks from this browser…';
      try {
        await Promise.allSettled([
          auth().then(r => show('auth', r)), database().then(r => show('database', r)),
          realtime().then(r => show('realtime', r)), pages().then(r => show('pages', r)), deployments(),
        ]);
      } finally {
        rows.forEach(row => { if (results.get(row.dataset.healthProbe)?.state === 'checking') show(row.dataset.healthProbe, result('unknown', 'Check did not complete. Try again later.')); });
        const values = Array.from(results.values());
        const count = state => values.filter(v => v.state === state).length;
        summary.textContent = count('ok') + ' healthy · ' + count('slow') + ' slow · ' + count('fail') + ' failed · ' + count('unknown') + ' unverified · ' + count('pending') + ' in progress. Last checked ' + new Date().toLocaleString() + '.';
        panel.removeAttribute('aria-busy'); button.disabled = false; busy = false;
      }
    }
    button.addEventListener('click', run);
  }
  global.FormulaFableAdminHealth = { init };
})(window);
