// Les calculs du cockpit, sans affichage : testés par tests/cockpit.cjs. D = réponse du serveur, P = programme.json.
(function (racine) {
  const J = 864e5, MIN = 500; // 500 caractères dits par le prof ≈ une minute (même règle que le serveur, TALK_CHARS_PER_MIN)
  const jourDe = (d) => Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / J);
  const isoDe = (k) => new Date(k * J).toISOString().slice(0, 10);
  const jourIso = (s) => Math.floor(Date.parse(s.slice(0, 10) + "T00:00:00Z") / J);
  const somme = (a, f) => a.reduce((n, x) => n + f(x), 0);

  function index(P) {
    const cle = {}, pays = {};
    for (const [c, co] of Object.entries(P.cours)) co.unites.forEach((u, n) => u.lecons.forEach(([k, t]) => { cle[k] = { c, n, t }; }));
    for (const [p, z] of Object.entries(P.fuseaux)) z.split(" ").forEach((x) => { pays[x] = p; });
    return { cle, pays };
  }
  // Même règle d'accès que le serveur (premiumSub) : trois jours de grâce après la fin.
  function etatAbo(a, now) {
    if (!a || a.status === "none") return "aucun";
    if (a.status === "comp") return "offert";
    const enCours = !a.period_end || Date.parse(a.period_end) > now - 3 * J;
    if (a.status === "canceled" || !enCours) return "fini";
    return a.status === "trialing" ? "essai" : "payant";
  }
  function eleve(e, P, I, t, now) {
    const p = e.prog || {}, jours = {};
    for (const [k, n] of Object.entries(p.jours || {})) jours[k] = n;
    const actifs = new Set(Object.keys(jours).map(Number)), usage = {};
    for (const [d, appels, ecoute, lu, oral] of e.usage) { const k = jourIso(d); usage[k] = { appels, ecoute, lu, oral }; if (appels || ecoute || lu || oral) actifs.add(k); }
    const cours = {}; let perso = 0;
    const note = (k, fait, score) => {
      const i = I.cle[k]; if (!i) { if (fait) perso++; return; }
      const c = cours[i.c] = cours[i.c] || { lecons: 0, unites: {}, scores: [] }, u = c.unites[i.n] = c.unites[i.n] || { faites: {}, entamees: {} };
      if (fait) { c.lecons++; u.faites[k] = score; if (score != null) c.scores.push(score); } else u.entamees[k] = true;
    };
    for (const [k, s] of Object.entries(p.faites || {})) note(k, true, s);
    for (const k of p.entamees || []) note(k, false);
    for (const [c, x] of Object.entries(cours)) {
      for (const [n, u] of Object.entries(x.unites)) u.finie = P.cours[c].unites[n].lecons.every(([k]) => k in u.faites);
      x.unitesFinies = Object.values(x.unites).filter((u) => u.finie).length;
      x.derniere = Math.max(...Object.keys(x.unites).map(Number));
    }
    const autres = somme(Object.values(p.langues || {}), (n) => n), total = somme(Object.values(jours), (n) => n);
    const reponses = Object.fromEntries(Object.entries({ it: Math.max(0, total - autres), ...(p.langues || {}) }).filter(([, n]) => n > 0));
    const vu = actifs.size ? Math.max(...actifs) : null, ins = jourDe(new Date(e.inscrit)), abo = etatAbo(e.abo, now);
    const lecons = somme(Object.values(cours), (c) => c.lecons) + perso;
    return { ...e, jours, usage, actifs, cours, perso, reponses, totalReponses: total, lecons, unites: somme(Object.values(cours), (c) => c.unitesFinies), vu, ins, abo, aboBrut: e.abo,
      pays: e.rappel && I.pays[e.rappel.tz] || null, langue: p.cours && (Object.keys(cours).length || total) ? p.cours : null,
      oral: (n) => somme(Object.entries(usage).filter(([k]) => +k > t - n), ([, u]) => u.oral) / MIN,
      joursActifs: (n) => [...actifs].filter((k) => k > t - n && k <= t).length,
      statut: vu == null ? "jamais" : t - vu < 7 ? "actif" : t - vu < 30 ? "pause" : "parti" };
  }
  const prixMois = (a, prix) => { const g = a.tier === "expert" ? prix.expert : prix; return a.plan === "yearly" ? g.yearly / 12 : g.monthly; };

  function calculer(D, P, { periode = 30, moi = false, now = Date.now() } = {}) {
    const I = index(P), t = jourDe(new Date(now));
    const E = D.eleves.filter((e) => moi || !e.moi).map((e) => eleve(e, P, I, t, now));
    const serie = (f) => Array.from({ length: periode }, (_, i) => { const k = t - periode + 1 + i; return [isoDe(k), f(k)]; });
    const actifsSur = (n, fin = t) => E.filter((e) => [...e.actifs].some((k) => k > fin - n && k <= fin)).length;
    const classer = (xs) => { const m = {}; xs.forEach((x) => { m[x] = (m[x] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
    const murs = (n) => E.filter((e) => t - e.ins >= n);
    const payants = E.filter((e) => e.abo === "payant"), essais = E.filter((e) => e.abo === "essai");
    const finis = E.filter((e) => e.aboBrut && e.aboBrut.trial_used && (e.abo === "payant" || e.abo === "fini"));
    return { E, t,
      inscrits: E.length, nouveaux: E.filter((e) => e.ins > t - periode).length,
      auj: actifsSur(1), a7: actifsSur(7), a7avant: actifsSur(7, t - 7), aPeriode: actifsSur(periode),
      essais: essais.length, payants: payants.length, offerts: E.filter((e) => e.abo === "offert").length,
      mrr: somme(payants, (e) => prixMois(e.aboBrut, D.prix)) / 100, quittent: payants.concat(essais).filter((e) => e.aboBrut.cancel_at_period_end).length,
      essaisFinis: finis.length, essaisGagnes: finis.filter((e) => e.abo === "payant").length,
      etapes: [["Inscrits", E.length], ["Ont répondu à une question", E.filter((e) => e.totalReponses > 0 || e.lecons > 0).length], ["Ont fini une leçon", E.filter((e) => e.lecons > 0).length],
        ["Ont fini une unité", E.filter((e) => e.unites > 0).length], ["Ont commencé un essai ou un abonnement", E.filter((e) => e.aboBrut && (e.aboBrut.trial_used || ["essai", "payant"].includes(e.abo)) && e.abo !== "offert").length], ["Paient aujourd'hui", payants.length]],
      j1: [murs(1).filter((e) => e.actifs.has(e.ins + 1)).length, murs(1).length],
      j7: [murs(7).filter((e) => [...e.actifs].some((k) => k >= e.ins + 7)).length, murs(7).length],
      parJour: { actifs: serie((k) => E.filter((e) => e.actifs.has(k)).length), inscrits: serie((k) => E.filter((e) => e.ins === k).length),
        reponses: serie((k) => somme(E, (e) => e.jours[k] || 0)), oral: serie((k) => Math.round(somme(E, (e) => (e.usage[k] || { oral: 0 }).oral) / MIN)),
        lecons: serie((k) => somme(E, (e) => e.lecons90[k] || 0)) },
      langues: classer(E.flatMap((e) => Object.keys({ ...e.cours, ...e.reponses }))), pays: classer(E.map((e) => e.pays).filter(Boolean)), paysInconnus: E.filter((e) => !e.pays).length,
      ui: classer(E.map((e) => e.prog && e.prog.ui).filter(Boolean)), raisons: classer(E.flatMap((e) => (e.prog && e.prog.raisons) || [])),
      rappels: E.filter((e) => e.rappel && e.rappel.enabled).length,
      fil: E.flatMap((e) => e.leconsRecentes.map(([d, titre, pct]) => ({ d, titre, pct, e }))).sort((a, b) => (a.d < b.d ? 1 : -1)) };
  }
  // Une langue, unité par unité : combien l'ont commencée, combien l'ont finie, et qui s'y est arrêté (aucune activité depuis 7 jours).
  function parcours(E, P, c) {
    const us = P.cours[c].unites.map((u, n) => {
      const ici = E.filter((e) => e.cours[c] && e.cours[c].unites[n]);
      return { ...u, n, commencee: ici.length, finie: ici.filter((e) => e.cours[c].unites[n].finie).length, arretes: ici.filter((e) => e.cours[c].derniere === n && e.statut !== "actif") };
    });
    const lecons = P.cours[c].unites.flatMap((u, n) => u.lecons.map(([k, titre]) => {
      const s = E.map((e) => e.cours[c] && e.cours[c].unites[n] && e.cours[c].unites[n].faites[k]).filter((x) => x !== undefined), notes = s.filter((x) => x != null);
      return { titre, unite: u.t, faites: s.length, score: notes.length ? Math.round(somme(notes, (x) => x) / notes.length) : null };
    })).filter((l) => l.faites);
    return { unites: us, lecons, eleves: E.filter((e) => e.cours[c]).length };
  }
  // Prépare une fois les leçons datées de chaque élève (90 derniers jours).
  const brut = calculer;
  const avec = (D, P, o) => brut({ ...D, eleves: D.eleves.map((e) => { const l = {}; e.lecons.forEach(([d]) => { const k = jourDe(new Date(d)); l[k] = (l[k] || 0) + 1; }); return { ...e, lecons90: l, leconsRecentes: e.lecons.slice().sort((a, b) => (a[0] < b[0] ? 1 : -1)) }; }) }, P, o);
  // Téléchargements relevés chez Apple, jour par jour. Un jour sans rapport vaut null, jamais zéro.
  function telechargements(a, periode) {
    const jours = Object.keys((a && a.ventes) || {}).sort(); if (!jours.length) return null;
    const somme = (v) => Object.values(v.pays || {}).reduce((n, x) => n + x, 0), tri = (o) => Object.entries(o).filter((x) => x[1] > 0).sort((x, y) => y[1] - x[1]);
    const rang = (d) => Date.parse(d + "T00:00:00Z") / J, fin = rang(jours[jours.length - 1]), deb = rang(jours[0]), tot = {}, src = {}, tous = [];
    for (let k = deb; k <= fin; k++) { const d = isoDe(k), v = a.ventes[d], e = (a.essais || {})[d]; tous.push({ jour: d, n: v ? somme(v) : null, pays: v ? tri(v.pays || {}) : [], encore: v ? v.encore || 0 : null, essais: e ? e.debuts : null }); }
    jours.forEach((d) => Object.entries(a.ventes[d].pays || {}).forEach(([p, n]) => { tot[p] = (tot[p] || 0) + n; }));
    Object.values(a.sources || {}).forEach((x) => x.lignes.forEach(([, s, n]) => { src[s] = (src[s] || 0) + n; }));
    const t = (l, c = "n") => l.reduce((n, x) => n + (x[c] || 0), 0), vus = tous.slice(-periode);
    return { total: t(tous), sept: t(tous.slice(-7)), avant: t(tous.slice(-14, -7)), essais: t(tous, "essais"), us: tot.US || 0, pays: tri(tot), sources: tri(src), serie: vus.map((x) => [x.jour, x.n]), jours: vus, manquants: vus.filter((x) => x.n == null).map((x) => x.jour), dernier: jours[jours.length - 1] };
  }

  const API = { calculer: avec, parcours, telechargements, jourDe, isoDe, etatAbo };
  if (typeof module !== "undefined") module.exports = API; else racine.CALCUL = API;
})(typeof window === "undefined" ? globalThis : window);
