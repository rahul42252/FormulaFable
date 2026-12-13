// Supabase Edge Function: Verifies Stripe Checkout webhook and unlocks purchased Excel templates.
// Deploy: supabase functions deploy stripe-webhook --no-verify-jwt
// Secret: STRIPE_WEBHOOK_SECRET, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function hexFromBytes(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifyStripeSignature(rawBody: string, sigHeader: string, secret: string): Promise<boolean> {
  const parts = sigHeader.split(",").map((p) => p.trim());
  const timestamp = parts.find((p) => p.startsWith("t="))?.slice(2);
  const v1Sigs = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
  if (!timestamp || v1Sigs.length === 0) return false;

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signed = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${timestamp}.${rawBody}`)
  );
  const expectedHex = hexFromBytes(new Uint8Array(signed));
  return v1Sigs.some((sig) => timingSafeEqualStr(sig, expectedHex));
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  const webhookSecret = (Deno.env.get("STRIPE_WEBHOOK_SECRET") || "").trim();

  if (!supabaseUrl || !serviceRoleKey || !webhookSecret) {
    return new Response("Missing configuration", { status: 500 });
  }

  const rawBody = await req.text();
  const sigHeader = req.headers.get("stripe-signature") || "";
  const valid = await verifyStripeSignature(rawBody, sigHeader, webhookSecret);
  if (!valid) {
    return new Response("Invalid Stripe signature", { status: 400 });
  }

  const event = JSON.parse(rawBody);
  if (event?.type !== "checkout.session.completed") {
    return new Response(JSON.stringify({ received: true }), { status: 200 });
  }

  const sessionObj = event.data?.object || {};
  const userId = String(sessionObj.metadata?.user_id || sessionObj.client_reference_id || "").trim();
  const sku = String(sessionObj.metadata?.product_sku || "").trim();
  const orderId = String(sessionObj.metadata?.order_id || "").trim();

  if (!userId || !sku) {
    return new Response(JSON.stringify({ received: true, skipped: "Missing user_id or sku" }), { status: 200 });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (orderId) {
    await adminClient
      .from("shop_orders")
      .update({ status: "paid", provider_session_id: sessionObj.id || null })
      .eq("id", orderId);
  } else if (sessionObj.id) {
    await adminClient
      .from("shop_orders")
      .update({ status: "paid" })
      .eq("provider_session_id", sessionObj.id);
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
    order_id: orderId || null,
    note: `Purchased via Stripe (${sku})`,
  }));

  await adminClient.from("shop_entitlements").upsert(rows, { onConflict: "user_id,product_sku" });

  // Notify player cleanly in-game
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
    metadata: { source: "stripe_purchase", sku },
  });

  return new Response(JSON.stringify({ ok: true, unlocked: rows.length }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
