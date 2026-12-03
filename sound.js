(function (global) {
  const MUTE_STORAGE_KEY = "formula_quest_muted";
  let audioCtx = null;
  let muted = loadMutePreference();

  function loadMutePreference() {
    try {
      return window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  }

  function saveMutePreference(value) {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, value ? "true" : "false");
    } catch {
      // Ignore storage errors
    }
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

  function playTone(freq, startOffset, duration, type = "sine", gainPeak = 0.08) {
    if (muted) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playClick() {
    playTone(620, 0, 0.055, "triangle", 0.045);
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
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  global.FormulaQuestSound = {
    isMuted,
    setMuted,
    toggleMuted,
    playClick,
    playSuccess,
    playError,
    playWorldComplete,
  };
})(window);
