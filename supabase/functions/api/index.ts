// NOE : la fonction serveur unique de l'app.
//   POST /api/claude  → appelle Claude avec la clé du serveur (jamais envoyée au téléphone), en direct (streaming)
//   POST /api/admin   → profil, codes de connexion, invitations et plafonds (le propriétaire seul pour la gestion)
//   POST /api/stt     → transcription vocale de secours, si un service est configuré
//   POST /api/news    → dernières dépêches de l'agence ANSA, par thème (titre, résumé, lien : jamais l'article entier)
//   POST /api/tts     → voix naturelles (synthèse vocale OpenAI ou compatible), phrases des leçons gardées en cache pour tous
//   POST /api/billing → abonnement Premium : état, page de paiement Stripe, gestion de l'abonnement
//   POST /api/stripe  → webhook Stripe (sans connexion, signature vérifiée)
//   POST /api/revenuecat → webhook RevenueCat : abonnements App Store et Google Play (sans connexion, en-tête Authorization vérifié)
//   POST /api/push    → rappels sur le téléphone : abonnement aux notifications, réglages ; appelé aussi toutes les 15 minutes par la base
// Chaque appel exige une personne connectée. La consommation est comptée par personne et par jour, avec un plafond.
//
// Secrets à définir (Supabase → Edge Functions → Secrets) :
//   ANTHROPIC_API_KEY   obligatoire
//   OWNER_EMAIL         ton adresse e-mail (le propriétaire, qui gère les invitations) ; plusieurs possibles, séparées par des virgules
// Facultatifs :
//   MODEL_QUICK (claude-haiku-5-5), MODEL_DEFAULT (claude-sonnet-5-5)
//   REVENUECAT_V2_KEY (facultatif) : clé secrète de l'API v2 de RevenueCat, en lecture seule (chiffres, courbes, projets), pour le vrai revenu dans le cockpit
//   DAILY_CALLS (150) et OWNER_DAILY_CALLS (1000) : nombre d'appels à Claude par personne et par jour
//   DAILY_OUTPUT_TOKENS (400000) : plafond de texte produit par personne et par jour
//   STT_API_KEY, STT_URL (https://api.openai.com/v1/audio/transcriptions), STT_MODEL (gpt-4o-transcribe), STT_DAILY_SECONDS (3600)
//   OPEN_SIGNUP (true) : toute personne qui crée un compte peut utiliser l'app ; false pour n'accepter que les invités
//   GLOBAL_DAILY_CALLS (2000) : plafond d'appels à Claude par jour pour l'ensemble des membres (le propriétaire n'est pas bloqué)
//   OPENAI_API_KEY : une clé OpenAI, utilisée pour le micro (à défaut de STT_API_KEY) et pour les voix (à défaut de TTS_API_KEY)
//   TTS_API_KEY (sinon OPENAI_API_KEY, sinon STT_API_KEY si c'est une clé OpenAI), TTS_URL, TTS_MODEL (gpt-4o-mini-tts),
//   TTS_DAILY_CHARS (25000, environ 25 minutes de voix) et OWNER_TTS_DAILY_CHARS (100000) : texte lu à voix haute par personne et par jour
//   ALLOWED_ORIGINS : adresses autorisées à appeler la fonction (par défaut toutes, l'accès restant protégé par la connexion)

import { newVapid, sendPush, pick, message, upcoming, localNow, type Vapid, type Rem } from "./push.ts";
import { cockpit, revenuecatV2, venuDeNoeAds } from "./cockpit.ts";

// Les noms de secrets sont lus sans tenir compte des majuscules (anthropic_api_key vaut ANTHROPIC_API_KEY).
const env = (k: string, d = ""): string => (Deno.env.get(k) ?? Deno.env.get(k.toLowerCase()) ?? d).trim();
const SB = env("SUPABASE_URL").replace(/\/+$/, "");
// Clé serveur : nouvelles clés Supabase (SUPABASE_SECRET_KEYS, objet JSON de clés nommées) ou ancienne clé service_role.
function secretKey(): string {
  const raw = env("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const j = JSON.parse(raw);
      if (typeof j === "string") return j;
      if (Array.isArray(j)) { const s = j.find((x) => typeof x === "string") || (j[0] && (j[0].key || j[0].api_key)); if (s) return String(s); }
      if (j && typeof j === "object") { const v = j.default ?? Object.values(j)[0]; if (typeof v === "string") return v; if (v && typeof v === "object" && (v.key || v.api_key)) return String(v.key || v.api_key); }
    } catch { if (raw.startsWith("sb_secret_")) return raw; }
  }
  return env("SUPABASE_SECRET_KEY") || env("SUPABASE_SERVICE_ROLE_KEY") || env("SB_SECRET_KEY");
}
const SERVICE = secretKey();
const ANTHROPIC = "https://api.anthropic.com/v1/messages";
const int = (k: string, d: number) => { const n = parseInt(env(k), 10); return Number.isFinite(n) && n >= 0 ? n : d; };

type User = { id: string; email?: string; confirmed?: boolean };
type Json = Record<string, unknown>;

// ---------- Réponses et CORS ----------
const NATIVE_ORIGINS = ["https://localhost", "capacitor://localhost", "https://noelang.app"]; // applications mobiles, et cockpit sur le site de NOE
function cors(req: Request): Record<string, string> {
  const allowed = env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get("origin") || "";
  // Les applications mobiles (Capacitor) appellent depuis https://localhost (Android) ou capacitor://localhost (iPhone).
  const allow = !allowed.length ? "*" : allowed.includes(origin) || NATIVE_ORIGINS.includes(origin) ? origin : allowed[0];
  return {
    "access-control-allow-origin": allow,
    "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, x-duration, x-context, x-peak",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-max-age": "86400",
    vary: "origin",
  };
}
const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "content-type": "application/json; charset=utf-8" } });
const fail = (req: Request, status: number, code: string, message: string) => json(req, { code, message }, status);

// ---------- Accès à Supabase avec la clé serveur ----------
function svcHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const h: Record<string, string> = { apikey: SERVICE, "content-type": "application/json", ...extra };
  if (SERVICE.startsWith("eyJ")) h.authorization = "Bearer " + SERVICE; // ancienne clé service_role (JWT)
  return h;
}
async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  return await fetch(SB + "/rest/v1/" + path, { ...init, headers: { ...svcHeaders(), ...(init.headers as Record<string, string> || {}) } });
}
async function restJSON(path: string, init: RequestInit = {}): Promise<any> {
  const r = await rest(path, init);
  if (!r.ok) throw new Error("db " + r.status + " " + (await r.text()).slice(0, 200));
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
async function authAdmin(path: string, init: RequestInit = {}): Promise<Response> {
  return await fetch(SB + "/auth/v1/admin/" + path, { ...init, headers: { ...svcHeaders(), ...(init.headers as Record<string, string> || {}) } });
}

async function getUser(req: Request): Promise<User | null> {
  const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt || jwt === SERVICE) return null;
  const r = await fetch(SB + "/auth/v1/user", { headers: { apikey: SERVICE, authorization: "Bearer " + jwt } });
  if (!r.ok) return null;
  const u = await r.json();
  return u && typeof u.id === "string" ? { id: u.id, email: (u.email || "").toLowerCase(), confirmed: !!(u.email_confirmed_at || u.confirmed_at) } : null;
}
const owners = () => env("OWNER_EMAIL").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
const isOwner = (u: User) => !!u.email && !!u.confirmed && owners().includes(u.email);

// Jour courant à Paris (AAAA-MM-JJ), pour remettre les compteurs à zéro à minuit.
const today = () => new Intl.DateTimeFormat("fr-CA", { timeZone: env("APP_TZ", "Europe/Paris"), year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

async function profile(uid: string): Promise<any> {
  const rows = await restJSON("profiles?user_id=eq." + uid + "&select=user_id,email,name,daily_limit,invited");
  return rows && rows[0] || null;
}
async function usageToday(uid: string): Promise<any> {
  const rows = await restJSON("usage?user_id=eq." + uid + "&day=eq." + today() + "&select=calls,input_tokens,output_tokens,stt_seconds");
  return rows && rows[0] || { calls: 0, input_tokens: 0, output_tokens: 0, stt_seconds: 0 };
}
// Appels du jour, tous membres confondus : garde-fou de la facture quand les inscriptions sont ouvertes.
async function globalCalls(): Promise<number> {
  try { const rows = await restJSON("usage?day=eq." + today() + "&select=calls") || []; return rows.reduce((n: number, r: any) => n + (Number(r.calls) || 0), 0); }
  catch { return 0; }
}
async function addUsage(uid: string, calls: number, inTok: number, outTok: number, stt: number) {
  try {
    await restJSON("rpc/add_usage", { method: "POST", body: JSON.stringify({ p_user: uid, p_day: today(), p_calls: calls, p_in: inTok, p_out: outTok, p_stt: stt }) });
  } catch (e) { console.error("usage", e); }
}
async function limitsFor(u: User, prof?: any) {
  const p = prof !== undefined ? prof : await profile(u.id);
  const own = isOwner(u);
  // Formule gratuite (quand le payant est ouvert) : plafonds plus bas. Le plafond fixé à la main par le propriétaire reste prioritaire.
  const pl: Plan = own ? { billing: billingOn(), premium: true, owner: true, sub: null, tier: "expert" } : await planOf(u);
  const free = !pl.premium;
  const calls = p && p.daily_limit != null ? p.daily_limit : own ? int("OWNER_DAILY_CALLS", 1000) : free ? int("FREE_DAILY_CALLS", 40) : int("DAILY_CALLS", 150);
  return { calls, output_tokens: own ? int("OWNER_DAILY_OUTPUT_TOKENS", 4000000) : free ? int("FREE_DAILY_OUTPUT_TOKENS", 100000) : int("DAILY_OUTPUT_TOKENS", 400000),
    input_tokens: own ? int("OWNER_DAILY_INPUT_TOKENS", 20000000) : free ? int("FREE_DAILY_INPUT_TOKENS", 800000) : int("DAILY_INPUT_TOKENS", 3000000),
    stt_seconds: free ? int("FREE_STT_DAILY_SECONDS", 300) : int("STT_DAILY_SECONDS", 3600), profile: p, free, plan: pl };
}

// ---------- /claude ----------
// Façon de couper la réflexion selon le modèle (apprise des réponses d'erreur de l'API).
const THINK_OFF: Record<string, string> = { "claude-sonnet-5-5": "between_tools" };
const MAX_CHARS = 120000;
function readInput(b: any): { messages: { role: string; content: string }[]; error?: string } {
  let msgs: any = b && b.input;
  if (typeof msgs === "string") msgs = [{ role: "user", content: msgs }];
  if (!Array.isArray(msgs) || !msgs.length || msgs.length > 80) return { messages: [], error: "input" };
  let total = 0;
  for (const m of msgs) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string" || !m.content.trim()) return { messages: [], error: "input" };
    total += m.content.length;
  }
  if (total > MAX_CHARS) return { messages: [], error: "too_long" };
  if (msgs[0].role !== "user" || msgs[msgs.length - 1].role !== "user") return { messages: [], error: "input" };
  // Les messages consécutifs du même rôle sont fusionnés, pour une conversation qui alterne strictement.
  const out: { role: string; content: string }[] = [];
  for (const m of msgs) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += "\n\n" + m.content; else out.push({ role: m.role, content: m.content });
  }
  return { messages: out };
}

