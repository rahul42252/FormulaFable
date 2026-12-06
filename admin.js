(function () {
  const SUPABASE_URL = "https://tcxnzzggcytocposhvje.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_CLAE0Il0hd0KGSdhDniBVQ_C6jn9F9i";
  const ADMIN_SESSION_KEY = "formula_fable_admin_session_v1";

  const DEFAULT_CONFIG = {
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
      requireLoginForWorld3: true,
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

  const FEATURE_LABELS = [
    ["campaign", "Campaign Mode"],
    ["practice", "Practice Mode"],
    ["dailyChallenge", "Daily Challenge"],
    ["timedMode", "Timed Mode"],
    ["multiplayerDuel", "Multiplayer Duel"],
    ["friends", "Friends & Invites"],
    ["globalChat", "Live Global Chat"],
    ["leaderboard", "Leaderboard Screen"],
    ["autocomplete", "Formula Autocomplete"],
    ["sound", "Audio & Sound Effects"],
    ["requireLoginForWorld3", "Require Login for World 3+"],
  ];

  const WORLDS = Array.isArray(window.FORMULA_QUEST_WORLDS) ? window.FORMULA_QUEST_WORLDS : [];
  const OFFLINE_BANK = window.OFFLINE_SCENARIOS && typeof window.OFFLINE_SCENARIOS === "object" ? window.OFFLINE_SCENARIOS : {};

  let transportMode = "detecting"; // "express" | "supabase"
  let adminSession = null; // { token, mode, user, hasServiceRole, accessToken? }
  let cachedUsers = [];
  let cachedConfig = structuredClone(DEFAULT_CONFIG);
  let editingUser = null;
  let editingProgressObj = null;

  const loginView = document.getElementById("admin-login-view");
  const appView = document.getElementById("admin-app-view");
  const modeLabel = document.getElementById("admin-backend-mode-label");
  const loginForm = document.getElementById("admin-login-form");
  const loginEmail = document.getElementById("admin-email-input");
  const loginPassword = document.getElementById("admin-password-input");
  const loginStatus = document.getElementById("admin-login-status");
  const globalStatus = document.getElementById("admin-global-status");
  const userPill = document.getElementById("admin-user-pill");
  const modePill = document.getElementById("admin-mode-pill");
  const logoutBtn = document.getElementById("admin-logout-btn");
  const refreshAllBtn = document.getElementById("admin-refresh-all-btn");

  const usersTbody = document.getElementById("admin-users-tbody");
  const userSearchInput = document.getElementById("admin-user-search");
  const usersSummaryEl = document.getElementById("admin-users-summary");
  const createUserOpenBtn = document.getElementById("admin-create-user-open-btn");

  const editUserOverlay = document.getElementById("admin-edit-user-overlay");
  const euTitle = document.getElementById("eu-title");
  const euStatus = document.getElementById("eu-status");
  const euUsername = document.getElementById("eu-username");
  const euPasswordWrap = document.getElementById("eu-password-wrap");
  const euPassword = document.getElementById("eu-password");
  const euConfirmed = document.getElementById("eu-confirmed");
  const euBanned = document.getElementById("eu-banned");
  const euHighestWorld = document.getElementById("eu-highest-world");
  const euBestStreak = document.getElementById("eu-best-streak");
  const euDailyStreak = document.getElementById("eu-daily-streak");
  const euLevelsGrid = document.getElementById("eu-levels-grid");
  const euRawProgress = document.getElementById("eu-raw-progress");
  const euDeleteBtn = document.getElementById("eu-delete-user-btn");

  function setStatus(el, msg, isError) {
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.textContent = msg;
    el.classList.toggle("admin-status--error", Boolean(isError));
    el.hidden = false;
  }

  function mergeConfig(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      ...DEFAULT_CONFIG,
      ...src,
      features: { ...DEFAULT_CONFIG.features, ...(src.features || {}) },
      rules: { ...DEFAULT_CONFIG.rules, ...(src.rules || {}) },
      disabledWorlds: Array.isArray(src.disabledWorlds) ? src.disabledWorlds : [],
      levelOverrides: src.levelOverrides && typeof src.levelOverrides === "object" ? src.levelOverrides : {},
      customPracticeScenarios:
        src.customPracticeScenarios && typeof src.customPracticeScenarios === "object"
          ? src.customPracticeScenarios
          : {},
      dailyOverride: src.dailyOverride && typeof src.dailyOverride === "object" ? src.dailyOverride : null,
      weekendEvent: {
        ...DEFAULT_CONFIG.weekendEvent,
        ...(src.weekendEvent && typeof src.weekendEvent === "object" ? src.weekendEvent : {}),
      },
    };
  }

  function saveSession(next) {
    adminSession = next;
    try {
      if (next) sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(next));
      else sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async function detectBackendTransport() {
    if (!/^https?:$/i.test(window.location.protocol)) {
      transportMode = "supabase";
    } else {
      try {
        const res = await fetch("./api/public-config", { cache: "no-store" });
        const ct = res.headers.get("content-type") || "";
        transportMode = res.ok && ct.includes("application/json") ? "express" : "supabase";
      } catch {
        transportMode = "supabase";
      }
    }
    if (modeLabel) {
      modeLabel.textContent =
        transportMode === "express"
          ? "Backend Mode: Node/Express + Supabase"
          : "Backend Mode: Direct Supabase Admin";
    }
  }

  async function sbRest(path, opts = {}) {
    const token = (adminSession && adminSession.accessToken) || SUPABASE_ANON_KEY;
    const hdrs = {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
    if (opts.prefer) hdrs.Prefer = opts.prefer;
    const res = await fetch(`${SUPABASE_URL}${path}`, {
      method: opts.method || "GET",
      headers: hdrs,
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || data.msg || data.error_description || data.error || `Error ${res.status}`);
    }
    return data;
  }

  async function apiReq(path, opts = {}) {
    if (transportMode === "express") {
      const url = path.startsWith("/") ? `.${path}` : path;
      const hdrs = { "Content-Type": "application/json" };
      if (adminSession && adminSession.token) hdrs.Authorization = `Bearer ${adminSession.token}`;
      const res = await fetch(url, {
        method: opts.method || "GET",
        headers: hdrs,
        ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        saveSession(null);
        showLogin("Session expired. Please sign in again.");
      }
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      return data;
    }

    // Direct Supabase Admin fallback (when hosted statically on GitHub Pages)
    if (path === "/api/admin/analytics") {
      const metrics = await sbRest("/rest/v1/rpc/admin_get_analytics", { method: "POST", body: {} });
      return { ok: true, metrics, hasServiceRole: false };
    }
    if (path === "/api/admin/config" && (opts.method || "GET") === "GET") {
      const rows = await sbRest("/rest/v1/app_config?id=eq.global&select=config,updated_at");
      return { ok: true, config: mergeConfig(rows[0] && rows[0].config), updated_at: rows[0] && rows[0].updated_at };
    }
    if (path === "/api/admin/config" && opts.method === "PUT") {
      const cfg = mergeConfig(opts.body.config || opts.body);
      const rows = await sbRest("/rest/v1/app_config?on_conflict=id", {
        method: "POST",
        prefer: "resolution=merge-duplicates,return=representation",
        body: { id: "global", config: cfg, updated_at: new Date().toISOString(), updated_by: adminSession.user.id },
      });
      return { ok: true, config: mergeConfig(rows[0] && rows[0].config) };
    }
    if (path === "/api/admin/users" && (opts.method || "GET") === "GET") {
      const users = await sbRest("/rest/v1/rpc/admin_list_users", { method: "POST", body: {} });
      return { ok: true, users: Array.isArray(users) ? users : [] };
    }
    if (path.startsWith("/api/admin/users/") && opts.method === "PATCH") {
      const id = decodeURIComponent(path.split("/").pop());
      const { username, banned, emailConfirmed, password, progress, playerName } = opts.body || {};
      if (password) throw new Error("Password resets require Express backend with SUPABASE_SERVICE_ROLE_KEY.");
      if (username !== undefined || typeof banned === "boolean" || emailConfirmed === true) {
        await sbRest("/rest/v1/rpc/admin_update_user_account", {
          method: "POST",
          body: {
            target_user_id: id,
            new_username: typeof username === "string" ? username : null,
            set_banned: typeof banned === "boolean" ? banned : null,
            set_email_confirmed: emailConfirmed === true ? true : null,
          },
        });
      }
      if (progress && typeof progress === "object") {
        await sbRest("/rest/v1/rpc/admin_upsert_player_progress", {
          method: "POST",
          body: {
            target_user_id: id,
            new_player_name: String(playerName || username || "Excel Explorer").slice(0, 28),
            new_progress: progress,
          },
        });
      }
      return { ok: true };
    }
    if (path === "/api/admin/leaderboard") {
      const entries = await sbRest("/rest/v1/leaderboard?select=*&order=score.desc,created_at.desc&limit=200");
      return { ok: true, entries };
    }
    if (path.startsWith("/api/admin/leaderboard/") && opts.method === "PATCH") {
      const id = path.split("/").pop();
      await sbRest(`/rest/v1/leaderboard?id=eq.${id}`, { method: "PATCH", body: opts.body });
      return { ok: true };
    }
    if (path.startsWith("/api/admin/leaderboard/") && opts.method === "DELETE") {
      const id = path.split("/").pop();
      await sbRest(`/rest/v1/leaderboard?id=eq.${id}`, { method: "DELETE" });
      return { ok: true };
    }
    if (path === "/api/admin/social") {
      const [friendships, duelInvites, profs] = await Promise.all([
        sbRest("/rest/v1/friendships?select=*&order=created_at.desc&limit=200"),
        sbRest("/rest/v1/duel_invites?select=*&order=created_at.desc&limit=200"),
        sbRest("/rest/v1/profiles?select=id,username"),
      ]);
      const usernames = {};
      profs.forEach((p) => { usernames[p.id] = p.username; });
      return { ok: true, friendships, duelInvites, usernames };
    }
    if (path.startsWith("/api/admin/friendships/") && opts.method === "DELETE") {
      await sbRest(`/rest/v1/friendships?id=eq.${path.split("/").pop()}`, { method: "DELETE" });
      return { ok: true };
    }
    if (path.startsWith("/api/admin/duel-invites/") && opts.method === "PATCH") {
      await sbRest(`/rest/v1/duel_invites?id=eq.${path.split("/").pop()}`, { method: "PATCH", body: opts.body });
      return { ok: true };
    }
    if (path.startsWith("/api/admin/duel-invites/") && opts.method === "DELETE") {
      await sbRest(`/rest/v1/duel_invites?id=eq.${path.split("/").pop()}`, { method: "DELETE" });
      return { ok: true };
    }
    if (path === "/api/admin/chat" && (opts.method || "GET") === "GET") {
      const messages = await sbRest("/rest/v1/global_chat_messages?select=*&order=created_at.desc&limit=200");
      return { ok: true, messages };
    }
    if (path === "/api/admin/chat" && opts.method === "POST") {
      await sbRest("/rest/v1/global_chat_messages", {
        method: "POST",
        body: {
          id: `admin-${Date.now().toString(36)}`,
          tab_id: "admin-console",
          user_id: adminSession.user.id,
          name: "Formula Fable Admin",
          text: String(opts.body.text || "").slice(0, 240),
          created_at: new Date().toISOString(),
        },
      });
      return { ok: true };
    }
    if (path.startsWith("/api/admin/chat/") && opts.method === "DELETE") {
      await sbRest(`/rest/v1/global_chat_messages?id=eq.${path.split("/").pop()}`, { method: "DELETE" });
      return { ok: true };
    }
    throw new Error("This operation requires the Express backend with SUPABASE_SERVICE_ROLE_KEY.");
  }

  function showLogin(errMsg) {
    loginView.hidden = false;
    appView.hidden = true;
    setStatus(loginStatus, errMsg || "", Boolean(errMsg));
  }

  function showDashboard() {
    loginView.hidden = true;
    appView.hidden = false;
    userPill.textContent = `🛡️ ${adminSession.user.email} (${adminSession.user.role})`;
    modePill.textContent =
      transportMode === "express"
        ? adminSession.hasServiceRole
          ? "Express API + Service Role"
          : "Express API + Admin JWT"
        : "Supabase Direct Admin";
    createUserOpenBtn.hidden = !(transportMode === "express" && adminSession.hasServiceRole);
    loadAllData();
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setStatus(loginStatus, "", false);
    const email = loginEmail.value.trim();
    const password = loginPassword.value;
    try {
      if (transportMode === "express") {
        const res = await fetch("./api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.error || "Login failed.");
        saveSession({ mode: "express", token: data.token, user: data.user, hasServiceRole: data.hasServiceRole });
      } else {
        const authRes = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const authData = await authRes.json().catch(() => ({}));
        if (!authRes.ok || !authData.access_token || !authData.user) {
          throw new Error(authData.error_description || authData.msg || "Invalid email or password.");
        }
        adminSession = { accessToken: authData.access_token, user: authData.user };
        const adminRows = await sbRest(`/rest/v1/admin_users?user_id=eq.${encodeURIComponent(authData.user.id)}&select=role`);
        if (!Array.isArray(adminRows) || adminRows.length === 0) {
          adminSession = null;
          throw new Error(`Account ${email} is not listed in public.admin_users.`);
        }
        saveSession({
          mode: "supabase",
          accessToken: authData.access_token,
          user: { id: authData.user.id, email: authData.user.email, role: adminRows[0].role || "superadmin" },
          hasServiceRole: false,
        });
      }
      showDashboard();
    } catch (err) {
      setStatus(loginStatus, err.message || "Admin sign-in failed.", true);
    }
  });

  logoutBtn.addEventListener("click", () => {
    saveSession(null);
    showLogin("");
  });

  // Tab switching
  document.querySelectorAll(".js-admin-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      document.querySelectorAll(".js-admin-tab").forEach((b) => {
        const active = b.dataset.tab === target;
        b.classList.toggle("btn--primary", active);
        b.classList.toggle("btn--ghost", !active);
      });
      document.querySelectorAll(".js-admin-panel").forEach((p) => {
        p.hidden = p.id !== `tab-${target}`;
      });
    });
  });

  function renderGameStructureAnalysis() {
    const totalLevels = WORLDS.reduce((s, w) => s + w.levels.length, 0);
    const fnCount = Object.keys(OFFLINE_BANK).length;
    const scenarioCount = Object.values(OFFLINE_BANK).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);

    const wrap = document.getElementById("admin-game-structure");
    wrap.innerHTML = "";
    const tbl = document.createElement("table");
    tbl.className = "admin-table";
    tbl.innerHTML = `<thead><tr><th>World</th><th>Title</th><th>Levels</th><th>Topics</th><th>Status</th></tr></thead>`;
    const tb = document.createElement("tbody");
    WORLDS.forEach((w) => {
      const tr = document.createElement("tr");
      const disabled = (cachedConfig.disabledWorlds || []).includes(w.worldNumber);
      tr.innerHTML = `<td>World ${w.worldNumber}</td><td><strong>${w.title}</strong></td><td>${w.levels.length}</td><td>${(w.topics || []).join(", ")}</td><td>${disabled ? '<span class="admin-pill-banned">Disabled</span>' : '<span class="admin-pill-ok">Active</span>'}</td>`;
      tb.appendChild(tr);
    });
    const footer = document.createElement("tr");
    footer.innerHTML = `<td colspan="5"><strong>Totals:</strong> ${WORLDS.length} Worlds · ${totalLevels} Campaign Levels · ${fnCount} Practice/Duel Function Categories · ${scenarioCount} Offline Scenarios</td>`;
    tb.appendChild(footer);
    tbl.appendChild(tb);
    wrap.appendChild(tbl);
  }

  function renderOverviewKPIs(metrics) {
    const grid = document.getElementById("admin-kpi-grid");
    grid.innerHTML = "";
    const cards = [
      ["Registered Users", metrics.totalUsers ?? 0],
      ["Confirmed Emails", metrics.confirmedUsers ?? 0],
      ["Saved Cloud Profiles", metrics.usersWithProgress ?? 0],
      ["Leaderboard Rows", metrics.leaderboardEntries ?? 0],
      ["Accepted Friends", metrics.acceptedFriendships ?? 0],
      ["Pending Requests", metrics.pendingFriendships ?? 0],
      ["Duel Invites (Acc / Tot)", `${metrics.acceptedDuelInvites ?? 0} / ${metrics.totalDuelInvites ?? 0}`],
      ["Chat Msgs (Today / All)", `${metrics.chatMessagesToday ?? 0} / ${metrics.chatMessagesTotal ?? 0}`],
    ];
    cards.forEach(([label, val]) => {
      const d = document.createElement("div");
      d.className = "admin-kpi";
      d.innerHTML = `<div class="admin-kpi__label">${label}</div><div class="admin-kpi__value">${val}</div>`;
      grid.appendChild(d);
    });
  }

  function renderUsersTable() {
    const q = (userSearchInput.value || "").trim().toLowerCase();
    const list = cachedUsers.filter((u) => {
      if (!q) return true;
      return (
        String(u.email || "").toLowerCase().includes(q) ||
        String(u.username || "").toLowerCase().includes(q) ||
        String(u.id || "").toLowerCase().includes(q)
      );
    });
    usersSummaryEl.textContent = `Showing ${list.length} of ${cachedUsers.length} accounts`;
    usersTbody.innerHTML = "";

    list.forEach((u) => {
      const prog = u.progress || {};
      const scores = prog.levelScores && typeof prog.levelScores === "object" ? prog.levelScores : {};
      const totalPts = Object.values(scores).reduce((s, n) => s + (Number(n) || 0), 0);
      const doneCount = Object.keys(scores).length;
      const isBanned = Boolean(u.banned_until && Date.parse(u.banned_until) > Date.now());
      const statusHtml = isBanned
        ? '<span class="admin-pill-banned">Banned</span>'
        : u.email_confirmed_at
          ? '<span class="admin-pill-ok">Confirmed</span>'
          : '<span class="admin-pill-banned" style="background:#fef3c7;color:#92400e;">Unconfirmed</span>';

      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><strong>${escapeHtml(u.username || "Player")}</strong></td>
        <td>${escapeHtml(u.email || "—")}</td>
        <td>${statusHtml}</td>
        <td>${doneCount} / 48 lvls (W${(Number(prog.highestUnlockedWorldIndex) || 0) + 1})</td>
        <td><strong>${totalPts}</strong></td>
        <td>🔥 ${prog.bestStreak || 0} · 📅 ${prog.dailyState ? prog.dailyState.bestDailyStreak || 0 : 0}d</td>
        <td>${u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleDateString() : "Never"}</td>
        <td><button class="btn btn--primary btn--sm" type="button">Edit</button></td>
      `;
      tr.querySelector("button").addEventListener("click", () => openEditUserModal(u));
      usersTbody.appendChild(tr);
    });
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  userSearchInput.addEventListener("input", renderUsersTable);

  function buildEmptyProgress(name) {
    return {
      levelScores: {},
      noAssistLevels: [],
      unlockedBadges: [],
      currentStreak: 0,
      bestStreak: 0,
      highestUnlockedWorldIndex: 0,
      lastPlayed: null,
      dailyState: { dailyStreak: 0, bestDailyStreak: 0, lastCompletedDate: null, completedDates: [], dailyTotalPoints: 0, cachedPuzzles: {} },
      playerProfile: { playerName: name || "Excel Explorer", completionDate: null },
    };
  }

  function renderEditLevelsGrid() {
    euLevelsGrid.innerHTML = "";
    const scores = (editingProgressObj && editingProgressObj.levelScores) || {};
    WORLDS.forEach((w) => {
      w.levels.forEach((l) => {
        const key = `${w.worldNumber}-${l.levelNumber}`;
        const pts = scores[key];
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `admin-level-chip${pts !== undefined ? " admin-level-chip--done" : ""}`;
        chip.innerHTML = `<span>W${w.worldNumber}·L${l.levelNumber}</span><strong>${pts !== undefined ? pts : "—"}</strong>`;
        chip.addEventListener("click", () => {
          if (!editingProgressObj.levelScores) editingProgressObj.levelScores = {};
          if (editingProgressObj.levelScores[key] !== undefined) {
            delete editingProgressObj.levelScores[key];
          } else {
            editingProgressObj.levelScores[key] = 100;
          }
          euRawProgress.value = JSON.stringify(editingProgressObj, null, 2);
          renderEditLevelsGrid();
        });
        euLevelsGrid.appendChild(chip);
      });
    });
  }

  function openEditUserModal(u) {
    editingUser = u;
    editingProgressObj = u.progress ? structuredClone(u.progress) : buildEmptyProgress(u.username);
    euTitle.textContent = `Edit Player: ${u.username || u.email}`;
    setStatus(euStatus, "", false);
    euUsername.value = u.username || "";
    euPassword.value = "";
    euPasswordWrap.hidden = !(transportMode === "express" && adminSession.hasServiceRole);
    euDeleteBtn.hidden = !(transportMode === "express" && adminSession.hasServiceRole);
    euConfirmed.checked = Boolean(u.email_confirmed_at);
    euBanned.checked = Boolean(u.banned_until && Date.parse(u.banned_until) > Date.now());
    euHighestWorld.value = String((Number(editingProgressObj.highestUnlockedWorldIndex) || 0) + 1);
    euBestStreak.value = String(editingProgressObj.bestStreak || 0);
    euDailyStreak.value = String((editingProgressObj.dailyState && editingProgressObj.dailyState.dailyStreak) || 0);
    euRawProgress.value = JSON.stringify(editingProgressObj, null, 2);
    renderEditLevelsGrid();
    editUserOverlay.hidden = false;
  }

  document.getElementById("eu-close-btn").addEventListener("click", () => { editUserOverlay.hidden = true; });
  document.getElementById("eu-cancel-btn").addEventListener("click", () => { editUserOverlay.hidden = true; });

  document.getElementById("eu-complete-all-btn").addEventListener("click", () => {
    if (!editingProgressObj) return;
    editingProgressObj.levelScores = {};
    editingProgressObj.noAssistLevels = [];
    WORLDS.forEach((w) => w.levels.forEach((l) => {
      const k = `${w.worldNumber}-${l.levelNumber}`;
      editingProgressObj.levelScores[k] = 100;
      editingProgressObj.noAssistLevels.push(k);
    }));
    editingProgressObj.highestUnlockedWorldIndex = Math.max(0, WORLDS.length - 1);
    euHighestWorld.value = String(WORLDS.length);
    euRawProgress.value = JSON.stringify(editingProgressObj, null, 2);
    renderEditLevelsGrid();
  });

  document.getElementById("eu-reset-progress-btn").addEventListener("click", () => {
    editingProgressObj = buildEmptyProgress(euUsername.value.trim());
    euHighestWorld.value = "1";
    euBestStreak.value = "0";
    euDailyStreak.value = "0";
    euRawProgress.value = JSON.stringify(editingProgressObj, null, 2);
    renderEditLevelsGrid();
  });

  document.getElementById("eu-save-btn").addEventListener("click", async () => {
    if (!editingUser) return;
    try {
      const parsedProg = JSON.parse(euRawProgress.value || "{}");
      parsedProg.highestUnlockedWorldIndex = Math.max(0, Math.min(7, (Number(euHighestWorld.value) || 1) - 1));
      parsedProg.bestStreak = Math.max(0, Number(euBestStreak.value) || 0);
      if (!parsedProg.dailyState) parsedProg.dailyState = buildEmptyProgress().dailyState;
      parsedProg.dailyState.dailyStreak = Math.max(0, Number(euDailyStreak.value) || 0);
      parsedProg.dailyState.bestDailyStreak = Math.max(parsedProg.dailyState.bestDailyStreak || 0, parsedProg.dailyState.dailyStreak);

      const cleanName = euUsername.value.trim() || "Excel Explorer";
      parsedProg.playerProfile = { ...(parsedProg.playerProfile || {}), playerName: cleanName };

      await apiReq(`/api/admin/users/${encodeURIComponent(editingUser.id)}`, {
        method: "PATCH",
        body: {
          username: cleanName,
          playerName: cleanName,
          password: euPassword.value || undefined,
          banned: euBanned.checked,
          emailConfirmed: euConfirmed.checked,
          progress: parsedProg,
        },
      });
      editUserOverlay.hidden = true;
      setStatus(globalStatus, `Updated account & progress for ${cleanName}.`, false);
      await loadUsersAndAnalytics();
    } catch (err) {
      setStatus(euStatus, err.message || "Could not save user changes.", true);
    }
  });

  euDeleteBtn.addEventListener("click", async () => {
    if (!editingUser || !confirm(`Permanently delete ${editingUser.email}? This cannot be undone.`)) return;
    try {
      await apiReq(`/api/admin/users/${encodeURIComponent(editingUser.id)}`, { method: "DELETE" });
      editUserOverlay.hidden = true;
      setStatus(globalStatus, `Deleted user ${editingUser.email}.`, false);
      await loadUsersAndAnalytics();
    } catch (err) {
      setStatus(euStatus, err.message || "Delete failed.", true);
    }
  });

  // Create User Modal
  const cuOverlay = document.getElementById("admin-create-user-overlay");
  const cuStatus = document.getElementById("cu-status");
  createUserOpenBtn.addEventListener("click", () => {
    setStatus(cuStatus, "", false);
    cuOverlay.hidden = false;
  });
  document.getElementById("cu-cancel-btn").addEventListener("click", () => { cuOverlay.hidden = true; });
  document.getElementById("cu-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await apiReq("/api/admin/users", {
        method: "POST",
        body: {
          email: document.getElementById("cu-email").value.trim(),
          username: document.getElementById("cu-username").value.trim(),
          password: document.getElementById("cu-password").value,
        },
      });
      cuOverlay.hidden = true;
      setStatus(globalStatus, "Created new user account!", false);
      await loadUsersAndAnalytics();
    } catch (err) {
      setStatus(cuStatus, err.message || "Could not create user.", true);
    }
  });

  // Frontend Control Center Rendering & Saving
  function renderConfigControls() {
    document.getElementById("cfg-maintenance-mode").checked = Boolean(cachedConfig.maintenanceMode);
    document.getElementById("cfg-maintenance-msg").value = cachedConfig.maintenanceMessage || "";
    document.getElementById("cfg-announcement-banner").value = cachedConfig.announcementBanner || "";
    document.getElementById("cfg-announcement-tone").value = cachedConfig.announcementTone || "info";

    const fGrid = document.getElementById("cfg-features-grid");
    fGrid.innerHTML = "";
    FEATURE_LABELS.forEach(([key, label]) => {
      const wrap = document.createElement("label");
      wrap.className = "admin-toggle";
      wrap.innerHTML = `<span>${label}</span><input type="checkbox" data-feat="${key}" ${cachedConfig.features[key] !== false ? "checked" : ""} />`;
      fGrid.appendChild(wrap);
    });

    document.getElementById("cfg-base-points").value = String(cachedConfig.rules.baseLevelPoints ?? 100);
    document.getElementById("cfg-hint-penalty").value = String(cachedConfig.rules.hintPenalty ?? 20);
    document.getElementById("cfg-max-speed-bonus").value = String(cachedConfig.rules.maxSpeedBonus ?? 50);
    document.getElementById("cfg-speed-decay").value = String(cachedConfig.rules.speedDecayPerSec ?? 1.5);
    document.getElementById("cfg-invite-expiry").value = String(cachedConfig.rules.duelInviteExpirySec ?? 120);
    document.getElementById("cfg-duel-rounds").value = String(cachedConfig.rules.defaultDuelRounds ?? 5);
    document.getElementById("cfg-unlock-all-worlds").checked = Boolean(cachedConfig.rules.unlockAllWorlds);

    const we = { ...DEFAULT_CONFIG.weekendEvent, ...(cachedConfig.weekendEvent || {}) };
    const toLocalInput = (iso) => {
      if (!iso) return "";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      const pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };
    document.getElementById("cfg-we-schedule").value = we.scheduleMode || "auto_weekend";
    document.getElementById("cfg-we-title").value = we.title || "Weekend Sprint";
    document.getElementById("cfg-we-world").value = String(we.featuredWorldNumber ?? 0);
    document.getElementById("cfg-we-multiplier").value = String(we.multiplier ?? 2);
    document.getElementById("cfg-we-starts").value = toLocalInput(we.startsAt);
    document.getElementById("cfg-we-ends").value = toLocalInput(we.endsAt);
    document.getElementById("cfg-we-bonus-daily").checked = we.bonusOnDailyChallenge !== false;
    document.getElementById("cfg-we-bonus-world").checked = we.bonusOnFeaturedWorld !== false;
    document.getElementById("cfg-we-bonus-timed").checked = we.bonusOnTimedSprint !== false;

    const wGrid = document.getElementById("cfg-worlds-grid");
    wGrid.innerHTML = "";
    WORLDS.forEach((w) => {
      const enabled = !(cachedConfig.disabledWorlds || []).includes(w.worldNumber);
      const wrap = document.createElement("label");
      wrap.className = "admin-toggle";
      wrap.innerHTML = `<span>World ${w.worldNumber}: ${w.title}</span><input type="checkbox" data-world="${w.worldNumber}" ${enabled ? "checked" : ""} />`;
      wGrid.appendChild(wrap);
    });

    renderContentEditor();
  }

  function readConfigFromControls() {
    const next = structuredClone(cachedConfig);
    next.maintenanceMode = document.getElementById("cfg-maintenance-mode").checked;
    next.maintenanceMessage = document.getElementById("cfg-maintenance-msg").value.trim();
    next.announcementBanner = document.getElementById("cfg-announcement-banner").value.trim();
    next.announcementTone = document.getElementById("cfg-announcement-tone").value;

    document.querySelectorAll("[data-feat]").forEach((cb) => {
      next.features[cb.dataset.feat] = cb.checked;
    });

    next.rules.baseLevelPoints = Math.max(10, Number(document.getElementById("cfg-base-points").value) || 100);
    next.rules.hintPenalty = Math.max(0, Number(document.getElementById("cfg-hint-penalty").value) || 20);
    next.rules.maxSpeedBonus = Math.max(0, Number(document.getElementById("cfg-max-speed-bonus").value) || 50);
    next.rules.speedDecayPerSec = Math.max(0, Number(document.getElementById("cfg-speed-decay").value) || 1.5);
    next.rules.duelInviteExpirySec = Math.max(15, Number(document.getElementById("cfg-invite-expiry").value) || 120);
    next.rules.defaultDuelRounds = Number(document.getElementById("cfg-duel-rounds").value) || 5;
    next.rules.unlockAllWorlds = document.getElementById("cfg-unlock-all-worlds").checked;

    const toIsoOrEmpty = (val) => {
      if (!val) return "";
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? "" : d.toISOString();
    };
    next.weekendEvent = {
      scheduleMode: document.getElementById("cfg-we-schedule").value || "auto_weekend",
      title: document.getElementById("cfg-we-title").value.trim() || "Weekend Sprint",
      featuredWorldNumber: Number(document.getElementById("cfg-we-world").value) || 0,
      multiplier: Number(document.getElementById("cfg-we-multiplier").value) || 2,
      startsAt: toIsoOrEmpty(document.getElementById("cfg-we-starts").value),
      endsAt: toIsoOrEmpty(document.getElementById("cfg-we-ends").value),
      bonusOnDailyChallenge: document.getElementById("cfg-we-bonus-daily").checked,
      bonusOnFeaturedWorld: document.getElementById("cfg-we-bonus-world").checked,
      bonusOnTimedSprint: document.getElementById("cfg-we-bonus-timed").checked,
    };

    const disabled = [];
    document.querySelectorAll("[data-world]").forEach((cb) => {
      if (!cb.checked) disabled.push(Number(cb.dataset.world));
    });
    next.disabledWorlds = disabled;

    const dDate = document.getElementById("daily-ov-date").value.trim();
    const dJson = document.getElementById("daily-ov-json").value.trim();
    if (dDate && dJson) {
      try {
        next.dailyOverride = { dateKey: dDate, scenario: JSON.parse(dJson) };
      } catch {
        throw new Error("Invalid JSON in Daily Challenge Override.");
      }
    } else {
      next.dailyOverride = null;
    }

    return next;
  }

  async function saveConfigLive() {
    try {
      const next = readConfigFromControls();
      const res = await apiReq("/api/admin/config", { method: "PUT", body: { config: next } });
      cachedConfig = mergeConfig(res.config || next);
      renderConfigControls();
      renderGameStructureAnalysis();
      setStatus(globalStatus, "Frontend controls saved & pushed live via Realtime!", false);
    } catch (err) {
      setStatus(globalStatus, err.message || "Could not save config.", true);
    }
  }

  document.getElementById("admin-save-config-btn").addEventListener("click", saveConfigLive);
  document.getElementById("admin-save-content-btn").addEventListener("click", saveConfigLive);
  document.getElementById("admin-reset-config-btn").addEventListener("click", async () => {
    if (!confirm("Reset all Frontend Control settings back to defaults?")) return;
    cachedConfig = structuredClone(DEFAULT_CONFIG);
    renderConfigControls();
    await saveConfigLive();
  });

  // Content Manager helpers
  function renderContentEditor() {
    const sel = document.getElementById("ov-level-select");
    if (!sel.options.length) {
      WORLDS.forEach((w) => {
        w.levels.forEach((l) => {
          const opt = document.createElement("option");
          opt.value = `${w.worldNumber}-${l.levelNumber}`;
          opt.textContent = `W${w.worldNumber}·L${l.levelNumber}: ${l.title}`;
          sel.appendChild(opt);
        });
      });
    }
    const key = sel.value;
    const ov = (cachedConfig.levelOverrides && cachedConfig.levelOverrides[key]) || {};
    document.getElementById("ov-level-title").value = ov.title || "";
    document.getElementById("ov-level-desc").value = ov.description || "";

    const csList = document.getElementById("cs-list");
    const entries = Object.entries(cachedConfig.customPracticeScenarios || {});
    if (!entries.length) {
      csList.textContent = "No custom practice scenarios added yet.";
    } else {
      csList.innerHTML = "";
      entries.forEach(([fn, arr]) => {
        (arr || []).forEach((sc, idx) => {
          const row = document.createElement("div");
          row.className = "friends-row";
          row.style.marginBottom = "6px";
          row.innerHTML = `<span><strong>${escapeHtml(fn)}</strong>: ${escapeHtml(sc.title)} (${escapeHtml(sc.targetCell)} = ${escapeHtml(sc.solution)})</span><button class="btn btn--ghost btn--sm" type="button">Delete</button>`;
          row.querySelector("button").addEventListener("click", () => {
            cachedConfig.customPracticeScenarios[fn].splice(idx, 1);
            if (!cachedConfig.customPracticeScenarios[fn].length) delete cachedConfig.customPracticeScenarios[fn];
            renderContentEditor();
          });
          csList.appendChild(row);
        });
      });
    }

    const dOv = cachedConfig.dailyOverride;
    document.getElementById("daily-ov-date").value = (dOv && dOv.dateKey) || new Date().toISOString().slice(0, 10);
    document.getElementById("daily-ov-json").value = dOv && dOv.scenario ? JSON.stringify(dOv.scenario, null, 2) : "";
  }

  document.getElementById("ov-level-select").addEventListener("change", renderContentEditor);
  document.getElementById("ov-level-apply-btn").addEventListener("click", () => {
    const key = document.getElementById("ov-level-select").value;
    const title = document.getElementById("ov-level-title").value.trim();
    const desc = document.getElementById("ov-level-desc").value.trim();
    if (!cachedConfig.levelOverrides) cachedConfig.levelOverrides = {};
    if (!title && !desc) delete cachedConfig.levelOverrides[key];
    else cachedConfig.levelOverrides[key] = { ...(title ? { title } : {}), ...(desc ? { description: desc } : {}) };
    setStatus(globalStatus, `Staged level override for ${key}. Click "Save Content Overrides Live" to publish.`, false);
  });
  document.getElementById("ov-level-clear-btn").addEventListener("click", () => {
    const key = document.getElementById("ov-level-select").value;
    if (cachedConfig.levelOverrides) delete cachedConfig.levelOverrides[key];
    renderContentEditor();
  });

  document.getElementById("cs-add-btn").addEventListener("click", () => {
    try {
      const fn = document.getElementById("cs-fn").value.trim().toUpperCase() || "SUM";
      const title = document.getElementById("cs-title").value.trim() || "Custom Challenge";
      const targetCell = document.getElementById("cs-target").value.trim().toUpperCase();
      const solution = document.getElementById("cs-solution").value.trim();
      const description = document.getElementById("cs-desc").value.trim() || `Write ${fn} in ${targetCell}.`;
      const cells = JSON.parse(document.getElementById("cs-cells").value);
      if (!cachedConfig.customPracticeScenarios) cachedConfig.customPracticeScenarios = {};
      if (!cachedConfig.customPracticeScenarios[fn]) cachedConfig.customPracticeScenarios[fn] = [];
      cachedConfig.customPracticeScenarios[fn].push({
        title,
        description,
        targetCell,
        cells,
        solution,
        hints: [`Use ${fn}.`, `Try ${solution}`],
        explanation: `Custom admin scenario for ${fn}.`,
      });
      renderContentEditor();
      setStatus(globalStatus, `Added custom ${fn} scenario. Click "Save Content Overrides Live" to publish.`, false);
    } catch {
      setStatus(globalStatus, "Invalid Cells JSON format.", true);
    }
  });

  async function loadModerationData() {
    try {
      const [lbRes, chatRes, socRes] = await Promise.all([
        apiReq("/api/admin/leaderboard"),
        apiReq("/api/admin/chat"),
        apiReq("/api/admin/social"),
      ]);

      const lbBody = document.getElementById("admin-lb-tbody");
      lbBody.innerHTML = "";
      (lbRes.entries || []).forEach((r) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.mode)}</td><td><strong>${r.score}</strong></td><td>${r.time_sec != null ? r.time_sec + "s" : "—"}</td><td>${r.streak || 0}</td><td><button class="btn btn--danger btn--sm" type="button">Delete</button></td>`;
        tr.querySelector("button").addEventListener("click", async () => {
          await apiReq(`/api/admin/leaderboard/${encodeURIComponent(r.id)}`, { method: "DELETE" });
          await loadModerationData();
        });
        lbBody.appendChild(tr);
      });

      const chatBody = document.getElementById("admin-chat-tbody");
      chatBody.innerHTML = "";
      (chatRes.messages || []).forEach((m) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td><strong>${escapeHtml(m.name)}</strong></td><td>${escapeHtml(m.text)}</td><td>${new Date(m.created_at).toLocaleString()}</td><td><button class="btn btn--danger btn--sm" type="button">Delete</button></td>`;
        tr.querySelector("button").addEventListener("click", async () => {
          await apiReq(`/api/admin/chat/${encodeURIComponent(m.id)}`, { method: "DELETE" });
          await loadModerationData();
        });
        chatBody.appendChild(tr);
      });

      const names = socRes.usernames || {};
      const frBody = document.getElementById("admin-friendships-tbody");
      frBody.innerHTML = "";
      (socRes.friendships || []).forEach((f) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>${escapeHtml(names[f.requester_id] || f.requester_id)} → ${escapeHtml(names[f.addressee_id] || f.addressee_id)}</td><td>${escapeHtml(f.status)}</td><td><button class="btn btn--danger btn--sm" type="button">Remove</button></td>`;
        tr.querySelector("button").addEventListener("click", async () => {
          await apiReq(`/api/admin/friendships/${encodeURIComponent(f.id)}`, { method: "DELETE" });
          await loadModerationData();
        });
        frBody.appendChild(tr);
      });

      const invBody = document.getElementById("admin-invites-tbody");
      invBody.innerHTML = "";
      (socRes.duelInvites || []).forEach((d) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `<td>${escapeHtml(names[d.sender_id] || d.sender_id)} → ${escapeHtml(names[d.receiver_id] || d.receiver_id)}</td><td><code>${escapeHtml(d.room_code)}</code></td><td>${escapeHtml(d.status)}</td><td><button class="btn btn--danger btn--sm" type="button">Delete</button></td>`;
        tr.querySelector("button").addEventListener("click", async () => {
          await apiReq(`/api/admin/duel-invites/${encodeURIComponent(d.id)}`, { method: "DELETE" });
          await loadModerationData();
        });
        invBody.appendChild(tr);
      });
    } catch (err) {
      setStatus(globalStatus, err.message || "Error loading moderation data.", true);
    }
  }

  document.getElementById("admin-chat-post-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("admin-chat-text-input");
    const text = input.value.trim();
    if (!text) return;
    await apiReq("/api/admin/chat", { method: "POST", body: { text, name: "Formula Fable Admin" } });
    input.value = "";
    await loadModerationData();
  });

  async function loadUsersAndAnalytics() {
    const [anRes, usRes] = await Promise.all([apiReq("/api/admin/analytics"), apiReq("/api/admin/users")]);
    renderOverviewKPIs(anRes.metrics || {});
    cachedUsers = usRes.users || [];
    renderUsersTable();
  }

  async function loadAllData() {
    setStatus(globalStatus, "", false);
    try {
      const cfgRes = await apiReq("/api/admin/config");
      cachedConfig = mergeConfig(cfgRes.config);
      renderConfigControls();
      renderGameStructureAnalysis();
      await Promise.all([loadUsersAndAnalytics(), loadModerationData()]);
    } catch (err) {
      setStatus(globalStatus, err.message || "Failed loading backend data. Ensure supabase-backend-admin.sql is applied.", true);
    }
  }

  refreshAllBtn.addEventListener("click", loadAllData);

  (async function boot() {
    await detectBackendTransport();
    const saved = loadSession();
    if (saved && ((transportMode === "express" && saved.token) || (transportMode === "supabase" && saved.accessToken))) {
      adminSession = saved;
      showDashboard();
    } else {
      showLogin("");
    }
  })();
})();
