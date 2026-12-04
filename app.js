const COLUMNS = ["A", "B", "C", "D", "E", "F"];
const ROW_COUNT = 10;
const BASE_LEVEL_POINTS = 100;
const HINT_PENALTY = 20;
const STORAGE_KEY = "formula_quest_state_v2";
const LEGACY_STORAGE_KEY = "formula_quest_progress_v1";
const PRACTICE_BANK_STORAGE = "formula_quest_practice_bank_v1";
const PRACTICE_SEEN_STORAGE = "formula_quest_practice_seen_v1";

const WORLDS = window.FORMULA_QUEST_WORLDS || [];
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
const celebrationNextWorldBtn = document.getElementById("celebration-next-world-btn");
const celebrationMapBtn = document.getElementById("celebration-map-btn");
const celebrationCloseBtn = document.getElementById("celebration-close-btn");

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
let solutionShown = false;
let levelFinished = false;
let lockedCells = new Set();
let selectedCell = { colIndex: 0, rowIndex: 0 };
let lastWrongSubmission = null;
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

function saveState() {
  try {
    const payload = {
      levelScores: Object.fromEntries(gameState.levelScores.entries()),
      noAssistLevels: Array.from(gameState.noAssistLevels),
      unlockedBadges: Array.from(gameState.unlockedBadges),
      currentStreak: gameState.currentStreak,
      bestStreak: gameState.bestStreak,
      highestUnlockedWorldIndex: gameState.highestUnlockedWorldIndex,
      lastPlayed: gameState.lastPlayed,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage errors
  }
}


function syncMuteButtons() {
  const muted = SoundFX ? SoundFX.isMuted() : false;
  muteButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", muted ? "true" : "false");
    btn.classList.toggle("btn--muted", muted);
    btn.textContent = muted ? "🔇 Muted" : "🔊 Sound On";
  });
}

function playSound(name) {
  if (!SoundFX || typeof SoundFX[name] !== "function") return;
  SoundFX[name]();
}

function getCurrentWorld() {
  return WORLDS[currentWorldIndex];
}

function getCurrentLevel() {
  if (currentMode === "practice") {
    return practiceLevel;
  }
  return getCurrentWorld().levels[currentLevelIndex];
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

function isWorldUnlocked(worldIndex) {
  if (worldIndex <= 0) return true;
  if (worldIndex <= gameState.highestUnlockedWorldIndex) return true;
  const prevWorld = WORLDS[worldIndex - 1];
  return Boolean(prevWorld && getWorldCompletedCount(prevWorld) >= prevWorld.levels.length);
}

function unlockNextWorldIfEligible(world, isLastLevel) {
  const worldDone = isLastLevel || getWorldCompletedCount(world) >= world.levels.length;
  if (worldDone && currentWorldIndex + 1 < WORLDS.length) {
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
  return sum;
}

function getPotentialPoints() {
  if (currentMode === "practice") return 0;
  if (solutionShown) return 0;
  return Math.max(0, BASE_LEVEL_POINTS - hintsUsedCount * HINT_PENALTY);
}

function evaluateBadges() {
  const newlyUnlocked = [];
  const grant = (id) => {
    if (!gameState.unlockedBadges.has(id)) {
      gameState.unlockedBadges.add(id);
      const badgeObj = BADGES.find((b) => b.id === id);
      if (badgeObj) newlyUnlocked.push(badgeObj);
    }
  };

  if (getTotalCompletedCount() >= 1) grant("first-formula");

  const worldBadgeIds = [
    "world-1-fundamentals",
    "if-master",
    "lookup-legend",
    "analytics-ace",
  ];
  WORLDS.forEach((world, idx) => {
    if (getWorldCompletedCount(world) >= world.levels.length && worldBadgeIds[idx]) {
      grant(worldBadgeIds[idx]);
    }
  });

  if (gameState.bestStreak >= 3) grant("streak-3");
  if (gameState.bestStreak >= 5) grant("streak-5");
  if (gameState.noAssistLevels.size >= 5) grant("purist");

  return newlyUnlocked;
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
  });
  instance.addNamedExpression("FALSE", "=FALSE()");
  instance.addNamedExpression("TRUE", "=TRUE()");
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

function buildGrid() {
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
      cell.tabIndex = 0;
      cell.dataset.cellId = cellId;
      cell.dataset.colIndex = String(c);
      cell.dataset.rowIndex = String(r);
      cell.setAttribute("role", "gridcell");
      cell.setAttribute("aria-label", `Cell ${cellId}`);
      row.appendChild(cell);
    }

    fragment.appendChild(row);
  }

  gridBody.appendChild(fragment);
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
}

