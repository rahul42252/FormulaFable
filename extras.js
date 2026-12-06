(function (global) {
  const DAILY_STORAGE_KEY = "formula_quest_daily_v1";
  const LEADERBOARD_STORAGE_KEY = "formula_quest_leaderboard_v1";
  const PROFILE_STORAGE_KEY = "formula_quest_profile_v1";

  const SEEDED_LEADERBOARD = [
    { id: "seed-1", name: "Maya Lin", mode: "Campaign", score: 4720, timeSec: null, streak: 18, isUser: false },
    { id: "seed-2", name: "Devon Brooks", mode: "Campaign", score: 4460, timeSec: null, streak: 14, isUser: false },
    { id: "seed-3", name: "Priya Nair", mode: "Timed Mode", score: 718, timeSec: 28.4, streak: 5, isUser: false },
    { id: "seed-4", name: "Lucas Vance", mode: "Timed Mode", score: 665, timeSec: 41.2, streak: 5, isUser: false },
    { id: "seed-5", name: "Elena Rostova", mode: "Campaign", score: 3890, timeSec: null, streak: 11, isUser: false },
    { id: "seed-6", name: "Tariq Al-Mansoor", mode: "Timed Mode", score: 590, timeSec: 54.0, streak: 4, isUser: false },
  ];

  function toLocalDateKey(dateObj = new Date()) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function getTodayDateKey() {
    return toLocalDateKey(new Date());
  }

  function getYesterdayDateKey() {
    const dt = new Date();
    dt.setDate(dt.getDate() - 1);
    return toLocalDateKey(dt);
  }

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function loadProfile() {
    try {
      const raw = global.localStorage.getItem(PROFILE_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        playerName: typeof parsed.playerName === "string" && parsed.playerName.trim()
          ? parsed.playerName.trim()
          : "Excel Explorer",
        completionDate: typeof parsed.completionDate === "string" ? parsed.completionDate : null,
      };
    } catch {
      return { playerName: "Excel Explorer", completionDate: null };
    }
  }

  function saveProfile(profile) {
    try {
      global.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }
  }

  function loadDailyState() {
    const fallback = {
      dailyStreak: 0,
      bestDailyStreak: 0,
      lastCompletedDate: null,
      completedDates: [],
      dailyTotalPoints: 0,
      cachedPuzzles: {},
    };
    try {
      const raw = global.localStorage.getItem(DAILY_STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        dailyStreak: typeof parsed.dailyStreak === "number" ? parsed.dailyStreak : 0,
        bestDailyStreak: typeof parsed.bestDailyStreak === "number" ? parsed.bestDailyStreak : 0,
        lastCompletedDate: typeof parsed.lastCompletedDate === "string" ? parsed.lastCompletedDate : null,
        completedDates: Array.isArray(parsed.completedDates) ? parsed.completedDates : [],
        dailyTotalPoints: typeof parsed.dailyTotalPoints === "number" ? parsed.dailyTotalPoints : 0,
        cachedPuzzles: parsed.cachedPuzzles && typeof parsed.cachedPuzzles === "object" ? parsed.cachedPuzzles : {},
      };
    } catch {
      return fallback;
    }
  }

  function saveDailyState(state) {
    try {
      global.localStorage.setItem(DAILY_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }

  function getEffectiveDailyStreak(dailyState) {
    if (!dailyState || !dailyState.lastCompletedDate) return 0;
    const today = getTodayDateKey();
    const yesterday = getYesterdayDateKey();
    if (dailyState.lastCompletedDate === today || dailyState.lastCompletedDate === yesterday) {
      return dailyState.dailyStreak || 0;
    }
    return 0;
  }

  function recordDailyCompletion(dailyState, dateKey, earnedPoints) {
    const today = dateKey || getTodayDateKey();
    const dt = new Date(`${today}T12:00:00`);
    dt.setDate(dt.getDate() - 1);
    const prevDay = toLocalDateKey(dt);

    const alreadySolvedToday = dailyState.completedDates.includes(today);
    if (!alreadySolvedToday) {
      if (dailyState.lastCompletedDate === prevDay) {
        dailyState.dailyStreak = (dailyState.dailyStreak || 0) + 1;
      } else {
        dailyState.dailyStreak = 1;
      }
      dailyState.bestDailyStreak = Math.max(dailyState.bestDailyStreak || 0, dailyState.dailyStreak);
      dailyState.lastCompletedDate = today;
      dailyState.completedDates.push(today);
      dailyState.dailyTotalPoints = (dailyState.dailyTotalPoints || 0) + (earnedPoints || 0);
      saveDailyState(dailyState);
    }
    return { alreadySolvedToday, streak: dailyState.dailyStreak };
  }

  function pickDeterministicDailyFallback(dateKey, offlineBank) {
    const formulaFns = Object.keys(offlineBank || {}).filter((fn) => {
      const list = offlineBank[fn];
      return Array.isArray(list) && list.length > 0 && !list[0].interaction;
    });
    const seed = hashString(dateKey || getTodayDateKey());
    const fnName = formulaFns[seed % formulaFns.length] || "SUM";
    const list = (offlineBank && offlineBank[fnName]) || [];
    const chosen = list[(seed >>> 4) % list.length] || list[0];
    return {
      ...chosen,
      fnName,
      dateKey,
      source: "offline-daily",
    };
  }

  function loadLeaderboardEntries() {
    try {
      const raw = global.localStorage.getItem(LEADERBOARD_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLeaderboardEntries(entries) {
    try {
      global.localStorage.setItem(LEADERBOARD_STORAGE_KEY, JSON.stringify(entries.slice(0, 50)));
    } catch {
      // Ignore quota errors
    }
  }

  function addWeekendLeaderboardEntry(entry) {
    const entries = loadLeaderboardEntries();
    const rowId = `user-weekend-${entry.eventKey || "live"}`;
    const nextRow = {
      id: rowId,
      name: entry.name || "Excel Explorer",
      mode: "Weekend Sprint",
      score: Number(entry.score) || 0,
      timeSec: typeof entry.timeSec === "number" ? entry.timeSec : null,
      streak: entry.streak || 0,
      date: getTodayDateKey(),
      isUser: true,
    };
    const existingIdx = entries.findIndex((item) => item && item.id === rowId);
    if (existingIdx >= 0) {
      entries[existingIdx] = nextRow;
    } else {
      entries.push(nextRow);
    }
    saveLeaderboardEntries(entries);
    return nextRow;
  }

  function addWeekendScoreDelta(eventKey, addedPoints, streak, playerName, creditKey = "") {
    const key = "formula_quest_weekend_v1";
    let stored = {};
    try {
      const raw = global.localStorage.getItem(key);
      if (raw) stored = JSON.parse(raw) || {};
    } catch {
      stored = {};
    }
    const cleanKey = String(eventKey || "live");
    if (stored.eventKey !== cleanKey) {
      stored = { eventKey: cleanKey, score: 0, bestStreak: 0, creditedKeys: [] };
    }
    const credited = Array.isArray(stored.creditedKeys) ? stored.creditedKeys : [];
    const safeCreditKey = creditKey ? String(creditKey) : "";
    if (safeCreditKey && credited.includes(safeCreditKey)) {
      stored.bestStreak = Math.max(Number(stored.bestStreak) || 0, Number(streak) || 0);
      return { ...stored, alreadyCredited: true };
    }
    if (safeCreditKey) {
      credited.push(safeCreditKey);
    }
    stored.creditedKeys = credited;
    stored.score = (Number(stored.score) || 0) + Math.max(0, Number(addedPoints) || 0);
    stored.bestStreak = Math.max(Number(stored.bestStreak) || 0, Number(streak) || 0);
    try {
      global.localStorage.setItem(key, JSON.stringify(stored));
    } catch {
      // Ignore quota errors
    }
    addWeekendLeaderboardEntry({
      eventKey: cleanKey,
      name: playerName || "Excel Explorer",
      score: stored.score,
      streak: stored.bestStreak,
    });
    return { ...stored, alreadyCredited: false };
  }

  function addTimedLeaderboardEntry(entry) {
    const entries = loadLeaderboardEntries();
    entries.push({
      id: `user-timed-${Date.now()}`,
      name: entry.name || "Excel Explorer",
      mode: "Timed Mode",
      score: entry.score,
      timeSec: entry.timeSec,
      streak: entry.streak || 0,
      date: getTodayDateKey(),
      isUser: true,
    });
    saveLeaderboardEntries(entries);
    return entries;
  }

  function getCombinedLeaderboard(filter, playerName, campaignScore, campaignStreak) {
    const saved = loadLeaderboardEntries().map((e) => ({ ...e, isUser: true }));
    const entries = [...saved];

    if (campaignScore > 0) {
      entries.push({
        id: "user-campaign-live",
        name: playerName || "Excel Explorer",
        mode: "Campaign",
        score: campaignScore,
        timeSec: null,
        streak: campaignStreak || 0,
        isUser: true,
      });
    }

    const filtered = entries.filter((item) => {
      if (filter === "timed") return item.mode === "Timed Mode";
      if (filter === "campaign") return item.mode === "Campaign";
      if (filter === "weekend") return item.mode === "Weekend Sprint";
      if (filter === "mine") return Boolean(item.isUser);
      return true;
    });

    filtered.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const aTime = a.timeSec ?? Number.MAX_SAFE_INTEGER;
      const bTime = b.timeSec ?? Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

    return filtered.slice(0, 20);
  }

  function getJobTitleForScore(totalScore, maxScore) {
    const ratio = maxScore > 0 ? totalScore / maxScore : 0;
    if (ratio >= 0.92) return "Chief Spreadsheet Architect";
    if (ratio >= 0.78) return "Principal Excel Strategist";
    if (ratio >= 0.6) return "Senior Data Analyst";
    return "Certified Formula Specialist";
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawScoreCardCanvas(canvas, data) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#f4f7f5";
    ctx.fillRect(0, 0, w, h);

    // Subtle spreadsheet grid lines
    ctx.strokeStyle = "rgba(16, 124, 65, 0.06)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Main card container
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, 44, 40, w - 88, h - 80, 22);
    ctx.fill();
    ctx.strokeStyle = "#d5ded9";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top green header bar
    ctx.fillStyle = "#107c41";
    drawRoundedRect(ctx, 44, 40, w - 88, 128, 22);
    ctx.fill();
    ctx.fillRect(44, 140, w - 88, 28);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("fx  FORMULA FABLE · WORLD COMPLETE", 84, 86);
    ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
    ctx.fillText(`World ${data.worldNumber}: ${data.worldTitle}`, 84, 136);

    // Player subtitle
    ctx.fillStyle = "#55695e";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(`Player: ${data.playerName || "Excel Explorer"}`, 84, 214);

    // 3 Stat boxes
    const stats = [
      { label: "WORLD SCORE", value: `${data.worldScore} / ${data.worldMaxScore}` },
      { label: "CURRENT STREAK", value: `${data.streak} in a row` },
      { label: "TOTAL SCORE", value: `${data.totalScore} pts` },
    ];
    const boxW = 285;
    const gap = 24;
    stats.forEach((st, idx) => {
      const bx = 84 + idx * (boxW + gap);
      const by = 248;
      ctx.fillStyle = "#f7fbf8";
      drawRoundedRect(ctx, bx, by, boxW, 118, 14);
      ctx.fill();
      ctx.strokeStyle = "#d5ded9";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#55695e";
      ctx.font = "bold 16px system-ui, -apple-system, sans-serif";
      ctx.fillText(st.label, bx + 20, by + 40);

      ctx.fillStyle = "#0c5e31";
      ctx.font = "bold 30px system-ui, -apple-system, sans-serif";
      ctx.fillText(st.value, bx + 20, by + 88);
    });

    // Badges row
    ctx.fillStyle = "#1b2a22";
    ctx.font = "bold 20px system-ui, -apple-system, sans-serif";
    const badgesText = data.badges && data.badges.length
      ? `Badges (${data.badges.length}): ${data.badges.slice(0, 5).map((b) => `${b.icon} ${b.name}`).join("  ·  ")}`
      : "Badges Unlocked: Complete more worlds to earn badges!";
    ctx.fillText(badgesText, 84, 434, w - 168);

    ctx.fillStyle = "#55695e";
    ctx.font = "500 18px system-ui, -apple-system, sans-serif";
    ctx.fillText(`Completed on ${data.date || getTodayDateKey()} · Formula Fable Interactive Excel Trainer`, 84, 526);
  }

  function drawCertificateCanvas(canvas, data) {
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = "#fbfdfb";
    ctx.fillRect(0, 0, w, h);

    // Subtle decorative outer emerald border
    ctx.strokeStyle = "#107c41";
    ctx.lineWidth = 12;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Inner gold accent border
    ctx.strokeStyle = "#d4a638";
    ctx.lineWidth = 3;
    ctx.strokeRect(46, 46, w - 92, h - 92);

    // Watermark grid
    ctx.strokeStyle = "rgba(16, 124, 65, 0.04)";
    ctx.lineWidth = 1;
    for (let x = 60; x < w - 60; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 60);
      ctx.lineTo(x, h - 60);
      ctx.stroke();
    }

    ctx.textAlign = "center";

    // Seal / Emblem
    ctx.fillStyle = "#107c41";
    drawRoundedRect(ctx, w / 2 - 42, 82, 84, 54, 12);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
    ctx.fillText("fx", w / 2, 119);

    ctx.fillStyle = "#0c5e31";
    ctx.font = "bold 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("FORMULA FABLE · OFFICIAL CERTIFICATE OF MASTERY", w / 2, 178);

    ctx.fillStyle = "#1b2a22";
    ctx.font = "bold 46px Georgia, serif";
    ctx.fillText("Certificate of Completion", w / 2, 240);

    ctx.fillStyle = "#55695e";
    ctx.font = "500 22px system-ui, -apple-system, sans-serif";
    ctx.fillText("This certifies that", w / 2, 300);

    // Recipient name
    ctx.fillStyle = "#107c41";
    ctx.font = "bold 54px Georgia, serif";
    ctx.fillText(data.playerName || "Excel Explorer", w / 2, 372);

    ctx.strokeStyle = "#b8c6be";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 260, 392);
    ctx.lineTo(w / 2 + 260, 392);
    ctx.stroke();

    ctx.fillStyle = "#1b2a22";
    ctx.font = "500 23px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      `has successfully mastered all ${data.totalLevels} levels across ${data.worldCount} Worlds in Excel`,
      w / 2,
      446
    );

    // Final Job Title pill
    ctx.fillStyle = "#fff8e6";
    drawRoundedRect(ctx, w / 2 - 270, 480, 540, 68, 34);
    ctx.fill();
    ctx.strokeStyle = "#edd38c";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#8a5a00";
    ctx.font = "bold 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(`Title: ${data.jobTitle}`, w / 2, 524);

    // Footer metadata columns
    const cols = [
      { label: "COMPLETION DATE", val: data.completionDate || getTodayDateKey() },
      { label: "FINAL CAMPAIGN SCORE", val: `${data.totalScore} / ${data.maxScore} pts` },
      { label: "BEST STREAK & BADGES", val: `${data.bestStreak} Streak · ${data.badgeCount} Badges` },
    ];
    cols.forEach((col, i) => {
      const cx = 240 + i * 360;
      ctx.fillStyle = "#55695e";
      ctx.font = "bold 15px system-ui, -apple-system, sans-serif";
      ctx.fillText(col.label, cx, 636);
      ctx.fillStyle = "#1b2a22";
      ctx.font = "bold 24px system-ui, -apple-system, sans-serif";
      ctx.fillText(col.val, cx, 672);
    });

    ctx.fillStyle = "#55695e";
    ctx.font = "italic 18px Georgia, serif";
    ctx.fillText("Verified by Formula Fable Interactive Spreadsheet Engine", w / 2, 760);
    ctx.textAlign = "left";
  }

  function downloadCanvasPng(canvas, filename) {
    if (!canvas || typeof canvas.toDataURL !== "function") return;
    const link = global.document.createElement("a");
    link.download = filename;
    link.href = canvas.toDataURL("image/png");
    global.document.body?.appendChild(link);
    link.click();
    link.remove();
  }

  async function shareCanvasImage(canvas, filename, title, text, statusEl) {
    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };

    try {
      if (global.navigator && global.navigator.share && canvas && typeof canvas.toBlob === "function") {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        if (blob && typeof File === "function") {
          const file = new File([blob], filename, { type: "image/png" });
          if (!global.navigator.canShare || global.navigator.canShare({ files: [file] })) {
            await global.navigator.share({ title, text, files: [file] });
            setStatus("Shared successfully!");
            return;
          }
        }
        await global.navigator.share({ title, text, url: global.location?.href });
        setStatus("Shared link & achievement!");
        return;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }

    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
        await global.navigator.clipboard.writeText(`${text} ${global.location?.href || ""}`.trim());
      }
    } catch {
      // Clipboard optional
    }

    downloadCanvasPng(canvas, filename);
    setStatus("PNG downloaded & share text copied to clipboard!");
  }

  function printCertificatePdf(canvas, statusEl) {
    if (!canvas || typeof canvas.toDataURL !== "function") return;
    const dataUrl = canvas.toDataURL("image/png");
    const win = global.open ? global.open("", "_blank", "width=1000,height=740") : null;
    if (!win) {
      downloadCanvasPng(canvas, "formula-fable-certificate.png");
      if (statusEl) statusEl.textContent = "Popup blocked — downloaded PNG certificate instead.";
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>Formula Fable Certificate</title>` +
      `<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff;}` +
      `img{max-width:100%;height:auto;}@media print{@page{size:landscape;margin:10mm;}}</style></head>` +
      `<body><img src="${dataUrl}" onload="window.print()" /></body></html>`
    );
    win.document.close();
  }

  global.FormulaQuestExtras = {
    getTodayDateKey,
    getYesterdayDateKey,
    loadProfile,
    saveProfile,
    loadDailyState,
    saveDailyState,
    getEffectiveDailyStreak,
    recordDailyCompletion,
    pickDeterministicDailyFallback,
    loadLeaderboardEntries,
    addTimedLeaderboardEntry,
    addWeekendLeaderboardEntry,
    addWeekendScoreDelta,
    getCombinedLeaderboard,
    getJobTitleForScore,
    drawScoreCardCanvas,
    drawCertificateCanvas,
    downloadCanvasPng,
    shareCanvasImage,
    printCertificatePdf,
  };
})(window);
