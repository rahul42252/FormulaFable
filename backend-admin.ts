import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Express, NextFunction, Request, Response } from 'express';

// Load optional local .env file without extra dependencies
function loadLocalEnv() {
  const envPath = path.join(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  } catch {
    // Ignore malformed local .env
  }
}

loadLocalEnv();

const SUPABASE_URL = (process.env.SUPABASE_URL || 'https://tcxnzzggcytocposhvje.supabase.co').replace(/\/+$/, '');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'sb_publishable_CLAE0Il0hd0KGSdhDniBVQ_C6jn9F9i';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SIGNING_SECRET = process.env.ADMIN_SECRET || crypto.randomBytes(32).toString('hex');

export const DEFAULT_APP_CONFIG = {
  maintenanceMode: false,
  maintenanceMessage: 'Formula Fable is undergoing quick maintenance. Please check back in a few minutes.',
  announcementBanner: '',
  announcementTone: 'info',
  features: {
    campaign: true,
    practice: true,
    dailyChallenge: true,
    timedMode: true,
    multiplayerDuel: true,
    friends: true,
    globalChat: true,
    leaderboard: true,
    autocomplete: true,
    sound: true,
    requireLoginForWorld3: true, // Legacy persisted toggle; now requires login from World 4.
  },
  rules: {
    baseLevelPoints: 100,
    hintPenalty: 20,
    maxSpeedBonus: 50,
    speedDecayPerSec: 1.5,
    duelInviteExpirySec: 120,
    defaultDuelRounds: 5,
    unlockAllWorlds: false,
  },
  disabledWorlds: [] as number[],
  levelOverrides: {} as Record<string, any>,
  customPracticeScenarios: {} as Record<string, any[]>,
  dailyOverride: null as any,
  weekendEvent: {
    scheduleMode: 'auto_weekend',
    title: 'Weekend Sprint',
    featuredWorldNumber: 0,
    multiplier: 2,
    bonusOnDailyChallenge: true,
    bonusOnFeaturedWorld: true,
    bonusOnTimedSprint: true,
    startsAt: '',
    endsAt: '',
  },
};

interface AdminSessionPayload {
  sub: string;
  email: string;
  role: string;
  sbToken?: string;
  exp: number;
}