function switchScreen(activeEl) {
  currentScreenEl = activeEl;
  [startScreen, howToPlayScreen, worldMapScreen, gameScreen].forEach((screen) => {
    const isTarget = screen === activeEl;
    screen.hidden = !isTarget;
    screen.classList.toggle("screen--active", isTarget);
  });
  if (activeEl === startScreen) {
    updateStartResumeButton();
  }
  window.scrollTo({ top: 0, behavior: "auto" });
}

function openHowToPlay() {
  playSound("playClick");
  previousScreenBeforeHelp = currentScreenEl;
  switchScreen(howToPlayScreen);
}

function renderBadgesGrid() {
  badgesCount.textContent = `${gameState.unlockedBadges.size} / ${BADGES.length} Earned`;
  badgesGrid.innerHTML = "";

  BADGES.forEach((badge) => {
    const earned = gameState.unlockedBadges.has(badge.id);
    const card = document.createElement("div");
    card.className = `badge-card ${earned ? "badge-card--earned" : "badge-card--locked"}`;
    card.setAttribute("role", "listitem");

    const icon = document.createElement("span");
    icon.className = "badge-card__icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = earned ? badge.icon : "🔒";

    const info = document.createElement("div");
    const name = document.createElement("span");
    name.className = "badge-card__name";
    name.textContent = badge.name;

    const desc = document.createElement("p");
    desc.className = "badge-card__desc";
    desc.textContent = badge.description;

    info.append(name, desc);
    card.append(icon, info);
    badgesGrid.appendChild(card);
  });
}

function renderWorldMap() {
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

  worldMapGrid.innerHTML = "";

  WORLDS.forEach((world, worldIndex) => {
    const unlocked = isWorldUnlocked(worldIndex);
    const completedCount = getWorldCompletedCount(world);
    const totalInWorld = world.levels.length;
    const isCompleted = completedCount >= totalInWorld;
    const worldScore = getWorldScore(world);
    const worldPct = Math.round((completedCount / totalInWorld) * 100);

    const card = document.createElement("article");
    card.className = "world-card";
    card.setAttribute("role", "listitem");
    if (!unlocked) card.classList.add("world-card--locked");
    if (isCompleted) card.classList.add("world-card--completed");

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
    } else {
      statusEl.classList.add("world-status--unlocked");
      statusEl.textContent = "Unlocked";
    }

    header.append(numEl, statusEl);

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

    const statsEl = document.createElement("div");
    statsEl.className = "world-card__stats";

    const progressRow = document.createElement("div");
    progressRow.className = "world-card__stat-row";
    progressRow.innerHTML = `<span>Levels</span><strong>${completedCount} / ${totalInWorld}</strong>`;

    const scoreRow = document.createElement("div");
    scoreRow.className = "world-card__stat-row";
    scoreRow.innerHTML = `<span>Score</span><strong>${worldScore} / ${totalInWorld * BASE_LEVEL_POINTS}</strong>`;

    const miniBar = document.createElement("div");
    miniBar.className = "world-mini-bar";
    const miniFill = document.createElement("div");
    miniFill.className = "world-mini-bar__fill";
    miniFill.style.width = `${worldPct}%`;
    miniBar.appendChild(miniFill);

    statsEl.append(progressRow, scoreRow, miniBar);
    card.append(header, titleEl, subtitleEl, topicsEl, statsEl);

    if (!unlocked) {
      const lockNote = document.createElement("p");
      lockNote.className = "world-lock-note";
      lockNote.textContent = `Complete World ${world.worldNumber - 1} to unlock`;
      card.appendChild(lockNote);
    }

    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = unlocked ? "btn btn--primary btn--full" : "btn btn--ghost btn--full";
    if (!unlocked) {
      actionBtn.disabled = true;
      actionBtn.textContent = "Locked";
    } else {
      const firstIncompleteIdx = world.levels.findIndex(
        (lvl) => !gameState.levelScores.has(levelKey(world.worldNumber, lvl.levelNumber))
      );
      const startIndex = firstIncompleteIdx === -1 ? 0 : firstIncompleteIdx;
      actionBtn.textContent = isCompleted
        ? "Replay World"
        : completedCount > 0
          ? `Continue (Level ${startIndex + 1})`
          : `Start World ${world.worldNumber}`;
      actionBtn.addEventListener("click", () => {
        playSound("playClick");
        openWorldLevel(worldIndex, startIndex);
      });
    }

    card.appendChild(actionBtn);
    worldMapGrid.appendChild(card);
  });

  renderBadgesGrid();
}

