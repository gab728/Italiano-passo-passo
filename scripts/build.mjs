// Construit la web app dans web/ à partir de la page de l'app Claude (src/app.html) et du contenu (content/).
//   node scripts/build.mjs
// La page d'origine reste la source unique du code des leçons : on en extrait le style et le script,
// on y pose quelques accroches pour la version web (micro, compte), et on assemble le catalogue de cours.
import { writeLegal } from "./legal.mjs";
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const WEB = join(ROOT, "web");
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const src = read("src/app.html");

const grab = (re, what) => { const m = src.match(re); if (!m) throw new Error("introuvable dans src/app.html : " + what); return m[1]; };
const title = grab(/<title>([^<]*)<\/title>/, "title");
const fonts = grab(/(<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>)/, "polices");
const css = grab(/<style>([\s\S]*?)<\/style>/, "style");
let js = grab(/<script>([\s\S]*)<\/script>\s*$/, "script");

// Accroches de la version web. Chaque remplacement doit trouver son texte exactement une fois.
const patches = [
  ["if(AI)tool(\"Conversation\",convList);root.append(tools);", "if(AI)tool(\"Conversation\",convList);if(window.WEB)WEB.tools(tool);root.append(tools);"],
  ["w.append(inp,keys,ok);", "w.append(inp,keys,ok);if(window.WEB)WEB.mic(w,inp);", 2],
  ["end.onclick=()=>bilan(k,sc,script(),n);row.append(hint,end);", "end.onclick=()=>bilan(k,sc,script(),n);row.append(hint,end);if(window.WEB)WEB.convExtra(row,k);"],
  // Niveau choisi à l'inscription (italien) : on commence au niveau correspondant. L'hébreu a son propre point de départ (S.from).
  ["return ss.find(x=>x.n>=k&&nx(x))||ss.find(nx)||ss.find(x=>!isDone(x))||null};", "const lo=S.ob&&C().id!==\"he\"?Math.floor(((S.ob.lvc||{})[C().id]!=null?S.ob.lvc[C().id]:C().id===\"it\"?S.ob.lv:0)||0):0;return ss.find(x=>x.n>=k&&x.li>=lo&&nx(x))||ss.find(nx)||ss.find(x=>!isDone(x))||null};"],
  ["async function creer(job,st){cur=null;st=st||{};", "async function creer(job,st){cur=null;st=st||{};if(window.WEB&&WEB.keepAwake)WEB.keepAwake();"],
  ["const fail=(step,e,lead,btns)=>{if(!here())return;", "const fail=(step,e,lead,btns)=>{if(!here())return;if(window.WEB&&WEB.resume&&WEB.resume(e,st,()=>creer(job,st),note,step))return;"],
  // Fusion de la progression : garde aussi les réglages propres à la web app (accueil, voix, dates d'ajout au carnet…).
  ['["v","nb","cw","sr","cv"].forEach(', '["v","nb","cw","sr","cv","nbt"].forEach('],
  ['["err","req","course"].forEach(k=>{const x=nw[k]!=null?nw[k]:ol[k];if(x!=null)o[k]=x});return o}', '["err","req","course"].forEach(k=>{const x=nw[k]!=null?nw[k]:ol[k];if(x!=null)o[k]=x});const kept=new Set(Object.keys(o));for(const src of [ol,nw])for(const k in src)if(!kept.has(k)&&!/^\\d+$/.test(k)&&!k.startsWith("L.")&&src[k]!=null)o[k]=src[k];return o}'],
  ["const GOAL=20,INT=[1,3,7,14,30];", "let GOAL=20;const INT=[1,3,7,14,30];"],
  ["Ta progression est enregistrée dans ton compte Claude à chaque réponse.", "Ta progression est enregistrée dans ton compte à chaque réponse, et reste disponible hors ligne."],
  ["Cette leçon n'est pas encore prête. Elle se prépare avec l'assistant, indisponible ici : ouvre la page dans l'app Claude, avec du réseau.", "Cette leçon n'est pas encore prête. Elle se prépare avec l'assistant, qui a besoin du réseau : réessaie quand tu captes."],
  ["La conversation passe par l'assistant Claude, qui n'est pas disponible ici pour l'instant. Ouvre la page dans l'app Claude avec du réseau, et accepte quand elle demande à utiliser Claude.", "La conversation passe par l'assistant Claude, indisponible pour l'instant. Vérifie le réseau, puis réessaie."],
];
for (const [a, b, want = 1] of patches) {
  const n = js.split(a).length - 1;
  if (n !== want) throw new Error("accroche trouvée " + n + " fois au lieu de " + want + " : " + a.slice(0, 80));
  js = js.split(a).join(b);
}

