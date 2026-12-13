// Supabase Edge Function: Receives Contact Support submissions, validates sender email + domain MX,
// emails a confirmation copy to the user first, and delivers the support ticket to Formula Fable support.
// Uses existing Gmail SMTP (`GMAIL_USER` + `GMAIL_APP_PASSWORD`), custom SMTP, or Resend (`RESEND_API_KEY`).
//
// Deploy: supabase functions deploy contact-support --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.10";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_TOPICS = new Set([
  "General Support",
  "Bug / Error Report",
  "Templates & Shop",
  "Account & Moderation",
  "Partnership / Other",
]);

const TYPO_DOMAINS: Record<string, string> = {
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gmil.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "gnail.com": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "hotmal.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "outlok.com": "outlook.com",
  "outloo.com": "outlook.com",
  "outllok.com": "outlook.com",
  "iclod.com": "icloud.com",
  "icoud.com": "icloud.com",
};

const BLOCKED_DOMAINS = new Set([
  "example.com",
  "example.org",
  "example.net",
  "test.com",
  "invalid",
  "localhost",
  "mailinator.com",
  "10minutemail.com",
  "guerrillamail.com",
  "yopmail.com",
  "tempmail.com",
  "trashmail.com",
]);

// Best-effort in-memory per-isolate cooldown against automated bursts.
const recentSubmissions = new Map<string, number>();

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

function formatMessageParagraphs(text: string): string {
  const safeBlocks = String(text || "")
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const lines = block
        .split("\n")
        .map((l) => escapeHtml(l))
        .filter((l) => l.length > 0);
      if (!lines.length) return "";
      return `<p style="margin:0 0 10px 0;color:#111827;font-size:15px;line-height:1.6;">${lines.join("<br>")}</p>`;
    })
    .filter(Boolean)
    .join("");
  return safeBlocks || `<p style="margin:0;color:#111827;font-size:15px;line-height:1.6;">${escapeHtml(text)}</p>`;
}

function validateEmailSyntax(rawEmail: string): { ok: boolean; email: string; domain: string; error?: string } {
  const email = String(rawEmail || "").trim().toLowerCase();
  if (!email || email.length > 254) {
    return { ok: false, email, domain: "", error: "Please enter a valid email address." };
  }
  const emailRe = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
  if (!emailRe.test(email)) {
    return { ok: false, email, domain: "", error: "Please enter a valid email address (e.g. name@example.com)." };
  }
  const [localPart, domain] = email.split("@");
  if (!localPart || !domain || localPart.startsWith(".") || localPart.endsWith(".") || localPart.includes("..")) {
    return { ok: false, email, domain: domain || "", error: "Your email address contains an invalid dot placement." };
  }
  if (TYPO_DOMAINS[domain]) {
    return {
      ok: false,
      email,
      domain,
      error: `Did you mean @${TYPO_DOMAINS[domain]}? Please correct your email address so we can reply.`,
    };
  }
  if (BLOCKED_DOMAINS.has(domain)) {
    return {
      ok: false,
      email,
      domain,
      error: "Please enter a real personal or work email address so our reply reaches you.",
    };
  }
  const tld = domain.split(".").pop() || "";
  if (tld.length < 2 || /^\d+$/.test(tld)) {
    return { ok: false, email, domain, error: "Please enter an email address with a valid domain." };
  }
  return { ok: true, email, domain };
}

async function verifyDomainCanReceiveEmail(domain: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const mxRecords = await Deno.resolveDns(domain, "MX");
    if (Array.isArray(mxRecords) && mxRecords.length > 0) {
      const validMx = mxRecords.some((r) => Boolean(r.exchange && String(r.exchange).trim() !== "."));
      if (validMx) return { ok: true };
      return {
        ok: false,
        error: `The domain "${domain}" does not accept emails. Please double-check your email address.`,
      };
    }
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) {
      return {
        ok: false,
        error: `The email domain "${domain}" was not found. Please check for typos.`,
      };
    }
    // Transient DNS lookup failure — try fallback A record before blocking legitimate senders.
  }
  try {
    const aRecords = await Deno.resolveDns(domain, "A");
    if (Array.isArray(aRecords) && aRecords.length > 0) {
      return { ok: true };
    }
  } catch (err) {
    if (err instanceof Deno.errors.NotFound) {
      return {
        ok: false,
        error: `The email domain "${domain}" does not exist. Please check your email address.`,
      };
    }
  }
  return {
    ok: false,
    error: `We could not verify mail servers for "${domain}". Please check your email address.`,
  };
}

