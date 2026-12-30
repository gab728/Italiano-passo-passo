/* ---------- Premium (abonnement) et rappels sur le téléphone ----------
   Premium : tant que le paiement n'est pas ouvert sur le serveur (pas de clé Stripe), rien ne change et tout reste accessible.
   Une fois ouvert, la formule gratuite garde l'essentiel : l'unité 1 de chaque langue puis une nouvelle leçon par jour, quelques
   échanges par jour avec les personnages, un essai des révisions sur mesure, un article d'actualité par semaine. L'offre n'apparaît
   qu'à des moments naturels (jamais au milieu d'une leçon), et le paiement se fait sur la page sécurisée de Stripe.
   Rappels : notifications envoyées par le serveur (une par jour au plus, à l'heure choisie, et seulement si l'élève ne s'est pas
   encore entraîné), avec le ton des personnages. L'app envoie au serveur le strict nécessaire : dernier jour d'entraînement, série,
   fuseau horaire, langue. */
(function () {
  "use strict";
  const W = window.WEBAUTH; if (!W) return;
  const FREE = { lessons: 1 };
  // Minutes de conversation par jour et par formule (le serveur compte les caractères des répliques du prof : ~500 par minute).
  const talkMin = () => { const t = (PLAN && PLAN.talk && PLAN.talk.minutes) || {}; return { free: t.free || 3, premium: t.premium || 20, expert: t.expert || 60 }; };
  const elMin = () => { const t = (PLAN && PLAN.talk && PLAN.talk.el_minutes) || {}; return { premium: t.premium || 10, expert: t.expert || 30 }; };
  const tier = () => (!PLAN || !PLAN.billing ? "expert" : PLAN.tier || (PLAN.premium ? "premium" : "free"));
  const TIER_NAME = { premium: "Premium", expert: "Expert" };
  const txt = (tag, cls, s) => { const e = document.createElement(tag); if (cls) e.className = cls; if (s != null) e.textContent = s; return e; };
  const btn = (label, cls, fn) => { const b = txt("button", "pill-btn" + (cls ? " " + cls : "")); b.type = "button"; b.append(txt("span", null, label)); b.onclick = fn; return b; };
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* rien */ } } };
  const loc = () => (window.I18N ? I18N.locale() : "fr-FR");
  const ui = () => (window.I18N ? I18N.ui : "fr");
  const back = () => location.origin + location.pathname;

  /* ---------- L'abonnement ---------- */
  let PLAN = ls.get("ipp-plan");
  const billing = () => !!(PLAN && PLAN.billing);
  const premium = () => !PLAN || !PLAN.billing || !!PLAN.premium;
  async function refresh() {
    try { PLAN = await (await W.call("billing", { action: "status" })).json(); ls.set("ipp-plan", PLAN); } catch (e) { /* hors ligne : on garde le dernier état connu */ }
    iapSetup();
    return PLAN;
  }
  // Application mobile : abonnements par l'App Store ou Google Play (js/native.js), dès que le serveur donne la clé publique.
  const NAT = () => !!(window.NATIVE && NATIVE.on);
  function iapSetup() { if (NAT() && NATIVE.iapSetup && PLAN && W.user) NATIVE.iapSetup(PLAN, W.user.id).catch(() => {}); }
  const iapOn = () => NAT() && !!NATIVE.iap;
  // Abonnement modifiable ici : sur le web, celui payé par carte ; dans l'app, celui pris dans le store de ce téléphone.
  const canChange = () => NAT() ? iapOn() && PLAN.store === NATIVE.store : !!PLAN.manage;
  const STORE_NAME = { app_store: "l'App Store", play_store: "Google Play" };
  const money = (cents) => { const p = PLAN && PLAN.prices || { currency: "eur" }; try { return new Intl.NumberFormat(loc(), { style: "currency", currency: p.currency.toUpperCase() }).format(cents / 100); } catch (e) { return (cents / 100).toFixed(2) + " €"; } };
  const date = (iso) => { try { return new Date(iso).toLocaleDateString(loc(), { day: "numeric", month: "long" }); } catch (e) { return ""; } };

  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const REASONS = {
    lesson: ["Ta leçon gratuite du jour est faite", "Reviens demain pour la suivante, ou continue tout de suite avec Premium.", "star"],
    talk: ["Continue la conversation avec {1}", "Tes {0} minutes de conversation du jour sont écoulées.", "chat"],
    more: ["Parle plus longtemps", "Jusqu'à {0} minutes par jour avec Premium, et {1} avec Expert : de quoi vraiment progresser à l'oral.", "mic"],
    expert: ["Passe à Expert", "Jusqu'à {0} minutes de conversation par jour, avec les voix naturelles des personnages pendant {1} minutes.", "plane"],
    first: ["Bravo pour ta première conversation !", "Avec Premium, parle jusqu'à {0} minutes par jour avec les personnages et débloque toutes les leçons.", "star"],
    limit: ["L'assistant gratuit du jour est épuisé", "Il revient demain, ou tout de suite avec Premium."],
    car: ["Le mode voiture est réservé à Premium", "Révise à voix haute pendant tes trajets, sans toucher l'écran.", "car"],
    news: ["Ton article gratuit de la semaine est lu", "Avec Premium, l'actualité à ton niveau, tous les jours.", "news"],
    review: ["Ton essai gratuit est fait", "Avec Premium, les révisions sur mesure et la correction de tes traductions, chaque jour.", "spark"],
    streak: ["7 jours d'affilée, chapeau !", "Pour fêter ça, essaie Premium : tout est débloqué pendant l'essai.", "flame"],
    profile: ["Choisis ta formule", "Toutes les leçons et des conversations à voix haute, dans toutes les langues."],
    discover: ["Bravo pour ta première leçon ! 🎉", "Toute l'unité 1 reste ouverte pour découvrir NOE. Pour la suite du cours et les conversations, essaie Premium.", "star"],
    unit: ["La suite t'attend 🚀", "L'unité 1 est offerte. Pour continuer le cours, avec toutes les leçons, les conversations et le mode voiture, passe à Premium.", "star"],
  };
  let open = null;
  function close() { if (!open) return; const o = open; open = null; o.classList.remove("in"); setTimeout(() => o.remove(), 200); document.body.classList.remove("pw-open"); }
  // Application mobile sans paiement branché (clés RevenueCat absentes) : offre visible, sans bouton de paiement.
  const storeApp = () => NAT() && !iapOn();
  // Petits éléments du billet (même langage que l'inscription : tuiles du panneau des départs, perforation, trajet).
  const MIC = window.PHI ? PHI("microphone") : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  const CITY = { it: "ROMA", es: "MADRID", en: "LONDON", de: "BERLIN", pt: "RIO", fr: "PARIS", he: "TEL AVIV" };
  function tiles(s) { const f = txt("span", "pw-fl"); f.setAttribute("data-no-i18n", ""); f.setAttribute("aria-hidden", "true"); [...String(s).toLocaleUpperCase().slice(0, 12)].forEach((ch) => f.append(txt("i", ch === " " ? "sp" : null, ch === " " ? "" : ch))); return f; }
  const perf = () => txt("div", "pw-perf");
  const firstName = () => String((W.me && W.me.name) || (typeof S !== "undefined" && S.name) || (W.user && W.user.user_metadata && W.user.user_metadata.name) || "").trim().split(/\s+/)[0];
  const courseId = () => { try { return C().id; } catch (e) { return "it"; } };
  // L'offre. Feuille sombre en cours d'utilisation ; écran « Choisis ton billet » à la fin de l'inscription (opts.onb).
  // Formule gratuite : Premium et Expert (et la formule actuelle) ; abonné Premium : passage à Expert. Rend true s'il s'est affiché.
  function paywall(reason, opts) {
    opts = opts || {};
    const pv = !!opts.preview; // aperçu pour le propriétaire : vrais écrans, aucun paiement
    const t0 = pv ? "free" : tier();
    // Pas d'offre : paiement fermé, déjà Expert, ou Premium qu'on ne peut pas changer ici (offert, ou pris ailleurs).
    if (open || (!pv && (!billing() || t0 === "expert" || (t0 === "premium" && (PLAN.founder || !canChange()))))) return false;
    const onb = !!opts.onb && t0 === "free";
    const lock = !!opts.lock; // sans formule gratuite : pas de sortie, seulement l'essai ou l'abonnement
    const upgrade = t0 === "premium"; // abonné Premium : passage à Expert, sans nouveau paiement à saisir
    const P = PLAN.prices || { monthly: 999, yearly: 8999, trial_days: 7, expert: { monthly: 1999, yearly: 14999 } };
    const priceOf = (tr, pl) => tr === "expert" ? (pl === "monthly" ? P.expert.monthly : P.expert.yearly) : (pl === "monthly" ? P.monthly : P.yearly);
    const trial = pv || (!upgrade && !PLAN.trial_used && P.trial_days > 0);
    const tm = talkMin(), em = elMin(), who = (window.PERSONAS && PERSONAS.giulia && PERSONAS.giulia.name) || "Giulia";
    const key = upgrade && (reason === "talk" || reason === "more" || reason === "profile") ? "expert" : reason;
    const fill = (x) => key === "talk" ? x.replace("{0}", String(t0 === "premium" ? tm.premium : tm.free)).replace("{1}", opts.who || who)
      : key === "more" ? x.replace("{0}", String(tm.premium)).replace("{1}", String(tm.expert))
      : key === "expert" ? x.replace("{0}", String(tm.expert)).replace("{1}", String(em.expert)) : x.replace("{0}", String(tm.premium));
    const [h, sub] = (REASONS[key] || REASONS.profile).map(fill);
    let sel = upgrade ? "expert" : opts.tier === "expert" ? "expert" : "premium", plan = (PLAN.plan === "monthly" && upgrade) ? "monthly" : "yearly";
    const o = txt("div", "pw" + (onb ? " pw-onb" : "")); o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-label", "Premium");
    const box = txt("div", "pw-box"); o.append(box);
    const later = () => { close(); if (opts.onLater) opts.onLater(); };
    if (!onb && !lock) { const x = txt("button", "icon-btn pw-x"); x.type = "button"; x.setAttribute("aria-label", "Fermer"); x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'; x.onclick = later; box.append(x); }
    const ended = lock && !pv && PLAN.trial_used;
    const hEl = txt("h2", "pw-h", ended ? "Ton essai est terminé" : onb ? "Choisis ton billet, {0}".replace("{0}", firstName() || "").replace(/, $/, "") : h), subEl = txt("p", "pw-sub", onb ? "" : sub);
    if (onb) { const tg = txt("div", "pw-tagrow"); tg.append(txt("span", "pw-tag", "EMBARQUEMENT")); box.append(tg); }
    box.append(hEl, subEl);
    // Mensuel ou annuel : un sélecteur à deux positions, l'économie de l'annuel en vue.
    const per = txt("div", "pw-per"); per.setAttribute("role", "radiogroup"); per.setAttribute("aria-label", "Facturation");
    const perBtns = ["monthly", "yearly"].map((id) => { const b = txt("button", "pw-per-b"); b.type = "button"; b.dataset.plan = id; b.setAttribute("role", "radio"); b.append(txt("span", null, id === "yearly" ? "Annuel" : "Mensuel")); if (id === "yearly") b.append(txt("em", "pw-per-save")); b.onclick = () => { plan = id; draw(); }; per.append(b); return b; });
    // Les formules en cases : nom, prix par mois, minutes de conversation par jour.
    const tiers = txt("div", "pw-tiers" + (onb ? " two" : "")); tiers.setAttribute("role", "radiogroup"); tiers.setAttribute("aria-label", "Formules");
    const list = onb || upgrade || hardLock() ? ["premium", "expert"] : ["free", "premium", "expert"];
    const tierBtns = list.map((tr) => {
      const cur = tr === t0, b = txt(cur ? "div" : "button", "pw-tier" + (cur ? " cur" : "")); b.dataset.tier = tr;
      if (!cur) { b.type = "button"; b.setAttribute("role", "radio"); b.onclick = () => { sel = tr; draw(); }; }
      const n = txt("span", "pw-tier-n", tr === "free" ? "Gratuit" : TIER_NAME[tr]); if (cur) n.append(txt("span", null, " · actuel"));
      const pr = txt("span", "pw-tier-p"), mn = txt("span", "pw-tier-m"); mn.innerHTML = MIC;
      mn.append(txt("span", null, (onb ? "{0} min de conversation / jour" : "{0} min / jour").replace("{0}", String(tm[tr]))));
      b.append(n, pr, txt("span", "pw-tier-y"), mn); tiers.append(b); return b;
    });
    if (!upgrade) box.append(per);
    box.append(tiers, txt("p", "pw-tnote", onb ? "Leçons illimitées dans les deux. Ce qui change : le temps pour parler à voix haute avec les personnages." : "Conversation à voix haute avec les personnages, par jour."));
    // Le billet (inscription) ou la liste des avantages (feuille).
    const ul = txt("ul", "pw-feat");
    let tk = null, tkName = null, tkPill = null, route = null;
    if (onb) {
      tk = txt("div", "pw-tk"); const a = txt("div", "pw-tk-a"), hd = txt("div", "pw-tk-hd"); tkName = txt("span", "pw-lbl"); tkPill = txt("span", "pw-pill"); hd.append(tkName, tkPill);
      const two = txt("div", "pw-tk-two"), c1 = txt("div", "pw-tk-col"), c2 = txt("div", "pw-tk-col");
      c1.append(txt("span", "pw-lbl", "Passager"), tiles(firstName() || "NOE")); c2.append(txt("span", "pw-lbl", "Destination"), tiles(CITY[courseId()] || "ROMA")); two.append(c1, c2); a.append(hd, two);
      const b1 = txt("div", "pw-tk-b"); b1.append(ul); route = txt("div", "pw-tk-b pw-route-w");
      tk.append(a, perf(), b1, route); box.append(tk);
    } else box.append(ul);
    const go = txt("button", "pw-cta"); go.type = "button";
    const thenRow = txt("p", "pw-then-row"), then = txt("span", "pw-then");
    thenRow.append(then);
    const no = txt("button", "pw-later"); no.type = "button"; no.textContent = upgrade ? "Rester en Premium" : pv ? "Fermer l'aperçu" : "Plus tard"; no.onclick = later;
    if (lock && !pv) no.hidden = true;
    box.append(go, thenRow);
    const iap = !pv && iapOn(); let offers = null, offerErr = false;
    const legal = txt("p", "pw-legal", iap || (pv && NAT()) ? (NATIVE.platform === "ios"
      ? "Abonnement à renouvellement automatique, payé avec ton compte Apple à la confirmation. Il se renouvelle sauf si tu le résilies au moins 24 h avant la fin de la période, dans les réglages de ton compte Apple."
      : "Abonnement à renouvellement automatique, payé avec Google Play à la confirmation. Résiliable à tout moment dans Google Play, rubrique Paiements et abonnements.")
      : upgrade ? "La différence est calculée au prorata et prélevée aujourd'hui. Tu peux revenir à Premium depuis ton profil." : "Renouvellement automatique, résiliable à tout moment depuis ton profil. Paiement sécurisé par Stripe.");
    box.append(legal, no);
    // Sans formule gratuite : de quoi changer de compte ou gérer le sien (suppression comprise), sans pouvoir entrer dans l'app.
    if (lock && !pv) {
      const acc = txt("p", "pw-links pw-acc");
      const sw = txt("button", "linkbtn", "Changer de compte"); sw.type = "button"; sw.onclick = () => W.signOut(true);
      const me = txt("button", "linkbtn", "Mon compte"); me.type = "button"; me.onclick = () => { close(); locked = Date.now(); if (window.WEB && WEB.account) WEB.account(); };
      acc.append(sw, " · ", me); no.after(acc);
    }
    if (iap) {
      // Exigé par Apple : restaurer ses achats, conditions d'utilisation et confidentialité, à portée de main.
      const links = txt("p", "pw-links"), site = "https://noelang.app/";
      const restore = txt("button", "linkbtn", "Restaurer mes achats"); restore.type = "button";
      restore.onclick = async () => { restore.disabled = true; try { await NATIVE.iapRestore(); PLAN = await (await W.call("billing", { action: "store_sync" })).json(); ls.set("ipp-plan", PLAN); if (premium()) { close(); celebrate(); } else speakNote("Aucun abonnement à restaurer sur ce compte."); } catch (e) { speakNote("La restauration n'a pas pu se faire. Réessaie dans un moment."); } restore.disabled = false; };
      const a1 = txt("a", null, "Conditions d'utilisation"); a1.href = NATIVE.platform === "ios" ? "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" : site + "aide.html"; a1.target = "_blank";
      const a2 = txt("a", null, "Confidentialité"); a2.href = site + "confidentialite.html"; a2.target = "_blank";
      links.append(restore, " · ", a1, " · ", a2); box.append(links);
      NATIVE.iapOffers().then((x) => { offers = x; offerErr = !Object.keys(x).length; draw(); }).catch(() => { offerErr = true; draw(); });
    }
    // Prix affichés : ceux du store dans l'app (monnaie du téléphone), sinon ceux du serveur.
    const storeOf = (tr, id) => offers && offers[tr + "_" + id];
    const shown = (tr, id) => { if (!iap) return money(priceOf(tr, id)); const x = storeOf(tr, id); return x ? x.price : "…"; };
    const perMonth = (tr) => { if (!iap) return money(Math.floor(priceOf(tr, "yearly") / 12)); const x = storeOf(tr, "yearly"); if (!x || !x.amount) return "…"; try { return new Intl.NumberFormat(loc(), { style: "currency", currency: x.currency }).format(Math.floor(x.amount / 12 * 100) / 100); } catch (e) { return ""; } };
    const saving = (tr) => { if (!iap) return Math.round(100 * (1 - priceOf(tr, "yearly") / (priceOf(tr, "monthly") * 12))); const y = storeOf(tr, "yearly"), m = storeOf(tr, "monthly"); return y && m && m.amount ? Math.round(100 * (1 - y.amount / (m.amount * 12))) : 0; };
    const trialOf = (tr, pl) => { if (pv) return 7; if (upgrade || PLAN.trial_used) return 0; if (!iap) return trial ? P.trial_days : 0; const x = storeOf(tr, pl); if (!x || !x.trial) return 0; const t = x.trial; return /WEEK/i.test(t.unit) ? 7 * (t.n || 1) : /MONTH/i.test(t.unit) ? 30 * (t.n || 1) : t.n || 0; };
    const FEAT = { premium: ["Toutes les leçons, sans attendre", window.NATIVE && NATIVE.noNews ? "Le mode voiture, sans les mains" : "Le mode voiture et l'actu chaque jour"], expert: ["Voix naturelles des personnages pendant {1} min par jour", "Tout ce qu'offre Premium"] };
    function draw() {
      const td = trialOf(sel, plan), pr = shown(sel, plan);
      tierBtns.forEach((b) => { const tr = b.dataset.tier, on = tr === sel; b.classList.toggle("sel", on); if (b.tagName === "BUTTON") b.setAttribute("aria-checked", String(on));
        b.querySelector(".pw-tier-p").replaceChildren(...(tr === "free" ? [money(0).replace(/[.,]00(?=\D|$)/, "")] : [plan === "yearly" ? perMonth(tr) : shown(tr, "monthly"), txt("small", null, " / mois")]));
        // Sous le prix : en annuel, le prix mensuel barré et le montant facturé par an ; en mensuel, « sans engagement ».
        const y = b.querySelector(".pw-tier-y"); y.replaceChildren();
        if (tr !== "free") { if (plan === "yearly") { if (saving(tr) > 0) y.append(txt("s", null, shown(tr, "monthly")), " "); y.append(txt("span", null, "{0} par an".replace("{0}", shown(tr, "yearly")))); } else y.append(txt("span", null, "Sans engagement")); } });
      const sv = saving(sel === "free" ? "premium" : sel);
      perBtns.forEach((b) => { const on = b.dataset.plan === plan; b.classList.toggle("sel", on); b.setAttribute("aria-checked", String(on)); if (b.dataset.plan === "yearly") { const e = b.querySelector(".pw-per-save"); e.textContent = sv > 0 ? "−{0} %".replace("{0}", String(sv)) : ""; e.hidden = !(sv > 0); } });
      ul.replaceChildren(); FEAT[sel].forEach((f) => { const li = txt("li"); li.innerHTML = CHECK; li.append(txt("span", null, f.replace("{1}", String(em[sel])))); ul.append(li); });
      if (onb) {
        subEl.textContent = ended ? "Choisis ton billet pour continuer ton voyage." : td ? "{0} jours offerts pour essayer. Annulable à tout moment.".replace("{0}", String(td)) : sel === "expert" ? "Pour parler une heure par jour. Annulable à tout moment." : "Annulable à tout moment.";
        tkName.textContent = sel === "expert" ? "Billet Expert" : "Billet Premium"; tkPill.textContent = td ? "{0} jours offerts".replace("{0}", String(td)) : ""; tkPill.hidden = !td;
        route.replaceChildren(); route.hidden = !td; tk.classList.toggle("no-route", !td);
        if (td) { const r = txt("div", "pw-route"); [["Aujourd'hui", "Tout est ouvert"], ["Jour {0}".replace("{0}", String(td)), (plan === "yearly" ? "{0} / an" : "{0} / mois").replace("{0}", pr)]].forEach(([b, s]) => { const st = txt("div", "pw-stop"); st.append(txt("i"), txt("b", null, b), txt("span", null, s)); r.append(st); }); route.append(perf(), r); }
      }
      if (iap) go.disabled = offerErr || !storeOf(sel, plan);
      if (iap && offerErr) { then.textContent = "L'App Store ou Google Play ne répond pas pour l'instant. Réessaie dans un moment."; thenRow.classList.add("err"); go.textContent = sel === "expert" ? "Choisir Expert" : "Choisir Premium"; return; }
      // Sous le bouton : ce qui sera prélevé, et en annuel ce que ça fait par mois.
      then.textContent = (plan === "yearly" ? (td ? "Puis {0} par an, soit {1} par mois" : "{0} par an, soit {1} par mois") : (td ? "Puis {0} par mois, sans engagement" : "{0} par mois, sans engagement")).replace("{0}", pr).replace("{1}", perMonth(sel));
      go.textContent = upgrade ? "Passer à Expert" : td ? (onb ? "Commencer l'essai gratuit" : "Essayer {0} jours gratuitement".replace("{0}", String(td))) : sel === "expert" ? (t0 === "free" ? "Choisir Expert" : "Passer à Expert") : "Choisir Premium";
    }
    go.onclick = async () => {
      if (pv) { close(); speakNote("Aperçu : aucun paiement n'est lancé."); setTimeout(() => celebrate(true), 250); return; }
      // Le store met parfois quelques secondes à ouvrir sa fenêtre : le bouton tourne et l'écran est figé, pour qu'on voie que ça avance.
      const busy = (on) => { go.classList.toggle("busy", on); box.classList.toggle("pw-busy", on); go.setAttribute("aria-busy", String(on)); };
      go.disabled = true; const was = go.textContent; go.textContent = upgrade ? "Un instant…" : "Ouverture du paiement…"; busy(true);
      if (iap) {
        // Achat dans l'App Store / Google Play, puis le serveur relit l'abonnement chez RevenueCat.
        try {
          await NATIVE.iapBuy(sel, plan, upgrade ? String(PLAN.product || "") : "");
          go.textContent = "Activation de ton billet…";
          for (let k = 0; k < 4; k++) { PLAN = await (await W.call("billing", { action: "store_sync" })).json(); if (tier() === sel || (sel === "premium" && premium())) break; await new Promise((r) => setTimeout(r, 1500)); }
          ls.set("ipp-plan", PLAN); close(); celebrate();
        } catch (e) {
          go.disabled = false; go.textContent = was; busy(false);
          if (!(e && e.code === "cancel")) speakNote("L'achat n'a pas pu se faire. Rien n'a été prélevé. Réessaie dans un moment.");
        }
        return;
      }
      try {
        if (upgrade) { PLAN = await (await W.call("billing", { action: "change", tier: "expert" })).json(); ls.set("ipp-plan", PLAN); close(); celebrate(); return; }
        const r = await (await W.call("billing", { action: "checkout", plan, tier: sel, return_url: back(), ui: ui() })).json(); if (r.url) { location.href = r.url; return; } throw new Error("url");
      } catch (e) { go.disabled = false; go.textContent = was; busy(false); speakNote(e && e.code === "already" ? "Tu as déjà un abonnement : change de formule depuis ton profil." : "Le paiement ne s'ouvre pas pour l'instant. Réessaie dans un moment."); if (e && e.code === "already") { close(); refresh(); } }
    };
    draw();
    // Application mobile sans paiement branché : pas de paiement par carte ici. Site sans paiement par carte : l'abonnement se prend dans l'app.
    if (pv) { /* aperçu : on montre tout */ }
    else if (storeApp()) { go.hidden = true; thenRow.hidden = true; legal.hidden = true; go.after(txt("p", "pw-native", "Bientôt : l'abonnement directement dans l'app.")); }
    else if (!NAT() && PLAN.web_pay === false) { go.hidden = true; thenRow.hidden = true; legal.hidden = true; go.after(txt("p", "pw-native", "L'abonnement se prend dans l'application NOE, sur iPhone ou Android.")); }
    document.body.append(o); document.body.classList.add("pw-open"); open = o; requestAnimationFrame(() => o.classList.add("in"));
    o.addEventListener("keydown", (e) => { if (e.key === "Escape" && !(lock && !pv)) later(); });
    setTimeout(() => go.focus(), 50);
    if (!pv) { S.pw = Object.assign({}, S.pw || {}, { [onb ? "onb" : reason]: day() }); save(); }
    return true;
  }
  async function portal() {
    try { const r = await (await W.call("billing", { action: "portal", return_url: back() })).json(); if (r.url) location.href = r.url; }
    catch (e) { speakNote("La gestion de l'abonnement ne s'ouvre pas pour l'instant. Réessaie dans un moment."); }
  }
  // Retour de la page de paiement (ou de la gestion de l'abonnement).
  async function landing() {
    const q = new URLSearchParams(location.search), b = q.get("billing");
    if (!b) return;
    const clean = () => { try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* rien */ } };
    if (b === "ok") {
      try { PLAN = await (await W.call("billing", { action: "sync", session_id: q.get("session_id") || "" })).json(); ls.set("ipp-plan", PLAN); } catch (e) { await refresh(); }
      clean();
      if (PLAN && PLAN.billing && premium()) celebrate();
    } else { clean(); await refresh(); if (b === "cancel") speakNote("Paiement annulé : rien n'a été prélevé."); }
    if (typeof view !== "undefined" && view === "profile" && window.UI) UI.go("profile");
  }
  function celebrate(pv) {
    const o = txt("div", "pw pw-yay"); const box = txt("div", "pw-box"); o.append(box);
    const P0 = pv ? { status: "trialing", trial_end: new Date(Date.now() + 7 * 864e5).toISOString() } : PLAN;
    const tr = pv ? "premium" : tier(), trialing = P0.status === "trialing" && P0.trial_end, tm = talkMin();
    const yay = txt("div", "pw-confetti"); if (window.LINO) yay.append(LINO("joy", 108)); box.append(yay, txt("h2", "pw-h", tr === "expert" ? "Bienvenue en Expert !" : "Bienvenue en Premium !"));
    box.append(txt("p", "pw-sub", trialing ? "Ton essai est ouvert jusqu'au {0}. On te prévient la veille, promis.".replace("{0}", date(P0.trial_end)) : (window.NATIVE && NATIVE.noNews ? "Tout est débloqué : leçons, conversations et mode voiture." : "Tout est débloqué : leçons, conversations, mode voiture et actualité.")));
    // Le billet composté.
    const tk = txt("div", "pw-tk"), a = txt("div", "pw-tk-a"), hd = txt("div", "pw-tk-hd"); hd.append(txt("span", "pw-lbl", tr === "expert" ? "Billet Expert" : "Billet Premium"));
    const two = txt("div", "pw-tk-two"), c1 = txt("div", "pw-tk-col"), c2 = txt("div", "pw-tk-col");
    c1.append(txt("span", "pw-lbl", "Passager"), tiles(firstName() || "NOE")); c2.append(txt("span", "pw-lbl", "Conversation"), tiles(String(tm[tr] || tm.premium) + " MIN")); two.append(c1, c2); a.append(hd, two);
    const st = txt("div", "pw-stamp"); st.append(txt("b", null, "COMPOSTÉ")); if (trialing) st.append(txt("small", null, "ESSAI · {0}".replace("{0}", (() => { try { return new Date(P0.trial_end).toLocaleDateString(loc(), { day: "numeric", month: "short" }).toLocaleUpperCase(); } catch (e) { return ""; } })()))); a.append(st);
    const b1 = txt("div", "pw-tk-b"), ul = txt("ul", "pw-feat");
    (tr === "expert" ? ["{0} min de conversation par jour".replace("{0}", String(tm.expert)), "Voix naturelles des personnages"] : ["Toutes les leçons sont ouvertes", "{0} min de conversation par jour".replace("{0}", String(tm.premium))]).forEach((f) => { const li = txt("li"); li.innerHTML = CHECK; li.append(txt("span", null, f)); ul.append(li); });
    b1.append(ul); tk.append(a, perf(), b1); box.append(tk);
    const go = txt("button", "pw-cta"); go.type = "button"; go.textContent = "Continuer mon voyage"; go.onclick = () => { o.classList.remove("in"); setTimeout(() => o.remove(), 200); document.body.classList.remove("pw-open"); };
    box.append(go); document.body.append(o); document.body.classList.add("pw-open"); requestAnimationFrame(() => o.classList.add("in"));
    try { if (window.NATIVE && NATIVE.haptic) NATIVE.haptic("success"); else if (navigator.vibrate) navigator.vibrate([20, 40, 20]); } catch (e) { /* rien */ }
  }

  /* ---------- Les limites de la formule gratuite ---------- */
  const gated = () => billing() && !premium();
  const today = () => day();
  const week = () => Math.floor((day() + 3) / 7);
  const count = (k, per) => { const o = (S.fq || {})[k]; return o && o.p === per ? o.n : 0; };
  const add = (k, per, extra) => { S.fq = Object.assign({}, S.fq || {}); const o = S.fq[k] && S.fq[k].p === per ? S.fq[k] : { p: per, n: 0 }; S.fq[k] = Object.assign({}, o, { n: o.n + 1 }, extra || {}); save(); };
  // Leçon : l'unité 1 et toute leçon déjà commencée restent ouvertes ; sinon une nouvelle leçon par jour.
  const go0 = go;
  go = function (mi) {
    const m = M[mi];
    if (m && gated()) {
      const key = String(m.id), st = S[key] || {}, x = slots().find((y) => y.mi === mi), fl = (S.fq || {}).lesson || {};
      const free = (x && x.un === 1) || st.i || st.done || (fl.p === today() && (fl.ids || []).includes(key));
      if (!free && hardLock()) { paywall("unit"); return; }
      if (!free) {
        if (count("lesson", today()) >= FREE.lessons) { paywall("lesson"); return; }
        add("lesson", today(), { ids: ((fl.p === today() && fl.ids) || []).concat(key) });
      }
    }
    return go0.apply(this, arguments);
  };
  // Conversation : minutes par jour selon la formule (3 / 20 / 60), comptées par le serveur en caractères des répliques du prof.
  // Le compteur est mis à jour à chaque réplique (fin du flux de Claude). Une réponse commencée n'est jamais coupée.
  const talk = () => (PLAN && PLAN.talk) || {};
  const limited = () => billing() && !talk().unlimited && Number(talk().max) > 0;
  const minsLeft = () => { const t = talk(); return Math.max(0, Math.ceil(((t.max || 0) - (t.used || 0)) / (t.per_min || 500))); };
  window.addEventListener("ipp-talk", (e) => { if (!PLAN || !PLAN.talk || !e.detail) return; PLAN.talk.used = +e.detail.used || 0; if (e.detail.max) PLAN.talk.max = +e.detail.max; ls.set("ipp-plan", PLAN); quotaUi(); });
  // Minutes écoulées : l'offre de la formule au-dessus, ou, en Expert, un mot pour dire à demain.
  function talkOut() {
    if (DM && DM.hands) dmHands(false);
    const t = tier();
    if (t === "expert") { speakNote("Tu as parlé {0} minutes aujourd'hui, bravo ! La conversation reprend demain.".replace("{0}", String(talkMin().expert))); return; }
    if (!paywall("talk", { who: DM && DM.p && DM.p.name && DM.p.name.length < 24 ? DM.p.name : "" })) speakNote("Tes minutes de conversation du jour sont écoulées. Elles reviennent demain.");
  }
  const send0 = dmSend;
  dmSend = function (text, voice) {
    if (limited() && DM && !DM.busy && !(voice && VO.command(text)) && minsLeft() <= 0) { talkOut(); return; }
    return send0.apply(this, arguments);
  };
  // Dans la conversation : les minutes qui restent (toujours en gratuit, sur la fin en Premium), et à une minute de la fin, une proposition douce.
  function quotaUi() {
    if (!limited() || !DM || !DM.ui || !DM.ui.wrap) return;
    const t = tier(), left = minsLeft();
    let q = DM.ui.wrap.querySelector(".dm-quota");
    if (t === "expert" || (t === "premium" && (left > 5 || PLAN.founder))) { if (q) q.remove(); return; }
    const nxt = t === "free" ? "premium" : "expert";
    if (!q) {
      q = txt("button", "dm-quota"); q.type = "button"; q.onclick = () => paywall("more"); q.setAttribute("aria-label", "Minutes de conversation restantes aujourd'hui. Voir les formules");
      q.append(txt("span", "dm-quota-n"), txt("span", "dm-quota-up", (nxt === "expert" ? "Expert : {0} min/j" : "Premium : {0} min/j").replace("{0}", String(talkMin()[nxt]))));
      if (DM.ui.sug) DM.ui.sug.prepend(q); else DM.ui.wrap.prepend(q); // dans la rangée fixe au-dessus de la saisie : toujours visible
    }
    { const qn = q.querySelector(".dm-quota-n"); qn.textContent = ""; if (window.PICTO) qn.append(PICTO("timer", "sm")); qn.append(txt("span", null, "{0} min".replace("{0}", String(left)))); }
    q.classList.toggle("low", left <= 1);
    if (left === 1 && (S.pw || {}).nudge !== today() && DM.ui.log) {
      S.pw = Object.assign({}, S.pw || {}, { nudge: today() });
      const n = txt("div", "dm-upsell");
      n.append(txt("p", null, (nxt === "expert" ? "Plus qu'une minute de conversation aujourd'hui. Avec Expert, parle jusqu'à {0} minutes par jour." : "Plus qu'une minute de conversation gratuite aujourd'hui. Avec Premium, parle jusqu'à {0} minutes par jour.").replace("{0}", String(talkMin()[nxt]))));
      n.append(btn("Parler plus longtemps", "dark", () => paywall("more")));
      DM.ui.log.append(n); try { dmScroll(); } catch (e) { /* rien */ }
    }
  }
  const open0 = dmOpen;
  dmOpen = function () { const r = open0.apply(this, arguments); quotaUi(); if (billing()) refresh().then(quotaUi); return r; };
  // Fin de la toute première conversation : la première proposition.
  const end0 = dmEnd, leave0 = dmLeave;
  const afterTalk = () => {
    if (!billing() || tier() === "expert") return;
    if (!gated()) { setTimeout(() => { if (typeof view === "undefined" || view === "dm" || !root || root.querySelector(".talk-up")) return; const c = talkCard(true); if (c) root.append(c); }, 600); return; }
    if ((S.dmn || 0) >= 1 && !(S.pw || {}).first) return setTimeout(() => paywall("first"), 900);
    // Après le bilan : combien de minutes aujourd'hui, et ce que Premium permet.
    setTimeout(() => { if (typeof view === "undefined" || view === "dm" || !root || root.querySelector(".talk-up")) return; const c = talkCard(true); if (c) root.append(c); }, 600);
  };
  dmEnd = function () { const r = end0.apply(this, arguments); afterTalk(); return r; };
  dmLeave = function () { const r = leave0.apply(this, arguments); afterTalk(); return r; };
  // Mode voiture : Premium.
  const car0 = audioSetup;
  audioSetup = function () { if (gated() && paywall("car")) return; return car0.apply(this, arguments); };
  // Révision sur mesure et « Mes fautes » : un essai chacun. Appelé par train.js à l'ouverture de chaque série.
  function gateReview(kind) {
    if (!gated()) return false;
    if (count(kind, 0) >= 1) return paywall("review") || true;
    add(kind, 0); return false;
  }
  // Actualité : un article par semaine (relire un article déjà ouvert reste possible). Appelé par news.js à l'ouverture d'un article.
  function gateNews(it, fromHist) {
    if (!gated() || fromHist || !it || (S.nw || {})[it.id]) return false;
    if (count("news", week()) >= 1) return paywall("news") || true;
    add("news", week()); return false;
  }
  // Plafond gratuit atteint côté serveur : l'offre, une fois par jour.
  if (typeof AI_ERR === "object") AI_ERR.free_limit = "Tu as utilisé l'assistant gratuit du jour. Il revient demain, ou tout de suite avec Premium.";
  const fail0 = aiFail;
  if (typeof AI_ERR === "object") AI_ERR.talk_limit = "Tes minutes de conversation du jour sont écoulées.";
  aiFail = function (e) {
    if (e && e.code === "free_limit" && (S.pw || {}).limit !== today()) setTimeout(() => paywall("limit"), 400);
    if (e && e.code === "talk_limit") setTimeout(talkOut, 300);
    return fail0.apply(this, arguments);
  };
  // 7 jours d'affilée : une proposition, une seule fois.
  function streakOffer() { if (gated() && streak() >= 7 && !(S.pw || {}).streak && !PLAN.trial_used) paywall("streak"); }

  /* ---------- Les rappels ---------- */
  // Application mobile : rappels programmés sur le téléphone (js/native.js), sans service worker ni notifications web.
  const NR = () => (window.NATIVE && NATIVE.on && NATIVE.reminders) || null;
  const RM = {
    supported: () => !!NR() || ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window),
    perm: () => (NR() ? NR().perm : ("Notification" in window ? Notification.permission : "default")),
    ios: () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    standalone: () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true,
    needsInstall: () => !NR() && RM.ios() && !RM.standalone(),
    on: () => !!(S.rm && S.rm.on),
    hour: () => (S.rm && Number.isInteger(S.rm.hour) ? S.rm.hour : (() => { const h = new Date().getHours(); return h >= 7 && h <= 22 ? h : 19; })()),
    async reg() {
      let r = await navigator.serviceWorker.getRegistration();
      if (!r) r = await navigator.serviceWorker.register("sw.js");
      return navigator.serviceWorker.ready.then((x) => x || r);
    },
    state() {
      const d = S.d || {}; let last = -1; Object.keys(d).forEach((k) => { if (d[k] > 0 && +k > last) last = +k; });
      let tz = "Europe/Paris"; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz; } catch (e) { /* rien */ }
      return { last: last >= 0 ? new Date(last * 864e5).toISOString().slice(0, 10) : undefined, streak: streak(), tz, ui: ui(), course: C().id, name: ((W.me && W.me.name) || "").split(/\s+/)[0],
        word: RM.word(), next: RM.next() };
    },
    // Un mot déjà vu (le même toute la journée), cité dans les rappels : « Tu te souviens de « ciao » ? ».
    word() {
      try {
        const seen = (typeof words === "function" ? words() : []).filter((w) => S.v && S.v[w.key] && w.it && w.fr && w.it.length <= 40 && w.fr.length <= 50 && !/[<>|]/.test(w.it + w.fr));
        if (!seen.length) return null;
        const w = seen[((day() % seen.length) + seen.length) % seen.length]; return [w.it, w.fr];
      } catch (e) { return null; }
    },
    // Titre de la prochaine leçon du programme (dans la langue de l'app).
    next() {
      try { const x = (typeof slots === "function" ? slots() : []).find((y) => !(typeof isDone === "function" && isDone(y))); return x && x.l && x.l.t ? String(x.l.t).slice(0, 90) : ""; }
      catch (e) { return ""; }
    },
    async enable(hour) {
      if (NR()) {
        const r = await NR().enable(hour, RM.state()); if (r !== "ok") return r;
        S.rm = Object.assign({}, S.rm || {}, { on: true, hour }); save(); sent = JSON.stringify(RM.state());
        return "ok";
      }
      if (!RM.supported()) return "unsupported";
      let perm = Notification.permission;
      if (perm === "default") perm = await Notification.requestPermission();
      if (perm !== "granted") return "denied";
      const key = (await (await W.call("push", { action: "key" })).json()).key;
      const reg = await RM.reg();
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
      await W.call("push", Object.assign({ action: "subscribe", sub: sub.toJSON ? sub.toJSON() : sub, hour }, RM.state()));
      S.rm = Object.assign({}, S.rm || {}, { on: true, hour }); save(); sent = JSON.stringify(RM.state());
      return "ok";
    },
    async disable() {
      if (NR()) { await NR().disable().catch(() => {}); S.rm = Object.assign({}, S.rm || {}, { on: false }); save(); return; }
      try { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); await W.call("push", { action: "unsubscribe", endpoint: sub ? sub.endpoint : "", all: !sub }); if (sub) await sub.unsubscribe(); } catch (e) { /* hors ligne */ }
      S.rm = Object.assign({}, S.rm || {}, { on: false }); save();
    },
  };
  const b64 = (s) => { const t = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); const o = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) o[i] = t.charCodeAt(i); return o; };
  // L'état d'entraînement part au serveur quand il change (série, dernier jour, langue…), seulement si les rappels sont activés.
  let sent = ls.get("ipp-rm-sent") || "";
  async function report(force) {
    if (!RM.on()) return;
    const s = JSON.stringify(RM.state()); if (!force && s === sent) return;
    if (NR()) { sent = s; ls.set("ipp-rm-sent", s); try { await NR().refresh(RM.state(), RM.hour()); } catch (e) { /* plus tard */ } return; }
    try { await W.call("push", Object.assign({ action: "state" }, RM.state())); sent = s; ls.set("ipp-rm-sent", s); } catch (e) { /* plus tard */ }
  }
  setInterval(() => report(false), 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") report(false); });
  const HOURS = [8, 12, 18, 19, 21];
  const hourLabel = (h) => (ui() === "en" ? (h % 12 || 12) + (h < 12 ? " a.m." : " p.m.") : h + " h");
  function hourChips(cur, onPick) {
    const g = txt("div", "chips rm-hours");
    (HOURS.includes(cur) ? HOURS : HOURS.filter((h) => h !== 18).concat(cur).sort((x, y) => x - y)).forEach((h) => { const c = txt("button", "chip" + (h === cur ? " sel" : ""), hourLabel(h)); c.type = "button"; c.setAttribute("aria-pressed", String(h === cur)); c.onclick = () => { g.querySelectorAll(".chip").forEach((b) => { b.classList.remove("sel"); b.setAttribute("aria-pressed", "false"); }); c.classList.add("sel"); c.setAttribute("aria-pressed", "true"); onPick(h); }; g.append(c); });
    return g;
  }
  const deniedNote = "Les notifications sont bloquées pour cette app : autorise-les dans les réglages du téléphone ou du navigateur, puis réessaie.";
  const installNote = "Sur iPhone, ajoute d'abord l'app à ton écran d'accueil (bouton Partager, puis « Sur l'écran d'accueil ») : les rappels marchent ensuite.";
  // Carte de fin de leçon (comme Duolingo après la première leçon) : le prof propose de faire signe chaque jour, à l'heure
  // où l'élève vient de pratiquer ; un seul toucher pour accepter, « Changer l'heure » pour en choisir une autre.
  // Refusée : reproposée trois jours plus tard, quatre fois au plus.
  function remCard() {
    if (RM.on() || !(RM.supported() || RM.needsInstall())) return null;
    if (!Object.values(S.d || {}).some((n) => n > 0)) return null;
    const rm = S.rm || {}, later = rm.later || -99; if (day() - later < 3 || (rm.asks || 0) >= 4) return null;
    if (RM.supported() && RM.perm() === "denied") return null;
    S.rm = Object.assign({}, rm, { later: day(), asks: (rm.asks || 0) + 1 }); save();
    const P = (window.PERSONAS && PERSONAS.giulia) || {}, who = P.name || "";
    const c = txt("section", "card rm-card"), top = txt("div", "rm-top");
    if (P.face) { const f = txt("img", "rm-face"); f.src = "img/personas/" + P.face + ".svg"; f.alt = ""; top.append(f); }
    else top.append(window.PICTO ? PICTO("bell", "rm-bell") : txt("span", "rm-bell"));
    const t = txt("div", "rm-t"); top.append(t);
    const x = txt("button", "rm-x"); x.type = "button"; x.setAttribute("aria-label", "Plus tard"); x.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'; x.onclick = () => c.remove();
    top.append(x); c.append(top);
    if (RM.needsInstall()) { t.append(txt("b", null, "Je te fais signe chaque jour ?"), txt("small", "muted", installNote)); return c; }
    let hour = RM.hour();
    const line = txt("small", "muted");
    const say = () => { line.textContent = "{0} t'envoie un petit mot chaque jour à {1} pour garder ta série 🔥, et rien si tu as déjà pratiqué.".replace("{0}", who || "NOE").replace("{1}", hourLabel(hour)); };
    t.append(txt("b", null, "Je te fais signe chaque jour ?"), line); say();
    const more = txt("div", "rm-more"); more.hidden = true;
    more.append(hourChips(hour, (h) => { hour = h; say(); }));
    const yes = btn("Oui, rappelle-moi", "dark rm-yes", async () => {
      yes.disabled = true; const r = await RM.enable(hour).catch(() => "error");
      if (r === "ok") { const ok = txt("div", "rm-top"); ok.append(window.PICTO ? PICTO("check", "rm-bell ok") : txt("span", "rm-bell"), txt("b", "rm-done", "C'est noté ! On te fait signe chaque jour à {0}.".replace("{0}", hourLabel(hour)))); c.replaceChildren(ok); setTimeout(() => c.remove(), 4000); }
      else { yes.disabled = false; speakNote(r === "denied" ? deniedNote : "Les rappels ne s'activent pas sur ce téléphone pour l'instant."); }
    });
    const change = txt("button", "rm-change", "Changer l'heure"); change.type = "button"; change.onclick = () => { more.hidden = false; change.hidden = true; };
    const acts = txt("div", "rm-acts"); acts.append(yes, change);
    c.append(more, acts); return c;
  }
  // Carte du profil : réglage des rappels.
  function remSettings() {
    const c = txt("section", "card goal-c rm-set");
    c.append(txt("b", null, "Rappels"));
    const note = txt("small", "muted"); c.append(note);
    if (!RM.supported()) { note.textContent = RM.needsInstall() ? installNote : "Ce navigateur ne reçoit pas de notifications."; return c; }
    if (RM.perm() === "denied") { note.textContent = deniedNote; return c; }
    let hour = RM.hour();
    const draw = () => {
      note.textContent = RM.on() ? "Chaque jour à {0}, seulement si tu n'as pas encore pratiqué.".replace("{0}", hourLabel(hour)) : "Un petit signe chaque jour pour garder ta série, avec le sourire.";
      tog.querySelector("span").textContent = RM.on() ? "Désactiver" : "Activer les rappels";
      test.hidden = !RM.on();
    };
    c.append(hourChips(hour, async (h) => { hour = h; if (RM.on()) { S.rm.hour = h; save(); try { if (NR()) await NR().refresh(RM.state(), h); else await W.call("push", Object.assign({ action: "state", hour: h }, RM.state())); } catch (e) { /* plus tard */ } } draw(); }));
    const a = txt("div", "acts two");
    const tog = btn("", "soft", async () => { tog.disabled = true; if (RM.on()) await RM.disable(); else { const r = await RM.enable(hour).catch(() => "error"); if (r !== "ok") speakNote(r === "denied" ? deniedNote : "Les rappels ne s'activent pas sur ce téléphone pour l'instant."); } tog.disabled = false; draw(); });
    const test = btn("M'envoyer un essai", "", async () => { test.disabled = true; try { if (NR()) await NR().test(); else await W.call("push", { action: "test" }); speakNote("C'est parti : le rappel arrive dans quelques secondes."); } catch (e) { speakNote("Le rappel d'essai n'a pas pu partir. Désactive puis réactive les rappels."); } test.disabled = false; });
    a.append(tog, test); c.append(a); draw();
    return c;
  }
  // Onglet Parler et fin de conversation (formule gratuite) : les minutes du jour et l'offre de parler plus longtemps.
  function talkCard(after) {
    if (!limited()) return null;
    const t = tier(), tm = talkMin(), max = t === "premium" ? tm.premium : tm.free, used = Math.min(max, max - minsLeft());
    if (t === "expert" || (t === "premium" && (PLAN.founder || used < max / 2))) return null;
    const nxt = t === "free" ? "premium" : "expert";
    const c = txt("section", "card talk-up"); const tt = txt("div", "talk-up-t");
    tt.append(txt("b", null, after || t === "premium" ? "Tu as parlé {0} min sur {1} aujourd'hui".replace("{0}", String(used)).replace("{1}", String(max)) : "{0} minutes de conversation par jour en gratuit".replace("{0}", String(tm.free))));
    tt.append(txt("small", null, nxt === "expert" ? "Avec Expert, parle jusqu'à {0} minutes par jour.".replace("{0}", String(tm.expert)) : "Premium : {0} minutes par jour. Expert : {1} minutes.".replace("{0}", String(tm.premium)).replace("{1}", String(tm.expert))));
    const bar = txt("div", "talk-up-bar"); const fillb = txt("i"); fillb.style.width = Math.round(100 * used / max) + "%"; bar.append(fillb);
    c.append(window.PICTO ? PICTO("mic", "talk-up-ic") : txt("span", "talk-up-ic"), tt, bar, btn("Parler plus longtemps", "dark", () => paywall("more")));
    return c;
  }
  // Carte du profil : l'abonnement, en billet (formule, phrase claire, minutes du jour, boutons).
  function planCard() {
    if (!billing()) return null;
    const c = txt("section", "card pw-card" + (premium() ? " on" : ""));
    const s0 = PLAN, tm = talkMin(), tr = tier(), name = TIER_NAME[tr] || "Premium";
    const a0 = txt("div", "pw-tk-a"), hd = txt("div", "pw-tk-hd"), t = txt("div", "pw-card-t"); a0.append(hd, t); c.append(a0);
    const head = (label, pill) => { hd.append(txt("span", "pw-lbl", label)); if (pill) hd.append(txt("span", "pw-pill", pill)); };
    const usage = (max) => { if (!limited()) return; const used = Math.min(max, max - minsLeft()), m = txt("div", "pw-use"), bar = txt("div", "pw-use-bar"), f = txt("i"); f.style.width = Math.round(100 * used / Math.max(1, max)) + "%"; bar.append(f); m.append(bar, txt("small", null, "Aujourd'hui : {0} min sur {1}".replace("{0}", String(used)).replace("{1}", String(max)))); a0.append(m); };
    const acts = (a) => { if (a.childNodes.length) c.append(txt("div", "pw-perf"), a); };
    if (s0.owner) { head("Billet Expert", "Créateur"); t.append(txt("p", null, "Créateur de l'app : tout est inclus.")); return c; }
    if (s0.founder) { head("Billet " + name, "Fondateur"); t.append(txt("p", null, "Tout est offert, pour te remercier d'être là depuis le début.")); return c; }
    if (premium()) {
      head("Billet " + name, s0.status === "trialing" ? "Essai" : s0.status === "past_due" ? "Paiement à mettre à jour" : s0.plan === "monthly" ? "Mensuel" : "Annuel");
      const when = s0.status === "trialing" && s0.trial_end ? (s0.cancel_at_period_end ? "Gratuit jusqu'au {0}, sans renouvellement." : "Gratuit jusqu'au {0}, puis abonnement automatique.").replace("{0}", date(s0.trial_end))
        : s0.period_end ? (s0.cancel_at_period_end ? "Se termine le {0}." : "Renouvelé le {0}.").replace("{0}", date(s0.period_end)) : "";
      const pp = txt("p"); pp.append(txt("span", null, "{0} minutes de conversation par jour.".replace("{0}", String(tr === "expert" ? tm.expert : tm.premium)))); if (when) pp.append(" ", txt("span", null, when)); t.append(pp);
      usage(tr === "expert" ? tm.expert : tm.premium);
      const a = txt("div", "acts"), st = s0.store && s0.store !== "stripe" ? s0.store : null;
      // Abonnement pris dans un store : il se gère là-bas (depuis l'app sur le même téléphone, sinon dans les réglages du store).
      if (st && !(iapOn() && st === NATIVE.store)) t.append(txt("small", "pw-store", "Abonnement pris dans {0} : il se gère dans les réglages de {0}.".split("{0}").join(STORE_NAME[st] || st)));
      if (tr === "premium" && canChange()) a.append(btn("Passer à Expert", "dark", () => paywall("expert")));
      if (st && iapOn() && st === NATIVE.store) a.append(btn("Gérer mon abonnement", "soft", () => NATIVE.iapManage()));
      if (tr === "expert" && s0.manage && !NAT()) a.append(btn("Revenir à Premium", "", async (ev) => { const b = ev.currentTarget; b.disabled = true; try { PLAN = await (await W.call("billing", { action: "change", tier: "premium" })).json(); ls.set("ipp-plan", PLAN); speakNote("C'est fait : tu repasses en Premium ({0} minutes par jour).".replace("{0}", String(tm.premium))); if (window.UI) UI.go("profile"); } catch (e) { b.disabled = false; speakNote("Le changement n'a pas pu se faire. Réessaie dans un moment."); } }));
      if (s0.manage && !NAT()) a.append(btn("Gérer mon abonnement", "soft", portal));
      acts(a);
      return c;
    }
    head("Formule gratuite", "");
    t.append(txt("p", null, "Une nouvelle leçon et {0} minutes de conversation par jour.".replace("{0}", String(tm.free))));
    usage(tm.free);
    const a = txt("div", "acts"); a.append(btn(s0.trial_used ? "Voir les formules" : "Essayer Premium gratuitement", "dark", () => paywall("profile")));
    if (s0.manage && !NAT()) a.append(btn("Mes factures", "", portal));
    if (iapOn()) a.append(btn("Restaurer mes achats", "", async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await NATIVE.iapRestore(); PLAN = await (await W.call("billing", { action: "store_sync" })).json(); ls.set("ipp-plan", PLAN); if (premium()) { celebrate(); if (window.UI) UI.go("profile"); } else speakNote("Aucun abonnement à restaurer sur ce compte."); } catch (e) { speakNote("La restauration n'a pas pu se faire. Réessaie dans un moment."); } b.disabled = false; }));
    acts(a);
    return c;
  }

  // Aperçu des écrans d'abonnement pour le propriétaire (Progrès → Réglages) : inscription, puis minutes écoulées, puis bienvenue.
  function preview() {
    paywall("onb", { onb: true, lock: true, preview: true, onLater: () => setTimeout(() => paywall("talk", { preview: true, who: "Sofia" }), 250) });
  }
  // Sans formule gratuite (réglage FREE_PLAN du serveur, coupé par défaut) : découverte. Un compte sans abonnement fait librement
  // l'unité 1 (et quelques minutes de conversation) ; l'essai est proposé à la fin de la première leçon, puis demandé pour
  // ouvrir une leçon de l'unité 2. Les membres offerts et le créateur passent.
  let locked = 0;
  const hardLock = () => billing() && !PLAN.free_plan && tier() === "free" && !PLAN.founder && !PLAN.owner;
  function lockCheck() { return false; } // plus de verrou à l'ouverture : découverte de l'unité 1

  window.PREM = {
    get plan() { return PLAN; }, premium, billing, paywall, refresh, portal, RM, report, gateNews, gateReview, lockCheck, celebrate, preview,
    talkBanner(root) { const c = talkCard(false); if (c) root.append(c); },
    homeCards(root) { streakOffer(); },
    // Le rappel n'est plus sur l'accueil : il se propose à la fin d'une leçon, au plus une fois par semaine (et se règle dans le profil).
    endCard() {
      if (hardLock() && !(S.pw || {}).disc) { S.pw = Object.assign({}, S.pw || {}, { disc: today() }); save(); setTimeout(() => paywall("discover"), 1400); return null; }
      const r = remCard(); if (r) r.classList.add("rm-end"); return r;
    },
    profileTop(root) { const p = planCard(); if (p) root.append(p); },
    profileSettings(root) { root.append(remSettings()); },
  };

  // Au démarrage : état de l'abonnement, retour de paiement, ouverture depuis une notification.
  // Notification touchée : « premium » ouvre le profil, « lesson » la leçon du jour (sauf si une leçon est déjà ouverte).
  function follow(g) {
    if (g === "premium") { if (window.UI) UI.go("profile"); }
    else if (g === "lesson" && (typeof view === "undefined" || !/^(lesson|quiz|dm|audio)$/.test(view))) { const cu = typeof current === "function" && current(); if (cu) setTimeout(() => openSlot(cu), 300); }
  }
  window.ippFollow = follow;
  try { navigator.serviceWorker && navigator.serviceWorker.addEventListener("message", (e) => { const d = e.data || {}; if (d.type === "ipp-go") follow(d.go); }); } catch (e) { /* rien */ }
  // Déconnexion : ce téléphone ne reçoit plus les rappels de ce compte.
  const out0 = W.signOut;
  W.signOut = async function (force) { if (NAT() && NATIVE.iapLogout) await NATIVE.iapLogout(); if (RM.on() && NR()) { await NR().disable().catch(() => {}); } else if (RM.on()) { try { const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription(); if (sub) { await W.call("push", { action: "unsubscribe", endpoint: sub.endpoint }); await sub.unsubscribe(); } } catch (e) { /* hors ligne */ } } return out0.apply(this, arguments); };
  (async () => {
    try {
      await refresh();
      await landing();
      document.addEventListener("visibilitychange", () => { if (!document.hidden && billing()) refresh(); });
      const q = new URLSearchParams(location.search), g = q.get("go");
      if (g) { try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* rien */ } follow(g); }
      report(true);
    } catch (e) { /* le reste de l'app continue */ }
  })();
})();