interface AuthedRequest extends Request {
  admin?: AdminSessionPayload;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(payload: AdminSessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token: string): AdminSessionPayload | null {
  try {
    const [encoded, sig] = String(token || '').split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
    if (!safeEqual(sig, expectedSig)) return null;
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getBearerToken(req: Request): string {
  const auth = req.headers.authorization || '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = getBearerToken(req);
  const admin = verifyAdminToken(token);
  if (!admin) {
    res.status(401).json({ error: 'Unauthorized: invalid or expired admin session.' });
    return;
  }
  req.admin = admin;
  next();
}

async function sbFetch(apiPath: string, options: { method?: string; body?: any; prefer?: string; token?: string; apiKey?: string } = {}) {
  const bearer = options.token || SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;
  const apiKey = options.apiKey || SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;
  const hdrs: Record<string, string> = {
    apikey: apiKey,
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
  };
  if (options.prefer) hdrs.Prefer = options.prefer;

  const init: RequestInit = {
    method: options.method || 'GET',
    headers: hdrs,
  };
  if (options.body !== undefined) {
    init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  const resp = await fetch(`${SUPABASE_URL}${apiPath}`, init);
  const data = await resp.json().catch(() => ({}));
  return { ok: resp.ok, status: resp.status, data };
}

function adminTokenFor(req: AuthedRequest): string {
  if (SUPABASE_SERVICE_ROLE_KEY) return SUPABASE_SERVICE_ROLE_KEY;
  return req.admin?.sbToken || SUPABASE_ANON_KEY;
}

export function mergeAppConfig(raw: any) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    ...DEFAULT_APP_CONFIG,
    ...src,
    features: { ...DEFAULT_APP_CONFIG.features, ...(src.features || {}) },
    rules: { ...DEFAULT_APP_CONFIG.rules, ...(src.rules || {}) },
    disabledWorlds: Array.isArray(src.disabledWorlds) ? src.disabledWorlds : [],
    levelOverrides: src.levelOverrides && typeof src.levelOverrides === 'object' ? src.levelOverrides : {},
    customPracticeScenarios:
      src.customPracticeScenarios && typeof src.customPracticeScenarios === 'object'
        ? src.customPracticeScenarios
        : {},
    dailyOverride: src.dailyOverride && typeof src.dailyOverride === 'object' ? src.dailyOverride : null,
    weekendEvent: { ...DEFAULT_APP_CONFIG.weekendEvent, ...(src.weekendEvent && typeof src.weekendEvent === 'object' ? src.weekendEvent : {}) },
  };
}

export function registerAdminBackend(app: Express) {
  // Serve Admin Console page
  app.get(['/admin', '/admin/', '/admin.html'], (_req, res) => {
    res.sendFile(path.join(process.cwd(), 'admin.html'));
  });

  // Public frontend config endpoint (also readable directly from Supabase public.app_config)
  app.get('/api/public-config', async (_req, res) => {
    const r = await sbFetch('/rest/v1/app_config?id=eq.global&select=config,updated_at', {
      token: SUPABASE_ANON_KEY,
      apiKey: SUPABASE_ANON_KEY,
    });
    if (r.ok && Array.isArray(r.data) && r.data[0]) {
      res.json({ ok: true, config: mergeAppConfig(r.data[0].config), updated_at: r.data[0].updated_at });
      return;
    }
    res.json({ ok: true, config: DEFAULT_APP_CONFIG, fallback: true });
  });

  // Admin Login: validates against ADMIN_EMAIL/ADMIN_PASSWORD env OR Supabase Auth + public.admin_users
  app.post('/api/admin/login', async (req, res) => {
    const email = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    if (ADMIN_EMAIL && ADMIN_PASSWORD && safeEqual(email.toLowerCase(), ADMIN_EMAIL.toLowerCase()) && safeEqual(password, ADMIN_PASSWORD)) {
      const payload: AdminSessionPayload = {
        sub: 'env-superadmin',
        email,
        role: 'superadmin',
        exp: Date.now() + 8 * 60 * 60 * 1000,
      };
      res.json({
        ok: true,
        token: signAdminToken(payload),
        user: { id: payload.sub, email, role: payload.role },
        hasServiceRole: Boolean(SUPABASE_SERVICE_ROLE_KEY),
      });
      return;
    }

    // Supabase Auth + public.admin_users verification
    const authRes = await sbFetch('/auth/v1/token?grant_type=password', {
      method: 'POST',
      token: SUPABASE_ANON_KEY,
      apiKey: SUPABASE_ANON_KEY,
      body: { email, password },
    });

    if (!authRes.ok || !authRes.data?.access_token || !authRes.data?.user?.id) {
      res.status(401).json({ error: authRes.data?.error_description || authRes.data?.msg || 'Invalid admin credentials.' });
      return;
    }

    const sbUser = authRes.data.user;
    const sbToken = authRes.data.access_token;
    const adminCheck = await sbFetch(
      `/rest/v1/admin_users?user_id=eq.${encodeURIComponent(sbUser.id)}&select=user_id,role`,
      { token: sbToken, apiKey: SUPABASE_ANON_KEY }
    );

    if (!adminCheck.ok) {
      res.status(500).json({
        error: adminCheck.data?.message || 'Admin table missing. Run supabase-backend-admin.sql in Supabase first.',
      });
      return;
    }

    if (!Array.isArray(adminCheck.data) || adminCheck.data.length === 0) {
      res.status(403).json({
        error: `Account ${sbUser.email} is not registered in public.admin_users.`,
      });
      return;
    }

    const payload: AdminSessionPayload = {
      sub: sbUser.id,
      email: sbUser.email || email,
      role: adminCheck.data[0].role || 'superadmin',
      sbToken,
      exp: Date.now() + 8 * 60 * 60 * 1000,
    };

    res.json({
      ok: true,
      token: signAdminToken(payload),
      user: { id: payload.sub, email: payload.email, role: payload.role },
      hasServiceRole: Boolean(SUPABASE_SERVICE_ROLE_KEY),
    });
  });

  app.get('/api/admin/me', requireAdmin, (req: AuthedRequest, res) => {
    res.json({
      ok: true,
      user: { id: req.admin!.sub, email: req.admin!.email, role: req.admin!.role },
      hasServiceRole: Boolean(SUPABASE_SERVICE_ROLE_KEY),
      supabaseUrl: SUPABASE_URL,
    });
  });

  app.post('/api/admin/login-assistance', requireAdmin, async(req:AuthedRequest,res)=>{
    const token=req.admin?.sbToken;
    if(!token){res.status(401).json({error:'Sign in with a Supabase administrator account.'});return;}
    const body={p_mode:req.body?.mode,p_query:req.body?.query};
    let rpc=await sbFetch('/rest/v1/rpc/ff_admin_login_assistance_v2',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body});
    if(!rpc.ok && (rpc.status===404 || rpc.data?.code==='PGRST202'))rpc=await sbFetch('/rest/v1/rpc/ff_admin_login_assistance_v1',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body});
    if(!rpc.ok){res.status(rpc.status||500).json({error:'Login assistance lookup unavailable.'});return;}
    if(rpc.data?.action_target?.account_id){
      const names=await sbFetch('/rest/v1/rpc/ff_admin_username_history_v1',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body});
      if(names.ok)rpc.data.username_history=names.data;

      const status=await sbFetch('/rest/v1/rpc/ff_admin_email_recovery_status_v1',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body:{p_user_id:rpc.data.action_target.account_id}});
      if(status.ok)rpc.data.assisted_recovery=status.data;
    }
    res.json(rpc.data);
  });

  app.post('/api/admin/login-assistance/action',requireAdmin,async(req:AuthedRequest,res)=>{
    const token=req.admin?.sbToken;
    if(!token){res.status(401).json({error:'Sign in with a Supabase administrator account.'});return;}
    if(req.body?.confirm!==true){res.status(400).json({error:'Explicit confirmation is required.'});return;}
    const email=String(req.body?.email||'').trim(),action=String(req.body?.action||'');
    try{
      if(action==='email_recovery'){
        const r=await sbFetch('/functions/v1/assisted-email-recovery',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body:{...req.body,operation:'propose'}});
        res.status(r.status||200).json(r.data||{ok:false,status:'unavailable'});return;
      }
      const begin=await sbFetch('/rest/v1/rpc/ff_admin_begin_login_support_v2',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body:{p_mode:req.body.mode,p_query:req.body.query,p_user_id:req.body.accountId,p_email:email,p_action:action,p_reason:req.body?.reason,p_confirm:true}});
      if(!begin.ok){res.status(begin.status||500).json({error:'Unable to authorize this action.'});return;}
      const reservation=begin.data;
      if(!reservation?.ok || reservation.status==='pending'){res.json(reservation);return;}
      if(reservation.status!=='prepared'||!(/^[0-9a-f-]{36}$/i.test(reservation.request_id||''))||!['password_reset','email_verification'].includes(action)){
        res.status(500).json({error:'Invalid assistance authorization.'});return;
      }
      // Normal public Auth endpoint only; do not use sbFetch(), which
      // attaches a bearer token, or the administrative update-user API.
      const verify=action==='email_verification';
      const redirect=verify?'https://rahul42252.github.io/FormulaFable/':'https://rahul42252.github.io/FormulaFable/reset-password.html';
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
      let outcome='unknown';
      try{
        const r=await fetch(SUPABASE_URL+'/auth/v1/'+(verify?'resend':'recover')+'?redirect_to='+encodeURIComponent(redirect),{
          method:'POST',headers:{apikey:SUPABASE_ANON_KEY,'Content-Type':'application/json'},
          body:JSON.stringify(verify?{type:'signup',email}:{email}),signal:controller.signal
        });
        outcome=r.ok?'accepted':'rejected';
      }catch{/* uncertain network outcome; do not retry automatically */}
      finally{clearTimeout(timer);}
      let auditRecorded=false;
      try{
        const audit=await sbFetch('/rest/v1/rpc/ff_admin_finish_login_mail_v1',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body:{p_request:reservation.request_id,p_result:outcome}});
        auditRecorded=audit.ok&&audit.data?.ok===true;
      }catch{/* mail may already be accepted; no automatic retry */}
      res.json({ok:true,status:outcome,auditRecorded});
    }catch{res.status(503).json({error:'Login assistance unavailable. Check the audit before trying again.'});}
  });

  app.post('/api/admin/android-analytics', requireAdmin, async (req: AuthedRequest, res) => {
    const token=req.admin?.sbToken;
    if(!token){res.status(401).json({error:'Admin session expired.'});return;}
    const rpc=await sbFetch('/rest/v1/rpc/ff_admin_android_analytics_v3',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body:{p_days:Number(req.body?.days)===30?30:7}});
    if(!rpc.ok){res.status(rpc.status||500).json({error:rpc.data?.message||'Android analytics unavailable.'});return;}
    res.json({ok:true,metrics:rpc.data});
  });
  app.post('/api/admin/creator-analytics', requireAdmin, async (req: AuthedRequest, res) => {
    const token = req.admin?.sbToken;
    if (!token) { res.status(401).json({error:'Admin session expired.'}); return; }
    const body={p_days:Number(req.body?.days)===30?30:7};
    let rpc=await sbFetch('/rest/v1/rpc/ff_admin_analytics_v2',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body});
    if(!rpc.ok && (rpc.status===404||rpc.data?.code==='PGRST202')) rpc=await sbFetch('/rest/v1/rpc/ff_admin_analytics_v1',{method:'POST',token,apiKey:SUPABASE_ANON_KEY,body});
    if (!rpc.ok) {res.status(rpc.status||500).json({error:rpc.data?.message||'Failed to load creator analytics.'});return;}
    res.json({ok:true,metrics:rpc.data});
  });

  app.post('/api/admin/feedback/list', requireAdmin, async (req: AuthedRequest, res) => {
    const token = req.admin?.sbToken;
    if (!token) { res.status(401).json({error:'Sign in with a Supabase administrator account.'}); return; }
    const status = String(req.body?.status || 'all'), category = String(req.body?.category || 'all');
    const offset = Number(req.body?.offset ?? 0), limit = Number(req.body?.limit ?? 25);
    if (!Number.isInteger(offset) || !Number.isInteger(limit)) { res.status(400).json({error:'Invalid feedback pagination.'}); return; }
    const rpc = await sbFetch('/rest/v1/rpc/ff_admin_feedback_list_v2', {method:'POST', token, apiKey:SUPABASE_ANON_KEY, body:{p_status:status,p_category:category,p_offset:offset,p_limit:limit}});
    if (!rpc.ok) {res.status(rpc.status||500).json({error:rpc.data?.message||'Failed to load feedback.'});return;}
    res.json({ok:true,data:rpc.data});
  });
  app.post('/api/admin/feedback/thread', requireAdmin, async (req: AuthedRequest, res) => {
    const token = req.admin?.sbToken;
    if (!token) { res.status(401).json({error:'Sign in with a Supabase administrator account.'}); return; }
    const rpc = await sbFetch('/rest/v1/rpc/ff_admin_feedback_thread_v1', {method:'POST', token, apiKey:SUPABASE_ANON_KEY, body:{p_report_id:String(req.body?.id||'')}});
    if (!rpc.ok) {res.status(rpc.status||500).json({error:rpc.data?.message||'Could not load feedback thread.'});return;}
    res.json(rpc.data);
  });
  app.post('/api/admin/feedback/reply', requireAdmin, async (req: AuthedRequest, res) => {
    const token = req.admin?.sbToken;
    if (!token) { res.status(401).json({error:'Sign in with a Supabase administrator account.'}); return; }
    const rpc = await sbFetch('/rest/v1/rpc/ff_admin_feedback_reply_v1', {method:'POST', token, apiKey:SUPABASE_ANON_KEY, body:{p_report_id:String(req.body?.id||''),p_reply_id:String(req.body?.replyId||''),p_message:String(req.body?.message||'')}});
    if (!rpc.ok) {res.status(rpc.status||500).json({error:rpc.data?.message||'Could not send feedback reply.'});return;}
    res.json(rpc.data);
  });
  app.post('/api/admin/feedback/status', requireAdmin, async (req: AuthedRequest, res) => {
    const token = req.admin?.sbToken;
    if (!token) { res.status(401).json({error:'Sign in with a Supabase administrator account.'}); return; }
    const rpc = await sbFetch('/rest/v1/rpc/ff_admin_feedback_status_v1', {method:'POST', token, apiKey:SUPABASE_ANON_KEY, body:{p_id:String(req.body?.id||''),p_status:String(req.body?.status||'')}});
    if (!rpc.ok) {res.status(rpc.status||500).json({error:rpc.data?.message||'Failed to save feedback status.'});return;}
    res.json(rpc.data);
  });

  app.get('/api/admin/analytics', requireAdmin, async (req: AuthedRequest, res) => {
    const token = adminTokenFor(req);
    const rpc = await sbFetch('/rest/v1/rpc/admin_get_analytics', { method: 'POST', token, body: {} });
    if (rpc.ok) {
      res.json({ ok: true, metrics: rpc.data, hasServiceRole: Boolean(SUPABASE_SERVICE_ROLE_KEY) });
      return;
    }

    // Fallback aggregation via REST if service role is configured without RPC
    if (SUPABASE_SERVICE_ROLE_KEY) {
      const [usersR, progR, lbR, frR, invR, chatR] = await Promise.all([
        sbFetch('/auth/v1/admin/users?page=1&per_page=1000', { token: SUPABASE_SERVICE_ROLE_KEY }),
        sbFetch('/rest/v1/player_progress?select=user_id', { token: SUPABASE_SERVICE_ROLE_KEY }),
        sbFetch('/rest/v1/leaderboard?select=id', { token: SUPABASE_SERVICE_ROLE_KEY }),
        sbFetch('/rest/v1/friendships?select=id,status', { token: SUPABASE_SERVICE_ROLE_KEY }),
        sbFetch('/rest/v1/duel_invites?select=id,status', { token: SUPABASE_SERVICE_ROLE_KEY }),
        sbFetch('/rest/v1/global_chat_messages?select=id,created_at', { token: SUPABASE_SERVICE_ROLE_KEY }),
      ]);
      const usersList = Array.isArray(usersR.data?.users) ? usersR.data.users : [];
      const frList = Array.isArray(frR.data) ? frR.data : [];
      const invList = Array.isArray(invR.data) ? invR.data : [];
      const chatList = Array.isArray(chatR.data) ? chatR.data : [];
      const startOfDay = new Date();
      startOfDay.setUTCHours(0, 0, 0, 0);

      res.json({
        ok: true,
        hasServiceRole: true,
        metrics: {
          totalUsers: usersList.length,
          confirmedUsers: usersList.filter((u: any) => Boolean(u.email_confirmed_at)).length,
          usersWithProgress: Array.isArray(progR.data) ? progR.data.length : 0,
          leaderboardEntries: Array.isArray(lbR.data) ? lbR.data.length : 0,
          acceptedFriendships: frList.filter((f: any) => f.status === 'accepted').length,
          pendingFriendships: frList.filter((f: any) => f.status === 'pending').length,
          totalDuelInvites: invList.length,
          acceptedDuelInvites: invList.filter((d: any) => d.status === 'accepted').length,
          chatMessagesTotal: chatList.length,
          chatMessagesToday: chatList.filter((c: any) => Date.parse(c.created_at) >= startOfDay.getTime()).length,
        },
      });
      return;
    }

    res.status(rpc.status || 500).json({ error: rpc.data?.message || 'Failed to load analytics.' });
  });

  // Use the actual administrator's Supabase JWT when available. The existing
  // environment-only Express superadmin may use the configured service role.
  const configHistoryRpc = async (req: AuthedRequest, res: Response, rpc: string, body: any) => {
    const token = req.admin?.sbToken || (req.admin?.sub === 'env-superadmin' ? SUPABASE_SERVICE_ROLE_KEY : '');
    if (!token) { res.status(401).json({ error: 'Admin session expired.' }); return; }
    const r = await sbFetch(`/rest/v1/rpc/${rpc}`, { method: 'POST', token, apiKey: req.admin?.sbToken ? SUPABASE_ANON_KEY : SUPABASE_SERVICE_ROLE_KEY, body });
    if (!r.ok) { res.status(r.status || 500).json({ error: r.data?.message || 'Configuration history request failed.' }); return; }
    res.json(r.data);
  };
  app.post('/api/admin/config-history', requireAdmin, (req: AuthedRequest, res) => configHistoryRpc(req,res,'ff_admin_config_history_v1',{}));
  app.post('/api/admin/config-history/preview', requireAdmin, (req: AuthedRequest, res) => configHistoryRpc(req,res,'ff_admin_config_history_preview_v1',{p_history_id:req.body?.id}));
  app.post('/api/admin/config-history/restore', requireAdmin, (req: AuthedRequest, res) => configHistoryRpc(req,res,'ff_admin_config_history_restore_v1',{p_history_id:req.body?.id,p_expected_updated_at:req.body?.expectedUpdatedAt}));

  app.get('/api/admin/config', requireAdmin, async (req: AuthedRequest, res) => {
    const token = adminTokenFor(req);
    const r = await sbFetch('/rest/v1/app_config?id=eq.global&select=id,config,updated_at', { token });
    if (!r.ok) {
      res.status(r.status || 500).json({ error: r.data?.message || 'Failed to load app_config.' });
      return;
    }
    const row = Array.isArray(r.data) ? r.data[0] : null;
    res.json({
      ok: true,
      config: mergeAppConfig(row?.config),
      updated_at: row?.updated_at || null,
    });
  });

  app.put('/api/admin/config', requireAdmin, async (req: AuthedRequest, res) => {
    const token = adminTokenFor(req);
    const nextConfig = mergeAppConfig(req.body?.config ?? req.body);
    const r = await sbFetch('/rest/v1/app_config?on_conflict=id', {
      method: 'POST',
      token,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: {
        id: 'global',
        config: nextConfig,
        updated_at: new Date().toISOString(),
        updated_by: req.admin!.sub !== 'env-superadmin' ? req.admin!.sub : null,
      },
    });
    if (!r.ok) {
      res.status(r.status || 500).json({ error: r.data?.message || 'Could not save app_config.' });
      return;
    }
    const row = Array.isArray(r.data) ? r.data[0] : r.data;
    res.json({ ok: true, config: mergeAppConfig(row?.config || nextConfig), updated_at: row?.updated_at });
  });

  app.get('/api/admin/users', requireAdmin, async (req: AuthedRequest, res) => {
    const token = adminTokenFor(req);
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      const rpc = await sbFetch('/rest/v1/rpc/admin_list_users', { method: 'POST', token, body: {} });
      if (!rpc.ok) {
        res.status(rpc.status || 500).json({ error: rpc.data?.message || 'Could not list users.' });
        return;
      }
      res.json({ ok: true, users: Array.isArray(rpc.data) ? rpc.data : [] });
      return;
    }

    const [usersR, profR, progR] = await Promise.all([
      sbFetch('/auth/v1/admin/users?page=1&per_page=1000', { token: SUPABASE_SERVICE_ROLE_KEY }),
      sbFetch('/rest/v1/profiles?select=id,username,updated_at', { token: SUPABASE_SERVICE_ROLE_KEY }),
      sbFetch('/rest/v1/player_progress?select=user_id,player_name,progress,updated_at', { token: SUPABASE_SERVICE_ROLE_KEY }),
    ]);
    if (!usersR.ok) {
      res.status(usersR.status || 500).json({ error: usersR.data?.msg || 'Failed to list auth users.' });
      return;
    }
    const profMap = new Map<string, any>();
    (Array.isArray(profR.data) ? profR.data : []).forEach((p: any) => profMap.set(p.id, p));
    const progMap = new Map<string, any>();
    (Array.isArray(progR.data) ? progR.data : []).forEach((p: any) => progMap.set(p.user_id, p));

    const merged = (usersR.data?.users || []).map((u: any) => {
      const p = profMap.get(u.id);
      const pr = progMap.get(u.id);
      return {
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        email_confirmed_at: u.email_confirmed_at,
        banned_until: u.banned_until,
        username: p?.username || u.user_metadata?.full_name || pr?.player_name || 'Excel Explorer',
        player_name: pr?.player_name || null,
        progress: pr?.progress || null,
        progress_updated_at: pr?.updated_at || null,
      };
    });
    res.json({ ok: true, users: merged });
  });

  app.post('/api/admin/users', requireAdmin, async (req: AuthedRequest, res) => {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      res.status(400).json({ error: 'Creating auth users directly requires SUPABASE_SERVICE_ROLE_KEY in .env.' });
      return;
    }
    const email = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    const username = String(req.body?.username || 'Excel Explorer').trim().slice(0, 28);
    if (!email || password.length < 6) {
      res.status(400).json({ error: 'Valid email and password (min 6 chars) required.' });
      return;
    }
    const created = await sbFetch('/auth/v1/admin/users', {
      method: 'POST',
      token: SUPABASE_SERVICE_ROLE_KEY,
      body: {
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: username },
      },
    });
    if (!created.ok || !created.data?.id) {
      res.status(created.status || 400).json({ error: created.data?.msg || created.data?.message || 'Failed to create user.' });
      return;
    }
    const uid = created.data.id;
    await sbFetch('/rest/v1/profiles?on_conflict=id', {
      method: 'POST',
      token: SUPABASE_SERVICE_ROLE_KEY,
      prefer: 'resolution=merge-duplicates',
      body: { id: uid, username, updated_at: new Date().toISOString() },
    });
    res.json({ ok: true, user: created.data });
  });

  app.patch('/api/admin/users/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      res.status(400).json({ error: 'User ID required.' });
      return;
    }

    const { username, banned, emailConfirmed, password, progress, playerName } = req.body || {};
    const token = adminTokenFor(req);

    if (SUPABASE_SERVICE_ROLE_KEY) {
      const authPatch: Record<string, any> = {};
      if (typeof username === 'string' && username.trim()) {
        const cleanName = username.trim().slice(0, 28);
        authPatch.user_metadata = { full_name: cleanName };
        await sbFetch('/rest/v1/profiles?on_conflict=id', {
          method: 'POST',
          token: SUPABASE_SERVICE_ROLE_KEY,
          prefer: 'resolution=merge-duplicates',
          body: { id: targetId, username: cleanName, updated_at: new Date().toISOString() },
        });
      }
      if (typeof password === 'string' && password.length >= 6) authPatch.password = password;
      if (emailConfirmed === true) authPatch.email_confirm = true;
      if (typeof banned === 'boolean') authPatch.ban_duration = banned ? '876000h' : 'none';

      if (Object.keys(authPatch).length > 0) {
        const r = await sbFetch(`/auth/v1/admin/users/${encodeURIComponent(targetId)}`, {
          method: 'PUT',
          token: SUPABASE_SERVICE_ROLE_KEY,
          body: authPatch,
        });
        if (!r.ok) {
          res.status(r.status || 400).json({ error: r.data?.msg || r.data?.message || 'Failed updating auth user.' });
          return;
        }
      }
    } else if (username !== undefined || typeof banned === 'boolean' || emailConfirmed === true) {
      if (typeof password === 'string' && password.length > 0) {
        res.status(400).json({ error: 'Changing user passwords requires SUPABASE_SERVICE_ROLE_KEY in .env.' });
        return;
      }
      const rpc = await sbFetch('/rest/v1/rpc/admin_update_user_account', {
        method: 'POST',
        token,
        body: {
          target_user_id: targetId,
          new_username: typeof username === 'string' ? username : null,
          set_banned: typeof banned === 'boolean' ? banned : null,
          set_email_confirmed: emailConfirmed === true ? true : null,
        },
      });
      if (!rpc.ok) {
        res.status(rpc.status || 400).json({ error: rpc.data?.message || 'Could not update user account.' });
        return;
      }
    }

    if (progress && typeof progress === 'object') {
      const cleanName = String(playerName || username || 'Excel Explorer').trim().slice(0, 28);
      if (SUPABASE_SERVICE_ROLE_KEY) {
        const prRes = await sbFetch('/rest/v1/player_progress?on_conflict=user_id', {
          method: 'POST',
          token: SUPABASE_SERVICE_ROLE_KEY,
          prefer: 'resolution=merge-duplicates',
          body: {
            user_id: targetId,
            player_name: cleanName,
            progress,
            updated_at: new Date().toISOString(),
          },
        });
        if (!prRes.ok) {
          res.status(prRes.status || 400).json({ error: prRes.data?.message || 'Could not update progress.' });
          return;
        }
      } else {
        const rpcProg = await sbFetch('/rest/v1/rpc/admin_upsert_player_progress', {
          method: 'POST',
          token,
          body: { target_user_id: targetId, new_player_name: cleanName, new_progress: progress },
        });
        if (!rpcProg.ok) {
          res.status(rpcProg.status || 400).json({ error: rpcProg.data?.message || 'Could not update player_progress.' });
          return;
        }
      }
    }

    res.json({ ok: true });
  });

  app.delete('/api/admin/users/:id', requireAdmin, async (req: AuthedRequest, res) => {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      res.status(400).json({ error: 'Deleting auth users requires SUPABASE_SERVICE_ROLE_KEY in .env.' });
      return;
    }
    const targetId = String(req.params.id || '').trim();
    const r = await sbFetch(`/auth/v1/admin/users/${encodeURIComponent(targetId)}`, {
      method: 'DELETE',
      token: SUPABASE_SERVICE_ROLE_KEY,
    });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.msg || r.data?.message || 'Failed to delete user.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/leaderboard', requireAdmin, async (req: AuthedRequest, res) => {
    const r = await sbFetch('/rest/v1/leaderboard?select=*&order=score.desc,created_at.desc&limit=200', {
      token: adminTokenFor(req),
    });
    if (!r.ok) {
      res.status(r.status || 500).json({ error: r.data?.message || 'Failed to load leaderboard.' });
      return;
    }
    res.json({ ok: true, entries: Array.isArray(r.data) ? r.data : [] });
  });

  app.patch('/api/admin/leaderboard/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const id = encodeURIComponent(String(req.params.id || ''));
    const patch: Record<string, any> = {};
    if (typeof req.body?.name === 'string') patch.name = req.body.name.trim().slice(0, 28);
    if (typeof req.body?.score === 'number') patch.score = req.body.score;
    if (typeof req.body?.streak === 'number') patch.streak = req.body.streak;
    if (req.body?.time_sec !== undefined) patch.time_sec = req.body.time_sec;
    const r = await sbFetch(`/rest/v1/leaderboard?id=eq.${id}`, {
      method: 'PATCH',
      token: adminTokenFor(req),
      prefer: 'return=representation',
      body: patch,
    });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Failed updating leaderboard row.' });
      return;
    }
    res.json({ ok: true, entry: Array.isArray(r.data) ? r.data[0] : r.data });
  });

  app.delete('/api/admin/leaderboard/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const id = encodeURIComponent(String(req.params.id || ''));
    const r = await sbFetch(`/rest/v1/leaderboard?id=eq.${id}`, {
      method: 'DELETE',
      token: adminTokenFor(req),
    });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Failed deleting leaderboard row.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/social', requireAdmin, async (req: AuthedRequest, res) => {
    const token = adminTokenFor(req);
    const [frR, invR, profR] = await Promise.all([
      sbFetch('/rest/v1/friendships?select=*&order=created_at.desc&limit=200', { token }),
      sbFetch('/rest/v1/duel_invites?select=*&order=created_at.desc&limit=200', { token }),
      sbFetch('/rest/v1/profiles?select=id,username', { token }),
    ]);
    const names: Record<string, string> = {};
    if (Array.isArray(profR.data)) {
      profR.data.forEach((p: any) => {
        if (p?.id) names[p.id] = p.username || 'Player';
      });
    }
    res.json({
      ok: true,
      friendships: Array.isArray(frR.data) ? frR.data : [],
      duelInvites: Array.isArray(invR.data) ? invR.data : [],
      usernames: names,
    });
  });

  app.delete('/api/admin/friendships/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const id = encodeURIComponent(String(req.params.id || ''));
    const r = await sbFetch(`/rest/v1/friendships?id=eq.${id}`, { method: 'DELETE', token: adminTokenFor(req) });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Failed deleting friendship.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/admin/duel-invites/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const id = encodeURIComponent(String(req.params.id || ''));
    const status = String(req.body?.status || 'expired');
    const r = await sbFetch(`/rest/v1/duel_invites?id=eq.${id}`, {
      method: 'PATCH',
      token: adminTokenFor(req),
      prefer: 'return=representation',
      body: { status },
    });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Failed updating duel invite.' });
      return;
    }
    res.json({ ok: true });
  });

  app.delete('/api/admin/duel-invites/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const id = encodeURIComponent(String(req.params.id || ''));
    const r = await sbFetch(`/rest/v1/duel_invites?id=eq.${id}`, { method: 'DELETE', token: adminTokenFor(req) });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Failed deleting duel invite.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/chat', requireAdmin, async (req: AuthedRequest, res) => {
    const r = await sbFetch('/rest/v1/global_chat_messages?select=*&order=created_at.desc&limit=200', {
      token: adminTokenFor(req),
    });
    if (!r.ok) {
      res.status(r.status || 500).json({ error: r.data?.message || 'Failed loading chat messages.' });
      return;
    }
    res.json({ ok: true, messages: Array.isArray(r.data) ? r.data : [] });
  });

  app.post('/api/admin/chat', requireAdmin, async (req: AuthedRequest, res) => {
    const text = String(req.body?.text || '').trim().slice(0, 300);
    const name = String(req.body?.name || 'Formula Fable Admin').trim().slice(0, 28);
    if (!text) {
      res.status(400).json({ error: 'Message text required.' });
      return;
    }
    const r = await sbFetch('/rest/v1/global_chat_messages', {
      method: 'POST',
      token: req.admin!.sbToken || adminTokenFor(req),
      prefer: 'return=representation',
      body: {
        id: `admin-${Date.now().toString(36)}`,
        tab_id: 'admin-console',
        user_id: req.admin!.sub !== 'env-superadmin' ? req.admin!.sub : null,
        username: name,
        name,
        text,
        created_at: new Date().toISOString(),
      },
    });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Failed posting chat notice.' });
      return;
    }
    res.json({ ok: true, message: Array.isArray(r.data) ? r.data[0] : r.data });
  });

  app.delete('/api/admin/chat/:id', requireAdmin, async (req: AuthedRequest, res) => {
    const msgId = String(req.params.id || '');
    const reason = String(req.body?.reason || 'Removed from Control Backend').trim().slice(0, 500);
    if (req.admin?.sbToken) {
      const rpc = await sbFetch('/rest/v1/rpc/admin_moderate_user', {
        method: 'POST',
        token: req.admin.sbToken,
        body: {
          p_target_user_id: req.body?.targetUserId || null,
          p_action: 'delete_message',
          p_reason: reason || 'Removed from Control Backend',
          p_duration_minutes: null,
          p_message_id: msgId,
        },
      });
      if (!rpc.ok || rpc.data?.ok === false) {
        res.status(rpc.status || 400).json({ error: rpc.data?.message || 'Failed deleting chat message.' });
        return;
      }
      res.json({ ok: true, data: rpc.data });
      return;
    }

    const id = encodeURIComponent(msgId);
    const r = await sbFetch(`/rest/v1/global_chat_messages?id=eq.${id}`, {
      method: 'PATCH',
      token: adminTokenFor(req),
      body: { is_deleted: true, deleted_at: new Date().toISOString() },
    });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Failed deleting chat message.' });
      return;
    }
    res.json({ ok: true });
  });

  app.get('/api/admin/mod/chat-search', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({
        error: 'Sign in with a Supabase admin account (profiles.role = admin) to use chat moderation RPCs.',
      });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_search_chat_messages', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_username_prefix: String(req.query.prefix || ''),
        p_keyword: String(req.query.keyword || ''),
        p_from: req.query.from ? String(req.query.from) : null,
        p_to: req.query.to ? String(req.query.to) : null,
        p_include_deleted: String(req.query.includeDeleted || 'true') !== 'false',
        p_limit: Number(req.query.limit) || 120,
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 403).json({ error: r.data?.message || 'Unauthorized: admin role required.' });
      return;
    }
    res.json(r.data);
  });

  app.get('/api/admin/mod/user', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({
        error: 'Sign in with a Supabase admin account (profiles.role = admin) to inspect user moderation details.',
      });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_get_user_moderation_detail', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_user_id: req.query.userId ? String(req.query.userId) : null,
        p_username: req.query.username ? String(req.query.username) : null,
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not load user moderation profile.' });
      return;
    }
    res.json(r.data);
  });

  app.post('/api/admin/mod/action', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({
        error: 'Sign in with a Supabase admin account (profiles.role = admin) to perform moderation actions.',
      });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_moderate_user', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_target_user_id: req.body?.targetUserId || null,
        p_action: String(req.body?.action || ''),
        p_reason: String(req.body?.reason || ''),
        p_duration_minutes: req.body?.durationMinutes ?? null,
        p_message_id: req.body?.messageId || null,
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Moderation action failed.' });
      return;
    }
    res.json(r.data);
  });

  app.get('/api/admin/mod/audit-log', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({
        error: 'Sign in with a Supabase admin account (profiles.role = admin) to read the audit log.',
      });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_list_audit_log', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_action: String(req.query.action || ''),
        p_target_prefix: String(req.query.prefix || ''),
        p_limit: Number(req.query.limit) || 150,
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 403).json({ error: r.data?.message || 'Unauthorized: admin role required.' });
      return;
    }
    res.json(r.data);
  });

  app.get('/api/admin/notif/meta', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin) for notification controls.' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_get_notification_meta', { method: 'POST', token: req.admin.sbToken, body: {} });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 403).json({ error: r.data?.message || 'Could not load notification meta.' });
      return;
    }
    res.json(r.data);
  });

  app.post('/api/admin/notif/settings', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin) to update rules.' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_update_notification_settings', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_allowed_domains: Array.isArray(req.body?.allowedDomains) ? req.body.allowedDomains : [],
        p_daily_all_limit: Number(req.body?.dailyAllLimit) || 5,
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not save notification rules.' });
      return;
    }
    res.json(r.data);
  });

  app.get('/api/admin/notif/list', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin) to view history.' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_list_notifications', {
      method: 'POST',
      token: req.admin.sbToken,
      body: { p_limit: 100 },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 403).json({ error: r.data?.message || 'Could not load notifications history.' });
      return;
    }
    res.json(r.data);
  });

  app.post('/api/admin/notif/send', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin) to send notifications.' });
      return;
    }
    const b = req.body || {};
    const r = await sbFetch('/rest/v1/rpc/admin_send_notification', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_type: String(b.type || 'announcement'),
        p_title: String(b.title || ''),
        p_body: String(b.body || ''),
        p_priority: String(b.priority || 'normal'),
        p_audience: String(b.audience || 'all'),
        p_target_user_id: b.targetUserId || null,
        p_action_type: b.actionType || null,
        p_action_label: b.actionLabel || null,
        p_action_target: b.actionTarget || null,
        p_publish_at: b.publishAt || null,
        p_expires_at: b.expiresAt || null,
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not send notification.' });
      return;
    }
    res.json(r.data);
  });

  app.post('/api/admin/notif/recall', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin) to recall notifications.' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_recall_notification', {
      method: 'POST',
      token: req.admin.sbToken,
      body: { p_notification_id: req.body?.notificationId || null },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not recall notification.' });
      return;
    }
    res.json(r.data);
  });

  app.post('/api/admin/notif/resend', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin) to resend notifications.' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_resend_notification', {
      method: 'POST',
      token: req.admin.sbToken,
      body: { p_notification_id: req.body?.notificationId || null },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not resend notification.' });
      return;
    }
    res.json(r.data);
  });

  app.get('/api/admin/notif/user', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin).' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_get_user_notifications', {
      method: 'POST',
      token: req.admin.sbToken,
      body: { p_user_id: req.query.userId ? String(req.query.userId) : null, p_limit: 20 },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not load user notifications.' });
      return;
    }
    res.json(r.data);
  });

  app.get('/api/admin/notif/search-users', requireAdmin, async (req: AuthedRequest, res) => {
    const token = req.admin?.sbToken || adminTokenFor(req);
    const r = await sbFetch('/rest/v1/rpc/search_users_by_prefix', {
      method: 'POST',
      token,
      body: { prefix_query: String(req.query.q || '') },
    });
    if (!r.ok) {
      res.status(r.status || 400).json({ error: r.data?.message || 'User search failed.' });
      return;
    }
    res.json({ ok: true, users: Array.isArray(r.data) ? r.data : [] });
  });

  app.get('/api/admin/shop', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin).' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_list_shop_data', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {},
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not load shop data. Ensure supabase-shop.sql is applied.' });
      return;
    }
    res.json(r.data);
  });

  app.post('/api/admin/shop/update', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin).' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_update_shop_product', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_sku: req.body?.sku || '',
        p_price_cents: Number(req.body?.priceCents ?? 0),
        p_compare_at_cents: req.body?.compareAtCents == null || req.body?.compareAtCents === '' ? null : Number(req.body.compareAtCents),
        p_badge: req.body?.badge || null,
        p_checkout_url: req.body?.checkoutUrl || null,
        p_is_active: req.body?.isActive !== false,
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not update product.' });
      return;
    }
    res.json(r.data);
  });

  app.post('/api/admin/shop/grant', requireAdmin, async (req: AuthedRequest, res) => {
    if (!req.admin?.sbToken) {
      res.status(403).json({ error: 'Sign in with a Supabase admin account (profiles.role = admin).' });
      return;
    }
    const r = await sbFetch('/rest/v1/rpc/admin_grant_shop_entitlement', {
      method: 'POST',
      token: req.admin.sbToken,
      body: {
        p_target_user_id: req.body?.targetUserId || null,
        p_product_sku: req.body?.productSku || '',
        p_note: req.body?.note || 'Granted by Admin',
      },
    });
    if (!r.ok || r.data?.ok === false) {
      res.status(r.status || 400).json({ error: r.data?.message || 'Could not grant template access.' });
      return;
    }
    res.json(r.data);
  });

  // Optional Express-side email trigger for friend requests (used alongside Supabase Edge Function)
  app.post('/api/friends/notify-request', async (req: Request, res: Response) => {
    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey || !SUPABASE_SERVICE_ROLE_KEY) {
      res.json({ ok: true, skipped: 'Express email provider not configured (handled by Supabase webhook if enabled).' });
      return;
    }

    const authHeader = String(req.headers.authorization || '');
    const userToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const friendshipId = String(req.body?.friendshipId || '').trim();
    if (!userToken || !friendshipId) {
      res.status(400).json({ error: 'Bearer token and friendshipId required.' });
      return;
    }

    const callerRes = await sbFetch('/auth/v1/user', { token: userToken });
    if (!callerRes.ok || !callerRes.data?.id) {
      res.status(401).json({ error: 'Invalid user session.' });
      return;
    }
    const callerId = String(callerRes.data.id);

    const frRes = await sbFetch(
      `/rest/v1/friendships?id=eq.${encodeURIComponent(friendshipId)}&requester_id=eq.${encodeURIComponent(callerId)}&status=eq.pending&select=id,requester_id,addressee_id,status`,
      { token: SUPABASE_SERVICE_ROLE_KEY }
    );
    const frRow = Array.isArray(frRes.data) ? frRes.data[0] : null;
    if (!frRes.ok || !frRow) {
      res.status(404).json({ error: 'Pending friend request not found.' });
      return;
    }

    // Best-effort atomic claim via email_notified_at so webhook & Express never double-send
    const claimRes = await sbFetch(
      `/rest/v1/friendships?id=eq.${encodeURIComponent(friendshipId)}&email_notified_at=is.null`,
      {
        method: 'PATCH',
        token: SUPABASE_SERVICE_ROLE_KEY,
        prefer: 'return=representation',
        body: { email_notified_at: new Date().toISOString() },
      }
    );
    if (claimRes.ok && Array.isArray(claimRes.data) && claimRes.data.length === 0) {
      res.json({ ok: true, skipped: 'Already notified' });
      return;
    }

    const [recipientAuth, profilesRes] = await Promise.all([
      sbFetch(`/auth/v1/admin/users/${encodeURIComponent(frRow.addressee_id)}`, { token: SUPABASE_SERVICE_ROLE_KEY }),
      sbFetch(
        `/rest/v1/profiles?id=in.(${encodeURIComponent(callerId)},${encodeURIComponent(frRow.addressee_id)})&select=*`,
        { token: SUPABASE_SERVICE_ROLE_KEY }
      ),
    ]);

    const recipientUser = recipientAuth.data;
    if (!recipientAuth.ok || !recipientUser?.email) {
      res.json({ ok: true, skipped: 'Recipient has no email address' });
      return;
    }

    const profileMap = new Map<string, any>();
    if (Array.isArray(profilesRes.data)) {
      for (const p of profilesRes.data) profileMap.set(p.id, p);
    }
    const recipientProfile = profileMap.get(frRow.addressee_id);
    const senderProfile = profileMap.get(callerId);
    if (recipientUser.user_metadata?.email_friend_requests === false || recipientProfile?.email_friend_requests === false) {
      res.json({ ok: true, skipped: 'Recipient opted out' });
      return;
    }

    const senderName = String(senderProfile?.username || callerRes.data.user_metadata?.full_name || 'A Formula Fable player').slice(0, 28);
    const recipientName = String(recipientProfile?.username || recipientUser.user_metadata?.full_name || 'Excel Explorer').slice(0, 28);
    const gameUrl = (process.env.GAME_URL || 'https://rahul42252.github.io/FormulaFable/').trim();
    const emailFrom = (process.env.EMAIL_FROM || 'Formula Fable <onboarding@resend.dev>').trim();

    const esc = (s: string) =>
      String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: emailFrom,
        to: [recipientUser.email],
        subject: `${senderName} sent you a Friend Request on Formula Fable!`,
        html: `<p>Hi <strong>${esc(recipientName)}</strong>,</p><p><strong>${esc(senderName)}</strong> sent you a friend request on Formula Fable!</p><p><a href="${esc(gameUrl)}">Open Formula Fable</a> to accept and play live spreadsheet duels.</p>`,
        text: `Hi ${recipientName}, ${senderName} sent you a friend request on Formula Fable! Open ${gameUrl} to accept.`,
      }),
    });

    if (!mailRes.ok) {
      const errBody = await mailRes.json().catch(() => ({}));
      res.status(502).json({ error: 'Resend API failed', detail: errBody });
      return;
    }
    res.json({ ok: true });
  });
}