function buildMailTransportConfig() {
  const gmailUser = (Deno.env.get("GMAIL_USER") || "").trim();
  const gmailPass = (Deno.env.get("GMAIL_APP_PASSWORD") || "").trim();
  const smtpHost = (Deno.env.get("SMTP_HOST") || (gmailUser ? "smtp.gmail.com" : "")).trim();
  const smtpPort = Number(Deno.env.get("SMTP_PORT") || 465);
  const smtpUser = (Deno.env.get("SMTP_USER") || gmailUser).trim();
  const smtpPass = (Deno.env.get("SMTP_PASS") || gmailPass).trim();
  const resendApiKey = (Deno.env.get("RESEND_API_KEY") || "").trim();
  const emailFrom = (
    Deno.env.get("EMAIL_FROM") ||
    (smtpUser ? `Formula Fable Support <${smtpUser}>` : "Formula Fable Support <onboarding@resend.dev>")
  ).trim();
  const supportInbox = (
    Deno.env.get("SUPPORT_TO_EMAIL") ||
    gmailUser ||
    smtpUser ||
    "formulafable@gmail.com"
  ).trim();

  return { smtpHost, smtpPort, smtpUser, smtpPass, resendApiKey, emailFrom, supportInbox };
}

async function sendEmail(
  cfg: ReturnType<typeof buildMailTransportConfig>,
  opts: { to: string; replyTo?: string; subject: string; html: string; text: string }
): Promise<{ ok: boolean; error?: string }> {
  if (cfg.smtpHost && cfg.smtpUser && cfg.smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: cfg.smtpHost,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: { user: cfg.smtpUser, pass: cfg.smtpPass },
      });
      await transporter.sendMail({
        from: cfg.emailFrom,
        to: opts.to,
        replyTo: opts.replyTo,
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      });
      return { ok: true };
    } catch (err: any) {
      return { ok: false, error: String(err?.message || "SMTP send error") };
    }
  }

  if (cfg.resendApiKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: cfg.emailFrom,
        to: [opts.to],
        reply_to: opts.replyTo,
        subject: opts.subject,
        html: opts.html,
        text: opts.text,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: String(data?.message || JSON.stringify(data) || `HTTP ${res.status}`) };
    }
    return { ok: true };
  }

  return { ok: false, error: "Support email service is not configured on the server." };
}