async function claude(req: Request, u: User): Promise<Response> {
  const key = env("ANTHROPIC_API_KEY");
  if (!key) return fail(req, 503, "not_configured", "La clé de Claude n'est pas encore configurée sur le serveur.");
  let b: any;
  try { b = await req.json(); } catch { return fail(req, 400, "input", "Requête illisible."); }
  const { messages, error } = readInput(b);
  if (error) return fail(req, 400, error, error === "too_long" ? "Message trop long." : "Message invalide.");
  const system = typeof b.system === "string" ? b.system.slice(0, 12000) : "";
  const quick = b.tier === "quick";
  const model = quick ? env("MODEL_QUICK", "claude-haiku-5-5") : env("MODEL_DEFAULT", "claude-sonnet-5-5");
  const cap = quick ? 2048 : 16000;
  const maxTok = Math.min(Math.max(parseInt(b.max_tokens, 10) || (quick ? 1200 : 8000), 16), cap);

  // Conversation avec un personnage : les caractères des répliques du prof sont comptés par jour, selon la formule.
  const talk = b.talk === true;
  let talkMax = 0, talkBefore = 0;
  if (talk) {
    const tp = isOwner(u) ? null : await planOf(u);
    if (tp && tp.billing) {
      talkMax = talkLimits(tp).max; talkBefore = await talkUsed(u.id);
      if (talkBefore >= talkMax) return json(req, { code: "talk_limit", message: "Tes minutes de conversation du jour sont écoulées.", tier: tp.tier, talk: { used: talkBefore, max: talkMax } }, 429);
    }
  }
  // Réservation atomique : l'appel et le maximum de texte qu'il peut produire sont comptés avant d'appeler Claude.
  const lim = await limitsFor(u);
  const okCall = await restJSON("rpc/take_call", { method: "POST", body: JSON.stringify({ p_user: u.id, p_day: today(), p_max_calls: lim.calls, p_max_out: lim.output_tokens, p_max_in: lim.input_tokens, p_reserve: maxTok }) });
  if (okCall !== true) return lim.free ? fail(req, 429, "free_limit", "Tu as utilisé l'assistant gratuit du jour. Il revient demain, ou tout de suite avec Premium.")
    : fail(req, 429, "rate_limited", "Tu as atteint le plafond du jour. Il se remet à zéro à minuit.");
  if (!isOwner(u) && await globalCalls() > int("GLOBAL_DAILY_CALLS", 2000)) {
    await addUsage(u.id, -1, 0, -maxTok, 0);
    return fail(req, 429, "rate_limited", "L'app a atteint son plafond du jour pour tout le monde. Il se remet à zéro à minuit.");
  }

  const payload: Json = { model, max_tokens: maxTok, messages, stream: true };
  if (system) payload.system = system;
  // Les modèles 5.5 réfléchissent d'eux-mêmes avant d'écrire, et cette réflexion compte dans max_tokens :
  // avec un petit plafond, la réponse pouvait s'arrêter avant le moindre mot. On écrit directement (plus rapide aussi).
  // THINKING=adaptive dans les secrets remet la réflexion. Les modèles 5.5 refusent temperature : on ne l'envoie plus.
  if (env("THINKING", "disabled") === "disabled") payload.thinking = { type: THINK_OFF[model] || "disabled" };
  // Claude doit commencer à répondre en moins de 45 secondes, et ne jamais rester muet plus de 40 secondes ensuite.
  const ac = new AbortController();
  req.signal.addEventListener("abort", () => ac.abort(), { once: true });
  let wait = setTimeout(() => ac.abort(), 45000);
  let up: Response;
  const ask = () => fetch(ANTHROPIC, {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: ac.signal,
  });
  try {
    up = await ask();
    // Modèle qui veut une autre façon de couper la réflexion (Sonnet 5.5 : « between_tools ») : on suit son indication,
    // et on la retient pour les appels suivants. À défaut, on redemande sans réglage.
    if (up.status === 400 && payload.thinking) {
      const t = await up.text().catch(() => "");
      if (/thinking/i.test(t)) {
        const m = t.match(/send \\?"thinking\\?":\s*\{\\?"type\\?":\s*\\?"([a-z_]+)\\?"\}/);
        console.error("thinking refusé", (payload.thinking as Json).type, "→", m ? m[1] : "sans");
        if (m && m[1] !== (payload.thinking as Json).type) { THINK_OFF[model] = m[1]; payload.thinking = { type: m[1] }; }
        else delete payload.thinking;
        up = await ask();
      }
      else up = new Response(t, { status: 400 });
    }
    clearTimeout(wait);
  } catch (e) {
    clearTimeout(wait);
    await addUsage(u.id, -1, 0, -maxTok, 0);
    return fail(req, 502, "unavailable", "Claude ne répond pas pour l'instant. Réessaie dans un moment.");
  }
  if (!up.ok || !up.body) {
    const t = await up.text().catch(() => "");
    console.error("anthropic", up.status, t.slice(0, 400));
    const code = up.status === 429 || up.status === 529 || up.status >= 500 ? "unavailable" : up.status === 401 || up.status === 403 ? "not_configured" : "upstream";
    return fail(req, up.status === 429 || up.status === 529 ? 503 : 502, code,
      code === "unavailable" ? "Claude est très demandé en ce moment. Réessaie dans un moment." : code === "not_configured" ? "La clé de Claude est refusée : vérifie-la sur le serveur." : "Claude a refusé la demande.");
  }

  // Lecture du flux de Claude : on ne renvoie au téléphone que le texte, morceau par morceau.
  const wantStream = b.stream !== false;
  const enc = new TextEncoder(), dec = new TextDecoder();
  let inTok = 0, outTok = 0, stop = "", text = "", errMsg = "";
  const kinds = new Set<string>();
  const reader = up.body.getReader();
  async function* deltas(): AsyncGenerator<string> {
    let buf = "";
    while (true) {
      clearTimeout(wait); wait = setTimeout(() => ac.abort(), 40000);
      const { value, done } = await reader.read().finally(() => clearTimeout(wait));
      if (done) break;
      buf += dec.decode(value, { stream: true }).replace(/\r\n/g, "\n");
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = block.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).join("");
        if (!data) continue;
        let ev: any; try { ev = JSON.parse(data); } catch { continue; }
        if (ev.type === "message_start") inTok = ev.message?.usage?.input_tokens || 0;
        else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") { text += ev.delta.text; yield ev.delta.text; }
        else if (ev.type === "message_delta") { stop = ev.delta?.stop_reason || stop; outTok = ev.usage?.output_tokens || outTok; }
        else if (ev.type === "error") errMsg = ev.error?.message || "erreur";
        else if (ev.type === "content_block_start" && ev.content_block?.type) kinds.add(ev.content_block.type);
      }
    }
  }
  // Fin d'appel : on remplace la réservation par le texte réellement produit (s'il est connu ; sinon la réservation reste comptée).
  let settled = false;
  // Réponse sans texte : on note pourquoi (raison d'arrêt, types de contenu), sans rien de la conversation.
  const noteEmpty = () => { if (!text.trim()) console.error("claude vide", JSON.stringify({ model, stop, outTok, inTok, kinds: [...kinds], err: errMsg.slice(0, 120) })); };
  let talkAfter = talkBefore;
  const finish = async () => {
    if (settled) return; settled = true; noteEmpty();
    if (talk && text) { try { const r = await restJSON("rpc/add_talk", { method: "POST", body: JSON.stringify({ p_user: u.id, p_day: today(), p_chars: text.length }) }); talkAfter = Number(r) || talkBefore + text.length; } catch (e) { console.error("talk", e); } }
    return addUsage(u.id, 0, inTok, stop ? outTok - maxTok : 0, 0);
  };
  const truncated = () => stop === "max_tokens" || !stop || !!errMsg;

  if (!wantStream) {
    try { for await (const _ of deltas()) { /* accumule */ } } catch { errMsg = errMsg || "flux interrompu"; }
    await finish();
    if (errMsg && !text) return fail(req, 502, "unavailable", "Claude s'est interrompu. Réessaie.");
    return json(req, { text, truncated: truncated() });
  }
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode("data: " + JSON.stringify(o) + "\n\n"));
      try { for await (const d of deltas()) send({ d }); } catch { errMsg = errMsg || "flux interrompu"; }
      if (errMsg) send({ error: { code: "unavailable", message: "Claude s'est interrompu. Réessaie." } });
      else if (stop === "refusal" && !text.trim()) send({ error: { code: "refusal", message: "Claude a préféré ne pas répondre à ce message. Reformule-le autrement." } });
      else if (!text.trim()) send({ error: { code: "empty", message: "Réponse vide." } });
      else { if (talk) await finish(); send({ done: true, truncated: truncated(), ...(talk && talkMax ? { talk: { used: talkAfter, max: talkMax } } : {}) }); }
      ctrl.close();
      await finish();
    },
    cancel() { try { reader.cancel(); } catch { /* rien */ } finish(); },
  });
  return new Response(stream, { headers: { ...cors(req), "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache" } });
}

// ---------- /admin ----------
async function loginCode(email: string): Promise<{ code: string } | null> {
  const r = await authAdmin("generate_link", { method: "POST", body: JSON.stringify({ type: "magiclink", email }) });
  if (!r.ok) { console.error("generate_link", r.status, (await r.text()).slice(0, 300)); return null; }
  const j = await r.json();
  const code = j.email_otp || (j.properties && j.properties.email_otp);
  return code ? { code: String(code) } : null;
}
async function findUserByEmail(email: string): Promise<{ id: string } | null> {
  const rows = await restJSON("profiles?email=eq." + encodeURIComponent(email) + "&select=user_id");
  if (rows && rows[0]) return { id: rows[0].user_id };
  return null;
}
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

