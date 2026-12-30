// Premium et rappels dans l'app : formule gratuite (leçon du jour, conversation), écran de l'offre, paiement Stripe simulé
// et retour dans l'app, carte du profil, carte « Je te fais signe chaque jour ? », réglage et essai des rappels.
//   (serveur de test déjà lancé sur le port 8787) NODE_PATH=/opt/npm-tools/node_modules node tests/premium-ui.cjs
const { chromium } = require("playwright");
const O = "http://127.0.0.1:8787";
let fails = 0, passes = 0;
const ok = (c, m) => { if (c) { passes++; console.log("  ok  " + m); } else { fails++; console.log("FAIL  " + m); } };
const get = (p) => fetch(O + p).then((r) => r.json());
// Le téléphone simulé : notifications autorisées à la demande, service worker et abonnement push (clés réelles, pour le chiffrement).
const MOCKS = `
  window.__perm = "default";
  window.Notification = function () {}; Object.defineProperty(window.Notification, "permission", { get: () => window.__perm });
  window.Notification.requestPermission = async () => (window.__perm = "granted");
  window.PushManager = function () {};
  (function () {
    let sub = null;
    const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
    const pm = { getSubscription: async () => sub, subscribe: async (o) => {
      window.__appKey = o && o.applicationServerKey ? o.applicationServerKey.length : 0;
      const k = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
      const p256dh = b64(await crypto.subtle.exportKey("raw", k.publicKey)), auth = b64(crypto.getRandomValues(new Uint8Array(16)));
      const endpoint = "https://push.example.test/sub/ui-" + Math.random().toString(36).slice(2);
      sub = { endpoint, toJSON: () => ({ endpoint, keys: { p256dh, auth } }), unsubscribe: async () => { sub = null; return true; } };
      return sub; } };
    const reg = { pushManager: pm, scope: location.origin + "/" };
    Object.defineProperty(navigator, "serviceWorker", { value: { getRegistration: async () => reg, register: async () => reg, ready: Promise.resolve(reg), addEventListener() {} }, configurable: true });
  })();
  const voices=[{lang:"fr-FR",name:"Thomas",localService:true,default:true},{lang:"it-IT",name:"Alice",localService:true,default:false}];
  Object.defineProperty(window,"speechSynthesis",{value:{speaking:false,pending:false,paused:false,getVoices:()=>voices,addEventListener(){},removeEventListener(){},speak(u){setTimeout(()=>{u.onend&&u.onend()},20)},cancel(){},resume(){},pause(){}},configurable:true});
  window.SpeechSynthesisUtterance = function(t){ this.text=t; };
`;

