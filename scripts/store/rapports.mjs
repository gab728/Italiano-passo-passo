// Demande à Apple de produire les rapports Analytics de l'app (téléchargements par pays et par source). À faire une seule fois.
// Ce dépôt est public : n'afficher ici aucun chiffre. Les rapports sont lus par noe-ads, qui est privé.
import crypto from "node:crypto";
const APP = "6837946015", API = "https://api.appstoreconnect.apple.com";
const { ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 } = process.env;
const b64u = (b) => Buffer.from(b).toString("base64url");
const jwt = () => {
  const now = Math.floor(Date.now() / 1000);
  const x = b64u(JSON.stringify({ alg: "ES256", kid: ASC_KEY_ID, typ: "JWT" })) + "." + b64u(JSON.stringify({ iss: ASC_ISSUER_ID, iat: now, exp: now + 900, aud: "appstoreconnect-v1" }));
  return x + "." + b64u(crypto.sign("sha256", Buffer.from(x), { key: ASC_KEY_P8, dsaEncoding: "ieee-p1363" }));
};
async function api(method, path, body) {
  const r = await fetch(API + path, { method, headers: { Authorization: "Bearer " + jwt(), "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j, err: (j.errors || []).map((e) => e.code + " : " + e.detail).join(" | ") };
}
const note = (t) => console.log("::notice title=Rapports Apple::" + t);
const liste = async () => {
  const r = await api("GET", `/v1/apps/${APP}/analyticsReportRequests?limit=50`);
  if (!r.ok) { note(`lecture refusée (${r.status}) ${r.err}`); process.exit(1); }
  return r.j.data.map((x) => x.attributes.accessType + (x.attributes.stoppedDueToInactivity ? " (arrêté)" : ""));
};
const avant = await liste();
note("déjà demandés : " + (avant.join(", ") || "aucun"));
let rate = false;
for (const accessType of ["ONGOING", "ONE_TIME_SNAPSHOT"]) {
  if (avant.includes(accessType)) continue;
  const r = await api("POST", "/v1/analyticsReportRequests", { data: { type: "analyticsReportRequests", attributes: { accessType }, relationships: { app: { data: { type: "apps", id: APP } } } } });
  note(`${accessType} : ` + (r.ok ? "demandé" : `refusé (${r.status}) ${r.err}`));
  rate ||= !r.ok;
}
note("après : " + ((await liste()).join(", ") || "aucun"));
process.exit(rate ? 1 : 0);
