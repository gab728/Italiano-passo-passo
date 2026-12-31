// Cadre des captures App Store, 1320x2868 (iPhone 6,9") : node scripts/store/compose.cjs <dossier-brut> <fr|en|es|de|pt> store/screenshots
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const [raw, L, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const FONT = path.resolve("web/fonts/nunito-latin-wght-normal.woff2"), FONTX = path.resolve("web/fonts/nunito-latin-ext-wght-normal.woff2");
const C = {
  fr: [["d-conversation", "Parle avec des <b>personnages</b>, à voix haute"], ["c-lecon", "Des leçons courtes, <b>corrigées</b> tout de suite"],
       ["b-carte", "Un vrai programme, <b>des bases au C1</b>"], ["e-parler", "Des situations de la <b>vraie vie</b>"],
       ["a-accueil", "Italien, espagnol, anglais, allemand <b>et hébreu</b>"]],
  en: [["d-conversation", "Talk out loud with <b>real characters</b>"], ["c-lecon", "Short lessons, <b>instant feedback</b>"],
       ["b-carte", "A real course, <b>from basics to C1</b>"], ["e-parler", "Practice <b>real-life</b> situations"],
       ["a-accueil", "Italian, Spanish, French, German <b>and Hebrew</b>"]],
  es: [["d-conversation", "Habla en voz alta con <b>personajes</b>"], ["c-lecon", "Lecciones cortas, <b>corregidas al momento</b>"],
       ["b-carte", "Un curso de verdad, <b>de cero al C1</b>"], ["e-parler", "Situaciones de la <b>vida real</b>"],
       ["a-accueil", "Italiano, inglés, francés, alemán <b>y hebreo</b>"]],
  de: [["d-conversation", "Sprich laut mit <b>echten Figuren</b>"], ["c-lecon", "Kurze Lektionen, <b>sofort korrigiert</b>"],
       ["b-carte", "Ein echter Kurs, <b>bis C1</b>"], ["e-parler", "Situationen aus dem <b>echten Leben</b>"],
       ["a-accueil", "Italienisch, Englisch, Französisch <b>und mehr</b>"]],
  pt: [["d-conversation", "Converse em voz alta com <b>personagens</b>"], ["c-lecon", "Lições curtas, <b>corrigidas na hora</b>"],
       ["b-carte", "Um curso de verdade, <b>do zero ao C1</b>"], ["e-parler", "Situações da <b>vida real</b>"],
       ["a-accueil", "Italiano, inglês, espanhol <b>e muito mais</b>"]],
}[L];
const page = (img, cap) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:N;font-weight:200 1000;src:url(file://${FONT}) format("woff2")}
@font-face{font-family:N;font-weight:200 1000;src:url(file://${FONTX}) format("woff2");unicode-range:U+0100-024F}
*{margin:0;box-sizing:border-box}
body{width:1320px;height:2868px;overflow:hidden;font-family:N,sans-serif;background:radial-gradient(1200px 900px at 50% 0%,#1B2B5E 0%,#0F1B3D 55%,#081029 100%);position:relative}
.cap{position:absolute;top:150px;left:90px;right:90px;text-align:center;color:#fff;font-weight:900;font-size:104px;line-height:1.08;letter-spacing:-1.5px}
.cap b{color:#FFD84A;font-weight:900}
.dots{position:absolute;top:84px;left:50%;transform:translateX(-50%);display:flex;gap:14px}
.dots i{width:18px;height:18px;border-radius:50%;background:#FFD84A;opacity:.9}
.dots i:nth-child(2){opacity:.55}.dots i:nth-child(3){opacity:.3}
.phone{position:absolute;left:50%;transform:translateX(-50%);top:560px;width:1060px;height:2304px;border-radius:120px;background:#000;padding:22px;box-shadow:0 60px 140px rgba(0,0,0,.55),0 0 0 6px #2A3A6E}
.phone img{width:100%;height:100%;border-radius:100px;display:block;object-fit:cover;object-position:top}
.isl{position:absolute;top:52px;left:50%;transform:translateX(-50%);width:300px;height:86px;border-radius:50px;background:#000;z-index:2}
</style></head><body><div class="dots"><i></i><i></i><i></i></div><div class="cap">${cap}</div>
<div class="phone"><div class="isl"></div><img src="file://${img}"></div></body></html>`;
(async () => {
  const br = await chromium.launch(); const p = await br.newPage({ viewport: { width: 1320, height: 2868 } });
  let n = 1;
  for (const [f, cap] of C) {
    const html = path.join(out, "_" + n + ".html"); fs.writeFileSync(html, page(path.resolve(raw, f + ".png"), cap));
    await p.goto("file://" + html); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(out, L + "-" + n + ".png") }); fs.unlinkSync(html); n++;
  }
  await br.close();
})().catch((e) => { console.log("FAIL", e.message); process.exit(1); });
