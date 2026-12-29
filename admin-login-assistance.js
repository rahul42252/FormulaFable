(function (global) {
  'use strict';
  // Only renders whitelisted diagnostic fields. No client-side storage or
  // direct sign-in, admin password reset, impersonation or email sending.
  let instance = null;
  const create = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const date = value => {
    const d = value == null ? null : new Date(value);
    if (!d || !Number.isFinite(d.getTime())) return document.createTextNode('Not recorded');
    const el = create('time', '', new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC'
    }).format(d) + ' UTC');
    el.dateTime = d.toISOString();
    return el;
  };
  const badge = (text, tone) => {
    const b = create('span', 'la-badge', text);
    b.dataset.tone = tone;
    return b;
  };
  const gameState = account => {
    switch (account.game_account_status) {
      case 'active': return ['Active', 'ok'];
      case 'deactivated': return ['Deactivated', 'warn'];
      case 'suspended': {
        const expired = account.game_status_until && Date.parse(account.game_status_until) <= Date.now();
        return expired ? ['Suspension expired', 'warn'] : ['Suspended', 'error'];
      }
      case 'banned': return ['Banned', 'error'];
      case 'missing': return ['Profile missing', 'warn'];
      default: return ['Unknown', 'neutral'];
    }
  };
  function advice(a) {
    const steps = [];
    const add = (title, detail, tone = 'neutral') => steps.push({title, detail, tone});
    if (a.auth_restricted === true) add('Authentication restriction', 'A restriction is recorded on the authentication account. Review the existing account controls before proposing a resolution. Do not bypass it with a password reset.', 'error');
    switch (a.game_account_status) {
      case 'deactivated':
        add('Game account is deactivated', 'Follow the existing account lifecycle or support process. A password reset does not reactivate a game profile.', 'warn'); break;
      case 'suspended':
        add('Game suspension', 'Review the existing moderation history and suspension expiry. An expired suspension can clear in the normal sign-in flow; a continuing restriction must be resolved through the moderation process.', 'warn'); break;
      case 'banned':
        add('Game account is banned', 'Check the moderation record and follow your review or appeal process; do not bypass a ban.', 'error'); break;
      case 'missing':
        add('Missing game profile', 'Authentication account exists without a matching game profile. Escalate to backend support to inspect the registration/profile trigger. Do not register a duplicate account.', 'warn'); break;
      case 'active': break;
      default:
        add('Unrecognized game status', 'Recheck account data and escalate if the state is unexpected.', 'warn');
    }
    if (a.email_present !== true) add('No email on record', 'Email-based password recovery is unavailable for this account. Establish account ownership through the existing support process; do not ask for passwords or tokens.', 'warn');
    else if (!a.email_confirmed_at) add('Email confirmation is not recorded', 'Ask the player to check their original verification email, including spam and junk folders. Confirm that they used the intended account email; if the link expired, follow the normal verified support process.', 'warn');
    else add('Email is confirmed', 'If the player forgot their password, guide them to Login → Forgot password? → Send Reset Link. They must open their own recovery email and choose a new password.');
    if (!a.last_sign_in_at) add('No sign-in recorded', 'Ask whether registration finished and the player opened the verification email. The absence of a recorded sign-in is not proof of an incorrect password.', 'warn');
    if (a.recovery_requested_at) add('Previous recovery request', 'If a requested email did not arrive, ask the player to check spam and wait before retrying. A timestamp confirms a request was recorded, not that an email was delivered.');
    add('Check the player’s environment', 'Ask which device/browser they used and for the displayed error message (without private URLs or secrets). Check System Health for an authentication outage and retry in the latest supported app or browser.');
    return steps;
  }
  function responseText(a) {
    if (a.auth_restricted === true || ['suspended','banned','deactivated','missing'].includes(a.game_account_status)) {
      return 'Thanks for reporting the login issue. The support team needs to review your account status before suggesting the next step. Please share the device or browser you use and the exact error message, without passwords, verification codes or private links.';
    }
    if (a.email_present !== true) return 'Thanks for reporting the login issue. Please share the device or browser you use and the exact error message so we can investigate your account access. Do not send passwords, verification codes or private links.';
    if (!a.email_confirmed_at) return 'Thanks for contacting us. Please check the inbox and spam folder for your Formula Fable account verification email. If the email is missing or its link has expired, let us know which device or browser you use and the error shown. Never share passwords or verification codes.';
    return 'Thanks for contacting us. Open Formula Fable, select Login → Forgot password?, enter your account email and choose Send Reset Link. Check your inbox and spam folder, then follow the latest recovery email yourself. If the issue continues, send us the error message and device/browser details. Never share passwords, codes or private links.';
  }
  function init({apiReq, isAuthenticated}) {
    if (instance) return;
    const panel = document.getElementById('tab-login-assistance');
    if (!panel) return;
    // Static markup only. All values returned by the server are text nodes.
    panel.innerHTML = `
      <div class="la-head">
        <div><span class="la-eyebrow">ACCOUNT SUPPORT</span><h2>Login Assistance</h2><p class="la-description">Diagnose account access issues with a specific player’s login records.</p></div>
        <span class="la-readonly">Read-only · Admin only</span>
      </div>
      <div class="la-card">
        <h3>Find an account</h3><p class="la-subtitle">Use only the exact email or full username supplied by the player. No partial search or account list is available.</p>
        <form class="la-form" id="la-lookup-form" autocomplete="off" novalidate>
          <label for="la-mode"><span>Lookup by</span><select id="la-mode"><option value="email">Email address</option><option value="username">Username</option></select></label>
          <label for="la-query"><span id="la-query-label">Account email</span><input id="la-query" type="email" maxlength="254" placeholder="player@example.com" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
          <button id="la-lookup" class="btn btn--primary" type="submit">Check account</button>
          <button id="la-clear" class="btn btn--ghost" type="button">Clear</button>
        </form>
        <p class="la-note">This lookup never changes accounts, sends emails, or reveals passwords, recovery links, codes, tokens, IP addresses or the account email.</p>
        <div id="la-status" class="la-status" role="status" aria-live="polite" hidden></div>
      </div>
      <div id="la-result" class="la-result" hidden></div>
      <div class="la-card" style="margin-top:12px">
        <h3>Safe troubleshooting checklist</h3>
        <div class="la-help-grid">
          <div><strong>Forgot password</strong><p>Player opens Login → Forgot password?, requests a reset link and resets their own password.</p></div>
          <div><strong>Missing verification email</strong><p>Check the exact account email, spam/junk and the original verification message. Do not ask the player to forward a private link.</p></div>
          <div><strong>Account restrictions</strong><p>Review the existing account or moderation controls instead of overriding restrictions via password recovery.</p></div>
          <div><strong>Service or device issue</strong><p>Check System Health and ask for the device, browser/app version and error text. Never request passwords or one-time codes.</p></div>
        </div>
      </div>`;
    const form = panel.querySelector('#la-lookup-form'), mode = panel.querySelector('#la-mode'),
      input = panel.querySelector('#la-query'), label = panel.querySelector('#la-query-label'),
      lookup = panel.querySelector('#la-lookup'), clear = panel.querySelector('#la-clear'),
      status = panel.querySelector('#la-status'), result = panel.querySelector('#la-result');
    let request = 0;
    const setStatus = (message, tone = 'neutral') => {
      status.textContent = message || '';
      status.dataset.tone = tone;
      status.hidden = !message;
    };
    const clearResult = () => { result.replaceChildren(); result.hidden = true; };
    const reset = () => {
      request++;
      input.value = '';
      lookup.disabled = false;
      clearResult();
      setStatus('');
    };
    instance = {reset};
    function renderAccount(a) {
      const card = create('section','la-card'), head = create('div','la-account-head');
      head.append(create('h3','la-account-title',a.username || 'Account found'), badge('Exact match','ok'));
      card.append(head);
      const grid = create('dl','la-account-grid');
      const field = (caption,value) => {
        const wrap = create('div','la-field'), d = create('dd');
        d.append(typeof value === 'string' ? document.createTextNode(value) : value);
        wrap.append(create('dt','',caption),d);
        grid.append(wrap);
      };
      const game = gameState(a);
      field('Game account status',badge(game[0],game[1]));
      field('Authentication restriction',badge(a.auth_restricted === true ? 'Restricted' : 'No active ban',a.auth_restricted === true ? 'error' : 'neutral'));
      field('Email confirmation',badge(a.email_present !== true ? 'No email on record' : a.email_confirmed_at ? 'Confirmed' : 'Unconfirmed',a.email_present === true && a.email_confirmed_at ? 'ok':'warn'));
      field('Account created',date(a.created_at));
      field('Last successful sign-in',a.last_sign_in_at ? date(a.last_sign_in_at) : 'Not recorded');
      field('Email confirmed at',date(a.email_confirmed_at));
      field('Verification request recorded',date(a.confirmation_requested_at));
      field('Recovery request recorded',date(a.recovery_requested_at));
      if (a.auth_restricted === true) field('Auth restriction until',date(a.auth_restricted_until));
      if (a.game_account_status === 'suspended') field('Game suspension until',date(a.game_status_until));
      card.append(grid,create('p','la-note','Times are shown in UTC. These records do not expose failed login attempts or establish email delivery. An unrestricted account can still have credential, network or device issues.'));
      const guidance = create('section','la-card');
      guidance.append(create('h3','','Recommended next steps'),create('p','la-subtitle','Use these findings as diagnostic guidance, not proof of the cause of the login error.'));
      const ul = create('ul','la-steps');
      for (const step of advice(a)) {
        const li = create('li');li.dataset.tone = step.tone;
        li.append(create('strong','',step.title),create('p','',step.detail));ul.append(li);
      }
      guidance.append(ul);
      const actions = create('div','la-actions'), copy = create('button','btn btn--ghost','Copy suggested reply');
      copy.type = 'button';
      const copyStatus = create('span','','No message is sent automatically.');
      copyStatus.setAttribute('aria-live','polite');
      copy.addEventListener('click', async () => {
        if (!isAuthenticated() || panel.hidden) return;
        try {
          if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
          await navigator.clipboard.writeText(responseText(a));
          copyStatus.textContent = 'Copied. Review and send only through your usual support channel.';
        } catch {
          copyStatus.textContent = 'Clipboard unavailable. Use the recommended steps to draft a response.';
        }
      });
      actions.append(copy,copyStatus);guidance.append(actions);
      result.replaceChildren(card,guidance);result.hidden = false;
    }
    mode.addEventListener('change', () => {
      reset();
      const email = mode.value === 'email';
      label.textContent = email ? 'Account email' : 'Full username';
      input.type = email ? 'email' : 'text';
      input.maxLength = email ? 254 : 28;
      input.placeholder = email ? 'player@example.com' : 'Exact player username';
    });
    input.addEventListener('input', () => {
      // A stale lookup must never remain attached to a changed search query.
      if (!result.hidden || lookup.disabled || !status.hidden) {
        request++; lookup.disabled = false; clearResult(); setStatus('');
      }
    });
    clear.addEventListener('click',() => {reset();input.focus();});
    form.addEventListener('submit',async event => {
      event.preventDefault();
      if (!isAuthenticated() || panel.hidden || lookup.disabled) return;
      const query = input.value.trim(), searchMode = mode.value;
      clearResult();
      const valid = query && !/[\x00-\x1f\x7f]/.test(query) &&
        (searchMode === 'email' ? query.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(query) : searchMode === 'username' && query.length <= 28);
      if (!valid) {
        setStatus(searchMode === 'email' ? 'Enter the complete account email address.' : 'Enter the full username (1–28 characters).','error');
        input.focus(); return;
      }
      const id = ++request;
      lookup.disabled = true;
      setStatus('Checking a specific account…');
      try {
        const response = await apiReq('/api/admin/login-assistance',{method:'POST',body:{mode:searchMode,query}});
        if (id !== request || !isAuthenticated() || panel.hidden) return;
        if (!response?.ok) throw new Error('Lookup unavailable');
        if (response.status === 'ambiguous') {
          setStatus('More than one account matches this username. Ask the player for their full account email. No account details displayed.','error');
        } else if (response.status === 'not_found') {
          setStatus('No account matched exactly. Verify the details supplied by the player; no account was changed.');
        } else if (response.status === 'found' && response.account && typeof response.account === 'object') {
          renderAccount(response.account);setStatus('Exact match found. Read-only diagnostics are ready.','ok');
        } else throw new Error('Unrecognized lookup response');
      } catch {
        if (id === request && isAuthenticated() && !panel.hidden) {
          setStatus('Unable to check this account. Verify your administrator session, database migration and connection. No account was changed.','error');
        }
      } finally {
        if (id === request) lookup.disabled = false;
      }
    });
    // Clear private diagnostics and in-flight results when switching tabs.
    new MutationObserver(() => { if (panel.hidden) reset(); }).observe(panel,{attributes:true,attributeFilter:['hidden']});
  }
  global.FFAdminLoginAssistance = {init,reset:()=>instance?.reset()};
})(window);
