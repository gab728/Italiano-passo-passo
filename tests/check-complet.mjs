// Vérifie que le programme est complet jusqu'au C1 pour l'italien, l'espagnol, l'anglais, le français, l'allemand et le portugais :
// chaque leçon du programme (sauf celles qui réutilisent une leçon embarquée, champ `use`) est écrite,
// publiée, et traduite dans chaque langue d'élève qui suit ce cours.
// Plus aucune leçon du programme ne doit être « à préparer » ; la préparation à la demande reste
// réservée aux leçons à la carte, à la conversation thématique et aux révisions ciblées.
// Usage : node tests/check-complet.mjs
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "..");
const COURS = { it: ["en", "es", "de", "pt"], es: ["en", "de", "pt"], en: ["es", "de", "pt"], fr: ["es", "de", "pt"], de: ["en", "es", "pt"], pt: ["en", "es", "de"] };
const errs = [];
let total = 0;

for (const [c, langs] of Object.entries(COURS)) {
  const course = JSON.parse(fs.readFileSync(path.join(ROOT, "content", c, "course.json"), "utf8"));
  const plan = typeof course.plan === "string" ? JSON.parse(course.plan) : course.plan;
  const ids = [];
  for (const lv of plan.levels) for (const u of lv.units) for (const l of u.lessons) if (!l.use) ids.push([l.id, lv.id]);
  const niveaux = new Set(plan.levels.map((lv) => lv.id));
  if (!niveaux.has("c1")) errs.push(`${c} : le programme n'a pas de niveau C1`);
  for (const [id, lv] of ids) {
    total++;
    const f = path.join(ROOT, "content", c, "lessons", id + ".json");
    if (!fs.existsSync(f)) { errs.push(`${c} : ${id} (${lv}) manque, elle serait « à préparer »`); continue; }
    const doc = JSON.parse(fs.readFileSync(f, "utf8"));
    if (doc.status !== "published") errs.push(`${c} : ${id} n'est pas publiée (status ${doc.status})`);
    for (const lg of langs) {
      if (!fs.existsSync(path.join(ROOT, "content", c, "i18n", lg, id + ".json")))
        errs.push(`${c} : ${id} n'est pas traduite en ${lg}`);
    }
  }
}

errs.forEach((e) => console.log("ERREUR " + e));
console.log(`${total} leçons du programme vérifiées (it, es, en, fr, de, pt), ${errs.length} erreur(s)`);
process.exit(errs.length ? 1 : 0);
