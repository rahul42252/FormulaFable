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
    if (res.status === 401 && adminSession) {
      saveSession(null);
      showLogin("Session expired. Please sign in again.");
    }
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
          username: "Formula Fable Admin",
          name: "Formula Fable Admin",
          text: String(opts.body.text || "").trim().slice(0, 300),
          created_at: new Date().toISOString(),
        },
      });
      return { ok: true };
    }
    if (path.startsWith("/api/admin/chat/") && opts.method === "DELETE") {
      const msgId = decodeURIComponent(path.split("/").pop());
      const res = await sbRest("/rest/v1/rpc/admin_moderate_user", {
        method: "POST",
        body: {
          p_target_user_id: (opts.body && opts.body.targetUserId) || null,
          p_action: "delete_message",
          p_reason: (opts.body && opts.body.reason) || "Removed from Control Backend",
          p_duration_minutes: null,
          p_message_id: msgId,
        },
      });
      if (res && res.ok === false) throw new Error(res.message || "Could not soft-delete message.");
      return { ok: true, data: res };
    }
    if (path.startsWith("/api/admin/mod/chat-search")) {
      const q = new URLSearchParams(path.split("?")[1] || "");
      const res = await sbRest("/rest/v1/rpc/admin_search_chat_messages", {
        method: "POST",
        body: {
          p_username_prefix: q.get("prefix") || "",
          p_keyword: q.get("keyword") || "",
          p_from: q.get("from") || null,
          p_to: q.get("to") || null,
          p_include_deleted: q.get("includeDeleted") !== "false",
          p_limit: Number(q.get("limit")) || 120,
        },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Could not search chat messages.");
      return res;
    }
    if (path.startsWith("/api/admin/mod/user")) {
      const q = new URLSearchParams(path.split("?")[1] || "");
      const res = await sbRest("/rest/v1/rpc/admin_get_user_moderation_detail", {
        method: "POST",
        body: {
          p_user_id: q.get("userId") || null,
          p_username: q.get("username") || null,
        },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "User moderation profile not found.");
      return res;
    }
    if (path === "/api/admin/mod/action" && opts.method === "POST") {
      const b = opts.body || {};
      const res = await sbRest("/rest/v1/rpc/admin_moderate_user", {
        method: "POST",
        body: {
          p_target_user_id: b.targetUserId || null,
          p_action: b.action || "",
          p_reason: b.reason || "",
          p_duration_minutes: b.durationMinutes ?? null,
          p_message_id: b.messageId || null,
        },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Moderation action failed.");
      return res;
    }
    if (path.startsWith("/api/admin/mod/audit-log")) {
      const q = new URLSearchParams(path.split("?")[1] || "");
      const res = await sbRest("/rest/v1/rpc/admin_list_audit_log", {
        method: "POST",
        body: {
          p_action: q.get("action") || "",
          p_target_prefix: q.get("prefix") || "",
          p_limit: Number(q.get("limit")) || 150,
        },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Could not load audit log.");
      return res;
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
  function switchAdminTab(target) {
    document.querySelectorAll(".js-admin-tab").forEach((b) => {
      const active = b.dataset.tab === target;
      b.classList.toggle("btn--primary", active);
      b.classList.toggle("btn--ghost", !active);
    });
    document.querySelectorAll(".js-admin-panel").forEach((p) => {
      p.hidden = p.id !== `tab-${target}`;
    });
  }

  document.querySelectorAll(".js-admin-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchAdminTab(btn.dataset.tab));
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
        <td class="admin-row-actions">
          <button class="btn btn--primary btn--sm js-row-edit-btn" type="button">Edit</button>
          <button class="btn btn--ghost btn--sm js-row-mod-btn" type="button">🛡️ Moderate</button>
        </td>
      `;
      tr.querySelector(".js-row-edit-btn").addEventListener("click", () => openEditUserModal(u));
      tr.querySelector(".js-row-mod-btn").addEventListener("click", () => {
        openChatModerationForUser({ userId: u.id, username: u.username });
      });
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
        const sender = m.username || m.name || "[deleted user]";
        const tr = document.createElement("tr");
        const statusBadge = m.is_deleted
          ? '<span class="admin-pill-banned">Deleted</span>'
          : '<span class="admin-pill-ok">Live</span>';
        tr.innerHTML = `
          <td>
            <button class="admin-mod-user-link js-chat-sender-btn" type="button">${escapeHtml(sender)}</button>
          </td>
          <td>${escapeHtml(m.text)}</td>
          <td>${statusBadge}</td>
          <td>${new Date(m.created_at).toLocaleString()}</td>
          <td class="admin-row-actions">
            <button class="btn btn--ghost btn--sm js-chat-inspect-btn" type="button">Inspect</button>
            ${m.is_deleted ? "" : '<button class="btn btn--danger btn--sm js-chat-softdel-btn" type="button">Soft Delete</button>'}
          </td>
        `;
        const openSender = () => openChatModerationForUser({ userId: m.user_id, username: sender });
        tr.querySelector(".js-chat-sender-btn").addEventListener("click", openSender);
        tr.querySelector(".js-chat-inspect-btn").addEventListener("click", openSender);
        const delBtn = tr.querySelector(".js-chat-softdel-btn");
        if (delBtn) {
          delBtn.addEventListener("click", async () => {
            await openChatModerationForUser(
              { userId: m.user_id, username: sender },
              { action: "delete_message", messageId: m.id, messageText: m.text }
            );
          });
        }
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

  const openChatModFromTabBtn = document.getElementById("admin-open-chatmod-from-tab-btn");
  if (openChatModFromTabBtn) {
    openChatModFromTabBtn.addEventListener("click", () => {
      switchAdminTab("chatmod");
      loadChatModFeed();
    });
  }

  document.getElementById("admin-chat-post-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("admin-chat-text-input");
    const text = input.value.trim();
    if (!text) return;
    try {
      await apiReq("/api/admin/chat", { method: "POST", body: { text, name: "Formula Fable Admin" } });
      input.value = "";
      setStatus(globalStatus, "Admin broadcast sent to Global Chat.", false);
      await Promise.all([loadModerationData(), loadChatModFeed()]);
    } catch (err) {
      setStatus(globalStatus, err.message || "Could not post admin chat message.", true);
    }
  });

  // ---------------------------------------------------------------------------
  // Integrated Chat Moderation, Account Actions & Audit Log Controller
  // ---------------------------------------------------------------------------
  let cmSelectedUser = null;
  let cmPendingAction = null;

  const cmStatus = document.getElementById("cm-status");
  const cmRoleWarning = document.getElementById("cm-role-warning");
  const cmMonitorView = document.getElementById("cm-view-monitor");
  const cmAuditView = document.getElementById("cm-view-audit");
  const cmSubtabMonitorBtn = document.getElementById("cm-subtab-monitor-btn");
  const cmSubtabAuditBtn = document.getElementById("cm-subtab-audit-btn");
  const cmRefreshBtn = document.getElementById("cm-refresh-btn");
  const cmBroadcastForm = document.getElementById("cm-broadcast-form");
  const cmBroadcastInput = document.getElementById("cm-broadcast-input");
  const cmSearchForm = document.getElementById("cm-search-form");
  const cmSearchUserInput = document.getElementById("cm-search-user-input");
  const cmSearchKeywordInput = document.getElementById("cm-search-keyword-input");
  const cmSearchFromInput = document.getElementById("cm-search-from-input");
  const cmSearchToInput = document.getElementById("cm-search-to-input");
  const cmIncludeDeletedCb = document.getElementById("cm-include-deleted-checkbox");
  const cmMatchedUsersBar = document.getElementById("cm-matched-users-bar");
  const cmFeedTitle = document.getElementById("cm-feed-title");
  const cmFeedCount = document.getElementById("cm-feed-count");
  const cmFeedList = document.getElementById("cm-feed-list");

  const cmClearUserBtn = document.getElementById("cm-clear-user-btn");
  const cmUserEmpty = document.getElementById("cm-user-empty");
  const cmUserDetail = document.getElementById("cm-user-detail");
  const cmUserName = document.getElementById("cm-user-name");
  const cmUserRoleBadge = document.getElementById("cm-user-role-badge");
  const cmUserStatusBadge = document.getElementById("cm-user-status-badge");
  const cmUserMuteBadge = document.getElementById("cm-user-mute-badge");
  const cmUserMeta = document.getElementById("cm-user-meta");
  const cmUserSelfGuard = document.getElementById("cm-user-self-guard");
  const cmUserActionsBar = document.getElementById("cm-user-actions-bar");
  const cmBtnUnmute = document.getElementById("cm-btn-unmute");
  const cmBtnUnsuspend = document.getElementById("cm-btn-unsuspend");
  const cmBtnUnban = document.getElementById("cm-btn-unban");
  const cmConfirmBox = document.getElementById("cm-action-confirm-box");
  const cmConfirmHeading = document.getElementById("cm-confirm-heading");
  const cmDurationWrap = document.getElementById("cm-duration-wrap");
  const cmDurationPreset = document.getElementById("cm-duration-preset");
  const cmCustomMinsWrap = document.getElementById("cm-custom-mins-wrap");
  const cmCustomMinsInput = document.getElementById("cm-custom-mins-input");
  const cmReasonInput = document.getElementById("cm-reason-input");
  const cmConfirmCancelBtn = document.getElementById("cm-confirm-cancel-btn");
  const cmConfirmSubmitBtn = document.getElementById("cm-confirm-submit-btn");
  const cmUserMessages = document.getElementById("cm-user-messages");
  const cmUserActionsHistory = document.getElementById("cm-user-actions-history");

  const cmAuditActionFilter = document.getElementById("cm-audit-action-filter");
  const cmAuditTargetInput = document.getElementById("cm-audit-target-input");
  const cmAuditTbody = document.getElementById("cm-audit-tbody");

  function cmShowRoleWarning(errMsg) {
    if (!cmRoleWarning) return;
    if (!errMsg) {
      cmRoleWarning.hidden = true;
      cmRoleWarning.innerHTML = "";
      return;
    }
    const emailHint = (adminSession && adminSession.user && adminSession.user.email) || "YOUR_ADMIN_EMAIL@example.com";
    const isAuthErr = /unauthorized|admin role required|permission denied|jwt/i.test(errMsg);
    if (isAuthErr) {
      cmRoleWarning.innerHTML = `
        <strong>Admin Chat Moderation Setup Needed:</strong> Your account (${escapeHtml(emailHint)}) is signed into Control Backend (<code>admin_users</code>),
        but server-side chat moderation RPCs require <code>public.profiles.role = 'admin'</code>.
        Run <code>supabase-chat-moderation-account.sql</code> and this SQL in Supabase SQL Editor, then click Refresh Moderation:
        <pre style="margin:8px 0 0;padding:8px;background:#fff;border:1px solid #fecaca;border-radius:8px;overflow-x:auto;font-size:0.78rem;">update public.profiles p set role = 'admin', updated_at = now() from auth.users u where p.id = u.id and lower(u.email) = lower('${escapeHtml(emailHint)}');</pre>
      `;
    } else {
      cmRoleWarning.textContent = errMsg;
    }
    cmRoleWarning.hidden = false;
  }

  function cmSwitchSubtab(view) {
    const isAudit = view === "audit";
    cmMonitorView.hidden = isAudit;
    cmAuditView.hidden = !isAudit;
    cmSubtabMonitorBtn.classList.toggle("btn--primary", !isAudit);
    cmSubtabMonitorBtn.classList.toggle("btn--ghost", isAudit);
    cmSubtabAuditBtn.classList.toggle("btn--primary", isAudit);
    cmSubtabAuditBtn.classList.toggle("btn--ghost", !isAudit);
    if (isAudit) loadAuditLog();
  }

  function formatModTime(ts) {
    if (!ts) return "—";
    try {
      return new Date(ts).toLocaleString();
    } catch {
      return String(ts);
    }
  }

  function renderChatMessageCard(msg, { compact = false } = {}) {
    const card = document.createElement("div");
    card.className = `admin-mod-msg-card${msg.is_deleted ? " admin-mod-msg-card--deleted" : ""}`;
    const uname = msg.username || msg.name || "[deleted user]";
    const canDelete = !msg.is_deleted;
    card.innerHTML = `
      <div class="admin-mod-msg-head">
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          ${compact ? `<strong>${escapeHtml(uname)}</strong>` : `<button class="admin-mod-user-link js-cm-user-btn" type="button">${escapeHtml(uname)}</button>`}
          ${msg.is_deleted ? '<span class="admin-pill-banned">Soft Deleted</span>' : ""}
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="color:var(--text-muted);">${escapeHtml(formatModTime(msg.created_at))}</span>
          ${canDelete ? '<button class="btn btn--danger btn--sm js-cm-del-msg-btn" type="button" style="padding:2px 8px;font-size:0.74rem;">Delete</button>' : ""}
        </div>
      </div>
      <div class="admin-mod-msg-text">${escapeHtml(msg.text)}</div>
    `;
    const userBtn = card.querySelector(".js-cm-user-btn");
    if (userBtn) {
      userBtn.addEventListener("click", () => {
        if (msg.user_id || uname !== "[deleted user]") {
          inspectModUser({ userId: msg.user_id || null, username: uname });
        }
      });
    }
    const delBtn = card.querySelector(".js-cm-del-msg-btn");
    if (delBtn) {
      delBtn.addEventListener("click", async () => {
        let loaded = Boolean(cmSelectedUser && msg.user_id && cmSelectedUser.id === msg.user_id);
        if (!loaded && (msg.user_id || (uname && uname !== "[deleted user]"))) {
          loaded = await inspectModUser({ userId: msg.user_id || null, username: uname }, { silentNotFound: true });
        }
        if (!loaded) showDeletedProfilePlaceholder(uname);
        stageModAction("delete_message", {
          targetUserId: msg.user_id || null,
          targetUsername: uname,
          messageId: msg.id,
          messageText: msg.text,
        });
      });
    }
    return card;
  }

  async function loadChatModFeed() {
    if (!cmFeedList) return;
    setStatus(cmStatus, "", false);
    const prefix = cmSearchUserInput.value.trim();
    const keyword = cmSearchKeywordInput.value.trim();
    const fromVal = cmSearchFromInput.value ? new Date(`${cmSearchFromInput.value}T00:00:00`).toISOString() : "";
    const toVal = cmSearchToInput.value ? new Date(`${cmSearchToInput.value}T23:59:59.999`).toISOString() : "";
    const includeDeleted = cmIncludeDeletedCb.checked;

    const params = new URLSearchParams();
    if (prefix) params.set("prefix", prefix);
    if (keyword) params.set("keyword", keyword);
    if (fromVal) params.set("from", fromVal);
    if (toVal) params.set("to", toVal);
    params.set("includeDeleted", includeDeleted ? "true" : "false");
    params.set("limit", "120");

    try {
      const res = await apiReq(`/api/admin/mod/chat-search?${params.toString()}`);
      cmShowRoleWarning("");
      const msgs = Array.isArray(res.messages) ? res.messages : [];
      const matchedUsers = Array.isArray(res.matched_users) ? res.matched_users : [];

      cmFeedTitle.textContent = prefix || keyword || fromVal || toVal ? "Filtered Chat Messages" : "Recent Global Chat Messages";
      cmFeedCount.textContent = `${msgs.length} message${msgs.length === 1 ? "" : "s"}`;

      if (matchedUsers.length > 0) {
        cmMatchedUsersBar.hidden = false;
        cmMatchedUsersBar.innerHTML = "<strong>Matched users:</strong> ";
        matchedUsers.forEach((u) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "btn btn--ghost btn--sm";
          btn.textContent = `${u.username} (${u.account_status})`;
          btn.addEventListener("click", () => inspectModUser({ userId: u.id, username: u.username }));
          cmMatchedUsersBar.appendChild(btn);
        });
        if (prefix && (!cmSelectedUser || !cmSelectedUser.id)) {
          inspectModUser({ userId: matchedUsers[0].id, username: matchedUsers[0].username });
        }
      } else {
        cmMatchedUsersBar.hidden = true;
        cmMatchedUsersBar.innerHTML = "";
      }

      cmFeedList.innerHTML = "";
      if (!msgs.length) {
        cmFeedList.innerHTML = '<div style="font-size:0.86rem;color:var(--text-muted);padding:12px;">No messages match your current filters.</div>';
      } else {
        msgs.forEach((m) => cmFeedList.appendChild(renderChatMessageCard(m)));
      }
    } catch (err) {
      cmShowRoleWarning(err.message || "Could not load chat moderation feed.");
    }
  }

  function cancelStagedModAction() {
    cmPendingAction = null;
    if (cmConfirmBox) cmConfirmBox.hidden = true;
    if (cmReasonInput) cmReasonInput.value = "";
  }

  function stageModAction(action, meta = {}) {
    if (!cmConfirmBox) return;
    const targetName = meta.targetUsername || (cmSelectedUser && cmSelectedUser.username) || "Player";
    const targetUserId = meta.targetUserId !== undefined ? meta.targetUserId : cmSelectedUser && cmSelectedUser.id;
    cmPendingAction = {
      action,
      targetUserId: targetUserId || null,
      targetUsername: targetName,
      messageId: meta.messageId || null,
    };

    const labels = {
      warn: "Send Warning",
      mute: "Mute User",
      suspend: "Suspend Account",
      ban: "Ban Account Permanently",
      unmute: "Unmute User",
      unsuspend: "Unsuspend Account",
      unban: "Unban Account",
      delete_message: "Soft-Delete Message",
    };
    cmConfirmHeading.textContent = `${labels[action] || action}: ${targetName}${meta.messageText ? ` ("${String(meta.messageText).slice(0, 60)}")` : ""}`;
    const needsDuration = action === "mute" || action === "suspend";
    cmDurationWrap.hidden = !needsDuration;
    cmCustomMinsWrap.hidden = !needsDuration || cmDurationPreset.value !== "custom";
    cmReasonInput.value = "";
    cmConfirmBox.hidden = false;
    cmReasonInput.focus();
  }

  function showDeletedProfilePlaceholder(uname) {
    cmSelectedUser = null;
    cmUserEmpty.hidden = true;
    cmUserDetail.hidden = false;
    cmClearUserBtn.hidden = false;
    cmUserName.textContent = uname || "[deleted user]";
    cmUserRoleBadge.textContent = "role: deleted";
    cmUserStatusBadge.textContent = "deleted";
    cmUserStatusBadge.className = "admin-pill-muted";
    cmUserMuteBadge.hidden = true;
    cmUserMeta.textContent = "Account has been deleted; you can still soft-delete its orphaned messages below.";
    cmUserSelfGuard.hidden = true;
    cmUserActionsBar.querySelectorAll(".js-cm-action-btn").forEach((b) => {
      b.disabled = true;
    });
    cmBtnUnmute.hidden = true;
    cmBtnUnsuspend.hidden = true;
    cmBtnUnban.hidden = true;
    cmUserMessages.innerHTML = "";
    cmUserActionsHistory.innerHTML = "";
  }

  async function inspectModUser({ userId, username }, { silentNotFound = false } = {}) {
    if (!userId && (!username || username === "[deleted user]")) return false;
    cancelStagedModAction();
    const params = new URLSearchParams();
    if (userId) params.set("userId", userId);
    else if (username) params.set("username", username);

    try {
      const res = await apiReq(`/api/admin/mod/user?${params.toString()}`);
      cmShowRoleWarning("");
      const u = res.user;
      cmSelectedUser = u;
      cmUserEmpty.hidden = true;
      cmUserDetail.hidden = false;
      cmClearUserBtn.hidden = false;

      cmUserName.textContent = u.username;
      cmUserRoleBadge.textContent = `role: ${u.role}`;
      cmUserStatusBadge.textContent = u.account_status;
      cmUserStatusBadge.className =
        u.account_status === "banned" || u.account_status === "suspended"
          ? "admin-pill-banned"
          : u.account_status === "deactivated"
            ? "admin-pill-muted"
            : "admin-pill-ok";

      const isMuted = Boolean(u.muted_until && Date.parse(u.muted_until) > Date.now());
      cmUserMuteBadge.hidden = !isMuted;
      if (isMuted) cmUserMuteBadge.textContent = `Muted until ${formatModTime(u.muted_until)}`;

      const metaLines = [
        `Joined: <strong>${escapeHtml(formatModTime(u.created_at))}</strong> · Total chat messages: <strong>${u.message_count ?? 0}</strong>`,
      ];
      if (u.status_until) metaLines.push(`Restriction ends: <strong>${escapeHtml(formatModTime(u.status_until))}</strong>`);
      if (u.status_reason) metaLines.push(`Reason: <em>${escapeHtml(u.status_reason)}</em>`);
      cmUserMeta.innerHTML = metaLines.join("<br />");

      const selfId = adminSession && adminSession.user && adminSession.user.id;
      const isProtected = u.id === selfId || u.role === "admin";
      cmUserSelfGuard.hidden = !isProtected;
      if (isProtected) {
        cmUserSelfGuard.textContent = u.id === selfId ? "You cannot moderate your own account." : "Admins cannot take moderation actions against another admin.";
      }

      cmUserActionsBar.querySelectorAll(".js-cm-action-btn").forEach((b) => {
        b.disabled = isProtected;
      });
      cmBtnUnmute.hidden = !isMuted;
      cmBtnUnsuspend.hidden = u.account_status !== "suspended";
      cmBtnUnban.hidden = u.account_status !== "banned";

      cmUserMessages.innerHTML = "";
      const msgs = Array.isArray(res.messages) ? res.messages : [];
      if (!msgs.length) {
        cmUserMessages.innerHTML = '<div style="font-size:0.82rem;color:var(--text-muted);padding:8px;">No messages from this user.</div>';
      } else {
        msgs.forEach((m) => cmUserMessages.appendChild(renderChatMessageCard(m, { compact: true })));
      }

      cmUserActionsHistory.innerHTML = "";
      const actions = Array.isArray(res.actions) ? res.actions : [];
      if (!actions.length) {
        cmUserActionsHistory.innerHTML = '<div style="font-size:0.82rem;color:var(--text-muted);padding:8px;">No prior moderation actions recorded.</div>';
      } else {
        actions.forEach((a) => {
          const item = document.createElement("div");
          item.className = "admin-mod-msg-card";
          item.innerHTML = `
            <div class="admin-mod-msg-head">
              <span class="admin-pill-warn">${escapeHtml(a.action)}</span>
              <span style="color:var(--text-muted);">${escapeHtml(formatModTime(a.created_at))}</span>
            </div>
            <div style="font-size:0.84rem;"><strong>By:</strong> ${escapeHtml(a.admin_username || "Admin")}${a.duration ? ` · <strong>Duration:</strong> ${escapeHtml(a.duration)}` : ""}</div>
            <div style="font-size:0.84rem;margin-top:2px;"><strong>Reason:</strong> ${escapeHtml(a.reason)}</div>
          `;
          cmUserActionsHistory.appendChild(item);
        });
      }
      return true;
    } catch (err) {
      if (!silentNotFound) {
        setStatus(cmStatus, err.message || "Could not load user moderation details.", true);
      }
      return false;
    }
  }

  async function openChatModerationForUser({ userId, username }, stagedActionMeta = null) {
    switchAdminTab("chatmod");
    cmSwitchSubtab("monitor");
    if (username && cmSearchUserInput && username !== "[deleted user]") cmSearchUserInput.value = username;
    await loadChatModFeed();
    const silentNotFound = Boolean(stagedActionMeta && stagedActionMeta.action === "delete_message");
    const loaded = await inspectModUser({ userId, username }, { silentNotFound });
    if (!loaded && silentNotFound) showDeletedProfilePlaceholder(username);
    if (stagedActionMeta && stagedActionMeta.action) {
      stageModAction(stagedActionMeta.action, {
        targetUserId: userId,
        targetUsername: username,
        messageId: stagedActionMeta.messageId,
        messageText: stagedActionMeta.messageText,
      });
    }
  }

  async function loadAuditLog() {
    if (!cmAuditTbody) return;
    const params = new URLSearchParams();
    if (cmAuditActionFilter.value) params.set("action", cmAuditActionFilter.value);
    if (cmAuditTargetInput.value.trim()) params.set("prefix", cmAuditTargetInput.value.trim());
    params.set("limit", "150");
    try {
      const res = await apiReq(`/api/admin/mod/audit-log?${params.toString()}`);
      cmShowRoleWarning("");
      const logs = Array.isArray(res.logs) ? res.logs : [];
      cmAuditTbody.innerHTML = "";
      if (!logs.length) {
        cmAuditTbody.innerHTML = '<tr><td colspan="6" style="color:var(--text-muted);text-align:center;">No moderation log entries match the current filters.</td></tr>';
        return;
      }
      logs.forEach((l) => {
        const tr = document.createElement("tr");
        const expText = l.duration
          ? `${l.duration}${l.expires_at ? ` (until ${formatModTime(l.expires_at)})` : ""}`
          : "—";
        tr.innerHTML = `
          <td>${escapeHtml(formatModTime(l.created_at))}</td>
          <td><span class="admin-pill-warn">${escapeHtml(l.action)}</span></td>
          <td><strong>${escapeHtml(l.target_username)}</strong></td>
          <td>${escapeHtml(l.admin_username || "Admin")}</td>
          <td>${escapeHtml(expText)}</td>
          <td>${escapeHtml(l.reason)}${l.message_id ? `<br /><code style="font-size:0.72rem;">msg: ${escapeHtml(l.message_id)}</code>` : ""}</td>
        `;
        cmAuditTbody.appendChild(tr);
      });
    } catch (err) {
      cmShowRoleWarning(err.message || "Could not load audit log.");
    }
  }

  if (cmSubtabMonitorBtn) cmSubtabMonitorBtn.addEventListener("click", () => cmSwitchSubtab("monitor"));
  if (cmSubtabAuditBtn) cmSubtabAuditBtn.addEventListener("click", () => cmSwitchSubtab("audit"));
  if (cmRefreshBtn) {
    cmRefreshBtn.addEventListener("click", () => {
      if (cmAuditView.hidden) loadChatModFeed();
      else loadAuditLog();
      if (cmSelectedUser && cmSelectedUser.id) {
        inspectModUser({ userId: cmSelectedUser.id, username: cmSelectedUser.username });
      }
    });
  }

  if (cmBroadcastForm) {
    cmBroadcastForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = cmBroadcastInput.value.trim();
      if (!text) return;
      try {
        await apiReq("/api/admin/chat", { method: "POST", body: { text, name: "Formula Fable Admin" } });
        cmBroadcastInput.value = "";
        setStatus(cmStatus, "Global message sent.", false);
        await Promise.all([loadChatModFeed(), loadModerationData()]);
      } catch (err) {
        setStatus(cmStatus, err.message || "Could not post message.", true);
      }
    });
  }

  if (cmSearchForm) {
    cmSearchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      loadChatModFeed();
    });
  }
  document.getElementById("cm-search-reset-btn").addEventListener("click", () => {
    cmSearchUserInput.value = "";
    cmSearchKeywordInput.value = "";
    cmSearchFromInput.value = "";
    cmSearchToInput.value = "";
    cmIncludeDeletedCb.checked = true;
    loadChatModFeed();
  });

  if (cmClearUserBtn) {
    cmClearUserBtn.addEventListener("click", () => {
      cmSelectedUser = null;
      cancelStagedModAction();
      cmUserDetail.hidden = true;
      cmClearUserBtn.hidden = true;
      cmUserEmpty.hidden = false;
    });
  }

  if (cmUserActionsBar) {
    cmUserActionsBar.querySelectorAll(".js-cm-action-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!cmSelectedUser) return;
        stageModAction(btn.dataset.cmAction, {
          targetUserId: cmSelectedUser.id,
          targetUsername: cmSelectedUser.username,
        });
      });
    });
  }

  if (cmDurationPreset) {
    cmDurationPreset.addEventListener("change", () => {
      cmCustomMinsWrap.hidden = cmDurationPreset.value !== "custom";
    });
  }
  if (cmConfirmCancelBtn) cmConfirmCancelBtn.addEventListener("click", cancelStagedModAction);
  if (cmConfirmSubmitBtn) {
    cmConfirmSubmitBtn.addEventListener("click", async () => {
      if (!cmPendingAction) return;
      const reason = cmReasonInput.value.trim();
      if (!reason) {
        setStatus(cmStatus, "A moderation reason is required.", true);
        cmReasonInput.focus();
        return;
      }
      let durationMinutes = null;
      if (cmPendingAction.action === "mute" || cmPendingAction.action === "suspend") {
        durationMinutes = cmDurationPreset.value === "custom" ? Number(cmCustomMinsInput.value) : Number(cmDurationPreset.value);
        if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
          setStatus(cmStatus, "Enter a valid positive duration in minutes.", true);
          return;
        }
      }

      try {
        cmConfirmSubmitBtn.disabled = true;
        await apiReq("/api/admin/mod/action", {
          method: "POST",
          body: {
            targetUserId: cmPendingAction.targetUserId,
            action: cmPendingAction.action,
            reason,
            durationMinutes,
            messageId: cmPendingAction.messageId,
          },
        });
        const inspectedId = cmPendingAction.targetUserId;
        const inspectedName = cmPendingAction.targetUsername;
        const doneAction = cmPendingAction.action;
        cancelStagedModAction();
        setStatus(cmStatus, `Moderation action "${doneAction}" applied to ${inspectedName} and logged.`, false);
        await Promise.all([
          loadChatModFeed(),
          loadModerationData(),
          inspectedId || inspectedName ? inspectModUser({ userId: inspectedId, username: inspectedName }) : Promise.resolve(),
        ]);
      } catch (err) {
        setStatus(cmStatus, err.message || "Failed to execute moderation action.", true);
      } finally {
        cmConfirmSubmitBtn.disabled = false;
      }
    });
  }

  document.getElementById("cm-audit-apply-btn").addEventListener("click", loadAuditLog);
  document.getElementById("cm-audit-reset-btn").addEventListener("click", () => {
    cmAuditActionFilter.value = "";
    cmAuditTargetInput.value = "";
    loadAuditLog();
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
      await Promise.all([loadUsersAndAnalytics(), loadModerationData(), loadChatModFeed()]);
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
