(function (global) {
  // ============================================================================
  // SUPABASE PUBLIC CONFIG (Single Source of Truth — Public Anon Key ONLY!)
  // Never place any service_role key in any client file.
  // ============================================================================
  const SUPABASE_CONFIG = (global.FORMULA_FABLE_SUPABASE = global.FORMULA_FABLE_SUPABASE || {
    url: "https://tcxnzzggcytocposhvje.supabase.co",
    anonKey: "sb_publishable_CLAE0Il0hd0KGSdhDniBVQ_C6jn9F9i",
  });
  const SUPABASE_URL = SUPABASE_CONFIG.url;
  const SUPABASE_ANON_KEY = SUPABASE_CONFIG.anonKey;
  const PLAYER_ID_KEY = "formula_quest_player_id_v1";
  const SESSION_KEY = "formula_quest_sb_session_v1";

  let session = loadSession();
  let activeRefreshPromise = null;

  function isConfigured() {
    return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
  }

  function getJwtExpirySec(token) {
    try {
      const parts = String(token || "").split(".");
      if (parts.length !== 3) return null;
      const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
      if (typeof global.atob !== "function") return null;
      const decoded = JSON.parse(global.atob(padded));
      return typeof decoded.exp === "number" ? decoded.exp : null;
    } catch {
      return null;
    }
  }

  function isTokenExpiredOrExpiring(token) {
    const exp = getJwtExpirySec(token);
    if (!exp) return false;
    return exp * 1000 <= Date.now() + 60 * 1000;
  }

  async function refreshSession() {
    if (activeRefreshPromise) return activeRefreshPromise;
    if (!isConfigured() || !session || !session.refresh_token) {
      return { ok: false, expired: true, message: "Your login session expired. Please log out and log in again." };
    }
    activeRefreshPromise = (async () => {
      try {
        const res = await fetch(`${baseUrl()}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST",
          headers: {
            apikey: SUPABASE_ANON_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ refresh_token: session.refresh_token }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token || !data.user) {
          return {
            ok: false,
            expired: true,
            message: "Your login session expired. Please log out and log in again.",
          };
        }
        saveSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token || session.refresh_token,
          user: data.user,
        });
        if (global.FormulaFableRealtime && global.FormulaFableRealtime.setAuthAccessToken) {
          global.FormulaFableRealtime.setAuthAccessToken(data.access_token);
        }
        return { ok: true, access_token: data.access_token, user: data.user };
      } catch {
        return { ok: false, message: "Network error refreshing session." };
      } finally {
        activeRefreshPromise = null;
      }
    })();
    return activeRefreshPromise;
  }

  async function ensureFreshSession() {
    if (!session || !session.access_token) return false;
    if (!isTokenExpiredOrExpiring(session.access_token)) return true;
    const res = await refreshSession();
    return Boolean(res && res.ok);
  }

  async function authedFetch(url, options = {}) {
    await ensureFreshSession();
    const extra = options.extraHeaders || {};
    const makeInit = () => {
      const init = {
        method: options.method || "GET",
        headers: headers(extra),
        cache: options.cache || "no-store",
      };
      if (options.keepalive) init.keepalive = true;
      if (options.body !== undefined) init.body = options.body;
      return init;
    };
    let res = await fetch(url, makeInit());
    if (res.status === 401 && session && session.refresh_token) {
      const refreshed = await refreshSession();
      if (refreshed && refreshed.ok) {
        res = await fetch(url, makeInit());
      }
    }
    return res;
  }

  function friendlyApiError(res, data, fallback) {
    if (res && res.status === 401) {
      return "Your login session expired. Please log out and log in again.";
    }
    return (data && (data.message || data.msg || data.error_description)) || fallback;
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

  function getAccessToken() {
    return session && session.access_token ? session.access_token : null;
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

  const PUBLIC_APP_URL = "https://rahul42252.github.io/FormulaFable/";

  function getAppBaseUrl() {
    if (!global.location || !/^https?:$/i.test(global.location.protocol)) {
      return PUBLIC_APP_URL;
    }
    const host = String(global.location.hostname || "").toLowerCase();
    // itch.io serves HTML5 games inside ephemeral per-build CDN iframes (*.itch.zone / hwcdn.net);
    // always use the permanent public URL for email confirmation & password reset redirects.
    if (
      host.endsWith(".itch.zone") ||
      host === "itch.zone" ||
      host.endsWith(".hwcdn.net") ||
      host.endsWith(".itch.io") ||
      host === "itch.io"
    ) {
      return PUBLIC_APP_URL;
    }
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
        if (global.FormulaFableRealtime && global.FormulaFableRealtime.setAuthAccessToken) {
          global.FormulaFableRealtime.setAuthAccessToken(data.access_token);
        }
        await ensureOwnProfile(cleanName);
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
      if (global.FormulaFableRealtime && global.FormulaFableRealtime.setAuthAccessToken) {
        global.FormulaFableRealtime.setAuthAccessToken(data.access_token);
      }
      const metaName =
        (data.user.user_metadata && data.user.user_metadata.full_name) || "";
      await ensureOwnProfile(metaName);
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

  // The currently signed-in player must reauthenticate with their own password.
  // Normal Supabase Auth email-change verification is used; never write auth.users
  // or use an administrator credential. The new address is not considered active
  // until Auth confirms the change. Temporary reauth tokens are not persisted.
  async function requestOwnEmailChange(newEmail, currentPassword) {
    const owner = getCurrentUser();
    const next = String(newEmail || "").trim();
    const password = String(currentPassword || "");
    if (!isConfigured() || !owner?.id || !owner.email || !getAccessToken()) return {ok:false,message:"Sign in to change your email."};
    if (next.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(next)) return {ok:false,message:"Enter a valid new email address."};
    if (next.toLowerCase() === owner.email.toLowerCase()) return {ok:false,message:"This is already your account email."};
    if (!password) return {ok:false,message:"Enter your current password to verify ownership."};
    try {
      const auth = await fetch(baseUrl()+"/auth/v1/token?grant_type=password", {
        method:"POST", headers:{apikey:SUPABASE_ANON_KEY,"Content-Type":"application/json"},
        body:JSON.stringify({email:owner.email,password})
      });
      const fresh = await auth.json().catch(()=>null);
      if (!auth.ok || !fresh?.access_token || fresh?.user?.id !== owner.id || getCurrentUser()?.id!==owner.id) {
        return {ok:false,message:auth.status===429?"Too many requests. Please wait and try again.":"Could not verify your current password. Sign in again or use Forgot password."};
      }
      // Canonical allowed web destination works for itch.io and the native app.
      const res = await fetch(baseUrl()+"/auth/v1/user?redirect_to="+encodeURIComponent(PUBLIC_APP_URL), {
        method:"PUT", headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+fresh.access_token,"Content-Type":"application/json"},
        body:JSON.stringify({email:next})
      });
      const data = await res.json().catch(()=>null);
      if (getCurrentUser()?.id!==owner.id) return {ok:false,message:"Your account changed. Check your inbox before trying again."};
      if (!res.ok || data?.id!==owner.id) return {ok:false,message:res.status===429?"Email requests are temporarily limited. Please wait and try again.":data?.code==="email_exists"?"This address is unavailable. Try another email.":"Email change could not be requested. Check your connection and try again."};
      // Do not replace the current email in local storage or copy new tokens.
      return {ok:true,message:"Confirmation requested. Check both your current and new inboxes. Your email remains unchanged until the verification steps are completed."};
    } catch { return {ok:false,message:"Network error requesting an email change. Please try again."}; }
  }

  // Owner-only support indicator; never returns email history or administrator notes.
  async function fetchOwnEmailAssistance() {
    if (!getCurrentUser()?.id || !getAccessToken()) return null;
    try {
      const res=await authedFetch(baseUrl()+"/rest/v1/rpc/ff_my_email_assistance_v1",{method:"POST",body:"{}"});
      if(!res.ok)return null;
      const d=await res.json().catch(()=>null);
      return d?.ok===true?{pending:d.pending===true,requested_at:d.requested_at||null,expires_at:d.expires_at||null}:null;
    }catch{return null;}
  }

  // Admin-assisted recovery uses a proposed address, not a credential change
  // until the trusted endpoint verifies the player's password and new inbox.
  async function fetchOwnAssistedEmailRecovery() {
    if(!getCurrentUser()?.id||!getAccessToken())return null;
    try{
      const r=await authedFetch(baseUrl()+"/rest/v1/rpc/ff_my_email_recovery_v1",{method:"POST",body:"{}"});
      const d=await r.json().catch(()=>null);
      return r.ok&&d?.ok?{pending:d.pending===true,requestId:d.request_id||null,proposedEmail:d.proposed_email||null,expiresAt:d.expires_at||null,codeSent:d.code_sent===true}:null;
    }catch{return null;}
  }
  async function actOwnAssistedEmailRecovery(operation,requestId,password,code) {
    const uid=getCurrentUser()?.id;
    if(!uid||!getAccessToken()||!["resend","verify"].includes(operation)||!password||!requestId)return {ok:false,status:"invalid_request"};
    try{
      if(!await ensureFreshSession()||getCurrentUser()?.id!==uid)return {ok:false,status:"unauthorized"};
      const r=await fetch(baseUrl()+"/functions/v1/assisted-email-recovery",{method:"POST",headers:{apikey:SUPABASE_ANON_KEY,Authorization:"Bearer "+getAccessToken(),"Content-Type":"application/json"},body:JSON.stringify({operation,requestId,password,code}),credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
      const d=await r.json().catch(()=>null);
      if(getCurrentUser()?.id!==uid)return {ok:false,status:"account_changed"};
      if(d?.ok&&d.status==="completed")await refreshSession();
      return {ok:d?.ok===true,status:d?.status||"unavailable"};
    }catch{return {ok:false,status:"delivery_unknown"};}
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

  async function upsertOwnProfileRow(cleanName, allowSuffixFallback) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, notReady: true };
    }
    const baseName = String(cleanName || "").trim().slice(0, 28) || `Player_${user.id.slice(0, 6)}`;
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/profiles?on_conflict=id`, {
        method: "POST",
        extraHeaders: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({
          id: user.id,
          username: baseName,
          updated_at: new Date().toISOString(),
        }),
      });
      if (res.ok) {
        const rows = await res.json().catch(() => []);
        return { ok: true, profile: Array.isArray(rows) && rows[0] ? rows[0] : { id: user.id, username: baseName } };
      }
      const errData = await res.json().catch(() => ({}));
      if (res.status === 404 || errData.code === "PGRST205") {
        return { ok: false, missingTable: true };
      }
      if ((res.status === 409 || errData.code === "23505") && allowSuffixFallback) {
        const altName = `${baseName.slice(0, 22)}_${user.id.slice(0, 5)}`;
        const retry = await authedFetch(`${baseUrl()}/rest/v1/profiles?on_conflict=id`, {
          method: "POST",
          extraHeaders: { Prefer: "resolution=merge-duplicates,return=representation" },
          body: JSON.stringify({
            id: user.id,
            username: altName,
            updated_at: new Date().toISOString(),
          }),
        });
        if (retry.ok) {
          return { ok: true, profile: { id: user.id, username: altName } };
        }
      }
      if (res.status === 409 || errData.code === "23505") {
        return { ok: false, duplicate: true, message: "That username is already taken. Please choose another." };
      }
      return { ok: false, message: friendlyApiError(res, errData, "Could not update public username.") };
    } catch {
      return { ok: false, message: "Network error updating profile." };
    }
  }

  async function ensureOwnProfile(preferredName) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) return null;
    try {
      const res = await authedFetch(
        `${baseUrl()}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=id,username`
      );
      if (res.ok) {
        const rows = await res.json().catch(() => []);
        if (Array.isArray(rows) && rows[0] && rows[0].username) {
          return rows[0];
        }
      } else {
        const err = await res.json().catch(() => ({}));
        if (res.status === 404 || err.code === "PGRST205") return null;
      }
    } catch {
      return null;
    }
    const metaName =
      preferredName ||
      (user.user_metadata && user.user_metadata.full_name) ||
      `Player_${user.id.slice(0, 6)}`;
    const created = await upsertOwnProfileRow(metaName, true);
    return created.ok ? created.profile : null;
  }

  async function updateFriendEmailPreference(enabled) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    const user = getCurrentUser();
    if (!user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Log in first to update notification preferences." };
    }
    const allowEmails = Boolean(enabled);
    // Best-effort sync to public.profiles if the email_friend_requests column migration has been applied
    try {
      await authedFetch(`${baseUrl()}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ email_friend_requests: allowEmails, updated_at: new Date().toISOString() }),
      });
    } catch {
      // Ignore if column does not exist yet
    }
    try {
      const res = await authedFetch(`${baseUrl()}/auth/v1/user`, {
        method: "PUT",
        body: JSON.stringify({ data: { email_friend_requests: allowEmails } }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: friendlyApiError(res, data, "Could not update email preference.") };
      }
      if (data && data.id) {
        saveSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token || null,
          user: data,
        });
      }
      return { ok: true, enabled: allowEmails };
    } catch {
      return { ok: false, message: "Network error saving email preference." };
    }
  }

  async function updateProfilePreferences(prefs = {}) {
    if (!isConfigured()) return { ok: false, message: "Supabase is not configured." };
    const user = getCurrentUser();
    if (!user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Log in first to update profile settings." };
    }
    const cleanBio = String(prefs.bio !== undefined ? prefs.bio : (user.user_metadata && user.user_metadata.bio) || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
    const cleanFormula = String(
      prefs.favoriteFormula !== undefined
        ? prefs.favoriteFormula
        : (user.user_metadata && user.user_metadata.favorite_formula) || ""
    )
      .trim()
      .slice(0, 24);
    const visibility =
      (prefs.visibility || (user.user_metadata && user.user_metadata.profile_visibility)) === "friends"
        ? "friends"
        : "everyone";
    const metaPayload = {
      bio: cleanBio,
      favorite_formula: cleanFormula,
      profile_visibility: visibility,
    };
    const profilePatch = {
      bio: cleanBio,
      favorite_formula: cleanFormula,
      profile_visibility: visibility,
      last_active_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    if (typeof prefs.emailFriendRequests === "boolean") {
      metaPayload.email_friend_requests = prefs.emailFriendRequests;
      profilePatch.email_friend_requests = prefs.emailFriendRequests;
    }

    // Best-effort sync to public.profiles (succeeds once supabase-player-profiles.sql is applied)
    try {
      await authedFetch(`${baseUrl()}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        body: JSON.stringify(profilePatch),
      });
    } catch {
      // Ignore if optional profile columns have not been migrated yet
    }

    try {
      const res = await authedFetch(`${baseUrl()}/auth/v1/user`, {
        method: "PUT",
        body: JSON.stringify({ data: metaPayload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: friendlyApiError(res, data, "Could not save profile preferences.") };
      }
      if (data && data.id) {
        saveSession({
          access_token: session.access_token,
          refresh_token: session.refresh_token || null,
          user: data,
        });
      }
      return { ok: true, preferences: metaPayload };
    } catch {
      return { ok: false, message: "Network error saving profile preferences." };
    }
  }

  async function fetchOwnUsernameStatus(){
    if(!getCurrentUser()||!session?.access_token)return {ok:false};
    try{const r=await authedFetch(baseUrl()+"/rest/v1/rpc/ff_my_username_status_v1",{method:"POST",body:"{}"});const d=await r.json().catch(()=>null);return r.ok&&d?.ok?{ok:true,username:d.username,last_changed_at:d.last_changed_at,next_eligible_at:d.next_eligible_at,can_change:d.can_change===true}:{ok:false};}catch{return {ok:false};}
  }

  async function updateDisplayName(displayName) {
    if (!isConfigured()) return {ok:false,message:"Supabase is not configured."};
    if (!session?.access_token) return {ok:false,message:"Log in first to save your username."};
    const uid=getCurrentUser()?.id;
    const cleanName=String(displayName||"").trim().slice(0,28)||"Excel Explorer";
    const profileRes=await upsertOwnProfileRow(cleanName,false);
    if(!profileRes.ok)return {ok:false,message:profileRes.message||"Could not update username."};
    const savedName=profileRes.profile?.username||cleanName;
    if(getCurrentUser()?.id!==uid)return {ok:false,message:"Account session changed; reopen Settings."};
    try{
      const r=await authedFetch(baseUrl()+"/auth/v1/user",{method:"PUT",body:JSON.stringify({data:{full_name:savedName}})});
      const data=await r.json().catch(()=>null);
      if(!r.ok||data?.id!==uid||getCurrentUser()?.id!==uid)return {ok:true,name:savedName,message:"Username saved. Profile display metadata could not synchronize; reopen Settings to refresh."};
      saveSession({access_token:session.access_token,refresh_token:session.refresh_token||null,user:data});
      return {ok:true,user:data,name:savedName,message:"Username saved!"};
    }catch{return {ok:true,name:savedName,message:"Username saved. Profile display metadata could not synchronize; reopen Settings to refresh."};}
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
        message: isRecoveryErr
          ? `${readable}. Please request a new password reset link.`
          : `${readable}. Please register again or sign in with your confirmed account.`,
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
        if (res.ok && type === "email_change" && !data.access_token) {
          return {kind:"email_change_pending",message:"If you completed one confirmation, check your other inbox. Both addresses must be verified before the account email changes."};
        }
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

    if (!accessToken) {
    if(type==="email_change"){cleanUrl();return {kind:"email_change_pending",message:"If you completed one confirmation, check your other inbox. Both addresses must be verified before the account email changes."};}
    return null;
  }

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
      const metaName = (user.user_metadata && user.user_metadata.full_name) || "";
      await ensureOwnProfile(metaName);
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

  let lastActivityTouchMs = 0;

  async function touchProfileActivity() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) return;
    const now = Date.now();
    if (now - lastActivityTouchMs < 60000) return;
    lastActivityTouchMs = now;
    try {
      await authedFetch(`${baseUrl()}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ last_active_at: new Date(now).toISOString() }),
      });
    } catch {
      // Ignore if column does not exist yet
    }
  }

  async function saveCloudProgress(progressData) {
    const user = getCurrentUser();
    if (!isConfigured() || !user) return false;
    const rowPayload = {
      user_id: user.id,
      player_name: String(progressData.playerName || "Excel Explorer").slice(0, 28),
      progress: progressData,
      updated_at: new Date().toISOString(),
    };
    const serialized = JSON.stringify(rowPayload);
    const useKeepalive = serialized.length < 56000;
    try {
      let res = await authedFetch(`${baseUrl()}/rest/v1/player_progress?on_conflict=user_id`, {
        method: "POST",
        extraHeaders: { Prefer: "resolution=merge-duplicates,return=minimal" },
        keepalive: useKeepalive,
        body: serialized,
      });
      if (!res.ok && (res.status === 409 || res.status === 400)) {
        res = await authedFetch(
          `${baseUrl()}/rest/v1/player_progress?user_id=eq.${encodeURIComponent(user.id)}`,
          {
            method: "PATCH",
            extraHeaders: { Prefer: "return=minimal" },
            keepalive: useKeepalive,
            body: JSON.stringify({
              player_name: rowPayload.player_name,
              progress: rowPayload.progress,
              updated_at: rowPayload.updated_at,
            }),
          }
        );
      }
      if (res.ok) touchProfileActivity();
      return res.ok;
    } catch {
      return false;
    }
  }

  async function loadCloudProgress() {
    const user = getCurrentUser();
    if (!isConfigured() || !user) return null;
    try {
      const res = await authedFetch(
        `${baseUrl()}/rest/v1/player_progress?user_id=eq.${encodeURIComponent(user.id)}&select=*&limit=1`,
        { cache: "no-store" }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      return Array.isArray(rows) && rows[0] ? rows[0] : null;
    } catch {
      return null;
    }
  }

  // Read only the existing Timed Mode submissions. A repeat run cannot occupy
  // a second place. Page through ties in stable order until 50 players qualify.
  async function fetchSprintWeek(start, end, signal) {
    if (!isConfigured()) throw new Error("Leaderboard unavailable");
    const userId = getCurrentUser()?.id;
    const params = new URLSearchParams({
      select: "player_id,name,score,time_sec", mode: "eq.Timed Mode",
      order: "score.desc,time_sec.asc.nullslast,created_at.asc,id.asc",
      limit: "100", score: "gt.0"
    });
    params.append("created_at","gte."+start.toISOString());
    params.append("created_at","lt."+end.toISOString());
    async function page(){
      const result=await fetch(baseUrl()+"/rest/v1/leaderboard?"+params,{headers:headers(),signal});
      if(!result.ok)throw new Error("Leaderboard unavailable");
      return result.json();
    }
    const best = new Map();
    function include(row){
      const id=row.player_id;
      if(!id || String(id).startsWith("fq-") || best.has(id))return;
      best.set(id,{name:row.name||"Excel Explorer",score:Number(row.score),
        seconds:row.time_sec,isUser:id===userId});
    }
    let offset=0;
    while(best.size<50){
      params.set("offset",String(offset));
      const rows=await page();
      for(const row of rows){
        include(row);
        if(best.size===50)break;
      }
      if(rows.length<100)break;
      offset+=rows.length;
    }
    const standings=[...best.values()];
    if(userId && !best.has(userId) && best.size===50){
      params.set("player_id","eq."+userId);
      params.set("limit","1");
      params.delete("offset");
      (await page()).forEach(include);
    }
    return {standings,mine:best.get(userId)};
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
      } else if (filter === "weekend") {
        url += `&mode=eq.${encodeURIComponent("Weekend Sprint")}`;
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
              playerId: r.player_id || null,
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
      const isWeekend = entry.mode === "Weekend Sprint";
      const rowId = isCampaign
        ? `${playerId}-campaign`
        : isWeekend
          ? `${playerId}-weekend-${String(entry.eventKey || "live").replace(/[^a-zA-Z0-9_-]/g, "")}`
          : `${playerId}-timed-${Date.now().toString(36)}`;

      const rowBody = {
        id: rowId,
        player_id: playerId,
        name: String(entry.name || "Excel Explorer").slice(0, 28),
        mode: entry.mode,
        score: Number(entry.score) || 0,
        time_sec: typeof entry.timeSec === "number" ? entry.timeSec : null,
        streak: Number(entry.streak) || 0,
      };
      let res = await authedFetch(`${baseUrl()}/rest/v1/leaderboard?on_conflict=id`, {
        method: "POST",
        extraHeaders: { Prefer: "resolution=merge-duplicates,return=minimal" },
        keepalive: true,
        body: JSON.stringify(rowBody),
      });
      if (!res.ok && (res.status === 409 || res.status === 400)) {
        res = await authedFetch(
          `${baseUrl()}/rest/v1/leaderboard?id=eq.${encodeURIComponent(rowId)}`,
          {
            method: "PATCH",
            extraHeaders: { Prefer: "return=minimal" },
            keepalive: true,
            body: JSON.stringify({
              name: rowBody.name,
              score: rowBody.score,
              time_sec: rowBody.time_sec,
              streak: rowBody.streak,
            }),
          }
        );
      }
      return res.ok;
    } catch {
      return false;
    }
  }

  async function fetchTodayGlobalChat() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return [];
    }
    try {
      const url = `${baseUrl()}/rest/v1/global_chat_messages?select=id,tab_id,user_id,username,name,text,created_at,is_deleted&is_deleted=eq.false&order=created_at.desc&limit=80`;
      const res = await authedFetch(url);
      if (!res.ok) return null;
      const rows = await res.json().catch(() => []);
      if (!Array.isArray(rows)) return null;
      return rows
        .slice()
        .reverse()
        .map((r) => ({
          id: r.id,
          tabId: r.tab_id || "",
          userId: r.user_id || null,
          name: r.username || r.name || "Player",
          text: r.text || "",
          isDeleted: Boolean(r.is_deleted),
          ts: r.created_at ? Date.parse(r.created_at) || Date.now() : Date.now(),
        }));
    } catch {
      return null;
    }
  }

  async function saveGlobalChatMessage(msg) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Sign in first to send messages." };
    }
    const cleanText = String((msg && msg.text) || "").trim();
    if (!cleanText) {
      return { ok: false, message: "Message cannot be empty." };
    }
    if (cleanText.length > 300) {
      return { ok: false, message: "Messages are limited to 300 characters." };
    }
    const cleanUsername = String((msg && msg.name) || "Player").trim().slice(0, 28) || "Player";
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/global_chat_messages`, {
        method: "POST",
        extraHeaders: { Prefer: "return=representation" },
        body: JSON.stringify({
          id: String((msg && msg.id) || `${(msg && msg.tabId) || "tab"}-${Date.now()}`),
          tab_id: String((msg && msg.tabId) || "").slice(0, 48),
          user_id: user.id,
          username: cleanUsername,
          name: cleanUsername,
          text: cleanText,
          is_deleted: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const rawErr = (data && (data.message || data.details || data.hint)) || "";
        let friendly = friendlyApiError(res, data, "Could not send message.");
        if (rawErr.toLowerCase().includes("rate limit")) {
          friendly = "You are sending messages too quickly. Please wait 2 seconds.";
        } else if (res.status === 403 || rawErr.toLowerCase().includes("row-level security")) {
          friendly = "Your account cannot currently send chat messages (restricted or muted).";
        }
        return { ok: false, message: friendly };
      }
      const inserted = Array.isArray(data) ? data[0] : data;
      return { ok: true, row: inserted || null };
    } catch {
      return { ok: false, message: "Network error sending message." };
    }
  }

  async function fetchProfilesMap(userIds) {
    const cleanIds = Array.from(new Set((userIds || []).filter(Boolean)));
    if (!isConfigured() || !cleanIds.length || !session || !session.access_token) return new Map();
    try {
      const listExpr = cleanIds.map((id) => encodeURIComponent(id)).join(",");
      const res = await authedFetch(
        `${baseUrl()}/rest/v1/profiles?select=id,username&id=in.(${listExpr})`
      );
      if (!res.ok) return new Map();
      const rows = await res.json().catch(() => []);
      const map = new Map();
      if (Array.isArray(rows)) {
        rows.forEach((r) => {
          if (r && r.id) map.set(r.id, r.username || "Player");
        });
      }
      return map;
    } catch {
      return new Map();
    }
  }

  async function fetchProfileUsername(userId) {
    const map = await fetchProfilesMap([userId]);
    return map.get(userId) || "Friend";
  }

  function escapeLikePrefix(raw) {
    return String(raw || "")
      .trim()
      .replace(/[\\%_*(),]/g, (ch) => (ch === "\\" || ch === "%" || ch === "_" ? `\\${ch}` : ""));
  }

  async function searchUsersByPrefix(queryText) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Log in to search players." };
    }
    const clean = escapeLikePrefix(queryText);
    if (!clean) return { ok: true, users: [] };
    try {
      const url = `${baseUrl()}/rest/v1/profiles?select=id,username&username=ilike.${encodeURIComponent(clean + "*")}&id=neq.${encodeURIComponent(user.id)}&order=username.asc&limit=10`;
      const res = await authedFetch(url);
      const data = await res.json().catch(() => []);
      if (!res.ok) {
        return {
          ok: false,
          message: friendlyApiError(res, data, "Could not search usernames right now."),
        };
      }
      return {
        ok: true,
        users: Array.isArray(data)
          ? data.slice(0, 10).map((r) => ({ id: r.id, username: r.username }))
          : [],
      };
    } catch {
      return { ok: false, message: "Network error searching usernames." };
    }
  }

  async function fetchFriendships() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, friendships: [], message: "Log in to view friends." };
    }
    try {
      const uid = encodeURIComponent(user.id);
      const url = `${baseUrl()}/rest/v1/friendships?select=id,requester_id,addressee_id,status,created_at&or=(requester_id.eq.${uid},addressee_id.eq.${uid})&order=created_at.desc`;
      const res = await authedFetch(url);
      const rows = await res.json().catch(() => []);
      if (!res.ok) {
        return {
          ok: false,
          friendships: [],
          message: friendlyApiError(res, rows, "Could not load friends list."),
        };
      }
      const list = Array.isArray(rows) ? rows : [];
      const otherIds = list.map((f) => (f.requester_id === user.id ? f.addressee_id : f.requester_id));
      const namesMap = await fetchProfilesMap(otherIds);
      const enriched = list.map((f) => {
        const isRequester = f.requester_id === user.id;
        const otherId = isRequester ? f.addressee_id : f.requester_id;
        return {
          id: f.id,
          requester_id: f.requester_id,
          addressee_id: f.addressee_id,
          status: f.status,
          created_at: f.created_at,
          otherId,
          otherUsername: namesMap.get(otherId) || "Player",
          direction: f.status === "accepted" ? "accepted" : isRequester ? "outgoing" : "incoming",
        };
      });
      return { ok: true, friendships: enriched };
    } catch {
      return { ok: false, friendships: [], message: "Network error loading friends." };
    }
  }

  async function sendFriendRequest(addresseeId) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Log in first to add friends." };
    }
    if (!addresseeId || addresseeId === user.id) {
      return { ok: false, message: "You cannot add yourself as a friend." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/friendships`, {
        method: "POST",
        extraHeaders: { Prefer: "return=representation" },
        body: JSON.stringify({
          requester_id: user.id,
          addressee_id: addresseeId,
          status: "pending",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          res.status === 409 || (data && data.code === "23505")
            ? "A friend request is already pending or accepted."
            : friendlyApiError(res, data, "Could not send friend request.");
        return { ok: false, message: msg };
      }
      return { ok: true, friendship: Array.isArray(data) ? data[0] : data };
    } catch {
      return { ok: false, message: "Network error sending friend request." };
    }
  }

  async function acceptFriendRequest(friendshipId) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Log in first." };
    }
    try {
      const res = await authedFetch(
        `${baseUrl()}/rest/v1/friendships?id=eq.${encodeURIComponent(friendshipId)}`,
        {
          method: "PATCH",
          extraHeaders: { Prefer: "return=representation" },
          body: JSON.stringify({ status: "accepted" }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || (Array.isArray(data) && data.length === 0)) {
        return { ok: false, message: friendlyApiError(res, data, "Could not accept request.") };
      }
      return { ok: true, friendship: Array.isArray(data) ? data[0] : data };
    } catch {
      return { ok: false, message: "Network error accepting friend request." };
    }
  }

  async function deleteFriendship(friendshipId, otherUserId) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Log in first." };
    }
    const cleanId = friendshipId ? String(friendshipId).trim() : "";
    const cleanOtherId = otherUserId ? String(otherUserId).trim() : "";
    if (!cleanId && !cleanOtherId) {
      return { ok: false, message: "Missing friend request reference. Please refresh and try again." };
    }

    const extractDeletedRows = async (res) => {
      if (res.status === 204) return [];
      const parsed = await res.json().catch(() => null);
      return parsed;
    };

    try {
      if (cleanId) {
        const res = await authedFetch(
          `${baseUrl()}/rest/v1/friendships?id=eq.${encodeURIComponent(cleanId)}`,
          {
            method: "DELETE",
            extraHeaders: { Prefer: "return=representation" },
          }
        );
        const data = await extractDeletedRows(res);
        if (!res.ok) {
          return { ok: false, message: friendlyApiError(res, data, "Could not remove friendship.") };
        }
        if (Array.isArray(data) && data.length > 0) {
          return { ok: true, deleted: data[0] };
        }
      }

      if (cleanOtherId) {
        const uid = encodeURIComponent(user.id);
        const oid = encodeURIComponent(cleanOtherId);
        const pairRes = await authedFetch(
          `${baseUrl()}/rest/v1/friendships?or=(and(requester_id.eq.${uid},addressee_id.eq.${oid}),and(requester_id.eq.${oid},addressee_id.eq.${uid}))`,
          {
            method: "DELETE",
            extraHeaders: { Prefer: "return=representation" },
          }
        );
        const pairData = await extractDeletedRows(pairRes);
        if (pairRes.ok && Array.isArray(pairData) && pairData.length > 0) {
          return { ok: true, deleted: pairData[0] };
        }
      }

      // Optional RPC fallback if DELETE RLS policy hasn't been applied on friendships table
      try {
        const rpcRes = await authedFetch(`${baseUrl()}/rest/v1/rpc/delete_friendship`, {
          method: "POST",
          body: JSON.stringify({
            p_friendship_id: cleanId || null,
            p_other_user_id: cleanOtherId || null,
          }),
        });
        const rpcData = await rpcRes.json().catch(() => null);
        if (rpcRes.ok && rpcData && rpcData.ok) {
          return { ok: true, alreadyGone: Boolean(rpcData.already_gone) };
        }
      } catch {
        // Ignore if RPC is not installed
      }

      // Verify whether the row is genuinely gone or still blocked by database RLS
      const uid = encodeURIComponent(user.id);
      const checkUrl = cleanId
        ? `${baseUrl()}/rest/v1/friendships?select=id&id=eq.${encodeURIComponent(cleanId)}`
        : `${baseUrl()}/rest/v1/friendships?select=id&or=(and(requester_id.eq.${uid},addressee_id.eq.${encodeURIComponent(cleanOtherId)}),and(requester_id.eq.${encodeURIComponent(cleanOtherId)},addressee_id.eq.${uid}))`;
      const checkRes = await authedFetch(checkUrl);
      if (checkRes.ok) {
        const remaining = await checkRes.json().catch(() => []);
        if (Array.isArray(remaining) && remaining.length === 0) {
          return { ok: true, alreadyGone: true };
        }
        return {
          ok: false,
          message: "Could not cancel request due to missing database DELETE permission on friendships. Run supabase-friends-duels.sql in Supabase.",
        };
      }
      return { ok: false, message: "Could not remove friend request. Please try again." };
    } catch {
      return { ok: false, message: "Network error removing friendship." };
    }
  }

  async function sendDuelInvite(receiverId, roomCode, expirySeconds) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Log in first to invite a friend." };
    }
    if (!receiverId || receiverId === user.id) {
      return { ok: false, message: "Choose a friend to challenge." };
    }
    try {
      const ttlSec = Math.max(15, Number(expirySeconds) || 120);
      const expiresAt = new Date(Date.now() + ttlSec * 1000).toISOString();
      const res = await authedFetch(`${baseUrl()}/rest/v1/duel_invites`, {
        method: "POST",
        extraHeaders: { Prefer: "return=representation" },
        body: JSON.stringify({
          sender_id: user.id,
          receiver_id: receiverId,
          room_code: String(roomCode || "").trim().toUpperCase().slice(0, 12),
          status: "pending",
          expires_at: expiresAt,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: friendlyApiError(res, data, "Could not send duel invite.") };
      }
      return { ok: true, invite: Array.isArray(data) ? data[0] : data };
    } catch {
      return { ok: false, message: "Network error sending duel invite." };
    }
  }

  async function fetchActiveIncomingDuelInvites() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return [];
    }
    try {
      const nowIso = encodeURIComponent(new Date().toISOString());
      const url = `${baseUrl()}/rest/v1/duel_invites?select=id,sender_id,receiver_id,room_code,status,expires_at,created_at&receiver_id=eq.${encodeURIComponent(user.id)}&status=eq.pending&expires_at=gt.${nowIso}&order=created_at.desc&limit=5`;
      const res = await authedFetch(url);
      if (!res.ok) return [];
      const rows = await res.json().catch(() => []);
      if (!Array.isArray(rows) || !rows.length) return [];
      const names = await fetchProfilesMap(rows.map((r) => r.sender_id));
      return rows.map((r) => ({ ...r, senderUsername: names.get(r.sender_id) || "Friend" }));
    } catch {
      return [];
    }
  }

  async function respondToDuelInvite(inviteId, nextStatus) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Log in first." };
    }
    try {
      const res = await authedFetch(
        `${baseUrl()}/rest/v1/duel_invites?id=eq.${encodeURIComponent(inviteId)}`,
        {
          method: "PATCH",
          extraHeaders: { Prefer: "return=representation" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || (Array.isArray(data) && data.length === 0)) {
        return {
          ok: false,
          message: friendlyApiError(res, data, "This duel invite is no longer active."),
        };
      }
      return { ok: true, invite: Array.isArray(data) ? data[0] : data };
    } catch {
      return { ok: false, message: "Network error updating duel invite." };
    }
  }

  async function recordBotDuelMatch(payload = {}) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, permanent: true, message: "Log in to record duel stats." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/record_bot_duel_match`, {
        method: "POST",
        body: JSON.stringify({
          p_match_id: String(payload.matchId || "").slice(0, 64),
          p_my_score: Math.round(Number(payload.myScore) || 0),
          p_bot_score: Math.round(Number(payload.botScore) || 0),
          p_my_wins: Math.round(Number(payload.myWins) || 0),
          p_bot_wins: Math.round(Number(payload.botWins) || 0),
          p_rounds_count: Math.round(Number(payload.roundsCount) || 5),
          p_duel_mode: payload.duelMode === "bonus_race" ? "bonus_race" : "first_wins",
          p_function_key: String(payload.functionKey || "__RANDOM__").slice(0, 32),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, permanent: res.status >= 400 && res.status < 500 && res.status !== 429,
          message: friendlyApiError(res, data, "Could not save bot duel result.") };
      }
      return data && typeof data === "object" ? data : { ok: true };
    } catch {
      return { ok: false, message: "Network error saving bot duel result." };
    }
  }

  async function recordDuelMatch(payload = {}) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, message: "Log in to record duel stats." };
    }
    if (!payload.opponentId || payload.opponentId === user.id) {
      return { ok: false, message: "Opponent must be a signed-in player." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/record_duel_match`, {
        method: "POST",
        body: JSON.stringify({
          p_opponent_id: payload.opponentId,
          p_room_code: String(payload.roomCode || "ARENA").slice(0, 16),
          p_match_id: String(payload.matchId || Date.now()).slice(0, 36),
          p_my_score: Math.max(0, Math.round(Number(payload.myScore) || 0)),
          p_opp_score: Math.max(0, Math.round(Number(payload.oppScore) || 0)),
          p_opp_finished: Boolean(payload.oppFinished),
          p_rounds_count: Math.max(1, Math.min(20, Math.round(Number(payload.roundsCount) || 5))),
          p_function_key: String(payload.functionKey || "__RANDOM__").slice(0, 32),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, message: friendlyApiError(res, data, "Could not save duel result.") };
      }
      return data && typeof data === "object" ? data : { ok: true };
    } catch {
      return { ok: false, message: "Network error saving duel result." };
    }
  }

  function formatCoarseActivityLabel(isoTs) {
    const ms = isoTs ? Date.parse(isoTs) : NaN;
    if (!Number.isFinite(ms)) return "Recently active";
    const diffHours = (Date.now() - ms) / (1000 * 60 * 60);
    if (diffHours <= 24) return "Active today";
    if (diffHours <= 24 * 7) return "Active this week";
    if (diffHours <= 24 * 30) return "Active this month";
    return "Away for a bit";
  }

  async function fetchPlayerPublicProfile(targetUserId) {
    const cleanId = String(targetUserId || "").trim();
    if (!isConfigured() || !cleanId) {
      return { ok: false, message: "Player profile unavailable." };
    }
    const viewer = getCurrentUser();
    const isAuthed = Boolean(viewer && viewer.id && session && session.access_token);

    // Versioned extension; the original RPC remains compatible with older releases.
    try {
      const url = `${baseUrl()}/rest/v1/rpc/ff_player_profile_v2`;
      const options = { method: "POST", body: JSON.stringify({ target_user_id: cleanId }) };
      const res = isAuthed ? await authedFetch(url, options) : await fetch(url, { ...options, headers: headers() });
      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data.found === "boolean") {
        return data.found ? { ok: true, profile: data } : { ok: false, notFound: true, message: "Player profile not found." };
      }
    } catch { /* Older backend or unavailable extension: use original RPC. */ }
    try {
      const rpcUrl = `${baseUrl()}/rest/v1/rpc/get_player_public_profile`;
      const res = isAuthed
        ? await authedFetch(rpcUrl, {
            method: "POST",
            body: JSON.stringify({ target_user_id: cleanId }),
          })
        : await fetch(rpcUrl, {
            method: "POST",
            headers: headers(),
            body: JSON.stringify({ target_user_id: cleanId }),
          });

      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data === "object") {
        if (!data.found) {
          return { ok: false, notFound: true, message: "Player profile not found." };
        }
        return { ok: true, profile: data };
      }

      // If RPC has not been created yet (404 / PGRST202), degrade cleanly using existing tables
      const isMissingRpc =
        res.status === 404 ||
        (data && (data.code === "PGRST202" || String(data.message || "").includes("get_player_public_profile")));
      if (!isMissingRpc && !res.ok) {
        return { ok: false, message: friendlyApiError(res, data, "Could not load player profile.") };
      }
    } catch {
      // Fall through to partial fallback lookup below
    }

    try {
      let profileRow = null;
      if (isAuthed) {
        const pRes = await authedFetch(
          `${baseUrl()}/rest/v1/profiles?id=eq.${encodeURIComponent(cleanId)}&select=id,username,updated_at`
        );
        if (pRes.ok) {
          const pRows = await pRes.json().catch(() => []);
          if (Array.isArray(pRows) && pRows[0]) profileRow = pRows[0];
        }
      }

      const lbRes = await fetch(
        `${baseUrl()}/rest/v1/leaderboard?player_id=eq.${encodeURIComponent(cleanId)}&select=name,mode,score,time_sec,streak&order=score.desc,time_sec.asc.nullslast`,
        { headers: headers() }
      );
      const lbRows = lbRes.ok ? await lbRes.json().catch(() => []) : [];
      const rows = Array.isArray(lbRows) ? lbRows : [];

      if (!profileRow && rows.length === 0) {
        return { ok: false, notFound: true, message: "Player profile not found." };
      }

      let bestCampaign = 0;
      let bestTimedScore = 0;
      let bestTimedSec = null;
      let bestWeekend = 0;
      let topStreak = 0;
      rows.forEach((r) => {
        const sc = Number(r.score) || 0;
        const st = Number(r.streak) || 0;
        if (st > topStreak) topStreak = st;
        if (r.mode === "Campaign" && sc > bestCampaign) bestCampaign = sc;
        if (r.mode === "Weekend Sprint" && sc > bestWeekend) bestWeekend = sc;
        if (r.mode === "Timed Mode") {
          const t = typeof r.time_sec === "number" ? r.time_sec : null;
          if (sc > bestTimedScore || (sc === bestTimedScore && t !== null && (bestTimedSec === null || t < bestTimedSec))) {
            bestTimedScore = sc;
            bestTimedSec = t;
          }
        }
      });

      const fallbackName =
        (profileRow && profileRow.username) ||
        (rows[0] && rows[0].name) ||
        "Player";

      return {
        ok: true,
        profile: {
          found: true,
          partialFallback: true,
          user_id: cleanId,
          username: fallbackName,
          bio: "",
          favorite_formula: "",
          profile_visibility: "everyone",
          activity_label: formatCoarseActivityLabel(profileRow && profileRow.updated_at),
          relationship_status: viewer && viewer.id === cleanId ? "self" : "none",
          relationship_direction: null,
          friendship_id: null,
          can_view_stats: true,
          badges_count: 0,
          progress_summary: {
            total_score: bestCampaign,
            completed_level_keys: [],
            completed_levels_count: 0,
            no_assist_count: 0,
            unlocked_badges: [],
            best_streak: topStreak,
            current_streak: 0,
            highest_unlocked_world_index: 0,
            daily_streak: 0,
            best_daily_streak: 0,
            daily_total_points: 0,
          },
          leaderboard_summary: {
            best_campaign: bestCampaign,
            campaign_rank: null,
            best_timed_score: bestTimedScore,
            best_timed_sec: bestTimedSec,
            best_weekend: bestWeekend,
          },
          duel_summary: null,
        },
      };
    } catch {
      return { ok: false, message: "Network error loading player profile." };
    }
  }

  async function listPlayersDirectory(options = {}) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, players: [], has_more: false, total_count: 0, message: "Log in to browse players." };
    }
    const cleanQuery = String(options.query || "").trim().slice(0, 28);
    const sort = options.sort === "score" || options.sort === "name" ? options.sort : "recent";
    const activeOnly = Boolean(options.activeOnly);
    const limit = Math.max(1, Math.min(50, Number(options.limit) || 24));
    const offset = Math.max(0, Number(options.offset) || 0);

    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/list_players_directory`, {
        method: "POST",
        body: JSON.stringify({
          p_query: cleanQuery,
          p_sort: sort,
          p_active_only: activeOnly,
          p_limit: limit,
          p_offset: offset,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.ok) {
        return {
          ok: true,
          players: Array.isArray(data.players) ? data.players : [],
          has_more: Boolean(data.has_more),
          total_count: Number(data.total_count) || 0,
        };
      }

      const isMissingRpc =
        res.status === 404 ||
        (data && (data.code === "PGRST202" || String(data.message || "").includes("list_players_directory")));
      if (!isMissingRpc && !res.ok) {
        return {
          ok: false,
          players: [],
          has_more: false,
          total_count: 0,
          message: friendlyApiError(res, data, "Could not load players directory."),
        };
      }
    } catch {
      // Fall back to direct public.profiles listing below
    }

    try {
      const escaped = escapeLikePrefix(cleanQuery);
      const buildProfilesUrl = (selectCols) => {
        let url = `${baseUrl()}/rest/v1/profiles?select=${selectCols}&id=neq.${encodeURIComponent(user.id)}`;
        if (escaped) {
          url += `&username=ilike.${encodeURIComponent(`*${escaped}*`)}`;
        }
        if (sort === "name") {
          url += "&order=username.asc";
        } else {
          url += "&order=updated_at.desc";
        }
        url += `&limit=${limit + 1}&offset=${offset}`;
        return url;
      };

      let res = await authedFetch(
        buildProfilesUrl("id,username,bio,favorite_formula,profile_visibility,last_active_at,updated_at")
      );
      if (!res.ok) {
        res = await authedFetch(buildProfilesUrl("id,username,updated_at"));
      }
      const rows = await res.json().catch(() => []);
      if (!res.ok) {
        return {
          ok: false,
          players: [],
          has_more: false,
          total_count: 0,
          message: friendlyApiError(res, rows, "Could not load players directory."),
        };
      }
      const list = Array.isArray(rows) ? rows : [];
      const hasMore = list.length > limit;
      const sliced = list.slice(0, limit).map((r) => ({
        user_id: r.id,
        username: r.username || "Player",
        bio: r.bio || "",
        favorite_formula: r.favorite_formula || "",
        profile_visibility: r.profile_visibility || "everyone",
        activity_label: formatCoarseActivityLabel(r.last_active_at || r.updated_at),
        can_view_stats: r.profile_visibility !== "friends",
        badges_count: 0,
        unlocked_badges: [],
        highest_unlocked_world_index: 0,
        completed_levels_count: null,
        total_score: null,
        partialFallback: true,
      }));
      return {
        ok: true,
        partialFallback: true,
        players: sliced,
        has_more: hasMore,
        total_count: offset + sliced.length + (hasMore ? 1 : 0),
      };
    } catch {
      return { ok: false, players: [], has_more: false, total_count: 0, message: "Network error loading players." };
    }
  }

  async function fetchAppConfig() {
    if (!isConfigured()) return null;
    try {
      const res = await fetch(`${baseUrl()}/rest/v1/app_config?id=eq.global&select=config,updated_at`, {
        headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` },
      });
      if (!res.ok) return null;
      const rows = await res.json().catch(() => []);
      return Array.isArray(rows) && rows[0] && rows[0].config ? rows[0].config : null;
    } catch {
      return null;
    }
  }

  async function fetchMyAccountState() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !user.id || !session || !session.access_token) {
      return { ok: false, signed_in: false };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/get_my_account_state`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && typeof data === "object") {
        if (data.missing_profile) {
          await ensureOwnProfile((user.user_metadata && user.user_metadata.full_name) || "");
          const retry = await authedFetch(`${baseUrl()}/rest/v1/rpc/get_my_account_state`, {
            method: "POST",
            body: JSON.stringify({}),
          });
          const retryData = await retry.json().catch(() => null);
          if (retry.ok && retryData) return retryData;
        }
        return data;
      }
      // Graceful fallback if moderation SQL not yet installed
      const pRes = await authedFetch(
        `${baseUrl()}/rest/v1/profiles?id=eq.${encodeURIComponent(user.id)}&select=id,username,role,account_status,status_reason,status_until,muted_until,pending_warning_reason,pending_warning_at,created_at`
      );
      if (pRes.ok) {
        const rows = await pRes.json().catch(() => []);
        if (Array.isArray(rows) && rows[0]) {
          return { ok: true, signed_in: true, ...rows[0] };
        }
      }
      return {
        ok: true,
        signed_in: true,
        id: user.id,
        role: "user",
        account_status: "active",
        status_reason: "",
        status_until: null,
        muted_until: null,
      };
    } catch {
      return { ok: false, message: "Network error checking account status." };
    }
  }

  async function acknowledgeMyWarning() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) return { ok: false };
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/acknowledge_my_warning`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      return { ok: res.ok };
    } catch {
      return { ok: false };
    }
  }

  async function deactivateOwnAccount() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Please sign in first." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/deactivate_own_account`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          message: (data && data.message) || friendlyApiError(res, data, "Could not deactivate account."),
        };
      }
      return data;
    } catch {
      return { ok: false, message: "Network error deactivating account." };
    }
  }

  async function reactivateOwnAccount() {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Please sign in first." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/reactivate_own_account`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          message: (data && data.message) || friendlyApiError(res, data, "Could not reactivate account."),
        };
      }
      return data;
    } catch {
      return { ok: false, message: "Network error reactivating account." };
    }
  }

  async function deleteOwnAccount(confirmation, password) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Please sign in first." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/functions/v1/delete-account`, {
        method: "POST",
        body: JSON.stringify({
          confirmation: String(confirmation || "").trim(),
          password: String(password || ""),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          message:
            (data && (data.error || data.message)) ||
            friendlyApiError(res, data, "Could not permanently delete account."),
        };
      }
      return data;
    } catch {
      return { ok: false, message: "Network error contacting delete-account function." };
    }
  }

  async function adminSearchChatMessages(options = {}) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Authentication required." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/admin_search_chat_messages`, {
        method: "POST",
        body: JSON.stringify({
          p_username_prefix: String(options.usernamePrefix || "").trim(),
          p_keyword: String(options.keyword || "").trim(),
          p_from: options.fromIso || null,
          p_to: options.toIso || null,
          p_include_deleted: options.includeDeleted !== false,
          p_limit: Math.max(1, Math.min(250, Number(options.limit) || 120)),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return { ok: false, message: friendlyApiError(res, data, "Unauthorized or failed loading chat monitor.") };
      }
      return data;
    } catch {
      return { ok: false, message: "Network error loading chat monitor." };
    }
  }

  async function adminGetUserModerationDetail(options = {}) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Authentication required." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/admin_get_user_moderation_detail`, {
        method: "POST",
        body: JSON.stringify({
          p_user_id: options.userId || null,
          p_username: options.username ? String(options.username).trim() : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          message: (data && data.message) || friendlyApiError(res, data, "Could not load user details."),
        };
      }
      return data;
    } catch {
      return { ok: false, message: "Network error loading user details." };
    }
  }

  async function adminModerateUser(options = {}) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Authentication required." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/admin_moderate_user`, {
        method: "POST",
        body: JSON.stringify({
          p_target_user_id: options.targetUserId || null,
          p_action: String(options.action || "").trim().toLowerCase(),
          p_reason: String(options.reason || "").trim(),
          p_duration_minutes:
            options.durationMinutes !== undefined && options.durationMinutes !== null
              ? Number(options.durationMinutes)
              : null,
          p_message_id: options.messageId || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          message: (data && data.message) || friendlyApiError(res, data, "Moderation action failed."),
        };
      }
      return data;
    } catch {
      return { ok: false, message: "Network error applying moderation action." };
    }
  }

  async function adminListAuditLog(options = {}) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Authentication required." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/admin_list_audit_log`, {
        method: "POST",
        body: JSON.stringify({
          p_action: String(options.action || "").trim(),
          p_target_prefix: String(options.targetPrefix || "").trim(),
          p_limit: Math.max(1, Math.min(300, Number(options.limit) || 150)),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return { ok: false, message: friendlyApiError(res, data, "Could not load audit log.") };
      }
      return data;
    } catch {
      return { ok: false, message: "Network error loading audit log." };
    }
  }

  // ---- Notifications System (Signed-in Users & Admin Controls) ----
  async function callNotifRpc(fnName, body = {}, fallbackErr = "Request failed.") {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, message: "Authentication required." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/rest/v1/rpc/${fnName}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        return { ok: false, message: friendlyApiError(res, data, fallbackErr) };
      }
      if (typeof data === "number") return { ok: true, count: data };
      if (data && typeof data === "object") return data;
      return { ok: true, data };
    } catch {
      return { ok: false, message: fallbackErr };
    }
  }

  function getUnreadNotificationCount() {
    return callNotifRpc("get_unread_count", {}, "Could not fetch unread count.");
  }

  function getMyNotifications({ tab = "unread", limit = 20, offset = 0 } = {}) {
    return callNotifRpc(
      "get_my_notifications",
      {
        p_tab: tab === "read" ? "read" : "unread",
        p_limit: Math.max(1, Math.min(50, Number(limit) || 20)),
        p_offset: Math.max(0, Number(offset) || 0),
      },
      "Could not load notifications."
    );
  }

  function markNotificationRead(notificationId) {
    return callNotifRpc("mark_notification_read", { p_notification_id: notificationId }, "Could not mark notification read.");
  }

  function markNotificationUnread(notificationId) {
    return callNotifRpc("mark_notification_unread", { p_notification_id: notificationId }, "Could not mark notification unread.");
  }

  function dismissNotification(notificationId) {
    return callNotifRpc("dismiss_notification", { p_notification_id: notificationId }, "Could not dismiss notification.");
  }

  function markAllNotificationsRead() {
    return callNotifRpc("mark_all_notifications_read", {}, "Could not mark all notifications read.");
  }

  function getMyNotificationSettings() {
    return callNotifRpc("get_my_notification_settings", {}, "Could not load notification settings.");
  }

  function updateMyNotificationSettings({ toastsEnabled, soundEnabled, mutePromo }) {
    return callNotifRpc(
      "update_my_notification_settings",
      {
        p_toasts_enabled: Boolean(toastsEnabled),
        p_sound_enabled: Boolean(soundEnabled),
        p_mute_promo: Boolean(mutePromo),
      },
      "Could not update notification settings."
    );
  }

  function createSelfNotification(type, title, body, actionTarget = null) {
    return callNotifRpc(
      "create_self_notification",
      {
        p_type: String(type || "achievement"),
        p_title: String(title || "").slice(0, 80),
        p_body: String(body || "").slice(0, 500),
        p_action_target: actionTarget || null,
      },
      "Could not record achievement notification."
    );
  }

  function ensureDailyChallengeNotification(dateKey = null) {
    return callNotifRpc(
      "ensure_daily_challenge_notification",
      { p_date_key: dateKey || null },
      "Could not check daily challenge notification."
    );
  }

  function adminGetNotificationMeta() {
    return callNotifRpc("admin_get_notification_meta", {}, "Could not load notification settings.");
  }

  function adminUpdateNotificationSettings({ allowedDomains, dailyAllLimit }) {
    return callNotifRpc(
      "admin_update_notification_settings",
      {
        p_allowed_domains: Array.isArray(allowedDomains) ? allowedDomains : [],
        p_daily_all_limit: Math.max(1, Math.min(100, Number(dailyAllLimit) || 5)),
      },
      "Could not update admin notification settings."
    );
  }

  function adminSendNotification(opts = {}) {
    return callNotifRpc(
      "admin_send_notification",
      {
        p_type: String(opts.type || "announcement"),
        p_title: String(opts.title || "").trim().slice(0, 80),
        p_body: String(opts.body || "").trim().slice(0, 500),
        p_priority: opts.priority === "high" ? "high" : "normal",
        p_audience: opts.audience === "user" ? "user" : "all",
        p_target_user_id: opts.targetUserId || null,
        p_action_type: opts.actionType || null,
        p_action_label: opts.actionLabel || null,
        p_action_target: opts.actionTarget || null,
        p_publish_at: opts.publishAt || null,
        p_expires_at: opts.expiresAt || null,
      },
      "Could not send notification."
    );
  }

  function adminRecallNotification(notificationId) {
    return callNotifRpc("admin_recall_notification", { p_notification_id: notificationId }, "Could not recall notification.");
  }

  function adminResendNotification(notificationId) {
    return callNotifRpc("admin_resend_notification", { p_notification_id: notificationId }, "Could not resend notification.");
  }

  function adminListNotifications(limit = 100) {
    return callNotifRpc("admin_list_notifications", { p_limit: Math.max(1, Math.min(250, Number(limit) || 100)) }, "Could not load sent notifications.");
  }

  function adminGetUserNotifications(userId, limit = 25) {
    return callNotifRpc(
      "admin_get_user_notifications",
      { p_user_id: userId, p_limit: Math.max(1, Math.min(60, Number(limit) || 25)) },
      "Could not load user notifications."
    );
  }

  // ---- Excel Templates Shop & Protected Downloads ----
  async function fetchShopProducts() {
    if (!isConfigured()) return { ok: false, products: [] };
    try {
      const res = await fetch(`${baseUrl()}/rest/v1/shop_products?is_active=eq.true&order=sort_order.asc`, {
        method: "GET",
        headers: headers({ Accept: "application/json" }),
        cache: "no-store",
      });
      if (!res.ok) return { ok: false, products: [] };
      const rows = await res.json().catch(() => []);
      return { ok: true, products: Array.isArray(rows) ? rows : [] };
    } catch {
      return { ok: false, products: [] };
    }
  }

  function fetchMyShopEntitlements() {
    return callNotifRpc("get_my_shop_entitlements", {}, "Could not load unlocked templates.");
  }

  async function createTemplateCheckout(sku) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, auth_required: true, error: "Please sign in so purchased templates unlock on your account forever." };
    }
    try {
      const returnUrl = typeof window !== "undefined" && window.location ? window.location.href : "";
      const res = await authedFetch(`${baseUrl()}/functions/v1/create-template-checkout`, {
        method: "POST",
        body: JSON.stringify({ sku, returnUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          needs_payment_setup: Boolean(data && data.needs_payment_setup),
          error: (data && (data.error || data.message)) || friendlyApiError(res, data, "Could not start checkout."),
        };
      }
      return data;
    } catch {
      return { ok: false, error: "Network error starting checkout." };
    }
  }

  async function downloadPaidTemplate(sku) {
    const user = getCurrentUser();
    if (!isConfigured() || !user || !session || !session.access_token) {
      return { ok: false, auth_required: true, error: "Sign in to download purchased templates." };
    }
    try {
      const res = await authedFetch(`${baseUrl()}/functions/v1/download-template`, {
        method: "POST",
        body: JSON.stringify({ sku }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          error: (data && (data.error || data.message)) || friendlyApiError(res, data, "Could not prepare template download."),
        };
      }
      return data;
    } catch {
      return { ok: false, error: "Network error downloading template." };
    }
  }

  function adminListShopData() {
    return callNotifRpc("admin_list_shop_data", {}, "Could not load shop management data.");
  }

  function adminUpdateShopProduct({ sku, priceCents, compareAtCents, badge, checkoutUrl, isActive }) {
    return callNotifRpc(
      "admin_update_shop_product",
      {
        p_sku: sku,
        p_price_cents: Number(priceCents) || 0,
        p_compare_at_cents: compareAtCents !== null && compareAtCents !== undefined && compareAtCents !== "" ? Number(compareAtCents) : null,
        p_badge: badge || null,
        p_checkout_url: checkoutUrl || null,
        p_is_active: isActive !== false,
      },
      "Could not update shop product."
    );
  }

  function adminGrantShopEntitlement({ targetUserId, sku, note }) {
    return callNotifRpc(
      "admin_grant_shop_entitlement",
      { p_target_user_id: targetUserId, p_product_sku: sku, p_note: note || "Granted by Admin" },
      "Could not grant template access."
    );
  }

  async function submitSupportRequest(payload) {
    if (!isConfigured()) {
      return { ok: false, error: "Support service is not configured." };
    }
    const token = (session && session.access_token) ? session.access_token : SUPABASE_ANON_KEY;
    try {
      const res = await fetch(`${baseUrl()}/functions/v1/contact-support`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload || {}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) {
        return {
          ok: false,
          error: (data && (data.error || data.message)) || "Could not send support message. Please check your email and try again.",
        };
      }
      return data;
    } catch {
      return { ok: false, error: "Network error contacting support. Please try again." };
    }
  }

  // Analytics uses the public project key and deliberately not the signed-in JWT.
  async function recordAnonymousAnalytics(payload) {
    if (!isConfigured()) return {ok:false,retry:false};
    try {
      const res = await fetch(baseUrl()+"/rest/v1/rpc/ff_record_analytics_v1", {
        method:"POST", headers: {
          "Content-Type":"application/json", apikey:SUPABASE_ANON_KEY,
          Authorization:`Bearer ${SUPABASE_ANON_KEY}`
        }, body:JSON.stringify(payload), keepalive:true
      });
      if (!res.ok) return {ok:false,retry:res.status===429||res.status>=500};
      if (res.status===204) return {ok:true};
      const data=await res.json().catch(()=>null);
      return data?.ok===true ? data : {ok:false,retry:false};
    } catch { return {ok:false,retry:true}; }
  }

  async function saveProfileCustomization(prefs) {
    if (!getCurrentUser() || !session?.access_token) return {ok:false,message:"Sign in to personalize your profile."};
    try {
      const res = await authedFetch(baseUrl()+"/rest/v1/rpc/ff_save_profile_customization_v1", {
        method:"POST", body:JSON.stringify({p_avatar:prefs.avatar,p_country:prefs.country,p_frame:prefs.frame,p_title:prefs.title,p_badges:prefs.featured_badges})
      });
      const data=await res.json().catch(()=>null);
      return res.ok && data?.ok ? data : {ok:false,message:data?.message || "Could not save personalization. Try again."};
    } catch { return {ok:false,message:"Personalization is temporarily unavailable. Try again."}; }
  }

  global.FormulaQuestCloudLB = {
    saveProfileCustomization,
    recordAnonymousAnalytics,
    isConfigured,
    getPlayerId,
    getCurrentUser,
    getAccessToken,
    ensureOwnProfile,
    signUp,
    signIn,
    resetPassword,
    updatePassword,
    requestOwnEmailChange,
    fetchOwnEmailAssistance,
    fetchOwnAssistedEmailRecovery,
    actOwnAssistedEmailRecovery,
    updateDisplayName,
    fetchOwnUsernameStatus,
    updateFriendEmailPreference,
    updateProfilePreferences,
    consumeAuthCallbackFromUrl,
    signOut,
    saveCloudProgress,
    loadCloudProgress,
    fetchTopScores,
    fetchSprintWeek,
    submitScore,
    fetchTodayGlobalChat,
    saveGlobalChatMessage,
    fetchMyAccountState,
    acknowledgeMyWarning,
    deactivateOwnAccount,
    reactivateOwnAccount,
    deleteOwnAccount,
    adminSearchChatMessages,
    adminGetUserModerationDetail,
    adminModerateUser,
    adminListAuditLog,
    getUnreadNotificationCount,
    getMyNotifications,
    markNotificationRead,
    markNotificationUnread,
    dismissNotification,
    markAllNotificationsRead,
    getMyNotificationSettings,
    updateMyNotificationSettings,
    createSelfNotification,
    ensureDailyChallengeNotification,
    adminGetNotificationMeta,
    adminUpdateNotificationSettings,
    adminSendNotification,
    adminRecallNotification,
    adminResendNotification,
    adminListNotifications,
    adminGetUserNotifications,
    fetchShopProducts,
    fetchMyShopEntitlements,
    createTemplateCheckout,
    downloadPaidTemplate,
    adminListShopData,
    adminUpdateShopProduct,
    adminGrantShopEntitlement,
    fetchAppConfig,
    fetchProfileUsername,
    searchUsersByPrefix,
    fetchFriendships,
    sendFriendRequest,
    acceptFriendRequest,
    deleteFriendship,
    sendDuelInvite,
    fetchActiveIncomingDuelInvites,
    respondToDuelInvite,
    fetchPlayerPublicProfile,
    listPlayersDirectory,
    recordDuelMatch,
    recordBotDuelMatch,
    submitSupportRequest,
  };
})(window);
