(function (global) {
  const SUPABASE_URL = "https://tcxnzzggcytocposhvje.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_CLAE0Il0hd0KGSdhDniBVQ_C6jn9F9i";
  const PLAYER_ID_KEY = "formula_quest_player_id_v1";
  const SESSION_KEY = "formula_quest_sb_session_v1";

  let session = loadSession();

  function isConfigured() {
    return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  }

  function baseUrl() {
    return SUPABASE_URL.replace(/\/+$/, "");
  }

  function loadSession() {
    try {
      const raw = global.localStorage.getItem(SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.access_token && parsed.user ? parsed : null;
    } catch {
      return null;
    }
  }

  function saveSession(nextSession) {
    session = nextSession;
    try {
      if (nextSession) {
        global.localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
      } else {
        global.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  function getCurrentUser() {
    return session && session.user ? session.user : null;
  }

  function getPlayerId() {
    const user = getCurrentUser();
    if (user && user.id) return user.id;
    try {
      let id = global.localStorage.getItem(PLAYER_ID_KEY);
      if (!id) {
        id = `fq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        global.localStorage.setItem(PLAYER_ID_KEY, id);
      }
      return id;
    } catch {
      return `fq-${Date.now().toString(36)}`;
    }
  }

  function headers(extra = {}) {
    const token = session && session.access_token ? session.access_token : SUPABASE_ANON_KEY;
    return {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  function getAppBaseUrl() {
    if (!global.location || !/^https?:$/i.test(global.location.protocol)) return undefined;
    let pathname = global.location.pathname || "/";
    if (pathname.endsWith("/index.html")) {
      pathname = pathname.slice(0, -"index.html".length);
    } else if (pathname.endsWith("/reset-password.html")) {
      pathname = pathname.slice(0, -"reset-password.html".length);
    } else if (/\/reset-password\/?$/.test(pathname)) {
      pathname = pathname.replace(/\/reset-password\/?$/, "/");
    } else if (!pathname.endsWith("/")) {
      pathname = `${pathname}/`;
    }
    return `${global.location.origin}${pathname}`;
  }

  async function signUp(email, password, displayName) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    try {
      const cleanName = String(displayName || "").trim() || "Excel Explorer";
      const appBase = getAppBaseUrl();
      const url = appBase
        ? `${baseUrl()}/auth/v1/signup?redirect_to=${encodeURIComponent(appBase)}`
        : `${baseUrl()}/auth/v1/signup`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: String(email || "").trim(),
          password: String(password || ""),
          data: { full_name: cleanName },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: data.msg || data.error_description || data.error || "Sign up failed." };
      }
      if (data.access_token && data.user) {
        saveSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
        return { ok: true, user: data.user };
      }
      return {
        ok: true,
        needsEmailConfirm: true,
        message: "Account created! Check your email to confirm, then log in.",
      };
    } catch {
      return { ok: false, message: "Network error during sign up." };
    }
  }

  async function signIn(email, password) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    try {
      const res = await fetch(`${baseUrl()}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: String(email || "").trim(),
          password: String(password || ""),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token || !data.user) {
        return { ok: false, message: data.error_description || data.msg || "Invalid email or password." };
      }
      saveSession({ access_token: data.access_token, refresh_token: data.refresh_token, user: data.user });
      return { ok: true, user: data.user };
    } catch {
      return { ok: false, message: "Network error during login." };
    }
  }

  async function resetPassword(email) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    const cleanEmail = String(email || "").trim();
    if (!cleanEmail) return { ok: false, message: "Enter your email address first." };
    try {
      const appBase = getAppBaseUrl();
      const redirectTo = appBase ? `${appBase}reset-password.html` : undefined;
      const url = redirectTo
        ? `${baseUrl()}/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`
        : `${baseUrl()}/auth/v1/recover`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: cleanEmail }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        return { ok: false, message: data.msg || data.error_description || "Could not send reset email." };
      }
      return { ok: true, message: "Password reset link sent! Check your email." };
    } catch {
      return { ok: false, message: "Network error sending reset email." };
    }
  }

  async function fetchUser(accessToken) {
    if (!isConfigured() || !accessToken) return null;
    try {
      const res = await fetch(`${baseUrl()}/auth/v1/user`, {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${accessToken}`,
        },
      });
      if (!res.ok) return null;
      const user = await res.json().catch(() => null);
      return user && user.id ? user : null;
    } catch {
      return null;
    }
  }

  async function updatePassword(newPassword, overrideToken, overrideRefreshToken) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    const password = String(newPassword || "");
    if (password.length < 6) {
      return { ok: false, message: "Password must be at least 6 characters long." };
    }
    const token = overrideToken || (session && session.access_token);
    if (!token) {
      return {
        ok: false,
        needsNewLink: true,
        message: "Reset session missing or expired. Please request a new reset link.",
      };
    }
    try {
      const res = await fetch(`${baseUrl()}/auth/v1/user`, {
        method: "PUT",
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          needsNewLink: res.status === 401 || res.status === 403,
          message: data.msg || data.error_description || data.error || "Could not update password.",
        };
      }
      if (data && data.id) {
        saveSession({
          access_token: token,
          refresh_token: overrideRefreshToken || (session && session.refresh_token) || null,
          user: data,
        });
      }
      return {
        ok: true,
        user: data,
        message: "Password updated! You are now signed in.",
      };
    } catch {
      return { ok: false, message: "Network error updating password." };
    }
  }

  async function updateDisplayName(displayName) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    if (!session || !session.access_token) {
      return { ok: false, message: "Log in first to save your display name." };
    }
    const cleanName = String(displayName || "").trim().slice(0, 28) || "Excel Explorer";
    try {
      const res = await fetch(`${baseUrl()}/auth/v1/user`, {
        method: "PUT",
        headers: headers(),
        body: JSON.stringify({ data: { full_name: cleanName } }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          ok: false,
          message: data.msg || data.error_description || data.error || "Could not update profile name.",
        };
      }
      if (data && data.id) {
        saveSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token || null,
          user: data,
        });
      }
      return { ok: true, user: data, name: cleanName, message: "Display name saved!" };
    } catch {
      return { ok: false, message: "Network error saving profile." };
    }
  }

  async function consumeAuthCallbackFromUrl() {
    if (!isConfigured() || !global.location) return null;
    const rawHash = global.location.hash ? global.location.hash.replace(/^#/, "") : "";
    const rawSearch = global.location.search ? global.location.search.replace(/^\?/, "") : "";
    const hashParams = new URLSearchParams(rawHash);
    const searchParams = new URLSearchParams(rawSearch);

    const errDesc =
      hashParams.get("error_description") ||
      searchParams.get("error_description") ||
      hashParams.get("error") ||
      searchParams.get("error");
    const type = hashParams.get("type") || searchParams.get("type") || "";

    const cleanUrl = () => {
      try {
        if (global.history && typeof global.history.replaceState === "function") {
          const pathOnly = global.location.pathname || "/";
          global.history.replaceState(null, "", pathOnly);
        }
      } catch {
        // Ignore history errors
      }
    };

    if (errDesc) {
      cleanUrl();
      const readable = String(errDesc).replace(/\+/g, " ");
      const isRecoveryErr =
        type === "recovery" ||
        (global.location.pathname && global.location.pathname.indexOf("reset-password") !== -1);
      return {
        kind: isRecoveryErr ? "recovery_error" : "auth_error",
        message: `${readable}. Please request a new password reset link.`,
      };
    }

    let accessToken = hashParams.get("access_token") || "";
    let refreshToken = hashParams.get("refresh_token") || null;
    let verifiedUser = null;

    const tokenHash = searchParams.get("token_hash") || searchParams.get("token") || "";
    if (!accessToken && tokenHash && type) {
      try {
        const res = await fetch(`${baseUrl()}/auth/v1/verify`, {
          method: "POST",
          headers: {
            apikey: SUPABASE_ANON_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ token_hash: tokenHash, type }),
        });
        const data = await res.json().catch(() => ({}));
        cleanUrl();
        if (!res.ok || !data.access_token) {
          return {
            kind: type === "recovery" ? "recovery_error" : "auth_error",
            message:
              (data && (data.msg || data.error_description || data.error)) ||
              "This link is invalid or has expired. Please request a new one.",
          };
        }
        accessToken = data.access_token;
        refreshToken = data.refresh_token || null;
        verifiedUser = data.user || null;
      } catch {
        cleanUrl();
        return {
          kind: type === "recovery" ? "recovery_error" : "auth_error",
          message: "Network error verifying your email link.",
        };
      }
    }

    if (!accessToken) return null;

    cleanUrl();
    const user = verifiedUser || (await fetchUser(accessToken));
    if (!user) {
      return {
        kind: type === "recovery" ? "recovery_error" : "auth_error",
        message: "This link is invalid or has expired. Please request a new one.",
      };
    }

    if (type !== "recovery") {
      saveSession({
        access_token: accessToken,
        refresh_token: refreshToken,
        user,
      });
    }

    return {
      kind: type || "auth",
      user,
      accessToken,
      refreshToken,
    };
  }

  async function signOut() {
    if (session && session.access_token) {
      try {
        await fetch(`${baseUrl()}/auth/v1/logout`, {
          method: "POST",
          headers: headers(),
        });
      } catch {
        // Ignore logout network errors
      }
    }
    saveSession(null);
  }

  async function saveCloudProgress(progressData) {
    const user = getCurrentUser();
    if (!isConfigured() || !user) return false;
    try {
      const res = await fetch(`${baseUrl()}/rest/v1/player_progress`, {
        method: "POST",
        headers: headers({ Prefer: "resolution=merge-duplicates" }),
        body: JSON.stringify({
          user_id: user.id,
          player_name: String(progressData.playerName || "Excel Explorer").slice(0, 28),
          progress: progressData,
          updated_at: new Date().toISOString(),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function loadCloudProgress() {
    const user = getCurrentUser();
    if (!isConfigured() || !user) return null;
    try {
      const res = await fetch(
        `${baseUrl()}/rest/v1/player_progress?user_id=eq.${encodeURIComponent(user.id)}&select=*`,
        { headers: headers() }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      return Array.isArray(rows) && rows[0] ? rows[0] : null;
    } catch {
      return null;
    }
  }

  async function fetchTopScores(filter = "all") {
    if (!isConfigured()) return null;
    const user = getCurrentUser();
    if (filter === "mine" && (!user || !user.id)) {
      return [];
    }
    try {
      let url = `${baseUrl()}/rest/v1/leaderboard?select=id,player_id,name,mode,score,time_sec,streak,created_at&order=score.desc,time_sec.asc.nullslast&limit=50`;
      if (filter === "timed") {
        url += `&mode=eq.${encodeURIComponent("Timed Mode")}`;
      } else if (filter === "campaign") {
        url += `&mode=eq.${encodeURIComponent("Campaign")}`;
      } else if (filter === "mine") {
        url += `&player_id=eq.${encodeURIComponent(user.id)}`;
      }
      const res = await fetch(url, { headers: headers() });
      if (!res.ok) return null;
      const rows = await res.json();
      const myId = user && user.id ? user.id : null;
      return Array.isArray(rows)
        ? rows
            .filter((r) => {
              const pid = String(r && r.player_id ? r.player_id : "");
              const rid = String(r && r.id ? r.id : "");
              return Boolean(pid) && !pid.startsWith("fq-") && !rid.startsWith("fq-");
            })
            .slice(0, 25)
            .map((r) => ({
              id: r.id,
              name: r.name || "Excel Explorer",
              mode: r.mode || "Campaign",
              score: Number(r.score) || 0,
              timeSec: typeof r.time_sec === "number" ? r.time_sec : null,
              streak: Number(r.streak) || 0,
              isUser: Boolean(myId && r.player_id === myId),
            }))
        : null;
    } catch {
      return null;
    }
  }

  async function submitScore(entry) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id) return false;
    try {
      const playerId = user.id;
      const isCampaign = entry.mode === "Campaign";
      const rowId = isCampaign
        ? `${playerId}-campaign`
        : `${playerId}-timed-${Date.now().toString(36)}`;

      const res = await fetch(`${baseUrl()}/rest/v1/leaderboard`, {
        method: "POST",
        headers: headers({ Prefer: "resolution=merge-duplicates" }),
        body: JSON.stringify({
          id: rowId,
          player_id: playerId,
          name: String(entry.name || "Excel Explorer").slice(0, 28),
          mode: entry.mode,
          score: Number(entry.score) || 0,
          time_sec: typeof entry.timeSec === "number" ? entry.timeSec : null,
          streak: Number(entry.streak) || 0,
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function fetchTodayGlobalChat() {
    if (!isConfigured()) return null;
    try {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const startIso = startOfDay.toISOString();
      const url = `${baseUrl()}/rest/v1/global_chat_messages?select=id,tab_id,name,text,created_at&created_at=gte.${encodeURIComponent(startIso)}&order=created_at.asc&limit=100`;
      const res = await fetch(url, { headers: headers() });
      if (!res.ok) return null;
      const rows = await res.json();
      return Array.isArray(rows)
        ? rows.map((r) => ({
            id: r.id,
            tabId: r.tab_id || "",
            name: r.name || "Player",
            text: r.text || "",
            ts: r.created_at ? Date.parse(r.created_at) || Date.now() : Date.now(),
          }))
        : null;
    } catch {
      return null;
    }
  }

  async function saveGlobalChatMessage(msg) {
    if (!isConfigured() || !msg || !msg.text) return false;
    const user = getCurrentUser();
    try {
      const res = await fetch(`${baseUrl()}/rest/v1/global_chat_messages`, {
        method: "POST",
        headers: headers({ Prefer: "resolution=ignore-duplicates" }),
        body: JSON.stringify({
          id: String(msg.id || `${msg.tabId || "tab"}-${msg.ts || Date.now()}`),
          tab_id: String(msg.tabId || "").slice(0, 48),
          user_id: user && user.id ? user.id : null,
          name: String(msg.name || "Player").slice(0, 28),
          text: String(msg.text || "").slice(0, 240),
          created_at: new Date(msg.ts || Date.now()).toISOString(),
        }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  global.FormulaQuestCloudLB = {
    isConfigured,
    getPlayerId,
    getCurrentUser,
    signUp,
    signIn,
    resetPassword,
    updatePassword,
    updateDisplayName,
    consumeAuthCallbackFromUrl,
    signOut,
    saveCloudProgress,
    loadCloudProgress,
    fetchTopScores,
    submitScore,
    fetchTodayGlobalChat,
    saveGlobalChatMessage,
  };
})(window);
