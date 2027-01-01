// Prépare le tableau de bord du propriétaire dans web/cockpit/ : la page, et le programme (niveaux, unités, leçons) pour nommer ce que font les élèves.
//   node scripts/build.mjs && node cockpit/build.mjs
// Lancé seulement à la mise en ligne du site : la page ne part pas dans les applications iPhone et Android.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), OUT = join(ROOT, "web", "cockpit");
const plans = {};
const m = readFileSync(join(ROOT, "src/app.html"), "utf8").match(/^const PLAN_IT=(\{.*\});?\s*$/m);
if (!m) throw new Error("programme d'italien introuvable dans src/app.html");
plans.it = { nom: "Italien", plan: JSON.parse(m[1]) };
const NOMS = { it: "Italien", es: "Espagnol", en: "Anglais", fr: "Français", de: "Allemand", he: "Hébreu", pt: "Portugais" };
for (const c of readdirSync(join(ROOT, "content"))) {
  const f = join(ROOT, "content", c, "course.json");
  if (!existsSync(f)) continue;
  let p = JSON.parse(readFileSync(f, "utf8")).plan; if (typeof p === "string") p = JSON.parse(p);
  if (p && Array.isArray(p.levels)) plans[c] = { nom: NOMS[c] || c, plan: p };
}
// Même clé que dans l'app (slots, web/js/app.js) : « use » pour les leçons d'origine, sinon « L.<identifiant> ».
const prog = Object.fromEntries(Object.entries(plans).map(([c, { nom, plan }]) => [c, { nom, unites: plan.levels.flatMap((lv) => (lv.units || []).map((u) => (
  { id: u.id, t: u.t, niveau: lv.cecr || lv.t, lecons: (u.lessons || []).filter((l) => l && l.id && l.t).map((l) => [l.use ? String(l.use) : "L." + l.id, l.t]) }))) }]));
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, "programme.json"), JSON.stringify({ cours: prog, fuseaux: JSON.parse(readFileSync(join(ROOT, "cockpit", "fuseaux.json"), "utf8")) }));
// Chaque version a sa propre adresse de script : jamais une ancienne page avec un nouveau calcul.
const lis = (f) => readFileSync(join(ROOT, "cockpit", f), "utf8"), v = createHash("sha1").update(lis("calcul.js") + lis("cockpit.js")).digest("hex").slice(0, 10);
for (const f of ["calcul.js", "cockpit.js"]) writeFileSync(join(OUT, f), lis(f));
writeFileSync(join(OUT, "index.html"), lis("index.html").replace(/src="(calcul|cockpit)\.js"/g, (m, n) => 'src="' + n + ".js?v=" + v + '"'));
// Le service hors ligne de l'app garde la dernière page ouverte comme page d'accueil : il ne doit pas toucher au cockpit.
const SW = join(ROOT, "web", "sw.js"), sw = readFileSync(SW, "utf8"), ACCROCHE = 'self.addEventListener("fetch", (e) => {';
if (!sw.includes("/cockpit/")) {
  if (sw.split(ACCROCHE).length !== 2) throw new Error("accroche introuvable dans web/sw.js");
  writeFileSync(SW, sw.replace(ACCROCHE, ACCROCHE + '\n  if (new URL(e.request.url).pathname.includes("/cockpit/")) return;'));
}
console.log("cockpit : " + Object.entries(prog).map(([c, p]) => c + " " + p.unites.length + " unités, " + p.unites.reduce((n, u) => n + u.lecons.length, 0) + " leçons").join(" ; "));
