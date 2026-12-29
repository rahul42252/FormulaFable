/* All HTTP, including Auth recover/resend, is mocked. No real email is sent. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/',id='00000000-0000-0000-0000-000000000901';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});try{
 for(const width of [320,390,1366]){
  const p=await b.newPage({viewport:{width,height:930},timezoneId:'Asia/Kolkata'}),errors=[],calls=[],audit=[];
  let pending=false,verifyUnconfirmed=false,rejectMail=false,denyPreparation=false,proposed=false;
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>sessionStorage.setItem('formula_fable_admin_session_v1',JSON.stringify({mode:'supabase',accessToken:'mock-admin-private-jwt',user:{id:'test',email:'qa@example.invalid',role:'superadmin'}})));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
    const f=path.resolve(u.pathname.slice('/FormulaFable/'.length)||'index.html');
    if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
   }
   if(u.pathname.endsWith('/rpc/ff_admin_login_assistance_v2')){
    const body=r.request().postDataJSON();calls.push(['lookup',body]);
    return r.fulfill({json:{ok:true,status:'found',account:{username:'QA Player',email_present:true,email_confirmed_at:verifyUnconfirmed?null:'2026-12-10T00:00:00Z',game_account_status:'active',auth_restricted:false,created_at:'2026-12-01T00:00:00Z',last_sign_in_at:'2026-12-28T00:00:00Z'},action_target:{account_id:id,email:'current@example.invalid'},email_history:[{event_type:'email_changed',previous_email:'old@example.invalid',new_email:'current@example.invalid',changed_at:'2026-12-20T00:00:00Z',email_confirmed_at:'2026-12-20T00:00:00Z',assisted_by:'CaseAdmin',assistance_reason:'Player requested change'},{event_type:'email_verified',new_email:'current@example.invalid',changed_at:'2026-12-21T00:00:00Z',email_confirmed_at:'2026-12-21T00:00:00Z'}],support_actions:audit,email_assistance:pending?{pending:true,requested_at:'2026-12-29T00:00:00Z',expires_at:'2026-12-30T00:00:00Z'}:{pending:false}}});
   }
   if(u.pathname.endsWith('/rpc/ff_admin_email_recovery_status_v1'))return r.fulfill({json:{ok:true,pending:proposed,proposed_email:proposed?'replacement@example.invalid':null,state:proposed?'pending':null}});
   if(u.pathname.endsWith('/rpc/ff_admin_username_history_v1'))return r.fulfill({json:{ok:true,status:'found',can_change:false,next_eligible_at:'2027-03-01T00:00:00Z',history:[{previous_username:'Old Name',new_username:'QA Player',changed_at:'2026-12-01T00:00:00Z',actor_type:'player',actor_label:'Old Name'}]}});
   if(u.pathname.endsWith('/functions/v1/assisted-email-recovery')){
     const body=r.request().postDataJSON();assert.equal(body.operation,'propose');assert.equal(body.accountId,id);assert.equal(body.mode,'username');assert.equal(body.email,'current@example.invalid');assert.equal(body.newEmail,'replacement@example.invalid');assert.equal(body.reason,'Player cannot receive email');assert.equal(body.confirm,true);proposed=true;pending=true;calls.push(['propose',body]);return r.fulfill({json:{ok:true,status:'pending',delivery:'code_sent'}});
   }
   if(u.pathname.endsWith('/rpc/ff_admin_begin_login_support_v2')){
    const body=r.request().postDataJSON();calls.push(['begin',body]);
    assert.equal(r.request().headers()['authorization'],'Bearer mock-admin-private-jwt');assert.equal(body.p_confirm,true);
    assert.equal(body.p_email,'current@example.invalid');assert.equal(body.p_user_id,id);assert.ok(['email','username'].includes(body.p_mode));assert.equal(body.p_query,body.p_mode==='email'?'current@example.invalid':'QA Player');assert.equal(body.p_reason,'Player requested support');
    if(denyPreparation)return r.fulfill({json:{ok:false,status:'rate_limited'}});
    if(body.p_action==='email_change'){
      pending=true;audit.unshift({actor_label:'CaseAdmin',action:body.p_action,reason:body.p_reason,result:'pending',created_at:'2026-12-29T00:00:00Z',updated_at:'2026-12-29T00:00:00Z',expires_at:'2026-12-30T00:00:00Z'});
      return r.fulfill({json:{ok:true,status:'pending'}});
    }
    audit.unshift({actor_label:'CaseAdmin',action:body.p_action,reason:body.p_reason,result:'prepared',created_at:'2026-12-29T00:00:00Z',updated_at:'2026-12-29T00:00:00Z'});
    return r.fulfill({json:{ok:true,status:'prepared',request_id:id}});
   }
   if(u.pathname.endsWith('/auth/v1/recover')||u.pathname.endsWith('/auth/v1/resend')){
    const headers=r.request().headers(),body=r.request().postDataJSON(),verify=u.pathname.endsWith('/resend');
    assert(!headers.authorization,'No admin/service-role bearer on public Auth mail request');
    assert(headers.apikey?.startsWith('sb_publishable_'));
    assert.deepEqual(body,verify?{type:'signup',email:'current@example.invalid'}:{email:'current@example.invalid'});
    assert.equal(u.searchParams.get('redirect_to'),verify?base:base+'reset-password.html');
    calls.push([verify?'resend':'recover',body]);return r.fulfill({status:rejectMail?429:200,json:{notForDisplay:'PRIVATE_PROVIDER_RESPONSE'}});
   }
   if(u.pathname.endsWith('/rpc/ff_admin_finish_login_mail_v1')){
    const body=r.request().postDataJSON();calls.push(['finish',body]);assert.equal(body.p_request,id);assert.equal(body.p_result,rejectMail?'rejected':'accepted');
    audit[0].result=body.p_result;return r.fulfill({json:{ok:true,status:body.p_result}});
   }
   if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});
   return r.abort();
  });
  await p.goto(base+'admin.html');await p.click('[data-tab="login-assistance"]');
  const search=async()=>{await p.fill('#la-query','current@example.invalid');await p.click('#la-lookup');await p.locator('#la-result').waitFor({state:'visible'});};
  await search();assert.match(await p.locator('#la-result').innerText(),/old@example.invalid/);assert.match(await p.locator('#la-result').innerText(),/Email verification recorded/);
  assert(await p.locator('#la-action-password_reset').isEnabled());assert(await p.locator('#la-action-email_change').isEnabled());assert(await p.locator('#la-action-email_verification').isDisabled());
  const action=async(kind)=>{
    await p.click('#la-action-'+kind);
    assert(await p.locator('#la-action-submit').isDisabled());
    await p.fill('#la-action-reason','Player requested support');
    assert(await p.locator('#la-action-submit').isDisabled());await p.check('#la-action-confirm-check');
    assert(await p.locator('#la-action-submit').isEnabled());
  };
  await action('password_reset');assert(!calls.some(([k])=>k==='begin'||k==='recover'));
  await p.click('#la-action-cancel');assert(!calls.some(([k])=>k==='begin'||k==='recover'));
  await action('password_reset');await p.click('#la-action-submit');await p.getByText('Authentication accepted the password reset email request.',{exact:false}).waitFor({state:'visible'});
  assert.deepEqual(calls.slice(-4).map(x=>x[0]),['begin','recover','finish','lookup']);
  assert.match(await p.locator('#la-result').innerText(),/Auth accepted · delivery unconfirmed/);
  assert(!await p.locator('body').innerText().then(x=>x.includes('PRIVATE_PROVIDER_RESPONSE')));
  await action('email_change');await p.click('#la-action-submit');await p.getByText('Email-change assistance request created.',{exact:false}).waitFor({state:'visible'});
  assert.deepEqual(calls.slice(-2).map(x=>x[0]),['begin','lookup']);assert(await p.locator('#la-action-email_change').isDisabled());
  assert.match(await p.locator('#la-result').innerText(),/Email-change request pending/);
  // Mock the same exact account becoming unconfirmed to exercise resend UI.
  verifyUnconfirmed=true;pending=false;await p.click('#la-clear');await search();
  assert(await p.locator('#la-action-password_reset').isDisabled());assert(await p.locator('#la-action-email_verification').isEnabled());
  await action('email_verification');await p.click('#la-action-submit');await p.getByText('Authentication accepted the verification email request.',{exact:false}).waitFor({state:'visible'});
  assert.deepEqual(calls.slice(-4).map(x=>x[0]),['begin','resend','finish','lookup']);
  rejectMail=true;await action('email_verification');await p.click('#la-action-submit');await p.getByText('The authentication email endpoint rejected the request.',{exact:false}).waitFor({state:'visible'});
  assert.deepEqual(calls.slice(-4).map(x=>x[0]),['begin','resend','finish','lookup']);
  denyPreparation=true;await action('email_verification');await p.click('#la-action-submit');await p.getByText('This support action is rate-limited.',{exact:false}).waitFor({state:'visible'});
  assert.deepEqual(calls.slice(-2).map(x=>x[0]),['begin','lookup']);
  for(const theme of ['light','dark']){
   await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   if(process.env.LOGIN_ASSISTANCE_SCREENSHOTS==='1')await p.locator('#tab-login-assistance').screenshot({path:'/private/tmp/ff-login-support-'+width+'-'+theme+'.png'});
  }
  await p.selectOption('#la-mode','username');await p.fill('#la-query','QA Player');await p.click('#la-lookup');await p.locator('#la-result').waitFor({state:'visible'});
  assert(await p.locator('#la-action-email_verification').isEnabled());assert(await p.locator('#la-action-password_reset').isDisabled());
  await action('email_verification');assert.match(await p.locator('.la-action-confirm').innerText(),/QA Player.*current@example.invalid/);
  await p.click('#la-action-submit');await p.getByText('This support action is rate-limited.',{exact:false}).waitFor({state:'visible'});
  verifyUnconfirmed=false;denyPreparation=false;rejectMail=false;
  await p.click('#la-clear');await p.fill('#la-query','QA Player');await p.click('#la-lookup');await p.locator('#la-result').waitFor({state:'visible'});
  assert(await p.locator('#la-action-password_reset').isEnabled());assert(await p.locator('#la-action-email_change').isEnabled());
  await action('password_reset');await p.click('#la-action-submit');await p.getByText('Authentication accepted the password reset email request.',{exact:false}).waitFor({state:'visible'});
  assert.equal(calls.at(-4)[1].p_mode,'username');
  await action('email_change');await p.click('#la-action-submit');await p.getByText('Email-change assistance request created.',{exact:false}).waitFor({state:'visible'});
  pending=false;await p.click('#la-clear');await p.fill('#la-query','QA Player');await p.click('#la-lookup');await p.locator('#la-result').waitFor({state:'visible'});
  assert.match(await p.locator('#la-result').innerText(),/Old Name → QA Player/);
  assert(await p.locator('#la-action-email_recovery').isEnabled());await p.click('#la-action-email_recovery');
  await p.fill('#la-action-reason','Player cannot receive email');await p.check('#la-action-confirm-check');assert(await p.locator('#la-action-submit').isDisabled());
  await p.fill('#la-recovery-new-email','current@example.invalid');assert(await p.locator('#la-action-submit').isDisabled());
  await p.fill('#la-recovery-new-email','replacement@example.invalid');assert(await p.locator('#la-action-submit').isEnabled());
  await p.click('#la-action-submit');await p.getByText('Assisted recovery created. Verification code requested',{exact:false}).waitFor({state:'visible'});
  assert.match(await p.locator('#la-result').innerText(),/Proposed email: replacement@example.invalid/);
  assert.equal(calls.filter(x=>x[0]==='propose').length,1);
  await p.click('#admin-logout-btn');assert.equal(await p.locator('#la-result').isVisible(),false);
  assert.deepEqual(errors,[]);console.log('LOGIN SUPPORT ACTION UI PASS',width,'explicit confirmation, note, audit authorization before Auth API, canonical reset/verify redirects, no admin bearer, email-change request only, history, rate limit/rejection, theme/layout');
  await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
