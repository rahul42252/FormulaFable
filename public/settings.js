/* Settings uses the original controls and game callbacks; no duplicate persistence. */
(() => {
  "use strict";
  const by=id=>document.getElementById(id);
  const root=by("profile-overlay"), card=root?.querySelector(".celebration-card");
  if(!card)return;
  const getUser=()=>window.CloudLB?.getCurrentUser?.() || (typeof CloudLB!=="undefined"?CloudLB?.getCurrentUser?.():null);
  const cloud=()=>typeof CloudLB!=="undefined"?CloudLB:null;
  const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
  const btn=(text,fn,cls="btn btn--ghost")=>{const e=node("button",cls,text);e.type="button";e.addEventListener("click",fn);return e};
  const read=(k,f=null)=>{try{return localStorage.getItem(k)??f}catch{return f}};
  const write=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
  const heading=by("profile-modal-title");heading.textContent="Settings";
  const originalClose=by("profile-close-btn");originalClose.textContent="Close ×";
  const head=node("header","ffs-header");head.append(node("div","ffs-heading"),originalClose);
  head.firstChild.append(node("span","ffs-eyebrow","FORMULA FABLE"),heading,node("p","","Make the game yours"));
  card.prepend(head);
  const layout=node("div","ffs-layout"), nav=node("nav","ffs-nav"), body=node("div","ffs-body");
  nav.setAttribute("aria-label","Settings sections");layout.append(nav,body);card.append(layout);card.classList.add("ffs-card");
  const tabs={},panels={};let active="appearance",prevFocus=null,accountId=null, editorLoadedFor=null;
  const groups=[["appearance","◐","Appearance"],["audio","♫","Audio"],["gameplay","▦","Gameplay"],["profile","✎","Edit profile"],["social","♧","Social & privacy"],["account","◎","Account"],["about","ⓘ","About & support"]];
  for(const [id,icon,title] of groups){
    const t=btn("",()=>select(id),"ffs-tab");t.dataset.settingsTab=id;t.setAttribute("aria-controls","ffs-"+id);t.append(node("span","ffs-tab-icon",icon),node("span","",title));nav.append(t);tabs[id]=t;
    const panel=node("section","ffs-panel");panel.id="ffs-"+id;panel.hidden=true;panel.append(node("h3","",title));body.append(panel);panels[id]=panel;
  }
  const desc=(parent,text)=>parent.append(node("p","ffs-description",text));
  const row=(parent,title,hint,control)=>{
    const r=node("div","ffs-row"),label=node("div","ffs-row-copy");label.append(node("strong","",title));if(hint)label.append(node("small","",hint));
    r.append(label,control);parent.append(r);if(control.matches("input,select"))control.setAttribute("aria-label",title);return r;
  };
  const check=(id,change)=>{const e=node("input","ffs-toggle");e.type="checkbox";e.id=id;e.addEventListener("change",()=>change(e.checked));return e};
  const reduce=check("ffs-reduced-motion",v=>{write("ff-ui:reduce-motion",String(v));document.documentElement.dataset.reduceMotion=String(v)});
  reduce.checked=read("ff-ui:reduce-motion")==="true";document.documentElement.dataset.reduceMotion=String(reduce.checked);
  desc(panels.appearance,"Personalize how Formula Fable looks on this device.");
  row(panels.appearance,"Color theme","Follow your device or choose a theme.",by("ux-theme"));
  row(panels.appearance,"Reduce motion","Minimize decorative motion. Your device's accessibility preference is always respected.",reduce);
  desc(panels.audio,"Control music and gameplay sounds separately. The in-game sound button still mutes everything.");
  const snd=window.FormulaQuestSound;
  const master=check("ffs-master-sound",v=>{snd?.setMuted(!v);window.__syncMuteButtons?.();refreshAudio()});
  const music=check("ffs-music",v=>snd?.setCategory("music",v));
  const effects=check("ffs-effects",v=>{snd?.setCategory("effects",v);refreshAudio()});
  row(panels.audio,"All sound","Master switch",master);
  const volumeBox=node("div","ffs-volume-box");
  const slider=node("input","ffs-volume-slider");slider.type="range";slider.id="ffs-volume";slider.min="0";slider.max="100";slider.step="1";slider.setAttribute("aria-label","Master volume");
  const value=node("output","ffs-volume-value");value.setAttribute("for",slider.id);
  volumeBox.append(slider,value);row(panels.audio,"Volume","Adjust all game audio on this device.",volumeBox);
  const syncVolume=()=>{const v=Math.round((snd?.getVolume?.()??1)*100);slider.value=String(v);value.textContent=v+"%";slider.setAttribute("aria-valuetext",v+" percent")};
  slider.addEventListener("input",()=>{snd?.setVolume?.(Number(slider.value)/100);syncVolume()});
  // Slider changes the current audio without triggering any extra sound.
  row(panels.audio,"Background music","Music while playing and browsing",music);
  row(panels.audio,"Sound effects","Tactile button clicks and cues for important gameplay events.",effects);
  const customSounds=node("details","ffs-custom-sounds");
  const customSummary=node("summary","ffs-custom-sound-heading");customSummary.append(node("strong","","Customize sound effects"),node("span","","3 choices per cue"));customSounds.append(customSummary);
  const customContent=node("div","ffs-custom-sound-content");
  desc(customContent,"Select an effect, then tap Preview to listen. Choices are saved on this device.");
  const cueRows=[];
  let sectionName="";
  for(const group of snd?.getSoundCueOptions?.()||[]){
    if(sectionName!==group.section){sectionName=group.section;customContent.append(node("h4","ffs-cue-heading",sectionName));}
    const control=node("div","ffs-cue-controls");
    const choice=node("select","practice-select ffs-cue-select");choice.id=group.id==="click"?"ffs-click-style":"ffs-cue-"+group.id;choice.setAttribute("aria-label",group.label+" sound");
    for(const {value,label} of group.options){const option=node("option","",label);option.value=value;choice.append(option)}
    const preview=btn("▶ Preview",()=>snd?.previewSoundCue?.(group.id),"btn btn--ghost btn--sm ffs-cue-preview");
    preview.setAttribute("aria-label","Preview "+group.label.toLowerCase()+" sound");
    choice.addEventListener("change",()=>{snd?.setCueStyle?.(group.id,choice.value);snd?.previewSoundCue?.(group.id)});
    control.append(choice,preview);row(customContent,group.label,"",control);
    cueRows.push({group,choice,preview});
  }
  const reset=btn("Reset sound choices",()=>{snd?.resetCueStyles?.();refreshAudio()},"btn btn--ghost btn--sm ffs-sound-reset");
  customContent.append(reset);customSounds.append(customContent);panels.audio.append(customSounds);
  function refreshAudio(){
    master.checked=!snd?.isMuted();music.checked=snd?.isMusicEnabled?.()!==false;effects.checked=snd?.isEffectsEnabled?.()!==false;
    music.disabled=effects.disabled=!master.checked;slider.disabled=!master.checked;
    const disabled=!master.checked||!effects.checked;
    cueRows.forEach(({group,choice,preview})=>{choice.value=snd?.getCueStyle?.(group.id)||group.options[0].value;choice.disabled=disabled;preview.disabled=disabled});
    syncVolume();reset.disabled=disabled;
  }
  desc(panels.gameplay,"These options change the learning experience, not scores, challenges or competitive rules.");
  const excelTab=check("ffs-excel-tab",v=>write("ff-ui:excel-tab",v?"on":"off"));
  excelTab.checked=read("ff-ui:excel-tab","on")!=="off";
  row(panels.gameplay,"Excel-style Tab navigation","On: Tab moves across cells. Off: Tab moves to the next control. Escape always leaves the spreadsheet.",excelTab);
  const tutorial=by("lesson-auto"),filo=by("ux-filo-toggle");
  if(tutorial){const wrapper=tutorial.parentElement;row(panels.gameplay,"Automatic tutorials","Show short explanations for new challenges.",tutorial);wrapper.remove()}
  if(filo){const wrapper=filo.parentElement;row(panels.gameplay,"Filo guide","Friendly tips and encouragement while you play.",filo);wrapper.remove()}
  row(panels.gameplay,"How to play","Review the full gameplay guide.",btn("Open guide",()=>{close();by("how-to-play-btn")?.click()}));
  // Existing profile form stays intact and uses the existing save handler.
  const profileGate=node("p","ffs-description","Sign in to personalize your player profile.");
  profileGate.append(document.createTextNode(" "),btn("Log in / Register",()=>{close();by("open-auth-btn")?.click()},"btn btn--primary btn--sm"));
  panels.profile.append(profileGate);
  const edit=node("div","ffs-auth-controls");
  edit.append(by("profile-email-label"));
  const stats=card.querySelector(".celebration-stats");stats.hidden=true;edit.append(stats);
  edit.append(by("profile-name-input").parentElement);
  const formula=by("profile-formula-input").parentElement,visibility=by("profile-visibility-select").parentElement;
  edit.append(formula,by("profile-bio-input").parentElement);
  const status=by("profile-status");edit.append(status);
  by("profile-save-name-btn").textContent="Save profile";
  const actions=node("div","ffs-actions");actions.append(by("profile-save-name-btn"),by("profile-preview-public-btn"),by("profile-certificate-btn"));edit.append(actions);panels.profile.append(edit);
  // Settings owns social/privacy preferences. Reuse the live notification fields.
  desc(panels.social,"Choose what others can see, and which alerts you receive.");
  const socialGate=node("p","ffs-description","Sign in to manage account privacy and notifications.");
  panels.social.append(socialGate);
  const socialAuth=node("div","ffs-auth-controls");
  visibility.querySelector("span").textContent="Profile stats visibility";
  const vis=by("profile-visibility-select");row(socialAuth,"Profile visibility","Limit who can see your full profile, progress and records.",vis);
  const email=by("profile-email-notify");row(socialAuth,"Friend-request emails","Receive an email when someone sends a friend request.",email);
  const privacyStatus=node("p","ffs-status");privacyStatus.setAttribute("role","status");
  const savePrivacy=btn("Save privacy preferences",async()=>{
    const uid=getUser()?.id;if(!uid)return;savePrivacy.disabled=true;privacyStatus.textContent="Saving…";
    try {const res=await cloud()?.updateProfilePreferences?.({visibility:vis.value,emailFriendRequests:email.checked});
      if(getUser()?.id===uid){privacyStatus.textContent=res?.ok?"Privacy preferences saved.":res?.message||"Could not save. Try again.";privacyStatus.dataset.error=String(!res?.ok)}
    } catch {privacyStatus.textContent="Could not save. Try again.";privacyStatus.dataset.error="true"}
    finally {savePrivacy.disabled=false}
  },"btn btn--primary");
  socialAuth.append(savePrivacy,privacyStatus,node("h4","","Notifications"));
  const notifBox=by("notif-settings-box");if(notifBox){notifBox.hidden=false;socialAuth.append(notifBox)}
  panels.social.append(socialAuth,node("h4","","Optional analytics"));
  const telemetry=node("div","ffs-analytics");const analyticsStatus=node("p","ffs-description");
  telemetry.append(analyticsStatus);
  const consentOn=btn("Share anonymous stats",()=>{window.FFAnalytics?.choosePreference?.(true);refreshAnalytics()},"btn btn--secondary"),
    consentOff=btn("Do not share",()=>{window.FFAnalytics?.choosePreference?.(false);refreshAnalytics()},"btn btn--ghost");
  const consentActions=node("div","ffs-actions");consentActions.append(consentOn,consentOff);telemetry.append(consentActions);
  desc(telemetry,window.Capacitor?.isNativePlatform?.()?"Optional gameplay, app version, broad device and OS categories, return visits, startup and active-time buckets, update and error categories. No account data, device identifiers, crash traces or typed formulas.":"Optional challenge, referral category and return-visit statistics contain no account ID, IP address, typed formulas or free text.");
  panels.social.append(telemetry);
  function refreshAnalytics(){const available=typeof window.FFAnalytics?.choosePreference==="function";consentActions.hidden=!available;
    const p=window.FFAnalytics?.getPreference?.();analyticsStatus.textContent=available?(p==="on"?"Sharing anonymous gameplay stats is on.":p==="off"?"Sharing anonymous gameplay stats is off.":"No choice made. No analytics are sent."):"Analytics are disabled on this build or preview.";
    consentOn.setAttribute("aria-pressed",String(p==="on"));consentOff.setAttribute("aria-pressed",String(p==="off"));
  }
  desc(panels.account,"Secure your account and manage your saved progress.");
  const accountGate=btn("Log in / Register",()=>{close();by("open-auth-btn")?.click()},"btn btn--primary");
  const accountAuth=node("div","ffs-auth-controls"),accountText=node("p","ffs-description");accountAuth.append(accountText);
  row(accountAuth,"Password","Set a new account password.",by("profile-change-pw-btn"));
  const emailHelp=node("p","ffs-email-help");emailHelp.hidden=true;
  emailHelp.setAttribute("role","status");accountAuth.append(emailHelp);
  const emailForm=node("form","ffs-email-form");emailForm.id="ffs-email-change-form";emailForm.hidden=true;
  const emailHeading=node("h4","","Verify your new email address");
  const emailDesc=node("p","ffs-description","For your security, enter your current password. Confirm the change in both your current and new inboxes. Your account and saved progress stay the same.");
  function emailField(id,label,type,auto){
    const wrap=node("label","ffs-email-field",label), input=node("input","practice-input");
    input.id=id;input.type=type;input.autocomplete=auto;input.required=true;input.maxLength=type==="email"?254:256;
    wrap.append(input);return [wrap,input];
  }
  const [newEmailWrap,newEmailInput]=emailField("ffs-new-email","New email address","email","email");
  const [pwWrap,pwInput]=emailField("ffs-email-password","Current password","password","current-password");
  const emailChangeStatus=node("p","ffs-status");emailChangeStatus.id="ffs-email-change-status";emailChangeStatus.setAttribute("role","status");
  const sendEmail=node("button","btn btn--primary","Send confirmation emails");sendEmail.type="submit";
  const cancelEmail=btn("Cancel",()=>clearEmailForm(true),"btn btn--ghost");
  const emailActions=node("div","ffs-actions");emailActions.append(sendEmail,cancelEmail);
  emailForm.append(emailHeading,emailDesc,newEmailWrap,pwWrap,emailActions,emailChangeStatus);
  let emailRequest=0;
  function clearEmailForm(hide=true){emailRequest++;newEmailInput.value="";pwInput.value="";emailChangeStatus.textContent="";sendEmail.disabled=false;if(hide)emailForm.hidden=true;}
  const emailOpen=btn("Change email",()=>{
    if(!getUser()?.email)return;
    clearEmailForm(false);emailForm.hidden=false;newEmailInput.focus();
  },"btn btn--ghost");
  row(accountAuth,"Email address","Update your sign-in email with ownership and inbox verification.",emailOpen);
  accountAuth.append(emailForm);
  emailForm.addEventListener("submit",async ev=>{
    ev.preventDefault();const uid=getUser()?.id;
    if(!uid||sendEmail.disabled||emailForm.hidden||!cloud()?.requestOwnEmailChange)return;
    const seq=++emailRequest, next=newEmailInput.value.trim(), pw=pwInput.value;
    pwInput.value="";sendEmail.disabled=true;emailChangeStatus.textContent="Verifying and requesting confirmation…";emailChangeStatus.dataset.error="false";
    try{
      const r=await cloud().requestOwnEmailChange(next,pw);
      if(seq!==emailRequest||getUser()?.id!==uid||root.hidden||active!=="account")return;
      emailChangeStatus.textContent=r?.message||"Could not request the change.";emailChangeStatus.dataset.error=String(!r?.ok);
      if(r?.ok){newEmailInput.value="";sendEmail.disabled=true;}
    }catch{if(seq===emailRequest){emailChangeStatus.textContent="Could not request confirmation. Try again.";emailChangeStatus.dataset.error="true";}}
    finally{if(seq===emailRequest&&newEmailInput.value)sendEmail.disabled=false;}
  });
  newEmailInput.addEventListener("input",()=>{if(!pwInput.value)sendEmail.disabled=false;});
  const recoveryForm=node("form","ffs-email-form");recoveryForm.hidden=true;recoveryForm.id="ffs-assisted-email-recovery";
  const recoveryTarget=node("p","ffs-description"),recoveryHelp=node("p","ffs-description","Use the verification code sent to the address entered by support and your existing account password. Your old inbox is not needed. Never share the code or password with support.");
  const [recoveryPwWrap,recoveryPw]=emailField("ffs-recovery-password","Existing password","password","current-password");
  const [recoveryCodeWrap,recoveryCode]=emailField("ffs-recovery-code","8-digit verification code","text","one-time-code");
  recoveryCode.maxLength=8;recoveryCode.inputMode="numeric";recoveryCode.pattern="[0-9]{8}";
  const recoveryStatus=node("p","ffs-status");recoveryStatus.setAttribute("role","status");recoveryStatus.id="ffs-assisted-email-status";
  const verifyRecovery=node("button","btn btn--primary","Verify and update email");verifyRecovery.type="submit";
  const resendRecovery=btn("Send a new code",()=>runRecovery("resend"),"btn btn--ghost");resendRecovery.type="button";
  const recoveryActions=node("div","ffs-actions");recoveryActions.append(verifyRecovery,resendRecovery);
  recoveryForm.append(node("h4","","Assisted email recovery"),recoveryTarget,recoveryHelp,recoveryPwWrap,recoveryCodeWrap,recoveryActions,recoveryStatus);accountAuth.append(recoveryForm);
  let recoveryData=null,recoverySeq=0,recoveryBusy=false;
  function clearRecovery(){recoverySeq++;recoveryData=null;recoveryPw.value="";recoveryCode.value="";recoveryStatus.textContent="";recoveryForm.hidden=true;recoveryBusy=false;verifyRecovery.disabled=resendRecovery.disabled=false;}
  async function runRecovery(operation){
    const uid=getUser()?.id,pw=recoveryPw.value,code=recoveryCode.value.trim(),id=recoveryData?.requestId;
    if(!uid||!id||!pw||recoveryBusy||recoveryForm.hidden){if(uid&&id)recoveryStatus.textContent="Enter your existing password first.";return;}
    if(operation==="verify"&&!/^\d{8}$/.test(code)){recoveryStatus.textContent="Enter the full 8-digit verification code.";return;}
    const seq=++recoverySeq;recoveryBusy=true;verifyRecovery.disabled=resendRecovery.disabled=true;
    recoveryPw.value="";recoveryCode.value="";recoveryStatus.textContent=operation==="verify"?"Verifying and updating…":"Requesting a new code…";
    const r=await cloud()?.actOwnAssistedEmailRecovery?.(operation,id,pw,operation==="verify"?code:undefined);
    if(seq!==recoverySeq||getUser()?.id!==uid||root.hidden||active!=="account")return;
    recoveryBusy=false;verifyRecovery.disabled=resendRecovery.disabled=false;
    const messages={code_sent:"A new verification code was requested. Check the replacement inbox.",completed:"Email verified and updated. Your saved progress is unchanged. Sign in with your new email next time.",password_invalid:"Your existing password could not be verified.",invalid_code:"The code was incorrect. Check the latest email.",rate_limited:"Too many requests. Please wait before trying again.",delivery_unknown:"The email request could not be confirmed. Check the new inbox before trying again.",update_uncertain:"The update could not be confirmed. Contact support before requesting another change.",account_changed:"Your account details have changed. Contact support.",unavailable:"This recovery is expired or unavailable. Contact support."};
    recoveryStatus.textContent=messages[r?.status]||"Could not complete recovery. Contact support if the issue continues.";recoveryStatus.dataset.error=String(!r?.ok);
    if(r?.ok&&r.status==="completed"){verifyRecovery.disabled=resendRecovery.disabled=true;recoveryTarget.textContent="Replacement email verified.";recoveryPwWrap.hidden=recoveryCodeWrap.hidden=true;accountText.textContent="Email updated. Use the replacement address when signing in again.";}
  }
  recoveryForm.addEventListener("submit",ev=>{ev.preventDefault();runRecovery("verify")});
  async function refreshEmailAssistance(){
    const uid=getUser()?.id;if(!uid)return;
    emailHelp.hidden=true;clearRecovery();const seq=recoverySeq;
    const [r,recovery]=await Promise.all([cloud()?.fetchOwnEmailAssistance?.(),cloud()?.fetchOwnAssistedEmailRecovery?.()]);
    if(getUser()?.id!==uid||root.hidden||active!=="account"||seq!==recoverySeq)return;
    if(recovery?.pending&&recovery.requestId&&recovery.proposedEmail){
      recoveryData=recovery;recoveryTarget.textContent="Replacement email entered by support: "+recovery.proposedEmail;
      recoveryPwWrap.hidden=recoveryCodeWrap.hidden=false;recoveryForm.hidden=false;
      emailHelp.textContent="You have an assisted email recovery request. Verify the new inbox using the separate recovery form below.";emailHelp.hidden=false;
    }else if(r?.pending){emailHelp.textContent="Support has opened an email-change assistance request. Use Change email below to complete it yourself; verify both inboxes.";emailHelp.hidden=false;}
  }

  const accountButton=by("profile-account-btn");accountButton.textContent="Manage account";
  row(accountAuth,"Account management","Deactivate or permanently delete your account. Separate confirmation required.",accountButton);
  const logout=document.querySelector(".js-auth-logout-btn");
  row(accountAuth,"Sign out","End this session on this device.",btn("Sign out",()=>{close();logout?.click()}));
  panels.account.append(accountGate,accountAuth);
  const build = document.querySelector('script[src*="/app.js"]')?.src;
  const revision=build?new URL(build).searchParams.get("v"):null;
  desc(panels.about,"Formula Fable • Learn Excel through play."+(revision?" Web build "+revision+".":""));
  const link=(name,href)=>{const a=node("a","btn btn--ghost",name);a.href=href;a.target="_blank";a.rel="noopener noreferrer";return a};
  row(panels.about,"Release information","See official releases and build details.",link("Release notes","https://github.com/rahul42252/FormulaFable/releases"));
  const updates=node("div","ffs-native-update");
  const androidLink=link("Android app","https://rahul42252.github.io/FormulaFable/android.html");
  row(panels.about,"Android app","Install the Android version or view update information.",androidLink);
  panels.about.append(updates);
  row(panels.about,"Privacy policy","Read how your data is handled.",link("Read policy","https://rahul42252.github.io/FormulaFable/privacy.html"));
  row(panels.about,"Report a bug","Send feedback to the developer.",btn("Report a bug",()=>{close();by("feedback-fab")?.click()}));
  // Remove former duplicate surfaces, preserving event handlers and essential game sound.
  document.querySelectorAll(".js-auth-logout-btn").forEach(b=>b.classList.add("ffs-relocated"));
  by("start-mute-btn")?.classList.add("ffs-relocated");
  document.querySelectorAll("#world-map-screen .js-mute-btn,#how-to-play-screen .js-mute-btn").forEach(b=>b.classList.add("ffs-relocated"));
  // Keep legal shortcut and notifications gear, but they both navigate to the same panel.
  by("analytics-settings")?.classList.add("ffs-relocated");
  if(by("analytics-settings")?.previousElementSibling?.classList.contains("site-footer__sep"))by("analytics-settings").previousElementSibling.classList.add("ffs-relocated");
  card.querySelector(".profile-fields-grid")?.remove();
  card.querySelectorAll(":scope > .celebration-actions,:scope > .profile-notify-toggle").forEach(e=>e.remove());
  for(const parent of document.querySelectorAll(".start-top-right,#world-map-screen .topbar__hud,#game-screen .topbar__hud")){
    const settings=btn("",()=>open(),"btn btn--ghost ffs-open");settings.setAttribute("aria-label","Settings");settings.title="Settings";settings.append(node("span","ffs-nav-label","Settings"));
    const ns="http://www.w3.org/2000/svg", icon=document.createElementNS(ns,"svg");
    for(const [name,value] of Object.entries({width:"19",height:"19",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.8","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true",focusable:"false"}))icon.setAttribute(name,value);
    const outline=document.createElementNS(ns,"path");
    // A simple eight-tooth cog scaled in the same 24-unit viewport as Friends.
    outline.setAttribute("d","M9.5 3h5l.6 2.5 1.5.9 2.5-.8 2.5 4.3-1.9 1.7v1.8l1.9 1.7-2.5 4.3-2.5-.8-1.5.9-.6 2.5h-5l-.6-2.5-1.5-.9-2.5.8-2.5-4.3 1.9-1.7v-1.8L2.4 9.9l2.5-4.3 2.5.8 1.5-.9z");
    const center=document.createElementNS(ns,"circle");center.setAttribute("cx","12");center.setAttribute("cy","12");center.setAttribute("r","3.2");icon.append(outline,center);icon.classList.add("ffs-nav-gear");settings.prepend(icon);parent.append(settings);
  }
  function authUI(){
    const user=getUser();const signed=!!user;
    [edit,socialAuth,accountAuth].forEach(x=>x.hidden=!signed);
    profileGate.hidden=socialGate.hidden=accountGate.hidden=signed;
    accountText.textContent=signed?("Signed in as "+(user.email||"Player")):"";
    emailOpen.disabled=!signed||!user.email||!cloud()?.requestOwnEmailChange;
    if(accountId!==user?.id){clearEmailForm();clearRecovery();emailHelp.hidden=true;}
    if(signed&&accountId!==user.id){
      vis.value=user.user_metadata?.profile_visibility==="friends"?"friends":"everyone";
      email.checked=user.user_metadata?.email_friend_requests!==false;
      privacyStatus.textContent="";
    }
    accountId=user?.id||null;
  }
  function select(id){
    if(!panels[id])id="appearance";
    if(active==="account"&&id!=="account"){clearEmailForm();clearRecovery();}
    active=id;authUI();
    if(id==="profile"&&getUser()?.id&&editorLoadedFor!==getUser().id){editorLoadedFor=getUser().id;window.__openProfileEditor?.()}
    Object.entries(panels).forEach(([k,p])=>p.hidden=k!==id);
    Object.entries(tabs).forEach(([k,t])=>t.setAttribute("aria-current",k===id?"page":"false"));
    if(id==="audio")refreshAudio();
    if(id==="gameplay")window.__syncTutorialPreference?.();
    if(id==="social"){refreshAnalytics();if(notifBox)notifBox.hidden=false;if(getUser())window.__loadNotificationPreferences?.()}
    if(id==="account")refreshEmailAssistance();
    if(id==="about")syncNativeUpdate();
    body.scrollTop=0;
  }
  function syncNativeUpdate(){
    const hook=window.FFNativeSettings;
    if(!hook?.checkForUpdates)return;
    updates.replaceChildren();
    row(updates,"App version",String(hook.version||"Android"),btn("Check for updates",()=>{close();hook.checkForUpdates()}));
    androidLink.closest(".ffs-row").hidden=true;
  }
  function open(id="appearance"){
    if(root.hidden){prevFocus=document.activeElement;accountId=null;editorLoadedFor=null;active=id;
      root.hidden=false;
    }
    select(id);originalClose.focus();
  }
  function close(){clearEmailForm();clearRecovery();emailHelp.hidden=true;root.hidden=true;if(prevFocus?.isConnected)prevFocus.focus()}
  root.addEventListener("click",e=>{if(e.target===root)close()});
  root.addEventListener("keydown",e=>{
    if(e.key==="Escape"&&!e.defaultPrevented){e.preventDefault();close()}
    if(e.key==="Tab"){const items=[...card.querySelectorAll("button,input,select,a[href],summary")].filter(x=>!x.disabled&&x.getClientRects().length);
      if(items.length){if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}}}
  });
  originalClose.addEventListener("click",close);
  window.FFSettings={open,close,select,refreshAudio};
  // Some legacy in-game paths open the editor directly. Normalize them to the
  // profile tab while leaving explicit Settings openings unchanged.
  new MutationObserver(()=>{if(!root.hidden){authUI();select(active)}else{clearEmailForm();clearRecovery();emailHelp.hidden=true;}}).observe(root,{attributes:true,attributeFilter:["hidden"]});
  authUI();select(active);
})();
