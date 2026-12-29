/* Browser regression using local files and mocked admin API. No live data or network. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/';
const response={
 ok:true,status:'found',
 account:{
  username:'<img src=x onerror=alert(1)> QA Player',
  created_at:'2026-12-01T00:01:00Z',last_sign_in_at:'2026-12-28T13:00:00Z',
  email_present:true,email_confirmed_at:null,confirmation_requested_at:'2026-12-02T01:00:00Z',
  recovery_requested_at:'2026-12-26T04:00:00Z',auth_restricted:true,
  auth_restricted_until:'2027-01-01T00:00:00Z',game_account_status:'suspended',game_status_until:'2027-01-01T00:00:00Z',
  deliberately_extra_secret:'UNAPPROVED_SECRET_MUST_NOT_RENDER'
 }
};
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking']});
try{
 for(const width of [320,390,1366]){
  const p=await b.newPage({viewport:{width,height:930},timezoneId:'Asia/Kolkata',locale:'en-IN'}),requests=[],errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>sessionStorage.setItem('formula_fable_admin_session_v1',JSON.stringify({mode:'supabase',accessToken:'mock-admin',user:{id:'test',email:'qa@example.invalid',role:'superadmin'}})));
  let releaseSlow;
  await p.route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
    const f=path.resolve(u.pathname.slice('/FormulaFable/'.length)||'index.html');
    if(fs.existsSync(f)&&fs.statSync(f).isFile()){
     // For isolated module development before the root-owned integration has
     // been committed, opt-in fixture injection permits an otherwise identical
     // admin page. Final verification should use the default actual entry point.
     if(process.env.LOGIN_ASSISTANCE_INJECT_FIXTURE==='1'&&f.endsWith('/admin.html')){
      let html=fs.readFileSync(f,'utf8');
      if(!html.includes('data-tab="login-assistance"'))html=html.replace('</head>','<link rel="stylesheet" href="./admin-login-assistance.css?v=1"></head>').replace('</nav>','<button class="btn btn--ghost btn--sm js-admin-tab" data-tab="login-assistance" type="button">Login Assistance</button></nav>').replace('<section id="tab-overview"','<section id="tab-login-assistance" class="admin-panel js-admin-panel" hidden></section><section id="tab-overview"').replace(/<script src="\.\/admin\.js/, '<script src="./admin-login-assistance.js?v=1"></script><script src="./admin.js');
      return r.fulfill({contentType:'text/html',body:html});
     }
     if(process.env.LOGIN_ASSISTANCE_INJECT_FIXTURE==='1'&&f.endsWith('/admin.js')){
      let code=fs.readFileSync(f,'utf8');
      if(!code.includes('FFAdminLoginAssistance?.init')){
       code=code.replace('  window.FFAdminFeedback?.init','  window.FFAdminLoginAssistance?.init({apiReq,isAuthenticated:()=>Boolean(adminSession)});\n  window.FFAdminFeedback?.init')
       .replace('  function showLogin(errMsg) {','  function showLogin(errMsg) {\n    window.FFAdminLoginAssistance?.reset();')
       .replace('    // Direct Supabase Admin fallback','    if(path==="/api/admin/login-assistance")return sbRest("/rest/v1/rpc/ff_admin_login_assistance_v1",{method:"POST",body:{p_mode:opts.body.mode,p_query:opts.body.query}});\n    // Direct Supabase Admin fallback');
      }
      return r.fulfill({contentType:'application/javascript',body:code});
     }
     return r.fulfill({path:f});
    }
   }
   if(u.pathname.endsWith('/rpc/ff_admin_login_assistance_v1')){
    const body=r.request().postDataJSON();requests.push(body);
    assert.equal(r.request().method(),'POST');assert.equal(r.request().headers()['authorization'],'Bearer mock-admin');
    if(body.p_query==='slow@example.invalid'){await new Promise(resolve=>releaseSlow=resolve);return r.fulfill({json:response}).catch(()=>{});}
    if(body.p_query==='blocked@example.invalid')return r.fulfill({status:403,json:{message:'private server error details not for display'}});
    if(body.p_query==='missing@example.invalid')return r.fulfill({json:{ok:true,status:'not_found'}});
    if(body.p_query==='DuplicateName')return r.fulfill({json:{ok:true,status:'ambiguous'}});
    return r.fulfill({json:response});
   }
   if(u.hostname.endsWith('supabase.co')) return r.fulfill({json:[]});return r.abort();
  });
  await p.goto(base+'admin.html');
  await p.click('[data-tab="login-assistance"]');
  await p.locator('#la-query').waitFor({state:'visible'});
  assert.equal(requests.length,0,'No automatic lookup');
  await p.fill('#la-query','partial');await p.click('#la-lookup');
  assert.match(await p.locator('#la-status').innerText(),/complete account email/);assert.equal(requests.length,0);
  await p.fill('#la-query','player@example.invalid');await p.click('#la-lookup');
  await p.locator('#la-result').waitFor({state:'visible'});
  assert.deepEqual(requests.at(-1),{p_mode:'email',p_query:'player@example.invalid'});
  const details=await p.locator('#la-result').innerText();
  assert.match(details,/QA Player/);assert.match(details,/Suspended/);assert.match(details,/Restricted/);assert.match(details,/Unconfirmed/);assert.match(details,/UTC/);assert.match(details,/Game suspension/);
  assert(!details.includes('UNAPPROVED_SECRET'));assert.equal(await p.locator('#la-result img').count(),0);
  assert.equal(await p.locator('#la-result time').first().getAttribute('datetime'),'2026-12-01T00:01:00.000Z');
  for(const theme of ['light','dark']){
   await p.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   if(process.env.LOGIN_ASSISTANCE_SCREENSHOTS==='1')await p.locator('#tab-login-assistance').screenshot({path:'/private/tmp/ff-login-assist-'+width+'-'+theme+'.png'});
  }
  await p.selectOption('#la-mode','username');
  assert.equal(await p.locator('#la-result').isVisible(),false);
  assert.equal(await p.locator('#la-query').inputValue(),'');
  await p.fill('#la-query','DuplicateName');await p.click('#la-lookup');
  await p.getByText('More than one account matches this username.',{exact:false}).waitFor({state:'visible'});
  assert.deepEqual(requests.at(-1),{p_mode:'username',p_query:'DuplicateName'});assert.equal(await p.locator('#la-result').isVisible(),false);
  await p.selectOption('#la-mode','email');await p.fill('#la-query','missing@example.invalid');await p.click('#la-lookup');
  await p.getByText('No account matched exactly.',{exact:false}).waitFor({state:'visible'});
  await p.fill('#la-query','blocked@example.invalid');await p.click('#la-lookup');
  await p.getByText('Unable to check this account.',{exact:false}).waitFor({state:'visible'});
  assert(!(await p.locator('#la-status').innerText()).includes('private server error'));
  // Late results must not reappear after switching tabs.
  await p.fill('#la-query','slow@example.invalid');await p.click('#la-lookup');
  await p.waitForFunction(()=>document.querySelector('#la-lookup').disabled);
  while(!releaseSlow)await new Promise(resolve=>setTimeout(resolve,10));
  await p.click('[data-tab="overview"]');releaseSlow();await p.waitForTimeout(100);
  await p.click('[data-tab="login-assistance"]');
  assert.equal(await p.locator('#la-result').isVisible(),false);assert.equal(await p.locator('#la-query').inputValue(),'');
  await p.fill('#la-query','player@example.invalid');await p.click('#la-lookup');await p.locator('#la-result').waitFor({state:'visible'});
  await p.click('#admin-logout-btn');
  assert.equal(await p.locator('#la-result').isVisible(),false);assert.equal(await p.locator('#la-query').inputValue(),'');
  assert.deepEqual(errors,[]);console.log('LOGIN ASSISTANCE UI PASS',width,'exact form, diagnostic fields, XSS protection, failure states, tab change/logout clears, light and dark no overflow');
  await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
