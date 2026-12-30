const COLUMNS = ["A", "B", "C", "D", "E", "F"];
const ROW_COUNT = 10;
const BASE_LEVEL_POINTS = 100;
const HINT_PENALTY = 20;
const GUEST_WORLD_LIMIT = 3; // Worlds 1–3, including their repair levels, are playable before sign-in.

const remoteConfig = {
  maintenanceMode: false,
  maintenanceMessage: "Formula Fable is undergoing quick maintenance. Please check back in a few minutes.",
  announcementBanner: "",
  announcementTone: "info",
  features: {
    campaign: true,
    practice: true,
    dailyChallenge: true,
    timedMode: true,
    multiplayerDuel: true,
    friends: true,
    globalChat: true,
    leaderboard: true,
    autocomplete: true,
    sound: true,
    requireLoginForWorld3: true, // Legacy persisted flag name; now gates World 4 onward.
  },
  rules: {
    baseLevelPoints: 100,
    hintPenalty: 20,
    maxSpeedBonus: 50,
    speedDecayPerSec: 1.5,
    duelInviteExpirySec: 120,
    defaultDuelRounds: 5,
    unlockAllWorlds: false,
  },
  disabledWorlds: [],
  levelOverrides: {},
  customPracticeScenarios: {},
  dailyOverride: null,
  weekendEvent: {
    scheduleMode: "auto_weekend",
    title: "Weekend Sprint",
    featuredWorldNumber: 0,
    multiplier: 2,
    bonusOnDailyChallenge: true,
    bonusOnFeaturedWorld: true,
    bonusOnTimedSprint: true,
    startsAt: "",
    endsAt: "",
  },
};
let injectedPracticeCountByFn = new Map();
const ANNOUNCEMENT_DISMISSED_KEY = "ff-announcement-dismissed-v1";
let dismissedAnnouncement = "";
try { dismissedAnnouncement = localStorage.getItem(ANNOUNCEMENT_DISMISSED_KEY) || ""; } catch {}

function getBaseLevelPoints() {
  return Math.max(10, Number(remoteConfig.rules && remoteConfig.rules.baseLevelPoints) || BASE_LEVEL_POINTS);
}

function getHintPenalty() {
  const val = remoteConfig.rules ? Number(remoteConfig.rules.hintPenalty) : HINT_PENALTY;
  return Number.isFinite(val) && val >= 0 ? val : HINT_PENALTY;
}

function applyRemoteConfig(raw) {
  if (!raw || typeof raw !== "object") return;
  remoteConfig.maintenanceMode = Boolean(raw.maintenanceMode);
  remoteConfig.maintenanceMessage =
    typeof raw.maintenanceMessage === "string" && raw.maintenanceMessage.trim()
      ? raw.maintenanceMessage.trim()
      : "Formula Fable is undergoing quick maintenance. Please check back in a few minutes.";
  remoteConfig.announcementBanner = typeof raw.announcementBanner === "string" ? raw.announcementBanner.trim() : "";
  remoteConfig.announcementTone = typeof raw.announcementTone === "string" ? raw.announcementTone : "info";
  remoteConfig.features = { ...remoteConfig.features, ...(raw.features || {}) };
  remoteConfig.rules = { ...remoteConfig.rules, ...(raw.rules || {}) };
  remoteConfig.disabledWorlds = Array.isArray(raw.disabledWorlds) ? raw.disabledWorlds.map(Number) : [];
  remoteConfig.levelOverrides = raw.levelOverrides && typeof raw.levelOverrides === "object" ? raw.levelOverrides : {};
  remoteConfig.customPracticeScenarios =
    raw.customPracticeScenarios && typeof raw.customPracticeScenarios === "object" ? raw.customPracticeScenarios : {};
  remoteConfig.dailyOverride = raw.dailyOverride && typeof raw.dailyOverride === "object" ? raw.dailyOverride : null;
  remoteConfig.weekendEvent = {
    ...remoteConfig.weekendEvent,
    ...(raw.weekendEvent && typeof raw.weekendEvent === "object" ? raw.weekendEvent : {}),
  };

  // Merge custom practice scenarios into OFFLINE_BANK cleanly without duplicating across updates
  injectedPracticeCountByFn.forEach((count, fn) => {
    if (Array.isArray(OFFLINE_BANK[fn]) && count > 0) {
      OFFLINE_BANK[fn].splice(0, count);
    }
  });
  injectedPracticeCountByFn.clear();
  Object.entries(remoteConfig.customPracticeScenarios).forEach(([fn, list]) => {
    const cleanFn = String(fn || "").trim().toUpperCase();
    if (!cleanFn || !Array.isArray(list) || !list.length) return;
    if (!Array.isArray(OFFLINE_BANK[cleanFn])) OFFLINE_BANK[cleanFn] = [];
    const valid = list.filter((s) => s && s.targetCell && s.cells && s.solution);
    if (valid.length) {
      OFFLINE_BANK[cleanFn].unshift(...valid);
      injectedPracticeCountByFn.set(cleanFn, valid.length);
    }
  });

  // Keep important notices compact and dismissible. Dismissal applies only
  // to the current message/tone; a different announcement is shown normally.
  const bar = document.getElementById("remote-announcement-bar");
  const announcementText = document.getElementById("remote-announcement-text");
  const announcementDismiss = document.getElementById("remote-announcement-dismiss");
  if (bar && announcementText && announcementDismiss) {
    const message = remoteConfig.announcementBanner;
    const tone = ["warning", "success"].includes(remoteConfig.announcementTone)
      ? remoteConfig.announcementTone : "info";
    const key = message ? JSON.stringify([tone, message]) : "";
    announcementText.textContent = message;
    bar.className = "remote-announcement-bar" + (tone === "info" ? "" : " remote-announcement-bar--" + tone);
    bar.hidden = !message || key === dismissedAnnouncement;
    announcementDismiss.onclick = () => {
      if (!message) return;
      dismissedAnnouncement = key;
      try { localStorage.setItem(ANNOUNCEMENT_DISMISSED_KEY, key); } catch {}
      bar.hidden = true;
    };
  }

  const maintOverlay = document.getElementById("maintenance-overlay");
  const maintMsg = document.getElementById("maintenance-message");
  if (maintOverlay) {
    if (maintMsg) maintMsg.textContent = remoteConfig.maintenanceMessage;
    maintOverlay.hidden = !remoteConfig.maintenanceMode;
  }

  // Feature toggles across screens
  const f = remoteConfig.features;
  const setHidden = (id, shouldHide) => {
    const el = document.getElementById(id);
    if (el) el.hidden = Boolean(shouldHide);
  };
  setHidden("play-btn", f.campaign === false);
  setHidden("start-practice-btn", f.practice === false);
  setHidden("map-practice-btn", f.practice === false);
  setHidden("daily-challenge-btn", f.dailyChallenge === false);
  setHidden("map-timed-btn", f.timedMode === false);
  setHidden("lb-timed-btn", f.timedMode === false);
  setHidden("start-multiplayer-btn", f.multiplayerDuel === false);
  setHidden("map-multiplayer-btn", f.multiplayerDuel === false);
  setHidden("home-online-btn", f.multiplayerDuel === false);
  setHidden("map-leaderboard-btn", f.leaderboard === false);
  if (typeof window.__syncChatAuthVisibility === "function") {
    window.__syncChatAuthVisibility();
  } else {
    setHidden("chat-fab", true);
    setHidden("chat-signin-fab", f.globalChat === false);
  }
  if (f.globalChat === false) {
    const cd = document.getElementById("chat-drawer");
    if (cd) cd.hidden = true;
  }
  const mpRounds = document.getElementById("mp-rounds-select");
  if (mpRounds && remoteConfig.rules.defaultDuelRounds) {
    mpRounds.value = String(remoteConfig.rules.defaultDuelRounds);
  }
  const CloudLB = window.FormulaQuestCloudLB;
  const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
  document.querySelectorAll(".js-friends-open-btn").forEach((btn) => {
    btn.hidden = !user || f.friends === false;
  });
  const fsEl = document.getElementById("friends-screen");
  if (fsEl && currentScreenEl === fsEl && (!user || f.friends === false)) {
    switchScreen(startScreen);
  }

  if (typeof renderWorldMap === "function") renderWorldMap();
  if (typeof updateAssistControls === "function") updateAssistControls();
  if (typeof updateStartResumeButton === "function") updateStartResumeButton();
  if (typeof renderWeekendEventUI === "function") renderWeekendEventUI();
}

function getIsoWeekKey(dateObj) {
  const d = new Date(Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  return { year: d.getUTCFullYear(), week: weekNo, key: `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}` };
}

function formatWeekendCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return days > 0 ? `${days}d ${pad(hours)}h ${pad(mins)}m ${pad(secs)}s` : `${pad(hours)}h ${pad(mins)}m ${pad(secs)}s`;
}

function getWeekendEventState(nowMs = Date.now()) {
  const cfg = remoteConfig.weekendEvent || {};
  const scheduleMode = cfg.scheduleMode || "auto_weekend";
  const multiplier = Math.max(1, Number(cfg.multiplier) || 2);
  const title = (typeof cfg.title === "string" && cfg.title.trim()) || "Weekend Sprint";
  const bonusOnDailyChallenge = cfg.bonusOnDailyChallenge !== false;
  const bonusOnFeaturedWorld = cfg.bonusOnFeaturedWorld !== false;
  const bonusOnTimedSprint = cfg.bonusOnTimedSprint !== false;

  const nowDate = new Date(nowMs);
  const isoInfo = getIsoWeekKey(nowDate);
  const disabledSet = new Set(remoteConfig.disabledWorlds || []);
  const enabledWorlds = WORLDS.filter((w) => !disabledSet.has(w.worldNumber));
  let featuredWorld = null;
  const explicitNum = Number(cfg.featuredWorldNumber) || 0;
  if (explicitNum > 0) {
    featuredWorld = WORLDS.find((w) => w.worldNumber === explicitNum && !disabledSet.has(w.worldNumber)) || null;
  } else if (enabledWorlds.length > 0) {
    featuredWorld = enabledWorlds[(isoInfo.week - 1) % enabledWorlds.length];
  }

  let isLive = false;
  let isUpcoming = false;
  let startsAtMs = null;
  let endsAtMs = null;
  let eventKey = isoInfo.key;

  if (scheduleMode === "always_on") {
    isLive = true;
    const d = new Date(nowMs);
    const daysToSun = (7 - d.getDay()) % 7;
    const sunEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + daysToSun, 23, 59, 59, 999);
    endsAtMs = sunEnd.getTime();
  } else if (scheduleMode === "custom") {
    const sMs = cfg.startsAt ? Date.parse(cfg.startsAt) : NaN;
    const eMs = cfg.endsAt ? Date.parse(cfg.endsAt) : NaN;
    if (Number.isFinite(eMs)) {
      const effectiveStart = Number.isFinite(sMs) ? sMs : nowMs;
      startsAtMs = effectiveStart;
      endsAtMs = eMs;
      eventKey = `custom-${new Date(effectiveStart).toISOString().slice(0, 10)}`;
      if (nowMs >= effectiveStart && nowMs <= eMs) {
        isLive = true;
      } else if (nowMs < effectiveStart) {
        isUpcoming = true;
      }
    }
  } else if (scheduleMode === "auto_weekend") {
    const d = new Date(nowMs);
    const day = d.getDay(); // 0=Sun..6=Sat
    let friOffset = 5 - day;
    if (day === 0) friOffset = -2; // Sunday -> Friday of this weekend
    if (day === 6) friOffset = -1; // Saturday -> Friday of this weekend
    const friStart = new Date(d.getFullYear(), d.getMonth(), d.getDate() + friOffset, 17, 0, 0, 0);
    const sunEnd = new Date(friStart.getFullYear(), friStart.getMonth(), friStart.getDate() + 2, 23, 59, 59, 999);
    startsAtMs = friStart.getTime();
    endsAtMs = sunEnd.getTime();
    if (nowMs >= startsAtMs && nowMs <= endsAtMs) {
      isLive = true;
    } else if (nowMs < startsAtMs) {
      isUpcoming = true;
    } else {
      // Next week's Friday
      const nextFri = new Date(friStart.getFullYear(), friStart.getMonth(), friStart.getDate() + 7, 17, 0, 0, 0);
      startsAtMs = nextFri.getTime();
      endsAtMs = new Date(nextFri.getFullYear(), nextFri.getMonth(), nextFri.getDate() + 2, 23, 59, 59, 999).getTime();
      isUpcoming = true;
    }
  }

  const remainingMs = isLive && endsAtMs ? Math.max(0, endsAtMs - nowMs) : isUpcoming && startsAtMs ? Math.max(0, startsAtMs - nowMs) : 0;
  return {
    scheduleMode,
    isVisible: scheduleMode !== "off" && (isLive || isUpcoming),
    isLive,
    isUpcoming,
    title,
    multiplier,
    featuredWorldNumber: featuredWorld ? featuredWorld.worldNumber : 0,
    featuredWorldTitle: featuredWorld ? featuredWorld.title : "",
    bonusOnDailyChallenge,
    bonusOnFeaturedWorld,
    bonusOnTimedSprint,
    startsAtMs,
    endsAtMs,
    remainingMs,
    eventKey,
  };
}

let weekendTickerId = null;
let lastWeekendLiveFlag = null;

function renderWeekendEventUI() {
  const ev = getWeekendEventState();
  const card = document.getElementById("weekend-event-card");
  const badge = document.getElementById("weekend-event-badge");
  const multEl = document.getElementById("weekend-event-mult");
  const titleEl = document.getElementById("weekend-event-title");
  const subEl = document.getElementById("weekend-event-subtitle");
  const timerEl = document.getElementById("weekend-event-timer");
  const actionsEl = document.getElementById("weekend-event-actions");
  const playSprintBtn = document.getElementById("weekend-sprint-play-btn");

  const mapBanner = document.getElementById("map-weekend-banner");
  const mapTitleEl = document.getElementById("map-weekend-title");
  const mapDescEl = document.getElementById("map-weekend-desc");
  const mapTimerEl = document.getElementById("map-weekend-timer");

  if (lastWeekendLiveFlag !== null && lastWeekendLiveFlag !== ev.isLive) {
    lastWeekendLiveFlag = ev.isLive;
    if (typeof renderWorldMap === "function") renderWorldMap();
  } else {
    lastWeekendLiveFlag = ev.isLive;
  }

  const multLabel = `${ev.multiplier}x PTS`;
  const parts = [];
  if (ev.bonusOnFeaturedWorld && ev.featuredWorldNumber > 0) {
    parts.push(`World ${ev.featuredWorldNumber}: ${ev.featuredWorldTitle}`);
  }
  if (ev.bonusOnDailyChallenge) parts.push(`${ev.multiplier}x Daily Streak`);
  if (ev.bonusOnTimedSprint) parts.push(`${ev.multiplier}x Timed Sprint`);
  const summaryText = parts.join(" · ") || "Bonus Live Leaderboard Event";

  if (card) {
    card.hidden = !ev.isVisible;
    card.classList.toggle("weekend-event-card--upcoming", ev.isUpcoming);
    if (ev.isVisible) {
      if (badge) badge.textContent = ev.isLive ? "🔥 LIVE WEEKEND EVENT" : "⏳ NEXT WEEKEND EVENT";
      if (multEl) multEl.textContent = `⚡ ${multLabel}`;
      if (titleEl) titleEl.textContent = ev.title;
      if (subEl) subEl.textContent = summaryText;
      if (timerEl) {
        timerEl.textContent = `${ev.isLive ? "Ends in" : "Starts in"} ${formatWeekendCountdown(ev.remainingMs)}`;
      }
      if (actionsEl) actionsEl.hidden = !ev.isLive;
      if (playSprintBtn && ev.isLive) {
        playSprintBtn.textContent =
          ev.bonusOnFeaturedWorld && ev.featuredWorldNumber > 0
            ? `⚡ Play World ${ev.featuredWorldNumber} (${ev.multiplier}x)`
            : `⚡ Play Timed Sprint (${ev.multiplier}x)`;
      }
    }
  }

  if (mapBanner) {
    mapBanner.hidden = !ev.isLive;
    if (ev.isLive) {
      if (mapTitleEl) mapTitleEl.textContent = `🔥 ${ev.title} Live · ${ev.multiplier}x Points`;
      if (mapDescEl) mapDescEl.textContent = summaryText;
      if (mapTimerEl) mapTimerEl.textContent = `Ends in ${formatWeekendCountdown(ev.remainingMs)}`;
    }
  }
}

function updateWeekendCountdownOnly() {
  if (document.hidden) return;
  const ev = getWeekendEventState();
  if (!ev.isVisible) return;
  if (lastWeekendLiveFlag !== ev.isLive) {
    renderWeekendEventUI();
    updateStartExtrasUI();
    return;
  }
  const timerText = `${ev.isLive ? "Ends in" : "Starts in"} ${formatWeekendCountdown(ev.remainingMs)}`;
  const timerEl = document.getElementById("weekend-event-timer");
  const mapTimerEl = document.getElementById("map-weekend-timer");
  if (timerEl) timerEl.textContent = timerText;
  if (mapTimerEl) mapTimerEl.textContent = timerText;
}

function startWeekendEventTicker() {
  if (weekendTickerId) return;
  weekendTickerId = window.setInterval(updateWeekendCountdownOnly, 1000);
}

function submitWeekendLeaderboardDelta(addedPoints, streak, creditKey = "") {
  const ev = getWeekendEventState();
  if (!ev.isLive || !Extras || typeof Extras.addWeekendScoreDelta !== "function" || addedPoints <= 0) return;
  const updated = Extras.addWeekendScoreDelta(ev.eventKey, addedPoints, streak, playerProfile.playerName, creditKey);
  if (updated && updated.alreadyCredited) return;
  const CloudLB = window.FormulaQuestCloudLB;
  if (isPlayerLoggedIn() && CloudLB && CloudLB.isConfigured()) {
    CloudLB.submitScore({
      name: playerProfile.playerName,
      mode: "Weekend Sprint",
      score: updated.score,
      timeSec: null,
      streak: updated.bestStreak,
      eventKey: ev.eventKey,
    });
  }
}
const STORAGE_KEY = "formula_quest_state_v2";
const LEGACY_STORAGE_KEY = "formula_quest_progress_v1";
const PRACTICE_BANK_STORAGE = "formula_quest_practice_bank_v1";
const PRACTICE_SEEN_STORAGE = "formula_quest_practice_seen_v1";

const WORLDS = window.FORMULA_QUEST_WORLDS || [];
const nativePerformanceMode = Boolean(window.Capacitor?.isNativePlatform?.());
const OFFLINE_BANK = initOfflinePracticeBank();
const GeminiClient = window.FormulaQuestGemini;
const SoundFX = window.FormulaQuestSound;

const BADGES = [
  {
    id: "first-formula",
    name: "First Formula",
    icon: "🌱",
    description: "Solve your first Excel formula challenge.",
  },
  {
    id: "world-1-fundamentals",
    name: "Fundamentals Pro",
    icon: "📊",
    description: "Complete all 5 levels in World 1.",
  },
  {
    id: "if-master",
    name: "IF Master",
    icon: "🧠",
    description: "Complete World 2: Logic & Conditions.",
  },
  {
    id: "lookup-legend",
    name: "Lookup Legend",
    icon: "🔎",
    description: "Complete World 3: Lookup & Text Tools.",
  },
  {
    id: "analytics-ace",
    name: "Analytics Ace",
    icon: "📈",
    description: "Complete World 4: Business Analytics.",
  },
  {
    id: "data-cleaner",
    name: "Data Cleaner",
    icon: "🧹",
    description: "Complete World 5: Data Cleaning.",
  },
  {
    id: "time-lord",
    name: "Time Lord",
    icon: "⏱️",
    description: "Complete World 6: Dates & Time.",
  },
  {
    id: "analysis-architect",
    name: "Analysis Architect",
    icon: "📊",
    description: "Complete World 7: Analysis Tools.",
  },
  {
    id: "excel-grandmaster",
    name: "Excel Grandmaster",
    icon: "👑",
    description: "Complete World 8: Advanced Formulas.",
  },
  {
    id: "bug-buster",
    name: "Bug Buster",
    icon: "🛠️",
    description: "Solve 3 Fix-the-Error bonus levels.",
  },
  {
    id: "error-zero",
    name: "Error Zero",
    icon: "🛡️",
    description: "Solve the first 8 Fix-the-Error bonus levels.",
  },
  {
    id: "streak-3",
    name: "Hot Streak",
    icon: "🔥",
    description: "Answer 3 levels in a row correctly.",
  },
  {
    id: "streak-5",
    name: "Unstoppable",
    icon: "⚡",
    description: "Answer 5 levels in a row correctly.",
  },
  {
    id: "purist",
    name: "Formula Purist",
    icon: "✨",
    description: "Solve 5 levels without hints or solutions.",
  },
];

const startScreen = document.getElementById("start-screen");
const howToPlayScreen = document.getElementById("how-to-play-screen");
const worldMapScreen = document.getElementById("world-map-screen");
const gameScreen = document.getElementById("game-screen");

const playBtn = document.getElementById("play-btn");
const resumeBtn = document.getElementById("resume-btn");
const firstPlayBtn = document.createElement("button");
firstPlayBtn.id = "first-play-btn";
firstPlayBtn.type = "button";
firstPlayBtn.className = "btn btn--primary btn--lg";
firstPlayBtn.textContent = "Start first challenge";
firstPlayBtn.hidden = true;
playBtn.before(firstPlayBtn);
const startPracticeBtn = document.getElementById("start-practice-btn");
const howToPlayBtn = document.getElementById("how-to-play-btn");
const howToPlayBackBtn = document.getElementById("how-to-play-back-btn");
const guideStartBtn = document.getElementById("guide-start-btn");
const mapPracticeBtn = document.getElementById("map-practice-btn");
const mapHowToPlayBtn = document.getElementById("map-how-to-play-btn");
const gameHowToPlayBtn = document.getElementById("game-how-to-play-btn");
const mapHomeBtn = document.getElementById("map-home-btn");
const resetProgressBtn = document.getElementById("reset-progress-btn");
const worldMapBtn = document.getElementById("world-map-btn");
const muteButtons = document.querySelectorAll(".js-mute-btn");

const worldMapGrid = document.getElementById("world-map-grid");
const mapProgressText = document.getElementById("map-progress-text");
const mapProgressBar = document.getElementById("map-progress-bar");
const mapProgressFill = document.getElementById("map-progress-fill");
const mapTotalScore = document.getElementById("map-total-score");
const mapStreakText = document.getElementById("map-streak-text");
const mapBestStreak = document.getElementById("map-best-streak");
const badgesCount = document.getElementById("badges-count");
const badgesGrid = document.getElementById("badges-grid");

const worldSelect = document.getElementById("world-select");
const worldLabel = document.getElementById("world-label");
const hudLevelGroup = document.getElementById("hud-level-group");
const topbarLevel = document.getElementById("topbar-level");
const gameProgressBar = document.getElementById("game-progress-bar");
const progressFill = document.getElementById("progress-fill");
const hudStreak = document.getElementById("hud-streak");
const topbarStreak = document.getElementById("topbar-streak");
const hudScoreBox = document.getElementById("hud-score-box");
const totalScoreEl = document.getElementById("total-score");

const gridBody = document.getElementById("grid-body");
const spreadsheetGrid = document.getElementById("spreadsheet-grid");
const interactiveStage = document.getElementById("interactive-stage");
const formulaForm = document.getElementById("formula-form");
const formulaInput = document.getElementById("formula-input");
const submitBtn = document.getElementById("submit-btn");
const activeCellRef = document.getElementById("active-cell-ref");
const panelCellRef = document.getElementById("panel-cell-ref");
const targetCellRef = document.getElementById("target-cell-ref");
const taskMetaEl = document.querySelector(".task-meta");
const levelPointsBox = document.getElementById("level-points-box");
const levelPointsEl = document.getElementById("level-points");
const taskBadge = document.getElementById("task-badge");
const levelDots = document.getElementById("level-dots");
const taskTitle = document.getElementById("task-title");
const taskDescription = document.getElementById("task-description");

const practiceControls = document.getElementById("practice-controls");
const practiceFnSelect = document.getElementById("practice-fn-select");
const practiceCustomRow = document.getElementById("practice-custom-row");
const practiceCustomFn = document.getElementById("practice-custom-fn");
const generatePracticeBtn = document.getElementById("generate-practice-btn");

const hintBtn = document.getElementById("hint-btn");
const showSolutionBtn = document.getElementById("show-solution-btn");
const hintsContainer = document.getElementById("hints-container");
const feedbackBox = document.getElementById("feedback-box");
const mistakeActions = document.getElementById("mistake-actions");
const explainMistakeBtn = document.getElementById("explain-mistake-btn");
const mistakeExplanationBox = document.getElementById("mistake-explanation-box");
const mistakeExplanationText = document.getElementById("mistake-explanation-text");
const newBadgesBanner = document.getElementById("new-badges-banner");
const explanationBox = document.getElementById("explanation-box");
const explanationText = document.getElementById("explanation-text");
const taskGuestPrompt = document.getElementById("task-guest-prompt");
const taskGuestPromptTitle = document.getElementById("task-guest-prompt-title");
const taskGuestPromptText = document.getElementById("task-guest-prompt-text");
const taskRegisterBtn = document.getElementById("task-register-btn");
const taskGuestDismissBtn = document.getElementById("task-guest-dismiss-btn");
const nextLevelBtn = document.getElementById("next-level-btn");
const nextWorldBtn = document.getElementById("next-world-btn");
const practiceAnotherBtn = document.getElementById("practice-another-btn");
const backToMapBtn = document.getElementById("back-to-map-btn");

const celebrationOverlay = document.getElementById("celebration-overlay");
const confettiCanvas = document.getElementById("confetti-canvas");
const celebrationPill = document.getElementById("celebration-pill");
const celebrationTitle = document.getElementById("celebration-title");
const celebrationSubtitle = document.getElementById("celebration-subtitle");
const celebrationScore = document.getElementById("celebration-score");
const celebrationStreak = document.getElementById("celebration-streak");
const celebrationBadges = document.getElementById("celebration-badges");
const celebrationGuestPrompt = document.getElementById("celebration-guest-prompt");
const celebrationGuestPromptTitle = document.getElementById("celebration-guest-prompt-title");
const celebrationGuestPromptText = document.getElementById("celebration-guest-prompt-text");
const celebrationRegisterBtn = document.getElementById("celebration-register-btn");
const celebrationNextWorldBtn = document.getElementById("celebration-next-world-btn");
const celebrationScorecardBtn = document.getElementById("celebration-scorecard-btn");
const celebrationCertificateBtn = document.getElementById("celebration-certificate-btn");
const celebrationMapBtn = document.getElementById("celebration-map-btn");
const celebrationCloseBtn = document.getElementById("celebration-close-btn");

const dailyChallengeBtn = document.getElementById("daily-challenge-btn");
const dailyStreakPill = document.getElementById("daily-streak-pill");
const mapCertificateBtn = document.getElementById("map-certificate-btn");
const mapDailyBtn = document.getElementById("map-daily-btn");
const mapTimedBtn = document.getElementById("map-timed-btn");
const mapLeaderboardBtn = document.getElementById("map-leaderboard-btn");

const hudTimerBox = document.getElementById("hud-timer-box");
const timedClockEl = document.getElementById("timed-clock");
const timedBonusPreviewEl = document.getElementById("timed-bonus-preview");
const nextTimedBtn = document.getElementById("next-timed-btn");
const viewCertificateBtn = document.getElementById("view-certificate-btn");
const viewLeaderboardBtn = document.getElementById("view-leaderboard-btn");
const dailyHomeBtn = document.getElementById("daily-home-btn");

const leaderboardScreen = document.getElementById("leaderboard-screen");
const shopScreen = document.getElementById("shop-screen");
const friendsScreen = document.getElementById("friends-screen");
const leaderboardBody = document.getElementById("leaderboard-body");
const playerNameInput = document.getElementById("player-name-input");
const playerNameWrap = playerNameInput ? playerNameInput.closest(".leaderboard-name-wrap") : null;
const lbTimedBtn = document.getElementById("lb-timed-btn");
const lbMapBtn = document.getElementById("lb-map-btn");
const lbHomeBtn = document.getElementById("lb-home-btn");
const leaderboardTabs = document.querySelectorAll(".leaderboard-tab");

const scorecardOverlay = document.getElementById("scorecard-overlay");
const scorecardNameInput = document.getElementById("scorecard-name-input");
const scorecardCanvas = document.getElementById("scorecard-canvas");
const scorecardStatus = document.getElementById("scorecard-status");
const scorecardDownloadBtn = document.getElementById("scorecard-download-btn");
const scorecardShareBtn = document.getElementById("scorecard-share-btn");
const scorecardCloseBtn = document.getElementById("scorecard-close-btn");

const certificateOverlay = document.getElementById("certificate-overlay");
const certificateNameInput = document.getElementById("certificate-name-input");
const certificateCanvas = document.getElementById("certificate-canvas");
const certificateStatus = document.getElementById("certificate-status");
const certificateDownloadPngBtn = document.getElementById("certificate-download-png-btn");
const certificateDownloadPdfBtn = document.getElementById("certificate-download-pdf-btn");
const certificateShareBtn = document.getElementById("certificate-share-btn");
const certificateCloseBtn = document.getElementById("certificate-close-btn");

const CloudLB = window.FormulaQuestCloudLB;
const Extras = window.FormulaQuestExtras;
const Realtime = window.FormulaFableRealtime;
const HyperFormulaNS = window.HyperFormula;
const HF = HyperFormulaNS && HyperFormulaNS.HyperFormula;
const DetailedCellError = HyperFormulaNS && HyperFormulaNS.DetailedCellError;

let hfInstance = null;
let currentMode = "campaign";
let currentScreenEl = startScreen;
let previousScreenBeforeHelp = startScreen;
let currentWorldIndex = 0;
let currentLevelIndex = 0;
let practiceLevel = null;
let practiceSolvedCount = 0;
let hintsUsedCount = 0;
let celebrationWorldIndex = 0;
let leaderboardFilter = "all";
let dailyState = Extras ? Extras.loadDailyState() : { dailyStreak: 0, bestDailyStreak: 0, lastCompletedDate: null, completedDates: [], dailyTotalPoints: 0, cachedPuzzles: {} };
let playerProfile = Extras ? Extras.loadProfile() : { playerName: "Excel Explorer", completionDate: null };
let timedRun = null;
let mpRun = null;
let solutionShown = false;
let levelFinished = false;
let lockedCells = new Set();
let selectedCell = { colIndex: 0, rowIndex: 0 };
let formulaPointState = {
  activeSpan: null,
  anchorCell: null,
  navCursor: null,
  editTextMode: false,
  isDragging: false,
  justHandledPointer: false,
};
let gridRangeAnchor = null;
let gridRangeEnd = null;
let lastWrongSubmission = null;
let interactiveState = null;
let confettiAnimId = null;

const gameState = loadState();

function levelKey(worldNumber, levelNumber) {
  return `W${worldNumber}-L${levelNumber}`;
}

function createEmptyState() {
  return {
    levelScores: new Map(),
    noAssistLevels: new Set(),
    unlockedBadges: new Set(),
    currentStreak: 0,
    bestStreak: 0,
    highestUnlockedWorldIndex: 0,
    lastPlayed: null,
    weekendBonusPoints: 0,
    weekendCreditedKeys: [],
  };
}

function normalizeScoreKey(rawKey) {
  if (/^W\d+-L\d+$/i.test(rawKey)) {
    return rawKey.toUpperCase();
  }
  if (/^[1-5]$/.test(rawKey)) {
    return `W1-L${rawKey}`;
  }
  return rawKey;
}

function isPlayerLoggedIn() {
  return Boolean(CloudLB && CloudLB.getCurrentUser && CloudLB.getCurrentUser());
}

function loadState() {
  const state = createEmptyState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (parsed.levelScores && typeof parsed.levelScores === "object") {
          for (const [k, v] of Object.entries(parsed.levelScores)) {
            if (typeof v === "number") {
              state.levelScores.set(normalizeScoreKey(k), v);
            }
          }
        }
        if (Array.isArray(parsed.noAssistLevels)) {
          parsed.noAssistLevels.forEach((k) => state.noAssistLevels.add(normalizeScoreKey(String(k))));
        }
        if (Array.isArray(parsed.unlockedBadges)) {
          parsed.unlockedBadges.forEach((b) => state.unlockedBadges.add(b));
        }
        if (typeof parsed.currentStreak === "number") {
          state.currentStreak = parsed.currentStreak;
        }
        if (typeof parsed.bestStreak === "number") {
          state.bestStreak = parsed.bestStreak;
        }
        if (typeof parsed.highestUnlockedWorldIndex === "number") {
          state.highestUnlockedWorldIndex = Math.max(0, parsed.highestUnlockedWorldIndex);
        }
        if (
          parsed.lastPlayed &&
          typeof parsed.lastPlayed.worldIndex === "number" &&
          typeof parsed.lastPlayed.levelIndex === "number"
        ) {
          state.lastPlayed = parsed.lastPlayed;
        }
        if (typeof parsed.weekendBonusPoints === "number" && Number.isFinite(parsed.weekendBonusPoints)) {
          state.weekendBonusPoints = Math.max(0, parsed.weekendBonusPoints);
        }
        if (Array.isArray(parsed.weekendCreditedKeys)) {
          state.weekendCreditedKeys = parsed.weekendCreditedKeys.map(String);
        }
      }
      return state;
    }

    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const legacy = JSON.parse(legacyRaw);
      if (legacy && typeof legacy === "object") {
        for (const [k, v] of Object.entries(legacy)) {
          if (typeof v === "number") {
            state.levelScores.set(normalizeScoreKey(k), v);
          }
        }
      }
    }
  } catch {
    // Ignore storage errors
  }
  return state;
}

let pendingCloudSave = false;

function saveState(opts = {}) {
  const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
  const syncCloud = opts.syncCloud !== false;
  try {
    const payload = {
      levelScores: Object.fromEntries(gameState.levelScores.entries()),
      noAssistLevels: Array.from(gameState.noAssistLevels),
      unlockedBadges: Array.from(gameState.unlockedBadges),
      currentStreak: gameState.currentStreak,
      bestStreak: gameState.bestStreak,
      highestUnlockedWorldIndex: gameState.highestUnlockedWorldIndex,
      lastPlayed: gameState.lastPlayed,
      weekendBonusPoints: Number(gameState.weekendBonusPoints) || 0,
      weekendCreditedKeys: Array.isArray(gameState.weekendCreditedKeys) ? gameState.weekendCreditedKeys : [],
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    if (user && syncCloud && CloudLB && CloudLB.saveCloudProgress) {
      Promise.resolve(
        CloudLB.saveCloudProgress({
          ...payload,
          playerName: playerProfile.playerName,
          dailyState,
        })
      )
        .then((savedOk) => {
          pendingCloudSave = !savedOk;
        })
        .catch(() => {
          pendingCloudSave = true;
        });
    }
  } catch {
    // Ignore storage errors
  }
}


function syncMuteButtons() {
  const muted = SoundFX ? SoundFX.isMuted() : false;
  muteButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", muted ? "true" : "false");
    btn.classList.toggle("btn--muted", muted);
    if (btn.dataset && btn.dataset.muteCompact === "true") {
      btn.textContent = muted ? "🔇" : "🔊";
      btn.title = muted ? "Sound Muted (click to unmute)" : "Sound On (click to mute)";
    } else {
      btn.textContent = muted ? "🔇 Muted" : "🔊 Sound On";
    }
  });
}

window.__syncMuteButtons = syncMuteButtons;

function playSound(name) {
  if (remoteConfig.features && remoteConfig.features.sound === false) return;
  if (!SoundFX || typeof SoundFX[name] !== "function") return;
  SoundFX[name]();
}

function getCurrentWorld() {
  return WORLDS[currentWorldIndex];
}

function getCurrentLevel() {
  if (
    currentMode === "practice" ||
    currentMode === "daily" ||
    currentMode === "timed" ||
    currentMode === "multiplayer"
  ) {
    return practiceLevel;
  }
  const world = getCurrentWorld();
  const base = world.levels[currentLevelIndex];
  const ov =
    remoteConfig.levelOverrides &&
    remoteConfig.levelOverrides[`${world.worldNumber}-${base.levelNumber}`];
  return ov ? { ...base, ...ov } : base;
}

function getWorldCompletedCount(world) {
  return world.levels.filter((lvl) =>
    gameState.levelScores.has(levelKey(world.worldNumber, lvl.levelNumber))
  ).length;
}

function getWorldScore(world) {
  return world.levels.reduce((sum, lvl) => {
    const pts = gameState.levelScores.get(levelKey(world.worldNumber, lvl.levelNumber));
    return sum + (typeof pts === "number" ? pts : 0);
  }, 0);
}

function getWorldCoreLevels(world) {
  return world.levels.filter((lvl) => !lvl.isBonus);
}

function getWorldCoreCompletedCount(world) {
  return getWorldCoreLevels(world).filter((lvl) =>
    gameState.levelScores.has(levelKey(world.worldNumber, lvl.levelNumber))
  ).length;
}

function isWorldBonusCompleted(world) {
  const bonus = world.levels.find((lvl) => lvl.isBonus);
  return Boolean(bonus && gameState.levelScores.has(levelKey(world.worldNumber, bonus.levelNumber)));
}

function getCompletedBonusCount() {
  return WORLDS.filter((w) => isWorldBonusCompleted(w)).length;
}

function isCampaignLoginGateEnabled() {
  // Keep the existing backend flag so saved admin settings and history still work.
  return remoteConfig.features?.requireLoginForWorld3 !== false;
}

function requiresWorldLogin(worldIndex) {
  return isCampaignLoginGateEnabled() && worldIndex >= GUEST_WORLD_LIMIT && !isPlayerLoggedIn();
}

function campaignLoginPrompt(worldNumber = GUEST_WORLD_LIMIT + 1) {
  return `Worlds 1–${GUEST_WORLD_LIMIT} are free to play as a guest. Create a free account or sign in to play World ${worldNumber} when unlocked and keep your progress.`;
}

function isWorldUnlocked(worldIndex) {
  const worldNum = worldIndex + 1;
  if ((remoteConfig.disabledWorlds || []).includes(worldNum)) return false;
  if (requiresWorldLogin(worldIndex)) return false;
  if (remoteConfig.rules && remoteConfig.rules.unlockAllWorlds) return true;
  if (worldIndex <= 0) return true;
  if (worldIndex <= gameState.highestUnlockedWorldIndex) return true;
  const prevWorld = WORLDS[worldIndex - 1];
  return Boolean(
    prevWorld && getWorldCompletedCount(prevWorld) >= prevWorld.levels.length
  );
}

// Keep completion messages consistent with the map and Continue button.
function getNextWorldCompletionMessage(worldIndex) {
  const nextWorldIndex = worldIndex + 1;
  const nextWorld = WORLDS[nextWorldIndex];
  if (!nextWorld) return "";
  if (isWorldUnlocked(nextWorldIndex)) {
    return `World ${nextWorld.worldNumber} is now unlocked!`;
  }
  if (!(remoteConfig.disabledWorlds || []).includes(nextWorld.worldNumber) && requiresWorldLogin(nextWorldIndex)) {
    return `Create a free account or sign in to continue to World ${nextWorld.worldNumber}.`;
  }
  return "";
}

function unlockNextWorldIfEligible(world, level) {
  const allDone = getWorldCompletedCount(world) >= world.levels.length;
  const isBonusOrLast = Boolean(
    level && (level.isBonus || currentLevelIndex === world.levels.length - 1)
  );
  if ((allDone || isBonusOrLast) && currentWorldIndex + 1 < WORLDS.length) {
    gameState.highestUnlockedWorldIndex = Math.max(
      gameState.highestUnlockedWorldIndex,
      currentWorldIndex + 1
    );
  }
}

function getTotalCompletedCount() {
  return WORLDS.reduce((sum, w) => sum + getWorldCompletedCount(w), 0);
}

function getTotalLevelCount() {
  return WORLDS.reduce((sum, w) => sum + w.levels.length, 0);
}

function getTotalScore() {
  let sum = 0;
  for (const pts of gameState.levelScores.values()) {
    sum += pts;
  }
  return sum + (Number(gameState.weekendBonusPoints) || 0);
}

function isAllCampaignCompleted() {
  const total = getTotalLevelCount();
  return total > 0 && getTotalCompletedCount() >= total;
}

function getPotentialPoints() {
  if (currentMode === "practice") return 0;
  if (solutionShown) return 0;
  return Math.max(0, getBaseLevelPoints() - hintsUsedCount * getHintPenalty());
}

// Badge progress is derived from existing campaign and daily records.
// Multiplayer achievements persist as earned IDs, without a separate match log.
const chapterTitles = ["Foundations","Rules & decisions","Conditional reports","Text & dates","Time & lookups","Data analysis","Finance","Business models","Forecasts & performance","Professional challenges"];
function registerBadge(id, name, icon, category, rarity, description, goal, progress) {
  BADGES.push({id,name,icon,category,rarity,description,goal,progress});
}
function campaignCount(first,last,clean=false){
  let count=0;
  const source=clean ? gameState.noAssistLevels : gameState.levelScores;
  for(const world of WORLDS.slice(first-1,last)){
    for(const level of world.levels){
      if(source.has(levelKey(world.worldNumber,level.levelNumber))) count++;
    }
  }
  return count;
}
const firstEightRepairs=()=>WORLDS.slice(0,8).filter(isWorldBonusCompleted).length;
const legacyProgress=[
  [1,getTotalCompletedCount],
  ...WORLDS.slice(0,8).map(w=>[getWorldCoreLevels(w).length,()=>getWorldCoreCompletedCount(w)]),
  [3,getCompletedBonusCount],[8,firstEightRepairs],
  [3,()=>gameState.bestStreak],[5,()=>gameState.bestStreak],[5,()=>gameState.noAssistLevels.size]
];
BADGES.forEach((badge,i)=>{
  const [goal,progress]=legacyProgress[i];
  Object.assign(badge,{goal,progress,category:"Original",rarity:i===10||i===8?"Epic":i>=5?"Rare":"Common"});
});
chapterTitles.forEach((title,i)=>{
  const first=i*10+1,last=first+9;
  registerBadge("chapter-"+(i+1),title,["🌿","🧩","📋","📆","🧭","📊","💰","🏗️","🔭","🏛️"][i],
    "Chapters",i<3?"Rare":"Epic","Complete all levels in Worlds "+first+"–"+last+".",60,()=>campaignCount(first,last));
});
[
  [9,15,"Precision Pro","🎯","arithmetic"],
  [16,22,"Logic Architect","🧠","logic"],
  [23,30,"Criteria Expert","🔍","conditional reporting"],
  [31,38,"Text Artisan","✂️","text"],
  [39,46,"Calendar Wizard","🗓️","date and time"],
  [47,55,"Lookup Navigator","🧭","lookup"],
  [56,63,"Statistical Ace","📐","statistics"],
  [64,70,"Finance Strategist","💼","finance"]
].forEach(([first,last,name,icon,topic])=>registerBadge("mastery-"+first,name,icon,"Mastery","Rare",
  "Solve 10 different "+topic+" levels unaided in Worlds "+first+"–"+last+".",10,()=>campaignCount(first,last,true)));
[10,15,20,30,40].forEach((goal,i)=>registerBadge("streak-"+goal,
  ["On a Roll","Quick Thinking","Blazing Trail","Full Momentum","Firestorm"][i],
  ["🔥","⚡","☄️","🚀","🌋"][i],"Streaks",goal>=20?"Epic":"Rare",
  "Reach a campaign streak of "+goal+".",goal,()=>gameState.bestStreak));
[
  ["arena","Arena Debut","🎮","Finish a match with another player.",m=>true],
  ["victory","Duel Victor","🥇","Win a multiplayer match.",m=>m.win],
  ["triple","Triple Threat","⚔️","Win 3 rounds in one multiplayer match.",m=>m.rounds>=3],
  ["sweep","Clean Sweep","🧹","Win every round in a match of at least 3 rounds.",m=>m.win&&m.total>=3&&m.rounds===m.total]
].forEach(([id,name,icon,description,test],i)=>registerBadge("duel-"+id,name,icon,"Multiplayer",["Common","Rare","Epic","Epic"][i],
  description,1,m=>Number(Boolean(m?.opponent&&test(m)))));
const dailyDays=()=>new Set(dailyState.completedDates||[]).size;
const dailyBest=()=>Math.max(dailyState.bestDailyStreak||0,dailyState.dailyStreak||0);
registerBadge("daily-first","Morning Ritual","🌤️","Daily","Common","Log your first Daily Challenge.",1,dailyDays);
registerBadge("daily-week","Seven Days Strong","📅","Daily","Rare","Reach a 7-day Daily Challenge streak.",7,dailyBest);
registerBadge("daily-30","Regular Visitor","📚","Daily","Rare","Log challenges on 30 different days.",30,dailyDays);
registerBadge("daily-100","Century Club","💯","Daily","Epic","Log challenges on 100 different days.",100,dailyDays);
registerBadge("legend","Formula Fable Legend","👑","Legendary","Legendary","Complete all 600 campaign levels.",600,()=>campaignCount(1,100));
registerBadge("perfectionist","Perfectionist","💎","Legendary","Legendary","Solve 100 distinct campaign levels unaided.",100,()=>campaignCount(1,100,true));
registerBadge("unbreakable","Unbreakable","🔥","Legendary","Legendary","Reach a campaign streak of 50.",50,()=>gameState.bestStreak);
registerBadge("repair-100","Error Terminator","🛡️","Legendary","Legendary","Solve all 100 repair challenges for points.",100,
  ()=>WORLDS.filter(w=>w.levels.some(l=>l.isBonus&&gameState.levelScores.get(levelKey(w.worldNumber,l.levelNumber))>0)).length);
registerBadge("immortal","Excel Immortal","🏆","Legendary","Legendary","Solve all 600 levels without hints or solutions.",600,()=>campaignCount(1,100,true));

function evaluateBadges(match){
  const earned=[];
  for(const badge of BADGES){
    if(!gameState.unlockedBadges.has(badge.id)&&badge.progress(match)>=badge.goal){
      gameState.unlockedBadges.add(badge.id);
      earned.push(badge);
    }
  }
  return earned;
}

function getCellId(colIndex, rowIndex) {
  return `${COLUMNS[colIndex]}${rowIndex + 1}`;
}

function parseCellId(cellId) {
  const col = COLUMNS.indexOf(cellId[0]);
  const row = Number(cellId.slice(1)) - 1;
  return { colIndex: col, rowIndex: row };
}

function isErrorValue(value) {
  if (!value || typeof value !== "object") return false;
  if (DetailedCellError && value instanceof DetailedCellError) return true;
  return typeof value.type === "string" && typeof value.value === "string";
}

function formatCellValue(value) {
  if (value === null || value === undefined) return "";
  if (isErrorValue(value)) return value.value;
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(6)));
  }
  if (typeof value === "boolean") {
    return value ? "TRUE" : "FALSE";
  }
  return String(value);
}

function createInitialSheetMatrix(level) {
  const matrix = Array.from({ length: ROW_COUNT }, () =>
    Array.from({ length: COLUMNS.length }, () => null)
  );

  if (!level) return matrix;

  for (const [cellId, value] of Object.entries(level.cells)) {
    const { colIndex, rowIndex } = parseCellId(cellId);
    if (colIndex >= 0 && rowIndex >= 0 && rowIndex < ROW_COUNT) {
      matrix[rowIndex][colIndex] = value;
    }
  }

  return matrix;
}

function buildHFInstance(level) {
  const instance = HF.buildFromArray(createInitialSheetMatrix(level), {
    licenseKey: "gpl-v3",
    dateFormats: ["YYYY-MM-DD", "MM/DD/YYYY", "DD/MM/YYYY"],
    timeFormats: ["hh:mm", "hh:mm:ss"],
  });
  instance.addNamedExpression("FALSE", "=FALSE()");
  instance.addNamedExpression("TRUE", "=TRUE()");
  if (level && level.initialFormula && level.targetCell) {
    const t = parseCellId(level.targetCell);
    instance.setCellContents({ sheet: 0, row: t.rowIndex, col: t.colIndex }, [
      [level.initialFormula],
    ]);
  }
  return instance;
}

function initEngine(level) {
  if (!HF) {
    setFeedback("Formula engine failed to load.", "error");
    return;
  }

  if (hfInstance) {
    hfInstance.destroy();
  }

  hfInstance = buildHFInstance(level);
}

function evaluateScenarioWithHyperFormula(scenario) {
  if (scenario && scenario.interaction) {
    return null;
  }
  if (!HF) {
    throw new Error("Formula engine failed to load.");
  }

  const probe = buildHFInstance(scenario);
  try {
    const target = parseCellId(scenario.targetCell);
    probe.setCellContents({ sheet: 0, row: target.rowIndex, col: target.colIndex }, [
      [scenario.solution],
    ]);
    const val = probe.getCellValue({
      sheet: 0,
      row: target.rowIndex,
      col: target.colIndex,
    });
    if (val === null || val === undefined || isErrorValue(val)) {
      throw new Error(
        `Generated solution "${scenario.solution}" evaluated to ${isErrorValue(val) ? val.value : "empty"}.`
      );
    }
    return val;
  } finally {
    probe.destroy();
  }
}

const spreadsheetCells = new Map();
function buildGrid() {
  spreadsheetCells.clear();
  const fragment = document.createDocumentFragment();

  for (let r = 0; r < ROW_COUNT; r += 1) {
    const row = document.createElement("tr");

    const rowHeader = document.createElement("th");
    rowHeader.scope = "row";
    rowHeader.textContent = String(r + 1);
    rowHeader.dataset.row = String(r + 1);
    row.appendChild(rowHeader);

    for (let c = 0; c < COLUMNS.length; c += 1) {
      const cell = document.createElement("td");
      const cellId = getCellId(c, r);
      cell.className = "cell";
      // A grid is one tab stop, not sixty. Arrow keys retain spreadsheet movement.
      cell.tabIndex = r === 0 && c === 0 ? 0 : -1;
      cell.setAttribute("aria-selected",r === 0 && c === 0 ? "true" : "false");
      cell.dataset.cellId = cellId;
      cell.dataset.colIndex = String(c);
      cell.dataset.rowIndex = String(r);
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `Cell ${cellId}`);
      spreadsheetCells.set(cellId,cell);
      row.appendChild(cell);
    }

    fragment.appendChild(row);
  }

  gridBody.appendChild(fragment);
}

function updateStartExtrasUI() {
  const ev = getWeekendEventState();
  if (dailyStreakPill && Extras) {
    const streak = Extras.getEffectiveDailyStreak(dailyState);
    const todayDone = (dailyState.completedDates || []).includes(Extras.getTodayDateKey());
    const multTag = ev.isLive && ev.bonusOnDailyChallenge ? ` · ⚡${ev.multiplier}x` : "";
    dailyStreakPill.textContent = todayDone ? `🔥 ${streak} · Done` : `🔥 ${streak}${multTag}`;
  }
  const certUnlocked = isAllCampaignCompleted();
  if (mapCertificateBtn) mapCertificateBtn.hidden = !certUnlocked;
  renderWeekendEventUI();
}

function firstCampaignEligible() {
  return !gameState.lastPlayed && gameState.levelScores.size === 0 &&
    WORLDS[0]?.levels?.length > 0 && isWorldUnlocked(0) && !requiresWorldLogin(0);
}

function updateStartResumeButton() {
  const lp = gameState.lastPlayed;
  const hasSavedProgress =
    gameState.levelScores.size > 0 || (lp && WORLDS[lp.worldIndex]);

  if (
    hasSavedProgress &&
    lp &&
    WORLDS[lp.worldIndex] &&
    isWorldUnlocked(lp.worldIndex) &&
    WORLDS[lp.worldIndex].levels[lp.levelIndex]
  ) {
    const w = WORLDS[lp.worldIndex];
    const l = w.levels[lp.levelIndex];
    resumeBtn.hidden = false;
    resumeBtn.textContent = `Resume (World ${w.worldNumber} · Level ${l.levelNumber})`;
  } else {
    resumeBtn.hidden = true;
  }
  firstPlayBtn.hidden = !firstCampaignEligible();
  updateStartExtrasUI();
  window.dispatchEvent(new Event("ff:home"));
}

function syncBackgroundMusic() {
  if (!SoundFX || typeof SoundFX.startMusic !== "function") return;
  if (
    currentScreenEl === gameScreen &&
    ((currentMode === "timed" && timedRun) || (currentMode === "multiplayer" && mpRun)) &&
    !levelFinished
  ) {
    SoundFX.startMusic("timed");
    return;
  }
  if (
    (celebrationOverlay && !celebrationOverlay.hidden) ||
    (certificateOverlay && !certificateOverlay.hidden) ||
    currentScreenEl === leaderboardScreen
  ) {
    SoundFX.startMusic("celebrate");
    return;
  }
  if (currentScreenEl === startScreen || currentScreenEl === worldMapScreen || currentScreenEl === shopScreen) {
    SoundFX.startMusic("home");
    return;
  }
  SoundFX.startMusic("focus");
}

function switchScreen(activeEl) {
  if (activeEl !== gameScreen) {
    stopTimedQuestionClock();
  }
  currentScreenEl = activeEl;
  window.dispatchEvent(new Event("ff:screen"));
  [startScreen, howToPlayScreen, worldMapScreen, gameScreen, leaderboardScreen, shopScreen, friendsScreen].forEach((screen) => {
    if (!screen) return;
    const isTarget = screen === activeEl;
    screen.hidden = !isTarget;
    screen.classList.toggle("screen--active", isTarget);
  });
  if (nativePerformanceMode && activeEl === worldMapScreen) renderWorldMap(true);
  if (activeEl === startScreen) {
    updateStartResumeButton();
  }
  syncBackgroundMusic();
  syncRealtimePresence();
  const scrollViewport = document.getElementById("ff-scroll-viewport");
  if (scrollViewport) scrollViewport.scrollTop = 0;
  window.scrollTo({ top: 0, behavior: "auto" });
}

function openHowToPlay() {
  playSound("playClick");
  previousScreenBeforeHelp = currentScreenEl;
  switchScreen(howToPlayScreen);
}

const badgeDialog=document.getElementById("badge-gallery");
const badgeFilter=document.getElementById("badge-filter");
const badgeState=document.getElementById("badge-state");
const badgeList=document.getElementById("badge-list");
for(const group of new Set(BADGES.map(b=>b.category))) badgeFilter.add(new Option(group,group));
function badgeView(b){
  const earned=gameState.unlockedBadges.has(b.id);
  const count=earned?b.goal:Math.min(b.goal,b.progress());
  return {...b,earned,count,ratio:count/b.goal};
}
function badgeTile(b){
  const card=document.createElement("article");
  card.className="medal-tile"+(b.earned?" earned":"");
  card.dataset.rarity=b.rarity;
  card.setAttribute("role","listitem");
  card.innerHTML=`<div class="medal-top"><span class="medal-art" aria-hidden="true">${b.icon}</span>
    <div><small>${b.rarity}</small><h3>${b.name}</h3></div></div>
    <p>${b.description}</p>
    <div class="medal-track"><progress aria-label="${b.name}" value="${b.count}" max="${b.goal}"></progress>
    <span>${b.earned?"✓ Earned":b.count+" / "+b.goal}</span></div>`;
  return card;
}
function renderCollection(){
  const all=BADGES.map(badgeView);
  const count=all.filter(b=>b.earned).length;
  document.getElementById("badge-summary").textContent=count+" of "+all.length+" earned";
  document.getElementById("badge-total").value=count;
  const filtered=all.filter(b=>(!badgeFilter.value||b.category===badgeFilter.value)&&
    (!badgeState.value||b.earned===(badgeState.value==="earned")));
  badgeList.replaceChildren();
  for(const category of new Set(filtered.map(b=>b.category))){
    const title=document.createElement("h2");
    title.textContent=category;
    const row=document.createElement("div");
    row.className="medal-row";
    row.setAttribute("role","list");
    row.append(...filtered.filter(b=>b.category===category).map(badgeTile));
    badgeList.append(title,row);
  }
  if(!filtered.length)badgeList.textContent="No badges match these filters yet.";
}
badgeFilter.onchange=badgeState.onchange=()=>{renderCollection();badgeList.scrollTop=0};
document.querySelectorAll(".open-collection").forEach(button=>button.onclick=()=>{
  badgeFilter.value=badgeState.value="";
  renderCollection();
  badgeDialog.showModal();
  badgeList.scrollTop=0;
});
document.getElementById("badge-dismiss").onclick=()=>badgeDialog.close();
function renderBadgesGrid(){
  const all=BADGES.map(badgeView);
  const remaining=all.filter(b=>!b.earned).sort((a,b)=>b.ratio-a.ratio);
  const items=remaining.length?remaining:all.filter(b=>b.category==="Legendary");
  document.getElementById("badge-preview-title").textContent=remaining.length?"Next badges":"Collection complete";
  badgesCount.textContent=(all.length-remaining.length)+" / "+all.length+" earned";
  badgesGrid.replaceChildren(...items.slice(0,4).map(badgeTile));
  if(badgeDialog.open)renderCollection();
}
function celebrateBadges(badges){
  if(!badges.length)return;
  const notice=document.getElementById("badge-award");
  // While learning, badge feedback belongs in the task panel instead of covering the workbook.
  if (gameScreen && !gameScreen.hidden) document.querySelector("#game-screen .task-card")?.prepend(notice);
  else if (notice.parentElement !== document.body) document.body.appendChild(notice);
  notice.dataset.rarity=badges[0].rarity;
  notice.textContent=badges[0].icon+"  "+badges[0].name+" unlocked"+(badges.length>1?"  +"+(badges.length-1)+" more":"");
  notice.hidden=false;
  clearTimeout(celebrateBadges.timer);
  if(motionAllowed())notice.animate([{opacity:0,transform:"translateY(-18px) scale(.92)"},{opacity:1,transform:"translateY(0) scale(1)"}],{duration:460,easing:"cubic-bezier(.2,.95,.35,1.35)"});
  celebrateBadges.timer=setTimeout(()=>notice.hidden=true,3500);
}

// Short-lived effects use the actual score delta and never block the next input.
const motionAllowed = () => document.documentElement.dataset.reduceMotion !== "true" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const chapterColors = ["#107c41","#296acc","#7847bb","#c75e1e","#008aa0","#c93d56","#ad7912","#4948ae","#bd3584","#a9700d"];
// Pure visual metadata for the illustrated world cards; no game state or unlock rules.
const worldArtScenes = ["grid", "logic", "lookup", "chart", "clean", "calendar", "dashboard", "formula", "store", "boxes", "truck", "team", "ledger", "chart", "boxes", "ledger", "truck", "shield", "award", "book", "boxes", "ticket", "store", "team", "calendar", "route", "ticket", "lab", "ledger", "target", "book", "tag", "logic", "tag", "boxes", "phone", "mail", "clean", "calendar", "calendar", "calendar", "calendar", "team", "calendar", "shield", "dashboard", "book", "truck", "grid", "lookup", "warehouse", "lookup", "ticket", "route", "ledger", "chart", "award", "route", "chart", "target", "dashboard", "target", "lab", "money", "chart", "money", "bank", "ledger", "bank", "money", "logic", "shield", "warehouse", "team", "ledger", "clean", "ledger", "money", "store", "book", "money", "forecast", "award", "award", "formula", "chart", "calendar", "warehouse", "chart", "chart", "store", "bank", "ledger", "warehouse", "store", "plane", "health", "money", "shield", "award"];
function shakeFeedback(el) {
  if (!el || !motionAllowed()) return;
  el.animate([0,-4,4,-3,3,0].map(x => ({translate: x+"px", backgroundColor:x?"#ffe1de":""})), 320);
}
function rewardCell(points, clean) {
  const cell = gridBody.querySelector(".cell--target");
  if (!cell || !motionAllowed()) return;
  // Reward lives in the in-flow result card; keep only a short in-cell highlight and streak pulse.
  cell.animate([{boxShadow:"inset 0 0 0 2px #27ba7b"},{boxShadow:"inset 0 0 0 5px #27ba7b"},{boxShadow:"inset 0 0 0 2px #27ba7b00"}],{duration:650,easing:"ease-out"});
  if (hudStreak && !hudStreak.hidden) hudStreak.animate([{scale:1},{scale:1.07},{scale:1}],{duration:360,easing:"ease-out"});
}
let scoreFrame;
function revealWorldScore(score, max) {
  cancelAnimationFrame(scoreFrame);
  if (!motionAllowed()) return;
  const start = performance.now();
  function draw(now) {
    const t = Math.max(0,Math.min(1,(now-start)/950));
    celebrationScore.textContent = Math.round(score*(1-(1-t)**3)) + " / " + max;
    if(t<1) scoreFrame = requestAnimationFrame(draw);
  }
  draw(start);
}

let nativeMapSignature = null;
function renderWorldMap(force = false) {
  // A hidden campaign map does not need 100 cards rebuilt by cloud/config updates.
  if (nativePerformanceMode && !force && currentScreenEl !== worldMapScreen) return;
  const totalCompleted = getTotalCompletedCount();
  const totalLevels = getTotalLevelCount();
  const pct = totalLevels ? Math.round((totalCompleted / totalLevels) * 100) : 0;

  mapProgressText.textContent = `${totalCompleted} / ${totalLevels} Levels`;
  mapProgressFill.style.width = `${pct}%`;
  mapProgressBar.setAttribute("aria-valuemax", String(totalLevels));
  mapProgressBar.setAttribute("aria-valuenow", String(totalCompleted));
  mapTotalScore.textContent = String(getTotalScore());
  mapStreakText.textContent = String(gameState.currentStreak);
  mapBestStreak.textContent = `Best: ${gameState.bestStreak}`;

  const mapContinueBtn = document.getElementById("map-continue-btn");
  if (mapContinueBtn) {
    let nextWIdx = 0;
    let nextLIdx = 0;
    let foundOpen = false;
    for (let wi = 0; wi < WORLDS.length; wi += 1) {
      if (!isWorldUnlocked(wi)) continue;
      const w = WORLDS[wi];
      const openIdx = w.levels.findIndex((lvl) => !gameState.levelScores.has(levelKey(w.worldNumber, lvl.levelNumber)));
      if (openIdx !== -1) {
        nextWIdx = wi;
        nextLIdx = openIdx;
        foundOpen = true;
        break;
      }
    }
    const targetWorld = WORLDS[nextWIdx] || WORLDS[0];
    mapContinueBtn.textContent = foundOpen
      ? totalCompleted === 0
        ? `▶ Start World ${targetWorld.worldNumber}`
        : `▶ Continue World ${targetWorld.worldNumber}`
      : "▶ Replay World 1";
    mapContinueBtn.onclick = () => {
      playSound("playClick");
      openWorldLevel(nextWIdx, nextLIdx);
    };
  }

  updateStartExtrasUI();
  const weekendState = getWeekendEventState();
  if (nativePerformanceMode) {
    // Keep the rail's DOM and scroll position on repeat visits unless progress,
    // unlock rules, scores or featured-world presentation actually changed.
    const sig=JSON.stringify([
      [...gameState.levelScores].sort(),gameState.highestUnlockedWorldIndex,
      isPlayerLoggedIn(),isCampaignLoginGateEnabled(),remoteConfig.disabledWorlds,
      remoteConfig.rules?.unlockAllWorlds,getBaseLevelPoints(),weekendState.isLive,
      weekendState.bonusOnFeaturedWorld,weekendState.featuredWorldNumber,weekendState.multiplier
    ]);
    if(sig===nativeMapSignature && document.querySelector('#ux-chapters .world-card')){
      renderBadgesGrid();return;
    }
    nativeMapSignature=sig;
  }
  worldMapGrid.innerHTML = "";
  let markedCurrent = false;
  WORLDS.forEach((world, worldIndex) => {
    const unlocked = isWorldUnlocked(worldIndex);
    const completedCount = getWorldCompletedCount(world);
    const totalInWorld = world.levels.length;
    const coreLevels = getWorldCoreLevels(world);
    const coreCompletedCount = getWorldCoreCompletedCount(world);
    const isCoreCompleted = coreCompletedCount >= coreLevels.length;
    const isCompleted = completedCount >= totalInWorld;
    const bonusDone = isWorldBonusCompleted(world);
    const worldScore = getWorldScore(world);
    const isWeekendFeatured =
      weekendState.isLive &&
      weekendState.bonusOnFeaturedWorld &&
      weekendState.featuredWorldNumber === world.worldNumber;

    const card = document.createElement("article");
    card.className = "world-card";
    card.style.setProperty("--chapter",chapterColors[Math.floor(worldIndex/10) % chapterColors.length]);
    if (world.worldNumber % 10 === 0) card.classList.add("world-card--milestone");
    if (!markedCurrent && unlocked && !isCompleted) {
      markedCurrent = true;
      card.classList.add("world-card--focus");
    }
    card.setAttribute("role", "listitem");
    if (!unlocked) card.classList.add("world-card--locked");
    if (isCompleted) card.classList.add("world-card--completed");
    if (isWeekendFeatured) card.classList.add("world-card--weekend");

    const header = document.createElement("div");
    header.className = "world-card__header";

    const numEl = document.createElement("span");
    numEl.className = "world-card__number";
    numEl.textContent = `World ${world.worldNumber}`;

    const statusEl = document.createElement("span");
    statusEl.className = "world-status";
    if (!unlocked) {
      statusEl.classList.add("world-status--locked");
      statusEl.textContent = "Locked";
    } else if (isCompleted) {
      statusEl.classList.add("world-status--completed");
      statusEl.textContent = "Completed";
    } else if (isCoreCompleted) {
      statusEl.classList.add("world-status--unlocked");
      statusEl.textContent = "Bonus Next";
    } else {
      statusEl.classList.add("world-status--unlocked");
      statusEl.textContent = "Unlocked";
    }

    if (isWeekendFeatured) {
      const sprintBadge = document.createElement("span");
      sprintBadge.className = "world-weekend-badge";
      sprintBadge.textContent = `🔥 Sprint · ${weekendState.multiplier}x`;
      header.append(numEl, sprintBadge, statusEl);
    } else {
      header.append(numEl, statusEl);
    }

    const titleEl = document.createElement("h2");
    titleEl.className = "world-card__title";
    titleEl.textContent = world.title;

    const subtitleEl = document.createElement("p");
    subtitleEl.className = "world-card__subtitle";
    subtitleEl.textContent = world.subtitle;

    const topicsEl = document.createElement("div");
    topicsEl.className = "world-topics";
    world.topics.forEach((topic) => {
      const tag = document.createElement("span");
      tag.className = "world-topic-tag";
      tag.textContent = topic;
      topicsEl.appendChild(tag);
    });
    const bonusTag = document.createElement("span");
    bonusTag.className = "world-bonus-tag";
    bonusTag.textContent = bonusDone ? "★ Bonus Fixed" : "★ Bonus: Fix Error";
    topicsEl.appendChild(bonusTag);

    const statsEl = document.createElement("div");
    statsEl.className = "world-card__stats";

    const progressRow = document.createElement("div");
    progressRow.className = "world-card__stat-row";
    progressRow.innerHTML = `<span>Levels (incl. Bonus)</span><strong>${completedCount} / ${totalInWorld}</strong>`;

    const scoreRow = document.createElement("div");
    scoreRow.className = "world-card__stat-row";
    scoreRow.innerHTML = `<span>Score</span><strong>${worldScore} / ${totalInWorld * getBaseLevelPoints()}</strong>`;

    const miniBar = document.createElement("div");
    miniBar.className = "world-mini-bar";
    miniBar.setAttribute("role", "progressbar");
    miniBar.setAttribute("aria-label", `World ${world.worldNumber} progress`);
    miniBar.setAttribute("aria-valuemin", "0");
    miniBar.setAttribute("aria-valuemax", String(totalInWorld));
    miniBar.setAttribute("aria-valuenow", String(completedCount));
    world.levels.forEach(level => {
      const step = document.createElement("span");
      step.className = "world-progress-step";
      if (level.isBonus) step.classList.add("world-progress-step--bonus");
      if (gameState.levelScores.has(levelKey(world.worldNumber, level.levelNumber))) step.classList.add("is-done");
      step.setAttribute("aria-hidden", "true");
      miniBar.appendChild(step);
    });

    statsEl.append(progressRow, scoreRow, miniBar);
    const visual = document.createElement("div");
    visual.className = "world-card__visual";
    visual.dataset.scene = worldArtScenes[worldIndex] || "grid";
    visual.dataset.variant = String(worldIndex % 3);
    const image = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    image.setAttribute("viewBox", "0 0 240 96");
    image.setAttribute("aria-hidden", "true");
    image.setAttribute("focusable", "false");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "./public/ui-map-worlds.svg#" + visual.dataset.scene);
    image.appendChild(use);
    visual.append(header, image);
    if (card.classList.contains("world-card--focus")) {
      const next = document.createElement("span");
      next.className = "world-card__next-label";
      next.textContent = "UP NEXT";
      visual.appendChild(next);
    }
    card.appendChild(visual);
    if (world.worldNumber % 10 === 0) {
      const finale = document.createElement("span");
      finale.className = "world-card__milestone";
      finale.textContent = "◆ Chapter finale";
      card.appendChild(finale);
    }
    card.append(titleEl, subtitleEl, topicsEl, statsEl);

    if (!unlocked) {
      const lockNote = document.createElement("p");
      lockNote.className = "world-lock-note";
      const isAdminClosed = (remoteConfig.disabledWorlds || []).includes(world.worldNumber);
      lockNote.textContent = isAdminClosed
        ? "Temporarily closed by Admin"
        : requiresWorldLogin(worldIndex)
          ? `Log in or register to unlock World ${world.worldNumber}`
          : `Complete World ${world.worldNumber - 1} to unlock`;
      card.appendChild(lockNote);
    } else {
      const readyNote = document.createElement("p");
      readyNote.className = "world-card__ready-note";
      readyNote.textContent = isCompleted
        ? "All levels complete. Replay anytime."
        : isCoreCompleted
          ? "Fix the final error to finish this world."
          : completedCount > 0
            ? `${totalInWorld - completedCount} levels remaining.`
            : `${totalInWorld} levels, including the final repair.`;
      card.appendChild(readyNote);
    }

    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = unlocked ? "btn btn--primary btn--full" : "btn btn--ghost btn--full";
    if (!unlocked) {
      const isAdminClosed = (remoteConfig.disabledWorlds || []).includes(world.worldNumber);
      if (!isAdminClosed && requiresWorldLogin(worldIndex)) {
        actionBtn.textContent = "Login / Register to Unlock";
        actionBtn.addEventListener("click", () => {
          playSound("playClick");
          window.FFAnalytics?.gate(world.worldNumber);
          openAuthPromptModal(
            "register",
            campaignLoginPrompt(world.worldNumber)
          );
        });
      } else {
        actionBtn.disabled = true;
        actionBtn.textContent = "Locked";
      }
    } else {
      const firstIncompleteIdx = world.levels.findIndex(
        (lvl) => !gameState.levelScores.has(levelKey(world.worldNumber, lvl.levelNumber))
      );
      const startIndex = firstIncompleteIdx === -1 ? 0 : firstIncompleteIdx;
      const startLevel = world.levels[startIndex];
      actionBtn.textContent = isCompleted
        ? "Replay World"
        : completedCount > 0
          ? startLevel && startLevel.isBonus
            ? "Play Bonus: Fix Error"
            : `Continue (Level ${startIndex + 1})`
          : `Start World ${world.worldNumber}`;
      actionBtn.addEventListener("click", () => {
        playSound("playClick");
        openWorldLevel(worldIndex, startIndex);
      });
    }

    card.appendChild(actionBtn);
    if (!unlocked) card.addEventListener("click", () => shakeFeedback(statusEl));
    worldMapGrid.appendChild(card);
    if (worldIndex < 5 && motionAllowed()) {
      card.animate([{opacity:0,translate:"0 12px"},{opacity:1,translate:"0 0"}],
        {duration:380,delay:worldIndex*65,easing:"ease-out",fill:"backwards"});
    }
  });

  renderBadgesGrid();
  window.dispatchEvent(new Event("ff:map"));
}

function renderLevelDots() {
  if (currentMode === "practice" || currentMode === "daily" || currentMode === "timed" || currentMode === "multiplayer") {
    levelDots.innerHTML = "";
    levelDots.hidden = true;
    return;
  }

  levelDots.hidden = false;
  const world = getCurrentWorld();
  levelDots.innerHTML = "";
  world.levels.forEach((lvl, idx) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "level-dot";
    if (lvl.isBonus) {
      dot.classList.add("level-dot--bonus");
      dot.title = `Bonus: ${lvl.title}`;
      dot.setAttribute("aria-label", `Bonus Level: ${lvl.title}`);
    } else {
      dot.title = `Level ${lvl.levelNumber}: ${lvl.title}`;
      dot.setAttribute("aria-label", `Level ${lvl.levelNumber}: ${lvl.title}`);
    }
    if (gameState.levelScores.has(levelKey(world.worldNumber, lvl.levelNumber))) {
      dot.classList.add("level-dot--done");
    }
    if (idx === currentLevelIndex) {
      dot.classList.add("level-dot--current");
    }
    dot.addEventListener("click", () => {
      if (idx === currentLevelIndex) return;
      playSound("playClick");
      loadLevel(currentWorldIndex, idx, !lvl.interaction, true);
    });
    levelDots.appendChild(dot);
  });
}

function syncWorldSelect() {
  if (!worldSelect) return;
  worldSelect.innerHTML = "";

  WORLDS.forEach((world, idx) => {
    const option = document.createElement("option");
    const unlocked = isWorldUnlocked(idx);
    option.value = String(idx);
    option.disabled = !unlocked;
    option.textContent = unlocked
      ? `World ${world.worldNumber}: ${world.title}`
      : `🔒 World ${world.worldNumber}: ${world.title}`;
    worldSelect.appendChild(option);
  });

  worldSelect.value = String(currentWorldIndex);
}

function updateHud() {
  hudStreak.toggleAttribute("data-hot", currentMode === "campaign" && gameState.currentStreak >= 3);
  const mpLiveBar = document.getElementById("mp-live-bar");
  if (mpLiveBar) mpLiveBar.hidden = currentMode !== "multiplayer";

  if (currentMode === "practice") {
    worldSelect.hidden = true;
    worldLabel.hidden = false;
    worldLabel.textContent = practiceLevel?.reviewKey ? "Mistake review" : "Practice Mode (Offline)";
    hudLevelGroup.hidden = true;
    hudStreak.hidden = true;
    hudScoreBox.hidden = true;
    if (hudTimerBox) hudTimerBox.hidden = true;
    levelPointsBox.hidden = true;
    taskMetaEl.classList.add("task-meta--two");
    return;
  }

  if (currentMode === "daily") {
    worldSelect.hidden = true;
    worldLabel.hidden = false;
    const dStreak = Extras ? Extras.getEffectiveDailyStreak(dailyState) : 0;
    worldLabel.textContent = `Daily Challenge · 🔥 ${dStreak}d`;
    hudLevelGroup.hidden = true;
    hudStreak.hidden = false;
    hudScoreBox.hidden = false;
    if (hudTimerBox) hudTimerBox.hidden = true;
    levelPointsBox.hidden = false;
    taskMetaEl.classList.remove("task-meta--two");
    topbarStreak.textContent = String(dStreak);
    hudStreak.classList.toggle("hud-streak--hot", dStreak >= 3);
    totalScoreEl.textContent = String(dailyState.dailyTotalPoints || 0);
    levelPointsEl.textContent = `${getPotentialPoints()} pts`;
    return;
  }

  if (currentMode === "timed" && timedRun) {
    worldSelect.hidden = true;
    worldLabel.hidden = false;
    worldLabel.textContent = "⚡ Timed Mode";
    hudLevelGroup.hidden = false;
    hudStreak.hidden = false;
    hudScoreBox.hidden = false;
    if (hudTimerBox) hudTimerBox.hidden = false;
    levelPointsBox.hidden = false;
    taskMetaEl.classList.remove("task-meta--two");
    const doneRounds = timedRun.completedRounds || 0;
    const totalRounds = timedRun.totalRounds || 5;
    topbarLevel.textContent = `Sprint ${Math.min(timedRun.round + 1, totalRounds)} / ${totalRounds}`;
    progressFill.style.width = `${Math.round((doneRounds / totalRounds) * 100)}%`;
    gameProgressBar.setAttribute("aria-valuemax", String(totalRounds));
    gameProgressBar.setAttribute("aria-valuenow", String(doneRounds));
    topbarStreak.textContent = String(timedRun.streak || 0);
    hudStreak.classList.toggle("hud-streak--hot", (timedRun.streak || 0) >= 3);
    totalScoreEl.textContent = String(timedRun.totalScore || 0);
    levelPointsEl.textContent = `${getPotentialPoints()} + speed`;
    return;
  }

  if (currentMode === "multiplayer" && mpRun) {
    worldSelect.hidden = true;
    worldLabel.hidden = false;
    worldLabel.textContent = mpRun.isBotPractice ? "🤖 Bot Duel" : `⚔️ Room: ${mpRun.roomCode}`;
    hudLevelGroup.hidden = false;
    hudStreak.hidden = false;
    hudScoreBox.hidden = false;
    if (hudTimerBox) hudTimerBox.hidden = false;
    levelPointsBox.hidden = false;
    taskMetaEl.classList.remove("task-meta--two");
    const doneRounds = mpRun.completedRounds || 0;
    const totalRounds = mpRun.totalRounds || 5;
    topbarLevel.textContent = `Duel ${Math.min(mpRun.round + 1, totalRounds)} / ${totalRounds}`;
    progressFill.style.width = `${Math.round((doneRounds / totalRounds) * 100)}%`;
    gameProgressBar.setAttribute("aria-valuemax", String(totalRounds));
    gameProgressBar.setAttribute("aria-valuenow", String(doneRounds));
    topbarStreak.textContent = String(mpRun.streak || 0);
    hudStreak.classList.toggle("hud-streak--hot", (mpRun.streak || 0) >= 3);
    totalScoreEl.textContent = String(mpRun.totalScore || 0);
    levelPointsEl.textContent = `${getPotentialPoints()} + speed`;
    return;
  }

  worldSelect.hidden = false;
  worldLabel.hidden = true;
  if (hudTimerBox) hudTimerBox.hidden = true;
  syncWorldSelect();

  hudLevelGroup.hidden = false;
  hudStreak.hidden = false;
  hudScoreBox.hidden = false;
  levelPointsBox.hidden = false;
  taskMetaEl.classList.remove("task-meta--two");

  const world = getCurrentWorld();
  const level = getCurrentLevel();
  const totalLevels = world.levels.length;
  const completedCount = getWorldCompletedCount(world);
  const pct = Math.round((completedCount / totalLevels) * 100);

  topbarLevel.textContent = `Level ${level.levelNumber} / ${totalLevels}`;
  progressFill.style.width = `${pct}%`;
  gameProgressBar.setAttribute("aria-valuemax", String(totalLevels));
  gameProgressBar.setAttribute("aria-valuenow", String(completedCount));
  topbarStreak.textContent = String(gameState.currentStreak);
  hudStreak.classList.toggle("hud-streak--hot", gameState.currentStreak >= 3);
  totalScoreEl.textContent = String(getTotalScore());
  const ev = getWeekendEventState();
  const isWorldBoosted = ev.isLive && ev.bonusOnFeaturedWorld && ev.featuredWorldNumber === world.worldNumber;
  const claimTag = `${ev.eventKey}:world-${levelKey(world.worldNumber, level.levelNumber)}`;
  const canPreviewWeekend = isWorldBoosted && !gameState.weekendCreditedKeys.includes(claimTag);
  const basePot = getPotentialPoints();
  levelPointsEl.textContent = canPreviewWeekend
    ? `${Math.round(basePot * ev.multiplier)} pts (⚡${ev.multiplier}x)`
    : `${basePot} pts`;
}

function updateAssistControls() {
  const level = getCurrentLevel();
  if (!level) {
    hintBtn.disabled = true;
    showSolutionBtn.disabled = true;
    submitBtn.disabled = true;
    hintBtn.textContent = "Hint";
    updateHud();
    return;
  }

  const remainingHints = level.hints.length - hintsUsedCount;
  const penaltyText = currentMode === "practice" ? "" : `, -${getHintPenalty()} pts`;

  if (levelFinished) {
    hintBtn.disabled = true;
    showSolutionBtn.disabled = true;
    submitBtn.disabled = true;
    hintBtn.textContent =
      remainingHints === 0 ? "No Hints Left" : `Hint (${remainingHints} left${penaltyText})`;
  } else {
    hintBtn.disabled = remainingHints <= 0;
    showSolutionBtn.disabled = false;
    submitBtn.disabled = false;
    hintBtn.textContent =
      remainingHints > 0
        ? `Hint (${remainingHints} left${penaltyText})`
        : "No Hints Left";
  }

  updateHud();
}

function renderHints() {
  const level = getCurrentLevel();
  hintsContainer.innerHTML = "";

  if (!level || hintsUsedCount === 0) {
    hintsContainer.hidden = true;
    return;
  }

  hintsContainer.hidden = false;
  for (let i = 0; i < hintsUsedCount; i += 1) {
    const item = document.createElement("div");
    item.className = "hint-item";

    const label = document.createElement("span");
    label.className = "hint-item__label";
    label.textContent = `Hint ${i + 1} of ${level.hints.length}`;

    const text = document.createTextNode(level.hints[i]);
    item.appendChild(label);
    item.appendChild(text);
    hintsContainer.appendChild(item);
  }
}

function isIsoDateString(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isTimeString(value) {
  return typeof value === "string" && /^\d{2}:\d{2}$/.test(value);
}

function excelSerialToISODate(serial) {
  const epochUtc = Date.UTC(1899, 11, 30);
  const dt = new Date(epochUtc + Math.round(serial) * 86400000);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getCellRawInput(colIndex, rowIndex) {
  if (!hfInstance) return "";
  const address = { sheet: 0, row: rowIndex, col: colIndex };
  const formula = hfInstance.getCellFormula(address);
  if (formula !== undefined && formula !== null) {
    return formula;
  }
  const level = getCurrentLevel();
  const cellId = getCellId(colIndex, rowIndex);
  if (level && level.cells && (isIsoDateString(level.cells[cellId]) || isTimeString(level.cells[cellId]))) {
    return level.cells[cellId];
  }
  const value = hfInstance.getCellValue(address);
  if (level && level.isDateCellTarget && cellId === level.targetCell && typeof value === "number") {
    return excelSerialToISODate(value);
  }
  return formatCellValue(value);
}

function renderAllCells() {
  if (!hfInstance) return;
  const level = getCurrentLevel();
  const cfHighlights =
    interactiveState && interactiveState.cfHighlights ? interactiveState.cfHighlights : null;

  for (let r = 0; r < ROW_COUNT; r += 1) {
    for (let c = 0; c < COLUMNS.length; c += 1) {
      const cellId = getCellId(c, r);
      const cellEl = spreadsheetCells.get(cellId);
      if (!cellEl) continue;

      const value = hfInstance.getCellValue({ sheet: 0, row: r, col: c });
      const isSeeded = lockedCells.has(cellId);
      let formatted = formatCellValue(value);

      if (
        isSeeded &&
        level &&
        level.cells &&
        (isIsoDateString(level.cells[cellId]) || isTimeString(level.cells[cellId]))
      ) {
        formatted = level.cells[cellId];
      } else if (
        level &&
        level.isDateCellTarget &&
        cellId === level.targetCell &&
        typeof value === "number"
      ) {
        formatted = excelSerialToISODate(value);
      }

      const formattedText=String(formatted ?? "");
      if(cellEl.textContent!==formattedText)cellEl.textContent=formattedText;
      if(cellEl.title!==formattedText)cellEl.title=formattedText;
      const isTarget = Boolean(level && cellId === level.targetCell);
      const isReadOnly = isSeeded || Boolean(level?.interaction);
      const readonly=String(isReadOnly);
      if(cellEl.getAttribute("aria-readonly")!==readonly)cellEl.setAttribute("aria-readonly",readonly);
      const visibleValue=formattedText.trim().slice(0,120);
      const label=`Cell ${cellId}${isTarget?", answer cell":""}${visibleValue?", "+visibleValue:", empty"}${isReadOnly?", read only":""}`;
      if(cellEl.getAttribute("aria-label")!==label)cellEl.setAttribute("aria-label",label);

      const cfColor = cfHighlights ? cfHighlights.get(cellId) : null;
      cellEl.classList.toggle("cell--seeded", isSeeded);
      cellEl.classList.toggle("cell--header-row", isSeeded && r === 0);
      cellEl.classList.toggle("cell--target", Boolean(level && cellId === level.targetCell));
      cellEl.classList.toggle("cell--number", typeof value === "number");
      cellEl.classList.toggle("cell--error", isErrorValue(value));
      cellEl.classList.toggle("cell--cf-green", cfColor === "green");
      cellEl.classList.toggle("cell--cf-red", cfColor === "red");
      cellEl.classList.toggle("cell--cf-amber", cfColor === "amber");
    }
  }
}

function clearFormulaPointState() {
  formulaPointState.activeSpan = null;
  formulaPointState.anchorCell = null;
  formulaPointState.navCursor = null;
  formulaPointState.editTextMode = false;
  formulaPointState.isDragging = false;
  formulaPointState.justHandledPointer = false;
}

function isCellPopulated(colIndex, rowIndex) {
  if (!hfInstance) return false;
  if (colIndex < 0 || colIndex >= COLUMNS.length || rowIndex < 0 || rowIndex >= ROW_COUNT) {
    return false;
  }
  const val = hfInstance.getCellValue({ sheet: 0, row: rowIndex, col: colIndex });
  return val !== null && val !== undefined && val !== "";
}

function findExcelJumpTarget(startCol, startRow, dx, dy) {
  let c = startCol;
  let r = startRow;
  const nextC = c + dx;
  const nextR = r + dy;
  if (nextC < 0 || nextC >= COLUMNS.length || nextR < 0 || nextR >= ROW_COUNT) {
    return { colIndex: c, rowIndex: r };
  }

  const startPopulated = isCellPopulated(c, r);
  const nextPopulated = isCellPopulated(nextC, nextR);

  if (startPopulated && nextPopulated) {
    while (
      c + dx >= 0 &&
      c + dx < COLUMNS.length &&
      r + dy >= 0 &&
      r + dy < ROW_COUNT &&
      isCellPopulated(c + dx, r + dy)
    ) {
      c += dx;
      r += dy;
    }
    return { colIndex: c, rowIndex: r };
  }

  while (c + dx >= 0 && c + dx < COLUMNS.length && r + dy >= 0 && r + dy < ROW_COUNT) {
    c += dx;
    r += dy;
    if (isCellPopulated(c, r)) {
      return { colIndex: c, rowIndex: r };
    }
  }
  return { colIndex: c, rowIndex: r };
}

function highlightGridSelectionRectangle(startCell, endCell) {
  if (!spreadsheetGrid) return;
  spreadsheetGrid
    .querySelectorAll(".cell--ref-highlight")
    .forEach((el) => el.classList.remove("cell--ref-highlight"));
  const minCol = Math.min(startCell.colIndex, endCell.colIndex);
  const maxCol = Math.max(startCell.colIndex, endCell.colIndex);
  const minRow = Math.min(startCell.rowIndex, endCell.rowIndex);
  const maxRow = Math.max(startCell.rowIndex, endCell.rowIndex);
  for (let r = minRow; r <= maxRow; r += 1) {
    for (let c = minCol; c <= maxCol; c += 1) {
      const el = spreadsheetGrid.querySelector(`td[data-cell-id="${getCellId(c, r)}"]`);
      if (el) el.classList.add("cell--ref-highlight");
    }
  }
  const refLabel = formatRangeReference(startCell, endCell);
  if (activeCellRef) activeCellRef.textContent = refLabel;
  if (panelCellRef) panelCellRef.textContent = refLabel;
}

function cycleSingleRefDollar(token) {
  const m = token.match(/^(\$?)([A-F])(\$?)(10|[1-9])$/i);
  if (!m) return token;
  const colDollar = Boolean(m[1]);
  const col = m[2].toUpperCase();
  const rowDollar = Boolean(m[3]);
  const row = m[4];
  if (!colDollar && !rowDollar) return `$${col}$${row}`;
  if (colDollar && rowDollar) return `${col}$${row}`;
  if (!colDollar && rowDollar) return `$${col}${row}`;
  return `${col}${row}`;
}

function cycleAbsoluteRefAtCaret() {
  const val = formulaInput.value || "";
  if (!val.startsWith("=")) return false;

  const refRegex = /\$?[A-F]\$?(?:10|[1-9])(?::\$?[A-F]\$?(?:10|[1-9]))?/gi;
  const caret =
    typeof formulaInput.selectionStart === "number" ? formulaInput.selectionStart : val.length;

  let targetSpan = null;
  if (
    formulaPointState.activeSpan &&
    formulaPointState.activeSpan.start >= 0 &&
    formulaPointState.activeSpan.end <= val.length
  ) {
    targetSpan = formulaPointState.activeSpan;
  } else {
    let m = refRegex.exec(val);
    while (m) {
      if (caret >= m.index && caret <= m.index + m[0].length) {
        targetSpan = { start: m.index, end: m.index + m[0].length };
        break;
      }
      m = refRegex.exec(val);
    }
  }

  if (!targetSpan) return false;

  const origToken = val.slice(targetSpan.start, targetSpan.end);
  const cycled = origToken
    .split(":")
    .map((part) => cycleSingleRefDollar(part))
    .join(":");
  const nextVal = val.slice(0, targetSpan.start) + cycled + val.slice(targetSpan.end);
  const nextEnd = targetSpan.start + cycled.length;
  formulaInput.value = nextVal;
  formulaPointState.activeSpan = { start: targetSpan.start, end: nextEnd };
  if (typeof formulaInput.setSelectionRange === "function") {
    try {
      formulaInput.setSelectionRange(nextEnd, nextEnd);
    } catch {
      // Ignore unsupported environments
    }
  }
  highlightReferencedCellsInFormula(nextVal);
  return true;
}

function triggerAutoSumShortcut() {
  const level = getCurrentLevel();
  if (!level || level.interaction || levelFinished) return;
  const { colIndex, rowIndex } = selectedCell;
  const cellId = getCellId(colIndex, rowIndex);
  if (lockedCells.has(cellId)) return;

  const isNumericCell = (c, r) => {
    if (!hfInstance || c < 0 || r < 0 || c >= COLUMNS.length || r >= ROW_COUNT) return false;
    return typeof hfInstance.getCellValue({ sheet: 0, row: r, col: c }) === "number";
  };

  let ref = "";
  if (rowIndex > 0 && isNumericCell(colIndex, rowIndex - 1)) {
    let top = rowIndex - 1;
    while (top > 0 && isNumericCell(colIndex, top - 1)) top -= 1;
    ref = `${getCellId(colIndex, top)}:${getCellId(colIndex, rowIndex - 1)}`;
  } else if (colIndex > 0 && isNumericCell(colIndex - 1, rowIndex)) {
    let left = colIndex - 1;
    while (left > 0 && isNumericCell(left - 1, rowIndex)) left -= 1;
    ref = `${getCellId(left, rowIndex)}:${getCellId(colIndex - 1, rowIndex)}`;
  }

  formulaInput.value = ref ? `=SUM(${ref})` : "=SUM()";
  formulaInput.focus();
  clearFormulaPointState();
  const caretPos = ref ? formulaInput.value.length : 5;
  if (typeof formulaInput.setSelectionRange === "function") {
    try {
      formulaInput.setSelectionRange(caretPos, caretPos);
    } catch {
      // Ignore unsupported environments
    }
  }
  highlightReferencedCellsInFormula(formulaInput.value);
}

function highlightReferencedCellsInFormula(formulaStr) {
  if (!spreadsheetGrid) return;
  const isPointing = typeof formulaStr === "string" && formulaStr.trim().startsWith("=");
  spreadsheetGrid.classList.toggle("spreadsheet--pointing", isPointing);
  spreadsheetGrid
    .querySelectorAll(".cell--ref-highlight")
    .forEach((el) => el.classList.remove("cell--ref-highlight"));

  if (!isPointing) return;

  const stripped = formulaStr.replace(/"[^"]*"/g, "");
  const highlighted = new Set();

  const rangeRe = /\$?([A-F])\$?(10|[1-9]):\$?([A-F])\$?(10|[1-9])/gi;
  let match = rangeRe.exec(stripped);
  while (match) {
    const c1 = COLUMNS.indexOf(match[1].toUpperCase());
    const r1 = Number(match[2]) - 1;
    const c2 = COLUMNS.indexOf(match[3].toUpperCase());
    const r2 = Number(match[4]) - 1;
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r += 1) {
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c += 1) {
        highlighted.add(getCellId(c, r));
      }
    }
    match = rangeRe.exec(stripped);
  }

  const singleRe = /\$?([A-F])\$?(10|[1-9])(?![0-9A-Z])/gi;
  match = singleRe.exec(stripped);
  while (match) {
    highlighted.add(`${match[1].toUpperCase()}${match[2]}`);
    match = singleRe.exec(stripped);
  }

  highlighted.forEach((id) => {
    const cellEl = spreadsheetGrid.querySelector(`td[data-cell-id="${id}"]`);
    if (cellEl) cellEl.classList.add("cell--ref-highlight");
  });
}

function formatRangeReference(startCell, endCell) {
  if (
    startCell.colIndex === endCell.colIndex &&
    startCell.rowIndex === endCell.rowIndex
  ) {
    return getCellId(startCell.colIndex, startCell.rowIndex);
  }
  const minCol = Math.min(startCell.colIndex, endCell.colIndex);
  const maxCol = Math.max(startCell.colIndex, endCell.colIndex);
  const minRow = Math.min(startCell.rowIndex, endCell.rowIndex);
  const maxRow = Math.max(startCell.rowIndex, endCell.rowIndex);
  return `${getCellId(minCol, minRow)}:${getCellId(maxCol, maxRow)}`;
}

function canPointInsertIntoFormula() {
  const level = getCurrentLevel();
  if (!level || level.interaction || levelFinished || formulaInput.readOnly) {
    return false;
  }
  const editingId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);
  if (lockedCells.has(editingId)) return false;

  const val = formulaInput.value || "";
  if (!val.startsWith("=")) return false;

  const caret =
    typeof formulaInput.selectionStart === "number"
      ? formulaInput.selectionStart
      : val.length;
  if (formulaPointState.activeSpan && caret === formulaPointState.activeSpan.end) {
    return true;
  }

  const beforeCaret = val.slice(0, caret).trimEnd();
  return /[=(,;+\-*/^&<>:]$/.test(beforeCaret);
}

function applyPointedReference(refString) {
  const val = formulaInput.value || "";
  let start;
  let end;

  if (
    formulaPointState.activeSpan &&
    formulaPointState.activeSpan.start >= 0 &&
    formulaPointState.activeSpan.end <= val.length
  ) {
    start = formulaPointState.activeSpan.start;
    end = formulaPointState.activeSpan.end;
  } else {
    start =
      typeof formulaInput.selectionStart === "number"
        ? formulaInput.selectionStart
        : val.length;
    end =
      typeof formulaInput.selectionEnd === "number"
        ? formulaInput.selectionEnd
        : start;
  }

  const nextVal = val.slice(0, start) + refString + val.slice(end);
  const nextEnd = start + refString.length;
  formulaInput.value = nextVal;
  formulaPointState.activeSpan = { start, end: nextEnd };

  formulaInput.focus();
  if (typeof formulaInput.setSelectionRange === "function") {
    try {
      formulaInput.setSelectionRange(nextEnd, nextEnd);
    } catch {
      // Ignore selection range errors on unsupported mock inputs
    }
  }
  highlightReferencedCellsInFormula(nextVal);
}

function selectCell(colIndex, rowIndex, focusInput = false, preserveRangeAnchor = false) {
  const clampedCol = Math.max(0, Math.min(COLUMNS.length - 1, colIndex));
  const clampedRow = Math.max(0, Math.min(ROW_COUNT - 1, rowIndex));
  selectedCell = { colIndex: clampedCol, rowIndex: clampedRow };
  clearFormulaPointState();
  if (!preserveRangeAnchor) {
    gridRangeAnchor = null;
    gridRangeEnd = null;
  }

  const cellId = getCellId(clampedCol, clampedRow);

  spreadsheetGrid
    .querySelectorAll(".cell--selected, td[tabindex='0']")
    .forEach((el) => {el.classList.remove("cell--selected");el.tabIndex=-1;el.setAttribute("aria-selected","false")});
  spreadsheetGrid
    .querySelectorAll(".header--active")
    .forEach((el) => el.classList.remove("header--active"));

  const targetCell = spreadsheetGrid.querySelector(`td[data-cell-id="${cellId}"]`);
  if (targetCell) {
    targetCell.classList.add("cell--selected");
    targetCell.tabIndex=0;
    targetCell.setAttribute("aria-selected","true");
  }

  const colHeader = spreadsheetGrid.querySelector(`th[data-col="${COLUMNS[clampedCol]}"]`);
  const rowHeader = spreadsheetGrid.querySelector(`th[data-row="${clampedRow + 1}"]`);
  if (colHeader) colHeader.classList.add("header--active");
  if (rowHeader) rowHeader.classList.add("header--active");

  activeCellRef.textContent = cellId;
  panelCellRef.textContent = cellId;
  formulaInput.value = getCellRawInput(clampedCol, clampedRow);
  const level = getCurrentLevel();
  formulaInput.readOnly = Boolean(level && level.interaction) || lockedCells.has(cellId) || !level;
  highlightReferencedCellsInFormula(formulaInput.value);

  if (focusInput && !formulaInput.readOnly) {
    formulaInput.focus();
  }
}

let currentCompletionReward = null;
function setFeedback(message, variant = "neutral", detail = "", reward = null) {
  currentCompletionReward = variant === "success" ? reward : null;
  feedbackBox.className = "feedback-box";
  if (variant === "success") {
    feedbackBox.classList.add("feedback-box--success");
  } else if (variant === "error") {
    feedbackBox.classList.add("feedback-box--error");
  } else if (variant === "info") {
    feedbackBox.classList.add("feedback-box--info");
  }

  feedbackBox.textContent = message;
  if (detail) {
    const detailEl = document.createElement("span");
    detailEl.className = "feedback-detail";
    detailEl.textContent = detail;
    feedbackBox.appendChild(detailEl);
  }
}

function showNewBadgesBanner(badges) {
  if (!badges.length) {
    newBadgesBanner.hidden = true;
    newBadgesBanner.textContent = "";
    return;
  }
  const names = badges.map((b) => `${b.icon} ${b.name}`).join(" · ");
  newBadgesBanner.textContent = `Badge Unlocked: ${names}`;
  newBadgesBanner.hidden = false;
}

function showExplanation(text) {
  explanationText.textContent = text;
  explanationBox.hidden = false;
}

function hideMistakeTutor() {
  mistakeActions.hidden = true;
  explainMistakeBtn.disabled = false;
  explainMistakeBtn.textContent = "Explain my mistake";
  mistakeExplanationBox.hidden = true;
  mistakeExplanationText.textContent = "";
}

let pendingAuthContextPrompt = "";

function openAuthPromptModal(mode = "register", promptText = "") {
  if (typeof window.__openAuthModal === "function") {
    window.__openAuthModal(mode, { promptText });
    return;
  }
  const authOverlayEl = document.getElementById("auth-overlay");
  const authCtxBannerEl = document.getElementById("auth-context-banner");
  if (authCtxBannerEl) {
    if (promptText) {
      authCtxBannerEl.textContent = promptText;
      authCtxBannerEl.hidden = false;
    } else {
      authCtxBannerEl.hidden = true;
    }
  }
  if (authOverlayEl) authOverlayEl.hidden = false;
}

function hideGuestSavePrompts() {
  if (taskGuestPrompt) taskGuestPrompt.hidden = true;
  if (celebrationGuestPrompt) celebrationGuestPrompt.hidden = true;
}

function showTaskGuestPrompt(title, detail, authPromptText = "") {
  if (isPlayerLoggedIn()) {
    hideGuestSavePrompts();
    return;
  }
  pendingAuthContextPrompt = authPromptText || `${title} ${detail}`.trim();
  if (taskGuestPromptTitle) taskGuestPromptTitle.textContent = title;
  if (taskGuestPromptText) taskGuestPromptText.textContent = detail;
  if (taskGuestPrompt) taskGuestPrompt.hidden = false;
}

function hideCompletionUI() {
  newBadgesBanner.hidden = true;
  newBadgesBanner.textContent = "";
  explanationBox.hidden = true;
  explanationText.textContent = "";
  if (taskGuestPrompt) taskGuestPrompt.hidden = true;
  nextLevelBtn.hidden = true;
  nextWorldBtn.hidden = true;
  if (nextTimedBtn) nextTimedBtn.hidden = true;
  const nextMpBtn = document.getElementById("next-mp-btn");
  if (nextMpBtn) nextMpBtn.hidden = true;
  document.getElementById("review-next").hidden = true;
  practiceAnotherBtn.hidden = true;
  if (viewCertificateBtn) viewCertificateBtn.hidden = true;
  if (viewLeaderboardBtn) viewLeaderboardBtn.hidden = true;
  backToMapBtn.hidden = true;
  if (dailyHomeBtn) dailyHomeBtn.hidden = true;
}

function showAdvanceButtons() {
  if (currentMode === "practice") {
    nextLevelBtn.hidden = true;
    nextWorldBtn.hidden = true;
    if (nextTimedBtn) nextTimedBtn.hidden = true;
    practiceAnotherBtn.hidden = Boolean(practiceLevel?.reviewKey);
    if (viewCertificateBtn) viewCertificateBtn.hidden = true;
    if (viewLeaderboardBtn) viewLeaderboardBtn.hidden = true;
    backToMapBtn.hidden = false;
    if (dailyHomeBtn) dailyHomeBtn.hidden = !practiceLevel?.reviewKey;
    if (practiceLevel?.reviewKey) window.dispatchEvent(new Event("ff:reviewed"));
    return;
  }

  if (currentMode === "daily") {
    nextLevelBtn.hidden = true;
    nextWorldBtn.hidden = true;
    if (nextTimedBtn) nextTimedBtn.hidden = true;
    practiceAnotherBtn.hidden = true;
    if (viewCertificateBtn) viewCertificateBtn.hidden = true;
    if (viewLeaderboardBtn) viewLeaderboardBtn.hidden = false;
    backToMapBtn.hidden = false;
    if (dailyHomeBtn) dailyHomeBtn.hidden = false;
    return;
  }

  if (currentMode === "timed" && timedRun) {
    nextLevelBtn.hidden = true;
    nextWorldBtn.hidden = true;
    practiceAnotherBtn.hidden = true;
    if (viewCertificateBtn) viewCertificateBtn.hidden = true;
    const moreLeft = timedRun.round + 1 < timedRun.totalRounds;
    if (nextTimedBtn) {
      nextTimedBtn.textContent = moreLeft ? `Next Timed Challenge (${timedRun.round + 2}/${timedRun.totalRounds})` : "Play Timed Sprint Again";
      nextTimedBtn.hidden = false;
    }
    if (viewLeaderboardBtn) viewLeaderboardBtn.hidden = false;
    backToMapBtn.hidden = false;
    if (dailyHomeBtn) dailyHomeBtn.hidden = false;
    return;
  }

  if (currentMode === "multiplayer" && mpRun) {
    nextLevelBtn.hidden = true;
    nextWorldBtn.hidden = true;
    if (nextTimedBtn) nextTimedBtn.hidden = true;
    practiceAnotherBtn.hidden = true;
    if (viewCertificateBtn) viewCertificateBtn.hidden = true;
    if (viewLeaderboardBtn) viewLeaderboardBtn.hidden = true;
    const nextMpBtn = document.getElementById("next-mp-btn");
    const moreLeft = mpRun.round + 1 < mpRun.totalRounds;
    if (nextMpBtn) {
      nextMpBtn.textContent = moreLeft
        ? `Next Duel Round (${mpRun.round + 2}/${mpRun.totalRounds})`
        : "🏆 View Final Match Standings";
      // Round changes are synchronized automatically by the duel protocol.
      nextMpBtn.hidden = true;
    }
    backToMapBtn.hidden = false;
    if (dailyHomeBtn) dailyHomeBtn.hidden = false;
    return;
  }

  const world = getCurrentWorld();
  const isLastLevel = currentLevelIndex === world.levels.length - 1;
  const nextLvl = !isLastLevel ? world.levels[currentLevelIndex + 1] : null;
  const hasNextWorld = currentWorldIndex < WORLDS.length - 1;

  practiceAnotherBtn.hidden = true;
  if (nextTimedBtn) nextTimedBtn.hidden = true;
  if (dailyHomeBtn) dailyHomeBtn.hidden = true;
  if (viewLeaderboardBtn) viewLeaderboardBtn.hidden = true;
  if (viewCertificateBtn) viewCertificateBtn.hidden = !isAllCampaignCompleted();

  if (!isLastLevel) {
    nextLevelBtn.textContent = nextLvl && nextLvl.isBonus ? "Next: Bonus (Fix Error)" : "Next Level";
    nextLevelBtn.hidden = false;
    nextWorldBtn.hidden = true;
    backToMapBtn.hidden = true;
  } else {
    nextLevelBtn.hidden = true;
    nextLevelBtn.textContent = "Next Level";
    if (hasNextWorld && isWorldUnlocked(currentWorldIndex + 1)) {
      nextWorldBtn.textContent = `Continue to World ${WORLDS[currentWorldIndex + 1].worldNumber}`;
      nextWorldBtn.hidden = false;
    } else {
      nextWorldBtn.hidden = true;
    }
    backToMapBtn.hidden = false;
  }
}

function startConfetti() {
  if (!motionAllowed()) {
    return;
  }

  const ctx = confettiCanvas.getContext("2d");
  if (!ctx) return;

  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  const colors = ["#107c41", "#22b563", "#f5b82e", "#e8f5ee", "#16a34a"];
  const particles = Array.from({ length: nativePerformanceMode ? 32 : 90 }, () => ({
    x: Math.random() * confettiCanvas.width,
    y: -20 - Math.random() * 240,
    w: 7 + Math.random() * 6,
    h: 5 + Math.random() * 5,
    vx: (Math.random() - 0.5) * 3.5,
    vy: 2.5 + Math.random() * 4,
    angle: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.2,
    color: colors[Math.floor(Math.random() * colors.length)],
  }));

  if (confettiAnimId) {
    window.cancelAnimationFrame(confettiAnimId);
  }

  let frame = 0;
  function tick() {
    frame += 1;
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

    particles.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.angle += p.spin;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });

    if (frame < (nativePerformanceMode ? 90 : 160) && !document.hidden) {
      confettiAnimId = window.requestAnimationFrame(tick);
    } else {
      ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
      confettiAnimId = null;
    }
  }

  confettiAnimId = window.requestAnimationFrame(tick);
}

function stopConfetti() {
  if (confettiAnimId) {
    window.cancelAnimationFrame(confettiAnimId);
    confettiAnimId = null;
  }
  const ctx = confettiCanvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }
}

function openCelebration(world, newlyUnlockedBadges) {
  playSound("playWorldComplete");
  celebrationWorldIndex = WORLDS.findIndex((w) => w.worldNumber === world.worldNumber);
  if (celebrationWorldIndex < 0) celebrationWorldIndex = currentWorldIndex;

  const worldScore = getWorldScore(world);
  const maxWorldScore = world.levels.length * getBaseLevelPoints();
  const hasNextWorld = currentWorldIndex < WORLDS.length - 1;
  const allWorldsDone = WORLDS.every(
    (w) => getWorldCompletedCount(w) >= w.levels.length
  );

  if (allWorldsDone && Extras && !playerProfile.completionDate) {
    playerProfile.completionDate = Extras.getTodayDateKey();
    Extras.saveProfile(playerProfile);
  }
  updateStartExtrasUI();

  celebrationPill.textContent = `World ${world.worldNumber} Complete`;
  celebrationTitle.textContent = `${world.title} Mastered!`;
  const nextWorldMessage = getNextWorldCompletionMessage(currentWorldIndex);
  celebrationSubtitle.textContent = nextWorldMessage
    ? `World ${world.worldNumber} complete! ${nextWorldMessage}`
    : allWorldsDone
      ? `Incredible work! You completed all ${WORLDS.length} worlds of Formula Fable with ${getTotalScore()} total points.`
      : `You completed World ${world.worldNumber}: ${world.title} with ${worldScore} points!`;

  celebrationScore.textContent = `${worldScore} / ${maxWorldScore}`;
  celebrationStreak.textContent = `🔥 ${gameState.currentStreak}`;

  celebrationBadges.innerHTML = "";
  if (newlyUnlockedBadges.length > 0) {
    celebrationBadges.hidden = false;
    newlyUnlockedBadges.forEach((badge) => {
      const pill = document.createElement("span");
      pill.className = "celebration-badge-pill";
      pill.textContent = `${badge.icon} ${badge.name}`;
      celebrationBadges.appendChild(pill);
    });
  } else {
    celebrationBadges.hidden = true;
  }

  if (celebrationCertificateBtn) {
    celebrationCertificateBtn.hidden = !isAllCampaignCompleted();
  }

  if (hasNextWorld && isWorldUnlocked(currentWorldIndex + 1)) {
    celebrationNextWorldBtn.textContent = `Continue to World ${world.worldNumber + 1}`;
    celebrationNextWorldBtn.hidden = false;
  } else {
    celebrationNextWorldBtn.hidden = true;
  }

  // Do not interrupt the three playable guest worlds with campaign signup prompts.
  // When the next world actually requires sign-in, offer it even to a zero-point learner.
  const atGuestGate = hasNextWorld &&
    currentWorldIndex === GUEST_WORLD_LIMIT - 1 &&
    requiresWorldLogin(currentWorldIndex + 1) &&
    !(remoteConfig.disabledWorlds || []).includes(world.worldNumber + 1);
  if (atGuestGate) {
    const earnedTitle = worldScore > 0
      ? `🎉 ${getTotalScore()} total points earned!`
      : "Ready for your next world?";
    const earnedMsg = `Create a free account or sign in to continue to World ${GUEST_WORLD_LIMIT + 1}. Keep your progress and sync across devices.`;
    pendingAuthContextPrompt = campaignLoginPrompt(GUEST_WORLD_LIMIT + 1);
    window.FFAnalytics?.gate(GUEST_WORLD_LIMIT + 1);
    if (celebrationGuestPromptTitle) celebrationGuestPromptTitle.textContent = earnedTitle;
    if (celebrationGuestPromptText) celebrationGuestPromptText.textContent = earnedMsg;
    if (celebrationGuestPrompt) celebrationGuestPrompt.hidden = false;
    showTaskGuestPrompt(earnedTitle, earnedMsg, pendingAuthContextPrompt);
  } else {
    hideGuestSavePrompts();
  }

  celebrationOverlay.classList.toggle("is-milestone",world.worldNumber % 10 === 0);
  celebrationOverlay.hidden = false;
  revealWorldScore(worldScore,maxWorldScore);
  syncBackgroundMusic();
  startConfetti();
}

function closeCelebration() {
  cancelAnimationFrame(scoreFrame);
  celebrationOverlay.hidden = true;
  stopConfetti();
  syncBackgroundMusic();
}

function matchesExpectedAnswer(actualValue, expectedValue, level = null) {
  if (!isErrorValue(actualValue) && actualValue !== null && actualValue !== undefined) {
    if (typeof expectedValue === "number") {
      if (typeof actualValue === "number" && Math.abs(actualValue - expectedValue) < 1e-6) {
        return true;
      }
    } else if (typeof expectedValue === "boolean") {
      if (actualValue === expectedValue) {
        return true;
      }
    } else if (
      String(actualValue).trim().toLowerCase() === String(expectedValue).trim().toLowerCase()
    ) {
      return true;
    }
  }

  if (level && Array.isArray(level.alternateAnswers)) {
    return level.alternateAnswers.some((alt) => matchesExpectedAnswer(actualValue, alt, null));
  }

  return false;
}

function formulaContainsRequiredRefs(formula, requiredRefs = []) {
  if (!requiredRefs.length) return true;
  return requiredRefs.every((ref) => {
    const col = ref[0];
    const row = ref.slice(1);
    const pattern = new RegExp(`\\$?${col}\\$?${row}(?![0-9])`, "i");
    return pattern.test(formula);
  });
}

function setCellEngineValue(colIndex, rowIndex, rawInput) {
  if (!hfInstance) return;
  const normalized = rawInput === "" ? null : rawInput;
  hfInstance.setCellContents({ sheet: 0, row: rowIndex, col: colIndex }, [[normalized]]);
  renderAllCells();
}

function clearInteractiveStage() {
  interactiveState = null;
  if (interactiveStage) {
    interactiveStage.innerHTML = "";
    interactiveStage.hidden = true;
  }
}

function computePivotPreviewText(level, state) {
  const rows = state.zones.rows || [];
  const values = state.zones.values || [];
  const cols = state.zones.columns || [];

  if (!rows.length && !values.length && !cols.length) {
    return "Preview: Drop or tap fields above to see how your Pivot Table summarizes the data.";
  }

  if (rows.length === 1 && values.length === 1 && level && level.cells) {
    const rowCol = COLUMNS.find((col) => level.cells[`${col}1`] === rows[0]);
    const valCol = COLUMNS.find((col) => level.cells[`${col}1`] === values[0]);
    if (rowCol && valCol) {
      const totals = new Map();
      for (let r = 2; r <= ROW_COUNT; r += 1) {
        const key = level.cells[`${rowCol}${r}`];
        const num = Number(level.cells[`${valCol}${r}`]);
        if (key && level.cells[`${valCol}${r}`] !== undefined && !Number.isNaN(num)) {
          totals.set(key, (totals.get(key) || 0) + num);
        }
      }
      if (totals.size > 0) {
        const summary = Array.from(totals.entries())
          .map(([k, sum]) => `${k}: $${sum}`)
          .join(" · ");
        return `Live Pivot Preview (${rows[0]} × Sum of ${values[0]}): ${summary}`;
      }
    }
  }

  const parts = [];
  if (rows.length) parts.push(`Rows: ${rows.join(", ")}`);
  if (cols.length) parts.push(`Columns: ${cols.join(", ")}`);
  if (values.length) parts.push(`Values: Sum(${values.join(", ")})`);
  return `Configured Layout -> ${parts.join(" | ")}`;
}

function renderPivotZonesAndPreview(level, cfg, poolEl, zonesEl, previewEl) {
  poolEl.querySelectorAll(".pivot-chip").forEach((chip) => {
    chip.classList.toggle("pivot-chip--active", interactiveState.activeField === chip.dataset.field);
  });

  cfg.zones.forEach((z) => {
    const zoneEl = zonesEl.querySelector(`.pivot-zone[data-zone-id="${z.id}"]`);
    if (!zoneEl) return;
    const itemsEl = zoneEl.querySelector(".pivot-zone__items");
    itemsEl.innerHTML = "";
    const placed = interactiveState.zones[z.id] || [];
    placed.forEach((field) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "pivot-placed";
      btn.textContent = `${field} ×`;
      btn.title = `Remove ${field} from ${z.label}`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (levelFinished) return;
        playSound("playClick");
        interactiveState.zones[z.id] = interactiveState.zones[z.id].filter((f) => f !== field);
        renderPivotZonesAndPreview(level, cfg, poolEl, zonesEl, previewEl);
      });
      itemsEl.appendChild(btn);
    });
  });

  previewEl.textContent = computePivotPreviewText(level, interactiveState);
}

function placeFieldInPivotZone(level, cfg, field, targetZoneId, poolEl, zonesEl, previewEl) {
  if (!field || levelFinished) return;
  Object.keys(interactiveState.zones).forEach((zId) => {
    interactiveState.zones[zId] = interactiveState.zones[zId].filter((f) => f !== field);
  });
  interactiveState.zones[targetZoneId].push(field);
  interactiveState.activeField = null;
  renderPivotZonesAndPreview(level, cfg, poolEl, zonesEl, previewEl);
}

function updateCFRuleHighlights(cfg, previewEl) {
  if (!interactiveState || !cfg || !cfg.watchRange || !hfInstance) return;
  const highlights = new Map();
  const { col, startRow, endRow } = cfg.watchRange;
  const rawThresh = String(interactiveState.threshold ?? "").trim();
  const numThresh = Number(rawThresh);
  let matchCount = 0;

  if (rawThresh !== "" && !Number.isNaN(numThresh)) {
    for (let r = startRow; r <= endRow; r += 1) {
      const val = hfInstance.getCellValue({ sheet: 0, row: r, col });
      if (typeof val !== "number") continue;
      const matches =
        (interactiveState.operator === "gt" && val > numThresh) ||
        (interactiveState.operator === "lt" && val < numThresh) ||
        (interactiveState.operator === "eq" && Math.abs(val - numThresh) < 1e-6);
      if (matches) {
        highlights.set(getCellId(col, r), interactiveState.color);
        matchCount += 1;
      }
    }
  }

  interactiveState.cfHighlights = highlights;
  renderAllCells();

  const colLetter = COLUMNS[col];
  const rangeLabel = `${colLetter}${startRow + 1}:${colLetter}${endRow + 1}`;
  previewEl.textContent =
    rawThresh !== "" && !Number.isNaN(numThresh)
      ? `Rule Preview (${rangeLabel}): ${matchCount} cell${matchCount === 1 ? "" : "s"} highlighted in ${interactiveState.color}.`
      : `Configure condition, threshold value, and color to preview highlights on ${rangeLabel}.`;
}

function updateValidationPreview(previewEl) {
  if (!interactiveState) return;
  previewEl.innerHTML = "";

  const label = document.createElement("span");
  const rawItems = String(interactiveState.itemsRaw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (interactiveState.allow !== "list") {
    label.textContent =
      interactiveState.allow === "whole"
        ? "Preview: Cell allows any whole number (no dropdown shown)."
        : "Preview: Any value allowed (no dropdown shown).";
    previewEl.appendChild(label);
    return;
  }

  label.textContent = "Live B2 Dropdown Preview:";
  const select = document.createElement("select");
  select.className = "practice-select";
  select.setAttribute("aria-label", "Data validation dropdown preview");

  if (!rawItems.length) {
    const emptyOpt = document.createElement("option");
    emptyOpt.textContent = "(Add comma-separated items above)";
    select.appendChild(emptyOpt);
  } else {
    rawItems.forEach((item) => {
      const opt = document.createElement("option");
      opt.value = item;
      opt.textContent = item;
      select.appendChild(opt);
    });
  }

  previewEl.append(label, select);
}

function renderInteractiveStage(level) {
  if (!interactiveStage) return;

  if (!level || !level.interaction) {
    clearInteractiveStage();
    formulaInput.placeholder = "Type formula (=…)";
    return;
  }

  formulaInput.placeholder = "Use the interactive tools below";
  interactiveStage.innerHTML = "";
  interactiveStage.hidden = false;

  const promptEl = document.createElement("p");
  promptEl.className = "interactive-stage__prompt";

  if (level.interaction === "choice" && level.choiceConfig) {
    const cfg = level.choiceConfig;
    interactiveState = { mode: "choice", selectedId: null };
    promptEl.textContent = cfg.prompt || "Select the best Excel action or tool:";

    const gridEl = document.createElement("div");
    gridEl.className = "choice-grid";

    cfg.options.forEach((opt) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "choice-card";
      card.dataset.optionId = opt.id;

      const icon = document.createElement("span");
      icon.className = "choice-card__icon";
      icon.textContent = opt.icon || "📊";

      const textWrap = document.createElement("span");
      const title = document.createElement("span");
      title.className = "choice-card__label";
      title.textContent = opt.label;
      const detail = document.createElement("span");
      detail.className = "choice-card__detail";
      detail.textContent = opt.detail || "";
      textWrap.append(title, detail);

      card.append(icon, textWrap);
      card.addEventListener("click", () => {
        if (levelFinished) return;
        playSound("playClick");
        interactiveState.selectedId = opt.id;
        gridEl.querySelectorAll(".choice-card").forEach((c) => {
          c.classList.toggle("choice-card--selected", c.dataset.optionId === opt.id);
        });
        formulaInput.value = opt.label;
      });
      gridEl.appendChild(card);
    });

    interactiveStage.append(promptEl, gridEl);
    return;
  }

  if (level.interaction === "drag" && level.dragConfig) {
    const cfg = level.dragConfig;
    const zonesMap = {};
    cfg.zones.forEach((z) => {
      zonesMap[z.id] = [];
    });
    interactiveState = { mode: "drag", activeField: null, zones: zonesMap };
    promptEl.textContent =
      cfg.prompt || "Drag fields (or tap a field, then tap a box) into Pivot Table areas:";

    const poolEl = document.createElement("div");
    poolEl.className = "pivot-pool";

    const zonesEl = document.createElement("div");
    zonesEl.className = "pivot-zones";

    const previewEl = document.createElement("div");
    previewEl.className = "pivot-preview";

    cfg.fields.forEach((field) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "pivot-chip";
      chip.draggable = true;
      chip.dataset.field = field;
      chip.textContent = `⠿ ${field}`;

      chip.addEventListener("dragstart", (e) => {
        if (e.dataTransfer) {
          e.dataTransfer.setData("text/plain", field);
          e.dataTransfer.effectAllowed = "move";
        }
        interactiveState.activeField = field;
        renderPivotZonesAndPreview(level, cfg, poolEl, zonesEl, previewEl);
      });

      chip.addEventListener("click", () => {
        if (levelFinished) return;
        if (chip.dataset.skipNextClick === "true") {
          delete chip.dataset.skipNextClick;
          return;
        }
        playSound("playClick");
        interactiveState.activeField = interactiveState.activeField === field ? null : field;
        renderPivotZonesAndPreview(level, cfg, poolEl, zonesEl, previewEl);
      });

      if (typeof window.PointerEvent === "function") {
        chip.addEventListener("pointerdown", (e) => {
          if (levelFinished || e.pointerType === "mouse") return;
          const startX = e.clientX;
          const startY = e.clientY;
          const pointerId = e.pointerId;
          const finishTouchDrag = (upEvent) => {
            if (upEvent.pointerId !== pointerId) return;
            document.removeEventListener("pointerup", finishTouchDrag);
            document.removeEventListener("pointercancel", finishTouchDrag);
            const movedDist = Math.hypot(upEvent.clientX - startX, upEvent.clientY - startY);
            if (movedDist < 14 || typeof document.elementFromPoint !== "function") return;
            const dropTarget = document.elementFromPoint(upEvent.clientX, upEvent.clientY)?.closest?.(".pivot-zone");
            if (dropTarget && dropTarget.dataset && dropTarget.dataset.zoneId) {
              chip.dataset.skipNextClick = "true";
              playSound("playClick");
              placeFieldInPivotZone(level, cfg, field, dropTarget.dataset.zoneId, poolEl, zonesEl, previewEl);
            }
          };
          document.addEventListener("pointerup", finishTouchDrag);
          document.addEventListener("pointercancel", finishTouchDrag);
        });
      }

      poolEl.appendChild(chip);
    });

    cfg.zones.forEach((z) => {
      const zoneEl = document.createElement("div");
      zoneEl.className = "pivot-zone";
      zoneEl.dataset.zoneId = z.id;
      zoneEl.tabIndex = 0;

      const title = document.createElement("span");
      title.className = "pivot-zone__title";
      title.textContent = z.label;

      const items = document.createElement("div");
      items.className = "pivot-zone__items";

      zoneEl.append(title, items);

      zoneEl.addEventListener("dragover", (e) => {
        e.preventDefault();
        zoneEl.classList.add("pivot-zone--over");
      });
      zoneEl.addEventListener("dragleave", () => {
        zoneEl.classList.remove("pivot-zone--over");
      });
      zoneEl.addEventListener("drop", (e) => {
        e.preventDefault();
        zoneEl.classList.remove("pivot-zone--over");
        const droppedField =
          (e.dataTransfer && e.dataTransfer.getData("text/plain")) || interactiveState.activeField;
        if (droppedField) {
          playSound("playClick");
          placeFieldInPivotZone(level, cfg, droppedField, z.id, poolEl, zonesEl, previewEl);
        }
      });
      zoneEl.addEventListener("click", () => {
        if (levelFinished || !interactiveState.activeField) return;
        playSound("playClick");
        placeFieldInPivotZone(
          level,
          cfg,
          interactiveState.activeField,
          z.id,
          poolEl,
          zonesEl,
          previewEl
        );
      });
      zoneEl.addEventListener("keydown", (e) => {
        if ((e.key === "Enter" || e.key === " ") && interactiveState.activeField) {
          e.preventDefault();
          playSound("playClick");
          placeFieldInPivotZone(
            level,
            cfg,
            interactiveState.activeField,
            z.id,
            poolEl,
            zonesEl,
            previewEl
          );
        }
      });

      zonesEl.appendChild(zoneEl);
    });

    interactiveStage.append(promptEl, poolEl, zonesEl, previewEl);
    renderPivotZonesAndPreview(level, cfg, poolEl, zonesEl, previewEl);
    return;
  }

  if (level.interaction === "rule" && level.ruleConfig) {
    const cfg = level.ruleConfig;
    promptEl.textContent = cfg.prompt || "Configure the rule below and click Submit:";

    if (cfg.mode === "conditional-formatting") {
      interactiveState = {
        mode: "rule",
        subMode: "conditional-formatting",
        operator: "gt",
        threshold: "",
        color: "green",
        cfHighlights: new Map(),
      };

      const gridEl = document.createElement("div");
      gridEl.className = "rule-builder__grid";

      const opField = document.createElement("label");
      opField.className = "rule-field";
      const opLabel = document.createElement("span");
      opLabel.className = "practice-control__label";
      opLabel.textContent = "Condition";
      const opSelect = document.createElement("select");
      opSelect.className = "practice-select";
      opSelect.id = "cf-operator-select";
      [
        { value: "gt", label: "Greater Than (>)" },
        { value: "lt", label: "Less Than (<)" },
        { value: "eq", label: "Equal To (=)" },
      ].forEach((o) => {
        const opt = document.createElement("option");
        opt.value = o.value;
        opt.textContent = o.label;
        opSelect.appendChild(opt);
      });
      opField.append(opLabel, opSelect);

      const valField = document.createElement("label");
      valField.className = "rule-field";
      const valLabel = document.createElement("span");
      valLabel.className = "practice-control__label";
      valLabel.textContent = "Threshold Value";
      const valInput = document.createElement("input");
      valInput.type = "number";
      valInput.className = "practice-input";
      valInput.id = "cf-value-input";
      valInput.placeholder = "e.g. 10000";
      valField.append(valLabel, valInput);

      const colorField = document.createElement("label");
      colorField.className = "rule-field";
      const colorLabel = document.createElement("span");
      colorLabel.className = "practice-control__label";
      colorLabel.textContent = "Fill Color";
      const colorSelect = document.createElement("select");
      colorSelect.className = "practice-select";
      colorSelect.id = "cf-color-select";
      [
        { value: "green", label: "Green Fill" },
        { value: "red", label: "Light Red Fill" },
        { value: "amber", label: "Yellow Fill" },
      ].forEach((o) => {
        const opt = document.createElement("option");
        opt.value = o.value;
        opt.textContent = o.label;
        colorSelect.appendChild(opt);
      });
      colorField.append(colorLabel, colorSelect);

      gridEl.append(opField, valField, colorField);

      const previewEl = document.createElement("div");
      previewEl.className = "rule-preview";
      previewEl.id = "cf-rule-preview";

      const onUpdate = () => {
        interactiveState.operator = opSelect.value;
        interactiveState.threshold = valInput.value;
        interactiveState.color = colorSelect.value;
        updateCFRuleHighlights(cfg, previewEl);
      };
      opSelect.addEventListener("change", onUpdate);
      valInput.addEventListener("input", onUpdate);
      colorSelect.addEventListener("change", onUpdate);

      interactiveStage.append(promptEl, gridEl, previewEl);
      updateCFRuleHighlights(cfg, previewEl);
      return;
    }

    if (cfg.mode === "data-validation") {
      interactiveState = {
        mode: "rule",
        subMode: "data-validation",
        allow: "any",
        itemsRaw: "",
      };

      const gridEl = document.createElement("div");
      gridEl.className = "rule-builder__grid rule-builder__grid--two";

      const allowField = document.createElement("label");
      allowField.className = "rule-field";
      const allowLabel = document.createElement("span");
      allowLabel.className = "practice-control__label";
      allowLabel.textContent = "Allow";
      const allowSelect = document.createElement("select");
      allowSelect.className = "practice-select";
      allowSelect.id = "dv-allow-select";
      [
        { value: "any", label: "Any value" },
        { value: "list", label: "List (Dropdown)" },
        { value: "whole", label: "Whole number" },
      ].forEach((o) => {
        const opt = document.createElement("option");
        opt.value = o.value;
        opt.textContent = o.label;
        allowSelect.appendChild(opt);
      });
      allowField.append(allowLabel, allowSelect);

      const srcField = document.createElement("label");
      srcField.className = "rule-field";
      const srcLabel = document.createElement("span");
      srcLabel.className = "practice-control__label";
      srcLabel.textContent = "Source Items (comma-separated)";
      const srcInput = document.createElement("input");
      srcInput.type = "text";
      srcInput.className = "practice-input";
      srcInput.id = "dv-items-input";
      srcInput.placeholder = "e.g. Pending, Shipped, Cancelled";
      srcField.append(srcLabel, srcInput);

      gridEl.append(allowField, srcField);

      const previewEl = document.createElement("div");
      previewEl.className = "rule-preview";
      previewEl.id = "dv-rule-preview";

      const onUpdate = () => {
        interactiveState.allow = allowSelect.value;
        interactiveState.itemsRaw = srcInput.value;
        updateValidationPreview(previewEl);
      };
      allowSelect.addEventListener("change", onUpdate);
      srcInput.addEventListener("input", onUpdate);

      interactiveStage.append(promptEl, gridEl, previewEl);
      updateValidationPreview(previewEl);
    }
  }
}

function evaluateInteractiveSubmission(level) {
  if (!level || !level.interaction || !interactiveState) {
    return {
      isValid: false,
      wrongAttempt: "",
      actualDisplay: "No selection",
      detail: "Complete the interactive challenge before submitting.",
    };
  }

  if (level.interaction === "choice") {
    const cfg = level.choiceConfig;
    if (!interactiveState.selectedId) {
      return {
        isValid: false,
        wrongAttempt: "none selected",
        actualDisplay: "none selected",
        detail: "Select one of the option cards below first.",
        diagnostic: { kind: "choice-empty" },
      };
    }
    const chosen = cfg.options.find((o) => o.id === interactiveState.selectedId);
    const chosenLabel = chosen ? chosen.label : interactiveState.selectedId;
    const isValid = interactiveState.selectedId === cfg.correctId;
    return {
      isValid,
      wrongAttempt: chosenLabel,
      actualDisplay: chosenLabel,
      detail: isValid
        ? `Selected "${chosenLabel}".`
        : `"${chosenLabel}" does not meet the requested goal yet.`,
      diagnostic: { kind: "choice" },
    };
  }

  if (level.interaction === "drag") {
    const cfg = level.dragConfig;
    const expected = cfg.expected || {};
    const zones = interactiveState.zones || {};
    const summaryParts = [];
    const mismatchedZones = [];
    let allMatch = true;

    Object.keys(zones).forEach((zId) => {
      const actualList = (zones[zId] || []).map((s) => s.trim().toLowerCase()).sort();
      const expectedList = (expected[zId] || []).map((s) => s.trim().toLowerCase()).sort();
      if (zones[zId] && zones[zId].length) {
        summaryParts.push(`${zId}: [${zones[zId].join(", ")}]`);
      }
      if (
        actualList.length !== expectedList.length ||
        actualList.some((v, idx) => v !== expectedList[idx])
      ) {
        allMatch = false;
        mismatchedZones.push(zId);
      }
    });

    const layoutText = summaryParts.length ? summaryParts.join("; ") : "empty layout";
    return {
      isValid: allMatch,
      wrongAttempt: layoutText,
      actualDisplay: layoutText,
      detail: allMatch
        ? `Pivot Table configured (${layoutText}).`
        : `Current Pivot layout (${layoutText}) doesn't match the goal yet.`,
      diagnostic: { kind: "drag", problems: mismatchedZones },
    };
  }

  if (level.interaction === "rule" && level.ruleConfig) {
    const cfg = level.ruleConfig;
    if (cfg.mode === "conditional-formatting") {
      const rawThresh = String(interactiveState.threshold ?? "").trim();
      const numThresh = Number(rawThresh);
      const isValid =
        rawThresh !== "" &&
        !Number.isNaN(numThresh) &&
        interactiveState.operator === cfg.expectedOperator &&
        Math.abs(numThresh - Number(cfg.expectedValue)) < 1e-6 &&
        interactiveState.color === cfg.expectedColor;
      const attempt = `${interactiveState.operator} ${rawThresh || "?"} (${interactiveState.color})`;
      const problems = [];
      if (interactiveState.operator !== cfg.expectedOperator) problems.push("condition");
      if (!rawThresh || Number.isNaN(numThresh) || Math.abs(numThresh - Number(cfg.expectedValue)) >= 1e-6) problems.push("threshold");
      if (interactiveState.color !== cfg.expectedColor) problems.push("fill color");
      return {
        isValid,
        wrongAttempt: attempt,
        actualDisplay: attempt,
        detail: isValid
          ? `Rule active: ${cfg.solutionLabel}.`
          : "The current formatting rule does not match the task.",
        diagnostic: { kind: "format-rule", problems },
      };
    }

    if (cfg.mode === "data-validation") {
      const actualItems = String(interactiveState.itemsRaw || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const expectedItems = (cfg.expectedItems || []).map((s) => s.trim().toLowerCase());
      const isValid =
        interactiveState.allow === cfg.expectedAllow &&
        actualItems.length === expectedItems.length &&
        actualItems.every((v, idx) => v === expectedItems[idx]);
      const attempt = `Allow=${interactiveState.allow}, Source="${interactiveState.itemsRaw}"`;
      const problems = [];
      if (interactiveState.allow !== cfg.expectedAllow) problems.push("rule type");
      if (actualItems.length !== expectedItems.length || actualItems.some((v,idx) => v !== expectedItems[idx])) problems.push("source items");
      return {
        isValid,
        wrongAttempt: attempt,
        actualDisplay: attempt,
        detail: isValid
          ? `Validation rule active: ${cfg.solutionLabel}.`
          : "The current validation rule does not match the task.",
        diagnostic: { kind: "validation-rule", problems },
      };
    }
  }

  return { isValid: false, wrongAttempt: "", actualDisplay: "", detail: "Invalid interaction." };
}

function applyInteractiveSolution(level) {
  if (!level || !level.interaction || !interactiveState) return level.solution || "";

  if (level.interaction === "choice" && level.choiceConfig) {
    const cfg = level.choiceConfig;
    interactiveState.selectedId = cfg.correctId;
    interactiveStage.querySelectorAll(".choice-card").forEach((c) => {
      c.classList.toggle("choice-card--selected", c.dataset.optionId === cfg.correctId);
    });
    const label = cfg.solutionLabel || level.solution;
    formulaInput.value = label;
    return label;
  }

  if (level.interaction === "drag" && level.dragConfig) {
    const cfg = level.dragConfig;
    Object.keys(interactiveState.zones).forEach((zId) => {
      interactiveState.zones[zId] = [...(cfg.expected[zId] || [])];
    });
    interactiveState.activeField = null;
    const poolEl = interactiveStage.querySelector(".pivot-pool");
    const zonesEl = interactiveStage.querySelector(".pivot-zones");
    const previewEl = interactiveStage.querySelector(".pivot-preview");
    if (poolEl && zonesEl && previewEl) {
      renderPivotZonesAndPreview(level, cfg, poolEl, zonesEl, previewEl);
    }
    return cfg.solutionLabel || level.solution;
  }

  if (level.interaction === "rule" && level.ruleConfig) {
    const cfg = level.ruleConfig;
    if (cfg.mode === "conditional-formatting") {
      interactiveState.operator = cfg.expectedOperator;
      interactiveState.threshold = String(cfg.expectedValue);
      interactiveState.color = cfg.expectedColor;
      const opSelect = document.getElementById("cf-operator-select");
      const valInput = document.getElementById("cf-value-input");
      const colorSelect = document.getElementById("cf-color-select");
      const previewEl = document.getElementById("cf-rule-preview");
      if (opSelect) opSelect.value = cfg.expectedOperator;
      if (valInput) valInput.value = String(cfg.expectedValue);
      if (colorSelect) colorSelect.value = cfg.expectedColor;
      if (previewEl) updateCFRuleHighlights(cfg, previewEl);
      return cfg.solutionLabel || level.solution;
    }

    if (cfg.mode === "data-validation") {
      interactiveState.allow = cfg.expectedAllow;
      interactiveState.itemsRaw = cfg.expectedItems.join(", ");
      const allowSelect = document.getElementById("dv-allow-select");
      const srcInput = document.getElementById("dv-items-input");
      const previewEl = document.getElementById("dv-rule-preview");
      if (allowSelect) allowSelect.value = cfg.expectedAllow;
      if (srcInput) srcInput.value = interactiveState.itemsRaw;
      if (previewEl) updateValidationPreview(previewEl);
      return cfg.solutionLabel || level.solution;
    }
  }

  return level.solution || "";
}

function hideFirstChallengeCoach() {
  const coach = document.getElementById("first-challenge-coach");
  if (coach) coach.hidden = true;
}
function showFirstChallengeCoach() {
  if (currentScreenEl !== gameScreen || currentMode !== "campaign" || currentWorldIndex !== 0 ||
      currentLevelIndex !== 0 || levelFinished || getCurrentLevel()?.interaction ||
      gameState.levelScores.has(levelKey(1, 1))) return;
  let coach = document.getElementById("first-challenge-coach");
  if (!coach) {
    coach = document.createElement("aside");
    coach.id = "first-challenge-coach";
    coach.setAttribute("aria-label", "First challenge guide");
    const heading = document.createElement("div");
    heading.className = "first-coach-heading";
    const title = document.createElement("strong");
    title.textContent = "Your first formula";
    const dismiss = document.createElement("button");
    dismiss.type = "button"; dismiss.className = "first-coach-dismiss";
    dismiss.textContent = "Hide guide";
    dismiss.addEventListener("click", () => { hideFirstChallengeCoach(); formulaInput.focus({preventScroll:true}); });
    heading.append(title, dismiss);
    const list = document.createElement("ol");
    for (const step of ["The answer cell is already selected.", "Type an Excel formula starting with =.", "Press Submit to check your real answer."]) {
      const item = document.createElement("li"); item.textContent = step; list.append(item);
    }
    coach.append(heading, list);
    document.getElementById("formula-form").before(coach);
  }
  coach.hidden = false;
}
window.addEventListener("ff:solve", hideFirstChallengeCoach);
window.addEventListener("ff:screen", () => {
  if (currentScreenEl !== gameScreen) hideFirstChallengeCoach();
});

let challengeArrivalAnimation = null;
function animateCampaignArrival() {
  challengeArrivalAnimation?.cancel();
  challengeArrivalAnimation = null;
  if (currentScreenEl !== gameScreen || document.hidden || !motionAllowed()) return;
  const card = gameScreen.querySelector(".task-card");
  if (card?.animate) challengeArrivalAnimation = card.animate(
    [{opacity:0.8, transform:"translateY(4px)"}, {opacity:1, transform:"translateY(0)"}],
    {duration:170, easing:"ease-out"}
  );
}
function loadLevel(worldIndex, levelIndex, focusInput = false, persistLocation = true) {
  if (requiresWorldLogin(worldIndex)) {
    window.FFAnalytics?.gate(worldIndex+1);
    openAuthPromptModal(
      "register",
      campaignLoginPrompt(worldIndex + 1)
    );
    return;
  }
  hideFirstChallengeCoach();
  stopTimedQuestionClock();
  currentMode = "campaign";
  currentWorldIndex = worldIndex;
  currentLevelIndex = levelIndex;
  practiceLevel = null;
  hintsUsedCount = 0;
  solutionShown = false;
  levelFinished = false;
  lastWrongSubmission = null;

  practiceControls.hidden = true;

  if (persistLocation) {
    gameState.lastPlayed = { worldIndex, levelIndex };
    saveState();
  }

  const world = getCurrentWorld();
  const level = getCurrentLevel();
  if (currentScreenEl===gameScreen) window.FFAnalytics?.campaignStart(world.worldNumber, level.levelNumber);
  const coreTotal = getWorldCoreLevels(world).length;
  lockedCells = new Set(Object.keys(level.cells));

  taskBadge.classList.toggle("task-pill--bonus", Boolean(level.isBonus));
  taskBadge.textContent = level.isBonus
    ? `World ${world.worldNumber} · ★ Bonus Level`
    : `World ${world.worldNumber} · Level ${level.levelNumber} of ${coreTotal}`;
  taskTitle.textContent = level.title;
  taskDescription.textContent = level.description;
  targetCellRef.textContent = level.interaction ? "Interactive" : level.targetCell;

  renderHints();
  hideMistakeTutor();
  hideCompletionUI();
  renderLevelDots();
  initEngine(level);
  renderInteractiveStage(level);
  renderAllCells();
  updateAssistControls();

  const target = parseCellId(level.targetCell);
  selectCell(target.colIndex, target.rowIndex, focusInput && !level.interaction);
  if (level.interaction) {
    setFeedback("Complete the interactive challenge below the sheet and click Submit.");
  } else if (level.initialFormula) {
    setFeedback(`Fix the broken formula in cell ${level.targetCell} and click Submit.`);
  } else {
    setFeedback(`Enter a formula in cell ${level.targetCell} and click Submit.`);
  }
  animateCampaignArrival();
}

function initOfflinePracticeBank() {
  const fromCode = window.OFFLINE_SCENARIOS || null;
  if (fromCode && typeof fromCode === "object") {
    try {
      // The APK already includes the full offline bank; avoid serializing 1.1 MB on startup.
      if (!nativePerformanceMode) window.localStorage.setItem(PRACTICE_BANK_STORAGE, JSON.stringify(fromCode));
    } catch {
      // Ignore storage quota errors; in-memory OFFLINE_SCENARIOS remains available
    }
    return fromCode;
  }

  try {
    const cached = window.localStorage.getItem(PRACTICE_BANK_STORAGE);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    // Ignore storage errors
  }

  return {};
}

function loadPracticeSeenMap() {
  try {
    const raw = window.localStorage.getItem(PRACTICE_SEEN_STORAGE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function savePracticeSeenMap(seenMap) {
  try {
    window.localStorage.setItem(PRACTICE_SEEN_STORAGE, JSON.stringify(seenMap));
  } catch {
    // Ignore storage errors
  }
}

function pickOfflineScenario(fnName) {
  const list = OFFLINE_BANK[fnName];
  if (!Array.isArray(list) || list.length === 0) {
    return null;
  }

  const seenMap = loadPracticeSeenMap();
  let seen = Array.isArray(seenMap[fnName]) ? seenMap[fnName] : [];
  let remaining = list
    .map((_, idx) => idx)
    .filter((idx) => !seen.includes(idx));

  if (remaining.length === 0) {
    seen = [];
    remaining = list.map((_, idx) => idx);
  }

  const chosenIdx = remaining[Math.floor(Math.random() * remaining.length)];
  seen.push(chosenIdx);
  seenMap[fnName] = seen;
  savePracticeSeenMap(seenMap);

  return {
    ...list[chosenIdx],
    scenarioIndex: seen.length,
    scenarioTotal: list.length,
  };
}

// Local, evidence-based coaching for a submitted attempt. It never reads the
// reference solution or paid hints, and never sends a formula over the network.
function inspectMistakeFormula(input) {
  const source = String(input || "").trim();
  let code = "";
  let quoted = false;
  let sheetQuoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { i += 1; continue; }
      if (char === '"') quoted = false;
      continue;
    }
    if (sheetQuoted) {
      if (char === "'" && source[i + 1] === "'") { i += 1; continue; }
      if (char === "'") sheetQuoted = false;
      continue;
    }
    if (char === '"') { quoted = true; code += " "; continue; }
    if (char === "'") { sheetQuoted = true; code += " "; continue; }
    code += char;
  }
  let depth = 0, earlyClose = false;
  for (const char of code) {
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth < 0) earlyClose = true;
    }
  }
  const refs = [...code.toUpperCase().matchAll(/(?:^|[^A-Z0-9_.])\$?([A-Z]{1,3})\$?(\d+)(?:\s*:\s*\$?([A-Z]{1,3})\$?(\d+))?(?![A-Z0-9_.(])/g)]
    .map(m => ({ from: m[1] + m[2], to: m[3] ? m[3] + m[4] : null }));
  return {
    unclosedQuote: quoted || sheetQuoted,
    unbalanced: earlyClose || depth !== 0,
    functions: [...code.matchAll(/([A-Za-z_][A-Za-z0-9_.]*)\s*\(/g)].map(m => m[1].toUpperCase()),
    refs,
  };
}

const MISTAKE_FUNCTION_PURPOSE = {
  SUM: "adds numeric values",
  AVERAGE: "calculates the arithmetic mean of numeric values",
  MIN: "returns the smallest numeric value",
  MAX: "returns the largest numeric value",
  COUNT: "counts cells containing numbers",
  COUNTA: "counts non-empty cells",
  COUNTIF: "counts cells that meet one condition",
  COUNTIFS: "counts rows that meet all supplied conditions",
  SUMIF: "adds values that meet one condition",
  SUMIFS: "adds values that meet all supplied conditions",
  AVERAGEIF: "averages values meeting one condition",
  AVERAGEIFS: "averages values meeting all supplied conditions",
  IF: "returns a result for a true condition or a false condition",
  AND: "checks whether every condition is true",
  OR: "checks whether at least one condition is true",
  VLOOKUP: "searches the first column of a table and returns a value from a selected column",
  HLOOKUP: "searches the first row and returns a value from a selected row",
  MATCH: "returns the position of a matching item, not the item itself",
  INDEX: "returns a value from a given position in a range",
  ROUND: "rounds a number to the requested precision",
  LEFT: "returns characters from the beginning of text",
  RIGHT: "returns characters from the end of text",
  MID: "returns characters from a starting position within text",
  LEN: "counts characters in text",
  FIND: "finds a case-sensitive text position",
  SEARCH: "finds a text position without checking letter case",
  YEAR: "returns the year component of a date",
  MONTH: "returns the month component of a date",
  DAY: "returns the day component of a date",
  IFERROR: "returns a fallback value if the first expression produces an error",
};

function diagnoseMistake(level, wrong) {
  const kind = wrong.kind || "result";
  const formula = String(wrong.formula || "").trim();
  const target = level?.targetCell || "the target cell";
  const issue = (title, next, explanation) => ({ title, next, explanation });
  if (kind === "locked" || kind === "placement") {
    return issue("check the selected cell", `Select ${target} and submit there.`,
      "The spreadsheet evaluates formulas in the cell where they are entered. This challenge checks a specific target cell, not the entire sheet.");
  }
  if (kind === "empty" || kind === "not-formula") {
    return issue("start with an Excel formula", "Begin with = before your function or calculation.",
      "Excel treats ordinary numbers and text as values rather than formulas. The equals sign tells the spreadsheet to evaluate the calculation.");
  }
  if (kind === "required-refs") {
    return issue("check your cell references", "Reference the input cells named in the task rather than hard-coding the result.",
      "This challenge checks whether your formula uses the spreadsheet inputs as well as the calculated result. Re-read the task's input references; the result may also need correcting.");
  }
  if (kind === "choice-empty") {
    return issue("choose an option", "Select a card, then submit.",
      "Read the task goal, then select one available action before checking it.");
  }
  if (kind === "choice") {
    return issue("check the tool's purpose", "Read the selected tool's description and compare it with the goal.",
      "Different spreadsheet tools solve different problems. Decide whether the task needs a transformation, a summary, a visual comparison, or a rule before selecting an option.");
  }
  if (kind === "drag") {
    const zones = (wrong.problems || []).filter(x => ["rows", "columns", "values", "filters"].includes(x));
    const label = zones.length ? zones.map(x => x[0].toUpperCase() + x.slice(1)).join(", ") : "field placement";
    return issue("review the Pivot layout", `Recheck ${label.toLowerCase()} against the task.`,
      "Rows and columns define the groups; Values contains the fields to summarize. Compare the layout and preview with the requested summary. A field in the wrong area changes the result.");
  }
  if (kind === "format-rule" || kind === "validation-rule") {
    const allowed = new Set(["condition", "threshold", "fill color", "rule type", "source items"]);
    const problems = (wrong.problems || []).filter(x => allowed.has(x));
    return issue("review your rule", problems.length ? `Recheck ${problems.join(", ")} against the task.` : "Recheck the rule fields against the task.",
      kind === "format-rule"
        ? "Conditional formatting applies a visual style only when the comparison with its threshold is satisfied. The comparison, threshold and style all need to match the goal."
        : "Data validation controls which values a cell accepts. The rule type and supplied options must work together, and a list must contain the requested entries in the correct order.");
  }
  if (level?.interaction) {
    return issue("finish the interactive task", "Review your setup and try again.",
      "Compare the selected action or current setup with the requested result before submitting.");
  }
  const facts = inspectMistakeFormula(formula);
  const code = String(wrong.errorCode || "").trim().toUpperCase();
  if (code) {
    if (facts.unclosedQuote) return issue("check your quotation marks", "Close quoted text before submitting.",
      "Excel text arguments need matching quotation marks. Unclosed text can make cell references or function arguments unreadable to the formula engine.");
    if (facts.unbalanced) return issue("check your parentheses", "Make sure each opening parenthesis has a matching closing parenthesis.",
      "Parentheses group function arguments and control calculation order. A missing or extra parenthesis prevents the expression from being parsed.");
    switch (code) {
      case "#NAME?":
        return issue("a name was not recognized", "Check function spelling and put literal text inside double quotes.",
          "#NAME? means Excel could not resolve a name or function. A misspelling, unsupported function, undefined name or unquoted text can cause it.");
      case "#VALUE!":
        return issue("check argument types", "Check that numeric inputs, text inputs and range sizes match the function's requirements.",
          "#VALUE! can mean an argument has an unsuitable type, or that arrays have incompatible dimensions. Inspect the source cells instead of changing the result directly.");
      case "#DIV/0!":
        return issue("check the divisor", "A calculation tried to divide by zero or a blank value; inspect the denominator or range.",
          "#DIV/0! can occur in division or when averaging a range with no numeric observations. Check the denominator and source data before deciding how to handle an error.");
      case "#REF!":
        return issue("check invalid references", "Inspect the referenced cells, table range and any row or column index.",
          "#REF! means a cell or range reference cannot be resolved. A damaged reference or an index outside a lookup table or range can produce this error.");
      case "#CYCLE!": case "#CIRC!":
        return issue("check circular references", "Your formula depends on its own result, directly or through another cell.",
          "A circular dependency prevents the sheet from calculating the cell independently. Check whether any referenced cell or range includes the target or refers back to it.");
      case "#N/A":
        return issue("a value is unavailable", "Check the lookup key, source values and match settings, if your formula uses a lookup.",
          "#N/A means a requested value was not available. In lookup functions, a missing key, mismatched data type or inappropriate matching option can cause it.");
      case "#NUM!":
        return issue("check numeric arguments", "Review numeric limits, positions or values required by the function.",
          "#NUM! usually indicates a numeric argument or calculation outside the supported domain. For example, a rank index must be within the available items.");
      case "#SPILL!":
        return issue("check the output area", "An array result may need more empty cells to expand.",
          "#SPILL! means the formula could not place all of its results into the available worksheet area.");
      case "#NULL!":
        return issue("check the reference operator", "Inspect unexpected spaces or intersections between ranges.",
          "#NULL! can appear when a formula requests an intersection of ranges that do not overlap.");
      case "#LIC!":
        return issue("this function may be unavailable", "Try a supported spreadsheet function for the same task.",
          "The formula engine reported a licensing or availability error; this is not proof that the Excel syntax was wrong.");
      case "#ERROR!": case "#PARSE!":
        return issue("check formula syntax", "Review separators, operators and the function's argument order.",
          "The formula engine could not parse this expression. Check for extra or missing commas/operators and incomplete nested arguments.");
      default:
        return issue("review the spreadsheet error", "Recheck the formula's syntax and input references.",
          `The spreadsheet reported ${code}. Review the function arguments and any source cells that already contain an error.`);
    }
  }
  // When the formula calculates successfully, only make observations we can
  // substantiate from the submitted expression and the visible task wording.
  const promptRanges = [...String(level?.description || "").toUpperCase().matchAll(/\b([A-Z]{1,3}\d+)\s*:\s*([A-Z]{1,3}\d+)\b/g)];
  const taskRange = promptRanges.length === 1 ? promptRanges[0] : null;
  const submittedRange = facts.refs.length === 1 && facts.refs[0].to ? facts.refs[0] : null;
  if (taskRange && submittedRange) {
    const norm = (a, b) => [a,b].sort().join(":");
    if (norm(taskRange[1], taskRange[2]) !== norm(submittedRange.from, submittedRange.to)) {
      return issue("check the input range", `Your formula references ${submittedRange.from}:${submittedRange.to}. Compare it with the cells in the task.`,
        "The formula produced a value, so calculation syntax was accepted. Its range differs from the range named in the task. Check its first and last cells, and whether the range includes the correct row and column.");
    }
  }
  const expectedType = typeof level?.expectedAnswer;
  const actualType = wrong.actualType;
  if (actualType && actualType !== expectedType && !Array.isArray(level?.alternateAnswers) &&
      ["number", "string", "boolean"].includes(expectedType) && ["number", "string", "boolean"].includes(actualType)) {
    const typeName = t => t === "string" ? "text" : t === "boolean" ? "TRUE/FALSE" : "a number";
    return issue("check the result type", `Your formula returned ${typeName(actualType)}; the task expects ${typeName(expectedType)}.`,
      "A formula can be syntactically valid but return a different kind of result. Review what each function returns and whether a further calculation or comparison is needed.");
  }
  const fn = facts.functions.length === 1 ? facts.functions[0] : null;
  if (fn && MISTAKE_FUNCTION_PURPOSE[fn]) {
    return issue("check what the function calculates", `${fn} ${MISTAKE_FUNCTION_PURPOSE[fn]}. Compare that with the task.`,
      "The formula calculated a value, but it does not satisfy this challenge yet. Check the function's purpose, its input ranges and argument order; a valid Excel formula can still calculate the wrong thing.");
  }
  return issue("check the calculation", "Review the referenced cells, function arguments and operation required by the task.",
    "The formula was submitted, but its result did not match the task. Work through each argument or calculation one step at a time, checking the relevant spreadsheet values. You can revise the same formula and submit again.");
}

const PRACTICE_DISPLAY_NAMES = {
  INDEX: "INDEX / MATCH",
  TIME_CALC: "Hours Worked (Time)",
  FIX_ERROR: "Fix the Error",
  DATA_CLEANING_TOOL: "Data Cleaning Tools",
  CONDITIONAL_FORMAT: "Conditional Formatting",
  PIVOT_TABLE: "Pivot Table Builder",
  CHART_PICKER: "Charts & Sort/Filter",
  DATA_VALIDATION: "Data Validation",
};

function getPracticeDisplayName(fnName) {
  return PRACTICE_DISPLAY_NAMES[fnName] || fnName;
}

function loadPracticeScenario(scenario) {
  currentMode = "practice";
  practiceLevel = scenario;
  hintsUsedCount = 0;
  solutionShown = false;
  levelFinished = false;
  lastWrongSubmission = null;
  lockedCells = new Set(Object.keys(scenario.cells));

  const counterText = scenario.scenarioTotal
    ? ` (${scenario.scenarioIndex}/${scenario.scenarioTotal})`
    : "";
  taskBadge.classList.toggle("task-pill--bonus", getSelectedPracticeFunction() === "FIX_ERROR");
  taskBadge.textContent = `Practice · ${getPracticeDisplayName(getSelectedPracticeFunction())}${counterText}`;
  taskTitle.textContent = scenario.title;
  taskDescription.textContent = scenario.description;
  targetCellRef.textContent = scenario.interaction ? "Interactive" : scenario.targetCell;

  renderHints();
  hideMistakeTutor();
  hideCompletionUI();
  renderLevelDots();
  initEngine(scenario);
  renderInteractiveStage(scenario);
  renderAllCells();
  updateAssistControls();

  const target = parseCellId(scenario.targetCell);
  selectCell(target.colIndex, target.rowIndex, !scenario.interaction);
  if (scenario.interaction) {
    setFeedback("Complete the interactive challenge below the sheet and click Submit.");
  } else if (scenario.initialFormula) {
    setFeedback(`Fix the broken formula in cell ${scenario.targetCell} and click Submit.`);
  } else {
    setFeedback(`Enter a formula in cell ${scenario.targetCell} and click Submit.`);
  }
}

function getSelectedPracticeFunction() {
  if (practiceFnSelect.value === "__CUSTOM__") {
    return (practiceCustomFn.value || "SUM").trim().toUpperCase();
  }
  return practiceFnSelect.value;
}

function openPracticeMode() {
  stopTimedQuestionClock();
  closeCelebration();
  currentMode = "practice";
  practiceLevel = null;
  hintsUsedCount = 0;
  solutionShown = false;
  levelFinished = false;
  lastWrongSubmission = null;
  lockedCells = new Set();

  switchScreen(gameScreen);
  practiceControls.hidden = false;

  if (practiceFnSelect.value !== "__CUSTOM__") {
    const initialScenario = pickOfflineScenario(getSelectedPracticeFunction());
    if (initialScenario) {
      if (initialScenario.expectedAnswer === undefined) {
        initialScenario.expectedAnswer = evaluateScenarioWithHyperFormula(initialScenario);
      }
      loadPracticeScenario(initialScenario);
      return;
    }
  }

  const builtInCount = Object.keys(offlineScenarioBank || {}).length || 46;
  taskBadge.textContent = "Practice Mode · Offline";
  taskTitle.textContent = "Pick an Excel Function";
  taskDescription.textContent =
    `Choose any of the ${builtInCount} Excel functions and tools above (30 offline scenarios each) and click Generate New Scenario.`;
  targetCellRef.textContent = "--";

  renderHints();
  hideMistakeTutor();
  hideCompletionUI();
  renderLevelDots();
  initEngine(null);
  renderInteractiveStage(null);
  renderAllCells();
  updateAssistControls();
  selectCell(0, 0, false);
  setFeedback("Choose a function and click Generate New Scenario.");
}

async function handleGeneratePracticeScenario() {
  playSound("playClick");

  const fnName = getSelectedPracticeFunction();
  if (!fnName) {
    setFeedback("Enter a function name to practice.", "error");
    practiceCustomFn.focus();
    return;
  }

  // Serve directly from offline bank when available (works 100% offline & on GitHub Pages)
  if (practiceFnSelect.value !== "__CUSTOM__") {
    const offlineScenario = pickOfflineScenario(fnName);
    if (offlineScenario) {
      if (offlineScenario.expectedAnswer === undefined && !offlineScenario.interaction) {
        offlineScenario.expectedAnswer = evaluateScenarioWithHyperFormula(offlineScenario);
      }
      loadPracticeScenario(offlineScenario);
      return;
    }
  }

  const builtInCount = Object.keys(offlineScenarioBank || {}).length || 46;
  if (!GeminiClient) {
    setFeedback(
      `Offline scenarios cover the ${builtInCount} built-in functions & tools.`,
      "error",
      `Pick one of the ${builtInCount} built-in options from the dropdown above.`
    );
    return;
  }

  generatePracticeBtn.disabled = true;
  practiceAnotherBtn.disabled = true;
  generatePracticeBtn.textContent = `Generating ${fnName} scenario...`;
  setFeedback(`Generating a custom ${fnName} spreadsheet scenario...`, "info");

  try {
    let scenario = null;
    let computedAnswer = null;
    let lastError = null;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const seed = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
        const candidate = await GeminiClient.generatePracticeScenario(null, fnName, seed);
        const answer =
          candidate.expectedAnswer !== undefined
            ? candidate.expectedAnswer
            : evaluateScenarioWithHyperFormula(candidate);
        scenario = candidate;
        computedAnswer = answer;
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!scenario) {
      throw lastError || new Error("Could not generate a valid spreadsheet scenario.");
    }

    scenario.expectedAnswer = computedAnswer;
    loadPracticeScenario(scenario);
  } catch (err) {
    const count = Object.keys(offlineScenarioBank || {}).length || 46;
    setFeedback(
      "Custom function generation needs the backend server.",
      "error",
      `Pick any of the ${count} built-in functions in the dropdown for instant offline practice.`
    );
  } finally {
    generatePracticeBtn.disabled = false;
    practiceAnotherBtn.disabled = false;
    generatePracticeBtn.textContent = "Generate New Scenario";
  }
}

function hasBackendApiHost() {
  if (!window.location) return false;
  const protoOk = window.location.protocol === "http:" || window.location.protocol === "https:";
  const host = window.location.hostname || "";
  return (
    protoOk &&
    !host.endsWith("github.io") &&
    !host.endsWith("itch.zone") &&
    !host.endsWith("itch.io") &&
    !host.endsWith("facebook.com") &&
    !host.endsWith("fbcdn.net") &&
    !host.endsWith("fbsbx.com")
  );
}

function handleExplainMistake() {
  if (!lastWrongSubmission || levelFinished || !["campaign", "practice"].includes(currentMode)) return;
  const level = getCurrentLevel();
  if (!level) return;
  playSound("playClick");
  const diagnosis = diagnoseMistake(level, lastWrongSubmission);
  mistakeExplanationBox.querySelector(".mistake-explanation-box__heading").textContent = "Formula Coach";
  mistakeExplanationText.textContent = diagnosis.explanation;
  mistakeExplanationBox.hidden = false;
}

function stopTimedQuestionClock() {
  if (timedRun && timedRun.intervalId) {
    window.clearInterval(timedRun.intervalId);
    timedRun.intervalId = null;
  }
  if (mpRun && mpRun.intervalId) {
    window.clearInterval(mpRun.intervalId);
    mpRun.intervalId = null;
  }
}

function computeTimedSpeedBonus(elapsedSec) {
  if (solutionShown || hintsUsedCount > 0) return 0;
  const maxBonus = Number(remoteConfig.rules && remoteConfig.rules.maxSpeedBonus);
  const decay = Number(remoteConfig.rules && remoteConfig.rules.speedDecayPerSec);
  const safeMax = Number.isFinite(maxBonus) && maxBonus >= 0 ? maxBonus : 50;
  const safeDecay = Number.isFinite(decay) && decay >= 0 ? decay : 1.5;
  return Math.max(0, Math.round(safeMax - elapsedSec * safeDecay));
}

function updateTimedClockDisplay() {
  if (!timedRun || !timedClockEl) return;
  const elapsedSec = Math.max(0, (Date.now() - timedRun.questionStartMs) / 1000);
  timedClockEl.textContent = `${elapsedSec.toFixed(1)}s`;
  if (timedBonusPreviewEl) {
    timedBonusPreviewEl.textContent = `+${computeTimedSpeedBonus(elapsedSec)}`;
  }
  const wholeSec = Math.floor(elapsedSec);
  if (wholeSec > (timedRun.lastTickSecond ?? 0)) {
    timedRun.lastTickSecond = wholeSec;
    if (SoundFX && typeof SoundFX.playTick === "function") {
      SoundFX.playTick(wholeSec % 2 === 0);
    }
  }
}

function startTimedQuestionClock() {
  stopTimedQuestionClock();
  if (!timedRun) return;
  timedRun.questionStartMs = Date.now();
  timedRun.lastTickSecond = 0;
  updateTimedClockDisplay();
  syncBackgroundMusic();
  if (SoundFX && typeof SoundFX.playTick === "function") {
    SoundFX.playTick(true);
  }
  timedRun.intervalId = window.setInterval(updateTimedClockDisplay, 100);
}

function loadChallengeIntoWorkspace(mode, scenario, badgeText, feedbackText, isBonusPill = false) {
  window.FFAnalytics?.feature(mode === "multiplayer" ? "duel" : scenario?.reviewKey ? "review" : mode);
  stopTimedQuestionClock();
  closeCelebration();
  currentMode = mode;
  practiceLevel = scenario;
  hintsUsedCount = 0;
  solutionShown = false;
  levelFinished = false;
  lastWrongSubmission = null;
  lockedCells = new Set(Object.keys(scenario.cells || {}));

  switchScreen(gameScreen);
  practiceControls.hidden = true;

  taskBadge.classList.toggle("task-pill--bonus", isBonusPill);
  taskBadge.textContent = badgeText;
  taskTitle.textContent = scenario.title;
  taskDescription.textContent = scenario.description;
  targetCellRef.textContent = scenario.targetCell;

  renderHints();
  hideMistakeTutor();
  hideCompletionUI();
  renderLevelDots();
  initEngine(scenario);
  renderInteractiveStage(null);
  renderAllCells();
  updateAssistControls();

  const target = parseCellId(scenario.targetCell);
  selectCell(target.colIndex, target.rowIndex, true);
  setFeedback(feedbackText);
}

async function openDailyChallenge() {
  if (!Extras) return;
  const todayKey = Extras.getTodayDateKey();
  const streak = Extras.getEffectiveDailyStreak(dailyState);
  const alreadyDone = (dailyState.completedDates || []).includes(todayKey);

  let puzzle = null;
  if (
    remoteConfig.dailyOverride &&
    remoteConfig.dailyOverride.dateKey === todayKey &&
    remoteConfig.dailyOverride.scenario
  ) {
    puzzle = { ...remoteConfig.dailyOverride.scenario, dateKey: todayKey, source: "admin" };
  } else {
    puzzle = dailyState.cachedPuzzles && dailyState.cachedPuzzles[todayKey];
  }
  if (puzzle) {
    try {
      if (puzzle.expectedAnswer === undefined) {
        puzzle.expectedAnswer = evaluateScenarioWithHyperFormula(puzzle);
      }
    } catch {
      puzzle = null;
    }
  }

  if (!puzzle) {
    const hasHttpBackend = hasBackendApiHost();

    if (hasHttpBackend && GeminiClient && typeof GeminiClient.generateDailyChallenge === "function") {
      try {
        const candidate = await GeminiClient.generateDailyChallenge(todayKey);
        const answer = evaluateScenarioWithHyperFormula(candidate);
        candidate.expectedAnswer = answer;
        puzzle = candidate;
      } catch {
        puzzle = null;
      }
    }

    if (!puzzle) {
      puzzle = Extras.pickDeterministicDailyFallback(todayKey, OFFLINE_BANK);
      if (puzzle && puzzle.expectedAnswer === undefined) {
        puzzle.expectedAnswer = evaluateScenarioWithHyperFormula(puzzle);
      }
    }

    if (puzzle) {
      dailyState.cachedPuzzles = { [todayKey]: puzzle };
      Extras.saveDailyState(dailyState);
    }
  }

  if (!puzzle) return;

  const sourceTag = puzzle.source === "gemini" ? "Gemini Verified" : "Engine Verified";
  const badgeText = `Daily · ${todayKey} · 🔥 ${streak}d`;
  const promptText = alreadyDone
    ? `Already completed today (${sourceTag})! Replay anytime — come back tomorrow to extend your streak.`
    : `Today's ${sourceTag} challenge: enter your formula in ${puzzle.targetCell} and click Submit.`;
  loadChallengeIntoWorkspace("daily", puzzle, badgeText, promptText, true);
}

function buildTimedSprintItems(count = 5) {
  const formulaKeys = Object.keys(OFFLINE_BANK || {}).filter((k) => {
    const list = OFFLINE_BANK[k];
    return Array.isArray(list) && list.length > 0 && !list[0].interaction && !list[0].initialFormula;
  });
  const pool = [...formulaKeys];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = [];
  for (let i = 0; i < count && pool.length > 0; i += 1) {
    const fn = pool[i % pool.length];
    const variants = OFFLINE_BANK[fn];
    const item = variants[Math.floor(Math.random() * variants.length)];
    picked.push({ ...item, fnName: fn });
  }
  return picked;
}

function loadCurrentTimedRound() {
  if (!timedRun || timedRun.round >= timedRun.items.length) return;
  const sc = timedRun.items[timedRun.round];
  if (sc.expectedAnswer === undefined) {
    sc.expectedAnswer = evaluateScenarioWithHyperFormula(sc);
  }
  const badge = `⚡ Timed · ${timedRun.round + 1}/${timedRun.totalRounds} · ${sc.fnName || "Formula"}`;
  loadChallengeIntoWorkspace(
    "timed",
    sc,
    badge,
    `Solve ${sc.targetCell} quickly for up to +50 speed bonus points!`
  );
  startTimedQuestionClock();
}

function startTimedMode() {
  const items = buildTimedSprintItems(5);
  if (!items.length) return;
  timedRun = {
    round: 0,
    totalRounds: items.length,
    completedRounds: 0,
    items,
    totalScore: 0,
    totalTimeSec: 0,
    streak: 0,
    questionStartMs: Date.now(),
    intervalId: null,
  };
  loadCurrentTimedRound();
}

function finishDailyQuestion(isSolution, displayResult) {
  const level = getCurrentLevel();
  if (!level || !Extras) return;
  const todayKey = Extras.getTodayDateKey();
  const baseEarned = isSolution ? 0 : getPotentialPoints();
  const ev = getWeekendEventState();
  const weekendMult = !isSolution && ev.isLive && ev.bonusOnDailyChallenge ? ev.multiplier : 1;
  const earned = Math.round(baseEarned * weekendMult);
  const outcome = Extras.recordDailyCompletion(dailyState, todayKey, earned);
  celebrateBadges(evaluateBadges());
  const dailyBonusForAccount = Math.max(0, earned - baseEarned);
  const dailyClaimTag = `${ev.eventKey}:daily-${todayKey}`;
  if (!outcome.alreadySolvedToday && weekendMult > 1) {
    if (dailyBonusForAccount > 0 && !gameState.weekendCreditedKeys.includes(dailyClaimTag)) {
      gameState.weekendBonusPoints = (Number(gameState.weekendBonusPoints) || 0) + dailyBonusForAccount;
      gameState.weekendCreditedKeys.push(dailyClaimTag);
    }
    submitWeekendLeaderboardDelta(earned, outcome.streak, `daily-${todayKey}`);
  }
  updateStartExtrasUI();
  saveState();
  if (isPlayerLoggedIn() && CloudLB && CloudLB.createSelfNotification && !isSolution && !outcome.alreadySolvedToday) {
    if ([3, 7, 14, 30, 60, 100].includes(outcome.streak)) {
      CloudLB.createSelfNotification(
        "achievement",
        `${outcome.streak}-Day Daily Streak!`,
        `Amazing consistency! You reached a ${outcome.streak}-day Daily Challenge streak.`,
        "daily_challenge"
      ).catch(() => {});
    }
  }
  if (isPlayerLoggedIn() && CloudLB && CloudLB.submitScore && getTotalScore() > 0) {
    CloudLB.submitScore({
      name: playerProfile.playerName,
      mode: "Campaign",
      score: getTotalScore(),
      timeSec: null,
      streak: gameState.bestStreak,
    });
  }
  renderLevelDots();
  updateAssistControls();

  const msgPrefix = isSolution
    ? `Solution: ${level.solution}`
    : `${level.targetCell} evaluated to ${displayResult}.`;
  const multNote = weekendMult > 1 ? ` (⚡ ${weekendMult}x Weekend Bonus!)` : "";
  const detail = outcome.alreadySolvedToday
    ? `${msgPrefix} Today's challenge is already logged (🔥 Daily Streak: ${outcome.streak}d).`
    : isSolution
      ? `0 pts awarded. Daily Streak set to ${outcome.streak} day(s).`
      : `+${earned} pts${multNote} 🔥 Daily Streak: ${outcome.streak} day(s)!`;

  if (isSolution) {
    setFeedback(`Solution: ${level.solution}`, "info", detail);
  } else {
    playSound("playSuccess");
    setFeedback("Daily Challenge Complete!", "success", detail, { mode:"Daily challenge", points:outcome.alreadySolvedToday?0:earned, result:msgPrefix, streak:`${outcome.streak} day streak` });
    if (!isPlayerLoggedIn()) {
      const displayPts = earned > 0 ? earned : Number(dailyState.dailyTotalPoints) || 0;
      const title =
        displayPts > 0
          ? `🔥 ${outcome.streak}-Day Streak & +${displayPts} pts earned!`
          : `🔥 ${outcome.streak}-Day Daily Streak started!`;
      const msg =
        displayPts > 0
          ? `Save your ${displayPts} pts to the Global Leaderboard, protect your streak, and sync to mobile.`
          : "Register free to save your daily streak & sync progress across laptop and mobile.";
      showTaskGuestPrompt(
        title,
        msg,
        displayPts > 0
          ? `🔥 You earned ${displayPts} pts & a ${outcome.streak}-day streak! Register free to lock it in.`
          : `🔥 Keep your ${outcome.streak}-day Daily Streak synced across devices!`
      );
    }
  }
  if (level.explanation) showExplanation(level.explanation);
  showAdvanceButtons();
}

function finishTimedQuestion(isSolution, displayResult) {
  if (!timedRun) return;
  stopTimedQuestionClock();
  const level = getCurrentLevel();
  const elapsedSec = Math.max(0.1, Number(((Date.now() - timedRun.questionStartMs) / 1000).toFixed(1)));
  if (timedClockEl) timedClockEl.textContent = `${elapsedSec.toFixed(1)}s`;

  const ev = getWeekendEventState();
  const weekendMult = ev.isLive && ev.bonusOnTimedSprint ? ev.multiplier : 1;

  let earned = 0;
  let speedBonus = 0;
  if (!isSolution) {
    speedBonus = computeTimedSpeedBonus(elapsedSec);
    earned = Math.round((getPotentialPoints() + speedBonus) * weekendMult);
    timedRun.streak += 1;
  } else {
    timedRun.streak = 0;
  }

  timedRun.totalScore += earned;
  timedRun.totalTimeSec = Number((timedRun.totalTimeSec + elapsedSec).toFixed(1));
  timedRun.completedRounds += 1;
  if (timedBonusPreviewEl) timedBonusPreviewEl.textContent = isSolution ? "+0" : `+${speedBonus}`;

  updateAssistControls();

  const isSprintOver = timedRun.round + 1 >= timedRun.totalRounds;
  const loggedInForLeaderboard = isPlayerLoggedIn();
  if (isSprintOver && weekendMult > 1 && timedRun.totalScore > 0) {
    const promoBonus = Math.round(timedRun.totalScore * ((weekendMult - 1) / weekendMult));
    if (promoBonus > 0) {
      gameState.weekendBonusPoints = (Number(gameState.weekendBonusPoints) || 0) + promoBonus;
      saveState();
    }
    submitWeekendLeaderboardDelta(timedRun.totalScore, timedRun.streak);
    if (loggedInForLeaderboard && CloudLB && CloudLB.submitScore && getTotalScore() > 0) {
      CloudLB.submitScore({
        name: playerProfile.playerName,
        mode: "Campaign",
        score: getTotalScore(),
        timeSec: null,
        streak: gameState.bestStreak,
      });
    }
  }
  if (isSprintOver && loggedInForLeaderboard && Extras) {
    const entry = {
      name: playerProfile.playerName,
      score: timedRun.totalScore,
      timeSec: timedRun.totalTimeSec,
      streak: timedRun.streak,
    };
    Extras.addTimedLeaderboardEntry(entry);
    if (CloudLB && CloudLB.isConfigured()) {
      CloudLB.submitScore({ ...entry, mode: "Timed Mode" });
    }
  }

  const multNote = weekendMult > 1 ? ` × ${weekendMult}x Weekend` : "";
  const baseNote = isSolution
    ? `0 pts awarded (${elapsedSec.toFixed(1)}s).`
    : `${level.targetCell} = ${displayResult} in ${elapsedSec.toFixed(1)}s (+${getPotentialPoints()} base + ${speedBonus} speed${multNote} = +${earned} pts).`;
  const summaryNote = isSprintOver
    ? loggedInForLeaderboard
      ? `${baseNote} Sprint Complete! Total: ${timedRun.totalScore} pts in ${timedRun.totalTimeSec.toFixed(1)}s — saved to Leaderboard!`
      : `${baseNote} Sprint Complete! Total: ${timedRun.totalScore} pts in ${timedRun.totalTimeSec.toFixed(1)}s — log in to save to Leaderboard.`
    : baseNote;

  if (isSolution) {
    setFeedback(`Solution: ${level.solution}`, "info", summaryNote);
  } else {
    playSound(isSprintOver ? "playWorldComplete" : "playSuccess");
    setFeedback(isSprintOver ? "Timed Sprint Complete!" : "Correct!", "success", summaryNote, { mode:"Timed sprint", points:earned, result:level.interaction?String(displayResult):`${level.targetCell} = ${displayResult}`, streak:null });
  }
  if (level && level.explanation) showExplanation(level.explanation);
  if (isSprintOver) {
    syncBackgroundMusic();
    if (!loggedInForLeaderboard && timedRun.totalScore > 0) {
      const sprintPts = timedRun.totalScore;
      showTaskGuestPrompt(
        `⚡ You just earned ${sprintPts} Sprint pts!`,
        "Save your score to the Global Leaderboard and sync your progress to mobile.",
        `⚡ You earned ${sprintPts} Timed Sprint pts! Register free in 10 seconds to save your rank.`
      );
    }
  }
  showAdvanceButtons();
}

function renderLeaderboardRows(rows, emptyMessage) {
  leaderboardBody.innerHTML = "";
  if (!rows || rows.length === 0) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 6;
    td.textContent = emptyMessage || "No signed-in player scores yet.";
    td.style.textAlign = "center";
    td.style.padding = "24px 12px";
    td.style.color = "var(--text-muted)";
    tr.appendChild(td);
    leaderboardBody.appendChild(tr);
    return;
  }
  rows.forEach((entry, idx) => {
    const tr = document.createElement("tr");
    if (entry.isUser) tr.className = "lb-row--you";

    const tdRank = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = "lb-rank-badge";
    badge.textContent = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : String(idx + 1);
    tdRank.appendChild(badge);

    const tdName = document.createElement("td");
    const displayName = entry.isUser ? `${entry.name} (You)` : entry.name;
    if (entry.playerId && typeof window.__openPlayerProfile === "function") {
      const nameBtn = document.createElement("button");
      nameBtn.type = "button";
      nameBtn.className = "player-link-btn";
      nameBtn.textContent = displayName;
      nameBtn.title = `View ${entry.name}'s profile`;
      nameBtn.addEventListener("click", () => {
        playSound("playClick");
        window.__openPlayerProfile(entry.playerId);
      });
      tdName.appendChild(nameBtn);
    } else {
      tdName.textContent = displayName;
    }

    const tdMode = document.createElement("td");
    const modePill = document.createElement("span");
    modePill.className = `lb-mode-pill ${entry.mode === "Timed Mode" ? "lb-mode-pill--timed" : "lb-mode-pill--campaign"}`;
    modePill.textContent = entry.mode;
    tdMode.appendChild(modePill);

    const tdTime = document.createElement("td");
    tdTime.textContent = typeof entry.timeSec === "number" ? `${entry.timeSec.toFixed(1)}s` : "—";

    const tdStreak = document.createElement("td");
    tdStreak.textContent = `🔥 ${entry.streak || 0}`;

    const tdScore = document.createElement("td");
    tdScore.textContent = `${entry.score} pts`;

    tr.append(tdRank, tdName, tdMode, tdTime, tdStreak, tdScore);
    leaderboardBody.appendChild(tr);
  });
}

function renderLeaderboardTable() {
  if (!leaderboardBody || !Extras) return;
  const loggedIn = isPlayerLoggedIn();
  if (playerNameWrap) playerNameWrap.hidden = !loggedIn;

  if (!loggedIn) {
    if (leaderboardFilter === "mine") {
      renderLeaderboardRows([], "Log in or register to save and view your scores on the leaderboard.");
      return;
    }
    if (!CloudLB || !CloudLB.isConfigured()) {
      renderLeaderboardRows([], "Log in or register to view live player scores.");
      return;
    }
    renderLeaderboardRows([], "Loading leaderboard...");
    const activeFilter = leaderboardFilter;
    CloudLB.fetchTopScores(activeFilter).then((cloudRows) => {
      if (leaderboardFilter !== activeFilter) return;
      if (Array.isArray(cloudRows)) {
        renderLeaderboardRows(cloudRows, "No signed-in player scores yet.");
      } else {
        renderLeaderboardRows([], "Unable to load live leaderboard right now.");
      }
    });
    return;
  }

  const localRows = Extras.getCombinedLeaderboard(
    leaderboardFilter,
    playerProfile.playerName,
    getTotalScore(),
    gameState.bestStreak
  );

  if (CloudLB && CloudLB.isConfigured()) {
    const activeFilter = leaderboardFilter;
    renderLeaderboardRows(localRows);
    CloudLB.fetchTopScores(activeFilter).then((cloudRows) => {
      if (leaderboardFilter !== activeFilter) return;
      if (Array.isArray(cloudRows)) {
        renderLeaderboardRows(
          cloudRows,
          activeFilter === "mine"
            ? "You have no saved leaderboard scores yet. Play Campaign or Timed Mode to submit!"
            : "No signed-in player scores yet."
        );
      }
    });
  } else {
    renderLeaderboardRows(localRows);
  }
}

function openLeaderboardScreen(defaultFilter = leaderboardFilter) {
  closeCelebration();
  leaderboardFilter = defaultFilter;
  if (playerNameWrap) playerNameWrap.hidden = !isPlayerLoggedIn();
  if (playerNameInput) playerNameInput.value = playerProfile.playerName;
  leaderboardTabs.forEach((btn) => {
    const active = btn.dataset.lbFilter === leaderboardFilter;
    btn.classList.toggle("btn--primary", active);
    btn.classList.toggle("btn--ghost", !active);
  });
  renderLeaderboardTable();
  switchScreen(leaderboardScreen);
  if (typeof window.__syncCloudProgress === "function") {
    window.__syncCloudProgress();
  }
}

function redrawScoreCard() {
  if (!Extras || !scorecardCanvas) return;
  const world = WORLDS[celebrationWorldIndex] || getCurrentWorld();
  const earnedBadges = BADGES.filter((b) => gameState.unlockedBadges.has(b.id));
  Extras.drawScoreCardCanvas(scorecardCanvas, {
    worldNumber: world.worldNumber,
    worldTitle: world.title,
    playerName: playerProfile.playerName,
    worldScore: getWorldScore(world),
    worldMaxScore: world.levels.length * getBaseLevelPoints(),
    streak: gameState.currentStreak,
    totalScore: getTotalScore(),
    badges: earnedBadges,
    date: Extras.getTodayDateKey(),
  });
}

function openScoreCardModal() {
  if (!scorecardOverlay) return;
  if (scorecardNameInput) scorecardNameInput.value = playerProfile.playerName;
  if (scorecardStatus) scorecardStatus.textContent = "";
  redrawScoreCard();
  scorecardOverlay.hidden = false;
}

function redrawCertificate() {
  if (!Extras || !certificateCanvas) return;
  const maxScore = getTotalLevelCount() * getBaseLevelPoints();
  const totalScore = getTotalScore();
  Extras.drawCertificateCanvas(certificateCanvas, {
    playerName: playerProfile.playerName,
    jobTitle: Extras.getJobTitleForScore(totalScore, maxScore),
    completionDate: playerProfile.completionDate || Extras.getTodayDateKey(),
    totalScore,
    maxScore,
    totalLevels: getTotalLevelCount(),
    worldCount: WORLDS.length,
    bestStreak: gameState.bestStreak,
    badgeCount: gameState.unlockedBadges.size,
  });
}

function openCertificateModal() {
  if (!certificateOverlay || !Extras) return;
  if (!playerProfile.completionDate && isAllCampaignCompleted()) {
    playerProfile.completionDate = Extras.getTodayDateKey();
    Extras.saveProfile(playerProfile);
  }
  if (certificateNameInput) certificateNameInput.value = playerProfile.playerName;
  if (certificateStatus) certificateStatus.textContent = "";
  redrawCertificate();
  certificateOverlay.hidden = false;
}

function cleanupActiveMultiplayerDuel() {
  if (typeof window.__cleanupMultiplayerDuel === "function") {
    window.__cleanupMultiplayerDuel();
  }
}

// Logo navigation preserves saved campaign progress and uses the existing
// duel-exit confirmation so a tap never silently abandons an active match.
function goHomeFromBrand() {
  playSound("playClick");
  if (mpRun && !mpRun.matchFinished && typeof window.__requestMultiplayerHome === "function") {
    window.__requestMultiplayerHome();
    return;
  }
  cleanupActiveMultiplayerDuel();
  closeCelebration();
  switchScreen(startScreen);
}
document.querySelectorAll(".ff-brand-home").forEach(btn => {
  btn.addEventListener("click", goHomeFromBrand);
});

function openWorldMap() {
  cleanupActiveMultiplayerDuel();
  closeCelebration();
  renderWorldMap();
  switchScreen(worldMapScreen);
  if (typeof window.__syncCloudProgress === "function") {
    window.__syncCloudProgress();
  }
}

function openWorldLevel(worldIndex, levelIndex) {
  if (requiresWorldLogin(worldIndex)) {
    window.FFAnalytics?.gate(worldIndex+1);
    openAuthPromptModal(
      "register",
      campaignLoginPrompt(worldIndex + 1)
    );
    return;
  }
  closeCelebration();
  switchScreen(gameScreen);
  loadLevel(worldIndex, levelIndex, true, true);
}

  if (dailyChallengeBtn) {
    dailyChallengeBtn.addEventListener("click", () => {
      playSound("playClick");
      openDailyChallenge();
    });
  }
  const weekendSprintPlayBtn = document.getElementById("weekend-sprint-play-btn");
  if (weekendSprintPlayBtn) {
    weekendSprintPlayBtn.addEventListener("click", () => {
      playSound("playClick");
      const ev = getWeekendEventState();
      if (!ev.isLive) return;
      if (ev.bonusOnFeaturedWorld && ev.featuredWorldNumber > 0) {
        const wIdx = WORLDS.findIndex((w) => w.worldNumber === ev.featuredWorldNumber);
        if (wIdx >= 0 && isWorldUnlocked(wIdx)) {
          const w = WORLDS[wIdx];
          const firstOpen = w.levels.findIndex((lvl) => !gameState.levelScores.has(levelKey(w.worldNumber, lvl.levelNumber)));
          loadLevel(wIdx, firstOpen === -1 ? 0 : firstOpen, true, false);
          switchScreen(gameScreen);
          return;
        }
        renderWorldMap();
        switchScreen(worldMapScreen);
        return;
      }
      startTimedMode();
    });
  }
  const weekendLbBtn = document.getElementById("weekend-leaderboard-btn");
  if (weekendLbBtn) {
    weekendLbBtn.addEventListener("click", () => {
      playSound("playClick");
      openLeaderboardScreen("weekend");
    });
  }
  if (mapCertificateBtn) {
    mapCertificateBtn.addEventListener("click", () => {
      playSound("playClick");
      openCertificateModal();
    });
  }
  if (mapDailyBtn) {
    mapDailyBtn.addEventListener("click", () => {
      playSound("playClick");
      openDailyChallenge();
    });
  }
  if (mapTimedBtn) {
    mapTimedBtn.addEventListener("click", () => {
      playSound("playClick");
      startTimedMode();
    });
  }
  if (mapLeaderboardBtn) {
    mapLeaderboardBtn.addEventListener("click", () => {
      playSound("playClick");
      openLeaderboardScreen("all");
    });
  }
  if (nextTimedBtn) {
    nextTimedBtn.addEventListener("click", () => {
      if (!levelFinished || !timedRun) return;
      playSound("playClick");
      if (timedRun.round + 1 < timedRun.totalRounds) {
        timedRun.round += 1;
        loadCurrentTimedRound();
      } else {
        startTimedMode();
      }
    });
  }
  if (viewLeaderboardBtn) {
    viewLeaderboardBtn.addEventListener("click", () => {
      playSound("playClick");
      openLeaderboardScreen(currentMode === "timed" ? "timed" : "all");
    });
  }
  if (viewCertificateBtn) {
    viewCertificateBtn.addEventListener("click", () => {
      playSound("playClick");
      openCertificateModal();
    });
  }
  if (dailyHomeBtn) {
    dailyHomeBtn.addEventListener("click", () => {
      playSound("playClick");
      switchScreen(startScreen);
    });
  }
  if (lbTimedBtn) {
    lbTimedBtn.addEventListener("click", () => {
      playSound("playClick");
      startTimedMode();
    });
  }
  if (lbMapBtn) {
    lbMapBtn.addEventListener("click", () => {
      playSound("playClick");
      openWorldMap();
    });
  }
  if (lbHomeBtn) {
    lbHomeBtn.addEventListener("click", () => {
      playSound("playClick");
      switchScreen(startScreen);
    });
  }
  leaderboardTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      playSound("playClick");
      leaderboardFilter = btn.dataset.lbFilter || "all";
      leaderboardTabs.forEach((t) => {
        const active = t.dataset.lbFilter === leaderboardFilter;
        t.classList.toggle("btn--primary", active);
        t.classList.toggle("btn--ghost", !active);
      });
      renderLeaderboardTable();
    });
  });
  const syncPlayerName = (val) => {
    playerProfile.playerName = String(val || "").trim() || "Excel Explorer";
    if (Extras) Extras.saveProfile(playerProfile);
  };
  if (playerNameInput) {
    playerNameInput.addEventListener("input", () => {
      if (isPlayerLoggedIn()) {
        const user = CloudLB?.getCurrentUser?.();
        const account = window.__getAccountState?.();
        playerNameInput.value = account?.id === user?.id && account?.username ? account.username : playerProfile.playerName;
        return;
      }
      syncPlayerName(playerNameInput.value);
      renderLeaderboardTable();
    });
  }
  if (celebrationScorecardBtn) {
    celebrationScorecardBtn.addEventListener("click", () => {
      playSound("playClick");
      openScoreCardModal();
    });
  }
  if (celebrationRegisterBtn) {
    celebrationRegisterBtn.addEventListener("click", () => {
      playSound("playClick");
      closeCelebration();
      openAuthPromptModal("register", pendingAuthContextPrompt);
    });
  }
  if (taskRegisterBtn) {
    taskRegisterBtn.addEventListener("click", () => {
      playSound("playClick");
      openAuthPromptModal("register", pendingAuthContextPrompt);
    });
  }
  if (taskGuestDismissBtn) {
    taskGuestDismissBtn.addEventListener("click", () => {
      playSound("playClick");
      if (taskGuestPrompt) taskGuestPrompt.hidden = true;
    });
  }
  if (celebrationCertificateBtn) {
    celebrationCertificateBtn.addEventListener("click", () => {
      playSound("playClick");
      closeCelebration();
      openCertificateModal();
    });
  }
  if (scorecardNameInput) {
    scorecardNameInput.addEventListener("input", () => {
      syncPlayerName(scorecardNameInput.value);
      redrawScoreCard();
    });
  }
  if (scorecardDownloadBtn) {
    scorecardDownloadBtn.addEventListener("click", () => {
      if (!Extras) return;
      playSound("playClick");
      const w = WORLDS[celebrationWorldIndex] || getCurrentWorld();
      Extras.downloadCanvasPng(scorecardCanvas, `formula-fable-world-${w.worldNumber}-scorecard.png`);
      if (scorecardStatus) scorecardStatus.textContent = "Score Card PNG downloaded!";
    });
  }
  if (scorecardShareBtn) {
    scorecardShareBtn.addEventListener("click", () => {
      if (!Extras) return;
      playSound("playClick");
      const w = WORLDS[celebrationWorldIndex] || getCurrentWorld();
      Extras.shareCanvasImage(
        scorecardCanvas,
        `formula-fable-world-${w.worldNumber}-scorecard.png`,
        `Formula Fable · World ${w.worldNumber} Score Card`,
        `I mastered World ${w.worldNumber} (${w.title}) in Formula Fable with ${getTotalScore()} total pts!`,
        scorecardStatus
      );
    });
  }
  if (scorecardCloseBtn) {
    scorecardCloseBtn.addEventListener("click", () => {
      playSound("playClick");
      scorecardOverlay.hidden = true;
    });
  }
  if (certificateNameInput) {
    certificateNameInput.addEventListener("input", () => {
      syncPlayerName(certificateNameInput.value);
      redrawCertificate();
    });
  }
  if (certificateDownloadPngBtn) {
    certificateDownloadPngBtn.addEventListener("click", () => {
      if (!Extras) return;
      playSound("playClick");
      Extras.downloadCanvasPng(certificateCanvas, "formula-fable-certificate.png");
      if (certificateStatus) certificateStatus.textContent = "Certificate PNG downloaded!";
    });
  }
  if (certificateDownloadPdfBtn) {
    certificateDownloadPdfBtn.addEventListener("click", () => {
      if (!Extras) return;
      playSound("playClick");
      Extras.printCertificatePdf(certificateCanvas, certificateStatus);
    });
  }
  if (certificateShareBtn) {
    certificateShareBtn.addEventListener("click", () => {
      if (!Extras) return;
      playSound("playClick");
      const maxScore = getTotalLevelCount() * getBaseLevelPoints();
      const title = Extras.getJobTitleForScore(getTotalScore(), maxScore);
      Extras.shareCanvasImage(
        certificateCanvas,
        "formula-fable-certificate.png",
        "Formula Fable Completion Certificate",
        `I completed all 100 Worlds of Formula Fable and earned the title "${title}"!`,
        certificateStatus
      );
    });
  }
  if (certificateCloseBtn) {
    certificateCloseBtn.addEventListener("click", () => {
      playSound("playClick");
      certificateOverlay.hidden = true;
    });
  }

  // The map remains available to everyone. New players may instead jump
  // directly into the real campaign and existing optional formula tutorial.
  firstPlayBtn.addEventListener("click", () => {
    playSound("playClick");
    if (!firstCampaignEligible()) {
      openWorldMap();
      return;
    }
    closeCelebration();
    switchScreen(gameScreen);
    // Establish the selected target without forcing the phone keyboard open.
    loadLevel(0, 0, false, true);
    showFirstChallengeCoach();
  });

  playBtn.addEventListener("click", () => {
  playSound("playClick");
  openWorldMap();
});
startPracticeBtn.addEventListener("click", () => {
  playSound("playClick");
  openPracticeMode();
});
mapPracticeBtn.addEventListener("click", () => {
  playSound("playClick");
  openPracticeMode();
});

howToPlayBtn.addEventListener("click", openHowToPlay);
mapHowToPlayBtn.addEventListener("click", openHowToPlay);
gameHowToPlayBtn.addEventListener("click", openHowToPlay);
howToPlayBackBtn.addEventListener("click", () => {
  playSound("playClick");
  switchScreen(previousScreenBeforeHelp || startScreen);
});
guideStartBtn.addEventListener("click", () => {
  playSound("playClick");
  openWorldMap();
});

muteButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!SoundFX) return;
    const nowMuted = SoundFX.toggleMuted();
    syncMuteButtons();
    if (!nowMuted) {
      playSound("playClick");
    }
  });
});

resumeBtn.addEventListener("click", () => {
  playSound("playClick");
  const lp = gameState.lastPlayed;
  if (lp && WORLDS[lp.worldIndex] && isWorldUnlocked(lp.worldIndex)) {
    openWorldLevel(lp.worldIndex, lp.levelIndex);
  } else {
    openWorldMap();
  }
});

mapHomeBtn.addEventListener("click", () => {
  playSound("playClick");
  switchScreen(startScreen);
});
worldMapBtn.addEventListener("click", () => {
  playSound("playClick");
  openWorldMap();
});
backToMapBtn.addEventListener("click", () => {
  playSound("playClick");
  openWorldMap();
});

worldSelect.addEventListener("change", () => {
  const targetIdx = Number(worldSelect.value);
  if (Number.isNaN(targetIdx) || !WORLDS[targetIdx] || !isWorldUnlocked(targetIdx)) {
    syncWorldSelect();
    return;
  }
  playSound("playClick");
  const targetWorld = WORLDS[targetIdx];
  const firstIncompleteIdx = targetWorld.levels.findIndex(
    (lvl) => !gameState.levelScores.has(levelKey(targetWorld.worldNumber, lvl.levelNumber))
  );
  openWorldLevel(targetIdx, firstIncompleteIdx === -1 ? 0 : firstIncompleteIdx);
});

practiceFnSelect.addEventListener("change", () => {
  practiceCustomRow.hidden = practiceFnSelect.value !== "__CUSTOM__";
  if (!practiceCustomRow.hidden) {
    practiceCustomFn.focus();
  } else {
    handleGeneratePracticeScenario();
  }
});

generatePracticeBtn.addEventListener("click", handleGeneratePracticeScenario);
practiceAnotherBtn.addEventListener("click", handleGeneratePracticeScenario);
explainMistakeBtn.addEventListener("click", handleExplainMistake);



celebrationMapBtn.addEventListener("click", () => {
  playSound("playClick");
  openWorldMap();
});
celebrationCloseBtn.addEventListener("click", () => {
  playSound("playClick");
  closeCelebration();
});
celebrationNextWorldBtn.addEventListener("click", () => {
  playSound("playClick");
  if (currentWorldIndex < WORLDS.length - 1 && isWorldUnlocked(currentWorldIndex + 1)) {
    openWorldLevel(currentWorldIndex + 1, 0);
  }
});

resetProgressBtn.addEventListener("click", () => {
  playSound("playClick");
  const fresh = createEmptyState();
  gameState.levelScores = fresh.levelScores;
  gameState.noAssistLevels = fresh.noAssistLevels;
  gameState.unlockedBadges = fresh.unlockedBadges;
  gameState.currentStreak = 0;
  gameState.bestStreak = 0;
  gameState.highestUnlockedWorldIndex = 0;
  gameState.lastPlayed = null;
  gameState.weekendBonusPoints = 0;
  gameState.weekendCreditedKeys = [];
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.localStorage.removeItem("formula_quest_weekend_v1");
  } catch {
    // Ignore storage errors
  }
  renderWorldMap();
  updateStartResumeButton();
});

hintBtn.addEventListener("click", () => {
  const level = getCurrentLevel();
  if (!level || levelFinished || hintsUsedCount >= level.hints.length) return;

  playSound("playClick");
  hintsUsedCount += 1;
  window.dispatchEvent(new Event("ff:hint"));
  renderHints();
  updateAssistControls();
});

showSolutionBtn.addEventListener("click", () => {
  const level = getCurrentLevel();
  if (!level || levelFinished) return;

  playSound("playClick");
  solutionShown = true;
  levelFinished = true;
  hideMistakeTutor();

  let solutionDisplay = level.solution || "";
  if (level.interaction) {
    solutionDisplay = applyInteractiveSolution(level);
  } else {
    const target = parseCellId(level.targetCell);
    setCellEngineValue(target.colIndex, target.rowIndex, level.solution);
    selectCell(target.colIndex, target.rowIndex, false);
  }

  if (currentMode === "daily") {
    finishDailyQuestion(true, formatCellValue(level.expectedAnswer));
    return;
  }

  if (currentMode === "timed") {
    finishTimedQuestion(true, formatCellValue(level.expectedAnswer));
    return;
  }

  if (currentMode === "multiplayer") {
    finishMultiplayerQuestion(true, formatCellValue(level.expectedAnswer));
    return;
  }

  if (currentMode === "practice") {
    updateAssistControls();
    setFeedback(
      `Solution: ${solutionDisplay}`,
      "info",
      level.interaction
        ? "Interactive solution applied."
        : `Evaluated to ${formatCellValue(level.expectedAnswer)}.`
    );
    if (level.explanation) showExplanation(level.explanation);
    showAdvanceButtons();
    return;
  }

  const world = getCurrentWorld();
  const wasWorldAlreadyComplete = getWorldCompletedCount(world) >= world.levels.length;
  const isLastLevel = currentLevelIndex === world.levels.length - 1;

  gameState.currentStreak = 0;
  gameState.levelScores.set(levelKey(world.worldNumber, level.levelNumber), 0);
  unlockNextWorldIfEligible(world, level);

  const newlyUnlockedBadges = evaluateBadges();
  celebrateBadges(newlyUnlockedBadges);
  saveState();

  renderLevelDots();
  updateAssistControls();

  const isWorldNowComplete = getWorldCompletedCount(world) >= world.levels.length;
  const allWorldsDone = WORLDS.every(
    (w) => getWorldCompletedCount(w) >= w.levels.length
  );

  let detail = "0 pts awarded for this level. Streak reset to 0.";
  if (isLastLevel || (isWorldNowComplete && !wasWorldAlreadyComplete)) {
    const nextWorldMessage = getNextWorldCompletionMessage(currentWorldIndex);
    detail = nextWorldMessage
      ? `0 pts awarded. World ${world.worldNumber} complete! ${nextWorldMessage}`
      : allWorldsDone
        ? `0 pts awarded. All ${WORLDS.length} Worlds complete! Total score: ${getTotalScore()} pts.`
        : `0 pts awarded. World ${world.worldNumber} complete!`;
  }

  setFeedback(`Solution: ${solutionDisplay}`, "info", detail);
  showNewBadgesBanner(newlyUnlockedBadges);
  showExplanation(level.explanation);
  showAdvanceButtons();

  if (isLastLevel || (isWorldNowComplete && !wasWorldAlreadyComplete)) {
    openCelebration(world, newlyUnlockedBadges);
  }
});

nextLevelBtn.addEventListener("click", () => {
  if (!levelFinished) return;
  playSound("playClick");
  const world = getCurrentWorld();
  if (currentLevelIndex < world.levels.length - 1) {
    loadLevel(currentWorldIndex, currentLevelIndex + 1, true, true);
  }
});

nextWorldBtn.addEventListener("click", () => {
  if (!levelFinished) return;
  playSound("playClick");
  if (currentWorldIndex < WORLDS.length - 1 && isWorldUnlocked(currentWorldIndex + 1)) {
    openWorldLevel(currentWorldIndex + 1, 0);
  }
});

function handleGridPointStart(cell, shiftKey) {
  const col = Number(cell.dataset.colIndex);
  const row = Number(cell.dataset.rowIndex);
  const clickedId = getCellId(col, row);
  const editingId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);

  if (shiftKey && formulaPointState.anchorCell && formulaPointState.activeSpan) {
    formulaPointState.navCursor = { colIndex: col, rowIndex: row };
    const rangeStr = formatRangeReference(formulaPointState.anchorCell, formulaPointState.navCursor);
    applyPointedReference(rangeStr);
    return;
  }

  if (clickedId === editingId && !formulaPointState.activeSpan) {
    formulaInput.focus();
    return;
  }

  formulaPointState.anchorCell = { colIndex: col, rowIndex: row };
  formulaPointState.navCursor = { colIndex: col, rowIndex: row };
  formulaPointState.isDragging = true;
  applyPointedReference(clickedId);
}

function finishGridPointDrag() {
  if (!formulaPointState.isDragging) return;
  formulaPointState.isDragging = false;
  formulaPointState.activePointerId = null;
  formulaInput.focus();
}

function updateGridPointDragFromCoords(clientX, clientY, targetCandidate) {
  if (!formulaPointState.isDragging || !formulaPointState.anchorCell) return;
  const hitCell =
    (targetCandidate && targetCandidate.closest ? targetCandidate.closest("td.cell") : null) ||
    (typeof document.elementFromPoint === "function"
      ? document.elementFromPoint(clientX, clientY)?.closest?.("td.cell")
      : null);
  if (!hitCell) return;
  const col = Number(hitCell.dataset.colIndex);
  const row = Number(hitCell.dataset.rowIndex);
  formulaPointState.navCursor = { colIndex: col, rowIndex: row };
  const rangeStr = formatRangeReference(formulaPointState.anchorCell, formulaPointState.navCursor);
  applyPointedReference(rangeStr);
}

if (typeof window.PointerEvent === "function") {
  gridBody.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const cell = event.target.closest("td.cell");
    if (!cell) return;
    if (!canPointInsertIntoFormula()) {
      formulaPointState.justHandledPointer = false;
      return;
    }
    event.preventDefault();
    formulaPointState.justHandledPointer = true;
    formulaPointState.activePointerId = event.pointerId;
    playSound("playClick");
    handleGridPointStart(cell, Boolean(event.shiftKey));
  });

  document.addEventListener("pointermove", (event) => {
    if (!formulaPointState.isDragging || !formulaPointState.anchorCell) return;
    if (formulaPointState.activePointerId !== null && event.pointerId !== formulaPointState.activePointerId) return;
    if (event.pointerType !== "mouse") {
      event.preventDefault();
    }
    updateGridPointDragFromCoords(event.clientX, event.clientY, event.target);
  });

  document.addEventListener("pointerup", (event) => {
    if (formulaPointState.activePointerId !== null && event.pointerId !== formulaPointState.activePointerId) return;
    finishGridPointDrag();
  });

  document.addEventListener("pointercancel", (event) => {
    if (formulaPointState.activePointerId !== null && event.pointerId !== formulaPointState.activePointerId) return;
    finishGridPointDrag();
  });
} else {
  gridBody.addEventListener("mousedown", (event) => {
    if (event.button && event.button !== 0) return;
    const cell = event.target.closest("td.cell");
    if (!cell) return;
    if (!canPointInsertIntoFormula()) {
      formulaPointState.justHandledPointer = false;
      return;
    }
    event.preventDefault();
    formulaPointState.justHandledPointer = true;
    playSound("playClick");
    handleGridPointStart(cell, Boolean(event.shiftKey));
  });

  gridBody.addEventListener("touchstart", (event) => {
    const cell = event.target.closest("td.cell");
    if (!cell || !canPointInsertIntoFormula()) return;
    event.preventDefault();
    formulaPointState.justHandledPointer = true;
    playSound("playClick");
    handleGridPointStart(cell, false);
  });

  document.addEventListener("mousemove", (event) => {
    updateGridPointDragFromCoords(event.clientX, event.clientY, event.target);
  });

  document.addEventListener("touchmove", (event) => {
    if (!formulaPointState.isDragging || !formulaPointState.anchorCell) return;
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    event.preventDefault();
    updateGridPointDragFromCoords(touch.clientX, touch.clientY, null);
  }, { passive: false });

  document.addEventListener("mouseup", finishGridPointDrag);
  document.addEventListener("touchend", finishGridPointDrag);
}

gridBody.addEventListener("click", (event) => {
  const wasPointer = formulaPointState.justHandledPointer;
  formulaPointState.justHandledPointer = false;
  if (wasPointer && canPointInsertIntoFormula()) {
    return;
  }
  const cell = event.target.closest("td.cell");
  if (!cell) return;
  playSound("playClick");
  if (canPointInsertIntoFormula()) {
    handleGridPointStart(cell, Boolean(event.shiftKey));
    formulaPointState.isDragging = false;
    return;
  }
  selectCell(Number(cell.dataset.colIndex), Number(cell.dataset.rowIndex), true);
});

gridBody.addEventListener("dblclick", (event) => {
  const cell = event.target.closest("td.cell");
  if (!cell) return;
  const col = Number(cell.dataset.colIndex);
  const row = Number(cell.dataset.rowIndex);
  const cellId = getCellId(col, row);
  if (lockedCells.has(cellId)) return;
  selectCell(col, row, true);
  if (typeof formulaInput.setSelectionRange === "function") {
    const len = formulaInput.value.length;
    try {
      formulaInput.setSelectionRange(len, len);
    } catch {
      // Ignore unsupported environments
    }
  }
});

gridBody.addEventListener("keydown", (event) => {
  const cell = event.target.closest("td.cell");
  if (!cell) return;

  const { colIndex, rowIndex } = selectedCell;
  const moves = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  };

  if (event.altKey && event.key === "=") {
    event.preventDefault();
    triggerAutoSumShortcut();
    return;
  }

  if (moves[event.key]) {
    event.preventDefault();
    const [dx, dy] = moves[event.key];
    const base = event.shiftKey && gridRangeEnd ? gridRangeEnd : { colIndex, rowIndex };
    const nextCell =
      event.ctrlKey || event.metaKey
        ? findExcelJumpTarget(base.colIndex, base.rowIndex, dx, dy)
        : {
            colIndex: Math.max(0, Math.min(COLUMNS.length - 1, base.colIndex + dx)),
            rowIndex: Math.max(0, Math.min(ROW_COUNT - 1, base.rowIndex + dy)),
          };

    if (event.shiftKey) {
      gridRangeAnchor = gridRangeAnchor || { colIndex, rowIndex };
      gridRangeEnd = nextCell;
      highlightGridSelectionRectangle(gridRangeAnchor, gridRangeEnd);
      spreadsheetGrid
        .querySelector(`td[data-cell-id="${getCellId(nextCell.colIndex, nextCell.rowIndex)}"]`)
        ?.focus();
    } else {
      gridRangeAnchor = null;
      gridRangeEnd = null;
      selectCell(nextCell.colIndex, nextCell.rowIndex, false);
      const nextId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);
      spreadsheetGrid.querySelector(`td[data-cell-id="${nextId}"]`)?.focus();
    }
    return;
  }

  if (event.key === "Escape") {
    // Escape always releases spreadsheet navigation to the following UI,
    // including when the Excel-style Tab preference is enabled.
    event.preventDefault();
    const grid=spreadsheetGrid;
    const controls=[...document.querySelectorAll("button, input, select, textarea, a[href], [tabindex='0']")];
    const next=controls.find(el=>!grid.contains(el)&&Boolean(grid.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)&&!el.disabled&&el.tabIndex>=0&&el.getClientRects().length&&!el.closest("[hidden],[inert]")&&getComputedStyle(el).visibility!=="hidden");
    (next || formulaInput).focus();
    return;
  }

  if (event.key === "Tab") {
    let excelTab=true;
    try{excelTab=localStorage.getItem("ff-ui:excel-tab")!=="off"}catch{}
    // Native Tab traversal can be selected in Settings; both end cells also
    // release focus instead of cycling forever.
    const atBeginning=colIndex===0&&rowIndex===0;
    const atEnd=colIndex===COLUMNS.length-1&&rowIndex===ROW_COUNT-1;
    if(!excelTab||(event.shiftKey&&atBeginning)||(!event.shiftKey&&atEnd))return;
    event.preventDefault();
    const step = event.shiftKey ? -1 : 1;
    let nextCol = colIndex + step;
    let nextRow = rowIndex;
    if (nextCol >= COLUMNS.length) {
      nextCol = 0;
      nextRow = Math.min(ROW_COUNT - 1, rowIndex + 1);
    } else if (nextCol < 0) {
      nextCol = COLUMNS.length - 1;
      nextRow = Math.max(0, rowIndex - 1);
    }
    selectCell(nextCol, nextRow, false);
    spreadsheetGrid
      .querySelector(`td[data-cell-id="${getCellId(selectedCell.colIndex, selectedCell.rowIndex)}"]`)
      ?.focus();
    return;
  }

  if (event.key === "Home") {
    event.preventDefault();
    const targetRow = event.ctrlKey || event.metaKey ? 0 : rowIndex;
    if (event.shiftKey) {
      gridRangeAnchor = gridRangeAnchor || { colIndex, rowIndex };
      gridRangeEnd = { colIndex: 0, rowIndex: targetRow };
      highlightGridSelectionRectangle(gridRangeAnchor, gridRangeEnd);
    } else {
      selectCell(0, targetRow, false);
      spreadsheetGrid.querySelector(`td[data-cell-id="${getCellId(0, targetRow)}"]`)?.focus();
    }
    return;
  }

  if (
    (event.key === "Delete" || event.key === "Backspace") &&
    !lockedCells.has(getCellId(colIndex, rowIndex))
  ) {
    const level = getCurrentLevel();
    if (level && !level.interaction && !levelFinished) {
      event.preventDefault();
      clearFormulaPointState();
      formulaInput.value = "";
      setCellEngineValue(colIndex, rowIndex, "");
      highlightReferencedCellsInFormula("");
    }
    return;
  }

  if (
    (event.key === "Enter" || event.key === "F2") &&
    !lockedCells.has(getCellId(colIndex, rowIndex))
  ) {
    event.preventDefault();
    formulaInput.focus();
    if (typeof formulaInput.setSelectionRange === "function") {
      const len = formulaInput.value.length;
      try {
        formulaInput.setSelectionRange(len, len);
      } catch {
        // Ignore unsupported environments
      }
    }
  } else if (
    event.key === "=" &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey &&
    !lockedCells.has(getCellId(colIndex, rowIndex))
  ) {
    const level = getCurrentLevel();
    if (level && !level.interaction && !levelFinished) {
      event.preventDefault();
      formulaInput.focus();
      formulaInput.value = "=";
      clearFormulaPointState();
      highlightReferencedCellsInFormula("=");
    }
  }
});

formulaInput.addEventListener("input", () => {
  formulaPointState.activeSpan = null;
  formulaPointState.anchorCell = null;
  formulaPointState.navCursor = null;
  highlightReferencedCellsInFormula(formulaInput.value);
});

formulaInput.addEventListener("keydown", (event) => {
  if (!getCurrentLevel()) return;

  if (event.altKey && event.key === "=") {
    event.preventDefault();
    triggerAutoSumShortcut();
    return;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    formulaInput.value = getCellRawInput(selectedCell.colIndex, selectedCell.rowIndex);
    clearFormulaPointState();
    highlightReferencedCellsInFormula(formulaInput.value);
    return;
  }

  if (event.key === "F2") {
    event.preventDefault();
    formulaPointState.editTextMode = !formulaPointState.editTextMode;
    return;
  }

  if (event.key === "F4") {
    if (cycleAbsoluteRefAtCaret()) {
      event.preventDefault();
    }
    return;
  }

  const moves = {
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
  };

  if (moves[event.key] && canPointInsertIntoFormula()) {
    const isHorizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    if (isHorizontal && formulaPointState.editTextMode) {
      return;
    }

    event.preventDefault();
    const [dx, dy] = moves[event.key];
    const base = formulaPointState.navCursor || formulaPointState.anchorCell || selectedCell;
    const nextCell =
      event.ctrlKey || event.metaKey
        ? findExcelJumpTarget(base.colIndex, base.rowIndex, dx, dy)
        : {
            colIndex: Math.max(0, Math.min(COLUMNS.length - 1, base.colIndex + dx)),
            rowIndex: Math.max(0, Math.min(ROW_COUNT - 1, base.rowIndex + dy)),
          };

    if (!event.shiftKey || !formulaPointState.anchorCell) {
      formulaPointState.anchorCell = nextCell;
    }
    formulaPointState.navCursor = nextCell;
    const refStr = formatRangeReference(formulaPointState.anchorCell, formulaPointState.navCursor);
    applyPointedReference(refStr);
  }
});

formulaInput.addEventListener("change", () => {
  if (!getCurrentLevel()) return;
  const activeId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);
  if (lockedCells.has(activeId)) return;
  if (formulaPointState.isDragging || canPointInsertIntoFormula()) return;
  const raw = formulaInput.value.trim();
  if (!raw || raw.startsWith("=")) {
    setCellEngineValue(selectedCell.colIndex, selectedCell.rowIndex, raw);
    highlightReferencedCellsInFormula(raw);
  }
});

function handleWrongAnswer(detail, submittedFormula = "", actualResult = "N/A", diagnostic = {}) {
  window.dispatchEvent(new Event("ff:miss"));
  shakeFeedback(gridBody.querySelector(".cell--target") || formulaInput);
  playSound("playError");

  if (currentMode === "campaign") {
    gameState.currentStreak = 0;
    saveState();
    updateHud();
  }

  lastWrongSubmission = {
    formula: submittedFormula || formulaInput.value.trim(),
    actualResult,
    detail,
    ...diagnostic,
  };

  hideCompletionUI();
  if(currentMode==="practice" && practiceLevel?.reviewKey)dailyHomeBtn.hidden=false;
  const learningMode = ["campaign", "practice"].includes(currentMode);
  if (learningMode) {
    const diagnosis = diagnoseMistake(getCurrentLevel(), lastWrongSubmission);
    setFeedback(`Not quite — ${diagnosis.title}`, "error", `${detail} ${diagnosis.next}`);
  } else {
    // Competitive modes expose only the normal engine/placement result.
    setFeedback("Not quite, try again", "error", detail);
  }
  mistakeActions.hidden = !learningMode;
  explainMistakeBtn.disabled = false;
  mistakeExplanationBox.hidden = true;
  const activeLevel = getCurrentLevel();
  if (!activeLevel || !activeLevel.interaction) {
    formulaInput.focus();
  }
}

function completeCampaignLevel(level, detailPrefix) {
  const world = getCurrentWorld();
  const baseEarnedPoints = getPotentialPoints();
  const ev = getWeekendEventState();
  const isWeekendBoosted =
    ev.isLive && ev.bonusOnFeaturedWorld && ev.featuredWorldNumber === world.worldNumber;
  const key = levelKey(world.worldNumber, level.levelNumber);
  const wasWorldAlreadyComplete = getWorldCompletedCount(world) >= world.levels.length;
  const isLastLevel = currentLevelIndex === world.levels.length - 1;

  gameState.currentStreak += 1;
  gameState.bestStreak = Math.max(gameState.bestStreak, gameState.currentStreak);
  const prevScore = gameState.levelScores.get(key) || 0;
  const baseDelta = Math.max(0, baseEarnedPoints - prevScore);
  const claimTag = `${ev.eventKey}:world-${key}`;
  const alreadyClaimedWeekend =
    Array.isArray(gameState.weekendCreditedKeys) && gameState.weekendCreditedKeys.includes(claimTag);
  const canClaimWeekendPromo = isWeekendBoosted && baseEarnedPoints > 0 && !alreadyClaimedWeekend;

  let earnedPoints = baseDelta;
  if (canClaimWeekendPromo) {
    const promoTarget = Math.round(baseEarnedPoints * ev.multiplier);
    const promoBonusForMain = Math.max(0, promoTarget - baseDelta);
    gameState.weekendBonusPoints = (Number(gameState.weekendBonusPoints) || 0) + promoBonusForMain;
    if (!Array.isArray(gameState.weekendCreditedKeys)) gameState.weekendCreditedKeys = [];
    gameState.weekendCreditedKeys.push(claimTag);
    earnedPoints = promoTarget;
  }
  gameState.levelScores.set(key, Math.max(prevScore, baseEarnedPoints));
  window.dispatchEvent(new CustomEvent("ff:solve", {detail:{key,clean:!hintsUsedCount && !solutionShown}}));

  if (hintsUsedCount === 0 && !solutionShown) {
    gameState.noAssistLevels.add(key);
  }

  unlockNextWorldIfEligible(world, level);
  const newlyUnlockedBadges = evaluateBadges();
  celebrateBadges(newlyUnlockedBadges);
  saveState();
  if (isPlayerLoggedIn() && CloudLB && CloudLB.createSelfNotification) {
    if (Array.isArray(newlyUnlockedBadges) && newlyUnlockedBadges.length > 0) {
      newlyUnlockedBadges.slice(0, 2).forEach((badge) => {
        CloudLB.createSelfNotification(
          "achievement",
          `Badge Unlocked: ${badge.name}`,
          badge.description || "You unlocked a new Formula Fable achievement badge!",
          "profile"
        ).catch(() => {});
      });
    }
    if ([3, 5, 10, 15, 20, 30, 50].includes(gameState.currentStreak)) {
      CloudLB.createSelfNotification(
        "achievement",
        `${gameState.currentStreak}x Formula Streak!`,
        `You solved ${gameState.currentStreak} campaign challenges in a row without mistakes.`,
        "world_map"
      ).catch(() => {});
    }
  }
  if (canClaimWeekendPromo && earnedPoints > 0) {
    submitWeekendLeaderboardDelta(earnedPoints, gameState.currentStreak, `world-${key}`);
  }
  if (isPlayerLoggedIn() && CloudLB && CloudLB.isConfigured()) {
    CloudLB.submitScore({
      name: playerProfile.playerName,
      mode: "Campaign",
      score: getTotalScore(),
      timeSec: null,
      streak: gameState.bestStreak,
    });
  }

  renderLevelDots();
  updateAssistControls();

  const isWorldNowComplete = getWorldCompletedCount(world) >= world.levels.length;
  const allWorldsComplete = WORLDS.every(
    (w) => getWorldCompletedCount(w) >= w.levels.length
  );

  const weekendTag = canClaimWeekendPromo
    ? ` · ⚡ ${ev.multiplier}x Weekend Sprint!`
    : isWeekendBoosted && alreadyClaimedWeekend
      ? " · Replay (Weekend bonus already claimed)"
      : "";
  let detail = `${detailPrefix} (+${earnedPoints} pts${weekendTag}).`;
  if (isLastLevel || (isWorldNowComplete && !wasWorldAlreadyComplete)) {
    const nextWorldMessage = getNextWorldCompletionMessage(currentWorldIndex);
    detail = nextWorldMessage
      ? `${detail} World ${world.worldNumber} complete! ${nextWorldMessage}`
      : allWorldsComplete
        ? `${detail} All ${WORLDS.length} Worlds complete — Final score: ${getTotalScore()} pts!`
        : `${detail} World ${world.worldNumber} complete!`;
  }

  setFeedback("Correct!", "success", detail, {
    mode: "Level complete", points: earnedPoints, result: detailPrefix,
    streak: gameState.currentStreak > 1 ? `${gameState.currentStreak} in a row` : null,
    badges: newlyUnlockedBadges.map(b=>`${b.icon} ${b.name}`),
    clean: !hintsUsedCount && !solutionShown,
  });
  showNewBadgesBanner(newlyUnlockedBadges);
  showExplanation(level.explanation);
  showAdvanceButtons();

  if (isLastLevel || (isWorldNowComplete && !wasWorldAlreadyComplete)) {
    openCelebration(world, newlyUnlockedBadges);
  } else {
    rewardCell(earnedPoints, hintsUsedCount === 0 && !solutionShown);
    playSound("playSuccess");
  }
}

formulaForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const level = getCurrentLevel();
  if (!level || levelFinished) return;

  if (level.interaction) {
    const evalResult = evaluateInteractiveSubmission(level);
    if (!evalResult.isValid) {
      handleWrongAnswer(evalResult.detail, evalResult.wrongAttempt, evalResult.actualDisplay, evalResult.diagnostic || { kind: "interactive" });
      return;
    }

    levelFinished = true;
    lastWrongSubmission = null;
    hideMistakeTutor();

    if (currentMode === "daily") {
      finishDailyQuestion(false, evalResult.actualDisplay);
      return;
    }

    if (currentMode === "timed") {
      finishTimedQuestion(false, evalResult.actualDisplay);
      return;
    }

    if (currentMode === "multiplayer") {
      finishMultiplayerQuestion(false, evalResult.actualDisplay);
      return;
    }

    if (currentMode === "practice") {
      playSound("playSuccess");
      practiceSolvedCount += 1;
      updateAssistControls();
      setFeedback("Correct!", "success", evalResult.detail, {mode:"Practice solved",points:null,result:evalResult.detail});
      if (level.explanation) showExplanation(level.explanation);
      showAdvanceButtons();
      return;
    }

    completeCampaignLevel(level, evalResult.detail);
    return;
  }

  const activeId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);

  if (lockedCells.has(activeId)) {
    handleWrongAnswer(
      `Cell ${activeId} is locked. Enter your formula in ${level.targetCell}.`,
      formulaInput.value.trim(),
      "Locked cell",
      { kind: "locked" }
    );
    return;
  }

  const rawFormula = formulaInput.value.trim();
  if (!rawFormula.startsWith("=")) {
    handleWrongAnswer(
      'Your answer must be an Excel formula starting with "=".',
      rawFormula,
      rawFormula || "empty",
      { kind: rawFormula ? "not-formula" : "empty" }
    );
    return;
  }

  setCellEngineValue(selectedCell.colIndex, selectedCell.rowIndex, rawFormula);

  const targetCoords = parseCellId(level.targetCell);
  const targetFormula = hfInstance.getCellFormula({
    sheet: 0,
    row: targetCoords.rowIndex,
    col: targetCoords.colIndex,
  });
  const targetResult = hfInstance.getCellValue({
    sheet: 0,
    row: targetCoords.rowIndex,
    col: targetCoords.colIndex,
  });

  if (activeId !== level.targetCell && !targetFormula) {
    handleWrongAnswer(
      `Formula evaluated in ${activeId}, but this level asks for cell ${level.targetCell}.`,
      rawFormula,
      `Placed in ${activeId}`,
      { kind: "placement" }
    );
    return;
  }

  if (!targetFormula) {
    handleWrongAnswer(
      `Cell ${level.targetCell} needs a formula starting with "=".`,
      rawFormula,
      "empty",
      { kind: "placement" }
    );
    return;
  }

  if (
    level.requiredRefs &&
    !formulaContainsRequiredRefs(targetFormula, level.requiredRefs)
  ) {
    handleWrongAnswer(
      "Use the input cell references requested by the task.",
      targetFormula,
      formatCellValue(targetResult),
      { kind: "required-refs" }
    );
    return;
  }

  if (matchesExpectedAnswer(targetResult, level.expectedAnswer, level)) {
    levelFinished = true;
    lastWrongSubmission = null;
    hideMistakeTutor();

    const displayResult =
      level.isDateCellTarget && typeof targetResult === "number"
        ? excelSerialToISODate(targetResult)
        : formatCellValue(targetResult);

    if (currentMode === "daily") {
      finishDailyQuestion(false, displayResult);
      return;
    }

    if (currentMode === "timed") {
      finishTimedQuestion(false, displayResult);
      return;
    }

    if (currentMode === "multiplayer") {
      finishMultiplayerQuestion(false, displayResult);
      return;
    }

    if (currentMode === "practice") {
      playSound("playSuccess");
      practiceSolvedCount += 1;
      updateAssistControls();
      setFeedback(
        "Correct!",
        "success",
        `${level.targetCell} evaluated to ${displayResult}.`,
        {mode:"Practice solved",points:null,result:`${level.targetCell} = ${displayResult}`}
      );
      if (level.explanation) showExplanation(level.explanation);
      showAdvanceButtons();
      return;
    }

    completeCampaignLevel(level, `${level.targetCell} evaluated to ${displayResult}`);
  } else {
    const gotText =
      targetResult === null || targetResult === undefined
        ? "empty"
        : formatCellValue(targetResult);
    handleWrongAnswer(
      `${level.targetCell} evaluated to ${gotText}.`,
      targetFormula,
      gotText,
      { kind: "result", errorCode: isErrorValue(targetResult) ? gotText : "", actualType: typeof targetResult }
    );
  }
});

function initPlayerAuthUI() {
  const authOpenBtns = document.querySelectorAll(".js-auth-open-btn");
  const authUserPills = document.querySelectorAll(".js-auth-user-pill");
  const authUserNames = document.querySelectorAll(".js-auth-user-name");
  const authLogoutBtns = document.querySelectorAll(".js-auth-logout-btn");

  const authOverlay = document.getElementById("auth-overlay");
  const authContextBanner = document.getElementById("auth-context-banner");
  const authTabLogin = document.getElementById("auth-tab-login");
  const authTabRegister = document.getElementById("auth-tab-register");
  const authForm = document.getElementById("auth-form");
  const authNameWrap = document.getElementById("auth-name-wrap");
  const authNameInput = document.getElementById("auth-name-input");
  const authEmailInput = document.getElementById("auth-email-input");
  const authPasswordInput = document.getElementById("auth-password-input");
  const authStatus = document.getElementById("auth-status");
  const authSubmitBtn = document.getElementById("auth-submit-btn");
  const authForgotBtn = document.getElementById("auth-forgot-btn");
  const authCloseBtn = document.getElementById("auth-close-btn");

  const resetOverlay = document.getElementById("reset-password-overlay");
  const resetPwSubtitle = document.getElementById("reset-pw-subtitle");
  const resetPwForm = document.getElementById("reset-pw-form");
  const resetPwInput = document.getElementById("reset-pw-input");
  const resetPwConfirmInput = document.getElementById("reset-pw-confirm-input");
  const resetPwStatus = document.getElementById("reset-pw-status");
  const resetPwSubmitBtn = document.getElementById("reset-pw-submit-btn");
  const resetPwCancelBtn = document.getElementById("reset-pw-cancel-btn");

  const resetReqForm = document.getElementById("reset-request-form");
  const resetReqEmailInput = document.getElementById("reset-request-email-input");
  const resetReqStatus = document.getElementById("reset-request-status");
  const resetReqSubmitBtn = document.getElementById("reset-request-submit-btn");
  const resetReqBackBtn = document.getElementById("reset-request-back-btn");

  let authMode = "login";
  let recoveryAccessToken = null;
  let recoveryRefreshToken = null;
  let currentAccountState = null;

  const warningOverlay = document.getElementById("warning-notice-overlay");
  const warningTextEl = document.getElementById("warning-notice-text");
  const warningAckBtn = document.getElementById("warning-notice-ack-btn");

  const restrictionOverlay = document.getElementById("account-restriction-overlay");
  const restrictionTitleEl = document.getElementById("restriction-title");
  const restrictionMsgEl = document.getElementById("restriction-message");
  const restrictionReasonEl = document.getElementById("restriction-reason");
  const restrictionUntilEl = document.getElementById("restriction-until");
  const restrictionCloseBtn = document.getElementById("restriction-close-btn");

  const reactivateOverlay = document.getElementById("reactivate-overlay");
  const reactivateStatusEl = document.getElementById("reactivate-status");
  const reactivateConfirmBtn = document.getElementById("reactivate-confirm-btn");
  const reactivateLogoutBtn = document.getElementById("reactivate-logout-btn");

  function formatAccountDateTime(iso) {
    if (!iso) return "Permanent";
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return String(iso);
    }
  }

  function isAccountActiveState(st) {
    if (!st) return false;
    if (st.account_status === "active") return true;
    if (st.account_status === "suspended" && st.status_until) {
      const untilMs = Date.parse(st.status_until);
      if (Number.isFinite(untilMs) && untilMs <= Date.now()) return true;
    }
    return false;
  }

  function showWarningPopup(reason) {
    if (!warningOverlay || !warningTextEl) return;
    warningTextEl.textContent = `A moderator has warned you: ${String(reason || "").trim() || "Please follow community guidelines."}`;
    warningOverlay.hidden = false;
  }

  function showRestrictionPopup(kind, reason, untilIso) {
    if (!restrictionOverlay) return;
    const isBan = kind === "banned";
    if (restrictionTitleEl) {
      restrictionTitleEl.textContent = isBan ? "🚫 Account Banned" : "⏸️ Account Suspended";
    }
    if (restrictionMsgEl) {
      restrictionMsgEl.textContent = isBan
        ? "Your account has been permanently banned and signed out."
        : "Your account is temporarily suspended and has been signed out.";
    }
    if (restrictionReasonEl) {
      restrictionReasonEl.textContent = reason || "Violated community guidelines.";
    }
    if (restrictionUntilEl) {
      restrictionUntilEl.textContent = isBan ? "Permanent" : formatAccountDateTime(untilIso);
    }
    restrictionOverlay.hidden = false;
  }

  if (warningAckBtn) {
    warningAckBtn.addEventListener("click", async () => {
      playSound("playClick");
      warningAckBtn.disabled = true;
      if (CloudLB && CloudLB.acknowledgeMyWarning) {
        await CloudLB.acknowledgeMyWarning();
      }
      if (currentAccountState) {
        currentAccountState.pending_warning_reason = null;
      }
      warningAckBtn.disabled = false;
      if (warningOverlay) warningOverlay.hidden = true;
    });
  }

  if (restrictionCloseBtn) {
    restrictionCloseBtn.addEventListener("click", () => {
      playSound("playClick");
      if (restrictionOverlay) restrictionOverlay.hidden = true;
    });
  }

  window.__getAccountState = () => currentAccountState;

  function syncAuthHeader() {
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    const active = Boolean(user && (!currentAccountState || isAccountActiveState(currentAccountState)));
    const isAdmin = Boolean(user && currentAccountState && currentAccountState.role === "admin" && isAccountActiveState(currentAccountState));
    const displayName =
      (user && currentAccountState?.id === user.id && currentAccountState.username) ||
      (user && user.user_metadata && user.user_metadata.full_name) ||
      (user && user.email) ||
      playerProfile.playerName;

    authOpenBtns.forEach((btn) => {
      btn.hidden = Boolean(user);
    });
    authUserPills.forEach((pill) => {
      pill.hidden = !user;
    });
    authUserNames.forEach((el) => {
      el.textContent = user ? `👤 ${displayName}` : "";
    });
    document.querySelectorAll(".js-admin-open-btn").forEach((btn) => {
      btn.hidden = !isAdmin;
    });
    document.querySelectorAll(".js-notif-open-btn").forEach((btn) => {
      btn.hidden = !user || !active;
    });
    if (!user || !active) {
      document.querySelectorAll(".js-notif-badge").forEach((el) => {
        el.hidden = true;
        el.textContent = "0";
      });
    }
    document.querySelectorAll(".js-friends-open-btn").forEach((btn) => {
      const friendsEnabled = !remoteConfig.features || remoteConfig.features.friends !== false;
      btn.hidden = !user || !active || !friendsEnabled;
    });
    if (!user || !active) {
      document.querySelectorAll(".js-friends-badge").forEach((el) => {
        el.hidden = true;
        el.textContent = "0";
      });
    }
    if (playerNameWrap) {
      playerNameWrap.hidden = !user;
    }
    if (playerNameInput) {
      playerNameInput.readOnly = Boolean(user);
      playerNameInput.title = user ? "Change your username in Settings → Profile (once every 90 days)." : "";
      if (user && currentAccountState?.id === user.id && currentAccountState.username) playerNameInput.value = currentAccountState.username;
    }
    if (user && active) {
      hideGuestSavePrompts();
    }
    if (typeof window.__syncChatAuthVisibility === "function") {
      window.__syncChatAuthVisibility();
    }
  }

  function openAuthModal(mode = "login", options = {}) {
    setAuthMode(mode === "register" ? "register" : "login");
    const campaignPerk = document.getElementById("auth-campaign-perk");
    if (campaignPerk) campaignPerk.textContent = isCampaignLoginGateEnabled()
      ? `Play Worlds 1–${GUEST_WORLD_LIMIT} as a guest. Sign in free to continue through Worlds ${GUEST_WORLD_LIMIT + 1}–${WORLDS.length} as you unlock them.`
      : `Keep your campaign progress across all ${WORLDS.length} worlds.`;
    const promptText = String((options && options.promptText) || "").trim();
    if (authContextBanner) {
      if (promptText) {
        authContextBanner.textContent = promptText;
        authContextBanner.hidden = false;
      } else {
        authContextBanner.hidden = true;
        authContextBanner.textContent = "";
      }
    }
    if (authOverlay) authOverlay.hidden = false;
  }
  window.__openAuthModal = openAuthModal;

  function setAuthMode(mode) {
    authMode = mode;
    const isReg = mode === "register";
    if (authTabLogin) {
      authTabLogin.classList.toggle("btn--primary", !isReg);
      authTabLogin.classList.toggle("btn--ghost", isReg);
    }
    if (authTabRegister) {
      authTabRegister.classList.toggle("btn--primary", isReg);
      authTabRegister.classList.toggle("btn--ghost", !isReg);
    }
    if (authNameWrap) authNameWrap.hidden = !isReg;
    if (authForgotBtn) authForgotBtn.hidden = isReg;
    if (authSubmitBtn) authSubmitBtn.textContent = isReg ? "Register" : "Login";
    if (authStatus) authStatus.hidden = true;
  }

  function cleanResetPathname() {
    try {
      if (
        window.history &&
        typeof window.history.replaceState === "function" &&
        window.location &&
        /\/reset-password(?:\.html)?\/?$/.test(window.location.pathname || "")
      ) {
        const nextPath = window.location.pathname.replace(/\/reset-password(?:\.html)?\/?$/, "/") || "/";
        window.history.replaceState(null, "", nextPath);
      }
    } catch {
      // Ignore history errors
    }
  }

  function showResetModal(mode, options = {}) {
    if (!resetOverlay) return;
    if (authOverlay) authOverlay.hidden = true;
    const isUpdate = mode === "update";

    if (resetPwForm) resetPwForm.hidden = !isUpdate;
    if (resetReqForm) resetReqForm.hidden = isUpdate;

    if (resetPwSubtitle) {
      resetPwSubtitle.textContent =
        options.subtitle ||
        (isUpdate
          ? "Enter a new password for your Formula Fable account."
          : "Enter your account email and we will send you a password reset link.");
    }

    if (isUpdate) {
      if (resetPwInput) resetPwInput.value = "";
      if (resetPwConfirmInput) resetPwConfirmInput.value = "";
      if (resetPwSubmitBtn) resetPwSubmitBtn.disabled = false;
      if (resetPwStatus) {
        if (options.message) {
          resetPwStatus.textContent = options.message;
          resetPwStatus.hidden = false;
          resetPwStatus.style.color = options.isOk ? "var(--excel-green-dark)" : "var(--error-red)";
        } else {
          resetPwStatus.hidden = true;
        }
      }
    } else {
      if (resetReqEmailInput && typeof options.email === "string") {
        resetReqEmailInput.value = options.email;
      }
      if (resetReqSubmitBtn) resetReqSubmitBtn.disabled = false;
      if (resetReqStatus) {
        if (options.message) {
          resetReqStatus.textContent = options.message;
          resetReqStatus.hidden = false;
          resetReqStatus.style.color = options.isOk ? "var(--excel-green-dark)" : "var(--error-red)";
        } else {
          resetReqStatus.hidden = true;
        }
      }
    }

    resetOverlay.hidden = false;
  }

  if (authForgotBtn) {
    authForgotBtn.addEventListener("click", async () => {
      if (!CloudLB || !CloudLB.resetPassword) return;
      playSound("playClick");
      const email = authEmailInput ? authEmailInput.value.trim() : "";
      if (!email) {
        showResetModal("request", { email: "" });
        return;
      }
      authForgotBtn.disabled = true;
      const res = await CloudLB.resetPassword(email);
      authForgotBtn.disabled = false;
      if (authStatus) {
        authStatus.textContent = res.message;
        authStatus.hidden = false;
        authStatus.style.color = res.ok ? "var(--excel-green-dark)" : "var(--error-red)";
      }
    });
  }

  if (resetPwCancelBtn) {
    resetPwCancelBtn.addEventListener("click", () => {
      playSound("playClick");
      if (resetOverlay) resetOverlay.hidden = true;
      cleanResetPathname();
    });
  }

  if (resetReqBackBtn) {
    resetReqBackBtn.addEventListener("click", () => {
      playSound("playClick");
      if (resetOverlay) resetOverlay.hidden = true;
      cleanResetPathname();
      setAuthMode("login");
      if (authOverlay) authOverlay.hidden = false;
    });
  }

  if (resetReqForm) {
    resetReqForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!CloudLB || !CloudLB.resetPassword) return;
      const email = resetReqEmailInput ? resetReqEmailInput.value.trim() : "";
      if (resetReqSubmitBtn) resetReqSubmitBtn.disabled = true;
      if (resetReqStatus) resetReqStatus.hidden = true;
      const res = await CloudLB.resetPassword(email);
      if (resetReqSubmitBtn) resetReqSubmitBtn.disabled = false;
      if (resetReqStatus) {
        resetReqStatus.textContent = res.message;
        resetReqStatus.hidden = false;
        resetReqStatus.style.color = res.ok ? "var(--excel-green-dark)" : "var(--error-red)";
      }
    });
  }

  if (resetPwForm) {
    resetPwForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!CloudLB || !CloudLB.updatePassword) return;
      const newPw = resetPwInput ? resetPwInput.value : "";
      const confirmPw = resetPwConfirmInput ? resetPwConfirmInput.value : "";

      if (newPw.length < 6) {
        if (resetPwStatus) {
          resetPwStatus.textContent = "Password must be at least 6 characters long.";
          resetPwStatus.hidden = false;
          resetPwStatus.style.color = "var(--error-red)";
        }
        return;
      }

      if (newPw !== confirmPw) {
        if (resetPwStatus) {
          resetPwStatus.textContent = "Passwords do not match. Please re-enter them.";
          resetPwStatus.hidden = false;
          resetPwStatus.style.color = "var(--error-red)";
        }
        return;
      }

      if (resetPwSubmitBtn) resetPwSubmitBtn.disabled = true;
      if (resetPwStatus) resetPwStatus.hidden = true;

      const res = await CloudLB.updatePassword(newPw, recoveryAccessToken, recoveryRefreshToken);
      if (resetPwSubmitBtn) resetPwSubmitBtn.disabled = false;

      if (!res.ok) {
        if (res.needsNewLink) {
          recoveryAccessToken = null;
          recoveryRefreshToken = null;
          showResetModal("request", {
            message: res.message || "Reset link expired. Please request a new reset email.",
            isOk: false,
          });
          return;
        }
        if (resetPwStatus) {
          resetPwStatus.textContent = res.message || "Could not update password.";
          resetPwStatus.hidden = false;
          resetPwStatus.style.color = "var(--error-red)";
        }
        return;
      }

      recoveryAccessToken = null;
      recoveryRefreshToken = null;
      if (resetPwStatus) {
        resetPwStatus.textContent = res.message || "Password updated! Signing you in...";
        resetPwStatus.hidden = false;
        resetPwStatus.style.color = "var(--excel-green-dark)";
      }
      await applyCloudProgress();
      cleanResetPathname();
      window.setTimeout(() => {
        if (resetOverlay) resetOverlay.hidden = true;
      }, 1200);
    });
  }

  let activeCloudSyncPromise = null;
  let lastCloudSyncAtMs = 0;
  let lastSyncedCampaignLeaderboardScore = -1;

  function applyCloudRowPayload(row, opts = {}) {
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    if (!user) return { changedFromCloud: false, localHasMore: false };

    const metaName = user && user.user_metadata && user.user_metadata.full_name;
    const canonicalName = currentAccountState?.id === user.id && currentAccountState.username;
    let changedFromCloud = false;
    let localHasMore = false;

    // Account profile is authoritative; old progress snapshots and Auth
    // metadata must not revert a confirmed username.
    if (canonicalName && canonicalName !== playerProfile.playerName) {
      playerProfile.playerName = canonicalName;
      changedFromCloud = true;
    } else if (!canonicalName && row && row.player_name && row.player_name !== playerProfile.playerName) {
      playerProfile.playerName = row.player_name;
      changedFromCloud = true;
    } else if (!canonicalName && !row && metaName && metaName !== playerProfile.playerName) {
      playerProfile.playerName = metaName;
    }
    if (Extras) Extras.saveProfile(playerProfile);

    const cloud = row && row.progress;
    if (cloud && typeof cloud === "object") {
      if (cloud.levelScores && typeof cloud.levelScores === "object") {
        const cloudScoreMap = new Map();
        for (const [k, v] of Object.entries(cloud.levelScores)) {
          const normKey = normalizeScoreKey(k);
          if (typeof v === "number") {
            const prevCloud = cloudScoreMap.get(normKey);
            if (prevCloud === undefined || v > prevCloud) cloudScoreMap.set(normKey, v);
            const prevLocal = gameState.levelScores.get(normKey);
            if (prevLocal === undefined || v > prevLocal) {
              gameState.levelScores.set(normKey, v);
              changedFromCloud = true;
            }
          }
        }
        gameState.levelScores.forEach((v, k) => {
          const cv = cloudScoreMap.get(k);
          if (cv === undefined || v > cv) localHasMore = true;
        });
      } else if (gameState.levelScores.size > 0) {
        localHasMore = true;
      }

      if (Array.isArray(cloud.noAssistLevels)) {
        const cloudNoAssist = new Set(cloud.noAssistLevels.map((k) => normalizeScoreKey(String(k))));
        cloudNoAssist.forEach((k) => {
          if (!gameState.noAssistLevels.has(k)) {
            gameState.noAssistLevels.add(k);
            changedFromCloud = true;
          }
        });
        gameState.noAssistLevels.forEach((k) => {
          if (!cloudNoAssist.has(k)) localHasMore = true;
        });
      }

      if (Array.isArray(cloud.unlockedBadges)) {
        const cloudBadges = new Set(cloud.unlockedBadges);
        cloudBadges.forEach((b) => {
          if (!gameState.unlockedBadges.has(b)) {
            gameState.unlockedBadges.add(b);
            changedFromCloud = true;
          }
        });
        gameState.unlockedBadges.forEach((b) => {
          if (!cloudBadges.has(b)) localHasMore = true;
        });
      }

      if (typeof cloud.bestStreak === "number" && cloud.bestStreak > gameState.bestStreak) {
        gameState.bestStreak = cloud.bestStreak;
        changedFromCloud = true;
      } else if (typeof cloud.bestStreak !== "number" || gameState.bestStreak > cloud.bestStreak) {
        if (gameState.bestStreak > 0) localHasMore = true;
      }

      if (typeof cloud.highestUnlockedWorldIndex === "number" && cloud.highestUnlockedWorldIndex > gameState.highestUnlockedWorldIndex) {
        gameState.highestUnlockedWorldIndex = cloud.highestUnlockedWorldIndex;
        changedFromCloud = true;
      } else if (gameState.highestUnlockedWorldIndex > (Number(cloud.highestUnlockedWorldIndex) || 0)) {
        localHasMore = true;
      }

      if (typeof cloud.weekendBonusPoints === "number" && cloud.weekendBonusPoints > (gameState.weekendBonusPoints || 0)) {
        gameState.weekendBonusPoints = cloud.weekendBonusPoints;
        changedFromCloud = true;
      } else if ((Number(gameState.weekendBonusPoints) || 0) > (Number(cloud.weekendBonusPoints) || 0)) {
        localHasMore = true;
      }

      if (Array.isArray(cloud.weekendCreditedKeys)) {
        const cloudKeys = new Set(cloud.weekendCreditedKeys.map(String));
        const localKeys = new Set(Array.isArray(gameState.weekendCreditedKeys) ? gameState.weekendCreditedKeys.map(String) : []);
        cloudKeys.forEach((k) => {
          if (!localKeys.has(k)) {
            localKeys.add(k);
            changedFromCloud = true;
          }
        });
        gameState.weekendCreditedKeys = Array.from(localKeys);
      }

      if (cloud.lastPlayed && typeof cloud.lastPlayed.worldIndex === "number" && typeof cloud.lastPlayed.levelIndex === "number") {
        if (
          !gameState.lastPlayed ||
          cloud.lastPlayed.worldIndex > gameState.lastPlayed.worldIndex ||
          (cloud.lastPlayed.worldIndex === gameState.lastPlayed.worldIndex &&
            cloud.lastPlayed.levelIndex > gameState.lastPlayed.levelIndex)
        ) {
          gameState.lastPlayed = cloud.lastPlayed;
          changedFromCloud = true;
        }
      }

      if (cloud.dailyState && typeof cloud.dailyState === "object") {
        const mergedDates = new Set([
          ...(dailyState.completedDates || []),
          ...(Array.isArray(cloud.dailyState.completedDates) ? cloud.dailyState.completedDates : []),
        ]);
        if (mergedDates.size > (dailyState.completedDates || []).length) changedFromCloud = true;
        dailyState.completedDates = Array.from(mergedDates).sort();
        if (typeof cloud.dailyState.dailyStreak === "number" && cloud.dailyState.dailyStreak > (dailyState.dailyStreak || 0)) {
          dailyState.dailyStreak = cloud.dailyState.dailyStreak;
          changedFromCloud = true;
        }
        if (typeof cloud.dailyState.bestDailyStreak === "number" && cloud.dailyState.bestDailyStreak > (dailyState.bestDailyStreak || 0)) {
          dailyState.bestDailyStreak = cloud.dailyState.bestDailyStreak;
          changedFromCloud = true;
        }
        if (
          typeof cloud.dailyState.lastCompletedDate === "string" &&
          (!dailyState.lastCompletedDate || cloud.dailyState.lastCompletedDate > dailyState.lastCompletedDate)
        ) {
          dailyState.lastCompletedDate = cloud.dailyState.lastCompletedDate;
          changedFromCloud = true;
        }
        if (typeof cloud.dailyState.dailyTotalPoints === "number" && cloud.dailyState.dailyTotalPoints > (dailyState.dailyTotalPoints || 0)) {
          dailyState.dailyTotalPoints = cloud.dailyState.dailyTotalPoints;
          changedFromCloud = true;
        }
        if (Extras) Extras.saveDailyState(dailyState);
      }

      if (evaluateBadges().length) localHasMore = true;
      if (changedFromCloud || localHasMore || pendingCloudSave) {
        saveState({ syncCloud: Boolean(localHasMore || pendingCloudSave) });
      }
      if (changedFromCloud) {
        updateStartResumeButton();
        updateStartExtrasUI();
        renderWorldMap();
        renderLevelDots();
        updateAssistControls();
        const profOverlay = document.getElementById("profile-overlay");
        if (profOverlay && !profOverlay.hidden) {
          const pScore = document.getElementById("profile-stat-score");
          const pLevels = document.getElementById("profile-stat-levels");
          const pDaily = document.getElementById("profile-stat-daily");
          const pBadges = document.getElementById("profile-stat-badges");
          if (pScore) pScore.textContent = String(getTotalScore());
          if (pLevels) pLevels.textContent = `${getTotalCompletedCount()} / ${getTotalLevelCount()}`;
          if (pDaily && Extras) pDaily.textContent = `🔥 ${Extras.getEffectiveDailyStreak(dailyState)}d`;
          if (pBadges) pBadges.textContent = `${gameState.unlockedBadges.size} / ${BADGES.length}`;
        }
      }
    } else if (gameState.levelScores.size > 0 || getTotalScore() > 0 || pendingCloudSave) {
      saveState({ syncCloud: true });
    }

    const totalNow = getTotalScore();
    if (totalNow > 0 && CloudLB.submitScore && (totalNow !== lastSyncedCampaignLeaderboardScore || opts.isBoot)) {
      lastSyncedCampaignLeaderboardScore = totalNow;
      CloudLB.submitScore({
        name: playerProfile.playerName,
        mode: "Campaign",
        score: totalNow,
        timeSec: null,
        streak: gameState.bestStreak,
      });
    }
    if (opts.isBoot) {
      if (CloudLB.ensureOwnProfile) {
        CloudLB.ensureOwnProfile(playerProfile.playerName).catch(() => {});
      }
      syncAuthHeader();
      syncRealtimePresence();
    }
    if (typeof window.__refreshFriendsAndInvites === "function") {
      window.__refreshFriendsAndInvites();
    }
    if (changedFromCloud && currentScreenEl === leaderboardScreen) {
      renderLeaderboardTable();
    }
    return { changedFromCloud, localHasMore };
  }

  async function applyCloudProgress(forceOrOpts = false) {
    if (!CloudLB || !CloudLB.loadCloudProgress) return;
    const opts = typeof forceOrOpts === "object" && forceOrOpts ? forceOrOpts : { force: Boolean(forceOrOpts), isBoot: true };
    const row = await CloudLB.loadCloudProgress();
    lastCloudSyncAtMs = Date.now();
    return applyCloudRowPayload(row, opts);
  }

  window.__syncCloudProgress = function (force = false, directRow = null) {
    if (directRow && directRow.progress) {
      lastCloudSyncAtMs = Date.now();
      return Promise.resolve(applyCloudRowPayload(directRow, { isBoot: false }));
    }
    if (!isPlayerLoggedIn() || !CloudLB || !CloudLB.loadCloudProgress) {
      return Promise.resolve(null);
    }
    if (activeCloudSyncPromise) return activeCloudSyncPromise;
    if (!force && Date.now() - lastCloudSyncAtMs < 2500) {
      return Promise.resolve(null);
    }
    activeCloudSyncPromise = applyCloudProgress({ isBoot: false, force })
      .catch(() => null)
      .finally(() => {
        activeCloudSyncPromise = null;
      });
    return activeCloudSyncPromise;
  };

  if (typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && isPlayerLoggedIn()) {
        window.__syncCloudProgress();
      }
    });
  }
  if (typeof window.addEventListener === "function") {
    window.addEventListener("focus", () => {
      if (isPlayerLoggedIn()) window.__syncCloudProgress();
    });
    window.addEventListener("pageshow", () => {
      if (isPlayerLoggedIn()) window.__syncCloudProgress(true);
    });
    window.addEventListener("online", () => {
      if (isPlayerLoggedIn()) window.__syncCloudProgress(true);
    });
  }
  window.setInterval(() => {
    if (isPlayerLoggedIn() && (!document || document.visibilityState !== "hidden")) {
      window.__syncCloudProgress();
    }
  }, 15000);

  authOpenBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      playSound("playClick");
      openAuthModal("login");
    });
  });

  function resetToGuestState() {
    currentAccountState = null;
    const fresh = createEmptyState();
    gameState.levelScores = fresh.levelScores;
    gameState.noAssistLevels = fresh.noAssistLevels;
    gameState.unlockedBadges = fresh.unlockedBadges;
    gameState.currentStreak = 0;
    gameState.bestStreak = 0;
    gameState.highestUnlockedWorldIndex = 0;
    gameState.lastPlayed = null;
    gameState.weekendBonusPoints = 0;
    gameState.weekendCreditedKeys = [];
    dailyState = {
      dailyStreak: 0,
      bestDailyStreak: 0,
      lastCompletedDate: null,
      completedDates: [],
      dailyTotalPoints: 0,
      cachedPuzzles: {},
    };
    playerProfile = { playerName: "Excel Explorer", completionDate: null };
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      window.localStorage.removeItem("formula_quest_daily_v1");
      window.localStorage.removeItem("formula_quest_profile_v1");
      window.localStorage.removeItem("formula_quest_leaderboard_v1");
      window.localStorage.removeItem("formula_quest_weekend_v1");
      window.localStorage.removeItem("formula_fable_chat_today_v1");
    } catch {
      // Ignore storage errors
    }
    if (warningOverlay) warningOverlay.hidden = true;
    if (reactivateOverlay) reactivateOverlay.hidden = true;
    const profEl = document.getElementById("profile-overlay");
    if (profEl) profEl.hidden = true;
    const accEl = document.getElementById("account-overlay");
    if (accEl) accEl.hidden = true;
    const adminEl = document.getElementById("admin-panel-overlay");
    if (adminEl) adminEl.hidden = true;
    if (typeof window.__clearChatLogs === "function") {
      window.__clearChatLogs();
    }
    syncAuthHeader();
    syncRealtimePresence();
    if (typeof window.__resetNotificationsState === "function") {
      window.__resetNotificationsState();
    }
    if (typeof window.__onUserSignedOut === "function") {
      window.__onUserSignedOut();
    }
    updateStartResumeButton();
    renderWorldMap();
    loadLevel(0, 0, false, false);
    if (currentScreenEl === leaderboardScreen) renderLeaderboardTable();
  }
  window.__resetToGuestState = resetToGuestState;

  async function syncAccountStatusGate() {
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    if (!user || !CloudLB || !CloudLB.fetchMyAccountState) {
      currentAccountState = null;
      syncAuthHeader();
      return { allowed: false, status: "guest" };
    }
    const st = await CloudLB.fetchMyAccountState();
    if (!st || !st.ok) {
      syncAuthHeader();
      return { allowed: true, status: "active" };
    }
    currentAccountState = st;
    if (st.id === user.id && st.username) {
      playerProfile.playerName = st.username;
      if (Extras) Extras.saveProfile(playerProfile);
      if (playerNameInput) playerNameInput.value = st.username;
    }

    if (st.account_status === "banned") {
      if (CloudLB.signOut) await CloudLB.signOut();
      resetToGuestState();
      showRestrictionPopup("banned", st.status_reason, null);
      return { allowed: false, status: "banned" };
    }

    if (st.account_status === "suspended") {
      const untilMs = st.status_until ? Date.parse(st.status_until) : NaN;
      if (!st.status_until || (Number.isFinite(untilMs) && untilMs > Date.now())) {
        if (CloudLB.signOut) await CloudLB.signOut();
        resetToGuestState();
        showRestrictionPopup("suspended", st.status_reason, st.status_until);
        return { allowed: false, status: "suspended" };
      }
    }

    if (st.account_status === "deactivated") {
      syncAuthHeader();
      if (reactivateStatusEl) reactivateStatusEl.hidden = true;
      if (reactivateOverlay) reactivateOverlay.hidden = false;
      return { allowed: false, status: "deactivated" };
    }

    if (reactivateOverlay) reactivateOverlay.hidden = true;
    syncAuthHeader();
    if (typeof window.__loadAuthedChatOnStateReady === "function") {
      window.__loadAuthedChatOnStateReady();
    }
    if (st.pending_warning_reason) {
      showWarningPopup(st.pending_warning_reason);
    }
    if (typeof window.__syncNotificationsOnActiveUser === "function") {
      window.__syncNotificationsOnActiveUser(user.id);
    }
    return { allowed: true, status: "active", state: st };
  }
  window.__syncAccountStatusGate = syncAccountStatusGate;

  if (reactivateConfirmBtn) {
    reactivateConfirmBtn.addEventListener("click", async () => {
      if (!CloudLB || !CloudLB.reactivateOwnAccount) return;
      playSound("playClick");
      reactivateConfirmBtn.disabled = true;
      const res = await CloudLB.reactivateOwnAccount();
      reactivateConfirmBtn.disabled = false;
      if (!res || !res.ok) {
        if (reactivateStatusEl) {
          reactivateStatusEl.textContent = (res && res.message) || "Could not reactivate account.";
          reactivateStatusEl.classList.add("friends-status--error");
          reactivateStatusEl.hidden = false;
        }
        return;
      }
      if (reactivateOverlay) reactivateOverlay.hidden = true;
      const gate = await syncAccountStatusGate();
      if (gate.allowed) {
        await applyCloudProgress();
      }
    });
  }

  if (reactivateLogoutBtn) {
    reactivateLogoutBtn.addEventListener("click", async () => {
      playSound("playClick");
      if (CloudLB && CloudLB.signOut) await CloudLB.signOut();
      resetToGuestState();
    });
  }

  authLogoutBtns.forEach((btn) => {
    btn.addEventListener("click", async () => {
      playSound("playClick");
      if (CloudLB && CloudLB.signOut) await CloudLB.signOut();
      resetToGuestState();
    });
  });

  syncAuthHeader();

  if (authTabLogin) authTabLogin.addEventListener("click", () => setAuthMode("login"));
  if (authTabRegister) authTabRegister.addEventListener("click", () => setAuthMode("register"));
  if (authCloseBtn) {
    authCloseBtn.addEventListener("click", () => {
      if (authOverlay) authOverlay.hidden = true;
    });
  }

  if (authForm) {
    authForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!CloudLB) return;
      const email = authEmailInput ? authEmailInput.value.trim() : "";
      const password = authPasswordInput ? authPasswordInput.value : "";
      const name = authNameInput ? authNameInput.value.trim() : "";

      if (authSubmitBtn) authSubmitBtn.disabled = true;
      if (authStatus) authStatus.hidden = true;

      const res =
        authMode === "register"
          ? await CloudLB.signUp(email, password, name)
          : await CloudLB.signIn(email, password);

      if (authSubmitBtn) authSubmitBtn.disabled = false;

      if (!res.ok) {
        if(authMode!=='register')window.FFAnalytics?.feature('android_login_failed');
        if (authStatus) {
          authStatus.textContent = res.message || "Authentication failed.";
          authStatus.hidden = false;
        }
        return;
      }

      if(authMode==='register') window.FFAnalytics?.feature('signup_requested');
      if (res.needsEmailConfirm) {
        if (authStatus) {
          authStatus.textContent = res.message;
          authStatus.hidden = false;
        }
        return;
      }

      if (authOverlay) authOverlay.hidden = true;
      const gate = await syncAccountStatusGate();
      if (gate.allowed) {
        await applyCloudProgress();
        // Signing in itself changes access, even if no cloud data differed.
        updateStartResumeButton();
        if (currentScreenEl === worldMapScreen) renderWorldMap();
        if (currentMode === "campaign" && currentScreenEl === gameScreen) {
          syncWorldSelect();
          if (levelFinished) showAdvanceButtons();
        }
      }
    });
  }

  syncAuthHeader();

  async function handleAuthRedirect() {
    const isResetRoute =
      window.location &&
      /\/reset-password(?:\.html)?\/?$/.test(window.location.pathname || "");

    let callbackRes = null;
    if (CloudLB && CloudLB.consumeAuthCallbackFromUrl) {
      callbackRes = await CloudLB.consumeAuthCallbackFromUrl();
    }

    if (callbackRes && callbackRes.kind === "recovery") {
      recoveryAccessToken = callbackRes.accessToken || null;
      recoveryRefreshToken = callbackRes.refreshToken || null;
      const email = callbackRes.user && callbackRes.user.email ? callbackRes.user.email : "your account";
      showResetModal("update", {
        subtitle: `Set a new password for ${email}.`,
      });
      return;
    }

    if (callbackRes && (callbackRes.kind === "recovery_error" || (callbackRes.kind === "auth_error" && isResetRoute))) {
      showResetModal("request", {
        message: callbackRes.message || "Reset link invalid or expired. Enter your email to send a new one.",
        isOk: false,
      });
      return;
    }

    if (callbackRes?.kind === "email_change_pending") {
      const region=document.getElementById("ff-toast-region");
      if(region){const toast=document.createElement("div");toast.className="ff-toast";toast.setAttribute("role","status");toast.textContent=callbackRes.message;region.append(toast);setTimeout(()=>toast.remove(),12000);}
      return;
    }

    if (callbackRes && callbackRes.kind === "auth_error") {
      setAuthMode("login");
      if (authStatus) {
        authStatus.textContent = callbackRes.message || "Email verification link invalid or expired.";
        authStatus.hidden = false;
        authStatus.style.color = "var(--error-red)";
      }
      if (authOverlay) authOverlay.hidden = false;
      return;
    }

    if (isResetRoute) {
      showResetModal("request");
      return;
    }

    if (callbackRes && callbackRes.user) {
      const gate = await syncAccountStatusGate();
      if (gate.allowed) {
        await applyCloudProgress();
        if (callbackRes.kind === "signup" || callbackRes.kind === "email_change") {
          const toastRegion = document.getElementById("ff-toast-region");
          if (toastRegion) {
            const toast = document.createElement("div");
            toast.className = "ff-toast";
            toast.setAttribute("role", "status");
            const icon = document.createElement("span");
            icon.textContent = "✅";
            icon.style.fontSize = "1.15rem";
            const body = document.createElement("div");
            body.style.flex = "1";
            const title = document.createElement("div");
            title.style.fontWeight = "800";
            title.style.fontSize = "0.9rem";
            title.style.color = "var(--excel-green-dark)";
            title.textContent = callbackRes.kind === "email_change" ? "Email confirmation processed" : "Email Confirmed!";
            const msg = document.createElement("div");
            msg.style.fontSize = "0.82rem";
            msg.style.color = "#334155";
            msg.style.marginTop = "2px";
            msg.textContent = callbackRes.kind === "email_change" ? "If both inbox confirmations are complete, sign in with your updated email." : "Your Formula Fable account is verified and signed in.";
            const closeBtn = document.createElement("button");
            closeBtn.type = "button";
            closeBtn.className = "btn btn--ghost btn--xs";
            closeBtn.textContent = "✕";
            closeBtn.setAttribute("aria-label", "Dismiss");
            closeBtn.addEventListener("click", (ev) => {
              ev.stopPropagation();
              toast.remove();
            });
            body.appendChild(title);
            body.appendChild(msg);
            toast.appendChild(icon);
            toast.appendChild(body);
            toast.appendChild(closeBtn);
            toastRegion.appendChild(toast);
            window.setTimeout(() => { if (toast.parentNode) toast.remove(); }, 9000);
          }
        }
      }
      return;
    }

    if (CloudLB && CloudLB.getCurrentUser && CloudLB.getCurrentUser()) {
      const gate = await syncAccountStatusGate();
      if (gate.allowed) {
        await applyCloudProgress();
      }
    }
  }

  handleAuthRedirect();
}

function initFormulaAutocomplete() {
  const acBox = document.getElementById("formula-autocomplete");
  if (!acBox || !formulaInput) return;

  const CATALOG = [
    ["SUM", "SUM(number1, [number2], ...)"],
    ["AVERAGE", "AVERAGE(number1, [number2], ...)"],
    ["MIN", "MIN(number1, [number2], ...)"],
    ["MAX", "MAX(number1, [number2], ...)"],
    ["COUNT", "COUNT(value1, [value2], ...)"],
    ["COUNTA", "COUNTA(value1, [value2], ...)"],
    ["IF", "IF(logical_test, value_if_true, [value_if_false])"],
    ["COUNTIF", "COUNTIF(range, criteria)"],
    ["SUMIF", "SUMIF(range, criteria, [sum_range])"],
    ["AVERAGEIF", "AVERAGEIF(range, criteria, [average_range])"],
    ["SUMIFS", "SUMIFS(sum_range, criteria_range1, criteria1, ...)"],
    ["COUNTIFS", "COUNTIFS(criteria_range1, criteria1, ...)"],
    ["VLOOKUP", "VLOOKUP(lookup_value, table_array, col_index, [range_lookup])"],
    ["INDEX", "INDEX(array, row_num, [col_num])"],
    ["MATCH", "MATCH(lookup_value, lookup_array, [match_type])"],
    ["CONCATENATE", "CONCATENATE(text1, [text2], ...)"],
    ["LEFT", "LEFT(text, [num_chars])"],
    ["RIGHT", "RIGHT(text, [num_chars])"],
    ["UPPER", "UPPER(text)"],
    ["ROUND", "ROUND(number, num_digits)"],
    ["SUMPRODUCT", "SUMPRODUCT(array1, [array2], ...)"],
    ["IFERROR", "IFERROR(value, value_if_error)"],
    ["FIND", "FIND(find_text, within_text, [start_num])"],
    ["SEARCH", "SEARCH(find_text, within_text, [start_num])"],
    ["SUBSTITUTE", "SUBSTITUTE(text, old_text, new_text, [instance])"],
    ["REPLACE", "REPLACE(old_text, start_num, num_chars, new_text)"],
    ["VALUE", "VALUE(text)"],
    ["TEXT", "TEXT(value, format_text)"],
    ["YEAR", "YEAR(serial_number)"],
    ["MONTH", "MONTH(serial_number)"],
    ["DAY", "DAY(serial_number)"],
    ["NETWORKDAYS", "NETWORKDAYS(start_date, end_date, [holidays])"],
    ["EDATE", "EDATE(start_date, months)"],
    ["EOMONTH", "EOMONTH(start_date, months)"],
    ["WEEKDAY", "WEEKDAY(serial_number, [return_type])"],
    ["LARGE", "LARGE(array, k)"],
    ["SMALL", "SMALL(array, k)"],
    ["CHOOSE", "CHOOSE(index_num, value1, [value2], ...)"],
    ["SWITCH", "SWITCH(expression, val1, result1, ..., [default])"],
    ["FILTER", "FILTER(array, include, [if_empty])"],
    ["UNIQUE", "UNIQUE(array)"],
  ];

  let acMatches = [];
  window.ffSyntax = new Map(CATALOG);
  let acIndex = 0;

  function hideAc() {
    acBox.hidden = true;
    acBox.innerHTML = "";
    acMatches = [];
  }

  function getPrefixToken() {
    const val = formulaInput.value || "";
    if (!val.startsWith("=") || formulaInput.readOnly) return null;
    const caret = typeof formulaInput.selectionStart === "number" ? formulaInput.selectionStart : val.length;
    const before = val.slice(0, caret);
    const m = before.match(/(?:^|[=(,;+\-*/&<>])([A-Za-z]+)$/);
    if (!m) return null;
    return {
      prefix: m[1].toUpperCase(),
      start: caret - m[1].length,
      end: caret,
    };
  }

  function applyAcItem(fnName, token) {
    const val = formulaInput.value || "";
    const insert = `${fnName}(`;
    const nextVal = val.slice(0, token.start) + insert + val.slice(token.end);
    const nextPos = token.start + insert.length;
    formulaInput.value = nextVal;
    formulaInput.focus();
    if (typeof formulaInput.setSelectionRange === "function") {
      try {
        formulaInput.setSelectionRange(nextPos, nextPos);
      } catch {
        // Ignore
      }
    }
    hideAc();
    highlightReferencedCellsInFormula(nextVal);
  }

  function renderAc() {
    if (remoteConfig.features && remoteConfig.features.autocomplete === false) {
      hideAc();
      return;
    }
    const token = getPrefixToken();
    if (!token || token.prefix.length < 1) {
      hideAc();
      return;
    }
    acMatches = CATALOG.filter(([name]) => name.startsWith(token.prefix)).slice(0, 6);
    if (!acMatches.length) {
      hideAc();
      return;
    }
    acIndex = Math.min(acIndex, acMatches.length - 1);
    acBox.innerHTML = "";
    acMatches.forEach(([name, syntax], idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `formula-ac-item${idx === acIndex ? " formula-ac-item--active" : ""}`;
      btn.setAttribute("role", "option");

      const nSpan = document.createElement("span");
      nSpan.className = "formula-ac-name";
      nSpan.textContent = name;

      const sSpan = document.createElement("span");
      sSpan.className = "formula-ac-syntax";
      sSpan.textContent = syntax;

      btn.append(nSpan, sSpan);
      const pickEvent = typeof window.PointerEvent === "function" ? "pointerdown" : "mousedown";
      btn.addEventListener(pickEvent, (e) => {
        e.preventDefault();
        applyAcItem(name, token);
      });
      acBox.appendChild(btn);
    });
    acBox.hidden = false;
  }

  formulaInput.addEventListener("input", renderAc);
  formulaInput.addEventListener("blur", () => {
    window.setTimeout(hideAc, 120);
  });
  formulaInput.addEventListener("keydown", (e) => {
    if (acBox.hidden || !acMatches.length) return;
    const token = getPrefixToken();
    if (!token) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      acIndex = (acIndex + 1) % acMatches.length;
      renderAc();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      acIndex = (acIndex - 1 + acMatches.length) % acMatches.length;
      renderAc();
    } else if (e.key === "Tab") {
      e.preventDefault();
      applyAcItem(acMatches[acIndex][0], token);
    } else if (e.key === "Escape") {
      hideAc();
    }
  });
}

function finishMultiplayerQuestion(isSolution, displayResult) {
  if (typeof window.__finishMultiplayerRound === "function") {
    window.__finishMultiplayerRound(isSolution, displayResult);
  }
}

function syncRealtimePresence() {
  if (typeof window.__syncRealtimeUser === "function") {
    window.__syncRealtimeUser();
  }
}

function initSocialAndMultiplayerUI() {
  const profileOverlay = document.getElementById("profile-overlay");
  const profileEmailLabel = document.getElementById("profile-email-label");
  const profileStatScore = document.getElementById("profile-stat-score");
  const profileStatLevels = document.getElementById("profile-stat-levels");
  const profileStatDaily = document.getElementById("profile-stat-daily");
  const profileStatBadges = document.getElementById("profile-stat-badges");
  const profileNameInput = document.getElementById("profile-name-input");
  const profileFormulaInput = document.getElementById("profile-formula-input");
  const profileVisibilitySelect = document.getElementById("profile-visibility-select");
  const profileBioInput = document.getElementById("profile-bio-input");
  const profileEmailNotify = document.getElementById("profile-email-notify");
  const profileStatus = document.getElementById("profile-status");
  const profileSaveNameBtn = document.getElementById("profile-save-name-btn");
  const profilePreviewPublicBtn = document.getElementById("profile-preview-public-btn");
  const profileChangePwBtn = document.getElementById("profile-change-pw-btn");
  const profileAccountBtn = document.getElementById("profile-account-btn");
  const profileCertificateBtn = document.getElementById("profile-certificate-btn");
  const profileCloseBtn = document.getElementById("profile-close-btn");
  const profileOpenBtns = document.querySelectorAll(".js-profile-open-btn");

  const onlineCountEls = document.querySelectorAll(".js-online-count");
  const onlineOpenBtns = document.querySelectorAll(".js-online-btn");
  const startMpBtn = document.getElementById("start-multiplayer-btn");
  const mapMpBtn = document.getElementById("map-multiplayer-btn");
  const nextMpBtn = document.getElementById("next-mp-btn");

  const mpOverlay = document.getElementById("mp-overlay");
  const mpModalTitle = document.getElementById("mp-modal-title");
  const mpModalSubtitle = document.getElementById("mp-modal-subtitle");
  const mpSetupView = document.getElementById("mp-setup-view");
  const mpQuickMatchView = document.getElementById("mp-quickmatch-view");
  const mpIntroView = document.getElementById("mp-intro-view");
  const mpIntroCountdown = document.getElementById("mp-intro-countdown");
  const mpIntroCancelBtn = document.getElementById("mp-intro-cancel-btn");
  const mpQmTitle = document.getElementById("mp-qm-title");
  const mpQmSubtitle = document.getElementById("mp-qm-subtitle");
  const mpQmStatus = document.getElementById("mp-qm-status");
  const mpQmTimer = document.getElementById("mp-qm-timer");
  const mpQmCancelBtn = document.getElementById("mp-qm-cancel-btn");
  const mpOnlineList = document.getElementById("mp-online-list");
  const mpQuickBtn = document.getElementById("mp-quick-btn");
  const mpCreateBtn = document.getElementById("mp-create-btn");
  const mpJoinForm = document.getElementById("mp-join-form");
  const mpJoinCodeInput = document.getElementById("mp-join-code-input");
  const mpRoomView = document.getElementById("mp-room-view");
  const mpRoomCodeDisplay = document.getElementById("mp-room-code-display");
  const mpCopyCodeBtn = document.getElementById("mp-copy-code-btn");
  const mpQuickModeSelect = document.getElementById("mp-quick-mode-select");
  const mpModeSelect = document.getElementById("mp-mode-select");
  const mpFnSelect = document.getElementById("mp-fn-select");
  const mpRoundsSelect = document.getElementById("mp-rounds-select");
  const mpRoomPlayersEl = document.getElementById("mp-room-players");
  const mpRoomStatusEl = document.getElementById("mp-room-status");
  const mpStartMatchBtn = document.getElementById("mp-start-match-btn");
  const mpLeaveRoomBtn = document.getElementById("mp-leave-room-btn");
  const mpResultsView = document.getElementById("mp-results-view");
  const mpWinnerBanner = document.getElementById("mp-winner-banner");
  const mpWinnerEmoji = document.getElementById("mp-winner-emoji");
  const mpWinnerTitle = document.getElementById("mp-winner-title");
  const mpWinnerDetail = document.getElementById("mp-winner-detail");
  const mpPodiumList = document.getElementById("mp-podium-list");
  const mpPlayAgainBtn = document.getElementById("mp-play-again-btn");
  const mpBackLobbyBtn = document.getElementById("mp-back-lobby-btn");
  const mpResultsCloseBtn = document.getElementById("mp-results-close-btn");
  const mpFooterCloseWrap = document.getElementById("mp-footer-close-wrap");
  const mpCloseBtn = document.getElementById("mp-close-btn");

  const mpLiveRoomPill = document.getElementById("mp-live-room-pill");
  const mpLiveRoundPill = document.getElementById("mp-live-round-pill");
  const mpQuitDuelBtn = document.getElementById("mp-quit-duel-btn");
  const mpQuitConfirmOverlay = document.getElementById("mp-quit-confirm-overlay");
  const mpQuitCancelBtn = document.getElementById("mp-quit-cancel-btn");
  const mpQuitConfirmBtn = document.getElementById("mp-quit-confirm-btn");
  const mpLiveStandings = document.getElementById("mp-live-standings");

  const chatSigninFab = document.getElementById("chat-signin-fab");
  const chatFab = document.getElementById("chat-fab");
  const chatUnreadBadge = document.getElementById("chat-unread-badge");
  const chatDrawer = document.getElementById("chat-drawer");
  const chatCloseBtn = document.getElementById("chat-close-btn");
  const chatTabGlobal = document.getElementById("chat-tab-global");
  const chatTabRoom = document.getElementById("chat-tab-room");
  const chatMessagesEl = document.getElementById("chat-messages");
  const chatSendErrorEl = document.getElementById("chat-send-error");
  const chatRestrictedBanner = document.getElementById("chat-restricted-banner");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const chatSendBtn = document.getElementById("chat-send-btn");

  const guestTag = `Guest-${Math.floor(1000 + Math.random() * 9000)}`;
  const globalChatLog = [];
  const roomChatLog = [];
  let chatScope = "global";
  let unreadChatCount = 0;
  let lastChatSendAtMs = 0;
  let globalChatLoadedForUserId = null;
  let latestRoomPlayers = [];
  const duelStateSnapshots = new Map();
  let roomSocketJoined = false;

  // Keep the fast broadcast snapshot of each player's current match state.
  // Actual presence still determines which players are in the room; a delayed
  // presence refresh must never roll back a newer score or round.
  function mergeDuelSnapshots(players) {
    if (!mpRun) return players;
    return players.map(player => {
      const state = duelStateSnapshots.get(player.tabId);
      if (!state || state.duelMatchId !== mpRun.matchId) return player;
      if (player.duelMatchId === mpRun.matchId && Number(player.duelSeq) > state.duelSeq) return player;
      return { ...player, ...state };
    });
  }

  function receiveDuelState(state) {
    if (!mpRun || !state || state.duelMatchId !== mpRun.matchId || !state.tabId ||
        !Number.isInteger(state.duelSeq) || !Number.isInteger(state.duelRound) ||
        state.duelRound < 0 || state.duelRound >= mpRun.totalRounds) return;
    const old = duelStateSnapshots.get(state.tabId);
    if (old && old.duelSeq >= state.duelSeq) return;
    duelStateSnapshots.set(state.tabId, state);
    // Receipt of a match-scoped room broadcast is evidence that the peer is
    // still connected, even before their throttled presence track catches up.
    if (!latestRoomPlayers.some(player => player.tabId === state.tabId)) {
      latestRoomPlayers.push(state);
    }
    latestRoomPlayers = mergeDuelSnapshots(latestRoomPlayers);
  }
  let latestLobbyPlayers = [];
  let latestLobbySnapshot = null;

  function escapeChatHtml(raw) {
    return String(raw || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isAccountActiveForSocial() {
    if (!isPlayerLoggedIn()) return false;
    const st = typeof window.__getAccountState === "function" ? window.__getAccountState() : null;
    if (!st) return true;
    if (st.account_status === "active") return true;
    if (st.account_status === "suspended" && st.status_until) {
      const untilMs = Date.parse(st.status_until);
      if (Number.isFinite(untilMs) && untilMs <= Date.now()) return true;
    }
    return false;
  }

  function getActiveMuteExpiryIso() {
    const st = typeof window.__getAccountState === "function" ? window.__getAccountState() : null;
    if (!st || !st.muted_until) return null;
    const ms = Date.parse(st.muted_until);
    return Number.isFinite(ms) && ms > Date.now() ? st.muted_until : null;
  }

  function formatModTime(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return String(iso);
    }
  }

  function setChatSendError(msg) {
    if (!chatSendErrorEl) return;
    if (!msg) {
      chatSendErrorEl.hidden = true;
      chatSendErrorEl.textContent = "";
      return;
    }
    chatSendErrorEl.textContent = msg;
    chatSendErrorEl.hidden = false;
  }

  function syncChatAuthVisibility() {
    const chatFeatureEnabled = !remoteConfig.features || remoteConfig.features.globalChat !== false;
    const signedIn = isPlayerLoggedIn();
    const active = isAccountActiveForSocial();
    const muteIso = getActiveMuteExpiryIso();

    if (!chatFeatureEnabled) {
      if (chatFab) chatFab.hidden = true;
      if (chatSigninFab) chatSigninFab.hidden = true;
      if (chatDrawer) chatDrawer.hidden = true;
      return;
    }

    if (!signedIn || !active) {
      if (chatFab) chatFab.hidden = true;
      if (chatDrawer) chatDrawer.hidden = true;
      if (chatSigninFab) chatSigninFab.hidden = signedIn && !active;
      return;
    }

    if (chatSigninFab) chatSigninFab.hidden = true;
    if (chatFab) chatFab.hidden = false;

    if (muteIso) {
      if (chatForm) chatForm.hidden = true;
      if (chatRestrictedBanner) {
        chatRestrictedBanner.textContent = `You are muted until ${formatModTime(muteIso)}.`;
        chatRestrictedBanner.hidden = false;
      }
    } else {
      if (chatForm) chatForm.hidden = false;
      if (chatRestrictedBanner) {
        chatRestrictedBanner.hidden = true;
        chatRestrictedBanner.textContent = "";
      }
    }
  }
  window.__syncChatAuthVisibility = syncChatAuthVisibility;

  function clearChatLogs() {
    globalChatLog.length = 0;
    roomChatLog.length = 0;
    unreadChatCount = 0;
    globalChatLoadedForUserId = null;
    setChatSendError("");
    if (chatUnreadBadge) {
      chatUnreadBadge.hidden = true;
      chatUnreadBadge.textContent = "0";
    }
    if (chatDrawer) chatDrawer.hidden = true;
    renderChatMessages();
    syncChatAuthVisibility();
  }
  window.__clearChatLogs = clearChatLogs;

  function normalizeChatMsg(msg) {
    if (!msg || typeof msg.text !== "string" || !msg.text.trim()) return null;
    if (msg.isDeleted) return null;
    const ts = Number(msg.ts) || (msg.created_at ? Date.parse(msg.created_at) : Date.now()) || Date.now();
    const cleanText = msg.text.trim().slice(0, 300);
    const cleanName = String(msg.name || msg.username || "Player").trim().slice(0, 28) || "Player";
    const tab = String(msg.tabId || msg.tab_id || "");
    const id = String(msg.id || `${tab || cleanName}-${ts}-${cleanText.slice(0, 16)}`);
    return {
      id,
      tabId: tab,
      userId: msg.userId || msg.user_id || null,
      name: cleanName,
      text: cleanText,
      ts,
    };
  }

  function syncChatBadge(incrementUnread = 0) {
    if (!chatUnreadBadge) return;
    if (!isAccountActiveForSocial() || (chatDrawer && !chatDrawer.hidden)) {
      unreadChatCount = 0;
      chatUnreadBadge.hidden = true;
      chatUnreadBadge.textContent = "0";
      return;
    }
    unreadChatCount += incrementUnread;
    if (unreadChatCount > 0) {
      chatUnreadBadge.textContent = String(Math.min(99, unreadChatCount));
      chatUnreadBadge.hidden = false;
    } else {
      chatUnreadBadge.hidden = true;
    }
  }

  function mergeGlobalChatMessages(incomingList, countAsNew = false) {
    if (!isAccountActiveForSocial()) return 0;
    if (!Array.isArray(incomingList) || incomingList.length === 0) return 0;
    const byId = new Map(globalChatLog.map((m) => [m.id, m]));
    let added = 0;

    incomingList.forEach((raw) => {
      if (raw && (raw.isDeleted || raw.is_deleted)) {
        if (raw.id && byId.has(raw.id)) {
          byId.delete(raw.id);
        }
        return;
      }
      const clean = normalizeChatMsg(raw);
      if (!clean) return;
      if (!byId.has(clean.id)) added += 1;
      byId.set(clean.id, clean);
    });

    globalChatLog.length = 0;
    Array.from(byId.values())
      .sort((a, b) => a.ts - b.ts)
      .slice(-120)
      .forEach((m) => globalChatLog.push(m));

    if (added > 0 && countAsNew) {
      syncChatBadge(added);
    }
    if (chatDrawer && !chatDrawer.hidden && chatScope === "global") {
      renderChatMessages();
    }
    return added;
  }

  async function loadAuthedChatOnStateReady(force = false) {
    if (!isAccountActiveForSocial() || !CloudLB || !CloudLB.fetchTodayGlobalChat) return;
    const uid = getSocialUserId();
    if (!uid) return;
    if (!force && globalChatLoadedForUserId === uid) return;
    globalChatLoadedForUserId = uid;
    const rows = await CloudLB.fetchTodayGlobalChat();
    if (Array.isArray(rows)) {
      globalChatLog.length = 0;
      mergeGlobalChatMessages(rows, false);
      renderChatMessages();
    }
  }
  window.__loadAuthedChatOnStateReady = loadAuthedChatOnStateReady;

  function getSocialPlayerName() {
    if (isPlayerLoggedIn()) {
      const user = CloudLB.getCurrentUser();
      const account = window.__getAccountState?.();
      return (
        (user && account?.id === user.id && account.username) ||
        String(playerProfile.playerName || "").trim() ||
        (user && user.user_metadata && user.user_metadata.full_name) ||
        (user && user.email ? user.email.split("@")[0] : "Excel Explorer")
      );
    }
    return guestTag;
  }

  function getTotalCompletedCount() {
    let done = 0;
    WORLDS.forEach((w) => {
      done += getWorldCompletedCount(w);
    });
    return done;
  }

  function getSocialUserId() {
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    return user && user.id ? user.id : null;
  }

  let profileEditorSequence = 0;
  let usernameEligibilitySequence = 0;
  let usernameEligibility = null;
  let usernameEligibilityUser = null;
  let usernameEligibilityNote = null;
  function applyCanonicalUsername(name, expectedUserId) {
    if (!name || CloudLB?.getCurrentUser?.()?.id !== expectedUserId) return false;
    const account = window.__getAccountState?.();
    if (account?.id === expectedUserId) account.username = name;
    playerProfile.playerName = name;
    if (Extras) Extras.saveProfile(playerProfile);
    if (playerNameInput) playerNameInput.value = name;
    document.querySelectorAll(".js-auth-user-name").forEach(el => { el.textContent = `👤 ${name}`; });
    return true;
  }
  function usernameNote(message) {
    if (!profileNameInput) return;
    if (!usernameEligibilityNote) {
      usernameEligibilityNote = document.createElement("small");
      usernameEligibilityNote.id = "profile-username-eligibility";
      usernameEligibilityNote.className = "ffs-description";
      usernameEligibilityNote.setAttribute("role", "status");
      usernameEligibilityNote.style.display = "block";
      usernameEligibilityNote.style.fontSize = "0.8rem";
      usernameEligibilityNote.style.marginTop = "6px";
      profileNameInput.parentElement?.append(usernameEligibilityNote);
      profileNameInput.setAttribute("aria-describedby", usernameEligibilityNote.id);
    }
    usernameEligibilityNote.textContent = message;
  }
  async function refreshUsernameEligibility({preserveInput = false} = {}) {
    if (!profileNameInput) return;
    const uid = CloudLB?.getCurrentUser?.()?.id;
    const sequence = ++usernameEligibilitySequence;
    usernameEligibility = null;
    usernameEligibilityUser = uid || null;
    if (!uid) { profileNameInput.readOnly = false; usernameNote(""); return; }
    profileNameInput.readOnly = true;
    usernameNote("Checking username eligibility…");
    let result;
    try { result = await CloudLB?.fetchOwnUsernameStatus?.(); } catch { result = null; }
    if (sequence !== usernameEligibilitySequence || CloudLB?.getCurrentUser?.()?.id !== uid) return;
    if (!result?.ok || !result.username || typeof result.can_change !== "boolean") {
      usernameNote("Username availability could not be checked. Reopen Profile to retry. Other profile settings can still be saved.");
      return;
    }
    usernameEligibility = result;
    applyCanonicalUsername(result.username, uid);
    if (!preserveInput || !result.can_change) profileNameInput.value = result.username;
    profileNameInput.readOnly = !result.can_change;
    const next = result.next_eligible_at ? Date.parse(result.next_eligible_at) : NaN;
    if (!result.can_change && Number.isFinite(next)) {
      const dateText = new Intl.DateTimeFormat(undefined, {dateStyle:"medium",timeStyle:"short",timeZone:"UTC"}).format(next);
      usernameNote(`Username changes are allowed every 90 days. Next available: ${dateText} UTC.`);
    } else if (!result.can_change) {
      usernameNote("Username changes are allowed every 90 days. Your next change is not available yet.");
    } else {
      usernameNote("You can change your username now. A new username starts a 90-day cooldown.");
    }
  }
  function openProfileModal() {
    if (!profileOverlay) return;
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    if (!user) {
      const authOverlayEl = document.getElementById("auth-overlay");
      if (authOverlayEl) authOverlayEl.hidden = false;
      return;
    }

    if (profileEmailLabel) {
      profileEmailLabel.textContent = `Signed in as ${user.email || "Player"}`;
    }
    if (profileStatScore) profileStatScore.textContent = String(getTotalScore());
    if (profileStatLevels) {
      profileStatLevels.textContent = `${getTotalCompletedCount()} / ${getTotalLevelCount()}`;
    }
    if (profileStatDaily && Extras) {
      profileStatDaily.textContent = `🔥 ${Extras.getEffectiveDailyStreak(dailyState)}d`;
    }
    if (profileStatBadges) {
      profileStatBadges.textContent = `${gameState.unlockedBadges.size} / ${BADGES.length}`;
    }
    if (profileNameInput) {
      profileNameInput.value = getSocialPlayerName();
    }
    if (profileFormulaInput) {
      profileFormulaInput.value = (user.user_metadata && user.user_metadata.favorite_formula) || "";
    }
    if (profileBioInput) {
      profileBioInput.value = (user.user_metadata && user.user_metadata.bio) || "";
    }
    if (profileVisibilitySelect) {
      profileVisibilitySelect.value =
        user.user_metadata && user.user_metadata.profile_visibility === "friends" ? "friends" : "everyone";
    }
    if (profileEmailNotify) {
      profileEmailNotify.checked = !user.user_metadata || user.user_metadata.email_friend_requests !== false;
    }
    if (profileStatus) profileStatus.textContent = "";
    if (profileCertificateBtn) {
      profileCertificateBtn.hidden = !isAllCampaignCompleted();
    }
    profileOverlay.hidden = false;
    refreshUsernameEligibility().catch(()=>{});
    const editorRequest = ++profileEditorSequence;
    if (window.FFProfile) {
      const selfSnapshot = {user_id:user.id,username:getSocialPlayerName(),can_view_stats:true,
        progress_summary:{total_score:getTotalScore(),completed_level_keys:[...gameState.levelScores.keys()],completed_levels_count:getTotalCompletedCount(),unlocked_badges:[...gameState.unlockedBadges],best_daily_streak:dailyState.bestDailyStreak}};
      window.FFProfile.editor(profileOverlay,selfSnapshot,WORLDS,BADGES,normalizeScoreKey,chapterTitles,Extras);
      // Fetch personalization without blocking access to the existing edit form.
      CloudLB.fetchPlayerPublicProfile?.(user.id).then(res=>{
        if (editorRequest!==profileEditorSequence || profileOverlay.hidden || CloudLB.getCurrentUser()?.id!==user.id || !res?.ok) return;
        window.FFProfile.editor(profileOverlay,{...res.profile,...selfSnapshot,progress_summary:{...res.profile.progress_summary,...selfSnapshot.progress_summary}},WORLDS,BADGES,normalizeScoreKey,chapterTitles,Extras);
      }).catch(()=>{});
    }
    if (typeof window.__syncCloudProgress === "function") {
      window.__syncCloudProgress(true);
    }
  }

  profileOpenBtns.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      playSound("playClick");
      const uid = getSocialUserId();
      if (uid && typeof window.__openOwnProfile === "function") window.__openOwnProfile(uid);
      else openProfileModal();
    });
  });
  window.__openProfileEditor = openProfileModal;

  if (profileCloseBtn) {
    profileCloseBtn.addEventListener("click", () => {
      playSound("playClick");
      if (profileOverlay) profileOverlay.hidden = true;
    });
  }

  if (profileCertificateBtn) {
    profileCertificateBtn.addEventListener("click", () => {
      playSound("playClick");
      if (profileOverlay) profileOverlay.hidden = true;
      openCertificateModal();
    });
  }

  if (profileChangePwBtn) {
    profileChangePwBtn.addEventListener("click", () => {
      playSound("playClick");
      const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
      if (profileOverlay) profileOverlay.hidden = true;
      const resetOverlayEl = document.getElementById("reset-password-overlay");
      const resetSubEl = document.getElementById("reset-pw-subtitle");
      const resetFormEl = document.getElementById("reset-pw-form");
      const resetReqEl = document.getElementById("reset-request-form");
      const resetStatusEl = document.getElementById("reset-pw-status");
      if (resetOverlayEl) {
        if (resetFormEl) resetFormEl.hidden = false;
        if (resetReqEl) resetReqEl.hidden = true;
        if (resetStatusEl) resetStatusEl.hidden = true;
        if (resetSubEl) {
          resetSubEl.textContent = `Set a new password for ${(user && user.email) || "your account"}.`;
        }
        resetOverlayEl.hidden = false;
      }
    });
  }

  if (profileAccountBtn) {
    profileAccountBtn.addEventListener("click", () => {
      playSound("playClick");
      if (profileOverlay) profileOverlay.hidden = true;
      if (typeof window.__openAccountModal === "function") {
        window.__openAccountModal();
      }
    });
  }

  if (profilePreviewPublicBtn) {
    profilePreviewPublicBtn.addEventListener("click", () => {
      playSound("playClick");
      const uid = getSocialUserId();
      if (!uid || typeof window.__openPlayerProfile !== "function") return;
      if (profileOverlay) profileOverlay.hidden = true;
      (window.__openOwnProfile || window.__openPlayerProfile)(uid);
    });
  }

  if (profileSaveNameBtn) {
    profileSaveNameBtn.addEventListener("click", async () => {
      if (profileSaveNameBtn.disabled) return;
      playSound("playClick");
      const rawName = profileNameInput ? profileNameInput.value.trim() : "";
      const cleanName = rawName.slice(0, 28) || "Excel Explorer";
      const userId = CloudLB?.getCurrentUser?.()?.id || null;
      let effectiveName = userId ? getSocialPlayerName() : cleanName;
      let nameFailure = false;
      let statusText = userId ? "Profile settings saved!" : "Profile saved locally.";
      let statusColor = "var(--excel-green-dark)";
      profileSaveNameBtn.disabled = true;
      try {
        if (userId && CloudLB?.updateDisplayName) {
          // Never update the name in local state, metadata, leaderboard, or
          // presence before the authoritative database accepts it.
          const known = usernameEligibilityUser === userId ? usernameEligibility : null;
          if (known?.username) effectiveName = known.username;
          if (cleanName !== effectiveName) {
            if (!known?.can_change) {
              nameFailure = true;
              statusText = "Username was not changed. Check the 90-day eligibility notice above.";
              statusColor = "var(--error-red)";
            } else {
              const res = await CloudLB.updateDisplayName(cleanName);
              if (CloudLB?.getCurrentUser?.()?.id !== userId) return;
              if (res?.ok) {
                effectiveName = res.name || cleanName;
                applyCanonicalUsername(effectiveName,userId);
                statusText = res.message || "Profile settings saved!";
              } else {
                nameFailure = true;
                statusText = res?.message || "Could not update username.";
                statusColor = "var(--error-red)";
              }
              // The database can reject a concurrent second rename. Refresh the
              // account's canonical name and exact next eligible date.
              await refreshUsernameEligibility();
              if (CloudLB?.getCurrentUser?.()?.id !== userId) return;
              effectiveName = getSocialPlayerName();
            }
          }
          if (CloudLB.updateProfilePreferences) {
            const prefRes = await CloudLB.updateProfilePreferences({
              bio: profileBioInput ? profileBioInput.value : "",
              favoriteFormula: profileFormulaInput ? profileFormulaInput.value : "",
            });
            if (CloudLB?.getCurrentUser?.()?.id !== userId) return;
            if (prefRes && !prefRes.ok) {
              statusText = nameFailure ? statusText + " Other profile preferences could not be saved." : prefRes.message || statusText;
              statusColor = "var(--error-red)";
            }
          } else if (profileEmailNotify && CloudLB.updateFriendEmailPreference) {
            const prefRes = await CloudLB.updateFriendEmailPreference(profileEmailNotify.checked);
            if (CloudLB?.getCurrentUser?.()?.id !== userId) return;
            if (prefRes && !prefRes.ok) {
              statusText = nameFailure ? statusText + " Other profile preferences could not be saved." : prefRes.message || statusText;
              statusColor = "var(--error-red)";
            }
          }
        } else if (!userId) {
          playerProfile.playerName = cleanName;
          if (Extras) Extras.saveProfile(playerProfile);
        }
        const cosmeticPrefs = window.FFProfile?.read();
        if (cosmeticPrefs && CloudLB?.saveProfileCustomization && userId) {
          const result = await CloudLB.saveProfileCustomization(cosmeticPrefs);
          if (CloudLB?.getCurrentUser?.()?.id !== userId) return;
          if (!result?.ok) {
            statusText = (nameFailure ? statusText + " " : "Account settings saved where possible. ") + (result?.message || "Personalization could not be saved.");
            statusColor = "var(--error-red)";
          }
        }
        if (userId) {
          if (CloudLB?.getCurrentUser?.()?.id !== userId) return;
          effectiveName = getSocialPlayerName();
          if (profileNameInput) profileNameInput.value = effectiveName;
        }
        saveState();
        if (userId && CloudLB?.submitScore && getTotalScore() > 0) {
          CloudLB.submitScore({
            name: effectiveName,
            mode: "Campaign",
            score: getTotalScore(),
            timeSec: null,
            streak: gameState.bestStreak,
          });
        }
        if (userId) applyCanonicalUsername(effectiveName,userId);
        if (playerNameInput) playerNameInput.value = effectiveName;
        syncRealtimePresence();
        if (currentScreenEl === leaderboardScreen) renderLeaderboardTable();
      } catch {
        statusText = "Could not save all profile settings. Reopen Profile to check the current username.";
        statusColor = "var(--error-red)";
      } finally {
        profileSaveNameBtn.disabled = false;
        if ((!userId || CloudLB?.getCurrentUser?.()?.id === userId) && profileStatus) {
          profileStatus.textContent = statusText;
          profileStatus.style.color = statusColor;
        }
      }
    });
  }

  // ---- Realtime Presence & Chat ----
  function syncRealtimeUser() {
    if (!Realtime) return;
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    if (Realtime.setAuthAccessToken) {
      Realtime.setAuthAccessToken(CloudLB && CloudLB.getAccessToken ? CloudLB.getAccessToken() : null);
    }
    const status =
      currentMode === "multiplayer" && mpRun
        ? (mpRun.isBotPractice ? "Bot Duel" : `Duel (${mpRun.roomCode})`)
        : currentScreenEl === gameScreen
          ? "Playing"
          : currentScreenEl === worldMapScreen
            ? "World Map"
            : "Lobby";
    Realtime.setLobbyUser({
      name: getSocialPlayerName(),
      isLoggedIn: Boolean(user),
      status,
      userId: user && user.id ? user.id : null,
    });
    if (Realtime.getRoomCode && Realtime.getRoomCode()) {
      Realtime.updateRoomPresence({
        name: getSocialPlayerName(),
        isLoggedIn: Boolean(user),
        userId: user && user.id ? user.id : null,
      });
    }
  }
  window.__syncRealtimeUser = syncRealtimeUser;

  function createPlayerNameEl(label, userId, extraClass = "") {
    if (userId && typeof window.__openPlayerProfile === "function") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `player-link-btn${extraClass ? ` ${extraClass}` : ""}`;
      btn.textContent = label;
      btn.title = "View player profile";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        playSound("playClick");
        window.__openPlayerProfile(userId);
      });
      return btn;
    }
    const span = document.createElement("span");
    if (extraClass) span.className = extraClass;
    span.textContent = label;
    return span;
  }

  function renderOnlineUI(snapshot = latestLobbySnapshot) {
    latestLobbySnapshot = snapshot;
    const connected = Boolean(snapshot && snapshot.connected);
    const count = connected && typeof snapshot.count === "number" ? snapshot.count : 0;
    latestLobbyPlayers = connected && Array.isArray(snapshot.players) ? snapshot.players : [];
    onlineCountEls.forEach((el) => {
      el.textContent = connected ? `${count} Online` : snapshot ? "Reconnecting…" : "Connecting…";
    });

    if (mpOnlineList) {
      mpOnlineList.innerHTML = "";
      const list = latestLobbyPlayers.length
        ? latestLobbyPlayers
        : [{ name: getSocialPlayerName(), status: connected ? "Online" : snapshot ? "Reconnecting…" : "Connecting…", isLoggedIn: isPlayerLoggedIn(), userId: getSocialUserId() }];
      list.forEach((p) => {
        const icon = p.isLoggedIn ? "🟢" : "⚪";
        const label = `${icon} ${p.name || "Player"}${p.status ? ` · ${p.status}` : ""}`;
        const chip = createPlayerNameEl(
          label,
          p.userId,
          p.userId ? "mp-player-chip player-link-btn--chip" : "mp-player-chip"
        );
        mpOnlineList.appendChild(chip);
      });
    }
  }

  function formatChatTime(ts) {
    try {
      return new Date(ts || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function renderChatMessages() {
    if (!chatMessagesEl) return;
    const list = chatScope === "room" ? roomChatLog : globalChatLog;
    const myTabId = Realtime ? Realtime.getTabId() : "";
    const myUid = getSocialUserId();
    chatMessagesEl.innerHTML = "";

    if (!isAccountActiveForSocial()) {
      const empty = document.createElement("div");
      empty.className = "chat-empty";
      empty.textContent = "Sign in to view and participate in Live Chat.";
      chatMessagesEl.appendChild(empty);
      return;
    }

    if (!list.length) {
      const empty = document.createElement("div");
      empty.className = "chat-empty";
      empty.textContent =
        chatScope === "room"
          ? "No room messages yet. Say hi to your opponents!"
          : "No messages yet. Say hello to other online Formula Fable players!";
      chatMessagesEl.appendChild(empty);
      return;
    }

    list.forEach((msg) => {
      const item = document.createElement("div");
      const isMe = (myUid && msg.userId === myUid) || (msg.tabId && msg.tabId === myTabId);
      item.className = `chat-msg${isMe ? " chat-msg--you" : ""}`;

      const meta = document.createElement("div");
      meta.className = "chat-msg__meta";

      const author = document.createElement("span");
      author.className = "chat-msg__author";
      author.textContent = isMe ? `${msg.name} (You)` : msg.name || "Player";

      const time = document.createElement("span");
      time.textContent = formatChatTime(msg.ts);

      meta.append(author, time);

      const body = document.createElement("div");
      // Text assigned strictly via textContent (+ escaped string check) so HTML cannot be injected
      body.textContent = String(msg.text || "");
      void escapeChatHtml;

      item.append(meta, body);
      chatMessagesEl.appendChild(item);
    });
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }

  function setChatScope(scope) {
    const hasRoom = Boolean(Realtime && Realtime.getRoomCode && Realtime.getRoomCode());
    chatScope = scope === "room" && hasRoom ? "room" : "global";
    if (chatTabGlobal) {
      chatTabGlobal.classList.toggle("btn--primary", chatScope === "global");
      chatTabGlobal.classList.toggle("btn--ghost", chatScope !== "global");
    }
    if (chatTabRoom) {
      chatTabRoom.hidden = !hasRoom;
      chatTabRoom.classList.toggle("btn--primary", chatScope === "room");
      chatTabRoom.classList.toggle("btn--ghost", chatScope !== "room");
    }
    renderChatMessages();
  }

  function toggleChatDrawer(open) {
    if (!chatDrawer || !chatFab) return;
    if (!isAccountActiveForSocial()) {
      chatDrawer.hidden = true;
      if (open && typeof window.__openAuthModal === "function") {
        window.__openAuthModal("login", { promptText: "Sign in or register to open Live Chat." });
      }
      return;
    }
    const shouldOpen = typeof open === "boolean" ? open : chatDrawer.hidden;
    chatDrawer.hidden = !shouldOpen;
    chatFab.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    if (shouldOpen) {
      setChatSendError("");
      unreadChatCount = 0;
      if (chatUnreadBadge) {
        chatUnreadBadge.hidden = true;
        chatUnreadBadge.textContent = "0";
      }
      loadAuthedChatOnStateReady(true);
      renderChatMessages();
      syncChatAuthVisibility();
      if (chatInput && !getActiveMuteExpiryIso()) chatInput.focus();
    }
  }

  if (chatSigninFab) {
    chatSigninFab.addEventListener("click", () => {
      playSound("playClick");
      if (typeof window.__openAuthModal === "function") {
        window.__openAuthModal("login", { promptText: "Sign in or create an account to read and join Live Chat." });
      }
    });
  }

  if (chatFab) {
    chatFab.addEventListener("click", () => {
      playSound("playClick");
      toggleChatDrawer();
    });
  }
  if (chatCloseBtn) {
    chatCloseBtn.addEventListener("click", () => {
      playSound("playClick");
      toggleChatDrawer(false);
    });
  }
  if (chatTabGlobal) chatTabGlobal.addEventListener("click", () => setChatScope("global"));
  if (chatTabRoom) chatTabRoom.addEventListener("click", () => setChatScope("room"));

  if (chatForm) {
    chatForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      setChatSendError("");
      if (!isAccountActiveForSocial()) {
        setChatSendError("Sign in with an active account to chat.");
        syncChatAuthVisibility();
        return;
      }
      const muteIso = getActiveMuteExpiryIso();
      if (muteIso) {
        setChatSendError(`You are muted until ${formatModTime(muteIso)}.`);
        syncChatAuthVisibility();
        return;
      }
      if (!Realtime || !chatInput) return;
      const text = chatInput.value.trim();
      if (!text) return;
      if (text.length > 300) {
        setChatSendError("Messages must be 300 characters or less.");
        return;
      }
      const nowMs = Date.now();
      if (nowMs - lastChatSendAtMs < 2000) {
        setChatSendError("Please wait 2 seconds between messages.");
        return;
      }
      lastChatSendAtMs = nowMs;

      const myTabId = Realtime.getTabId();
      const myUid = getSocialUserId();
      const payload = {
        id: `${myTabId}-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
        tabId: myTabId,
        userId: myUid,
        name: getSocialPlayerName(),
        text,
        ts: nowMs,
      };
      if (chatScope === "room" && Realtime.getRoomCode()) {
        Realtime.sendRoomBroadcast("room_chat", payload);
        chatInput.value = "";
      } else if (CloudLB && CloudLB.saveGlobalChatMessage) {
        if (chatSendBtn) chatSendBtn.disabled = true;
        const res = await CloudLB.saveGlobalChatMessage(payload);
        if (chatSendBtn) chatSendBtn.disabled = false;
        if (!res || !res.ok) {
          lastChatSendAtMs = 0;
          setChatSendError((res && res.message) || "Could not send message.");
          if (typeof window.__syncAccountStatusGate === "function") {
            window.__syncAccountStatusGate();
          }
          return;
        }
        const savedRow = res.row || payload;
        mergeGlobalChatMessages(
          [
            {
              id: savedRow.id || payload.id,
              tabId: savedRow.tab_id || payload.tabId,
              userId: savedRow.user_id || myUid,
              name: savedRow.username || savedRow.name || payload.name,
              text: savedRow.text || payload.text,
              ts: savedRow.created_at ? Date.parse(savedRow.created_at) : nowMs,
            },
          ],
          false
        );
        chatInput.value = "";
        renderChatMessages();
      }
    });
  }
  syncChatAuthVisibility();

  // ---- Multiplayer Arena ----
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      let t = (a += 0x6d2b79f5);
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildSeededMultiplayerItems(seed, count, functionKey = "__RANDOM__") {
    const rng = mulberry32(seed);
    const chosenKey = String(functionKey || "__RANDOM__").trim();
    if (
      chosenKey &&
      chosenKey !== "__RANDOM__" &&
      OFFLINE_BANK &&
      Array.isArray(OFFLINE_BANK[chosenKey]) &&
      OFFLINE_BANK[chosenKey].length > 0 &&
      !OFFLINE_BANK[chosenKey][0].interaction &&
      !OFFLINE_BANK[chosenKey][0].initialFormula
    ) {
      const variants = [...OFFLINE_BANK[chosenKey]];
      for (let i = variants.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        [variants[i], variants[j]] = [variants[j], variants[i]];
      }
      const picked = [];
      for (let i = 0; i < count; i += 1) {
        picked.push({ ...variants[i % variants.length], fnName: chosenKey });
      }
      return picked;
    }

    const formulaKeys = Object.keys(OFFLINE_BANK || {})
      .sort()
      .filter((k) => {
        const list = OFFLINE_BANK[k];
        return Array.isArray(list) && list.length > 0 && !list[0].interaction && !list[0].initialFormula;
      });
    const pool = [...formulaKeys];
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const picked = [];
    for (let i = 0; i < count && pool.length > 0; i += 1) {
      const fn = pool[i % pool.length];
      const variants = OFFLINE_BANK[fn];
      const item = variants[Math.floor(rng() * variants.length)];
      picked.push({ ...item, fnName: fn });
    }
    return picked;
  }

  const BOT_DUEL_TAB_ID = "local-formula-fable-bot";
  const BOT_DUEL_NAME = "🤖 Formula Fable Bot";

  function localDuelTabId() {
    return Realtime ? Realtime.getTabId() : "local-guest";
  }

  function getDuelPlayers() {
    if (!mpRun?.isBotPractice) return latestRoomPlayers;
    // The bot exists exclusively in this practice match. Never insert it
    // into room/lobby presence or the real online player count.
    return [{
      tabId: localDuelTabId(),
      name: getSocialPlayerName(),
      score: mpRun.totalScore,
      roundWins: mpRun.roundWins,
      roundIndex: mpRun.round,
      lastSolveText: mpRun.localSolveText || "Playing",
      finished: mpRun.matchFinished,
    }, {
      tabId: BOT_DUEL_TAB_ID,
      name: BOT_DUEL_NAME,
      score: mpRun.botScore,
      roundWins: mpRun.botWins,
      roundIndex: mpRun.round,
      lastSolveText: mpRun.botSolveText || "Thinking…",
      finished: mpRun.matchFinished,
    }];
  }

  function renderMultiplayerLiveStandings() {
    if (!mpLiveStandings || !mpRun) return;
    const myTabId = localDuelTabId();
    const players = getDuelPlayers();
    const roster = players.length
      ? [...players]
      : [
          {
            tabId: myTabId,
            name: getSocialPlayerName(),
            score: mpRun.totalScore,
            roundWins: mpRun.roundWins || 0,
            roundIndex: mpRun.completedRounds,
            lastSolveText: "",
            finished: false,
          },
        ];

    roster.sort(
      (a, b) =>
        (Number(b.roundWins) || 0) - (Number(a.roundWins) || 0) ||
        (Number(b.score) || 0) - (Number(a.score) || 0)
    );
    mpLiveStandings.innerHTML = "";
    roster.forEach((p, idx) => {
      const isMe = (p.tabId && p.tabId === myTabId) || (p.key && p.key === myTabId);
      const row = document.createElement("div");
      row.className = `mp-standing-row${isMe ? " mp-standing-row--you" : ""}`;

      const left = document.createElement("span");
      const medal = idx === 0 ? "🥇 " : idx === 1 ? "🥈 " : idx === 2 ? "🥉 " : `${idx + 1}. `;
      left.textContent = `${medal}${p.name || "Player"}${isMe ? " (You)" : ""}`;

      const right = document.createElement("span");
      const status = p.finished
        ? "🏁 Done"
        : `R${Math.min((Number(p.roundIndex) || 0) + 1, mpRun.totalRounds)}/${mpRun.totalRounds}`;
      const solveBadge = p.lastSolveText ? ` · ${p.lastSolveText}` : "";
      const winsText = `🏆 ${Number(p.roundWins) || 0}W · `;
      right.textContent = `${winsText}${Number(p.score) || 0} pts (${status}${solveBadge})`;
      right.className = "mp-standing-status";

      row.append(left, right);
      mpLiveStandings.appendChild(row);
    });

    const modeBadge = mpRun.duelMode === "bonus_race" ? "🏁 Bonus Race" : "⚡ First-Answer";
    if (mpLiveRoomPill) {
      mpLiveRoomPill.textContent = mpRun.isBotPractice
        ? "🤖 Bot Duel"
        : mpRun.isQuickMatch ? `${modeBadge} · Quick Match` : `${modeBadge} · ${mpRun.roomCode}`;
    }
    if (mpLiveRoundPill) {
      mpLiveRoundPill.textContent = `Round ${Math.min(mpRun.round + 1, mpRun.totalRounds)} / ${mpRun.totalRounds}`;
    }
  }

  function renderRoomRoster() {
    if (!mpRoomPlayersEl) return;
    const myTabId = Realtime ? Realtime.getTabId() : "";
    mpRoomPlayersEl.innerHTML = "";
    if (!latestRoomPlayers.length) {
      const empty = document.createElement("div");
      empty.className = "mp-roster-row";
      empty.textContent = "Connecting to room...";
      mpRoomPlayersEl.appendChild(empty);
      return;
    }
    latestRoomPlayers.forEach((p) => {
      const isMe = (p.tabId && p.tabId === myTabId) || (p.key && p.key === myTabId);
      const row = document.createElement("div");
      row.className = `mp-roster-row${isMe ? " mp-roster-row--you" : ""}`;
      const label = `${p.isLoggedIn ? "🟢" : "⚪"} ${p.name || "Player"}${isMe ? " (You)" : ""}`;
      const left = createPlayerNameEl(label, p.userId || (isMe ? getSocialUserId() : null));
      const right = document.createElement("span");
      right.className = "mp-standing-status";
      right.textContent = p.finished ? `Finished · ${p.score || 0} pts` : "Ready";
      row.append(left, right);
      mpRoomPlayersEl.appendChild(row);
    });
  }

  const QUICK_MATCH_QUEUE_CODE = "QUICKMATCH";
  const QUICK_MATCH_WAIT_MS = 10000;
  const DUEL_INTRO_VERSION = 1;
  const DUEL_INTRO_MS = 5000;
  const quickMatchState = {
    active: false,
    paired: false,
    joinedAt: 0,
    deadlineAt: 0,
    searchId: null,
    selectedMode: "first_wins",
    offerSentForTab: null,
    pendingOffer: null,
    fallbackId: null,
    timerId: null,
    retryId: null,
    launchId: null,
  };

  function stopQuickMatchTimers() {
    if (quickMatchState.fallbackId) {
      window.clearTimeout(quickMatchState.fallbackId);
      quickMatchState.fallbackId = null;
    }
    if (quickMatchState.timerId) {
      window.clearInterval(quickMatchState.timerId);
      quickMatchState.timerId = null;
    }
    if (quickMatchState.retryId) {
      window.clearTimeout(quickMatchState.retryId);
      quickMatchState.retryId = null;
    }
    if (quickMatchState.launchId) {
      window.clearTimeout(quickMatchState.launchId);
      quickMatchState.launchId = null;
    }
  }

  function updateQuickMatchTimerUI() {
    if (!mpQmTimer || !quickMatchState.active) return;
    const remainingSec = Math.max(0, Math.ceil((quickMatchState.deadlineAt - Date.now()) / 1000));
    const label = `${remainingSec}s until bot`;
    if (mpQmTimer.textContent !== label) mpQmTimer.textContent = label;
  }

  function showMpOverlayView(viewName) {
    if (!mpOverlay) return;
    if (mpSetupView) mpSetupView.hidden = viewName !== "setup";
    if (viewName === "setup") renderOnlineUI();
    if (mpQuickMatchView) mpQuickMatchView.hidden = viewName !== "quickmatch";
    if (mpIntroView) mpIntroView.hidden = viewName !== "intro";
    mpOverlay.dataset.mpView = viewName;
    if (mpRoomView) mpRoomView.hidden = viewName !== "room";
    if (mpResultsView) mpResultsView.hidden = viewName !== "results";
    if (mpFooterCloseWrap) mpFooterCloseWrap.hidden = viewName === "results" || viewName === "quickmatch" || viewName === "intro";

    if (mpModalTitle) {
      mpModalTitle.textContent =
        viewName === "results"
          ? "🏆 Match Results"
          : viewName === "intro"
            ? "⚔️ The Matchup"
          : viewName === "quickmatch"
            ? "⚡ Quick Match"
            : viewName === "room"
              ? `⚔️ Room: ${Realtime && Realtime.getRoomCode() ? Realtime.getRoomCode() : "ARENA"}`
              : "⚔️ Multiplayer Formula Duel";
    }
    if (mpModalSubtitle) {
      mpModalSubtitle.textContent =
        viewName === "results"
          ? "Final standings for this Formula Fable duel."
          : viewName === "intro"
            ? "Meet your rivals. Sharpen your formulas."
          : viewName === "quickmatch"
            ? "Searching live players first. A bot joins after 10 seconds if no match is found."
            : viewName === "room"
              ? "Share the room code with friends, then click Start Match Now."
              : "Compete in real-time Excel challenges. Choose your arena.";
    }
    mpOverlay.hidden = false;
  }

  function cancelQuickMatchmaking(returnToSetup = true) {
    if(returnToSetup&&(quickMatchState.active||quickMatchState.paired))window.FFAnalytics?.feature('quick_cancel');
    stopQuickMatchTimers();
    quickMatchState.active = false;
    quickMatchState.paired = false;
    quickMatchState.offerSentForTab = null;
    quickMatchState.pendingOffer = null;
    quickMatchState.searchId = null;
    if (Realtime && Realtime.getRoomCode && Realtime.getRoomCode() === QUICK_MATCH_QUEUE_CODE) {
      Realtime.leaveRoom();
      latestRoomPlayers = [];
      setChatScope("global");
      syncRealtimeUser();
    }
    if (returnToSetup) {
      showMpOverlayView("setup");
    } else if (mpOverlay) {
      mpOverlay.hidden = true;
    }
  }

  function startQuickMatchmaking() {
    window.FFAnalytics?.feature('quick_search');
    stopQuickMatchTimers();
    stopTimedQuestionClock();
    clearMpRoundTimers();
    clearBotRoundTimer();
    clearQuickJoinGrace();
    clearDuelIntro();
    mpRun = null;
    duelStateSnapshots.clear();
    roomChatLog.length = 0;
    latestRoomPlayers = [];
    quickMatchState.active = true;
    quickMatchState.paired = false;
    quickMatchState.joinedAt = Date.now();
    quickMatchState.deadlineAt = quickMatchState.joinedAt + QUICK_MATCH_WAIT_MS;
    quickMatchState.searchId = `${localDuelTabId()}-${quickMatchState.joinedAt}-${Math.random().toString(36).slice(2, 10)}`;
    quickMatchState.selectedMode = (mpQuickModeSelect?.value || mpModeSelect?.value) === "bonus_race" ? "bonus_race" : "first_wins";
    quickMatchState.offerSentForTab = null;
    quickMatchState.pendingOffer = null;

    if (mpQmTitle) mpQmTitle.textContent = "Looking for an opponent...";
    if (mpQmSubtitle) {
      mpQmSubtitle.textContent =
        "Looking for a live player for up to 10 seconds. If nobody joins, a bot will start automatically.";
    }
    if (mpQmStatus) mpQmStatus.textContent = "Searching Quick Match queue...";
    if (mpQmTimer) mpQmTimer.textContent = "10s until bot";

    showMpOverlayView("quickmatch");
    quickMatchState.timerId = window.setInterval(updateQuickMatchTimerUI, 250);
    const searchId = quickMatchState.searchId;
    quickMatchState.fallbackId = window.setTimeout(() => {
      if (!quickMatchState.active || quickMatchState.paired || quickMatchState.searchId !== searchId) return;
      const mode = quickMatchState.selectedMode;
      window.FFAnalytics?.feature('wait_8_10');
      cancelQuickMatchmaking(false);
      beginLocalBotMatch(mode);
    }, QUICK_MATCH_WAIT_MS);

    if (Realtime) Realtime.joinRoom(QUICK_MATCH_QUEUE_CODE, {
      name: getSocialPlayerName(),
      isLoggedIn: isPlayerLoggedIn(),
      userId: getSocialUserId(),
      qmSearching: true,
      qmJoinedAt: quickMatchState.joinedAt,
      qmSearchId: quickMatchState.searchId,
      duelIntroVersion: DUEL_INTRO_VERSION,
      score: 0,
      roundIndex: 0,
      lastSolveText: "Searching",
      finished: false,
    });
    syncRealtimeUser();
  }

  function isQuickSearchCurrent() {
    return Boolean(quickMatchState.active && !quickMatchState.paired &&
      quickMatchState.searchId && Date.now() < quickMatchState.deadlineAt &&
      Realtime?.getRoomCode() === QUICK_MATCH_QUEUE_CODE);
  }

  function attemptQuickMatchPairing(players) {
    if (!isQuickSearchCurrent() || !Realtime) return;
    if (Realtime.getRoomCode && Realtime.getRoomCode() !== QUICK_MATCH_QUEUE_CODE) return;
    const myTabId = Realtime.getTabId();
    const waiting = (players || [])
      .filter((p) => p && p.qmSearching && p.tabId &&
        (!p.qmSearchId || Math.abs(Date.now() - Number(p.qmJoinedAt)) <= QUICK_MATCH_WAIT_MS + 5000))
      .sort((a, b) => ((Number(a.qmJoinedAt) || 0) - (Number(b.qmJoinedAt) || 0)) || String(a.tabId).localeCompare(String(b.tabId)));

    if (mpQmStatus) {
      mpQmStatus.textContent =
        waiting.length <= 1
          ? "1 player in Quick Match · Waiting for opponent..."
          : `${waiting.length} players in Quick Match · Pairing...`;
    }

    if (waiting.length < 2) return;
    const myIdx = waiting.findIndex((p) => p.tabId === myTabId);
    if (myIdx === -1) return;

    const pairStart = Math.floor(myIdx / 2) * 2;
    const p0 = waiting[pairStart];
    const p1 = waiting[pairStart + 1];
    if (!p0 || !p1) return;

    const opponentSearch = p1.qmSearchId || p1.tabId;
    if (myTabId === p0.tabId && quickMatchState.offerSentForTab !== opponentSearch) {
      quickMatchState.offerSentForTab = opponentSearch;
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let qmCode = "QM";
      for (let i = 0; i < 6; i += 1) {
        qmCode += chars[Math.floor(Math.random() * chars.length)];
      }
      const chosenMode = quickMatchState.selectedMode;
      const matchPayload = {
        ...buildMatchStartPayload({ duelMode: chosenMode, isQuickMatch: true, introRoster: [p0, p1] }),
        functionKey: "__RANDOM__",
        isQuickMatch: true,
      };
      const offer = {
        targetTabs: [p0.tabId, p1.tabId],
        searchIds: p0.qmSearchId && p1.qmSearchId
          ? { [p0.tabId]: p0.qmSearchId, [p1.tabId]: p1.qmSearchId }
          : null,
        roomCode: qmCode,
        matchPayload,
        players: {
          [p0.tabId]: p0.name || "Player 1",
          [p1.tabId]: p1.name || "Player 2",
        },
      };
      quickMatchState.pendingOffer = offer;
      Realtime.sendRoomBroadcast("quick_match_found", offer);
      const searchId = quickMatchState.searchId;
      quickMatchState.retryId = window.setTimeout(() => {
        if (isQuickSearchCurrent() && quickMatchState.searchId === searchId && quickMatchState.pendingOffer === offer) {
          Realtime.sendRoomBroadcast("quick_match_found", offer);
        }
      }, 450);
    }
  }

  function offerMatchesCurrentSearch(offer) {
    if (!isQuickSearchCurrent() || !offer || !Array.isArray(offer.targetTabs) ||
        offer.targetTabs.length !== 2 || !offer.targetTabs.includes(localDuelTabId()) ||
        !offer.roomCode || !offer.matchPayload || !Number.isFinite(offer.matchPayload.seed)) return false;
    if (offer.searchIds && offer.searchIds[localDuelTabId()] !== quickMatchState.searchId) return false;
    return true;
  }

  function sameQuickOffer(a, b) {
    return Boolean(a && b && a.roomCode === b.roomCode &&
      a.matchPayload?.matchId === b.matchPayload?.matchId);
  }

  function launchHumanQuickMatch(offer) {
    if (!offerMatchesCurrentSearch(offer)) return;
    const searchId = quickMatchState.searchId;
    const wait=(Date.now()-quickMatchState.joinedAt)/1000;
    window.FFAnalytics?.feature(wait<4?'wait_0_3':wait<8?'wait_4_7':wait<=10?'wait_8_10':'wait_over_10');
    const fallbackMode = quickMatchState.selectedMode;
    const searchDeadline = quickMatchState.deadlineAt;
    quickMatchState.paired = true;
    quickMatchState.active = false;
    stopQuickMatchTimers();
    const otherTabId = offer.targetTabs.find(id => id !== localDuelTabId());
    const oppName = (offer.players && offer.players[otherTabId]) || "Opponent";
    if (mpQmTitle) mpQmTitle.textContent = "🎯 Opponent Found!";
    if (mpQmSubtitle) mpQmSubtitle.textContent = `Matched with ${oppName}. Starting your duel now...`;
    if (mpQmStatus) mpQmStatus.textContent = "Live match confirmed!";
    if (mpQmTimer) mpQmTimer.textContent = "Ready";
    quickMatchState.launchId = window.setTimeout(() => {
      quickMatchState.launchId = null;
      // Cancel/restart must invalidate this pending launch too.
      if (quickMatchState.searchId !== searchId || !quickMatchState.paired) return;
      quickMatchState.searchId = null;
      quickMatchState.pendingOffer = null;
      quickMatchState.paired = false;
      roomChatLog.length = 0;
      latestRoomPlayers = [];
      Realtime.joinRoom(offer.roomCode, {
        name: getSocialPlayerName(),
        isLoggedIn: isPlayerLoggedIn(),
        userId: getSocialUserId(),
        duelIntroVersion: DUEL_INTRO_VERSION,
        score: 0,
        roundIndex: 0,
        lastSolveText: "Playing",
        finished: false,
      });
      setChatScope("room");
      beginMultiplayerMatch(offer.matchPayload);
      // A peer can accept just before the deadline and lose the final
      // commit packet. Verify that the genuine peer also enters the duel;
      // only a previously confirmed human match receives this short grace.
      const run = mpRun;
      if (run && !run.isBotPractice) {
        run.expectedQuickOpponent = otherTabId;
        run.quickOpponentConfirmed = false;
        run.quickJoinGraceTimerId = window.setTimeout(() => {
          if (mpRun !== run || run.matchFinished || run.quickOpponentConfirmed) return;
          run.quickJoinGraceTimerId = null;
          stopTimedQuestionClock();
          clearMpRoundTimers();
          beginLocalBotMatch(fallbackMode);
        }, Math.max(4000, searchDeadline - Date.now()));
      }
    }, 350);
  }

  function beginLocalBotMatch(mode) {
    // No room is created. This is a local opponent, not another online player; its results
    // use the explicit bot result RPC rather than a fake human identity.
    if (Realtime?.getRoomCode()) Realtime.leaveRoom();
    latestRoomPlayers = [];
    roomChatLog.length = 0;
    setChatScope("global");
    beginMultiplayerMatch({
      ...buildMatchStartPayload({ duelMode: mode }),
      functionKey: "__RANDOM__",
      isQuickMatch: true,
      introVersion: DUEL_INTRO_VERSION,
      introSentAt: Date.now(),
      introStartAt: Date.now() + DUEL_INTRO_MS,
      matchId: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    }, true);
  }

  function joinMultiplayerRoom(code) {
    if (!Realtime) return;
    stopQuickMatchTimers();
    quickMatchState.active = false;
    quickMatchState.paired = false;
    quickMatchState.offerSentForTab = null;
    quickMatchState.pendingOffer = null;
    quickMatchState.searchId = null;
    roomChatLog.length = 0;
    const joined = Realtime.joinRoom(code, {
      name: getSocialPlayerName(),
      isLoggedIn: isPlayerLoggedIn(),
      userId: getSocialUserId(),
      duelIntroVersion: DUEL_INTRO_VERSION,
      score: 0,
      roundIndex: 0,
      lastSolveText: "",
      finished: false,
    });
    if (mpRoomCodeDisplay) mpRoomCodeDisplay.textContent = joined;
    if (mpRoomStatusEl) {
      mpRoomStatusEl.textContent = `Joined room ${joined}. Waiting for match start...`;
    }
    setChatScope("room");
    showMpOverlayView("room");
    syncRealtimeUser();
  }

  function updateMpClockDisplay() {
    if (!mpRun || !timedClockEl) return;
    const elapsedSec = Math.max(0, (Date.now() - mpRun.questionStartMs) / 1000);
    timedClockEl.textContent = `${elapsedSec.toFixed(1)}s`;
    if (timedBonusPreviewEl) {
      timedBonusPreviewEl.textContent = `+${computeTimedSpeedBonus(elapsedSec)}`;
    }
    if (!mpRun.isBotPractice && Realtime && Date.now() - mpRun.lastStatePublishMs >= 4000 &&
        (latestRoomPlayers.length < 2 || latestRoomPlayers.some(p => p.tabId !== Realtime.getTabId() &&
          (p.duelMatchId !== mpRun.matchId || p.duelRound < mpRun.round)))) {
      publishDuelState();
    }
  }

  function startMpQuestionClock() {
    stopTimedQuestionClock();
    if (!mpRun) return;
    mpRun.questionStartMs = Date.now();
    updateMpClockDisplay();
    syncBackgroundMusic();
    mpRun.intervalId = window.setInterval(updateMpClockDisplay, 100);
  }

  const mpRoundReview = document.getElementById("mp-round-review");
  const ROUND_REVIEW_MS = 5000;

  function hideRoundReview() {
    if (mpRoundReview) mpRoundReview.hidden = true;
    if (mpRun) {
      mpRun.roundReviewActive = false;
      mpRun.roundReviewSignature = null;
    }
  }

  function renderRoundReview(run, endMatch, duration, startedAt) {
    if (!mpRoundReview || mpRun !== run) return;
    const localId = localDuelTabId();
    const winner = run.roundWinner;
    const name = String(winner?.winnerName || "Opponent").slice(0, 40);
    const ownWin = winner?.winnerTabId === localId;
    const set = (id, text) => {const e = document.getElementById(id); if(e && e.textContent!==String(text))e.textContent=String(text);};
    set("mp-review-round", "ROUND " + (run.round + 1) + " / " + run.totalRounds + " · COMPLETE");
    set("mp-review-emblem", winner ? (ownWin ? "★" : "⚡") : "—");
    set("mp-review-title", winner ? (ownWin ? "You won!" : run.isBotPractice ? "Formula Fable Bot won!" : "Opponent won!") : "Round complete");
    set("mp-review-detail", winner ? (Number(winner.elapsedSec)||0).toFixed(1) + " seconds · " + (ownWin ? "Well played!" : name + " won this round. You've got the next one.") : "No winner this round.");
    const level = getCurrentLevel();
    set("mp-review-formula", level?.solution || winner?.formula || "Review the solution");
    mpRoundReview.dataset.outcome = ownWin ? "win" : "neutral";
    const rosterMap = new Map(getDuelPlayers().map(p => [p.tabId, p]));
    rosterMap.set(localId, {...rosterMap.get(localId),tabId:localId,name:getSocialPlayerName(),score:run.totalScore,roundWins:run.roundWins});
    if (winner && !rosterMap.has(winner.winnerTabId)) rosterMap.set(winner.winnerTabId,{tabId:winner.winnerTabId,name:winner.winnerName,score:null});
    const wins=new Map();for(const id of run.roundWinners.values())wins.set(id,(wins.get(id)||0)+1);
    const entries=[...rosterMap.values()].slice(0,8).map(p=>({id:p.tabId,name:String(p.name||"Player").slice(0,40),points:p.score==null?null:Math.max(0,Number(p.score)||0),wins:wins.get(p.tabId)||0,won:winner?.winnerTabId===p.tabId}));
    const signature=JSON.stringify(entries);
    if (signature!==run.roundReviewSignature) {
      run.roundReviewSignature=signature;
      const list=document.getElementById("mp-review-scores");
      if(list){list.replaceChildren();for(const item of entries){
        const row=document.createElement("div");row.className="mp-review-score"+(item.won?" mp-review-score--winner":"");
        const who=document.createElement("div");who.className="mp-review-player";const whoName=document.createElement("strong");whoName.textContent=item.id===localId?item.name+" (You)":item.name;who.append(whoName);
        if(item.won){const tag=document.createElement("small");tag.textContent="Round winner";who.append(tag)}
        const rounds=document.createElement("span");rounds.className="mp-review-wins";rounds.textContent=item.wins+"W";
        const score=document.createElement("strong");score.className="mp-review-points";score.textContent=item.points===null?"Syncing…":item.points.toLocaleString()+" pts";
        row.append(who,rounds,score);list.append(row);
      }}
    }
    set("mp-review-next-label",endMatch?"Final results in":"Next round starts in");
    const left=Math.max(0,duration-(Date.now()-startedAt));
    set("mp-review-countdown",Math.max(1,Math.ceil(left/1000)));
    const bar=document.getElementById("mp-review-progress");if(bar){bar.max=duration;bar.value=left}
    const justOpened=mpRoundReview.hidden;
    mpRoundReview.hidden=false;
    if (justOpened) {
      // Close the phone keyboard and announce the review once, not on every tick.
      const active=document.activeElement;
      if (active instanceof HTMLElement && active!==document.body && !mpRoundReview.contains(active)) active.blur();
      mpRoundReview.focus({preventScroll:true});
    }
  }

  function clearMpRoundTimers() {
    hideRoundReview();
    if (!mpRun) return;
    if (mpRun.advanceTimerId) {
      window.clearTimeout(mpRun.advanceTimerId);
      mpRun.advanceTimerId = null;
    }
    if (mpRun.countdownIntervalId) {
      window.clearInterval(mpRun.countdownIntervalId);
      mpRun.countdownIntervalId = null;
    }
  }

  // Keep the fast duel transport separate from rate-limited presence.
  // Each snapshot has a match ID and increasing sequence number, so lost
  // one-off events recover and stale deliveries cannot regress a round.
  function publishDuelState(extra = {}) {
    if (mpRun?.isBotPractice) {
      if (extra.lastSolveText) mpRun.localSolveText = extra.lastSolveText;
      renderMultiplayerLiveStandings();
      return;
    }
    if (!mpRun || !Realtime || !Realtime.getRoomCode()) return;
    mpRun.lastStatePublishMs = Date.now();
    const state = {
      tabId: Realtime.getTabId(),
      name: getSocialPlayerName(),
      isLoggedIn: isPlayerLoggedIn(),
      userId: getSocialUserId(),
      score: mpRun.totalScore,
      roundWins: mpRun.roundWins,
      roundIndex: mpRun.completedRounds,
      duelMode: mpRun.duelMode,
      duelIntroVersion: DUEL_INTRO_VERSION,
      duelMatchId: mpRun.matchId,
      duelSeq: ++mpRun.duelSeq,
      duelRound: mpRun.round,
      duelClaim: mpRun.roundWinner || mpRun.lastRoundClaim || null,
      duelRoundDone: mpRun.mySolvedRound || mpRun.iSkippedRound ||
        (mpRun.duelMode === "first_wins" && mpRun.roundClaimed),
      duelFinished: Boolean(mpRun.matchFinished),
      finished: Boolean(mpRun.matchFinished),
      lastSolveText: mpRun.lastPublishedState?.lastSolveText || "Playing",
      ...extra,
    };
    mpRun.lastPublishedState = state;
    receiveDuelState(state);
    Realtime.sendRoomBroadcast("duel_state", state);
    Realtime.updateRoomPresence(state);
    renderMultiplayerLiveStandings();
  }

  function reconcileDuelPresence() {
    if (!mpRun || mpRun.isBotPractice || mpRun.matchFinished || mpRun.introPending || !Realtime) return;
    const mine = Realtime.getTabId();
    const peers = latestRoomPlayers.filter(p =>
      p && p.tabId !== mine && p.duelMatchId === mpRun.matchId &&
      Number.isInteger(p.duelRound) && p.duelRound >= 0 && p.duelRound < mpRun.totalRounds
    );
    // Prefer the earliest claim for this round, including the claim retained
    // by a peer who already entered the following round.
    const claims = peers.map(p => p.duelClaim).filter(c =>
      c && c.matchId === mpRun.matchId && c.roundIndex === mpRun.round && c.winnerTabId
    );
    const best = claims.reduce(pickEarlierClaim, null);
    if (best) applyRoundWinnerClaim(best);

    // Recover the completion of a catch-up or skipped round if a broadcast
    // was missed, without letting a stale presence snapshot finish a new round.
    peers.forEach(p => {
      if (p.duelRound === mpRun.round && p.duelRoundDone) {
        mpRun.finishedTabs.add(p.tabId);
      }
    });
    if ((mpRun.roundClaimed || mpRun.iSkippedRound) &&
        everyoneFinishedOrSkippedCurrentRound() &&
        !mpRun.advanceTimerId) {
      scheduleRoundTransition(1200, mpRun.round + 1 >= mpRun.totalRounds || hasAnyoneClinched1v1());
    }

    const advanced = peers.filter(p => p.duelRound > mpRun.round || p.duelFinished)
      .sort((a, b) => Number(b.duelFinished) - Number(a.duelFinished) || b.duelRound - a.duelRound)[0];
    if (advanced) {
      completeOrAdvanceMultiplayerRound(
        advanced.duelFinished ? Math.max(mpRun.round + 1, advanced.duelRound + 1) : advanced.duelRound,
        Boolean(advanced.duelFinished)
      );
    }
  }

  function introRosterIdentity(players) {
    const byTab = new Map();
    for (const p of (Array.isArray(players) ? players : []).slice(0, 12)) {
      if (!p || typeof p.tabId !== "string" || p.tabId.length > 100 || byTab.has(p.tabId)) continue;
      const userId = typeof p.userId === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(p.userId) ? p.userId : null;
      byTab.set(p.tabId, {
        tabId: p.tabId,
        name: String(p.name || "Player").trim().slice(0, 32) || "Player",
        userId,
        isLoggedIn: Boolean(userId),
        duelIntroVersion: Number(p.duelIntroVersion) || 0,
      });
    }
    const me = localDuelTabId();
    byTab.set(me, {
      tabId: me,
      name: getSocialPlayerName(),
      userId: getSocialUserId(),
      isLoggedIn: isPlayerLoggedIn(),
      duelIntroVersion: DUEL_INTRO_VERSION,
    });
    return [...byTab.values()].slice(0, 8);
  }

  function introLevelData(completed, worldIndex) {
    const total = Math.max(1, getTotalLevelCount());
    const clear = Math.max(0, Math.min(total, Math.floor(Number(completed))));
    const world = Math.max(1, Math.min(WORLDS.length, Math.floor(Number(worldIndex)) + 1));
    if (!Number.isFinite(clear)) return { level:"Level unavailable", detail:"" };
    return {
      level: `Level ${Math.min(total, clear + 1)}`,
      detail: `${Number.isFinite(world) ? "World " + world + " · " : ""}${clear} challenges cleared`,
    };
  }

  function refreshDuelIntro(run, additions = []) {
    if (mpRun !== run || !run.introPending) return;
    if (!run.isBotPractice) {
      for (const p of introRosterIdentity(additions)) {
        const old = run.introPlayers.get(p.tabId);
        run.introPlayers.set(p.tabId, { ...old, ...p });
      }
    }
    const me = localDuelTabId();
    const self = {
      tabId: me,
      name: getSocialPlayerName(),
      userId: getSocialUserId(),
      isSelf: true,
      ...introLevelData(getTotalCompletedCount(), gameState.highestUnlockedWorldIndex),
    };
    const draw = () => {
      if (mpRun !== run || !run.introPending) return;
      const players = [{ ...self, ...(run.introProfileDetails.get(me) || {}) }];
      if (run.isBotPractice) {
        players.push({ name: BOT_DUEL_NAME.replace(/^🤖\s*/u, ""), isBot:true, level:"Standard difficulty",
          detail:"Computer opponent" });
      } else {
        for (const p of run.introPlayers.values()) {
          if (p.tabId === me || players.length >= 8) continue;
          players.push({
            ...p,
            level: p.userId ? "Level unavailable" : "Guest · level unavailable",
            detail: p.userId ? "" : "Guest player",
            ...(run.introProfileDetails.get(p.tabId) || {}),
          });
        }
      }
      const signature = JSON.stringify(players);
      if (signature === run.introDrawSignature) return;
      run.introDrawSignature = signature;
      window.FFDuelIntro?.render(mpIntroView, players, {
        rounds: run.totalRounds,
        modeLabel: run.duelMode === "bonus_race" ? "🏁 Bonus Race" : "⚡ First-Answer Wins",
      });
    };
    draw();
    // A public profile RPC is optional and never part of the start barrier.
    // Do not publish campaign level or any customization in room presence.
    const lookup = [{ ...self }, ...(!run.isBotPractice ? run.introPlayers.values() : [])];
    for (const p of lookup) {
      if (!CloudLB?.fetchPlayerPublicProfile || typeof p.userId !== "string" ||
          !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(p.userId) ||
          run.introLookups.has(p.tabId) || run.introLookups.size >= 8) continue;
      run.introLookups.add(p.tabId);
      Promise.resolve().then(() => CloudLB.fetchPlayerPublicProfile(p.userId)).then(result => {
        if (mpRun !== run || !run.introPending || !result?.ok || !result.profile) return;
        const profile = result.profile;
        const details = { customization: (p.tabId === me || profile.can_view_stats === true)
          ? profile.profile_customization || {} : {} };
        if (p.tabId !== me) {
          if (profile.can_view_stats === true && typeof profile.progress_summary?.completed_levels_count === "number" &&
              Number.isFinite(profile.progress_summary.completed_levels_count)) {
            Object.assign(details, introLevelData(profile.progress_summary.completed_levels_count,
              profile.progress_summary.highest_unlocked_world_index));
          } else if (profile.can_view_stats === false) {
            details.level = "Level private";
            details.detail = "Profile stats hidden";
          }
        }
        run.introProfileDetails.set(p.tabId, details);
        draw();
      }).catch(() => {});
    }
  }

  function clearDuelIntro(run = mpRun) {
    if (!run) return;
    if (run.introTimerId) window.clearTimeout(run.introTimerId);
    if (run.introTickId) window.clearInterval(run.introTickId);
    run.introTimerId = null;
    run.introTickId = null;
    run.introPending = false;
  }

  function beginDuelIntro(run, payload) {
    // Older cached clients ignore this field. Only advertise a synchronized
    // start when we know both/all human players support the same intro.
    if (!run.isBotPractice && payload.introVersion !== DUEL_INTRO_VERSION) return false;
    const now = Date.now();
    const proposed = Number(payload.introStartAt);
    const sentAt = Number(payload.introSentAt);
    const believableClock = Number.isFinite(sentAt) && Math.abs(now - sentAt) <= 60000;
    const remaining = run.isBotPractice ? DUEL_INTRO_MS :
      (believableClock && Number.isFinite(proposed) && proposed >= sentAt
        ? Math.max(0, Math.min(DUEL_INTRO_MS + 1500, proposed - now)) : DUEL_INTRO_MS);
    if (remaining < 100 && !run.isBotPractice) return false;
    run.introPending = true;
    run.introDeadline = now + remaining;
    run.introOpenedAt = now;
    currentMode = "multiplayer";
    showMpOverlayView("intro");
    refreshDuelIntro(run, [
      ...(Array.isArray(payload.introParticipants) ? payload.introParticipants : []),
      ...latestRoomPlayers,
    ]);
    playSound("playDuelReady");
    const tick = () => {
      if (mpRun !== run || !run.introPending || !mpIntroCountdown) return;
      const value = String(Math.max(1, Math.ceil((run.introDeadline - Date.now()) / 1000)));
      if (mpIntroCountdown.textContent !== value) mpIntroCountdown.textContent = value;
    };
    tick();
    run.introTickId = window.setInterval(tick, 200);
    // Publish a lightweight ready snapshot even before round 1, so quick
    // matching detects a genuine opponent without waiting for throttled presence.
    publishDuelState({ lastSolveText:"Ready" });
    syncRealtimeUser();
    run.introTimerId = window.setTimeout(() => {
      if (mpRun !== run || !run.introPending) return;
      clearDuelIntro(run);
      if (mpOverlay) mpOverlay.hidden = true;
      loadCurrentMultiplayerRound();
      syncRealtimeUser();
      for (const event of run.introDeferredEvents.splice(0)) handleDuelRoundEvent(event.name, event.payload);
      reconcileDuelPresence();
    }, remaining);
    return true;
  }

  function clearQuickJoinGrace(run = mpRun) {
    if (run?.quickJoinGraceTimerId) {
      window.clearTimeout(run.quickJoinGraceTimerId);
      run.quickJoinGraceTimerId = null;
    }
  }

  function confirmQuickOpponent(playerTabId) {
    if (mpRun && !mpRun.isBotPractice && mpRun.expectedQuickOpponent === playerTabId) {
      mpRun.quickOpponentConfirmed = true;
      clearQuickJoinGrace();
    }
  }

  function clearBotRoundTimer() {
    if (mpRun?.botTimerId) {
      window.clearTimeout(mpRun.botTimerId);
      mpRun.botTimerId = null;
    }
  }

  function scheduleBotAnswer() {
    const run = mpRun;
    if (!run?.isBotPractice || run.matchFinished) return;
    clearBotRoundTimer();
    const round = run.round;
    const scenario = getCurrentLevel();
    // The fallback bot should be approachable on a phone, while remaining
    // competitive. Give learners 30–40s to read, think and type; lengthier
    // formulas get up to another 15s. Human duels and scoring are unaffected.
    const formulaLength = String(scenario?.solution || "").length;
    const complexityMs = Math.min(15000, Math.max(0, formulaLength - 18) * 500);
    const thinkMs = 30000 + complexityMs + Math.floor(Math.random() * 10000);
    run.botTimerId = window.setTimeout(() => {
      if (mpRun !== run || run.matchFinished || run.round !== round || run.botRoundDone) return;
      run.botTimerId = null;
      if (run.duelMode === "first_wins" && run.roundClaimed) return;
      const elapsedSec = Math.max(0.1, (Date.now() - run.questionStartMs) / 1000);
      const catchup = run.duelMode === "bonus_race" && run.roundClaimed;
      const speedMax = Number(remoteConfig.rules?.maxSpeedBonus);
      const speedDecay = Number(remoteConfig.rules?.speedDecayPerSec);
      const speedBonus = Math.max(0, Math.round(
        (Number.isFinite(speedMax) && speedMax >= 0 ? speedMax : 50) -
        elapsedSec * (Number.isFinite(speedDecay) && speedDecay >= 0 ? speedDecay : 1.5)));
      const earned = catchup ? Math.round(getBaseLevelPoints() * 0.5)
        : getBaseLevelPoints() + speedBonus + (run.duelMode === "bonus_race" ? 50 : 0);
      run.botRoundDone = true;
      run.botScore += earned;
      run.botSolveText = catchup ? `+${earned} catch-up` : `Solved · +${earned}`;
      run.finishedTabs.add(BOT_DUEL_TAB_ID);
      if (!catchup) {
        run.botWins += 1;
        applyRoundWinnerClaim({
          matchId: run.matchId,
          roundIndex: round,
          winnerTabId: BOT_DUEL_TAB_ID,
          winnerName: BOT_DUEL_NAME,
          elapsedSec,
          formula: scenario?.solution || "",
        });
      } else if (everyoneFinishedOrSkippedCurrentRound()) {
        scheduleRoundTransition(1200, round + 1 >= run.totalRounds);
      }
      renderMultiplayerLiveStandings();
    }, thinkMs);
  }

  function loadCurrentMultiplayerRound() {
    if (!mpRun || mpRun.round >= mpRun.items.length) return;
    clearMpRoundTimers();
    clearBotRoundTimer();
    if (mpRun.isBotPractice) {
      mpRun.botRoundDone = false;
      mpRun.botSolveText = "Thinking…";
      mpRun.localSolveText = "Playing";
    }
    mpRun.roundClaimed = false;
    mpRun.roundWinner = null;
    mpRun.mySolvedRound = false;
    mpRun.iSkippedRound = false;
    mpRun.skippedTabs = new Set();
    mpRun.finishedTabs = new Set();
    mpRun.pendingRoundEarned = 0;
    const sc = mpRun.items[mpRun.round];
    if (sc.expectedAnswer === undefined) {
      sc.expectedAnswer = evaluateScenarioWithHyperFormula(sc);
    }
    const modeTag = mpRun.duelMode === "bonus_race" ? "🏁 Bonus Race" : "⚡ First-Answer";
    const badge = `${modeTag} · ${mpRun.round + 1}/${mpRun.totalRounds} · ${sc.fnName || "Formula"}${mpRun.isBotPractice ? " · Bot Duel" : ""}`;
    const promptNote =
      mpRun.duelMode === "bonus_race"
        ? `Bonus Race! First to solve ${sc.targetCell} wins the round (+50 bonus) & starts a 5s catch-up timer.`
        : `First to solve ${sc.targetCell} wins Round ${mpRun.round + 1} immediately!`;
    loadChallengeIntoWorkspace("multiplayer", sc, badge, promptNote);
    renderMultiplayerLiveStandings();
    startMpQuestionClock();
    publishDuelState({ lastSolveText: "Playing" });
    scheduleBotAnswer();
  }

  function beginMultiplayerMatch(payload, isBotPractice = false) {
    if (!payload || !Number.isFinite(payload.seed)) return;
    const matchId = payload.matchId || String(payload.seed);
    if (mpRun && mpRun.matchId === matchId) return;
    const totalRounds = Number(payload.totalRounds) || 5;
    const functionKey = payload.functionKey || "__RANDOM__";
    const duelMode = payload.duelMode === "bonus_race" ? "bonus_race" : "first_wins";
    const items = buildSeededMultiplayerItems(payload.seed, totalRounds, functionKey);
    if (!items.length) return;
    window.FFAnalytics?.feature(isBotPractice?'duel_bot_start':'duel_human_start');

    if (mpRun) {
      clearMpRoundTimers();
      clearBotRoundTimer();
      clearQuickJoinGrace();
      clearDuelIntro();
    }
    duelStateSnapshots.clear();
    mpRun = {
      roomCode: isBotPractice ? "BOT DUEL" : (Realtime && Realtime.getRoomCode && Realtime.getRoomCode()) || "ARENA",
      isBotPractice,
      roundReviewEnabled: isBotPractice || payload.introVersion === DUEL_INTRO_VERSION,
      roundReviewActive: false,
      roundReviewSignature: null,
      expectedQuickOpponent: null,
      quickOpponentConfirmed: false,
      quickJoinGraceTimerId: null,
      introPending: false,
      introTimerId: null,
      introTickId: null,
      introPlayers: new Map(),
      introLookups: new Set(),
      introProfileDetails: new Map(),
      introDrawSignature: null,
      introDeferredEvents: [],
      botTimerId: null,
      botRoundDone: false,
      botScore: 0,
      botWins: 0,
      botSolveText: "Thinking…",
      localSolveText: "Playing",
      matchId,
      functionKey,
      duelMode,
      isQuickMatch: Boolean(payload.isQuickMatch),
      round: 0,
      totalRounds: items.length,
      completedRounds: 0,
      items,
      roundWins: 0,
      totalScore: 0,
      totalTimeSec: 0,
      streak: 0,
      questionStartMs: Date.now(),
      intervalId: null,
      roundClaimed: false,
      roundWinner: null,
      mySolvedRound: false,
      iSkippedRound: false,
      skippedTabs: new Set(),
      finishedTabs: new Set(),
      pendingRoundEarned: 0,
      resultsCelebrated: false,
      matchFinished: false,
      roundWinners: new Map(),
      lastDuelRecordSignature: null,
      botRecordState: null,
      botRecordAttempts: 0,
      botAccountId: isBotPractice ? getSocialUserId() : null,
      lastRoundClaim: null,
      lastStatePublishMs: 0,
      duelSeq: 0,
      lastPublishedState: null,
      advanceTimerId: null,
      countdownIntervalId: null,
    };

    if (beginDuelIntro(mpRun, payload)) return;
    if (mpOverlay) mpOverlay.hidden = true;
    loadCurrentMultiplayerRound();
    syncRealtimeUser();
  }

  function botDuelRecordSubtitle(run) {
    const base = "Duel against Formula Fable Bot. Results count toward your duel stats and badges.";
    if (!getSocialUserId()) return "Duel against Formula Fable Bot. Sign in before playing to save account duel stats.";
    if (run?.botRecordState === "saved") return base + " Result saved.";
    if (run?.botRecordState === "failed") return base + " Result could not sync.";
    if (run?.botRecordState === "pending") return base + " Saving result…";
    return base;
  }

  function maybeRecordBotDuelResult(run) {
    if (!CloudLB?.recordBotDuelMatch || run.botRecordState === "saved" ||
        run.botRecordState === "pending" || run.botRecordAttempts >= 3) return;
    run.botRecordState = "pending";
    run.botRecordAttempts += 1;
    if (mpRun === run && mpModalSubtitle) mpModalSubtitle.textContent = botDuelRecordSubtitle(run);
    const updateResult = result => {
      run.botRecordState = result?.ok ? "saved" : "failed";
      if (result?.permanent) run.botRecordAttempts = 3;
      if (mpRun === run && mpModalSubtitle) mpModalSubtitle.textContent = botDuelRecordSubtitle(run);
      // Same authenticated player and match ID: retries cannot count a
      // second result. Avoid retrying indefinitely or after logout.
      if (!result?.ok && !result?.permanent && run.botRecordAttempts < 3 && getSocialUserId() === run.botAccountId) {
        window.setTimeout(() => {
          if (getSocialUserId() === run.botAccountId) maybeRecordBotDuelResult(run);
        }, run.botRecordAttempts === 1 ? 2000 : 5000);
      }
    };
    Promise.resolve(CloudLB.recordBotDuelMatch({
      matchId: run.matchId,
      myScore: run.totalScore,
      botScore: run.botScore,
      myWins: run.roundWins,
      botWins: run.botWins,
      roundsCount: run.totalRounds,
      duelMode: run.duelMode,
      functionKey: run.functionKey,
    })).then(updateResult).catch(() => updateResult({ok:false}));
  }

  function maybeRecordCompletedDuelResult() {
    const myUserId = getSocialUserId();
    if (!mpRun || !mpRun.matchFinished || !myUserId || !CloudLB) return;
    if (mpRun.isBotPractice) {
      // Like live matches, account history requires a signed-in account.
      // Never retroactively save a guest match to another account.
      if (mpRun.botAccountId === myUserId) maybeRecordBotDuelResult(mpRun);
      return;
    }
    if (!CloudLB.recordDuelMatch) return;
    if (latestRoomPlayers.length > 2) return;
    const otherSignedIn = [];
    const seenIds = new Set();
    latestRoomPlayers.forEach((p) => {
      if (p && p.userId && p.userId !== myUserId && !seenIds.has(p.userId) &&
          (!p.duelMatchId || p.duelMatchId === mpRun.matchId)) {
        seenIds.add(p.userId);
        otherSignedIn.push(p);
      }
    });
    if (otherSignedIn.length !== 1) return;
    const opp = otherSignedIn[0];
    const run = mpRun;
    const oppFinished = Boolean(opp.duelMatchId ? opp.duelFinished : opp.finished);
    const oppScore = Number(opp.score) || 0;
    const signature = JSON.stringify([opp.userId, run.totalScore, oppScore, oppFinished]);
    if (run.lastDuelRecordSignature === signature) return;
    run.lastDuelRecordSignature = signature;
    // The database upserts by participant pair, room and match ID. A new
    // final peer snapshot can update the same row, not count another duel.
    Promise.resolve(CloudLB.recordDuelMatch({
      opponentId: opp.userId,
      roomCode: run.roomCode,
      matchId: run.matchId,
      myScore: run.totalScore,
      oppScore,
      oppFinished,
      roundsCount: run.totalRounds,
      functionKey: run.functionKey,
    })).then(result => {
      if ((!result || !result.ok) && run.lastDuelRecordSignature === signature) {
        run.lastDuelRecordSignature = null;
      }
    }).catch(() => {
      if (run.lastDuelRecordSignature === signature) run.lastDuelRecordSignature = null;
    });
  }

  function showMultiplayerResults() {
    clearMpRoundTimers();
    const myTabId = localDuelTabId();
    const players = getDuelPlayers();
    const baseRoster = players.length
      ? players
      : [
          {
            tabId: myTabId,
            userId: getSocialUserId(),
            name: getSocialPlayerName(),
            score: mpRun ? mpRun.totalScore : 0,
            roundWins: mpRun ? mpRun.roundWins : 0,
            finished: true,
          },
        ];
    const roster = baseRoster.map((p) => {
      const isMe = (p.tabId && p.tabId === myTabId) || (p.key && p.key === myTabId);
      if (isMe && mpRun) {
        return {
          ...p,
          score: Math.max(Number(p.score) || 0, Number(mpRun.totalScore) || 0),
          roundWins: Math.max(Number(p.roundWins) || 0, Number(mpRun.roundWins) || 0),
          finished: true,
        };
      }
      return { ...p };
    });
    roster.sort(
      (a, b) =>
        (Number(b.roundWins) || 0) - (Number(a.roundWins) || 0) ||
        (Number(b.score) || 0) - (Number(a.score) || 0)
    );

    const winner = roster[0] || null;
    const runnerUp = roster.length > 1 ? roster[1] : null;
    const myEntry =
      roster.find((p) => (p.tabId && p.tabId === myTabId) || (p.key && p.key === myTabId)) || winner;
    const isTie = Boolean(
      winner &&
        runnerUp &&
        (Number(winner.roundWins) || 0) === (Number(runnerUp.roundWins) || 0) &&
        (Number(winner.score) || 0) === (Number(runnerUp.score) || 0)
    );
    const winnerIsMe = Boolean(
      winner && ((winner.tabId && winner.tabId === myTabId) || (winner.key && winner.key === myTabId))
    );

    if(mpRun?.matchFinished){const mode=mpRun.isBotPractice?'bot':'human';window.FFAnalytics?.feature('duel_'+mode+'_end');if(winnerIsMe&&!isTie)window.FFAnalytics?.feature('duel_'+mode+'_win');}
    if (mpPodiumList) {
      mpPodiumList.innerHTML = "";
      roster.forEach((p, idx) => {
        const isMe = (p.tabId && p.tabId === myTabId) || (p.key && p.key === myTabId);
        const row = document.createElement("div");
        row.className = `mp-roster-row${isMe ? " mp-roster-row--you" : ""}`;
        const medal = isTie && idx <= 1 ? "🤝" : idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
        const left = createPlayerNameEl(
          `${medal} ${p.name || "Player"}${isMe ? " (You)" : ""}`,
          p.userId || (isMe ? getSocialUserId() : null)
        );
        const right = document.createElement("strong");
        right.textContent = `${Number(p.roundWins) || 0}W · ${Number(p.score) || 0} pts`;
        row.append(left, right);
        mpPodiumList.appendChild(row);
      });
    }

    showMpOverlayView("results");

    let bannerVariant = "win";
    let emoji = "🏆";
    let titleText = "You won the match!";
    let modalTitleText = "🏆 Victory!";
    let modalSubText = "Victory! Challenge your opponent again or return to the lobby.";
    let detailText = "";

    if (isTie) {
      bannerVariant = "tie";
      emoji = "🤝";
      titleText = "Match Tied!";
      modalTitleText = "🤝 It's a Tie!";
      modalSubText = "Dead heat! Play Again to break the tie.";
      detailText = `${winner.name || "Player"} & ${runnerUp.name || "Opponent"} both finished with ${Number(winner.roundWins) || 0}W · ${Number(winner.score) || 0} pts.`;
    } else if (winnerIsMe && winner) {
      if (runnerUp && !mpRun?.resultsCelebrated) window.dispatchEvent(new Event("ff:win"));
      bannerVariant = "win";
      emoji = "🏆";
      titleText = "You won the match!";
      modalTitleText = "🏆 Victory!";
      modalSubText = runnerUp
        ? "Victory! Challenge your opponent again or return to the lobby."
        : "Solo duel run complete! Invite a friend to race head-to-head.";
      detailText = runnerUp
        ? `${Number(winner.roundWins) || 0}W · ${Number(winner.score) || 0} pts — Defeated ${runnerUp.name || "Opponent"} (${Number(runnerUp.roundWins) || 0}W · ${Number(runnerUp.score) || 0} pts).`
        : `Finished with ${Number(winner.roundWins) || 0}W · ${Number(winner.score) || 0} pts.`;
    } else if (winner) {
      const winnerName = winner.name || "Opponent";
      bannerVariant = "loss";
      emoji = "🥇";
      titleText = "Opponent won!";
      modalTitleText = "🏁 Match complete";
      modalSubText = `${winnerName} took this duel — hit Play Again for a rematch!`;
      detailText = `${winnerName}: ${Number(winner.roundWins) || 0}W · ${Number(winner.score) || 0} pts vs. You: ${Number(myEntry && myEntry.roundWins) || 0}W · ${Number(myEntry && myEntry.score) || 0} pts.`;
    }

    if (mpRun?.isBotPractice) {
      modalSubText = botDuelRecordSubtitle(mpRun);
    }
    if (mpRun?.rematchRequested && !mpRun.isBotPractice) modalSubText += " Waiting for the other players to choose Play Again.";
    if (mpPlayAgainBtn) mpPlayAgainBtn.textContent = mpRun?.isBotPractice ? "Play Bot Again" : mpRun?.rematchRequested ? "Waiting · tap to retry" : "Play Again";
    if (mpModalTitle) mpModalTitle.textContent = modalTitleText;
    if (mpModalSubtitle) mpModalSubtitle.textContent = modalSubText;
    if (mpWinnerBanner) {
      mpWinnerBanner.className = `mp-winner-banner mp-winner-banner--${bannerVariant}`;
      mpWinnerBanner.hidden = false;
    }
    if (mpWinnerEmoji) mpWinnerEmoji.textContent = emoji;
    if (mpWinnerTitle) mpWinnerTitle.textContent = titleText;
    if (mpWinnerDetail) mpWinnerDetail.textContent = detailText;

    if (mpRun && !mpRun.resultsCelebrated) {
      mpRun.resultsCelebrated = true;
      const medals = evaluateBadges({
        opponent: Boolean(runnerUp),
        win: winnerIsMe && !isTie,
        rounds: mpRun.roundWins,
        total: mpRun.totalRounds
      });
      if (medals.length) {
        saveState();
        celebrateBadges(medals);
      }
      playSound(!isTie && winnerIsMe ? "playDuelWin" : "playDuelEnd");
    }
    maybeRecordCompletedDuelResult();
  }

  function pickEarlierClaim(a, b) {
    if (!a) return b;
    if (!b) return a;
    const tA = Number(a.elapsedSec) || 0;
    const tB = Number(b.elapsedSec) || 0;
    if (tA !== tB) return tA < tB ? a : b;
    return String(a.winnerTabId || "").localeCompare(String(b.winnerTabId || "")) <= 0 ? a : b;
  }

  function hasAnyoneClinched1v1() {
    if (!mpRun || mpRun.duelMode !== "first_wins") return false;
    if (getDuelPlayers().length !== 2) return false;
    const neededWins = Math.floor(mpRun.totalRounds / 2) + 1;
    // Count accepted winners for this match, never stale roster totals.
    const wins = new Map();
    for (const tabId of mpRun.roundWinners.values()) {
      wins.set(tabId, (wins.get(tabId) || 0) + 1);
    }
    return [...wins.values()].some(count => count >= neededWins);
  }

  function completeOrAdvanceMultiplayerRound(nextRound, endMatch = false) {
    if (!mpRun || mpRun.matchFinished || !Number.isInteger(nextRound) ||
        nextRound <= mpRun.round || nextRound > mpRun.totalRounds) return;
    clearMpRoundTimers();
    clearBotRoundTimer();
    if (mpRun.roundWinner) mpRun.lastRoundClaim = mpRun.roundWinner;
    mpRun.completedRounds = Math.max(mpRun.completedRounds, nextRound);
    if (endMatch || nextRound >= mpRun.totalRounds) {
      mpRun.matchFinished = true;
      stopTimedQuestionClock();
      const run = mpRun;
      const finalState = { roundIndex: run.totalRounds, lastSolveText: "Done", totalTimeSec: run.totalTimeSec };
      publishDuelState(finalState);
      // Final results stop the round clock, so allow a few bounded retries
      // if an opponent has not received the terminal snapshot yet.
      if (!run.isBotPractice) [2000, 5000, 10000].forEach(delay => window.setTimeout(() => {
        if (mpRun === run && run.matchFinished &&
            (!latestRoomPlayers.some(p => p.tabId !== Realtime.getTabId()) ||
             latestRoomPlayers.some(p => p.tabId !== Realtime.getTabId() &&
               (p.duelMatchId !== run.matchId || !p.duelFinished)))) {
          publishDuelState(finalState);
        }
      }, delay));
      showMultiplayerResults();
      return;
    }
    mpRun.round = nextRound;
    loadCurrentMultiplayerRound();
  }

  function broadcastRoundAdvance(nextRound, endMatch) {
    if (!mpRun || mpRun.matchFinished || nextRound !== mpRun.round + 1) return;
    if (!mpRun.isBotPractice && Realtime && Realtime.getRoomCode()) {
      Realtime.sendRoomBroadcast("duel_advance_round", {
        matchId: mpRun.matchId,
        nextRound,
        endMatch: Boolean(endMatch),
        claim: mpRun.roundWinner || null,
      });
    }
    completeOrAdvanceMultiplayerRound(nextRound, Boolean(endMatch));
  }

  function scheduleRoundTransition(delayMs, endMatch = false, countdownBannerPrefix = "") {
    if (!mpRun) return;
    const run = mpRun;
    // Bonus Race still allows a fair five-second catch-up window. Reveal the
    // answer and start the review only after that window ends or everyone finishes.
    const catchupOpen = run.roundReviewEnabled && run.duelMode === "bonus_race" &&
      run.roundClaimed && delayMs >= 5000 && !everyoneFinishedOrSkippedCurrentRound();
    if (run.roundReviewEnabled && run.roundReviewActive) {
      // Self echoes, presence reconciliation and duplicate catch-up events
      // must never restart the visible countdown.
      run.reviewEndMatch = endMatch;
      renderRoundReview(run, endMatch, run.reviewDuration, run.reviewStartedAt);
      return;
    }
    clearMpRoundTimers();
    if (run.roundReviewEnabled && !catchupOpen) {
      stopTimedQuestionClock();
      clearBotRoundTimer();
      levelFinished = true;
      solutionShown = true;
      hideMistakeTutor();
      const duration = ROUND_REVIEW_MS + (run.isBotPractice ? 0 : 500);
      run.roundReviewActive = true;
      run.reviewDuration = duration;
      run.reviewEndMatch = endMatch;
      run.reviewStartedAt = Date.now();
      const round = run.round;
      const finish = () => {
        if (mpRun !== run || run.matchFinished || run.round !== round) return;
        broadcastRoundAdvance(round + 1, run.reviewEndMatch);
      };
      renderRoundReview(run, endMatch, duration, run.reviewStartedAt);
      run.countdownIntervalId = window.setInterval(() => {
        if (mpRun === run && run.round === round) renderRoundReview(run,run.reviewEndMatch,duration,run.reviewStartedAt);
      },250);
      run.advanceTimerId = window.setTimeout(finish,duration);
      return;
    }
    const targetNextRound = mpRun.round + 1;
    const currentMatchId = mpRun.matchId;
    const startedAt = Date.now();

    const detailTarget = feedbackBox && typeof feedbackBox.querySelector === "function"
      ? feedbackBox.querySelector(".feedback-detail")
      : null;
    if (countdownBannerPrefix && detailTarget) {
      const updateTick = () => {
        if (!mpRun || mpRun.matchId !== currentMatchId) return;
        const leftSec = Math.max(1, Math.ceil((delayMs - (Date.now() - startedAt)) / 1000));
        detailTarget.textContent = `${countdownBannerPrefix} (${leftSec}s)`;
      };
      updateTick();
      mpRun.countdownIntervalId = window.setInterval(updateTick, 500);
    }

    mpRun.advanceTimerId = window.setTimeout(() => {
      if (!mpRun || mpRun.matchId !== currentMatchId || targetNextRound !== mpRun.round + 1) return;
      if (catchupOpen && mpRun === run) {
        // The catch-up timer has expired. Only now display the answer.
        clearMpRoundTimers();
        scheduleRoundTransition(1200, endMatch);
      } else broadcastRoundAdvance(targetNextRound, endMatch);
    }, Math.max(400, delayMs));
  }

  function everyoneFinishedOrSkippedCurrentRound() {
    const players = getDuelPlayers();
    if (!mpRun || !players.length) return true;
    return players.every(
      (p) => !p || !p.tabId || mpRun.finishedTabs.has(p.tabId) || mpRun.skippedTabs.has(p.tabId)
    );
  }

  function applyRoundWinnerClaim(claim) {
    if (!mpRun || mpRun.matchFinished || !claim || !claim.winnerTabId ||
        claim.matchId !== mpRun.matchId || claim.roundIndex !== mpRun.round) return;
    const myTabId = localDuelTabId();
    const level = getCurrentLevel();

    if (mpRun.roundWinner) {
      // Self-echoes and presence replays must not restart the round timer.
      if (claim.winnerTabId === mpRun.roundWinner.winnerTabId &&
          Number(claim.elapsedSec) === Number(mpRun.roundWinner.elapsedSec)) return;
      const best = pickEarlierClaim(claim, mpRun.roundWinner);
      if (best !== claim) return;
      if (mpRun.roundWinner.winnerTabId === myTabId && claim.winnerTabId !== myTabId) {
        mpRun.roundWins = Math.max(0, mpRun.roundWins - 1);
        mpRun.totalScore = Math.max(0, mpRun.totalScore - (mpRun.pendingRoundEarned || 0));
        mpRun.pendingRoundEarned = 0;
        mpRun.streak = 0;
      }
    }

    mpRun.roundClaimed = true;
    mpRun.roundWinner = claim;
    mpRun.roundWinners.set(mpRun.round, claim.winnerTabId);
    mpRun.finishedTabs.add(claim.winnerTabId);
    const iAmWinner = claim.winnerTabId === myTabId;

    if (mpRun.duelMode === "first_wins") {
      if (mpRun.isBotPractice && iAmWinner) {
        clearBotRoundTimer();
        mpRun.botRoundDone = true;
        mpRun.botSolveText = "Lost round";
        mpRun.finishedTabs.add(BOT_DUEL_TAB_ID);
      }
      stopTimedQuestionClock();
      levelFinished = true;
      solutionShown = true;
      hideMistakeTutor();

      if (!iAmWinner) {
        mpRun.streak = 0;
        mpRun.completedRounds = Math.max(mpRun.completedRounds, mpRun.round + 1);
        if (level && !level.interaction && level.solution && hfInstance) {
          try {
            const target = parseCellId(level.targetCell);
            setCellEngineValue(target.colIndex, target.rowIndex, level.solution);
            selectCell(target.colIndex, target.rowIndex, false);
          } catch {
            // Ignore preview errors
          }
        }
        playSound("playRoundLoss");
        setFeedback(
          `⚡ ${claim.winnerName || "Opponent"} answered first!`,
          "info",
          `Round ${mpRun.round + 1} won in ${(Number(claim.elapsedSec) || 0).toFixed(1)}s · Formula: ${claim.formula || (level && level.solution) || "Solved"}.`
        );
      }

      if (level && level.explanation) showExplanation(level.explanation);
      const matchEnded = mpRun.round + 1 >= mpRun.totalRounds || hasAnyoneClinched1v1();
      if (mpRun.isBotPractice || Realtime) {
        publishDuelState({
          name: getSocialPlayerName(),
          isLoggedIn: isPlayerLoggedIn(),
          userId: getSocialUserId(),
          score: mpRun.totalScore,
          roundWins: mpRun.roundWins,
          duelMode: mpRun.duelMode,
          roundIndex: mpRun.completedRounds,
          lastSolveText: iAmWinner
            ? `🏆 +${mpRun.pendingRoundEarned} (${(Number(claim.elapsedSec) || 0).toFixed(1)}s)`
            : `Beat by ${claim.winnerName || "Opp"}`,
          finished: false,
          totalTimeSec: mpRun.totalTimeSec,
        });
      }
      updateAssistControls();
      renderMultiplayerLiveStandings();
      showAdvanceButtons();
      scheduleRoundTransition(2200, matchEnded);
      return;
    }

    // bonus_race mode: first solver gets crown + 50 bonus; opponent gets 5s catch-up window
    publishDuelState();
    if (!iAmWinner && !mpRun.mySolvedRound && !mpRun.iSkippedRound) {
      setFeedback(
        `⚡ ${claim.winnerName || "Opponent"} solved first!`,
        "info",
        `Finish within 5s for catch-up points!`
      );
      if (everyoneFinishedOrSkippedCurrentRound()) {
        scheduleRoundTransition(1200, mpRun.round + 1 >= mpRun.totalRounds);
      } else {
        scheduleRoundTransition(
          5000,
          mpRun.round + 1 >= mpRun.totalRounds,
          `⚡ ${claim.winnerName || "Opponent"} finished first! Catch-up window closes`
        );
      }
      renderMultiplayerLiveStandings();
    } else if (iAmWinner) {
      if (everyoneFinishedOrSkippedCurrentRound()) {
        scheduleRoundTransition(1400, mpRun.round + 1 >= mpRun.totalRounds);
      } else {
        scheduleRoundTransition(5000, mpRun.round + 1 >= mpRun.totalRounds);
      }
    }
  }

  window.__finishMultiplayerRound = (isSolution, displayResult) => {
    if (!mpRun || mpRun.matchFinished) return;
    if (mpRun.mySolvedRound || (mpRun.duelMode === "first_wins" && mpRun.roundClaimed && !isSolution)) {
      return;
    }
    const myTabId = localDuelTabId();
    const level = getCurrentLevel();
    const elapsedSec = Math.max(0.1, Number(((Date.now() - mpRun.questionStartMs) / 1000).toFixed(1)));
    if (timedClockEl) timedClockEl.textContent = `${elapsedSec.toFixed(1)}s`;

    if (isSolution) {
      stopTimedQuestionClock();
      mpRun.iSkippedRound = true;
      mpRun.mySolvedRound = true;
      mpRun.streak = 0;
      mpRun.completedRounds += 1;
      mpRun.skippedTabs.add(myTabId);
      if (timedBonusPreviewEl) timedBonusPreviewEl.textContent = "+0";
      if (mpRun.isBotPractice || Realtime) {
        publishDuelState({
          name: getSocialPlayerName(),
          isLoggedIn: isPlayerLoggedIn(),
          userId: getSocialUserId(),
          score: mpRun.totalScore,
          roundWins: mpRun.roundWins,
          duelMode: mpRun.duelMode,
          roundIndex: mpRun.completedRounds,
          lastSolveText: "Skipped",
          finished: false,
          totalTimeSec: mpRun.totalTimeSec,
        });
        if (!mpRun.isBotPractice && Realtime?.getRoomCode()) {
          Realtime.sendRoomBroadcast("duel_round_skip", {
            matchId: mpRun.matchId,
            roundIndex: mpRun.round,
            tabId: myTabId,
            name: getSocialPlayerName(),
          });
        }
      }
      updateAssistControls();
      renderMultiplayerLiveStandings();
      setFeedback(`Solution: ${level.solution}`, "info", `0 pts awarded (${elapsedSec.toFixed(1)}s).`);
      if (level && level.explanation) showExplanation(level.explanation);
      showAdvanceButtons();
      if (everyoneFinishedOrSkippedCurrentRound()) {
        scheduleRoundTransition(1500, mpRun.round + 1 >= mpRun.totalRounds);
      }
      syncBackgroundMusic();
      return;
    }

    stopTimedQuestionClock();
    mpRun.mySolvedRound = true;
    mpRun.finishedTabs.add(myTabId);
    mpRun.totalTimeSec = Number((mpRun.totalTimeSec + elapsedSec).toFixed(1));
    mpRun.completedRounds += 1;

    const speedBonus = computeTimedSpeedBonus(elapsedSec);
    const isCatchup = mpRun.duelMode === "bonus_race" && mpRun.roundClaimed;
    const firstSolveBonus = mpRun.duelMode === "bonus_race" && !isCatchup ? 50 : 0;
    const basePts = isCatchup ? Math.round(getPotentialPoints() * 0.5) : getPotentialPoints();
    const earned = basePts + (isCatchup ? 0 : speedBonus) + firstSolveBonus;

    mpRun.pendingRoundEarned = earned;
    mpRun.totalScore += earned;
    if (!isCatchup) {
      mpRun.roundWins += 1;
      mpRun.streak += 1;
    } else {
      mpRun.streak = 0;
    }
    if (timedBonusPreviewEl) timedBonusPreviewEl.textContent = isCatchup ? "+0" : `+${speedBonus + firstSolveBonus}`;

    if (mpRun.duelMode === "first_wins" || !mpRun.roundClaimed) {
      const claim = {
        matchId: mpRun.matchId,
        roundIndex: mpRun.round,
        winnerTabId: myTabId,
        winnerUserId: getSocialUserId(),
        winnerName: getSocialPlayerName(),
        elapsedSec,
        formula: (level && level.solution) || "",
      };
      if (!mpRun.isBotPractice && Realtime && Realtime.getRoomCode()) {
        Realtime.sendRoomBroadcast("duel_round_claim", claim);
      }
      const matchEnded = mpRun.round + 1 >= mpRun.totalRounds || hasAnyoneClinched1v1();
      playSound("playSuccess");
      setFeedback(
        mpRun.duelMode === "bonus_race" ? `🏁 First Solved! (+${earned} pts)` : `🏆 Won Round ${mpRun.round + 1} First!`,
        "success",
        `${level.targetCell} = ${displayResult} in ${elapsedSec.toFixed(1)}s (+${basePts}${speedBonus ? ` + ${speedBonus} speed` : ""}${firstSolveBonus ? ` + ${firstSolveBonus} first bonus` : ""} = +${earned} pts).`
      );
      if (level && level.explanation) showExplanation(level.explanation);
      if ((mpRun.isBotPractice || Realtime) && mpRun.duelMode === "bonus_race") {
        publishDuelState({
          name: getSocialPlayerName(),
          isLoggedIn: isPlayerLoggedIn(),
          userId: getSocialUserId(),
          score: mpRun.totalScore,
          roundWins: mpRun.roundWins,
          duelMode: mpRun.duelMode,
          roundIndex: mpRun.completedRounds,
          lastSolveText: `🏁 +${earned} (${elapsedSec.toFixed(1)}s)`,
          finished: false,
          totalTimeSec: mpRun.totalTimeSec,
        });
      }
      updateAssistControls();
      renderMultiplayerLiveStandings();
      showAdvanceButtons();
      applyRoundWinnerClaim(claim);
    } else {
      // Bonus race catch-up finisher
      if (mpRun.isBotPractice || Realtime) {
        publishDuelState({
          name: getSocialPlayerName(),
          isLoggedIn: isPlayerLoggedIn(),
          userId: getSocialUserId(),
          score: mpRun.totalScore,
          roundWins: mpRun.roundWins,
          duelMode: mpRun.duelMode,
          roundIndex: mpRun.completedRounds,
          lastSolveText: `+${earned} catch-up`,
          finished: false,
          totalTimeSec: mpRun.totalTimeSec,
        });
        if (!mpRun.isBotPractice && Realtime?.getRoomCode()) {
          Realtime.sendRoomBroadcast("duel_round_catchup", {
            matchId: mpRun.matchId,
            roundIndex: mpRun.round,
            tabId: myTabId,
            name: getSocialPlayerName(),
            elapsedSec,
          });
        }
      }
      playSound("playSuccess");
      setFeedback(
        "Catch-up Solve!",
        "success",
        `${level.targetCell} = ${displayResult} in ${elapsedSec.toFixed(1)}s (+${earned} catch-up pts).`
      );
      if (level && level.explanation) showExplanation(level.explanation);
      updateAssistControls();
      renderMultiplayerLiveStandings();
      showAdvanceButtons();
      if (everyoneFinishedOrSkippedCurrentRound()) {
        scheduleRoundTransition(1200, mpRun.round + 1 >= mpRun.totalRounds);
      }
    }
    syncBackgroundMusic();
  };

  window.__cleanupMultiplayerDuel = () => {
    if(mpRun&&!mpRun.matchFinished)window.FFAnalytics?.feature(mpRun.isBotPractice?'duel_bot_abandon':'duel_human_abandon');
    stopTimedQuestionClock();
    stopQuickMatchTimers();
    clearMpRoundTimers();
    clearBotRoundTimer();
    clearQuickJoinGrace();
    clearDuelIntro();
    quickMatchState.active = false;
    quickMatchState.paired = false;
    quickMatchState.offerSentForTab = null;
    quickMatchState.pendingOffer = null;
    quickMatchState.searchId = null;
    if (mpQuitConfirmOverlay) mpQuitConfirmOverlay.hidden = true;
    if (mpOverlay) mpOverlay.hidden = true;
    const wasInRoom = Boolean(mpRun || (Realtime && Realtime.getRoomCode && Realtime.getRoomCode()));
    mpRun = null;
    duelStateSnapshots.clear();
    if (currentMode === "multiplayer") {
      currentMode = "campaign";
    }
    latestRoomPlayers = [];
    if (Realtime && Realtime.getRoomCode && Realtime.getRoomCode()) {
      Realtime.leaveRoom();
    }
    if (wasInRoom) {
      setChatScope("global");
      syncRealtimeUser();
    }
  };

  let mpQuitDestination = "map";
  function finishMultiplayerQuit(destination) {
    window.__cleanupMultiplayerDuel();
    if (destination === "home") {
      closeCelebration();
      switchScreen(startScreen);
    } else {
      openWorldMap();
    }
  }
  document.getElementById("mp-review-quit")?.addEventListener("click", () => requestMultiplayerQuit("map"));
  mpRoundReview?.addEventListener("keydown",event=>{
    if(event.key==="Tab"){event.preventDefault();document.getElementById("mp-review-quit")?.focus()}
  });
  function requestMultiplayerQuit(destination = "map") {
    mpQuitDestination = destination;
    if (mpQuitConfirmOverlay) {
      const text = document.getElementById("mp-quit-confirm-text");
      if (text) text.textContent = destination === "home"
        ? "Leave the current duel and return to Home?"
        : "Leave the current duel room and return to the World Map?";
      mpQuitConfirmOverlay.hidden = false;
      if (mpQuitCancelBtn && typeof mpQuitCancelBtn.focus === "function") mpQuitCancelBtn.focus();
      return;
    }
    finishMultiplayerQuit(destination);
  }
  window.__requestMultiplayerHome = () => requestMultiplayerQuit("home");
  if (mpQuitDuelBtn) {
    mpQuitDuelBtn.addEventListener("click", () => {
      playSound("playClick");
      requestMultiplayerQuit("map");
    });
  }
  if (mpQuitCancelBtn) {
    mpQuitCancelBtn.addEventListener("click", () => {
      playSound("playClick");
      if (mpQuitConfirmOverlay) mpQuitConfirmOverlay.hidden = true;
    });
  }
  if (mpQuitConfirmBtn) {
    mpQuitConfirmBtn.addEventListener("click", () => {
      playSound("playClick");
      if (mpQuitConfirmOverlay) mpQuitConfirmOverlay.hidden = true;
      finishMultiplayerQuit(mpQuitDestination);
    });
  }
  if (mpQuitConfirmOverlay) {
    mpQuitConfirmOverlay.addEventListener("click", (e) => {
      if (e.target === mpQuitConfirmOverlay) {
        playSound("playClick");
        mpQuitConfirmOverlay.hidden = true;
      }
    });
  }

  if (nextMpBtn) {
    nextMpBtn.addEventListener("click", () => {
      if (!levelFinished || !mpRun || mpRun.matchFinished || !everyoneFinishedOrSkippedCurrentRound()) return;
      playSound("playClick");
      const matchEnded = mpRun.round + 1 >= mpRun.totalRounds || hasAnyoneClinched1v1();
      broadcastRoundAdvance(mpRun.round + 1, matchEnded);
    });
  }

  function openMultiplayerModal() {
    window.FFAnalytics?.feature("lobby");
    playSound("playClick");
    if (quickMatchState.active || quickMatchState.paired) {
      showMpOverlayView("quickmatch");
    } else if (mpRun?.introPending) {
      showMpOverlayView("intro");
    } else if (mpRun?.isBotPractice && mpRun.matchFinished) {
      showMultiplayerResults();
    } else if (Realtime && Realtime.getRoomCode && Realtime.getRoomCode()) {
      showMpOverlayView("room");
    } else {
      showMpOverlayView("setup");
    }
  }

  if (startMpBtn) startMpBtn.addEventListener("click", openMultiplayerModal);
  if (mapMpBtn) mapMpBtn.addEventListener("click", openMultiplayerModal);
  onlineOpenBtns.forEach((btn) => btn.addEventListener("click", openMultiplayerModal));

  if (mpCloseBtn) {
    mpCloseBtn.addEventListener("click", () => {
      playSound("playClick");
      if (quickMatchState.active || quickMatchState.paired) {
        cancelQuickMatchmaking(false);
        return;
      }
      if (mpOverlay) mpOverlay.hidden = true;
    });
  }
  if (mpIntroCancelBtn) {
    mpIntroCancelBtn.addEventListener("click", () => {
      playSound("playClick");
      if (mpRun?.introPending && mpRun.isQuickMatch && !mpRun.isBotPractice && Realtime?.getRoomCode()) {
        Realtime.sendRoomBroadcast("duel_intro_cancel", { matchId:mpRun.matchId, tabId:localDuelTabId() });
      }
      window.__cleanupMultiplayerDuel();
      switchScreen(startScreen);
      showMpOverlayView("setup");
    });
  }
  if (mpQmCancelBtn) {
    mpQmCancelBtn.addEventListener("click", () => {
      playSound("playClick");
      cancelQuickMatchmaking(true);
    });
  }
  if (mpResultsCloseBtn) {
    mpResultsCloseBtn.addEventListener("click", () => {
      playSound("playClick");
      cancelDuelRematch(mpRun);
      if (mpOverlay) mpOverlay.hidden = true;
    });
  }
  if (mpBackLobbyBtn) {
    mpBackLobbyBtn.addEventListener("click", () => {
      playSound("playClick");
      cancelDuelRematch(mpRun);
      if (mpRun && mpRun.isQuickMatch) {
        if(!mpRun.matchFinished)window.FFAnalytics?.feature(mpRun.isBotPractice?'duel_bot_abandon':'duel_human_abandon');
        stopTimedQuestionClock();
        clearMpRoundTimers();
        clearBotRoundTimer();
        clearQuickJoinGrace();
        clearDuelIntro();
        if (Realtime?.getRoomCode()) Realtime.leaveRoom();
        mpRun = null;
        latestRoomPlayers = [];
        setChatScope("global");
        showMpOverlayView("setup");
        syncRealtimeUser();
        return;
      }
      showMpOverlayView("room");
    });
  }
  function buildMatchStartPayload(overrides = {}) {
    const totalRounds = mpRoundsSelect ? Number(mpRoundsSelect.value) || 5 : 5;
    const functionKey =
      (mpFnSelect && mpFnSelect.value) ||
      (mpRun && mpRun.functionKey) ||
      "__RANDOM__";
    const duelMode =
      overrides.duelMode ||
      (mpModeSelect && mpModeSelect.value) ||
      (mpQuickModeSelect && mpQuickModeSelect.value) ||
      (mpRun && mpRun.duelMode) ||
      "first_wins";
    const roster = introRosterIdentity(overrides.introRoster || latestRoomPlayers);
    const now = Date.now();
    const allSupported = roster.every(p => p.duelIntroVersion === DUEL_INTRO_VERSION);
    return {
      seed: Math.floor(Math.random() * 100000000),
      totalRounds,
      functionKey,
      duelMode,
      matchId: `${now}`,
      ...(allSupported ? {
        introVersion: DUEL_INTRO_VERSION,
        introSentAt: now,
        introStartAt: now + DUEL_INTRO_MS + 1500,
        introParticipants: roster,
      } : {}),
    };
  }

  function broadcastRoomSettings() {
    if (!Realtime || !Realtime.getRoomCode()) return;
    Realtime.sendRoomBroadcast("room_settings", {
      senderTabId: Realtime.getTabId(),
      duelMode: mpModeSelect ? mpModeSelect.value : "first_wins",
      functionKey: mpFnSelect ? mpFnSelect.value : "__RANDOM__",
      totalRounds: mpRoundsSelect ? Number(mpRoundsSelect.value) || 5 : 5,
    });
  }

  if (mpQuickModeSelect) {
    mpQuickModeSelect.addEventListener("change", () => {
      if (mpModeSelect) mpModeSelect.value = mpQuickModeSelect.value;
    });
  }
  if (mpModeSelect) {
    mpModeSelect.addEventListener("change", () => {
      if (mpQuickModeSelect) mpQuickModeSelect.value = mpModeSelect.value;
      broadcastRoomSettings();
    });
  }
  if (mpFnSelect) mpFnSelect.addEventListener("change", broadcastRoomSettings);
  if (mpRoundsSelect) mpRoundsSelect.addEventListener("change", broadcastRoomSettings);

  // Rematches are opt-in on each client. A peer may not dismiss another player's results.
  function cancelDuelRematch(run) {
    if(!run?.rematchRequested)return;
    run.rematchRequested=false;
    const tabId=localDuelTabId();
    run.rematchReadyTabs?.delete(tabId);
    if(!run.isBotPractice && Realtime?.getRoomCode())Realtime.sendRoomBroadcast("duel_rematch_cancel",{matchId:run.matchId,tabId});
  }
  function requestDuelRematch(run, incomingTab = null) {
    if(!run || mpRun!==run || run.isBotPractice || !Realtime?.getRoomCode())return;
    const mine=localDuelTabId();
    const tabs=[...new Set([mine,...latestRoomPlayers.map(p=>p.tabId).filter(Boolean)])].sort();
    if(!run.rematchReadyTabs)run.rematchReadyTabs=new Set();
    const fresh=incomingTab && tabs.includes(incomingTab) && !run.rematchReadyTabs.has(incomingTab);
    if(fresh)run.rematchReadyTabs.add(incomingTab);
    if(!run.matchFinished || !run.rematchRequested || mpOverlay.hidden || mpResultsView.hidden)return;
    run.rematchReadyTabs.add(mine);
    if(!incomingTab || fresh)Realtime.sendRoomBroadcast("duel_rematch_ready",{matchId:run.matchId,tabId:mine});
    if(tabs.length<2 || tabs[0]!==mine || run.rematchStarting || !tabs.every(tab=>run.rematchReadyTabs.has(tab)))return;
    const payload={...buildMatchStartPayload(),isQuickMatch:Boolean(run.isQuickMatch),rematchOf:run.matchId};
    if(Realtime.sendRoomBroadcast("match_start",payload)){
      run.rematchStarting=true;
      beginMultiplayerMatch(payload);
    }
  }

  if (mpPlayAgainBtn) {
    mpPlayAgainBtn.addEventListener("click", () => {
      playSound("playClick");
      if (mpRun?.isBotPractice) {
        beginLocalBotMatch(mpRun.duelMode);
        return;
      }
      if (!Realtime || !Realtime.getRoomCode()) {
        showMpOverlayView("setup");
        return;
      }
      if (!mpRun?.matchFinished) return;
      mpRun.rematchRequested=true;
      showMultiplayerResults();
      requestDuelRematch(mpRun);
    });
  }

  if (mpQuickBtn) {
    mpQuickBtn.addEventListener("click", () => {
      playSound("playClick");
      startQuickMatchmaking();
    });
  }
  if (mpCreateBtn) {
    mpCreateBtn.addEventListener("click", () => {
      playSound("playClick");
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "FX";
      for (let i = 0; i < 4; i += 1) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      joinMultiplayerRoom(code);
    });
  }
  if (mpJoinForm) {
    mpJoinForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const raw = mpJoinCodeInput ? mpJoinCodeInput.value.trim() : "";
      if (!raw) return;
      playSound("playClick");
      joinMultiplayerRoom(raw);
      if (mpJoinCodeInput) mpJoinCodeInput.value = "";
    });
  }
  if (mpCopyCodeBtn) {
    mpCopyCodeBtn.addEventListener("click", async () => {
      const code = (Realtime && Realtime.getRoomCode()) || "ARENA";
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(code);
        }
        if (mpRoomStatusEl) mpRoomStatusEl.textContent = `Copied room code "${code}"!`;
      } catch {
        if (mpRoomStatusEl) mpRoomStatusEl.textContent = `Share room code: ${code}`;
      }
    });
  }
  if (mpLeaveRoomBtn) {
    mpLeaveRoomBtn.addEventListener("click", () => {
      playSound("playClick");
      if (Realtime) Realtime.leaveRoom();
      latestRoomPlayers = [];
      setChatScope("global");
      showMpOverlayView("setup");
      syncRealtimeUser();
    });
  }
  if (mpStartMatchBtn) {
    mpStartMatchBtn.addEventListener("click", () => {
      playSound("playClick");
      if (!Realtime || !Realtime.getRoomCode()) return;
      Realtime.sendRoomBroadcast("match_start", buildMatchStartPayload());
    });
  }

  function handleDuelRoundEvent(evName, payload) {
    if (!mpRun || !payload || payload.matchId !== mpRun.matchId || mpRun.matchFinished) return;
    if (mpRun.introPending) {
      if (mpRun.introDeferredEvents.length < 40) mpRun.introDeferredEvents.push({name:evName,payload});
      return;
    }
    if (evName === "duel_round_claim") {
      applyRoundWinnerClaim(payload);
    } else if (evName === "duel_round_catchup" && payload.roundIndex === mpRun.round && payload.tabId) {
      mpRun.finishedTabs.add(payload.tabId);
      if (mpRun.roundClaimed && everyoneFinishedOrSkippedCurrentRound()) {
        scheduleRoundTransition(1000, mpRun.round + 1 >= mpRun.totalRounds);
      }
    } else if (evName === "duel_round_skip" && payload.roundIndex === mpRun.round && payload.tabId) {
      mpRun.skippedTabs.add(payload.tabId);
      if (everyoneFinishedOrSkippedCurrentRound()) {
        scheduleRoundTransition(1200, mpRun.round + 1 >= mpRun.totalRounds);
      }
    } else if (evName === "duel_advance_round") {
      if (payload.claim) applyRoundWinnerClaim(payload.claim);
      completeOrAdvanceMultiplayerRound(Number(payload.nextRound), Boolean(payload.endMatch));
    }
  }

  if (isAccountActiveForSocial()) {
    loadAuthedChatOnStateReady(true);
  }

  renderOnlineUI();
  if (Realtime) {
    Realtime.onLobbyChange(renderOnlineUI);
    Realtime.onChatMessage((msg, scope) => {
      if (!isAccountActiveForSocial()) return;
      if (scope === "room") {
        const cleanRoomMsg = normalizeChatMsg(msg);
        if (!cleanRoomMsg) return;
        roomChatLog.push(cleanRoomMsg);
        if (roomChatLog.length > 60) roomChatLog.shift();
        if (chatDrawer && chatDrawer.hidden) {
          syncChatBadge(1);
        } else if (chatScope === "room") {
          renderChatMessages();
        }
        return;
      }
    });
    Realtime.onRoomPresence((snapshot) => {
      const justJoined = Boolean(snapshot?.joined) && !roomSocketJoined;
      roomSocketJoined = Boolean(snapshot?.joined);
      latestRoomPlayers = mergeDuelSnapshots(snapshot && Array.isArray(snapshot.players) ? snapshot.players : []);
      if (quickMatchState.active && !quickMatchState.paired && Realtime.getRoomCode() === QUICK_MATCH_QUEUE_CODE) {
        attemptQuickMatchPairing(latestRoomPlayers);
        return;
      }
      renderRoomRoster();
      if (currentMode === "multiplayer" && mpRun && !mpRun.isBotPractice) {
        if (snapshot.roomCode === mpRun.roomCode) {
          latestRoomPlayers.forEach(p => confirmQuickOpponent(p?.tabId));
        }
        if (justJoined && snapshot.roomCode === mpRun.roomCode) publishDuelState();
        if (mpRun.introPending) {
          refreshDuelIntro(mpRun, latestRoomPlayers);
          return;
        }
        reconcileDuelPresence();
        renderMultiplayerLiveStandings();
        if (mpRun.matchFinished && mpOverlay && !mpOverlay.hidden && mpResultsView && !mpResultsView.hidden) {
          showMultiplayerResults();
          if(mpRun.rematchRequested)requestDuelRematch(mpRun,localDuelTabId());
        }
      }
    });
    window.addEventListener('ff:room-connection-lost',()=>{if(mpRun&&!mpRun.matchFinished&&!mpRun.isBotPractice)window.FFAnalytics?.feature('android_duel_disconnect');});
    Realtime.onRoomEvent((evName, payload) => {
      if (mpRun?.isBotPractice) return;
      if (evName === "duel_state" && payload && mpRun && payload.duelMatchId === mpRun.matchId) {
        if (payload.tabId === Realtime.getTabId()) return;
        confirmQuickOpponent(payload.tabId);
        receiveDuelState(payload);
        if (mpRun.introPending) {
          refreshDuelIntro(mpRun, latestRoomPlayers);
          return;
        }
        reconcileDuelPresence();
        renderMultiplayerLiveStandings();
        if (mpRun.matchFinished && mpOverlay && !mpOverlay.hidden && mpResultsView && !mpResultsView.hidden) showMultiplayerResults();
      } else if (evName === "quick_match_found") {
        if (!offerMatchesCurrentSearch(payload)) return;
        // Updated clients confirm both search attempts before leaving the
        // queue. Legacy peers use their original one-message protocol.
        if (!payload.searchIds) {
          launchHumanQuickMatch(payload);
        } else if (payload.targetTabs[0] !== localDuelTabId()) {
          quickMatchState.pendingOffer = payload;
          Realtime.sendRoomBroadcast("quick_match_accept", payload);
        }
      } else if (evName === "quick_match_accept") {
        if (!offerMatchesCurrentSearch(payload) || !payload.searchIds ||
            payload.targetTabs[0] !== localDuelTabId() ||
            !sameQuickOffer(payload, quickMatchState.pendingOffer)) return;
        // Set the shared start time at the final commitment, not the
        // initial queue offer (which can be retried).
        const now = Date.now();
        const commit = payload.matchPayload.introVersion === DUEL_INTRO_VERSION
          ? { ...payload, matchPayload:{ ...payload.matchPayload, introSentAt:now,
            introStartAt:now + DUEL_INTRO_MS + 1500 } }
          : payload;
        Realtime.sendRoomBroadcast("quick_match_commit", commit);
        launchHumanQuickMatch(commit);
      } else if (evName === "quick_match_commit") {
        if (!offerMatchesCurrentSearch(payload) || !payload.searchIds ||
            !sameQuickOffer(payload, quickMatchState.pendingOffer)) return;
        launchHumanQuickMatch(payload);
      } else if (evName === "duel_rematch_cancel" && payload?.matchId===mpRun?.matchId && typeof payload.tabId==="string") {
        mpRun?.rematchReadyTabs?.delete(payload.tabId);
      } else if (evName === "duel_rematch_ready" && payload?.matchId===mpRun?.matchId && typeof payload.tabId==="string") {
        requestDuelRematch(mpRun,payload.tabId);
      } else if (evName === "match_start") {
        if (mpRun?.matchFinished && mpOverlay.dataset.mpView==="results" &&
            (!mpRun.rematchRequested || mpOverlay.hidden || payload?.rematchOf!==mpRun.matchId)) return;
        beginMultiplayerMatch(payload);
      } else if (evName === "duel_intro_cancel" && payload && mpRun?.introPending &&
          mpRun.isQuickMatch && payload.matchId === mpRun.matchId &&
          payload.tabId === mpRun.expectedQuickOpponent) {
        beginLocalBotMatch(mpRun.duelMode);
      } else if (["duel_round_claim","duel_round_catchup","duel_round_skip","duel_advance_round"].includes(evName)) {
        handleDuelRoundEvent(evName, payload);
      } else if (evName === "room_settings" && payload) {
        if (mpModeSelect && payload.duelMode) {
          mpModeSelect.value = payload.duelMode;
          if (mpQuickModeSelect) mpQuickModeSelect.value = payload.duelMode;
        }
        if (mpFnSelect && payload.functionKey) {
          mpFnSelect.value = payload.functionKey;
        }
        if (mpRoundsSelect && payload.totalRounds) {
          mpRoundsSelect.value = String(payload.totalRounds);
        }
        if (mpRoomStatusEl) {
          const modeLabel = payload.duelMode === "bonus_race" ? "Bonus Race" : "First-Answer Wins";
          const fnLabel = payload.functionKey === "__RANDOM__" ? "Random Mix" : payload.functionKey;
          mpRoomStatusEl.textContent = `Duel settings: ${modeLabel} · ${fnLabel} · ${payload.totalRounds || 5} Rounds`;
        }
      }
    });
    syncRealtimeUser();
  }

  // ---- Friends Page, All Players Directory & Real-time Duel Invites ----
  (function initFriendsAndDuelInvites() {
    const friendsBackBtn = document.getElementById("friends-back-btn");
    const friendsMapBtn = document.getElementById("friends-map-btn");
    const friendsLbBtn = document.getElementById("friends-lb-btn");
    const friendsHomeBtn = document.getElementById("friends-home-btn");
    const friendsInlineBackBar = document.getElementById("friends-inline-back-bar");
    const friendsInlineBackBtn = document.getElementById("friends-inline-back-btn");
    const inlinePpEmpty = document.getElementById("inline-pp-empty");
    const inlinePpCard = document.getElementById("inline-pp-card");

    const friendsSearchForm = document.getElementById("friends-search-form");
    const friendsSearchInput = document.getElementById("friends-search-input");
    const friendsSearchBtn = document.getElementById("friends-search-btn");
    const friendsSearchResultsEl = document.getElementById("friends-search-results");
    const friendsSearchClearBtn = document.getElementById("friends-search-clear-btn");
    const friendsSortSelect = document.getElementById("friends-sort-select");
    const friendsActiveOnlyCheckbox = document.getElementById("friends-active-only");
    const friendsDirectoryLoading = document.getElementById("friends-directory-loading");
    const friendsDiscoverFooter = document.getElementById("friends-discover-footer");
    const friendsDirectoryCountEl = document.getElementById("friends-directory-count");
    const friendsLoadMoreBtn = document.getElementById("friends-load-more-btn");

    const friendsStatusEl = document.getElementById("friends-status");
    const friendsTabDiscoverBtn = document.getElementById("friends-tab-discover");
    const friendsTabListBtn = document.getElementById("friends-tab-list");
    const friendsTabRequestsBtn = document.getElementById("friends-tab-requests");
    const friendsDiscoverPanel = document.getElementById("friends-discover-panel");
    const friendsListPanel = document.getElementById("friends-list-panel");
    const friendsRequestsPanel = document.getElementById("friends-requests-panel");
    const friendsOpenBtns = document.querySelectorAll(".js-friends-open-btn");
    const friendsBadges = document.querySelectorAll(".js-friends-badge");
    const friendsTabRequestsBadge = document.getElementById("friends-tab-requests-badge");

    const unfriendOverlay = document.getElementById("unfriend-confirm-overlay");
    const unfriendTextEl = document.getElementById("unfriend-confirm-text");
    const unfriendCancelBtn = document.getElementById("unfriend-cancel-btn");
    const unfriendConfirmBtn = document.getElementById("unfriend-confirm-btn");

    const duelInviteOverlay = document.getElementById("duel-invite-overlay");
    const duelInviteTextEl = document.getElementById("duel-invite-text");
    const duelInviteTimerEl = document.getElementById("duel-invite-timer");
    const duelInviteStatusEl = document.getElementById("duel-invite-status");
    const duelInviteAcceptBtn = document.getElementById("duel-invite-accept-btn");
    const duelInviteDeclineBtn = document.getElementById("duel-invite-decline-btn");

    const friendsState = {
      friendships: [],
      friendshipsLoadedOnce: false,
      activeTab: "discover",
      previousScreen: startScreen,
      directoryPlayers: [],
      directoryHasMore: false,
      directoryTotal: 0,
      directoryLoading: false,
      directoryLoadedOnce: false,
      directoryRequestSeq: 0,
      searchQuery: "",
      sort: "recent",
      activeOnly: false,
      selectedProfileUserId: null,
      pendingUnfriend: null,
      searchDebounceId: null,
    };

    const duelInviteState = {
      activeIncoming: null,
      incomingTimerId: null,
      outgoing: null,
      outgoingTimerId: null,
    };

    function formatCountdownSec(msRemaining) {
      const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      return `${mins}:${String(secs).padStart(2, "0")}`;
    }

    function showFriendsStatus(message, isError) {
      if (!friendsStatusEl) return;
      if (!message) {
        friendsStatusEl.hidden = true;
        friendsStatusEl.textContent = "";
        friendsStatusEl.classList.remove("friends-status--error");
        return;
      }
      friendsStatusEl.textContent = message;
      friendsStatusEl.classList.toggle("friends-status--error", Boolean(isError));
      friendsStatusEl.hidden = false;
    }

    function showDuelNotice(message, isWarning) {
      if (!message) return;
      if (mpOverlay && !mpOverlay.hidden && mpRoomStatusEl) {
        mpRoomStatusEl.textContent = message;
        return;
      }
      if (friendsScreen && currentScreenEl === friendsScreen) {
        showFriendsStatus(message, Boolean(isWarning));
        return;
      }
      let toast = document.getElementById("duel-invite-notice-toast");
      if (!toast) {
        toast = document.createElement("div");
        toast.id = "duel-invite-notice-toast";
        toast.className = "friends-status";
        toast.style.position = "fixed";
        toast.style.top = "16px";
        toast.style.left = "50%";
        toast.style.transform = "translateX(-50%)";
        toast.style.zIndex = "1350";
        toast.style.boxShadow = "0 10px 24px rgba(15, 23, 42, 0.14)";
        document.body.appendChild(toast);
      }
      toast.textContent = message;
      toast.classList.toggle("friends-status--error", Boolean(isWarning));
      toast.hidden = false;
      window.clearTimeout(toast.__hideTimer);
      toast.__hideTimer = window.setTimeout(() => {
        toast.hidden = true;
      }, 6000);
    }

    function getAcceptedFriends() {
      return friendsState.friendships
        .filter((f) => f.status === "accepted")
        .sort((a, b) => (a.otherUsername || "").localeCompare(b.otherUsername || ""));
    }

    function getIncomingRequests() {
      return friendsState.friendships.filter(
        (f) => f.status === "pending" && f.direction === "incoming"
      );
    }

    function getOutgoingRequests() {
      return friendsState.friendships.filter(
        (f) => f.status === "pending" && f.direction === "outgoing"
      );
    }

    function removeLocalRelationship(friendshipId, otherUserId) {
      friendsState.friendships = friendsState.friendships.filter((f) => {
        if (friendshipId && f.id === friendshipId) return false;
        if (otherUserId && f.otherId === otherUserId) return false;
        return true;
      });
      if (Array.isArray(friendsState.directoryPlayers) && otherUserId) {
        friendsState.directoryPlayers.forEach((p) => {
          if (!p) return;
          const pid = p.user_id || p.id;
          if (pid === otherUserId || (friendshipId && p.friendship_id === friendshipId)) {
            p.relationship_status = "none";
            p.relationship_direction = null;
            p.friendship_id = null;
          }
        });
      }
      renderAllFriendsUI();
    }

    function createCancelPendingRequestButton(rel, targetName, onCancelled) {
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button";
      cancelBtn.className = "btn btn--ghost btn--sm";
      cancelBtn.textContent = "Cancel Request";
      cancelBtn.addEventListener("click", async (e) => {
        if (e && typeof e.preventDefault === "function") e.preventDefault();
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        playSound("playClick");
        if (!CloudLB || !CloudLB.deleteFriendship) return;
        const relId = rel && rel.id ? rel.id : null;
        const targetId = rel && rel.otherId ? rel.otherId : null;
        if (!relId && !targetId) {
          const errMsg = "Could not identify friend request to cancel.";
          showFriendsStatus(errMsg, true);
          if (typeof onCancelled === "function") onCancelled(false, errMsg);
          return;
        }
        cancelBtn.disabled = true;
        cancelBtn.textContent = "Cancelling...";
        const res = await CloudLB.deleteFriendship(relId, targetId);
        if (!res || !res.ok) {
          cancelBtn.disabled = false;
          cancelBtn.textContent = "Cancel Request";
          const errMsg = (res && res.message) || "Could not cancel friend request.";
          showFriendsStatus(errMsg, true);
          if (typeof onCancelled === "function") {
            onCancelled(false, errMsg);
          }
          return;
        }
        removeLocalRelationship(relId, targetId);
        const okMsg = `Cancelled friend request to ${targetName || "player"}.`;
        showFriendsStatus(okMsg, false);
        await refreshFriendships();
        if (typeof onCancelled === "function") {
          onCancelled(true, okMsg);
        }
      });
      return cancelBtn;
    }

    async function triggerAddFriendRequest(targetUserId, targetName, addBtn, onResult) {
      if (!CloudLB || !CloudLB.sendFriendRequest) return;
      playSound("playClick");
      if (addBtn) {
        addBtn.disabled = true;
        addBtn.textContent = "Sending...";
      }
      const res = await CloudLB.sendFriendRequest(targetUserId);
      if (!res || !res.ok) {
        if (addBtn) {
          addBtn.disabled = false;
          addBtn.textContent = "Add Friend";
        }
        const errMsg = (res && res.message) || "Could not send friend request.";
        showFriendsStatus(errMsg, true);
        if (typeof onResult === "function") onResult(false, errMsg);
        return;
      }
      if (hasBackendApiHost() && res.friendship && res.friendship.id && CloudLB.getAccessToken) {
        const token = CloudLB.getAccessToken();
        if (token) {
          fetch("/api/friends/notify-request", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ friendshipId: res.friendship.id }),
          }).catch(() => {});
        }
      }
      const okMsg = `Friend request sent to ${targetName || "player"}!`;
      showFriendsStatus(okMsg, false);
      await refreshFriendships();
      if (typeof onResult === "function") onResult(true, okMsg);
    }

    function getRelationshipForUser(userId) {
      return friendsState.friendships.find((f) => f.otherId === userId) || null;
    }

    function updateFriendsBadge() {
      const pendingCount = getIncomingRequests().length;
      const outgoingCount = getOutgoingRequests().length;
      const loggedIn = isPlayerLoggedIn();
      friendsBadges.forEach((el) => {
        el.hidden = !loggedIn || pendingCount <= 0;
        el.textContent = String(pendingCount);
      });
      if (friendsTabRequestsBadge) {
        const totalPending = pendingCount > 0 ? pendingCount : outgoingCount;
        friendsTabRequestsBadge.hidden = !loggedIn || totalPending <= 0;
        friendsTabRequestsBadge.textContent = String(totalPending);
        if (friendsTabRequestsBadge.classList) {
          friendsTabRequestsBadge.classList.toggle("friends-badge--subtle", pendingCount <= 0 && outgoingCount > 0);
        }
      }
    }

    function setFriendsTab(tabName) {
      const normalized =
        tabName === "requests" ? "requests" : tabName === "friends" ? "friends" : "discover";
      friendsState.activeTab = normalized;
      const isDiscover = normalized === "discover";
      const isFriends = normalized === "friends";
      const isReq = normalized === "requests";

      if (friendsTabDiscoverBtn) {
        friendsTabDiscoverBtn.classList.toggle("btn--primary", isDiscover);
        friendsTabDiscoverBtn.classList.toggle("btn--ghost", !isDiscover);
        friendsTabDiscoverBtn.setAttribute("aria-selected", isDiscover ? "true" : "false");
      }
      if (friendsTabListBtn) {
        friendsTabListBtn.classList.toggle("btn--primary", isFriends);
        friendsTabListBtn.classList.toggle("btn--ghost", !isFriends);
        friendsTabListBtn.setAttribute("aria-selected", isFriends ? "true" : "false");
      }
      if (friendsTabRequestsBtn) {
        friendsTabRequestsBtn.classList.toggle("btn--primary", isReq);
        friendsTabRequestsBtn.classList.toggle("btn--ghost", !isReq);
        friendsTabRequestsBtn.setAttribute("aria-selected", isReq ? "true" : "false");
      }
      if (friendsDiscoverPanel) friendsDiscoverPanel.hidden = !isDiscover;
      if (friendsListPanel) friendsListPanel.hidden = !isFriends;
      if (friendsRequestsPanel) friendsRequestsPanel.hidden = !isReq;

      if (isDiscover && !friendsState.directoryLoadedOnce && isPlayerLoggedIn()) {
        loadPlayersDirectory({ reset: true });
      }
    }

    function isUserOnlineNow(userId) {
      if (!userId) return false;
      const myId = getSocialUserId();
      if (myId && userId === myId) return true;
      return Array.isArray(latestLobbyPlayers) && latestLobbyPlayers.some((p) => p && p.userId === userId);
    }

    function bindRowProfileClick(row, targetUserId) {
      if (!row || !targetUserId) return;
      row.classList.add("friends-row--clickable");
      if (friendsState.selectedProfileUserId === targetUserId) {
        row.classList.add("friends-row--selected");
      }
      row.addEventListener("click", (e) => {
        if (e.target && e.target.closest && e.target.closest(".friends-row__actions")) return;
        playSound("playClick");
        openInlinePlayerProfile(targetUserId);
      });
    }

    function createInlineProfileButton(label, targetUserId) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "player-link-btn friends-row__name";
      btn.textContent = label || "Player";
      btn.title = `View ${label || "player"}'s profile`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        playSound("playClick");
        openInlinePlayerProfile(targetUserId);
      });
      return btn;
    }

    function renderDirectoryPlayers() {
      if (!friendsSearchResultsEl) return;
      friendsSearchResultsEl.innerHTML = "";

      if (friendsDirectoryLoading) {
        friendsDirectoryLoading.hidden = !(friendsState.directoryLoading && friendsState.directoryPlayers.length === 0);
      }

      if (!friendsState.directoryLoading && friendsState.directoryPlayers.length === 0) {
        const empty = document.createElement("div");
        empty.className = "friends-empty";
        empty.textContent = friendsState.searchQuery
          ? "No players found matching that username."
          : friendsState.activeOnly
            ? "No recently active players found."
            : "No other registered players yet.";
        friendsSearchResultsEl.appendChild(empty);
      } else {
        const currentUser = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
        const myId = currentUser ? currentUser.id : null;

        friendsState.directoryPlayers.forEach((player) => {
          const targetId = player.user_id || player.id;
          const row = document.createElement("div");
          row.className = "friends-row";
          bindRowProfileClick(row, targetId);

          const stack = document.createElement("div");
          stack.className = "friends-row__stack";

          const info = document.createElement("div");
          info.className = "friends-row__info";
          info.appendChild(createInlineProfileButton(player.username || "Player", targetId));

          const rel = getRelationshipForUser(targetId);
          const effectiveRel =
            rel ||
            (!friendsState.friendshipsLoadedOnce && player.friendship_id
              ? {
                  id: player.friendship_id,
                  status: player.relationship_status,
                  direction: player.relationship_direction,
                  otherId: targetId,
                  otherUsername: player.username,
                }
              : null);
          const isSelf = Boolean(myId && targetId === myId);
          const relStatus = effectiveRel
            ? effectiveRel.status
            : friendsState.friendshipsLoadedOnce
              ? "none"
              : player.relationship_status;
          const relDir = effectiveRel
            ? effectiveRel.direction
            : friendsState.friendshipsLoadedOnce
              ? null
              : player.relationship_direction;

          if (isSelf) {
            const tag = document.createElement("span");
            tag.className = "friends-row__tag";
            tag.textContent = "You";
            info.appendChild(tag);
          } else if (relStatus === "accepted") {
            const tag = document.createElement("span");
            tag.className = "friends-row__tag";
            tag.textContent = "Friends";
            info.appendChild(tag);
          } else if (relStatus === "pending") {
            const tag = document.createElement("span");
            tag.className = "friends-row__tag";
            tag.textContent = relDir === "incoming" ? "Requested You" : "Pending";
            info.appendChild(tag);
          }

          const meta = document.createElement("div");
          meta.className = "friends-row__meta";
          const metaParts = [];
          if (isUserOnlineNow(targetId)) {
            metaParts.push("🟢 Online");
          }
          if (player.profile_visibility === "friends" && relStatus !== "accepted" && !isSelf) {
            metaParts.push("🔒 Friends Only");
          } else if (!player.partialFallback && typeof player.total_score === "number") {
            metaParts.push(`${player.total_score} pts`);
            if (typeof player.completed_levels_count === "number") {
              metaParts.push(`${player.completed_levels_count} solved`);
            }
          }
          if (player.favorite_formula) {
            metaParts.push(`⚡ ${player.favorite_formula}`);
          }
          meta.textContent = metaParts.join(" · ");
          meta.hidden = metaParts.length === 0;

          stack.append(info, meta);

          const actions = document.createElement("div");
          actions.className = "friends-row__actions";
          if (!isSelf && !effectiveRel) {
            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "btn btn--primary btn--sm";
            addBtn.textContent = "Add Friend";
            addBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              triggerAddFriendRequest(targetId, player.username, addBtn, (ok) => {
                if (ok && friendsState.selectedProfileUserId === targetId) {
                  openInlinePlayerProfile(targetId, { silentLoading: true, openMobileDetail: false });
                }
              });
            });
            actions.appendChild(addBtn);
          } else if (!isSelf && effectiveRel && effectiveRel.status === "pending" && effectiveRel.direction === "outgoing") {
            const cancelBtn = createCancelPendingRequestButton(effectiveRel, player.username, (ok) => {
              if (ok && friendsState.selectedProfileUserId === targetId) {
                openInlinePlayerProfile(targetId, { silentLoading: true, openMobileDetail: false });
              }
            });
            actions.appendChild(cancelBtn);
          } else if (!isSelf && effectiveRel && effectiveRel.status === "accepted") {
            const duelBtn = document.createElement("button");
            duelBtn.type = "button";
            duelBtn.className = "btn btn--primary btn--sm";
            duelBtn.textContent = "⚔️ Duel";
            duelBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              handleChallengeFriend(effectiveRel, duelBtn);
            });
            actions.appendChild(duelBtn);
          }

          row.append(stack, actions);
          friendsSearchResultsEl.appendChild(row);
        });
      }

      if (friendsDiscoverFooter) {
        friendsDiscoverFooter.hidden = friendsState.directoryPlayers.length === 0;
      }
      if (friendsDirectoryCountEl) {
        const shown = friendsState.directoryPlayers.length;
        const total = friendsState.directoryTotal || shown;
        friendsDirectoryCountEl.textContent =
          total > shown ? `Showing ${shown} of ${total} players` : `Showing ${shown} player${shown === 1 ? "" : "s"}`;
      }
      if (friendsLoadMoreBtn) {
        friendsLoadMoreBtn.hidden = !friendsState.directoryHasMore;
        friendsLoadMoreBtn.disabled = friendsState.directoryLoading;
        friendsLoadMoreBtn.textContent = friendsState.directoryLoading ? "Loading..." : "Load More Players";
      }
    }

    function renderFriendsList() {
      if (!friendsListPanel) return;
      friendsListPanel.innerHTML = "";
      const list = getAcceptedFriends();

      if (list.length === 0) {
        const empty = document.createElement("div");
        empty.className = "friends-empty";
        empty.textContent = "No friends yet. Browse All Players to add someone!";
        friendsListPanel.appendChild(empty);
        return;
      }

      list.forEach((friend) => {
        const row = document.createElement("div");
        row.className = "friends-row";
        bindRowProfileClick(row, friend.otherId);

        const info = document.createElement("div");
        info.className = "friends-row__info";
        info.appendChild(createInlineProfileButton(friend.otherUsername || "Player", friend.otherId));

        const actions = document.createElement("div");
        actions.className = "friends-row__actions";

        const challengeBtn = document.createElement("button");
        challengeBtn.type = "button";
        challengeBtn.className = "btn btn--primary btn--sm";
        challengeBtn.textContent = "⚔️ Challenge to Duel";
        challengeBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          handleChallengeFriend(friend, challengeBtn);
        });

        const unfriendBtn = document.createElement("button");
        unfriendBtn.type = "button";
        unfriendBtn.className = "btn btn--ghost btn--sm";
        unfriendBtn.textContent = "Unfriend";
        unfriendBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          playSound("playClick");
          friendsState.pendingUnfriend = friend;
          if (unfriendTextEl) {
            unfriendTextEl.textContent = `Remove ${friend.otherUsername} from your friends list? Both of you will no longer see each other as friends.`;
          }
          if (unfriendOverlay) unfriendOverlay.hidden = false;
        });

        actions.append(challengeBtn, unfriendBtn);
        row.append(info, actions);
        friendsListPanel.appendChild(row);
      });
    }

    function renderFriendRequests() {
      if (!friendsRequestsPanel) return;
      friendsRequestsPanel.innerHTML = "";
      const incoming = getIncomingRequests();
      const outgoing = getOutgoingRequests();

      if (incoming.length === 0 && outgoing.length === 0) {
        const empty = document.createElement("div");
        empty.className = "friends-empty";
        empty.textContent = "No pending friend requests.";
        friendsRequestsPanel.appendChild(empty);
        return;
      }

      if (incoming.length > 0) {
        const inHeader = document.createElement("div");
        inHeader.className = "friends-section-title";
        inHeader.style.margin = "2px 0 6px";
        inHeader.textContent = `Incoming Requests (${incoming.length})`;
        friendsRequestsPanel.appendChild(inHeader);
      }

      incoming.forEach((req) => {
        const row = document.createElement("div");
        row.className = "friends-row";
        bindRowProfileClick(row, req.otherId);

        const info = document.createElement("div");
        info.className = "friends-row__info";
        info.appendChild(createInlineProfileButton(req.otherUsername || "Player", req.otherId));

        const actions = document.createElement("div");
        actions.className = "friends-row__actions";

        const acceptBtn = document.createElement("button");
        acceptBtn.type = "button";
        acceptBtn.className = "btn btn--primary btn--sm";
        acceptBtn.textContent = "Accept";
        acceptBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          playSound("playClick");
          acceptBtn.disabled = true;
          const res = await CloudLB.acceptFriendRequest(req.id);
          if (!res || !res.ok) {
            acceptBtn.disabled = false;
            showFriendsStatus((res && res.message) || "Could not accept friend request.", true);
            return;
          }
          showFriendsStatus(`${req.otherUsername} added to your friends list!`, false);
          await refreshFriendships();
          if (friendsState.selectedProfileUserId === req.otherId) {
            openInlinePlayerProfile(req.otherId, { silentLoading: true, openMobileDetail: false });
          }
        });

        const declineBtn = document.createElement("button");
        declineBtn.type = "button";
        declineBtn.className = "btn btn--ghost btn--sm";
        declineBtn.textContent = "Decline";
        declineBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          playSound("playClick");
          declineBtn.disabled = true;
          const res = await CloudLB.deleteFriendship(req.id, req.otherId);
          if (!res || !res.ok) {
            declineBtn.disabled = false;
            showFriendsStatus((res && res.message) || "Could not decline friend request.", true);
            return;
          }
          removeLocalRelationship(req.id, req.otherId);
          showFriendsStatus(`Declined request from ${req.otherUsername}.`, false);
          await refreshFriendships();
          if (friendsState.selectedProfileUserId === req.otherId) {
            openInlinePlayerProfile(req.otherId, { silentLoading: true, openMobileDetail: false });
          }
        });

        actions.append(acceptBtn, declineBtn);
        row.append(info, actions);
        friendsRequestsPanel.appendChild(row);
      });

      if (outgoing.length > 0) {
        const outHeader = document.createElement("div");
        outHeader.className = "friends-section-title";
        outHeader.style.margin = incoming.length > 0 ? "14px 0 6px" : "2px 0 6px";
        outHeader.textContent = `Sent Requests (Pending · ${outgoing.length})`;
        friendsRequestsPanel.appendChild(outHeader);

        outgoing.forEach((req) => {
          const row = document.createElement("div");
          row.className = "friends-row";
          bindRowProfileClick(row, req.otherId);

          const info = document.createElement("div");
          info.className = "friends-row__info";
          const nameEl = createInlineProfileButton(req.otherUsername || "Player", req.otherId);
          const tag = document.createElement("span");
          tag.className = "friends-row__tag";
          tag.textContent = "Pending";
          info.append(nameEl, tag);

          const actions = document.createElement("div");
          actions.className = "friends-row__actions";
          const cancelBtn = createCancelPendingRequestButton(req, req.otherUsername, (ok) => {
            if (ok && friendsState.selectedProfileUserId === req.otherId) {
              openInlinePlayerProfile(req.otherId, { silentLoading: true, openMobileDetail: false });
            }
          });
          actions.appendChild(cancelBtn);

          row.append(info, actions);
          friendsRequestsPanel.appendChild(row);
        });
      }
    }

    function renderAllFriendsUI() {
      updateFriendsBadge();
      renderFriendsList();
      renderFriendRequests();
      renderDirectoryPlayers();
    }

    async function refreshFriendships() {
      if (!CloudLB || !CloudLB.fetchFriendships || !isPlayerLoggedIn()) {
        friendsState.friendships = [];
        friendsState.friendshipsLoadedOnce = false;
        renderAllFriendsUI();
        return;
      }
      const res = await CloudLB.fetchFriendships();
      if (!res || !res.ok) {
        if (friendsScreen && currentScreenEl === friendsScreen) {
          showFriendsStatus((res && res.message) || "Could not load friends.", true);
        }
        return;
      }
      friendsState.friendships = Array.isArray(res.friendships) ? res.friendships : [];
      friendsState.friendshipsLoadedOnce = true;
      renderAllFriendsUI();
    }

    async function loadPlayersDirectory(opts = {}) {
      if (!CloudLB || !CloudLB.listPlayersDirectory || !isPlayerLoggedIn()) return;
      const reset = opts.reset !== false;
      const offset = reset ? 0 : friendsState.directoryPlayers.length;
      friendsState.directoryRequestSeq += 1;
      const reqId = friendsState.directoryRequestSeq;
      friendsState.directoryLoading = true;
      if (friendsSearchBtn) friendsSearchBtn.disabled = true;
      if (reset) {
        friendsState.directoryPlayers = [];
      }
      renderDirectoryPlayers();

      const res = await CloudLB.listPlayersDirectory({
        query: friendsState.searchQuery,
        sort: friendsState.sort,
        activeOnly: friendsState.activeOnly,
        limit: 24,
        offset,
      });

      if (reqId !== friendsState.directoryRequestSeq) return;
      friendsState.directoryLoading = false;
      friendsState.directoryLoadedOnce = true;
      if (friendsSearchBtn) friendsSearchBtn.disabled = false;

      if (!res || !res.ok) {
        showFriendsStatus((res && res.message) || "Could not load players directory.", true);
        renderDirectoryPlayers();
        return;
      }

      const incoming = Array.isArray(res.players) ? res.players : [];
      if (reset) {
        friendsState.directoryPlayers = incoming;
      } else {
        const seen = new Set(friendsState.directoryPlayers.map((p) => p.user_id || p.id));
        incoming.forEach((p) => {
          const pid = p.user_id || p.id;
          if (pid && !seen.has(pid)) {
            seen.add(pid);
            friendsState.directoryPlayers.push(p);
          }
        });
      }
      friendsState.directoryHasMore = Boolean(res.has_more);
      friendsState.directoryTotal = Number(res.total_count) || friendsState.directoryPlayers.length;
      renderDirectoryPlayers();
    }

    function clearOutgoingDuelInviteTimer() {
      if (duelInviteState.outgoingTimerId) {
        window.clearInterval(duelInviteState.outgoingTimerId);
        duelInviteState.outgoingTimerId = null;
      }
    }

    function clearIncomingDuelInviteTimer() {
      if (duelInviteState.incomingTimerId) {
        window.clearInterval(duelInviteState.incomingTimerId);
        duelInviteState.incomingTimerId = null;
      }
    }

    function hideIncomingDuelInvitePopup() {
      clearIncomingDuelInviteTimer();
      duelInviteState.activeIncoming = null;
      if (duelInviteOverlay) duelInviteOverlay.hidden = true;
      if (duelInviteStatusEl) {
        duelInviteStatusEl.hidden = true;
        duelInviteStatusEl.textContent = "";
      }
      if (duelInviteAcceptBtn) duelInviteAcceptBtn.disabled = false;
      if (duelInviteDeclineBtn) duelInviteDeclineBtn.disabled = false;
    }

    function showIncomingDuelInvitePopup(invite) {
      if (!duelInviteOverlay || !invite) return;
      const expiresMs = new Date(invite.expires_at).getTime();
      if (!expiresMs || expiresMs <= Date.now()) return;

      clearIncomingDuelInviteTimer();
      duelInviteState.activeIncoming = invite;
      if (duelInviteTextEl) {
        duelInviteTextEl.textContent = `${invite.senderUsername || "A friend"} challenged you to a Formula Fable Duel!`;
      }
      if (duelInviteStatusEl) {
        duelInviteStatusEl.hidden = true;
        duelInviteStatusEl.textContent = "";
      }
      if (duelInviteAcceptBtn) duelInviteAcceptBtn.disabled = false;
      if (duelInviteDeclineBtn) duelInviteDeclineBtn.disabled = false;

      const updateTimerLabel = () => {
        const remaining = expiresMs - Date.now();
        if (remaining <= 0) {
          const expiredInviteId = invite.id;
          hideIncomingDuelInvitePopup();
          if (CloudLB && CloudLB.respondToDuelInvite) {
            CloudLB.respondToDuelInvite(expiredInviteId, "expired").catch(() => {});
          }
          return;
        }
        if (duelInviteTimerEl) {
          duelInviteTimerEl.textContent = `Expires in ${formatCountdownSec(remaining)}`;
        }
      };

      updateTimerLabel();
      duelInviteState.incomingTimerId = window.setInterval(updateTimerLabel, 1000);
      duelInviteOverlay.hidden = false;
      playSound("playClick");
    }

    async function refreshIncomingDuelInvites() {
      if (!CloudLB || !CloudLB.fetchActiveIncomingDuelInvites || !isPlayerLoggedIn()) {
        hideIncomingDuelInvitePopup();
        return;
      }
      const invites = await CloudLB.fetchActiveIncomingDuelInvites();
      if (Array.isArray(invites) && invites.length > 0) {
        showIncomingDuelInvitePopup(invites[0]);
      } else {
        hideIncomingDuelInvitePopup();
      }
    }

    function generateDuelRoomCode() {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "FX";
      for (let i = 0; i < 4; i += 1) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      return code;
    }

    async function handleChallengeFriend(friend, buttonEl) {
      if (!CloudLB || !CloudLB.sendDuelInvite || !Realtime) return;
      playSound("playClick");
      if (buttonEl) {
        buttonEl.disabled = true;
        buttonEl.textContent = "Inviting...";
      }
      const roomCode = generateDuelRoomCode();
      const expirySec = Number(remoteConfig.rules && remoteConfig.rules.duelInviteExpirySec) || 120;
      const res = await CloudLB.sendDuelInvite(friend.otherId, roomCode, expirySec);
      if (buttonEl) {
        buttonEl.disabled = false;
        buttonEl.textContent = "⚔️ Challenge to Duel";
      }
      if (!res || !res.ok || !res.invite) {
        showFriendsStatus((res && res.message) || "Could not send duel invite.", true);
        return;
      }

      clearOutgoingDuelInviteTimer();
      const outgoing = {
        ...res.invite,
        receiverUsername: friend.otherUsername || "Friend",
      };
      duelInviteState.outgoing = outgoing;

      joinMultiplayerRoom(roomCode);

      const expiresMs = new Date(outgoing.expires_at).getTime();
      const tickOutgoing = () => {
        if (!duelInviteState.outgoing || duelInviteState.outgoing.id !== outgoing.id) {
          clearOutgoingDuelInviteTimer();
          return;
        }
        const remaining = expiresMs - Date.now();
        if (remaining <= 0) {
          clearOutgoingDuelInviteTimer();
          const expiredInvite = duelInviteState.outgoing;
          duelInviteState.outgoing = null;
          if (CloudLB && CloudLB.respondToDuelInvite) {
            CloudLB.respondToDuelInvite(expiredInvite.id, "expired").catch(() => {});
          }
          showDuelNotice(
            `Duel invite to ${expiredInvite.receiverUsername} expired (no response within 2 minutes).`,
            true
          );
          return;
        }
        if (mpRoomStatusEl && mpOverlay && !mpOverlay.hidden) {
          mpRoomStatusEl.textContent = `Duel invite sent to ${outgoing.receiverUsername}. Waiting for response (${formatCountdownSec(remaining)})...`;
        }
      };

      tickOutgoing();
      duelInviteState.outgoingTimerId = window.setInterval(tickOutgoing, 1000);
    }

    if (mpLeaveRoomBtn) {
      mpLeaveRoomBtn.addEventListener("click", () => {
        const out = duelInviteState.outgoing;
        if (out && out.id) {
          clearOutgoingDuelInviteTimer();
          duelInviteState.outgoing = null;
          if (CloudLB && CloudLB.respondToDuelInvite) {
            CloudLB.respondToDuelInvite(out.id, "expired").catch(() => {});
          }
        }
      });
    }

    if (duelInviteAcceptBtn) {
      duelInviteAcceptBtn.addEventListener("click", async () => {
        const invite = duelInviteState.activeIncoming;
        if (!invite || !CloudLB || !CloudLB.respondToDuelInvite) return;
        playSound("playClick");
        const expiresMs = new Date(invite.expires_at).getTime();
        if (!expiresMs || expiresMs <= Date.now()) {
          if (duelInviteStatusEl) {
            duelInviteStatusEl.textContent = "This duel invite has expired.";
            duelInviteStatusEl.classList.add("friends-status--error");
            duelInviteStatusEl.hidden = false;
          }
          window.setTimeout(hideIncomingDuelInvitePopup, 1400);
          return;
        }

        duelInviteAcceptBtn.disabled = true;
        if (duelInviteDeclineBtn) duelInviteDeclineBtn.disabled = true;
        const res = await CloudLB.respondToDuelInvite(invite.id, "accepted");
        if (!res || !res.ok) {
          duelInviteAcceptBtn.disabled = false;
          if (duelInviteDeclineBtn) duelInviteDeclineBtn.disabled = false;
          if (duelInviteStatusEl) {
            duelInviteStatusEl.textContent = (res && res.message) || "Could not accept duel invite.";
            duelInviteStatusEl.classList.add("friends-status--error");
            duelInviteStatusEl.hidden = false;
          }
          return;
        }
        const roomCode = invite.room_code;
        hideIncomingDuelInvitePopup();
        joinMultiplayerRoom(roomCode);
      });
    }

    if (duelInviteDeclineBtn) {
      duelInviteDeclineBtn.addEventListener("click", async () => {
        const invite = duelInviteState.activeIncoming;
        if (!invite || !CloudLB || !CloudLB.respondToDuelInvite) {
          hideIncomingDuelInvitePopup();
          return;
        }
        playSound("playClick");
        duelInviteDeclineBtn.disabled = true;
        await CloudLB.respondToDuelInvite(invite.id, "declined");
        hideIncomingDuelInvitePopup();
      });
    }

    function openFriendsScreen(initialTab) {
      if (!isPlayerLoggedIn()) {
        const authOverlayEl = document.getElementById("auth-overlay");
        if (authOverlayEl) authOverlayEl.hidden = false;
        return;
      }
      if (friendsScreen && currentScreenEl && currentScreenEl !== friendsScreen) {
        friendsState.previousScreen = currentScreenEl;
      }
      showFriendsStatus("");
      setFriendsTab(initialTab || friendsState.activeTab || "discover");
      if (friendsScreen) {
        friendsScreen.classList.remove("friends-screen--detail-open");
        switchScreen(friendsScreen);
      }
      refreshFriendships();
      if (!friendsState.directoryLoadedOnce) {
        loadPlayersDirectory({ reset: true });
      } else {
        renderDirectoryPlayers();
      }
    }
    window.__openFriendsScreen = openFriendsScreen;

    friendsOpenBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        playSound("playClick");
        openFriendsScreen();
      });
    });

    if (friendsBackBtn) {
      friendsBackBtn.addEventListener("click", () => {
        playSound("playClick");
        const targetScreen =
          friendsState.previousScreen && friendsState.previousScreen !== friendsScreen
            ? friendsState.previousScreen
            : startScreen;
        switchScreen(targetScreen);
      });
    }
    if (friendsMapBtn) {
      friendsMapBtn.addEventListener("click", () => {
        playSound("playClick");
        openWorldMap();
      });
    }
    if (friendsLbBtn) {
      friendsLbBtn.addEventListener("click", () => {
        playSound("playClick");
        openLeaderboardScreen();
      });
    }
    if (friendsHomeBtn) {
      friendsHomeBtn.addEventListener("click", () => {
        playSound("playClick");
        switchScreen(startScreen);
      });
    }
    if (friendsInlineBackBtn) {
      friendsInlineBackBtn.addEventListener("click", () => {
        playSound("playClick");
        if (friendsScreen) friendsScreen.classList.remove("friends-screen--detail-open");
      });
    }

    if (friendsTabDiscoverBtn) {
      friendsTabDiscoverBtn.addEventListener("click", () => {
        playSound("playClick");
        setFriendsTab("discover");
      });
    }
    if (friendsTabListBtn) {
      friendsTabListBtn.addEventListener("click", () => {
        playSound("playClick");
        setFriendsTab("friends");
      });
    }
    if (friendsTabRequestsBtn) {
      friendsTabRequestsBtn.addEventListener("click", () => {
        playSound("playClick");
        setFriendsTab("requests");
      });
    }

    function syncSearchClearBtn() {
      if (friendsSearchClearBtn) {
        friendsSearchClearBtn.hidden = !(friendsSearchInput && friendsSearchInput.value.trim().length > 0);
      }
    }

    if (friendsSearchForm) {
      friendsSearchForm.addEventListener("submit", (e) => {
        e.preventDefault();
        playSound("playClick");
        window.clearTimeout(friendsState.searchDebounceId);
        friendsState.searchQuery = friendsSearchInput ? friendsSearchInput.value.trim() : "";
        syncSearchClearBtn();
        loadPlayersDirectory({ reset: true });
      });
    }
    if (friendsSearchInput) {
      friendsSearchInput.addEventListener("input", () => {
        syncSearchClearBtn();
        window.clearTimeout(friendsState.searchDebounceId);
        friendsState.searchQuery = friendsSearchInput.value.trim();
        friendsState.searchDebounceId = window.setTimeout(() => {
          loadPlayersDirectory({ reset: true });
        }, 250);
      });
    }
    if (friendsSearchClearBtn) {
      friendsSearchClearBtn.addEventListener("click", () => {
        playSound("playClick");
        if (friendsSearchInput) friendsSearchInput.value = "";
        friendsState.searchQuery = "";
        syncSearchClearBtn();
        loadPlayersDirectory({ reset: true });
      });
    }
    if (friendsSortSelect) {
      friendsSortSelect.addEventListener("change", () => {
        playSound("playClick");
        friendsState.sort = friendsSortSelect.value || "recent";
        loadPlayersDirectory({ reset: true });
      });
    }
    if (friendsActiveOnlyCheckbox) {
      friendsActiveOnlyCheckbox.addEventListener("change", () => {
        playSound("playClick");
        friendsState.activeOnly = Boolean(friendsActiveOnlyCheckbox.checked);
        loadPlayersDirectory({ reset: true });
      });
    }
    if (friendsLoadMoreBtn) {
      friendsLoadMoreBtn.addEventListener("click", () => {
        playSound("playClick");
        loadPlayersDirectory({ reset: false });
      });
    }

    if (unfriendCancelBtn) {
      unfriendCancelBtn.addEventListener("click", () => {
        playSound("playClick");
        friendsState.pendingUnfriend = null;
        if (unfriendOverlay) unfriendOverlay.hidden = true;
      });
    }
    if (unfriendOverlay) {
      unfriendOverlay.addEventListener("click", (e) => {
        if (e.target === unfriendOverlay) {
          friendsState.pendingUnfriend = null;
          unfriendOverlay.hidden = true;
        }
      });
    }
    if (unfriendConfirmBtn) {
      unfriendConfirmBtn.addEventListener("click", async () => {
        const target = friendsState.pendingUnfriend;
        if (!target || !CloudLB || !CloudLB.deleteFriendship) return;
        playSound("playClick");
        unfriendConfirmBtn.disabled = true;
        const res = await CloudLB.deleteFriendship(target.id, target.otherId);
        unfriendConfirmBtn.disabled = false;
        friendsState.pendingUnfriend = null;
        if (unfriendOverlay) unfriendOverlay.hidden = true;
        if (!res || !res.ok) {
          showFriendsStatus((res && res.message) || "Could not remove friend.", true);
          return;
        }
        removeLocalRelationship(target.id, target.otherId);
        showFriendsStatus(`Removed ${target.otherUsername} from friends.`, false);
        await refreshFriendships();
        if (friendsState.selectedProfileUserId === target.otherId) {
          openInlinePlayerProfile(target.otherId, { silentLoading: true, openMobileDetail: false });
        }
        if (ppOverlay && !ppOverlay.hidden && ppState.currentUserId === target.otherId) {
          openPlayerProfileModal(target.otherId, { silentLoading: true });
        }
      });
    }

    const ppOverlay = document.getElementById("player-profile-overlay");
    const ppCloseBtn = document.getElementById("pp-close-btn");

    function bindProfileView(prefix) {
      const getEl = (key) => document.getElementById(`${prefix}-${key}`);
      return {
        username: getEl("username"),
        titlePill: getEl("title-pill"),
        relPill: getEl("rel-pill"),
        activityPill: getEl("activity-pill"),
        formulaPill: getEl("formula-pill"),
        privacyPill: getEl("privacy-pill"),
        bio: getEl("bio"),
        actions: getEl("actions"),
        status: getEl("status"),
        loading: getEl("loading"),
        privateNotice: getEl("private-notice"),
        privateBadges: getEl("private-badges"),
        statsWrap: getEl("stats-wrap"),
        totalScore: getEl("total-score"),
        globalRank: getEl("global-rank"),
        levelsDone: getEl("levels-done"),
        bestStreak: getEl("best-streak"),
        dailyStreak: getEl("daily-streak"),
        puristCount: getEl("purist-count"),
        bestCampaign: getEl("best-campaign"),
        bestTimed: getEl("best-timed"),
        bestWeekend: getEl("best-weekend"),
        highestWorld: getEl("highest-world"),
        worldsBars: getEl("worlds-bars"),
        badgesCount: getEl("badges-count"),
        badgesGrid: getEl("badges-grid"),
        duelRate: getEl("duel-rate"),
        duelStats: getEl("duel-stats"),
        h2hBanner: getEl("h2h-banner"),
      };
    }

    const ppModalView = bindProfileView("pp");
    const ppInlineView = inlinePpCard ? bindProfileView("inline-pp") : null;

    function wireWorldsSliderNav(prefix) {
      const track = document.getElementById(`${prefix}-worlds-bars`);
      const prev = document.getElementById(`${prefix}-worlds-prev`);
      const next = document.getElementById(`${prefix}-worlds-next`);
      if (!track) return;
      if (prev) {
        prev.addEventListener("click", () => {
          playSound("playClick");
          if (typeof track.scrollBy === "function") track.scrollBy({ left: -240, behavior: "smooth" });
        });
      }
      if (next) {
        next.addEventListener("click", () => {
          playSound("playClick");
          if (typeof track.scrollBy === "function") track.scrollBy({ left: 240, behavior: "smooth" });
        });
      }
    }
    wireWorldsSliderNav("pp");
    wireWorldsSliderNav("inline-pp");
    const mapGridEl = document.getElementById("world-map-grid");
    const mapPrevBtn = document.getElementById("world-map-prev");
    const mapNextBtn = document.getElementById("world-map-next");
    if (mapGridEl && mapPrevBtn) {
      mapPrevBtn.addEventListener("click", () => {
        playSound("playClick");
        if (typeof mapGridEl.scrollBy === "function") mapGridEl.scrollBy({ left: -320, behavior: "smooth" });
      });
    }
    if (mapGridEl && mapNextBtn) {
      mapNextBtn.addEventListener("click", () => {
        playSound("playClick");
        if (typeof mapGridEl.scrollBy === "function") mapGridEl.scrollBy({ left: 320, behavior: "smooth" });
      });
    }

    const ppState = {
      currentUserId: null,
      requestSeq: 0,
      inlineSeq: 0,
    };

    function showViewProfileStatus(view, message, isError) {
      const statusEl = view && view.status;
      if (!statusEl) return;
      if (!message) {
        statusEl.hidden = true;
        statusEl.textContent = "";
        statusEl.classList.remove("friends-status--error");
        return;
      }
      statusEl.textContent = message;
      statusEl.classList.toggle("friends-status--error", Boolean(isError));
      statusEl.hidden = false;
    }

    function computeProfileTitle(profile) {
      const prog = (profile && profile.progress_summary) || profile || {};
      const badges = Array.isArray(prog.unlocked_badges) ? prog.unlocked_badges : [];
      if (badges.includes("excel-grandmaster")) return "👑 Excel Grandmaster";
      if (badges.includes("error-zero")) return "🛡️ Error Zero";
      if (badges.includes("analysis-architect")) return "📊 Analysis Architect";
      const hi = Number(prog.highest_unlocked_world_index) || 0;
      const worldTitles = [
        "🌱 Formula Apprentice",
        "🔍 Arithmetic Explorer",
        "🧠 Logic Tactician",
        "🔗 Lookup Ace",
        "📝 Text Wizard",
        "📅 Time Traveler",
        "📊 Analysis Rising",
        "👑 Grandmaster Contender",
      ];
      if (profile && profile.can_view_stats === false) {
        const count = Number(profile.badges_count) || 0;
        return count > 0 ? `🏅 ${count} Badge${count === 1 ? "" : "s"}` : "Excel Explorer";
      }
      if ((Number(prog.completed_levels_count) || 0) === 0 && (Number(profile && profile.badges_count) || 0) === 0) {
        return "🌱 Excel Explorer";
      }
      return worldTitles[Math.min(worldTitles.length - 1, Math.max(0, hi))];
    }

    function enrichSelfProfileFallback(profile) {
      const myUser = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
      if (!myUser || !profile || profile.user_id !== myUser.id) return profile;
      const meta = myUser.user_metadata || {};
      const next = { ...profile };
      if (!next.bio && meta.bio) next.bio = String(meta.bio);
      if (!next.favorite_formula && meta.favorite_formula) next.favorite_formula = String(meta.favorite_formula);
      if (meta.profile_visibility === "friends") next.profile_visibility = "friends";
      if (next.partialFallback) {
        const effectiveDaily = Extras ? Extras.getEffectiveDailyStreak(dailyState) : dailyState.dailyStreak || 0;
        next.can_view_stats = true;
        next.badges_count = gameState.unlockedBadges.size;
        next.progress_summary = {
          total_score: getTotalScore(),
          completed_level_keys: Array.from(gameState.levelScores.keys()),
          completed_levels_count: getTotalCompletedCount(),
          no_assist_count: gameState.noAssistLevels.size,
          unlocked_badges: Array.from(gameState.unlockedBadges),
          best_streak: gameState.bestStreak,
          current_streak: gameState.currentStreak,
          highest_unlocked_world_index: gameState.highestUnlockedWorldIndex,
          daily_streak: effectiveDaily,
          best_daily_streak: dailyState.bestDailyStreak || effectiveDaily,
          daily_total_points: dailyState.dailyTotalPoints || 0,
        };
      }
      return next;
    }

    function renderProfileInto(view, rawProfile, mode = "modal") {
      if (!view || !rawProfile) return;
      const profile = enrichSelfProfileFallback(rawProfile);
      const myUserId = getSocialUserId();
      const targetId = profile.user_id;
      const isSelf = Boolean(myUserId && targetId === myUserId);
      const reloadSelfView = () => {
        if (mode === "inline") {
          openInlinePlayerProfile(targetId, { silentLoading: true, openMobileDetail: false });
        } else {
          openPlayerProfileModal(targetId, { silentLoading: true });
        }
      };

      const localRel = !isSelf && isPlayerLoggedIn() ? getRelationshipForUser(targetId) : null;
      const relStatus = isSelf
        ? "self"
        : localRel
          ? localRel.status
          : profile.relationship_status || "none";
      const relDir = localRel ? localRel.direction : profile.relationship_direction || null;
      const relObj =
        localRel ||
        (profile.friendship_id
          ? {
              id: profile.friendship_id,
              otherId: targetId,
              otherUsername: profile.username,
              status: relStatus,
              direction: relDir,
            }
          : null);

      if (view.username) view.username.textContent = profile.username || "Player";
      if (view.titlePill) {
        view.titlePill.textContent = computeProfileTitle(profile);
        view.titlePill.hidden = false;
      }
      if (view.relPill) {
        const relLabel = isSelf
          ? "You"
          : relStatus === "accepted"
            ? "Friends"
            : relStatus === "pending" && relDir === "outgoing"
              ? "Request Sent"
              : relStatus === "pending" && relDir === "incoming"
                ? "Wants to be Friends"
                : "";
        view.relPill.textContent = relLabel;
        view.relPill.hidden = !relLabel;
      }
      if (view.activityPill) {
        if (isUserOnlineNow(targetId)) {
          view.activityPill.textContent = "🟢 Online";
          view.activityPill.hidden = false;
        } else {
          view.activityPill.textContent = "";
          view.activityPill.hidden = true;
        }
      }
      if (view.formulaPill) {
        if (profile.favorite_formula) {
          view.formulaPill.textContent = `⚡ Fav: ${profile.favorite_formula}`;
          view.formulaPill.hidden = false;
        } else {
          view.formulaPill.hidden = true;
        }
      }
      if (view.privacyPill) {
        if (profile.profile_visibility === "friends") {
          view.privacyPill.textContent = "🔒 Friends Only";
          view.privacyPill.hidden = false;
        } else {
          view.privacyPill.hidden = true;
        }
      }
      if (view.bio) {
        if (profile.bio) {
          view.bio.textContent = `“${profile.bio}”`;
          view.bio.hidden = false;
        } else {
          view.bio.hidden = true;
        }
      }

      if (view.actions) {
        view.actions.innerHTML = "";
        if (isSelf) {
          const editBtn = document.createElement("button");
          editBtn.type = "button";
          editBtn.className = "btn btn--primary btn--sm";
          editBtn.textContent = "✏️ Edit profile";
          editBtn.addEventListener("click", () => {
            playSound("playClick");
            if (mode === "modal" && ppOverlay) {
              ppOverlay.hidden = true;
              ppState.currentUserId = null;
            }
            if (window.FFSettings) window.FFSettings.open("profile");
            else openProfileModal();
          });
          view.actions.appendChild(editBtn);
          if (window.FFProfile?.share) {
            const shareBtn=document.createElement("button");
            shareBtn.type="button";shareBtn.className="btn btn--secondary btn--sm";
            shareBtn.textContent="Share achievement card";
            const shareStatus=document.createElement("p");shareStatus.setAttribute("role","status");
            shareBtn.addEventListener("click",()=>window.FFProfile.share(profile,WORLDS,BADGES,normalizeScoreKey,Extras,shareStatus));
            view.actions.append(shareBtn,shareStatus);
          }
          if (isAllCampaignCompleted()) {
            const certBtn=document.createElement("button");certBtn.type="button";certBtn.className="btn btn--secondary btn--sm";
            certBtn.textContent="View certificate";certBtn.addEventListener("click",()=>{if(ppOverlay)ppOverlay.hidden=true;openCertificateModal()});
            view.actions.appendChild(certBtn);
          }
        } else if (!isPlayerLoggedIn()) {
          const loginBtn = document.createElement("button");
          loginBtn.type = "button";
          loginBtn.className = "btn btn--primary btn--sm";
          loginBtn.textContent = "Log in to Add Friend";
          loginBtn.addEventListener("click", () => {
            playSound("playClick");
            if (mode === "modal" && ppOverlay) {
              ppOverlay.hidden = true;
              ppState.currentUserId = null;
            }
            const authOverlayEl = document.getElementById("auth-overlay");
            if (authOverlayEl) authOverlayEl.hidden = false;
          });
          view.actions.appendChild(loginBtn);
        } else if (relStatus === "accepted") {
          const friendPayload = {
            otherId: targetId,
            otherUsername: profile.username || "Friend",
            id: relObj && relObj.id,
          };
          const duelBtn = document.createElement("button");
          duelBtn.type = "button";
          duelBtn.className = "btn btn--primary btn--sm";
          duelBtn.textContent = "⚔️ Challenge to Duel";
          duelBtn.addEventListener("click", async () => {
            if (mode === "modal" && ppOverlay) {
              ppOverlay.hidden = true;
              ppState.currentUserId = null;
            }
            await handleChallengeFriend(friendPayload, duelBtn);
          });
          view.actions.appendChild(duelBtn);

          if (relObj && relObj.id) {
            const unfriendBtn = document.createElement("button");
            unfriendBtn.type = "button";
            unfriendBtn.className = "btn btn--ghost btn--sm";
            unfriendBtn.textContent = "Unfriend";
            unfriendBtn.addEventListener("click", () => {
              playSound("playClick");
              friendsState.pendingUnfriend = friendPayload;
              if (unfriendTextEl) {
                unfriendTextEl.textContent = `Remove ${friendPayload.otherUsername} from your friends list? Both of you will no longer see each other as friends.`;
              }
              if (unfriendOverlay) unfriendOverlay.hidden = false;
            });
            view.actions.appendChild(unfriendBtn);
          }
        } else if (relStatus === "pending" && relDir === "outgoing" && relObj && relObj.id) {
          view.actions.appendChild(
            createCancelPendingRequestButton(relObj, profile.username, (ok, msg) => {
              showViewProfileStatus(view, msg, !ok);
              if (ok) reloadSelfView();
            })
          );
        } else if (relStatus === "pending" && relDir === "incoming" && relObj && relObj.id) {
          const acceptBtn = document.createElement("button");
          acceptBtn.type = "button";
          acceptBtn.className = "btn btn--primary btn--sm";
          acceptBtn.textContent = "Accept Friend Request";
          acceptBtn.addEventListener("click", async () => {
            playSound("playClick");
            acceptBtn.disabled = true;
            const res = await CloudLB.acceptFriendRequest(relObj.id);
            if (!res || !res.ok) {
              acceptBtn.disabled = false;
              showViewProfileStatus(view, (res && res.message) || "Could not accept request.", true);
              return;
            }
            showViewProfileStatus(view, `${profile.username} added to your friends list!`, false);
            await refreshFriendships();
            reloadSelfView();
          });

          const declineBtn = document.createElement("button");
          declineBtn.type = "button";
          declineBtn.className = "btn btn--ghost btn--sm";
          declineBtn.textContent = "Decline";
          declineBtn.addEventListener("click", async () => {
            playSound("playClick");
            declineBtn.disabled = true;
            const res = await CloudLB.deleteFriendship(relObj.id, targetId);
            if (!res || !res.ok) {
              declineBtn.disabled = false;
              showViewProfileStatus(view, (res && res.message) || "Could not decline request.", true);
              return;
            }
            removeLocalRelationship(relObj.id, targetId);
            showViewProfileStatus(view, `Declined request from ${profile.username}.`, false);
            await refreshFriendships();
            reloadSelfView();
          });
          view.actions.append(acceptBtn, declineBtn);
        } else {
          const addBtn = document.createElement("button");
          addBtn.type = "button";
          addBtn.className = "btn btn--primary btn--sm";
          addBtn.textContent = "Add Friend";
          addBtn.addEventListener("click", () => {
            triggerAddFriendRequest(targetId, profile.username, addBtn, (ok, msg) => {
              showViewProfileStatus(view, msg, !ok);
              if (ok) reloadSelfView();
            });
          });
          view.actions.appendChild(addBtn);
        }
      }

      window.FFProfile?.renderPublic(view,profile,WORLDS,BADGES,normalizeScoreKey,chapterTitles);
      if (!profile.can_view_stats) {
        if (view.statsWrap) view.statsWrap.hidden = true;
        if (view.privateNotice) view.privateNotice.hidden = false;
        if (view.privateBadges) {
          const bCount = Number(profile.badges_count) || 0;
          view.privateBadges.textContent = `🏅 ${bCount} / ${BADGES.length} Badges Earned`;
        }
        return;
      }

      if (view.privateNotice) view.privateNotice.hidden = true;
      if (view.statsWrap) view.statsWrap.hidden = false;

      const prog = profile.progress_summary || {};
      const lb = profile.leaderboard_summary || {};
      const completedSet = new Set(
        Array.isArray(prog.completed_level_keys)
          ? prog.completed_level_keys.map((k) => normalizeScoreKey(String(k)))
          : []
      );
      const totalLevels = getTotalLevelCount();
      const levelsSolvedCount = completedSet.size || Number(prog.completed_levels_count) || 0;

      if (view.totalScore) view.totalScore.textContent = String(Number(prog.total_score) || 0);
      if (view.globalRank) {
        view.globalRank.textContent = lb.campaign_rank ? `#${lb.campaign_rank}` : "Unranked";
      }
      if (view.levelsDone) {
        view.levelsDone.textContent =
          profile.partialFallback && !completedSet.size ? "Sync pending" : `${levelsSolvedCount} / ${totalLevels}`;
      }
      if (view.bestStreak) view.bestStreak.textContent = `🔥 ${Number(prog.best_streak) || 0}`;
      if (view.dailyStreak) {
        const dNow = Number(prog.daily_streak) || 0;
        const dBest = Number(prog.best_daily_streak) || dNow;
        view.dailyStreak.textContent = dBest > dNow ? `${dNow}d (Best ${dBest}d)` : `${dNow}d`;
      }
      if (view.puristCount) view.puristCount.textContent = String(Number(prog.no_assist_count) || 0);

      if (view.bestCampaign) view.bestCampaign.textContent = `${Number(lb.best_campaign) || 0} pts`;
      if (view.bestTimed) {
        const ts = Number(lb.best_timed_score) || 0;
        const tSec = typeof lb.best_timed_sec === "number" ? ` · ${lb.best_timed_sec.toFixed(1)}s` : "";
        view.bestTimed.textContent = ts > 0 ? `${ts} pts${tSec}` : "No timed run";
      }
      if (view.bestWeekend) view.bestWeekend.textContent = `${Number(lb.best_weekend) || 0} pts`;

      const hiIdx = Math.min(WORLDS.length - 1, Math.max(0, Number(prog.highest_unlocked_world_index) || 0));
      const hiWorld = WORLDS[hiIdx];
      if (view.highestWorld) {
        view.highestWorld.textContent = hiWorld ? `Highest: W${hiWorld.worldNumber} ${hiWorld.title}` : "";
      }
      if (view.worldsBars) {
        view.worldsBars.innerHTML = "";
        WORLDS.forEach((w) => {
          const doneInWorld = w.levels.filter((lvl) => completedSet.has(levelKey(w.worldNumber, lvl.levelNumber))).length;
          const pct = w.levels.length ? Math.round((doneInWorld / w.levels.length) * 100) : 0;
          const card = document.createElement("div");
          card.className = `pp-world-mini${doneInWorld >= w.levels.length ? " pp-world-mini--done" : ""}`;
          const top = document.createElement("div");
          top.className = "pp-world-mini__top";
          const wLabel = document.createElement("span");
          wLabel.textContent = `World ${w.worldNumber}`;
          const wCount = document.createElement("span");
          wCount.textContent = doneInWorld >= w.levels.length ? `✓ ${doneInWorld}/${w.levels.length}` : `${doneInWorld}/${w.levels.length}`;
          top.append(wLabel, wCount);
          const wTitle = document.createElement("div");
          wTitle.className = "pp-world-mini__title";
          wTitle.textContent = w.title;
          const bar = document.createElement("div");
          bar.className = "pp-world-mini__bar";
          const fill = document.createElement("div");
          fill.className = "pp-world-mini__fill";
          fill.style.width = `${pct}%`;
          bar.appendChild(fill);
          card.append(top, wTitle, bar);
          card.title = `World ${w.worldNumber}: ${w.title} (${doneInWorld}/${w.levels.length})`;
          view.worldsBars.appendChild(card);
        });
      }

      const unlockedIds = new Set(Array.isArray(prog.unlocked_badges) ? prog.unlocked_badges : []);
      if (view.badgesCount) view.badgesCount.textContent = `${unlockedIds.size} / ${BADGES.length} Earned`;
      if (view.badgesGrid) {
        view.badgesGrid.innerHTML = "";
        const sortedBadges = [
          ...BADGES.filter((b) => unlockedIds.has(b.id)),
          ...BADGES.filter((b) => !unlockedIds.has(b.id)),
        ];
        sortedBadges.forEach((b) => {
          const earned = unlockedIds.has(b.id);
          const chip = document.createElement("span");
          chip.className = `pp-badge-chip${earned ? "" : " pp-badge-chip--locked"}`;
          chip.textContent = `${b.icon} ${b.name}`;
          chip.title = b.description;
          view.badgesGrid.appendChild(chip);
        });
      }

      const duel = profile.duel_summary;
      if (view.duelStats) {
        view.duelStats.innerHTML = "";
        const statsEntries = duel
          ? [
              { label: "1v1 Duels", val: String(duel.played || 0) },
              {
                label: "Wins / Losses",
                val: `${duel.wins || 0}W – ${duel.losses || 0}L${duel.ties ? ` – ${duel.ties}T` : ""}`,
              },
              { label: "Win Rate", val: duel.played ? `${duel.win_rate || 0}%` : "—" },
            ]
          : [
              { label: "1v1 Duels", val: "—" },
              { label: "Wins / Losses", val: "—" },
              { label: "Win Rate", val: "—" },
            ];
        statsEntries.forEach((item) => {
          const pill = document.createElement("div");
          pill.className = "pp-mode-pill";
          const lbl = document.createElement("span");
          lbl.textContent = item.label;
          const strong = document.createElement("strong");
          strong.textContent = item.val;
          pill.append(lbl, strong);
          view.duelStats.appendChild(pill);
        });
      }
      if (view.duelRate) {
        view.duelRate.textContent = duel
          ? duel.played > 0
            ? `${duel.win_rate || 0}% Win Rate`
            : "No completed duels yet"
          : "Run profile SQL to unlock duel records";
      }
      if (view.h2hBanner) {
        const h2h = duel && duel.h2h;
        if (!isSelf && h2h && h2h.played > 0) {
          view.h2hBanner.textContent = `⚔️ Head-to-Head vs. You: ${h2h.viewer_wins || 0}W – ${
            h2h.target_wins || 0
          }L${h2h.ties ? ` – ${h2h.ties}T` : ""} (${h2h.played} duel${h2h.played === 1 ? "" : "s"})`;
          view.h2hBanner.hidden = false;
        } else {
          view.h2hBanner.hidden = true;
        }
      }
    }

    function resetInlineProfilePane() {
      friendsState.selectedProfileUserId = null;
      if (friendsScreen) friendsScreen.classList.remove("friends-screen--detail-open");
      if (inlinePpEmpty) inlinePpEmpty.hidden = false;
      if (inlinePpCard) inlinePpCard.hidden = true;
      renderAllFriendsUI();
    }

    async function openInlinePlayerProfile(targetUserId, opts = {}) {
      const cleanId = String(targetUserId || "").trim();
      if (!ppInlineView || !inlinePpCard || !cleanId || !CloudLB || !CloudLB.fetchPlayerPublicProfile) return;
      friendsState.selectedProfileUserId = cleanId;
      ppState.inlineSeq += 1;
      const reqId = ppState.inlineSeq;

      if (friendsScreen && opts.openMobileDetail !== false) {
        friendsScreen.classList.add("friends-screen--detail-open");
        const scrollVp = document.getElementById("ff-scroll-viewport");
        if (scrollVp) scrollVp.scrollTop = 0;
        if (typeof window.scrollTo === "function") window.scrollTo({ top: 0, behavior: "auto" });
      }
      if (inlinePpEmpty) inlinePpEmpty.hidden = true;
      inlinePpCard.hidden = false;
      renderAllFriendsUI();

      window.FFProfile?.clearPublic(ppInlineView);
      if (!opts.silentLoading) {
        showViewProfileStatus(ppInlineView, "");
        if (ppInlineView.username) ppInlineView.username.textContent = "Loading profile...";
        if (ppInlineView.titlePill) ppInlineView.titlePill.hidden = true;
        if (ppInlineView.relPill) ppInlineView.relPill.hidden = true;
        if (ppInlineView.formulaPill) ppInlineView.formulaPill.hidden = true;
        if (ppInlineView.privacyPill) ppInlineView.privacyPill.hidden = true;
        if (ppInlineView.bio) ppInlineView.bio.hidden = true;
        if (ppInlineView.actions) ppInlineView.actions.innerHTML = "";
        if (ppInlineView.statsWrap) ppInlineView.statsWrap.hidden = true;
        if (ppInlineView.privateNotice) ppInlineView.privateNotice.hidden = true;
        if (ppInlineView.loading) ppInlineView.loading.hidden = false;
      }

      const res = await CloudLB.fetchPlayerPublicProfile(cleanId);
      if (reqId !== ppState.inlineSeq) return;
      if (ppInlineView.loading) ppInlineView.loading.hidden = true;

      if (!res || !res.ok || !res.profile) {
        if (ppInlineView.username) ppInlineView.username.textContent = "Player Profile";
        showViewProfileStatus(ppInlineView, (res && res.message) || "Could not load player profile.", true);
        return;
      }
      renderProfileInto(ppInlineView, res.profile, "inline");
    }

    async function openPlayerProfileModal(targetUserId, opts = {}) {
      const cleanId = String(targetUserId || "").trim();
      if (!ppOverlay || !ppModalView || !cleanId || !CloudLB || !CloudLB.fetchPlayerPublicProfile) return;
      ppState.currentUserId = cleanId;
      ppState.requestSeq += 1;
      const reqId = ppState.requestSeq;

      window.FFProfile?.clearPublic(ppModalView);
      if (!opts.silentLoading) {
        showViewProfileStatus(ppModalView, "");
        if (ppModalView.username) ppModalView.username.textContent = "Loading profile...";
        if (ppModalView.titlePill) ppModalView.titlePill.hidden = true;
        if (ppModalView.relPill) ppModalView.relPill.hidden = true;
        if (ppModalView.formulaPill) ppModalView.formulaPill.hidden = true;
        if (ppModalView.privacyPill) ppModalView.privacyPill.hidden = true;
        if (ppModalView.bio) ppModalView.bio.hidden = true;
        if (ppModalView.actions) ppModalView.actions.innerHTML = "";
        if (ppModalView.statsWrap) ppModalView.statsWrap.hidden = true;
        if (ppModalView.privateNotice) ppModalView.privateNotice.hidden = true;
        if (ppModalView.loading) ppModalView.loading.hidden = false;
      }
      ppOverlay.hidden = false;

      if (cleanId !== getSocialUserId() && isPlayerLoggedIn() && (!friendsState.friendships || !friendsState.friendships.length)) {
        await refreshFriendships();
      }

      let res;
      try { res = await CloudLB.fetchPlayerPublicProfile(cleanId); } catch { res = null; }
      if (reqId !== ppState.requestSeq || ppOverlay.hidden) return;
      if (ppModalView.loading) ppModalView.loading.hidden = true;

      if ((!res || !res.ok || !res.profile) && cleanId === getSocialUserId()) {
        renderProfileInto(ppModalView, {user_id:cleanId, username:getSocialPlayerName(), partialFallback:true, can_view_stats:true}, "modal");
        showViewProfileStatus(ppModalView, "Offline profile • cloud ranks and customization will sync when connected.", false);
        return;
      }
      if (!res || !res.ok || !res.profile) {
        if (ppModalView.username) ppModalView.username.textContent = "Player Profile";
        showViewProfileStatus(ppModalView, (res && res.message) || "Could not load player profile.", true);
        return;
      }
      renderProfileInto(ppModalView, res.profile, "modal");
    }

    window.__openOwnProfile = (targetUserId) => openPlayerProfileModal(targetUserId);
    window.__openPlayerProfile = (targetUserId, opts) => {
      if (friendsScreen && currentScreenEl === friendsScreen) {
        return openInlinePlayerProfile(targetUserId, opts);
      }
      return openPlayerProfileModal(targetUserId, opts);
    };

    if (ppCloseBtn) {
      ppCloseBtn.addEventListener("click", () => {
        playSound("playClick");
        ppState.currentUserId = null;
        if (ppOverlay) ppOverlay.hidden = true;
      });
    }
    if (ppOverlay) {
      ppOverlay.addEventListener("click", (e) => {
        if (e.target === ppOverlay) {
          ppState.currentUserId = null;
          ppOverlay.hidden = true;
        }
      });
    }

    if (Realtime && Realtime.onModSyncPing) {
      Realtime.onModSyncPing(async (ping) => {
        const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
        if (!user || !ping) return;
        if (ping.kind === "chat") {
          if (isAccountActiveForSocial() && typeof window.__loadAuthedChatOnStateReady === "function") {
            await window.__loadAuthedChatOnStateReady(true);
          }
        } else if (ping.kind === "profile" && (!ping.targetUserId || ping.targetUserId === user.id)) {
          if (typeof window.__syncAccountStatusGate === "function") {
            await window.__syncAccountStatusGate();
          }
        }
      });
    }

    if (Realtime && Realtime.onDbChange) {
      Realtime.onDbChange(async (table, changeType, record) => {
        const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
        if (!user) return;

        if (table === "profiles" && record) {
          if (record.id === user.id && typeof window.__syncAccountStatusGate === "function") {
            await window.__syncAccountStatusGate();
          }
          if (typeof window.__refreshAdminPanelIfOpen === "function") {
            window.__refreshAdminPanelIfOpen(record.id);
          }
          return;
        }

        if (table === "global_chat_messages" && record) {
          if (isAccountActiveForSocial()) {
            if (record.is_deleted) {
              mergeGlobalChatMessages([{ id: record.id, is_deleted: true }], false);
            } else {
              mergeGlobalChatMessages(
                [
                  {
                    id: record.id,
                    tabId: record.tab_id || "",
                    userId: record.user_id || null,
                    name: record.username || record.name || "Player",
                    text: record.text || "",
                    ts: record.created_at ? Date.parse(record.created_at) : Date.now(),
                  },
                ],
                changeType === "INSERT" && record.user_id !== user.id
              );
            }
          }
          if (typeof window.__refreshAdminPanelIfOpen === "function") {
            window.__refreshAdminPanelIfOpen(record.user_id || null);
          }
          return;
        }

        if (table === "moderation_actions") {
          if (typeof window.__refreshAdminPanelIfOpen === "function") {
            window.__refreshAdminPanelIfOpen(record && record.target_user_id ? record.target_user_id : null, true);
          }
          return;
        }

        if (table === "notifications" || table === "notification_reads" || table === "notification_settings" || table === "admin_actions") {
          if (typeof window.__onNotificationsRealtimeEvent === "function") {
            window.__onNotificationsRealtimeEvent(table, changeType, record);
          }
          if (typeof window.__refreshAdminNotificationsIfOpen === "function") {
            window.__refreshAdminNotificationsIfOpen();
          }
          return;
        }

        if (table === "player_progress" && record && record.user_id === user.id) {
          if (typeof window.__syncCloudProgress === "function") {
            window.__syncCloudProgress(true, record);
          }
          return;
        }

        if (table === "friendships") {
          await refreshFriendships();
          if (friendsState.selectedProfileUserId && inlinePpCard && !inlinePpCard.hidden) {
            openInlinePlayerProfile(friendsState.selectedProfileUserId, {
              silentLoading: true,
              openMobileDetail: false,
            });
          }
          if (ppOverlay && !ppOverlay.hidden && ppState.currentUserId) {
            openPlayerProfileModal(ppState.currentUserId, { silentLoading: true });
          }
          return;
        }

        if (table === "duel_invites" && record) {
          if (record.receiver_id === user.id) {
            if (record.status === "pending" && changeType !== "DELETE") {
              const senderName =
                CloudLB && CloudLB.fetchProfileUsername
                  ? await CloudLB.fetchProfileUsername(record.sender_id)
                  : "Friend";
              showIncomingDuelInvitePopup({ ...record, senderUsername: senderName });
            } else if (
              duelInviteState.activeIncoming &&
              duelInviteState.activeIncoming.id === record.id &&
              record.status !== "pending"
            ) {
              hideIncomingDuelInvitePopup();
            }
          }

          if (
            record.sender_id === user.id &&
            duelInviteState.outgoing &&
            duelInviteState.outgoing.id === record.id &&
            record.status !== "pending"
          ) {
            const out = duelInviteState.outgoing;
            clearOutgoingDuelInviteTimer();
            duelInviteState.outgoing = null;
            if (record.status === "accepted") {
              showDuelNotice(
                `${out.receiverUsername} accepted your duel invite! Click Start Match Now when ready.`,
                false
              );
            } else if (record.status === "declined") {
              showDuelNotice(`${out.receiverUsername} declined your duel invite.`, true);
            } else if (record.status === "expired") {
              showDuelNotice(
                `Duel invite to ${out.receiverUsername} expired (no response within 2 minutes).`,
                true
              );
            }
          }
        }
      });
    }

    window.__refreshFriendsAndInvites = async function () {
      await refreshFriendships();
      await refreshIncomingDuelInvites();
      if (friendsScreen && currentScreenEl === friendsScreen) {
        loadPlayersDirectory({ reset: true });
      }
    };

    window.__onUserSignedOut = function () {
      friendsState.friendships = [];
      friendsState.friendshipsLoadedOnce = false;
      friendsState.directoryPlayers = [];
      friendsState.directoryHasMore = false;
      friendsState.directoryTotal = 0;
      friendsState.directoryLoadedOnce = false;
      friendsState.searchQuery = "";
      friendsState.pendingUnfriend = null;
      if (friendsSearchInput) friendsSearchInput.value = "";
      if (friendsSearchClearBtn) friendsSearchClearBtn.hidden = true;
      if (unfriendOverlay) unfriendOverlay.hidden = true;
      ppState.currentUserId = null;
      if (ppOverlay) ppOverlay.hidden = true;
      resetInlineProfilePane();
      if (friendsScreen && currentScreenEl === friendsScreen) {
        switchScreen(startScreen);
      }
      clearOutgoingDuelInviteTimer();
      duelInviteState.outgoing = null;
      hideIncomingDuelInvitePopup();
      renderAllFriendsUI();
    };

    if (isPlayerLoggedIn()) {
      window.__refreshFriendsAndInvites();
    } else {
      updateFriendsBadge();
    }
  })();

  // ---- Account Management Modal (Deactivate & Permanent Delete) ----
  (function initAccountManagementUI() {
    const accountOverlay = document.getElementById("account-overlay");
    const accountSub = document.getElementById("account-modal-sub");
    const accountCloseBtn = document.getElementById("account-close-btn");
    const accountStatusEl = document.getElementById("account-global-status");

    const deactOpenBtn = document.getElementById("deactivate-open-btn");
    const deactConfirmBox = document.getElementById("deactivate-confirm-box");
    const deactCancelBtn = document.getElementById("deactivate-cancel-btn");
    const deactConfirmBtn = document.getElementById("deactivate-confirm-btn");

    const delForm = document.getElementById("delete-account-form");
    const delConfirmInput = document.getElementById("delete-confirm-input");
    const delPasswordInput = document.getElementById("delete-password-input");
    const delStatusEl = document.getElementById("delete-account-status");
    const delSubmitBtn = document.getElementById("delete-account-submit-btn");

    function showAccountStatus(el, msg, isErr) {
      if (!el) return;
      if (!msg) {
        el.hidden = true;
        el.textContent = "";
        el.classList.remove("friends-status--error");
        return;
      }
      el.textContent = msg;
      el.classList.toggle("friends-status--error", Boolean(isErr));
      el.hidden = false;
    }

    function openAccountModal() {
      const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
      if (!user) {
        if (typeof window.__openAuthModal === "function") window.__openAuthModal("login");
        return;
      }
      if (accountSub) {
        accountSub.textContent = `${getSocialPlayerName()} (${user.email || "Signed-in Player"})`;
      }
      showAccountStatus(accountStatusEl, "");
      showAccountStatus(delStatusEl, "");
      if (deactConfirmBox) deactConfirmBox.hidden = true;
      if (deactOpenBtn) deactOpenBtn.hidden = false;
      if (delConfirmInput) delConfirmInput.value = "";
      if (delPasswordInput) delPasswordInput.value = "";
      if (delSubmitBtn) delSubmitBtn.disabled = false;
      if (deactConfirmBtn) deactConfirmBtn.disabled = false;
      if (accountOverlay) accountOverlay.hidden = false;
    }
    window.__openAccountModal = openAccountModal;

    if (accountCloseBtn) {
      accountCloseBtn.addEventListener("click", () => {
        playSound("playClick");
        if (accountOverlay) accountOverlay.hidden = true;
      });
    }
    if (accountOverlay) {
      accountOverlay.addEventListener("click", (e) => {
        if (e.target === accountOverlay) accountOverlay.hidden = true;
      });
    }

    if (deactOpenBtn) {
      deactOpenBtn.addEventListener("click", () => {
        playSound("playClick");
        showAccountStatus(accountStatusEl, "");
        if (deactConfirmBox) deactConfirmBox.hidden = false;
        deactOpenBtn.hidden = true;
      });
    }
    if (deactCancelBtn) {
      deactCancelBtn.addEventListener("click", () => {
        playSound("playClick");
        if (deactConfirmBox) deactConfirmBox.hidden = true;
        if (deactOpenBtn) deactOpenBtn.hidden = false;
      });
    }
    if (deactConfirmBtn) {
      deactConfirmBtn.addEventListener("click", async () => {
        if (!CloudLB || !CloudLB.deactivateOwnAccount) return;
        playSound("playClick");
        deactConfirmBtn.disabled = true;
        const res = await CloudLB.deactivateOwnAccount();
        deactConfirmBtn.disabled = false;
        if (!res || !res.ok) {
          showAccountStatus(accountStatusEl, (res && res.message) || "Could not deactivate account.", true);
          return;
        }
        if (CloudLB.signOut) await CloudLB.signOut();
        if (accountOverlay) accountOverlay.hidden = true;
        if (typeof window.__resetToGuestState === "function") window.__resetToGuestState();
        if (typeof window.__openAuthModal === "function") {
          window.__openAuthModal("login", {
            promptText: "Your account has been deactivated. Sign in anytime to reactivate it.",
          });
        }
      });
    }

    if (delForm) {
      delForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!CloudLB || !CloudLB.deleteOwnAccount) return;
        playSound("playClick");
        const confirmText = delConfirmInput ? delConfirmInput.value.trim() : "";
        const password = delPasswordInput ? delPasswordInput.value : "";
        if (confirmText !== "DELETE") {
          showAccountStatus(delStatusEl, 'Please type "DELETE" in all caps to confirm.', true);
          return;
        }
        if (!password) {
          showAccountStatus(delStatusEl, "Please re-enter your current password.", true);
          return;
        }
        showAccountStatus(delStatusEl, "Deleting account permanently...", false);
        if (delSubmitBtn) delSubmitBtn.disabled = true;

        const res = await CloudLB.deleteOwnAccount(confirmText, password);
        if (delSubmitBtn) delSubmitBtn.disabled = false;
        if (!res || !res.ok) {
          showAccountStatus(delStatusEl, (res && res.message) || "Could not delete account.", true);
          return;
        }

        if (CloudLB.signOut) await CloudLB.signOut();
        if (accountOverlay) accountOverlay.hidden = true;
        if (typeof window.__resetToGuestState === "function") window.__resetToGuestState();
        if (typeof window.__openAuthModal === "function") {
          window.__openAuthModal("login", {
            promptText: "Your account has been permanently deleted and your chat messages anonymized.",
          });
        }
      });
    }
  })();

  // ---- Admin Moderation Panel (Role === 'admin' Only) ----
  (function initAdminModerationPanelUI() {
    const adminOpenBtns = document.querySelectorAll(".js-admin-open-btn");
    const adminOverlay = document.getElementById("admin-panel-overlay");
    const adminCloseBtn = document.getElementById("admin-mod-close-btn");

    const tabMonitorBtn = document.getElementById("mod-tab-monitor-btn");
    const tabNotifBtn = document.getElementById("mod-tab-notif-btn");
    const tabAuditBtn = document.getElementById("mod-tab-audit-btn");
    const monitorView = document.getElementById("mod-monitor-view");
    const notifView = document.getElementById("mod-notif-view");
    const auditView = document.getElementById("mod-audit-view");
    const modGlobalStatus = document.getElementById("mod-global-status");

    const searchForm = document.getElementById("mod-search-form");
    const searchUserInput = document.getElementById("mod-search-user-input");
    const searchKeywordInput = document.getElementById("mod-search-keyword-input");
    const searchFromInput = document.getElementById("mod-search-from-input");
    const searchToInput = document.getElementById("mod-search-to-input");
    const includeDeletedCheckbox = document.getElementById("mod-include-deleted-checkbox");
    const searchResetBtn = document.getElementById("mod-search-reset-btn");
    const matchedUsersBar = document.getElementById("mod-matched-users-bar");
    const feedTitle = document.getElementById("mod-feed-title");
    const feedCount = document.getElementById("mod-feed-count");
    const feedList = document.getElementById("mod-feed-list");

    const userEmptyEl = document.getElementById("mod-user-empty");
    const userDetailEl = document.getElementById("mod-user-detail");
    const userNameEl = document.getElementById("mod-user-name");
    const userRoleBadge = document.getElementById("mod-user-role-badge");
    const userStatusBadge = document.getElementById("mod-user-status-badge");
    const userMuteBadge = document.getElementById("mod-user-mute-badge");
    const userMetaEl = document.getElementById("mod-user-meta");
    const userSelfGuardEl = document.getElementById("mod-user-self-guard");
    const userActionsBar = document.getElementById("mod-user-actions-bar");
    const btnUnmute = document.getElementById("mod-btn-unmute");
    const btnUnsuspend = document.getElementById("mod-btn-unsuspend");
    const btnUnban = document.getElementById("mod-btn-unban");
    const sendMsgOpenBtn = document.getElementById("mod-send-msg-open-btn");
    const directMsgBox = document.getElementById("mod-direct-msg-box");
    const directMsgTitleInput = document.getElementById("mod-direct-msg-title");
    const directMsgBodyInput = document.getElementById("mod-direct-msg-body");
    const directMsgCancelBtn = document.getElementById("mod-direct-msg-cancel-btn");
    const directMsgSendBtn = document.getElementById("mod-direct-msg-send-btn");
    const userMessagesList = document.getElementById("mod-user-messages");
    const userActionsHistoryList = document.getElementById("mod-user-actions-history");
    const userNotifsList = document.getElementById("mod-user-notifs-list");

    const confirmBox = document.getElementById("mod-action-confirm-box");
    const confirmHeading = document.getElementById("mod-confirm-heading");
    const durationWrap = document.getElementById("mod-duration-wrap");
    const durationPreset = document.getElementById("mod-duration-preset");
    const customMinsWrap = document.getElementById("mod-custom-mins-wrap");
    const customMinsInput = document.getElementById("mod-custom-mins-input");
    const reasonInput = document.getElementById("mod-reason-input");
    const confirmCancelBtn = document.getElementById("mod-confirm-cancel-btn");
    const confirmSubmitBtn = document.getElementById("mod-confirm-submit-btn");

    const auditActionFilter = document.getElementById("mod-audit-action-filter");
    const auditTargetFilter = document.getElementById("mod-audit-target-filter");
    const auditRefreshBtn = document.getElementById("mod-audit-refresh-btn");
    const auditListEl = document.getElementById("mod-audit-list");

    const modState = {
      activeTab: "monitor",
      selectedUserId: null,
      selectedUserObj: null,
      pendingAction: null,
      pendingMessageId: null,
    };

    function isCurrentAdminActive() {
      const st = typeof window.__getAccountState === "function" ? window.__getAccountState() : null;
      return Boolean(st && st.role === "admin" && st.account_status === "active");
    }

    function showModStatus(msg, isErr) {
      if (!modGlobalStatus) return;
      if (!msg) {
        modGlobalStatus.hidden = true;
        modGlobalStatus.textContent = "";
        modGlobalStatus.classList.remove("friends-status--error");
        return;
      }
      modGlobalStatus.textContent = msg;
      modGlobalStatus.classList.toggle("friends-status--error", Boolean(isErr));
      modGlobalStatus.hidden = false;
    }

    function fmtTs(iso) {
      if (!iso) return "—";
      try {
        return new Date(iso).toLocaleString([], {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
      } catch {
        return String(iso);
      }
    }

    function setAdminTab(tab) {
      modState.activeTab = tab === "audit" ? "audit" : tab === "notif" ? "notif" : "monitor";
      const isAudit = modState.activeTab === "audit";
      const isNotif = modState.activeTab === "notif";
      const isMonitor = modState.activeTab === "monitor";
      if (tabMonitorBtn) {
        tabMonitorBtn.classList.toggle("btn--primary", isMonitor);
        tabMonitorBtn.classList.toggle("btn--ghost", !isMonitor);
        tabMonitorBtn.setAttribute("aria-selected", isMonitor ? "true" : "false");
      }
      if (tabNotifBtn) {
        tabNotifBtn.classList.toggle("btn--primary", isNotif);
        tabNotifBtn.classList.toggle("btn--ghost", !isNotif);
        tabNotifBtn.setAttribute("aria-selected", isNotif ? "true" : "false");
      }
      if (tabAuditBtn) {
        tabAuditBtn.classList.toggle("btn--primary", isAudit);
        tabAuditBtn.classList.toggle("btn--ghost", !isAudit);
        tabAuditBtn.setAttribute("aria-selected", isAudit ? "true" : "false");
      }
      if (monitorView) monitorView.hidden = !isMonitor;
      if (notifView) notifView.hidden = !isNotif;
      if (auditView) auditView.hidden = !isAudit;
      if (isAudit) loadAuditLog();
      else if (isNotif && typeof window.__loadModAdminNotificationsTab === "function") window.__loadModAdminNotificationsTab();
      else loadChatMonitor();
    }

    function closeConfirmStep() {
      modState.pendingAction = null;
      modState.pendingMessageId = null;
      if (confirmBox) confirmBox.hidden = true;
      if (reasonInput) reasonInput.value = "";
    }

    function openConfirmStep(action, messageId = null) {
      const target = modState.selectedUserObj;
      if (action !== "delete_message" && !target) {
        showModStatus("Select a user first.", true);
        return;
      }
      modState.pendingAction = action;
      modState.pendingMessageId = messageId;
      showModStatus("");
      if (confirmHeading) {
        const label = action.replace("_", " ").toUpperCase();
        const who = target ? target.username : "this message";
        confirmHeading.textContent = `Confirm ${label} for ${who}`;
      }
      const needsDuration = action === "mute" || action === "suspend";
      if (durationWrap) durationWrap.hidden = !needsDuration;
      if (customMinsWrap) customMinsWrap.hidden = !(needsDuration && durationPreset && durationPreset.value === "custom");
      if (reasonInput) reasonInput.value = "";
      if (confirmBox) confirmBox.hidden = false;
      if (reasonInput) reasonInput.focus();
    }

    function renderMatchedUsers(users) {
      if (!matchedUsersBar) return;
      matchedUsersBar.innerHTML = "";
      if (!Array.isArray(users) || users.length === 0) {
        matchedUsersBar.hidden = true;
        return;
      }
      matchedUsersBar.hidden = false;
      const lbl = document.createElement("span");
      lbl.className = "pp-section-sub";
      lbl.textContent = "Matched users:";
      matchedUsersBar.appendChild(lbl);

      users.forEach((u) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `btn btn--xs ${modState.selectedUserId === u.id ? "btn--primary" : "btn--ghost"}`;
        btn.textContent = `${u.username} (${u.account_status})`;
        btn.addEventListener("click", () => {
          playSound("playClick");
          loadUserModerationDetail(u.id);
        });
        matchedUsersBar.appendChild(btn);
      });
    }

    function renderFeedMessages(messages) {
      if (!feedList) return;
      feedList.innerHTML = "";
      const list = Array.isArray(messages) ? messages : [];
      if (feedCount) feedCount.textContent = `${list.length} message${list.length === 1 ? "" : "s"}`;
      if (list.length === 0) {
        const empty = document.createElement("div");
        empty.className = "friends-empty";
        empty.textContent = "No chat messages match the current filters.";
        feedList.appendChild(empty);
        return;
      }

      list.forEach((m) => {
        const row = document.createElement("div");
        row.className = `mod-msg-row${m.is_deleted ? " mod-msg-row--deleted" : ""}`;

        const top = document.createElement("div");
        top.className = "mod-msg-row__top";

        const left = document.createElement("div");
        if (m.user_id) {
          const uBtn = document.createElement("button");
          uBtn.type = "button";
          uBtn.className = "player-link-btn";
          uBtn.textContent = m.username || "Player";
          uBtn.addEventListener("click", () => {
            playSound("playClick");
            loadUserModerationDetail(m.user_id);
          });
          left.appendChild(uBtn);
        } else {
          const span = document.createElement("strong");
          span.textContent = m.username || "[deleted user]";
          left.appendChild(span);
        }
        if (m.is_deleted) {
          const delTag = document.createElement("span");
          delTag.className = "mod-deleted-tag";
          delTag.textContent = "DELETED";
          left.appendChild(delTag);
        }

        const right = document.createElement("div");
        right.style.display = "flex";
        right.style.alignItems = "center";
        right.style.gap = "6px";

        const timeEl = document.createElement("span");
        timeEl.className = "pp-section-sub";
        timeEl.textContent = fmtTs(m.created_at);
        right.appendChild(timeEl);

        if (!m.is_deleted) {
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "btn btn--outline-danger btn--xs";
          delBtn.textContent = "Delete";
          delBtn.addEventListener("click", async () => {
            playSound("playClick");
            if (m.user_id) {
              await loadUserModerationDetail(m.user_id);
            }
            openConfirmStep("delete_message", m.id);
          });
          right.appendChild(delBtn);
        }

        top.append(left, right);

        const body = document.createElement("div");
        body.className = "mod-msg-row__body";
        body.textContent = String(m.text || "");

        row.append(top, body);
        feedList.appendChild(row);
      });
    }

    async function loadChatMonitor() {
      if (!isCurrentAdminActive() || !CloudLB || !CloudLB.adminSearchChatMessages) return;
      if (feedList) {
        feedList.innerHTML = '<div class="friends-empty">Loading chat messages...</div>';
      }
      const prefix = searchUserInput ? searchUserInput.value.trim() : "";
      const kw = searchKeywordInput ? searchKeywordInput.value.trim() : "";
      const fromVal = searchFromInput && searchFromInput.value ? `${searchFromInput.value}T00:00:00` : null;
      const toVal = searchToInput && searchToInput.value ? `${searchToInput.value}T23:59:59` : null;
      const includeDeleted = includeDeletedCheckbox ? Boolean(includeDeletedCheckbox.checked) : true;

      if (feedTitle) {
        feedTitle.textContent = prefix ? `Messages matching "${prefix}"` : "Recent Chat Messages";
      }

      const res = await CloudLB.adminSearchChatMessages({
        usernamePrefix: prefix,
        keyword: kw,
        fromIso: fromVal ? new Date(fromVal).toISOString() : null,
        toIso: toVal ? new Date(toVal).toISOString() : null,
        includeDeleted,
        limit: 120,
      });

      if (!res || !res.ok) {
        showModStatus((res && res.message) || "Failed loading chat messages.", true);
        if (feedList) feedList.innerHTML = "";
        return;
      }

      renderMatchedUsers(res.matched_users || []);
      renderFeedMessages(res.messages || []);
      if (prefix && Array.isArray(res.matched_users) && res.matched_users.length === 1) {
        loadUserModerationDetail(res.matched_users[0].id);
      }
    }

    async function loadUserModerationDetail(userId) {
      if (!isCurrentAdminActive() || !userId || !CloudLB || !CloudLB.adminGetUserModerationDetail) return;
      modState.selectedUserId = userId;
      closeConfirmStep();
      if (userEmptyEl) userEmptyEl.hidden = true;
      if (userDetailEl) userDetailEl.hidden = false;
      if (userMetaEl) userMetaEl.textContent = "Loading user details...";

      const res = await CloudLB.adminGetUserModerationDetail({ userId });
      if (!res || !res.ok || !res.user) {
        showModStatus((res && res.message) || "Could not load user.", true);
        return;
      }

      const u = res.user;
      modState.selectedUserObj = u;
      const myUid = getSocialUserId();
      const isProtected = (myUid && u.id === myUid) || u.role === "admin";
      const nowMs = Date.now();
      const isMuted = Boolean(u.muted_until && Date.parse(u.muted_until) > nowMs);

      if (userNameEl) userNameEl.textContent = u.username;
      if (userRoleBadge) userRoleBadge.textContent = `Role: ${u.role}`;
      if (userStatusBadge) {
        userStatusBadge.textContent = `Status: ${u.account_status}`;
        userStatusBadge.className = `mod-status-pill${
          u.account_status === "banned" || u.account_status === "suspended"
            ? " mod-status-pill--danger"
            : u.account_status === "deactivated"
              ? " mod-status-pill--warn"
              : ""
        }`;
      }
      if (userMuteBadge) {
        userMuteBadge.hidden = !isMuted;
        if (isMuted) userMuteBadge.textContent = `Muted until ${fmtTs(u.muted_until)}`;
      }
      if (userMetaEl) {
        const lines = [
          `Joined: ${fmtTs(u.created_at)} · Total messages: ${Number(u.message_count) || 0}`,
        ];
        if (u.status_until) lines.push(`Status expires: ${fmtTs(u.status_until)}`);
        if (u.status_reason) lines.push(`Reason: ${u.status_reason}`);
        userMetaEl.textContent = lines.join(" | ");
      }

      if (userSelfGuardEl) {
        if (isProtected) {
          userSelfGuardEl.textContent =
            myUid && u.id === myUid
              ? "Admins cannot take moderation action against themselves."
              : "Admins cannot take moderation action against other admins.";
          userSelfGuardEl.hidden = false;
        } else {
          userSelfGuardEl.hidden = true;
        }
      }
      if (userActionsBar) {
        userActionsBar.hidden = isProtected;
      }
      if (btnUnmute) btnUnmute.hidden = !isMuted;
      if (btnUnsuspend) btnUnsuspend.hidden = u.account_status !== "suspended";
      if (btnUnban) btnUnban.hidden = u.account_status !== "banned";

      if (userMessagesList) {
        userMessagesList.innerHTML = "";
        const msgs = Array.isArray(res.messages) ? res.messages : [];
        if (msgs.length === 0) {
          userMessagesList.innerHTML = '<div class="friends-empty">No messages from this user.</div>';
        } else {
          msgs.forEach((m) => {
            const row = document.createElement("div");
            row.className = `mod-msg-row${m.is_deleted ? " mod-msg-row--deleted" : ""}`;
            const top = document.createElement("div");
            top.className = "mod-msg-row__top";
            const tsSpan = document.createElement("span");
            tsSpan.className = "pp-section-sub";
            tsSpan.textContent = `${fmtTs(m.created_at)}${m.is_deleted ? " · [DELETED]" : ""}`;
            top.appendChild(tsSpan);
            if (!m.is_deleted && !isProtected) {
              const delBtn = document.createElement("button");
              delBtn.type = "button";
              delBtn.className = "btn btn--outline-danger btn--xs";
              delBtn.textContent = "Delete";
              delBtn.addEventListener("click", () => {
                playSound("playClick");
                openConfirmStep("delete_message", m.id);
              });
              top.appendChild(delBtn);
            }
            const body = document.createElement("div");
            body.className = "mod-msg-row__body";
            body.textContent = String(m.text || "");
            row.append(top, body);
            userMessagesList.appendChild(row);
          });
        }
      }

      if (userActionsHistoryList) {
        userActionsHistoryList.innerHTML = "";
        const acts = Array.isArray(res.actions) ? res.actions : [];
        if (acts.length === 0) {
          userActionsHistoryList.innerHTML = '<div class="friends-empty">No past moderation actions.</div>';
        } else {
          acts.forEach((a) => {
            const row = document.createElement("div");
            row.className = "mod-audit-row";
            const head = document.createElement("div");
            head.className = "mod-msg-row__top";
            const strong = document.createElement("strong");
            strong.textContent = `${String(a.action || "").toUpperCase()}${a.duration ? ` (${a.duration})` : ""}`;
            const ts = document.createElement("span");
            ts.className = "pp-section-sub";
            ts.textContent = fmtTs(a.created_at);
            head.append(strong, ts);
            const det = document.createElement("div");
            det.className = "mod-msg-row__body";
            det.textContent = `By ${a.admin_username || "Admin"} — Reason: ${a.reason || ""}`;
            row.append(head, det);
            userActionsHistoryList.appendChild(row);
          });
        }
      }

      if (directMsgBox) directMsgBox.hidden = true;
      if (userNotifsList && CloudLB && CloudLB.adminGetUserNotifications) {
        userNotifsList.innerHTML = '<div class="friends-empty">Loading recent notifications...</div>';
        CloudLB.adminGetUserNotifications(userId, 20).then((nRes) => {
          if (!userNotifsList) return;
          userNotifsList.innerHTML = "";
          const list = nRes && nRes.ok && Array.isArray(nRes.notifications) ? nRes.notifications : [];
          if (!list.length) {
            userNotifsList.innerHTML = '<div class="friends-empty">No recent notifications for this user.</div>';
            return;
          }
          list.forEach((n) => {
            const row = document.createElement("div");
            row.className = "mod-audit-row";
            const head = document.createElement("div");
            head.className = "mod-msg-row__top";
            const strong = document.createElement("strong");
            strong.textContent = `[${String(n.type || "").toUpperCase()}] ${n.title || ""}`;
            const tag = document.createElement("span");
            tag.className = `mod-status-pill${n.is_read ? "" : " mod-status-pill--warn"}`;
            tag.textContent = n.is_read ? "Read" : "Unread";
            head.append(strong, tag);
            const meta = document.createElement("div");
            meta.className = "pp-section-sub";
            meta.textContent = `${n.audience === "all" ? "All players" : "Direct"} · ${fmtTs(n.created_at)}`;
            row.append(head, meta);
            userNotifsList.appendChild(row);
          });
        }).catch(() => {});
      }
    }

    async function loadAuditLog() {
      if (!isCurrentAdminActive() || !CloudLB || !CloudLB.adminListAuditLog) return;
      if (auditListEl) {
        auditListEl.innerHTML = '<div class="friends-empty">Loading audit log...</div>';
      }
      const actionVal = auditActionFilter ? auditActionFilter.value : "";
      const targetVal = auditTargetFilter ? auditTargetFilter.value.trim() : "";
      const res = await CloudLB.adminListAuditLog({
        action: actionVal,
        targetPrefix: targetVal,
        limit: 150,
      });
      if (!res || !res.ok) {
        showModStatus((res && res.message) || "Failed loading audit log.", true);
        if (auditListEl) auditListEl.innerHTML = "";
        return;
      }
      const logs = Array.isArray(res.logs) ? res.logs : [];
      if (!auditListEl) return;
      auditListEl.innerHTML = "";
      if (logs.length === 0) {
        auditListEl.innerHTML = '<div class="friends-empty">No moderation audit entries found.</div>';
        return;
      }
      logs.forEach((l) => {
        const row = document.createElement("div");
        row.className = "mod-audit-row";
        const top = document.createElement("div");
        top.className = "mod-msg-row__top";
        const title = document.createElement("strong");
        title.textContent = `${l.admin_username || "Admin"} → ${l.target_username || "[deleted]"} · ${String(l.action || "").toUpperCase()}${l.duration ? ` (${l.duration})` : ""}`;
        const ts = document.createElement("span");
        ts.className = "pp-section-sub";
        ts.textContent = fmtTs(l.created_at);
        top.append(title, ts);

        const body = document.createElement("div");
        body.className = "mod-msg-row__body";
        body.textContent = `Reason: ${l.reason || ""}${l.expires_at ? ` · Expires: ${fmtTs(l.expires_at)}` : ""}`;
        row.append(top, body);
        auditListEl.appendChild(row);
      });
    }

    function openAdminPanel() {
      if (!isCurrentAdminActive()) return;
      showModStatus("");
      closeConfirmStep();
      if (adminOverlay) adminOverlay.hidden = false;
      setAdminTab("monitor");
    }

    window.__refreshAdminPanelIfOpen = (affectedUserId, isAuditEvent = false) => {
      if (!adminOverlay || adminOverlay.hidden || !isCurrentAdminActive()) return;
      if (modState.activeTab === "audit" || isAuditEvent) {
        if (modState.activeTab === "audit") loadAuditLog();
      }
      if (modState.activeTab === "monitor") {
        loadChatMonitor();
        if (affectedUserId && modState.selectedUserId === affectedUserId) {
          loadUserModerationDetail(affectedUserId);
        }
      }
    };

    adminOpenBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        playSound("playClick");
        openAdminPanel();
      });
    });
    if (adminCloseBtn) {
      adminCloseBtn.addEventListener("click", () => {
        playSound("playClick");
        if (adminOverlay) adminOverlay.hidden = true;
      });
    }
    if (adminOverlay) {
      adminOverlay.addEventListener("click", (e) => {
        if (e.target === adminOverlay) adminOverlay.hidden = true;
      });
    }
    if (tabMonitorBtn) tabMonitorBtn.addEventListener("click", () => { playSound("playClick"); setAdminTab("monitor"); });
    if (tabNotifBtn) tabNotifBtn.addEventListener("click", () => { playSound("playClick"); setAdminTab("notif"); });
    if (tabAuditBtn) tabAuditBtn.addEventListener("click", () => { playSound("playClick"); setAdminTab("audit"); });

    if (sendMsgOpenBtn) {
      sendMsgOpenBtn.addEventListener("click", () => {
        if (!modState.selectedUserObj) return;
        playSound("playClick");
        closeConfirmStep();
        if (directMsgTitleInput) directMsgTitleInput.value = "Message from Admin";
        if (directMsgBodyInput) directMsgBodyInput.value = "";
        if (directMsgBox) directMsgBox.hidden = false;
        if (directMsgBodyInput) directMsgBodyInput.focus();
      });
    }
    if (directMsgCancelBtn) {
      directMsgCancelBtn.addEventListener("click", () => {
        playSound("playClick");
        if (directMsgBox) directMsgBox.hidden = true;
      });
    }
    if (directMsgSendBtn) {
      directMsgSendBtn.addEventListener("click", async () => {
        if (!modState.selectedUserObj || !CloudLB || !CloudLB.adminSendNotification) return;
        const title = directMsgTitleInput ? directMsgTitleInput.value.trim() : "Message from Admin";
        const body = directMsgBodyInput ? directMsgBodyInput.value.trim() : "";
        if (!title || !body) {
          showModStatus("Please enter both a title and message body.", true);
          return;
        }
        directMsgSendBtn.disabled = true;
        const res = await CloudLB.adminSendNotification({
          type: "message",
          title,
          body,
          priority: "high",
          audience: "user",
          targetUserId: modState.selectedUserObj.id,
        });
        directMsgSendBtn.disabled = false;
        if (!res || !res.ok) {
          showModStatus((res && res.message) || "Failed sending direct message.", true);
          return;
        }
        if (directMsgBox) directMsgBox.hidden = true;
        showModStatus(`Direct message sent to ${modState.selectedUserObj.username}.`, false);
        loadUserModerationDetail(modState.selectedUserObj.id);
      });
    }

    // ---- Admin Notifications Tab inside Moderation Panel ----
    (function initModNotificationsTabUI() {
      const nOfferBtn = document.getElementById("mod-notif-offer-preset-btn");
      const nQuotaBar = document.getElementById("mod-notif-quota-bar");
      const nForm = document.getElementById("mod-notif-compose-form");
      const nType = document.getElementById("mod-notif-type");
      const nPriority = document.getElementById("mod-notif-priority");
      const nAudience = document.getElementById("mod-notif-audience");
      const nUserPicker = document.getElementById("mod-notif-user-picker");
      const nUserSearch = document.getElementById("mod-notif-user-search");
      const nUserFindBtn = document.getElementById("mod-notif-user-find-btn");
      const nUserMatches = document.getElementById("mod-notif-user-matches");
      const nSelectedUserPill = document.getElementById("mod-notif-selected-user-pill");
      const nTitle = document.getElementById("mod-notif-title");
      const nTitleCount = document.getElementById("mod-notif-title-count");
      const nBody = document.getElementById("mod-notif-body");
      const nBodyCount = document.getElementById("mod-notif-body-count");
      const nActionType = document.getElementById("mod-notif-action-type");
      const nActionLabelWrap = document.getElementById("mod-notif-action-label-wrap");
      const nActionLabel = document.getElementById("mod-notif-action-label");
      const nScreenWrap = document.getElementById("mod-notif-screen-wrap");
      const nScreenTarget = document.getElementById("mod-notif-screen-target");
      const nUrlWrap = document.getElementById("mod-notif-url-wrap");
      const nUrlTarget = document.getElementById("mod-notif-url-target");
      const nPublishAt = document.getElementById("mod-notif-publish-at");
      const nExpiresAt = document.getElementById("mod-notif-expires-at");
      const nPreviewRender = document.getElementById("mod-notif-preview-render");
      const nAllConfirmBox = document.getElementById("mod-notif-all-confirm-box");
      const nAllConfirmText = document.getElementById("mod-notif-all-confirm-text");
      const nAllCancelBtn = document.getElementById("mod-notif-all-cancel-btn");
      const nAllConfirmBtn = document.getElementById("mod-notif-all-confirm-btn");
      const nResetBtn = document.getElementById("mod-notif-reset-btn");
      const nSendBtn = document.getElementById("mod-notif-send-btn");
      const nAllowedDomains = document.getElementById("mod-notif-allowed-domains");
      const nDailyLimit = document.getElementById("mod-notif-daily-limit");
      const nSaveSettingsBtn = document.getElementById("mod-notif-save-settings-btn");
      const nHistoryRefreshBtn = document.getElementById("mod-notif-history-refresh-btn");
      const nHistoryList = document.getElementById("mod-notif-history-list");
      const nAuditList = document.getElementById("mod-notif-audit-list");

      const notifAdminState = {
        selectedUser: null,
        meta: { daily_all_used: 0, daily_all_broadcast_limit: 5, active_player_count: 0, allowed_domains: [] },
        pendingBroadcastPayload: null,
      };

      const TYPE_ICONS = {
        announcement: "📢",
        offer: "🎁",
        message: "✉️",
        maintenance: "🛠️",
        event: "📅",
      };

      function updateComposePreview() {
        const tVal = nTitle ? nTitle.value.trim() : "";
        const bVal = nBody ? nBody.value.trim() : "";
        if (nTitleCount && nTitle) nTitleCount.textContent = `${nTitle.value.length} / 80`;
        if (nBodyCount && nBody) nBodyCount.textContent = `${nBody.value.length} / 500`;
        if (!nPreviewRender) return;
        nPreviewRender.innerHTML = "";
        const typeKey = nType ? nType.value : "announcement";
        const iconSpan = document.createElement("div");
        iconSpan.className = "notif-card__icon";
        iconSpan.textContent = TYPE_ICONS[typeKey] || "🔔";
        const mainDiv = document.createElement("div");
        mainDiv.className = "notif-card__main";
        const topDiv = document.createElement("div");
        topDiv.className = "notif-card__top";
        const titleEl = document.createElement("strong");
        titleEl.className = "notif-card__title";
        titleEl.textContent = tVal || (typeKey === "message" ? "Message from Admin" : "Notification Headline");
        const timeEl = document.createElement("span");
        timeEl.className = "notif-card__time";
        timeEl.textContent = "Just now";
        topDiv.append(titleEl, timeEl);

        const bodyEl = document.createElement("div");
        bodyEl.className = "notif-card__body";
        bodyEl.textContent = bVal || "Your notification message preview appears here.";
        mainDiv.append(topDiv, bodyEl);

        const chips = document.createElement("div");
        chips.className = "notif-card__badges";
        if (typeKey === "message") {
          const c = document.createElement("span");
          c.className = "notif-chip";
          c.textContent = "Message from Admin";
          chips.appendChild(c);
        }
        if (nPriority && nPriority.value === "high") {
          const pChip = document.createElement("span");
          pChip.className = "notif-chip notif-chip--warn";
          pChip.textContent = "High Priority";
          chips.appendChild(pChip);
        }
        if (typeKey === "offer" && nExpiresAt && nExpiresAt.value) {
          const expChip = document.createElement("span");
          expChip.className = "notif-chip";
          expChip.textContent = `⏳ Ends ${fmtTs(new Date(nExpiresAt.value).toISOString())}`;
          chips.appendChild(expChip);
        }
        if (nActionType && nActionType.value) {
          const aChip = document.createElement("span");
          aChip.className = "notif-chip";
          aChip.textContent = (nActionLabel && nActionLabel.value.trim()) || (nActionType.value === "open_url" ? "Open Link ↗" : "Open Screen");
          chips.appendChild(aChip);
        }
        if (chips.children.length > 0) mainDiv.appendChild(chips);
        nPreviewRender.append(iconSpan, mainDiv);
      }

      function syncActionFieldsVisibility() {
        const at = nActionType ? nActionType.value : "";
        if (nActionLabelWrap) nActionLabelWrap.hidden = !at;
        if (nScreenWrap) nScreenWrap.hidden = at !== "open_screen";
        if (nUrlWrap) nUrlWrap.hidden = at !== "open_url";
        updateComposePreview();
      }

      function syncAudienceVisibility() {
        const isUser = nAudience && nAudience.value === "user";
        if (nUserPicker) nUserPicker.hidden = !isUser;
        if (nUserMatches) nUserMatches.hidden = true;
        if (nSelectedUserPill) nSelectedUserPill.hidden = !isUser || !notifAdminState.selectedUser;
        if (nAllConfirmBox) nAllConfirmBox.hidden = true;
      }

      function resetComposeForm() {
        if (nType) nType.value = "announcement";
        if (nPriority) nPriority.value = "normal";
        if (nAudience) nAudience.value = "all";
        if (nTitle) nTitle.value = "";
        if (nBody) nBody.value = "";
        if (nActionType) nActionType.value = "";
        if (nActionLabel) nActionLabel.value = "";
        if (nUrlTarget) nUrlTarget.value = "";
        if (nPublishAt) nPublishAt.value = "";
        if (nExpiresAt) nExpiresAt.value = "";
        notifAdminState.selectedUser = null;
        if (nUserSearch) nUserSearch.value = "";
        if (nSelectedUserPill) {
          nSelectedUserPill.textContent = "";
          nSelectedUserPill.hidden = true;
        }
        notifAdminState.pendingBroadcastPayload = null;
        if (nAllConfirmBox) nAllConfirmBox.hidden = true;
        syncAudienceVisibility();
        syncActionFieldsVisibility();
      }

      async function findTargetUsers() {
        if (!CloudLB || !CloudLB.searchUsersByPrefix || !nUserSearch || !nUserMatches) return;
        const q = nUserSearch.value.trim();
        nUserMatches.innerHTML = "";
        if (!q) {
          nUserMatches.hidden = true;
          return;
        }
        const rows = await CloudLB.searchUsersByPrefix(q);
        if (!Array.isArray(rows) || !rows.length) {
          nUserMatches.hidden = false;
          nUserMatches.textContent = "No matching active usernames found.";
          return;
        }
        nUserMatches.hidden = false;
        rows.forEach((u) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn btn--ghost btn--xs";
          btn.textContent = u.username;
          btn.addEventListener("click", () => {
            playSound("playClick");
            notifAdminState.selectedUser = { id: u.id, username: u.username };
            if (nSelectedUserPill) {
              nSelectedUserPill.textContent = `Selected player: ${u.username}`;
              nSelectedUserPill.hidden = false;
            }
            nUserMatches.hidden = true;
          });
          nUserMatches.appendChild(btn);
        });
      }

      async function loadModAdminNotificationsTab() {
        if (!isCurrentAdminActive() || !CloudLB) return;
        if (CloudLB.adminGetNotificationMeta) {
          const meta = await CloudLB.adminGetNotificationMeta();
          if (meta && meta.ok) {
            notifAdminState.meta = meta;
            if (nQuotaBar) {
              nQuotaBar.textContent = `All-players broadcasts today (UTC): ${meta.daily_all_used ?? 0} / ${meta.daily_all_broadcast_limit ?? 5} · Active players: ${meta.active_player_count ?? 0}`;
            }
            if (nAllowedDomains && Array.isArray(meta.allowed_domains)) {
              nAllowedDomains.value = meta.allowed_domains.join(", ");
            }
            if (nDailyLimit) {
              nDailyLimit.value = String(meta.daily_all_broadcast_limit ?? 5);
            }
          }
        }
        if (CloudLB.adminListNotifications && nHistoryList) {
          nHistoryList.innerHTML = '<div class="friends-empty">Loading notification history...</div>';
          const res = await CloudLB.adminListNotifications(100);
          if (!res || !res.ok) {
            nHistoryList.innerHTML = `<div class="friends-empty">${(res && res.message) || "Failed loading notification history."}</div>`;
            return;
          }
          const rows = Array.isArray(res.notifications) ? res.notifications : [];
          nHistoryList.innerHTML = "";
          if (!rows.length) {
            nHistoryList.innerHTML = '<div class="friends-empty">No admin notifications sent yet.</div>';
          } else {
            rows.forEach((n) => {
              const card = document.createElement("div");
              card.className = "mod-msg-row";
              const top = document.createElement("div");
              top.className = "mod-msg-row__top";
              const titleEl = document.createElement("strong");
              titleEl.textContent = `${TYPE_ICONS[n.type] || "🔔"} ${n.title}`;
              const statusPill = document.createElement("span");
              statusPill.className = `mod-status-pill${
                n.status === "recalled" ? " mod-status-pill--danger" : n.status === "expired" || n.status === "scheduled" ? " mod-status-pill--warn" : ""
              }`;
              statusPill.textContent = String(n.status || "active").toUpperCase();
              top.append(titleEl, statusPill);

              const metaEl = document.createElement("div");
              metaEl.className = "pp-section-sub";
              metaEl.textContent = `${n.type} · Audience: ${n.audience === "all" ? "All players" : `@${n.target_username || "user"}`} · Read: ${n.read_count ?? 0} / ${n.recipient_count ?? 0} (${n.read_pct ?? 0}%)`;

              const timeEl = document.createElement("div");
              timeEl.className = "pp-section-sub";
              timeEl.textContent = `Publish: ${fmtTs(n.publish_at)}${n.expires_at ? ` · Expires: ${fmtTs(n.expires_at)}` : ""}`;

              const actionsDiv = document.createElement("div");
              actionsDiv.style.display = "flex";
              actionsDiv.style.gap = "6px";
              actionsDiv.style.flexWrap = "wrap";
              actionsDiv.style.marginTop = "6px";

              if (n.is_active) {
                const recallBtn = document.createElement("button");
                recallBtn.type = "button";
                recallBtn.className = "btn btn--outline-danger btn--xs";
                recallBtn.textContent = "Recall";
                recallBtn.addEventListener("click", async () => {
                  playSound("playClick");
                  recallBtn.disabled = true;
                  const r = await CloudLB.adminRecallNotification(n.id);
                  recallBtn.disabled = false;
                  if (!r || !r.ok) {
                    showModStatus((r && r.message) || "Failed recalling notification.", true);
                    return;
                  }
                  showModStatus(`Recalled "${n.title}".`, false);
                  loadModAdminNotificationsTab();
                });
                actionsDiv.appendChild(recallBtn);
              }

              const dupBtn = document.createElement("button");
              dupBtn.type = "button";
              dupBtn.className = "btn btn--ghost btn--xs";
              dupBtn.textContent = "Duplicate";
              dupBtn.addEventListener("click", () => {
                playSound("playClick");
                if (nType) nType.value = n.type || "announcement";
                if (nPriority) nPriority.value = n.priority || "normal";
                if (nAudience) nAudience.value = n.audience === "user" ? "user" : "all";
                if (n.audience === "user" && n.target_user_id) {
                  notifAdminState.selectedUser = { id: n.target_user_id, username: n.target_username || "Player" };
                  if (nSelectedUserPill) {
                    nSelectedUserPill.textContent = `Selected player: ${notifAdminState.selectedUser.username}`;
                    nSelectedUserPill.hidden = false;
                  }
                } else {
                  notifAdminState.selectedUser = null;
                }
                if (nTitle) nTitle.value = n.title || "";
                if (nBody) nBody.value = n.body || "";
                if (nActionType) nActionType.value = n.action_type || "";
                if (nActionLabel) nActionLabel.value = n.action_label || "";
                if (n.action_type === "open_screen" && nScreenTarget) nScreenTarget.value = n.action_target || "world_map";
                if (n.action_type === "open_url" && nUrlTarget) nUrlTarget.value = n.action_target || "";
                syncAudienceVisibility();
                syncActionFieldsVisibility();
                showModStatus(`Duplicated "${n.title}" into composer.`, false);
              });
              actionsDiv.appendChild(dupBtn);

              const resendBtn = document.createElement("button");
              resendBtn.type = "button";
              resendBtn.className = "btn btn--secondary btn--xs";
              resendBtn.textContent = "Resend";
              resendBtn.addEventListener("click", async () => {
                playSound("playClick");
                resendBtn.disabled = true;
                const r = await CloudLB.adminResendNotification(n.id);
                resendBtn.disabled = false;
                if (!r || !r.ok) {
                  showModStatus((r && r.message) || "Could not resend notification.", true);
                  return;
                }
                showModStatus(`Resent "${n.title}".`, false);
                loadModAdminNotificationsTab();
              });
              actionsDiv.appendChild(resendBtn);

              card.append(top, metaEl, timeEl, actionsDiv);
              nHistoryList.appendChild(card);
            });
          }

          if (nAuditList) {
            nAuditList.innerHTML = "";
            const audits = Array.isArray(res.audit_actions) ? res.audit_actions : [];
            if (!audits.length) {
              nAuditList.innerHTML = '<div class="friends-empty">No notification audit actions yet.</div>';
            } else {
              audits.forEach((a) => {
                const row = document.createElement("div");
                row.className = "mod-audit-row";
                const head = document.createElement("div");
                head.className = "mod-msg-row__top";
                const strong = document.createElement("strong");
                strong.textContent = `${a.admin_username || "Admin"} · ${a.action}`;
                const ts = document.createElement("span");
                ts.className = "pp-section-sub";
                ts.textContent = fmtTs(a.created_at);
                head.append(strong, ts);
                const det = document.createElement("div");
                det.className = "pp-section-sub";
                det.textContent = `Target: ${a.target_audience === "user" ? `@${a.target_username || "user"}` : a.target_audience}${(a.details && a.details.title) ? ` · "${a.details.title}"` : ""}`;
                row.append(head, det);
                nAuditList.appendChild(row);
              });
            }
          }
        }
      }
      window.__loadModAdminNotificationsTab = loadModAdminNotificationsTab;
      window.__refreshAdminNotificationsIfOpen = () => {
        if (adminOverlay && !adminOverlay.hidden && modState.activeTab === "notif" && isCurrentAdminActive()) {
          loadModAdminNotificationsTab();
        }
      };

      async function executeSendPayload(payload) {
        if (!CloudLB || !CloudLB.adminSendNotification) return;
        if (nSendBtn) nSendBtn.disabled = true;
        if (nAllConfirmBtn) nAllConfirmBtn.disabled = true;
        const res = await CloudLB.adminSendNotification(payload);
        if (nSendBtn) nSendBtn.disabled = false;
        if (nAllConfirmBtn) nAllConfirmBtn.disabled = false;
        if (!res || !res.ok) {
          showModStatus((res && res.message) || "Failed sending notification.", true);
          return;
        }
        resetComposeForm();
        showModStatus("Notification sent & logged.", false);
        loadModAdminNotificationsTab();
      }

      if (nOfferBtn) {
        nOfferBtn.addEventListener("click", () => {
          playSound("playClick");
          if (nType) nType.value = "offer";
          if (nPriority) nPriority.value = "normal";
          if (nActionType) nActionType.value = "open_screen";
          if (nScreenTarget) nScreenTarget.value = "shop";
          if (nActionLabel && !nActionLabel.value.trim()) nActionLabel.value = "Open Shop";
          if (nTitle && !nTitle.value.trim()) nTitle.value = "Weekend Special Offer!";
          if (nBody && !nBody.value.trim()) nBody.value = "Limited-time formula boost available now. Check it out before it expires!";
          syncActionFieldsVisibility();
        });
      }

      [nType, nPriority, nTitle, nBody, nActionLabel, nExpiresAt].forEach((el) => {
        if (el) el.addEventListener("input", updateComposePreview);
      });
      if (nAudience) nAudience.addEventListener("change", syncAudienceVisibility);
      if (nActionType) nActionType.addEventListener("change", syncActionFieldsVisibility);
      if (nUserFindBtn) nUserFindBtn.addEventListener("click", findTargetUsers);
      if (nUserSearch) {
        nUserSearch.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            findTargetUsers();
          }
        });
      }
      if (nResetBtn) nResetBtn.addEventListener("click", () => { playSound("playClick"); resetComposeForm(); });
      if (nHistoryRefreshBtn) nHistoryRefreshBtn.addEventListener("click", () => { playSound("playClick"); loadModAdminNotificationsTab(); });
      if (nAllCancelBtn) {
        nAllCancelBtn.addEventListener("click", () => {
          notifAdminState.pendingBroadcastPayload = null;
          if (nAllConfirmBox) nAllConfirmBox.hidden = true;
        });
      }
      if (nAllConfirmBtn) {
        nAllConfirmBtn.addEventListener("click", () => {
          if (notifAdminState.pendingBroadcastPayload) {
            executeSendPayload(notifAdminState.pendingBroadcastPayload);
          }
        });
      }
      if (nForm) {
        nForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          showModStatus("");
          const audience = nAudience ? nAudience.value : "all";
          if (audience === "user" && !notifAdminState.selectedUser) {
            showModStatus("Search and select a target username first.", true);
            return;
          }
          const actionType = nActionType ? nActionType.value : "";
          const actionTarget = actionType === "open_screen" ? (nScreenTarget ? nScreenTarget.value : "") : actionType === "open_url" ? (nUrlTarget ? nUrlTarget.value.trim() : "") : null;
          const payload = {
            type: nType ? nType.value : "announcement",
            title: nTitle ? nTitle.value.trim() : "",
            body: nBody ? nBody.value.trim() : "",
            priority: nPriority ? nPriority.value : "normal",
            audience,
            targetUserId: audience === "user" ? notifAdminState.selectedUser.id : null,
            actionType: actionType || null,
            actionLabel: actionType && nActionLabel ? nActionLabel.value.trim() || null : null,
            actionTarget,
            publishAt: nPublishAt && nPublishAt.value ? new Date(nPublishAt.value).toISOString() : null,
            expiresAt: nExpiresAt && nExpiresAt.value ? new Date(nExpiresAt.value).toISOString() : null,
          };

          if (audience === "all") {
            notifAdminState.pendingBroadcastPayload = payload;
            const meta = notifAdminState.meta || {};
            if (nAllConfirmText) {
              nAllConfirmText.textContent = `Confirm broadcast to All active players (~${meta.active_player_count ?? "?"} accounts)? Today's broadcasts used: ${meta.daily_all_used ?? 0} / ${meta.daily_all_broadcast_limit ?? 5}.`;
            }
            if (nAllConfirmBox) nAllConfirmBox.hidden = false;
            return;
          }
          await executeSendPayload(payload);
        });
      }

      if (nSaveSettingsBtn) {
        nSaveSettingsBtn.addEventListener("click", async () => {
          if (!CloudLB || !CloudLB.adminUpdateNotificationSettings) return;
          const domains = String(nAllowedDomains ? nAllowedDomains.value : "")
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          const limit = Number(nDailyLimit ? nDailyLimit.value : 5) || 5;
          nSaveSettingsBtn.disabled = true;
          const res = await CloudLB.adminUpdateNotificationSettings({ allowedDomains: domains, dailyAllLimit: limit });
          nSaveSettingsBtn.disabled = false;
          if (!res || !res.ok) {
            showModStatus((res && res.message) || "Failed updating notification rules.", true);
            return;
          }
          showModStatus("Saved allowed HTTPS domains and daily broadcast limit.", false);
          loadModAdminNotificationsTab();
        });
      }

      syncAudienceVisibility();
      syncActionFieldsVisibility();
    })();
    if (searchForm) {
      searchForm.addEventListener("submit", (e) => {
        e.preventDefault();
        playSound("playClick");
        loadChatMonitor();
      });
    }
    if (searchResetBtn) {
      searchResetBtn.addEventListener("click", () => {
        playSound("playClick");
        if (searchUserInput) searchUserInput.value = "";
        if (searchKeywordInput) searchKeywordInput.value = "";
        if (searchFromInput) searchFromInput.value = "";
        if (searchToInput) searchToInput.value = "";
        if (includeDeletedCheckbox) includeDeletedCheckbox.checked = true;
        loadChatMonitor();
      });
    }
    if (auditRefreshBtn) auditRefreshBtn.addEventListener("click", () => { playSound("playClick"); loadAuditLog(); });
    if (auditActionFilter) auditActionFilter.addEventListener("change", () => loadAuditLog());

    document.querySelectorAll(".js-mod-action-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        playSound("playClick");
        const act = btn.getAttribute("data-mod-action");
        if (act) openConfirmStep(act, null);
      });
    });
    if (durationPreset) {
      durationPreset.addEventListener("change", () => {
        if (customMinsWrap) customMinsWrap.hidden = durationPreset.value !== "custom";
      });
    }
    if (confirmCancelBtn) {
      confirmCancelBtn.addEventListener("click", () => {
        playSound("playClick");
        closeConfirmStep();
      });
    }
    if (confirmSubmitBtn) {
      confirmSubmitBtn.addEventListener("click", async () => {
        if (!modState.pendingAction || !CloudLB || !CloudLB.adminModerateUser) return;
        const reason = reasonInput ? reasonInput.value.trim() : "";
        if (!reason) {
          showModStatus("Please enter a reason before confirming.", true);
          return;
        }
        let mins = null;
        if (modState.pendingAction === "mute" || modState.pendingAction === "suspend") {
          const presetVal = durationPreset ? durationPreset.value : "60";
          mins = presetVal === "custom" ? Number(customMinsInput ? customMinsInput.value : 30) : Number(presetVal);
          if (!Number.isFinite(mins) || mins < 1) {
            showModStatus("Please enter a valid duration in minutes.", true);
            return;
          }
        }
        confirmSubmitBtn.disabled = true;
        const res = await CloudLB.adminModerateUser({
          targetUserId: modState.selectedUserId,
          action: modState.pendingAction,
          reason,
          durationMinutes: mins,
          messageId: modState.pendingMessageId,
        });
        confirmSubmitBtn.disabled = false;
        if (!res || !res.ok) {
          showModStatus((res && res.message) || "Moderation action failed.", true);
          return;
        }
        const acted = modState.pendingAction.replace("_", " ");
        const pingTarget = modState.selectedUserId;
        const pingKind = modState.pendingAction === "delete_message" ? "chat" : "profile";
        if (Realtime && Realtime.sendModSyncPing) {
          Realtime.sendModSyncPing(pingKind, pingTarget);
        }
        closeConfirmStep();
        showModStatus(`Applied "${acted}" successfully.`, false);
        await loadChatMonitor();
        if (modState.selectedUserId) {
          await loadUserModerationDetail(modState.selectedUserId);
        }
      });
    }
  })();

  // ---- Signed-In Player Notifications System (Bell, Drawer, Toasts, Settings) ----
  (function initNotificationsSystemUI() {
    const openBtns = document.querySelectorAll(".js-notif-open-btn");
    const badges = document.querySelectorAll(".js-notif-badge");
    const overlay = document.getElementById("notif-panel-overlay");
    const closeBtn = document.getElementById("notif-close-btn");
    const markAllBtn = document.getElementById("notif-mark-all-btn");
    const settingsToggleBtn = document.getElementById("notif-settings-toggle-btn");
    const settingsBox = document.getElementById("notif-settings-box");
    const prefToastsCb = document.getElementById("notif-pref-toasts");
    const prefSoundCb = document.getElementById("notif-pref-sound");
    const prefMutePromoCb = document.getElementById("notif-pref-mute-promo");
    const settingsStatusEl = document.getElementById("notif-settings-status");
    const tabUnreadBtn = document.getElementById("notif-tab-unread-btn");
    const tabReadBtn = document.getElementById("notif-tab-read-btn");
    const panelStatusEl = document.getElementById("notif-panel-status");
    const emptyEl = document.getElementById("notif-empty");
    const listEl = document.getElementById("notif-list");
    const loadMoreWrap = document.getElementById("notif-load-more-wrap");
    const loadMoreBtn = document.getElementById("notif-load-more-btn");

    const extOverlay = document.getElementById("notif-extlink-overlay");
    const extUrlBox = document.getElementById("notif-extlink-url");
    const extCancelBtn = document.getElementById("notif-extlink-cancel-btn");
    const extConfirmBtn = document.getElementById("notif-extlink-confirm-btn");
    const toastRegion = document.getElementById("ff-toast-region");

    const TYPE_META = {
      announcement: { icon: "📢", label: "Announcement" },
      offer: { icon: "🎁", label: "Special Offer" },
      message: { icon: "✉️", label: "Message from Admin" },
      maintenance: { icon: "🛠️", label: "Maintenance" },
      event: { icon: "📅", label: "Event" },
      friend: { icon: "👥", label: "Friends" },
      duel: { icon: "⚔️", label: "Duel" },
      moderation: { icon: "🛡️", label: "Moderation Notice" },
      achievement: { icon: "🏅", label: "Achievement" },
      system: { icon: "⚙️", label: "System" },
      summary: { icon: "🔔", label: "Notifications" },
    };

    const ALLOWED_SCREENS = new Set(["world_map", "shop", "daily_challenge", "friends", "profile", "leaderboard"]);

    const state = {
      bootedUserId: null,
      activeTab: "unread",
      unreadCount: 0,
      items: [],
      offset: 0,
      hasMore: false,
      loading: false,
      requestSeq: 0,
      knownIds: new Set(),
      settings: {
        notif_toasts_enabled: true,
        notif_sound_enabled: true,
        notif_mute_promo: false,
        allowed_domains: ["rahul42252.github.io", "itch.io"],
      },
      pendingExtUrl: null,
      activeToasts: [],
      toastQueue: [],
      pollTimer: null,
    };

    function formatBadgeCount(n) {
      const num = Math.max(0, Number(n) || 0);
      return num > 99 ? "99+" : String(num);
    }

    function updateBadgeUI(count) {
      state.unreadCount = Math.max(0, Number(count) || 0);
      const label = formatBadgeCount(state.unreadCount);
      badges.forEach((b) => {
        b.hidden = state.unreadCount <= 0;
        b.textContent = label;
      });
      if (tabUnreadBtn) {
        tabUnreadBtn.textContent = state.unreadCount > 0 ? `Unread (${label})` : "Unread";
      }
    }

    function showPanelStatus(msg, isErr) {
      if (!panelStatusEl) return;
      if (!msg) {
        panelStatusEl.hidden = true;
        panelStatusEl.textContent = "";
        panelStatusEl.classList.remove("friends-status--error");
        return;
      }
      panelStatusEl.textContent = msg;
      panelStatusEl.classList.toggle("friends-status--error", Boolean(isErr));
      panelStatusEl.hidden = false;
    }

    function formatRelativeTime(iso) {
      if (!iso) return "";
      const ts = Date.parse(iso);
      if (!Number.isFinite(ts)) return "";
      const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
      if (diffSec < 45) return "Just now";
      const mins = Math.floor(diffSec / 60);
      if (mins < 60) return `${mins} min ago`;
      const hrs = Math.floor(mins / 60);
      if (hrs < 24) return `${hrs} hr${hrs === 1 ? "" : "s"} ago`;
      const days = Math.floor(hrs / 24);
      if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
      try {
        return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
      } catch {
        return `${days}d ago`;
      }
    }

    function formatCountdown(expiresIso) {
      if (!expiresIso) return "";
      const ms = Date.parse(expiresIso) - Date.now();
      if (!Number.isFinite(ms) || ms <= 0) return "";
      const totalMins = Math.floor(ms / 60000);
      const days = Math.floor(totalMins / 1440);
      const hrs = Math.floor((totalMins % 1440) / 60);
      const mins = totalMins % 60;
      if (days > 0) return `Ends in ${days}d ${hrs}h`;
      if (hrs > 0) return `Ends in ${hrs}h ${mins}m`;
      return `Ends in ${Math.max(1, mins)}m`;
    }

    function isTodayLocal(iso) {
      if (!iso) return true;
      try {
        const d = new Date(iso);
        const now = new Date();
        return (
          d.getFullYear() === now.getFullYear() &&
          d.getMonth() === now.getMonth() &&
          d.getDate() === now.getDate()
        );
      } catch {
        return false;
      }
    }

    function isUrlAllowedByConfig(rawUrl) {
      try {
        const u = new URL(String(rawUrl || "").trim());
        if (u.protocol !== "https:") return false;
        if (u.username || u.password) return false;
        const host = u.hostname.toLowerCase();
        const domains = Array.isArray(state.settings.allowed_domains) ? state.settings.allowed_domains : [];
        return domains.some((dom) => {
          const clean = String(dom || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^\*\./, "").split("/")[0];
          return Boolean(clean && (host === clean || host.endsWith(`.${clean}`)));
        });
      } catch {
        return false;
      }
    }

    function runNotificationAction(item) {
      if (!item || !item.action_type) return;
      if (item.action_type === "open_screen") {
        const target = String(item.action_target || "").trim();
        if (!ALLOWED_SCREENS.has(target)) return;
        if (overlay) overlay.hidden = true;
        if (target === "world_map") {
          openWorldMap();
        } else if (target === "leaderboard") {
          openLeaderboardScreen();
        } else if (target === "daily_challenge") {
          openDailyChallenge();
        } else if (target === "friends") {
          if (typeof window.__openFriendsScreen === "function") window.__openFriendsScreen();
          else {
            const btn = document.querySelector(".js-friends-open-btn");
            if (btn) btn.click();
          }
        } else if (target === "profile") {
          const btn = document.querySelector(".js-profile-open-btn");
          if (btn) btn.click();
        } else if (target === "shop") {
          if (typeof window.__openShopScreen === "function") {
            window.__openShopScreen();
          }
        }
        return;
      }

      if (item.action_type === "open_url") {
        const rawUrl = String(item.action_target || "").trim();
        if (!isUrlAllowedByConfig(rawUrl)) {
          showPanelStatus("This external link is not on the admin allowlist.", true);
          return;
        }
        state.pendingExtUrl = rawUrl;
        if (extUrlBox) extUrlBox.textContent = rawUrl;
        if (extOverlay) extOverlay.hidden = false;
      }
    }

    // ---- Top-Right Pop-Up Toast Stack (max 3 visible, FIFO queue) ----
    function canShowToastForItem(item, { ignoreMute = false } = {}) {
      if (!item) return false;
      if (ignoreMute) return true;
      const unmutable = item.type === "moderation" || item.type === "maintenance";
      if (unmutable) return true;
      if (!state.settings.notif_toasts_enabled) return false;
      if (state.settings.notif_mute_promo && (item.type === "offer" || item.type === "announcement")) {
        return false;
      }
      return true;
    }

    function removeActiveToastEntry(entry) {
      if (!entry) return;
      if (entry.timer) {
        window.clearTimeout(entry.timer);
        entry.timer = null;
      }
      if (entry.el && entry.el.parentNode) {
        entry.el.parentNode.removeChild(entry.el);
      }
      state.activeToasts = state.activeToasts.filter((t) => t !== entry);
      flushToastQueue();
    }

    function removeToastByNotificationId(notifId) {
      if (!notifId) return;
      state.toastQueue = state.toastQueue.filter((item) => item.id !== notifId);
      state.activeToasts
        .filter((entry) => entry.id === notifId)
        .forEach((entry) => removeActiveToastEntry(entry));
    }

    function startToastTimer(entry) {
      if (!entry || entry.persistent || entry.remainingMs <= 0) return;
      if (entry.timer) window.clearTimeout(entry.timer);
      entry.startedAt = Date.now();
      entry.timer = window.setTimeout(() => {
        removeActiveToastEntry(entry);
      }, entry.remainingMs);
    }

    function pauseToastTimer(entry) {
      if (!entry || entry.persistent || !entry.timer) return;
      window.clearTimeout(entry.timer);
      entry.timer = null;
      const elapsed = Date.now() - entry.startedAt;
      entry.remainingMs = Math.max(400, entry.remainingMs - elapsed);
    }

    function flushToastQueue() {
      if (!toastRegion) return;
      while (state.activeToasts.length < 3 && state.toastQueue.length > 0) {
        const nextItem = state.toastQueue.shift();
        renderToastNow(nextItem);
      }
    }

    function renderToastNow(item) {
      if (!toastRegion || !item) return;
      const meta = TYPE_META[item.type] || TYPE_META.system;
      const isPersistent = item.type === "moderation" || item.type === "maintenance";
      const durationMs = isPersistent ? 0 : item.priority === "high" ? 10000 : 6000;

      const el = document.createElement("div");
      el.className = `ff-toast${item.priority === "high" ? " ff-toast--high" : ""}${
        item.type === "moderation" ? " ff-toast--moderation" : item.type === "maintenance" ? " ff-toast--maintenance" : ""
      }`;
      el.setAttribute("role", "status");

      const iconEl = document.createElement("div");
      iconEl.className = "ff-toast__icon";
      iconEl.setAttribute("aria-hidden", "true");
      iconEl.textContent = meta.icon;

      const bodyWrap = document.createElement("div");
      bodyWrap.className = "ff-toast__body";

      const titleEl = document.createElement("div");
      titleEl.className = "ff-toast__title";
      titleEl.textContent = item.type === "message" ? `Message from Admin: ${item.title || ""}` : String(item.title || meta.label);

      const textEl = document.createElement("div");
      textEl.className = "ff-toast__text";
      textEl.textContent = String(item.body || "");
      bodyWrap.append(titleEl, textEl);

      if (item.action_label || isPersistent) {
        const metaEl = document.createElement("div");
        metaEl.className = "ff-toast__meta";
        metaEl.textContent = item.action_label || (isPersistent ? "Click to review · Dismiss manually" : "");
        bodyWrap.appendChild(metaEl);
      }

      const closeBtnEl = document.createElement("button");
      closeBtnEl.type = "button";
      closeBtnEl.className = "ff-toast__close";
      closeBtnEl.setAttribute("aria-label", "Close notification");
      closeBtnEl.textContent = "✕";

      el.append(iconEl, bodyWrap, closeBtnEl);

      const entry = {
        id: item.id,
        el,
        persistent: isPersistent,
        remainingMs: durationMs,
        startedAt: 0,
        timer: null,
      };

      closeBtnEl.addEventListener("click", (e) => {
        e.stopPropagation();
        playSound("playClick");
        removeActiveToastEntry(entry);
      });

      el.addEventListener("click", async () => {
        playSound("playClick");
        removeActiveToastEntry(entry);
        if (item.type === "summary") {
          openNotificationsPanel("unread");
          return;
        }
        if (item.id && !String(item.id).startsWith("shop-info-") && CloudLB && CloudLB.markNotificationRead) {
          CloudLB.markNotificationRead(item.id).then((r) => {
            if (r && r.ok && typeof r.unread_count === "number") updateBadgeUI(r.unread_count);
          }).catch(() => {});
        }
        if (item.action_type) {
          runNotificationAction(item);
        } else {
          openNotificationsPanel("read");
        }
      });

      el.addEventListener("mouseenter", () => pauseToastTimer(entry));
      el.addEventListener("mouseleave", () => startToastTimer(entry));
      el.addEventListener("touchstart", () => pauseToastTimer(entry), { passive: true });
      el.addEventListener("touchend", () => startToastTimer(entry), { passive: true });

      toastRegion.appendChild(el);
      state.activeToasts.push(entry);
      startToastTimer(entry);
    }

    function enqueueRawToast(item, options = {}) {
      if (!item || !canShowToastForItem(item, options)) return;
      if (state.activeToasts.some((t) => t.id === item.id) || state.toastQueue.some((q) => q.id === item.id)) {
        return;
      }
      if (state.settings.notif_sound_enabled && SoundFX && typeof SoundFX.playNotify === "function" && !options.silentSound) {
        SoundFX.playNotify(item.priority === "high" || item.type === "moderation" || item.type === "maintenance");
      }
      if (state.activeToasts.length < 3) {
        renderToastNow(item);
      } else {
        state.toastQueue.push(item);
      }
    }

    // ---- Bell Panel Rendering & Pagination ----
    function renderNotificationsList() {
      if (!listEl || !emptyEl) return;
      listEl.innerHTML = "";
      if (!state.items.length) {
        emptyEl.textContent = state.activeTab === "unread" ? "You're all caught up!" : "No read notifications yet.";
        emptyEl.hidden = false;
        if (loadMoreWrap) loadMoreWrap.hidden = true;
        return;
      }
      emptyEl.hidden = true;

      let currentGroup = null;
      state.items.forEach((item) => {
        const tsRef = item.effective_at || item.created_at;
        const grp = isTodayLocal(tsRef) ? "Today" : "Earlier";
        if (grp !== currentGroup) {
          currentGroup = grp;
          const h = document.createElement("div");
          h.className = "notif-group-heading";
          h.textContent = grp;
          listEl.appendChild(h);
        }

        const meta = TYPE_META[item.type] || TYPE_META.system;
        const card = document.createElement("div");
        card.className = `notif-card${item.is_read ? "" : " notif-card--unread"}${
          item.priority === "high" ? " notif-card--high" : ""
        }${item.type === "moderation" ? " notif-card--moderation" : ""}`;

        const iconDiv = document.createElement("div");
        iconDiv.className = "notif-card__icon";
        iconDiv.setAttribute("aria-hidden", "true");
        iconDiv.textContent = meta.icon;

        const mainDiv = document.createElement("div");
        mainDiv.className = "notif-card__main";

        const topDiv = document.createElement("div");
        topDiv.className = "notif-card__top";

        const titleWrap = document.createElement("div");
        titleWrap.className = "notif-card__title-wrap";
        if (!item.is_read) {
          const dot = document.createElement("span");
          dot.className = "notif-unread-dot";
          dot.setAttribute("aria-label", "Unread");
          titleWrap.appendChild(dot);
        }
        const titleEl = document.createElement("strong");
        titleEl.className = "notif-card__title";
        titleEl.textContent = String(item.title || meta.label);
        titleWrap.appendChild(titleEl);

        const timeEl = document.createElement("span");
        timeEl.className = "notif-card__time";
        timeEl.textContent = formatRelativeTime(tsRef);
        try {
          if (tsRef) timeEl.title = new Date(tsRef).toLocaleString();
        } catch {
          // Ignore invalid date
        }
        topDiv.append(titleWrap, timeEl);

        const bodyEl = document.createElement("div");
        bodyEl.className = "notif-card__body";
        bodyEl.textContent = String(item.body || "");

        const badgesDiv = document.createElement("div");
        badgesDiv.className = "notif-card__badges";
        if (item.type === "message") {
          const mChip = document.createElement("span");
          mChip.className = "notif-chip";
          mChip.textContent = "Message from Admin";
          badgesDiv.appendChild(mChip);
        }
        if (item.priority === "high") {
          const pChip = document.createElement("span");
          pChip.className = `notif-chip ${item.type === "moderation" ? "notif-chip--danger" : "notif-chip--warn"}`;
          pChip.textContent = item.type === "moderation" ? "Important Moderation Notice" : "High Priority";
          badgesDiv.appendChild(pChip);
        }
        if (item.expires_at) {
          const cd = formatCountdown(item.expires_at);
          if (cd) {
            const cChip = document.createElement("span");
            cChip.className = "notif-chip";
            cChip.textContent = `⏳ ${cd}`;
            badgesDiv.appendChild(cChip);
          }
        }

        const footerDiv = document.createElement("div");
        footerDiv.className = "notif-card__footer";

        const actionSlot = document.createElement("div");
        if (item.action_type && item.action_target) {
          const actBtn = document.createElement("button");
          actBtn.type = "button";
          actBtn.className = "btn btn--primary btn--xs";
          actBtn.textContent = item.action_label || (item.action_type === "open_url" ? "Open Link ↗" : "Open");
          actBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            playSound("playClick");
            await handleClickNotificationItem(item);
          });
          actionSlot.appendChild(actBtn);
        }

        const ctrlDiv = document.createElement("div");
        ctrlDiv.className = "notif-card__controls";

        const toggleReadBtn = document.createElement("button");
        toggleReadBtn.type = "button";
        toggleReadBtn.className = "btn btn--ghost btn--xs";
        toggleReadBtn.textContent = item.is_read ? "Mark as unread" : "Mark as read";
        toggleReadBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          playSound("playClick");
          if (!CloudLB) return;
          toggleReadBtn.disabled = true;
          const res = item.is_read
            ? await CloudLB.markNotificationUnread(item.id)
            : await CloudLB.markNotificationRead(item.id);
          toggleReadBtn.disabled = false;
          if (res && res.ok) {
            removeToastByNotificationId(item.id);
            updateBadgeUI(res.unread_count);
            loadNotificationsPage({ reset: true });
          }
        });

        const dismissBtn = document.createElement("button");
        dismissBtn.type = "button";
        dismissBtn.className = "btn btn--ghost btn--xs";
        dismissBtn.textContent = "Dismiss";
        dismissBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          playSound("playClick");
          if (!CloudLB || !CloudLB.dismissNotification) return;
          dismissBtn.disabled = true;
          const res = await CloudLB.dismissNotification(item.id);
          dismissBtn.disabled = false;
          if (res && res.ok) {
            removeToastByNotificationId(item.id);
            updateBadgeUI(res.unread_count);
            state.items = state.items.filter((x) => x.id !== item.id);
            renderNotificationsList();
          }
        });

        ctrlDiv.append(toggleReadBtn, dismissBtn);
        footerDiv.append(actionSlot, ctrlDiv);

        mainDiv.append(topDiv, bodyEl);
        if (badgesDiv.children.length > 0) mainDiv.appendChild(badgesDiv);
        mainDiv.appendChild(footerDiv);
        card.append(iconDiv, mainDiv);

        card.addEventListener("click", () => handleClickNotificationItem(item));
        listEl.appendChild(card);
      });

      if (loadMoreWrap) {
        loadMoreWrap.hidden = !state.hasMore;
      }
    }

    async function handleClickNotificationItem(item) {
      if (!item) return;
      if (!item.is_read && CloudLB && CloudLB.markNotificationRead) {
        const res = await CloudLB.markNotificationRead(item.id);
        if (res && res.ok) {
          removeToastByNotificationId(item.id);
          updateBadgeUI(res.unread_count);
          if (state.activeTab === "unread") {
            state.items = state.items.filter((x) => x.id !== item.id);
            renderNotificationsList();
          } else {
            item.is_read = true;
            renderNotificationsList();
          }
        }
      }
      if (item.action_type) {
        runNotificationAction(item);
      }
    }

    async function loadNotificationsPage({ reset = false } = {}) {
      if (!CloudLB || !CloudLB.getMyNotifications) return;
      if (state.loading && !reset) return;
      const user = CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
      if (!user) return;
      state.requestSeq += 1;
      const reqId = state.requestSeq;
      const reqTab = state.activeTab;
      state.loading = true;
      showPanelStatus("");
      if (reset) {
        state.offset = 0;
        state.items = [];
        if (listEl) listEl.innerHTML = '<div class="friends-empty">Loading notifications...</div>';
        if (emptyEl) emptyEl.hidden = true;
        if (loadMoreWrap) loadMoreWrap.hidden = true;
      } else if (loadMoreBtn) {
        loadMoreBtn.disabled = true;
        loadMoreBtn.textContent = "Loading...";
      }

      const res = await CloudLB.getMyNotifications({
        tab: reqTab,
        limit: 20,
        offset: state.offset,
      });
      if (reqId !== state.requestSeq || reqTab !== state.activeTab) return;
      state.loading = false;
      if (loadMoreBtn) {
        loadMoreBtn.disabled = false;
        loadMoreBtn.textContent = "Load more";
      }
      if (!res || !res.ok) {
        showPanelStatus((res && res.message) || "Could not load notifications right now.", true);
        if (reset && listEl) listEl.innerHTML = "";
        return;
      }

      updateBadgeUI(res.unread_count);
      const nextBatch = Array.isArray(res.items) ? res.items : [];
      nextBatch.forEach((it) => state.knownIds.add(it.id));
      state.items = reset ? nextBatch : state.items.concat(nextBatch);
      state.offset += nextBatch.length;
      state.hasMore = Boolean(res.has_more);
      renderNotificationsList();
    }

    function setNotificationsTab(tab) {
      state.activeTab = tab === "read" ? "read" : "unread";
      const isRead = state.activeTab === "read";
      if (tabUnreadBtn) {
        tabUnreadBtn.classList.toggle("btn--primary", !isRead);
        tabUnreadBtn.classList.toggle("btn--ghost", isRead);
        tabUnreadBtn.setAttribute("aria-selected", isRead ? "false" : "true");
      }
      if (tabReadBtn) {
        tabReadBtn.classList.toggle("btn--primary", isRead);
        tabReadBtn.classList.toggle("btn--ghost", !isRead);
        tabReadBtn.setAttribute("aria-selected", isRead ? "true" : "false");
      }
      loadNotificationsPage({ reset: true });
    }

    function openNotificationsPanel(defaultTab = "unread") {
      if (!isPlayerLoggedIn()) return;
      if (settingsBox) settingsBox.hidden = true;
      if (settingsToggleBtn) settingsToggleBtn.setAttribute("aria-expanded", "false");
      if (overlay) overlay.hidden = false;
      setNotificationsTab(defaultTab);
    }

    async function loadAndApplySettings() {
      if (!CloudLB || !CloudLB.getMyNotificationSettings) return;
      const res = await CloudLB.getMyNotificationSettings();
      if (!res || !res.ok) return;
      state.settings = {
        notif_toasts_enabled: res.notif_toasts_enabled !== false,
        notif_sound_enabled: res.notif_sound_enabled !== false,
        notif_mute_promo: Boolean(res.notif_mute_promo),
        allowed_domains: Array.isArray(res.allowed_domains) ? res.allowed_domains : ["rahul42252.github.io", "itch.io"],
      };
      if (prefToastsCb) prefToastsCb.checked = state.settings.notif_toasts_enabled;
      if (prefSoundCb) prefSoundCb.checked = state.settings.notif_sound_enabled;
      if (prefMutePromoCb) prefMutePromoCb.checked = state.settings.notif_mute_promo;
    }

    window.__loadNotificationPreferences = loadAndApplySettings;
    async function checkForNewUnreadItems({ isInitialSignIn = false } = {}) {
      if (!CloudLB || !CloudLB.getMyNotifications) return;
      const user = CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
      if (!user) return;
      const res = await CloudLB.getMyNotifications({ tab: "unread", limit: 20, offset: 0 });
      if (!res || !res.ok) return;

      updateBadgeUI(res.unread_count);
      const latestItems = Array.isArray(res.items) ? res.items : [];
      const activeIds = new Set(latestItems.map((x) => x.id));

      // Remove stale toasts if recalled/expired/read elsewhere
      state.activeToasts.slice().forEach((entry) => {
        if (entry.id && !String(entry.id).startsWith("summary-") && !String(entry.id).startsWith("shop-info-") && !activeIds.has(entry.id)) {
          removeActiveToastEntry(entry);
        }
      });

      if (isInitialSignIn) {
        latestItems.forEach((it) => state.knownIds.add(it.id));
        if (res.unread_count > 0) {
          const hasUnmutable = latestItems.some((it) => it.type === "moderation" || it.type === "maintenance");
          enqueueRawToast(
            {
              id: `summary-${user.id}`,
              type: "summary",
              title: `You have ${res.unread_count} new notification${res.unread_count === 1 ? "" : "s"}`,
              body: "Click to view your unread alerts and messages.",
              priority: hasUnmutable ? "high" : "normal",
            },
            { ignoreMute: hasUnmutable }
          );
        }
      } else {
        const fresh = latestItems.filter((it) => !state.knownIds.has(it.id));
        fresh.forEach((it) => state.knownIds.add(it.id));
        fresh.slice().reverse().forEach((it) => enqueueRawToast(it));
      }

      if (overlay && !overlay.hidden && state.activeTab === "unread") {
        state.items = latestItems;
        state.offset = latestItems.length;
        state.hasMore = Boolean(res.has_more);
        renderNotificationsList();
      }
    }

    function startNotificationPollLoop() {
      stopNotificationPollLoop();
      state.pollTimer = window.setInterval(() => {
        if (!document || document.visibilityState === "hidden") return;
        if (!state.bootedUserId || !isPlayerLoggedIn()) return;
        checkForNewUnreadItems({ isInitialSignIn: false });
      }, 10000);
    }

    function stopNotificationPollLoop() {
      if (state.pollTimer) {
        window.clearInterval(state.pollTimer);
        state.pollTimer = null;
      }
    }

    window.__syncNotificationsOnActiveUser = async function (userId) {
      if (!userId || !CloudLB) return;
      if (state.bootedUserId === userId) {
        checkForNewUnreadItems({ isInitialSignIn: false });
        return;
      }
      state.bootedUserId = userId;
      state.knownIds.clear();
      await loadAndApplySettings();
      if (CloudLB.ensureDailyChallengeNotification && Extras) {
        await CloudLB.ensureDailyChallengeNotification(Extras.getTodayDateKey()).catch(() => {});
      }
      await checkForNewUnreadItems({ isInitialSignIn: true });
      startNotificationPollLoop();
    };

    window.__resetNotificationsState = function () {
      state.bootedUserId = null;
      state.items = [];
      state.offset = 0;
      state.hasMore = false;
      state.knownIds.clear();
      state.toastQueue = [];
      state.activeToasts.slice().forEach((e) => removeActiveToastEntry(e));
      stopNotificationPollLoop();
      updateBadgeUI(0);
      if (overlay) overlay.hidden = true;
      if (extOverlay) extOverlay.hidden = true;
    };

    window.__onNotificationsRealtimeEvent = function (table, changeType, record) {
      if (!state.bootedUserId || !isPlayerLoggedIn()) return;
      if (table === "notification_settings") {
        loadAndApplySettings();
        return;
      }
      if (table === "notifications" && changeType === "UPDATE" && record && record.is_active === false) {
        removeToastByNotificationId(record.id);
        state.items = state.items.filter((x) => x.id !== record.id);
        if (overlay && !overlay.hidden) renderNotificationsList();
      }
      checkForNewUnreadItems({ isInitialSignIn: false });
    };

    // Event bindings
    openBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        playSound("playClick");
        openNotificationsPanel("unread");
      });
    });
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        playSound("playClick");
        if (overlay) overlay.hidden = true;
      });
    }
    if (overlay) {
      overlay.addEventListener("click", (e) => {
        if (e.target === overlay) overlay.hidden = true;
      });
    }
    if (tabUnreadBtn) tabUnreadBtn.addEventListener("click", () => { playSound("playClick"); setNotificationsTab("unread"); });
    if (tabReadBtn) tabReadBtn.addEventListener("click", () => { playSound("playClick"); setNotificationsTab("read"); });
    if (loadMoreBtn) loadMoreBtn.addEventListener("click", () => { playSound("playClick"); loadNotificationsPage({ reset: false }); });

    if (markAllBtn) {
      markAllBtn.addEventListener("click", async () => {
        if (!CloudLB || !CloudLB.markAllNotificationsRead) return;
        playSound("playClick");
        markAllBtn.disabled = true;
        const res = await CloudLB.markAllNotificationsRead();
        markAllBtn.disabled = false;
        if (res && res.ok) {
          state.activeToasts.slice().forEach((e) => {
            if (!e.persistent) removeActiveToastEntry(e);
          });
          updateBadgeUI(0);
          loadNotificationsPage({ reset: true });
        }
      });
    }

    if (settingsToggleBtn && settingsBox) {
      settingsToggleBtn.addEventListener("click", () => {
        playSound("playClick");
        if (window.FFSettings) {
          if (overlay) overlay.hidden = true;
          window.FFSettings.open("social");
        } else {
          const nextOpen = settingsBox.hidden;
          settingsBox.hidden = !nextOpen;
          settingsToggleBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
        }
      });
    }

    async function savePrefsFromUI() {
      if (!CloudLB || !CloudLB.updateMyNotificationSettings) return;
      const next = {
        toastsEnabled: prefToastsCb ? prefToastsCb.checked : true,
        soundEnabled: prefSoundCb ? prefSoundCb.checked : true,
        mutePromo: prefMutePromoCb ? prefMutePromoCb.checked : false,
      };
      state.settings.notif_toasts_enabled = next.toastsEnabled;
      state.settings.notif_sound_enabled = next.soundEnabled;
      state.settings.notif_mute_promo = next.mutePromo;
      const res = await CloudLB.updateMyNotificationSettings(next);
      if (settingsStatusEl) {
        settingsStatusEl.textContent = res && res.ok ? "Preferences saved." : (res && res.message) || "Could not save settings.";
        settingsStatusEl.classList.toggle("friends-status--error", !(res && res.ok));
        settingsStatusEl.hidden = false;
        window.setTimeout(() => {
          if (settingsStatusEl) settingsStatusEl.hidden = true;
        }, 2000);
      }
    }

    [prefToastsCb, prefSoundCb, prefMutePromoCb].forEach((cb) => {
      if (cb) cb.addEventListener("change", savePrefsFromUI);
    });

    if (extCancelBtn) {
      extCancelBtn.addEventListener("click", () => {
        state.pendingExtUrl = null;
        if (extOverlay) extOverlay.hidden = true;
      });
    }
    if (extOverlay) {
      extOverlay.addEventListener("click", (e) => {
        if (e.target === extOverlay) {
          state.pendingExtUrl = null;
          extOverlay.hidden = true;
        }
      });
    }
    if (extConfirmBtn) {
      extConfirmBtn.addEventListener("click", () => {
        const url = state.pendingExtUrl;
        state.pendingExtUrl = null;
        if (extOverlay) extOverlay.hidden = true;
        if (url && isUrlAllowedByConfig(url)) {
          window.open(url, "_blank", "noopener,noreferrer");
        }
      });
    }
  })();

  // Wire live Admin Remote Config fetch + Realtime subscription + Maintenance Check Again button
  const maintRefreshBtn = document.getElementById("maintenance-refresh-btn");
  if (maintRefreshBtn) {
    maintRefreshBtn.addEventListener("click", async () => {
      if (CloudLB && CloudLB.fetchAppConfig) {
        const cfg = await CloudLB.fetchAppConfig();
        if (cfg) applyRemoteConfig(cfg);
      }
    });
  }
  if (CloudLB && CloudLB.fetchAppConfig) {
    CloudLB.fetchAppConfig().then((cfg) => {
      if (cfg) applyRemoteConfig(cfg);
    });
  }
  if (Realtime && Realtime.onAppConfigChange) {
    Realtime.onAppConfigChange((cfg) => {
      if (cfg) applyRemoteConfig(cfg);
    });
  }
}

function syncViewportMetrics() {
  const vw = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 0;
  const vh =
    (window.visualViewport && window.visualViewport.height) ||
    window.innerHeight ||
    (document.documentElement && document.documentElement.clientHeight) ||
    0;
  if (document.documentElement && document.documentElement.style && vw > 0 && vh > 0) {
    document.documentElement.style.setProperty("--ff-vw", `${vw}px`);
    document.documentElement.style.setProperty("--ff-vh", `${vh}px`);
  }
  if (confettiCanvas && vw > 0 && vh > 0) {
    if (confettiCanvas.width !== vw) confettiCanvas.width = vw;
    if (confettiCanvas.height !== vh) confettiCanvas.height = vh;
  }
  const acBox = document.getElementById("formula-autocomplete");
  if (acBox) acBox.hidden = true;
}

if (typeof window.addEventListener === "function") {
  window.addEventListener("resize", syncViewportMetrics);
  window.addEventListener("orientationchange", () => {
    syncViewportMetrics();
    window.setTimeout(syncViewportMetrics, 120);
  });
}
if (window.visualViewport && typeof window.visualViewport.addEventListener === "function") {
  window.visualViewport.addEventListener("resize", syncViewportMetrics);
}

let hasBootedFormulaFable = false;

function bootFormulaFable() {
  if (hasBootedFormulaFable) return;
  hasBootedFormulaFable = true;
  if (evaluateBadges().length) saveState({syncCloud:false});
  syncViewportMetrics();
  buildGrid();
  syncMuteButtons();
  updateStartResumeButton();
  renderWeekendEventUI();
  startWeekendEventTicker();
  loadLevel(0, 0, false, false);
  syncBackgroundMusic();
  initPlayerAuthUI();
  initSocialAndMultiplayerUI();
  initShopStoreUI();
  initFormulaAutocomplete();
}

function initShopStoreUI() {
  const CloudLB = window.FormulaQuestCloudLB || null;
  const shopStartBtn = document.getElementById("start-shop-btn");
  const shopNavBtns = document.querySelectorAll(".js-shop-open-btn");
  const shopMapBtn = document.getElementById("shop-map-btn");
  const shopHomeBtn = document.getElementById("shop-home-btn");
  const shopStatusBar = document.getElementById("shop-status-bar");
  const shopOwnedPill = document.getElementById("shop-owned-pill");
  const shopOwnedCount = document.getElementById("shop-owned-count");
  const shopVaultHero = document.getElementById("shop-vault-hero");
  const shopFreeGrid = document.getElementById("shop-free-grid");
  const shopPacksGrid = document.getElementById("shop-packs-grid");
  const shopSinglesGrid = document.getElementById("shop-singles-grid");
  const shopSearchInput = document.getElementById("shop-search-input");
  const shopCatBtns = document.querySelectorAll(".js-shop-cat");

  const previewOverlay = document.getElementById("shop-preview-overlay");
  const previewCloseBtn = document.getElementById("shop-preview-close-btn");
  const previewBadge = document.getElementById("shop-preview-badge");
  const previewTitle = document.getElementById("shop-preview-title");
  const previewDesc = document.getElementById("shop-preview-desc");
  const previewTabs = document.getElementById("shop-preview-tabs");
  const previewFormulas = document.getElementById("shop-preview-formulas");
  const previewUpsell = document.getElementById("shop-preview-upsell");
  const previewPriceWrap = document.getElementById("shop-preview-price-wrap");
  const previewCtaBtn = document.getElementById("shop-preview-cta-btn");

  const localCatalog = Array.isArray(window.FORMULA_FABLE_TEMPLATES_CATALOG)
    ? window.FORMULA_FABLE_TEMPLATES_CATALOG
    : [];

  const shopState = {
    products: localCatalog.slice(),
    ownedSkus: new Set(["monthly-budget-planner", "debt-payoff-planner"]),
    category: "all",
    query: "",
    busySku: null,
  };

  function formatUsd(cents) {
    const c = Number(cents) || 0;
    if (c <= 0) return "FREE";
    return `$${(c / 100).toFixed(2)}`;
  }

  function showShopStatus(msg, isErr) {
    if (!shopStatusBar) return;
    if (!msg) {
      shopStatusBar.hidden = true;
      shopStatusBar.textContent = "";
      shopStatusBar.classList.remove("friends-status--error");
      return;
    }
    shopStatusBar.textContent = msg;
    shopStatusBar.classList.toggle("friends-status--error", Boolean(isErr));
    shopStatusBar.hidden = false;
  }

  function isOwned(product) {
    if (!product) return false;
    if (product.is_free || product.price_cents <= 0) return true;
    return shopState.ownedSkus.has(product.sku) || shopState.ownedSkus.has("vault-all-18");
  }

  function triggerFileDownload(url, filename) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "FormulaFable_Template.xlsx";
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function findBundlesForProduct(product) {
    const pack =
      product && product.kind === "single"
        ? shopState.products.find(
            (p) => p.kind === "pack" && Array.isArray(p.included_skus) && p.included_skus.includes(product.sku)
          )
        : null;
    const vault = shopState.products.find((p) => p.sku === "vault-all-18") || null;
    return { pack, vault };
  }

  function hasValidCheckoutUrl(item) {
    return Boolean(item && item.checkout_url && /^https:\/\//i.test(item.checkout_url));
  }

  function openExternalCheckout(item, triggerLabel) {
    window.open(item.checkout_url, "_blank", "noopener,noreferrer");
    showShopStatus(
      `Opened "${triggerLabel || item.title}" checkout on itch.io in a new tab—your .xlsx download unlocks immediately upon purchase.`,
      false
    );
  }

  async function handleProductAction(product, btnEl) {
    if (!product || shopState.busySku) return;
    playSound("playClick");
    showShopStatus("");

    // 1. Free lead-magnet template -> instant direct download
    if (product.is_free || product.price_cents <= 0) {
      const freeUrl = product.public_url || `./public/templates/${product.sku}.xlsx`;
      triggerFileDownload(freeUrl, `${product.title.replace(/[^A-Za-z0-9_-]+/g, "_")}.xlsx`);
      showShopStatus(`Downloading ${product.title} (.xlsx)...`, false);
      return;
    }

    // 2. Owned single template -> fetch 60-sec signed download URL
    if (isOwned(product)) {
      if (product.kind !== "single") {
        // Jump down to included individual cards so they can download any workbook in the pack
        const singlesEl = document.getElementById("shop-singles-grid");
        if (singlesEl) singlesEl.scrollIntoView({ behavior: "smooth" });
        showShopStatus(`"${product.title}" is unlocked! Pick any included workbook below to download its .xlsx file.`, false);
        return;
      }
      if (!CloudLB || !CloudLB.downloadPaidTemplate) return;
      shopState.busySku = product.sku;
      if (btnEl) btnEl.disabled = true;
      const res = await CloudLB.downloadPaidTemplate(product.sku);
      shopState.busySku = null;
      if (btnEl) btnEl.disabled = false;
      if (!res || !res.ok || !res.url) {
        showShopStatus((res && res.error) || "Could not prepare template download.", true);
        return;
      }
      triggerFileDownload(res.url, res.filename || `${product.sku}.xlsx`);
      showShopStatus(`Downloading ${product.title} (.xlsx)...`, false);
      return;
    }

    // 3. External Checkout Link (e.g. itch.io -> Payoneer) opens directly without extra sign-in wall
    if (hasValidCheckoutUrl(product)) {
      openExternalCheckout(product, product.title);
      return;
    }

    const { pack, vault } = findBundlesForProduct(product);
    const bundleFallback = hasValidCheckoutUrl(pack) ? pack : hasValidCheckoutUrl(vault) ? vault : null;

    // 4. Server-hosted checkout (Stripe / Payoneer Checkout API) or Bundle Upsell Fallback
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    if (!user) {
      if (bundleFallback) {
        openPreviewModal(product);
        return;
      }
      if (typeof window.__openAuthModal === "function") {
        window.__openAuthModal("login", {
          promptText: `Sign in or create a free account so "${product.title}" unlocks permanently across all your devices.`,
        });
      }
      return;
    }

    if (CloudLB && CloudLB.createTemplateCheckout) {
      shopState.busySku = product.sku;
      const prevTxt = btnEl ? btnEl.textContent : "";
      if (btnEl) {
        btnEl.disabled = true;
        btnEl.textContent = "Opening Checkout...";
      }
      const res = await CloudLB.createTemplateCheckout(product.sku);
      shopState.busySku = null;
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.textContent = prevTxt;
      }

      if (res && res.ok && res.url) {
        window.open(res.url, "_blank", "noopener,noreferrer");
        showShopStatus("Checkout opened in a new tab. Once payment finishes, click Refresh or reload to download!", false);
        return;
      }

      if (res && res.needs_payment_setup && bundleFallback) {
        openPreviewModal(product);
        return;
      }

      showShopStatus(
        (res && res.error) || "Online checkout is not configured yet for this item.",
        true
      );
      return;
    }

    if (bundleFallback) {
      openPreviewModal(product);
    }
  }

  function openPreviewModal(product) {
    if (!previewOverlay || !product) return;
    playSound("playClick");
    const owned = isOwned(product);
    if (previewBadge) {
      previewBadge.textContent = owned && !product.is_free ? "UNLOCKED" : product.badge || (product.is_free ? "FREE" : product.category.toUpperCase());
      previewBadge.className = `shop-pill${product.is_free ? " shop-pill--free" : owned ? " shop-pill--owned" : ""}`;
    }
    if (previewTitle) previewTitle.textContent = product.title;
    if (previewDesc) previewDesc.textContent = product.description || product.tagline || "";

    if (previewTabs) {
      previewTabs.innerHTML = "";
      (Array.isArray(product.tabs) ? product.tabs : []).forEach((t) => {
        const s = document.createElement("span");
        s.className = "shop-mini-chip";
        s.textContent = `📄 ${t}`;
        previewTabs.appendChild(s);
      });
    }
    if (previewFormulas) {
      previewFormulas.innerHTML = "";
      (Array.isArray(product.formulas) ? product.formulas : []).forEach((f) => {
        const s = document.createElement("span");
        s.className = "shop-mini-chip";
        s.textContent = `fx ${f}`;
        previewFormulas.appendChild(s);
      });
    }

    const { pack, vault } = findBundlesForProduct(product);
    const bundleFallback = hasValidCheckoutUrl(pack) ? pack : hasValidCheckoutUrl(vault) ? vault : null;

    if (previewUpsell) {
      if (product.kind === "single" && !product.is_free && !owned) {
        previewUpsell.innerHTML = "";
        const parts = [];
        if (pack) parts.push(`${pack.title} (${formatUsd(pack.price_cents)})`);
        if (vault) parts.push(`All-18 Ultimate Vault (${formatUsd(vault.price_cents)} · Save 66%)`);
        if (parts.length) {
          const msg = document.createElement("span");
          msg.textContent = `💡 Save big: Included in ${parts.join(" and ")}. `;
          previewUpsell.appendChild(msg);
          if (hasValidCheckoutUrl(vault) && (!bundleFallback || bundleFallback.sku !== vault.sku)) {
            const vLink = document.createElement("a");
            vLink.href = vault.checkout_url;
            vLink.target = "_blank";
            vLink.rel = "noopener noreferrer";
            vLink.textContent = `Unlock All 18 (${formatUsd(vault.price_cents)}) ↗`;
            vLink.style.fontWeight = "800";
            vLink.style.color = "var(--excel-green-dark)";
            previewUpsell.appendChild(vLink);
          }
          previewUpsell.hidden = false;
        } else {
          previewUpsell.hidden = true;
        }
      } else {
        previewUpsell.hidden = true;
      }
    }

    if (previewPriceWrap) {
      previewPriceWrap.innerHTML = "";
      const nowSpan = document.createElement("span");
      nowSpan.className = "shop-price-inline__now";
      nowSpan.textContent = formatUsd(product.price_cents);
      previewPriceWrap.appendChild(nowSpan);
      if (product.compare_at_cents && product.compare_at_cents > product.price_cents) {
        const wasSpan = document.createElement("span");
        wasSpan.className = "shop-price-inline__was";
        wasSpan.textContent = formatUsd(product.compare_at_cents);
        previewPriceWrap.appendChild(wasSpan);
      }
    }

    if (previewCtaBtn) {
      if (product.is_free || product.price_cents <= 0) {
        previewCtaBtn.textContent = "⬇ Download Free (.xlsx)";
      } else if (owned) {
        previewCtaBtn.textContent = product.kind === "single" ? "⬇ Download (.xlsx)" : "✓ Unlocked in Account";
      } else if (!hasValidCheckoutUrl(product) && bundleFallback) {
        previewCtaBtn.textContent = `Get ${bundleFallback.kind === "vault" ? "All-18 Vault" : "Pack"} · ${formatUsd(bundleFallback.price_cents)} ↗`;
      } else {
        previewCtaBtn.textContent = `Buy Now · ${formatUsd(product.price_cents)}`;
      }
      previewCtaBtn.onclick = () => {
        previewOverlay.hidden = true;
        if (!product.is_free && !owned && !hasValidCheckoutUrl(product) && bundleFallback) {
          openExternalCheckout(bundleFallback, bundleFallback.title);
          return;
        }
        handleProductAction(product, null);
      };
    }

    previewOverlay.hidden = false;
  }

  function buildProductCard(product) {
    const owned = isOwned(product);
    const card = document.createElement("article");
    card.className = `shop-card${product.is_free ? " shop-card--free" : product.kind === "pack" ? " shop-card--pack" : ""}`;

    const topSection = document.createElement("div");

    const topRow = document.createElement("div");
    topRow.className = "shop-card__top";
    const leftPill = document.createElement("span");
    if (product.is_free) {
      leftPill.className = "shop-pill shop-pill--free";
      leftPill.textContent = "FREE";
    } else if (owned) {
      leftPill.className = "shop-pill shop-pill--owned";
      leftPill.textContent = "UNLOCKED";
    } else if (product.badge) {
      leftPill.className = "shop-pill shop-pill--hot";
      leftPill.textContent = product.badge;
    } else {
      leftPill.className = "shop-pill";
      leftPill.textContent = product.kind === "pack" ? "POWER PACK" : product.category;
    }

    const tabsCountSpan = document.createElement("span");
    tabsCountSpan.className = "pp-section-sub";
    const tLen = Array.isArray(product.tabs) ? product.tabs.length : 0;
    tabsCountSpan.textContent = product.kind === "pack" ? `${(product.included_skus || []).length} Sheets` : `${tLen} Tabs`;
    topRow.append(leftPill, tabsCountSpan);

    const titleEl = document.createElement("h3");
    titleEl.className = "shop-card__title";
    titleEl.textContent = product.title;

    const taglineEl = document.createElement("p");
    taglineEl.className = "shop-card__tagline";
    taglineEl.textContent = product.tagline || product.description || "";

    const chipsDiv = document.createElement("div");
    chipsDiv.className = "shop-chip-row";
    const previewList = product.kind === "pack" ? product.tabs : product.formulas;
    (Array.isArray(previewList) ? previewList.slice(0, 4) : []).forEach((chipTxt) => {
      const ch = document.createElement("span");
      ch.className = "shop-mini-chip";
      ch.textContent = product.kind === "pack" ? chipTxt : `fx ${chipTxt}`;
      chipsDiv.appendChild(ch);
    });

    topSection.append(topRow, titleEl, taglineEl, chipsDiv);

    const footer = document.createElement("div");
    footer.className = "shop-card__footer";

    const priceWrap = document.createElement("div");
    priceWrap.className = "shop-price-inline";
    const nowEl = document.createElement("span");
    nowEl.className = "shop-price-inline__now";
    nowEl.textContent = formatUsd(product.price_cents);
    priceWrap.appendChild(nowEl);
    if (product.compare_at_cents && product.compare_at_cents > product.price_cents) {
      const wasEl = document.createElement("span");
      wasEl.className = "shop-price-inline__was";
      wasEl.textContent = formatUsd(product.compare_at_cents);
      priceWrap.appendChild(wasEl);
    }

    const btnGroup = document.createElement("div");
    btnGroup.style.display = "flex";
    btnGroup.style.gap = "6px";

    const prevBtn = document.createElement("button");
    prevBtn.type = "button";
    prevBtn.className = "btn btn--ghost btn--sm";
    prevBtn.textContent = "Preview";
    prevBtn.addEventListener("click", () => openPreviewModal(product));

    const ctaBtn = document.createElement("button");
    ctaBtn.type = "button";
    if (product.is_free || product.price_cents <= 0) {
      ctaBtn.className = "btn btn--primary btn--sm";
      ctaBtn.textContent = "⬇ Free .xlsx";
    } else if (owned) {
      ctaBtn.className = "btn btn--primary btn--sm";
      ctaBtn.textContent = product.kind === "single" ? "⬇ Download" : "✓ Unlocked";
    } else if (!hasValidCheckoutUrl(product) && product.kind === "single") {
      const { pack, vault } = findBundlesForProduct(product);
      const bundleFallback = hasValidCheckoutUrl(pack) ? pack : hasValidCheckoutUrl(vault) ? vault : null;
      ctaBtn.className = "btn btn--secondary btn--sm";
      ctaBtn.textContent = bundleFallback ? "Get via Pack" : `Buy ${formatUsd(product.price_cents)}`;
    } else {
      ctaBtn.className = "btn btn--secondary btn--sm";
      ctaBtn.textContent = `Buy ${formatUsd(product.price_cents)}`;
    }
    ctaBtn.addEventListener("click", () => handleProductAction(product, ctaBtn));

    btnGroup.append(prevBtn, ctaBtn);
    footer.append(priceWrap, btnGroup);
    card.append(topSection, footer);
    return card;
  }

  function renderShopStore() {
    const user = CloudLB && CloudLB.getCurrentUser ? CloudLB.getCurrentUser() : null;
    if (shopOwnedPill && shopOwnedCount) {
      const paidOwned = shopState.products.filter((p) => p.kind === "single" && !p.is_free && isOwned(p)).length;
      shopOwnedPill.hidden = !user;
      shopOwnedCount.textContent = `${paidOwned} Pro Unlocked`;
    }

    // 1. Hero Vault
    const vault = shopState.products.find((p) => p.sku === "vault-all-18");
    if (shopVaultHero && vault) {
      const vaultOwned = isOwned(vault);
      shopVaultHero.innerHTML = "";
      const leftDiv = document.createElement("div");
      const badgeEl = document.createElement("div");
      badgeEl.className = "shop-vault-badge";
      badgeEl.textContent = vaultOwned ? "✓ COMPLETE VAULT UNLOCKED" : `🔥 ${vault.badge || "BEST VALUE · SAVE 66%"}`;
      const h1 = document.createElement("h1");
      h1.className = "shop-vault-title";
      h1.textContent = vault.title;
      const pSub = document.createElement("p");
      pSub.className = "shop-vault-sub";
      pSub.textContent = vault.description;
      const perks = document.createElement("div");
      perks.className = "shop-vault-perks";
      ["✓ 18 Real .xlsx Workbooks", "✓ Built-in Practice & Guides", "✓ Instant Download", "✓ Lifetime Access"].forEach((txt) => {
        const sp = document.createElement("span");
        sp.className = "shop-vault-perk";
        sp.textContent = txt;
        perks.appendChild(sp);
      });
      leftDiv.append(badgeEl, h1, pSub, perks);

      const rightCard = document.createElement("div");
      rightCard.className = "shop-vault-cta-card";
      const stack = document.createElement("div");
      stack.className = "shop-price-stack";
      const now = document.createElement("span");
      now.className = "shop-price-now";
      now.textContent = formatUsd(vault.price_cents);
      const was = document.createElement("span");
      was.className = "shop-price-was";
      was.textContent = formatUsd(vault.compare_at_cents || 8884);
      stack.append(now, was);

      const subNote = document.createElement("div");
      subNote.className = "pp-section-sub";
      subNote.style.marginBottom = "10px";
      subNote.textContent = vaultOwned ? "All 18 templates unlocked for your account" : "Only $1.87 per Pro template · Save $58.85";

      const buyVaultBtn = document.createElement("button");
      buyVaultBtn.type = "button";
      buyVaultBtn.className = "btn btn--primary btn--full";
      buyVaultBtn.textContent = vaultOwned ? "✓ View Unlocked Templates ↓" : `⚡ Unlock All 18 for ${formatUsd(vault.price_cents)}`;
      buyVaultBtn.addEventListener("click", () => handleProductAction(vault, buyVaultBtn));

      const freeJumpBtn = document.createElement("button");
      freeJumpBtn.type = "button";
      freeJumpBtn.className = "btn btn--ghost btn--sm btn--full";
      freeJumpBtn.style.marginTop = "8px";
      freeJumpBtn.textContent = "🎁 Try 2 Free Templates First ↓";
      freeJumpBtn.addEventListener("click", () => {
        const fs = document.getElementById("shop-free-section");
        if (fs) fs.scrollIntoView({ behavior: "smooth" });
      });

      rightCard.append(stack, subNote, buyVaultBtn, freeJumpBtn);
      shopVaultHero.append(leftDiv, rightCard);
    }

    // 2. Free Lead Magnets
    if (shopFreeGrid) {
      shopFreeGrid.innerHTML = "";
      shopState.products.filter((p) => p.is_free).forEach((p) => shopFreeGrid.appendChild(buildProductCard(p)));
    }

    // 3. 3 Power Packs
    if (shopPacksGrid) {
      shopPacksGrid.innerHTML = "";
      shopState.products.filter((p) => p.kind === "pack").forEach((p) => shopPacksGrid.appendChild(buildProductCard(p)));
    }

    // 4. Individual Singles Catalog
    if (shopSinglesGrid) {
      shopSinglesGrid.innerHTML = "";
      const q = shopState.query.trim().toLowerCase();
      const filtered = shopState.products.filter((p) => {
        if (p.kind !== "single") return false;
        if (shopState.category !== "all" && p.category !== shopState.category) return false;
        if (!q) return true;
        const hay = `${p.title} ${p.tagline} ${(p.formulas || []).join(" ")} ${(p.tabs || []).join(" ")}`.toLowerCase();
        return hay.includes(q);
      });
      const all = shopState.products.filter(p => p.kind === "single");
      shopCatBtns.forEach(btn => {
        const key = btn.dataset.shopCat;
        const count = key === "all" ? all.length : all.filter(p => p.category === key).length;
        btn.textContent = btn.textContent.replace(/\(\d+\)$/, "(" + count + ")");
        btn.setAttribute("aria-pressed", String(key === shopState.category));
      });
      document.getElementById("store-count").textContent = filtered.length + " of " + all.length + " templates";
      document.getElementById("store-reset").hidden = !q && shopState.category === "all";
      if (!filtered.length) {
        shopSinglesGrid.innerHTML = '<div class="friends-empty">No templates match your search.</div>';
      } else {
        filtered.forEach((p) => shopSinglesGrid.appendChild(buildProductCard(p)));
      }
    }
  }

  async function refreshShopFromCloud() {
    if (!CloudLB) {
      renderShopStore();
      return;
    }
    const [prodRes, entRes] = await Promise.all([
      CloudLB.fetchShopProducts ? CloudLB.fetchShopProducts() : Promise.resolve(null),
      CloudLB.fetchMyShopEntitlements ? CloudLB.fetchMyShopEntitlements() : Promise.resolve(null),
    ]);
    if (prodRes && prodRes.ok && Array.isArray(prodRes.products) && prodRes.products.length > 0) {
      const localDefaults = new Map(
        (Array.isArray(window.FORMULA_FABLE_TEMPLATES_CATALOG) ? window.FORMULA_FABLE_TEMPLATES_CATALOG : []).map((x) => [x.sku, x])
      );
      shopState.products = prodRes.products.map((row) => {
        const def = localDefaults.get(row.sku);
        if (!row.checkout_url && def && def.checkout_url) {
          return { ...row, checkout_url: def.checkout_url };
        }
        return row;
      });
    }
    const nextOwned = new Set(["monthly-budget-planner", "debt-payoff-planner"]);
    if (entRes && entRes.ok && Array.isArray(entRes.owned_skus)) {
      entRes.owned_skus.forEach((s) => nextOwned.add(s));
    }
    shopState.ownedSkus = nextOwned;
    renderShopStore();
  }

  function openShopScreen() {
    if (!shopScreen) return;
    switchScreen(shopScreen);
    renderShopStore();
    refreshShopFromCloud();
  }
  window.__openShopScreen = openShopScreen;

  if (shopStartBtn) shopStartBtn.addEventListener("click", () => { playSound("playClick"); openShopScreen(); });
  shopNavBtns.forEach((btn) => btn.addEventListener("click", () => { playSound("playClick"); openShopScreen(); }));
  if (shopMapBtn) shopMapBtn.addEventListener("click", () => { playSound("playClick"); openWorldMap(); });
  if (shopHomeBtn) shopHomeBtn.addEventListener("click", () => { playSound("playClick"); switchScreen(startScreen); });

  shopCatBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      playSound("playClick");
      shopState.category = btn.getAttribute("data-shop-cat") || "all";
      shopCatBtns.forEach((b) => {
        const active = b.getAttribute("data-shop-cat") === shopState.category;
        b.classList.toggle("btn--primary", active);
        b.classList.toggle("btn--ghost", !active);
      });
      renderShopStore();
    });
  });

  document.querySelectorAll(".store-jump button").forEach(button => {
    button.onclick = () => {
      const section = document.getElementById(button.dataset.section);
      section.tabIndex = -1;
      section.focus({preventScroll:true});
      section.scrollIntoView({behavior: motionAllowed() ? "smooth" : "instant"});
    };
  });
  document.getElementById("store-reset").onclick = () => {
    shopSearchInput.value = shopState.query = "";
    document.querySelector('[data-shop-cat="all"]').click();
    shopSearchInput.focus();
  };
  if (shopSearchInput) {
    shopSearchInput.addEventListener("input", () => {
      shopState.query = shopSearchInput.value || "";
      renderShopStore();
    });
  }

  if (previewCloseBtn) previewCloseBtn.addEventListener("click", () => { if (previewOverlay) previewOverlay.hidden = true; });
  if (previewOverlay) {
    previewOverlay.addEventListener("click", (e) => {
      if (e.target === previewOverlay) previewOverlay.hidden = true;
    });
  }

  // Handle return from Checkout (?shop_checkout=success|cancelled)
  try {
    const sp = new URLSearchParams(window.location.search || "");
    const checkoutState = sp.get("shop_checkout");
    if (checkoutState === "success") {
      const sku = sp.get("sku") || "";
      window.history.replaceState(null, "", window.location.pathname);
      openShopScreen();
      showShopStatus(`Thank you! Your purchase${sku ? ` (${sku})` : ""} is unlocking now—click Download on your templates below.`, false);
      window.setTimeout(refreshShopFromCloud, 2500);
    } else if (checkoutState === "cancelled") {
      window.history.replaceState(null, "", window.location.pathname);
      openShopScreen();
      showShopStatus("Checkout was cancelled—no payment was charged.", false);
    }
  } catch {
    // Ignore URL errors
  }

  renderShopStore();
}

(function initContactSupportFlow() {
  const openBtn = document.getElementById("footer-contact-support-btn");
  const overlay = document.getElementById("support-overlay");
  const closeBtn = document.getElementById("support-close-btn");
  const cancelBtn = document.getElementById("support-cancel-btn");
  const form = document.getElementById("support-form");
  const nameInput = document.getElementById("support-name-input");
  const topicSelect = document.getElementById("support-topic-select");
  const emailInput = document.getElementById("support-email-input");
  const emailConfirmInput = document.getElementById("support-email-confirm-input");
  const emailHintEl = document.getElementById("support-email-hint");
  const subjectInput = document.getElementById("support-subject-input");
  const messageInput = document.getElementById("support-message-input");
  const msgCountEl = document.getElementById("support-msg-count");
  const honeypotInput = document.getElementById("support-website-input");
  const statusEl = document.getElementById("support-status");
  const submitBtn = document.getElementById("support-submit-btn");

  if (!openBtn || !overlay || !form) return;

  const EMAIL_TYPOS = {
    "gmial.com": "gmail.com",
    "gmal.com": "gmail.com",
    "gmai.com": "gmail.com",
    "gmaill.com": "gmail.com",
    "gmil.com": "gmail.com",
    "gmail.co": "gmail.com",
    "gmail.cm": "gmail.com",
    "gnail.com": "gmail.com",
    "yaho.com": "yahoo.com",
    "yahooo.com": "yahoo.com",
    "hotmal.com": "hotmail.com",
    "hotmial.com": "hotmail.com",
    "outlok.com": "outlook.com",
    "outloo.com": "outlook.com",
    "iclod.com": "icloud.com",
  };

  function showSupportStatus(msg, isError) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.className = `friends-status${isError ? " friends-status--error" : ""}`;
    statusEl.hidden = false;
  }

  function clearSupportStatus() {
    if (!statusEl) return;
    statusEl.hidden = true;
    statusEl.textContent = "";
  }

  function updateEmailHint() {
    if (!emailHintEl || !emailInput) return;
    const raw = String(emailInput.value || "").trim().toLowerCase();
    const confirmRaw = emailConfirmInput ? String(emailConfirmInput.value || "").trim().toLowerCase() : "";
    const atIdx = raw.lastIndexOf("@");
    const domain = atIdx >= 0 ? raw.slice(atIdx + 1) : "";
    if (domain && EMAIL_TYPOS[domain]) {
      emailHintEl.textContent = `Heads up: Did you mean @${EMAIL_TYPOS[domain]} instead of @${domain}?`;
      emailHintEl.hidden = false;
      return;
    }
    if (confirmRaw && raw !== confirmRaw) {
      emailHintEl.textContent = "Email and Confirm Email do not match yet.";
      emailHintEl.hidden = false;
      return;
    }
    emailHintEl.hidden = true;
    emailHintEl.textContent = "";
  }

  function updateMsgCount() {
    if (!msgCountEl || !messageInput) return;
    const len = String(messageInput.value || "").length;
    msgCountEl.textContent = `${len} / 2000`;
  }

  function openSupportModal() {
    playSound("playClick");
    clearSupportStatus();
    if (emailHintEl) emailHintEl.hidden = true;
    const user = CloudLB && typeof CloudLB.getCurrentUser === "function" ? CloudLB.getCurrentUser() : null;
    if (user) {
      if (emailInput && !emailInput.value && user.email) {
        emailInput.value = user.email;
        if (emailConfirmInput && !emailConfirmInput.value) {
          emailConfirmInput.value = user.email;
        }
      }
      if (nameInput && !nameInput.value) {
        const metaName = (user.user_metadata && (user.user_metadata.username || user.user_metadata.display_name)) || "";
        if (metaName) nameInput.value = metaName;
      }
    }
    updateMsgCount();
    overlay.hidden = false;
    window.setTimeout(() => {
      if (emailInput && !emailInput.value) {
        emailInput.focus();
      } else if (subjectInput) {
        subjectInput.focus();
      }
    }, 30);
  }

  function closeSupportModal() {
    overlay.hidden = true;
  }

  openBtn.addEventListener("click", openSupportModal);
  if (closeBtn) closeBtn.addEventListener("click", closeSupportModal);
  if (cancelBtn) cancelBtn.addEventListener("click", closeSupportModal);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) closeSupportModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !overlay.hidden) closeSupportModal();
  });

  if (emailInput) emailInput.addEventListener("input", updateEmailHint);
  if (emailConfirmInput) emailConfirmInput.addEventListener("input", updateEmailHint);
  if (messageInput) messageInput.addEventListener("input", updateMsgCount);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearSupportStatus();
    updateEmailHint();

    const name = nameInput ? String(nameInput.value || "").trim() : "";
    const topic = topicSelect ? String(topicSelect.value || "General Support") : "General Support";
    const email = emailInput ? String(emailInput.value || "").trim().toLowerCase() : "";
    const confirmEmail = emailConfirmInput ? String(emailConfirmInput.value || "").trim().toLowerCase() : "";
    const subject = subjectInput ? String(subjectInput.value || "").trim() : "";
    const message = messageInput ? String(messageInput.value || "").trim() : "";
    const website = honeypotInput ? String(honeypotInput.value || "").trim() : "";

    const emailRe = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
    if (!emailRe.test(email)) {
      showSupportStatus("Please enter a valid email address so we can contact you.", true);
      if (emailInput) emailInput.focus();
      return;
    }
    const domain = email.split("@")[1] || "";
    if (EMAIL_TYPOS[domain]) {
      showSupportStatus(`Did you mean @${EMAIL_TYPOS[domain]}? Please fix the typo before sending.`, true);
      if (emailInput) emailInput.focus();
      return;
    }
    if (email !== confirmEmail) {
      showSupportStatus("Email and Confirm Email must match exactly.", true);
      if (emailConfirmInput) emailConfirmInput.focus();
      return;
    }
    if (subject.length < 3) {
      showSupportStatus("Please enter a short subject (at least 3 characters).", true);
      if (subjectInput) subjectInput.focus();
      return;
    }
    if (message.length < 10) {
      showSupportStatus("Please write at least 10 characters in your message.", true);
      if (messageInput) messageInput.focus();
      return;
    }

    if (!CloudLB || typeof CloudLB.submitSupportRequest !== "function") {
      showSupportStatus("Support service is unavailable right now.", true);
      return;
    }

    const prevText = submitBtn ? submitBtn.textContent : "";
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";
    }

    const res = await CloudLB.submitSupportRequest({
      name,
      topic,
      email,
      confirmEmail,
      subject,
      message,
      website,
      pageUrl: window.location ? window.location.href : "",
    });

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = prevText || "Send Message";
    }

    if (!res || !res.ok) {
      showSupportStatus((res && res.error) || "Could not send your message. Please verify your email and try again.", true);
      return;
    }

    playSound("playSuccess");
    if (subjectInput) subjectInput.value = "";
    if (messageInput) messageInput.value = "";
    updateMsgCount();
    showSupportStatus(
      res.message || `Sent (${res.ticketId || "OK"})! A copy was emailed to ${email}.`,
      false
    );
  });
})();

function startWithFacebookInstantFallback() {
  const fb = window.FBInstant;
  if (!fb || typeof fb.initializeAsync !== "function") {
    bootFormulaFable();
    return;
  }

  let settled = false;
  const fallbackTimer = window.setTimeout(() => {
    if (settled) return;
    settled = true;
    bootFormulaFable();
  }, 1500);

  const finishBoot = () => {
    window.clearTimeout(fallbackTimer);
    if (settled) return;
    settled = true;
    bootFormulaFable();
  };

  try {
    Promise.resolve(fb.initializeAsync())
      .then(() => {
        if (settled) return;
        try {
          if (typeof fb.setLoadingProgress === "function") {
            fb.setLoadingProgress(100);
          }
          if (typeof fb.startGameAsync === "function") {
            const startTimeout = window.setTimeout(finishBoot, 1500);
            return Promise.resolve(fb.startGameAsync())
              .then(() => {
                window.clearTimeout(startTimeout);
                finishBoot();
              })
              .catch(() => {
                window.clearTimeout(startTimeout);
                finishBoot();
              });
          }
        } catch {
          // Ignore SDK runtime error and start normally
        }
        finishBoot();
      })
      .catch(finishBoot);
  } catch {
    finishBoot();
  }
}

startWithFacebookInstantFallback();

// Local learning tools. Progress and points remain owned by the campaign.
;(() => {
  const el = id => document.getElementById(id);
  const ui = name => el("ux-"+name);
  const on = (name, fn) => window.addEventListener("ff:"+name,fn);
  const read = key => {try { return localStorage.getItem("ff-ui:"+key) } catch {return null}};
  const write = (key,value) => {try {localStorage.setItem("ff-ui:"+key,value)} catch {}};
  const system = matchMedia("(prefers-color-scheme: dark)");
  const theme = ui("theme");
  theme.value = read("theme") || "auto";
  function colors(){
    document.documentElement.dataset.theme = theme.value==="auto" ? (system.matches?"dark":"light") : theme.value;
  }
  const pickers=document.querySelectorAll("#ux-theme,.ff-theme");
  function selectTheme(value){
    for (const picker of pickers) picker.value=value;
    colors();
  }
  for(const picker of pickers)picker.onchange=()=>{
    write("theme",picker.value);
    selectTheme(picker.value);
  };
  window.addEventListener("storage",e=>{if(e.key==="ff-ui:theme")selectTheme(e.newValue||"auto")});
  selectTheme(theme.value);
  system.addEventListener("change",colors);
  colors();

  const day = (ago=0) => {
    const d=new Date(); d.setDate(d.getDate()-ago);
    return [d.getFullYear(),d.getMonth()+1,d.getDate()].join("-");
  };
  let account, stats, today, dateKey;
  function sync(){
    const id="learning:"+ (CloudLB?.getCurrentUser?.()?.id || "guest");
    if(id!==account){
      account=id;
      try {stats=JSON.parse(read(account))} catch {stats=null}
      if(!stats?.days) stats={days:{},skills:{},seconds:0,xp:0};
    }
    dateKey=day();
    today=stats.days[dateKey] ||= {wins:0,levels:[],clean:false,correct:0};
  }
  function save(){write(account,JSON.stringify(stats))}
  const missions=()=>[
    ["Solve 3 different campaign levels",Math.min(3,today.levels.length),3,50],
    ["Solve a campaign level without hints",+today.clean,1,75],
    ["Win a multiplayer match",+!!today.wins,1,100]
  ];
  function missionCard(){
    const list=missions();
    const complete=list.filter(([,n,max])=>n===max).length;
    const earned=list.reduce((sum,[,n,max,xp])=>sum+(n===max?xp:0),0);
    const primaryComplete=list[0][1]===list[0][2];
    const remaining=list[0][2]-list[0][1];
    const next=complete===list.length?"All missions complete. Great work today!":primaryComplete?
      "Daily solve goal complete! Try the bonus missions.":remaining===1?
      "One more different campaign level to reach today’s solve goal.":"Start small: solve "+remaining+" more different campaign levels.";
    const rows=list.map(([title,n,max,xp],i)=>{
      const done=n===max;
      const track=Array.from({length:max},(_,step)=>'<i class="'+(step<n?'is-filled':'')+'" aria-hidden="true"></i>').join("");
      const hint=i===0?"Different levels count once today.":i===1?"Solve without hints or revealing the answer.":"Win against an opponent.";
      return '<div class="ff-daily-mission '+(i===0?'is-primary ':'')+(done?'is-done':'')+'">'+
        '<div class="ff-daily-mission-top"><div class="ff-daily-mission-copy">'+
        (i===0?'<span class="ff-daily-mission-tag">TODAY’S MAIN GOAL</span>':'')+
        '<strong>'+(done?'✓ ':'')+title+'</strong><small>'+hint+'</small></div>'+
        '<span class="ff-daily-reward">'+(done?'✓ +':'+')+xp+' XP <small>'+(done?'Earned':'Reward')+'</small></span></div>'+
        '<div class="ff-daily-progress"><div class="ff-daily-track" role="progressbar" aria-label="'+title+'" aria-valuemin="0" aria-valuemax="'+max+'" aria-valuenow="'+n+'">'+track+'</div>'+
        '<span>'+n+'/'+max+'</span></div></div>';
    }).join("");
    return '<div class="ff-daily-goals">'+
      '<div class="ff-daily-head"><div><h3>Daily goals</h3><span>Small steps, real momentum</span></div>'+
      '<div class="ff-daily-xp"><strong>'+stats.xp+' XP</strong><small>Local total</small></div></div>'+
      '<div class="ff-daily-overview"><strong>'+complete+' / '+list.length+' complete</strong><span>'+earned+' XP earned today</span></div>'+
      '<p class="ff-daily-next'+(primaryComplete?' is-earned':'')+'">'+next+'</p>'+
      rows+'<p class="ff-daily-foot">Resets at local midnight. XP is saved on this device, separate from campaign points and leaderboard scores.</p></div>';
  }
  const filo=document.createElement("span");
  filo.id="ux-filo";
  filo.innerHTML='<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="5" y="9" width="54" height="49" rx="14" fill="#087552"/><path d="M6 23H58M23 10V23M41 10V23" stroke="#96f5bf" stroke-width="2"/><g fill="white"><circle cx="21" cy="34" r="4"/><circle cx="43" cy="34" r="4"/></g><path class="filo-mouth" d="M25 44Q32 51 39 44" stroke="white" fill="none" stroke-width="3" stroke-linecap="round"/><circle cx="12" cy="42" r="3" fill="#f5ab85"/><circle cx="52" cy="42" r="3" fill="#f5ab85"/></svg><span></span>';
  const toggle=ui("filo-toggle");
  toggle.checked=read("filo")!=="off";
  let hideFilo;
  function guide(message,home=false,mood="hello"){
    filo.dataset.mood=mood;
    filo.querySelector(".filo-mouth").setAttribute("d",mood==="think"?"M27 46Q32 43 37 46":mood==="cheer"?"M21 43Q32 59 43 43":"M25 44Q32 51 39 44");
    clearTimeout(hideFilo);
    filo.hidden=!toggle.checked;
    filo.lastChild.textContent=message;
    (home?ui("player"):document.querySelector(".task-card")).prepend(filo);
    if(!home)hideFilo=setTimeout(()=>filo.hidden=true,3600);
    if(toggle.checked && motionAllowed()){
      const poses={
        hello:["rotate(-9deg)","rotate(8deg)","none"],
        think:["none","rotate(-13deg) translateY(2px)","rotate(-6deg)","none"],
        cheer:["none","translateY(-8px) rotate(10deg)","scale(1.12,.9)","translateY(-4px)","none"]
      };
      filo.firstChild.animate({transform:poses[mood]}, {duration:650,easing:"ease-out"});
    }
  }
  toggle.onchange=()=>{write("filo",toggle.checked?"on":"off");filo.hidden=!toggle.checked};
  const reviewDialog=el("review-dialog");
  const reviewButton=el("review-open");
  const reviewNext=el("review-next");
  function recordMiss(){
    const w=getCurrentWorld(), level=getCurrentLevel();
    const key=levelKey(w.worldNumber,level.levelNumber);
    const queue=stats.reviews ||= {};
    queue[key]={world:currentWorldIndex,index:currentLevelIndex,
      misses:(queue[key]?.misses||0)+1,last:Date.now()};
  }
  function reviews(){
    return Object.entries(stats.reviews||{}).filter(([,item])=>
      WORLDS[item.world]?.levels[item.index] && isWorldUnlocked(item.world) &&
      (item.world<2 || isPlayerLoggedIn()))
      .sort(([,a],[,b])=>b.misses-a.misses||b.last-a.last);
  }
  function renderReviews(){
    const items=reviews();
    reviewButton.classList.toggle("has-misses",items.length>0);
    reviewButton.textContent=items.length?'Practice my mistakes · '+items.length:'Practice my mistakes';
    el("review-list").replaceChildren();
    el("review-empty").hidden=items.length>0;
    for(const [key,item] of items){
      const level=WORLDS[item.world].levels[item.index];
      const row=document.createElement("button");
      const label=document.createElement("strong");
      const meta=document.createElement("small");
      label.textContent=level.title;
      meta.textContent="World "+(item.world+1)+" · Level "+(item.index+1)+" · "+item.misses+(item.misses===1?" miss":" misses");
      row.append(meta,label);
      row.onclick=()=>startReview(key);
      el("review-list").append(row);
    }
  }
  reviewButton.onclick=()=>{sync();renderReviews();reviewDialog.showModal()};
  el("review-close").onclick=()=>reviewDialog.close();
  function startReview(key){
    sync();
    const entry=reviews().find(([id])=>id===key);
    reviewDialog.close();
    if(!entry){switchScreen(startScreen);return}
    const {world,index}=entry[1];
    const base=WORLDS[world].levels[index];
    const override=remoteConfig.levelOverrides?.[(world+1)+"-"+base.levelNumber];
    stopTimedQuestionClock();
    closeCelebration();
    practiceControls.hidden=true;
    currentMode="practice";
    switchScreen(gameScreen);
    loadPracticeScenario({...base,...override,reviewKey:key,reviewOwner:account});
    taskBadge.textContent="Review · World "+(world+1)+" · Level "+(index+1);
    taskBadge.classList.toggle("task-pill--bonus",Boolean(base.isBonus));
    dailyHomeBtn.hidden=false;
    guide("Take your time. This retry won’t change your score.",false,"think");
  }
  on("reviewed",()=>{
    sync();
    const {reviewKey,reviewOwner}=practiceLevel;
    if(reviewOwner!==account)return;
    if(!solutionShown){
      delete stats.reviews[reviewKey];
      save();
      guide("You got it! Removed from your list.",false,"cheer");
    }else guide("Saved for another try.",false,"think");
    const next=solutionShown?reviewKey:reviews()[0]?.[0];
    reviewNext.hidden=!next;
    reviewNext.textContent=solutionShown?"Try again":"Next mistake";
    reviewNext.onclick=()=>startReview(next);
  });
  function markGoal(){
    if(!today.goalMet && (today.activeSeconds||0)>=(plan()?.minutes||5)*60){
      today.goalMet=true;
      save();
    }
  }
  function renderProtection(){
    markGoal();
    const s=learningStreak(stats.days,dateKey);
    el("goal-days").textContent=s.count+"-day goal streak";
    el("goal-shield").textContent=s.freeze?"🛡️ 1 freeze":s.protectedYesterday?"🛡️ Yesterday protected":s.count?s.remaining+" goals to refill":"Earn a freeze";
    el("goal-help").textContent=(s.protectedYesterday?"Yesterday was protected. ":"")+
      "Meet your first goal to earn one freeze. It automatically covers one missed day without adding a day to your count. Complete seven more goals to refill it. Only this browser’s learning streak is protected.";
  }
  function learn(result,data){
    sync();
    const before=missions();
    if(result==="win") today.wins=1;
    else if(currentMode==="campaign"){
      const level=getCurrentLevel();
      const skill=level?.solution?.match(/[A-Z][A-Z.]+(?=\()/)?.[0] || "References";
      const entry=stats.skills[skill] ||= {attempts:0,solved:0};
      if(result==="miss")recordMiss();
      entry.attempts++;
      if(result==="solve"){
        entry.solved++;today.correct++;
        if(!today.levels.includes(data.key))today.levels.push(data.key);
        today.clean ||= data.clean;
      }
    }
    let gained=0;
    const after=missions();
    after.forEach(([,n,max,xp],i)=>{if(n===max&&before[i][1]<max)gained+=xp});
    stats.xp+=gained;
    save();
    if(!startScreen.hidden)ui("missions").innerHTML=missionCard();
    if(result==="solve"){
      const mainGoalCompleted=after[0][1]===after[0][2] && before[0][1]<before[0][2];
      const allCompleted=after.every(([,n,max])=>n===max) && gained>0;
      guide(allCompleted?"All daily goals complete! +"+gained+" XP":mainGoalCompleted?"Daily solve goal complete! +"+gained+" XP":gained?"Mission complete! +"+gained+" XP":"Nice work! Challenge solved.",false,"cheer");
    }else if(result==="miss"){
      const message=currentMode==="campaign"?"Try again. I’ve saved this for review.":"Try again. Check the task and your inputs.";
      guide(message,false,"think");
    }
  }
  on("solve",e=>learn("solve",e.detail));
  on("miss",()=>learn("miss"));
  on("win",()=>learn("win"));
  on("hint",()=>guide("Look for the highlighted target cell.",false,"think"));
  let lastActivity=Date.now();
  for(const event of ["keydown","pointerdown","input"])document.addEventListener(event,()=>lastActivity=Date.now(),{passive:true});
  setInterval(()=>{
    if(document.hidden)return;
    if(!startScreen.hidden && (dateKey!==day()||account!=="learning:"+(CloudLB?.getCurrentUser?.()?.id||"guest")))home();
    if(!gameScreen.hidden&&!levelFinished&&Date.now()-lastActivity<60000){
      sync();
      stats.seconds+=5;
      today.activeSeconds=(today.activeSeconds || 0)+5;
      markGoal();
      save();
    }
  },5000);
  // Recommendations are read-only. The campaign still decides access and resume.
  const study = name => el("study-"+name);
  const tracks = [
    ["Learn from scratch",[1,2,3]],
    ["Prepare for interviews",[2,3,8]],
    ["Improve workplace productivity",[3,5,6]],
    ["Become a data analyst",[4,5,7]],
    ["Test my existing skills",[7,8,10]]
  ];
  tracks.forEach(([label],i)=>study("track").add(new Option(label,i)));
  const goals = [5,10,15,30];
  study("options").innerHTML=goals.map((m,i)=>
    '<label><input type="radio" name="minutes" value="'+m+'"><b>'+m+' min</b>'+
    ["Casual","Regular","Serious","Extreme"][i]+'</label>').join("");
  function route(track){
    return tracks[track][1].map(n=>"W"+n+" "+WORLDS[n-1].title).join(" → ");
  }
  function plan(){
    return goals.includes(stats.plan?.minutes) && tracks[stats.plan.track] ? stats.plan : null;
  }
  function renderStudy(){
    renderProtection();
    const prefs=plan();
    const minutes=prefs?.minutes || 5;
    const elapsed=today.activeSeconds || 0;
    const done=elapsed>=minutes*60;
    const ring=study("min").parentElement;
    study("min").textContent=Math.floor(elapsed/60);
    ring.style.setProperty("--goal",Math.min(100,elapsed/(minutes*60)*100)+"%");
    ring.classList.toggle("is-goal-met",done);
    ring.setAttribute("role","progressbar");
    ring.setAttribute("aria-label","Active learning time today");
    ring.setAttribute("aria-valuemin","0");
    ring.setAttribute("aria-valuemax",String(minutes*60));
    ring.setAttribute("aria-valuenow",String(Math.min(elapsed,minutes*60)));
    ring.setAttribute("aria-valuetext",Math.floor(elapsed/60)+" minutes "+elapsed%60+" seconds of "+minutes+" minutes");
    study("time").textContent=done?"✓ Daily time goal reached!":minutes+"-minute daily goal";
    study("note").textContent=Math.floor(elapsed/60)+"m "+elapsed%60+"s active"+(done?" · Streak secured!":today.goalMet?" · Today’s streak is secured":" · "+Math.ceil(Math.max(0,minutes*60-elapsed)/60)+" min to go");
    study("focus").textContent=prefs?tracks[prefs.track][0]:"Why are you learning Excel?";
    study("path").textContent=prefs?"Suggested milestones · "+route(prefs.track):
      "Pick your focus and daily pace for a personal learning plan.";
    study("edit").textContent=prefs?"Edit my plan":"Choose my learning plan →";

    const resume=!resumeBtn.hidden && gameState.lastPlayed;
    const world=resume?WORLDS[resume.worldIndex]:WORLDS.find((w,i)=>
      isWorldUnlocked(i)&&getWorldCompletedCount(w)<w.levels.length);
    study("steps").replaceChildren();
    study("steps").hidden=!world;
    if(!world){
      el("home-level-progress").textContent=`${gameState.levelScores.size} solved`;
      study("steps").removeAttribute("aria-valuemax");
      study("steps").removeAttribute("aria-valuenow");
      study("location").textContent="WORLD MAP";
      study("title").textContent=gameState.levelScores.size+" challenges complete";
      return;
    }
    const solved=l=>gameState.levelScores.has(levelKey(world.worldNumber,l.levelNumber));
    const completed=world.levels.filter(solved).length;
    el("home-level-progress").textContent=`${completed}/${world.levels.length} solved`;
    study("steps").setAttribute("aria-valuemax",String(world.levels.length));
    study("steps").setAttribute("aria-valuenow",String(completed));
    const index=resume?resume.levelIndex:world.levels.findIndex(l=>!solved(l));
    study("location").textContent="WORLD "+world.worldNumber+"  /  LEVEL "+(index+1)+" OF "+world.levels.length;
    study("title").textContent=world.title;
    world.levels.forEach((l,i)=>{
      const step=document.createElement("i");
      step.className=solved(l)?"passed":i===index?"current":"";
      step.classList.toggle("bonus",!!l.isBonus);
      step.setAttribute("aria-hidden","true");
      study("steps").append(step);
    });
  }
  let editingAccount;
  study("track").onchange=()=>study("preview").textContent="Focus worlds as you unlock them: "+route(study("track").value);
  study("edit").onclick=()=>{
    sync();
    editingAccount=account;
    study("track").value=plan()?.track ?? 0;
    study("track").onchange();
    study("form").elements.minutes.value=plan()?.minutes || 5;
    study("dialog").showModal();
  };
  study("cancel").onclick=()=>study("dialog").close();
  study("form").onsubmit=e=>{
    e.preventDefault();
    sync();
    if(editingAccount===account){
      stats.plan={track:Number(study("track").value),minutes:Number(study("form").elements.minutes.value)};
      save();
    }
    study("dialog").close();
    renderStudy();
  };
  function home(){
    sync();
    renderStudy();
    renderReviews();
    ui("player").replaceChildren();
    const summary=document.createElement("strong");
    summary.textContent=(CloudLB?.getCurrentUser?.()?.user_metadata?.username || playerProfile?.playerName || "Explorer")+" · "+getTotalScore()+" pts · 🔥 "+gameState.currentStreak;
    ui("player").append(summary);
    const pending=reviews()[0]?.[1];
    guide(pending?"Let’s revisit "+WORLDS[pending.world].title+"!":gameState.levelScores.size?"Welcome back!":"Hi, I’m Filo!",true);
    ui("missions").innerHTML=missionCard();
    el("home-world-count").textContent=WORLDS.length;
    el("home-level-count").textContent=getTotalLevelCount();
    el("home-badge-count").textContent=BADGES.length;
    const returning=!resumeBtn.hidden && !!gameState.lastPlayed;
    const hero=el("home-headline");
    hero.replaceChildren(returning?"Continue your":"Learn Excel.",document.createElement("br"),returning?"Excel adventure.":"Build real skills.");
    el("home-eyebrow-copy").textContent=returning?"Ready for your next challenge?":"Level up your spreadsheet skills";
    el("home-intro").textContent=returning?"Pick up where you left off, or choose another way to train.":"Solve real-life formula challenges and progress from your first SUM to advanced Excel. Play at your own pace.";
    playBtn.textContent=firstPlayBtn.hidden && resumeBtn.hidden?"Start playing":"Explore all worlds";
    if(!resumeBtn.hidden && gameState.lastPlayed){
      const {worldIndex,levelIndex}=gameState.lastPlayed;
      const location=document.createElement("small");
      location.textContent="World "+(worldIndex+1)+" · Level "+(levelIndex+1);
      resumeBtn.replaceChildren("Continue playing",location);
    }
  }
  on("home",home);
  const syncTimed=()=>ui("timed").hidden=mapTimedBtn.hidden;
  new MutationObserver(syncTimed).observe(mapTimedBtn,{attributes:true,attributeFilter:["hidden"]});
  syncTimed();
  ui("timed").onclick=()=>{if(!mapTimedBtn.hidden)mapTimedBtn.click()};
  const eventCard=el("weekend-event-card");
  const fold=document.createElement("button");
  fold.id="ux-fold";fold.type="button";
  eventCard.prepend(fold);
  function foldEvent(collapsed){
    eventCard.classList.toggle("ux-folded",collapsed);
    fold.textContent=collapsed?"Show event ＋":"Hide event −";
    fold.setAttribute("aria-expanded",String(!collapsed));
  }
  foldEvent(read("event")!=="open");
  fold.onclick=()=>{const expand=eventCard.classList.contains("ux-folded");foldEvent(!expand);write("event",expand?"open":"closed")};
  function dashboard(){
    sync();
    const days=Array.from({length:84},(_,i)=>day(83-i));
    const count=d=>stats.days[d]?.correct||0;
    const skills=Object.entries(stats.skills).sort((a,b)=>a[1].solved/a[1].attempts-b[1].solved/b[1].attempts);
    const recent=[...gameState.unlockedBadges].reverse().slice(0,4).map(id=>BADGES.find(b=>b.id===id)).filter(Boolean);
    const peak=Math.max(1,...days.slice(-7).map(count));
    ui("content").innerHTML='<h2>'+gameState.levelScores.size+' levels · '+Math.floor(stats.seconds/60)+' min active</h2><b>Last 7 days · campaign solves</b><div class="ux-chart">'+days.slice(-7).map(d=>'<div><b>'+count(d)+'</b><i style="height:'+(3+count(d)*54/peak)+'px"></i>'+d.split("-").pop()+'</div>').join("")+'</div><b>Last 12 weeks</b><div class="ux-heat">'+days.map(d=>'<i title="'+d+' · '+count(d)+' solved" style="opacity:'+Math.min(1,.12+.2*count(d))+'"></i>').join("")+'</div><h3>Campaign accuracy</h3>'+
      (skills.length?'<p>Review '+skills[0][0]+' first. Strongest skill · '+skills.at(-1)[0]+'</p>'+skills.map(([name,v])=>'<div class="ux-row"><span>'+name+'</span><progress value="'+v.solved+'" max="'+v.attempts+'"></progress>'+Math.round(v.solved/v.attempts*100)+'%</div>').join(""):'Submit a campaign answer to start tracking accuracy.')+
      '<h3>Recent badges</h3>'+ (recent.map(b=>b.icon+" "+b.name).join(" · ")||"Complete a level to get started.")+'<hr>'+missionCard()+'<p>Activity and accuracy are tracked on this device from now on. XP stays separate from leaderboard points.</p>';
    ui("dialog").showModal();
  }
  ui("dashboard").onclick=ui("stats").onclick=dashboard;
  ui("close").onclick=()=>ui("dialog").close();
  home();
  const chapters=chapterTitles;
  const chapterDescriptions=[
    "Build confidence with cells, totals and essential arithmetic.",
    "Master comparisons, logic and formula-driven choices.",
    "Turn criteria into accurate reports and useful summaries.",
    "Clean up text, work with calendars and handle dates.",
    "Navigate tables, find information and calculate time.",
    "Explore patterns, statistics and data-driven insights.",
    "Solve practical money, budgeting and financial problems.",
    "Build models for real business decisions and operations.",
    "Measure results and look ahead with forecasting tools.",
    "Put your spreadsheet skills to the professional test."
  ];
  const jump=ui("jump"), filter=ui("filter");
  WORLDS.forEach(w=>jump.add(new Option(w.worldNumber+" · "+w.title,w.worldNumber)));
  // Keep each chapter as a single horizontal, independently navigable rail on every screen size.
  let chapterRailObserver=null;
  function setupChapterRail(group,title,index){
    const rail=group.querySelector('.ux-cards'), controls=group.querySelector('.ux-rail-controls');
    const prev=controls.querySelector('.ux-rail-prev'),next=controls.querySelector('.ux-rail-next'),range=controls.querySelector('.ux-rail-range');
    rail.id='ux-chapter-track-'+index;
    rail.setAttribute('aria-label',title+' worlds');
    rail.tabIndex=0;
    [prev,next].forEach(button=>button.setAttribute('aria-controls',rail.id));
    prev.setAttribute('aria-label','Previous worlds in '+title);next.setAttribute('aria-label','Next worlds in '+title);
    function update(){
      if(!group.open || !rail.clientWidth || !rail.isConnected)return;
      const max=Math.max(0,rail.scrollWidth-rail.clientWidth),position=Math.max(0,rail.scrollLeft);
      const bounds=rail.getBoundingClientRect(),cards=[...rail.children];
      const visible=cards.map((card,i)=>{const r=card.getBoundingClientRect();const overlap=Math.min(r.right,bounds.right)-Math.max(r.left,bounds.left);return overlap>=Math.min(r.width*.5,bounds.width*.5)?i+1:0}).filter(Boolean);
      // Read all geometry before writing controls; scroll events share a frame.
      const atStart=position<=2,atEnd=max-position<=2;
      if(prev.disabled!==atStart)prev.disabled=atStart;
      if(next.disabled!==atEnd)next.disabled=atEnd;
      const label=visible.length?`${visible[0]}–${visible.at(-1)} of ${cards.length} worlds`:`${cards.length} worlds`;
      if(range.textContent!==label)range.textContent=label;
    }
    function move(direction){
      const first=rail.firstElementChild;if(!first)return;
      const gap=parseFloat(getComputedStyle(rail).columnGap)||0;
      const distance=first.getBoundingClientRect().width+gap;
      rail.scrollBy({left:direction*distance,behavior:motionAllowed()?'smooth':'instant'});
    }
    prev.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
    let queued=false;
    function scheduleUpdate(){
      if(queued)return;
      queued=true;
      requestAnimationFrame(()=>{queued=false;update()});
    }
    rail.addEventListener('scroll',scheduleUpdate,{passive:true});
    rail.addEventListener('keydown',event=>{
      if(event.target!==rail)return;
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();move(event.key==='ArrowLeft'?-1:1)}
      else if(event.key==='Home'||event.key==='End'){event.preventDefault();rail.scrollTo({left:event.key==='Home'?0:rail.scrollWidth,behavior:motionAllowed()?'smooth':'instant'})}
    });
    group.addEventListener('toggle',scheduleUpdate);
    rail._ffUpdateRail=scheduleUpdate;
    chapterRailObserver?.observe(rail);
    requestAnimationFrame(update);
  }
  window.addEventListener('resize',()=>ui('chapters').querySelectorAll('.ux-cards').forEach(rail=>rail._ffUpdateRail?.()),{passive:true});
  function chapterMap(target){
    const cards=[...worldMapGrid.children];
    if(!cards.length)return;
    const selected=target||cards.findIndex(c=>c.classList.contains("world-card--focus"))+1||1;
    const groups=ui("chapters");
    chapterRailObserver?.disconnect();
    chapterRailObserver=typeof ResizeObserver==='function'?new ResizeObserver(entries=>entries.forEach(({target})=>target._ffUpdateRail?.())):null;
    groups.replaceChildren();
    let opened=false;
    chapters.forEach((title,i)=>{
      const all=cards.slice(i*10,i*10+10);
      const visible=all.filter(c=>filter.selectedIndex===0 || (filter.selectedIndex===1?!c.classList.contains("world-card--locked"):c.classList.contains(filter.selectedIndex===2?"world-card--completed":"world-card--locked")));
      if(!visible.length)return;
      const group=document.createElement("details");
      group.style.setProperty("--accent",chapterColors[i]);
      group.dataset.chapter=String(i+1);
      const done=all.filter(c=>c.classList.contains("world-card--completed")).length;
      const complete=done===all.length;
      group.innerHTML=`<summary class="map-chapter-summary">
        <span class="map-chapter-art" aria-hidden="true"><svg viewBox="0 0 84 72" focusable="false"><use href="./public/ui-map-chapters.svg#chapter-${i+1}"></use></svg></span>
        <span class="map-chapter-copy"><span class="map-chapter-kicker">CHAPTER ${String(i+1).padStart(2,"0")} · WORLDS ${i*10+1}–${(i+1)*10}</span><strong>${title}</strong><span class="map-chapter-description">${chapterDescriptions[i]}</span></span>
        <span class="map-chapter-progress"><span class="map-chapter-metric"><strong>${done}/10</strong> worlds completed</span>
        <span class="map-chapter-track" role="progressbar" aria-label="Chapter ${i+1} worlds completed" aria-valuemin="0" aria-valuemax="10" aria-valuenow="${done}">${all.map(c=>'<i aria-hidden="true" class="'+(c.classList.contains("world-card--completed")?'is-done':c.classList.contains("world-card--focus")?'is-next':'')+'"></i>').join("")}</span>
        <span class="map-chapter-reward${complete?' is-earned':''}">${complete?'★ Chapter badge earned':'◇ Chapter badge reward'}</span></span>
        </summary><div class="ux-rail-controls"><span class="ux-rail-range" role="status"></span><div class="ux-rail-arrows"><button class="ux-rail-prev btn btn--ghost" type="button">‹</button><button class="ux-rail-next btn btn--ghost" type="button">›</button></div></div><div class="ux-cards" role="list"></div>`;
      visible.forEach(c=>group.lastChild.append(c));
      if(visible.includes(cards[selected-1])){group.open=true;opened=true}
      groups.append(group);
      setupChapterRail(group,title,i+1);
    });
    if(!groups.children.length)groups.textContent="No matching worlds yet. Try All worlds.";
    else if(!opened)groups.firstChild.open=true;
    if(target)cards[target-1].scrollIntoView({block:"center",inline:"center",behavior:motionAllowed()?"smooth":"instant"});
    else if(selected>1)requestAnimationFrame(()=>{
      if(!worldMapScreen.hidden && cards[selected-1]?.closest("details[open]")){
        cards[selected-1].scrollIntoView({block:"nearest",inline:"center"});
      }
    });
  }
  // Keep the original buttons, listeners and lock decisions on every card.
  function regroup(target){
    const cards=[...ui("chapters").querySelectorAll(".world-card"),...worldMapGrid.children];
    cards.sort((a,b)=>Number(a.dataset.order)-Number(b.dataset.order));
    worldMapGrid.replaceChildren(...cards);
    chapterMap(target);
  }
  on("map",()=>{
    filter.selectedIndex=0;
    [...worldMapGrid.children].forEach((c,i)=>c.dataset.order=i);
    jump.value="";chapterMap();
  });
  filter.onchange=()=>{jump.value="";regroup()};
  jump.onchange=()=>{if(jump.value){filter.selectedIndex=0;regroup(+jump.value)}};
  if(worldMapGrid.children.length){[...worldMapGrid.children].forEach((c,i)=>c.dataset.order=i);chapterMap()}
  const workspace=document.querySelector(".workspace");
  const prompt=document.createElement("div");
  prompt.id="ux-mobile";
  const meta=document.createElement("div"), badge=document.createElement("span"), target=document.createElement("span");
  meta.className="challenge-mobile-meta";
  badge.className="challenge-mobile-badge";
  target.className="challenge-mobile-target";
  meta.append(badge,target);
  const heading=document.createElement("strong"),description=document.createElement("span"),taskJump=document.createElement("button");
  heading.className="challenge-mobile-title";
  description.className="challenge-mobile-description";
  taskJump.className="challenge-jump";taskJump.type="button";taskJump.setAttribute("aria-label","Open challenge task tools");
  prompt.append(meta,heading,description);
  [meta,heading,description].forEach(el=>el.setAttribute("aria-hidden","true"));
  document.querySelector(".sheet-panel").prepend(prompt);
  ui("task").after(taskJump);
  // This mobile brief is a read-only visual mirror of the original task. All actions remain in the original panel.
  const visualFeedback=document.createElement("div"),visualText=document.createElement("strong"),resultJump=document.createElement("button");
  visualFeedback.id="challenge-mobile-feedback";visualFeedback.hidden=true;
  visualText.setAttribute("aria-hidden","true");
  resultJump.className="challenge-jump";resultJump.type="button";
  const rewardContent=document.createElement("div"),rewardTitle=document.createElement("div"),rewardMark=document.createElement("span"),rewardCopy=document.createElement("div"),rewardKicker=document.createElement("small"),rewardResult=document.createElement("strong"),rewardPoints=document.createElement("div"),rewardNumber=document.createElement("strong"),rewardLabel=document.createElement("small"),rewardMilestones=document.createElement("div"),rewardActions=document.createElement("div"),continueReward=document.createElement("button");
  rewardContent.className="challenge-reward-content";rewardContent.hidden=true;
  rewardTitle.className="challenge-reward-title";rewardMark.className="challenge-reward-mark";rewardMark.setAttribute("aria-hidden","true");rewardMark.textContent="✓";
  rewardCopy.className="challenge-reward-copy";rewardKicker.className="challenge-reward-kicker";rewardResult.className="challenge-reward-result";rewardCopy.append(rewardKicker,rewardResult);rewardTitle.append(rewardMark,rewardCopy);
  rewardPoints.className="challenge-reward-points";rewardPoints.append(rewardNumber,rewardLabel);
  rewardMilestones.className="challenge-reward-milestones";rewardMilestones.hidden=true;
  rewardActions.className="challenge-reward-actions";continueReward.type="button";continueReward.className="btn btn--primary challenge-reward-continue";continueReward.textContent="Continue →";continueReward.hidden=true;
  rewardContent.append(rewardTitle,rewardPoints,rewardMilestones);rewardActions.append(continueReward,resultJump);
  visualFeedback.append(visualText,rewardContent,rewardActions);
  document.querySelector(".formula-bar-wrap").after(visualFeedback);
  function goToPanel(element) {
    if (!element) return;
    element.tabIndex=-1;
    element.focus({preventScroll:true});
    element.scrollIntoView({block:"start",behavior:motionAllowed()?"smooth":"auto"});
  }
  const liveStandings=document.getElementById("mp-live-bar");
  function promptPanel(){return !practiceControls.hidden ? practiceControls : liveStandings&&!liveStandings.hidden ? liveStandings : document.querySelector(".task-panel")}
  taskJump.addEventListener("click",()=>goToPanel(promptPanel()));
  resultJump.addEventListener("click",()=>goToPanel(feedbackBox));
  function actualAdvanceButton(){return [nextLevelBtn,nextWorldBtn,nextTimedBtn,practiceAnotherBtn,document.getElementById("review-next")].find(btn=>btn&&!btn.hidden&&!btn.disabled);}
  continueReward.addEventListener("click",()=>{const btn=actualAdvanceButton();if(btn&&levelFinished)btn.click();});
  let lastReward=null;
  function refreshPrompt(){
    heading.textContent=taskTitle.textContent;
    description.textContent=taskDescription.textContent;
    badge.textContent=taskBadge.textContent;
    const ref=targetCellRef.textContent.trim();
    target.textContent=ref==="Interactive" ? "Interactive" : ref&&ref!=="--" ? "Target "+ref : "";
    target.hidden=!target.textContent;
    taskJump.textContent=!practiceControls.hidden?"Practice setup ↓":liveStandings&&!liveStandings.hidden?"Standings ↓":"Task help ↓";
    taskJump.setAttribute("aria-label",taskJump.textContent.replace(" ↓",""));
    references(formulaInput.value);
  }
  const promptObserver=new MutationObserver(refreshPrompt);
  [taskDescription,taskTitle,taskBadge,targetCellRef].forEach(el=>promptObserver.observe(el,{childList:true,subtree:true}));
  [practiceControls,liveStandings].filter(Boolean).forEach(el=>promptObserver.observe(el,{attributes:true,attributeFilter:["hidden"]}));
  function refreshVisualFeedback(){
    if(levelFinished)taskMode(false);
    const type=["success","error","info"].find(v=>feedbackBox.classList.contains("feedback-box--"+v));
    visualFeedback.hidden=!type;
    visualFeedback.dataset.variant=type||"";
    const reward=type==="success"?currentCompletionReward:null;
    visualFeedback.classList.toggle("challenge-reward",Boolean(reward));
    visualFeedback.dataset.hasBadges=String(Boolean(reward?.badges?.length));
    visualText.hidden=Boolean(reward);
    visualText.textContent=feedbackBox.firstChild?.textContent||"";
    resultJump.textContent=type==="success"?"View result ↓":"More details ↓";
    rewardContent.hidden=!reward;continueReward.hidden=!reward||!actualAdvanceButton();
    if(reward){
      rewardKicker.textContent=reward.mode;
      rewardResult.textContent=reward.result||visualText.textContent;
      rewardPoints.hidden=reward.points===null||reward.points===undefined;
      rewardNumber.textContent=reward.points>0?`+${reward.points.toLocaleString()} pts`:"0 pts";
      rewardLabel.textContent=reward.points>0?"Points earned":"No additional points";
      rewardMilestones.replaceChildren();
      const milestones=[reward.clean?"✦ No hints used":null,reward.streak?`🔥 ${reward.streak}`:null,...(reward.badges||[]).slice(0,2)];
      if((reward.badges||[]).length>2)milestones.push(`+${reward.badges.length-2} more badges`);
      milestones.filter(Boolean).forEach(text=>{const pill=document.createElement("span");pill.textContent=text;rewardMilestones.append(pill);});
      rewardMilestones.hidden=!rewardMilestones.childElementCount;
      if(lastReward!==reward){
        lastReward=reward;
        visualFeedback.classList.remove("challenge-reward-arrive");
        if(motionAllowed()){void visualFeedback.offsetWidth;visualFeedback.classList.add("challenge-reward-arrive");}
      }
    } else {lastReward=null;visualFeedback.classList.remove("challenge-reward-arrive");}
  }
  on("solve",()=>taskMode(false));
  on("miss",()=>taskMode(false));
  new MutationObserver(refreshVisualFeedback).observe(feedbackBox,{childList:true,subtree:true,attributes:true,attributeFilter:["class"]});
  ui("split").oninput=()=>workspace.style.setProperty("--sheet",ui("split").value+"%");
  function focusMode(v){
    gameScreen.classList.toggle("ux-focus",v);
    ui("focus").textContent=v?"Exit focus":"Focus";
    ui("focus").setAttribute("aria-pressed",String(v));
  }
  ui("focus").onclick=()=>focusMode(!gameScreen.classList.contains("ux-focus"));
  function taskMode(v){
    workspace.classList.toggle("ux-sheet-only",v);
    ui("task").textContent=v?"Show task":"Hide task";
    ui("task").setAttribute("aria-expanded",String(!v));
  }
  ui("task").onclick=()=>taskMode(!workspace.classList.contains("ux-sheet-only"));
  on("screen",()=>{focusMode(false);taskMode(false);filo.hidden=true;ui("ref").hidden=ui("syntax").hidden=true});
  const long=ui("long");
  ui("expand").onclick=()=>{
    long.value=formulaInput.value;long.readOnly=formulaInput.readOnly;
    ui("apply").disabled=long.readOnly;
    ui("editor").showModal();long.focus();ui("expand").setAttribute("aria-expanded","true");
  };
  ui("editor").onclose=()=>ui("expand").setAttribute("aria-expanded","false");
  ui("cancel").onclick=()=>ui("editor").close();
  function insert(value,start,end){
    if(formulaInput.readOnly||formulaInput.disabled)return;
    formulaInput.focus();
    formulaInput.setRangeText(value,start,end,"end");
    formulaInput.dispatchEvent(new Event("input",{bubbles:true}));
  }
  ui("apply").onclick=()=>{ui("editor").close();insert(long.value.replace(/[\r\n]+/g," "),0,formulaInput.value.length)};
  for(const key of ["=","(",")",":",",","$","+","-","*","/"]){
    const button=document.createElement("button");button.textContent=key;
    button.onmousedown=e=>e.preventDefault();
    button.onclick=()=>insert(key,formulaInput.selectionStart,formulaInput.selectionEnd);
    ui("keys").append(button);
  }
  const examples={SUM:"SUM(B2:B5)",IF:'IF(B2>10,"Yes","No")',VLOOKUP:"VLOOKUP(E2,A2:C5,2,0)",ROUND:"ROUND(B2,2)",COUNTIF:'COUNTIF(B2:B5,">5")',SUMIF:'SUMIF(A2:A5,"East",B2:B5)',INDEX:"INDEX(B2:B5,2)",MATCH:"MATCH(E2,A2:A5,0)",AVERAGE:"AVERAGE(B2:B5)"};
  function references(value){
    const ref=ui("ref"),tip=ui("syntax");
    ref.replaceChildren();ref.hidden=tip.hidden=true;
    gridBody.querySelectorAll(".ux-source").forEach(c=>{c.classList.remove("ux-source");c.style.removeProperty("--ref")});
    if(!value?.startsWith("="))return;
    const name=[...value.matchAll(/([a-z.]+)\(/gi)].at(-1)?.[1].toUpperCase();
    const signature=window.ffSyntax?.get(name);
    if(signature){
      tip.textContent=signature+(examples[name]?"  ·  e.g. ="+examples[name]:"");
      tip.hidden=false;
    }
    const ranges=new Set(value.toUpperCase().replace(/"[^"]*"/g,"").replaceAll("$","").match(/\b[A-F](?:10|[1-9])(?::[A-F](?:10|[1-9]))?\b/g));
    for(const range of ranges){
      const color=["#2781e8","#b36be9","#e78a22","#09aa82"][ref.childElementCount%4];
      const [a,b=a]=range.split(":");
      const chip=document.createElement("strong");
      chip.textContent=range;chip.style.setProperty("--ref",color);ref.append(chip);ref.hidden=false;
      const x=a.charCodeAt(0),y=b.charCodeAt(0),r=+a.slice(1),s=+b.slice(1);
      for(let c=Math.min(x,y);c<=Math.max(x,y);c++)for(let n=Math.min(r,s);n<=Math.max(r,s);n++){
        const cell=gridBody.querySelector('[data-cell-id="'+String.fromCharCode(c)+n+'"]');
        if(cell){cell.classList.add("ux-source");cell.style.setProperty("--ref",color)}
      }
    }
  }
  formulaInput.addEventListener("input",()=>references(formulaInput.value));
  gridBody.addEventListener("mouseover",e=>{
    const id=e.target.closest("td")?.dataset.cellId;
    if(!id||document.activeElement===formulaInput)return;
    const value=getCellRawInput(id.charCodeAt(0)-65,+id.slice(1)-1);
    references(typeof value==="string"?value:"");
  });
  gridBody.addEventListener("mouseleave",()=>references(formulaInput.value));
  new MutationObserver(()=>references(formulaInput.value)).observe(gridBody,{childList:true});
})();


// Optional, first-party gameplay analytics. The ID is generated in memory per
// game launch; never attach the cloud account, a formula, free text or a user ID.
(function initCreatorAnalytics() {
  const cards = document.querySelectorAll('[data-ff-analytics-consent]');
  const settings = document.getElementById('analytics-settings');
  const dialog = document.getElementById('analytics-preferences');
  const host = location.hostname;
  const native = window.Capacitor?.isNativePlatform?.() && window.Capacitor?.getPlatform?.()==='android';
  const platform = native ? 'android' : host === 'rahul42252.github.io' ? 'pages' :
    /(^|\.)itch\.(io|zone)$/.test(host) ? 'itch' :
    /(^|\.)(facebook\.com|fbcdn\.net|fbsbx\.com)$/.test(host) ? 'facebook' : 'other';
  // Development previews and unrecognized hosts never transmit telemetry.
  if (platform === 'other' || !CloudLB?.recordAnonymousAnalytics || !globalThis.crypto?.randomUUID) return;
  const preferenceKey = native ? 'ff-anonymous-analytics-android-v3' : 'ff-anonymous-analytics-v2';
  const oldPreferenceKey = 'ff-anonymous-analytics-v1';
  const cohortKey = 'ff-analytics-cohort-v2';
  const androidKey='ff-android-observation-v3';
  const launchMs=performance.now();let nativeObserved=false, observationEpoch=0;
  const androidFeatures=new Set(["android_first_observed", "android_upgrade_observed", "android_active_day", "android_return_d1", "android_return_d7", "android_return_d30", "android_start_lt1", "android_start_1_3", "android_start_3_5", "android_start_gt5", "android_stall_observed", "android_exit_crash", "android_exit_anr", "android_exit_checked", "android_login_failed", "android_network_offline", "android_duel_disconnect", "android_update_requested", "android_update_ready", "android_update_failed", "android_active_1", "android_active_5", "android_active_15", "android_active_30", "android_os_7_9", "android_os_10_12", "android_os_13_15", "android_os_16_plus", "android_maker_xiaomi", "android_maker_samsung", "android_maker_oppo", "android_maker_vivo", "android_maker_motorola", "android_maker_google", "android_maker_other", "android_ram_under4", "android_ram_4_6", "android_ram_over6"]);
  const features = new Set(['campaign','practice','daily','timed','duel','lobby','tutorial','interview','pro','teams','rewards','review','shop','friends','leaderboard','learning_plan','learning_stats','badges','live_chat','how_to_play']);
  let preference = null;
  try { preference = localStorage.getItem(preferenceKey); if(preference===null && (localStorage.getItem(oldPreferenceKey)==='off' || (native && localStorage.getItem('ff-anonymous-analytics-v2')==='off'))) preference='off'; } catch {}
  if (!['on','off'].includes(preference)) preference = null;
  // Only an allow-listed category is sent. Never send URLs, referrer paths, IPs,
  // account IDs, or a persistent browser/device identifier.
  const extraFeatures=new Set(['source_itch','source_instagram','source_youtube','source_linkedin','source_facebook','source_search','source_direct','source_other','cohort_new','cohort_d1','cohort_d7','cohort_d30','signup_requested','quick_search','quick_cancel','wait_0_3','wait_4_7','wait_8_10','wait_over_10','duel_human_start','duel_bot_start','duel_human_end','duel_bot_end','duel_human_win','duel_bot_win','duel_human_abandon','duel_bot_abandon','android_landing']);
  function sourceCategory(){
    const aliases={itch:'itch',itchio:'itch','itch.io':'itch',instagram:'instagram',ig:'instagram',youtube:'youtube',yt:'youtube',linkedin:'linkedin',facebook:'facebook',fb:'facebook',google:'search',bing:'search',search:'search'};
    try{
      const source=new URLSearchParams(location.search).get('utm_source')?.toLowerCase();
      if(source && Object.prototype.hasOwnProperty.call(aliases,source))return aliases[source];
      if(native)return 'direct';
      if(!document.referrer)return 'direct';
      const h=new URL(document.referrer).hostname.toLowerCase();
      for(const [part,label] of [['itch.io','itch'],['itch.zone','itch'],['instagram.com','instagram'],['youtube.com','youtube'],['youtu.be','youtube'],['linkedin.com','linkedin'],['facebook.com','facebook'],['google.com','search'],['bing.com','search']])if(h===part||h.endsWith('.'+part))return label;
      return 'other';
    }catch{return 'other';}
  }
  function milestone(){
    // A local date and flags, no stable ID sent. Exact UTC day, approximate device counts.
    try{
      const today=Math.floor(Date.now()/86400000);
      let c=JSON.parse(localStorage.getItem(cohortKey)||'null');
      if(!c||!Number.isInteger(c.first)||c.first>today){c={first:today,reported:[0]};localStorage.setItem(cohortKey,JSON.stringify(c));return 'cohort_new';}
      const d=today-c.first;
      if([1,7,30].includes(d)&&Array.isArray(c.reported)&&!c.reported.includes(d)){c.reported.push(d);localStorage.setItem(cohortKey,JSON.stringify(c));return 'cohort_d'+d;}
    }catch{}
    return null;
  }
  let session = null, queue = [], seen = new Set(), timer = null, sending = false;
  let needsStart = false, retryCount = 0, lastEventAt = 0;
  let blocked = false;
  const clearTimer = () => { if (timer !== null) clearTimeout(timer); timer = null; };
  function syncUI() {
    if(native){
      const copy=document.querySelector('#analytics-consent .analytics-consent-copy p');
      if(copy)copy.textContent='Share optional gameplay and return-visit counts, app version, broad device and Android categories, startup performance and error categories. It is entirely optional and will not affect your gameplay.';
      const desc=dialog?.querySelector('p');if(desc)desc.textContent='Optional gameplay and app reliability statistics: broad device and Android categories, version, launch and update activity, startup timing and error categories. No account details, formulas, device identifiers or crash logs.';
    }
    cards.forEach(el => { el.hidden = preference !== null; });
    if (settings) settings.hidden = false;
    const status = document.getElementById('analytics-pref-status');
    if (status) status.textContent = preference === 'on' ? 'Optional gameplay analytics: on' : 'Optional gameplay analytics: off';
  }
  function newSession() {
    session = crypto.randomUUID(); queue = []; seen = new Set();
    blocked = false; needsStart = true; retryCount = 0; lastEventAt = Date.now();
    const seed=['source_'+sourceCategory(),milestone()].filter(Boolean);
    seed.forEach(feature=>{seen.add('feature:0:0:'+feature);queue.push({kind:'feature',feature});});

  }
  function schedule(delay = 1200) {
    if (preference !== 'on' || blocked || timer !== null) return;
    timer = setTimeout(() => { timer = null; flush(); }, delay);
  }
  async function flush() {
    clearTimer();
    if (preference !== 'on' || blocked || sending || !session || (!needsStart && !queue.length)) return;
    if(native && needsStart){
      const m=/^(\d{1,2})\.(\d{1,2})(?:-rc\.(\d{1,2}))?$/.exec(String(window.FFNativeSettings?.version||''));
      const feature=m?'android_version_'+m[1]+'_'+m[2]+'_'+(m[3]?'rc_'+m[3]:'stable'):'android_version_0_0_unknown';
      const sig='feature:0:0:'+feature;
      if(!seen.has(sig)){seen.add(sig);queue.push({kind:'feature',feature});}
    }
    const activeId = session, batch = queue.splice(0, 20);
    const device = innerWidth <= 600 ? 'phone' : innerWidth <= 1024 ? 'tablet' : 'desktop';
    sending = true;
    let result;
    try { result = await CloudLB.recordAnonymousAnalytics({p_session:activeId,p_platform:platform,p_device:device,p_events:batch}); }
    catch { result = {ok:false,retry:true}; }
    finally { sending = false; }
    if (preference !== 'on' || activeId !== session) {
      if (preference === 'on' && session) schedule();
      return;
    }
    if (result?.ok) {
      needsStart = false; retryCount = 0;
      if (result.expired) { newSession(); batch.forEach(enqueue); }
    } else if (result?.retry && retryCount < 2) {
      queue.unshift(...batch); retryCount++; schedule(3000 * retryCount); return;
    } else {
      // Missing migrations, quota/API errors, or repeated offline failures must
      // never disturb gameplay or create a busy retry loop.
      blocked = true; queue = []; return;
    }
    if (needsStart || queue.length) schedule();
  }
  function enqueue(entry) {
    if (preference !== 'on') return;
    if (!session || (Date.now() - lastEventAt > 30 * 60 * 1000 && !sending && !queue.length)) newSession();
    lastEventAt = Date.now();
    if (blocked) return;
    const signature = [entry.kind, entry.world || 0, entry.level || 0, entry.feature || ''].join(':');
    if (seen.has(signature) || seen.size >= 150) return;
    seen.add(signature); queue.push(entry); schedule(queue.length >= 20 ? 0 : 1200);
  }
  function feature(name) { if (features.has(name)||extraFeatures.has(name)||(native&&androidFeatures.has(name))) enqueue({kind:'feature',feature:name}); }
  function campaign(kind, w, l) {
    if (Number.isInteger(w) && w>=1 && w<=100 && Number.isInteger(l) && l>=1 && l<=6)
      enqueue({kind,world:w,level:l});
  }
  function currentCampaign(kind) {
    if (currentMode !== 'campaign' || currentScreenEl !== gameScreen) return;
    const w = getCurrentWorld(), l = getCurrentLevel();
    if (w && l) campaign(kind,w.worldNumber,l.levelNumber);
  }
  function androidObservation(){
    if(!native||preference!=='on')return;
    let state; const today=Math.floor(Date.now()/86400000);
    try{state=JSON.parse(localStorage.getItem(androidKey)||'null');if(!state||!Number.isInteger(state.first)||state.first>today)state={first:today,days:[],version:null,seenAt:0};}
    catch{return;}
    if(!Array.isArray(state.days))state.days=[];
    if(!state.started){feature('android_first_observed');state.started=true;}
    if(state.lastDay!==today){feature('android_active_day');state.lastDay=today;}
    const age=today-state.first;
    if([1,7,30].includes(age)&&!state.days.includes(age)){feature('android_return_d'+age);state.days.push(age);}
    const prior=Number(state.seenAt)||0;const version=state.version;
    if(!nativeObserved)state.seenAt=Date.now();
    const save=()=>{if(preference==='on')try{localStorage.setItem(androidKey,JSON.stringify(state));}catch{}};
    save();
    if(nativeObserved)return;nativeObserved=true;
    const epoch=++observationEpoch;
    const bridge=window.Capacitor?.Plugins?.FormulaFableUpdates;
    if(bridge?.analyticsInfo)Promise.resolve(bridge.analyticsInfo({since:prior})).then(info=>{
      if(preference!=='on'||!nativeObserved||epoch!==observationEpoch)return;
      const code=Number(info?.versionCode);
      if(Number.isInteger(code)&&code>0){if(Number.isInteger(version)&&code>version)feature('android_upgrade_observed');state.version=code;save();}
      for(const v of [info?.os,info?.maker,info?.ram,info?.exit])if(androidFeatures.has(v))feature(v);
      if(info?.exitChecked===true)feature('android_exit_checked');
    }).catch(()=>{});
    const ms=launchMs; feature(ms<1000?'android_start_lt1':ms<3000?'android_start_1_3':ms<5000?'android_start_3_5':'android_start_gt5');
    if(document.visibilityState==='visible'&&window.requestAnimationFrame){
      let previous=performance.now(),until=previous+5000;
      function frame(now){if(preference!=='on'||epoch!==observationEpoch||document.visibilityState!=='visible')return;if(now-previous>=150)feature('android_stall_observed');previous=now;if(now<until)requestAnimationFrame(frame);}
      requestAnimationFrame(frame);
    }
  }
  let activitySeconds=0,lastTick=Date.now(),lastInput=0,activityReported=new Set();
  if(native){
    for(const name of ['pointerdown','keydown','touchstart'])document.addEventListener(name,()=>{if(preference==='on')lastInput=Date.now();},{passive:true});
    setInterval(()=>{const now=Date.now(),delta=Math.min(15,Math.max(0,(now-lastTick)/1000));lastTick=now;
      if(preference!=='on'){activitySeconds=0;activityReported.clear();return;}
      if(document.visibilityState==='visible'&&now-lastInput<60000){activitySeconds+=delta;for(const m of [1,5,15,30])if(activitySeconds>=60*m&&!activityReported.has(m)){activityReported.add(m);feature('android_active_'+m);}}
    },15000);
    window.addEventListener('offline',()=>feature('android_network_offline'));

    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&preference==='on')androidObservation();});
  }
  window.FFAnalytics = {
    feature,
    getPreference: () => preference,
    choosePreference: choose,
    campaignStart(w,l) { feature('campaign'); campaign('start',w,l); },
    gate(w) { if (Number.isInteger(w) && w>GUEST_WORLD_LIMIT && w<=100) enqueue({kind:'gate',world:w}); }
  };
  function choose(on) {
    if (preference === (on ? 'on' : 'off')) { syncUI(); if (dialog?.open) dialog.close(); return; }
    preference = on ? 'on' : 'off';
    try { localStorage.setItem(preferenceKey, preference); if(!on){localStorage.removeItem(cohortKey);localStorage.removeItem(androidKey);nativeObserved=false;observationEpoch++;} } catch {}
    clearTimer(); queue = []; seen.clear(); session = null; needsStart = false; blocked = false;
    if (on) { newSession(); androidObservation(); if (currentMode === 'campaign' && currentScreenEl === gameScreen) { feature('campaign'); currentCampaign('start'); } schedule(); }
    syncUI();
    if (dialog?.open) dialog.close();
  }
  document.querySelectorAll('[data-analytics-choice]').forEach(b => b.addEventListener('click',() => choose(b.dataset.analyticsChoice === 'on')));
  settings?.addEventListener('click',() => { if (window.FFSettings) window.FFSettings.open("social"); else {syncUI(); if (!dialog.open) dialog.showModal();} });
  document.getElementById('analytics-preferences-close')?.addEventListener('click',() => dialog.close());
  window.addEventListener('storage',e => {
    if (e.key !== preferenceKey) return;
    preference = ['on','off'].includes(e.newValue) ? e.newValue : null;
    if(preference!=='on')try{localStorage.removeItem(cohortKey);localStorage.removeItem(androidKey)}catch{}
    clearTimer(); queue=[]; seen.clear(); session=null; needsStart=false; blocked=false;
    if (preference === 'on') { newSession(); schedule(); }
    syncUI();
  });
  window.addEventListener('ff:screen',() => queueMicrotask(() => {
    if (currentScreenEl === gameScreen && currentMode === 'campaign') { feature('campaign'); currentCampaign('start'); }
  }));
  window.addEventListener('ff:solve',e => {
    const m = /^W(\d+)-L(\d+)$/i.exec(e.detail?.key || '');
    if (m) { campaign('start',+m[1],+m[2]); campaign('solve',+m[1],+m[2]); }
  });
  window.addEventListener('ff:miss',() => currentCampaign('miss'));
  window.addEventListener('ff:hint',() => currentCampaign('hint'));
  // Fixed selectors only; no text, URL, input value or user identifier is read.
  const tracked = [
    ['#review-open','review'],['#career-open','interview'],['#career [data-tab="interview"]','interview'],
    ['#career [data-tab="pro"]','pro'],['#career [data-tab="teams"]','teams'],
    ['.club-open','rewards'],['#start-shop-btn,#shop-open-btn,.js-shop-open-btn','shop'],
    ['.js-friends-open-btn','friends'],['#map-leaderboard-btn,#view-leaderboard-btn,#weekend-leaderboard-btn,#friends-lb-btn','leaderboard'],
    ['#study-edit','learning_plan'],['#ux-dashboard,#ux-stats','learning_stats'],['.open-collection','badges'],
    ['#start-practice-btn,#map-practice-btn','practice'],['#daily-challenge-btn,#map-daily-btn','daily'],
    ['#ux-timed,#club-run','timed'],['#how-to-play-btn','how_to_play'],['#chat-fab','live_chat'],['.home-android-download-link','android_landing']
  ];
  document.addEventListener('click',e => {
    if (!(e.target instanceof Element) || !e.isTrusted) return;
    for (const [selector,name] of tracked) if (e.target.closest(selector)) feature(name);
  },true);
  document.addEventListener('visibilitychange',() => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide',flush);
  syncUI();
  if (preference === 'on') { newSession(); androidObservation(); schedule(); }
})();
