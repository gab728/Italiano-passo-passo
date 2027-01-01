// Cockpit du propriétaire : réservé à lui seul, aucun texte d'élève hors des compteurs, chiffres vérifiés à la main, dépôt de noe-ads signé par GitHub.
//   (serveur de test déjà lancé sur le port 8787) node tests/cockpit.cjs
const crypto = require("node:crypto"), fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");
const C = require("../cockpit/calcul.js"), O = "http://127.0.0.1:8787", ROOT = path.join(__dirname, "..");
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ok  " + m); } else { fails++; console.log("FAIL  " + m); } };
const egal = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + (JSON.stringify(a) === JSON.stringify(b) ? "" : " : " + JSON.stringify(a) + " au lieu de " + JSON.stringify(b)));
const post = (p, b, h) => fetch(O + p, { method: "POST", headers: { "content-type": "application/json", origin: O, ...(h || {}) }, body: typeof b === "string" ? b : JSON.stringify(b) });
const compte = async (email) => { await post("/__seed", { email, password: "secret12" }); const s = await (await post("/auth/v1/token?grant_type=password", { email, password: "secret12" })).json(); return { authorization: "Bearer " + s.access_token, apikey: "sb_publishable_test" }; };
const b64u = (x) => Buffer.from(x).toString("base64url");

