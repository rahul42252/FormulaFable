// Supabase Edge Function: Permanently deletes the signed-in user's account,
// deletes their personal/game data, anonymizes chat messages, preserves audit logs,
// and removes the auth.users record using SUPABASE_SERVICE_ROLE_KEY.
//
// Deploy:
//   supabase functions deploy delete-account --no-verify-jwt
// (JWT is verified explicitly inside this function via auth.getUser(jwt).)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405);
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  const anonKey = (Deno.env.get("SUPABASE_ANON_KEY") || req.headers.get("apikey") || "").trim();

  if (!supabaseUrl || !serviceRoleKey || !anonKey) {
    return jsonResponse(
      { ok: false, error: "Server configuration missing Supabase credentials." },
      500
    );
  }

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!jwt) {
    return jsonResponse({ ok: false, error: "Missing authorization session." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Verify caller JWT
  const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
  const caller = userData?.user;
  if (userErr || !caller?.id || !caller?.email) {
    return jsonResponse({ ok: false, error: "Invalid or expired session. Please log in again." }, 401);
  }

  // 2. Validate DELETE confirmation and password re-entry
  const payload = await req.json().catch(() => null);
  const confirmation = String(payload?.confirmation || "").trim();
  const password = String(payload?.password || "");

  if (confirmation !== "DELETE") {
    return jsonResponse({ ok: false, error: 'Please type "DELETE" in all caps to confirm.' }, 400);
  }
  if (!password) {
    return jsonResponse({ ok: false, error: "Please enter your current password to confirm deletion." }, 400);
  }

  const pwRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: caller.email,
      password,
    }),
  });

  if (!pwRes.ok) {
    return jsonResponse({ ok: false, error: "Incorrect password. Account deletion cancelled." }, 403);
  }

  const uid = caller.id;

  // 3. Enforce restriction check: banned or actively suspended users cannot delete to escape moderation
  const { data: prof, error: profErr } = await adminClient
    .from("profiles")
    .select("id, account_status, status_until, status_reason")
    .eq("id", uid)
    .maybeSingle();

  if (profErr) {
    return jsonResponse({ ok: false, error: "Could not verify account status." }, 500);
  }

  if (prof) {
    if (prof.account_status === "banned") {
      return jsonResponse(
        { ok: false, error: "Banned accounts cannot be deleted." },
        403
      );
    }
    if (
      prof.account_status === "suspended" &&
      (!prof.status_until || new Date(prof.status_until).getTime() > Date.now())
    ) {
      return jsonResponse(
        {
          ok: false,
          error: "Suspended accounts cannot be deleted until the suspension ends.",
        },
        403
      );
    }
  }

  // 4. Anonymize chat messages (keep text & audit trail, remove user_id, mark username [deleted user])
  const { error: chatAnonErr } = await adminClient
    .from("global_chat_messages")
    .update({
      user_id: null,
      username: "[deleted user]",
      name: "[deleted user]",
    })
    .eq("user_id", uid);

  if (chatAnonErr) {
    return jsonResponse({ ok: false, error: "Failed to anonymize chat messages." }, 500);
  }

  // 5. Delete caller's notification read rows, personal notifications, friendships, duel invites, duel matches, saved progress & leaderboard scores
  const { error: createdByClearErr } = await adminClient
    .from("notifications")
    .update({ created_by: null })
    .eq("created_by", uid);

  if (createdByClearErr) {
    return jsonResponse({ ok: false, error: "Failed to detach authored broadcast notifications." }, 500);
  }

  const cleanupOps = [
    adminClient.from("notification_reads").delete().eq("user_id", uid),
    adminClient.from("notifications").delete().eq("target_user_id", uid).eq("audience", "user"),
    adminClient.from("friendships").delete().or(`requester_id.eq.${uid},addressee_id.eq.${uid}`),
    adminClient.from("duel_invites").delete().or(`sender_id.eq.${uid},receiver_id.eq.${uid}`),
    adminClient.from("duel_matches").delete().or(`player1_id.eq.${uid},player2_id.eq.${uid}`),
    adminClient.from("player_progress").delete().eq("user_id", uid),
    adminClient.from("leaderboard").delete().eq("player_id", uid),
  ];

  const results = await Promise.all(cleanupOps);
  for (const r of results) {
    if (r.error) {
      return jsonResponse({ ok: false, error: "Failed to remove personal game records." }, 500);
    }
  }

  // Clean optional shop & admin tables if present
  await adminClient.from("shop_entitlements").delete().eq("user_id", uid);
  await adminClient.from("shop_orders").update({ user_id: null, email: "[deleted]" }).eq("user_id", uid);
  await adminClient.from("admin_users").delete().eq("user_id", uid);

  // Note: moderation_actions rows remain in the audit log with target_user_id set to NULL on user delete.
  const { error: profDelErr } = await adminClient.from("profiles").delete().eq("id", uid);
  if (profDelErr) {
    return jsonResponse({ ok: false, error: "Failed to delete player profile." }, 500);
  }

  // 6. Permanently delete auth user
  const { error: authDelErr } = await adminClient.auth.admin.deleteUser(uid);
  if (authDelErr) {
    return jsonResponse(
      { ok: false, error: authDelErr.message || "Failed to delete authentication user." },
      500
    );
  }

  return jsonResponse({
    ok: true,
    message: "Your account and personal data have been permanently deleted.",
  });
});
