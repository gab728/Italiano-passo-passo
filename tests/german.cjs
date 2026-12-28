// Cours d'allemand pour francophones, anglophones et hispanophones, et app en allemand pour les germanophones :
// inscription, test de niveau, programme et leçons, personnages, interface allemande, leçons des autres cours adaptées.
//   (serveur de test déjà lancé sur le port 8787) NODE_PATH=/opt/npm-tools/node_modules node tests/german.cjs
const { chromium } = require("playwright");
const fs = require("fs");
const O = "http://127.0.0.1:8787";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ok  " + m); } else { fails++; console.log("FAIL  " + m); } };
const post = (p, b) => fetch(O + p, { method: "POST", body: JSON.stringify(b) }).then((r) => r.json());
const MOCKS = `
  window.__spoken = [];
  const voices=[{lang:"de-DE",name:"Anna",localService:true,default:false},{lang:"fr-FR",name:"Thomas",localService:true,default:true}];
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

  console.log("1. Un francophone s'inscrit pour apprendre l'allemand");
  const p = await newCtx("fr-FR");
  await p.goto(O + "/"); await p.waitForSelector(".g-hello");
  ok(/l'allemand/.test(await p.textContent(".g-lead")), "accueil : l'allemand est cité");
  await p.click(".g-cta"); await p.waitForSelector(".g-langs"); await p.click(".g-cta"); await p.waitForSelector(".g-langs");
  const langs = await p.evaluate(() => [...document.querySelectorAll(".g-choice b")].map((b) => b.textContent));
  ok(langs.includes("Allemand") && !langs.includes("Portugais"), "l'allemand est proposé, pas le portugais (en préparation) : " + langs.join(", "));
  await p.click(".g-choice:has-text('Allemand')"); await p.click(".g-cta");
  ok(/Pourquoi l'allemand/.test(await p.textContent(".g-screen h1")), "« Pourquoi l'allemand ? »");
  ok(/Allemagne/.test(await p.textContent(".g-screen")), "motivation : voyager en Allemagne, en Autriche ou en Suisse");
  await p.click(".g-choice:nth-child(1)"); await p.click(".g-cta");
  await p.click(".g-testbtn");
  const DE_OK = ["bin", "Ich hätte gern einen Kaffee.", "Quel âge as-tu ?", "fahre", "den", "kommt · an"];
  for (let i = 0; i < 9; i++) {
    await p.waitForSelector(".g-topts");
    if (i < 6) await p.click(".g-topts b:text-is(\"" + DE_OK[i] + "\")"); else await p.click(".g-link");
    await p.waitForTimeout(i < 6 ? 520 : 60);
  }
  await p.waitForSelector(".g-tres");
  ok(/A2/.test(await p.textContent(".g-tres")), "test de niveau en allemand : deux paliers réussis → A2");
  await finish(p, "Camille", "de");

  console.log("2. Le cours");
  const s1 = await p.evaluate(() => ({ ui: S.ui, id: C().id, n: slots().length, ready: slots().filter((x) => x.mi >= 0).length, plan: C().plan.levels[0].t, speech: C().speech,
    tutor: PERSONAS.giulia.name, marco: PERSONAS.marco.name, sofia: PERSONAS.sofia.name, rosa: PERSONAS.rosa.name, keys: C().keys }));
  ok(s1.ui === "fr" && s1.id === "de" && s1.speech === "de-DE", "cours d'allemand ouvert (de-DE), app en français");
  ok(s1.n === 90 && s1.plan === "Les bases solides", "programme complet : " + s1.n + " leçons");
  ok(s1.ready === 90, "toutes les leçons sont écrites : " + s1.ready);
  ok([s1.tutor, s1.marco, s1.sofia, s1.rosa].join() === "Lena,Stefan,Mia,Oma Hilde", "personnages : " + [s1.tutor, s1.marco, s1.sofia, s1.rosa].join(", "));
  ok(/ä/.test(s1.keys) && /ß/.test(s1.keys), "clavier : ä ö ü ß");
  const cat = JSON.parse(fs.readFileSync("web/content/catalog.json", "utf8"));
  const first = JSON.parse(cat.lessons["de-u01-l1"].json);
  ok(first.vocab.some((v) => /^(der|die|das) /.test(v[0])), "vocabulaire avec l'article (der, die, das)");
  ok(first.dlg.length >= 5 && /[a-zäöüß]/i.test(first.scenario.open), "dialogue et scénario en allemand : « " + first.scenario.open + " »");

  console.log("3. Le cours d'allemand pour un anglophone et un hispanophone");
  const base = JSON.parse(fs.readFileSync("web/content/catalog.json", "utf8")).lessons;
  const same = (c, k) => base[k] && base[k].json === c.lessons[k].json;
  for (const u of ["en", "es"]) {
    const c = JSON.parse(fs.readFileSync("web/content/catalog-" + u + ".json", "utf8"));
    const ids = Object.keys(c.lessons).filter((k) => /^de-/.test(k));
    const fr = ids.filter((k) => same(c, k));
    ok(ids.length === 90 && fr.length === 0, u + " : 90 leçons d'allemand adaptées, aucune restée en français" + (fr.length ? " (" + fr.length + " restantes : " + fr.slice(0, 5).join(", ") + "…)" : ""));
    ok(JSON.parse(c.courses.de.plan).levels[0].t !== "Les bases solides", u + " : programme traduit (" + JSON.parse(c.courses.de.plan).levels[0].t + ")");
  }

  console.log("4. Un germanophone : l'app en allemand");
  const g = await newCtx("de-DE");
  await g.goto(O + "/"); await g.waitForSelector(".g-hello");
  const lead = await g.textContent(".g-lead");
  ok(/Italienisch/.test(lead) && /Sprechen|sprechen/.test(lead), "accueil en allemand : " + lead.slice(0, 70));
  await g.click(".g-cta"); await g.waitForSelector(".g-langs");
  ok(await g.isVisible(".g-choice[aria-pressed=true]:has-text('Deutsch')"), "langue de l'élève devinée : Deutsch");
  await g.click(".g-cta"); await g.waitForSelector(".g-langs");
  const dl = await g.evaluate(() => [...document.querySelectorAll(".g-choice b")].map((b) => b.textContent));
  ok(!dl.some((x) => /^Deutsch$/i.test(x)) && dl.includes("Italienisch") && dl.includes("Englisch"), "pas de cours d'allemand pour un germanophone : " + dl.join(", "));
  await g.click(".g-choice:has-text('Italienisch')"); await g.click(".g-cta");
  await finish(g, "Lukas", "it");
  const s4 = await g.evaluate(() => ({ ui: S.ui, id: C().id, tab: (document.querySelector(".tabbar") || document.body).innerText.slice(0, 200) }));
  ok(s4.ui === "de" && s4.id === "it", "cours d'italien, app en allemand");
  ok(!/Leçon|Parler|Progrès/.test(s4.tab), "barre d'onglets en allemand : " + s4.tab.replace(/\s+/g, " ").slice(0, 80));
  const cde = JSON.parse(fs.readFileSync("web/content/catalog-de.json", "utf8"));
  const by = {};
  for (const k of Object.keys(cde.lessons)) { const c = cde.lessons[k].course; by[c] = by[c] || [0, 0]; by[c][0]++; if (same(cde, k)) by[c][1]++; }
  for (const c of ["it", "es", "en", "fr", "he"]) ok(by[c] && by[c][1] === 0, "leçons du cours " + c + " adaptées pour germanophones : " + (by[c] ? by[c][0] - by[c][1] + "/" + by[c][0] : "aucune"));
  ok(!by.de, "le catalogue allemand ne contient pas le cours d'allemand");

  ok(errors.length === 0, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" | ") : ""));
  await br.close();
  console.log((fails ? "ÉCHEC" : "OK") + " : " + passes + " vérifications, " + fails + " échec(s)");
  process.exit(fails ? 1 : 0);
})();
