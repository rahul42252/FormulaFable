(function (global) {
  const MUTE_STORAGE_KEY = "formula_quest_muted";
  const SAMPLE_RATE = 22050;

  let audioCtx = null;
  let masterBus = null, effectsBus = null;
  let muted = loadMutePreference();
  const VOLUME_KEY = "ff-audio:volume";
  function loadVolume(){
    try {const stored=global.localStorage.getItem(VOLUME_KEY);if(stored===null)return 1;const v=Number(stored);return Number.isFinite(v)?Math.max(0,Math.min(1,v)):1;}catch{return 1}
  }
  let volume = loadVolume();
  function refreshMasterBus(){
    if(!masterBus||!audioCtx)return;
    const now=audioCtx.currentTime;
    try{masterBus.gain.cancelScheduledValues(now);masterBus.gain.setTargetAtTime(muted?0:volume*volume,now,.025)}catch{masterBus.gain.value=muted?0:volume*volume}
  }
  function getVolume(){return volume;}
  function setVolume(value){
    const next=Number(value);if(!Number.isFinite(next))return volume;
    volume=Math.max(0,Math.min(1,next));
    try{global.localStorage.setItem(VOLUME_KEY,String(volume))}catch{}
    refreshMasterBus();return volume;
  }
  const categoryEnabled = name => {try{return global.localStorage.getItem("ff-audio:"+name)!=="off"}catch{return true}};
  let musicEnabled = categoryEnabled("music"), effectsEnabled = categoryEnabled("effects");
  function setCategory(name,enabled){
    const on=Boolean(enabled);
    if(name==="music"){musicEnabled=on;if(!on&&audioCtx)fadeOutActiveSource(audioCtx);else if(on&&!muted&&desiredTrack)startMusic(desiredTrack,true,true);}
    else if(name==="effects"){effectsEnabled=on;if(effectsBus&&audioCtx)effectsBus.gain.setTargetAtTime(on?1:0,audioCtx.currentTime,.015);}
    else return;
    try{global.localStorage.setItem("ff-audio:"+name,on?"on":"off")}catch{}
  }
  let desiredTrack = null; // "home" | "focus" | "celebrate" | "timed"
  let currentPlayingTrack = null;
  let activeSourceNode = null;
  let activeTrackGainNode = null;
  const decodedBufferCache = {};
  const rawTrackCache = {};

  // Shared helpers to synthesize warm, non-copyrighted, royalty-free tracks
  function loadMutePreference() {
    try {
      return global.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  }

  function saveMutePreference(value) {
    try {
      global.localStorage.setItem(MUTE_STORAGE_KEY, value ? "true" : "false");
    } catch {
      // Ignore storage errors
    }
  }

  function ensureAudioContextListeners(ctx) {
    if (!ctx || ctx.__ffListenersAttached) return;
    ctx.__ffListenersAttached = true;
    if (typeof ctx.addEventListener === "function") {
      ctx.addEventListener("statechange", () => {
        if (ctx.state === "running" && !muted && desiredTrack && (!activeSourceNode || currentPlayingTrack !== desiredTrack)) {
          startMusic(desiredTrack, true);
        }
      });
    }
  }

  function getAudioContext() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
      // All game audio flows through one device-local master gain.
      masterBus=audioCtx.createGain();masterBus.gain.value=muted?0:volume*volume;masterBus.connect(audioCtx.destination);
      effectsBus=audioCtx.createGain();effectsBus.gain.value=effectsEnabled?1:0;effectsBus.connect(masterBus);
      ensureAudioContextListeners(audioCtx);
    }
    return audioCtx;
  }

  function addLinearVoice(workBuf, startSec, durSec, freq, amp, timbre) {
    if (!freq || freq <= 0) return;
    const total = workBuf.length;
    const startSample = Math.max(0, Math.floor(startSec * SAMPLE_RATE));
    const endSample = Math.min(total, startSample + Math.floor(durSec * SAMPLE_RATE));
    const len = endSample - startSample;
    if (len <= 0) return;

    const attackSamples = Math.max(
      1,
      Math.floor((timbre === "pad" ? 0.24 : timbre === "warm" ? 0.04 : 0.015) * SAMPLE_RATE)
    );
    const fadeOutSamples = Math.max(1, Math.floor(0.08 * SAMPLE_RATE));
    const decayRate = timbre === "pad" ? 0.48 : timbre === "warm" ? 1.8 : 3.2;

    for (let i = 0; i < len; i += 1) {
      const t = i / SAMPLE_RATE;
      let env = Math.exp(-decayRate * t);
      if (i < attackSamples) {
        // Raised-cosine fade-in for butter-smooth attack
        env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / attackSamples);
      }
      if (i > len - fadeOutSamples) {
        env *= (len - i) / fadeOutSamples;
      }

      const w = 2 * Math.PI * freq * t;
      let sample;
      if (timbre === "pad") {
        // Warm chorused pad without high-frequency harshness
        sample =
          0.62 * Math.sin(w) +
          0.18 * Math.sin(w * 2) +
          0.14 * Math.sin(w * 1.002) +
          0.06 * Math.sin(w * 3) * Math.exp(-1.5 * t);
      } else if (timbre === "warm") {
        // Soft electric piano / felt chime
        sample =
          0.7 * Math.sin(w) +
          0.22 * Math.sin(w * 2) * Math.exp(-2.8 * t) +
          0.08 * Math.sin(w * 3) * Math.exp(-5.5 * t);
      } else {
        // Crisp plucked marimba / arp
        sample =
          0.68 * Math.sin(w) +
          0.24 * Math.sin(w * 2) * Math.exp(-4.2 * t) +
          0.08 * Math.sin(w * 3) * Math.exp(-8.5 * t);
      }

      workBuf[startSample + i] += sample * amp * env;
    }
  }

  function finalizeSeamlessLoop(workBuf, loopSamples, fadeCutoffHz) {
    const out = new Float32Array(loopSamples);
    const overflowLen = workBuf.length - loopSamples;

    for (let i = 0; i < loopSamples; i += 1) {
      out[i] = workBuf[i];
    }

    // Overlap-add overflow tail directly into start of loop:
    // Because notes at t=0 start with a raised-cosine silence ramp (0 -> 1),
    // out[loopSamples - 1] joins out[0] smoothly with continuous phase & zero click.
    for (let i = 0; i < overflowLen && i < loopSamples; i += 1) {
      out[i] += workBuf[loopSamples + i];
    }

    // Single-pole warm low-pass filter wrapped twice for phase-free smoothness
    const rc = 1 / (2 * Math.PI * fadeCutoffHz);
    const dt = 1 / SAMPLE_RATE;
    const alpha = dt / (rc + dt);
    let prev = out[loopSamples - 1];
    for (let i = 0; i < loopSamples; i += 1) {
      prev = prev + alpha * (out[i] - prev);
      out[i] = prev;
    }

    // Gentle peak normalize + soft limiting
    let peak = 0;
    for (let i = 0; i < loopSamples; i += 1) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    const scale = peak > 0 ? 0.68 / peak : 1;
    for (let i = 0; i < loopSamples; i += 1) {
      out[i] = Math.tanh(out[i] * scale * 1.1) * 0.72;
    }
    return out;
  }

  // Track 1: "home" — Calm Sunset Welcome & World Map (Fmaj7 -> Em7 -> Dm9 -> Cmaj9, 12.8s)
  function generateHomeTrack() {
    const loopSec = 12.8;
    const loopSamples = Math.floor(loopSec * SAMPLE_RATE);
    const work = new Float32Array(loopSamples + Math.floor(2.4 * SAMPLE_RATE));
    const chords = [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 220.0, 261.63, 329.63], // Dm9
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
    ];
    const melody = [
      659.25, 0, 587.33, 523.25, 0, 440.0, 523.25, 0,
      587.33, 0, 493.88, 440.0, 0, 392.0, 440.0, 0,
      523.25, 0, 659.25, 587.33, 0, 523.25, 440.0, 0,
      587.33, 659.25, 0, 783.99, 659.25, 0, 523.25, 0,
    ];
    const barSec = loopSec / 4;
    const stepSec = barSec / 8;

    chords.forEach((ch, idx) => {
      const t0 = 0.04 + idx * barSec;
      addLinearVoice(work, t0, barSec + 1.1, ch[0] / 2, 0.34, "pad");
      ch.forEach((f) => addLinearVoice(work, t0, barSec + 1.0, f, 0.19, "pad"));
    });

    melody.forEach((f, idx) => {
      if (f > 0) addLinearVoice(work, 0.06 + idx * stepSec, 1.35, f, 0.28, "warm");
    });

    return finalizeSeamlessLoop(work, loopSamples, 2100);
  }

  // Track 2: "focus" — Peaceful Study & Formula Flow (Cmaj9 -> G6 -> Am9 -> Fmaj7, 12.8s)
  function generateFocusTrack() {
    const loopSec = 12.8;
    const loopSamples = Math.floor(loopSec * SAMPLE_RATE);
    const work = new Float32Array(loopSamples + Math.floor(2.4 * SAMPLE_RATE));
    const chords = [
      [261.63, 329.63, 392.0, 587.33], // Cmaj9
      [196.0, 293.66, 329.63, 493.88], // G6
      [220.0, 261.63, 329.63, 493.88], // Am9
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
    ];
    const arpPattern = [0, 2, 1, 3, 2, 3, 1, 2];
    const barSec = loopSec / 4;
    const stepSec = barSec / 8;

    chords.forEach((ch, idx) => {
      const t0 = 0.04 + idx * barSec;
      addLinearVoice(work, t0, barSec + 1.0, ch[0] / 2, 0.3, "pad");
      ch.forEach((f) => addLinearVoice(work, t0, barSec + 0.9, f, 0.16, "pad"));
      for (let s = 0; s < 8; s += 1) {
        const arpF = ch[arpPattern[s]];
        addLinearVoice(work, 0.06 + idx * barSec + s * stepSec, 0.72, arpF, 0.22, "warm");
      }
    });

    return finalizeSeamlessLoop(work, loopSamples, 2300);
  }

  // Track 3: "celebrate" — Warm Uplifting Mastery & Leaderboard (Gmaj7 -> D/F# -> Em9 -> Cadd9, 12.8s)
  function generateCelebrateTrack() {
    const loopSec = 12.8;
    const loopSamples = Math.floor(loopSec * SAMPLE_RATE);
    const work = new Float32Array(loopSamples + Math.floor(2.4 * SAMPLE_RATE));
    const chords = [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [185.0, 220.0, 293.66, 369.99],  // D/F#
      [164.81, 246.94, 293.66, 392.0], // Em7
      [130.81, 196.0, 246.94, 293.66], // Cmaj9
    ];
    const melody = [
      783.99, 0, 739.99, 783.99, 987.77, 0, 783.99, 0,
      739.99, 0, 587.33, 659.25, 739.99, 0, 587.33, 0,
      659.25, 0, 783.99, 987.77, 1174.66, 0, 987.77, 0,
      783.99, 739.99, 587.33, 0, 659.25, 0, 587.33, 0,
    ];
    const barSec = loopSec / 4;
    const stepSec = barSec / 8;

    chords.forEach((ch, idx) => {
      const t0 = 0.04 + idx * barSec;
      addLinearVoice(work, t0, barSec + 1.0, ch[0] / 2, 0.32, "pad");
      ch.forEach((f) => addLinearVoice(work, t0, barSec + 0.9, f, 0.18, "pad"));
    });

    melody.forEach((f, idx) => {
      if (f > 0) addLinearVoice(work, 0.05 + idx * stepSec, 1.15, f, 0.27, "warm");
    });

    return finalizeSeamlessLoop(work, loopSamples, 2600);
  }

  // Track 4: "timed" — Fast-Paced Soothing Rush for Timed Mode (Am9 -> Fmaj7 -> Cadd9 -> Gsus4, 6.4s)
  function generateTimedTrack() {
    const loopSec = 6.4;
    const loopSamples = Math.floor(loopSec * SAMPLE_RATE);
    const work = new Float32Array(loopSamples + Math.floor(1.4 * SAMPLE_RATE));
    const chords = [
      [220.0, 261.63, 329.63, 493.88], // Am9
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 587.33], // Cadd9
      [196.0, 261.63, 293.66, 392.0],  // Gsus4
    ];
    const arpOrder = [0, 1, 2, 3, 2, 1, 3, 2];
    const barSec = loopSec / 4;
    const stepSec = barSec / 8;

    chords.forEach((ch, idx) => {
      const t0 = 0.03 + idx * barSec;
      ch.slice(0, 3).forEach((f) => addLinearVoice(work, t0, barSec + 0.5, f, 0.13, "pad"));
      for (let s = 0; s < 8; s += 1) {
        const st = 0.03 + idx * barSec + s * stepSec;
        if (s % 2 === 0) {
          addLinearVoice(work, st, 0.34, ch[0] / 2, 0.36, "pluck");
        }
        const arpF = ch[arpOrder[s]] * (s % 2 === 0 ? 1 : 2);
        addLinearVoice(work, st, 0.24, arpF, 0.26, "pluck");
      }
    });

    return finalizeSeamlessLoop(work, loopSamples, 2800);
  }

  function normalizeTrackName(name) {
    if (name === "timed" || name === "home" || name === "focus" || name === "celebrate") {
      return name;
    }
    if (name === "soothing") return "home";
    return "focus";
  }

  function getRawTrackSamples(trackName) {
    const clean = normalizeTrackName(trackName);
    if (rawTrackCache[clean]) return rawTrackCache[clean];
    let samples;
    if (clean === "home") samples = generateHomeTrack();
    else if (clean === "celebrate") samples = generateCelebrateTrack();
    else if (clean === "timed") samples = generateTimedTrack();
    else samples = generateFocusTrack();
    rawTrackCache[clean] = samples;
    return samples;
  }

  function getAudioBufferForTrack(ctx, trackName) {
    const clean = normalizeTrackName(trackName);
    if (!ctx || typeof ctx.createBuffer !== "function") return null;
    const targetRate = Number(ctx.sampleRate) || 44100;
    const cacheKey = `${clean}:${targetRate}`;
    if (decodedBufferCache[cacheKey]) return decodedBufferCache[cacheKey];

    const samples = getRawTrackSamples(clean);
    let outSamples = samples;
    if (targetRate !== SAMPLE_RATE) {
      const targetLen = Math.max(1, Math.round((samples.length * targetRate) / SAMPLE_RATE));
      const resampled = new Float32Array(targetLen);
      const step = SAMPLE_RATE / targetRate;
      for (let i = 0; i < targetLen; i += 1) {
        const pos = i * step;
        const idx0 = Math.floor(pos) % samples.length;
        const idx1 = (idx0 + 1) % samples.length;
        const frac = pos - Math.floor(pos);
        resampled[i] = samples[idx0] + (samples[idx1] - samples[idx0]) * frac;
      }
      outSamples = resampled;
    }

    const buffer = ctx.createBuffer(1, outSamples.length, targetRate);
    if (typeof buffer.copyToChannel === "function") {
      buffer.copyToChannel(outSamples, 0);
    } else {
      const ch = buffer.getChannelData(0);
      ch.set(outSamples);
    }
    decodedBufferCache[cacheKey] = buffer;
    return buffer;
  }

  function fadeOutActiveSource(ctx) {
    if (activeTrackGainNode && ctx) {
      const oldGain = activeTrackGainNode;
      const oldSource = activeSourceNode;
      const now = ctx.currentTime;
      try {
        oldGain.gain.cancelScheduledValues(now);
        oldGain.gain.setTargetAtTime(0.0001, now, 0.14);
      } catch {
        // Ignore gain automation errors
      }
      if (oldSource && typeof oldSource.stop === "function") {
        try {
          oldSource.stop(now + 0.65);
        } catch {
          // Ignore already-stopped source
        }
      }
    }
    activeTrackGainNode = null;
    activeSourceNode = null;
    currentPlayingTrack = null;
  }

  function primeSafariAudio(ctx) {
    if (!ctx || ctx.__ffPrimed) return;
    ctx.__ffPrimed = true;
    try {
      if (typeof ctx.createBuffer === "function" && typeof ctx.createBufferSource === "function") {
        const silentBuf = ctx.createBuffer(1, 1, Number(ctx.sampleRate) || 44100);
        const dummy = ctx.createBufferSource();
        dummy.buffer = silentBuf;
        dummy.connect(ctx.destination);
        dummy.start(0);
      }
    } catch {
      // Ignore silent prime errors
    }
  }

  function startMusic(trackName, forceRestart = false, fromGesture = false) {
    const clean = normalizeTrackName(trackName);
    desiredTrack = clean;

    if (muted || !musicEnabled) {
      if (audioCtx) fadeOutActiveSource(audioCtx);
      return;
    }
    // Wait for a genuine user gesture before constructing AudioContext (required on Safari/WebKit)
    if (!audioCtx && !fromGesture) {
      return;
    }
    const ctx = getAudioContext();
    if (!ctx) return;
    if (fromGesture) {
      primeSafariAudio(ctx);
    }
    if (ctx.state !== "running") {
      if (typeof ctx.resume === "function") {
        ctx.resume().then(() => {
          if (!muted && desiredTrack === clean && ctx.state === "running") {
            startMusic(clean, !activeSourceNode || currentPlayingTrack !== clean, false);
          }
        }).catch(() => {});
      }
      return;
    }
    if (!forceRestart && currentPlayingTrack === clean && activeSourceNode) {
      return;
    }

    const buffer = getAudioBufferForTrack(ctx, clean);
    if (!buffer || typeof ctx.createBufferSource !== "function") return;

    fadeOutActiveSource(ctx);

    const now = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const gain = ctx.createGain();
    const targetVolume = clean === "timed" ? 0.38 : 0.42;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetVolume, now + 0.45);

    source.onended = () => {
      if (activeSourceNode === source) {
        activeSourceNode = null;
        activeTrackGainNode = null;
        currentPlayingTrack = null;
      }
    };

    source.connect(gain);
    gain.connect(masterBus || ctx.destination);
    source.start(now);

    activeSourceNode = source;
    activeTrackGainNode = gain;
    currentPlayingTrack = clean;
  }

  function stopMusic() {
    desiredTrack = null;
    fadeOutActiveSource(getAudioContext());
  }

  // Curated CC0 interface samples from Kenney. Original gentle fallback
  // synthesis is available if a local asset fails to load.
  const effectSamples=Object.create(null),effectBuffers=Object.create(null);
  const FX_RATE=22050;
  const effectNames=["click-soft","click-crisp","click-classic","tick","tickAccent","success","error","world","notify","notifyHigh","ready","duelWin","duelEnd","roundLoss","levelUp"];
  // The cue groups below are the single source of truth for playback and
  // the Settings picker. Every cue has three compact local sample choices.
  const cueGroups=[
    {id:"click",label:"Button click",section:"Interface",options:[["soft","Soft"],["crisp","Crisp"],["classic","Classic"]]},
    {id:"tick",label:"Countdown tick",section:"Interface",options:[["default","Default"],["soft","Subtle"],["bright","Crisp"]]},
    {id:"notify",label:"Notifications",section:"Interface",options:[["default","Default"],["soft","Tap"],["bright","Chime"]]},
    {id:"success",label:"Correct answer",section:"Learning",options:[["default","Default"],["soft","Pluck"],["bright","Sparkle"]]},
    {id:"error",label:"Try again",section:"Learning",options:[["default","Default"],["soft","Gentle"],["firm","Firm"]]},
    {id:"levelUp",label:"Level up",section:"Learning",options:[["default","Default"],["soft","Glass"],["bright","Chime"]]},
    {id:"world",label:"World completed",section:"Learning",options:[["default","Default"],["soft","Simple"],["grand","Celebration"]]},
    {id:"ready",label:"Matchup",section:"Multiplayer",options:[["default","Default"],["soft","Glide"],["bold","Lift"]]},
    {id:"duelWin",label:"Duel victory",section:"Multiplayer",options:[["default","Default"],["soft","Clean"],["bright","Fanfare"]]},
    {id:"duelEnd",label:"Duel ended",section:"Multiplayer",options:[["default","Default"],["soft","Soft"],["bright","Crisp"]]},
    {id:"roundLoss",label:"Round lost",section:"Multiplayer",options:[["default","Default"],["soft","Drop"],["firm","Firm"]]}
  ];
  const variantBase=Object.create(null);
  for(const group of cueGroups)for(const [option] of group.options){
    if(group.id!=="click"&&option!=="default"){const key=group.id+"-"+option;effectNames.push(key);variantBase[key]=group.id}
  }
  const clickStyles=["soft","crisp","classic"];
  let clickStyle="soft";
  try{const chosen=global.localStorage.getItem("ff-audio:click-style");if(clickStyles.includes(chosen))clickStyle=chosen}catch{}
  function getClickStyle(){return clickStyle}
  function setClickStyle(style){if(clickStyles.includes(style)){clickStyle=style;try{global.localStorage.setItem("ff-audio:click-style",style)}catch{}}return clickStyle}
  const cueSelection=Object.create(null);
  for(const group of cueGroups){
    if(group.id==="click")continue;
    let selected="default";
    try{const saved=global.localStorage.getItem("ff-audio:cue:"+group.id);if(group.options.some(([key])=>key===saved))selected=saved}catch{}
    cueSelection[group.id]=selected;
  }
  function getSoundCueOptions(){return cueGroups.map(group=>({...group,options:group.options.map(([v,label])=>({value:v,label}))}))}
  function getCueStyle(group){return group==="click"?getClickStyle():cueSelection[group]||"default"}
  function setCueStyle(group,style){
    if(group==="click")return setClickStyle(style);
    const config=cueGroups.find(item=>item.id===group);
    if(!config||!config.options.some(([key])=>key===style))return getCueStyle(group);
    cueSelection[group]=style;try{global.localStorage.setItem("ff-audio:cue:"+group,style)}catch{}return style;
  }
  function resetCueStyles(){setClickStyle("soft");for(const group of cueGroups)if(group.id!=="click")setCueStyle(group.id,"default")}
  function selectedEffect(group,base=group){
    const selection=getCueStyle(group);
    return group==="click"?"click-"+selection:selection==="default"?base:group+"-"+selection;
  }
  function makeRng(seed){let x=seed>>>0;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296*2-1}}
  function renderEffect(name) {
    const duration={"click-soft":.065,"click-crisp":.045,"click-classic":.060,tick:.06,tickAccent:.07,success:.33,error:.16,world:.54,notify:.16,notifyHigh:.26,ready:.23,duelWin:.52,duelEnd:.24,roundLoss:.17,levelUp:.28}[name]||.18;
    const out=new Float32Array(Math.ceil(duration*FX_RATE));
    const random=makeRng([...name].reduce((a,c)=>a*35+c.charCodeAt(0),71));
    // Soft, band-limited foley texture with a real attack and fading tail.
    function brush(at,len,amp,color){
      const offset=Math.floor(at*FX_RATE),count=Math.min(out.length-offset,Math.floor(len*FX_RATE));let body=0,slow=0;
      for(let i=0;i<count;i++){
        const t=i/FX_RATE,phase=i/Math.max(1,count-1),r=random();
        body+=color*(r-body);slow+=.035*(body-slow);
        const envelope=Math.pow(Math.sin(Math.PI*phase),1.8)*Math.exp(-1.9*phase);
        out[offset+i]+=(body-slow)*envelope*amp;
      }
    }
    // One struck glass/felt resonance; no stock electronic pitch sweeps/jingles.
    function glint(at,freq,amp,decay){
      const offset=Math.floor(at*FX_RATE);for(let i=offset;i<out.length;i++){
        const t=(i-offset)/FX_RATE, attack=Math.min(1,t/.012);
        const shape=.79*Math.sin(2*Math.PI*freq*t)*Math.exp(-decay*t)
          +.15*Math.sin(2*Math.PI*freq*2.01*t)*Math.exp(-decay*2.3*t)
          +.06*Math.sin(2*Math.PI*freq*3.73*t)*Math.exp(-decay*4.4*t);
        out[i]+=shape*amp*attack;
      }
    }
    function softImpact(at,freq,amp){
      const offset=Math.floor(at*FX_RATE);for(let i=offset;i<out.length;i++){
        const t=(i-offset)/FX_RATE;if(t>.25)break;
        out[i]+=Math.sin(2*Math.PI*(freq*t+3*(1-Math.exp(-t*38))/38))*Math.min(1,t/.009)*Math.exp(-t*40)*amp
      }
    }
    switch(name){
      case "click-soft":case "click-crisp":case "click-classic":brush(0,.038,.18,.33);softImpact(.003,185,.075);break;
      case "tick":case "tickAccent":brush(0,.034,.12,.35);softImpact(.005,205,.035);break;
      case "success":brush(0,.075,.15,.40);glint(.018,440,.105,16);break;
      case "error":brush(0,.13,.42,.22);softImpact(.01,122,.045);break;
      case "world":brush(0,.27,.24,.38);softImpact(.065,130,.07);glint(.09,392,.105,10.5);glint(.095,587.33,.042,13);break;
      case "notify":brush(0,.08,.15,.30);softImpact(.01,240,.052);break;
      case "notifyHigh":brush(0,.12,.20,.35);glint(.025,490,.065,19);break;
      case "ready":brush(0,.18,.30,.23);softImpact(.08,125,.055);break;
      case "duelWin":brush(0,.25,.30,.34);softImpact(.055,146,.075);glint(.09,493.88,.105,10.5);glint(.09,740,.035,15);break;
      case "duelEnd":brush(0,.20,.24,.27);softImpact(.03,180,.055);break;
      case "roundLoss":brush(0,.145,.32,.22);softImpact(.015,112,.045);break;
      case "levelUp":brush(0,.10,.18,.36);glint(.035,465,.085,18);break;
    }
    const fade=Math.max(1,Math.floor(FX_RATE*.035));
    for(let i=0;i<out.length;i++){const tail=Math.min(1,(out.length-i)/fade);out[i]=Math.tanh(out[i])*tail}
    return out;
  }
  function getRawEffectSamples(name){
    if(!effectNames.includes(name))return new Float32Array(1);
    if(!effectSamples[name]){
      const encoded=global.FFInterfaceSoundPCM?.[name];
      if(encoded&&typeof global.atob==="function"){
        try {const bytes=global.atob(encoded),samples=new Float32Array(bytes.length/2);
          for(let i=0;i<samples.length;i++){const value=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);samples[i]=(value>=32768?value-65536:value)/32768}
          effectSamples[name]=samples;
        }catch{}
      }
      if(!effectSamples[name])effectSamples[name]=renderEffect(variantBase[name]||name);
    }return effectSamples[name];
  }
  function playEffect(name) {
    if(muted||!effectsEnabled||volume<=0||!effectNames.includes(name))return;
    const ctx=getAudioContext();if(!ctx||!effectsBus)return;
    if(ctx.state!=="running"&&typeof ctx.resume==="function")ctx.resume().catch(()=>{});
    let buffer=effectBuffers[name];
    if(!buffer){
      const samples=getRawEffectSamples(name);
      buffer=ctx.createBuffer(1,samples.length,FX_RATE);
      if(typeof buffer.copyToChannel==="function")buffer.copyToChannel(samples,0);else buffer.getChannelData(0).set(samples);
      effectBuffers[name]=buffer;
    }
    const source=ctx.createBufferSource();source.buffer=buffer;source.connect(effectsBus);source.start(ctx.currentTime);
    source.onended=()=>{try{source.disconnect()}catch{}};
    return source;
  }
  let previewSource=null;
  function previewSoundCue(group){
    if(!cueGroups.some(item=>item.id===group))return;
    if(previewSource){try{previewSource.stop()}catch{}previewSource=null}
    previewSource=playEffect(selectedEffect(group))||null;
  }
  let lastClickAt=-1;
  function playClick(){
    if(muted||!effectsEnabled||volume<=0)return;
    const now=typeof global.performance?.now==="function"?global.performance.now():Date.now();
    if(lastClickAt>=0&&now-lastClickAt<45)return;
    lastClickAt=now;playEffect(selectedEffect("click"));
  }
  function playTick(accent=false){playEffect(selectedEffect("tick",accent?"tickAccent":"tick"))}
  function playSuccess(){playEffect(selectedEffect("success"))}
  function playError(){playEffect(selectedEffect("error"))}
  function playWorldComplete(){playEffect(selectedEffect("world"))}
  function playNotify(high=false){playEffect(selectedEffect("notify",high?"notifyHigh":"notify"))}
  function playDuelReady(){playEffect(selectedEffect("ready"))}
  function playDuelWin(){playEffect(selectedEffect("duelWin"))}
  function playDuelEnd(){playEffect(selectedEffect("duelEnd"))}
  function playRoundLoss(){playEffect(selectedEffect("roundLoss"))}
  function playLevelUp(){playEffect(selectedEffect("levelUp"))}

  function isMuted() {
    return muted;
  }

  function setMuted(value) {
    muted = Boolean(value);
    saveMutePreference(muted);
    refreshMasterBus();
    if (muted) {
      if (audioCtx) fadeOutActiveSource(audioCtx);
    } else {
      const ctx = getAudioContext();
      if (ctx) {
        primeSafariAudio(ctx);
        if (ctx.state !== "running" && typeof ctx.resume === "function") {
          ctx.resume().then(() => {
            if (!muted && desiredTrack) startMusic(desiredTrack, true, false);
          }).catch(() => {});
        } else if (desiredTrack) {
          startMusic(desiredTrack, true, true);
        }
      }
    }
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  function unlockOnGesture() {
    if (muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    primeSafariAudio(ctx);
    if (ctx.state !== "running" && typeof ctx.resume === "function") {
      ctx.resume().then(() => {
        if (!muted && desiredTrack && (!activeSourceNode || currentPlayingTrack !== desiredTrack)) {
          startMusic(desiredTrack, true, false);
        }
      }).catch(() => {});
    } else if (desiredTrack && (!activeSourceNode || currentPlayingTrack !== desiredTrack)) {
      startMusic(desiredTrack, true, true);
    }
  }

  function resumeExistingAudioIfVisible() {
    if (muted || !audioCtx) return;
    if (audioCtx.state !== "running" && typeof audioCtx.resume === "function") {
      audioCtx.resume().then(() => {
        if (!muted && desiredTrack && (!activeSourceNode || currentPlayingTrack !== desiredTrack)) {
          startMusic(desiredTrack, true, false);
        }
      }).catch(() => {});
    }
  }

  if (typeof global.addEventListener === "function") {
    ["click", "touchend", "mouseup", "keydown"].forEach((evtName) => {
      global.addEventListener(evtName, unlockOnGesture, { capture: true, passive: true });
    });
    global.addEventListener("focus", resumeExistingAudioIfVisible, { passive: true });
  }
  if (global.document && typeof global.document.addEventListener === "function") {
    // Covers the new Settings and other controls that don't already call
    // playClick. Event handlers' existing clicks are deduplicated above.
    global.document.addEventListener("click",event=>{
      const target=event.target?.closest?.("button,a[href],summary,[role=button],input[type=checkbox],input[type=radio]");
      if(target&&!target.disabled&&!target.closest(".ffs-sound-options,.ffs-cue-controls"))playClick();
    },{capture:true,passive:true});
    global.document.addEventListener("visibilitychange", () => {
      if (global.document.visibilityState === "visible") {
        resumeExistingAudioIfVisible();
      }
    });
  }

  global.FormulaQuestSound = {
    isMuted,
    isMusicEnabled:()=>musicEnabled,
    isEffectsEnabled:()=>effectsEnabled,
    setCategory,
    getVolume,
    setVolume,
    getClickStyle,
    setClickStyle,
    getSoundCueOptions,
    getCueStyle,
    setCueStyle,
    resetCueStyles,
    previewSoundCue,
    getRawEffectSamples,
    setMuted,
    toggleMuted,
    startMusic,
    stopMusic,
    getRawTrackSamples,
    playTick,
    playClick,
    playSuccess,
    playError,
    playWorldComplete,
    playNotify,
    playLevelUp,
    playDuelReady,
    playDuelWin,
    playDuelEnd,
    playRoundLoss,
  };
})(window);
