/* ---------- Quiz : on écrit (ou on dit) sa réponse ; les propositions ne viennent qu'en cas de besoin ----------
   Vaut pour le quiz de vocabulaire et pour les exercices à choix des leçons dont la réponse est courte.
   Une réponse trouvée avec les propositions compte comme juste, mais le mot reste dans le carnet pour être revu. */
(function () {
  "use strict";
  const ART_IT = /^(il|lo|la|i|gli|le|un|una|uno|l'|un')\s*/i, ART_FR = /^(le|la|les|l'|un|une|des|du|de la|de l')\s*/i;
  const strip = (s) => bare(String(s)).replace(/['’]/g, "'").replace(ART_IT, "").replace(ART_FR, "").replace(/[.,;:!?…«»"()]/g, "").replace(/\s+/g, " ").trim();
  // Variantes acceptées : « essere / stare », « la casa (l'abitazione) », « prendre ; boire »…
  // Hébreu : chaque variante est aussi acceptée en orthographe pleine, sans voyelles (אכתוב pour אֶכְתֹּב).
  const variants = (a) => String(a).replace(/\([^)]*\)/g, " ").split(/\s*[\/;|]\s*|,\s+(?=\S)/).map((x) => x.trim()).filter(Boolean).concat([String(a)]).flatMap((x) => (typeof heForms === "function" ? heForms(x) : [x]));
  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let p = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; }
    return p[n];
  }
  // exact : identique ; accent : seuls les accents diffèrent ; typo : une lettre de travers sur un mot assez long.
  const key = (s) => norm(String(s)).replace(/['’]/g, "'").replace(ART_IT, "").replace(ART_FR, "").replace(/[.,;:!?…«»"]/g, "").replace(/\s+/g, " ").trim();
  function judge(given, answers) {
    const g = key(given), gb = strip(given);
    let best = "no";
    answers.forEach((a) => variants(a).forEach((v) => {
      if (key(v) === g) best = "exact";
      else if (best !== "exact" && strip(v) === gb) best = "accent";
      else if (best === "no" && gb.length >= 5 && lev(strip(v), gb) === 1) best = "typo";
    }));
    return best;
  }
  // Mot de départ à accorder, quand les propositions ne sont que des formes du même mot (tranquillo, tranquilla…).
  function hint(opts) {
    const w = opts.map((o) => String(o).trim().toLowerCase());
    if (w.length < 2 || w.some((x) => !/^[a-zàèéìíòóù']+$/.test(x))) return "";
    let p = w[0]; w.forEach((x) => { while (p && !x.startsWith(p)) p = p.slice(0, -1); });
    if (p.length < 3 || w.some((x) => x.length - p.length > 3)) return "";
    return w.find((x) => /o$/.test(x)) || w.find((x) => /e$/.test(x)) || w.slice().sort((x, y) => x.length - y.length)[0];
  }
  // Une autre réponse que celle prévue peut être juste : Claude vérifie qu'elle va dans la phrase et respecte la règle travaillée.
  async function alt(sentence, expected, given, rule) {
    if (typeof AI !== "function" || !String(given || "").trim()) return null;
    const wait = el("p", "fr qz-wait", "Ce n'est pas la réponse prévue : je vérifie si la tienne marche aussi…"); body.append(wait);
    try {
      const r = await Promise.race([
        AI("Exercice à trous d'" + LN() + " pour un francophone.\nPhrase : " + sentence + "\nRéponse prévue : " + expected + "\nCe que l'exercice fait travailler : " + String(rule || "").replace(/<[^>]+>/g, "") + "\nRéponse de l'élève : " + given + "\n\n" +
          "Mise dans le trou, sa réponse donne-t-elle une phrase correcte et naturelle, qui respecte aussi le point travaillé (même accord, même temps, même personne) ? Un autre mot que celui prévu est accepté s'il convient. Ignore majuscules et ponctuation.\n" +
          "Réponds uniquement par un objet JSON : {\"ok\": true ou false, \"explication\": \"en français, une phrase courte : pourquoi c'est juste, ou ce qui ne va pas\"}",
          { modelTier: "quick", cache: true, maxTokens: 250 }),
        new Promise((_, rej) => setTimeout(() => rej({ code: "slow" }), 12000)),
      ]);
      const j = JSON.parse(String(r.text).replace(/^[^{]*/, "").replace(/[^}]*$/, ""));
      return { ok: j.ok === true, why: String(j.explication || "").slice(0, 300) };
    } catch (e) { return null; } finally { wait.remove(); }
  }
  window.QZ = { judge, hint, alt };

  /* Zone de réponse : champ libre, et un bouton pour afficher les propositions si on bloque. */
  function answerBox(opts) {
    const wrap = el("div", "qz");
    let done = false;
    const finish = (r) => { if (done) return; done = true; tb.lock(true); tb.keys.hidden = true; help.remove(); opts.onDone(r); };
    const tb = typeBox("Ta réponse", "Vérifier", (v) => finish({ given: v, how: judge(v, opts.answers), help: false }));
    const help = el("button", "linkbtn qz-help"); help.type = "button";
    help.textContent = "Je bloque : voir les " + opts.options.length + " propositions";
    help.onclick = () => {
      help.remove(); tb.w.hidden = true; tb.ok.hidden = true; const ab = document.querySelector(".actionbar"); if (ab && !ab.querySelector("button:not([hidden])")) ab.hidden = true;
      const g = el("div", "opts");
      opts.options.forEach((o) => {
        const b = el("button", "opt"); b.type = "button"; b.textContent = o.t; if (o.good) b.dataset.k = "0";
        b.onclick = () => {
          [...g.children].forEach((c) => { c.disabled = true; if (c.dataset.k === "0") c.classList.add("ok"); });
          if (!o.good) b.classList.add("ko");
          done = true; opts.onDone({ given: o.t, how: o.good ? "exact" : "no", help: true });
        };
        g.append(b);
      });
      wrap.append(g); const f = g.querySelector(".opt"); if (f) f.focus({ preventScroll: true });
    };
    wrap.append(tb.w, help);
    setTimeout(() => { try { tb.inp.focus({ preventScroll: true }); } catch (e) { /* rien */ } }, 50);
    return wrap;
  }
  const verdict = (r, answer) => r.how === "exact" ? null : r.how === "accent" ? (HEB.test(answer) ? "Attention aux lettres finales : " : "Attention à l'accent : ") + answer + "." : r.how === "typo" ? "Presque, attention à l'orthographe : " + answer + "." : null;

  /* Départ en douceur : dans la toute première étape d'un cours (et l'étape « Premiers mots » qui la précède), on choisit
     et on assemble ; on tape à partir de l'étape suivante. Ne vaut que pour les leçons du programme. */
  window.EASY = function (mi) {
    try {
      if (mi == null) { if (!cur || cur.mi == null) return false; mi = cur.mi; }
      const ss = slots(), x = ss.find((y) => y.mi === mi); if (!x || x.li !== 0) return false;
      const first = ss.find((y) => y.li === 0 && !(y.u && y.u.start)); return x.ui <= (first ? first.ui : 0);
    } catch (e) { return false; }
  };
  /* Exercices à choix des leçons : réponse libre si la réponse attendue est courte et la phrase à trous. */
  const baseM = R.m;
  /* Phrases à trous, au départ : quatre propositions (la bonne réponse et trois autres réponses de la même leçon) au lieu de la saisie. */
  const baseF = R.f;
  R.f = function (s) {
    if (!EASY()) return baseF(s);
    const d = s.d, answers = String(d[2]).split("|").map((a) => a.trim()), good = answers[0], low = (t) => norm(String(t));
    const pool = [];
    const add = (t) => { t = String(t || "").split("|")[0].trim(); if (!t || answers.some((a) => low(a) === low(t)) || pool.some((p) => low(p) === low(t))) return; if (/^[A-ZÀ-Ý]/.test(good) !== /^[A-ZÀ-Ý]/.test(t)) t = (/^[A-ZÀ-Ý]/.test(good) ? t.charAt(0).toUpperCase() : t.charAt(0).toLowerCase()) + t.slice(1); pool.push(t); };
    // Les fausses pistes viennent de la leçon, des plus proches aux plus lointaines : d'abord les autres formes du même mot
    // (même indice entre parenthèses : « (essere) » → sei, è, siamo), puis les propositions d'un exercice à choix qui contient
    // la réponse, enfin les réponses des autres phrases à trous, les plus proches en longueur.
    const m = M[cur.mi], hintOf = (q) => { const h = /\(([^)]+)\)/.exec(String(q || "")); return h ? low(h[1]) : ""; }, h0 = hintOf(d[1]);
    if (h0) shuffle(m.ex.filter((x) => x[0] === "f" && x !== d && hintOf(x[1]) === h0)).forEach((x) => add(x[2]));
    m.ex.forEach((x) => { if (pool.length < 3 && x[0] === "m" && Array.isArray(x[2]) && x[2].some((o) => low(o) === low(good))) shuffle(x[2].slice()).forEach(add); });
    // Leçons courtes : les mots de la leçon, sans leur article, complètent la liste — en premier quand la réponse est elle-même un mot du lexique.
    const byLen = (a) => a.sort((x, y) => Math.abs(x.length - good.length) - Math.abs(y.length - good.length));
    const vw = []; (m.vocab || []).forEach((w) => String(w[0]).split(/[,\/]/).forEach((p) => { p = p.trim().replace(/[?!.…]+$/, "").replace(/^(il|lo|la|i|gli|le|un|uno|una)\s+|^(l'|un')/i, ""); if (p && !/\s/.test(p)) vw.push(p); }));
    const others = () => byLen(m.ex.filter((x) => x[0] === "f" && x !== d).map((x) => String(x[2]).split("|")[0].trim())).forEach(add);
    const lex = () => { if (!/\s/.test(good)) byLen(vw.slice()).forEach(add); };
    if (pool.length < 3) { if (vw.some((w) => low(w) === low(good))) { lex(); if (pool.length < 3) others(); } else { others(); if (pool.length < 3) lex(); } }
    const near = pool.slice(0, 3);
    if (near.length < 2) return baseF(s);
    return baseM({ t: "m", d: ["m", d[1], [good].concat(near), d[3]].concat(d[4] ? [d[4]] : []), retry: s.retry, pushed: s.pushed });
  };
  R.m = function (s) {
    const d = s.d, good = d[2][0];
    if (EASY() || !(/___/.test(d[1]) && good.split(/\s+/).length <= 4 && good.length <= 32)) return baseM(s);
    if (d[4]) body.append(el("p", "fr", d[4]));
    const h = (d[1].match(/___/g) || []).length === 1 && !/___\s*\(/.test(d[1]) ? hint(d[2]) : "";
    body.append(el("p", "q", fmt(h ? d[1].replace("___", "___ (" + h + ")") : d[1])));
    const options = shuffle(d[2].map((t, k) => ({ t, good: k === 0 })));
    body.append(answerBox({ answers: [good], options, onDone: async (r) => {
      let g = r.given;
      if (!r.help) { g = blankOf(d[1], r.given); if (g !== r.given) r.how = judge(g, [good]); }
      // Réponse différente de toutes les propositions : peut-être un autre mot juste.
      if (!r.help && r.how === "no" && !d[2].some((o) => judge(g, [o]) !== "no")) {
        const a = await alt(d[1], good, g, d[3]);
        if (a && a.ok) return fb(true, s, "Juste aussi ! " + esc(a.why) + " Réponse prévue : <b>" + esc(good) + "</b>.", filled(d[1], g), r.given);
        if (a && a.why) r.why = a.why;
      }
      const ok = r.how !== "no", v = verdict(r, good);
      let msg = d[3];
      if (!ok && !r.help) msg = "Réponse : <b>" + esc(good) + "</b>. " + (r.why ? esc(r.why) + " " : "") + msg;
      else if (v) msg = esc(v) + " " + msg;
      if (ok && r.help) msg = "Trouvé avec les propositions. " + msg;
      fb(ok, s, msg, d[1].includes("___") ? filled(d[1], good) : null, r.given);
    } }));
  };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /* Révision du jour : la même série de mots, de quatre manières (écouter, parler, cartes, écrire).
     « Écouter » : on entend le mot, on choisit son sens parmi quatre. « Cartes » : on retourne la carte et on dit si on savait.
     « Parler » et « Écrire » passent par le quiz habituel (du français vers la langue apprise), le micro s'ouvrant tout seul pour « Parler ». */
  const MODE_T = { ear: "Écouter", say: "Parler", cards: "Cartes", write: "Écrire" };
  function quizAlt(cfg) {
    const V = vstat(), ear = cfg.mode === "ear" && canSpeak;
    let pool = shuffle(V[cfg.src] && V[cfg.src].length ? V[cfg.src] : V.all); if (cfg.n) pool = pool.slice(0, cfg.n);
    let i = 0, ok = 0; const miss = [];
    const score = (w, good, help) => {
      if (good) ok++;
      if (good && !help) { if ((S.v || {})[w.key] === 2) setV(w.key, 1); } else { setV(w.key, 2); if (!good) miss.push(w); }
      if (inNb(w.key)) srs(w.key, good && !help);
      bump(); save();
    };
    const after = (w, good) => {
      const f = el("div", "fb " + (good ? "ok" : "ko")); f.setAttribute("role", "status");
      f.append(el("strong", null, good ? cheer() : "À revoir bientôt."));
      const p = el("p"); p.textContent = w.it + " = " + frOnly(w.fr); f.append(p);
      if (canSpeak) f.append(sayBtn(w.it, "Écouter le mot"));
      const nx = btn("Continuer", "primary"); nx.onclick = () => { i++; ask(); }; f.append(nx);
      body.append(f); nx.focus({ preventScroll: true }); f.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    function ask() {
      if (i >= pool.length) return fin();
      const w = pool[i];
      qbar(Math.round(100 * i / pool.length), (i + 1) + " / " + pool.length, "Révision du jour", "← S'entraîner", () => (window.UI ? UI.go("words") : home()));
      body.append(el("div", "kind", "Révision · " + MODE_T[cfg.mode]));
      if (cfg.mode === "cards") {
        const card = el("div", "rv-flash"), q = el("p", "word"); q.textContent = w.it; card.append(q);
        const back = el("p", "rv-back"); back.hidden = true; back.textContent = frOnly(w.fr); card.append(back); body.append(card);
        if (canSpeak) { body.append(sayBtn(w.it)); speak(w.it); }
        body.append(el("p", "fr qz-ask", "Pense à la traduction, puis retourne la carte."));
        // Les deux réponses prennent la place du bouton « Retourner » (dans la barre du bas), une fois la carte retournée.
        const flip = btn("Retourner la carte", "primary"), row = el("div", "rowb rv-judge");
        const yes = btn("Je savais", "primary"), no = btn("À revoir");
        flip.onclick = () => { back.hidden = false; card.classList.add("flipped"); if (canSpeak) speak(w.it); flip.replaceWith(row); yes.focus({ preventScroll: true }); };
        yes.onclick = () => { row.remove(); score(w, true, false); i++; ask(); };
        no.onclick = () => { row.remove(); score(w, false, false); after(w, false); };
        row.append(no, yes); body.append(flip); flip.focus({ preventScroll: true });
        return;
      }
      // Écouter : le mot n'est pas écrit (il s'affiche après la réponse), on choisit son sens.
      const q = el("p", "word" + (ear ? " rv-hidden" : "")); q.textContent = w.it; body.append(q);
      if (ear) { const again = sayBtn(w.it, "Réécouter"); again.classList.add("rv-ear"); body.append(again); setTimeout(() => speak(w.it), 250); }
      body.append(el("p", "fr qz-ask", ear ? "Écoute le mot et choisis son sens." : "Choisis sa traduction."));
      const A = (o) => frOnly(o.fr), others = V.all.filter((o) => A(o) !== A(w) && o.it !== w.it), ds = [];
      const add = (o) => { if (ds.length < 3 && !ds.some((x) => A(x) === A(o))) ds.push(o); };
      shuffle(others.filter((o) => o.mi === w.mi)).slice(0, 2).forEach(add); shuffle(others).forEach(add);
      const g = el("div", "opts");
      shuffle([w].concat(ds)).forEach((o) => {
        const b = el("button", "opt"); b.type = "button"; b.textContent = A(o); if (o === w) b.dataset.k = "0";
        b.onclick = () => {
          [...g.children].forEach((c) => { c.disabled = true; if (c.dataset.k === "0") c.classList.add("ok"); });
          if (o !== w) b.classList.add("ko");
          q.textContent = w.it; q.classList.remove("rv-hidden");
          score(w, o === w, false); after(w, o === w);
        };
        g.append(b);
      });
      body.append(g);
    }
    function fin() {
      qbar(100); const pct = pool.length ? Math.round(100 * ok / pool.length) : 100, e = el("div", "end");
      e.append(el("div", "kind", "Révision terminée"), el("div", "score", pct + " %"));
      e.append(el("p", null, ok + " sur " + pool.length + "." + (miss.length ? " Les mots à revoir restent dans ton carnet." : " Rien à revoir.")));
      if (miss.length) { const ul = el("ul", "miss"); miss.forEach((w) => { const li = el("li"), b = el("b"), sp = el("span"); b.textContent = w.it; sp.textContent = w.fr; li.append(b, sp); ul.append(li); }); e.append(ul); }
      const r = el("div", "rowb"), h = btn("Retour à l'entraînement", "primary");
      h.onclick = () => (window.UI ? UI.go("words") : home());
      if (cfg.src === "due" && vstat().due.length) { const a = btn("Continuer la révision"); a.onclick = () => quizRun(cfg); r.append(a); }
      r.append(h); e.append(r); body.append(e);
    }
    ask();
  }
  window.QZ.modes = MODE_T;

  /* Quiz de vocabulaire */
  quizRun = function (cfg) {
    if (cfg.mode === "ear" || cfg.mode === "cards") return quizAlt(cfg);
    const V = vstat(), toIt = cfg.dir === "fr-it";
    if (cfg.src === "due" && !V.due.length) return home();
    let pool = shuffle(V[cfg.src] && V[cfg.src].length ? V[cfg.src] : V.all); if (cfg.n) pool = pool.slice(0, cfg.n);
    // La prononciation notée entre crochets (« bonjour [shalom] ») ne s'affiche pas dans la question, mais elle est acceptée comme réponse.
    const A = (w) => (toIt ? w.it : frOnly(w.fr)), Q = (w) => (toIt ? frOnly(w.fr) : w.it);
    let i = 0, ok = 0; const miss = [];
    function ask() {
      if (i >= pool.length) return fin();
      const w = pool[i];
      if (cfg.mode) qbar(Math.round(100 * i / pool.length), (i + 1) + " / " + pool.length, "Révision du jour", "← S'entraîner", () => (window.UI ? UI.go("words") : home()));
      else qbar(Math.round(100 * i / pool.length), (i + 1) + " / " + pool.length);
      body.append(el("div", "kind", cfg.mode ? "Révision · " + MODE_T[cfg.mode] : (cfg.src === "due" ? "Révision · " : "") + (toIt ? "Français → " + LN() : cap(T(LN())) + " → français")));
      const q = el("p", "word"); q.textContent = Q(w); body.append(q);
      if (!toIt && canSpeak) body.append(sayBtn(w.it));
      body.append(el("p", "fr qz-ask", cfg.mode === "say" ? "Dis-le à voix haute en " + LN() + " (ou écris-le)." : toIt ? "Écris-le en " + LN() + ", ou dis-le avec le micro." : "Écris sa traduction en français."));
      // « Parler » : le micro s'ouvre tout seul, juste après l'affichage du mot.
      if (cfg.mode === "say" && typeof VO !== "undefined" && VO.available && VO.available()) setTimeout(() => { const m = body.querySelector(".qz .mic, .field .mic"); if (m && !m.classList.contains("on") && document.body.contains(m)) m.click(); }, 450);
      const others = V.all.filter((o) => A(o) !== A(w) && Q(o) !== Q(w)), ds = [];
      const add = (o) => { if (ds.length < 3 && !ds.some((x) => A(x) === A(o))) ds.push(o); };
      shuffle(others.filter((o) => o.mi === w.mi)).slice(0, 2).forEach(add); shuffle(others).forEach(add);
      const options = shuffle([w].concat(ds)).map((o) => ({ t: A(o), good: o === w }));
      body.append(answerBox({ answers: toIt && tl(w.fr) ? [A(w), tl(w.fr)] : [A(w)], options, onDone: (r) => {
        const good = r.how !== "no";
        // Trouvé seul : le mot est su. Avec les propositions ou raté : il va (ou reste) au carnet.
        if (good) ok++;
        if (good && !r.help) { if ((S.v || {})[w.key] === 2) setV(w.key, 1); }
        else { setV(w.key, 2); if (!good) miss.push(w); }
        if (inNb(w.key)) srs(w.key, good && !r.help);
        bump(); save();
        const f = el("div", "fb " + (good ? "ok" : "ko")); f.setAttribute("role", "status");
        f.append(el("strong", null, good ? (r.help ? "Juste, avec un coup de pouce." : cheer()) : "Pas tout à fait."));
        const v = verdict(r, A(w)); if (v) f.append(el("p", null, v));
        if (good && r.help) f.append(el("p", "small", "Le mot reste dans ton carnet pour la prochaine révision."));
        const p = el("p"); p.textContent = w.it + " = " + w.fr; f.append(p);
        if (canSpeak) f.append(sayBtn(w.it, "Écouter le mot"));
        const nx = btn("Continuer", "primary"); nx.onclick = () => { i++; ask(); }; f.append(nx);
        body.append(f); nx.focus({ preventScroll: true }); f.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } }));
    }
    function fin() {
      qbar(100); const pct = Math.round(100 * ok / pool.length), e = el("div", "end");
      e.append(el("div", "kind", "Quiz terminé"), el("div", "score", pct + " %"));
      e.append(el("p", null, ok + " bonnes réponses sur " + pool.length + "." + (miss.length ? " Les mots ratés sont rangés dans ton carnet." : " Aucun mot raté.")));
      if (miss.length) { const ul = el("ul", "miss"); miss.forEach((w) => { const li = el("li"), b = el("b"), sp = el("span"); b.textContent = w.it; sp.textContent = w.fr; li.append(b, sp); ul.append(li); }); e.append(ul); }
      const r = el("div", "rowb"), a = btn("Rejouer", "primary"), c = btn("Changer les réglages"), h = btn(cfg.mode ? "Retour à l'entraînement" : "Retour à l'accueil");
      a.onclick = () => quizRun(cfg); c.onclick = quizSetup; h.onclick = cfg.mode && window.UI ? () => UI.go("words") : home;
      if (cfg.src === "due" || cfg.mode) { if (vstat().due.length && cfg.src === "due") { a.textContent = "Continuer la révision"; r.append(a); } r.append(h); } else r.append(a, c, h);
      e.append(r); body.append(e);
    }
    ask();
  };
})();

/* ---------- Indice dans la langue de l'élève, dans les phrases à trous ----------
   Chaque phrase à trous affiche entre parenthèses la traduction du SEUL mot attendu, à sa forme de base, dans la langue
   de l'app (français, anglais ou espagnol) : « Abito in una strada ___ (calme). » L'élève retrouve le mot, puis l'accorde
   ou le conjugue. Jamais la traduction du reste de la phrase. Les indices d'une leçon sont demandés à Claude une seule fois,
   dès le début de la leçon, vérifiés (un indice court par trou, sinon rien) et gardés sur l'appareil. */
(function () {
  "use strict";
  // frh3 : nouvelle version des indices (les anciens traduisaient parfois toute la phrase).
  const UI = () => (window.I18N && ["en", "es", "de", "pt"].includes(I18N.ui) ? I18N.ui : "fr");
  const KEY = (id) => "ipp-frh3-" + id + (UI() !== "fr" ? "-" + UI() : "");
  const load = (id) => { try { return JSON.parse(localStorage.getItem(KEY(id)) || "{}") || {}; } catch (e) { return {}; } };
  const store = (id, v) => { try { localStorage.setItem(KEY(id), JSON.stringify(v)); } catch (e) { /* rien */ } };
  const answerOf = (x) => Array.isArray(x[2]) ? String(x[2][0]) : String(x[2]).split("|")[0];
  // Hébreu : seulement les phrases hébraïques dont la réponse est en hébreu (pas les questions de lecture « Comment se lit… ? »).
  const holes = (m) => (m.ex || []).concat(m.dq || []).filter((x) => Array.isArray(x) && typeof x[1] === "string" && /___/.test(x[1]) && x[2] != null &&
    (m.course !== "he" || (HEB.test(x[1].replace(/\([^)]*\)/g, "")) && HEB.test(answerOf(x)))));
  const pending = {};
  async function prime(m) {
    if (!m || m.id == null || typeof AI !== "function" || pending[m.id]) return;
    const have = load(m.id), todo = holes(m).filter((x) => !(x[1] in have));
    if (!todo.length) return;
    pending[m.id] = true;
    try {
      const list = todo.map((x, i) => (i + 1) + ". " + x[1] + "  →  mot attendu : " + answerOf(x)).join("\n");
      const tl = C().id === "he" ? "hébreu" : C().id === "es" ? "espagnol" : C().id === "fr" ? "français" : C().id === "en" ? "anglais" : C().id === "de" ? "allemand" : C().id === "pt" ? "portugais" : "italien";
      const nl = { fr: "français", en: "anglais", es: "espagnol", de: "allemand", pt: "portugais" }[UI()];
      const ex = { fr: ["calme", "pouvoir", "au"], en: ["quiet", "can", "to the"], es: ["tranquilo", "poder", "al"], de: ["ruhig", "können", "zum"], pt: ["tranquilo", "poder", "ao"] }[UI()];
      const r = await AI("Pour chaque phrase d'exercice d'" + LN() + " ci-dessous, écris l'indice qui s'affichera entre parenthèses juste après le trou : la traduction en " + nl + " du SEUL mot attendu (pas des autres mots de la phrase), à sa forme de dictionnaire (verbe à l'infinitif, adjectif et nom au masculin singulier). L'élève retrouve ainsi le mot " + tl + " et le met à la bonne forme.\n" +
        "Règles :\n- Ne traduis jamais la phrase ni les autres mots : seulement le mot attendu. Un trou = un indice de 1 à 3 mots.\n- Plusieurs trous dans une phrase : un indice par trou, dans l'ordre, séparés par « / ».\n- Jamais le mot " + tl + " attendu ni une de ses formes. Pour une préposition ou un article, l'équivalent le plus proche en " + nl + ".\n" +
        "- Exemples : « Abito in una strada ___. » → mot attendu : tranquilla → \"" + ex[0] + "\" ; « Domani non ___ venire. » → mot attendu : posso → \"" + ex[1] + "\" ; « Vado ___ cinema. » → mot attendu : al → \"" + ex[2] + "\".\n\n" + list +
        "\n\nRéponds uniquement par un tableau JSON de " + todo.length + " chaînes, dans l'ordre, sans parenthèses.",
        { modelTier: "quick", cache: true, maxTokens: 120 + 40 * todo.length });
      const arr = JSON.parse(String(r.text).replace(/^[^[]*/, "").replace(/[^\]]*$/, ""));
      if (Array.isArray(arr) && arr.length === todo.length) {
        const v = load(m.id);
        todo.forEach((x, i) => { const h = finish(x[1], arr[i], answerOf(x)); if (h) v[x[1]] = h; });
        store(m.id, v); refresh(m, v);
      }
    } catch (e) { /* sans indice : l'exercice reste jouable */ } finally { pending[m.id] = false; }
  }
  // L'indice final : la traduction française, plus ce qui reste utile de l'indice italien d'origine
  // (la personne, ou une contraction comme « in + la »), jamais le mot italien lui-même.
  const PRON = /\b(io|tu|lui|lei|Lei|noi|voi|loro)\b/g;
  function finish(q, fr, answer) {
    const orig = ((q.match(/___\s*\(([^)]*)\)/) || [])[1] || "").trim();
    // Un indice court par trou, sinon rien (jamais une traduction de la phrase entière).
    const holesN = Math.max(1, (q.match(/___/g) || []).length), parts = String(fr || "").split("/").map((x) => x.trim()).filter(Boolean);
    if (!parts.length || parts.length > holesN || parts.some((x) => x.split(/\s+/).length > 4 || /[:;!?]/.test(x)) || String(fr).length > 24 * holesN) return "";
    const banned = new Set((/\+/.test(orig) ? [] : orig.toLowerCase().split(/[\s,;/]+/)).concat(String(answer).toLowerCase().split(/\s+/)).filter((w) => w.length >= 3 && !/^(lui|lei|noi|voi|loro)$/.test(w)));
    let h = String(fr || "").replace(/[<>()]/g, " ").split(/\s+/).filter((w) => !banned.has(w.toLowerCase().replace(/[.,;:!?]/g, ""))).join(" ").replace(/\s*;\s*$/, "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!h) return "";
    const keep = /\+/.test(orig) ? orig : (orig.match(PRON) || []).join(", ");
    return keep && !h.includes(keep) ? h + " ; " + keep : h;
  }
  function withHint(q, h) {
    if (!h || q.includes("(" + h + ")")) return q;
    if ((q.match(/___/g) || []).length > 1) return q.replace(/\s*([.!?…]*)$/, " (" + h + ")$1");
    if (/___\s*\([^)]*\)/.test(q)) return q.replace(/___\s*\([^)]*\)/, "___ (" + h + ")");
    return q.replace("___", "___ (" + h + ")");
  }
  // Indices arrivés pendant l'exercice : la phrase affichée est complétée tant que la réponse n'est pas donnée.
  function refresh(m, v) {
    if (typeof cur === "undefined" || !cur || M[cur.mi] !== m || !body) return;
    const s = cur.q[cur.i]; if (!s || !s.d || !(s.d[1] in v)) return;
    const p = body.querySelector("p.q"), done = body.querySelector(".fb");
    if (p && !done && p.dataset.frh !== "1") { p.innerHTML = fmt(withHint(s.d[1], v[s.d[1]])); p.dataset.frh = "1"; }
  }
  window.FRH = { prime, withHint, finish, get: (id) => load(id) };
  if (typeof R === "undefined") return;
  ["m", "f"].forEach((k) => {
    const base = R[k];
    R[k] = function (s) {
      try {
        const m = M[cur.mi]; prime(m);
        const h = s && s.d && /___/.test(s.d[1]) && load(m.id)[s.d[1]];
        if (h) { const d = s.d.slice(); d[1] = withHint(s.d[1], h); return base.call(this, Object.assign({}, s, { d, orig: s.d })); }
      } catch (e) { /* rien */ }
      return base.call(this, s);
    };
  });
  Object.keys(R).forEach((k) => { if (k === "m" || k === "f") return; const f = R[k]; R[k] = function () { try { if (cur) prime(M[cur.mi]); } catch (e) { /* rien */ } return f.apply(this, arguments); }; });
})();

