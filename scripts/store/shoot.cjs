// Écrans bruts pour les captures App Store (serveur de test lancé sur 8787) : node scripts/store/shoot.cjs <dossier> <fr|en|es|de>
const { chromium } = require("playwright");
const fs = require("fs");
const O = "http://127.0.0.1:8787", out = process.argv[2], L = process.argv[3] || "fr";
fs.mkdirSync(out, { recursive: true });
const src = fs.readFileSync("tests/native.cjs", "utf8");
eval(src.slice(src.indexOf("const CAP ="), src.indexOf("(async () =>")).replace("const CAP", "global.CAP"));
const LOC = { fr: "fr-FR", en: "en-US", es: "es-ES", de: "de-DE" }[L];
const T = {
  fr: { name: "Camille", note: "Parfait ! « Vorrei » est la façon polie de commander." },
  en: { name: "Emma", note: "Perfect! “Vorrei” is the polite way to order." },
  es: { name: "Lucía", note: "¡Perfecto! «Vorrei» es la forma educada de pedir." },
  de: { name: "Lena", note: "Perfekt! „Vorrei“ ist die höfliche Art zu bestellen." },
}[L];
(async () => {
  const br = await chromium.launch();
  await fetch(O + "/__billing?on=1"); await fetch(O + "/__rc?on=1");
  const cx = await br.newContext({ locale: LOC, viewport: { width: 440, height: 956 }, deviceScaleFactor: 3 });
  await cx.addInitScript(CAP("ios").replace(/"CUSTOM", false/g, '"CUSTOM", true'));
  await cx.route(/\.css(\?.*)?$/, async (route) => { const r = await route.fetch(); let t = await r.text();
    t = t.replace(/env\(safe-area-inset-top(, 0px)?\)/g, "62px").replace(/env\(safe-area-inset-bottom(, 0px)?\)/g, "34px"); await route.fulfill({ response: r, body: t }); });
  const p = await cx.newPage(); p.on("pageerror", (e) => console.log("ERR", e.message));
  const shot = async (n) => { await p.waitForTimeout(900); await p.screenshot({ path: out + "/" + n + ".png" }); };
  await p.goto(O + "/", { waitUntil: "domcontentloaded" });
  await p.waitForSelector(".g-hello"); await p.waitForFunction(() => window.I18N && I18N.loaded()); await p.waitForTimeout(1200);
  await shot("a-accueil");
  // Inscription : italien, premières réponses, prénom, compte.
  await p.click(".g-cta"); await p.waitForSelector(".g-langs");
  await p.click(".g-langs .g-choice:nth-child(" + ({ fr: 1, en: 2, es: 3, de: 4 })[L] + ")"); await p.waitForTimeout(1200); await p.waitForSelector(".g-langs"); await p.click(".g-cta");
  for (let i = 0; i < 8 && !(await p.isVisible("#g-name")); i++) { if (!(await p.$(".g-choice[aria-pressed=true]"))) { const c = await p.$(".g-choice"); if (c) await c.click(); } await p.click(".g-cta"); await p.waitForTimeout(150); }
  await p.fill("#g-name", T.name); await p.click(".g-cta");
  await p.fill("#g-email", "shot" + L + Date.now() + "@example.com"); await p.fill("#g-pass", "ciao2026!x"); await p.click(".g-cta");
  await p.waitForSelector(".pw-onb.in", { timeout: 15000 }); await p.waitForTimeout(1500);
  await p.click(".pw-onb .pw-cta");
  await p.waitForSelector(".pw-yay.in", { timeout: 15000 }); await p.waitForTimeout(600);
  await p.click(".pw-yay .pw-cta"); await p.waitForTimeout(600);
  for (let i = 0; i < 6; i++) { const b = await p.$(".tour-next, .coach .btn, .fx-skip"); if (!b) break; await b.click().catch(() => {}); await p.waitForTimeout(300); }
  await p.evaluate(() => window.scrollTo(0, 0)); await shot("b-carte");
  // Leçon : un exercice à choix juste, avec sa correction.
  await p.evaluate(() => { const k = M.findIndex((m) => !m.custom && m.ex && m.ex.some((x) => x[0] === "m" && /___/.test(x[1]))); go(k);
    cur.i = cur.q.findIndex((x) => x.t === "m" && /___/.test(x.d[1])); show(); });
  await p.waitForTimeout(800);
  const help = await p.$(".qz-help"); if (help) { await help.click(); await p.waitForSelector(".opts .opt"); }
  await p.click(".opts .opt[data-k='0']").catch(async () => { await p.fill(".qz input", await p.evaluate(() => cur.q[cur.i].d[2][0])); await p.press(".qz input", "Enter"); });
  await p.waitForSelector(".fb.ok", { timeout: 5000 }); await shot("c-lecon");
  await p.evaluate(() => home()); await p.waitForTimeout(500);
  // Conversation avec Marco, au bar à Rome.
  await p.evaluate(() => { try { localStorage.setItem("ipp-hint-words", "1"); } catch (e) {} openPersona("marco"); }); await p.waitForTimeout(2500);
  await p.evaluate((note) => { DM.busy = false; DM.ui.log.innerHTML = ""; DM.log = [];
    dmBubble([{ lang: "it-IT", t: "Buongiorno! Benvenuta al bar. Cosa ti preparo oggi?" }]);
    dmMine("Vorrei un cappuccino e un cornetto, per favore.", true);
    dmBubble([{ lang: "fr-FR", t: note }, { lang: "it-IT", t: "Ottima scelta! Il cornetto alla crema è appena uscito dal forno. Lo vuoi caldo?" }]);
    dmMine("Sì, grazie! Quanto costa?", true);
    dmBubble([{ lang: "it-IT", t: "Tre euro e cinquanta. Sei in vacanza a Roma?" }]);
    document.querySelectorAll(".dm-err").forEach((e) => e.remove()); }, T.note);
  await p.waitForTimeout(1500); await p.evaluate(() => { document.querySelectorAll(".toast, .note-toast, .snack").forEach((e) => e.remove()); window.scrollTo(0, 0); }); await shot("d-conversation");
  await p.evaluate(() => { dmLeave(); }); await p.waitForTimeout(500);
  await p.evaluate(() => UI.go("talk")); await p.evaluate(() => window.scrollTo(0, 0)); await shot("e-parler");
  await br.close();
})().catch((e) => { console.log("FAIL", e.message); process.exit(1); });
