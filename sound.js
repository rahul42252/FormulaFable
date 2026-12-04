(function (global) {
  const MUTE_STORAGE_KEY = "formula_quest_muted";
  const SAMPLE_RATE = 22050;

  let audioCtx = null;
  let muted = loadMutePreference();
  let desiredTrack = null; // "soothing" | "timed" | null
  let activeTrack = null;
  let trackAudioEls = {};
  let fallbackMusicTimer = null;
  let fallbackStep = 0;

  // Track 1: Soothing royalty-free felt-piano & ambient pad (Cmaj7 -> Am7 -> Fmaj7 -> G6, 8s loop)
  const SOOTHING_CHORDS = [
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 329.63], // G6
  ];
  const SOOTHING_MELODY = [
    523.25, 0, 659.25, 587.33, 0, 783.99, 659.25, 0,
    523.25, 493.88, 0, 440.0, 0, 523.25, 587.33, 0,
    659.25, 0, 783.99, 880.0, 0, 783.99, 659.25, 0,
    587.33, 523.25, 0, 493.88, 523.25, 0, 392.0, 0,
  ];

  // Track 2: Fast-paced soothing rush for Timed Mode (Am9 -> Fmaj7 -> Cadd9 -> Gsus4, 6.4s loop)
  const TIMED_CHORDS = [
    [220.0, 261.63, 329.63, 493.88], // Am9
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [261.63, 329.63, 392.0, 587.33], // Cadd9
    [196.0, 261.63, 293.66, 392.0],  // Gsus4
  ];
  const TIMED_ARP_ORDER = [0, 1, 2, 3, 2, 1, 3, 2];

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

  function addWrappedVoice(buf, startSec, durSec, freq, amp, style) {
    if (!freq || freq <= 0) return;
    const total = buf.length;
    const startSample = Math.floor(startSec * SAMPLE_RATE);
    const lenSamples = Math.floor(durSec * SAMPLE_RATE);
    const attackSamples = Math.max(1, Math.floor((style === "pad" ? 0.18 : 0.015) * SAMPLE_RATE));
    const fadeOutSamples = Math.max(1, Math.floor(0.035 * SAMPLE_RATE));
    const decayRate = style === "pad" ? 0.65 : 3.4;

    for (let i = 0; i < lenSamples; i += 1) {
      const t = i / SAMPLE_RATE;
      let env = Math.exp(-decayRate * t);
      if (i < attackSamples) {
        env *= i / attackSamples;
      }
      if (i > lenSamples - fadeOutSamples) {
        env *= (lenSamples - i) / fadeOutSamples;
      }

      const w = 2 * Math.PI * freq * t;
      let sample;
      if (style === "pad") {
        sample = 0.72 * Math.sin(w) + 0.2 * Math.sin(w * 2) + 0.08 * Math.sin(w * 3);
      } else {
        sample =
          0.65 * Math.sin(w) +
          0.26 * Math.sin(w * 2) * Math.exp(-3.5 * t) +
          0.09 * Math.sin(w * 3) * Math.exp(-7 * t);
      }

      const idx = (startSample + i) % total;
      buf[idx] += sample * amp * env;
    }
  }

  function encodeFloatToWavBuffer(floatSamples) {
    let peak = 0;
    for (let i = 0; i < floatSamples.length; i += 1) {
      const a = Math.abs(floatSamples[i]);
      if (a > peak) peak = a;
    }
    const norm = peak > 0 ? 0.78 / peak : 1;

    const dataSize = floatSamples.length * 2;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeAscii = (offset, text) => {
      for (let i = 0; i < text.length; i += 1) {
        view.setUint8(offset + i, text.charCodeAt(i));
      }
    };

    writeAscii(0, "RIFF");
    view.setUint32(4, 36 + dataSize, true);
    writeAscii(8, "WAVE");
    writeAscii(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeAscii(36, "data");
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let i = 0; i < floatSamples.length; i += 1) {
      const clamped = Math.max(-1, Math.min(1, floatSamples[i] * norm));
      view.setInt16(offset, Math.round(clamped * 32767), true);
      offset += 2;
    }

    return buffer;
  }

  function buildSoothingTrackBuffer() {
    const loopSec = 12.8;
    const buf = new Float32Array(Math.floor(loopSec * SAMPLE_RATE));
    const barSec = loopSec / 4; // 3.2s per chord
    const stepSec = barSec / 8; // 0.4s per melody step

    SOOTHING_CHORDS.forEach((chord, cIdx) => {
      const t0 = cIdx * barSec;
      addWrappedVoice(buf, t0, barSec + 0.5, chord[0] / 2, 0.36, "pad");
      chord.forEach((freq) => {
        addWrappedVoice(buf, t0, barSec + 0.45, freq, 0.22, "pad");
      });
    });

    SOOTHING_MELODY.forEach((freq, idx) => {
      if (freq > 0) {
        addWrappedVoice(buf, idx * stepSec, 0.95, freq, 0.34, "bell");
      }
    });

    return encodeFloatToWavBuffer(buf);
  }

  function buildTimedTrackBuffer() {
    const loopSec = 6.4;
    const buf = new Float32Array(Math.floor(loopSec * SAMPLE_RATE));
    const barSec = loopSec / 4; // 1.6s per chord
    const stepSec = barSec / 8; // 0.2s fast 150 BPM eighth-notes

    TIMED_CHORDS.forEach((chord, cIdx) => {
      const t0 = cIdx * barSec;
      chord.slice(0, 3).forEach((freq) => {
        addWrappedVoice(buf, t0, barSec + 0.15, freq, 0.14, "pad");
      });
      for (let s = 0; s < 8; s += 1) {
        const st = t0 + s * stepSec;
        if (s % 2 === 0) {
          addWrappedVoice(buf, st, 0.32, chord[0] / 2, 0.42, "bell");
        }
        const arpFreq = chord[TIMED_ARP_ORDER[s]] * (s % 2 === 0 ? 1 : 2);
        addWrappedVoice(buf, st, 0.24, arpFreq, 0.3, "bell");
      }
    });

    return encodeFloatToWavBuffer(buf);
  }

  function createAudioElementForTrack(trackName) {
    if (trackAudioEls[trackName]) return trackAudioEls[trackName];
    if (
      typeof global.Audio !== "function" ||
      typeof global.Blob !== "function" ||
      !global.URL ||
      typeof global.URL.createObjectURL !== "function"
    ) {
      return null;
    }

    try {
      const wavBuf = trackName === "timed" ? buildTimedTrackBuffer() : buildSoothingTrackBuffer();
      const blob = new global.Blob([wavBuf], { type: "audio/wav" });
      const url = global.URL.createObjectURL(blob);
      const audio = new global.Audio(url);
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = trackName === "timed" ? 0.44 : 0.48;
      trackAudioEls[trackName] = audio;
      return audio;
    } catch {
      return null;
    }
  }

  function pauseAllAudioElements() {
    Object.values(trackAudioEls).forEach((el) => {
      if (el && typeof el.pause === "function" && !el.paused) {
        try {
          el.pause();
        } catch {
          // Ignore pause errors
        }
      }
    });
  }

  function getAudioContext() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    return audioCtx;
  }

  function playTone(freq, startOffset, duration, type = "sine", gainPeak = 0.08) {
    if (muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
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

  function runFallbackWebAudioStep(trackName) {
    if (muted || desiredTrack !== trackName) return;
    const ctx = getAudioContext();
    if (!ctx || ctx.state === "suspended") return;
    if (trackName === "soothing") {
      const chord = SOOTHING_CHORDS[Math.floor(fallbackStep / 8) % SOOTHING_CHORDS.length];
      if (fallbackStep % 8 === 0) {
        chord.forEach((f) => playTone(f, 0, 2.8, "sine", 0.035));
      }
      const m = SOOTHING_MELODY[fallbackStep % SOOTHING_MELODY.length];
      if (m > 0) playTone(m, 0, 0.75, "triangle", 0.05);
    } else {
      const chord = TIMED_CHORDS[Math.floor(fallbackStep / 8) % TIMED_CHORDS.length];
      const f = chord[TIMED_ARP_ORDER[fallbackStep % TIMED_ARP_ORDER.length]];
      playTone(f, 0, 0.19, "triangle", 0.06);
    }
    fallbackStep += 1;
  }

  function stopMusicLoop() {
    pauseAllAudioElements();
    if (fallbackMusicTimer) {
      global.clearInterval(fallbackMusicTimer);
      fallbackMusicTimer = null;
    }
    activeTrack = null;
  }

  function startMusic(trackName, forceRestart = false) {
    const nextTrack = trackName === "timed" ? "timed" : "soothing";
    desiredTrack = nextTrack;
    if (muted) {
      stopMusicLoop();
      return;
    }

    const audioEl = createAudioElementForTrack(nextTrack);
    if (audioEl) {
      if (activeTrack !== nextTrack || audioEl.paused || forceRestart) {
        pauseAllAudioElements();
        if (forceRestart && audioEl.paused) {
          try {
            audioEl.currentTime = 0;
          } catch {
            // Ignore seek errors
          }
        }
        activeTrack = nextTrack;
        const p = audioEl.play();
        if (p && typeof p.catch === "function") {
          p.catch(() => {
            // Will resume on first user interaction via unlockOnGesture
          });
        }
      }
      return;
    }

    // Headless / WebAudio-only fallback (used in mocked tests without HTMLAudioElement)
    if (!forceRestart && activeTrack === nextTrack && fallbackMusicTimer) return;
    stopMusicLoop();
    activeTrack = nextTrack;
    fallbackStep = 0;
    const ms = nextTrack === "timed" ? 195 : 410;
    runFallbackWebAudioStep(nextTrack);
    fallbackMusicTimer = global.setInterval(() => runFallbackWebAudioStep(nextTrack), ms);
  }

  function stopMusic() {
    desiredTrack = null;
    stopMusicLoop();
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

  function isMuted() {
    return muted;
  }

  function setMuted(value) {
    muted = Boolean(value);
    saveMutePreference(muted);
    if (muted) {
      stopMusicLoop();
    } else {
      const ctx = getAudioContext();
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      if (desiredTrack) {
        startMusic(desiredTrack, true);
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
    if (ctx && ctx.state === "suspended") {
      ctx.resume().then(() => {
        if (!muted && desiredTrack && !trackAudioEls[desiredTrack]) {
          startMusic(desiredTrack, true);
        }
      }).catch(() => {});
    }

    if (desiredTrack) {
      const el = createAudioElementForTrack(desiredTrack);
      if (el && el.paused) {
        const p = el.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else if (!el && fallbackMusicTimer === null) {
        startMusic(desiredTrack, true);
      }
    }
  }

  if (typeof global.addEventListener === "function") {
    ["pointerdown", "click", "touchend", "keydown"].forEach((evtName) => {
      global.addEventListener(evtName, unlockOnGesture, { passive: true });
    });
  }

  global.FormulaQuestSound = {
    isMuted,
    setMuted,
    toggleMuted,
    startMusic,
    stopMusic,
    buildSoothingTrackBuffer,
    buildTimedTrackBuffer,
    playTick,
    playClick,
    playSuccess,
    playError,
    playWorldComplete,
  };
})(window);
