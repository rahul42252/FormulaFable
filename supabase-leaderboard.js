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

  async function signUp(email, password, displayName) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    try {
      const cleanName = String(displayName || "").trim() || "Excel Explorer";
      const res = await fetch(`${baseUrl()}/auth/v1/signup`, {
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
      const res = await fetch(`${baseUrl()}/auth/v1/recover`, {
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
    try {
      let url = `${baseUrl()}/rest/v1/leaderboard?select=id,player_id,name,mode,score,time_sec,streak,created_at&order=score.desc,time_sec.asc.nullslast&limit=25`;
      if (filter === "timed") {
        url += `&mode=eq.${encodeURIComponent("Timed Mode")}`;
      } else if (filter === "campaign") {
        url += `&mode=eq.${encodeURIComponent("Campaign")}`;
      } else if (filter === "mine") {
        url += `&player_id=eq.${encodeURIComponent(getPlayerId())}`;
      }
      const res = await fetch(url, { headers: headers() });
      if (!res.ok) return null;
      const rows = await res.json();
      const myId = getPlayerId();
      return Array.isArray(rows)
        ? rows.map((r) => ({
            id: r.id,
            name: r.name || "Excel Explorer",
            mode: r.mode || "Campaign",
            score: Number(r.score) || 0,
            timeSec: typeof r.time_sec === "number" ? r.time_sec : null,
            streak: Number(r.streak) || 0,
            isUser: r.player_id === myId,
          }))
        : null;
    } catch {
      return null;
    }
  }

  async function submitScore(entry) {
    if (!isConfigured()) return false;
    try {
      const playerId = getPlayerId();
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

  global.FormulaQuestCloudLB = {
    isConfigured,
    getPlayerId,
    getCurrentUser,
    signUp,
    signIn,
    resetPassword,
    signOut,
    saveCloudProgress,
    loadCloudProgress,
    fetchTopScores,
    submitScore,
  };
})(window);