// Langues en préparation (content/HIDDEN.json) : ni le cours ni l'interface ne sont publiés tant qu'elles y figurent.
const HIDDEN = existsSync(join(ROOT, "content", "HIDDEN.json")) ? JSON.parse(readFileSync(join(ROOT, "content", "HIDDEN.json"), "utf8")) : [];
// Catalogue de cours : un fichier, mis en cache pour l'usage hors ligne.
const catalog = { courses: {}, lessons: {}, hidden: HIDDEN };
for (const c of readdirSync(join(ROOT, "content"))) {
  if (HIDDEN.includes(c)) continue;
  const dir = join(ROOT, "content", c);
  if (existsSync(join(dir, "course.json"))) catalog.courses[c] = JSON.parse(readFileSync(join(dir, "course.json"), "utf8"));
  const ld = join(dir, "lessons");
  if (existsSync(ld)) for (const f of readdirSync(ld).filter((f) => f.endsWith(".json")).sort()) {
    const d = JSON.parse(readFileSync(join(ld, f), "utf8"));
    if (d.status === "draft") continue;
    catalog.lessons[f.replace(/\.json$/, "")] = d;
  }
}
mkdirSync(join(WEB, "content"), { recursive: true });
// Le catalogue français (catalog.json) n'a pas de cours de français : un francophone ne l'apprend pas.
const frCat = { courses: Object.fromEntries(Object.entries(catalog.courses).filter(([c]) => c !== "fr")), lessons: Object.fromEntries(Object.entries(catalog.lessons).filter(([, l]) => l.course !== "fr")) };
const catJSON = JSON.stringify(frCat);

