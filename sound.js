(function (global) {
  const MUTE_STORAGE_KEY = "formula_quest_muted";
  let audioCtx = null;
  let muted = loadMutePreference();

  // Procedural Music State
  let desiredTrack = null; // "soothing" | "timed" | null
  let activeTrack = null;
  let musicTimerId = null;
  let musicStep = 0;
  let musicMasterGain = null;
  let musicFilter = null;

  // Original royalty-free soothing chord progression (Cmaj7 -> Am7 -> Fmaj7 -> G6)
  const SOOTHING_CHORDS = [
    [261.63, 329.63, 392.0, 493.88], // Cmaj7
    [220.0, 261.63, 329.63, 392.0],  // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 329.63], // G6
  ];
  const SOOTHING_MELODY = [
    523.25, null, 659.25, 587.33, null, 783.99, 659.25, null,
    523.25, 493.88, null, 440.0, null, 523.25, 587.33, null,
    659.25, null, 783.99, 880.0, null, 783.99, 659.25, null,
    587.33, 523.25, null, 493.88, 523.25, null, 392.0, null,
  ];

  // Fast-paced soothing rush progression for Timed Mode (Am9 -> Fmaj7 -> Cadd9 -> Gsus4)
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

  function ensureMusicBus(ctx) {
    if (!ctx) return null;
    if (!musicMasterGain || !musicFilter) {
      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = "lowpass";
      musicFilter.frequency.setValueAtTime(1600, ctx.currentTime);
      musicFilter.Q.setValueAtTime(0.6, ctx.currentTime);

      musicMasterGain = ctx.createGain();
      musicMasterGain.gain.setValueAtTime(muted ? 0.0001 : 0.7, ctx.currentTime);

      musicFilter.connect(musicMasterGain);
      musicMasterGain.connect(ctx.destination);
    }
    return { filter: musicFilter, gain: musicMasterGain };
  }

  function getAudioContext() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) {
      audioCtx = new AudioCtx();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, startOffset, duration, type = "sine", gainPeak = 0.08, destNode = null) {
    if (muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(destNode || ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  function playMusicNote(freq, attack, duration, type, peakGain) {
    if (muted) return;
    const ctx = getAudioContext();
    if (!ctx || ctx.state === "suspended") return;
    const bus = ensureMusicBus(ctx);
    if (!bus) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(bus.filter);

    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  function runMusicStep() {
    if (muted || !desiredTrack) return;
    const ctx = getAudioContext();
    if (!ctx || ctx.state === "suspended") return;

    const bus = ensureMusicBus(ctx);
    if (!bus) return;

    if (desiredTrack === "soothing") {
      bus.filter.frequency.setTargetAtTime(1450, ctx.currentTime, 0.2);
      const chordIdx = Math.floor(musicStep / 8) % SOOTHING_CHORDS.length;
      if (musicStep % 8 === 0) {
        const chord = SOOTHING_CHORDS[chordIdx];
        chord.forEach((freq) => {
          playMusicNote(freq, 0.35, 3.1, "sine", 0.016);
        });
      }
      const melNote = SOOTHING_MELODY[musicStep % SOOTHING_MELODY.length];
      if (melNote) {
        playMusicNote(melNote, 0.03, 0.85, "triangle", 0.018);
      }
    } else if (desiredTrack === "timed") {
      bus.filter.frequency.setTargetAtTime(2200, ctx.currentTime, 0.1);
      const chordIdx = Math.floor(musicStep / 8) % TIMED_CHORDS.length;
      const chord = TIMED_CHORDS[chordIdx];
      // Warm rhythmic bass on beat 0 & 4
      if (musicStep % 4 === 0) {
        playMusicNote(chord[0] / 2, 0.015, 0.42, "triangle", 0.045);
      }
      // Flowing fast soothing arpeggio on every step
      const arpNote = chord[TIMED_ARP_ORDER[musicStep % TIMED_ARP_ORDER.length]];
      playMusicNote(arpNote * (musicStep % 2 === 0 ? 1 : 2), 0.012, 0.24, "sine", 0.025);
      // Soft atmospheric pad hold every 8 steps
      if (musicStep % 8 === 0) {
        chord.slice(1).forEach((f) => {
          playMusicNote(f, 0.08, 1.65, "sine", 0.011);
        });
      }
    }

    musicStep += 1;
  }

  function stopMusicLoop() {
    if (musicTimerId) {
      global.clearInterval(musicTimerId);
      musicTimerId = null;
    }
    activeTrack = null;
  }

  function startMusic(trackName) {
    const nextTrack = trackName === "timed" ? "timed" : "soothing";
    desiredTrack = nextTrack;
    if (muted) {
      stopMusicLoop();
      return;
    }

    if (activeTrack === nextTrack && musicTimerId) {
      return;
    }

    stopMusicLoop();
    activeTrack = nextTrack;
    musicStep = 0;

    const intervalMs = nextTrack === "timed" ? 210 : 410;
    runMusicStep();
    musicTimerId = global.setInterval(runMusicStep, intervalMs);
  }

  function stopMusic() {
    desiredTrack = null;
    stopMusicLoop();
  }

  function playClick() {
    playTone(620, 0, 0.055, "triangle", 0.045);
  }

  function playTick(isAccent = false) {
    if (muted) return;
    const freq = isAccent ? 1220 : 940;
    playTone(freq, 0, 0.032, "triangle", isAccent ? 0.05 : 0.038);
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
    if (audioCtx && musicMasterGain) {
      musicMasterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.7, audioCtx.currentTime, 0.05);
    }
    if (muted) {
      stopMusicLoop();
    } else if (desiredTrack) {
      startMusic(desiredTrack);
    }
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  // Resume suspended AudioContext on the player's first gesture so music starts automatically
  function unlockOnGesture() {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().then(() => {
        if (!muted && desiredTrack) {
          startMusic(desiredTrack);
        }
      }).catch(() => {});
    } else if (!muted && desiredTrack && !musicTimerId) {
      startMusic(desiredTrack);
    }
  }

  if (typeof global.addEventListener === "function") {
    ["pointerdown", "keydown", "touchstart"].forEach((evtName) => {
      global.addEventListener(evtName, unlockOnGesture, { passive: true });
    });
  }

  global.FormulaQuestSound = {
    isMuted,
    setMuted,
    toggleMuted,
    startMusic,
    stopMusic,
    playTick,
    playClick,
    playSuccess,
    playError,
    playWorldComplete,
  };
})(window);
