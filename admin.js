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
    ["requireLoginForWorld3", "Require Login for World 4+"],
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
  const campaignLevelCount = WORLDS.reduce((count, world) => count + (Array.isArray(world.levels) ? world.levels.length : 0), 0);
  if (campaignLevelCount) document.getElementById("eu-complete-all-btn").textContent = `★ Complete All ${campaignLevelCount} Levels (100 pts each)`;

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
    if (path === "/api/admin/feedback/list") {
      const data = await sbRest("/rest/v1/rpc/ff_admin_feedback_list_v2", {method:"POST", body:{p_status:opts.body.status,p_category:opts.body.category,p_offset:opts.body.offset,p_limit:opts.body.limit}});
      return {ok:true,data};
    }
    if (path === "/api/admin/feedback/thread") {
      return await sbRest("/rest/v1/rpc/ff_admin_feedback_thread_v1", {method:"POST", body:{p_report_id:opts.body.id}});
    }
    if (path === "/api/admin/feedback/reply") {
      return await sbRest("/rest/v1/rpc/ff_admin_feedback_reply_v1", {method:"POST", body:{p_report_id:opts.body.id,p_reply_id:opts.body.replyId,p_message:opts.body.message}});
    }
    if (path === "/api/admin/feedback/status") {
      return await sbRest("/rest/v1/rpc/ff_admin_feedback_status_v1", {method:"POST", body:{p_id:opts.body.id,p_status:opts.body.status}});
    }
    if (path === "/api/admin/login-assistance") {
      const body={p_mode:opts.body.mode,p_query:opts.body.query};
      try {
        const data=await sbRest("/rest/v1/rpc/ff_admin_login_assistance_v2",{method:"POST",body});
        if(data?.ok){
          if(data.action_target?.account_id) {
            try {data.username_history=await sbRest("/rest/v1/rpc/ff_admin_username_history_v1",{method:"POST",body:{p_mode:body.p_mode,p_query:body.p_query}});}catch{/* old database */}

            try {data.assisted_recovery=await sbRest("/rest/v1/rpc/ff_admin_email_recovery_status_v1",{method:"POST",body:{p_user_id:data.action_target.account_id}});}catch{/* older migration: recovery not ready */}
          }
          return data;
        }
      } catch(err) {
        if(!/function.*(not find|does not exist|schema cache)|could not find.*ff_admin_login_assistance_v2/i.test(err.message||""))throw err;
      }
      // Old diagnostics remain read-only until the new migration is available.
      return sbRest("/rest/v1/rpc/ff_admin_login_assistance_v1",{method:"POST",body});
    }
    if (path === "/api/admin/login-assistance/action") {
      if(!adminSession?.accessToken || opts.body?.confirm!==true)throw new Error("Explicit administrator confirmation required.");
      const email=String(opts.body.email||"").trim(),action=String(opts.body.action||""),sessionToken=adminSession.accessToken;
      if(action==="email_recovery"){
        const r=await fetch(SUPABASE_URL+"/functions/v1/assisted-email-recovery",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+sessionToken,"Content-Type":"application/json"},body:JSON.stringify({...opts.body,operation:"propose"}),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
        const result=await r.json().catch(()=>null);
        return result||{ok:false,status:"unavailable"};
      }
      const reservation=await sbRest("/rest/v1/rpc/ff_admin_begin_login_support_v2",{method:"POST",body:{p_mode:opts.body.mode,p_query:opts.body.query,p_user_id:opts.body.accountId,p_email:email,p_action:action,p_reason:opts.body.reason,p_confirm:true}});
      if(!reservation?.ok || reservation.status==="pending")return reservation;
      if(reservation.status!=="prepared" || !/^[0-9a-f-]{36}$/i.test(reservation.request_id||"") || !["password_reset","email_verification"].includes(action))throw new Error("Invalid assistance authorization.");
      if(adminSession?.accessToken!==sessionToken)return {ok:true,status:"cancelled",auditRecorded:false};
      // This intentionally uses the same public Auth flow as a player.
      // Never pass an administrator JWT, service role, note, or account ID.
      const verify=action==="email_verification",redirect=verify?"https://rahul42252.github.io/FormulaFable/":"https://rahul42252.github.io/FormulaFable/reset-password.html";
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
      let outcome="unknown";
      try {
        const r=await fetch(SUPABASE_URL+"/auth/v1/"+(verify?"resend":"recover")+"?redirect_to="+encodeURIComponent(redirect),{
          method:"POST",headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
          body:JSON.stringify(verify?{type:"signup",email}:{email}),
          credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal
        });
        outcome=r.ok?"accepted":"rejected";
      } catch { /* an interrupted request may still have been accepted */ }
      finally {clearTimeout(timer);}
      let auditRecorded=false;
      try {
        if(adminSession?.accessToken!==sessionToken)return {ok:true,status:outcome,auditRecorded:false};
        const audit=await sbRest("/rest/v1/rpc/ff_admin_finish_login_mail_v1",{method:"POST",body:{p_request:reservation.request_id,p_result:outcome}});
        auditRecorded=audit?.ok===true;
      } catch { /* do not retry email when audit completion is unavailable */ }
      return {ok:true,status:outcome,auditRecorded};
    }
    if (path === "/api/admin/android-analytics") {
      const metrics=await sbRest("/rest/v1/rpc/ff_admin_android_analytics_v3",{method:"POST",body:{p_days:Number(opts.body?.days)===30?30:7}});
      return {ok:true,metrics};
    }
    if (path === "/api/admin/creator-analytics") {
      const body={p_days:Number(opts.body?.days)===30?30:7};
      try {
        const metrics=await sbRest("/rest/v1/rpc/ff_admin_analytics_v2",{method:"POST",body});
        if(metrics && !Array.isArray(metrics) && typeof metrics.sessions!=="undefined")return {ok:true,metrics};
      } catch(err) {
        // Only fall back when the v2 RPC has not been deployed yet.
        if(!/function.*(not find|does not exist|schema cache)|could not find.*ff_admin_analytics_v2/i.test(err.message||""))throw err;
      }
      const metrics=await sbRest("/rest/v1/rpc/ff_admin_analytics_v1",{method:"POST",body});
      return {ok:true,metrics};
    }
    if (path === "/api/admin/config-history") {
      return sbRest("/rest/v1/rpc/ff_admin_config_history_v1", { method: "POST", body: {} });
    }
    if (path === "/api/admin/config-history/preview") {
      return sbRest("/rest/v1/rpc/ff_admin_config_history_preview_v1", { method: "POST", body: { p_history_id: opts.body?.id } });
    }
    if (path === "/api/admin/config-history/restore") {
      return sbRest("/rest/v1/rpc/ff_admin_config_history_restore_v1", { method: "POST", body: { p_history_id: opts.body?.id, p_expected_updated_at: opts.body?.expectedUpdatedAt } });
    }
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
    if (path === "/api/admin/notif/meta") {
      const res = await sbRest("/rest/v1/rpc/admin_get_notification_meta", { method: "POST", body: {} });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Could not load notification meta.");
      return res;
    }
    if (path === "/api/admin/notif/settings" && opts.method === "POST") {
      const b = opts.body || {};
      const res = await sbRest("/rest/v1/rpc/admin_update_notification_settings", {
        method: "POST",
        body: { p_allowed_domains: b.allowedDomains || [], p_daily_all_limit: Number(b.dailyAllLimit) || 5 },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Could not save notification rules.");
      return res;
    }
    if (path === "/api/admin/notif/list") {
      const res = await sbRest("/rest/v1/rpc/admin_list_notifications", { method: "POST", body: { p_limit: 100 } });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Could not load sent notifications.");
      return res;
    }
    if (path === "/api/admin/notif/send" && opts.method === "POST") {
      const b = opts.body || {};
      const res = await sbRest("/rest/v1/rpc/admin_send_notification", {
        method: "POST",
        body: {
          p_type: b.type || "announcement",
          p_title: b.title || "",
          p_body: b.body || "",
          p_priority: b.priority || "normal",
          p_audience: b.audience || "all",
          p_target_user_id: b.targetUserId || null,
          p_action_type: b.actionType || null,
          p_action_label: b.actionLabel || null,
          p_action_target: b.actionTarget || null,
          p_publish_at: b.publishAt || null,
          p_expires_at: b.expiresAt || null,
        },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Failed sending notification.");
      return res;
    }
    if (path === "/api/admin/notif/recall" && opts.method === "POST") {
      const res = await sbRest("/rest/v1/rpc/admin_recall_notification", {
        method: "POST",
        body: { p_notification_id: (opts.body && opts.body.notificationId) || null },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Failed recalling notification.");
      return res;
    }
    if (path === "/api/admin/notif/resend" && opts.method === "POST") {
      const res = await sbRest("/rest/v1/rpc/admin_resend_notification", {
        method: "POST",
        body: { p_notification_id: (opts.body && opts.body.notificationId) || null },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Failed resending notification.");
      return res;
    }
    if (path.startsWith("/api/admin/notif/user")) {
      const q = new URLSearchParams(path.split("?")[1] || "");
      const res = await sbRest("/rest/v1/rpc/admin_get_user_notifications", {
        method: "POST",
        body: { p_user_id: q.get("userId") || null, p_limit: 20 },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Failed loading user notifications.");
      return res;
    }
    if (path.startsWith("/api/admin/notif/search-users")) {
      const q = new URLSearchParams(path.split("?")[1] || "");
      const rows = await sbRest("/rest/v1/rpc/search_users_by_prefix", {
        method: "POST",
        body: { prefix_query: q.get("q") || "" },
      });
      return { ok: true, users: Array.isArray(rows) ? rows : [] };
    }
    if (path === "/api/admin/shop" && method === "GET") {
      const res = await sbRest("/rest/v1/rpc/admin_list_shop_data", {
        method: "POST",
        body: {},
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Failed loading shop data.");
      return res;
    }
    if (path === "/api/admin/shop/update" && method === "POST") {
      const res = await sbRest("/rest/v1/rpc/admin_update_shop_product", {
        method: "POST",
        body: {
          p_sku: body.sku || "",
          p_price_cents: Number(body.priceCents ?? 0),
          p_compare_at_cents: body.compareAtCents == null || body.compareAtCents === "" ? null : Number(body.compareAtCents),
          p_badge: body.badge || null,
          p_checkout_url: body.checkoutUrl || null,
          p_is_active: body.isActive !== false,
        },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Failed updating product.");
      return res;
    }
    if (path === "/api/admin/shop/grant" && method === "POST") {
      const res = await sbRest("/rest/v1/rpc/admin_grant_shop_entitlement", {
        method: "POST",
        body: {
          p_target_user_id: body.targetUserId || null,
          p_product_sku: body.productSku || "",
          p_note: body.note || "Granted by Admin",
        },
      });
      if (!res || res.ok === false) throw new Error((res && res.message) || "Failed granting template access.");
      return res;
    }
    throw new Error("This operation requires the Express backend with SUPABASE_SERVICE_ROLE_KEY.");
  }

  const configHistory = window.createFormulaConfigHistory(apiReq, config => {
    cachedConfig = mergeConfig(config);
    renderConfigControls();
    renderGameStructureAnalysis();
    setStatus(globalStatus, "Configuration restored & pushed live via Realtime.", false);
  });

  function showLogin(errMsg) {
    configHistory.reset();
    window.FFAdminLoginAssistance?.reset();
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
    creatorRequest++; creatorData=null; ca("body").hidden=true;
    showLogin("");
  });

  window.FFAdminLoginAssistance?.init({apiReq,isAuthenticated:()=>Boolean(adminSession)});
  window.FFAdminFeedback?.init({apiReq, isAuthenticated: () => Boolean(adminSession)});

  // Creator-only analytics returned by an admin-guarded aggregate RPC.
  const ca = id => document.getElementById('ca-'+id);
  const caFmt = value => Number(value||0).toLocaleString();
  const caPct = (a,b) => Number(b)>0 ? Math.round(100*Number(a||0)/Number(b))+'%' : '—';
  const caNode = (tag,cls,value) => {const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e;};
  let creatorData = null, creatorRequest = 0;
  const caNames = {campaign:'Campaign',practice:'Practice mode',daily:'Daily challenge',timed:'Timed sprint',duel:'Duel played',lobby:'Multiplayer lobby',tutorial:'Tutorials',interview:'Interview practice',pro:'Pro drills',teams:'Team training',rewards:'Rewards & league',review:'Mistake review',shop:'Templates shop',friends:'Friends',leaderboard:'Leaderboard',learning_plan:'Learning plans',learning_stats:'Learning dashboard',badges:'Badges',live_chat:'Live chat',how_to_play:'How to play',itch:'itch.io',pages:'GitHub Pages',facebook:'Facebook',android:'Android app',other:'Other',phone:'Phone',tablet:'Tablet',desktop:'Desktop'};
  function caEmpty(el,message){el.replaceChildren(caNode('p','ca-muted',message));}
  function caBars(el,items,total) {
    el.replaceChildren();
    if(!items.length){caEmpty(el,'No recorded opt-in sessions yet.');return;}
    items.forEach(x=>{
      const row=caNode('div','ca-bar-row'),bar=caNode('div','ca-bar'),fill=caNode('i');
      fill.style.width=(total>0?Math.min(100,100*Number(x.sessions||0)/total):0)+'%';
      bar.append(fill);row.append(caNode('span','',caNames[x.label]||x.label),bar,caNode('b','',caFmt(x.sessions)+' · '+caPct(x.sessions,total)));el.append(row);
    });
  }
  function caRows(el,rows,empty,colCount) {
    el.replaceChildren();
    if(!rows.length){let tr=caNode('tr'),td=caNode('td','ca-muted',empty);td.colSpan=colCount;tr.append(td);el.append(tr);return;}
    rows.forEach(values=>{let tr=caNode('tr');values.forEach(value=>tr.append(caNode('td','',value)));el.append(tr);});
  }
  function caFiltered() {
    const world=Number(ca('world').value),sort=document.getElementById('cai-level-sort')?.value||'drop';
    const key=x=>sort==='miss'?Number(x.misses||0):sort==='hint'?Number(x.hints||0):sort==='rate'?(x.starts>=5?1-Number(x.solves)/Number(x.starts):0):Number(x.starts)-Number(x.solves);
    return (creatorData?.levels||[]).filter(x=>!world||x.world===world).slice().sort((a,b)=>key(b)-key(a)||b.starts-a.starts||a.world-b.world||a.level-b.level);
  }
  function caRenderLevels(){
    let entries=caFiltered();
    caRows(ca('levels'),entries.map(x=>[
      'W'+x.world+' · L'+x.level+' · '+(WORLDS[x.world-1]?.levels[x.level-1]?.title||'Challenge'),
      caFmt(x.starts),caFmt(x.solves),caFmt(Math.max(0,x.starts-x.solves)),caPct(x.solves,x.starts)+(x.starts<5?' · small sample':''),caFmt(x.misses),caFmt(x.hints)
    ]),'No challenge starts recorded for this selection.',7);
    window.FFAdminInsights?.renderFriction(entries,document.getElementById('cai-level-sort')?.value||'drop');
    ca('level-count').textContent=entries.length+' observed levels · '+(creatorData?.days||7)+' days';
    ca('export').disabled=!entries.length;
  }
  function caRender(d){
    creatorData=d;
    ca('body').hidden=false;
    const n=Number(d.sessions||0), started=Number(d.started||0), solved=Number(d.solving||0), repeat=Number(d.repeatSolving||0);
    ca('status').textContent='UTC '+d.from+' to '+d.to+' · '+(n?'Opt-in session sample, not total visits.':'No opt-in sessions recorded yet. New tracking begins after release; historical cloud progress is available below.')+(d.cappedDays?' · Collection limit reached on '+d.cappedDays+' day(s); counts are partial.':'');
    ca('kpis').replaceChildren();
    [['Opt-in sessions',n,'Recorded game launches'],['Campaign starters',started,caPct(started,n)+' of sessions'],['Sessions with a solve',solved,caPct(solved,started)+' of starters'],['Two or more solves',repeat,caPct(repeat,solved)+' of solving sessions']].forEach(([label,value,caption])=>{
      const c=caNode('article','ca-kpi');c.append(caNode('small','',label),caNode('strong','',caFmt(value)),caNode('span','',caption));ca('kpis').append(c);
    });
    caBars(ca('funnel'),[{label:'Opened game',sessions:n},{label:'Opened campaign',sessions:started},{label:'Solved ≥1 challenge',sessions:solved},{label:'Solved ≥2 challenges',sessions:repeat}],n);
    // Legacy counts describe the former World 3 gate. Never relabel them as World 4.
    const w4Opened=d.w4Started??(Array.isArray(d.worlds)?(d.worlds.find(x=>x.world===4)?.starts||0):null);
    const w4Prompt=d.w4Gated==null?'not yet reported by the analytics backend':caFmt(d.w4Gated)+' session(s)';
    ca('gate').textContent='World 4 gate interactions: '+w4Prompt+' · World 4 opened: '+(w4Opened==null?'not reported':caFmt(w4Opened)+' session(s)')+' · World 3 gate interactions (former threshold): '+caFmt(d.gated)+' session(s). Includes all selected dates and earlier app versions; groups can overlap, so this is not a signup conversion rate.';
    caBars(ca('features'),(d.features||[]).filter(x=>Object.prototype.hasOwnProperty.call(caNames,x.feature)).map(x=>({label:x.feature,sessions:x.sessions})),n);
    caBars(ca('platforms'),d.platforms||[],n);caBars(ca('devices'),d.devices||[],n);
    const daily=Array.isArray(d.daily)?d.daily:[], max=Math.max(1,...daily.map(x=>Number(x.sessions)||0));
    ca('daily').replaceChildren();daily.forEach(x=>{
      const r=caNode('div','ca-daily-row'),track=caNode('div','ca-day-track'),all=caNode('i'),ok=caNode('em');
      all.style.width=100*Number(x.sessions||0)/max+'%';ok.style.width=100*Number(x.solving||0)/max+'%';
      track.append(all,ok);r.append(caNode('span','',String(x.day).slice(5)),track,caNode('b','',caFmt(x.sessions)+' / '+caFmt(x.solving)));ca('daily').append(r);
    });
    ca('daily').append(caNode('p','ca-muted','Daily count / sessions with solve · pale bar = sessions; solid = solvers.'));
    const h=d.history||[], w1=h.find(x=>x.world===1)||{}, w2=h.find(x=>x.world===2)||{},w3=h.find(x=>x.world===3)||{},w4=h.find(x=>x.world===4)||{};
    ca('history-summary').textContent=caFmt(d.savedProfiles)+' saved profiles · '+caFmt(d.savedSolvers)+' with campaign solves · W1 completed '+caFmt(w1.completed)+' · W2 completed '+caFmt(w2.completed)+' · W3 completed '+caFmt(w3.completed)+' · W4 reached '+caFmt(w4.reached);
    caRows(ca('history'),h.map(x=>['World '+x.world+' · '+(WORLDS[x.world-1]?.title||''),caFmt(x.reached),caFmt(x.completed),caPct(x.completed,x.reached)]),'No existing registered campaign progress.',4);
    caRenderLevels();
    window.FFAdminInsights?.render(d);
  }
  async function loadCreatorAnalytics(){
    if(!adminSession)return;
    const r=++creatorRequest,days=Number(ca('days').value)===30?30:7;
    ca('refresh').disabled=true;ca('status').textContent='Loading creator analytics…';
    try {
      const res=await apiReq('/api/admin/creator-analytics',{method:'POST',body:{days}});
      if(r!==creatorRequest||!adminSession)return;
      caRender(res.metrics||{});
    }catch(err){
      if(r!==creatorRequest)return;
      ca('body').hidden=true;ca('status').textContent='Analytics unavailable: '+(err?.message||'Unable to load data')+'. Check the analytics SQL migration and your admin session.';
    }finally{if(r===creatorRequest)ca('refresh').disabled=false;}
  }
  WORLDS.forEach(w=>{const opt=caNode('option','','World '+w.worldNumber+' · '+w.title);opt.value=w.worldNumber;ca('world').append(opt);});
  ca('refresh').addEventListener('click',loadCreatorAnalytics);ca('days').addEventListener('change',loadCreatorAnalytics);ca('world').addEventListener('change',caRenderLevels);document.getElementById('cai-level-sort')?.addEventListener('change',caRenderLevels);
  ca('export').addEventListener('click',()=>{
    if(!creatorData||!adminSession)return;
    const quote=v=>'"'+String(v).replace(/"/g,'""')+'"';
    const rows=[['World','Level','Title','Starts','Solves','Not Solved','Solve Rate','Mistake Sessions','Hint Sessions'],...caFiltered().map(x=>[x.world,x.level,WORLDS[x.world-1]?.levels[x.level-1]?.title||'',x.starts,x.solves,Math.max(0,x.starts-x.solves),caPct(x.solves,x.starts),x.misses,x.hints||0])];
    const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(quote).join(',')).join('\n')],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='formula-fable-level-analytics.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });

  let androidRequest=0, androidReport=null;
  async function loadAndroidAnalytics(){
    if(!adminSession)return;
    const ticket=++androidRequest,days=Number(document.getElementById('aa-days').value)===30?30:7;
    const status=document.getElementById('aa-status'),body=document.getElementById('aa-body'),refresh=document.getElementById('aa-refresh');
    refresh.disabled=true;status.textContent='Loading Android analytics…';
    try{
      const res=await apiReq('/api/admin/android-analytics',{method:'POST',body:{days}});
      if(ticket!==androidRequest||!adminSession)return;
      androidReport=res.metrics;window.FFAndroidReport.render(androidReport);body.hidden=false;
      status.textContent='UTC '+androidReport.from+' to '+androidReport.to+' · Opt-in sample only'+(androidReport.cappedDays?' · Collection limit reached; counts are partial.':'');
    }catch(err){if(ticket===androidRequest){body.hidden=true;androidReport=null;status.textContent='Android analytics unavailable. Check the reporting migration and admin session.';document.getElementById('aa-export').disabled=true;}}
    finally{if(ticket===androidRequest)refresh.disabled=false;}
  }
  document.getElementById('aa-refresh').addEventListener('click',loadAndroidAnalytics);
  document.getElementById('aa-days').addEventListener('change',loadAndroidAnalytics);
  document.getElementById('aa-export').addEventListener('click',()=>{if(adminSession&&androidReport)window.FFAndroidReport.exportCsv();});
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
    if (target==="creator-analytics") loadCreatorAnalytics();
    if (target==="android-analytics") loadAndroidAnalytics();
    if (target==="config-history") configHistory.load();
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

  function renderAccountDate(timestamp) {
    if (!timestamp) return "—";
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "—";
    return `<time datetime="${date.toISOString()}" title="${escapeHtml(date.toLocaleString())}">${escapeHtml(date.toLocaleDateString(undefined, {day:"2-digit", month:"short", year:"numeric"}))}</time>`;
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
        <td>${doneCount} / ${campaignLevelCount} lvls (W${(Number(prog.highestUnlockedWorldIndex) || 0) + 1})</td>
        <td><strong>${totalPts}</strong></td>
        <td>🔥 ${prog.bestStreak || 0} · 📅 ${prog.dailyState ? prog.dailyState.bestDailyStreak || 0 : 0}d</td>
        <td>${renderAccountDate(u.created_at)}</td>
        <td>${u.last_sign_in_at ? renderAccountDate(u.last_sign_in_at) : "Never"}</td>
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
      parsedProg.highestUnlockedWorldIndex = Math.max(0, Math.min(WORLDS.length - 1, (Number(euHighestWorld.value) || 1) - 1));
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
    const featuredSelect = document.getElementById("cfg-we-world");
    for (const world of WORLDS.slice(8)) {
      const value = String(world.worldNumber);
      if (!featuredSelect.querySelector(`option[value="${value}"]`)) {
        featuredSelect.add(new Option(`World ${value}: ${world.title}`, value));
      }
    }
    featuredSelect.value = String(we.featuredWorldNumber ?? 0);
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
  const cmNotifView = document.getElementById("cm-view-notif");
  const cmAuditView = document.getElementById("cm-view-audit");
  const cmSubtabMonitorBtn = document.getElementById("cm-subtab-monitor-btn");
  const cmSubtabNotifBtn = document.getElementById("cm-subtab-notif-btn");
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
  const cmSendMsgOpenBtn = document.getElementById("cm-send-msg-open-btn");
  const cmDirectMsgBox = document.getElementById("cm-direct-msg-box");
  const cmDirectMsgTitle = document.getElementById("cm-direct-msg-title");
  const cmDirectMsgBody = document.getElementById("cm-direct-msg-body");
  const cmDirectMsgCancelBtn = document.getElementById("cm-direct-msg-cancel-btn");
  const cmDirectMsgSendBtn = document.getElementById("cm-direct-msg-send-btn");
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
  const cmUserNotifsHistory = document.getElementById("cm-user-notifs-history");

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
    const isNotif = view === "notif";
    const isMonitor = !isAudit && !isNotif;
    if (cmMonitorView) cmMonitorView.hidden = !isMonitor;
    if (cmNotifView) cmNotifView.hidden = !isNotif;
    if (cmAuditView) cmAuditView.hidden = !isAudit;
    if (cmSubtabMonitorBtn) {
      cmSubtabMonitorBtn.classList.toggle("btn--primary", isMonitor);
      cmSubtabMonitorBtn.classList.toggle("btn--ghost", !isMonitor);
    }
    if (cmSubtabNotifBtn) {
      cmSubtabNotifBtn.classList.toggle("btn--primary", isNotif);
      cmSubtabNotifBtn.classList.toggle("btn--ghost", !isNotif);
    }
    if (cmSubtabAuditBtn) {
      cmSubtabAuditBtn.classList.toggle("btn--primary", isAudit);
      cmSubtabAuditBtn.classList.toggle("btn--ghost", !isAudit);
    }
    if (isAudit) loadAuditLog();
    else if (isNotif) loadCmNotificationsTab();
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

      if (cmDirectMsgBox) cmDirectMsgBox.hidden = true;
      if (cmUserNotifsHistory) {
        cmUserNotifsHistory.innerHTML = '<div style="font-size:0.82rem;color:var(--text-muted);padding:8px;">Loading notifications...</div>';
        apiReq(`/api/admin/notif/user?userId=${encodeURIComponent(u.id)}`)
          .then((nRes) => {
            cmUserNotifsHistory.innerHTML = "";
            const nList = Array.isArray(nRes.notifications) ? nRes.notifications : [];
            if (!nList.length) {
              cmUserNotifsHistory.innerHTML = '<div style="font-size:0.82rem;color:var(--text-muted);padding:8px;">No recent notifications for this user.</div>';
              return;
            }
            nList.forEach((n) => {
              const card = document.createElement("div");
              card.className = "admin-mod-msg-card";
              card.innerHTML = `
                <div class="admin-mod-msg-head">
                  <strong>[${escapeHtml(n.type)}] ${escapeHtml(n.title)}</strong>
                  <span class="${n.is_read ? "admin-pill-ok" : "admin-pill-warn"}">${n.is_read ? "Read" : "Unread"}</span>
                </div>
                <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(n.audience === "all" ? "All players" : "Direct")} · ${escapeHtml(formatModTime(n.created_at))}</div>
              `;
              cmUserNotifsHistory.appendChild(card);
            });
          })
          .catch(() => {
            cmUserNotifsHistory.innerHTML = '<div style="font-size:0.82rem;color:var(--text-muted);padding:8px;">Could not load user notifications.</div>';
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
  if (cmSubtabNotifBtn) cmSubtabNotifBtn.addEventListener("click", () => cmSwitchSubtab("notif"));
  if (cmSubtabAuditBtn) cmSubtabAuditBtn.addEventListener("click", () => cmSwitchSubtab("audit"));
  if (cmRefreshBtn) {
    cmRefreshBtn.addEventListener("click", () => {
      if (cmNotifView && !cmNotifView.hidden) loadCmNotificationsTab();
      else if (cmAuditView && !cmAuditView.hidden) loadAuditLog();
      else loadChatModFeed();
      if (cmSelectedUser && cmSelectedUser.id) {
        inspectModUser({ userId: cmSelectedUser.id, username: cmSelectedUser.username });
      }
    });
  }

  if (cmSendMsgOpenBtn) {
    cmSendMsgOpenBtn.addEventListener("click", () => {
      if (!cmSelectedUser) return;
      cancelStagedModAction();
      if (cmDirectMsgTitle) cmDirectMsgTitle.value = "Message from Admin";
      if (cmDirectMsgBody) cmDirectMsgBody.value = "";
      if (cmDirectMsgBox) cmDirectMsgBox.hidden = false;
      if (cmDirectMsgBody) cmDirectMsgBody.focus();
    });
  }
  if (cmDirectMsgCancelBtn) {
    cmDirectMsgCancelBtn.addEventListener("click", () => {
      if (cmDirectMsgBox) cmDirectMsgBox.hidden = true;
    });
  }
  if (cmDirectMsgSendBtn) {
    cmDirectMsgSendBtn.addEventListener("click", async () => {
      if (!cmSelectedUser) return;
      const title = cmDirectMsgTitle ? cmDirectMsgTitle.value.trim() : "Message from Admin";
      const body = cmDirectMsgBody ? cmDirectMsgBody.value.trim() : "";
      if (!title || !body) {
        setStatus(cmStatus, "Title and message body are required.", true);
        return;
      }
      try {
        cmDirectMsgSendBtn.disabled = true;
        await apiReq("/api/admin/notif/send", {
          method: "POST",
          body: {
            type: "message",
            title,
            body,
            priority: "high",
            audience: "user",
            targetUserId: cmSelectedUser.id,
          },
        });
        if (cmDirectMsgBox) cmDirectMsgBox.hidden = true;
        setStatus(cmStatus, `Direct message sent to ${cmSelectedUser.username}.`, false);
        await inspectModUser({ userId: cmSelectedUser.id, username: cmSelectedUser.username });
      } catch (err) {
        setStatus(cmStatus, err.message || "Could not send direct message.", true);
      } finally {
        cmDirectMsgSendBtn.disabled = false;
      }
    });
  }

  // ---- Control Backend Notifications Manager Controller ----
  let cmNotifSelectedTargetUser = null;
  let cmNotifMetaCache = { daily_all_used: 0, daily_all_broadcast_limit: 5, active_player_count: 0 };
  let cmNotifPendingAllPayload = null;

  const cmNotifOfferPresetBtn = document.getElementById("cm-notif-offer-preset-btn");
  const cmNotifQuotaBar = document.getElementById("cm-notif-quota-bar");
  const cmNotifForm = document.getElementById("cm-notif-compose-form");
  const cmNotifType = document.getElementById("cm-notif-type");
  const cmNotifPriority = document.getElementById("cm-notif-priority");
  const cmNotifAudience = document.getElementById("cm-notif-audience");
  const cmNotifUserPicker = document.getElementById("cm-notif-user-picker");
  const cmNotifUserSearch = document.getElementById("cm-notif-user-search");
  const cmNotifUserFindBtn = document.getElementById("cm-notif-user-find-btn");
  const cmNotifUserMatches = document.getElementById("cm-notif-user-matches");
  const cmNotifSelectedUserPill = document.getElementById("cm-notif-selected-user-pill");
  const cmNotifTitle = document.getElementById("cm-notif-title");
  const cmNotifTitleCount = document.getElementById("cm-notif-title-count");
  const cmNotifBody = document.getElementById("cm-notif-body");
  const cmNotifBodyCount = document.getElementById("cm-notif-body-count");
  const cmNotifActionType = document.getElementById("cm-notif-action-type");
  const cmNotifActionLabelWrap = document.getElementById("cm-notif-action-label-wrap");
  const cmNotifActionLabel = document.getElementById("cm-notif-action-label");
  const cmNotifScreenWrap = document.getElementById("cm-notif-screen-wrap");
  const cmNotifScreenTarget = document.getElementById("cm-notif-screen-target");
  const cmNotifUrlWrap = document.getElementById("cm-notif-url-wrap");
  const cmNotifUrlTarget = document.getElementById("cm-notif-url-target");
  const cmNotifPublishAt = document.getElementById("cm-notif-publish-at");
  const cmNotifExpiresAt = document.getElementById("cm-notif-expires-at");
  const cmNotifPreviewRender = document.getElementById("cm-notif-preview-render");
  const cmNotifAllConfirmBox = document.getElementById("cm-notif-all-confirm-box");
  const cmNotifAllConfirmText = document.getElementById("cm-notif-all-confirm-text");
  const cmNotifAllCancelBtn = document.getElementById("cm-notif-all-cancel-btn");
  const cmNotifAllConfirmBtn = document.getElementById("cm-notif-all-confirm-btn");
  const cmNotifResetBtn = document.getElementById("cm-notif-reset-btn");
  const cmNotifSendBtn = document.getElementById("cm-notif-send-btn");
  const cmNotifAllowedDomains = document.getElementById("cm-notif-allowed-domains");
  const cmNotifDailyLimit = document.getElementById("cm-notif-daily-limit");
  const cmNotifSaveSettingsBtn = document.getElementById("cm-notif-save-settings-btn");
  const cmNotifHistoryRefreshBtn = document.getElementById("cm-notif-history-refresh-btn");
  const cmNotifHistoryList = document.getElementById("cm-notif-history-list");
  const cmNotifAuditList = document.getElementById("cm-notif-audit-list");

  function cmUpdateNotifPreview() {
    if (cmNotifTitleCount && cmNotifTitle) cmNotifTitleCount.textContent = `${cmNotifTitle.value.length} / 80`;
    if (cmNotifBodyCount && cmNotifBody) cmNotifBodyCount.textContent = `${cmNotifBody.value.length} / 500`;
    if (!cmNotifPreviewRender) return;
    const t = cmNotifType ? cmNotifType.value : "announcement";
    const icons = { announcement: "📢", offer: "🎁", message: "✉️", maintenance: "🛠️", event: "📅" };
    const titleTxt = cmNotifTitle && cmNotifTitle.value.trim() ? cmNotifTitle.value.trim() : "Notification Headline";
    const bodyTxt = cmNotifBody && cmNotifBody.value.trim() ? cmNotifBody.value.trim() : "Preview body text...";
    const actType = cmNotifActionType ? cmNotifActionType.value : "";
    const actLabel = cmNotifActionLabel && cmNotifActionLabel.value.trim() ? cmNotifActionLabel.value.trim() : actType === "open_url" ? "Open Link ↗" : "Open Screen";
    cmNotifPreviewRender.innerHTML = `
      <div><strong>${icons[t] || "🔔"} ${escapeHtml(titleTxt)}</strong>${t === "message" ? ' <span class="admin-pill-ok">Message from Admin</span>' : ""}</div>
      <div style="margin-top:4px;white-space:pre-wrap;">${escapeHtml(bodyTxt)}</div>
      ${actType ? `<div style="margin-top:6px;"><span class="admin-badge">${escapeHtml(actLabel)}</span></div>` : ""}
    `;
  }

  function cmSyncNotifActionFields() {
    const at = cmNotifActionType ? cmNotifActionType.value : "";
    if (cmNotifActionLabelWrap) cmNotifActionLabelWrap.hidden = !at;
    if (cmNotifScreenWrap) cmNotifScreenWrap.hidden = at !== "open_screen";
    if (cmNotifUrlWrap) cmNotifUrlWrap.hidden = at !== "open_url";
    cmUpdateNotifPreview();
  }

  function cmSyncNotifAudience() {
    const isUser = cmNotifAudience && cmNotifAudience.value === "user";
    if (cmNotifUserPicker) cmNotifUserPicker.hidden = !isUser;
    if (cmNotifUserMatches) cmNotifUserMatches.hidden = true;
    if (cmNotifSelectedUserPill) cmNotifSelectedUserPill.hidden = !isUser || !cmNotifSelectedTargetUser;
    if (cmNotifAllConfirmBox) cmNotifAllConfirmBox.hidden = true;
  }

  function cmResetNotifComposer() {
    if (cmNotifType) cmNotifType.value = "announcement";
    if (cmNotifPriority) cmNotifPriority.value = "normal";
    if (cmNotifAudience) cmNotifAudience.value = "all";
    if (cmNotifTitle) cmNotifTitle.value = "";
    if (cmNotifBody) cmNotifBody.value = "";
    if (cmNotifActionType) cmNotifActionType.value = "";
    if (cmNotifActionLabel) cmNotifActionLabel.value = "";
    if (cmNotifUrlTarget) cmNotifUrlTarget.value = "";
    if (cmNotifPublishAt) cmNotifPublishAt.value = "";
    if (cmNotifExpiresAt) cmNotifExpiresAt.value = "";
    cmNotifSelectedTargetUser = null;
    cmNotifPendingAllPayload = null;
    if (cmNotifAllConfirmBox) cmNotifAllConfirmBox.hidden = true;
    if (cmNotifSelectedUserPill) cmNotifSelectedUserPill.hidden = true;
    cmSyncNotifAudience();
    cmSyncNotifActionFields();
  }

  async function loadCmNotificationsTab() {
    if (!cmNotifHistoryList) return;
    try {
      const [meta, listRes] = await Promise.all([apiReq("/api/admin/notif/meta"), apiReq("/api/admin/notif/list")]);
      cmShowRoleWarning("");
      if (meta && meta.ok) {
        cmNotifMetaCache = meta;
        if (cmNotifQuotaBar) {
          cmNotifQuotaBar.textContent = `All-players broadcasts today (UTC): ${meta.daily_all_used ?? 0} / ${meta.daily_all_broadcast_limit ?? 5} · Active players: ${meta.active_player_count ?? 0}`;
        }
        if (cmNotifAllowedDomains && Array.isArray(meta.allowed_domains)) {
          cmNotifAllowedDomains.value = meta.allowed_domains.join(", ");
        }
        if (cmNotifDailyLimit) {
          cmNotifDailyLimit.value = String(meta.daily_all_broadcast_limit ?? 5);
        }
      }

      const rows = Array.isArray(listRes.notifications) ? listRes.notifications : [];
      cmNotifHistoryList.innerHTML = "";
      if (!rows.length) {
        cmNotifHistoryList.innerHTML = '<div style="font-size:0.84rem;color:var(--text-muted);padding:10px;">No notifications sent yet.</div>';
      } else {
        rows.forEach((n) => {
          const card = document.createElement("div");
          card.className = "admin-mod-msg-card";
          const stClass = n.status === "recalled" ? "admin-pill-banned" : n.status === "expired" || n.status === "scheduled" ? "admin-pill-warn" : "admin-pill-ok";
          card.innerHTML = `
            <div class="admin-mod-msg-head">
              <strong>[${escapeHtml(n.type)}] ${escapeHtml(n.title)}</strong>
              <span class="${stClass}">${escapeHtml(String(n.status || "active").toUpperCase())}</span>
            </div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:4px;">
              Audience: ${escapeHtml(n.audience === "all" ? "All players" : `@${n.target_username || "user"}`)} ·
              Read: <strong>${n.read_count ?? 0} / ${n.recipient_count ?? 0} (${n.read_pct ?? 0}%)</strong>
            </div>
            <div style="font-size:0.78rem;color:var(--text-muted);margin-bottom:6px;">
              Publish: ${escapeHtml(formatModTime(n.publish_at))}${n.expires_at ? ` · Expires: ${escapeHtml(formatModTime(n.expires_at))}` : ""}
            </div>
            <div class="admin-row-actions">
              ${n.is_active ? '<button class="btn btn--danger btn--sm js-cm-notif-recall" type="button">Recall</button>' : ""}
              <button class="btn btn--ghost btn--sm js-cm-notif-dup" type="button">Duplicate</button>
              <button class="btn btn--secondary btn--sm js-cm-notif-resend" type="button">Resend</button>
            </div>
          `;
          const recBtn = card.querySelector(".js-cm-notif-recall");
          if (recBtn) {
            recBtn.addEventListener("click", async () => {
              await apiReq("/api/admin/notif/recall", { method: "POST", body: { notificationId: n.id } });
              setStatus(cmStatus, `Recalled "${n.title}".`, false);
              loadCmNotificationsTab();
            });
          }
          card.querySelector(".js-cm-notif-dup").addEventListener("click", () => {
            if (cmNotifType) cmNotifType.value = n.type || "announcement";
            if (cmNotifPriority) cmNotifPriority.value = n.priority || "normal";
            if (cmNotifAudience) cmNotifAudience.value = n.audience === "user" ? "user" : "all";
            if (n.audience === "user" && n.target_user_id) {
              cmNotifSelectedTargetUser = { id: n.target_user_id, username: n.target_username || "Player" };
              if (cmNotifSelectedUserPill) cmNotifSelectedUserPill.textContent = `Selected user: ${cmNotifSelectedTargetUser.username}`;
            } else {
              cmNotifSelectedTargetUser = null;
            }
            if (cmNotifTitle) cmNotifTitle.value = n.title || "";
            if (cmNotifBody) cmNotifBody.value = n.body || "";
            if (cmNotifActionType) cmNotifActionType.value = n.action_type || "";
            if (cmNotifActionLabel) cmNotifActionLabel.value = n.action_label || "";
            if (n.action_type === "open_screen" && cmNotifScreenTarget) cmNotifScreenTarget.value = n.action_target || "world_map";
            if (n.action_type === "open_url" && cmNotifUrlTarget) cmNotifUrlTarget.value = n.action_target || "";
            cmSyncNotifAudience();
            cmSyncNotifActionFields();
            setStatus(cmStatus, `Duplicated "${n.title}" into composer.`, false);
          });
          card.querySelector(".js-cm-notif-resend").addEventListener("click", async () => {
            await apiReq("/api/admin/notif/resend", { method: "POST", body: { notificationId: n.id } });
            setStatus(cmStatus, `Resent "${n.title}".`, false);
            loadCmNotificationsTab();
          });
          cmNotifHistoryList.appendChild(card);
        });
      }

      if (cmNotifAuditList) {
        const audits = Array.isArray(listRes.audit_actions) ? listRes.audit_actions : [];
        cmNotifAuditList.innerHTML = "";
        if (!audits.length) {
          cmNotifAuditList.innerHTML = '<div style="font-size:0.82rem;color:var(--text-muted);padding:8px;">No notification audit actions recorded yet.</div>';
        } else {
          audits.forEach((a) => {
            const row = document.createElement("div");
            row.className = "admin-mod-msg-card";
            row.innerHTML = `
              <div class="admin-mod-msg-head">
                <span class="admin-pill-warn">${escapeHtml(a.action)}</span>
                <span style="color:var(--text-muted);">${escapeHtml(formatModTime(a.created_at))}</span>
              </div>
              <div style="font-size:0.82rem;"><strong>${escapeHtml(a.admin_username || "Admin")}</strong> → ${escapeHtml(a.target_audience === "user" ? `@${a.target_username || "user"}` : a.target_audience)}${a.details && a.details.title ? ` ("${escapeHtml(a.details.title)}")` : ""}</div>
            `;
            cmNotifAuditList.appendChild(row);
          });
        }
      }
    } catch (err) {
      cmShowRoleWarning(err.message || "Could not load notifications manager.");
    }
  }

  async function cmExecuteSendNotification(payload) {
    try {
      if (cmNotifSendBtn) cmNotifSendBtn.disabled = true;
      if (cmNotifAllConfirmBtn) cmNotifAllConfirmBtn.disabled = true;
      await apiReq("/api/admin/notif/send", { method: "POST", body: payload });
      cmResetNotifComposer();
      setStatus(cmStatus, "Notification sent and logged.", false);
      await loadCmNotificationsTab();
    } catch (err) {
      setStatus(cmStatus, err.message || "Could not send notification.", true);
    } finally {
      if (cmNotifSendBtn) cmNotifSendBtn.disabled = false;
      if (cmNotifAllConfirmBtn) cmNotifAllConfirmBtn.disabled = false;
    }
  }

  if (cmNotifOfferPresetBtn) {
    cmNotifOfferPresetBtn.addEventListener("click", () => {
      if (cmNotifType) cmNotifType.value = "offer";
      if (cmNotifActionType) cmNotifActionType.value = "open_screen";
      if (cmNotifScreenTarget) cmNotifScreenTarget.value = "shop";
      if (cmNotifActionLabel && !cmNotifActionLabel.value.trim()) cmNotifActionLabel.value = "Open Shop";
      if (cmNotifTitle && !cmNotifTitle.value.trim()) cmNotifTitle.value = "Weekend Special Offer!";
      if (cmNotifBody && !cmNotifBody.value.trim()) cmNotifBody.value = "Limited-time formula boost available now!";
      cmSyncNotifActionFields();
    });
  }
  [cmNotifType, cmNotifPriority, cmNotifTitle, cmNotifBody, cmNotifActionLabel, cmNotifExpiresAt].forEach((el) => {
    if (el) el.addEventListener("input", cmUpdateNotifPreview);
  });
  if (cmNotifAudience) cmNotifAudience.addEventListener("change", cmSyncNotifAudience);
  if (cmNotifActionType) cmNotifActionType.addEventListener("change", cmSyncNotifActionFields);
  if (cmNotifUserFindBtn) {
    cmNotifUserFindBtn.addEventListener("click", async () => {
      const q = cmNotifUserSearch ? cmNotifUserSearch.value.trim() : "";
      if (!q || !cmNotifUserMatches) return;
      const res = await apiReq(`/api/admin/notif/search-users?q=${encodeURIComponent(q)}`);
      cmNotifUserMatches.innerHTML = "";
      const list = Array.isArray(res.users) ? res.users : [];
      if (!list.length) {
        cmNotifUserMatches.hidden = false;
        cmNotifUserMatches.textContent = "No matching active usernames.";
        return;
      }
      cmNotifUserMatches.hidden = false;
      list.forEach((u) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "btn btn--ghost btn--sm";
        b.textContent = u.username;
        b.addEventListener("click", () => {
          cmNotifSelectedTargetUser = { id: u.id, username: u.username };
          if (cmNotifSelectedUserPill) {
            cmNotifSelectedUserPill.textContent = `Selected user: ${u.username}`;
            cmNotifSelectedUserPill.hidden = false;
          }
          cmNotifUserMatches.hidden = true;
        });
        cmNotifUserMatches.appendChild(b);
      });
    });
  }
  if (cmNotifResetBtn) cmNotifResetBtn.addEventListener("click", cmResetNotifComposer);
  if (cmNotifHistoryRefreshBtn) cmNotifHistoryRefreshBtn.addEventListener("click", loadCmNotificationsTab);
  if (cmNotifAllCancelBtn) {
    cmNotifAllCancelBtn.addEventListener("click", () => {
      cmNotifPendingAllPayload = null;
      if (cmNotifAllConfirmBox) cmNotifAllConfirmBox.hidden = true;
    });
  }
  if (cmNotifAllConfirmBtn) {
    cmNotifAllConfirmBtn.addEventListener("click", () => {
      if (cmNotifPendingAllPayload) cmExecuteSendNotification(cmNotifPendingAllPayload);
    });
  }
  if (cmNotifForm) {
    cmNotifForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const audience = cmNotifAudience ? cmNotifAudience.value : "all";
      if (audience === "user" && !cmNotifSelectedTargetUser) {
        setStatus(cmStatus, "Search and select a target username first.", true);
        return;
      }
      const actionType = cmNotifActionType ? cmNotifActionType.value : "";
      const actionTarget = actionType === "open_screen" ? (cmNotifScreenTarget ? cmNotifScreenTarget.value : "") : actionType === "open_url" ? (cmNotifUrlTarget ? cmNotifUrlTarget.value.trim() : "") : null;
      const payload = {
        type: cmNotifType ? cmNotifType.value : "announcement",
        title: cmNotifTitle ? cmNotifTitle.value.trim() : "",
        body: cmNotifBody ? cmNotifBody.value.trim() : "",
        priority: cmNotifPriority ? cmNotifPriority.value : "normal",
        audience,
        targetUserId: audience === "user" ? cmNotifSelectedTargetUser.id : null,
        actionType: actionType || null,
        actionLabel: actionType && cmNotifActionLabel ? cmNotifActionLabel.value.trim() || null : null,
        actionTarget,
        publishAt: cmNotifPublishAt && cmNotifPublishAt.value ? new Date(cmNotifPublishAt.value).toISOString() : null,
        expiresAt: cmNotifExpiresAt && cmNotifExpiresAt.value ? new Date(cmNotifExpiresAt.value).toISOString() : null,
      };
      if (audience === "all") {
        cmNotifPendingAllPayload = payload;
        if (cmNotifAllConfirmText) {
          cmNotifAllConfirmText.textContent = `Confirm broadcast to All active players (~${cmNotifMetaCache.active_player_count ?? "?"} accounts)? Today's broadcasts used: ${cmNotifMetaCache.daily_all_used ?? 0} / ${cmNotifMetaCache.daily_all_broadcast_limit ?? 5}.`;
        }
        if (cmNotifAllConfirmBox) cmNotifAllConfirmBox.hidden = false;
        return;
      }
      await cmExecuteSendNotification(payload);
    });
  }
  if (cmNotifSaveSettingsBtn) {
    cmNotifSaveSettingsBtn.addEventListener("click", async () => {
      try {
        const domains = String(cmNotifAllowedDomains ? cmNotifAllowedDomains.value : "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const dailyAllLimit = Number(cmNotifDailyLimit ? cmNotifDailyLimit.value : 5) || 5;
        await apiReq("/api/admin/notif/settings", { method: "POST", body: { allowedDomains: domains, dailyAllLimit } });
        setStatus(cmStatus, "Saved notification domains and broadcast limit.", false);
        await loadCmNotificationsTab();
      } catch (err) {
        setStatus(cmStatus, err.message || "Could not save notification rules.", true);
      }
    });
  }

  // Email Broadcast to all confirmed users
  const cmEmailForm = document.getElementById("cm-email-broadcast-form");
  const cmEmailSubject = document.getElementById("cm-email-subject");
  const cmEmailBody = document.getElementById("cm-email-body");
  const cmEmailCtaLabel = document.getElementById("cm-email-cta-label");
  const cmEmailCtaUrl = document.getElementById("cm-email-cta-url");
  const cmEmailPresetBtn = document.getElementById("cm-email-shop-preset-btn");
  const cmEmailSendBtn = document.getElementById("cm-email-send-btn");

  function applyShopEmailPreset() {
    if (cmEmailSubject) cmEmailSubject.value = "Formula Fable Excel Templates Shop is LIVE (+ 2 Free Workbooks Inside!)";
    if (cmEmailBody) {
      cmEmailBody.value = [
        "Hi Excel Explorer,",
        "",
        "Great news—our brand-new Formula Fable Excel Templates Shop is now LIVE inside the game!",
        "",
        "Here is everything waiting for you:",
        "- 2 FREE Forever Excel Workbooks ($0 instant download): Monthly Budget Planner & Debt Payoff Planner",
        "- 16 Individual Pro Excel Templates ($4.99-$6.99): Gantt Project Tracker, OKR/KPI Scorecard, 1-on-1 Coaching, Leave Calendar, Break-Even Model, Attendance & Payroll, Sales KPI Dashboard, Inventory Reorder, Invoice Generator, Freelancer Tax Estimator, Recipe Costing, Rental Property ROI, Net Worth Dashboard, Savings Accelerator, Event Budget, plus Student GPA Planner",
        "- 3 Role-Based Power Packs ($12.99-$17.99, save up to 50%)",
        "- The Ultimate Formula Fable Vault (All 18 Workbooks for $29.99 — save 66%)",
        "",
        "Every workbook includes real automated Excel formulas, a How-to-Use guide, and a built-in Practice tab so you can level up your skills right away.",
      ].join("\n");
    }
    if (cmEmailCtaLabel) cmEmailCtaLabel.value = "Open Excel Templates Shop";
    if (cmEmailCtaUrl) cmEmailCtaUrl.value = "https://rahul42252.github.io/FormulaFable/";
  }

  if (cmEmailBody && !cmEmailBody.value.trim()) applyShopEmailPreset();
  if (cmEmailPresetBtn) cmEmailPresetBtn.addEventListener("click", applyShopEmailPreset);

  if (cmEmailForm) {
    cmEmailForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!adminSession || !adminSession.accessToken) {
        setStatus(cmStatus, "Please sign in with a Supabase admin account to trigger broadcast emails.", true);
        return;
      }
      const subject = String(cmEmailSubject ? cmEmailSubject.value : "").trim();
      const bodyText = String(cmEmailBody ? cmEmailBody.value : "").trim();
      const ctaLabel = String(cmEmailCtaLabel ? cmEmailCtaLabel.value : "").trim();
      const ctaUrl = String(cmEmailCtaUrl ? cmEmailCtaUrl.value : "").trim();
      if (!subject || !bodyText) return;
      try {
        if (cmEmailSendBtn) cmEmailSendBtn.disabled = true;
        setStatus(cmStatus, "Sending emails to all confirmed players...", false);
        const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-broadcast-email`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${adminSession.accessToken}`,
          },
          body: JSON.stringify({ subject, body: bodyText, ctaLabel, ctaUrl }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data || data.ok === false) {
          throw new Error((data && data.error) || `HTTP ${res.status}`);
        }
        setStatus(
          cmStatus,
          `Email broadcast finished: sent ${data.sentCount ?? 0} of ${data.totalConfirmed ?? 0} confirmed accounts (${data.failedCount ?? 0} failed).`,
          Boolean(data.failedCount)
        );
      } catch (err) {
        setStatus(cmStatus, (err && err.message) || "Failed sending email broadcast.", true);
      } finally {
        if (cmEmailSendBtn) cmEmailSendBtn.disabled = false;
      }
    });
  }
  cmSyncNotifAudience();
  cmSyncNotifActionFields();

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

  // --- Shop & Excel Templates Admin ---
  const shopAdminStatus = document.getElementById("shop-admin-status");
  const shopAdminKpis = document.getElementById("shop-admin-kpis");
  const shopGrantForm = document.getElementById("shop-grant-form");
  const shopGrantUserSelect = document.getElementById("shop-grant-user-select");
  const shopGrantSkuSelect = document.getElementById("shop-grant-sku-select");
  const shopGrantNoteInput = document.getElementById("shop-grant-note");
  const shopGrantBtn = document.getElementById("shop-grant-btn");
  const shopProductsTbody = document.getElementById("shop-products-tbody");
  const shopOrdersTbody = document.getElementById("shop-orders-tbody");
  const shopEntitlementsTbody = document.getElementById("shop-entitlements-tbody");
  const shopRefreshBtn = document.getElementById("shop-admin-refresh-btn");

  function fmtCentsUsd(cents) {
    return `$${((Number(cents) || 0) / 100).toFixed(2)}`;
  }

  function populateShopGrantSelects(products) {
    if (shopGrantUserSelect) {
      const prevUser = shopGrantUserSelect.value;
      shopGrantUserSelect.innerHTML = "";
      const users = (cachedUsers || []).slice().sort((a, b) => String(a.username || "").localeCompare(String(b.username || "")));
      if (!users.length) {
        const opt = document.createElement("option");
        opt.value = "";
        opt.textContent = "No players loaded";
        shopGrantUserSelect.appendChild(opt);
      } else {
        users.forEach((u) => {
          const opt = document.createElement("option");
          opt.value = u.id;
          opt.textContent = `${u.username || "Player"} (${u.email || u.id})`;
          shopGrantUserSelect.appendChild(opt);
        });
        if (prevUser) shopGrantUserSelect.value = prevUser;
      }
    }
    if (shopGrantSkuSelect) {
      const prevSku = shopGrantSkuSelect.value;
      shopGrantSkuSelect.innerHTML = "";
      const paidList = (products || []).filter((p) => (Number(p.price_cents) || 0) > 0 || (p.kind && p.kind !== "free"));
      paidList.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = p.sku;
        const priceLabel = (Number(p.price_cents) || 0) <= 0 ? "FREE" : fmtCentsUsd(p.price_cents);
        opt.textContent = `${p.title} (${p.sku} · ${priceLabel})`;
        shopGrantSkuSelect.appendChild(opt);
      });
      if (prevSku) shopGrantSkuSelect.value = prevSku;
    }
  }

  function renderShopAdminData(data, fallbackOnly) {
    const products = Array.isArray(data && data.products) ? data.products : [];
    const orders = Array.isArray(data && data.orders) ? data.orders : [];
    const entitlements = Array.isArray(data && data.entitlements) ? data.entitlements : [];
    const metrics = (data && data.metrics) || {};

    populateShopGrantSelects(products);

    if (shopAdminKpis) {
      shopAdminKpis.innerHTML = "";
      const kpis = [
        ["Total Revenue (Paid)", fmtCentsUsd(metrics.total_revenue_cents || 0)],
        ["Paid Orders", Number(metrics.paid_orders_count || 0)],
        ["Active Unlocked Access", entitlements.length],
        ["Catalog SKUs", products.length],
      ];
      kpis.forEach(([label, val]) => {
        const d = document.createElement("div");
        d.className = "admin-kpi";
        d.innerHTML = `<div class="admin-kpi__label">${escapeHtml(label)}</div><div class="admin-kpi__value">${escapeHtml(val)}</div>`;
        shopAdminKpis.appendChild(d);
      });
    }

    if (shopProductsTbody) {
      shopProductsTbody.innerHTML = "";
      products.forEach((p) => {
        const tr = document.createElement("tr");
        const priceDollars = ((Number(p.price_cents) || 0) / 100).toFixed(2);
        const compareDollars = p.compare_at_cents != null ? ((Number(p.compare_at_cents) || 0) / 100).toFixed(2) : "";
        tr.innerHTML = `
          <td><strong>${escapeHtml(p.title || p.sku)}</strong><br><small style="color:var(--muted);">${escapeHtml(p.sku)}</small></td>
          <td>${escapeHtml(p.kind || "single")}</td>
          <td><input class="practice-input js-sp-price" type="number" min="0" step="0.01" value="${escapeHtml(priceDollars)}" style="width:82px;" /></td>
          <td><input class="practice-input js-sp-compare" type="number" min="0" step="0.01" value="${escapeHtml(compareDollars)}" placeholder="—" style="width:82px;" /></td>
          <td><input class="practice-input js-sp-badge" type="text" maxlength="28" value="${escapeHtml(p.badge || "")}" placeholder="Badge" style="width:110px;" /></td>
          <td><input class="practice-input js-sp-url" type="url" value="${escapeHtml(p.checkout_url || "")}" placeholder="https://buy.stripe.com/..." style="width:200px;" /></td>
          <td style="text-align:center;"><input class="js-sp-active" type="checkbox" ${p.is_active !== false ? "checked" : ""} /></td>
          <td><button class="btn btn--primary btn--sm js-sp-save" type="button"${fallbackOnly ? " disabled" : ""}>Save</button></td>
        `;
        const saveBtn = tr.querySelector(".js-sp-save");
        if (saveBtn) {
          saveBtn.addEventListener("click", async () => {
            const priceVal = Number(tr.querySelector(".js-sp-price").value);
            const compareRaw = tr.querySelector(".js-sp-compare").value.trim();
            const compareCents = compareRaw === "" ? null : Math.round(Number(compareRaw) * 100);
            const badge = tr.querySelector(".js-sp-badge").value.trim();
            const checkoutUrl = tr.querySelector(".js-sp-url").value.trim();
            const isActive = tr.querySelector(".js-sp-active").checked;
            try {
              saveBtn.disabled = true;
              await apiReq("/api/admin/shop/update", {
                method: "POST",
                body: {
                  sku: p.sku,
                  priceCents: Math.max(0, Math.round((Number.isFinite(priceVal) ? priceVal : 0) * 100)),
                  compareAtCents: compareCents,
                  badge: badge || null,
                  checkoutUrl: checkoutUrl || null,
                  isActive,
                },
              });
              setStatus(shopAdminStatus, `Saved "${p.title || p.sku}" pricing & checkout settings.`, false);
              await loadShopAdminData();
            } catch (err) {
              setStatus(shopAdminStatus, err.message || "Could not update shop product.", true);
            } finally {
              saveBtn.disabled = false;
            }
          });
        }
        shopProductsTbody.appendChild(tr);
      });
    }

    if (shopOrdersTbody) {
      shopOrdersTbody.innerHTML = "";
      if (!orders.length) {
        shopOrdersTbody.innerHTML = `<tr><td colspan="5" style="color:var(--muted);">No orders recorded yet.</td></tr>`;
      } else {
        orders.forEach((o) => {
          const tr = document.createElement("tr");
          const who = o.username ? `${o.username} (${o.email || ""})` : (o.email || o.user_id || "Guest");
          const pill = o.status === "paid" ? '<span class="admin-pill-ok">paid</span>' : `<span class="admin-pill-banned" style="background:#fef3c7;color:#92400e;">${escapeHtml(o.status || "pending")}</span>`;
          tr.innerHTML = `
            <td>${o.created_at ? escapeHtml(new Date(o.created_at).toLocaleString()) : "—"}</td>
            <td>${escapeHtml(who)}</td>
            <td><strong>${escapeHtml(o.product_sku)}</strong></td>
            <td>${escapeHtml(fmtCentsUsd(o.amount_cents))}</td>
            <td>${pill}</td>
          `;
          shopOrdersTbody.appendChild(tr);
        });
      }
    }

    if (shopEntitlementsTbody) {
      shopEntitlementsTbody.innerHTML = "";
      if (!entitlements.length) {
        shopEntitlementsTbody.innerHTML = `<tr><td colspan="4" style="color:var(--muted);">No unlocked entitlements yet.</td></tr>`;
      } else {
        entitlements.forEach((e) => {
          const tr = document.createElement("tr");
          tr.innerHTML = `
            <td>${e.created_at ? escapeHtml(new Date(e.created_at).toLocaleString()) : "—"}</td>
            <td><strong>${escapeHtml(e.username || e.user_id || "User")}</strong></td>
            <td>${escapeHtml(e.product_sku)}</td>
            <td>${escapeHtml(e.note || "—")}</td>
          `;
          shopEntitlementsTbody.appendChild(tr);
        });
      }
    }
  }

  async function loadShopAdminData() {
    if (!shopProductsTbody) return;
    try {
      const res = await apiReq("/api/admin/shop");
      setStatus(shopAdminStatus, "", false);
      renderShopAdminData(res, false);
    } catch (err) {
      const catList = Array.isArray(window.FORMULA_FABLE_TEMPLATES_CATALOG) ? window.FORMULA_FABLE_TEMPLATES_CATALOG : [];
      const fallbackProducts = catList.map((item) => ({
        sku: item.sku,
        kind: item.kind || "single",
        title: item.title,
        price_cents: item.price_cents,
        compare_at_cents: item.compare_at_cents,
        badge: item.badge || "",
        checkout_url: "",
        is_active: true,
      }));
      renderShopAdminData({ products: fallbackProducts, orders: [], entitlements: [], metrics: {} }, true);
      setStatus(
        shopAdminStatus,
        `Shop backend preview mode (${err && err.message ? err.message : "run supabase-shop.sql in Supabase SQL Editor to enable live editing & orders"}).`,
        true
      );
    }
  }

  if (shopRefreshBtn) {
    shopRefreshBtn.addEventListener("click", loadShopAdminData);
  }
  if (shopGrantForm) {
    shopGrantForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const targetUserId = shopGrantUserSelect ? shopGrantUserSelect.value : "";
      const productSku = shopGrantSkuSelect ? shopGrantSkuSelect.value : "";
      const note = shopGrantNoteInput ? shopGrantNoteInput.value.trim() : "Granted by Admin";
      if (!targetUserId || !productSku) {
        setStatus(shopAdminStatus, "Choose both a player and a product SKU first.", true);
        return;
      }
      try {
        if (shopGrantBtn) shopGrantBtn.disabled = true;
        await apiReq("/api/admin/shop/grant", {
          method: "POST",
          body: { targetUserId, productSku, note: note || "Granted by Admin" },
        });
        setStatus(shopAdminStatus, `Unlocked "${productSku}" for player and notified them.`, false);
        await loadShopAdminData();
      } catch (err) {
        setStatus(shopAdminStatus, err.message || "Failed unlocking product.", true);
      } finally {
        if (shopGrantBtn) shopGrantBtn.disabled = false;
      }
    });
  }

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
      await loadShopAdminData();
    } catch (err) {
      setStatus(globalStatus, err.message || "Failed loading backend data. Ensure supabase-backend-admin.sql is applied.", true);
    }
  }

  refreshAllBtn.addEventListener("click", () => {if(!document.getElementById("tab-config-history").hidden)configHistory.load();});
  refreshAllBtn.addEventListener("click", () => {loadAllData(); if(!document.getElementById("tab-creator-analytics").hidden)loadCreatorAnalytics(); if(!document.getElementById("tab-android-analytics").hidden)loadAndroidAnalytics();});

  window.FormulaFableAdminHealth?.init({ supabaseUrl: SUPABASE_URL, apiKey: SUPABASE_ANON_KEY });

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
