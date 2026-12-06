// Supabase Edge Function: Sends an email whenever a new pending friend request is inserted.
// Supports Gmail SMTP (`GMAIL_USER` + `GMAIL_APP_PASSWORD`), custom SMTP (`SMTP_HOST`/`SMTP_USER`/`SMTP_PASS`), or Resend (`RESEND_API_KEY`).
// Deploy via: supabase functions deploy friend-request-email --no-verify-jwt
// Or paste into Supabase Dashboard -> Edge Functions -> New Function ("friend-request-email").
//
// Required Secrets (pick ONE provider):
//   Option A — Gmail SMTP (Port 465 TLS):
//     GMAIL_USER         = formulafable@gmail.com
//     GMAIL_APP_PASSWORD = 16-char Google App Password
//   Option B — Custom SMTP:
//     SMTP_HOST, SMTP_PORT (default 465), SMTP_USER, SMTP_PASS, EMAIL_FROM
//   Option C — Resend API:
//     RESEND_API_KEY, EMAIL_FROM
//
// Security & Links:
//   FRIEND_EMAIL_WEBHOOK_SECRET = Shared random secret sent via x-webhook-secret header from Database Webhook
//   GAME_URL                    = https://rahul42252.github.io/FormulaFable/

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.10";

function escapeHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function sendNotificationEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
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

  if (smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
    const info = await transporter.sendMail({
      from: emailFrom,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
    return { ok: true, id: info?.messageId || "smtp-sent" };
  }

  if (resendApiKey) {
    const emailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
      }),
    });
    const emailData = await emailRes.json().catch(() => ({}));
    if (!emailRes.ok) {
      return { ok: false, error: JSON.stringify(emailData) };
    }
    return { ok: true, id: emailData?.id || "resend-sent" };
  }

  return {
    ok: false,
    error: "No email provider configured. Set GMAIL_USER + GMAIL_APP_PASSWORD (or SMTP_* or RESEND_API_KEY).",
  };
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const expectedSecret = (Deno.env.get("FRIEND_EMAIL_WEBHOOK_SECRET") || "").trim();
  if (expectedSecret) {
    const incomingSecret = (req.headers.get("x-webhook-secret") || "").trim();
    if (!incomingSecret || !safeEqual(incomingSecret, expectedSecret)) {
      return new Response(JSON.stringify({ ok: false, error: "Unauthorized webhook caller" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const gameUrl = (Deno.env.get("GAME_URL") || "https://rahul42252.github.io/FormulaFable/").trim();

  if (!supabaseUrl || !serviceRoleKey) {
    return new Response(
      JSON.stringify({ ok: false, error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const body = await req.json().catch(() => null);
  const eventType = String(body?.type || "").toUpperCase();
  const table = String(body?.table || "");
  const record = body?.record || body;

  if ((eventType && eventType !== "INSERT") || (table && table !== "friendships")) {
    return new Response(JSON.stringify({ ok: true, skipped: "Not a friendships INSERT event" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const friendshipId = String(record?.id || "");
  const requesterId = String(record?.requester_id || "");
  const addresseeId = String(record?.addressee_id || "");
  const status = String(record?.status || "");

  if (!friendshipId || !requesterId || !addresseeId || status !== "pending") {
    return new Response(JSON.stringify({ ok: true, skipped: "Not a pending friend request" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Claim idempotency lock if email_notified_at column exists
  const nowIso = new Date().toISOString();
  const lockCheck = await adminClient
    .from("friendships")
    .update({ email_notified_at: nowIso })
    .eq("id", friendshipId)
    .is("email_notified_at", null)
    .select("id");

  if (!lockCheck.error && Array.isArray(lockCheck.data) && lockCheck.data.length === 0) {
    return new Response(JSON.stringify({ ok: true, skipped: "Already notified" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const [{ data: addresseeData, error: userErr }, { data: profiles }] = await Promise.all([
    adminClient.auth.admin.getUserById(addresseeId),
    adminClient.from("profiles").select("*").in("id", [requesterId, addresseeId]),
  ]);

  if (userErr || !addresseeData?.user?.email) {
    return new Response(JSON.stringify({ ok: true, skipped: "Recipient has no verified email" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const recipientUser = addresseeData.user;
  const profileMap = new Map<string, any>();
  if (Array.isArray(profiles)) {
    for (const p of profiles) profileMap.set(p.id, p);
  }
  const addresseeProfile = profileMap.get(addresseeId);
  const requesterProfile = profileMap.get(requesterId);

  if (
    recipientUser.user_metadata?.email_friend_requests === false ||
    addresseeProfile?.email_friend_requests === false
  ) {
    return new Response(JSON.stringify({ ok: true, skipped: "Recipient opted out of friend request emails" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const senderName = String(requesterProfile?.username || "A Formula Fable player").slice(0, 28);
  const recipientName = String(
    addresseeProfile?.username || recipientUser.user_metadata?.full_name || "Excel Explorer"
  ).slice(0, 28);

  const safeSender = escapeHtml(senderName);
  const safeRecipient = escapeHtml(recipientName);
  const safeUrl = escapeHtml(gameUrl);

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#eef7f2;padding:32px 16px;">
      <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #d4e6dc;border-top:5px solid #107c41;border-radius:16px;padding:28px 26px;">
        <div style="font-weight:800;font-size:15px;color:#107c41;margin-bottom:10px;">fx Formula Fable</div>
        <h2 style="margin:0 0 10px;color:#0f291e;font-size:21px;">New Friend Request!</h2>
        <p style="margin:0 0 18px;color:#1c382a;font-size:15px;line-height:1.55;">
          Hi <strong>${safeRecipient}</strong>,<br /><br />
          <strong>${safeSender}</strong> sent you a friend request on Formula Fable. Accept it to challenge them to live spreadsheet duels!
        </p>
        <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#107c41;color:#ffffff;text-decoration:none;font-weight:700;border-radius:10px;font-size:15px;">
          Open Formula Fable
        </a>
        <p style="margin:22px 0 0;color:#4b6558;font-size:12px;line-height:1.5;">
          You can turn off friend request emails anytime inside your Player Profile settings in Formula Fable.
        </p>
      </div>
    </div>
  `.trim();

  const text = `Hi ${recipientName},\n\n${senderName} sent you a friend request on Formula Fable! Open ${gameUrl} and check your Friends -> Requests tab to accept or decline.\n`;

  const result = await sendNotificationEmail({
    to: recipientUser.email,
    subject: `${senderName} sent you a Friend Request on Formula Fable!`,
    html,
    text,
  });

  if (!result.ok) {
    return new Response(
      JSON.stringify({ ok: false, error: result.error || "Email delivery failed" }),
      { status: 502, headers: { "Content-Type": "application/json" } }
    );
  }

  return new Response(JSON.stringify({ ok: true, id: result.id || null }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