function renderLevelDots() {
  if (currentMode === "practice") {
    levelDots.innerHTML = "";
    levelDots.hidden = true;
    return;
  }

  levelDots.hidden = false;
  const world = getCurrentWorld();
  levelDots.innerHTML = "";
  world.levels.forEach((lvl, idx) => {
    const dot = document.createElement("span");
    dot.className = "level-dot";
    if (gameState.levelScores.has(levelKey(world.worldNumber, lvl.levelNumber))) {
      dot.classList.add("level-dot--done");
    }
    if (idx === currentLevelIndex) {
      dot.classList.add("level-dot--current");
    }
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
  if (currentMode === "practice") {
    worldSelect.hidden = true;
    worldLabel.hidden = false;
    worldLabel.textContent = "Practice Mode (Offline)";
    hudLevelGroup.hidden = true;
    hudStreak.hidden = true;
    hudScoreBox.hidden = true;
    levelPointsBox.hidden = true;
    taskMetaEl.classList.add("task-meta--two");
    return;
  }

  worldSelect.hidden = false;
  worldLabel.hidden = true;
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
  levelPointsEl.textContent = `${getPotentialPoints()} pts`;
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
  const penaltyText = currentMode === "practice" ? "" : `, -${HINT_PENALTY} pts`;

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

function getCellRawInput(colIndex, rowIndex) {
  if (!hfInstance) return "";
  const address = { sheet: 0, row: rowIndex, col: colIndex };
  const formula = hfInstance.getCellFormula(address);
  if (formula !== undefined && formula !== null) {
    return formula;
  }
  const value = hfInstance.getCellValue(address);
  return formatCellValue(value);
}

function renderAllCells() {
  if (!hfInstance) return;
  const level = getCurrentLevel();

  for (let r = 0; r < ROW_COUNT; r += 1) {
    for (let c = 0; c < COLUMNS.length; c += 1) {
      const cellId = getCellId(c, r);
      const cellEl = spreadsheetGrid.querySelector(`td[data-cell-id="${cellId}"]`);
      if (!cellEl) continue;

      const value = hfInstance.getCellValue({ sheet: 0, row: r, col: c });
      const formatted = formatCellValue(value);
      cellEl.textContent = formatted;
      cellEl.title = formatted;

      const isSeeded = lockedCells.has(cellId);
      cellEl.classList.toggle("cell--seeded", isSeeded);
      cellEl.classList.toggle("cell--header-row", isSeeded && r === 0);
      cellEl.classList.toggle("cell--target", Boolean(level && cellId === level.targetCell));
      cellEl.classList.toggle("cell--number", typeof value === "number");
      cellEl.classList.toggle("cell--error", isErrorValue(value));
    }
  }
}

function selectCell(colIndex, rowIndex, focusInput = false) {
  const clampedCol = Math.max(0, Math.min(COLUMNS.length - 1, colIndex));
  const clampedRow = Math.max(0, Math.min(ROW_COUNT - 1, rowIndex));
  selectedCell = { colIndex: clampedCol, rowIndex: clampedRow };

  const cellId = getCellId(clampedCol, clampedRow);

  spreadsheetGrid
    .querySelectorAll(".cell--selected")
    .forEach((el) => el.classList.remove("cell--selected"));
  spreadsheetGrid
    .querySelectorAll(".header--active")
    .forEach((el) => el.classList.remove("header--active"));

  const targetCell = spreadsheetGrid.querySelector(`td[data-cell-id="${cellId}"]`);
  if (targetCell) {
    targetCell.classList.add("cell--selected");
  }

  const colHeader = spreadsheetGrid.querySelector(`th[data-col="${COLUMNS[clampedCol]}"]`);
  const rowHeader = spreadsheetGrid.querySelector(`th[data-row="${clampedRow + 1}"]`);
  if (colHeader) colHeader.classList.add("header--active");
  if (rowHeader) rowHeader.classList.add("header--active");

  activeCellRef.textContent = cellId;
  panelCellRef.textContent = cellId;
  formulaInput.value = getCellRawInput(clampedCol, clampedRow);
  formulaInput.readOnly = lockedCells.has(cellId) || !getCurrentLevel();

  if (focusInput && !formulaInput.readOnly) {
    formulaInput.focus();
  }
}

function setFeedback(message, variant = "neutral", detail = "") {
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

function hideCompletionUI() {
  newBadgesBanner.hidden = true;
  newBadgesBanner.textContent = "";
  explanationBox.hidden = true;
  explanationText.textContent = "";
  nextLevelBtn.hidden = true;
  nextWorldBtn.hidden = true;
  practiceAnotherBtn.hidden = true;
  backToMapBtn.hidden = true;
}

function showAdvanceButtons() {
  if (currentMode === "practice") {
    nextLevelBtn.hidden = true;
    nextWorldBtn.hidden = true;
    practiceAnotherBtn.hidden = false;
    backToMapBtn.hidden = false;
    return;
  }

  const world = getCurrentWorld();
  const isLastLevel = currentLevelIndex === world.levels.length - 1;
  const hasNextWorld = currentWorldIndex < WORLDS.length - 1;

  practiceAnotherBtn.hidden = true;
  if (!isLastLevel) {
    nextLevelBtn.hidden = false;
    nextWorldBtn.hidden = true;
    backToMapBtn.hidden = true;
  } else {
    nextLevelBtn.hidden = true;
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
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }

  const ctx = confettiCanvas.getContext("2d");
  if (!ctx) return;

  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  const colors = ["#107c41", "#22b563", "#f5b82e", "#e8f5ee", "#16a34a"];
  const particles = Array.from({ length: 90 }, () => ({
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

    if (frame < 160) {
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

  const worldScore = getWorldScore(world);
  const maxWorldScore = world.levels.length * BASE_LEVEL_POINTS;
  const hasNextWorld = currentWorldIndex < WORLDS.length - 1;

  celebrationPill.textContent = `World ${world.worldNumber} Complete`;
  celebrationTitle.textContent = `${world.title} Mastered!`;
  celebrationSubtitle.textContent = hasNextWorld
    ? `You completed all ${world.levels.length} levels and unlocked World ${world.worldNumber + 1}: ${WORLDS[currentWorldIndex + 1].title}.`
    : `Incredible work! You completed all 4 worlds of Formula Quest with ${getTotalScore()} total points.`;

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

  if (hasNextWorld && isWorldUnlocked(currentWorldIndex + 1)) {
    celebrationNextWorldBtn.textContent = `Continue to World ${world.worldNumber + 1}`;
    celebrationNextWorldBtn.hidden = false;
  } else {
    celebrationNextWorldBtn.hidden = true;
  }

  celebrationOverlay.hidden = false;
  startConfetti();
}

function closeCelebration() {
  celebrationOverlay.hidden = true;
  stopConfetti();
}

function matchesExpectedAnswer(actualValue, expectedValue) {
  if (isErrorValue(actualValue) || actualValue === null || actualValue === undefined) {
    return false;
  }

  if (typeof expectedValue === "number") {
    return typeof actualValue === "number" && Math.abs(actualValue - expectedValue) < 1e-6;
  }

  if (typeof expectedValue === "boolean") {
    return actualValue === expectedValue;
  }

  return String(actualValue).trim().toLowerCase() === String(expectedValue).trim().toLowerCase();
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

function loadLevel(worldIndex, levelIndex, focusInput = false, persistLocation = true) {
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
  lockedCells = new Set(Object.keys(level.cells));

  taskBadge.textContent = `World ${world.worldNumber} · Level ${level.levelNumber} of ${world.levels.length}`;
  taskTitle.textContent = level.title;
  taskDescription.textContent = level.description;
  targetCellRef.textContent = level.targetCell;

  renderHints();
  hideMistakeTutor();
  hideCompletionUI();
  renderLevelDots();
  initEngine(level);
  renderAllCells();
  updateAssistControls();

  const target = parseCellId(level.targetCell);
  selectCell(target.colIndex, target.rowIndex, focusInput);
  setFeedback(`Enter a formula in cell ${level.targetCell} and click Submit.`);
}

function initOfflinePracticeBank() {
  const fromCode = window.OFFLINE_SCENARIOS || null;
  if (fromCode && typeof fromCode === "object") {
    try {
      window.localStorage.setItem(PRACTICE_BANK_STORAGE, JSON.stringify(fromCode));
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

function buildOfflineMistakeExplanation(level, wrong) {
  const formula = String(wrong.formula || "").trim();
  const actual = String(wrong.actualResult || "");

  if (!formula.startsWith("=")) {
    return `Your entry "${formula || "(empty)"}" did not start with "=". Every Excel formula must begin with an equals sign (=) before the function name or calculation.`;
  }
  if (actual.startsWith("#NAME?")) {
    return `Excel returned #NAME?, which usually means a function name was misspelled or text criteria weren't wrapped in double quotes (like "West"). Check your spelling and quotes.`;
  }
  if (actual.startsWith("#VALUE!")) {
    return `Excel returned #VALUE!, meaning a cell or argument has the wrong data type (for example, adding text where a number is expected). Check the cell ranges in your formula.`;
  }
  if (actual.startsWith("#DIV/0!")) {
    return `Your formula divided by zero (#DIV/0!). Wrap the division inside IFERROR(..., fallback) or double-check the divisor cell.`;
  }
  if (actual.startsWith("#N/A")) {
    return `Lookup returned #N/A because the search key was not found in the lookup range. Make sure the lookup range starts with the key column and uses 0 or FALSE for an exact match.`;
  }
  if (actual.startsWith("#")) {
    return `Your formula produced ${actual}. Double-check your cell coordinates, commas, and parentheses. ${level.hints && level.hints[0] ? level.hints[0] : ""}`;
  }
  if (wrong.detail && wrong.detail.includes("Use cell references")) {
    return `Your formula produced the right number, but it didn't reference the input cells required by the task. Use cell coordinates (like B2 or C2) instead of typing raw numbers.`;
  }
  if (wrong.detail && wrong.detail.includes("asks for cell")) {
    return `Your formula was entered in a different cell instead of target cell ${level.targetCell}. Select ${level.targetCell} and submit your formula there.`;
  }

  const expectedText =
    typeof level.expectedAnswer === "string"
      ? `"${level.expectedAnswer}"`
      : String(level.expectedAnswer);
  return `Your formula evaluated to ${actual}, whereas ${level.targetCell} should evaluate to ${expectedText}. ${level.hints && level.hints[0] ? level.hints[0] : "Check the cell range and function arguments."}`;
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
  taskBadge.textContent = `Practice · ${getSelectedPracticeFunction()}${counterText}`;
  taskTitle.textContent = scenario.title;
  taskDescription.textContent = scenario.description;
  targetCellRef.textContent = scenario.targetCell;

  renderHints();
  hideMistakeTutor();
  hideCompletionUI();
  renderLevelDots();
  initEngine(scenario);
  renderAllCells();
  updateAssistControls();

  const target = parseCellId(scenario.targetCell);
  selectCell(target.colIndex, target.rowIndex, true);
  setFeedback(`Enter a formula in cell ${scenario.targetCell} and click Submit.`);
}

function getSelectedPracticeFunction() {
  if (practiceFnSelect.value === "__CUSTOM__") {
    return (practiceCustomFn.value || "SUM").trim().toUpperCase();
  }
  return practiceFnSelect.value;
}

function openPracticeMode() {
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

  taskBadge.textContent = "Practice Mode · Offline";
  taskTitle.textContent = "Pick an Excel Function";
  taskDescription.textContent =
    "Choose any of the 20 Excel functions above (30 offline scenarios each) and click Generate New Scenario.";
  targetCellRef.textContent = "--";

  renderHints();
  hideMistakeTutor();
  hideCompletionUI();
  renderLevelDots();
  initEngine(null);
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
      if (offlineScenario.expectedAnswer === undefined) {
        offlineScenario.expectedAnswer = evaluateScenarioWithHyperFormula(offlineScenario);
      }
      loadPracticeScenario(offlineScenario);
      return;
    }
  }

  if (!GeminiClient) {
    setFeedback(
      "Offline scenarios cover the 20 built-in functions.",
      "error",
      "Pick one of the 20 functions from the dropdown above."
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
    setFeedback(
      "Custom function generation needs the backend server.",
      "error",
      "Pick any of the 20 built-in functions in the dropdown for instant offline practice."
    );
  } finally {
    generatePracticeBtn.disabled = false;
    practiceAnotherBtn.disabled = false;
    generatePracticeBtn.textContent = "Generate New Scenario";
  }
}

async function handleExplainMistake() {
  playSound("playClick");
  if (!lastWrongSubmission) return;

  const level = getCurrentLevel();
  if (!level) return;

  const hasHttpBackend =
    window.location &&
    (window.location.protocol === "http:" || window.location.protocol === "https:") &&
    !window.location.hostname.endsWith("github.io");

  if (!hasHttpBackend || !GeminiClient) {
    mistakeExplanationBox.hidden = false;
    mistakeExplanationText.textContent = buildOfflineMistakeExplanation(level, lastWrongSubmission);
    return;
  }

  explainMistakeBtn.disabled = true;
  explainMistakeBtn.textContent = "Explaining your mistake...";

  try {
    const explanation = await GeminiClient.explainFormulaMistake(null, {
      title: level.title,
      description: level.description,
      targetCell: level.targetCell,
      cells: level.cells,
      expectedAnswer: level.expectedAnswer,
      submittedFormula: lastWrongSubmission.formula,
      actualOutput: lastWrongSubmission.actualResult,
      reasonNote: lastWrongSubmission.detail,
    });
    mistakeExplanationBox.hidden = false;
    mistakeExplanationText.textContent =
      explanation || buildOfflineMistakeExplanation(level, lastWrongSubmission);
  } catch {
    mistakeExplanationBox.hidden = false;
    mistakeExplanationText.textContent = buildOfflineMistakeExplanation(level, lastWrongSubmission);
  } finally {
    explainMistakeBtn.disabled = false;
    explainMistakeBtn.textContent = "Explain my mistake";
  }
}

function openWorldMap() {
  closeCelebration();
  renderWorldMap();
  switchScreen(worldMapScreen);
}

function openWorldLevel(worldIndex, levelIndex) {
  closeCelebration();
  switchScreen(gameScreen);
  loadLevel(worldIndex, levelIndex, true, true);
}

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
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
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

  const target = parseCellId(level.targetCell);
  setCellEngineValue(target.colIndex, target.rowIndex, level.solution);
  selectCell(target.colIndex, target.rowIndex, false);

  if (currentMode === "practice") {
    updateAssistControls();
    setFeedback(`Solution: ${level.solution}`, "info", `Evaluated to ${formatCellValue(level.expectedAnswer)}.`);
    if (level.explanation) showExplanation(level.explanation);
    showAdvanceButtons();
    return;
  }

  const world = getCurrentWorld();
  const wasWorldAlreadyComplete = getWorldCompletedCount(world) >= world.levels.length;
  const isLastLevel = currentLevelIndex === world.levels.length - 1;
  const hasNextWorld = currentWorldIndex < WORLDS.length - 1;

  gameState.currentStreak = 0;
  gameState.levelScores.set(levelKey(world.worldNumber, level.levelNumber), 0);
  unlockNextWorldIfEligible(world, isLastLevel);

  const newlyUnlockedBadges = evaluateBadges();
  saveState();

  renderLevelDots();
  updateAssistControls();

  let detail = "0 pts awarded for this level. Streak reset to 0.";
  if (isLastLevel) {
    detail = hasNextWorld
      ? `0 pts awarded. World ${world.worldNumber + 1} is now unlocked!`
      : `0 pts awarded. All 4 Worlds complete! Total score: ${getTotalScore()} pts.`;
  }

  setFeedback(`Solution: ${level.solution}`, "info", detail);
  showNewBadgesBanner(newlyUnlockedBadges);
  showExplanation(level.explanation);
  showAdvanceButtons();

  const isWorldNowComplete = getWorldCompletedCount(world) >= world.levels.length;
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

gridBody.addEventListener("click", (event) => {
  const cell = event.target.closest("td.cell");
  if (!cell) return;
  playSound("playClick");
  selectCell(Number(cell.dataset.colIndex), Number(cell.dataset.rowIndex), true);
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

  if (moves[event.key]) {
    event.preventDefault();
    const [dx, dy] = moves[event.key];
    selectCell(colIndex + dx, rowIndex + dy, false);
    const nextId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);
    spreadsheetGrid.querySelector(`td[data-cell-id="${nextId}"]`)?.focus();
  } else if (
    (event.key === "Enter" || event.key === "F2") &&
    !lockedCells.has(getCellId(colIndex, rowIndex))
  ) {
    event.preventDefault();
    formulaInput.focus();
  }
});

formulaInput.addEventListener("change", () => {
  if (!getCurrentLevel()) return;
  const activeId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);
  if (lockedCells.has(activeId)) return;
  setCellEngineValue(selectedCell.colIndex, selectedCell.rowIndex, formulaInput.value.trim());
});

function handleWrongAnswer(detail, submittedFormula = "", actualResult = "N/A") {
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
  };

  hideCompletionUI();
  setFeedback("Not quite, try again", "error", detail);
  mistakeActions.hidden = false;
  mistakeExplanationBox.hidden = true;
  formulaInput.focus();
}

formulaForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const level = getCurrentLevel();
  if (!level || levelFinished) return;

  const activeId = getCellId(selectedCell.colIndex, selectedCell.rowIndex);

  if (lockedCells.has(activeId)) {
    handleWrongAnswer(
      `Cell ${activeId} is locked. Enter your formula in ${level.targetCell}.`,
      formulaInput.value.trim(),
      "Locked cell"
    );
    return;
  }

  const rawFormula = formulaInput.value.trim();
  if (!rawFormula.startsWith("=")) {
    handleWrongAnswer(
      'Your answer must be an Excel formula starting with "=".',
      rawFormula,
      rawFormula || "empty"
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
      `Placed in ${activeId}`
    );
    return;
  }

  if (!targetFormula) {
    handleWrongAnswer(
      `Cell ${level.targetCell} needs a formula starting with "=".`,
      rawFormula,
      "empty"
    );
    return;
  }

  if (
    level.requiredRefs &&
    !formulaContainsRequiredRefs(targetFormula, level.requiredRefs)
  ) {
    handleWrongAnswer(
      `Use cell references (${level.requiredRefs.join(" and ")}) in your formula.`,
      targetFormula,
      formatCellValue(targetResult)
    );
    return;
  }

  if (matchesExpectedAnswer(targetResult, level.expectedAnswer)) {
    levelFinished = true;
    lastWrongSubmission = null;
    hideMistakeTutor();

    if (currentMode === "practice") {
      playSound("playSuccess");
      practiceSolvedCount += 1;
      updateAssistControls();
      setFeedback(
        "Correct!",
        "success",
        `${level.targetCell} evaluated to ${formatCellValue(targetResult)}.`
      );
      if (level.explanation) showExplanation(level.explanation);
      showAdvanceButtons();
      return;
    }

    const world = getCurrentWorld();
    const earnedPoints = getPotentialPoints();
    const key = levelKey(world.worldNumber, level.levelNumber);
    const wasWorldAlreadyComplete = getWorldCompletedCount(world) >= world.levels.length;
    const isLastLevel = currentLevelIndex === world.levels.length - 1;
    const hasNextWorld = currentWorldIndex < WORLDS.length - 1;

    gameState.currentStreak += 1;
    gameState.bestStreak = Math.max(gameState.bestStreak, gameState.currentStreak);
    gameState.levelScores.set(key, earnedPoints);

    if (hintsUsedCount === 0 && !solutionShown) {
      gameState.noAssistLevels.add(key);
    }

    unlockNextWorldIfEligible(world, isLastLevel);
    const newlyUnlockedBadges = evaluateBadges();
    saveState();

    renderLevelDots();
    updateAssistControls();

    let detail = `${level.targetCell} evaluated to ${formatCellValue(targetResult)} (+${earnedPoints} pts).`;
    if (isLastLevel) {
      detail = hasNextWorld
        ? `${detail} World ${world.worldNumber + 1} is now unlocked!`
        : `${detail} All 4 Worlds complete — Final score: ${getTotalScore()} pts!`;
    }

    setFeedback("Correct!", "success", detail);
    showNewBadgesBanner(newlyUnlockedBadges);
    showExplanation(level.explanation);
    showAdvanceButtons();

    const isWorldNowComplete = getWorldCompletedCount(world) >= world.levels.length;
    if (isLastLevel || (isWorldNowComplete && !wasWorldAlreadyComplete)) {
      openCelebration(world, newlyUnlockedBadges);
    } else {
      playSound("playSuccess");
    }
  } else {
    const gotText =
      targetResult === null || targetResult === undefined
        ? "empty"
        : formatCellValue(targetResult);
    handleWrongAnswer(
      `${level.targetCell} evaluated to ${gotText}.`,
      targetFormula,
      gotText
    );
  }
});

buildGrid();
syncMuteButtons();
updateStartResumeButton();
loadLevel(0, 0, false, false);