(async () => {
  const br = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
  const errors = [];
  await fetch(O + "/__billing?on=1");
  const newPage = async () => { const cx = await br.newContext({ locale: "fr-FR", viewport: { width: 390, height: 844 } }); await cx.addInitScript(MOCKS); const p = await cx.newPage();
    p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(m.text()); }); return p; };
  async function signup(p, name, keep) {
    await p.goto(O + "/"); await p.waitForSelector(".g-hello");
    await p.click(".g-cta"); await p.waitForSelector(".g-langs"); await p.click(".g-cta"); await p.waitForSelector(".g-langs");
    await p.click(".g-choice:has-text('Italien')"); await p.click(".g-cta");
    for (let i = 0; i < 8 && !(await p.isVisible("#g-name")); i++) { if (!(await p.$(".g-choice[aria-pressed=true]"))) { const c = await p.$(".g-choice"); if (c) await c.click(); } await p.click(".g-cta"); await p.waitForTimeout(150); }
    await p.fill("#g-name", name); await p.click(".g-cta");
    await p.fill("#g-email", name.toLowerCase() + Date.now() + "@example.com"); await p.fill("#g-pass", "ciao2026!"); await p.click(".g-cta");
    await p.waitForSelector(".feed-hd", { timeout: 15000 });
    await p.waitForFunction(() => window.PREM && PREM.plan && PREM.plan.billing === true, null, { timeout: 8000 });
  }

  console.log("1. Sans formule gratuite : découverte de l'unité 1, puis l'offre");
  const p = await newPage();
  await signup(p, "Marta");
  await p.waitForTimeout(2500);
  ok(!(await p.$(".pw")), "après l'inscription : pas d'offre, on découvre l'app d'abord");
  const ids0 = await p.evaluate(() => { const ss = slots().filter((x) => x.mi >= 0); return { u1: ss.filter((x) => x.un === 1).map((x) => x.mi), later: ss.filter((x) => x.un > 1).slice(0, 1).map((x) => x.mi) }; });
  await p.evaluate((mi) => { home(); go(mi); }, ids0.u1[0]);
  ok(await p.isVisible(".lesson") && !(await p.$(".pw")), "une leçon de l'unité 1 s'ouvre librement");
  await p.evaluate((mi) => { home(); go(mi); }, ids0.u1[ids0.u1.length - 1]);
  ok(await p.isVisible(".lesson") && !(await p.$(".pw")), "toute l'unité 1 est ouverte");
  await p.evaluate(() => { home(); S.pw = Object.assign({}, S.pw, { disc: null }); }); 
  ok(await p.evaluate(() => PREM.endCard() === null), "fin de la première leçon : pas de bandeau de rappel cette fois…");
  await p.waitForSelector(".pw.in", { timeout: 4000 });
  const dsc = await p.evaluate(() => ({ h: document.querySelector(".pw-h").textContent, sub: document.querySelector(".pw-sub").textContent, tiers: document.querySelectorAll(".pw-tier").length, x: !!document.querySelector(".pw-x") }));
  ok(/Bravo pour ta première leçon/.test(dsc.h) && /unité 1 reste ouverte/.test(dsc.sub) && dsc.tiers === 2 && dsc.x, "… mais l'offre d'essai, qu'on peut fermer : « " + dsc.h + " »");
  await p.click(".pw-x"); await p.waitForTimeout(300);
  ok(!(await p.$(".pw")) && await p.evaluate(() => PREM.endCard() !== undefined && !document.querySelector(".pw")), "une seule fois : la leçon suivante ne la remontre pas");
  await p.evaluate((mi) => { home(); go(mi); }, ids0.later[0]);
  await p.waitForSelector(".pw.in", { timeout: 4000 });
  const un2 = await p.evaluate(() => ({ h: document.querySelector(".pw-h").textContent, lesson: !!document.querySelector(".lesson:not([hidden])") && view === "lesson" }));
  ok(/La suite t'attend/.test(un2.h) && !un2.lesson, "unité 2 : la leçon ne s'ouvre pas, l'offre s'affiche (« " + un2.h + " »)");
  await p.click(".pw-x"); await p.waitForTimeout(300);
  ok(!(await p.$(".pw")), "on peut la fermer et refaire l'unité 1");
  // L'écran « Choisis ton billet » (aperçu du propriétaire, Réglages) reste le même.
  await p.evaluate(() => PREM.paywall("onb", { onb: true, lock: true }));
  await p.waitForSelector(".pw-onb.in", { timeout: 4000 });
  const ob = await p.evaluate(() => ({ h: document.querySelector(".pw-onb .pw-h").textContent, tiers: [...document.querySelectorAll(".pw-onb .pw-tier")].map((b) => b.textContent), tk: document.querySelector(".pw-onb .pw-tk").textContent,
    cta: document.querySelector(".pw-onb .pw-cta").textContent, then: document.querySelector(".pw-onb .pw-then-row").textContent, per: [...document.querySelectorAll(".pw-onb .pw-per-b")].map((b) => b.textContent + (b.classList.contains("sel") ? "*" : "")).join("|"), later: !!document.querySelector(".pw-onb .pw-later:not([hidden])"), x: !!document.querySelector(".pw-onb .pw-x"), acc: (document.querySelector(".pw-onb .pw-acc") || {}).textContent || "" }));
  ok(/Choisis ton billet, Marta/.test(ob.h), "après l'inscription : « Choisis ton billet, Marta »");
  ok(ob.tiers.length === 2 && /Premium/.test(ob.tiers[0]) && /7,49\s€/.test(ob.tiers[0]) && /20 min de conversation/.test(ob.tiers[0]) && /Expert/.test(ob.tiers[1]) && /12,49\s€/.test(ob.tiers[1]) && /60 min de conversation/.test(ob.tiers[1]), "deux billets : Premium (7,49 € / mois, 20 min de conversation) et Expert (12,49 €, 60 min)");
  ok(/MARTA/.test(ob.tk.replace(/\s/g, "")) && /Jour 7/.test(ob.tk) && /89,99\s€ \/ an/.test(ob.tk), "le billet : passagère, trajet de l'essai jusqu'au jour 7 (89,99 € / an)");
  ok(/Commencer l'essai gratuit/.test(ob.cta) && /Puis 89,99\s€ par an, soit 7,49\s€ par mois/.test(ob.then) && ob.per === "Mensuel|Annuel−25 %*" && /9,99\s€\s*89,99\s€ par an/.test(ob.tiers[0]), "bouton de l'essai, prix ensuite (par an, soit par mois), sélecteur Mensuel / Annuel −25 %, prix mensuel barré");
  ok(!ob.later && !ob.x && /Changer de compte/.test(ob.acc) && /Mon compte/.test(ob.acc), "pas de formule gratuite ni de croix : seulement « Changer de compte » et « Mon compte »");
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  ok(!!(await p.$(".pw-onb.in")), "Échap ne ferme pas l'offre");
  await p.click(".pw-onb .pw-tier[data-tier=expert]");
  ok(/Billet Expert/.test(await p.textContent(".pw-onb .pw-tk")) && /149,99\s€ par an/.test(await p.textContent(".pw-onb .pw-then-row")) && /Tout ce qu'offre Premium/.test(await p.textContent(".pw-onb .pw-tk")), "billet Expert choisi : 149,99 € par an, tout Premium en plus");
  await p.screenshot({ path: "tests/shot-onb-offer.png" });
  await p.click(".pw-onb .pw-acc button:has-text('Mon compte')"); await p.waitForTimeout(500);
  ok(!(await p.$(".pw-onb")) && await p.evaluate(() => view === "account"), "« Mon compte » reste accessible (suppression du compte comprise)");
  await p.evaluate(() => UI.go("feed")); await p.waitForTimeout(2000);
  ok(!(await p.$(".pw")), "en revenant dans l'app : pas d'offre imposée");

  console.log("1b. Formule gratuite rouverte (réglage FREE_PLAN)");
  await fetch(O + "/__freeplan?on=1");
  await p.reload(); await p.waitForSelector(".feed-hd"); await p.waitForFunction(() => window.PREM && PREM.plan && PREM.plan.free_plan === true, null, { timeout: 8000 }); await p.waitForTimeout(1800);
  ok(!(await p.$(".pw")), "formule gratuite : l'app s'ouvre sans offre");
  ok(await p.evaluate(() => PREM.billing() && !PREM.premium()), "payant ouvert, formule gratuite");
  await p.evaluate(() => UI.go("profile")); await p.waitForSelector(".pw-card");
  const pc = await p.textContent(".pw-card");
  ok(/Formule gratuite/.test(pc) && /3 minutes de conversation/.test(pc) && /Essayer Premium gratuitement/.test(pc), "profil : « Formule gratuite », 3 minutes, bouton « Essayer Premium gratuitement »");
  await p.evaluate(() => UI.go("settings")); await p.waitForSelector(".rm-set");
  ok(/Rappels/.test(await p.textContent(".rm-set")), "réglages : rappels");

  console.log("2. Leçons : l'unité 1 est libre, puis une nouvelle leçon par jour");
  const ids = await p.evaluate(() => { const ss = slots().filter((x) => x.mi >= 0); return { u1: ss.filter((x) => x.un === 1).map((x) => x.mi), later: ss.filter((x) => x.un > 1).slice(0, 2).map((x) => x.mi) }; });
  await p.evaluate((mi) => { home(); go(mi); }, ids.u1[1]);
  ok(await p.isVisible(".lesson") && !(await p.$(".pw")), "une leçon de l'unité 1 s'ouvre");
  await p.evaluate((mi) => { home(); go(mi); }, ids.later[0]);
  ok(await p.isVisible(".lesson") && !(await p.$(".pw")), "première nouvelle leçon du jour (unité 2) : ouverte");
  await p.evaluate((mi) => { home(); go(mi); }, ids.later[0]);
  ok(!(await p.$(".pw")), "la même leçon se rouvre sans limite");
  await p.evaluate((mi) => { home(); go(mi); }, ids.later[1]);
  await p.waitForSelector(".pw.in");
  const pw = await p.evaluate(() => ({ tiers: [...document.querySelectorAll(".pw-tier")].map((b) => b.textContent), h: document.querySelector(".pw-h").textContent, then: document.querySelector(".pw-then-row").textContent, cta: document.querySelector(".pw-cta").textContent, sel: (document.querySelector(".pw-tier.sel") || {}).dataset }));
  ok(/leçon gratuite du jour/.test(pw.h), "deuxième nouvelle leçon : l'offre s'affiche (« " + pw.h + " »)");
  ok(pw.tiers.length === 3 && /Gratuit/.test(pw.tiers[0]) && /actuel/.test(pw.tiers[0]) && /3 min/.test(pw.tiers[0]) && /Premium/.test(pw.tiers[1]) && /7,49\s€/.test(pw.tiers[1]) && /20 min/.test(pw.tiers[1]) && /Expert/.test(pw.tiers[2]) && /12,49\s€/.test(pw.tiers[2]) && /60 min/.test(pw.tiers[2]) && pw.sel.tier === "premium", "trois cases : Gratuit (actuel, 3 min), Premium (7,49 € / mois, 20 min), Expert (12,49 €, 60 min)");
  ok(/Puis 89,99\s€ par an, soit 7,49\s€ par mois/.test(pw.then) && await p.evaluate(() => document.querySelector(".pw-per-b.sel").dataset.plan === "yearly" && /−25 %/.test(document.querySelector(".pw-per-save").textContent)), "Premium annuel à 89,99 € (soit 7,49 € par mois), annuel choisi d'office, −25 %");
  await p.click(".pw-tier[data-tier=expert]");
  const ex = await p.evaluate(() => ({ then: document.querySelector(".pw-then-row").textContent, feat: document.querySelector(".pw-feat").textContent }));
  ok(/149,99\s€ par an, soit 12,49\s€ par mois/.test(ex.then) && await p.evaluate(() => /−37 %/.test(document.querySelector(".pw-per-save").textContent) && /19,99\s€\s*149,99\s€ par an/.test(document.querySelector(".pw-tier[data-tier=expert]").textContent)) && /30 min par jour/.test(ex.feat), "Expert : 149,99 €/an (−37 %, 19,99 € barré), voix naturelles 30 min par jour");
  await p.click(".pw-tier[data-tier=premium]");
  ok(/Essayer 7 jours gratuitement/.test(pw.cta), "essai de 7 jours annoncé : " + pw.cta);
  await p.waitForTimeout(450); await p.screenshot({ path: "tests/shot-paywall.png" });
  await p.click(".pw-later"); await p.waitForTimeout(300);
  ok(!(await p.$(".pw")), "« Plus tard » ferme l'offre");

  console.log("3. Paiement (Stripe simulé) et retour dans l'app");
  await p.evaluate(() => PREM.paywall("profile")); await p.waitForSelector(".pw.in");
  await p.click(".pw-per-b[data-plan=monthly]");
  ok(/Puis 9,99\s€ par mois, sans engagement/.test(await p.textContent(".pw-then")) && /9,99\s€ \/ mois\s*Sans engagement/.test(await p.textContent(".pw-tier[data-tier=premium]")) && await p.evaluate(() => document.querySelector(".pw-per-b.sel").dataset.plan === "monthly"), "choix du mensuel : 9,99 € par mois, sans engagement");
  await Promise.all([p.waitForURL(/billing=ok/, { timeout: 15000 }), p.click(".pw-cta")]);
  await p.waitForSelector(".pw-yay.in", { timeout: 15000 });
  ok(/Bienvenue en Premium/.test(await p.textContent(".pw-yay")) && /essai est ouvert jusqu/.test(await p.textContent(".pw-yay")) && /COMPOSTÉ/.test(await p.textContent(".pw-yay")), "retour du paiement : « Bienvenue en Premium ! », billet composté, date de fin d'essai");
  await p.waitForTimeout(400);
  ok(!/billing=/.test(p.url()), "adresse nettoyée après le retour");
  const sess = (await get("/__stripeState")).sessions.pop();
  ok(sess.params["line_items[0][price_data][unit_amount]"] === "999" && sess.params.locale === "fr", "page de paiement : mensuel à 9,99 €, en français");
  await p.click(".pw-yay .pw-cta"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => PREM.premium() && PREM.plan.status === "trialing"), "essai Premium actif dans l'app");
  await p.evaluate((mi) => { home(); go(mi); }, ids.later[1]);
  ok(await p.isVisible(".lesson") && !(await p.$(".pw")), "les leçons sont débloquées");
  await p.evaluate(() => UI.go("profile")); await p.waitForSelector(".pw-card.on");
  ok(/Billet Premium/.test(await p.textContent(".pw-card")) && /Essai/.test(await p.textContent(".pw-card")) && /20 minutes de conversation par jour/.test(await p.textContent(".pw-card")) && /Gratuit jusqu/.test(await p.textContent(".pw-card")) && /Passer à Expert/.test(await p.textContent(".pw-card")), "profil : billet Premium (essai), 20 minutes par jour, « Passer à Expert »");
  await p.click(".pw-card .pill-btn.dark"); await p.waitForSelector(".pw.in");
  ok(/Passe à Expert/.test(await p.textContent(".pw-h")) && /Passer à Expert/.test(await p.textContent(".pw-cta")) && /prorata/.test(await p.textContent(".pw-legal")), "abonné Premium : offre Expert, au prorata, sans repasser par le paiement");
  await p.click(".pw-cta"); await p.waitForSelector(".pw-yay.in");
  ok(/Bienvenue en Expert/.test(await p.textContent(".pw-yay")) && await p.evaluate(() => PREM.plan.tier === "expert"), "passage à Expert : « Bienvenue en Expert ! »");
  await p.click(".pw-yay .pw-cta"); await p.waitForTimeout(300);
  await p.screenshot({ path: "tests/shot-premium-profile.png" });

  console.log("4. Conversation gratuite : minutes comptées par le serveur, et l'offre de parler plus longtemps");
  const q = await newPage();
  await signup(q, "Pablo");
  const qid = await q.evaluate(() => WEBAUTH.user.id);
  await q.evaluate(() => UI.go("talk")); await q.waitForSelector(".talk-up");
  const tu = await q.textContent(".talk-up");
  ok(/3 minutes de conversation par jour en gratuit/.test(tu) && /Premium : 20 minutes par jour/.test(tu) && /Expert : 60 minutes/.test(tu), "onglet Parler : « 3 minutes par jour en gratuit · Premium 20 · Expert 60 »");
  await q.evaluate(() => openPersona("giulia")); await q.waitForSelector(".dm-quota");
  ok(/^3 min/.test(await q.textContent(".dm-quota")) && !!(await q.$(".dm-quota-n .picto svg")) && /Premium : 20 min\/j/.test(await q.textContent(".dm-quota")), "conversation, au-dessus de la saisie : « 3 min · Premium : 20 min/j »");
  await q.waitForFunction(() => DM && !DM.busy, null, { timeout: 10000 });
  // 1 100 caractères déjà dits par le prof aujourd'hui : il reste moins d'une minute après la réplique.
  await fetch(O + "/__setTalk", { method: "POST", body: JSON.stringify({ user_id: qid, chars: 1100 }) });
  await q.evaluate(async () => { await dmSend("Ciao Giulia, come stai?", false); for (let k = 0; k < 100 && DM && DM.busy; k++) await new Promise((r) => setTimeout(r, 100)); });
  await q.waitForTimeout(400);
  ok(/^1 min/.test(await q.textContent(".dm-quota")) && await q.$(".dm-quota.low") && await q.$(".dm-upsell"), "compteur mis à jour par le serveur après la réplique, proposition à une minute de la fin");
  await q.screenshot({ path: "tests/shot-talk-quota.png" });
  await fetch(O + "/__setTalk", { method: "POST", body: JSON.stringify({ user_id: qid, chars: 1600 }) });
  await q.evaluate(async () => { await PREM.refresh(); await dmSend("Andiamo al cinema?", false); });
  await q.waitForSelector(".pw.in");
  const ph = await q.textContent(".pw-h"), ps2 = await q.textContent(".pw-sub"), tiers = await q.textContent(".pw-tiers");
  ok(/Continue la conversation avec Giulia/.test(ph) && /3 minutes de conversation du jour sont écoulées/.test(ps2), "minutes écoulées : « " + ph + " »");
  ok(/20 min \/ jour/.test(tiers) && /60 min \/ jour/.test(tiers), "les cases montrent les minutes de conversation par jour");
  await q.click(".pw-later"); await q.waitForTimeout(300);
  ok(await q.evaluate(() => DM && DM.turns.filter((t) => t.role === "user" && /cinema/.test(t.content)).length === 0), "la réplique n'est pas envoyée au-delà des minutes gratuites");
  await q.evaluate(() => dmLeave()); await q.waitForTimeout(1300);
  ok(/première conversation/.test((await q.$(".pw-h")) ? await q.textContent(".pw-h") : ""), "en quittant la première conversation : « Bravo pour ta première conversation ! »");
  if (await q.$(".pw")) { await q.click(".pw-later"); await q.waitForTimeout(300); }

  console.log("5. Rappels sur le téléphone");
  await q.evaluate(() => { S.d = Object.assign({}, S.d || {}, { [day()]: 5 }); save(); home(); }); await q.waitForSelector(".feed-hd");
  ok(await q.evaluate(() => !document.querySelector(".rm-card")), "l'accueil ne propose plus le rappel");
  await q.evaluate(() => { speak = () => {}; go(current().mi); cur.i = cur.q.length; show(); });
  await q.waitForSelector(".end .rm-card");
  ok(/Je te fais signe chaque jour/.test(await q.textContent(".rm-card")), "fin de leçon : « Je te fais signe chaque jour ? »");
  await q.waitForTimeout(900); await q.evaluate(() => document.querySelector(".rm-card").scrollIntoView({ block: "start" })); await q.waitForTimeout(600); await q.screenshot({ path: "tests/shot-reminder-card.png" });
  ok(await q.evaluate(() => { const c = document.querySelector(".rm-card"); const f = c.querySelector(".rm-face");
    return !!f && /giulia/.test(f.src) && /Giulia t'envoie un petit mot chaque jour/.test(c.textContent) && !!c.querySelector(".rm-yes:not([hidden])") && c.querySelector(".rm-more").hidden && S.rm && S.rm.later === day() && S.rm.asks === 1; }),
    "Giulia propose le rappel, un seul toucher pour accepter, proposé au plus tous les trois jours");
  await q.click(".rm-card .rm-change");
  ok(await q.evaluate(() => { const cs = [...document.querySelectorAll(".rm-card .chip")]; return cs.length === 5 && new Set(cs.map((c) => Math.round(c.getBoundingClientRect().top))).size === 1; }), "« Changer l'heure » : cinq heures sur une seule rangée");
  await q.click(".rm-card .chip:has-text('21 h')");
  await q.click(".rm-card .rm-yes");
  await q.waitForSelector(".rm-done");
  ok(/21 h/.test(await q.textContent(".rm-card")), "rappels activés à 21 h : « " + (await q.textContent(".rm-card")).trim() + " »");
  const tb = await get("/__tables");
  const me = await q.evaluate(() => WEBAUTH.user.id);
  const rem = tb.reminders.find((r) => r.user_id === me), dev = tb.push_subs.filter((r) => r.user_id === me);
  ok(rem && rem.enabled && rem.hour === 21 && rem.streak >= 1 && rem.course === "it" && rem.name === "Pablo" && !!rem.next && dev.length === 1, "serveur : téléphone abonné, 21 h, série, langue, prénom et prochaine leçon connus");
  ok(await q.evaluate(() => window.__appKey === 65), "clé VAPID du serveur transmise au téléphone");
  await q.evaluate(() => UI.go("settings")); await q.waitForSelector(".rm-set");
  ok(/Chaque jour à 21 h/.test(await q.textContent(".rm-set")), "profil : « Chaque jour à 21 h, seulement si tu n'as pas encore pratiqué »");
  const before = (await get("/__pushes")).length;
  await q.click(".rm-set .pill-btn:has-text('M\\'envoyer un essai')");
  await q.waitForTimeout(800);
  ok((await get("/__pushes")).length === before + 1, "rappel d'essai envoyé au téléphone");
  await q.click(".rm-set .pill-btn:has-text('Désactiver')"); await q.waitForTimeout(500);
  ok(!(await get("/__tables")).reminders.find((r) => r.user_id === me).enabled, "rappels désactivés depuis le profil");

  console.log("6. Payant en sommeil : rien ne change");
  await fetch(O + "/__billing?on=0");
  const r = await newPage();
  await r.goto(O + "/"); await r.waitForSelector(".g-hello");
  await r.click(".g-cta"); await r.waitForSelector(".g-langs"); await r.click(".g-cta"); await r.waitForSelector(".g-langs");
  await r.click(".g-choice:has-text('Italien')"); await r.click(".g-cta");
  for (let i = 0; i < 8 && !(await r.isVisible("#g-name")); i++) { if (!(await r.$(".g-choice[aria-pressed=true]"))) { const c = await r.$(".g-choice"); if (c) await c.click(); } await r.click(".g-cta"); await r.waitForTimeout(150); }
  await r.fill("#g-name", "Luca"); await r.click(".g-cta");
  await r.fill("#g-email", "luca" + Date.now() + "@example.com"); await r.fill("#g-pass", "ciao2026!"); await r.click(".g-cta");
  await r.waitForSelector(".feed-hd", { timeout: 15000 }); await r.waitForTimeout(800);
  const off = await r.evaluate(() => { const ss = slots().filter((x) => x.mi >= 0 && x.un > 1).slice(0, 3); ss.forEach((x) => { home(); go(x.mi); }); return { prem: PREM.premium(), pw: !!document.querySelector(".pw"), billing: PREM.billing() }; });
  ok(off.prem && !off.pw && !off.billing, "sans clé Stripe : aucune limite, aucune offre");
  await r.evaluate(() => UI.go("profile")); await r.waitForSelector(".pg2-hd");
  ok(!(await r.$(".pw-card")), "pas de carte d'abonnement dans le profil");

  ok(!errors.length, "aucune erreur JavaScript" + (errors.length ? " : " + errors.slice(0, 3).join(" | ") : ""));
  console.log((fails ? "ÉCHEC" : "OK") + " : " + passes + " vérifications, " + fails + " échec(s)");
  await br.close(); process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
