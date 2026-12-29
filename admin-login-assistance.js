(function (global) {
  'use strict';
  // Only renders whitelisted diagnostic fields. No client-side storage or
  // direct sign-in, impersonation, credential overrides or private reset links.
  // Approved reset/verification sends use the ordinary public Auth endpoints.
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
        <span class="la-readonly">Private · Admin only</span>
      </div>
      <div class="la-card">
        <h3>Find an account</h3><p class="la-subtitle">Use only the exact email or full username supplied by the player. No partial search or account list is available.</p>
        <form class="la-form" id="la-lookup-form" autocomplete="off" novalidate>
          <label for="la-mode"><span>Lookup by</span><select id="la-mode"><option value="email">Email address</option><option value="username">Username</option></select></label>
          <label for="la-query"><span id="la-query-label">Account email</span><input id="la-query" type="email" maxlength="254" placeholder="player@example.com" autocomplete="off" autocapitalize="none" spellcheck="false" required></label>
          <button id="la-lookup" class="btn btn--primary" type="submit">Check account</button>
          <button id="la-clear" class="btn btn--ghost" type="button">Clear</button>
        </form>
        <p class="la-note">Lookup is read-only. Any support action requires explicit confirmation and an audit note. Full historical email addresses appear only for authorized administrators; never share passwords, recovery links, codes or tokens.</p>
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
    function renderAccount(a,diagnostics,searchMode,query) {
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
      result.replaceChildren(card,buildActions(a,diagnostics,searchMode,query),buildHistory(diagnostics),buildUsernameHistory(diagnostics),guidance);result.hidden = false;
    }
    // Every action is separately confirmed inside the diagnostic result.
    // Exact username and email lookups bind the current recipient and account identity.
    const actionInfo={
      password_reset:{label:'Send password reset email',description:'Send the standard recovery flow only to this confirmed current email. The player must open their own email and set a new password.',requiresConfirmed:true},
      email_verification:{label:'Resend verification email',description:'Request the standard sign-up verification email for this currently unconfirmed address. The player must verify ownership; administrators cannot mark it confirmed.',requiresConfirmed:false},
      email_change:{label:'Request email change',description:'Create a 24-hour support request in the player’s Settings. The player signs in and completes the verified email-change flow themselves. This never sets a destination or changes an email from admin.',requiresConfirmed:true},
      email_recovery:{label:'Update email (assisted recovery)',description:'Enter the replacement email for a player who cannot receive messages at their old inbox. A private verification code is sent to the new inbox; the player enters it and their existing password. The active login changes only after both proofs.',requiresConfirmed:true}
    };
    const resultLabels={prepared:'Prepared · outcome not recorded',accepted:'Auth accepted · delivery unconfirmed',rejected:'Auth rejected request',unknown:'Outcome unknown',pending:'Pending player verification',completed:'Primary email change recorded',expired:'Expired'};
    const resultTone={prepared:'warn',accepted:'ok',rejected:'error',unknown:'warn',pending:'warn',completed:'ok',expired:'neutral'};
    function buildActions(a,d,searchMode,query){
      const block=create('section','la-card');
      block.append(create('h3','','Secure account assistance'));
      const actionsAvailable=Array.isArray(d.email_history)&&Array.isArray(d.support_actions);
      const targetAccount=d.action_target, email=String(targetAccount?.email||'');
      const eligible=actionsAvailable&&/^[0-9a-f-]{36}$/i.test(targetAccount?.account_id||'')&&/^[^\s@]+@[^\s@]+$/.test(email)&&a.email_present===true&&a.game_account_status==='active'&&a.auth_restricted!==true;
      const pending=d.email_assistance?.pending===true;
      const recovery=d.assisted_recovery;
      block.append(create('p','la-subtitle',!actionsAvailable||!targetAccount?'Install the support actions migration to enable these tools. Diagnostics remain available.':!eligible?'Support actions require an active account without an authentication restriction. Review the diagnosis first.':'Use a verified support conversation. Never accept a different delivery address or make an account change on the player’s behalf.'));
      if(eligible){const recipient=create('p','la-note');recipient.append(document.createTextNode('Current account email: '),create('strong','',email));block.append(recipient);}
      if(recovery?.proposed_email){
        const rec=create('p','la-note');rec.append(document.createTextNode('Assisted recovery: '+(recovery.state||'pending')+' · Proposed email: '),create('strong','',recovery.proposed_email));block.append(rec);
      }
      if(pending){
        const note=create('div','la-status');note.dataset.tone='ok';
        note.append(document.createTextNode('Email-change request pending · requested '),date(d.email_assistance.requested_at),document.createTextNode(' · expires '),date(d.email_assistance.expires_at));
        block.append(note);
      }
      const buttons=create('div','la-action-grid'),confirmBox=create('div','la-action-confirm');
      confirmBox.hidden=true;
      let busy=false,actionEpoch=0;
      for(const [kind,info] of Object.entries(actionInfo)){
        const row=create('div','la-support-action');
        const button=create('button','btn btn--primary',info.label);
        button.type='button';button.id='la-action-'+kind;
        button.disabled=!eligible || Boolean(a.email_confirmed_at)!==info.requiresConfirmed || (['email_change','email_recovery'].includes(kind)&&pending) || (kind==='email_recovery'&&!recovery?.ok);
        const reason=!eligible?'Exact eligible account required.':Boolean(a.email_confirmed_at)!==info.requiresConfirmed?(info.requiresConfirmed?'Email must already be confirmed.':'The current email is already confirmed.'):(['email_change','email_recovery'].includes(kind)&&pending?'A request is already pending.':kind==='email_recovery'&&!recovery?.ok?'Assisted recovery service is not installed.':info.description);
        row.append(button,create('p','la-note',reason));
        buttons.append(row);
        button.addEventListener('click',()=>{
          if(busy||!isAuthenticated()||panel.hidden||button.disabled)return;
          confirmBox.replaceChildren();confirmBox.hidden=false;
          const actionId=++actionEpoch;
          const heading=create('h4','',info.label),target=create('p','la-subtitle');
          target.append(document.createTextNode('Current account: '+(a.username||'Exact match')+' · Email: '),create('strong','',email));
          const desc=create('p','la-note',info.description);
          const form=create('form','la-support-form');form.noValidate=true;
          const newEmail=create('input');newEmail.type='email';newEmail.id='la-recovery-new-email';newEmail.maxLength=254;newEmail.autocomplete='off';
          if(kind==='email_recovery'){const label=create('label','','Replacement email address');label.htmlFor=newEmail.id;form.append(label,newEmail,create('p','la-note','Verify the player’s support request and check this address carefully. A code will be sent only to the replacement address. Their existing login remains active until they confirm.'));}

          const lbl=create('label','','Required support reason / note');
          lbl.htmlFor='la-action-reason';
          const note=create('textarea','');note.id='la-action-reason';note.required=true;note.minLength=4;note.maxLength=300;note.rows=3;note.placeholder='Why is this action needed?';
          const caution=create('p','la-note','4–300 characters. Stored privately in the audit log; never sent to the player. Do not enter passwords, verification codes, reset links or unnecessary personal data.');
          const chkLabel=create('label','la-confirm-check'),chk=create('input');chk.type='checkbox';chk.id='la-action-confirm-check';
          chkLabel.append(chk,document.createTextNode('I confirm this is the correct player and current account email, and they requested this specific assistance. I understand the action will be audited.'));
          const controls=create('div','la-actions'),submit=create('button','btn btn--primary','Confirm and '+(kind==='email_change'?'create request':kind==='email_recovery'?'send verification':'request email'));submit.type='submit';submit.id='la-action-submit';submit.disabled=true;
          const cancel=create('button','btn btn--ghost','Cancel');cancel.type='button';cancel.id='la-action-cancel';
          const progress=create('p','la-note');progress.setAttribute('role','status');
          const normalized=()=>note.value.trim().replace(/\s+/g,' ');
          const valid=()=>normalized().length>=4&&normalized().length<=300&&chk.checked&&(kind!=='email_recovery'||(/^[^\s@]+@[^\s@]+$/.test(newEmail.value.trim())&&newEmail.value.trim().toLowerCase()!==email.toLowerCase()));
          const sync=()=>{submit.disabled=busy||!valid()};
          note.addEventListener('input',sync);newEmail.addEventListener('input',sync);chk.addEventListener('change',sync);
          cancel.addEventListener('click',()=>{if(!busy){++actionEpoch;confirmBox.replaceChildren();confirmBox.hidden=true;}});
          controls.append(submit,cancel);
          form.append(lbl,note,caution,chkLabel,controls,progress);
          confirmBox.append(heading,target,desc,form);note.focus();
          form.addEventListener('submit',async event=>{
            event.preventDefault();
            if(busy||!valid()||!isAuthenticated()||panel.hidden||actionId!==actionEpoch)return;
            busy=true;submit.disabled=true;cancel.disabled=true;note.disabled=true;newEmail.disabled=true;chk.disabled=true;
            for(const b of buttons.querySelectorAll('button'))b.disabled=true;
            progress.textContent='Authorizing and recording this support action…';
            const epoch=request;
            let message='',tone='neutral';
            try{
              const r=await apiReq('/api/admin/login-assistance/action',{method:'POST',body:{email,mode:searchMode,query,accountId:targetAccount.account_id,action:kind,newEmail:kind==='email_recovery'?newEmail.value.trim():undefined,reason:normalized(),confirm:true}});
              if(kind==='email_recovery'&&r?.status==='pending'&&r.ok){message=r.delivery==='code_sent'?'Assisted recovery created. Verification code requested for the replacement email. The player must verify the code and their existing password; no login address has changed.':'Assisted recovery created, but email delivery could not be confirmed. The player may request a new code in Settings. Do not automatically retry.';tone=r.delivery==='code_sent'?'ok':'warn';}
              else if(r?.status==='email_unavailable'||r?.status==='invalid_email'){message='Replacement email is invalid, already in use, or reserved for another recovery.';tone='error';}
              else if(r?.status==='pending'&&r.ok){message='Email-change assistance request created. It expires in 24 hours. The player must use Settings to change and verify the email; no account address was changed.';tone='ok';}
              else if(r?.status==='accepted'&&r.ok){message='Authentication accepted the '+(kind==='email_verification'?'verification':'password reset')+' email request. Delivery is not confirmed; the player must follow their own email.';tone='ok';}
              else if(r?.status==='rejected'){message='The authentication email endpoint rejected the request. Check service health and account eligibility before retrying.';tone='error';}
              else if(r?.status==='unknown'){message='The email request outcome is unknown. Do not retry automatically; check the support audit and player’s inbox first.';tone='warn';}
              else if(r?.status==='already_pending'){message='An email-change assistance request is already pending for this account.';}
              else if(r?.status==='rate_limited'){message='This support action is rate-limited. Wait before trying again; for a reset or verification, check the recipient’s inbox first.';tone='error';}
              else if(r?.status==='ineligible'){message='The current account is no longer eligible. Recheck the exact current address and account status.';tone='error';}
              else if(r?.status==='cancelled'){message='Administrator session changed. No email request was made; check the audit before retrying.';tone='error';}
              else {message='The support action could not be confirmed. Check the audit before retrying.';tone='error';}
              if(r?.auditRecorded===false){message+=' Final audit outcome could not be saved; the original prepared request remains recorded. Do not retry automatically.';}
            }catch{message='The support action could not be confirmed. Check the audit and connection before trying again.';tone='error';}
            if(epoch!==request||!isAuthenticated()||panel.hidden)return;
            // Reload exact-current diagnostics, including private audit/history.
            // If refresh fails, retain the status but no stale action controls.
            try{
              const refreshed=await apiReq('/api/admin/login-assistance',{method:'POST',body:{mode:searchMode,query}});
              if(epoch!==request||!isAuthenticated()||panel.hidden)return;
              if(refreshed?.ok&&refreshed.status==='found')renderAccount(refreshed.account,refreshed,searchMode,query);
              else clearResult();
            }catch{clearResult();message+=' Could not refresh the records.';}
            if(epoch===request&&isAuthenticated()&&!panel.hidden)setStatus(message,tone==='warn'?'neutral':tone);
          });
        });
      }
      block.append(buttons,confirmBox);
      return block;
    }
    function buildUsernameHistory(d){
      const outer=create('section','la-card'),h=d.username_history;
      outer.append(create('h3','','Private username change history'),create('p','la-subtitle','Usernames may be changed once every 90 days. Exact-account administrators can see recorded changes from the past 365 days.'));
      if(h?.status!=='found'||!Array.isArray(h.history)){outer.append(create('p','la-note','Username history is unavailable.'));return outer;}
      const eligibility=create('p','la-note');if(h.can_change)eligibility.textContent='Eligible to change username now.';else eligibility.append(document.createTextNode('Next eligible change: '),date(h.next_eligible_at));outer.append(eligibility);
      if(!h.history.length){outer.append(create('p','la-empty','No recorded username changes.'));return outer;}
      for(const event of h.history){
        const record=create('article','la-history-record'),summary=create('div','la-account-head');
        summary.append(create('strong','',event.previous_username+' → '+event.new_username),date(event.changed_at));
        record.append(summary,create('p','la-note','Changed by '+event.actor_type+': '+event.actor_label));outer.append(record);
      }
      return outer;
    }
    function buildHistory(d){
      const outer=create('section','la-card');
      outer.append(create('h3','','Private account email history'),
        create('p','la-subtitle','Full previous and new account emails are available only in this exact-account administrator view. This history starts when tracking is installed; older changes are not reconstructed. Up to 50 recent records from the past 180 days are shown.'));
      function addField(grid,title,value){
        const wrap=create('div','la-field'),dd=create('dd');dd.append(typeof value==='string'?document.createTextNode(value):value);
        wrap.append(create('dt','',title),dd);grid.append(wrap);
      }
      const hist=create('div','la-history-list');
      if(!Array.isArray(d.email_history))hist.append(create('p','la-note','The private email-history migration is not available yet.'));
      else if(!d.email_history.length)hist.append(create('p','la-empty','No recorded email changes or confirmations in the retained period.'));
      else for(const h of d.email_history){
        const event=create('article','la-history-record'),top=create('div','la-account-head');
        top.append(create('strong','',h.event_type==='email_verified'?'Email verification recorded':'Primary email changed'),date(h.changed_at));
        const grid=create('dl','la-account-grid');
        if(h.event_type!=='email_verified')addField(grid,'Previous email',h.previous_email||'Not recorded');
        addField(grid,h.event_type==='email_verified'?'Verified email':'New email',h.new_email||'Not recorded');
        addField(grid,'Email confirmation timestamp',date(h.email_confirmed_at));
        if(h.assisted_by)addField(grid,'Related admin assistance',h.assisted_by);
        if(h.assistance_reason)addField(grid,'Related support reason',h.assistance_reason);
        event.append(top,grid);hist.append(event);
      }
      outer.append(hist,create('h3','la-audit-head','Administrator support action log'),
        create('p','la-subtitle','Actor, action, private reason, time and result. Accepted email requests do not confirm delivery. A recorded email update or verification appears separately above.'));
      const audit=create('div','la-history-list');
      if(!Array.isArray(d.support_actions))audit.append(create('p','la-note','The support audit migration is not available yet.'));
      else if(!d.support_actions.length)audit.append(create('p','la-empty','No recorded administrator support actions in the retained period.'));
      else for(const a of d.support_actions){
        const event=create('article','la-history-record'),top=create('div','la-account-head'),grid=create('dl','la-account-grid');
        top.append(create('strong','',actionInfo[a.action]?.label||'Account support action'),badge(resultLabels[a.result]||'Unknown',resultTone[a.result]||'neutral'));
        addField(grid,'Administrator',a.actor_label||'Administrator not recorded');
        addField(grid,'Requested',date(a.created_at));addField(grid,'Last updated',date(a.updated_at));
        if(a.expires_at)addField(grid,'Request expires',date(a.expires_at));
        addField(grid,'Private support reason',a.reason||'Not recorded');
        event.append(top,grid);audit.append(event);
      }
      outer.append(audit);return outer;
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
          renderAccount(response.account,response,searchMode,query);setStatus('Exact match found. Account diagnostics are ready.','ok');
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
