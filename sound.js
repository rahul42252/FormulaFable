(function (global) {
  const MUTE_STORAGE_KEY = "formula_quest_muted";
  const SAMPLE_RATE = 22050;

  let audioCtx = null;
  let muted = loadMutePreference();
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

    if (muted) {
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
    gain.connect(ctx.destination);
    source.start(now);

    activeSourceNode = source;
    activeTrackGainNode = gain;
    currentPlayingTrack = clean;
  }

  function stopMusic() {
    desiredTrack = null;
    fadeOutActiveSource(getAudioContext());
  }

  function playTone(freq, startOffset, duration, type = "sine", gainPeak = 0.08) {
    if (muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state !== "running" && typeof ctx.resume === "function") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playClick() {
    playTone(620, 0, 0.055, "triangle", 0.05);
  }

  function playTick(isAccent = false) {
    if (muted) return;
    const freq = isAccent ? 1280 : 960;
    playTone(freq, 0, 0.04, "triangle", isAccent ? 0.11 : 0.085);
  }

  function playSuccess() {
    playTone(523.25, 0, 0.14, "sine", 0.09); // C5
    playTone(659.25, 0.08, 0.14, "sine", 0.09); // E5
    playTone(783.99, 0.16, 0.24, "sine", 0.1); // G5
  }

  function playError() {
    playTone(329.63, 0, 0.14, "triangle", 0.08); // E4
    playTone(261.63, 0.1, 0.22, "triangle", 0.08); // C4
  }

  function playWorldComplete() {
    playTone(523.25, 0, 0.15, "sine", 0.09); // C5
    playTone(659.25, 0.09, 0.15, "sine", 0.09); // E5
    playTone(783.99, 0.18, 0.15, "sine", 0.09); // G5
    playTone(1046.5, 0.27, 0.36, "sine", 0.11); // C6
  }

  function playNotify(isHigh = false) {
    if (muted) return;
    if (isHigh) {
      playTone(659.25, 0, 0.11, "sine", 0.08);
      playTone(880, 0.09, 0.18, "sine", 0.09);
    } else {
      playTone(587.33, 0, 0.09, "sine", 0.06);
      playTone(783.99, 0.07, 0.16, "sine", 0.07);
    }
  }

  function isMuted() {
    return muted;
  }

  function setMuted(value) {
    muted = Boolean(value);
    saveMutePreference(muted);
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
    global.document.addEventListener("visibilitychange", () => {
      if (global.document.visibilityState === "visible") {
        resumeExistingAudioIfVisible();
      }
    });
  }

  global.FormulaQuestSound = {
    isMuted,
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
  };
})(window);
