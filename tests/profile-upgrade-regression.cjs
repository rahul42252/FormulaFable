/* Mock API and WebSocket: no outside connections or production writes. */
const {chromium}=require(process.env.PLAYWRIGHT_CORE_PATH||'playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base='https://rahul42252.github.io/FormulaFable/',root=path.resolve(process.env.FF_GAME_ROOT||process.cwd());
const me='00000000-0000-4000-8000-000000000001',friend='00000000-0000-4000-8000-000000000002';
const scores=Object.fromEntries(Array.from({length:24},(_,i)=>['W'+(Math.floor(i/6)+1)+'-L'+(i%6+1),100]));
const earned=['first-formula','world-1-fundamentals','if-master','lookup-legend','analytics-ace'];
const user={id:me,email:'qa@example.invalid',user_metadata:{full_name:'QA Formula Explorer',profile_visibility:'everyone'}};
const session={user,access_token:'mock-token-not-live',refresh_token:'test-refresh'};
const customization={avatar:'gem',country:'IN',frame:'emerald',title:'analyst',featured_badges:['lookup-legend','if-master','first-formula']};
const mock=(id,privacy=false)=>privacy?{found:true,user_id:id,username:'Private Player',can_view_stats:false,profile_visibility:'friends',badges_count:5,relationship_status:'none'}:{
 found:true,user_id:id,username:id===me?'QA Formula Explorer':'Spreadsheet Friend',can_view_stats:true,profile_visibility:'everyone',joined_date:'2026-12-01',
 profile_customization:customization,progress_summary:{total_score:2400,completed_level_keys:Object.keys(scores),completed_levels_count:24,unlocked_badges:earned,best_streak:12,best_daily_streak:7},
 leaderboard_summary:{best_campaign:2400,campaign_rank:2,best_timed_score:700,best_timed_sec:45,best_weekend:300},
 duel_summary:{played:8,wins:5,losses:3,ties:0,win_rate:63,h2h:{played:0}},
 bot_duel_summary:{played:4,wins:3,losses:1,ties:0},human_duel_summary:{played:4,wins:2,losses:2,ties:0},fastest_timed_sec:38.2};
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--disable-sync']});
try{for(const width of [320,390,768,1366])for(const colorScheme of ['light','dark']){
 const p=await b.newPage({viewport:{width,height:900},colorScheme,reducedMotion:'reduce',acceptDownloads:true});p.setDefaultTimeout(8000);
 const errors=[],writes=[];let hidden=false, missingV2=false;p.on('pageerror',e=>errors.push(e.message));
 await p.routeWebSocket('**/*',ws=>ws.onMessage(()=>{}));
 await p.addInitScript(({scores,earned,session})=>{
   localStorage.setItem('formula_quest_state_v2',JSON.stringify({levelScores:scores,unlockedBadges:earned,highestUnlockedWorldIndex:4,bestStreak:12,lastPlayed:{worldIndex:4,levelIndex:0}}));
   localStorage.setItem('formula_quest_sb_session_v1',JSON.stringify(session));
 },{scores,earned,session});
 await p.route('**/*',r=>{
  const u=new URL(r.request().url()),method=r.request().method();
  if(u.origin==='https://rahul42252.github.io'&&u.pathname.startsWith('/FormulaFable/')){
   const f=path.join(root,u.pathname.slice('/FormulaFable/'.length)||'index.html');if(fs.existsSync(f)&&fs.statSync(f).isFile())return r.fulfill({path:f});
  }
  if(u.hostname.endsWith('supabase.co')){
   const rpc=u.pathname.split('/').pop();
   if(rpc==='ff_player_profile_v2')return missingV2?r.fulfill({status:404,json:{code:'PGRST202'}}):r.fulfill({json:mock(r.request().postDataJSON().target_user_id,hidden)});
   if(rpc==='get_player_public_profile'){const m=mock(r.request().postDataJSON().target_user_id,hidden);delete m.profile_customization;return r.fulfill({json:m})}
   if(rpc==='ff_save_profile_customization_v1'){writes.push(r.request().postDataJSON());return r.fulfill({json:{ok:true}})}
   if(rpc==='get_my_account_state')return r.fulfill({json:{ok:true,signed_in:true,account_status:'active',role:'player'}});
   if(u.pathname==='/auth/v1/user')return r.fulfill({json:user});
   if(u.pathname==='/rest/v1/profiles')return r.fulfill({json:[{id:me,username:user.user_metadata.full_name}]});
   if(u.pathname==='/rest/v1/app_config')return r.fulfill({json:[{config:{features:{},weekendEvent:{scheduleMode:'disabled'}}}]});
   return r.fulfill({json:[]});
  }return r.abort();
 });
 await p.goto(base);await p.locator('.js-profile-open-btn:visible').first().click();
 await p.locator('#pp-actions button').filter({hasText:'Edit profile'}).click();
 await p.locator('#ffp-country-toggle').waitFor({state:'visible'});
 await p.waitForFunction(()=>!document.querySelector('#ffp-country').disabled);
 assert.equal(await p.locator('#ffp-country').inputValue(),'IN');
 assert.match(await p.locator('.ffp-hero:visible').innerText(),/Formula Analyst/);
 assert.match(await p.locator('.ffp-hero:visible').innerText(),/India/);
 await p.locator('.ffp-avatar-tile[data-avatar=bolt]').click();await p.click('#ffp-country-toggle');
 await p.fill('#ffp-country-search','united kingdom');assert.equal(await p.locator('.ffp-country-option').count(),1);
 await p.locator('.ffp-country-option').click();assert.equal(await p.locator('#ffp-country').inputValue(),'GB');
 await p.click('#ffp-country-toggle');await p.fill('#ffp-country-search','not-a-country');assert.equal(await p.locator('.ffp-country-status').innerText(),'No countries found');
 await p.fill('#ffp-country-search','hide country');await p.locator('.ffp-country-option').click();assert.equal(await p.locator('#ffp-country').inputValue(),'');
 await p.click('#ffp-country-toggle');await p.fill('#ffp-country-search','gb');await p.keyboard.press('Enter');assert.equal(await p.locator('#ffp-country').inputValue(),'GB');
 assert.match(await p.locator('.ffp-hero:visible').innerText(),/United Kingdom/);
 assert.equal(await p.locator('.ffp-avatar:visible img').getAttribute('src'),'./public/avatars/bolt.svg');assert(await p.locator('.ffp-avatar:visible img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}));
 assert(await p.locator('#ffp-frame option[value=platinum]').isDisabled());
 const measure=await p.locator('#profile-overlay .celebration-card').evaluate(e=>({scroll:e.scrollWidth,client:e.clientWidth,box:e.getBoundingClientRect().toJSON()}));assert(measure.scroll<=measure.client+2,JSON.stringify(measure));assert(measure.box.left>=0&&measure.box.right<=width+1,JSON.stringify(measure));
 await p.click('#profile-save-name-btn');await p.waitForFunction(()=>!document.querySelector('#profile-save-name-btn').disabled);
 assert.equal(writes.length,1);assert.equal(writes[0].p_avatar,'bolt');assert.equal(writes[0].p_country,'GB');
 if(width===390||width===1366)await p.screenshot({path:'/tmp/ff-profile-'+width+'-'+colorScheme+'.png'});
 const share=await p.locator('.ffp-share').count();assert.equal(share,1);
 await p.click('#profile-close-btn');
 await p.evaluate(id=>window.__openPlayerProfile(id),friend);await p.locator('.ffp-public-hero:visible').waitFor();
 assert.match(await p.locator('.ffp-public-hero').innerText(),/Spreadsheet Friend/);
 assert.equal(await p.locator('#pp-stats-wrap .ffp-skill').count(),10);
 assert.match(await p.locator('#pp-stats-wrap .ffp-records').innerText(),/Live duels/);
 assert.match(await p.locator('#pp-stats-wrap .ffp-records').innerText(),/Bot duels/);
 if(width===390||width===1366)await p.screenshot({path:'/tmp/ff-player-public-'+width+'-'+colorScheme+'.png'});
 hidden=true;await p.evaluate(id=>window.__openPlayerProfile(id),friend);await p.locator('#pp-private-notice').waitFor();
 assert.equal(await p.locator('.ffp-public-hero').count(),0);assert.equal(await p.locator('#pp-stats-wrap').isVisible(),false);
 await p.click('#pp-close-btn');hidden=false;missingV2=true;
 await p.evaluate(id=>window.__openPlayerProfile(id),friend);await p.locator('.ffp-public-hero:visible').waitFor();
 assert.equal(await p.locator('.ffp-public-hero').innerText().then(x=>x.includes('India')),false);
 assert.deepEqual(errors,[]);
 console.log('PROFILE PASS',width,colorScheme,'optional location saved, rank/frame gating, responsive layout, public/hidden/fallback');await p.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