/* ---------- Sommaire de la leçon : reprendre où l'on veut ----------
   Cours, vocabulaire, exercices, dialogue, questions, conversation orale : chaque partie s'ouvre d'un toucher,
   depuis la barre de la leçon, depuis l'écran de fin, et quand on rouvre une leçon déjà terminée. */
(function () {
  "use strict";
  if (typeof go !== "function" || typeof show !== "function") return;
  const NAMES = { l: "Le cours", v: "Vocabulaire", x: "Exercices", d: "Dialogue", dq: "Questions sur le dialogue", r: "Deuxième chance" };
  const EXO = new Set(["m", "f", "o", "p"]);
  // Les parties d'une leçon, d'après la suite de ses écrans.
  function parts(q) {
    const out = []; let seenD = false;
    q.forEach((s, i) => {
      const k = s.retry ? "r" : s.t === "l" ? "l" : s.t === "v" ? "v" : s.t === "d" ? "d" : EXO.has(s.t) ? (seenD ? "dq" : "x") : "x";
      if (s.t === "d") seenD = true;
      const last = out[out.length - 1];
      if (last && last.k === k) { last.n++; last.end = i; } else out.push({ k, name: NAMES[k], at: i, end: i, n: 1 });
    });
    return out;
  }
  const count = (p) => p.k === "l" ? p.n + (p.n > 1 ? " écrans" : " écran") : p.k === "v" ? "Les mots de la leçon" : p.k === "d" ? "Lire et écouter" : p.n + (p.n > 1 ? " questions" : " question");
  const ICONS = {
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };
  function jump(i) { cur.i = Math.max(0, Math.min(i, cur.q.length - 1)); persist(); show(); }
  function sheet(mi, mode) {
    const m = M[mi]; if (!m) return;
    const old = document.querySelector(".lmap"); if (old) old.remove();
    const here = cur && cur.mi === mi && cur.i < cur.q.length ? cur.i : -1;
    const ps = parts(cur && cur.mi === mi ? cur.q : screens(m));
    const sh = el("div", "wsheet lmap"); sh.setAttribute("role", "dialog"); sh.setAttribute("aria-label", "Sommaire de la leçon");
    const close = () => { sh.classList.remove("in"); setTimeout(() => sh.remove(), 180); document.removeEventListener("pointerdown", outside, true); };
    const outside = (e) => { if (!sh.contains(e.target)) close(); };
    const top = el("div", "ws-top"), t = el("b", "ws-word"); t.textContent = mode === "done" ? "Par où reprendre ?" : "Sommaire";
    const x = el("button", "icon-btn ws-x"); x.type = "button"; x.setAttribute("aria-label", "Fermer"); x.innerHTML = ICONS.x; x.onclick = close;
    top.append(t, x); sh.append(top);
    const sub = el("p", "ws-lem"); sub.textContent = m.st; sh.append(sub);
    const list = el("div", "lmap-list");
    const row = (name, small, cur_, fn) => {
      const b = el("button", "lmap-row" + (cur_ ? " here" : "")); b.type = "button";
      const s1 = el("b"); s1.textContent = name; const s2 = el("small"); s2.textContent = small; b.append(s1, s2);
      b.onclick = () => { close(); fn(); }; list.append(b);
    };
    ps.forEach((p) => row(p.name, (here >= p.at && here <= p.end ? "Tu es ici · " : "") + count(p), here >= p.at && here <= p.end, () => {
      if (cur && cur.mi === mi && cur.i <= cur.q.length) jump(p.at); else { baseGo(mi); jump(p.at); }
    }));
    if (AI && m.scenario) row("Conversation orale", "Mettre la leçon en pratique à l'oral", false, () => conv(mi));
    if (mode === "done") row("Tout refaire depuis le début", "La leçon complète", false, () => { baseGo(mi); jump(0); });
    sh.append(list); document.body.append(sh);
    requestAnimationFrame(() => sh.classList.add("in"));
    setTimeout(() => document.addEventListener("pointerdown", outside, true), 0);
    const f = list.querySelector(".here") || list.querySelector(".lmap-row"); if (f) f.focus({ preventScroll: true });
  }
  // Une leçon déjà terminée : on choisit la partie au lieu de tout recommencer.
  const baseGo = go;
  go = function (mi) {
    const m = M[mi], st = (m && S[m.id]) || {};
    if (st.done && !st.i) return sheet(mi, "done");
    return baseGo.apply(this, arguments);
  };
  window.go = go;
  // Bouton « Sommaire » dans la barre de la leçon, et « Revoir une partie » à la fin.
  const baseShow = show;
  show = function () {
    baseShow.apply(this, arguments);
    try {
      const sub = root.querySelector(".bar .sub"), mi = cur && cur.mi;
      if (sub && mi != null) {
        const b = el("button", "linkbtn icon-btn lmap-btn"); b.type = "button"; b.innerHTML = ICONS.list;
        b.setAttribute("aria-label", "Sommaire de la leçon"); b.title = "Sommaire"; b.onclick = () => sheet(mi);
        const c = sub.querySelector(".count"); sub.insertBefore(b, c || null);
      }
      const e = body && body.querySelector(".end .rowb");
      if (e && mi != null) { const r = btn("Revoir une partie de la leçon"); r.onclick = () => sheet(mi); const last = e.lastElementChild; e.insertBefore(r, last); }
    } catch (err) { /* rien */ }
  };
  window.LMAP = { open: sheet, parts };
})();
