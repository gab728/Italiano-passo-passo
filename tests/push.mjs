// Rappels : quel message, quel jour, dans quelle langue (fonctions de supabase/functions/api/push.ts).
//   node --experimental-strip-types --no-warnings tests/push.mjs
import { pick, upcoming, message, localNow } from "../supabase/functions/api/push.ts";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ok  " + m); } else { fails++; console.log("FAIL  " + m); } };
const tz = "Europe/Paris";
const at = (day, h) => new Date(Date.parse(day + "T" + String(h).padStart(2, "0") + ":05:00+01:00"));
const base = { enabled: true, hour: 19, tz, ui: "fr", course: "it", name: "Andrea Rossi", streak: 0, paused: false, sent: "", sent_day: null };
const add = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const D0 = "2027-01-10";

console.log("1. Le calendrier après un arrêt");
const r = { ...base, last_day: D0, streak: 6 };
const kinds = {}; for (let n = 1; n <= 40; n++) { const k = pick(r, {}, at(add(D0, n), 19)); if (k) kinds[n] = k; }
ok(JSON.stringify(kinds) === JSON.stringify({ 1: "streak", 2: "miss", 3: "miss", 5: "comeback", 7: "comeback", 10: "comeback", 14: "comeback", 21: "comeback", 30: "last" }),
  "jours 1, 2, 3, 5, 7, 10, 14, 21, puis « on fait une pause » au 30e : " + JSON.stringify(kinds));
ok(pick(r, {}, at(add(D0, 1), 21)) === "saver", "série de 6 jours en danger : « dernier appel » à 21 h");
ok(pick({ ...r, last_day: add(D0, 1) }, {}, at(add(D0, 1), 19)) === null, "déjà entraîné aujourd'hui : rien");
ok(pick({ ...r, paused: true }, {}, at(add(D0, 5), 19)) === null, "après la pause : silence");
ok(pick({ ...base, last_day: null, created_at: D0 + "T10:00:00Z" }, {}, at(add(D0, 1), 19)) === "first", "inscrit sans leçon : « ta première leçon t'attend »");

console.log("2. L'essai gratuit : seulement la veille");
const trialEnd = add(D0, 7) + "T09:00:00Z";
const trialDays = []; for (let n = 0; n <= 7; n++) if (pick({ ...base, last_day: add(D0, n) }, { trialing: true, trial_end: trialEnd }, at(add(D0, n), 19)) === "trial") trialDays.push(n);
ok(JSON.stringify(trialDays) === "[6]", "un seul avis de fin d'essai, la veille : jours " + JSON.stringify(trialDays));

console.log("3. Application mobile : programmé d'avance pour un mois");
const up = upcoming({ ...r, last_day: localNow(tz).day, streak: 6 }, 31);
const days = up.filter((x) => x.kind !== "saver").map((x) => x.d);
ok(JSON.stringify(days) === "[1,2,3,5,7,10,14,21,30]", "même calendrier, programmé sans rouvrir l'app : " + JSON.stringify(days));
ok(up.length <= 20, "moins de 64 notifications programmées (limite d'iOS) : " + up.length);

console.log("4. Les messages");
const KINDS = ["first", "daily", "streak", "saver", "miss", "comeback", "last", "trial", "test"];
let holes = [], bad = [];
for (const ui of ["fr", "en", "es", "de", "pt"]) for (const course of ["it", "es", "en", "fr", "he", "de"]) for (const k of KINDS) for (let v = 0; v < 8; v++)
  for (const extra of [{}, { word: "ciao|salut", next: "Les verbes en -are" }]) {
    const m = message(k, { ...base, ui, course, streak: 5, last_day: D0, ...extra }, { variant: v, since: 3 });
    const s = m.title + " " + m.body;
    if (/\{[a-z0-9]+\}/.test(s)) holes.push(ui + "/" + k + ": " + s);
    if (!m.title || !m.body || m.title.length > 70 || m.body.length > 170) bad.push(ui + "/" + k + ": " + s);
  }
ok(!holes.length, "aucun trou dans les messages" + (holes.length ? " : " + holes.slice(0, 3).join(" | ") : ""));
ok(!bad.length, "titres et textes de longueur raisonnable" + (bad.length ? " : " + bad.slice(0, 3).join(" | ") : ""));
const withWord = Array.from({ length: 8 }, (_, v) => message("daily", { ...base, word: "ciao|salut", next: "Les verbes en -are", last_day: D0 }, { variant: v })).map((m) => m.title + " " + m.body);
ok(withWord.some((s) => /« ciao »/.test(s) && /« salut »/.test(s)), "un mot déjà appris revient : « " + withWord.find((s) => /ciao/.test(s)) + " »");
ok(withWord.some((s) => /« Les verbes en -are »/.test(s)), "la prochaine leçon est citée");
const plain = Array.from({ length: 8 }, (_, v) => message("daily", { ...base, last_day: D0 }, { variant: v })).map((m) => m.title + " " + m.body);
ok(plain.every((s) => !/«  »|“”|„“/.test(s)), "sans mot ni leçon connus : ces messages-là sont simplement écartés");
ok(/Giulia/.test(message("miss", { ...base, last_day: D0 }, { variant: 0, since: 2 }).title), "la voix du prof : « " + message("miss", { ...base, last_day: D0 }, { variant: 0, since: 2 }).title + " »");
ok(/Lena/.test(message("comeback", { ...base, ui: "en", course: "de", last_day: D0 }, { variant: 3 }).body + message("comeback", { ...base, ui: "en", course: "de", last_day: D0 }, { variant: 0 }).body), "cours d'allemand : Lena parle");
ok(/stop|pause/i.test(message("last", { ...base, ui: "en" }).body + message("last", { ...base, ui: "en" }).title), "le dernier message annonce qu'on s'arrête");

console.log((fails ? "ÉCHEC" : "OK") + " : " + passes + " vérifications, " + fails + " échec(s)");
process.exit(fails ? 1 : 0);
