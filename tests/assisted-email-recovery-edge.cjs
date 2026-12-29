/* Execute the actual Edge handler with in-memory provider / database doubles.
 * All auth, database, SMTP and network operations are mocked. */
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
const id='00000000-0000-0000-0000-000000000007',owner='00000000-0000-0000-0000-000000000001',admin='00000000-0000-0000-0000-000000000002',foreign='00000000-0000-0000-0000-000000000003';
let handler,mailer=[],hash,claimed=false,updated=[],authGood=true,email='old@example.invalid',activeUser=admin,proposed=false;
global.Deno={env:{get:n=>({SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'anon-key',SUPABASE_SERVICE_ROLE_KEY:'test-service-secret',GMAIL_USER:'support@example.invalid',GMAIL_APP_PASSWORD:'fixture'}[n]||'')},serve:fn=>handler=fn};
global.__mail={createTransport:()=>({sendMail:async m=>{mailer.push(m)},close(){}})};
global.__create=(u,key)=>({
 auth:{getUser:async token=>token==='valid'?{data:{user:{id:activeUser,email:activeUser===owner?email:'support@example.invalid'}}}:{error:'bad'},admin:{getUserById:async uid=>({data:{user:{id:uid,email}}}),updateUserById:async(uid,payload)=>{assert.equal(uid,owner);assert(claimed);assert.deepEqual(payload,{email:'new@example.invalid',email_confirm:true});updated.push(payload);email=payload.email;return {data:{user:{id:uid,email}}}}}},
 rpc:async(name,p)=>{
 if(name==='ff_admin_propose_email_recovery_v1'){assert.equal(key,'anon-key');if(activeUser!==admin)return{error:'not admin'};assert.equal(p.p_new_email,'new@example.invalid');assert.equal(p.p_confirm,true);proposed=true;return{data:{ok:true,status:'pending',request_id:id}};}
 assert.equal(key,'test-service-secret');
 if(name==='ff_email_recovery_issue_v1'){assert(proposed);if(p.p_actor!==admin&&p.p_actor!==owner)return{data:{ok:false,status:'unavailable'}};hash=p.p_digest;assert.equal(hash.length,64);return{data:{ok:true,email:'new@example.invalid',send_number:1}};}
 if(name==='ff_email_recovery_claim_v1'){if(p.p_owner!==owner||claimed)return {data:{ok:false,status:'unavailable'}};if(p.p_digest!==hash)return{data:{ok:false,status:'invalid_code'}};claimed=true;return{data:{ok:true,status:'claimed',old_email:'old@example.invalid',new_email:'new@example.invalid'}};}
 if(name==='ff_email_recovery_finish_v1')return{data:{ok:email==='new@example.invalid',status:'completed'}};
 throw Error('unexpected remote request');
 }
});
global.fetch=async(input,opts)=>{const url=new URL(input);assert.equal(url.hostname,'fixture.invalid');assert.equal(url.pathname,'/auth/v1/token');const b=JSON.parse(opts.body);assert.equal(b.password,'correct');
return new Response(JSON.stringify(authGood?{user:{id:activeUser}}:{error:'invalid'}),{status:authGood?200:400});};
const code=fs.readFileSync('supabase/functions/assisted-email-recovery/index.ts','utf8').replace(/^import .*;\n/gm,'').replace('const cors=', 'const createClient=globalThis.__create;const nodemailer=globalThis.__mail;\nconst cors=');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ff-edge-test-')),file=path.join(dir,'handler.mts');fs.writeFileSync(file,code);
try{await import(pathToFileURL(file).href);
const call=async(body,auth='valid')=>{const r=await handler(new Request('https://fixture.invalid/function',{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(body)}));return r.json()};
const proposal={operation:'propose',confirm:true,accountId:owner,mode:'username',query:'Player',email:'old@example.invalid',newEmail:'new@example.invalid',reason:'Player cannot receive email'};
assert.equal((await call(proposal,'bad')).status,'unauthorized');activeUser=foreign;assert.equal((await call(proposal)).status,'not_authorized');assert.equal(mailer.length,0);activeUser=admin;assert.equal((await call(proposal)).delivery,'code_sent');assert.equal(mailer.length,1);assert.equal(mailer[0].to,'new@example.invalid');assert.equal(updated.length,0);
const otp=mailer[0].text.match(/\n\n(\d{8})\n\n/)[1];assert.notEqual(otp,hash);
const verify={operation:'verify',requestId:id,password:'correct',code:otp};
activeUser=owner;authGood=false;assert.equal((await call(verify)).status,'password_invalid');assert.equal(updated.length,0);authGood=true;
activeUser=foreign;assert.equal((await call(verify)).status,'unavailable');assert.equal(updated.length,0);
activeUser=owner;const wrong=otp==='12345678'?'12345679':'12345678';assert.equal((await call({...verify,code:wrong})).status,'invalid_code');assert.equal(updated.length,0);
assert.equal((await call(verify)).status,'completed');assert.equal(updated.length,1);assert.equal((await call(verify)).status,'unavailable');assert.equal(updated.length,1);
console.log('ASSISTED RECOVERY EDGE PASS: actual handler, forged session/non-admin denied, password and one-time new-inbox code mandatory, no account update before verification, one verified update, no token returned.');
}finally{fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
