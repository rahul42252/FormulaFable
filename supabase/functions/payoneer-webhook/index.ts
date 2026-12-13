// Supabase Edge Function: Receives Payoneer Checkout notificationUrl callbacks,
// verifies optional token AND verifies transaction status server-to-server via Payoneer GET /api/lists/{longId},
// then marks shop_orders paid and unlocks purchased Excel templates for the player.
// Deploy: supabase functions deploy payoneer-webhook --no-verify-jwt
// Secrets: PAYONEER_API_USERNAME, PAYONEER_API_TOKEN, [PAYONEER_ENV=live|sandbox], [PAYONEER_WEBHOOK_SECRET]

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST" && req.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  const payoneerUser = (Deno.env.get("PAYONEER_API_USERNAME") || "").trim();
  const payoneerToken = (Deno.env.get("PAYONEER_API_TOKEN") || "").trim();
  const payoneerEnv = (Deno.env.get("PAYONEER_ENV") || "live").trim().toLowerCase();
  const webhookSecret = (Deno.env.get("PAYONEER_WEBHOOK_SECRET") || "").trim();

  if (!supabaseUrl || !serviceRoleKey || !payoneerUser || !payoneerToken) {
    return new Response("Missing Payoneer or Supabase server configuration", { status: 500 });
  }

  const url = new URL(req.url);
  if (webhookSecret) {
    const incomingToken = url.searchParams.get("token") || "";
    if (!incomingToken || !timingSafeEqualStr(incomingToken, webhookSecret)) {
      return new Response("Invalid webhook token", { status: 401 });
    }
  }

  // Payoneer sends notifications either as POST (JSON or form) or GET query params
  let payload: Record<string, unknown> = {};
  if (req.method === "POST") {
    const ct = (req.headers.get("content-type") || "").toLowerCase();
    const raw = await req.text().catch(() => "");
    if (ct.includes("application/json")) {
      try {
        payload = JSON.parse(raw || "{}") || {};
      } catch {
        payload = {};
      }
    } else {
      const sp = new URLSearchParams(raw);
      sp.forEach((v, k) => {
        payload[k] = v;
      });
    }
  }
  url.searchParams.forEach((v, k) => {
    if (!(k in payload)) payload[k] = v;
  });

  const transactionId = String(
    payload.transactionId || (payload.identification as any)?.transactionId || ""
  ).trim();
  const notifLongId = String(
    payload.longId || (payload.identification as any)?.longId || ""
  ).trim();

  if (!transactionId && !notifLongId) {
    return new Response(JSON.stringify({ received: true, skipped: "Missing transactionId/longId" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let orderQuery = adminClient.from("shop_orders").select("*");
  if (transactionId) {
    orderQuery = orderQuery.eq("id", transactionId);
  } else {
    orderQuery = orderQuery.eq("provider_session_id", notifLongId);
  }
  const { data: orderRow } = await orderQuery.maybeSingle();

  if (!orderRow) {
    return new Response(JSON.stringify({ received: true, skipped: "Order not found" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (orderRow.status === "paid") {
    return new Response(JSON.stringify({ ok: true, already_paid: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const listLongId = String(orderRow.provider_session_id || notifLongId || "").trim();
  if (!listLongId) {
    return new Response("Missing Payoneer LIST longId for verification", { status: 400 });
  }

  // Server-to-server authoritative check directly against Payoneer Checkout API
  const apiBase = payoneerEnv === "sandbox"
    ? "https://api.sandbox.oscato.com"
    : "https://api.live.oscato.com";

  const verifyRes = await fetch(`${apiBase}/api/lists/${encodeURIComponent(listLongId)}`, {
    method: "GET",
    headers: {
      Authorization: `Basic ${btoa(`${payoneerUser}:${payoneerToken}`)}`,
      Accept: "application/vnd.optile.payment.enterprise-v1-extensible+json",
    },
  });

  if (!verifyRes.ok) {
    return new Response("Could not verify LIST status with Payoneer", { status: 502 });
  }

  const listData = await verifyRes.json().catch(() => ({}));
  const listStatusCode = String(
    listData?.status?.code || listData?.statusCode || payload.statusCode || ""
  ).toLowerCase();

  if (listStatusCode !== "charged" && listStatusCode !== "paid_out") {
    if (listStatusCode === "canceled" || listStatusCode === "cancelled" || listStatusCode === "declined" || listStatusCode === "failed") {
      await adminClient
        .from("shop_orders")
        .update({ status: "failed" })
        .eq("id", orderRow.id);
    }
    return new Response(JSON.stringify({ ok: true, status: listStatusCode || "pending" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  await adminClient
    .from("shop_orders")
    .update({ status: "paid", provider_session_id: listLongId })
    .eq("id", orderRow.id);

  const sku = String(orderRow.product_sku || "").trim();
  const userId = String(orderRow.user_id || "").trim();
  if (!userId || !sku) {
    return new Response(JSON.stringify({ received: true, skipped: "Order missing user/sku" }), { status: 200 });
  }

  const { data: prod } = await adminClient
    .from("shop_products")
    .select("*")
    .eq("sku", sku)
    .maybeSingle();

  const toUnlock = new Set<string>([sku]);
  if (Array.isArray(prod?.included_skus)) {
    prod.included_skus.forEach((child: string) => toUnlock.add(child));
  }

  const rows = Array.from(toUnlock).map((itemSku) => ({
    user_id: userId,
    product_sku: itemSku,
    order_id: orderRow.id,
    note: `Purchased via Payoneer Checkout (${sku})`,
  }));

  await adminClient.from("shop_entitlements").upsert(rows, { onConflict: "user_id,product_sku" });

  await adminClient.from("notifications").insert({
    type: "offer",
    title: "Excel Template Unlocked!",
    body: `${prod?.title || sku} is now unlocked on your account and ready to download in the Templates Shop.`,
    priority: "high",
    audience: "user",
    target_user_id: userId,
    action_type: "open_screen",
    action_label: "Open Shop",
    action_target: "shop",
    is_active: true,
    metadata: { source: "payoneer_purchase", sku },
  });

  return new Response(JSON.stringify({ ok: true, unlocked: rows.length }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