function formatUserCopyHtml(params: {
  ticketId: string;
  senderName: string;
  senderEmail: string;
  topic: string;
  subject: string;
  message: string;
  gameUrl: string;
}): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background-color:#f0f7f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background-color:#ffffff;border:1px solid #bbf7d0;border-radius:14px;overflow:hidden;">
      <tr>
        <td bgcolor="#107c41" style="background-color:#107c41;padding:20px 24px;color:#ffffff;">
          <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#dcfce7;">Formula Fable Support · Copy of Your Request</div>
          <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;color:#ffffff;">We received your message (${escapeHtml(params.ticketId)})</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:22px 24px;font-size:15px;color:#111827;background-color:#ffffff;">
          <p style="margin:0 0 16px;color:#111827;line-height:1.55;">
            Hi ${escapeHtml(params.senderName || "there")}, thanks for contacting Formula Fable. Here is a full copy of your message. We will reply to <strong>${escapeHtml(params.senderEmail)}</strong>.
          </p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:18px;">
            <tr><td style="padding:10px 14px 4px;font-size:14px;color:#111827;"><strong>Ticket ID:</strong> ${escapeHtml(params.ticketId)}</td></tr>
            <tr><td style="padding:4px 14px;font-size:14px;color:#111827;"><strong>Topic:</strong> ${escapeHtml(params.topic)}</td></tr>
            <tr><td style="padding:4px 14px 10px;font-size:14px;color:#111827;"><strong>Subject:</strong> ${escapeHtml(params.subject)}</td></tr>
          </table>
          <div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#0b5d31;margin-bottom:8px;">Message</div>
          <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #107c41;border-radius:8px;padding:14px 16px;color:#111827;">
            ${formatMessageParagraphs(params.message)}
          </div>
          <div style="margin:22px 0 6px;">
            <a href="${escapeHtml(params.gameUrl)}" style="display:inline-block;background-color:#107c41;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 20px;border-radius:10px;">Back to Formula Fable</a>
          </div>
        </td>
      </tr>
      <tr>
        <td style="padding:14px 24px;background-color:#f8fafc;border-top:1px solid #e5e7eb;font-size:12px;color:#475569;">
          Automatic confirmation copy · Reply to this email anytime to add more details.
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function formatAdminTicketHtml(params: {
  ticketId: string;
  senderName: string;
  senderEmail: string;
  accountInfo: string;
  topic: string;
  subject: string;
  message: string;
  pageUrl: string;
  submittedAt: string;
}): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background-color:#f0f7f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;margin:0 auto;background-color:#ffffff;border:1px solid #bbf7d0;border-radius:14px;overflow:hidden;">
      <tr>
        <td bgcolor="#0b5d31" style="background-color:#0b5d31;padding:18px 24px;color:#ffffff;">
          <div style="font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#dcfce7;">New Support Ticket · ${escapeHtml(params.topic)}</div>
          <h1 style="margin:6px 0 0;font-size:19px;line-height:1.3;color:#ffffff;">[${escapeHtml(params.ticketId)}] ${escapeHtml(params.subject)}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:20px 24px;font-size:14px;color:#111827;background-color:#ffffff;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:18px;">
            <tr><td style="padding:6px 0;color:#475569;width:130px;vertical-align:top;">From Name:</td><td style="padding:6px 0;font-weight:600;color:#111827;">${escapeHtml(params.senderName || "(Not provided)")}</td></tr>
            <tr><td style="padding:6px 0;color:#475569;vertical-align:top;">Reply Email:</td><td style="padding:6px 0;font-weight:700;"><a href="mailto:${escapeHtml(params.senderEmail)}" style="color:#107c41;">${escapeHtml(params.senderEmail)}</a></td></tr>
            <tr><td style="padding:6px 0;color:#475569;vertical-align:top;">Topic:</td><td style="padding:6px 0;font-weight:600;color:#111827;">${escapeHtml(params.topic)}</td></tr>
            <tr><td style="padding:6px 0;color:#475569;vertical-align:top;">Subject:</td><td style="padding:6px 0;font-weight:700;color:#111827;">${escapeHtml(params.subject)}</td></tr>
            <tr><td style="padding:6px 0;color:#475569;vertical-align:top;">Account:</td><td style="padding:6px 0;color:#111827;">${escapeHtml(params.accountInfo)}</td></tr>
            <tr><td style="padding:6px 0;color:#475569;vertical-align:top;">Submitted At:</td><td style="padding:6px 0;color:#111827;">${escapeHtml(params.submittedAt)}</td></tr>
            <tr><td style="padding:6px 0;color:#475569;vertical-align:top;">Origin Page:</td><td style="padding:6px 0;color:#111827;">${escapeHtml(params.pageUrl || "Unknown")}</td></tr>
          </table>
          <div style="font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#0b5d31;margin-bottom:8px;">Message</div>
          <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-left:4px solid #107c41;border-radius:10px;padding:14px 16px;color:#111827;">
            ${formatMessageParagraphs(params.message)}
          </div>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers: CORS_HEADERS });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "Method not allowed." }, 405);

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return jsonResponse({ ok: false, error: "Invalid request payload." }, 400);
  }

  // Honeypot trap for bots
  if (String((body as any).website || "").trim().length > 0) {
    return jsonResponse({ ok: true, ticketId: "FF-FILTERED", message: "Message received." });
  }

  const senderName = String((body as any).name || "").trim().slice(0, 60);
  const rawEmail = String((body as any).email || "").trim();
  const rawConfirmEmail = String((body as any).confirmEmail || "").trim();
  const topicRaw = String((body as any).topic || "General Support").trim();
  const topic = ALLOWED_TOPICS.has(topicRaw) ? topicRaw : "General Support";
  const subject = String((body as any).subject || "").trim();
  const message = String((body as any).message || "").trim();
  const pageUrl = String((body as any).pageUrl || "").trim().slice(0, 200);

  const syntaxCheck = validateEmailSyntax(rawEmail);
  if (!syntaxCheck.ok) {
    return jsonResponse({ ok: false, error: syntaxCheck.error }, 400);
  }

  if (rawConfirmEmail.toLowerCase() !== syntaxCheck.email) {
    return jsonResponse(
      { ok: false, error: "Email and Confirm Email must match exactly so we can reply to you." },
      400
    );
  }

  if (subject.length < 3 || subject.length > 120) {
    return jsonResponse({ ok: false, error: "Please enter a subject (3 to 120 characters)." }, 400);
  }

  if (message.length < 10 || message.length > 2000) {
    return jsonResponse({ ok: false, error: "Please enter your message (10 to 2000 characters)." }, 400);
  }

  const clientIp =
    (req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip") || "unknown")
      .split(",")[0]
      .trim();
  const nowMs = Date.now();
  const lastByEmail = recentSubmissions.get(`email:${syntaxCheck.email}`) || 0;
  const lastByIp = clientIp !== "unknown" ? recentSubmissions.get(`ip:${clientIp}`) || 0 : 0;
  if (nowMs - lastByEmail < 30_000 || nowMs - lastByIp < 20_000) {
    return jsonResponse(
      { ok: false, error: "You just sent a message—please wait a few seconds before sending another." },
      429
    );
  }

  const mxCheck = await verifyDomainCanReceiveEmail(syntaxCheck.domain);
  if (!mxCheck.ok) {
    return jsonResponse({ ok: false, error: mxCheck.error }, 400);
  }

  const mailCfg = buildMailTransportConfig();
  if (!(mailCfg.smtpHost && mailCfg.smtpUser && mailCfg.smtpPass) && !mailCfg.resendApiKey) {
    return jsonResponse(
      { ok: false, error: "Support email service is not configured yet. Please check back soon." },
      500
    );
  }

  // Optional auth lookup so signed-in players include account context in ticket
  let accountInfo = "Guest (not signed in)";
  const supabaseUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
  const serviceRoleKey = (Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "").trim();
  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (supabaseUrl && serviceRoleKey && jwt && jwt.split(".").length === 3) {
    try {
      const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: userData } = await adminClient.auth.getUser(jwt);
      if (userData?.user) {
        const uid = userData.user.id;
        const { data: prof } = await adminClient
          .from("profiles")
          .select("username")
          .eq("id", uid)
          .maybeSingle();
        accountInfo = `${prof?.username ? `@${prof.username} · ` : ""}id=${uid}`;
      }
    } catch {
      // Proceed cleanly as guest
    }
  }

  const submittedAt = new Date().toISOString();
  const ticketId = `FF-${submittedAt.slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
  const gameUrl = (Deno.env.get("GAME_URL") || "https://formulafable.itch.io/formula-fable").trim();

  // 1. Send confirmation copy to user FIRST to catch bad/bouncing recipient addresses immediately
  const userCopyResult = await sendEmail(mailCfg, {
    to: syntaxCheck.email,
    replyTo: mailCfg.supportInbox,
    subject: `Copy of your Formula Fable Support Request (${ticketId})`,
    html: formatUserCopyHtml({
      ticketId,
      senderName,
      senderEmail: syntaxCheck.email,
      topic,
      subject,
      message,
      gameUrl,
    }),
    text: `Formula Fable Support - Copy of Your Request (${ticketId})\n\nTopic: ${topic}\nSubject: ${subject}\nFrom: ${senderName || "Player"} <${syntaxCheck.email}>\n\nMessage:\n${message}\n\nWe will reply to ${syntaxCheck.email} soon.`,
  });

  if (!userCopyResult.ok) {
    return jsonResponse(
      {
        ok: false,
        error: "Could not deliver confirmation copy to that email address. Please verify it is correct and active.",
      },
      400
    );
  }

  // 2. Deliver support ticket to Formula Fable support inbox (replyTo = user's verified email)
  const adminTicketResult = await sendEmail(mailCfg, {
    to: mailCfg.supportInbox,
    replyTo: syntaxCheck.email,
    subject: `[Formula Fable Support · ${topic}] ${subject} (${ticketId})`,
    html: formatAdminTicketHtml({
      ticketId,
      senderName,
      senderEmail: syntaxCheck.email,
      accountInfo,
      topic,
      subject,
      message,
      pageUrl,
      submittedAt,
    }),
    text: `New Formula Fable Support Ticket (${ticketId})\nFrom: ${senderName || "Not provided"} <${syntaxCheck.email}>\nAccount: ${accountInfo}\nTopic: ${topic}\nSubject: ${subject}\nSubmitted: ${submittedAt}\nOrigin: ${pageUrl}\n\nMessage:\n${message}`,
  });

  if (!adminTicketResult.ok) {
    return jsonResponse(
      {
        ok: false,
        error: "Your message could not be delivered to support right now. Please try again in a moment.",
      },
      502
    );
  }

  recentSubmissions.set(`email:${syntaxCheck.email}`, nowMs);
  if (clientIp !== "unknown") recentSubmissions.set(`ip:${clientIp}`, nowMs);
  if (recentSubmissions.size > 500) recentSubmissions.clear();

  return jsonResponse({
    ok: true,
    ticketId,
    message: `Message sent (${ticketId})! A confirmation copy has been emailed to ${syntaxCheck.email}.`,
  });
});
