// Cours de portugais du Brésil pour francophones, anglophones, hispanophones et germanophones, et app en portugais pour les Brésiliens :
// inscription, test de niveau, programme et leçons, personnages, interface allemande, leçons des autres cours adaptées.
//   (serveur de test déjà lancé sur le port 8787) NODE_PATH=/opt/npm-tools/node_modules node tests/portuguese.cjs
const { chromium } = require("playwright");
const fs = require("fs");
const O = "http://127.0.0.1:8787";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ok  " + m); } else { fails++; console.log("FAIL  " + m); } };
const post = (p, b) => fetch(O + p, { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
const MOCKS = `
  window.__spoken = [];
  const voices=[{lang:"pt-BR",name:"Luciana",localService:true,default:false},{lang:"fr-FR",name:"Thomas",localService:true,default:true}];
  const synth={speaking:false,pending:false,paused:false,getVoices:()=>voices,addEventListener(){},removeEventListener(){},
    speak(u){ window.__spoken.push((u.lang||"")+"|"+u.text); setTimeout(()=>{ u.onstart&&u.onstart(); u.onend&&u.onend(); },30); }, cancel(){}, resume(){}, pause(){} };
  Object.defineProperty(window,"speechSynthesis",{value:synth,configurable:true});
  window.SpeechSynthesisUtterance = function(t){ this.text=t; this.lang=""; this.rate=1; };
`;

(async () => {
  const br = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--autoplay-policy=no-user-gesture-required"] }).catch(() => chromium.launch());
  const errors = [];
  await post("/__seed", { email: "bramigab@gmail.com" });
  const newCtx = async (locale) => { const cx = await br.newContext({ locale, viewport: { width: 390, height: 844 } }); await cx.addInitScript(MOCKS); const p = await cx.newPage();
    p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(m.text()); }); return p; };
  const finish = async (p, name, course) => {
    for (let i = 0; i < 6 && !(await p.isVisible("#g-name")); i++) { if (!(await p.$(".g-choice[aria-pressed=true]"))) { const c = await p.$(".g-choice"); if (c) await c.click(); } await p.click(".g-cta"); await p.waitForTimeout(150); }
    await p.fill("#g-name", name); await p.click(".g-cta");
    await p.fill("#g-email", name.toLowerCase() + Date.now() + "@example.com"); await p.fill("#g-pass", "hallo2026"); await p.click(".g-cta");
    await p.waitForSelector(".feed-hd", { timeout: 12000 });
    await p.waitForFunction((c) => C().id === c, course, { timeout: 8000 }).catch(() => null); await p.waitForTimeout(600);
  };

  console.log("1. Un francophone s'inscrit pour apprendre le portugais");
  const p = await newCtx("fr-FR");
  await p.goto(O + "/"); await p.waitForSelector(".g-hello");
  ok(/portugais/.test(await p.textContent(".g-lead")), "accueil : le portugais est cité");
  await p.click(".g-cta"); await p.waitForSelector(".g-langs"); await p.click(".g-cta"); await p.waitForSelector(".g-langs");
  const langs = await p.evaluate(() => [...document.querySelectorAll(".g-choice b")].map((b) => b.textContent));
  ok(langs.includes("Portugais") && langs.includes("Allemand"), "le portugais est proposé : " + langs.join(", "));
  await p.click(".g-choice:has-text('Portugais')"); await p.click(".g-cta");
  ok(/Pourquoi le portugais/.test(await p.textContent(".g-screen h1")), "« Pourquoi le portugais ? »");
  ok(/Brésil/.test(await p.textContent(".g-screen")), "motivation : voyager au Brésil");
  await p.click(".g-choice:nth-child(1)"); await p.click(".g-cta");
  await p.click(".g-testbtn");
  const DE_OK = ["sou", "Eu queria um café.", "Quel âge as-tu ?", "estou", "mora", "lendo"];
  for (let i = 0; i < 9; i++) {
    await p.waitForSelector(".g-topts");
    if (i < 6) await p.click(".g-topts b:text-is(\"" + DE_OK[i] + "\")"); else await p.click(".g-link");
    await p.waitForTimeout(i < 6 ? 520 : 60);
  }
  await p.waitForSelector(".g-tres");
  ok(/A2/.test(await p.textContent(".g-tres")), "test de niveau en portugais : deux paliers réussis → A2");
  await finish(p, "Camille", "pt");

  console.log("2. Le cours");
  const s1 = await p.evaluate(() => ({ ui: S.ui, id: C().id, n: slots().length, ready: slots().filter((x) => x.mi >= 0).length, plan: C().plan.levels[0].t, speech: C().speech,
    tutor: PERSONAS.giulia.name, marco: PERSONAS.marco.name, sofia: PERSONAS.sofia.name, rosa: PERSONAS.rosa.name, keys: C().keys }));
  ok(s1.ui === "fr" && s1.id === "pt" && s1.speech === "pt-BR", "cours de portugais ouvert (pt-BR), app en français");
  ok(s1.n === 90 && s1.plan === "Les bases solides", "programme complet : " + s1.n + " leçons");
  ok(s1.ready === 90, "toutes les leçons sont écrites : " + s1.ready);
  ok([s1.tutor, s1.marco, s1.sofia, s1.rosa].join() === "Ana,Zeca,Bia,Vó Lurdes", "personnages : " + [s1.tutor, s1.marco, s1.sofia, s1.rosa].join(", "));
  ok(/ã/.test(s1.keys) && /ç/.test(s1.keys), "clavier : ã õ ç…");
  const cat = JSON.parse(fs.readFileSync("web/content/catalog.json", "utf8"));
  const first = JSON.parse(cat.lessons["pt-u01-l1"].json);
  ok(first.vocab.some((v) => /^(o|a|os|as) /.test(v[0])), "vocabulaire avec l'article (o, a)");
  ok(first.dlg.length >= 5 && /[a-zäöüß]/i.test(first.scenario.open), "dialogue et scénario en portugais : « " + first.scenario.open + " »");

  console.log("3. Le cours de portugais pour un anglophone, un hispanophone et un germanophone");
  const base = JSON.parse(fs.readFileSync("web/content/catalog.json", "utf8")).lessons;
  const same = (c, k) => base[k] && base[k].json === c.lessons[k].json;
  for (const u of ["en", "es", "de"]) {
    const c = JSON.parse(fs.readFileSync("web/content/catalog-" + u + ".json", "utf8"));
    const ids = Object.keys(c.lessons).filter((k) => /^pt-/.test(k));
    const fr = ids.filter((k) => same(c, k));
    ok(ids.length === 90 && fr.length === 0, u + " : 90 leçons de portugais adaptées, aucune restée en français" + (fr.length ? " (" + fr.length + " restantes : " + fr.slice(0, 5).join(", ") + "…)" : ""));
    ok(JSON.parse(c.courses.pt.plan).levels[0].t !== "Les bases solides", u + " : programme traduit (" + JSON.parse(c.courses.pt.plan).levels[0].t + ")");
  }

  console.log("4. Un Brésilien : l'app en portugais");
  const g = await newCtx("pt-BR");
  await g.goto(O + "/"); await g.waitForSelector(".g-hello");
  const lead = await g.textContent(".g-lead");
  ok(/italiano/i.test(lead) && /convers|fal/i.test(lead), "accueil en portugais : " + lead.slice(0, 70));
  await g.click(".g-cta"); await g.waitForSelector(".g-langs");
  ok(await g.isVisible(".g-choice[aria-pressed=true]:has-text('Português')"), "langue de l'élève devinée : Português");
  await g.click(".g-cta"); await g.waitForSelector(".g-langs");
  const dl = await g.evaluate(() => [...document.querySelectorAll(".g-choice b")].map((b) => b.textContent));
  ok(!dl.some((x) => /^Português$/i.test(x)) && dl.join() === "Italiano,Espanhol,Hebraico,Francês,Inglês,Alemão", "pas de cours de portugais pour un Brésilien : " + dl.join(", "));
  await g.click(".g-choice:has-text('Italiano')"); await g.click(".g-cta");
  await finish(g, "Lucas", "it");
  const s4 = await g.evaluate(() => ({ ui: S.ui, id: C().id, tab: (document.querySelector(".tabbar") || document.body).innerText.slice(0, 200) }));
  ok(s4.ui === "pt" && s4.id === "it", "cours d'italien, app en portugais");
  ok(!/Leçon|Parler|Progrès/.test(s4.tab), "barre d'onglets en portugais : " + s4.tab.replace(/\s+/g, " ").slice(0, 80));
  const cde = JSON.parse(fs.readFileSync("web/content/catalog-pt.json", "utf8"));
  const by = {};
  for (const k of Object.keys(cde.lessons)) { const c = cde.lessons[k].course; by[c] = by[c] || [0, 0]; by[c][0]++; if (same(cde, k)) by[c][1]++; }
  for (const c of ["it", "es", "en", "fr", "he", "de"]) ok(by[c] && by[c][1] === 0, "leçons du cours " + c + " adaptées pour Brésiliens : " + (by[c] ? by[c][0] - by[c][1] + "/" + by[c][0] : "aucune"));
  ok(!by.pt, "le catalogue brésilien ne contient pas le cours de portugais");

  ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log((fails ? "ÉCHEC" : "OK") + " : " + passes + " vérifications, " + fails + " échec(s)");
  process.exit(fails ? 1 : 0);
})();