async function admin(req: Request, u: User): Promise<Response> {
  let b: any;
  try { b = await req.json(); } catch { return fail(req, 400, "input", "Requête illisible."); }
  const act = b && b.action;
  const own = isOwner(u);

  if (act === "me") {
    const lim = await limitsFor(u), used = await usageToday(u.id);
    ensureCron();
    return json(req, { id: u.id, email: u.email, name: lim.profile?.name || "", owner: own, premium: statusOut(lim.plan as Plan), limits: { calls: lim.calls, output_tokens: lim.output_tokens, stt_seconds: lim.stt_seconds }, used, stt: !!(sttKey() || env("ELEVENLABS_API_KEY")), tts: !!(ttsKey() || elOn()), tts_engine: elOn() ? "elevenlabs" : "openai" });
  }
  if (act === "rename") {
    const name = String(b.name || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
    await restJSON("profiles?user_id=eq." + u.id, { method: "PATCH", body: JSON.stringify({ name }) });
    return json(req, { ok: true, name });
  }
  if (act === "code") { // un code pour se connecter sur un autre appareil
    if (!u.email) return fail(req, 400, "input", "Compte sans e-mail.");
    const c = await loginCode(u.email);
    return c ? json(req, { email: u.email, code: c.code }) : fail(req, 502, "unavailable", "Impossible de créer un code pour l'instant.");
  }
  if (act === "delete_me") {
    if (!await cancelStripe(u.id)) return fail(req, 502, "unavailable", "L'abonnement n'a pas pu être résilié : réessaie dans un moment.");
    await rest("lessons?owner=eq." + u.id + "&shared=eq.false", { method: "DELETE" });
    const r = await authAdmin("users/" + u.id, { method: "DELETE" });
    return r.ok ? json(req, { ok: true }) : fail(req, 502, "unavailable", "Suppression impossible pour l'instant.");
  }

  if (!own) return fail(req, 403, "forbidden", "Réservé au propriétaire de l'app.");

  if (act === "invite") {
    const email = String(b.email || "").trim().toLowerCase();
    if (!EMAIL.test(email)) return fail(req, 400, "input", "Adresse e-mail invalide.");
    let found = await findUserByEmail(email);
    if (!found) {
      const r = await authAdmin("users", { method: "POST", body: JSON.stringify({ email, email_confirm: true }) });
      if (r.ok) { const j = await r.json(); found = { id: j.id }; }
      else if (r.status !== 422) { console.error("create user", r.status, (await r.text()).slice(0, 300)); return fail(req, 502, "unavailable", "Création du compte impossible pour l'instant."); }
      else found = await findUserByEmail(email);
    }
    if (!found) return fail(req, 502, "unavailable", "Compte introuvable après sa création. Réessaie.");
    const patch: Json = { invited: true };
    if (typeof b.name === "string" && b.name.trim()) patch.name = b.name.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
    await restJSON("profiles?user_id=eq." + found.id, { method: "PATCH", body: JSON.stringify(patch) });
    const c = await loginCode(email);
    return c ? json(req, { email, code: c.code, user_id: found.id }) : fail(req, 502, "unavailable", "Compte créé, mais le code n'a pas pu être généré. Réessaie.");
  }
  // Vérification de la configuration : chaque clé est essayée, sans jamais être renvoyée.
  if (act === "health") {
    const kind = (k: string) => !k ? "absente" : k.startsWith("sk-ant-") ? "anthropic" : /^sk-(proj-|svcacct-|admin-)?/.test(k) ? "openai" : "inconnue";
    const probe = async (url: string, headers: Record<string, string>) => { try { const r = await fetch(url, { headers }); await r.body?.cancel(); return r.status; } catch { return 0; } };
    const out: Json = {};
    const ak = env("ANTHROPIC_API_KEY");
    if (!ak) out.claude = { ok: false, why: "Le secret ANTHROPIC_API_KEY est absent." };
    else if (kind(ak) === "openai") out.claude = { ok: false, why: "ANTHROPIC_API_KEY contient une clé OpenAI (elle commence par sk- mais pas par sk-ant-). Remets-y ta clé Anthropic, et mets la clé OpenAI dans OPENAI_API_KEY." };
    else {
      const st = await probe("https://api.anthropic.com/v1/models", { "x-api-key": ak, "anthropic-version": "2023-06-01" });
      out.claude = st === 200 ? { ok: true } : { ok: false, why: st === 401 ? "La clé Anthropic est refusée (révoquée ou mal copiée). Crée-en une nouvelle sur console.anthropic.com et remplace ANTHROPIC_API_KEY." : st === 403 ? "La clé Anthropic n'a pas les droits nécessaires." : st === 0 ? "Anthropic injoignable depuis le serveur." : "Réponse inattendue d'Anthropic (" + st + ")." };
    }
    const ok = ttsKey();
    const from = env("TTS_API_KEY") ? "TTS_API_KEY" : env("OPENAI_API_KEY") ? "OPENAI_API_KEY" : env("STT_API_KEY") ? "STT_API_KEY" : "";
    if (!ok) out.voice = { ok: false, why: "Aucune clé OpenAI : ajoute le secret OPENAI_API_KEY pour les voix naturelles et le micro sur iPhone." };
    else if (kind(ok) === "anthropic") out.voice = { ok: false, why: from + " contient une clé Anthropic : il faut une clé OpenAI (platform.openai.com)." };
    else {
      const st = await probe("https://api.openai.com/v1/models", { authorization: "Bearer " + ok });
      out.voice = st === 200 ? { ok: true, from } : { ok: false, why: st === 401 ? "La clé OpenAI (" + from + ") est refusée." : st === 429 ? "Le compte OpenAI n'a plus de crédit ou est limité." : "Réponse inattendue d'OpenAI (" + st + ")." };
    }
    const ek = env("ELEVENLABS_API_KEY");
    if (ek) {
      // Vrai essai de transcription sur une demi-seconde de silence : seule façon de savoir si une clé restreinte a le droit.
      let st = 0, body = "";
      try {
        const n = 8000, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), w = (o: number, t: string) => { for (let k = 0; k < t.length; k++) b[o + k] = t.charCodeAt(k); };
        w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
        const form = new FormData();
        form.append("file", new Blob([b], { type: "audio/wav" }), "test.wav");
        form.append("model_id", env("ELEVENLABS_STT_MODEL", "scribe_v2")); form.append("language_code", "it"); form.append("tag_audio_events", "false");
        const r = await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": ek }, body: form, signal: AbortSignal.timeout(20000) });
        st = r.status; body = (await r.text()).slice(0, 300);
      } catch { st = 0; }
      if (st !== 200) console.error("health elevenlabs", st, body);
      out.dictee = st === 200 ? { ok: true, from: "ElevenLabs" }
        : st === 401 || st === 403 ? { ok: false, why: /permission|missing/i.test(body) ? "La clé ElevenLabs n'a pas la permission Speech to Text : sur elevenlabs.io, modifie la clé (API Keys) et coche Speech to Text." + (sttKey() ? " En attendant, OpenAI transcrit." : "") : "La clé ElevenLabs (ELEVENLABS_API_KEY) est refusée." + (sttKey() ? " En attendant, OpenAI transcrit." : "") }
        : st === 0 ? { ok: false, why: "ElevenLabs injoignable depuis le serveur." + (sttKey() ? " OpenAI prend le relais." : "") }
        : st >= 400 && st < 500 && !/quota|credit|limit/i.test(body) ? { ok: true, from: "ElevenLabs" }
        : { ok: false, why: "ElevenLabs a répondu " + st + (/quota|credit|limit/i.test(body) ? " : crédits épuisés." : ".") + (sttKey() ? " OpenAI prend le relais." : "") };
    } else out.dictee = sttKey() ? { ok: true, from: "OpenAI" } : { ok: false, why: "Aucune clé de transcription : ajoute ELEVENLABS_API_KEY ou OPENAI_API_KEY." };
    if (elOn()) {
      const m = await elVoices(true), n = new Set(Object.values(m)).size;
      if (!n) out.voix_it = { ok: false, why: "Aucune voix italienne trouvée sur ElevenLabs (" + (elWhy || "raison inconnue") + "). Les voix OpenAI prennent le relais." };
      else {
        const r = await elSpeak("Ciao!", "marin", 1, "it", false);
        if (r.res) { await r.res.body?.cancel(); out.voix_it = { ok: true, from: "ElevenLabs, " + new Set(Object.entries(m).filter(([k]) => !k.startsWith("fr_")).map(([, v]) => v)).size + " voix italiennes" + (m.fr_female ? " et des voix françaises" : "") }; }
        else out.voix_it = { ok: false, why: /quota|credit|limit/i.test(r.why) ? "Crédits ElevenLabs épuisés : les voix OpenAI prennent le relais." : /free/i.test(r.why) ? "Les voix de la bibliothèque ElevenLabs demandent un abonnement payant. Les voix OpenAI prennent le relais." : "ElevenLabs refuse la voix (" + r.why.slice(0, 80) + "). Les voix OpenAI prennent le relais." };
      }
    }
    if (elOn()) {
      const h = await elVoicesHe(true), n = new Set(Object.values(h)).size;
      const r = await elSpeak("שָׁלוֹם!", "marin", 1, "he", false);
      if (r.res) { await r.res.body?.cancel(); out.voix_he = { ok: true, from: "ElevenLabs v3, " + (n ? n + " voix israéliennes" : "voix italiennes (aucune voix israélienne trouvée)") }; }
      else out.voix_he = { ok: false, why: "ElevenLabs ne lit pas l'hébreu (" + r.why.slice(0, 80) + "). Les voix OpenAI prennent le relais." };
    }
    if (elOn()) {
      const h = await elVoicesLang("es", true), n = new Set(Object.values(h)).size;
      const r = await elSpeak("¡Hola!", "marin", 1, "es", false);
      if (r.res) { await r.res.body?.cancel(); out.voix_es = { ok: true, from: "ElevenLabs, " + (n ? n + " voix espagnoles" : "voix italiennes (aucune voix espagnole trouvée)") }; }
      else out.voix_es = { ok: false, why: "ElevenLabs ne lit pas l'espagnol (" + r.why.slice(0, 80) + "). Les voix OpenAI prennent le relais." };
    }
    if (elOn()) {
      const h = await elVoicesLang("fx", true), n = new Set(Object.values(h)).size;
      const r = await elSpeak("Bonjour !", "marin", 1, "fx", false);
      if (r.res) { await r.res.body?.cancel(); out.voix_fx = { ok: true, from: "ElevenLabs, " + (n ? n + " voix de France (cours de français)" : "voix italiennes (aucune voix française trouvée)") }; }
      else out.voix_fx = { ok: false, why: "ElevenLabs ne lit pas le français (" + r.why.slice(0, 80) + "). Les voix OpenAI prennent le relais." };
    }
    if (elOn()) {
      const h = await elVoicesLang("en", true), n = new Set(Object.values(h)).size;
      const r = await elSpeak("Hello!", "marin", 1, "en", false);
      if (r.res) { await r.res.body?.cancel(); out.voix_en = { ok: true, from: "ElevenLabs, " + (n ? n + " voix anglaises (explications des élèves anglophones)" : "voix italiennes (aucune voix anglaise trouvée)") }; }
      else out.voix_en = { ok: false, why: "ElevenLabs ne lit pas l'anglais (" + r.why.slice(0, 80) + "). Les voix OpenAI prennent le relais." };
    }
    const bk = await (async () => { try { const r = await fetch(SB + "/storage/v1/bucket/tts", { headers: svcHeaders() }); await r.body?.cancel(); return r.status; } catch { return 0; } })();
    out.cache = bk === 200 ? { ok: true } : { ok: false, why: "Le cache des voix n'est pas prêt (relance la mise en ligne). Les voix marchent quand même." };
    // Paiement : clé Stripe valide et webhook déclaré. Rappels : clés de notification et réveil automatique par la base.
    if (env("STRIPE_SECRET_KEY")) {
      try { const a = await stripe("balance"); out.paiement = env("STRIPE_WEBHOOK_SECRET") ? { ok: true, from: a.livemode ? "mode réel" : "mode test" } : { ok: false, why: "Il manque le secret STRIPE_WEBHOOK_SECRET (webhook " + SB + "/functions/v1/api/stripe)." }; }
      catch { out.paiement = { ok: false, why: "La clé STRIPE_SECRET_KEY est refusée par Stripe." }; }
    } else out.paiement = { ok: true, from: "en sommeil : tout est gratuit tant que STRIPE_SECRET_KEY n'est pas renseignée" };
    // Abonnements dans les applications (RevenueCat) : clé secrète acceptée, webhook et clés publiques renseignés.
    if (storeOn()) {
      try { await rcSubscriber("00000000-0000-4000-8000-000000000000");
        const miss = ["REVENUECAT_WEBHOOK_AUTH", "REVENUECAT_IOS_KEY", "REVENUECAT_ANDROID_KEY"].filter((k) => !env(k));
        out.abonnements_app = miss.length ? { ok: false, why: "Il manque : " + miss.join(", ") + " (webhook " + SB + "/functions/v1/api/revenuecat)." } : { ok: true, from: "RevenueCat (App Store et Google Play)" };
      } catch { out.abonnements_app = { ok: false, why: "La clé REVENUECAT_SECRET_KEY est refusée par RevenueCat." }; }
    } else out.abonnements_app = { ok: true, from: "en sommeil : pas de paiement dans les applications tant que REVENUECAT_SECRET_KEY n'est pas renseignée" };
    try {
      await vapid(); await ensureCron();
      const job = await restJSON("rpc/rappels_cron_ok", { method: "POST", body: "{}" }).catch(() => null);
      if (job !== true) throw new Error("cron");
      const recent = await restJSON("reminders?enabled=eq.true&select=sent_day&order=sent_day.desc.nullslast&limit=1").catch(() => []);
      out.rappels = { ok: true, from: recent && recent[0] && recent[0].sent_day ? "dernier envoi le " + recent[0].sent_day : "prêts" };
    } catch (e) { out.rappels = { ok: false, why: String(e).includes("cron") ? "Le réveil automatique n'est pas programmé dans la base : programme-le dans Supabase (Integrations → Cron), voir le guide." : "Les rappels ne sont pas prêts : relance la mise en ligne (la base doit avoir les tables des rappels)." }; }
    out.owner = { ok: true };
    return json(req, out);
  }
  if (act === "members") {
    const people = await restJSON("profiles?invited=eq.true&select=user_id,email,name,daily_limit,created_at&order=created_at.asc") || [];
    const subs = await restJSON("subscriptions?select=user_id,plan,tier,status,period_end").catch(() => []) || [];
    const since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const rows = await restJSON("usage?day=gte." + since + "&select=user_id,day,calls,input_tokens,output_tokens,stt_seconds") || [];
    const d = today();
    const out = people.map((p: any) => {
      const mine = rows.filter((r: any) => r.user_id === p.user_id);
      const sum = (k: string, rs: any[]) => rs.reduce((a: number, r: any) => a + Number(r[k] || 0), 0);
      const td = mine.filter((r: any) => r.day === d);
      const sb = subs.find((x: any) => x.user_id === p.user_id) || null;
      return { ...p, owner: owners().includes((p.email || "").toLowerCase()), plan: sb ? { plan: sb.plan, tier: sb.tier || "premium", status: sb.status, premium: premiumSub(sb) } : { plan: "free", status: "none", premium: false },
        today: { calls: sum("calls", td), output_tokens: sum("output_tokens", td) },
        month: { calls: sum("calls", mine), input_tokens: sum("input_tokens", mine), output_tokens: sum("output_tokens", mine), stt_seconds: sum("stt_seconds", mine), days: new Set(mine.map((r: any) => r.day)).size } };
    });
    return json(req, { billing: billingOn(), members: out, defaults: { calls: int("DAILY_CALLS", 150), owner_calls: int("OWNER_DAILY_CALLS", 1000) }, models: { quick: env("MODEL_QUICK", "claude-haiku-5-5"), default: env("MODEL_DEFAULT", "claude-sonnet-5-5") } });
  }
  // Le tableau de bord du propriétaire (cockpit/index.html).
  if (act === "cockpit") {
    const [externe, revenuecat] = await Promise.all([config("cockpit_externe").catch(() => null), revenuecatV2(env("REVENUECAT_V2_KEY"), env("REVENUECAT_PROJECT"), env("CURRENCY", "eur"))]);
    return json(req, await cockpit(restJSON, { owners: owners(), prix: prices(), externe, revenuecat }));
  }
  // Premium offert (ou retiré) à un membre par le propriétaire. Un abonnement payant en cours n'est pas touché.
  if (act === "set_comp") {
    const id = String(b.user_id || ""); if (!/^[0-9a-f-]{36}$/i.test(id)) return fail(req, 400, "input", "Membre inconnu.");
    const cur = await subOf(id);
    if (cur && ["trialing", "active", "past_due"].includes(cur.status) && cur.subscription) return fail(req, 409, "paid", "Ce membre a un abonnement payant en cours.");
    const row = b.on ? { plan: "founder", status: "comp", tier: b.tier === "expert" ? "expert" : "premium" } : { plan: "free", status: "none" };
    await restJSON("subscriptions?on_conflict=user_id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: id, ...row, updated_at: new Date().toISOString() }) });
    return json(req, { ok: true, ...row });
  }
  if (act === "set_limit") {
    const id = String(b.user_id || "");
    if (!/^[0-9a-f-]{36}$/.test(id)) return fail(req, 400, "input", "Membre inconnu.");
    const v = b.daily_limit === null || b.daily_limit === "" ? null : Math.max(0, Math.min(5000, parseInt(b.daily_limit, 10) || 0));
    await restJSON("profiles?user_id=eq." + id, { method: "PATCH", body: JSON.stringify({ daily_limit: v }) });
    return json(req, { ok: true, daily_limit: v });
  }
  if (act === "remove") {
    const id = String(b.user_id || "");
    if (!/^[0-9a-f-]{36}$/.test(id) || id === u.id) return fail(req, 400, "input", "Membre inconnu.");
    if (!await cancelStripe(id)) return fail(req, 502, "unavailable", "Son abonnement n'a pas pu être résilié : réessaie dans un moment.");
    await rest("lessons?owner=eq." + id + "&shared=eq.false", { method: "DELETE" });
    const r = await authAdmin("users/" + id, { method: "DELETE" });
    return r.ok ? json(req, { ok: true }) : fail(req, 502, "unavailable", "Suppression impossible pour l'instant.");
  }
  return fail(req, 400, "input", "Action inconnue.");
}

// ---------- /stt (secours, si un service de transcription est configuré) ----------
async function stt(req: Request, u: User): Promise<Response> {
  const key = sttKey(), eleven = env("ELEVENLABS_API_KEY");
  if (!key && !eleven) return fail(req, 503, "not_configured", "La transcription par le serveur n'est pas configurée.");
  const type = (req.headers.get("content-type") || "").split(";")[0].trim();
  if (!/^audio\//.test(type)) return fail(req, 400, "input", "Format audio inattendu.");
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > 1536 * 1024) return fail(req, 413, "too_long", "Enregistrement trop long.");
  // Durée comptée : la plus grande entre celle annoncée et une estimation par la taille (le téléphone ne peut pas sous-déclarer).
  const secs = Math.min(Math.max(Math.ceil(Number(req.headers.get("x-duration")) || 0), Math.ceil(buf.byteLength / 6000), 1), 300);
  const lim = await limitsFor(u), used = await usageToday(u.id);
  if (used.stt_seconds + secs > lim.stt_seconds) return fail(req, 429, lim.free ? "free_limit" : "rate_limited", "Plafond de transcription du jour atteint.");
  const lang = (new URL(req.url).searchParams.get("lang") || "it").slice(0, 2).toLowerCase();
  const ext = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : "webm";
  const file = () => new Blob([buf], { type });
  const t0 = Date.now();
  // ElevenLabs Scribe d'abord (si sa clé est là) : transcription fidèle, langue imposée, sans balises d'ambiance.
  const viaEleven = async (): Promise<string | null> => {
    const ask = async (model: string) => {
      const form = new FormData();
      form.append("file", file(), "audio." + ext);
      form.append("model_id", model);
      if (/^[a-z]{2}$/.test(lang)) form.append("language_code", lang);
      form.append("tag_audio_events", "false");
      form.append("diarize", "false");
      form.append("timestamps_granularity", "none");
      return await fetch("https://api.elevenlabs.io/v1/speech-to-text", { method: "POST", headers: { "xi-api-key": eleven }, body: form, signal: AbortSignal.timeout(30000) });
    };
    try {
      const model = env("ELEVENLABS_STT_MODEL", "scribe_v2");
      let r = await ask(model);
      if (!r.ok && r.status >= 400 && r.status < 500 && model !== "scribe_v1") { const t = await r.text(); if (/model/i.test(t)) { console.error("stt elevenlabs", model, r.status, t.slice(0, 200)); r = await ask("scribe_v1"); } else { console.error("stt elevenlabs", r.status, t.slice(0, 300)); return null; } }
      if (!r.ok) { console.error("stt elevenlabs", r.status, (await r.text()).slice(0, 300)); return null; }
      const j = await r.json().catch(() => ({}));
      return String(j.text || "").replace(/\s*\((?:[^)]{1,30})\)\s*/g, " ").replace(/\s+/g, " ").trim();
    } catch (e) { console.error("stt elevenlabs", String(e).slice(0, 120)); return null; }
  };
  // OpenAI : consigne neutre, sans contexte (qui poussait le modèle à compléter la phrase).
  const url = env("STT_URL", "https://api.openai.com/v1/audio/transcriptions"), main = env("STT_MODEL", "gpt-4o-transcribe");
  const viaOpenAI = async (model: string): Promise<string | null> => {
    if (!key) return null;
    const form = new FormData();
    form.append("file", file(), "audio." + ext);
    form.append("model", model);
    if (/^[a-z]{2}$/.test(lang)) form.append("language", lang);
    if (lang === "it" && /gpt-4o|whisper/.test(model)) form.append("prompt", "Trascrizione fedele in italiano, parola per parola.");
    else if (lang === "he" && /gpt-4o|whisper/.test(model)) form.append("prompt", "תמלול נאמן בעברית, מילה במילה.");
    else if (lang === "es" && /gpt-4o|whisper/.test(model)) form.append("prompt", "Transcripción fiel en español, palabra por palabra.");
    else if (lang === "fr" && /gpt-4o|whisper/.test(model)) form.append("prompt", "Transcription fidèle en français, mot à mot.");
    else if (lang === "en" && /gpt-4o|whisper/.test(model)) form.append("prompt", "Faithful transcription in English, word for word.");
    else if (lang === "de" && /gpt-4o|whisper/.test(model)) form.append("prompt", "Wortgetreue Transkription auf Deutsch, Wort für Wort.");
    else if (lang === "pt" && /gpt-4o|whisper/.test(model)) form.append("prompt", "Transcrição fiel em português do Brasil, palavra por palavra.");
    form.append("temperature", "0");
    form.append("response_format", "json");
    try {
      const r = await fetch(url, { method: "POST", headers: { authorization: "Bearer " + key }, body: form, signal: AbortSignal.timeout(30000) });
      if (!r.ok) { console.error("stt", model, r.status, (await r.text()).slice(0, 300)); return null; }
      const j = await r.json().catch(() => ({}));
      return String(j.text || "").trim();
    } catch (e) { console.error("stt", model, String(e).slice(0, 120)); return null; }
  };
  // Dans l'ordre : ElevenLabs, OpenAI, puis whisper-1 (qui suit strictement la langue) ; une traduction anglaise
  // ou une formule inventée sur du silence fait passer au suivant.
  const tries: [string, () => Promise<string | null>][] = [];
  if (eleven) tries.push([env("ELEVENLABS_STT_MODEL", "scribe_v2"), viaEleven]);
  if (key) tries.push([main, () => viaOpenAI(main)]);
  if (key && /api\.openai\.com/.test(url) && main !== "whisper-1") tries.push(["whisper-1", () => viaOpenAI("whisper-1")]);
  const odd = (t: string) => lang === "it" && !!t && (looksEnglish(t) || HALLU.test(t));
  const peak = Number(req.headers.get("x-peak"));
  let text: string | null = null, used2 = "", failed = 0;
  for (const [name, fn] of tries) {
    const t = await fn(); if (t === null) { failed++; continue; }
    if (odd(t)) { console.error("stt douteuse", JSON.stringify({ model: name, len: t.length, english: looksEnglish(t), secs, bytes: buf.byteLength, peak: Number.isFinite(peak) ? peak : null })); text = text ?? ""; continue; }
    text = t; used2 = name; break;
  }
  if (text === null) return fail(req, 502, "unavailable", "La transcription a échoué. Réessaie.");
  await addUsage(u.id, 0, 0, 0, secs);
  console.log("stt", JSON.stringify({ model: used2, ms: Date.now() - t0, secs, bytes: buf.byteLength }));
  return json(req, { text, model: used2, ms: Date.now() - t0 });
}
// Formules que les modèles inventent sur du silence, et phrases manifestement en anglais.
const HALLU = /^(sottotitoli|sottotitolato|grazie (per|a tutti)( la visione| l'attenzione)?\.?$|amara\.org|thank you\.?$|thanks for watching)/i;
function looksEnglish(t: string): boolean {
  const w = t.toLowerCase().replace(/[^a-z' ]+/g, " ").split(/\s+/).filter(Boolean);
  if (!w.length) return false;
  const en = new Set(["i", "you", "the", "is", "are", "don't", "dont", "know", "what", "it's", "this", "that", "and", "to", "of", "my", "your", "have", "do", "yes", "thank", "thanks", "okay", "so", "we", "they", "he", "she", "was", "can", "not", "be", "like", "just", "with", "for"]);
  const it = new Set(["il", "la", "lo", "le", "gli", "di", "che", "e", "è", "non", "un", "una", "per", "sono", "ho", "mi", "ti", "si", "ma", "con", "io", "tu", "lei", "noi", "voi", "anche", "molto", "bene", "grazie", "ciao", "sì", "no"]);
  const e = w.filter((x) => en.has(x)).length, i = w.filter((x) => it.has(x)).length;
  return e >= Math.max(1, Math.ceil(w.length * 0.34)) && e > i;
}

// ---------- /tts : voix naturelles ----------
const TTS_VOICES = new Set(["alloy", "ash", "ballad", "coral", "echo", "fable", "onyx", "nova", "sage", "shimmer", "verse", "marin", "cedar"]);
// Une seule clé OpenAI suffit pour le micro et les voix : STT_API_KEY ou OPENAI_API_KEY.
function sttKey(): string { return env("STT_API_KEY") || (!env("STT_URL") || /openai\.com/.test(env("STT_URL")) ? env("OPENAI_API_KEY") : ""); }
function ttsKey(): string {
  const stt = env("STT_API_KEY"), sttUrl = env("STT_URL");
  return env("TTS_API_KEY") || env("OPENAI_API_KEY") || (stt && (!sttUrl || /openai\.com/.test(sttUrl)) ? stt : "");
}
async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const audioHeaders = (req: Request, extra: Record<string, string> = {}) => ({ ...cors(req), "content-type": "audio/mpeg", "cache-control": "private, max-age=31536000", ...extra });
// ElevenLabs : voix italiennes natives. Chaque voix de l'app (nom OpenAI) correspond à une voix italienne de la bibliothèque
// ElevenLabs, trouvée une fois puis gardée (stockage « tts/el-voices-v1.json »). ELEVENLABS_VOICE_<NOM> force un choix.
const EL = "https://api.elevenlabs.io/v1";
const EL_ROLE: Record<string, { g: "female" | "male"; old?: boolean; k: number }> = {
  marin: { g: "female", k: 0 }, coral: { g: "female", k: 1 }, shimmer: { g: "female", k: 2 }, nova: { g: "female", k: 3 }, alloy: { g: "female", k: 3 },
  sage: { g: "female", old: true, k: 0 },
  cedar: { g: "male", k: 0 }, ash: { g: "male", k: 1 }, verse: { g: "male", k: 2 }, echo: { g: "male", k: 3 }, ballad: { g: "male", k: 3 }, fable: { g: "male", k: 2 },
  onyx: { g: "male", old: true, k: 0 },
};
const elKey = () => env("ELEVENLABS_API_KEY");
const elOn = () => !!elKey() && env("TTS_PROVIDER", "elevenlabs").toLowerCase() !== "openai";
let elMap: Record<string, string> | null = null, elMapAt = 0, elFailAt = 0, elWhy = "";
const EL_MAP_FILE = "tts/el-voices-v2.json";
// Voix de la bibliothèque ElevenLabs pour une langue : les plus utilisées, sans tarif majoré ni voix de personnage.
type ElV = { id: string; g: string; age: string; score: number; name: string; lang: string; accent?: string };
async function elShared(lang: string, g: string): Promise<ElV[]> {
  const out: ElV[] = [];
  try {
    const q = new URLSearchParams({ language: lang, gender: g, page_size: "100", sort: "usage_character_count_1y" });
    const r = await fetch(EL + "/shared-voices?" + q, { headers: { "xi-api-key": elKey() }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) { elWhy = "bibliothèque " + r.status + " " + (await r.text()).slice(0, 160); console.error("el shared", lang, g, elWhy); return out; }
    const vs = (await r.json()).voices || [];
    let dropped = 0;
    for (const v of vs) {
      const costly = (Number(v.rate) || 0) > 1 || (Number(v.fiat_rate) || 0) > 0;
      if (costly || /character|meditat|asmr|game|cartoon/i.test(String(v.use_case || "") + " " + String(v.descriptive || ""))) { dropped++; continue; }
      const bonus = /conversational|informative|educational|narrat/i.test(String(v.use_case || "")) ? 1.5 : 1;
      out.push({ id: v.voice_id, g, age: String(v.age || ""), score: (Number(v.usage_character_count_1y) || Number(v.cloned_by_count) || 1) * bonus, name: v.name, lang, accent: String(v.accent || "") + " " + String(v.locale || "") + " " + String(v.description || "").slice(0, 120) });
    }
    console.log("el shared", lang, g, JSON.stringify({ found: vs.length, kept: out.length, dropped }));
  } catch (e) { elWhy = "bibliothèque injoignable"; console.error("el shared", lang, g, String(e).slice(0, 120)); }
  return out;
}
async function elVoices(force = false): Promise<Record<string, string>> {
  if (elMap && !force && Date.now() - elMapAt < 6 * 3600e3) return elMap;
  if (!force && !elMap && Date.now() - elFailAt < 10 * 60e3) return {};
  if (!force) {
    try { const r = await fetch(SB + "/storage/v1/object/" + EL_MAP_FILE, { headers: svcHeaders() }); if (r.ok) { const j = await r.json(); if (j && j.marin && j.cedar) { elMap = j; elMapAt = Date.now(); return j; } } } catch { /* on cherche */ }
  }
  const pool: ElV[] = [];
  // 1. Les voix italiennes ou françaises déjà dans le compte (étiquetées comme telles, pas les voix anglaises multilingues).
  try {
    const r = await fetch(EL + "/voices", { headers: { "xi-api-key": elKey() }, signal: AbortSignal.timeout(10000) });
    if (r.ok) for (const v of ((await r.json()).voices || [])) {
      const l = v.labels || {}, acc = String(l.accent || ""), lg = String(l.language || "");
      const lang = lg === "it" || /ital|roman|milan|napol|sicil|tuscan|venet/i.test(acc) ? "it" : lg === "fr" || /fran|french|parisi/i.test(acc) ? "fr" : "";
      if (lang && v.category !== "premade") pool.push({ id: v.voice_id, g: String(l.gender || "").toLowerCase(), age: String(l.age || ""), score: 1e15, name: v.name, lang });
    } else console.error("el voices", r.status);
  } catch { /* rien */ }
  // 2. La bibliothèque : italien pour les personnages, français pour les explications.
  for (const [lang, g] of [["it", "female"], ["it", "male"], ["fr", "female"], ["fr", "male"]]) pool.push(...await elShared(lang, g));
  const map: Record<string, string> = {}, used = new Set<string>();
  const pick = (lang: string, g: string, old: boolean) => {
    const c = pool.filter((v) => v.lang === lang && v.g === g && !used.has(v.id)).sort((a, b) => b.score - a.score);
    const v = (old ? c.find((x) => /old/.test(x.age)) : c.find((x) => !/old/.test(x.age))) || c[0];
    if (v) used.add(v.id); return v ? v.id : "";
  };
  for (const name of ["marin", "cedar", "coral", "ash", "sage", "onyx", "shimmer", "verse", "nova", "echo"]) { const r = EL_ROLE[name]; const id = pick("it", r.g, !!r.old); if (id) map[name] = id; }
  map.alloy = map.nova || map.coral; map.ballad = map.echo || map.ash; map.fable = map.verse || map.cedar;
  const ff = pick("fr", "female", false), fm = pick("fr", "male", false); if (ff) map.fr_female = ff; if (fm) map.fr_male = fm;
  console.log("el voices", JSON.stringify({ pool: pool.length, it: pool.filter((v) => v.lang === "it").length, fr: pool.filter((v) => v.lang === "fr").length, mapped: Object.keys(map).length }));
  if (!map.marin || !map.cedar) { elFailAt = Date.now(); if (!elWhy) elWhy = "aucune voix italienne dans la bibliothèque (" + pool.length + " voix vues)"; console.error("el voices: échec", elWhy); return elMap || {}; }
  elMap = map; elMapAt = Date.now(); elWhy = "";
  try { await fetch(SB + "/storage/v1/object/" + EL_MAP_FILE, { method: "POST", headers: svcHeaders({ "content-type": "application/json", "x-upsert": "true" }), body: JSON.stringify(map) }); } catch { /* rien */ }
  return map;
}
// Hébreu et espagnol : voix natives de la bibliothèque (pour l'hébreu, seul le modèle eleven_v3 sait le parler).
// Sans voix native trouvée, les voix italiennes servent.
const LANG_VOICES: Record<string, { file: string; re: RegExp; prefer?: RegExp; avoid?: RegExp; api?: string }> = {
  he: { file: "tts/el-voices-he-v1.json", re: /hebrew|israel/i },
  // Français langue apprise (« fx ») : voix de France pour les personnages. Le français des explications (« fr ») garde ses voix.
  fx: { file: "tts/el-voices-fx-v1.json", api: "fr", re: /french|france|parisi/i, prefer: /france|parisi|standard|european|metropol/i, avoid: /canad|qu[eé]b|belg|swiss|suisse|africa|afric/i },
  // Anglais : les explications pour les élèves anglophones (voix américaines de préférence).
  en: { file: "tts/el-voices-en-v1.json", re: /americ|british|english|^us$|standard/i, prefer: /americ|standard|neutral|^us$/i, avoid: /scott|irish|indian|austral|southern/i },
  // Allemand : voix d'Allemagne (accent standard) ; portugais : voix du Brésil.
  de: { file: "tts/el-voices-de-v1.json", re: /german|germany|deutsch/i, prefer: /germany|standard|neutral|hochdeutsch|berlin/i, avoid: /austria|swiss|switzerland|bavaria|österr|schweiz/i },
  pt: { file: "tts/el-voices-pt-v1.json", re: /portugu|brazil|brasil/i, prefer: /brazil|brasil|paulist|carioca|brazilian/i, avoid: /portugal|european|lisbo|angola|mozamb/i },
  es: { file: "tts/el-voices-es-v1.json", re: /spanish|spain|castil|peninsular|madrid|andalu/i, prefer: /spain|castil|peninsular|madrid|european|iberian/i, avoid: /mexic|latin|argent|colomb|chile|venez|caribb|peru|cuba/i },
};
const lvMap: Record<string, Record<string, string> | null> = {}, lvAt: Record<string, number> = {}, lvFail: Record<string, number> = {};
async function elVoicesLang(lang: string, force = false): Promise<Record<string, string>> {
  const cfg = LANG_VOICES[lang]; if (!cfg) return {};
  const have = lvMap[lang];
  if (have && !force && Date.now() - (lvAt[lang] || 0) < 6 * 3600e3) return have;
  if (!force && !have && Date.now() - (lvFail[lang] || 0) < 10 * 60e3) return {};
  if (!force) {
    try { const r = await fetch(SB + "/storage/v1/object/" + cfg.file, { headers: svcHeaders() }); if (r.ok) { const j = await r.json(); if (j && j.marin && j.cedar) { lvMap[lang] = j; lvAt[lang] = Date.now(); return j; } } } catch { /* on cherche */ }
  }
  const pool: ElV[] = [];
  try {
    const r = await fetch(EL + "/voices", { headers: { "xi-api-key": elKey() }, signal: AbortSignal.timeout(10000) });
    if (r.ok) for (const v of ((await r.json()).voices || [])) {
      const l = v.labels || {};
      if ((l.language === (cfg.api || lang) || cfg.re.test(String(l.accent || ""))) && v.category !== "premade") pool.push({ id: v.voice_id, g: String(l.gender || "").toLowerCase(), age: String(l.age || ""), score: 1e15, name: v.name, lang });
    }
  } catch { /* rien */ }
  for (const g of ["female", "male"]) pool.push(...await elShared(cfg.api || lang, g));
  // Espagnol : accent d'Espagne de préférence.
  if (cfg.prefer || cfg.avoid) pool.forEach((v: ElV) => { const a = String(v.accent || "") + " " + v.name; if (cfg.prefer && cfg.prefer.test(a)) v.score *= 4; if (cfg.avoid && cfg.avoid.test(a)) v.score /= 4; });
  const map: Record<string, string> = {}, used = new Set<string>();
  const pick = (g: string, old: boolean) => {
    const c = pool.filter((v) => v.g === g && !used.has(v.id)).sort((a, b) => b.score - a.score);
    const v = (old ? c.find((x) => /old/.test(x.age)) : c.find((x) => !/old/.test(x.age))) || c[0] || pool.filter((x) => x.g === g).sort((a, b) => b.score - a.score)[0];
    if (v) used.add(v.id); return v ? v.id : "";
  };
  for (const name of ["marin", "cedar", "coral", "ash", "sage", "onyx", "shimmer", "verse", "nova", "echo"]) { const r = EL_ROLE[name]; const id = pick(r.g, !!r.old); if (id) map[name] = id; }
  map.alloy = map.nova || map.coral; map.ballad = map.echo || map.ash; map.fable = map.verse || map.cedar;
  console.log("el voices " + lang, JSON.stringify({ pool: pool.length, mapped: Object.keys(map).length }));
  if (!map.marin || !map.cedar) { lvFail[lang] = Date.now(); return have || {}; }
  lvMap[lang] = map; lvAt[lang] = Date.now();
  try { await fetch(SB + "/storage/v1/object/" + cfg.file, { method: "POST", headers: svcHeaders({ "content-type": "application/json", "x-upsert": "true" }), body: JSON.stringify(map) }); } catch { /* rien */ }
  return map;
}
const elVoicesHe = (force = false) => elVoicesLang("he", force);
async function elVoiceId(voice: string, lang = "it"): Promise<string> {
  const g = EL_ROLE[voice]?.g === "male" ? "male" : "female";
  if (LANG_VOICES[lang]) {
    const f = env("ELEVENLABS_VOICE_" + lang.toUpperCase() + "_" + voice.toUpperCase()); if (f) return f;
    const h = await elVoicesLang(lang); const id = h[voice] || h[g === "male" ? "cedar" : "marin"]; if (id) return id;
  }
  // Le français est dit par une voix française native (même sexe que le personnage), l'italien par une voix italienne.
  if (lang === "fr") { const f = env("ELEVENLABS_VOICE_FR_" + g.toUpperCase()); if (f) return f; const m = await elVoices(); if (m["fr_" + g]) return m["fr_" + g]; }
  const forced = env("ELEVENLABS_VOICE_" + voice.toUpperCase()); if (forced) return forced;
  const m = await elVoices(); return m[voice] || m[g === "male" ? "cedar" : "marin"] || "";
}
// Une voix de la bibliothèque doit parfois être ajoutée au compte avant d'être utilisée par l'API.
async function elAdd(id: string): Promise<boolean> {
  try {
    const q = new URLSearchParams({ voice_id: id, page_size: "1" });
    const r = await fetch(EL + "/shared-voices?" + q, { headers: { "xi-api-key": elKey() } }); if (!r.ok) return false;
    const v = ((await r.json()).voices || [])[0]; if (!v) return false;
    const a = await fetch(EL + "/voices/add/" + v.public_owner_id + "/" + id, { method: "POST", headers: { "xi-api-key": elKey(), "content-type": "application/json" }, body: JSON.stringify({ new_name: "IPP " + v.name }) });
    if (!a.ok) console.error("el add", a.status, (await a.text()).slice(0, 200));
    return a.ok;
  } catch { return false; }
}
async function elSpeak(text: string, voice: string, speed: number, lang: string, cache: boolean): Promise<{ res: Response | null; why: string; model: string; id: string }> {
  const id = await elVoiceId(voice, lang); if (!id) return { res: null, why: "no_voice " + elWhy, model: "", id: "" };
  // Phrases gardées en cache (leçons, dialogues, mode voiture) : le modèle le plus naturel. Conversation : le plus rapide.
  // L'hébreu n'existe que dans eleven_v3, qui n'accepte que trois valeurs de stabilité et pas de réglage de vitesse.
  const model = lang === "he" ? env("ELEVENLABS_TTS_MODEL_HE", "eleven_v3") : cache ? env("ELEVENLABS_TTS_MODEL", "eleven_multilingual_v2") : env("ELEVENLABS_TTS_MODEL_LIVE", "eleven_flash_v2_5");
  const v3 = /v3/.test(model);
  const code = lang === "fx" ? "fr" : lang;
  const body = JSON.stringify({ text, model_id: model, ...(/v2_5|v3/.test(model) && /^[a-z]{2}$/.test(code) ? { language_code: code } : {}),
    voice_settings: v3 ? { stability: 0.5, similarity_boost: 0.8 } : { stability: 0.45, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true, speed: Math.min(Math.max(speed, 0.7), 1.2) } });
  const go = () => fetch(EL + "/text-to-speech/" + id + "?output_format=mp3_44100_128", { method: "POST", headers: { "xi-api-key": elKey(), "content-type": "application/json", accept: "audio/mpeg" }, body, signal: AbortSignal.timeout(25000) });
  try {
    let r = await go();
    if (!r.ok && (r.status === 404 || r.status === 400)) { const t = await r.text(); if (/voice/i.test(t) && await elAdd(id)) r = await go(); else return { res: null, why: r.status + " " + t.slice(0, 200), model, id }; }
    if (!r.ok || !r.body) return { res: null, why: r.status + " " + (await r.text().catch(() => "")).slice(0, 200), model, id };
    return { res: r, why: "", model, id };
  } catch (e) { return { res: null, why: String(e).slice(0, 120), model, id }; }
}

async function tts(req: Request, u: User): Promise<Response> {
  const key = ttsKey();
  if (!key && !elOn()) return fail(req, 503, "not_configured", "Les voix naturelles ne sont pas configurées.");
  let b: any; try { b = await req.json(); } catch { return fail(req, 400, "input", "Requête illisible."); }
  const text = String(b && b.text || "").replace(/[\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return fail(req, 400, "input", "Texte vide.");
  if (text.length > 600) return fail(req, 413, "too_long", "Texte trop long pour une phrase.");
  const voice = TTS_VOICES.has(String(b.voice)) ? String(b.voice) : "coral";
  const instructions = String(b.instructions || "").replace(/[\u0000-\u001f]+/g, " ").trim().slice(0, 400);
  const speed = Math.min(Math.max(Number(b.speed) || 1, 0.7), 1.25);
  const lang = String(b.lang || (/^Tu es|^Lis /.test(instructions) ? "fr" : "it")).slice(0, 2).toLowerCase();
  const model = env("TTS_MODEL", "gpt-4o-mini-tts");
  // Phrases des leçons : même texte, même voix, même fichier pour tout le monde. Une phrase déjà produite ne coûte plus rien.
  const cache = !!b.cache;
  // Les phrases des leçons (en cache, partagées) gardent les voix ElevenLabs pour tous (sauf la production d'une phrase nouvelle en gratuit).
  // En conversation : ElevenLabs tant que les répliques du jour restent sous la part prévue par la formule (0 en gratuit), puis voix OpenAI.
  const elName = elOn(); // le nom du fichier en cache suit le service des voix configuré
  const pl = isOwner(u) ? null : await planOf(u);
  let useEl = elName && (!pl || pl.premium);
  if (useEl && !cache && pl && pl.billing) { const tl = talkLimits(pl); if (tl.el < 1e9 && await talkUsed(u.id) >= tl.el) useEl = false; }
  const name = cache ? "tts/" + (await sha256((elName ? ["el2", voice, speed, lang, text] : [model, voice, speed, instructions, text]).join("\u0001"))) + ".mp3" : "";
  if (cache) {
    try {
      const hit = await fetch(SB + "/storage/v1/object/" + name, { headers: svcHeaders() });
      if (hit.ok) return new Response(hit.body, { headers: audioHeaders(req, { "x-cache": "hit" }) });
    } catch { /* cache indisponible : on produit la voix */ }
  }
  if (!useEl && !key) return fail(req, 503, "unavailable", "Voix naturelle indisponible : la voix du téléphone prend le relais.");
  const lim = await limitsFor(u);
  const max = isOwner(u) ? int("OWNER_TTS_DAILY_CHARS", 100000) : lim.free ? int("FREE_TTS_DAILY_CHARS", 6000) : int("TTS_DAILY_CHARS", 25000);
  const okT = await restJSON("rpc/take_tts", { method: "POST", body: JSON.stringify({ p_user: u.id, p_day: today(), p_chars: text.length, p_max: max }) });
  if (okT !== true || lim.calls === 0) return fail(req, 429, "rate_limited", "Plafond de voix du jour atteint : la voix du téléphone prend le relais.");
  let up: Response | null = null, engine = "openai";
  if (useEl) {
    const r = await elSpeak(text, voice, speed, lang, cache);
    if (r.res) { up = r.res; engine = "elevenlabs"; }
    else console.error("tts elevenlabs", voice, r.model, r.why);
  }
  if (!up) {
    if (!key) return fail(req, 502, "unavailable", "Voix indisponible pour l'instant.");
    try {
      up = await fetch(env("TTS_URL", "https://api.openai.com/v1/audio/speech"), {
        method: "POST", headers: { authorization: "Bearer " + key, "content-type": "application/json" },
        body: JSON.stringify({ model, voice, input: text, response_format: "mp3", speed, ...(instructions ? { instructions } : {}) }),
      });
    } catch { return fail(req, 502, "unavailable", "Service de voix injoignable."); }
    if (!up.ok || !up.body) {
      console.error("tts", up.status, (await up.text().catch(() => "")).slice(0, 300));
      return fail(req, up.status === 429 ? 429 : 502, up.status === 429 ? "rate_limited" : "unavailable", "Voix indisponible pour l'instant.");
    }
  }
  if (!cache) return new Response(up.body, { headers: audioHeaders(req, { "x-engine": engine }) });
  const buf = new Uint8Array(await up.arrayBuffer());
  // La voix de secours (OpenAI) n'est pas gardée sous le nom ElevenLabs : la prochaine fois, ElevenLabs est réessayé.
  if (engine === "elevenlabs" || !elName) {
    try { await fetch(SB + "/storage/v1/object/" + name, { method: "POST", headers: svcHeaders({ "content-type": "audio/mpeg", "x-upsert": "true" }), body: buf }); }
    catch (e) { console.error("tts cache", e); }
  }
  return new Response(buf, { headers: audioHeaders(req, { "x-cache": "miss", "x-engine": engine }) });
}

// ---------- /news : dépêches ANSA par thème ----------
const ANSA = "https://www.ansa.it/";
export const NEWS_FEEDS: Record<string, string> = {
  une: "sito/notizie/topnews/topnews_rss.xml", monde: "sito/notizie/mondo/mondo_rss.xml", politique: "sito/notizie/politica/politica_rss.xml",
  economie: "sito/notizie/economia/economia_rss.xml", tech: "canale_tecnologia/notizie/tecnologia_rss.xml", sciences: "canale_scienza_tecnica/notizie/scienzaetecnica_rss.xml",
  culture: "sito/notizie/cultura/cultura_rss.xml", cinema: "sito/notizie/cultura/cinema/cinema_rss.xml", voyages: "canale_viaggi/notizie/viaggiart_rss.xml",
  gastronomie: "canale_terraegusto/notizie/terraegusto_rss.xml", sport: "sito/notizie/sport/sport_rss.xml", calcio: "sito/notizie/sport/calcio/calcio_rss.xml",
  sante: "canale_saluteebenessere/notizie/saluteebenessere_rss.xml", lifestyle: "canale_lifestyle/notizie/lifestyle_rss.xml", moteurs: "canale_motori/notizie/motori_rss.xml",
  rome: "lazio/notizie/lazio_rss.xml", milan: "lombardia/notizie/lombardia_rss.xml", naples: "campania/notizie/campania_rss.xml", toscane: "toscana/notizie/toscana_rss.xml",
};
// Hébreu : rubriques du site ynet (adresses complètes).
export const NEWS_FEEDS_HE: Record<string, string> = {
  une: "https://www.ynet.co.il/Integration/StoryRss1854.xml", actu: "https://www.ynet.co.il/Integration/StoryRss2.xml", economie: "https://www.ynet.co.il/Integration/StoryRss6.xml",
  tech: "https://www.ynet.co.il/Integration/StoryRss544.xml", conso: "https://www.ynet.co.il/Integration/StoryRss5363.xml", sante: "https://www.ynet.co.il/Integration/StoryRss1208.xml",
  sport: "https://www.ynet.co.il/Integration/StoryRss3.xml", culture: "https://www.ynet.co.il/Integration/StoryRss538.xml",
};
// Espagnol : rubriques d'El País (adresses complètes).
const EP = "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/";
export const NEWS_FEEDS_ES: Record<string, string> = {
  une: EP + "portada", monde: EP + "section/internacional/portada", espagne: EP + "section/espana/portada", economie: EP + "section/economia/portada",
  societe: EP + "section/sociedad/portada", tech: EP + "section/tecnologia/portada", sciences: EP + "section/ciencia/portada",
  planete: "https://feeds.elpais.com/mrss-s/list/ep/site/elpais.com/section/clima-y-medio-ambiente", culture: EP + "section/cultura/portada", sport: EP + "section/deportes/portada",
};
// Français (élèves anglophones et hispanophones) : les rubriques du Monde.
const LM = "https://www.lemonde.fr/";
export const NEWS_FEEDS_FR: Record<string, string> = {
  une: LM + "rss/une.xml", monde: LM + "international/rss_full.xml", politique: LM + "politique/rss_full.xml", economie: LM + "economie/rss_full.xml",
  societe: LM + "societe/rss_full.xml", planete: LM + "planete/rss_full.xml", sciences: LM + "sciences/rss_full.xml", tech: LM + "pixels/rss_full.xml",
  culture: LM + "culture/rss_full.xml", sport: LM + "sport/rss_full.xml",
};
// Anglais (élèves francophones et hispanophones) : les rubriques de NPR, la radio publique américaine.
const NPR = (n: number) => "https://feeds.npr.org/" + n + "/rss.xml";
export const NEWS_FEEDS_EN: Record<string, string> = {
  une: NPR(1002), monde: NPR(1004), usa: NPR(1003), politique: NPR(1014), economie: NPR(1006), sante: NPR(1128),
  sciences: NPR(1007), tech: NPR(1019), planete: NPR(1025), culture: NPR(1008), sport: NPR(1055),
};
// Allemand : les rubriques de tagesschau.de (ARD, service public allemand).
const TS = (p: string) => "https://www.tagesschau.de/" + p + "index~rss2.xml";
export const NEWS_FEEDS_DE: Record<string, string> = {
  une: TS(""), allemagne: TS("inland/"), politique: TS("inland/innenpolitik/"), monde: TS("ausland/"), europe: TS("ausland/europa/"),
  economie: TS("wirtschaft/"), sciences: TS("wissen/"), sante: TS("wissen/gesundheit/"),
};
// Portugais : les rubriques de l'Agência Brasil (EBC, agence publique de presse brésilienne).
const AB = (p: string) => "https://agenciabrasil.ebc.com.br/rss/" + p + "/feed.xml";
export const NEWS_FEEDS_PT: Record<string, string> = {
  une: "https://agenciabrasil.ebc.com.br/feed/ultimasnoticias/feed.xml", politique: AB("politica"), economie: AB("economia"), monde: AB("internacional"),
  societe: AB("geral"), education: AB("educacao"), sante: AB("saude"), culture: AB("cultura"), sport: AB("esportes"),
};
const FEEDS: Record<string, Record<string, string>> = { it: NEWS_FEEDS, he: NEWS_FEEDS_HE, es: NEWS_FEEDS_ES, fr: NEWS_FEEDS_FR, en: NEWS_FEEDS_EN, de: NEWS_FEEDS_DE, pt: NEWS_FEEDS_PT };
const unxml = (t: string) => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")
  .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/\s+/g, " ").trim();
const tag = (x: string, n: string) => { const m = x.match(new RegExp("<" + n + "[^>]*>([\\s\\S]*?)</" + n + ">", "i")); return m ? unxml(m[1]) : ""; };
async function feed(theme: string, lang = "it") {
  const path = (FEEDS[lang] || NEWS_FEEDS)[theme]; if (!path) return [];
  try {
    const r = await fetch(/^https:/.test(path) ? path : ANSA + path, { headers: { "user-agent": "Mozilla/5.0 (compatible; ItalianoPassoPasso/1.0; +https://github.com/gab728/Italiano-passo-passo)", accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { console.error("news", lang, theme, r.status); return []; }
    const xml = await r.text();
    const items = xml.split(/<item[\s>]/i).slice(1).map((x) => x.split(/<\/item>/i)[0]);
    const out = [];
    for (const x of items.slice(0, 12)) {
      const title = tag(x, "title").slice(0, 200), link = tag(x, "link").slice(0, 600), summary = tag(x, "description").slice(0, 600);
      if (!title || !/^https?:\/\//.test(link)) continue;
      const d = Date.parse(tag(x, "pubDate"));
      out.push({ id: (await sha256(link)).slice(0, 16), theme, title, summary, link, date: Number.isFinite(d) ? new Date(d).toISOString() : null });
    }
    return out;
  } catch (e) { console.error("news", lang, theme, String(e).slice(0, 120)); return []; }
}
async function news(req: Request): Promise<Response> {
  let b: any; try { b = await req.json(); } catch { return fail(req, 400, "input", "Requête illisible."); }
  const lang = b && FEEDS[b.lang] ? String(b.lang) : "it", feeds = FEEDS[lang];
  const themes = (Array.isArray(b && b.themes) ? b.themes : []).map(String).filter((t: string) => feeds[t]).slice(0, 8);
  if (!themes.length) return json(req, { items: [] });
  const lists = await Promise.all(themes.map((t: string) => feed(t, lang)));
  // Une même dépêche paraît dans plusieurs flux : on ne la garde qu'une fois (même adresse ou même titre).
  const seen = new Set<string>(), key = (t: string) => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9\u05d0-\u05ea]+/g, "").slice(0, 80);
  const items = lists.flat().filter((x: any) => { const k = key(x.title); if (seen.has(x.link) || seen.has(k)) return false; seen.add(x.link); seen.add(k); return true; });
  return json(req, { items, themes });
}

// ---------- Premium : abonnement Stripe (paiement sur le web) ----------
// Secrets : STRIPE_SECRET_KEY (clé secrète Stripe, sk_live_… ou sk_test_…) et STRIPE_WEBHOOK_SECRET (whsec_…, l'adresse du webhook
// est …/functions/v1/api/stripe). Sans STRIPE_SECRET_KEY, le payant dort : tout le monde a accès à tout, comme avant.
// Trois formules : gratuit, Premium, Expert. Facultatifs (prix en centimes) : PRICE_MONTHLY (999), PRICE_YEARLY (8999),
//   EXPERT_PRICE_MONTHLY (1999), EXPERT_PRICE_YEARLY (14999), CURRENCY (eur), TRIAL_DAYS (7), BILLING (off pour couper),
//   STRIPE_PRICE_PREMIUM_MONTHLY… STRIPE_PRICE_EXPERT_YEARLY (identifiants price_… si les prix sont créés dans Stripe).
// Conversation : on compte les caractères des répliques du prof (par jour) : FREE_TALK_CHARS (1500 ≈ 3 min), PREMIUM_TALK_CHARS
//   (10000 ≈ 20 min), EXPERT_TALK_CHARS (30000 ≈ 60 min), dont en voix ElevenLabs PREMIUM_EL_CHARS (5000) et EXPERT_EL_CHARS (15000),
//   puis voix OpenAI ; TALK_CHARS_PER_MIN (500) pour afficher des minutes.
//   FREE_DAILY_CALLS (40), FREE_TTS_DAILY_CHARS (6000), FREE_STT_DAILY_SECONDS (300).
// FREE_PLAN (off) : sans formule gratuite, un compte sans abonnement ne voit que l'offre (essai gratuit puis abonnement) ; « on » rouvre la formule gratuite.
// Le payant s'ouvre dès qu'un moyen de paiement est branché : Stripe (web) ou RevenueCat (App Store et Google Play).
const stripeOn = () => !!env("STRIPE_SECRET_KEY");
const storeOn = () => !!env("REVENUECAT_SECRET_KEY");
const billingOn = () => (stripeOn() || storeOn()) && !/^(off|false|0|non|no)$/i.test(env("BILLING", "on"));
type Tier = "free" | "premium" | "expert";
// store : d'où vient l'abonnement (stripe = web, app_store, play_store).
type Sub = { user_id: string; plan: string; tier?: string; status: string; trial_end?: string | null; period_end?: string | null; cancel_at_period_end?: boolean; trial_used?: boolean; customer?: string | null; subscription?: string | null; store?: string | null };
const STORE_RE = /^(app_store|play_store)$/;
const fromStore = (s: Sub | null) => !!s && STORE_RE.test(s.store || "");
async function subOf(uid: string): Promise<Sub | null> {
  try { const rows = await restJSON("subscriptions?user_id=eq." + uid + "&select=*"); return rows && rows[0] || null; } catch { return null; }
}
// Accès Premium : offert (fondateurs), essai, abonnement en cours, ou paiement en retard pendant que Stripe relance (3 jours de grâce).
const premiumSub = (s: Sub | null) => !!s && (s.status === "comp" ||
  (["trialing", "active", "past_due"].includes(s.status) && (!s.period_end || Date.parse(s.period_end) > Date.now() - 3 * 864e5)));
type Plan = { billing: boolean; premium: boolean; owner: boolean; sub: Sub | null; tier: Tier };
async function planOf(u: User): Promise<Plan> {
  const sub = await subOf(u.id), owner = isOwner(u), billing = billingOn();
  const paid = premiumSub(sub), tier: Tier = !billing || owner ? "expert" : paid ? (sub && sub.tier === "expert" ? "expert" : "premium") : "free";
  return { billing, owner, sub, premium: !billing || owner || paid, tier };
}
const prices = () => ({ monthly: int("PRICE_MONTHLY", 999), yearly: int("PRICE_YEARLY", 8999), currency: env("CURRENCY", "eur").toLowerCase(), trial_days: int("TRIAL_DAYS", 7),
  expert: { monthly: int("EXPERT_PRICE_MONTHLY", 1999), yearly: int("EXPERT_PRICE_YEARLY", 14999) } });
const priceOf = (tier: string, plan: string) => { const p = prices(); return tier === "expert" ? (plan === "monthly" ? p.expert.monthly : p.expert.yearly) : (plan === "monthly" ? p.monthly : p.yearly); };
// Conversation : caractères des répliques du prof par jour, et part dite par ElevenLabs. Sans paiement ouvert ou pour le propriétaire : sans limite.
const talkLimits = (p: Plan) => {
  const open = !p.billing || p.owner, t = p.tier;
  return { max: open ? 1e9 : t === "expert" ? int("EXPERT_TALK_CHARS", 30000) : t === "premium" ? int("PREMIUM_TALK_CHARS", 10000) : int("FREE_TALK_CHARS", 1500),
    el: open ? 1e9 : t === "expert" ? int("EXPERT_EL_CHARS", 15000) : t === "premium" ? int("PREMIUM_EL_CHARS", 5000) : 0 };
};
async function talkUsed(uid: string): Promise<number> {
  try { const rows = await restJSON("usage?user_id=eq." + uid + "&day=eq." + today() + "&select=talk_chars"); return Number(rows && rows[0] && rows[0].talk_chars) || 0; } catch { return 0; }
}
// Produit Stripe de chaque formule (créé une fois, gardé dans app_config, séparément en mode test et en mode réel).
async function stripeProduct(tier: string): Promise<string> {
  const k = "stripe_products_" + (env("STRIPE_SECRET_KEY").startsWith("sk_live") ? "live" : "test");
  const cur = (await config(k).catch(() => null)) || {};
  if (cur[tier]) return cur[tier];
  const pr = await stripe("products", { name: tier === "expert" ? "Expert" : "Premium", metadata: { tier } });
  await addConfig(k, { ...cur, [tier]: pr.id }, true);
  return pr.id;
}
async function priceParams(tier: string, plan: string): Promise<any> {
  const id = env("STRIPE_PRICE_" + tier.toUpperCase() + "_" + plan.toUpperCase()) || (tier === "premium" ? env(plan === "monthly" ? "STRIPE_PRICE_MONTHLY" : "STRIPE_PRICE_YEARLY") : "");
  if (id) return { price: id };
  return { price_data: { currency: prices().currency, unit_amount: priceOf(tier, plan), recurring: { interval: plan === "monthly" ? "month" : "year" }, product: await stripeProduct(tier) } };
}
// Appel à l'API Stripe (formulaire encodé, objets imbriqués « a[b][c] »).
function form(o: any, pre = "", out: string[] = []): string[] {
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    const key = pre ? pre + "[" + k + "]" : k;
    if (typeof v === "object") form(v, key, out); else out.push(encodeURIComponent(key) + "=" + encodeURIComponent(String(v)));
  }
  return out;
}
async function stripe(path: string, params?: any, method = params ? "POST" : "GET"): Promise<any> {
  const r = await fetch("https://api.stripe.com/v1/" + path, {
    method, headers: { authorization: "Bearer " + env("STRIPE_SECRET_KEY"), "content-type": "application/x-www-form-urlencoded", "stripe-version": env("STRIPE_API_VERSION", "2024-06-20") },
    body: params ? form(params).join("&") : undefined, signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("stripe", path, r.status, JSON.stringify(j).slice(0, 300)); throw new Error("stripe " + r.status + " " + (j.error && j.error.message || "")); }
  return j;
}
const iso = (t: any) => (typeof t === "number" && t > 0 ? new Date(t * 1000).toISOString() : null);
// Enregistre l'état d'un abonnement Stripe pour l'élève.
async function saveStripeSub(s: any, uidHint?: string): Promise<Sub | null> {
  let uid = (s.metadata && s.metadata.user_id) || uidHint || "";
  if (!uid && s.customer) { const rows = await restJSON("subscriptions?customer=eq." + encodeURIComponent(String(s.customer)) + "&select=user_id"); uid = rows && rows[0] && rows[0].user_id || ""; }
  if (!/^[0-9a-f-]{36}$/i.test(uid)) { console.error("stripe : abonnement sans élève", s.id); return null; }
  const old = await subOf(uid);
  if (old && old.status === "comp") return old; // un abonnement offert reste offert
  // Un abonnement pris dans l'app (App Store, Google Play) encore en cours n'est pas remplacé par un ancien abonnement web.
  if (fromStore(old) && premiumSub(old) && old!.status !== "canceled" && !["trialing", "active", "past_due"].includes(s.status)) return old;
  // Un ancien abonnement (par exemple payé deux fois dans deux onglets) ne remplace pas l'abonnement en cours.
  if (old && old.subscription && old.subscription !== s.id && premiumSub(old) && old.status !== "canceled" && !["trialing", "active", "past_due"].includes(s.status)) return old;
  const it = s.items && s.items.data && s.items.data[0] || {};
  const interval = it.price && it.price.recurring && it.price.recurring.interval || it.plan && it.plan.interval;
  const st = ["trialing", "active", "past_due", "canceled"].includes(s.status) ? s.status : s.status === "unpaid" || s.status === "incomplete_expired" ? "canceled" : "none";
  const tier = (s.metadata && s.metadata.tier) || (it.price && it.price.metadata && it.price.metadata.tier) || (old && old.tier) || "premium";
  const row: Sub = { user_id: uid, plan: interval === "year" ? "yearly" : "monthly", tier: tier === "expert" ? "expert" : "premium", status: st, trial_end: iso(s.trial_end), period_end: iso(s.current_period_end ?? it.current_period_end),
    cancel_at_period_end: !!s.cancel_at_period_end, trial_used: !!(old && old.trial_used) || !!s.trial_end || st !== "none", customer: String(s.customer || ""), subscription: s.id, store: "stripe" };
  try { await restJSON("subscriptions?on_conflict=user_id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }) }); }
  catch (e) { if (/23503|foreign key/i.test(String(e))) { console.error("stripe : compte supprimé", s.id); return null; } throw e; } // compte supprimé entre-temps : rien à garder
  return row;
}
// Résilie tous les abonnements Stripe en cours d'un élève (suppression du compte, retrait d'un membre). Rend false si Stripe ne répond pas.
async function cancelStripe(uid: string): Promise<boolean> {
  if (!env("STRIPE_SECRET_KEY")) return true;
  const sub = await subOf(uid); if (!sub || (!sub.customer && !(sub.subscription && !sub.subscription.startsWith("rc:")))) return true;
  try {
    let ids: string[] = [];
    if (sub.customer) { const l = await stripe("subscriptions?customer=" + encodeURIComponent(sub.customer) + "&status=all&limit=20").catch(() => ({ data: [] })); ids = (l.data || []).filter((x: any) => ["trialing", "active", "past_due", "unpaid", "incomplete", "paused"].includes(x.status)).map((x: any) => x.id); }
    if (sub.subscription && !sub.subscription.startsWith("rc:") && ["trialing", "active", "past_due"].includes(sub.status) && !ids.includes(sub.subscription)) ids.push(sub.subscription);
    for (const id of ids) await stripe("subscriptions/" + id, undefined, "DELETE");
    return true;
  } catch { return false; }
}
// Abonnement encore en cours chez Stripe pour ce client (évite de payer deux fois).
async function liveStripeSub(customer: string): Promise<any> {
  const l = await stripe("subscriptions?customer=" + encodeURIComponent(customer) + "&status=all&limit=20");
  return (l.data || []).find((x: any) => ["trialing", "active", "past_due"].includes(x.status)) || null;
}
// ---------- Abonnements dans les applications : App Store et Google Play, par RevenueCat ----------
// Secrets : REVENUECAT_SECRET_KEY (clé secrète de l'API v1, sk_…) et REVENUECAT_WEBHOOK_AUTH (valeur exacte de l'en-tête Authorization
// réglé dans le webhook RevenueCat, adresse …/functions/v1/api/revenuecat). Clés publiques, envoyées à l'app : REVENUECAT_IOS_KEY (appl_…)
// et REVENUECAT_ANDROID_KEY (goog_…). Droits RevenueCat : « premium » sur les 4 abonnements, « expert » sur les 2 abonnements Expert
// (autres noms : RC_PREMIUM, RC_EXPERT). L'identifiant RevenueCat de l'élève est son identifiant de compte.
async function rcSubscriber(uid: string): Promise<any> {
  const r = await fetch("https://api.revenuecat.com/v1/subscribers/" + encodeURIComponent(uid), {
    headers: { authorization: "Bearer " + env("REVENUECAT_SECRET_KEY"), "content-type": "application/json" }, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { console.error("revenuecat", r.status, JSON.stringify(j).slice(0, 200)); throw new Error("revenuecat " + r.status); }
  return j.subscriber || {};
}
// Relit chez RevenueCat les abonnements de l'élève et enregistre celui qui donne accès (Expert d'abord).
async function saveStoreSub(uid: string): Promise<Sub | null> {
  if (!/^[0-9a-f-]{36}$/i.test(uid)) return null;
  const s = await rcSubscriber(uid), now = Date.now();
  const live = (e: any) => !!e && (!e.expires_date || Date.parse(e.expires_date) > now || (!!e.grace_period_expires_date && Date.parse(e.grace_period_expires_date) > now));
  const E = s.entitlements || {}, ex = E[env("RC_EXPERT", "expert")], pr = E[env("RC_PREMIUM", "premium")];
  const ent = live(ex) ? ex : live(pr) ? pr : null, tier = ent && ent === ex ? "expert" : "premium";
  const old = await subOf(uid);
  if (old && old.status === "comp") return old;
  const write = async (row: Sub) => {
    try { await restJSON("subscriptions?on_conflict=user_id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ ...row, updated_at: new Date().toISOString() }) }); }
    catch (e) { if (/23503|foreign key/i.test(String(e))) return null; throw e; }
    return row;
  };
  if (!ent) {
    // Plus rien d'actif dans les stores : seul un abonnement venu des stores passe à « terminé » ; un abonnement web n'est pas touché.
    if (!fromStore(old) || old!.status === "canceled") return old;
    return await write({ ...old!, status: "canceled", cancel_at_period_end: false });
  }
  // Un abonnement web encore en cours garde la main (l'app empêche de payer deux fois).
  if (old && !fromStore(old) && old.subscription && !old.subscription.startsWith("rc:") && premiumSub(old) && old.status !== "canceled") return old;
  const product = String(ent.product_identifier || ""), sub = (s.subscriptions || {})[product] || {};
  const status = sub.period_type === "trial" ? "trialing" : sub.billing_issues_detected_at ? "past_due" : "active";
  return await write({ user_id: uid, plan: /year|annual|annuel|anual|p1y/i.test(product) ? "yearly" : "monthly", tier, status,
    trial_end: status === "trialing" ? ent.expires_date || null : null, period_end: ent.expires_date || sub.expires_date || null,
    cancel_at_period_end: !!sub.unsubscribe_detected_at, trial_used: true, customer: old && old.customer || null,
    subscription: "rc:" + product, store: STORE_RE.test(sub.store || "") ? sub.store : "app_store" });
}
// Webhook RevenueCat : achat, renouvellement, résiliation, problème de paiement, transfert… On relit l'élève concerné chez RevenueCat.
async function revenuecatHook(req: Request): Promise<Response> {
  const want = env("REVENUECAT_WEBHOOK_AUTH"), got = req.headers.get("authorization") || "";
  if (!want || !storeOn()) return fail(req, 503, "not_configured", "Webhook non configuré.");
  const same = got.length === want.length && [...got].reduce((d, c, i) => d | (c.charCodeAt(0) ^ want.charCodeAt(i)), 0) === 0;
  if (!same) return fail(req, 401, "signature", "Autorisation invalide.");
  let b: any; try { b = await req.json(); } catch { return fail(req, 400, "input", "Corps illisible."); }
  const ev = b && b.event || {};
  const ids = [ev.app_user_id, ev.original_app_user_id, ...(ev.transferred_to || []), ...(ev.transferred_from || []), ...(ev.aliases || [])]
    .map((x: any) => String(x || "")).filter((x: string) => /^[0-9a-f-]{36}$/i.test(x));
  try { for (const id of [...new Set(ids)]) await saveStoreSub(id); }
  catch (e) { console.error("revenuecat webhook", ev.type, e); return fail(req, 500, "server", "Erreur de traitement."); }
  return json(req, { received: true });
}
function statusOut(p: Plan, used = 0) {
  const s = p.sub, tl = talkLimits(p), per = int("TALK_CHARS_PER_MIN", 500);
  return { billing: p.billing, premium: p.premium, owner: p.owner, tier: p.tier, founder: !!s && s.status === "comp", plan: s ? s.plan : "free", status: s ? s.status : "none",
    trial_end: s && s.trial_end || null, period_end: s && s.period_end || null, cancel_at_period_end: !!(s && s.cancel_at_period_end), trial_used: !!(s && s.trial_used),
    manage: !!(s && s.customer) && !fromStore(s) && stripeOn(), store: s ? (fromStore(s) ? s.store : "stripe") : null, web_pay: stripeOn(), free_plan: /^(on|true|1|oui|yes)$/i.test(env("FREE_PLAN", "off")),
    product: s && s.subscription && s.subscription.startsWith("rc:") ? s.subscription.slice(3) : null,
    // Abonnements dans l'app : clés publiques RevenueCat (sans elles, l'app n'affiche pas de paiement).
    iap: { ios: env("REVENUECAT_IOS_KEY") || null, android: env("REVENUECAT_ANDROID_KEY") || null }, prices: prices(),
    free: { calls: int("FREE_DAILY_CALLS", 40), tts_chars: int("FREE_TTS_DAILY_CHARS", 6000), stt_seconds: int("FREE_STT_DAILY_SECONDS", 300) },
    // Conversation du jour : caractères des répliques du prof (comptés par le serveur), affichés en minutes.
    talk: { per_min: per, used, max: tl.max, el: tl.el, unlimited: tl.max >= 1e9,
      minutes: { free: Math.round(int("FREE_TALK_CHARS", 1500) / per), premium: Math.round(int("PREMIUM_TALK_CHARS", 10000) / per), expert: Math.round(int("EXPERT_TALK_CHARS", 30000) / per) },
      el_minutes: { premium: Math.round(int("PREMIUM_EL_CHARS", 5000) / per), expert: Math.round(int("EXPERT_EL_CHARS", 15000) / per) } } };
}
// Adresse de retour après le paiement : la page de l'app d'où vient la demande, jamais un autre site.
function backUrl(req: Request, given: unknown): string | null {
  const origin = req.headers.get("origin") || "";
  try {
    const u = new URL(String(given || ""));
    if (!/^https?:$/.test(u.protocol)) return null;
    if (origin && u.origin !== origin) return null;
    const allowed = env("ALLOWED_ORIGINS").split(",").map((s) => s.trim()).filter(Boolean);
    if (allowed.length && !allowed.includes(u.origin)) return null;
    u.search = ""; u.hash = ""; return u.toString();
  } catch { return null; }
}
async function billing(req: Request, u: User): Promise<Response> {
  let b: any; try { b = await req.json(); } catch { return fail(req, 400, "input", "Requête illisible."); }
  const act = b && b.action;
  let p = await planOf(u);
  if (act === "status") {
    // Abonnement Stripe dont la période est passée (webhook manqué) : on redemande son état.
    const s = p.sub;
    if (p.billing && s && s.subscription && s.status !== "comp" && s.status !== "canceled" && s.period_end && Date.parse(s.period_end) < Date.now()) {
      try {
        if (s.subscription.startsWith("rc:")) { if (storeOn()) await saveStoreSub(u.id); }
        else if (stripeOn()) await saveStripeSub(await stripe("subscriptions/" + s.subscription), u.id);
        p = await planOf(u);
      } catch { /* on garde l'état connu */ }
    }
    return json(req, statusOut(p, await talkUsed(u.id)));
  }
  if (!p.billing) return fail(req, 409, "billing_off", "Le paiement n'est pas encore ouvert : tout est accessible gratuitement.");
  // Application mobile, après un achat ou une restauration dans l'App Store / Google Play : on relit tout de suite chez RevenueCat.
  if (act === "store_sync") {
    if (!storeOn()) return fail(req, 409, "store_off", "Les abonnements dans l'app ne sont pas encore ouverts.");
    try { await saveStoreSub(u.id); } catch { return fail(req, 502, "unavailable", "L'App Store ou Google Play ne répond pas : réessaie dans un moment."); }
    return json(req, statusOut(await planOf(u), await talkUsed(u.id)));
  }
  if (!stripeOn()) return fail(req, 409, "web_pay_off", "Le paiement sur le web n'est pas ouvert : l'abonnement se prend dans l'application.");
  if (act === "checkout") {
    if (p.premium && p.sub && p.sub.status !== "canceled") return fail(req, 409, "already", "Tu as déjà un abonnement : change de formule depuis ton profil.");
    const back = backUrl(req, b.return_url); if (!back) return fail(req, 400, "input", "Adresse de retour invalide.");
    const plan = b.plan === "monthly" ? "monthly" : "yearly", tier = b.tier === "expert" ? "expert" : "premium", pr = prices();
    let customer = p.sub && p.sub.customer || "";
    if (customer) {
      // Client créé en mode test (ou supprimé dans Stripe) : on en crée un nouveau. Abonnement déjà en cours : on le récupère.
      try { const live = await liveStripeSub(customer); if (live) { await saveStripeSub(live, u.id); return fail(req, 409, "already", "Tu as déjà Premium."); } }
      catch (e) { if (/No such customer|resource_missing|404/.test(String(e))) customer = ""; else throw e; }
    }
    if (!customer) {
      const c = await stripe("customers", { email: u.email || undefined, metadata: { user_id: u.id } });
      customer = c.id;
      await restJSON("subscriptions?on_conflict=user_id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: u.id, customer, updated_at: new Date().toISOString() }) });
    }
    const ui = ["fr", "en", "es", "de", "pt"].includes(b.ui) ? b.ui : "auto";
    const trial = !(p.sub && p.sub.trial_used) && pr.trial_days > 0;
    const sess = await stripe("checkout/sessions", {
      mode: "subscription", customer, client_reference_id: u.id, locale: ui, allow_promotion_codes: "true",
      line_items: { 0: { quantity: 1, ...(await priceParams(tier, plan)) } },
      subscription_data: { metadata: { user_id: u.id, tier }, ...(trial ? { trial_period_days: pr.trial_days } : {}) },
      metadata: { user_id: u.id, tier },
      success_url: back + "?billing=ok&session_id={CHECKOUT_SESSION_ID}", cancel_url: back + "?billing=cancel",
    });
    return json(req, { url: sess.url });
  }
  // Changer de formule (Premium ↔ Expert) en gardant l'abonnement : Stripe calcule la différence au prorata.
  if (act === "change") {
    const tier = b.tier === "expert" ? "expert" : "premium", s = p.sub;
    if (!s || !s.subscription || !["trialing", "active", "past_due"].includes(s.status)) return fail(req, 404, "no_subscription", "Aucun abonnement à changer.");
    if (fromStore(s) || s.subscription.startsWith("rc:")) return fail(req, 409, "store", "Cet abonnement se change dans l'App Store ou Google Play.");
    if ((s.tier || "premium") === tier) return json(req, statusOut(p, await talkUsed(u.id)));
    const cur = await stripe("subscriptions/" + s.subscription), item = cur.items && cur.items.data && cur.items.data[0];
    if (!item) return fail(req, 502, "unavailable", "Abonnement illisible.");
    const plan = (item.price && item.price.recurring && item.price.recurring.interval) === "year" ? "yearly" : "monthly";
    const up = tier === "expert";
    const ns = await stripe("subscriptions/" + s.subscription, { items: { 0: { id: item.id, ...(await priceParams(tier, plan)) } }, metadata: { user_id: u.id, tier }, proration_behavior: up ? "always_invoice" : "create_prorations", cancel_at_period_end: "false" });
    await saveStripeSub(ns, u.id);
    return json(req, statusOut(await planOf(u), await talkUsed(u.id)));
  }
  if (act === "portal") {
    const back = backUrl(req, b.return_url); if (!back) return fail(req, 400, "input", "Adresse de retour invalide.");
    if (!p.sub || !p.sub.customer) return fail(req, 404, "no_subscription", "Aucun abonnement à gérer.");
    if (fromStore(p.sub) && premiumSub(p.sub)) return fail(req, 409, "store", "Cet abonnement se gère dans l'App Store ou Google Play.");
    const s = await stripe("billing_portal/sessions", { customer: p.sub.customer, return_url: back + "?billing=portal" });
    return json(req, { url: s.url });
  }
  if (act === "sync") {
    // Retour de la page de paiement : on lit tout de suite l'abonnement, sans attendre le webhook.
    const id = String(b.session_id || "");
    if (/^cs_[A-Za-z0-9_]+$/.test(id)) {
      const sess = await stripe("checkout/sessions/" + id + "?expand[]=subscription");
      if (sess.client_reference_id === u.id && sess.subscription) await saveStripeSub(typeof sess.subscription === "string" ? await stripe("subscriptions/" + sess.subscription) : sess.subscription, u.id);
    } else if (p.sub && p.sub.subscription) await saveStripeSub(await stripe("subscriptions/" + p.sub.subscription), u.id);
    return json(req, statusOut(await planOf(u), await talkUsed(u.id)));
  }
  return fail(req, 400, "input", "Action inconnue.");
}
// Webhook Stripe : signature vérifiée (en-tête Stripe-Signature, HMAC-SHA256 du corps avec STRIPE_WEBHOOK_SECRET).
async function stripeHook(req: Request): Promise<Response> {
  const secret = env("STRIPE_WEBHOOK_SECRET"), raw = await req.text();
  if (!secret || !env("STRIPE_SECRET_KEY")) return fail(req, 503, "not_configured", "Webhook non configuré.");
  const sig = req.headers.get("stripe-signature") || "";
  const t = (sig.match(/(?:^|,)t=(\d+)/) || [])[1], v1 = [...sig.matchAll(/(?:^|,)v1=([0-9a-f]+)/g)].map((m) => m[1]);
  if (!t || !v1.length || Math.abs(Date.now() / 1000 - +t) > 600) return fail(req, 400, "signature", "Signature invalide.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(t + "." + raw)))].map((x) => x.toString(16).padStart(2, "0")).join("");
  if (!v1.some((x) => x.length === mac.length && [...x].reduce((d, c, i) => d | (c.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0)) return fail(req, 400, "signature", "Signature invalide.");
  let ev: any; try { ev = JSON.parse(raw); } catch { return fail(req, 400, "input", "Corps illisible."); }
  try {
    const o = ev.data && ev.data.object || {};
    if (ev.type === "checkout.session.completed" && o.subscription) await saveStripeSub(await stripe("subscriptions/" + o.subscription), o.client_reference_id || (o.metadata && o.metadata.user_id));
    else if (/^customer\.subscription\.(created|updated|deleted|trial_will_end|paused|resumed)$/.test(ev.type)) await saveStripeSub(o.id ? await stripe("subscriptions/" + o.id).catch(() => o) : o);
  } catch (e) { console.error("webhook", ev.type, e); return fail(req, 500, "server", "Erreur de traitement."); }
  return json(req, { received: true });
}

// ---------- Rappels : notifications push ----------
async function config(key: string): Promise<any> {
  const rows = await restJSON("app_config?key=eq." + key + "&select=value"); return rows && rows[0] ? rows[0].value : null;
}
async function addConfig(key: string, value: unknown, replace = false) {
  await restJSON("app_config?on_conflict=key", { method: "POST", headers: { prefer: (replace ? "resolution=merge-duplicates" : "resolution=ignore-duplicates") + ",return=minimal" }, body: JSON.stringify({ key, value, updated_at: new Date().toISOString() }) });
}
let vapidKeys: Vapid | null = null;
async function vapid(): Promise<Vapid> {
  if (vapidKeys) return vapidKeys;
  let v = await config("vapid");
  if (!v || !v.publicKey) { await addConfig("vapid", await newVapid()); v = await config("vapid"); } // deux créations simultanées : la première gagne
  if (!v || !v.publicKey) throw new Error("vapid");
  return (vapidKeys = v);
}
// L'adresse et le jeton que la base utilise pour réveiller la fonction toutes les 15 minutes (voir la migration).
let cronSeen = false;
async function ensureCron() {
  if (cronSeen) return;
  try {
    const url = SB + "/functions/v1/api/push", c = await config("cron");
    if (!c || c.url !== url || !c.token) await addConfig("cron", { url, token: (c && c.token) || [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, "0")).join("") }, true);
    cronSeen = true;
  } catch (e) { console.error("cron", e); }
}
// Services de notifications connus (Chrome/Android, Firefox, Safari/iPhone, Edge/Windows) : jamais une autre adresse.
const pushHostOk = (e: unknown) => {
  try { const u = new URL(String(e || "")); if (u.protocol !== "https:" || String(e).length > 990) return false;
    const h = u.hostname; return /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)$/.test(h) || /\.(push\.apple\.com|notify\.windows\.com)$/.test(h)
      || (!!env("PUSH_TEST_HOST") && h === env("PUSH_TEST_HOST")); } catch { return false; }
};
const pushSubject = () => env("PUSH_SUBJECT") || "mailto:" + (owners()[0] || "contact@example.com");
const REM_COLS = "user_id,enabled,hour,tz,ui,course,name,last_day,streak,paused,sent_day,sent,test_day,test_n,created_at,word,next";
const validTz = (tz: unknown) => { try { new Intl.DateTimeFormat("en", { timeZone: String(tz) }); return /^[A-Za-z_+\-/0-9]{1,60}$/.test(String(tz)); } catch { return false; } };
async function remOf(uid: string): Promise<Rem | null> { const rows = await restJSON("reminders?user_id=eq." + uid + "&select=" + REM_COLS); return rows && rows[0] || null; }
async function setRem(uid: string, patch: Json) {
  await restJSON("reminders?on_conflict=user_id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ user_id: uid, ...patch, updated_at: new Date().toISOString() }) });
}
async function sendTo(uid: string, msg: unknown): Promise<number> {
  const subs = await restJSON("push_subs?user_id=eq." + uid + "&select=endpoint,p256dh,auth") || [];
  const v = await vapid(); let ok = 0;
  for (const s of subs) {
    const st = await sendPush(s, msg, v, pushSubject());
    if (st >= 200 && st < 300) ok++;
    else if (st === 404 || st === 410) await rest("push_subs?endpoint=eq." + encodeURIComponent(s.endpoint), { method: "DELETE" }); // téléphone désabonné
    else console.error("push", st, new URL(s.endpoint).host);
  }
  return ok;
}
async function push(req: Request, u: User): Promise<Response> {
  let b: any; try { b = await req.json(); } catch { return fail(req, 400, "input", "Requête illisible."); }
  const act = b && b.action;
  if (act === "key") return json(req, { key: (await vapid()).publicKey });
  // État envoyé par l'app à l'ouverture et après chaque séance : de quoi choisir le bon rappel.
  const state = (x: any): Json => {
    const o: Json = {};
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(x.last || ""))) o.last_day = x.last;
    if (Number.isFinite(+x.streak)) o.streak = Math.max(0, Math.min(100000, Math.floor(+x.streak)));
    if (validTz(x.tz)) o.tz = String(x.tz);
    if (["fr", "en", "es", "de", "pt"].includes(x.ui)) o.ui = x.ui;
    if (/^[a-z]{2}$/.test(String(x.course || ""))) o.course = x.course;
    if (typeof x.name === "string") o.name = x.name.replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 60);
    if (Number.isInteger(x.hour) && x.hour >= 0 && x.hour <= 23) o.hour = x.hour;
    // Un mot déjà appris (cité dans un rappel : « Tu te souviens de « ciao » ? ») et le titre de la prochaine leçon.
    const clean = (v: unknown, n: number) => typeof v === "string" ? v.replace(/[\u0000-\u001f<>|]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "";
    if (Array.isArray(x.word) && clean(x.word[0], 50) && clean(x.word[1], 60)) o.word = clean(x.word[0], 50) + "|" + clean(x.word[1], 60);
    else if (x.word === null) o.word = null;
    if (typeof x.next === "string") o.next = clean(x.next, 90) || null;
    return o;
  };
  if (act === "subscribe") {
    const s = b.sub || {}, k = s.keys || {};
    if (!pushHostOk(s.endpoint) || !/^[A-Za-z0-9_-]{80,100}$/.test(String(k.p256dh || "")) || !/^[A-Za-z0-9_-]{16,40}$/.test(String(k.auth || "")))
      return fail(req, 400, "input", "Abonnement aux notifications invalide.");
    // Cinq téléphones au plus : les plus anciens laissent la place.
    const mine = await restJSON("push_subs?user_id=eq." + u.id + "&select=endpoint,created_at&order=created_at.asc") || [];
    for (const old of mine.filter((x: any) => x.endpoint !== s.endpoint).slice(0, Math.max(0, mine.length - 4))) await rest("push_subs?endpoint=eq." + encodeURIComponent(old.endpoint), { method: "DELETE" });
    await restJSON("push_subs?on_conflict=endpoint", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ endpoint: s.endpoint, user_id: u.id, p256dh: k.p256dh, auth: k.auth }) });
    await setRem(u.id, { ...state(b), enabled: true, paused: false });
    return json(req, { ok: true });
  }
  if (act === "unsubscribe") {
    if (b.endpoint) await rest("push_subs?endpoint=eq." + encodeURIComponent(String(b.endpoint)) + "&user_id=eq." + u.id, { method: "DELETE" });
    const left = await restJSON("push_subs?user_id=eq." + u.id + "&select=endpoint") || [];
    if (!left.length || b.all) { await setRem(u.id, { enabled: false }); if (b.all) await rest("push_subs?user_id=eq." + u.id, { method: "DELETE" }); }
    return json(req, { ok: true });
  }
  if (act === "state") {
    const o = state(b), old = await remOf(u.id);
    if (!old && !Object.keys(o).length) return json(req, { ok: true });
    if (old && old.paused && o.last_day && (!old.last_day || String(o.last_day) > old.last_day)) o.paused = false; // il est revenu : les rappels reprennent
    await setRem(u.id, o);
    return json(req, { ok: true, enabled: old ? old.enabled : false });
  }
  // Application mobile : les rappels des prochains jours, à programmer sur le téléphone.
  if (act === "upcoming") {
    const o = state(b) as any, hour = Number.isInteger(+b.hour) && +b.hour >= 0 && +b.hour <= 23 ? +b.hour : 19;
    const r: Rem = { enabled: true, hour, tz: o.tz || "Europe/Paris", ui: o.ui || "fr", course: o.course || "it", name: o.name || null,
      last_day: o.last_day || null, streak: o.streak || 0, paused: false, sent: "", word: o.word || null, next: o.next || null };
    return json(req, { items: upcoming(r, 31), test: message("test", r) });
  }
  if (act === "get") {
    const r = await remOf(u.id), subs = await restJSON("push_subs?user_id=eq." + u.id + "&select=endpoint") || [];
    return json(req, { enabled: !!(r && r.enabled), hour: r ? r.hour : 19, devices: subs.length, endpoints: subs.map((s: any) => s.endpoint) });
  }
  if (act === "test") {
    const r = await remOf(u.id) as any; if (!r) return fail(req, 404, "no_device", "Aucun téléphone abonné.");
    const d = today(), tn = r.test_day === d ? (r.test_n || 0) : 0;
    if (tn >= 3) return fail(req, 429, "rate_limited", "Trois essais par jour au plus : le prochain demain.");
    await setRem(u.id, { test_day: d, test_n: tn + 1 });
    const n = await sendTo(u.id, { ...message("test", r), tag: "ipp-test", url: "./" });
    return n ? json(req, { ok: true, sent: n }) : fail(req, 502, "push_failed", "Le rappel n'a pas pu être envoyé.");
  }
  return fail(req, 400, "input", "Action inconnue.");
}
// Toutes les 15 minutes : les rappels de l'heure, pour chaque élève selon son fuseau.
async function pushRun(req: Request): Promise<Response> {
  const c = await config("cron").catch(() => null), tok = req.headers.get("x-cron") || "";
  const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, ch, i) => d | (ch.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
  if (!c || !c.token || !same(tok, String(c.token))) return fail(req, 403, "forbidden", "Jeton invalide.");
  // Lecture par pages de 1000 (plafond de la base par requête).
  const all = async (q: string) => { const out: any[] = []; for (let o = 0; o < 100000; o += 1000) { const page = await restJSON(q + "&limit=1000&offset=" + o) || []; out.push(...page); if (page.length < 1000) break; } return out; };
  const rems: Rem[] = await all("reminders?enabled=eq.true&select=" + REM_COLS + "&order=user_id.asc");
  const has = new Set((await all("push_subs?select=user_id&order=endpoint.asc")).map((d) => d.user_id));
  const trials = new Map((await all("subscriptions?status=eq.trialing&select=user_id,trial_end,cancel_at_period_end&order=user_id.asc")).map((x) => [x.user_id, x]));
  let sent = 0, checked = 0;
  const now = new Date();
  for (const r of rems) {
    if (!has.has((r as any).user_id)) continue;
    checked++;
    let plan: { trialing?: boolean; trial_end?: string | null } = {};
    const sub: any = trials.get((r as any).user_id);
    if (sub && !sub.cancel_at_period_end) plan = { trialing: true, trial_end: sub.trial_end };
    const kind = pick(r, plan, now); if (!kind) continue;
    const t = localNow(r.tz, now), doy = Math.floor(Date.parse(t.day) / 864e5);
    const m = message(kind, r, { variant: doy });
    const n = await sendTo((r as any).user_id, { ...m, tag: "ipp-" + kind, url: kind === "trial" ? "./?go=premium" : "./?go=lesson", kind });
    const prev = r.sent_day === t.day ? r.sent.split(",").filter(Boolean) : [];
    await setRem((r as any).user_id, { sent_day: t.day, sent: prev.concat(kind).join(","), ...(kind === "last" ? { paused: true } : {}) });
    if (n) sent++;
  }
  return json(req, { ok: true, checked, sent });
}

// Chiffres TikTok, Instagram et App Store déposés par noe-ads après chaque relevé (identité signée par GitHub, voir cockpit.ts).
async function cockpitRecu(req: Request): Promise<Response> {
  if (!await venuDeNoeAds((req.headers.get("authorization") || "").replace(/^Bearer\s+/i, ""))) return fail(req, 401, "signature", "Expéditeur inconnu.");
  const t = await req.text();
  if (t.length > 1500000) return fail(req, 413, "too_long", "Envoi trop lourd.");
  let b: any; try { b = JSON.parse(t); } catch { return fail(req, 400, "input", "Corps illisible."); }
  if (!b || typeof b !== "object" || Array.isArray(b)) return fail(req, 400, "input", "Corps inattendu.");
  await addConfig("cockpit_externe", { ...b, recu: new Date().toISOString() }, true);
  return json(req, { ok: true });
}

// ---------- Routage ----------
export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return fail(req, 405, "input", "Méthode non autorisée.");
  if (!SB || !SERVICE) return fail(req, 503, "not_configured", "Serveur incomplet : SUPABASE_URL ou la clé serveur manquent.");
  const route = new URL(req.url).pathname.replace(/\/+$/, "").split("/").pop();
  try {
    // Sans connexion : le webhook Stripe et le réveil des rappels par la base (chacun vérifie sa signature ou son jeton).
    if (route === "stripe") return await stripeHook(req);
    if (route === "revenuecat") return await revenuecatHook(req);
    if (route === "push" && req.headers.get("x-cron")) return await pushRun(req);
    if (route === "cockpit") return await cockpitRecu(req);
    const u = await getUser(req);
    if (!u) return fail(req, 401, "not_signed_in", "Connecte-toi pour continuer.");
    // Membres : le propriétaire, les invités et, si les inscriptions sont ouvertes, toute personne à l'adresse confirmée.
    const prof = await profile(u.id);
    const open = !/^(false|0|no|non)$/i.test(env("OPEN_SIGNUP", "true"));
    if (isOwner(u) || (open && u.confirmed)) {
      if (!prof || !prof.invited) await restJSON(prof ? "profiles?user_id=eq." + u.id : "profiles", prof
        ? { method: "PATCH", body: JSON.stringify({ invited: true }) }
        : { method: "POST", body: JSON.stringify({ user_id: u.id, email: u.email, invited: true }) });
    } else if (!prof || !prof.invited) {
      if (!owners().length) return fail(req, 403, "no_owner", "Le serveur ne connaît pas encore le propriétaire de l'app : ajoute le secret OWNER_EMAIL (ton adresse e-mail) dans Supabase, Edge Functions, Secrets.");
      if (u.email && owners().includes(u.email) && !u.confirmed) return fail(req, 403, "not_invited", "Ton adresse n'est pas confirmée dans Supabase : dans Authentication, Users, confirme ton compte.");
      return fail(req, 403, "not_invited", "Ce compte (" + (u.email || "?") + ") n'est ni invité ni le propriétaire déclaré dans OWNER_EMAIL.");
    }
    if (route === "claude") return await claude(req, u);
    if (route === "admin") return await admin(req, u);
    if (route === "stt") return await stt(req, u);
    if (route === "tts") return await tts(req, u);
    if (route === "news") return await news(req);
    if (route === "billing") return await billing(req, u);
    if (route === "push") { ensureCron(); return await push(req, u); }
    return fail(req, 404, "input", "Adresse inconnue.");
  } catch (e) {
    console.error(e);
    return fail(req, 500, "server", "Erreur du serveur. Réessaie dans un moment.");
  }
}

Deno.serve(handle);
