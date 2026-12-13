// Supabase Edge Function: Verifies buyer ownership and issues a 60-second signed URL
// for paid .xlsx templates stored in private bucket `paid-templates`.
// Deploy: supabase functions deploy download-template --no-verify-jwt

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
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: "Missing Supabase credentials." }, 500);
  }

  const payload = await req.json().catch(() => null);
  const sku = String(payload?.sku || "").trim();
  if (!sku) return jsonResponse({ ok: false, error: "Product SKU is required." }, 400);

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: product } = await adminClient
    .from("shop_products")
    .select("*")
    .eq("sku", sku)
    .maybeSingle();

  if (!product) {
    return jsonResponse({ ok: false, error: "Template not found." }, 404);
  }

  if (product.is_free && product.public_url) {
    return jsonResponse({ ok: true, url: product.public_url, filename: `${sku}.xlsx` });
  }

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!jwt) {
    return jsonResponse({ ok: false, error: "Sign in to download purchased templates." }, 401);
  }

  const { data: userData, error: userErr } = await adminClient.auth.getUser(jwt);
  const user = userData?.user;
  if (userErr || !user?.id) {
    return jsonResponse({ ok: false, error: "Invalid or expired session." }, 401);
  }

  // Check direct entitlement OR Vault/Pack entitlement OR active admin role
  const [{ data: ents }, { data: prof }] = await Promise.all([
    adminClient.from("shop_entitlements").select("product_sku").eq("user_id", user.id),
    adminClient.from("profiles").select("role, account_status").eq("id", user.id).maybeSingle(),
  ]);

  const ownedSet = new Set((ents || []).map((e: any) => e.product_sku));
  const isAdmin = prof?.role === "admin" && prof?.account_status === "active";

  let authorized = isAdmin || ownedSet.has(sku) || ownedSet.has("vault-all-18");
  if (!authorized && ownedSet.size > 0) {
    const { data: ownedPacks } = await adminClient
      .from("shop_products")
      .select("sku, included_skus")
      .in("sku", Array.from(ownedSet));
    for (const pack of ownedPacks || []) {
      if (Array.isArray(pack.included_skus) && pack.included_skus.includes(sku)) {
        authorized = true;
        break;
      }
    }
  }

  if (!authorized) {
    return jsonResponse({ ok: false, error: "Purchase required to download this template." }, 403);
  }

  if (!product.storage_path) {
    return jsonResponse({ ok: false, error: "This item is a bundle; download any included workbook directly." }, 400);
  }

  const { data: signed, error: signErr } = await adminClient.storage
    .from("paid-templates")
    .createSignedUrl(product.storage_path, 60, { download: product.storage_path });

  if (signErr || !signed?.signedUrl) {
    return jsonResponse(
      { ok: false, error: signErr?.message || "Template file not uploaded to private Storage bucket paid-templates yet." },
      404
    );
  }

  return jsonResponse({
    ok: true,
    url: signed.signedUrl,
    filename: product.storage_path,
  });
});
