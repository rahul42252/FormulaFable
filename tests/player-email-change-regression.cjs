const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/';
const user={id:'00000000-0000-0000-0000-000000000001',email:'current@example.invalid',user_metadata:{full_name:'Test Player'}};
const token='mock.'+Buffer.from(JSON.stringify({exp:Math.floor(Date.now()/1000)+7200})).toString('base64url')+'.blob';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
 for(const [width,theme] of [[320,'dark'],[390,'light'],[1366,'dark']]){
  const p=await b.newPage({viewport:{width,height:900},colorScheme:theme}),calls=[],errors=[];let wrong=true,foreign=false,recoveryEnabled=false,recoveryVerified=false;
  p.on('pageerror',e=>errors.push(e.message));await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await p.addInitScript(({user,token})=>{localStorage.setItem('formula_quest_sb_session_v1',JSON.stringify({access_token:token,refresh_token:'test-refresh',user}));localStorage.setItem('ff-anonymous-analytics-v2','off')},{user,token});
  await p.route('**/*',r=>{const u=new URL(r.request().url());
    if(u.hostname==='rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){const f=path.resolve(u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});}
    if(u.pathname==='/auth/v1/token'&&u.searchParams.get('grant_type')==='password'){calls.push({type:'reauth',body:r.request().postDataJSON()});return r.fulfill(wrong?{status:400,json:{code:'invalid_credentials'}}:{json:{access_token:'test-fresh-token',refresh_token:'test-temp-refresh',user:{...user,id:foreign?'other-user':user.id}}});}
    if(u.pathname==='/auth/v1/token'&&u.searchParams.get('grant_type')==='refresh_token')return r.fulfill({json:{access_token:token,refresh_token:'test-refresh',user:{...user,email:recoveryVerified?'replacement@example.invalid':user.email}}});
    if(u.pathname.includes('/ff_my_email_recovery_v1'))return r.fulfill({json:recoveryEnabled?{ok:true,pending:true,request_id:'00000000-0000-0000-0000-000000000007',proposed_email:'replacement@example.invalid',code_sent:true,expires_at:'2026-12-30',history:['DO NOT RENDER']}:{ok:true,pending:false}});
    if(u.pathname.endsWith('/functions/v1/assisted-email-recovery')){const body=r.request().postDataJSON();calls.push({type:'recovery',body});assert.equal(body.requestId,'00000000-0000-0000-0000-000000000007');assert(!('newEmail' in body));if(body.operation==='resend')return r.fulfill({json:{ok:true,status:'code_sent'}});if(body.code!=='12345678')return r.fulfill({json:{ok:false,status:'invalid_code'}});recoveryVerified=true;return r.fulfill({json:{ok:true,status:'completed'}});}
    if(u.pathname==='/auth/v1/user'&&r.request().method()==='PUT'){calls.push({type:'change',body:r.request().postDataJSON(),redirect:u.searchParams.get('redirect_to'),auth:r.request().headers().authorization});return r.fulfill({json:{...user,new_email:'new@example.invalid'}});}
    if(u.pathname==='/auth/v1/user')return r.fulfill({json:user});
    if(u.pathname.includes('/ff_my_email_assistance_v1'))return r.fulfill({json:{ok:true,pending:true,requested_at:'2026-12-29',expires_at:'2026-12-30',history:['DO NOT RENDER']}});
    if(u.pathname.endsWith('/rpc/get_my_account_status'))return r.fulfill({json:{status:'active',ok:true}});
    if(u.hostname.endsWith('supabase.co'))return r.fulfill({json:[]});return r.abort();
  });
  await p.goto(base); await p.waitForFunction(()=>window.FFSettings&&window.FormulaQuestCloudLB);
  // The real UI can be run independently from the network account status gate.
  await p.evaluate(()=>window.FFSettings.open('account'));
  await p.locator('#ffs-account').waitFor({state:'visible'});
  if(!await p.getByRole('button',{name:'Change email',exact:true}).isVisible())throw Error('Signed-in account control did not render');
  await p.getByRole('button',{name:'Change email',exact:true}).click();
  await p.locator('#ffs-new-email').fill('new@example.invalid');await p.locator('#ffs-email-password').fill('mock-wrong-password');
  await p.getByRole('button',{name:'Send confirmation emails',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('#ffs-email-change-status').textContent.includes('Could not verify'));
  assert.equal(calls.filter(x=>x.type==='change').length,0);assert.equal(await p.locator('#ffs-email-password').inputValue(),'');
  wrong=false;foreign=true;
  await p.locator('#ffs-email-password').fill('mock-password');await p.getByRole('button',{name:'Send confirmation emails',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#ffs-email-change-status').textContent.includes('Could not verify'));assert.equal(calls.filter(x=>x.type==='change').length,0);
  foreign=false;
  await p.locator('#ffs-email-password').fill('mock-password');await p.getByRole('button',{name:'Send confirmation emails',exact:true}).click();
  await p.waitForFunction(()=>document.querySelector('#ffs-email-change-status').textContent.includes('Check both'));
  assert.deepEqual(calls.find(x=>x.type==='change'),{type:'change',body:{email:'new@example.invalid'},redirect:base,auth:'Bearer test-fresh-token'});
  assert.equal(await p.evaluate(()=>FormulaQuestCloudLB.getCurrentUser().email),'current@example.invalid');
  const snapshot=await p.evaluate(()=>JSON.stringify(localStorage));assert(!snapshot.includes('mock-password')&&!snapshot.includes('test-fresh-token')&&!snapshot.includes('new@example.invalid'));
  assert(!await p.locator('#ffs-account').innerText().then(x=>x.includes('DO NOT RENDER')));
  assert.equal(await p.locator('#ffs-email-password').inputValue(),'');
  assert(await p.locator('#profile-overlay .ffs-card').evaluate(e=>e.scrollWidth<=e.clientWidth+2));
  await p.click('#profile-close-btn');await p.evaluate(()=>FFSettings.open('account'));assert(!await p.locator('#ffs-email-change-form').isVisible());
  await p.click('#profile-close-btn');recoveryEnabled=true;await p.evaluate(()=>FFSettings.open('account'));await p.locator('#ffs-assisted-email-recovery').waitFor({state:'visible'});
  assert.match(await p.locator('#ffs-assisted-email-recovery').innerText(),/replacement@example.invalid/);
  await p.locator('#ffs-recovery-password').fill('mock-password');await p.locator('#ffs-recovery-code').fill('11111111');await p.getByRole('button',{name:'Verify and update email',exact:true}).click();await p.getByText('The code was incorrect.',{exact:false}).waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>FormulaQuestCloudLB.getCurrentUser().email),'current@example.invalid');
  await p.locator('#ffs-recovery-password').fill('mock-password');await p.locator('#ffs-recovery-code').fill('12345678');await p.getByRole('button',{name:'Verify and update email',exact:true}).click();await p.getByText('Email verified and updated.',{exact:false}).waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>FormulaQuestCloudLB.getCurrentUser().email),'replacement@example.invalid');
  assert(!await p.evaluate(()=>JSON.stringify(localStorage)).then(x=>x.includes('mock-password')||x.includes('12345678')));
  assert(!await p.locator('#ffs-account').innerText().then(x=>x.includes('DO NOT RENDER')));
  assert.deepEqual(errors,[]);await p.close();console.log('PLAYER EMAIL CHANGE PASS',width,theme,'wrong password/foreign account blocked, current email unchanged, canonical confirmation, no persisted secret or history');
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1})