(async () => {
  execFileSync("node", [path.join(ROOT, "cockpit/build.mjs")]);
  const P = JSON.parse(fs.readFileSync(path.join(ROOT, "web/cockpit/programme.json"), "utf8"));
  const now = Date.now(), t = C.jourDe(new Date(now)), iso = (k) => C.isoDe(t - k), quand = (k) => new Date(now - k * 864e5).toISOString();
  const u1 = P.cours.es.unites[0].lecons.map((l) => l[0]), prix = { monthly: 999, yearly: 8999, currency: "eur", expert: { monthly: 1999, yearly: 14999 } };

  console.log("1. Accès");
  const moi = await compte("proprietaire@example.com"), autre = await compte("curieux@example.com");
  const appel = (h) => post("/functions/v1/api/admin", { action: "cockpit" }, h);
  egal([(await appel({})).status, (await appel(autre)).status, (await appel(moi)).status], [401, 403, 200], "sans compte 401, autre élève 403, propriétaire 200");
  ok(!/@/.test(JSON.stringify(await (await appel(autre)).json())), "le refus ne laisse passer aucune adresse");

  await fetch(O + "/__origines?v=https://app.example.com");
  const orig = async (o) => (await appel({ ...moi, origin: o })).headers.get("access-control-allow-origin");
  egal([await orig("https://noelang.app"), await orig("https://pirate.example.com")], ["https://noelang.app", "https://app.example.com"], "appels acceptés depuis noelang.app, pas depuis un autre site");
  await fetch(O + "/__origines?v=");

  console.log("2. Ce qui sort du serveur");
  const prog = { course: "es", ui: "fr", ob: { why: ["voyage"], goal: 20 }, d: { [t]: 10, [t - 1]: 30, [t - 9]: 5 }, dl: { es: { [t]: 10, [t - 1]: 25 } }, "L.zz": null, 0: { done: true, best: 90 },
    ...Object.fromEntries(u1.map((k, i) => [k, { done: true, best: 80 + i }])), [P.cours.es.unites[1].lecons[0][0]]: { i: 3 }, v: { a: 1, b: 2 }, cv: { cafe: { t, n: 3 } },
    err: [{ q: "SECRET-ERREUR", a: "SECRET-REPONSE" }], mem: { _me: { facts: ["SECRET-SOUVENIR"] } } };
  await post("/__fill", { eleves: [{ email: "lea@example.com", name: "<img src=x onerror=alert(1)>", created_at: quand(10), prog, usage: [{ day: iso(1), calls: 4, talk_chars: 5000 }], rappel: { tz: "America/New_York" }, lecons: [[quand(1), "Hola", 82]],
    abo: { plan: "yearly", tier: "premium", status: "active", trial_used: true, period_end: quand(-20), store: "app_store" } }] });
  const brut = await (await appel(moi)).text(), D = JSON.parse(brut), lea = D.eleves.find((e) => e.email === "lea@example.com");
  ok(!/SECRET/.test(brut), "ni erreurs, ni réponses, ni souvenirs de conversation");
  egal([lea.prog.cours, lea.prog.mots, lea.prog.sujets, lea.prog.entamees.length, lea.prog.langues, lea.prog.jours[t]], ["es", 2, 1, 1, { es: 35 }, 10], "progression résumée en compteurs");
  egal(D.manque, [], "toutes les tables lues");
  ok(D.eleves.find((e) => e.email === "proprietaire@example.com").moi === true && !lea.moi, "les comptes du propriétaire sont repérés");

  console.log("3. Calculs");
  const faux = (o) => ({ id: o.email, prenom: "", inscrit: quand(0), moi: false, prog: null, abo: null, usage: [], rappel: null, telephones: 0, lecons: [], ...o });
  const X = C.calculer({ prix, eleves: [lea, faux({ email: "a", inscrit: quand(40) }), faux({ email: "moi", moi: true }),
    faux({ email: "b", inscrit: quand(8), usage: [[iso(7), 1, 0, 0, 0]], abo: { plan: "monthly", tier: "expert", status: "trialing", trial_used: true, period_end: quand(-2), cancel_at_period_end: true } }),
    faux({ email: "c", inscrit: quand(60), abo: { plan: "monthly", tier: "premium", status: "canceled", trial_used: true, period_end: quand(30) } }),
    faux({ email: "d", inscrit: quand(2), abo: { plan: "monthly", tier: "premium", status: "active", trial_used: true, period_end: quand(10) } }),
    faux({ email: "f", inscrit: quand(2), abo: { plan: "founder", status: "comp" } })] }, P, { periode: 30, now });
  const L = X.E[0];
  egal([X.inscrits, X.nouveaux, X.auj, X.a7, X.a7avant, X.aPeriode], [6, 4, 1, 1, 2, 2], "inscrits et actifs, sans le propriétaire");
  egal([X.essais, X.payants, X.offerts, X.quittent, X.mrr.toFixed(2)], [1, 1, 1, 1, "7.50"], "un abonnement dont la date est passée ne compte plus ; revenu d'un annuel ramené au mois");
  egal([X.essaisFinis, X.essaisGagnes], [3, 1], "essais terminés : un gagné sur trois");
  egal(X.etapes.map((e) => e[1]), [6, 1, 1, 1, 4, 1], "de l'inscription au paiement");
  egal([X.j1, X.j7], [[2, 6], [1, 4]], "retour le lendemain et une semaine après");
  egal([L.lecons, L.unites, L.cours.es.unites[0].finie, L.cours.it.lecons, L.pays, L.totalReponses, L.reponses, L.oral(30)], [u1.length + 1, 1, true, 1, "US", 45, { it: 10, es: 35 }, 10], "élève : leçons, unité finie, pays, réponses par langue, oral");
  egal([X.parJour.reponses.slice(-2).map((x) => x[1]), X.parJour.lecons.slice(-2).map((x) => x[1]), X.parJour.oral.slice(-2).map((x) => x[1])], [[30, 10], [1, 0], [10, 0]], "séries par jour");
  const R = C.parcours(X.E, P, "es");
  egal([R.eleves, R.unites[0].commencee, R.unites[0].finie, R.unites[1].commencee, R.unites[1].finie, R.unites[1].arretes.length], [1, 1, 1, 1, 0, 0], "parcours : commencée, finie, et pas « arrêté » s'il est encore actif");
  const vide = C.calculer({ prix, eleves: [] }, P, { now }); egal([vide.inscrits, vide.a7, vide.mrr, vide.langues.length], [0, 0, 0, 0], "aucun élève : pas de panne");

  const T = C.telechargements({ ventes: { "2026-12-20": { pays: { FR: 2 }, encore: 0 }, "2026-12-28": { pays: { US: 1 }, encore: 1 }, "2026-12-30": { pays: { FR: 1, US: 3 }, encore: 0 }, "2026-12-31": { pays: {}, encore: 0 } }, essais: { "2026-12-30": { debuts: 2, payants: 0 } }, sources: { a: { lignes: [["US", "App Store search", 3]] }, b: { lignes: [["FR", "App Store search", 1]] } } }, 3);
  egal([T.total, T.sept, T.avant, T.us, T.essais, T.pays, T.sources], [7, 5, 2, 4, 2, [["US", 4], ["FR", 3]], [["App Store search", 4]]], "téléchargements : total, 7 jours, pays, provenance");
  egal([T.serie, T.manquants, T.jours[0].essais], [[["2026-12-29", null], ["2026-12-30", 4], ["2026-12-31", 0]], ["2026-12-29"], null], "un jour sans rapport d'Apple n'est jamais compté comme zéro");
  egal([C.telechargements(null, 30), C.telechargements({ ventes: {} }, 30)], [null, null], "aucun relevé d'Apple : pas de panne");

  console.log("4. Dépôt des chiffres de noe-ads");
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }), voleur = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  await post("/__jwks", [{ ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }]);
  const bon = { iss: "https://token.actions.githubusercontent.com", aud: "noe-cockpit", repository_id: "1508397650", ref: "refs/heads/main", exp: Math.floor(now / 1000) + 300 };
  const jeton = (c, k = privateKey, tete = { alg: "RS256", kid: "k1" }) => { const x = b64u(JSON.stringify(tete)) + "." + b64u(JSON.stringify(c)); return x + "." + b64u(crypto.sign("sha256", Buffer.from(x), k)); };
  const depot = async (j, corps = { tiktok: { abonnes: 3, videos: [] } }) => (await post("/functions/v1/api/cockpit", corps, { authorization: "Bearer " + j })).status;
  egal(await Promise.all([depot(""), depot("a.b.c"), depot(jeton(bon, voleur)), depot(jeton({ ...bon, repository_id: "1" })), depot(jeton({ ...bon, ref: "refs/heads/autre" })), depot(jeton({ ...bon, aud: "x" })), depot(jeton({ ...bon, iss: "https://x" })), depot(jeton({ ...bon, exp: 1 })), depot(jeton(bon, privateKey, { alg: "none", kid: "k1" }))]),
    Array(9).fill(401), "jeton absent, faux, volé, d'un autre dépôt, d'une autre branche ou périmé : refusé");
  egal([await depot(jeton(bon), "[1]"), await depot(jeton(bon), "x")], [400, 400], "corps inattendu refusé");
  egal(await depot(jeton(bon)), 200, "noe-ads, branche main : accepté");
  egal((await (await appel(moi)).json()).externe.tiktok.abonnes, 3, "les chiffres arrivent dans le cockpit");

  console.log("5. RevenueCat v2");
  egal((await (await appel(moi)).json()).revenuecat, null, "sans clé : rien n'est demandé");
  await fetch(O + "/__rcv2?k=mauvaise"); egal((await (await appel(moi)).json()).revenuecat.ok, false, "clé refusée : le reste du cockpit marche");
  await fetch(O + "/__rcv2?k=sk_v2_mock"); egal((await (await appel(moi)).json()).revenuecat.chiffres[0].valeur, 42.5, "revenu lu chez RevenueCat");
  const K = (await (await appel(moi)).json()).revenuecat.courbes;
  egal([K.trials.map((x) => x[1]), K.trials[2][0], K.mrr], [[1, 2, 3], new Date().toISOString().slice(0, 10), []], "courbes : un point par jour, première mesure seulement, dans l'ordre");
  await fetch(O + "/__rcv2?k=");
  console.log((fails ? "ÉCHEC " : "COCKPIT OK ") + passes + " ok, " + fails + " en échec"); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