// Élèves anglophones et hispanophones : l'interface est traduite à l'affichage (dictionnaires i18n/<langue>.json, sans les textes laissés
// en français), et chaque langue a son catalogue, avec les leçons et les programmes traduits (content/<cours>/i18n/<langue>/), le
// français servant de secours. Un hispanophone n'a pas de cours d'espagnol. Les dix leçons embarquées de l'italien voyagent dans un
// pseudo-cours « _builtin ».
const UIS = ["en", "es", "de", "pt"].filter((u) => !HIDDEN.includes(u));
mkdirSync(join(WEB, "i18n"), { recursive: true });
const uiFiles = [];
const readJ = (p) => JSON.parse(readFileSync(p, "utf8"));
for (const u of UIS) {
  const d = {};
  for (const f of [u + ".json", u + "-content.json", u + "-extra.json", u + "-fix.json"]) {
    const p = join(ROOT, "i18n", f); if (!existsSync(p)) continue;
    for (const [k, v] of Object.entries(readJ(p))) if (typeof v === "string" && v.trim() && v !== k) d[k] = v;
  }
  writeFileSync(join(WEB, "i18n", u + ".json"), JSON.stringify(d)); uiFiles.push("i18n/" + u + ".json");
  const cat = { courses: {}, lessons: {}, ui: u };
  for (const [c, co] of Object.entries(catalog.courses)) {
    if (c === u) continue;
    const tp = join(ROOT, "content", c, "i18n", u, "course.json"), t = existsSync(tp) ? readJ(tp) : null;
    cat.courses[c] = t ? Object.assign({}, co, { plan: t.plan || co.plan, desc: t.desc || co.desc, level: t.level != null ? t.level : co.level }) : co;
  }
  for (const [id, l] of Object.entries(catalog.lessons)) {
    if (l.course === u) continue;
    const tp = join(ROOT, "content", l.course, "i18n", u, id + ".json");
    cat.lessons[id] = existsSync(tp) ? readJ(tp) : l;
  }
  const bd = join(ROOT, "content", "it", "i18n", u), builtin = {};
  if (u !== "it") for (let k = 0; k < 10; k++) { const p = join(bd, "b" + k + ".json"); if (existsSync(p)) { const t = readJ(p); builtin[k] = { title: t.title, topic: t.topic, json: t.json }; } }
  cat.courses._builtin = { builtin };
  writeFileSync(join(WEB, "content", "catalog-" + u + ".json"), JSON.stringify(cat)); uiFiles.push("content/catalog-" + u + ".json");
  catalog["ui_" + u] = cat;
}
// Les cours autres que l'italien (programme seulement, pas les leçons) sont aussi recopiés dans app.js : au démarrage, l'app ouvre
// directement la langue choisie, sans afficher l'italien le temps que le catalogue arrive.
{
  const start = "try{applyBase(JSON.parse(localStorage.getItem(BKEY)))}catch(e){}";
  const pick = (cs) => Object.entries(cs).filter(([id]) => id !== "it" && id !== "_builtin").map(([id, c]) => Object.assign({}, c, { id }));
  const emb = { fr: pick(frCat.courses) }; for (const u of UIS) emb[u] = pick(catalog["ui_" + u].courses);
  if (js.split(start).length !== 2) throw new Error("accroche de démarrage introuvable");
  js = js.replace(start, () => "{const EMBS=" + JSON.stringify(emb).replace(/<\//g, "<\\/") + ",EMB={courses:EMBS[(window.I18N&&I18N.ui)||\"fr\"]||EMBS.fr,lessons:[]};let cb=null;try{cb=JSON.parse(localStorage.getItem(BKEY))}catch(e){}cb=cb&&typeof cb===\"object\"?cb:{};cb.courses=Array.isArray(cb.courses)?cb.courses:[];cb.lessons=Array.isArray(cb.lessons)?cb.lessons:[];" +
    "EMB.courses.forEach(c=>{if(!cb.courses.some(x=>x&&x.id===c.id))cb.courses.push(c)});EMB.lessons.forEach(l=>{if(!cb.lessons.some(x=>x&&x.id===l.id))cb.lessons.push(l)});try{applyBase(cb)}catch(e){}}");
}
for (const u of UIS) delete catalog["ui_" + u];
writeFileSync(join(WEB, "content", "catalog.json"), catJSON);
writeFileSync(join(WEB, "js", "app.js"), "/* Généré par scripts/build.mjs à partir de src/app.html : ne pas modifier à la main. */\n" + js);

const files = ["fonts/nunito-latin-wght-normal.woff2", "fonts/nunito-latin-ext-wght-normal.woff2", "fonts/nunito-latin-wght-italic.woff2", "fonts/nunito-latin-ext-wght-italic.woff2", "js/native.js", "js/icons.js", "js/i18n.js", "js/app.js", "js/voice.js", "js/tts.js", "js/web.js", "js/dm.js", "js/ui.js", "js/quiz.js", "js/words.js", "js/news.js", "js/train.js", "js/premium.js", "js/fx.js", "css/app.css", "js/shim.js", "js/supabase.js", "css/web.css", "content/catalog.json", "config.js", "manifest.webmanifest", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"];
const hash = createHash("sha256");
for (const f of files.concat(uiFiles)) if (existsSync(join(WEB, f))) hash.update(readFileSync(join(WEB, f)));
hash.update(css);
hash.update(read("src/plane.svg"));
// Photos des thèmes (crédits) et portraits des personnages : ils font partie de la version.
const CRED = join(WEB, "img", "photos", "credits.json");
const PHOTOS = existsSync(CRED) ? JSON.parse(readFileSync(CRED, "utf8")) : {};
for (const v of Object.values(PHOTOS)) for (const c of Object.keys(v)) if (!v[c] || !existsSync(join(WEB, v[c].src))) delete v[c];
hash.update(JSON.stringify(PHOTOS));
const FACES = existsSync(join(WEB, "img", "personas")) ? readdirSync(join(WEB, "img", "personas")).filter((f) => f.endsWith(".svg")).map((f) => "img/personas/" + f) : [];
for (const f of FACES) hash.update(readFileSync(join(WEB, f)));
const BUILD = hash.digest("hex").slice(0, 10);

// La configuration publique (adresse Supabase, clé publique) est aussi recopiée dans la page :
// si config.js n'arrive pas (réseau faible, cache vidé par le téléphone), l'app se connecte quand même.
const INLINE_CFG = (() => {
  try {
    const box = { window: {} };
    const src = existsSync(join(WEB, "config.js")) ? readFileSync(join(WEB, "config.js"), "utf8") : "";
    new Function("window", src)(box.window);
    const c = box.window.APP_CONFIG || {};
    if (!/^https:\/\//.test(c.supabaseUrl || "") || !c.supabaseKey || /TON-PROJET/.test(c.supabaseUrl)) return "null";
    return JSON.stringify({ supabaseUrl: c.supabaseUrl, supabaseKey: c.supabaseKey }).replace(/</g, "\\u003c");
  } catch (e) { return "null"; }
})();
// Lino dans son avion : écran de démarrage, et modèle repris par js/fx.js pour les attentes.
const PLANE = read("src/plane.svg").replace(/<!--[\s\S]*?-->/g, "").replace(/>\s+</g, "><").replace(/\s+/g, " ").trim();
// Le ciel : nuages lointains (petits, lents), moyens, et proches qui passent devant l'avion ; soleil et traits de vent.
const cloud = (t, sc, d, del, o, near) => `<i class="cl${near ? " near" : ""}" style="--t:${t}%;--s:${sc};--d:${d}s;--del:${del}s;--o:${o}"></i>`;
const SKY = '<div class="sky"><i class="sun"></i>'
  + [[10, .45, 40, -6, .6], [32, .4, 46, -28, .55], [80, .5, 42, -16, .55], [20, .8, 22, -9, .95], [62, .85, 25, -19, .95], [44, .7, 27, -3, .9], [88, .9, 24, -12, .95]].map((c) => cloud(...c)).join("")
  + [[76, 1.3, 12, -4, 1, 1], [4, 1.1, 14, -10, 1, 1]].map((c) => cloud(...c)).join("")
  + [[40, 0], [52, -.4], [64, -.8], [46, -.25]].map(([t, d]) => `<i class="wd" style="--t:${t}%;--del:${d}s"></i>`).join("") + "</div>";
const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${title}</title>
<meta name="description" content="NOE : apprends les langues en parlant. Leçons courtes, conversations à voix haute avec des personnages, en italien, espagnol, anglais, français, allemand, portugais et hébreu.">
<meta name="theme-color" content="#EEF2F9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0F1B3D" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="NOE">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icons/icon-192.png" type="image/png">
<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">
${fonts}
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@500&family=Noto+Serif+Hebrew:wght@400;700&family=Noto+Sans+Hebrew:wght@400;600&display=swap">
<link rel="preload" href="fonts/nunito-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<style>html.i18n-wait body{visibility:hidden}${css}</style>
<link rel="stylesheet" href="css/web.css?v=${BUILD}">
<link rel="stylesheet" href="css/app.css?v=${BUILD}">
</head>
<body>
<div id="boot" class="boot" aria-hidden="true">${SKY}<div class="boot-c"><div class="lp-plane-in"><div class="lp-plane">${PLANE}</div></div><p class="boot-name" data-no-i18n>${title}</p><div class="boot-dots"><i></i><i></i><i></i></div></div></div>
<template id="lp-plane">${PLANE}</template>
<div id="gate" class="gate" hidden></div>
<div id="app" hidden></div>
<noscript>Cette app a besoin de JavaScript.</noscript>
<script>window.APP_BUILD="${BUILD}";window.NOE_HIDE=${JSON.stringify(HIDDEN)};window.PHOTOS=${JSON.stringify(PHOTOS).replace(/</g, "\\u003c")};window.APP_CONFIG_BUILT=${INLINE_CFG};</script>
<script src="js/native.js?v=${BUILD}"></script>
<script src="js/icons.js?v=${BUILD}"></script>
<script src="js/i18n.js?v=${BUILD}"></script>
<script src="config.js?v=${BUILD}"></script>
<script src="js/supabase.js?v=${BUILD}"></script>
<script src="js/shim.js?v=${BUILD}"></script>
</body>
</html>
`;
writeFileSync(join(WEB, "index.html"), html);
writeLegal(WEB);

// Service worker : la coquille de l'app et le catalogue restent disponibles hors ligne.
const shell = ["./", "index.html", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"].concat(readdirSync(join(WEB, "img", "themes")).filter((f) => f.endsWith(".svg")).map((f) => "img/themes/" + f))
  .concat(FACES).concat(files.map((f) => f + "?v=" + BUILD));
writeFileSync(join(WEB, "sw.js"), read("scripts/sw.template.js").replace("__BUILD__", BUILD).replace("__SHELL__", JSON.stringify(shell)));

if (!existsSync(join(WEB, "config.js"))) writeFileSync(join(WEB, "config.js"), read("web/config.example.js"));
console.log("Construit : version " + BUILD + ", " + Object.keys(catalog.lessons).length + " leçons, catalogue " + Math.round(catJSON.length / 1024) + " Ko");
