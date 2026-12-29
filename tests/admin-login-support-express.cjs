/* Exercise actual Express middleware/handlers with in-process mocked fetch.
 * No HTTP requests, production account reads, or real email sending. */
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const modulePath=path.resolve('backend-admin.ts');
 process.chdir('/private/tmp'); // do not load project .env for fixture
 process.env.SUPABASE_URL='https://fixture.invalid';
 process.env.SUPABASE_ANON_KEY='mock-public-key';
 process.env.SUPABASE_SERVICE_ROLE_KEY='mock-service-secret';
 process.env.ADMIN_SECRET='mock-signing-secret';
 process.env.ADMIN_EMAIL='env-qa@example.invalid';process.env.ADMIN_PASSWORD='fixture-password';
 const events=[],auditId='00000000-0000-0000-0000-000000000903';let deny=false,mailReject=false;
 global.fetch=async(input,opts={})=>{
  const u=new URL(String(input)),headers=opts.headers||{},body=opts.body?JSON.parse(opts.body):null;
  assert.equal(u.hostname,'fixture.invalid','All endpoints mocked');
  const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
  if(u.pathname.endsWith('/auth/v1/token'))return json({access_token:'mock-auth-jwt',user:{id:'mock-admin-id',email:'qa@example.invalid'}});
  if(u.pathname.endsWith('/rest/v1/admin_users'))return json([{user_id:'mock-admin-id',role:'superadmin'}]);
  if(u.pathname.endsWith('/rpc/ff_admin_login_assistance_v2')){
    assert.equal(headers.Authorization,'Bearer mock-auth-jwt');return json({ok:true,status:'found',email_history:[],support_actions:[]});
  }
  if(u.pathname.endsWith('/rpc/ff_admin_begin_login_support_v2')){
    assert.equal(headers.Authorization,'Bearer mock-auth-jwt');assert.equal(headers.apikey,'mock-public-key');
    assert.equal(body.p_email,'player@example.invalid');assert.equal(body.p_mode,'username');assert.equal(body.p_query,'PlayerTest');assert.equal(body.p_user_id,'00000000-0000-0000-0000-000000000902');assert.equal(body.p_reason,'Player asked for help');assert.equal(body.p_confirm,true);
    events.push(['begin',body.p_action]);
    if(deny)return json({ok:false,status:'rate_limited'});
    if(body.p_action==='email_change')return json({ok:true,status:'pending'});
    return json({ok:true,status:'prepared',request_id:auditId});
  }
  if(u.pathname.endsWith('/auth/v1/recover')||u.pathname.endsWith('/auth/v1/resend')){
    const verify=u.pathname.endsWith('/resend');
    assert.equal(headers.Authorization,undefined);assert.equal(headers.apikey,'mock-public-key');
    assert.deepEqual(body,verify?{type:'signup',email:'player@example.invalid'}:{email:'player@example.invalid'});
    assert.equal(u.searchParams.get('redirect_to'),verify?'https://rahul42252.github.io/FormulaFable/':'https://rahul42252.github.io/FormulaFable/reset-password.html');
    events.push([verify?'resend':'recover']);return json({private_provider_response:'not-for-display'},mailReject?429:200);
  }
  if(u.pathname.endsWith('/rpc/ff_admin_finish_login_mail_v1')){
    assert.equal(headers.Authorization,'Bearer mock-auth-jwt');assert.equal(headers.apikey,'mock-public-key');
    assert.deepEqual(body,{p_request:auditId,p_result:mailReject?'rejected':'accepted'});
    events.push(['finish',body.p_result]);return json({ok:true,status:body.p_result});
  }
  throw Error('Unexpected mock endpoint '+u.pathname);
 };
 const {registerAdminBackend}=await import(pathToFileURL(modulePath).href);
 const routeMap=new Map(),app={};
 for(const method of ['get','post','put','patch','delete'])app[method]=(url,...handlers)=>{if(typeof url==='string')routeMap.set(method+' '+url,handlers)};
 registerAdminBackend(app);
 async function call(url,body,token){
   const req={body,headers:{authorization:token?'Bearer '+token:''}},result={status:200},res={status(n){result.status=n;return this;},json(data){result.data=data;return this;}};
   const handlers=routeMap.get('post '+url);assert(handlers);
   async function next(i){if(i>=handlers.length)return;let chained;await handlers[i](req,res,()=>chained=next(i+1));if(chained)await chained;}
   await next(0);return result;
 }
 const url='/api/admin/login-assistance/action';
 const base={mode:'username',query:'PlayerTest',accountId:'00000000-0000-0000-0000-000000000902',email:'player@example.invalid',action:'password_reset',reason:'Player asked for help',confirm:true};
 assert.equal((await call(url,base)).status,401);assert.deepEqual(events,[]);
 const env=await call('/api/admin/login',{email:'env-qa@example.invalid',password:'fixture-password'});
 assert.equal((await call(url,base,env.data.token)).status,401);assert.deepEqual(events,[]);
 const login=await call('/api/admin/login',{email:'qa@example.invalid',password:'mock-admin-password'}),token=login.data.token;
 assert(token);assert.equal((await call(url,{...base,confirm:false},token)).status,400);assert.deepEqual(events,[]);
 const lookup=await call('/api/admin/login-assistance',{mode:'email',query:'player@example.invalid'},token);assert.equal(lookup.data.status,'found');
 const reset=await call(url,base,token);assert.deepEqual(reset.data,{ok:true,status:'accepted',auditRecorded:true});
 assert.deepEqual(events.splice(0),[['begin','password_reset'],['recover'],['finish','accepted']]);
 const verify=await call(url,{...base,action:'email_verification'},token);assert.deepEqual(verify.data,{ok:true,status:'accepted',auditRecorded:true});
 assert.deepEqual(events.splice(0),[['begin','email_verification'],['resend'],['finish','accepted']]);
 const change=await call(url,{...base,action:'email_change'},token);assert.deepEqual(change.data,{ok:true,status:'pending'});
 assert.deepEqual(events.splice(0),[['begin','email_change']]);
 mailReject=true;const rejected=await call(url,base,token);assert.equal(rejected.data.status,'rejected');assert.deepEqual(events.splice(0),[['begin','password_reset'],['recover'],['finish','rejected']]);
 deny=true;const throttled=await call(url,base,token);assert.equal(throttled.data.status,'rate_limited');assert.deepEqual(events.splice(0),[['begin','password_reset']]);
 console.log('LOGIN SUPPORT EXPRESS PASS: actual signed admin middleware, no env-only or anonymous bypass, explicit confirmation, private audit authorization, correct public Auth payload (no admin token/service key/note), verification/password reset, email-change request only, rejection/rate limit.');
})().catch(e=>{console.error(e);process.exitCode=1});
