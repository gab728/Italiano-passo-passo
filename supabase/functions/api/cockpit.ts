// Cockpit du propriétaire : tout ce que l'app sait de son usage, rassemblé en une réponse. Lecture seule.
// Seuls des compteurs sortent de la progression : ni les réponses, ni les erreurs, ni les souvenirs des conversations.

export type Lire = (chemin: string) => Promise<any>;
const nombre = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const texte = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "");

// La base rend 1 000 lignes au plus par demande : on tourne les pages.
async function tout(lire: Lire, chemin: string, pas = 1000, max = 100000): Promise<any[]> {
  const out: any[] = [];
  while (out.length < max) {
    const r = await lire(chemin + "&limit=" + pas + "&offset=" + out.length) || [];
    out.push(...r);
    if (r.length < pas) break;
  }
  return out;
}

// Résumé d'une progression (le document « S » de l'app, voir web/js/app.js).
export function resumer(json: string) {
  let s: any; try { s = JSON.parse(json); } catch { return null; }
  if (!s || typeof s !== "object") return null;
  const jours = (o: any) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter(([k, v]) => /^\d{4,6}$/.test(k) && nombre(v) > 0).map(([k, v]) => [k, nombre(v)]));
  const faites: Record<string, number | null> = {}, entamees: string[] = [];
  for (const [k, v] of Object.entries<any>(s)) {
    if (!/^\d+$/.test(k) && !k.startsWith("L.")) continue;
    if (!v || typeof v !== "object") continue;
    if (v.done) faites[k] = v.best == null ? null : Math.round(nombre(v.best)); else if (nombre(v.i) > 0) entamees.push(k);
  }
  const ob = s.ob && typeof s.ob === "object" ? s.ob : {};
  return {
    cours: texte(s.course, 4) || "it", ui: texte(s.ui, 4) || null,
    objectif: nombre(ob.goal) || null, raisons: Array.isArray(ob.why) ? ob.why.filter((x: unknown) => typeof x === "string").map((x: string) => x.slice(0, 30)).slice(0, 5) : [],
    jours: jours(s.d), // jour (depuis 1970) : réponses données, toutes langues
    langues: Object.fromEntries(Object.entries<any>(s.dl && typeof s.dl === "object" ? s.dl : {}).map(([c, o]) => [c.slice(0, 4), Object.values(jours(o)).reduce((a, b) => a + b, 0)])),
    faites, entamees, mots: Object.keys(s.v && typeof s.v === "object" ? s.v : {}).length,
    sujets: Object.values<any>(s.cv && typeof s.cv === "object" ? s.cv : {}).filter(Boolean).length,
  };
}

export async function cockpit(lire: Lire, o: { owners: string[]; prix: unknown; externe: unknown; revenuecat: unknown }) {
  const depuis = new Date(Date.now() - 90 * 864e5).toISOString();
  const facultatif = (p: Promise<any[]>) => p.catch((e) => { console.error("cockpit", e); return null; });
  const [profils, abos, usage, rappels, telephones, activite] = await Promise.all([
    tout(lire, "profiles?select=user_id,email,name,created_at&order=user_id.asc"),
    facultatif(tout(lire, "subscriptions?select=user_id,plan,tier,status,store,trial_end,period_end,cancel_at_period_end,trial_used,updated_at&order=user_id.asc")),
    facultatif(tout(lire, "usage?day=gte." + depuis.slice(0, 10) + "&select=user_id,day,calls,stt_seconds,tts_chars,talk_chars&order=day.asc,user_id.asc")),
    facultatif(tout(lire, "reminders?select=user_id,enabled,paused,hour,tz,ui&order=user_id.asc")),
    facultatif(tout(lire, "push_subs?select=user_id,endpoint&order=endpoint.asc")),
    facultatif(tout(lire, "activity?created_at=gte." + depuis + "&kind=eq.lesson&select=user_id,data,created_at,id&order=id.desc", 1000, 5000)),
  ]);
  // Les progressions sont lourdes : par petites pages, résumées au fur et à mesure.
  const prog = new Map<string, any>();
  for (let n = 0; ; n += 40) {
    const r = await lire("progress?select=user_id,json,updated_at&order=user_id.asc&limit=40&offset=" + n) || [];
    for (const x of r) prog.set(x.user_id, { ...(resumer(x.json) || {}), vu: x.updated_at });
    if (r.length < 40) break;
  }
  const par = (rows: any[] | null) => { const m = new Map<string, any[]>(); for (const r of rows || []) m.set(r.user_id, (m.get(r.user_id) || []).concat([r])); return m; };
  const A = par(abos), U = par(usage), R = par(rappels), T = par(telephones), L = par(activite);
  const sans = ({ user_id: _, ...x }: any) => x;
  return {
    le: new Date().toISOString(), prix: o.prix, externe: o.externe, revenuecat: o.revenuecat,
    manque: Object.entries({ abonnements: abos, usage, rappels, telephones, activite }).filter(([, v]) => v === null).map(([k]) => k),
    eleves: profils.map((p: any) => ({
      id: p.user_id, prenom: p.name || "", email: p.email || "", inscrit: p.created_at, moi: o.owners.includes(String(p.email || "").toLowerCase()),
      prog: prog.get(p.user_id) || null,
      abo: A.has(p.user_id) ? sans(A.get(p.user_id)![0]) : null,
      usage: (U.get(p.user_id) || []).map((r) => [r.day, nombre(r.calls), nombre(r.stt_seconds), nombre(r.tts_chars), nombre(r.talk_chars)]),
      rappel: R.has(p.user_id) ? sans(R.get(p.user_id)![0]) : null,
      telephones: (T.get(p.user_id) || []).length,
      lecons: (L.get(p.user_id) || []).map((r) => [r.created_at, texte(r.data && r.data.t, 120), r.data && r.data.pct != null ? nombre(r.data.pct) : null]),
    })),
  };
}

