// Cockpit de NOE : la page du propriétaire. Aucune donnée ici : tout vient du serveur, qui vérifie le compte à chaque demande.
(() => {
  "use strict";
  const { calculer, parcours, telechargements, jourDe, isoDe } = window.CALCUL, CFG = window.APP_CONFIG, $ = (id) => document.getElementById(id);
  const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { storageKey: "noe-cockpit", flowType: "implicit", detectSessionInUrl: false } });
  let D = null, P = null, X = null;
  const V = { onglet: "ensemble", periode: 30, moi: false, q: "", statut: "tous", tri: "vu", sens: -1, langue: null, max: 100 };

  /* ---------- Petits outils ---------- */
  // Les prénoms et titres viennent des élèves : toujours posés comme du texte, jamais comme du HTML.
  function h(nom, attrs, ...enfants) {
    const e = document.createElement(nom);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) e[k] = v; else if (k === "style") e.style.cssText = v; else e.setAttribute(k, v === true ? "" : v); }
    e.append(...enfants.flat(9).filter((x) => x != null && x !== false).map((x) => (x instanceof Node ? x : document.createTextNode(String(x))))); return e;
  }
  const nb = (n, d = 0) => (n == null ? "–" : Number(n).toLocaleString("fr-FR", { maximumFractionDigits: d }));
  const s = (n, un, des) => nb(n) + " " + (Math.abs(n) < 2 ? un : des || un + "s");
  const euros = (n) => Number(n).toLocaleString("fr-FR", { style: "currency", currency: (D.prix.currency || "eur").toUpperCase(), maximumFractionDigits: n % 1 ? 2 : 0 });
  const date = (x, o = { day: "numeric", month: "short" }) => new Date(x).toLocaleDateString("fr-FR", o), dateIso = (k) => date(k + "T12:00:00");
  const longue = { day: "numeric", month: "long", year: "numeric" };
  const ilya = (k) => { if (k == null) return "Jamais"; const n = X.t - k; return n <= 0 ? "Aujourd'hui" : n === 1 ? "Hier" : n < 31 ? "Il y a " + n + " jours" : "Le " + dateIso(isoDe(k)); };
  const regions = new Intl.DisplayNames(["fr"], { type: "region" });
  const pays = (c) => { try { return regions.of(c); } catch { return c; } };
  const cours = (c) => (P.cours[c] ? P.cours[c].nom : c);
  const UI = { fr: "Français", en: "Anglais", es: "Espagnol", de: "Allemand", pt: "Portugais" };
  const RAISONS = { voyage: "Voyager", proches: "Parler avec des proches", travail: "Travail", culture: "Culture", plaisir: "Plaisir" };
  const STATUT = { actif: ["Actif", "v"], pause: ["En pause", "o"], parti: ["Parti", "r"], jamais: ["Pas commencé", ""] };
  const ABO = { essai: ["Essai", "p"], payant: ["Payant", "v"], offert: ["Offert", ""], fini: ["Terminé", "o"], aucun: ["Aucun", ""] };
  const badge = ([t, c]) => h("span", { class: "badge " + c }, t);
  const formule = (a) => (a.tier === "expert" ? "Expert" : "Premium") + (a.plan === "yearly" ? " annuel" : a.plan === "monthly" ? " mensuel" : "");
  const nomDe = (e) => e.prenom || e.email.split("@")[0] || "Sans prénom";

  const bulle = $("bulle");
  const montrer = (el, t) => { bulle.textContent = t; bulle.hidden = false; const r = el.getBoundingClientRect(), b = bulle.getBoundingClientRect();
    bulle.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)) + "px"; bulle.style.top = Math.max(8, r.top - b.height - 6) + "px"; };
  const cacher = () => { bulle.hidden = true; };
  addEventListener("scroll", cacher, true);

  /* ---------- Blocs ---------- */
  const carte = (titre, sous, ...c) => h("section", { class: "carte" }, h("div", { class: "haut" }, h("div", null, h("h2", null, titre), sous && h("p", { class: "petit" }, sous))), c);
  const entier = (c) => { c.classList.add("entier"); return c; };
  const tuile = (nom, valeur, dessous) => h("div", { class: "tuile" }, h("span", { class: "sous" }, nom), h("b", null, valeur), dessous && h("span", { class: "petit" }, dessous));
  const tuiles = (...t) => h("div", { class: "tuiles" }, t);
  const vide = (t) => h("p", { class: "vide" }, t);
  // Des colonnes par jour, avec le détail au survol ou au toucher, et les mêmes chiffres en tableau.
  function colonnes(titre, sous, serie, unite, dire = (n) => s(n, unite[0], unite[1]), court = nb) {
    const max = Math.max(...serie.map((x) => x[1]), 0), total = serie.reduce((n, x) => n + x[1], 0);
    const c = carte(titre, sous); if (!total) { c.append(vide("Rien sur cette période.")); return c; }
    const g = h("div", { class: "colonnes", "data-max": court(max), role: "img", "aria-label": titre + ", maximum " + court(max) + " par jour" },
      serie.map(([d, n]) => { const i = h("i", { class: n == null ? "sans" : null, style: "--h:" + (n ? Math.max(2, 100 * n / max) : 0) + "%" }); const f = () => montrer(i, dateIso(d) + "\n" + (n == null ? "Pas encore de chiffre" : dire(n))); i.onmouseenter = f; i.onclick = f; i.onmouseleave = cacher; return i; }));
    const tab = h("div", { class: "defile", hidden: true }, h("table", null, h("tbody", null, serie.slice().reverse().filter((x) => x[1]).map(([d, n]) => h("tr", null, h("td", null, dateIso(d)), h("td", { class: "num" }, court(n)))))));
    const axe = h("div", { class: "axe" }, h("span", null, dateIso(serie[0][0])), h("span", null, dateIso(serie[Math.floor(serie.length / 2)][0])), h("span", null, dateIso(serie[serie.length - 1][0])));
    const b = h("button", { class: "lien", type: "button", onclick: () => { const t = tab.hidden; tab.hidden = !t; g.hidden = axe.hidden = t; b.textContent = t ? "Graphique" : "Tableau"; } }, "Tableau");
    c.querySelector(".haut").append(b); c.append(g, axe, tab); return c;
  }
  const barres = (rows, total) => { const max = total || Math.max(...rows.map((r) => r[1]), 1); return h("div", { class: "barres" }, rows.map(([nom, n, val]) => h("div", { class: "barre" }, h("span", { class: "nom" }, nom), h("span", { class: "val" }, val || nb(n)), h("span", { class: "rail" }, h("i", { style: "width:" + 100 * n / max + "%" }))))); };
  const seg = (choix, actuel, f, nom) => h("div", { class: "seg", role: "group", "aria-label": nom }, choix.map(([v, t]) => h("button", { type: "button", "aria-pressed": String(v === actuel), onclick: () => f(v) }, t)));
  const maj = (o) => { Object.assign(V, o); rendre(); };
  const tableau = (cls, tetes, lignes) => h("section", { class: "carte plate" }, h("div", { class: "defile" }, h("table", { class: cls }, h("thead", null, h("tr", null, tetes.map((t) => h("th", { class: "etiq" + (t[1] ? " num" : ""), scope: "col" }, t[0])))), h("tbody", null, lignes))));
  const entete = (titre, sous, filtres) => h("div", { class: "tete" }, h("div", null, h("h1", null, titre), h("p", { class: "sous" }, sous)), filtres && h("div", { class: "filtres" }, filtres));
  const periode = () => seg([[7, "7 jours"], [30, "30 jours"], [90, "90 jours"]], V.periode, (v) => maj({ periode: v }), "Période");
  const pct = ([a, b]) => (b ? Math.round(100 * a / b) + " %" : "–");

  /* ---------- Vue d'ensemble ---------- */
  function ensemble() {
    const dl = telechargements((D.externe || {}).apple, V.periode);
    return [entete("Vue d'ensemble", "L'usage de NOE, à jour à " + new Date(D.le).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }), periode()),
      D.manque.length ? h("p", { class: "note" }, "Certaines données n'ont pas pu être lues : " + D.manque.join(", ") + ".") : null,
      tuiles(tuile("Téléchargements", dl ? nb(dl.total) : "–", dl ? "+" + nb(dl.sept) + " en 7 jours" : "Aucun relevé d'Apple"), tuile("Inscrits", nb(X.inscrits), "+" + nb(X.nouveaux) + " en " + V.periode + " jours"), tuile("Actifs sur 7 jours", nb(X.a7), nb(X.a7avant) + " la semaine d'avant"), tuile("Actifs aujourd'hui", nb(X.auj), nb(X.aPeriode) + " en " + V.periode + " jours"),
        tuile("Essais en cours", nb(X.essais), X.quittent ? s(X.quittent, "résiliation prévue", "résiliations prévues") : "Aucune résiliation prévue"), tuile("Abonnés payants", nb(X.payants), X.offerts ? s(X.offerts, "accès offert", "accès offerts") : null),
        tuile("Revenu mensuel estimé", euros(X.mrr), "Prix publics, avant la part d'Apple"), tuile("Essais devenus payants", pct([X.essaisGagnes, X.essaisFinis]), nb(X.essaisGagnes) + " sur " + s(X.essaisFinis, "essai terminé", "essais terminés"))),
      h("div", { class: "grille" },
        parJourDl(dl, true),
        colonnes("Élèves actifs par jour", "Ont répondu à une question ou parlé à un personnage", X.parJour.actifs, ["élève"]),
        colonnes("Nouveaux inscrits par jour", null, X.parJour.inscrits, ["inscrit"]),
        carte("De l'inscription au paiement", "Depuis le début", barres(X.etapes.map(([n, v]) => [n, v, nb(v) + (X.inscrits ? " · " + Math.round(100 * v / X.inscrits) + " %" : "")]), X.inscrits || 1)),
        carte("Reviennent-ils ?", "Parmi ceux inscrits depuis assez longtemps", barres([["Le lendemain de l'inscription", X.j1[0], pct(X.j1) + " · " + X.j1[0] + " sur " + X.j1[1]], ["Une semaine après ou plus tard", X.j7[0], pct(X.j7) + " · " + X.j7[0] + " sur " + X.j7[1]]], Math.max(X.j1[1], 1)), h("p", { class: "petit", style: "margin-top:16px" }, s(X.rappels, "élève a activé", "élèves ont activé") + " les rappels.")),
        colonnes("Leçons terminées par jour", null, X.parJour.lecons, ["leçon"]),
        colonnes("Conversation orale par jour", "Minutes dites par les personnages, environ", X.parJour.oral, ["minute"]),
        carte("Langues apprises", "Un élève peut en suivre plusieurs", X.langues.length ? barres(X.langues.map(([c, n]) => [cours(c), n])) : vide("Personne n'a encore commencé.")),
        carte("Pays", "Estimé d'après le fuseau horaire des rappels", X.pays.length ? barres(X.pays.slice(0, 8).map(([c, n]) => [pays(c), n])) : null, h("p", { class: "petit", style: "margin-top:16px" }, "Pays inconnu pour " + s(X.paysInconnus, "élève") + " : l'app ne l'enregistre pas.")),
        carte("Pourquoi ils apprennent", "Réponses données à l'inscription", X.raisons.length ? barres(X.raisons.map(([r, n]) => [RAISONS[r] || r, n])) : vide("Aucune réponse.")),
        entier(carte("Dernières leçons terminées", null, X.fil.length ? h("ul", { class: "fil" }, X.fil.slice(0, 5).map((f) => h("li", null, h("button", { class: "qui", type: "button", onclick: () => ouvrir(f.e) }, h("b", null, nomDe(f.e)), h("span", null, f.titre + (f.pct != null ? " · " + f.pct + " %" : ""))), h("span", { class: "petit" }, date(f.d))))) : vide("Aucune leçon terminée depuis 90 jours."))))];
  }

  /* ---------- Élèves ---------- */
  const TRIS = { nom: (e) => nomDe(e).toLowerCase(), pays: (e) => (e.pays ? pays(e.pays) : "\uffff"), vu: (e) => e.vu ?? -1, jours: (e) => e.joursActifs(30), lecons: (e) => e.lecons, unites: (e) => e.unites, oral: (e) => e.oral(30), abo: (e) => ["payant", "essai", "fini", "offert", "aucun"].indexOf(e.abo), inscrit: (e) => e.ins };
  function liste() {
    const q = V.q.trim().toLowerCase(), f = { tous: () => true, actif: (e) => e.statut === "actif", pause: (e) => e.statut === "pause" || e.statut === "parti", jamais: (e) => e.statut === "jamais", essai: (e) => e.abo === "essai", payant: (e) => e.abo === "payant" }[V.statut];
    const r = X.E.filter((e) => f(e) && (!q || (e.prenom + " " + e.email).toLowerCase().includes(q))), k = TRIS[V.tri];
    return r.sort((a, b) => { const x = k(a), y = k(b); return (x < y ? -1 : x > y ? 1 : 0) * V.sens; });
  }
  function tableEleves() {
    const r = liste(), t = (id, nom, num) => [h("button", { type: "button", onclick: () => majEleves({ sens: V.tri === id ? -V.sens : id === "nom" || id === "pays" ? 1 : -1, tri: id }) }, nom + (V.tri === id ? (V.sens < 0 ? " ↓" : " ↑") : "")), num];
    if (!r.length) return h("section", { class: "carte" }, vide("Aucun élève ne correspond à cette recherche."));
    const L = (c, ...x) => h("td", { class: "large" + (c ? " num" : "") }, x);
    const tab = tableau("eleves", [t("nom", "Élève"), t("vu", "Activité"), t("pays", "Pays"), ["Apprend"], t("jours", "Jours /30", 1), t("lecons", "Leçons", 1), t("unites", "Unités", 1), t("oral", "Oral /30 j", 1), t("abo", "Formule"), t("inscrit", "Inscrit")],
      r.slice(0, V.max).map((e) => h("tr", { class: "clic", onclick: () => ouvrir(e) },
        h("td", null, h("button", { class: "qui", type: "button" }, h("b", null, nomDe(e)), h("span", null, e.email)), h("span", { class: "mince petit" }, [e.langue && cours(e.langue), e.lecons && s(e.lecons, "leçon"), e.pays && pays(e.pays), e.abo !== "aucun" && ABO[e.abo][0]].filter(Boolean).join(" · "))),
        h("td", { class: "etat petit" }, badge(STATUT[e.statut]), h("br"), ilya(e.vu)),
        L(0, e.pays ? pays(e.pays) : "–"), L(0, e.langue ? cours(e.langue) : "–"), L(1, nb(e.joursActifs(30))), L(1, nb(e.lecons)), L(1, nb(e.unites)), L(1, nb(e.oral(30)) + " min"), L(0, badge(ABO[e.abo])), L(0, date(e.inscrit)))));
    return h("div", { class: "pile" }, tab, r.length > V.max && h("button", { class: "btn", type: "button", onclick: () => majEleves({ max: V.max + 200 }) }, "Afficher plus (" + nb(r.length - V.max) + " restants)"));
  }
  function majEleves(o) { Object.assign(V, o); $("eleves").replaceChildren(tableEleves()); const c = $("compte"); if (c) c.textContent = s(liste().length, "élève"); }
  function eleves() {
    const champ = h("input", { class: "champ", type: "search", placeholder: "Prénom ou e-mail", "aria-label": "Chercher un élève", oninput: () => majEleves({ q: champ.value }) }); champ.value = V.q;
    const choix = h("select", { class: "champ", "aria-label": "Filtrer les élèves", onchange: () => majEleves({ statut: choix.value }) }, [["tous", "Tous"], ["actif", "Actifs (7 jours)"], ["pause", "En pause ou partis"], ["jamais", "Pas commencé"], ["essai", "En essai"], ["payant", "Payants"]].map(([v, t]) => h("option", { value: v, selected: v === V.statut }, t)));
    const moi = h("label", { class: "sous" }, h("input", { type: "checkbox", checked: V.moi, onchange: (ev) => maj({ moi: ev.target.checked }) }), " Inclure mes comptes");
    return [entete("Élèves", h("span", { id: "compte" }, s(liste().length, "élève")), [champ, choix, moi]), h("div", { id: "eleves" }, tableEleves())];
  }

  /* ---------- Fiche d'un élève ---------- */
  function ouvrir(e) {
    const d = $("fiche"), jours = Array.from({ length: 90 }, (_, i) => { const k = X.t - 89 + i; return [isoDe(k), e.jours[k] || 0]; }), a = e.aboBrut, p = e.prog || {};
    const paire = (k, v) => v && [h("dt", null, k), h("dd", null, v)];
    const score = (x) => (x.length ? Math.round(x.reduce((n, v) => n + v, 0) / x.length) + " % de réussite" : null);
    d.replaceChildren(h("div", { class: "fiche" },
      h("div", { class: "tete" }, h("div", null, h("h1", { id: "fiche-nom" }, nomDe(e)), h("p", { class: "sous", style: "overflow-wrap:anywhere" }, e.email), h("p", { style: "margin-top:8px;display:flex;gap:6px;flex-wrap:wrap" }, badge(STATUT[e.statut]), a && e.abo !== "aucun" && badge(ABO[e.abo]), e.moi && badge(["Propriétaire", ""]))), h("button", { class: "btn", type: "button", onclick: () => d.close() }, "Fermer")),
      tuiles(tuile("Dernière activité", ilya(e.vu)), tuile("Jours actifs", nb(e.joursActifs(30)), "en 30 jours"), tuile("Leçons finies", nb(e.lecons), e.perso ? "dont " + s(e.perso, "personnelle") : null), tuile("Unités finies", nb(e.unites)), tuile("Réponses", nb(e.totalReponses), "en 120 jours"), tuile("Oral", nb(e.oral(90)) + " min", "en 90 jours")),
      colonnes("Réponses par jour", "90 derniers jours", jours, ["réponse"]),
      ...Object.entries(e.cours).sort((x, y) => y[1].lecons - x[1].lecons).map(([c, x]) => carte(cours(c), [s(x.lecons, "leçon finie", "leçons finies"), score(x.scores), e.reponses[c] && s(e.reponses[c], "réponse")].filter(Boolean).join(" · "),
        Object.entries(x.unites).map(([n, u]) => { const U = P.cours[c].unites[n], f = Object.keys(u.faites).length; return h("details", { class: "unite" }, h("summary", null, h("span", null, U.t, h("span", { class: "petit" }, " · " + U.niveau)), h("span", { class: "sous" }, u.finie ? "Finie" : f + " sur " + U.lecons.length), h("span", { class: "rail" }, h("i", { style: "width:" + 100 * f / U.lecons.length + "%" }))),
          h("ul", null, U.lecons.map(([k, t]) => h("li", null, h("span", null, t), h("span", null, k in u.faites ? (u.faites[k] == null ? "Finie" : u.faites[k] + " %") : u.entamees[k] ? "Commencée" : "–"))))); }))),
      !Object.keys(e.cours).length && carte("Parcours", null, vide("Aucune leçon du programme commencée.")),
      e.leconsRecentes.length > 0 && carte("Dernières leçons", null, h("ul", { class: "fil" }, e.leconsRecentes.slice(0, 10).map(([dt, t, n]) => h("li", null, h("span", null, t + (n != null ? " · " + n + " %" : "")), h("span", { class: "petit" }, date(dt)))))),
      carte("Profil", null, h("dl", { class: "paires" },
        paire("Inscrit le", date(e.inscrit, longue)), paire("Pays estimé", e.pays ? pays(e.pays) : "Inconnu"), paire("Langue de l'app", UI[p.ui] || p.ui), paire("Raisons", (p.raisons || []).map((r) => RAISONS[r] || r).join(", ")), paire("Objectif", p.objectif && p.objectif + " réponses par jour"),
        paire("Mots vus", p.mots ? nb(p.mots) : null), paire("Conversations", p.sujets ? s(p.sujets, "sujet abordé", "sujets abordés") : null),
        paire("Rappels", e.rappel ? (e.rappel.enabled ? "Activés, à " + e.rappel.hour + " h" + (e.rappel.paused ? " (en pause)" : "") : "Désactivés") : "Jamais réglés"),
        a && e.abo !== "aucun" && [paire("Abonnement", e.abo === "offert" ? "Offert" : formule(a) + (a.store === "app_store" ? ", App Store" : a.store === "play_store" ? ", Google Play" : ", site web")), paire(e.abo === "essai" ? "Fin de l'essai" : "Échéance", (a.trial_end && e.abo === "essai" ? date(a.trial_end, longue) : a.period_end && date(a.period_end, longue))), a.cancel_at_period_end && paire("Résiliation", "Prévue à l'échéance")]))));
    d.showModal(); d.scrollTop = 0;
  }
  $("fiche").onclick = (ev) => { if (ev.target === $("fiche")) $("fiche").close(); };

  /* ---------- Parcours ---------- */
  function parcoursVue() {
    const dispo = X.langues.map(([c]) => c).filter((c) => P.cours[c]); if (!dispo.length) return [entete("Parcours", "Où les élèves avancent, et où ils s'arrêtent"), h("section", { class: "carte" }, vide("Personne n'a encore commencé de leçon."))];
    const c = dispo.includes(V.langue) ? V.langue : dispo[0], R = parcours(X.E, P, c), max = Math.max(R.eleves, 1);
    const dures = R.lecons.filter((l) => l.score != null).sort((a, b) => a.score - b.score).slice(0, 8), aimees = R.lecons.slice().sort((a, b) => b.faites - a.faites).slice(0, 8), fin = R.unites.reduce((m, u) => (u.commencee ? u.n : m), -1);
    return [entete("Parcours", "Où les élèves avancent, et où ils s'arrêtent", seg(dispo.map((x) => [x, cours(x)]), c, (v) => maj({ langue: v }), "Langue")),
      carte("Unité par unité", s(R.eleves, "élève a commencé", "élèves ont commencé") + " une leçon", h("div", { class: "legende" }, h("span", null, h("i", { class: "clair" }), "Commencée"), h("span", null, h("i"), "Finie")),
        h("div", { class: "barres" }, R.unites.slice(0, fin + 1).map((u) => h("div", { class: "barre" }, h("span", { class: "nom" }, (u.n + 1) + ". " + u.t, h("span", { class: "petit" }, " · " + u.niveau)), h("span", { class: "val" }, nb(u.commencee) + " → " + nb(u.finie)), h("span", { class: "rail" }, h("i", { class: "clair", style: "width:" + 100 * u.commencee / max + "%" }), h("i", { style: "width:" + 100 * u.finie / max + "%" }))))),
        fin + 1 < R.unites.length && h("p", { class: "petit", style: "margin-top:16px" }, fin < 0 ? "Aucune unité commencée." : "Personne n'a encore ouvert les " + (R.unites.length - fin - 1) + " unités suivantes.")),
      h("div", { class: "grille" },
        entier(carte("Où ils se sont arrêtés", "Dernière unité ouverte, sans activité depuis 7 jours", R.unites.some((u) => u.arretes.length) ? h("ul", { class: "fil" }, R.unites.filter((u) => u.arretes.length).sort((a, b) => b.arretes.length - a.arretes.length).slice(0, 8).map((u) => h("li", null, h("span", null, h("b", { style: "font-weight:600" }, u.t), h("br"), u.arretes.slice(0, 6).map((e, i) => [i ? ", " : "", h("button", { class: "lien", style: "padding:0", type: "button", onclick: () => ouvrir(e) }, nomDe(e))]), u.arretes.length > 6 && " et " + (u.arretes.length - 6) + " autres"), h("span", { class: "petit" }, s(u.arretes.length, "élève"))))) : vide("Personne ne s'est arrêté dans cette langue."))),
        carte("Leçons les moins réussies", "Meilleur score de chaque élève, en moyenne", dures.length ? barres(dures.map((l) => [l.titre, l.score, l.score + " % · " + s(l.faites, "élève")]), 100) : vide("Aucun score pour l'instant.")),
        carte("Leçons les plus faites", null, aimees.length ? barres(aimees.map((l) => [l.titre, l.faites, s(l.faites, "élève")])) : vide("Aucune leçon finie.")))];
  }

  /* ---------- Revenus ---------- */
  function revenus() {
    const avec = X.E.filter((e) => e.aboBrut && !["aucun", "offert"].includes(e.abo)).sort((a, b) => TRIS.abo(a) - TRIS.abo(b) || (Date.parse(a.aboBrut.period_end) || 0) - (Date.parse(b.aboBrut.period_end) || 0)), rc = D.revenuecat;
    const val = (m) => (/^[$€£]$|^[A-Z]{3}$/.test(m.unite) ? nb(m.valeur, 2) + " " + m.unite : nb(m.valeur, 1));
    const K = (rc && rc.ok && rc.courbes) || {}, courbe = (id, titre, sous, unite, argent) => K[id] && colonnes(titre, sous, K[id].slice(-V.periode), unite, argent ? euros : undefined, argent ? euros : undefined);
    return [entete("Revenus", "Essais et abonnements, suivis par RevenueCat", periode()),
      tuiles(tuile("Revenu mensuel estimé", euros(X.mrr), "Prix publics, avant la part d'Apple"), tuile("Abonnés payants", nb(X.payants)), tuile("Essais en cours", nb(X.essais)), tuile("Essais devenus payants", pct([X.essaisGagnes, X.essaisFinis]), nb(X.essaisGagnes) + " sur " + nb(X.essaisFinis))),
      carte("Chiffres de RevenueCat", "Relevés chez RevenueCat", rc && rc.ok ? h("dl", { class: "paires" }, rc.chiffres.map((m) => [h("dt", null, m.nom), h("dd", null, val(m))])) : vide(rc ? "RevenueCat n'a pas répondu (" + rc.pourquoi + ")." : "Pour voir ici le vrai revenu, ajoute dans Supabase (Edge Functions, Secrets) le secret REVENUECAT_V2_KEY : une clé secrète v2 de RevenueCat avec le droit de lecture « charts metrics overview ».")),
      Object.values(K).some(Boolean) && h("div", { class: "grille" }, courbe("revenue", "Revenu par jour", "Encaissé, selon RevenueCat", null, true), courbe("mrr", "Revenu mensuel récurrent", "Chaque jour, selon RevenueCat", null, true),
        courbe("trials", "Essais en cours", "Nombre d'essais ouverts chaque jour", ["essai"]), courbe("actives", "Abonnés payants", "Nombre d'abonnements actifs chaque jour", ["abonné"]), courbe("customers_new", "Nouveaux clients par jour", "Première ouverture de l'app vue par RevenueCat", ["client"])),
      avec.length ? tableau("", [["Élève"], ["État"], ["Formule"], ["Échéance"], ["Suite"]], avec.map((e) => h("tr", { class: "clic", onclick: () => ouvrir(e) }, h("td", null, h("button", { class: "qui", type: "button" }, h("b", null, nomDe(e)), h("span", null, e.email))), h("td", null, badge(ABO[e.abo])), h("td", null, formule(e.aboBrut)), h("td", null, e.aboBrut.period_end ? date(e.aboBrut.period_end, longue) : "–"), h("td", null, e.abo === "fini" ? "–" : e.aboBrut.cancel_at_period_end ? "S'arrête" : e.abo === "essai" ? "Devient payant" : "Se renouvelle")))) : h("section", { class: "carte" }, vide("Aucun essai ni abonnement pour l'instant."))];
  }

  /* ---------- Téléchargements ---------- */
  const SANS_APPLE = "Aucun relevé d'Apple reçu pour l'instant. Il arrive matin et soir.";
  function parJourDl(dl, lien) {
    const c = dl ? colonnes("Téléchargements par jour", "App Store, jusqu'au " + dateIso(dl.dernier), dl.serie, ["téléchargement"]) : carte("Téléchargements par jour", null, vide(SANS_APPLE));
    if (dl && dl.manquants.length) c.append(h("p", { class: "petit", style: "margin-top:12px" }, "Apple n'a pas encore donné de chiffre pour " + (dl.manquants.length > 4 ? s(dl.manquants.length, "jour") : "le " + dl.manquants.map((d) => date(d + "T12:00:00", { day: "numeric", month: "long" })).join(" et le ")) + "."));
    if (lien) c.append(h("p", { style: "margin-top:8px" }, h("button", { class: "lien", style: "padding:0", type: "button", onclick: () => { location.hash = "telechargements"; } }, "Voir le détail")));
    return c;
  }
  const SOURCES = { "App Store search": "Recherche App Store", "App Store browse": "Navigation App Store", "App referrer": "Lien dans une autre app", "Web referrer": "Lien sur un site web", "App Clip": "App Clip", Unavailable: "Inconnue", "Institutional purchase": "Établissement" };
  function telechargementsVue() {
    const a = telechargements((D.externe || {}).apple, V.periode), tete = entete("Téléchargements", a ? "App Store, chiffres d'Apple jusqu'au " + dateIso(a.dernier) : "App Store", periode());
    if (!a) return [tete, h("section", { class: "carte" }, vide(SANS_APPLE))];
    return [tete,
      tuiles(tuile("Depuis la sortie", nb(a.total), "premiers téléchargements"), tuile("7 derniers jours", nb(a.sept), nb(a.avant) + " les 7 jours d'avant"), tuile("États-Unis", nb(a.us), pct([a.us, a.total]) + " du total"), tuile("Essais commencés", nb(a.essais), a.total ? nb(100 * a.essais / a.total) + " pour 100 téléchargements" : null)),
      parJourDl(a),
      h("div", { class: "grille" }, carte("Par pays", "Pays du compte App Store, depuis la sortie", a.pays.length ? barres(a.pays.slice(0, 12).map(([p, n]) => [pays(p), n])) : vide("Aucun téléchargement.")),
        carte("D'où ils viennent", "Complet deux jours après", a.sources.length ? barres(a.sources.map(([k, n]) => [SOURCES[k] || k, n])) : vide("Apple n'a pas encore produit ce rapport. Le premier arrive un ou deux jours après la demande, faite le 1er janvier."))),
      tableau("dl", [["Jour"], ["Téléch.", 1], ["Pays"], ["Essais", 1], ["Réinstallés", 1]], a.jours.slice().reverse().filter((x) => x.n == null || x.n || x.essais || x.encore).map((x) => h("tr", null, h("td", null, dateIso(x.jour)), h("td", { class: "num" }, nb(x.n)), h("td", null, x.pays.map(([p, n]) => pays(p) + "\u00a0" + nb(n)).join(", ") || "–"), h("td", { class: "num" }, nb(x.essais)), h("td", { class: "num" }, nb(x.encore))))),
      h("p", { class: "petit" }, "Les jours d'Apple suivent l'heure de Californie. Les mises à jour ne sont pas comptées, et tes propres installations le sont. Un tiret veut dire : pas encore de chiffre.")];
  }

  /* ---------- Réseaux ---------- */
  function reseau(nom, r, sinon) {
    if (!r || !r.videos || !r.videos.length) return carte(nom, null, vide(sinon));
    const t = (k) => r.videos.reduce((n, v) => n + (v[k] || 0), 0);
    return h("div", { class: "pile", style: "gap:16px" }, h("h2", null, nom), tuiles(tuile("Abonnés", nb(r.abonnes)), tuile("Vues", nb(t("vues")), "toutes les vidéos"), tuile("J'aime", nb(t("jaime"))), tuile("Partages et commentaires", nb(t("partages") + t("commentaires")))),
      tableau("", [["Vidéo"], ["Publiée le"], ["Vues", 1], ["J'aime", 1], ["Comment.", 1], ["Partages", 1]], r.videos.map((v) => h("tr", null, h("td", { class: "titre" }, v.titre), h("td", null, date(v.publiee)), h("td", { class: "num" }, nb(v.vues)), h("td", { class: "num" }, nb(v.jaime)), h("td", { class: "num" }, nb(v.commentaires)), h("td", { class: "num" }, nb(v.partages))))));
  }
  function reseaux() {
    const x = D.externe || {};
    return [entete("Réseaux", x.le ? "Dernier relevé le " + date(x.le, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "Aucun relevé reçu pour l'instant"),
      reseau("TikTok", x.tiktok, "Les chiffres arrivent avec le prochain relevé, matin et soir."),
      reseau("Instagram", x.instagram, "Instagram n'est pas encore branché. Il faut ajouter le secret INSTAGRAM_TOKEN dans le projet noe-ads.")];
  }

  /* ---------- Page ---------- */
  const IC = { ensemble: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z", eleves: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75", telechargements: "M12 3v12M7 10l5 5 5-5M4 21h16", parcours: "M6 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6", revenus: "M2 5h20v14H2zM2 10h20", reseaux: "M22 7l-8.5 8.5-5-5L2 17M16 7h6v6" };
  const ONGLETS = [["ensemble", "Vue d'ensemble", ensemble], ["telechargements", "Téléchargements", telechargementsVue], ["eleves", "Élèves", eleves], ["parcours", "Parcours", parcoursVue], ["revenus", "Revenus", revenus], ["reseaux", "Réseaux", reseaux]];
  const icone = (d) => { const x = document.createElementNS("http://www.w3.org/2000/svg", "svg"); for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.75", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) x.setAttribute(k, v); const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", d); x.append(p); return x; };
  function rendre() {
    cacher(); X = calculer(D, P, { periode: V.periode, moi: V.moi });
    const nav = h("nav", { class: "nav", "aria-label": "Sections" }, ONGLETS.map(([id, t]) => h("button", { type: "button", "aria-current": id === V.onglet ? "page" : null, onclick: () => { location.hash = id; } }, icone(IC[id]), t)));
    const gauche = document.querySelector(".nav") ? document.querySelector(".nav").scrollLeft : 0;
    $("racine").replaceChildren(h("div", { class: "app" }, h("aside", { class: "cote" }, h("div", { class: "marque" }, h("div", null, "NOE ", h("span", null, "Cockpit")), h("div", { class: "mince" }, h("button", { class: "lien", type: "button", onclick: charger }, "Actualiser"), h("button", { class: "lien", type: "button", onclick: sortir }, "Quitter"))), nav, h("div", { class: "pied" }, h("button", { type: "button", onclick: charger }, "Actualiser"), h("br"), h("button", { type: "button", onclick: sortir }, "Se déconnecter"))), h("main", null, h("div", { class: "pile" }, ONGLETS.find((o) => o[0] === V.onglet)[2]()))));
    nav.scrollLeft = gauche; const a = nav.querySelector("[aria-current]"); if (a.offsetLeft + a.offsetWidth > nav.scrollLeft + nav.clientWidth || a.offsetLeft < nav.scrollLeft) nav.scrollLeft = a.offsetLeft - 16;
  }
  const aller = () => { const o = location.hash.slice(1); if (ONGLETS.some((x) => x[0] === o)) V.onglet = o; if (D) { rendre(); scrollTo(0, 0); } };
  addEventListener("hashchange", aller);
  const message = (t, ...c) => $("racine").replaceChildren(h("div", { class: "porte" }, h("div", { style: "max-width:400px;display:grid;gap:16px;justify-items:start" }, h("h1", null, "NOE Cockpit"), h("p", { class: "sous" }, t), c)));
  async function sortir() { D = null; await sb.auth.signOut({ scope: "local" }); porte(); }
  function porte(err) {
    const mail = h("input", { class: "champ", type: "email", autocomplete: "username", required: true }), mdp = h("input", { class: "champ", type: "password", autocomplete: "current-password", required: true }), b = h("button", { class: "btn fort" }, "Se connecter"), e = h("p", { class: "erreur", role: "alert" }, err || "");
    $("racine").replaceChildren(h("div", { class: "porte" }, h("form", { onsubmit: async (ev) => { ev.preventDefault(); b.disabled = true; e.textContent = ""; const { error } = await sb.auth.signInWithPassword({ email: mail.value.trim(), password: mdp.value }); b.disabled = false; if (error) e.textContent = /invalid/i.test(error.message) ? "E-mail ou mot de passe incorrect." : "Connexion impossible pour l'instant. Réessaie."; else charger(); } }, h("h1", null, "NOE Cockpit"), h("p", { class: "sous" }, "Réservé au propriétaire, avec le même compte que dans l'app."), h("label", null, "E-mail", mail), h("label", null, "Mot de passe", mdp), e, b)));
  }
  async function charger() {
    const { data } = await sb.auth.getSession(); if (!data.session) return porte();
    if (!D) message("Lecture des données…");
    try {
      const [r, prog] = await Promise.all([fetch(CFG.supabaseUrl + "/functions/v1/api/admin", { method: "POST", headers: { authorization: "Bearer " + data.session.access_token, apikey: CFG.supabaseKey, "content-type": "application/json" }, body: JSON.stringify({ action: "cockpit" }) }), P || fetch("programme.json").then((x) => x.json())]);
      if (r.status === 401) { await sb.auth.signOut({ scope: "local" }); return porte("Ta session a expiré."); }
      if (r.status === 403) return message("Ce compte n'est pas celui du propriétaire de NOE.", h("button", { class: "btn", type: "button", onclick: sortir }, "Changer de compte"));
      if (!r.ok) throw new Error(r.status);
      D = await r.json(); P = prog; aller();
    } catch { message("Les données n'ont pas pu être lues. Vérifie ta connexion, puis réessaie.", h("button", { class: "btn fort", type: "button", onclick: charger }, "Réessayer")); }
  }
  charger();
})();
