// Supabase Edge Function: Admin-only broadcast email to all active users with confirmed emails.
// Reuses configured Gmail SMTP (`GMAIL_USER` + `GMAIL_APP_PASSWORD`), custom SMTP, or Resend (`RESEND_API_KEY`).
// Deploy: supabase functions deploy admin-broadcast-email --no-verify-jwt
// (Verifies Admin JWT explicitly against auth.getUser() + profiles.role = 'admin'.)

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.10";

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

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMessageHtml(subject: string, bodyText: string, ctaLabel: string, ctaUrl: string): string {
  const safeSubject = escapeHtml(subject);
  const paragraphs = bodyText
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block
        .split("\n")
        .map((l) => escapeHtml(l.trim()))
        .filter(Boolean);
      if (!lines.length) return "";
      const isBulletBlock = lines.every((l) => /^[-*•]\s+/.test(l));
      if (isBulletBlock) {
        const items = lines
          .map((l) => `<li style="margin:6px 0;">${l.replace(/^[-*•]\s+/, "")}</li>`)
          .join("");
        return `<ul style="margin:12px 0;padding-left:20px;color:#1f2937;">${items}</ul>`;
      }
      return `<p style="margin:12px 0;color:#1f2937;line-height:1.6;">${lines.join("<br>")}</p>`;
    })
    .filter(Boolean)
    .join("");

  const safeCtaUrl = /^https:\/\//i.test(ctaUrl) ? escapeHtml(ctaUrl) : "https://rahul42252.github.io/FormulaFable/";
  const safeCtaLabel = escapeHtml(ctaLabel || "Open Formula Fable");

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f0f7f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d1fae5;border-radius:16px;overflow:hidden;box-shadow:0 8px 24px rgba(16,124,65,0.08);">
      <div style="background:linear-gradient(135deg,#0b5d31,#107c41);padding:20px 24px;color:#ffffff;">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Formula Fable</div>
        <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;">${safeSubject}</h1>
      </div>
      <div style="padding:22px 24px;font-size:15px;">
        ${paragraphs}
        <div style="margin:24px 0 10px;">
          <a href="${safeCtaUrl}" style="display:inline-block;background:#107c41;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px;">${safeCtaLabel}</a>
        </div>
      </div>
      <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e5e7eb;font-size:12px;color:#64748b;">
        Sent to confirmed Formula Fable players · <a href="${safeCtaUrl}" style="color:#107c41;">Formula Fable</a>
      </div>
    </div>
  </body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: CORS_HEADERS });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "Method not allowed." }, 405);

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  const gameUrl = (Deno.env.get("GAME_URL") || "https://rahul42252.github.io/FormulaFable/").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ ok: false, error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY." }, 500);
  }

  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!jwt) {
    return jsonResponse({ ok: false, error: "Missing authorization session." }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerData, error: callerErr } = await adminClient.auth.getUser(jwt);
  const caller = callerData?.user;
  if (callerErr || !caller?.id) {
    return jsonResponse({ ok: false, error: "Invalid or expired session." }, 401);
  }

  const { data: callerProf } = await adminClient
    .from("profiles")
    .select("role, account_status")
    .eq("id", caller.id)
    .maybeSingle();

  if (callerProf?.role !== "admin" || callerProf?.account_status !== "active") {
    return jsonResponse({ ok: false, error: "Forbidden: active admin account required." }, 403);
  }

  const body = await req.json().catch(() => null);
  const subject = String(body?.subject || "").trim().slice(0, 140);
  const messageBody = String(body?.body || "").trim().slice(0, 6000);
  const ctaLabel = String(body?.ctaLabel || "Open Excel Templates Shop").trim().slice(0, 60);
  const ctaUrl = String(body?.ctaUrl || gameUrl).trim();
  const dryRun = body?.dryRun === true;

  if (!subject || !messageBody) {
    return jsonResponse({ ok: false, error: "Email subject and body are required." }, 400);
  }

  // Gather active profile statuses
  const profileStatusMap = new Map<string, string>();
  const { data: allProfiles, error: profListErr } = await adminClient
    .from("profiles")
    .select("id, account_status");
  if (profListErr) {
    return jsonResponse({ ok: false, error: "Could not read profile statuses." }, 500);
  }
  for (const p of allProfiles || []) {
    profileStatusMap.set(String(p.id), String(p.account_status || "active"));
  }

  // Paginate auth.users to collect every confirmed email user
  const recipientMap = new Map<string, string>();
  let page = 1;
  const perPage = 200;
  while (true) {
    const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (listErr) {
      return jsonResponse({ ok: false, error: listErr.message || "Could not list auth users." }, 500);
    }
    const users = listData?.users || [];
    for (const u of users) {
      if (!u?.email || !u?.email_confirmed_at) continue;
      const acctStatus = profileStatusMap.get(String(u.id)) || "active";
      if (acctStatus !== "active") continue;
      const lower = String(u.email).trim().toLowerCase();
      if (lower && !recipientMap.has(lower)) {
        recipientMap.set(lower, String(u.email).trim());
      }
    }
    if (users.length < perPage) break;
    page += 1;
    if (page > 50) break;
  }

  const recipients = Array.from(recipientMap.values());
  if (dryRun) {
    return jsonResponse({ ok: true, dryRun: true, totalConfirmed: recipients.length });
  }

  const gmailUser = (Deno.env.get("GMAIL_USER") || "").trim();
  const gmailPass = (Deno.env.get("GMAIL_APP_PASSWORD") || "").trim();
  const smtpHost = (Deno.env.get("SMTP_HOST") || (gmailUser ? "smtp.gmail.com" : "")).trim();
  const smtpPort = Number(Deno.env.get("SMTP_PORT") || 465);
  const smtpUser = (Deno.env.get("SMTP_USER") || gmailUser).trim();
  const smtpPass = (Deno.env.get("SMTP_PASS") || gmailPass).trim();
  const resendApiKey = (Deno.env.get("RESEND_API_KEY") || "").trim();
  const emailFrom = (
    Deno.env.get("EMAIL_FROM") ||
    (smtpUser ? `Formula Fable <${smtpUser}>` : "Formula Fable <onboarding@resend.dev>")
  ).trim();

  if (!(smtpHost && smtpUser && smtpPass) && !resendApiKey) {
    return jsonResponse(
      { ok: false, error: "No email provider secret configured (GMAIL_USER + GMAIL_APP_PASSWORD or RESEND_API_KEY)." },
      500
    );
  }

  const html = formatMessageHtml(subject, messageBody, ctaLabel, ctaUrl);
  const text = `${subject}\n\n${messageBody}\n\n${ctaLabel}: ${ctaUrl}`;

  let sentCount = 0;
  let failedCount = 0;
  const errors: string[] = [];

  const transporter =
    smtpHost && smtpUser && smtpPass
      ? nodemailer.createTransport({
          host: smtpHost,
          port: smtpPort,
          secure: smtpPort === 465,
          auth: { user: smtpUser, pass: smtpPass },
        })
      : null;

  for (const toEmail of recipients) {
    try {
      if (transporter) {
        await transporter.sendMail({
          from: emailFrom,
          to: toEmail,
          subject,
          html,
          text,
        });
      } else {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: emailFrom,
            to: [toEmail],
            subject,
            html,
            text,
          }),
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson?.message || `HTTP ${res.status}`);
        }
      }
      sentCount += 1;
    } catch (err: any) {
      failedCount += 1;
      if (errors.length < 5) {
        errors.push(String(err?.message || "Send failed").slice(0, 120));
      }
    }
    await new Promise((r) => setTimeout(r, 120));
  }

  return jsonResponse({
    ok: true,
    totalConfirmed: recipients.length,
    sentCount,
    failedCount,
    errors,
  });
});
