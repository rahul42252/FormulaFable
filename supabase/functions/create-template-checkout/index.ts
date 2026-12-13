// Supabase Edge Function: Creates a Payoneer Checkout (Hosted LIST) or Stripe Checkout Session
// OR returns an admin-configured external product checkout_url.
// Deploy: supabase functions deploy create-template-checkout --no-verify-jwt
// Payoneer Secrets: PAYONEER_API_USERNAME, PAYONEER_API_TOKEN, PAYONEER_DIVISION, [PAYONEER_ENV=live|sandbox], [PAYONEER_WEBHOOK_SECRET], [PAYONEER_COUNTRY=US]
// Stripe Secret (optional alternative): STRIPE_SECRET_KEY

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: CORS_HEADERS });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "Method not allowed." }, 405);

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  const payoneerUser = (Deno.env.get("PAYONEER_API_USERNAME") || "").trim();
  const payoneerToken = (Deno.env.get("PAYONEER_API_TOKEN") || "").trim();
  const payoneerDivision = (Deno.env.get("PAYONEER_DIVISION") || "").trim();
  const payoneerEnv = (Deno.env.get("PAYONEER_ENV") || "live").trim().toLowerCase();
  const payoneerWebhookSecret = (Deno.env.get("PAYONEER_WEBHOOK_SECRET") || "").trim();
  const payoneerDefaultCountry = ((Deno.env.get("PAYONEER_COUNTRY") || "US").trim().toUpperCase().slice(0, 2)) || "US";
  const stripeSecretKey = (Deno.env.get("STRIPE_SECRET_KEY") || "").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: "Server configuration missing Supabase credentials." }, 500);
  }

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!jwt) {
    return jsonResponse({ ok: false, error: "Please sign in so purchased templates unlock on your account permanently." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
  const user = userData?.user;
  if (userErr || !user?.id || !user?.email) {
    return jsonResponse({ ok: false, error: "Invalid or expired session. Please sign in again." }, 401);
  }

  const payload = await req.json().catch(() => null);
  const sku = String(payload?.sku || "").trim();
  const returnUrlRaw = String(payload?.returnUrl || "").trim();
  const returnUrl = /^https?:\/\//i.test(returnUrlRaw) ? returnUrlRaw.split("#")[0].split("?")[0] : "https://rahul42252.github.io/FormulaFable/";
  const countryCode = ((String(payload?.country || payoneerDefaultCountry)).trim().toUpperCase().slice(0, 2)) || "US";

  if (!sku) return jsonResponse({ ok: false, error: "Product SKU is required." }, 400);

  const { data: product, error: prodErr } = await adminClient
    .from("shop_products")
    .select("*")
    .eq("sku", sku)
    .eq("is_active", true)
    .maybeSingle();

  if (prodErr || !product) {
    return jsonResponse({ ok: false, error: "Template product not found." }, 404);
  }

  if (product.is_free || product.price_cents <= 0) {
    return jsonResponse({ ok: true, free: true, public_url: product.public_url || null });
  }

  // 1. If Admin configured a custom Payment Link / Checkout URL, return it directly
  if (product.checkout_url && /^https:\/\//i.test(product.checkout_url)) {
    return jsonResponse({ ok: true, url: product.checkout_url, mode: "payment_link" });
  }

  const hasPayoneer = Boolean(payoneerUser && payoneerToken && payoneerDivision);
  const hasStripe = Boolean(stripeSecretKey);

  if (!hasPayoneer && !hasStripe) {
    return jsonResponse(
      {
        ok: false,
        needs_payment_setup: true,
        error: "Checkout is not configured yet. Add Payoneer Checkout secrets (PAYONEER_API_USERNAME, PAYONEER_API_TOKEN, PAYONEER_DIVISION), Stripe secrets, or a Checkout URL in Admin.",
      },
      503
    );
  }

  const provider = hasPayoneer ? "payoneer" : "stripe";
  const { data: orderRow, error: orderErr } = await adminClient
    .from("shop_orders")
    .insert({
      user_id: user.id,
      email: user.email,
      product_sku: product.sku,
      amount_cents: product.price_cents,
      currency: "usd",
      provider,
      status: "pending",
    })
    .select("id")
    .single();

  if (orderErr || !orderRow?.id) {
    return jsonResponse({ ok: false, error: "Could not initialize checkout order." }, 500);
  }

  const successUrl = `${returnUrl}?shop_checkout=success&sku=${encodeURIComponent(product.sku)}`;
  const cancelUrl = `${returnUrl}?shop_checkout=cancelled`;

  // 2. Payoneer Checkout Hosted Payment Page (LIST session)
  if (hasPayoneer) {
    const apiBase = payoneerEnv === "sandbox"
      ? "https://api.sandbox.oscato.com"
      : "https://api.live.oscato.com";
    const notifUrl = payoneerWebhookSecret
      ? `${supabaseUrl}/functions/v1/payoneer-webhook?token=${encodeURIComponent(payoneerWebhookSecret)}`
      : `${supabaseUrl}/functions/v1/payoneer-webhook`;

    const listBody = {
      transactionId: orderRow.id,
      integration: "HOSTED",
      operationType: "CHARGE",
      division: payoneerDivision,
      country: countryCode,
      payment: {
        amount: Number((product.price_cents / 100).toFixed(2)),
        currency: "USD",
        reference: `${product.title} (${product.sku})`.slice(0, 80),
      },
      customer: {
        number: user.id,
        email: user.email,
      },
      style: {
        hostedVersion: "v6",
        language: "en_US",
      },
      callback: {
        returnUrl: successUrl,
        cancelUrl,
        notificationUrl: notifUrl,
      },
    };

    const payoRes = await fetch(`${apiBase}/api/lists`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${payoneerUser}:${payoneerToken}`)}`,
        "Content-Type": "application/vnd.optile.payment.enterprise-v1-extensible+json",
        Accept: "application/vnd.optile.payment.enterprise-v1-extensible+json",
      },
      body: JSON.stringify(listBody),
    });

    const payoData = await payoRes.json().catch(() => ({}));
    const redirectUrl = payoData?.redirect?.url || payoData?.links?.redirect || "";
    const longId = payoData?.identification?.longId || null;

    if (!payoRes.ok || !redirectUrl) {
      return jsonResponse(
        {
          ok: false,
          error: payoData?.resultInfo || payoData?.interaction?.reason || "Payoneer Checkout session failed.",
        },
        502
      );
    }

    if (longId) {
      await adminClient
        .from("shop_orders")
        .update({ provider_session_id: longId })
        .eq("id", orderRow.id);
    }

    return jsonResponse({ ok: true, url: redirectUrl, mode: "payoneer_checkout", orderId: orderRow.id });
  }

  // 3. Stripe Checkout fallback
  const form = new URLSearchParams();
  form.set("mode", "payment");
  form.set("success_url", successUrl);
  form.set("cancel_url", cancelUrl);
  form.set("customer_email", user.email);
  form.set("client_reference_id", user.id);
  form.set("metadata[order_id]", orderRow.id);
  form.set("metadata[user_id]", user.id);
  form.set("metadata[product_sku]", product.sku);
  form.set("line_items[0][price_data][currency]", "usd");
  form.set("line_items[0][price_data][unit_amount]", String(product.price_cents));
  form.set("line_items[0][price_data][product_data][name]", product.title.slice(0, 80));
  form.set("line_items[0][price_data][product_data][description]", (product.tagline || "Formula Fable Excel Template (.xlsx)").slice(0, 200));
  form.set("line_items[0][quantity]", "1");

  const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${stripeSecretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  const stripeData = await stripeRes.json().catch(() => ({}));
  if (!stripeRes.ok || !stripeData?.url) {
    return jsonResponse(
      { ok: false, error: stripeData?.error?.message || "Stripe checkout session failed." },
      502
    );
  }

  await adminClient
    .from("shop_orders")
    .update({ provider_session_id: stripeData.id })
    .eq("id", orderRow.id);

  return jsonResponse({ ok: true, url: stripeData.url, mode: "stripe_checkout" });
});
