/* Lightweight matchup cards: local avatar art, no external requests or game timers. */
(() => {
  const glyphs = {spark:"✦",grid:"▦",compass:"✧",bolt:"ϟ",leaf:"❧",gem:"◆"};
  const presets = new Set(Object.keys(glyphs));
  const frames = new Set(["classic","emerald","gold","platinum"]);
  function text(value,max=80) {return String(value ?? "").trim().slice(0,max);}
  function elt(tag,cls,value) {
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(value!==undefined)node.textContent=value;
    return node;
  }
  function countryFlag(raw) {
    const code=String(raw||"").trim().toUpperCase();
    return /^[A-Z]{2}$/.test(code) && window.FFProfile?.flag ? window.FFProfile.flag(code) : "";
  }
  function initials(name) {
    return text(name,28).split(/[\s_-]+/u).filter(Boolean).slice(0,2).map(part=>[...part][0]?.toUpperCase()).join("")||"✦";
  }
  function render(root, players, info) {
    if(!root)return;
    const roster=root.querySelector("#mp-intro-roster");
    if(!roster)return;
    const fragment=document.createDocumentFragment();
    const self=players.filter(p=>p.isSelf);
    const opponents=players.filter(p=>!p.isSelf);
    const cards=[...self,...opponents].slice(0,8);
    roster.dataset.count=String(cards.length);
    cards.forEach((player,index)=>{
      const name=text(player.name,32)||"Player";
      const card=elt("article", "duel-intro-card" + (player.isSelf?" duel-intro-card--you":"") + (player.isBot?" duel-intro-card--bot":""));
      card.setAttribute("aria-label", player.isSelf?"You":player.isBot?"Computer opponent":"Opponent");
      const role=elt("div","duel-intro-role",player.isSelf?"YOU":player.isBot?"BOT":"OPPONENT");
      const avatar=elt("div","duel-intro-avatar");
      const customization=player.customization||{};
      const preset=presets.has(customization.avatar)?customization.avatar:"";
      const frame=frames.has(customization.frame)?customization.frame:"";
      if(preset)avatar.dataset.preset=preset;
      if(frame)avatar.dataset.frame=frame;
      avatar.setAttribute("aria-hidden","true");
      if(player.isBot||preset){const img=elt("img","duel-intro-avatar-art");img.src="./public/avatars/"+(player.isBot?"bot":preset)+".svg";img.alt="";img.width=160;img.height=160;img.draggable=false;avatar.append(img)}
      else avatar.textContent=initials(name);
      const nameRow=elt("h3","duel-intro-name",name);
      const flag=!player.isBot&&countryFlag(customization.country);
      if(flag){
        const flagEl=elt("span","duel-intro-flag",flag);
        flagEl.title=text(customization.country,2).toUpperCase();
        flagEl.setAttribute("aria-label","Country "+flagEl.title);
        nameRow.append(" ",flagEl);
      }
      const level=elt("span","duel-intro-level",text(player.level,56)||"Level unavailable");
      const detail=elt("p","duel-intro-detail",text(player.detail||customization.title,66));
      card.append(role,avatar,nameRow,level,detail);
      fragment.append(card);
      if(index===0&&cards.length===2){
        const versus=elt("span","duel-intro-vs","VS");
        versus.setAttribute("aria-hidden","true");
        fragment.append(versus);
      }
    });
    if(!opponents.length){
      const waiting=elt("article","duel-intro-card duel-intro-card--waiting");
      waiting.append(elt("div","duel-intro-role","ROOM"),elt("div","duel-intro-avatar","…"),elt("h3","duel-intro-name","Waiting for players"),elt("span","duel-intro-level","No connected opponent"));
      fragment.append(waiting);
    }
    roster.replaceChildren(fragment);
    const mode=root.querySelector("#mp-intro-mode");
    if(mode)mode.textContent=text(info.modeLabel,40);
    const rounds=root.querySelector("#mp-intro-rounds");
    if(rounds)rounds.textContent="ROUND 1 / "+Math.max(1,Math.min(20,Number(info.rounds)||1));
  }
  window.FFDuelIntro={render};
})();
