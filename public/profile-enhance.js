/* Profile presentation only: no gameplay state mutation or external requests. */
(function () {
  "use strict";
  const avatars = {spark:["✦","Wayfinder"],grid:["▦","Spreadsheet"],compass:["✧","Explorer"],bolt:["ϟ","Lightning"],leaf:["❧","Growth"],gem:["◆","Precision"]};
  const ranks = [[0,"explorer","Formula Explorer"],[1000,"analyst","Formula Analyst"],[5000,"strategist","Data Strategist"],[15000,"master","Excel Master"],[40000,"grandmaster","Formula Grandmaster"]];
  const frames = [[0,"classic","Classic"],[3,"emerald","Emerald"],[10,"gold","Gold"],[25,"platinum","Platinum"]];
  const codes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
  const names = typeof Intl.DisplayNames==="function" ? new Intl.DisplayNames(["en"],{type:"region"}) : null;
  const country = c => codes.includes(c) ? c : "";
  const flag = c => country(c) ? String.fromCodePoint(...[...c].map(x=>127397+x.charCodeAt(0))) : "";
  const countryName = c => country(c) ? (names?.of(c)||c) : "";
  const n = v => Math.max(0,Number(v)||0);
  const fmt = v => n(v).toLocaleString();
  const el = (tag,cls,txt) => {const x=document.createElement(tag); if(cls)x.className=cls;if(txt!==undefined)x.textContent=txt;return x;};
  const clean = (c,p) => {
    c=c||{};p=p||{};
    let badges=Array.isArray(p.unlocked_badges)?p.unlocked_badges:[];
    const pts=n(p.total_score);
    return {avatar:Object.prototype.hasOwnProperty.call(avatars,c.avatar)?c.avatar:"spark",country:country(c.country),
      frame:frames.find(([req,key])=>key===c.frame&&badges.length>=req)?.[1]||"classic",
      title:ranks.find(([req,key])=>key===c.title&&pts>=req)?.[1]||"auto",
      featured_badges:[...new Set(Array.isArray(c.featured_badges)?c.featured_badges:[])].filter(x=>badges.includes(x)).slice(0,3)};
  };
  function rankFor(points){const eligible=ranks.filter(([req])=>n(points)>=req);return eligible[eligible.length-1]||ranks[0]}
  function avatarNode(c, label) {
    const key=Object.prototype.hasOwnProperty.call(avatars,c.avatar)?c.avatar:"spark";
    let node=el("span","ffp-avatar ffp-frame-"+c.frame);
    const img=el("img","ffp-avatar-art");img.src="./public/avatars/"+key+".svg";img.alt=(label||avatars[key][1])+" avatar";img.width=160;img.height=160;img.draggable=false;
    node.append(img);return node;
  }
  function dataFor(p, worlds, badges, key) {
    const stats=p.progress_summary||{}, completed=new Set((stats.completed_level_keys||[]).map(x=>key(String(x))));
    const earned=badges.filter(b=>(stats.unlocked_badges||[]).includes(b.id));
    let completeWorlds=0;const chapters=[];
    for(let i=0;i<worlds.length;i+=10){let solved=0,total=0;worlds.slice(i,i+10).forEach(w=>{
      const done=w.levels.filter(l=>completed.has("W"+w.worldNumber+"-L"+l.levelNumber)).length;
      solved+=done;total+=w.levels.length;if(done===w.levels.length)completeWorlds++;
    });chapters.push({solved,total});}
    return {stats,earned,completeWorlds,chapters,completed:n(stats.completed_levels_count)||completed.size,total:worlds.reduce((a,w)=>a+w.levels.length,0)};
  }
  function makeHero(p,worlds,badges,key,privacy=false) {
    const d=dataFor(p,worlds,badges,key), c=clean(p.profile_customization,d.stats);
    const hero=el("section","ffp-hero"),top=el("div","ffp-hero-top"),copy=el("div","ffp-hero-copy");
    top.append(avatarNode(c),copy);hero.append(top);
    copy.append(el("span","ffp-kicker","FORMULA FABLE • PLAYER"),el("h3","ffp-name",p.username||"Excel Explorer"));
    if(privacy){copy.append(el("p","ffp-sub","Progress is shared with friends only"));return hero;}
    const rank=rankFor(d.stats.total_score), chosen=ranks.find(x=>x[1]===c.title)||rank;
    copy.append(el("p","ffp-sub",[chosen[2],c.country?flag(c.country)+" "+countryName(c.country):"",p.joined_date&&/^\d{4}-\d{2}-\d{2}$/.test(p.joined_date)?"Joined "+new Date(p.joined_date+"T00:00:00Z").toLocaleDateString("en",{month:"short",year:"numeric",timeZone:"UTC"}):""].filter(Boolean).join(" · ")));
    const box=el("div","ffp-rank-progress"),lines=el("div","ffp-rank-line");
    const next=ranks[ranks.indexOf(rank)+1];
    lines.append(el("strong","",rank[2]),el("span","",next?fmt(next[0]-n(d.stats.total_score))+" pts to "+next[2]:"Top rank reached"));
    const progress=el("progress","ffp-progress");progress.max=next?next[0]-rank[0]:1;progress.value=next?Math.min(progress.max,Math.max(0,n(d.stats.total_score)-rank[0])):1;progress.setAttribute("aria-label","Progress to next title");box.append(lines,progress);hero.append(box);
    const metrics=el("div","ffp-hero-metrics");
    [[fmt(d.stats.total_score),"Campaign points"],[d.completeWorlds+"/"+worlds.length,"Worlds"],[d.completed+"/"+d.total,"Challenges"]].forEach(([v,l])=>{const m=el("div","");m.append(el("strong","",v),el("small","",l));metrics.append(m)});
    hero.append(metrics);return hero;
  }
  function section(title,subtitle){const s=el("section","ffp-section"),h=el("div","ffp-section-head");h.append(el("h3","",title));if(subtitle)h.append(el("p","",subtitle));s.append(h);return s;}
  function renderDetails(p,worlds,badges,key,chapterNames) {
    const d=dataFor(p,worlds,badges,key), c=clean(p.profile_customization,d.stats),wrap=el("div","ffp-details");
    const featured=section("Achievement showcase","A selection from earned badges");const tray=el("div","ffp-badges");
    const picked=c.featured_badges.length?c.featured_badges.map(id=>d.earned.find(b=>b.id===id)).filter(Boolean):d.earned.slice(0,3);
    if(!picked.length)tray.append(el("p","ffp-empty","Solve your first challenge to earn a badge."));
    picked.forEach(b=>{const chip=el("article","ffp-award");chip.append(el("span","ffp-award-icon",b.icon),el("strong","",b.name));chip.title=b.description;tray.append(chip)});
    featured.append(tray);wrap.append(featured);
    if(d.earned.length){const recent=section("Latest unlocked","Most recently recorded badges");const list=el("div","ffp-recent");(d.stats.unlocked_badges||[]).slice(-3).reverse().forEach(id=>{const b=d.earned.find(x=>x.id===id);if(b)list.append(el("span","",b.icon+" "+b.name))});recent.append(list);wrap.append(recent);}
    const mastery=section("Skill mastery","Challenge completion by chapter");const bars=el("div","ffp-skill-grid");
    d.chapters.forEach((x,i)=>{let item=el("div","ffp-skill"),row=el("div","ffp-rank-line");row.append(el("strong","",chapterNames[i]||"Chapter "+(i+1)),el("span","",x.solved+"/"+x.total));const bar=el("progress","ffp-progress");bar.max=x.total||1;bar.value=x.solved;bar.setAttribute("aria-label",row.firstChild.textContent);item.append(row,bar);bars.append(item)});mastery.append(bars);wrap.append(mastery);
    if(p.human_duel_summary||p.bot_duel_summary||p.fastest_timed_sec!=null){const records=section("Personal records","Live and AI opponents are counted separately");const grid=el("div","ffp-records");const vals=[["Longest daily streak",fmt(d.stats.best_daily_streak)+" days"],["Fastest timed run",p.fastest_timed_sec!=null?n(p.fastest_timed_sec).toFixed(1)+"s":"No timed run"]];for(const [title,v] of [["Live duels",p.human_duel_summary],["Bot duels",p.bot_duel_summary]])if(v){vals.push([title,fmt(v.wins)+"W / "+fmt(v.losses)+"L / "+fmt(v.ties)+"T"],[title+" win rate",v.played?Math.round(n(v.wins)*100/n(v.played))+"%":"—"])}vals.forEach(([label,value])=>{const card=el("div","ffp-record");card.append(el("span","",label),el("strong","",value));grid.append(card)});records.append(grid);wrap.append(records);}
    return wrap;
  }
  function share(p,worlds,badges,key,extras,status) {
    const d=dataFor(p,worlds,badges,key),canvas=document.createElement("canvas");canvas.width=1200;canvas.height=630;
    const g=canvas.getContext("2d"),gradient=g.createLinearGradient(0,0,1200,630);gradient.addColorStop(0,"#0d202b");gradient.addColorStop(1,"#125540");g.fillStyle=gradient;g.fillRect(0,0,1200,630);
    g.strokeStyle="#ffffff13";for(let i=0;i<1200;i+=60){g.beginPath();g.moveTo(i,0);g.lineTo(i,630);g.stroke()}for(let i=0;i<630;i+=60){g.beginPath();g.moveTo(0,i);g.lineTo(1200,i);g.stroke()}
    g.fillStyle="#a6e8cc";g.font="bold 29px sans-serif";g.fillText("✦  FORMULA FABLE • PLAYER ACHIEVEMENT",68,90);
    g.fillStyle="#fff";g.font="bold 58px sans-serif";g.fillText(String(p.username||"Excel Explorer").slice(0,28),68,188,1050);
    g.font="bold 34px sans-serif";g.fillStyle="#f9d98b";g.fillText(rankFor(d.stats.total_score)[2],68,245,1050);
    [[fmt(d.stats.total_score),"POINTS"],[d.completed+"/"+d.total,"CHALLENGES"],[d.earned.length+"/"+badges.length,"BADGES"]].forEach(([v,l],i)=>{const x=68+i*366;g.fillStyle="#ffffff17";g.fillRect(x,302,340,166);g.fillStyle="#fff";g.font="bold 49px sans-serif";g.fillText(v,x+24,378,292);g.fillStyle="#ace4d0";g.font="bold 21px sans-serif";g.fillText(l,x+24,429)});
    g.fillStyle="#d6f7e7";g.font="26px sans-serif";g.fillText("Learn Excel by playing • 100 worlds • Free",68,535);
    g.font="23px sans-serif";g.fillText("formulafable.itch.io/formula-fable",68,580);
    if(extras?.shareCanvasImage)extras.shareCanvasImage(canvas,"formula-fable-achievement.png","My Formula Fable achievements","I solved "+d.completed+" Excel challenges in Formula Fable! Play free: https://formulafable.itch.io/formula-fable",status);
  }
  let current=null,seq=0;
  function editor(host,p,worlds,badges,key,chapterNames,extras) {
    const id=++seq, base=host.querySelector(".ffp-editor"); if(base)base.remove();
    const node=el("div","ffp-editor");host.querySelector("#profile-email-label").after(node);
    const toolbar=el("div","ffp-toolbar");
    const preview=el("button","btn btn--secondary btn--sm","View public profile");preview.type="button";preview.addEventListener("click",()=>host.querySelector("#profile-preview-public-btn")?.click());
    const done=el("button","btn btn--ghost btn--sm","Close");done.type="button";done.addEventListener("click",()=>host.querySelector("#profile-close-btn")?.click());
    toolbar.append(preview,done);node.append(toolbar);
    const hero=makeHero(p,worlds,badges,key);node.append(hero);
    const d=dataFor(p,worlds,badges,key), enabled=!!p.profile_customization;
    const customization=section("Make it yours",enabled?"Choose a custom identity. Country is optional; never detected automatically.":"Personalization will be available after your profile syncs.");
    const grid=el("div","ffp-editor-grid"),fields={};
    function select(label,name,choices,value){const lab=el("label","ffp-label"),s=el("select","practice-select");s.id="ffp-"+name;lab.append(el("span","",label),s);choices.forEach(([v,t,disabled])=>{const option=el("option","",t);option.value=v;option.disabled=!!disabled;s.append(option)});s.value=value;s.disabled=!enabled;grid.append(lab);fields[name]=s;return s}
    const c=clean(p.profile_customization,d.stats);
    const avatarSelect=select("Avatar","avatar",Object.entries(avatars).map(([k,[icon,name]])=>[k,name]),c.avatar);
    const gallery=el("div","ffp-avatar-gallery");gallery.setAttribute("role","group");gallery.setAttribute("aria-label","Choose avatar");
    avatarSelect.parentElement.replaceWith(gallery);avatarSelect.hidden=true;gallery.append(el("span","ffp-country-label","Choose your character"),avatarSelect);
    const tiles=el("div","ffp-avatar-tiles");gallery.append(tiles);
    const syncTiles=()=>[...tiles.children].forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.avatar===avatarSelect.value)));
    for(const [key,[,name]] of Object.entries(avatars)){
      const b=el("button","ffp-avatar-tile");b.type="button";b.dataset.avatar=key;b.disabled=!enabled;
      const img=el("img","");img.src="./public/avatars/"+key+".svg";img.alt="";img.width=160;img.height=160;img.loading="lazy";img.draggable=false;
      b.append(img,el("span","",name));b.addEventListener("click",()=>{avatarSelect.value=key;avatarSelect.dispatchEvent(new Event("change",{bubbles:true}));});tiles.append(b);
    }
    avatarSelect.addEventListener("change",syncTiles);syncTiles();
    const regions=[["","Hide country"],...codes.map(x=>[x,flag(x)+" "+countryName(x)]).sort((a,b)=>countryName(a[0]).localeCompare(countryName(b[0])))];
    const countrySelect=select("Country / region","country",regions,c.country);
    // Keep the native select as the canonical value, with an accessible searchable picker.
    const label=countrySelect.parentElement;
    const picker=el("div","ffp-country-picker");picker.setAttribute("role","group");picker.setAttribute("aria-label","Country / region");
    label.replaceWith(picker);picker.append(el("span","ffp-country-label","Country / region"),countrySelect);
    countrySelect.hidden=true;
    const trigger=el("button","practice-select ffp-country-trigger");trigger.id="ffp-country-toggle";trigger.type="button";trigger.disabled=!enabled;
    trigger.setAttribute("aria-expanded","false");trigger.setAttribute("aria-controls","ffp-country-panel");
    const panel=el("div","ffp-country-panel");panel.id="ffp-country-panel";panel.hidden=true;
    const search=el("input","practice-input ffp-country-search");search.type="search";search.id="ffp-country-search";search.placeholder="Search countries or regions";search.setAttribute("aria-label","Search countries or regions");search.autocomplete="off";
    const results=el("div","ffp-country-results");results.setAttribute("role","group");results.setAttribute("aria-label","Matching countries");
    const status=el("div","ffp-country-status");status.setAttribute("aria-live","polite");panel.append(search,status,results);picker.append(trigger,panel);
    const normalize=v=>String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
    function updateTrigger(){trigger.textContent=regions.find(([value])=>value===countrySelect.value)?.[1]||"Hide country";}
    function closePicker(focus=false){panel.hidden=true;trigger.setAttribute("aria-expanded","false");if(focus)trigger.focus();}
    function drawCountries(){
      const q=normalize(search.value);const matches=regions.filter(([value,text])=>!q||normalize(text).includes(q)||normalize(value)===q);
      results.replaceChildren();status.textContent=matches.length?matches.length+" option"+(matches.length===1?"":"s"):"No countries found";
      for(const [value,text] of matches){const item=el("button","ffp-country-option",text);item.type="button";item.setAttribute("aria-pressed",String(countrySelect.value===value));
        item.addEventListener("click",()=>{countrySelect.value=value;countrySelect.dispatchEvent(new Event("change",{bubbles:true}));closePicker(true);});results.append(item)}
      results.scrollTop=0;
    }
    countrySelect.addEventListener("change",updateTrigger);updateTrigger();
    trigger.addEventListener("click",()=>{if(!panel.hidden){closePicker();return}panel.hidden=false;trigger.setAttribute("aria-expanded","true");search.value="";drawCountries();search.focus();});
    search.addEventListener("input",drawCountries);
    picker.addEventListener("keydown",event=>{if(event.key==="Escape"&&!panel.hidden){event.preventDefault();event.stopPropagation();closePicker(true)}else if(!panel.hidden&&(event.key==="ArrowDown"||event.key==="ArrowUp")){const buttons=[...results.children];if(!buttons.length)return;event.preventDefault();const i=buttons.indexOf(document.activeElement);buttons[Math.max(0,Math.min(buttons.length-1,i+(event.key==="ArrowDown"?1:-1)))].focus()}else if(event.key==="Enter"&&event.target===search&&results.children.length===1){event.preventDefault();results.firstElementChild.click()}});
    picker.addEventListener("focusout",event=>{if(event.relatedTarget&&!picker.contains(event.relatedTarget))closePicker();});
    select("Avatar frame","frame",frames.map(([req,k,t])=>[k,t+(d.earned.length<req?" · "+req+" badges":""),d.earned.length<req]),c.frame);
    select("Player title","title",[["auto","Automatic rank"],...ranks.map(([req,k,t])=>[k,t+(n(d.stats.total_score)<req?" · "+fmt(req)+" pts":""),n(d.stats.total_score)<req])],c.title);
    for(let i=0;i<3;i++)select("Featured badge "+(i+1),"badge"+i,[["","Automatic / none"],...d.earned.map(b=>[b.id,b.icon+" "+b.name])],c.featured_badges[i]||"");
    customization.append(grid);node.append(customization);
    let shareStatus=el("p","ffp-share-status");shareStatus.setAttribute("aria-live","polite");const shareBtn=el("button","btn btn--secondary ffp-share","Share my achievement card");shareBtn.type="button";shareBtn.addEventListener("click",()=>share(p,worlds,badges,key,extras,shareStatus));node.append(shareBtn,shareStatus);
    const details=el("details","ffp-editor-details");details.append(el("summary","","View my skill mastery and records"),renderDetails(p,worlds,badges,key,chapterNames));node.append(details);
    current={id,enabled,host,fields,p,d};
    
    // Replace only the current hero, preserving focused controls.
    grid.addEventListener("change",()=>{const old=node.querySelector(".ffp-hero");if(old)old.replaceWith(makeHero({...p,profile_customization:read()||p.profile_customization},worlds,badges,key));});
  }
  function read(){if(!current?.enabled)return null;const f=current.fields;return clean({avatar:f.avatar.value,country:f.country.value,frame:f.frame.value,title:f.title.value,featured_badges:[f.badge0.value,f.badge1.value,f.badge2.value].filter(Boolean)},current.d.stats)}
  function renderPublic(view,p,worlds,badges,key,chapterNames){
    const root=view.username?.closest(".friends-modal-head");if(!root)return;
    root.parentElement.querySelector(":scope > .ffp-public-hero")?.remove();
    view.statsWrap?.querySelector(":scope > .ffp-details")?.remove();
    root.classList.toggle("ffp-has-hero",!!p.can_view_stats);
    if(!p.can_view_stats)return;
    const hero=makeHero(p,worlds,badges,key);hero.classList.add("ffp-public-hero");root.after(hero);
    if(view.statsWrap)view.statsWrap.prepend(renderDetails(p,worlds,badges,key,chapterNames));
  }
  function clearPublic(view) {
    const root=view.username?.closest(".friends-modal-head");
    root?.classList.remove("ffp-has-hero");
    root?.parentElement.querySelector(":scope > .ffp-public-hero")?.remove();
    view.statsWrap?.querySelector(":scope > .ffp-details")?.remove();
  }
  window.FFProfile={editor,read,share,renderPublic,clearPublic,rankFor,clean,flag,countryName,avatarNode};
})();
