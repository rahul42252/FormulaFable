// Trusted server only. The normal Supabase secure-email-change setting stays on.
// Deploy with --no-verify-jwt (publishable keys); getUser explicitly verifies JWT.
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.10";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json"}});
const env=(name:string)=>String(Deno.env.get(name)||"").trim();
const uuid=(v:unknown)=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const secureCode=()=>String(crypto.getRandomValues(new Uint32Array(1))[0]%100000000).padStart(8,"0");
async function digest(secret:string,id:string,code:string){
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const data=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode("ff-email-recovery-v1:"+id+":"+code));
 return Array.from(new Uint8Array(data),n=>n.toString(16).padStart(2,"0")).join("");
}
async function mail(email:string,code:string,id:string,sendNumber:number){
 const gmail=env("GMAIL_USER"),smtpUser=env("SMTP_USER")||gmail,smtpPass=env("SMTP_PASS")||env("GMAIL_APP_PASSWORD");
 const host=env("SMTP_HOST")||(gmail?"smtp.gmail.com":""),port=Number(env("SMTP_PORT")||465);
 const from=env("EMAIL_FROM")||(smtpUser?`Formula Fable <${smtpUser}>`:"Formula Fable <onboarding@resend.dev>");
 const subject="Formula Fable: verify your replacement email";
 const text=`Your Formula Fable support request is ready. Your currently registered email has not changed.\n\nOpen Formula Fable, sign in with your existing email and password, and go to Settings > Account > Assisted email recovery. Enter the code below and your existing password.\n\n${code}\n\nThis code expires in 15 minutes. Never give this code or your password to support. If you did not request this, ignore this message and contact Formula Fable support.\n\nhttps://rahul42252.github.io/FormulaFable/`;
 const html=`<div style="max-width:560px;margin:auto;padding:24px;font-family:Arial,sans-serif;color:#14382c"><h2>Verify your replacement email</h2><p>Your current login remains unchanged.</p><p>Sign in with your existing email and password. Go to <b>Settings > Account > Assisted email recovery</b>, then enter this code and your existing password.</p><p style="font-size:30px;font-weight:700;letter-spacing:4px;background:#e4f5eb;padding:16px;text-align:center">${code}</p><p>The code expires in 15 minutes. Never share it or your password with support. If you did not request this, ignore this email.</p><p><a href="https://rahul42252.github.io/FormulaFable/">Open Formula Fable</a></p></div>`;
 if(host&&smtpUser&&smtpPass){
   const transport=nodemailer.createTransport({host,port,secure:port===465,requireTLS:port!==465,auth:{user:smtpUser,pass:smtpPass},connectionTimeout:10000,greetingTimeout:10000,socketTimeout:15000});
   await transport.sendMail({from,to:email,subject,text,html});transport.close();return;
 }
 const key=env("RESEND_API_KEY");
 if(!key)throw Error("Email provider unavailable");
 const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":`formula-fable-recovery/${id}/${sendNumber}`},body:JSON.stringify({from,to:[email],subject,text,html}),signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error("Email provider rejected request");
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({ok:false,status:"unavailable"},405);
 const url=env("SUPABASE_URL"),service=env("SUPABASE_SERVICE_ROLE_KEY"),anon=env("SUPABASE_ANON_KEY");
 const jwt=(req.headers.get("Authorization")||"").match(/^Bearer (.+)$/)?.[1];
 if(!url||!service||!anon||!jwt)return json({ok:false,status:"unauthorized"},401);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const userClient=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:"Bearer "+jwt}}});
 try{
   const {data:ud,error:ue}=await admin.auth.getUser(jwt);const user=ud?.user;
   if(ue||!user?.id||!user.email)return json({ok:false,status:"unauthorized"},401);
   const b=await req.json().catch(()=>null);if(!b||typeof b!=="object")return json({ok:false,status:"invalid_request"},400);
   const rpc=async(name:string,params:Record<string,unknown>)=>{const {data,error}=await admin.rpc(name,params);return error?{ok:false,status:"unavailable"}:data;};
   const issue=async(id:string,isAdmin:boolean)=>{
     const code=secureCode(),hash=await digest(service,id,code);
     const r=await rpc("ff_email_recovery_issue_v1",{p_id:id,p_actor:user.id,p_admin:isAdmin,p_digest:hash});
     if(!r?.ok)return {ok:false,status:r?.status||"unavailable"};
     try{await mail(r.email,code,id,r.send_number);return {ok:true,status:"code_sent"};}
     catch{return {ok:false,status:"delivery_unknown"};}
   };
   if(b.operation==="propose"){
     if(b.confirm!==true||!uuid(b.accountId)||typeof b.newEmail!=="string"||b.newEmail.length>254)return json({ok:false,status:"invalid_request"},400);
     // The caller-scoped RPC verifies administrator membership, exact lookup, note,
     // account eligibility, collision, and existing throttles. Never trust role claims.
     const {data:r,error}=await userClient.rpc("ff_admin_propose_email_recovery_v1",{p_mode:b.mode,p_query:b.query,p_user_id:b.accountId,p_email:b.email,p_new_email:b.newEmail,p_reason:b.reason,p_confirm:true});
     if(error)return json({ok:false,status:"not_authorized"},403);
     if(!r?.ok||r.status!=="pending"||!uuid(r.request_id))return json(r||{ok:false,status:"unavailable"});
     const delivery=await issue(r.request_id,true);
     return json({ok:true,status:"pending",delivery:delivery.status});
   }
   if(!["resend","verify"].includes(b.operation)||!uuid(b.requestId)||typeof b.password!=="string"||!b.password||b.password.length>256)return json({ok:false,status:"invalid_request"},400);
   // Password is verified directly with Auth; never persist, return, or log it.
   // This is an independent credential proof, not just possession of an older session.
   const auth=await fetch(url+"/auth/v1/token?grant_type=password",{method:"POST",headers:{apikey:anon,"Content-Type":"application/json"},body:JSON.stringify({email:user.email,password:b.password}),signal:AbortSignal.timeout(12000)});
   const fresh=await auth.json().catch(()=>null);
   if(!auth.ok||fresh?.user?.id!==user.id)return json({ok:false,status:auth.status===429?"rate_limited":"password_invalid"});
   if(b.operation==="resend")return json(await issue(b.requestId,false));
   if(typeof b.code!=="string"||!/^\d{8}$/.test(b.code))return json({ok:false,status:"invalid_code"});
   const hash=await digest(service,b.requestId,b.code);
   const claim=await rpc("ff_email_recovery_claim_v1",{p_id:b.requestId,p_owner:user.id,p_digest:hash});
   if(!claim?.ok)return json(claim||{ok:false,status:"unavailable"});
   // The one-time code is now consumed. Recheck current identity immediately
   // before the server-only change. A new address can never be supplied here.
   const current=await admin.auth.admin.getUserById(user.id);
   if(current.error||current.data.user?.email?.toLowerCase()!==claim.old_email||current.data.user?.new_email)return json({ok:false,status:"account_changed"});
   const updated=await admin.auth.admin.updateUserById(user.id,{email:claim.new_email,email_confirm:true});
   if(updated.error)return json({ok:false,status:"update_uncertain"});
   const finish=await rpc("ff_email_recovery_finish_v1",{p_id:b.requestId,p_owner:user.id});
   if(!finish?.ok)return json({ok:false,status:"update_uncertain"});
   // No auth token, address history or support note returned. Same user ID.
   return json({ok:true,status:"completed"});
 }catch{return json({ok:false,status:"unavailable"},503);}
});