// Chiffres d'ensemble et courbes de RevenueCat. Il faut une clé secrète de l'API v2, en lecture seule : « charts_metrics:overview:read »,
// « charts_metrics:charts:read » et « project_configuration:projects:read ». Une courbe refusée n'empêche ni les autres ni les chiffres.
const COURBES = ["revenue", "mrr", "trials", "actives", "customers_new"];
// Une valeur par jour. RevenueCat rend soit { cohort, measure, value }, soit [instant, mesure 0, mesure 1…] : on garde la première mesure.
export function lireCourbe(j: any): [string, number][] {
  const out: [string, number][] = [];
  for (const v of Array.isArray(j && j.values) ? j.values : []) {
    const t = Array.isArray(v) ? v[0] : v && v.cohort, n = Array.isArray(v) ? v[1] : v && v.value;
    if (!Array.isArray(v) && nombre(v && v.measure) !== 0) continue;
    if (typeof t === "number" && t > 1e9 && typeof n === "number" && Number.isFinite(n)) out.push([new Date(t * 1000).toISOString().slice(0, 10), n]);
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
let rcCache: { t: number; v: unknown } | null = null;
export async function revenuecatV2(cle: string, projet: string, monnaie = "eur"): Promise<unknown> {
  if (!cle) return null;
  if (rcCache && Date.now() - rcCache.t < 10 * 60e3) return rcCache.v;
  const va = async (p: string) => {
    const r = await fetch("https://api.revenuecat.com/v2/" + p, { headers: { authorization: "Bearer " + cle }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) throw new Error("revenuecat " + r.status);
    return await r.json();
  };
  try {
    const id = projet || (await va("projects")).items?.[0]?.id;
    const base = "projects/" + encodeURIComponent(id), M = "currency=" + monnaie.toUpperCase(), jour = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
    const [ens, ...courbes] = await Promise.all([va(base + "/metrics/overview?" + M),
      ...COURBES.map((c) => va(base + "/charts/" + c + "?resolution=0&start_date=" + jour(89) + "&end_date=" + jour(0) + "&" + M).then(lireCourbe).catch((e) => { console.error("revenuecat", c, e); return null; }))]);
    const m = ens.metrics || [];
    const v = { ok: true, courbes: Object.fromEntries(COURBES.map((c, i) => [c, courbes[i]])), chiffres: m.map((x: any) => ({ id: texte(x.id, 60), nom: texte(x.name, 80), valeur: nombre(x.value), unite: texte(x.unit, 10), periode: texte(x.period, 10) })) };
    rcCache = { t: Date.now(), v };
    return v;
  } catch (e) { console.error("revenuecat v2", e); return { ok: false, pourquoi: String(e).slice(0, 80) }; }
}

// ---------- Chiffres venus de noe-ads (TikTok, Instagram, App Store) ----------
// Aucun mot de passe partagé : GitHub signe lui-même l'identité du passage (jeton OIDC), et seule la branche main de noe-ads est admise.
const EMETTEUR = "https://token.actions.githubusercontent.com";
export const ADMIS = { aud: "noe-cockpit", repository_id: "1508397650", ref: "refs/heads/main" };
const octets = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const lireB64 = (s: string) => JSON.parse(new TextDecoder().decode(octets(s)));
export async function venuDeNoeAds(jeton: string): Promise<boolean> {
  try {
    const [h, p, sig, trop] = jeton.split(".");
    if (!h || !p || !sig || trop !== undefined) return false;
    const tete = lireB64(h), c = lireB64(p), t = Date.now() / 1000;
    if (tete.alg !== "RS256" || c.iss !== EMETTEUR || c.aud !== ADMIS.aud || String(c.repository_id) !== ADMIS.repository_id || c.ref !== ADMIS.ref) return false;
    if (!(c.exp > t - 30) || (c.nbf && c.nbf > t + 60)) return false;
    const r = await fetch(EMETTEUR + "/.well-known/jwks", { signal: AbortSignal.timeout(10000) });
    const k = ((await r.json()).keys || []).find((x: any) => x.kid === tete.kid && x.kty === "RSA");
    if (!k) return false;
    const cle = await crypto.subtle.importKey("jwk", { kty: "RSA", n: k.n, e: k.e }, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cle, octets(sig), new TextEncoder().encode(h + "." + p));
  } catch { return false; }
}
