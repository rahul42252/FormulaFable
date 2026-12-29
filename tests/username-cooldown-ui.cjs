/* Real player Settings entry point, mocked Supabase + realtime. No live writes. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/',uid='00000000-0000-4000-8000-000000000001';
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});try{
 for(const width of [320,390,1366]){
  const p=await b.newPage({viewport:{width,height:920},colorScheme:width===390?'dark':'light',reducedMotion:'reduce'});
  const errors=[],renames=[],snapshotNames=[],preferences=[];let name='OriginalName',locked=false,unavailable=false;
  const user={id:uid,email:'qa@example.invalid',user_metadata:{full_name:'StaleMetadata'}};
  const session={user,access_token:'mock-token-not-live',refresh_token:'test-refresh'};
  const next='2027-03-30T09:30:00Z',changed='2026-12-30T09:30:00Z';
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(s=>localStorage.setItem('formula_quest_sb_session_v1',JSON.stringify(s)),session);
  await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),method=r.request().method();
   if(u.origin==='https://rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
    const f=path.resolve(u.pathname.slice('/FormulaFable/'.length)||'index.html');
    if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
   }
   if(!u.hostname.endsWith('supabase.co'))return r.abort();
   const rpc=u.pathname.split('/').pop();
   if(rpc==='get_my_account_state')return r.fulfill({json:{ok:true,signed_in:true,id:uid,username:name,account_status:'active',role:'user'}});
   if(rpc==='ff_my_username_status_v1')return unavailable?r.fulfill({status:503,json:{message:'mock unavailable'}}):r.fulfill({json:{ok:true,username:name,can_change:!locked,last_changed_at:locked?changed:null,next_eligible_at:locked?next:null}});
   if(rpc==='ff_player_profile_v2'||rpc==='get_player_public_profile')return r.fulfill({json:{found:true,user_id:uid,username:name,can_view_stats:true,profile_customization:{avatar:'gem',country:'',frame:'classic',title:'auto',featured_badges:[]},progress_summary:{completed_level_keys:[],unlocked_badges:[],total_score:0}}});
   if(rpc==='ff_save_profile_customization_v1'){preferences.push('cosmetic');return r.fulfill({json:{ok:true}});}
   if(u.pathname==='/rest/v1/profiles'){
    if(method==='POST'){
      const body=r.request().postDataJSON();renames.push(body.username);
      if(locked&&body.username!==name)return r.fulfill({status:400,json:{code:'P0001',message:'You can change your username once every 90 days. Next change: 2027-03-30 09:30 UTC.'}});
      if(body.username!==name){name=body.username;locked=true;}
      return r.fulfill({json:[{id:uid,username:name}]});
    }
    if(method==='PATCH'){preferences.push('profile');return r.fulfill({status:200,json:[]});}
    return r.fulfill({json:[{id:uid,username:name}]});
   }
   if(u.pathname==='/rest/v1/player_progress'){
    if(method==='GET')return r.fulfill({json:[{user_id:uid,player_name:'StaleProgress',progress:{},updated_at:'2026-12-01T00:00:00Z'}]});
    const data=r.request().postDataJSON();if(data?.player_name)snapshotNames.push(data.player_name);return r.fulfill({json:[]});
   }
   if(u.pathname==='/rest/v1/leaderboard'&&method!=='GET'){const data=r.request().postDataJSON();if(data?.name)snapshotNames.push(data.name);return r.fulfill({json:[]});}
   if(u.pathname==='/auth/v1/user'){
    if(method==='PUT'){const data=r.request().postDataJSON();user.user_metadata={...user.user_metadata,...data.data};}
    return r.fulfill({json:user});
   }
   if(u.pathname==='/rest/v1/app_config')return r.fulfill({json:[{config:{features:{},weekendEvent:{scheduleMode:'disabled'}}}]});
   return r.fulfill({json:[]});
  });
  await p.goto(base);
  await p.waitForFunction(()=>window.__getAccountState?.()?.username==='OriginalName');
  await p.evaluate(()=>window.FFSettings.open('profile'));
  const input=p.locator('#profile-name-input'),note=p.locator('#profile-username-eligibility');
  await p.getByText('You can change your username now.',{exact:false}).waitFor({state:'visible'});
  assert.equal(await input.inputValue(),'OriginalName');assert.equal(await input.getAttribute('readonly'),null);
  // Simulate another device consuming eligibility after this form opened.
  name='OtherDeviceName';locked=true;await input.fill('RejectedAttempt');await p.click('#profile-save-name-btn');
  await p.getByText('You can change your username once every 90 days.',{exact:false}).waitFor({state:'visible'});
  await p.waitForFunction(()=>!document.querySelector('#profile-save-name-btn').disabled);
  assert.equal(await input.inputValue(),'OtherDeviceName');assert(await input.evaluate(e=>e.readOnly));
  assert.match(await note.innerText(),/Next available:.*2027.*UTC/i);
  assert.equal(renames.at(-1),'RejectedAttempt');
  assert.match(await p.locator('.js-auth-user-name:visible').first().innerText(),/OtherDeviceName/);
  assert(!snapshotNames.includes('RejectedAttempt'),'Rejected name never becomes a progress or leaderboard name');
  // A forged local input cannot send a second rename; other preferences save.
  const prevRenames=renames.length,prevPrefs=preferences.length;
  await input.evaluate(e=>{e.readOnly=false;e.value='DOMBypass';});await p.click('#profile-save-name-btn');
  await p.waitForFunction(()=>!document.querySelector('#profile-save-name-btn').disabled);
  assert.equal(renames.length,prevRenames);assert(preferences.length>prevPrefs);assert.equal(await input.inputValue(),'OtherDeviceName');
  assert(!snapshotNames.includes('DOMBypass'));
  // Reopen Settings after eligibility returns.
  await p.evaluate(()=>window.FFSettings.close());locked=false;
  await p.evaluate(()=>window.FFSettings.open('profile'));
  await p.getByText('You can change your username now.',{exact:false}).waitFor({state:'visible'});
  await input.fill('ApprovedName');await p.click('#profile-save-name-btn');await p.waitForFunction(()=>!document.querySelector('#profile-save-name-btn').disabled);
  assert.equal(name,'ApprovedName');assert.equal(await input.inputValue(),'ApprovedName');assert(await input.evaluate(e=>e.readOnly));
  assert.match(await note.innerText(),/Next available:/);
  // The leaderboard name field cannot act as a second editor.
  await p.evaluate(()=>window.FFSettings.close());
  assert(await p.locator('#player-name-input').evaluate(e=>e.readOnly));
  await p.locator('#player-name-input').evaluate(e=>{e.value='LeaderboardBypass';e.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await p.locator('#player-name-input').inputValue(),'ApprovedName');
  // Network error fails closed for username without disabling preferences.
  unavailable=true;await p.evaluate(()=>window.FFSettings.open('profile'));
  await p.getByText('Username availability could not be checked.',{exact:false}).waitFor({state:'visible'});
  assert(await input.evaluate(e=>e.readOnly));assert(await p.locator('#profile-save-name-btn').isEnabled());
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
  assert.deepEqual(errors,[]);console.log('USERNAME COOLDOWN UI PASS',width,'canonical profile name, stale snapshot protection, server rejection, no local/leaderboard bypass, locked date, successful change, preferences preserved, availability failure readonly');
  await p.close();
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
