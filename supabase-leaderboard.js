(function (global) {
  // Paste your Supabase Project URL and public anon key from Project Settings -> API
  const SUPABASE_URL = "https://tcxnzzggcytocposhvje.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_CLAE0Il0hd0KGSdhDniBVQ_C6jn9F9i";
  const PLAYER_ID_KEY = "formula_quest_player_id_v1";

  function isConfigured() {
    return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  }

  function getPlayerId() {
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
    return {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
      ...extra,
    };
  }

  async function fetchTopScores(filter = "all") {
    if (!isConfigured()) return null;
    try {
      const base = SUPABASE_URL.replace(/\/+$/, "");
      let url = `${base}/rest/v1/leaderboard?select=id,player_id,name,mode,score,time_sec,streak,created_at&order=score.desc,time_sec.asc.nullslast&limit=25`;
      if (filter === "timed") {
        url += `&mode=eq.${encodeURIComponent("Timed Mode")}`;
      } else if (filter === "campaign") {
        url += `&mode=eq.${encodeURIComponent("Campaign")}`;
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
      const base = SUPABASE_URL.replace(/\/+$/, "");
      const playerId = getPlayerId();
      const isCampaign = entry.mode === "Campaign";
      const rowId = isCampaign
        ? `${playerId}-campaign`
        : `${playerId}-timed-${Date.now().toString(36)}`;

      const res = await fetch(`${base}/rest/v1/leaderboard`, {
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
    fetchTopScores,
    submitScore,
  };
})(window);
