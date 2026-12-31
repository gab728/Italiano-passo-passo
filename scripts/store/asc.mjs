// Prépare (et, avec SUBMIT=1, soumet) une nouvelle version App Store par l'API App Store Connect :
// version, textes de la fiche (store/fiche-app-store.md), nouveautés, captures de la langue ajoutée, build, envoi en vérification.
//   ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (contenu de la clé), VERSION (ex. 1.0.1), BUILD (numéro de build), SUBMIT (1 pour soumettre)
//   node scripts/store/asc.mjs
import crypto from "node:crypto";
import fs from "node:fs";

const APP = "6837946015", API = "https://api.appstoreconnect.apple.com";
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8, VERSION = "1.0.1", BUILD = "", SUBMIT = "", REPLACE = "" } = process.env;
const submit = SUBMIT === "1" || SUBMIT === "true", replace = REPLACE === "1" || REPLACE === "true";
if (!ASC_KEY_ID || !ASC_ISSUER_ID || !ASC_KEY_P8) throw new Error("clé App Store Connect manquante");

const b64u = (b) => Buffer.from(b).toString("base64url");
const jwt = () => {
  const h = b64u(JSON.stringify({ alg: "ES256", kid: ASC_KEY_ID, typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const p = b64u(JSON.stringify({ iss: ASC_ISSUER_ID, iat: now, exp: now + 1000, aud: "appstoreconnect-v1" }));
  const s = crypto.sign("sha256", Buffer.from(h + "." + p), { key: ASC_KEY_P8, dsaEncoding: "ieee-p1363" });
  return h + "." + p + "." + b64u(s);
};
async function api(method, path, body) {
  const r = await fetch(path.startsWith("http") ? path : API + path, {
    method, headers: { Authorization: "Bearer " + jwt(), "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  if (!r.ok) throw new Error(method + " " + path + " → " + r.status + " " + t.slice(0, 1500));
  return t ? JSON.parse(t) : {};
}
const log = (...a) => console.log(...a);

// --- Textes de la fiche ---
const md = fs.readFileSync("store/fiche-app-store.md", "utf8");
const SECTIONS = { "Français": "fr-FR", "English (U.S.)": "en-US", "Español (España)": "es-ES", "Deutsch": "de-DE", "Português (Brasil)": "pt-BR" };
const LABELS = [[/^(Sous-titre|Subtitle|Subtítulo|Untertitel)/, "subtitle"], [/^(Texte promotionnel|Promotional text|Texto promocional|Werbetext)/, "promotionalText"],
  [/^(Mots-clés|Keywords|Palabras clave|Palavras-chave|Schlüsselwörter)/, "keywords"], [/^(Description|Descripción|Descrição|Beschreibung)/, "description"], [/^Name/, "name"]];
const fiche = {};
for (const part of md.split(/^## /m).slice(1)) {
  const title = part.split("\n")[0].trim(), loc = SECTIONS[title];
  if (!loc) continue;
  const f = (fiche[loc] = {});
  const body = part.split(/^---$/m)[0];
  for (const m of body.matchAll(/^\*\*([^*]+)\*\*[^:\n]*:([^\n]*)\n([\s\S]*?)(?=^\*\*|$(?![\s\S]))/gm)) {
    const lab = LABELS.find(([re]) => re.test(m[1].trim()));
    if (lab) f[lab[1]] = (m[2].trim() ? m[2].trim() : m[3].trim());
  }
}
const WHATS_NEW_BY_VERSION = {
  "1.0.3": {
    "fr-FR": "Nouveau : le cours de portugais du Brésil, du débutant au C1, avec ses personnages et ses conversations à voix haute. L'app est aussi disponible en portugais. Corrections et améliorations.",
    "en-US": "New: a Brazilian Portuguese course, from beginner to C1, with its own characters and spoken conversations. The app is now also available in Portuguese. Fixes and improvements.",
    "es-ES": "Novedad: curso de portugués de Brasil, de principiante a C1, con sus propios personajes y conversaciones en voz alta. La app ya está disponible también en portugués. Correcciones y mejoras.",
    "de-DE": "Neu: ein Kurs für brasilianisches Portugiesisch, von den Grundlagen bis C1, mit eigenen Figuren und Gesprächen zum Sprechen. Die App gibt es jetzt auch auf Portugiesisch. Fehlerbehebungen und Verbesserungen.",
    "pt-BR": "Novidade: o NOE agora está em português! Aprenda italiano, inglês, espanhol, francês, alemão ou hebraico com personagens que respondem em voz alta. Correções e melhorias.",
  },
  "1.0.2": {
    "fr-FR": "Ton prof peut maintenant te faire signe chaque jour, à l'heure qui te va : un petit mot sympa, un mot à réviser ou ta prochaine leçon, et rien si tu as déjà pratiqué. Corrections et améliorations.",
    "en-US": "Your teacher can now give you a nudge every day, at the time that suits you: a friendly note, a word to review or your next lesson, and nothing if you've already practiced. Fixes and improvements.",
    "es-ES": "Tu profesora ya puede avisarte cada día, a la hora que prefieras: un mensaje simpático, una palabra para repasar o tu próxima lección, y nada si ya has practicado. Correcciones y mejoras.",
    "de-DE": "Deine Lehrerin erinnert dich jetzt jeden Tag zu deiner Wunschzeit: mit einer netten Nachricht, einem Wort zum Wiederholen oder deiner nächsten Lektion – und gar nicht, wenn du schon geübt hast. Fehlerbehebungen und Verbesserungen.",
  },
};
const WHATS_NEW_101 = {
  "fr-FR": "Nouveau : le cours d'allemand, du débutant au C1, avec ses personnages et ses conversations à voix haute. L'app est aussi disponible en allemand. Corrections et améliorations.",
  "en-US": "New: a German course, from beginner to C1, with its own characters and spoken conversations. The app is now also available in German. Fixes and improvements.",
  "es-ES": "Novedad: curso de alemán, de principiante a C1, con sus propios personajes y conversaciones en voz alta. La app ya está disponible también en alemán. Correcciones y mejoras.",
  "de-DE": "Neu: NOE gibt es jetzt auf Deutsch – lerne Italienisch, Englisch, Spanisch, Französisch oder Hebräisch mit Figuren, die dir laut antworten. Fehlerbehebungen und Verbesserungen.",
};
const WHATS_NEW = WHATS_NEW_BY_VERSION[VERSION] || WHATS_NEW_101;
for (const [loc, f] of Object.entries(fiche)) {
  for (const k of ["subtitle", "promotionalText", "keywords", "description"]) if (!f[k]) throw new Error("fiche " + loc + " : " + k + " manquant");
  if (f.keywords.length > 100) throw new Error("fiche " + loc + " : mots-clés trop longs (" + f.keywords.length + ")");
  if (f.subtitle.length > 30) throw new Error("fiche " + loc + " : sous-titre trop long");
  if (f.promotionalText.length > 170) throw new Error("fiche " + loc + " : texte promotionnel trop long");
  if (f.description.length > 4000) throw new Error("fiche " + loc + " : description trop longue");
  log("fiche " + loc + " : sous-titre « " + f.subtitle + " », " + f.keywords.length + " car. de mots-clés, description " + f.description.length + " car." + (f.name ? ", nom « " + f.name + " »" : ""));
}

// --- Version ---
const vs = (await api("GET", `/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=20`)).data;
log("versions : " + vs.map((v) => v.attributes.versionString + " " + v.attributes.appStoreState).join(", "));
let ver = vs.find((v) => v.attributes.versionString === VERSION);
if (!ver) {
  ver = (await api("POST", "/v1/appStoreVersions", { data: { type: "appStoreVersions",
    attributes: { platform: "IOS", versionString: VERSION, releaseType: "AFTER_APPROVAL" },
    relationships: { app: { data: { type: "apps", id: APP } } } } })).data;
  log("version " + VERSION + " créée");
}
const vid = ver.id;
// Version en attente de vérification : avec REPLACE=1, on retire l'envoi (pour changer de build), puis on reprend.
if (replace && ["WAITING_FOR_REVIEW", "READY_FOR_REVIEW"].includes(ver.attributes.appStoreState)) {
  const subs = (await api("GET", `/v1/reviewSubmissions?filter[app]=${APP}&filter[platform]=IOS&limit=20`)).data
    .filter((x) => ["WAITING_FOR_REVIEW", "READY_FOR_REVIEW"].includes(x.attributes.state));
  for (const x of subs) await api("PATCH", `/v1/reviewSubmissions/${x.id}`, { data: { type: "reviewSubmissions", id: x.id, attributes: { canceled: true } } });
  log("envoi en vérification retiré (" + subs.length + ")");
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    ver = (await api("GET", `/v1/appStoreVersions/${vid}`)).data;
    if (!["WAITING_FOR_REVIEW", "READY_FOR_REVIEW"].includes(ver.attributes.appStoreState)) break;
  }
}
const editable = ["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY"].includes(ver.attributes.appStoreState || "PREPARE_FOR_SUBMISSION");
log("version " + VERSION + " : " + (ver.attributes.appStoreState || "nouvelle") + (editable ? "" : " (non modifiable)"));
if (!editable) process.exit(0);
if (ver.attributes.releaseType !== "AFTER_APPROVAL" && ver.attributes.releaseType)
  await api("PATCH", `/v1/appStoreVersions/${vid}`, { data: { type: "appStoreVersions", id: vid, attributes: { releaseType: "AFTER_APPROVAL" } } });

// --- Textes par langue ---
const locs = (await api("GET", `/v1/appStoreVersions/${vid}/appStoreVersionLocalizations?limit=50`)).data;
log("langues de la version : " + locs.map((l) => l.attributes.locale).join(", "));
const byLoc = Object.fromEntries(locs.map((l) => [l.attributes.locale, l]));
const ref = byLoc["en-US"] || locs[0];
for (const [loc, f] of Object.entries(fiche)) {
  const want = { description: f.description, keywords: f.keywords, promotionalText: f.promotionalText, whatsNew: WHATS_NEW[loc] };
  const cur = byLoc[loc];
  if (!cur) {
    const urls = ref ? { supportUrl: ref.attributes.supportUrl, marketingUrl: ref.attributes.marketingUrl } : {};
    byLoc[loc] = (await api("POST", "/v1/appStoreVersionLocalizations", { data: { type: "appStoreVersionLocalizations",
      attributes: { locale: loc, ...want, ...urls }, relationships: { appStoreVersion: { data: { type: "appStoreVersions", id: vid } } } } })).data;
    log(loc + " : langue ajoutée à la version");
  } else {
    const diff = Object.fromEntries(Object.entries(want).filter(([k, v]) => (cur.attributes[k] || "").trim() !== v.trim()));
    if (Object.keys(diff).length) await api("PATCH", `/v1/appStoreVersionLocalizations/${cur.id}`, { data: { type: "appStoreVersionLocalizations", id: cur.id, attributes: diff } });
    log(loc + " : " + (Object.keys(diff).length ? "mis à jour (" + Object.keys(diff).join(", ") + ")" : "déjà à jour"));
  }
}

// --- Nom et sous-titre (fiche de l'app) ---
const infos = (await api("GET", `/v1/apps/${APP}/appInfos`)).data;
const info = infos.find((i) => !/READY_FOR_DISTRIBUTION|READY_FOR_SALE/.test(i.attributes.state || i.attributes.appStoreState || "")) || infos[0];
const ilocs = (await api("GET", `/v1/appInfos/${info.id}/appInfoLocalizations?limit=50`)).data;
const ibyLoc = Object.fromEntries(ilocs.map((l) => [l.attributes.locale, l]));
const iref = ibyLoc["en-US"] || ilocs[0];
for (const [loc, f] of Object.entries(fiche)) {
  const cur = ibyLoc[loc];
  if (!cur) {
    await api("POST", "/v1/appInfoLocalizations", { data: { type: "appInfoLocalizations",
      attributes: { locale: loc, name: f.name, subtitle: f.subtitle, privacyPolicyUrl: iref && iref.attributes.privacyPolicyUrl },
      relationships: { appInfo: { data: { type: "appInfos", id: info.id } } } } });
    log(loc + " : nom « " + f.name + " » et sous-titre ajoutés");
  } else {
    const attrs = {};
    if ((cur.attributes.subtitle || "") !== f.subtitle) attrs.subtitle = f.subtitle;
    if (f.name && cur.attributes.name !== f.name) attrs.name = f.name;
    if (!cur.attributes.privacyPolicyUrl && iref && iref.attributes.privacyPolicyUrl) attrs.privacyPolicyUrl = iref.attributes.privacyPolicyUrl;
    if (Object.keys(attrs).length) await api("PATCH", `/v1/appInfoLocalizations/${cur.id}`, { data: { type: "appInfoLocalizations", id: cur.id, attributes: attrs } });
    log(loc + " : fiche de l'app " + (Object.keys(attrs).length ? "mise à jour (" + Object.keys(attrs).join(", ") + ")" : "déjà à jour") + " — nom « " + (attrs.name || cur.attributes.name) + " »");
  }
}

// --- Captures des langues qui n'en ont pas ---
const refSets = (await api("GET", `/v1/appStoreVersionLocalizations/${(byLoc["fr-FR"] || ref).id}/appScreenshotSets`)).data;
const dtype = (refSets.find((s) => /IPHONE/.test(s.attributes.screenshotDisplayType)) || {}).attributes?.screenshotDisplayType || "APP_IPHONE_67";
for (const loc of Object.keys(fiche)) {
  const short = loc.slice(0, 2), files = [1, 2, 3, 4, 5].map((n) => `store/screenshots/iphone-${short}-${n}.jpg`).filter((p) => fs.existsSync(p));
  if (!files.length) continue;
  const sets = (await api("GET", `/v1/appStoreVersionLocalizations/${byLoc[loc].id}/appScreenshotSets`)).data;
  let set = sets.find((s) => s.attributes.screenshotDisplayType === dtype);
  if (set) {
    const have = (await api("GET", `/v1/appScreenshotSets/${set.id}/appScreenshots`)).data;
    if (have.length) { log(loc + " : " + have.length + " captures déjà là"); continue; }
  } else {
    set = (await api("POST", "/v1/appScreenshotSets", { data: { type: "appScreenshotSets", attributes: { screenshotDisplayType: dtype },
      relationships: { appStoreVersionLocalization: { data: { type: "appStoreVersionLocalizations", id: byLoc[loc].id } } } } })).data;
  }
  for (const p of files) {
    const buf = fs.readFileSync(p), name = p.split("/").pop();
    const shot = (await api("POST", "/v1/appScreenshots", { data: { type: "appScreenshots", attributes: { fileName: name, fileSize: buf.length },
      relationships: { appScreenshotSet: { data: { type: "appScreenshotSets", id: set.id } } } } })).data;
    for (const op of shot.attributes.uploadOperations) {
      const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
      const r = await fetch(op.url, { method: op.method, headers, body: buf.subarray(op.offset, op.offset + op.length) });
      if (!r.ok) throw new Error("envoi de " + name + " : " + r.status);
    }
    await api("PATCH", `/v1/appScreenshots/${shot.id}`, { data: { type: "appScreenshots", id: shot.id,
      attributes: { uploaded: true, sourceFileChecksum: crypto.createHash("md5").update(buf).digest("hex") } } });
    log(loc + " : capture " + name + " envoyée (" + dtype + ")");
  }
  for (let i = 0; i < 30; i++) {
    const st = (await api("GET", `/v1/appScreenshotSets/${set.id}/appScreenshots`)).data.map((s) => s.attributes.assetDeliveryState && s.attributes.assetDeliveryState.state);
    if (st.every((s) => s === "COMPLETE")) { log(loc + " : captures traitées par Apple"); break; }
    if (st.some((s) => s === "FAILED")) throw new Error(loc + " : capture refusée par Apple");
    await new Promise((r) => setTimeout(r, 5000));
  }
}

// --- Build ---
const bq = `/v1/builds?filter[app]=${APP}&filter[preReleaseVersion.version]=${VERSION}&sort=-uploadedDate&limit=20` + (BUILD ? `&filter[version]=${BUILD}` : "");
// Après l'envoi sur TestFlight, Apple met plusieurs minutes à traiter le build : on l'attend au lieu d'échouer
// (30 min s'il est en traitement, 10 min si le build demandé n'apparaît pas encore dans la liste).
const WAIT = 30e3, t0 = Date.now();
let all, builds;
for (;;) {
  all = (await api("GET", bq)).data;
  log("builds " + VERSION + " envoyés : " + (all.map((b) => b.attributes.version + " " + b.attributes.processingState).join(", ") || "aucun"));
  builds = all.filter((b) => b.attributes.processingState === "VALID" && !b.attributes.expired);
  const max = all.some((b) => b.attributes.processingState === "PROCESSING") ? 30 * 60e3 : BUILD && !all.length ? 10 * 60e3 : 0;
  if (builds.length || Date.now() - t0 >= max) break;
  log("build pas encore prêt chez Apple, nouvel essai dans 30 s");
  await new Promise((r) => setTimeout(r, WAIT));
}
log("builds " + VERSION + " valides : " + builds.map((b) => b.attributes.version).join(", "));
if (!builds.length) throw new Error("aucun build " + VERSION + (BUILD ? " (" + BUILD + ")" : "") + " prêt");
const build = builds[0];
if (build.attributes.usesNonExemptEncryption == null)
  await api("PATCH", `/v1/builds/${build.id}`, { data: { type: "builds", id: build.id, attributes: { usesNonExemptEncryption: false } } });
await api("PATCH", `/v1/appStoreVersions/${vid}/relationships/build`, { data: { type: "builds", id: build.id } });
log("build " + build.attributes.version + " associé à la version " + VERSION);

// --- Envoi en vérification ---
if (!submit) { log("Prêt. Relancer avec SUBMIT=1 pour envoyer en vérification."); process.exit(0); }
const open = (await api("GET", `/v1/reviewSubmissions?filter[app]=${APP}&filter[platform]=IOS&limit=20`)).data
  .find((s) => ["READY_FOR_REVIEW"].includes(s.attributes.state));
const sub = open || (await api("POST", "/v1/reviewSubmissions", { data: { type: "reviewSubmissions", attributes: { platform: "IOS" },
  relationships: { app: { data: { type: "apps", id: APP } } } } })).data;
const items = (await api("GET", `/v1/reviewSubmissions/${sub.id}/items`)).data;
if (!items.length) await api("POST", "/v1/reviewSubmissionItems", { data: { type: "reviewSubmissionItems",
  relationships: { reviewSubmission: { data: { type: "reviewSubmissions", id: sub.id } }, appStoreVersion: { data: { type: "appStoreVersions", id: vid } } } } });
await api("PATCH", `/v1/reviewSubmissions/${sub.id}`, { data: { type: "reviewSubmissions", id: sub.id, attributes: { submitted: true } } });
log("Version " + VERSION + " (build " + build.attributes.version + ") envoyée en vérification à Apple ; publication automatique après validation.");
