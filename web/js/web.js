/* ---------- Ce qui n'existe que dans la web app : compte, amis, installation, import de la progression ---------- */
(function () {
  "use strict";
  const W = window.WEBAUTH;

  // Textes : ici la progression est dans le compte de l'app, pas dans un compte Claude.
  SYNC.ok = "Progression enregistrée dans ton compte";
  SYNC.local = "Hors ligne : la progression reste sur ce téléphone et s'enregistrera au retour du réseau.";
  SYNC.err = "Enregistrement impossible pour l'instant : la progression reste sur ce téléphone.";
  Object.assign(AI_ERR, {
    daily_limit: "Tu as atteint le plafond du jour pour l'assistant. Il se remet à zéro à minuit.",
    session_expired: "Ta session a expiré : reconnecte-toi, puis réessaie.",
    not_configured: "L'assistant n'est pas encore configuré sur le serveur de l'app.",
    unavailable: "Claude est très demandé en ce moment. Réessaie dans un moment.",
    offline: "Pas de réseau. L'assistant a besoin d'une connexion.",
    aborted: "Demande annulée.",
    stalled: "Claude ne répond pas : la connexion a peut-être sauté. Réessaie.",
    empty: "Claude a renvoyé une réponse vide. Réessaie.",
    refusal: "Claude a préféré ne pas répondre à ce message. Reformule-le autrement.",
    server: "Erreur du serveur. Réessaie dans un moment.",
    not_invited: "Ce compte n'a pas été invité : l'assistant lui est fermé. Demande une invitation au propriétaire de l'app.",
    no_owner: "Le serveur ne connaît pas encore le propriétaire de l'app : il faut ajouter le secret OWNER_EMAIL dans Supabase.",
  });

  // Pour le propriétaire, un problème de configuration affiche la cause exacte donnée par le serveur.
  const baseFail = aiFail;
  aiFail = function (e) {
    if (e && e.code === "not_configured" && W.me && W.me.owner && e.message) return e.message + " Vérifie dans Compte → Admin → Vérifier la configuration.";
    return baseFail(e);
  };

  /* Accroches posées dans le code de l'app au moment de la construction (scripts/build.mjs). */
  window.WEB = {
    tools(tool) {
      if (AI && VO.available()) tool("Parler avec Claude", () => vchatTopics());
      tool(W.me && W.me.owner ? "Compte et amis" : "Mon compte", account);
    },
    mic(w, inp) {
      if (!VO.available()) return;
      const b = vMicButton(inp); w.insertBefore(b, w.querySelector(".btn.primary"));
    },
    // Préparation d'une leçon (deux à trois minutes) : l'écran reste allumé, et une coupure de réseau
    // ou une mise en veille reprend toute seule là où elle s'était arrêtée (les étapes faites sont gardées).
    keepAwake() { vWake(true); clearTimeout(this._wk); this._wk = setTimeout(() => vWake(false), 6 * 60000); },
    resume(e, st, again, note, step) {
      const c = e && e.code;
      if (!["offline", "upstream_error", "unavailable", "truncated", "server", "stalled", "empty"].includes(c) || (st.auto || 0) >= 3) return false;
      st.auto = (st.auto || 0) + 1;
      step.textContent = "reprise…";
      note.textContent = "Connexion interrompue : je reprends où j'en étais" + (st.auto > 1 ? " (essai " + st.auto + " sur 3)" : "") + "…";
      const host = note.parentNode;
      const go = () => { if (!note.isConnected || host !== note.parentNode) return; if (document.hidden || navigator.onLine === false) return; cleanup(); setTimeout(() => { if (note.isConnected) again(); }, 1500); };
      const cleanup = () => { document.removeEventListener("visibilitychange", go); window.removeEventListener("online", go); clearInterval(t); };
      document.addEventListener("visibilitychange", go); window.addEventListener("online", go);
      const t = setInterval(go, 4000); go();
      return true;
    },
    convExtra(row, k) {
      if (!VO.available()) return;
      const b = btn("Passer à l'oral"); b.onclick = () => { VO.beep(); vchatScenario(k, false); }; row.prepend(b);
    },
  };

  /* Installation sur l'écran d'accueil */
  let deferred = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; });
  function installBox() {
    if (VO.standalone() || (window.NATIVE && NATIVE.on)) return null;
    const box = el("section", "panel");
    box.append(el("h2", null, "Installer l'app"));
    if (deferred) {
      box.append(el("p", "fr", "Ajoute l'app à ton écran d'accueil : elle s'ouvre en plein écran, comme une vraie app."));
      const b = btn("Installer", "primary"); b.onclick = async () => { deferred.prompt(); try { await deferred.userChoice; } catch (e) { /* refus */ } deferred = null; account(); };
      box.append(b);
    } else if (VO.isIOS()) {
      box.append(el("p", "fr", "Dans Safari, touche le bouton Partager (le carré avec une flèche), puis « Sur l'écran d'accueil ». L'app s'ouvre ensuite en plein écran. Après l'installation, connecte-toi une fois dans l'app avec ton e-mail et ton mot de passe."));
    } else {
      box.append(el("p", "fr", "Dans le menu du navigateur, choisis « Installer l'application » ou « Ajouter à l'écran d'accueil »."));
    }
    return box;
  }

  function copyBtn(text, label) {
    const b = btn(label || "Copier");
    b.onclick = async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(window.T ? T(text) : text); ok = true; } catch (e) { /* refus */ }
      b.textContent = ok ? "Copié" : "Copie impossible : sélectionne le texte";
      setTimeout(() => { b.textContent = label || "Copier"; }, 2500);
    };
    return b;
  }
  function shareBtn(text) {
    if (!navigator.share) return null;
    const b = btn("Partager", "primary");
    b.onclick = () => { navigator.share({ text: window.T ? T(text) : text }).catch(() => {}); };
    return b;
  }
  const appUrl = () => location.origin + location.pathname.replace(/index\.html$/, "");

  /* ---------- Mon compte ---------- */
  // Une page courte, en onglets : Profil, Voix, Abonnement, Données (et Admin pour le propriétaire).
  let accTab = "profil";
  async function account(tab) {
    if (typeof tab === "string") accTab = tab;
    cur = null; view = "account"; root.innerHTML = ""; stopSpeech(); window.scrollTo(0, 0);
    const hd = el("header", "sub-hd"), bk = el("button", "icon-btn"); bk.type = "button"; bk.setAttribute("aria-label", "Retour");
    bk.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
    bk.onclick = () => (window.UI ? UI.go("profile") : home());
    hd.append(bk, el("h1", null, "Compte")); root.append(hd);
    body = el("main", "body acc"); root.append(body);
    const me = W.me || await W.loadMe();
    const u = W.user || {};
    const mail = u.email || (me && me.email) || "";
    // Identité : pastille, prénom, e-mail.
    const idr = el("div", "acc-id"), av = el("span", "acc-av", (((me && me.name) || mail || "?").trim().charAt(0) || "?").toUpperCase()); av.setAttribute("aria-hidden", "true");
    const idt = el("div", "acc-idt"), idn = el("b", null, (me && me.name) || "Mon compte"); idt.append(idn, el("span", null, mail)); idn.setAttribute("data-no-i18n", ""); idt.lastChild.setAttribute("data-no-i18n", "");
    idr.append(av, idt); body.append(idr);
    const TABS = [["profil", "Profil"], ["voix", "Voix"], ["abo", "Abonnement"], ["donnees", "Données"]]; if (me && me.owner) TABS.push(["admin", "Admin"]);
    if (!TABS.some((t) => t[0] === accTab)) accTab = "profil";
    const tabs = el("div", "acc-tabs"); tabs.setAttribute("role", "tablist"); body.append(tabs);
    const pane = {};
    const show = (id) => { accTab = id; TABS.forEach(([k]) => { const on = k === id; pane[k].hidden = !on; const t = tabs.querySelector('[data-tab="' + k + '"]'); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; }); };
    TABS.forEach(([k, label]) => { const t = el("button", "acc-tab", label); t.type = "button"; t.dataset.tab = k; t.setAttribute("role", "tab"); t.onclick = () => show(k); tabs.append(t); pane[k] = el("div", "acc-pane"); pane[k].setAttribute("role", "tabpanel"); pane[k].dataset.pane = k; body.append(pane[k]); });
    const sbtn = (label, kind) => { const x = el("button", "acc-btn" + (kind ? " " + kind : ""), label); x.type = "button"; return x; };

    // Profil : prénom, e-mail
    const nm = el("section", "panel"); nm.append(el("h2", null, "Profil"));
    const nf = el("form", "acc-form"), nl = el("label", null, "Prénom"), ni = document.createElement("input"); ni.id = "acc-name"; nl.htmlFor = ni.id; ni.type = "text"; ni.autocomplete = "given-name"; ni.maxLength = 40; ni.value = (me && me.name) || "";
    const ns = sbtn("Enregistrer", "primary"); ns.type = "submit"; ns.disabled = true; ni.oninput = () => { ns.disabled = !ni.value.trim() || ni.value.trim() === ((me && me.name) || ""); };
    nf.onsubmit = async (ev) => {
      ev.preventDefault(); const v = ni.value.trim(); if (!v) return; ns.disabled = true;
      try { const r = await W.admin("rename", { name: v }); if (me) me.name = r.name; who = r.name; idn.textContent = r.name; av.textContent = r.name.charAt(0).toUpperCase(); setSync(syncState); speakNote("Prénom enregistré."); }
      catch (e) { ns.disabled = false; speakNote(aiFail(e)); }
    };
    const nrow = el("div", "acc-inrow"); nrow.append(ni, ns); nf.append(nl, nrow);
    const ml = el("div", "acc-kv"); ml.append(el("span", null, "E-mail"), el("b", null, mail)); ml.lastChild.setAttribute("data-no-i18n", "");
    nm.append(nf, ml); pane.profil.append(nm);

    const ib = installBox(); if (ib) pane.profil.append(ib);

    // Micro
    if (VO.available()) {
      const mt = el("section", "panel"); mt.append(el("h2", null, "Tester le micro"));
      mt.append(el("p", "fr", "Touche le bouton et dis une phrase en " + LN() + ", par exemple « Buongiorno, come stai ? »."));
      const out = el("p", "car-heard"); out.hidden = true;
      const t = sbtn("Écouter"); t.onclick = async () => {
        t.disabled = true; t.textContent = "J'écoute…"; out.hidden = false; out.textContent = "…";
        try { const r = await VO.listen({ onPartial: (x) => { out.textContent = "« " + x + " »"; } }); out.textContent = r.text ? "« " + r.text + " »" : "Rien entendu. Vérifie que l'app a accès au micro."; }
        catch (e) { out.textContent = VO.failText(e); }
        t.disabled = false; t.textContent = "Écouter";
      };
      const mode = el("p", "fr small acc-mic", VO.native() ? "Micro : reconnaissance du téléphone" : VO.server() ? "Micro : transcription par le serveur" : "Micro : indisponible ici");
      mt.append(t, out, mode); pane.voix.append(mt);
    }

    // Voix
    const vx = el("section", "panel voices"); vx.append(el("h2", null, "Voix"));
    const pref = () => (S.vx = S.vx || {});
    const hasTts = !!(me && me.tts);
    vx.append(el("p", "fr", hasTts ? "Les personnages et les leçons parlent avec des voix naturelles, produites par le serveur. Sans réseau, la voix du téléphone prend le relais." : "Les voix naturelles ne sont pas encore activées sur le serveur : c'est la voix du téléphone qui parle."));
    const toggle = (label, sub, get, set) => {
      const row = el("label", "switch-row"), t = el("span", "sw-t"); t.append(el("b", null, label)); if (sub) t.append(el("small", null, sub));
      const i = document.createElement("input"); i.type = "checkbox"; i.setAttribute("role", "switch"); i.checked = get(); i.onchange = () => { set(i.checked); save(); };
      row.append(t, i); vx.append(row); return i;
    };
    if (hasTts) toggle("Voix naturelles", "Plus vivantes ; consomment un peu de réseau", () => !pref().off, (v) => { pref().off = !v; });
    toggle("Parler plus lentement", "Pour bien entendre chaque mot", () => !!pref().slow, (v) => { pref().slow = v; });
    toggle("Couper la parole à la voix", "En mains libres, parle pendant que le personnage parle : il s'arrête et t'écoute" + (VO.isIOS() ? " (déconseillé sur iPhone : le son sort moins fort)" : ""), () => (typeof pref().barge === "boolean" ? pref().barge : !pref().nobarge && !VO.isIOS()), (v) => { pref().barge = v; });
    const pz = el("div", "voice-test"); pz.append(el("b", null, "Pause avant l'envoi, en mains libres"));
    const pr = el("div", "chips pause-chips"); [[1, "Courte"], [2, "Normale"], [3, "Longue"]].forEach(([k, n]) => { const c = el("button", "chip" + (((pref().pause || 2) === k) ? " sel" : "")); c.type = "button"; c.textContent = n; c.setAttribute("aria-pressed", String((pref().pause || 2) === k)); c.onclick = () => { pref().pause = k; save(); pr.querySelectorAll(".chip").forEach((x, j) => { const on = j + 1 === k; x.classList.toggle("sel", on); x.setAttribute("aria-pressed", String(on)); }); }; pr.append(c); });
    pz.append(pr, el("p", "fr small", "Hors mains libres, le micro écoute jusqu'à ce que tu touches ■, même si tu fais des pauses, puis envoie ta phrase.")); vx.append(pz);
    if (canSpeak || hasTts) {
      const tv = el("div", "voice-test"); tv.append(el("b", null, "Écouter les personnages"));
      const SAMPLES = C().id === "pt" ? [["giulia", "Ana", "Oi! E aí, como foi o seu dia? Me conta um pouco."], ["marco", "Zeca", "Bom dia, meu amigo! O de sempre? Cafezinho e pão na chapa?"], ["sofia", "Bia", "Bora pra praia no domingo? Depois a gente come um acarajé!"], ["rosa", "Vó Lurdes", "Meu bem, você já comeu? Vem provar meu pão de queijo."]] : C().id === "de" ? [["giulia", "Lena", "Hallo! Na, wie war dein Tag? Erzähl mal ein bisschen."], ["marco", "Stefan", "Servus! Wie immer, einen Cappuccino und eine Breze?"], ["sofia", "Mia", "Fahren wir am Samstag mit dem Rad an die Elbe? Danach gehen wir Fischbrötchen essen!"], ["rosa", "Oma Hilde", "Mein Schatz, hast du schon gegessen? Probier mal meinen Kuchen."]] : C().id === "en" ? [["giulia", "Olivia", "Hi! So, how was your day? Tell me a little about it."], ["marco", "Danny", "Hey, buddy! The usual? Eggs over easy and a cup of coffee?"], ["sofia", "Zoe", "Wanna go hiking on Saturday? Then we can grab tacos in the Mission!"], ["rosa", "Grandma Ruth", "Sweetheart, have you eaten? Come try my apple pie."]] : C().id === "fr" ? [["giulia", "Camille", "Bonjour ! Alors, ta journée ? Raconte-moi un peu."], ["marco", "Karim", "Salut ! Un petit noir au comptoir, comme d'habitude ?"], ["sofia", "Léa", "Samedi, on va aux calanques ? Et après, on mange sur le Vieux-Port !"], ["rosa", "Mamie Jeanne", "Mon petit, tu as mangé ? Viens goûter mes crêpes."]] : C().id === "es" ? [["giulia", "Lucía", "¡Hola! ¿Qué tal? Cuéntame un poco de tu día."], ["marco", "Pablo", "¡Buenas! ¿Una caña y una tapita de tortilla?"], ["sofia", "Marta", "¿Vamos a la playa el sábado? Luego cenamos en el Born."], ["rosa", "Abuela Carmen", "¡Ay, cariño! Siéntate, que la paella ya está casi lista."]] : C().id === "he" ? [["giulia", "Noa", "שָׁלוֹם! מָה נִשְׁמָע? סַפֵּר לִי קְצָת עַל הַיּוֹם שֶׁלְּךָ."], ["marco", "Avi", "בֹּקֶר טוֹב! קָפֶה הָפוּךְ אוֹ אֶסְפְּרֶסּוֹ?"], ["sofia", "Maya", "יַאלְלָה, בְּשַׁבָּת הוֹלְכִים לַיָּם? אַחַר כָּךְ פָלָאפֶל!"], ["rosa", "Savta Rivka", "מוֹתֶק, אָכַלְתָּ? בּוֹא, תִּטְעַם אֶת הַשַּׁקְשׁוּקָה."]] : [["giulia", "Giulia", "Ciao! Allora, come è andata la giornata? Raccontami un po'."], ["marco", "Marco", "Buongiorno! Un caffè al volo o ti siedi un attimo?"], ["sofia", "Sofia", "Dai, sabato andiamo a quella mostra in centro? Poi un aperitivo!"], ["rosa", "Nonna Rosa", "Tesoro mio, hai mangiato? Vieni qua, assaggia questo ragù."]];
      const row = el("div", "rowb");
      SAMPLES.forEach(([who, name, line]) => { const b = btn(name); b.onclick = () => { stopSpeech(); VO.say(line, VO.IT(), 0.95, who); }; row.append(b); });
      tv.append(row); vx.append(tv);
    }
    pane.voix.prepend(vx);

    // Abonnement : le billet (formule, essai, gestion) et l'usage du jour.
    if (window.PREM && PREM.profileTop) PREM.profileTop(pane.abo);
    if (me && me.limits) { const us = el("section", "panel"); us.append(el("h2", null, "Aujourd'hui")); const kv = el("div", "acc-kv"); kv.append(el("span", null, "Demandes à l'assistant"), el("b", null, (me.used && me.used.calls || 0) + " / " + me.limits.calls)); us.append(kv); pane.abo.append(us); }
    if (!pane.abo.children.length) pane.abo.append(el("p", "fr", "Aucun abonnement sur ce compte."));

    // Mémoire des conversations
    const mm = el("section", "panel mem"); mm.append(el("h2", null, "Ce que les personnages savent de toi"));
    const memFacts = (S.mem && S.mem._me && S.mem._me.facts) || [], memWho = Object.keys(S.mem || {}).filter((k) => k !== "_me" && S.mem[k] && S.mem[k].n);
    if (!memFacts.length && !memWho.length) mm.append(el("p", "fr", "Rien pour l'instant. Après chaque conversation, " + Object.values(window.PERSONAS || {}).map((p) => p.name).join(", ").replace(/, ([^,]*)$/, " et $1") + " retiennent ce que tu leur as raconté, pour reprendre la discussion là où vous l'aviez laissée."));
    else {
      mm.append(el("p", "fr", "Retenu au fil de tes conversations, pour que chacun reprenne le fil et aille plus loin. Ça reste dans ton compte."));
      if (memFacts.length) { const ul = el("ul", "mem-list"); memFacts.forEach((f) => { const li = el("li"); li.textContent = f; ul.append(li); }); mm.append(ul); }
      if (memWho.length) mm.append(el("p", "small", "Conversations retenues : " + memWho.map((k) => ((window.PERSONAS || {})[k.replace(/^[a-z]{2}:/, "")] || {}).name || (k.startsWith("role-") ? "jeux de rôle" : k)).filter((v, i, a) => a.indexOf(v) === i).join(", ") + "."));
      const clr = el("button", "linkbtn", "Effacer la mémoire"); clr.type = "button";
      clr.onclick = () => { if (!clr.dataset.sure) { clr.dataset.sure = 1; clr.textContent = "Confirmer : tout oublier"; return; } S.mem = {}; save(); account(); };
      mm.append(clr);
    }
    pane.donnees.append(mm);

    // Mot de passe
    const pw = el("section", "panel"); pw.append(el("h2", null, "Mot de passe"));
    pw.append(el("p", "fr small", "Pour te connecter sur un autre appareil : ton e-mail et ce mot de passe."));
    const pf = el("form", "gate-form");
    const hid = document.createElement("input"); hid.type = "email"; hid.autocomplete = "username"; hid.value = u.email || ""; hid.hidden = true;
    const pl = el("label", null, "Nouveau mot de passe"), pi = document.createElement("input"); pi.id = "acc-pass"; pl.htmlFor = pi.id; pi.type = "password"; pi.autocomplete = "new-password"; pi.required = true;
    const ps = sbtn("Enregistrer", "primary"); ps.id = "acc-pass-save"; ps.type = "submit"; const pm = el("p", "fr small"); pm.hidden = true; pm.setAttribute("role", "status");
    pf.onsubmit = async (ev) => {
      ev.preventDefault(); pm.hidden = false;
      if (pi.value.length < 8) { pm.textContent = "8 caractères au moins."; return; }
      ps.disabled = true;
      try { await W.setPassword(pi.value); pm.textContent = "Mot de passe enregistré."; pi.value = ""; } catch (e) { pm.textContent = e.message; }
      ps.disabled = false;
    };
    const prow = el("div", "acc-inrow"); prow.append(pi, ps); pf.className = "acc-form"; pf.append(hid, pl, prow, pm); pw.append(pf); pane.profil.append(pw);

    if (me && me.owner) {
      const hc = el("section", "panel health"); hc.append(el("h2", null, "Vérifier la configuration"));
      hc.append(el("p", "fr", "Essaie chaque clé du serveur (Claude, voix, dictée, cache) et dit ce qui manque."));
      const res = el("ul", "health-list"); const go = sbtn("Vérifier");
      go.onclick = async () => {
        go.disabled = true; res.innerHTML = ""; res.append(el("li", null, "Vérification…"));
        try {
          const r = await W.admin("health"); res.innerHTML = "";
          [["claude", "Claude"], ["voice", "Voix naturelles"], ["voix_it", "Voix italiennes"], ["voix_he", "Voix hébraïques"], ["dictee", "Dictée (micro)"], ["cache", "Cache des voix"], ["paiement", "Paiement Premium"], ["rappels", "Rappels"]].forEach(([k, label]) => {
            const x = r[k]; if (!x) return; const li = el("li", x.ok ? "ok" : "ko"); li.append(el("b", null, (x.ok ? "✓ " : "✕ ") + label + (x.ok && x.from ? " · " + x.from : ""))); if (!x.ok && x.why) li.append(el("span", null, x.why)); res.append(li);
          });
        } catch (e) { res.innerHTML = ""; res.append(el("li", "ko", e.message || aiFail(e))); }
        go.disabled = false;
      };
      hc.append(go, res); pane.admin.append(hc);
      const mb = el("section", "panel"); mb.append(el("h2", null, "Membres"), el("p", "fr small", "Inviter, suivre la progression, offrir Premium."));
      const ad = sbtn("Membres : suivre et gérer", "primary"); ad.onclick = friends; mb.append(ad); pane.admin.append(mb);
    }

    const out = el("section", "panel acc-session"); out.append(el("h2", null, "Session"));
    const so = el("button", "acc-line"); so.type = "button"; so.textContent = "Se déconnecter de cet appareil";
    so.onclick = async () => {
      if (so.dataset.force) return W.signOut(true);
      so.disabled = true; const done = await W.signOut(false); so.disabled = false;
      if (!done) { so.dataset.force = 1; so.textContent = "Pas de réseau : tes derniers progrès ne sont pas encore enregistrés. Toucher encore pour te déconnecter quand même (ils seront perdus)"; }
    };
    const del = el("button", "acc-line danger"); del.type = "button"; del.textContent = "Supprimer mon compte et mes données";
    del.onclick = async () => {
      if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = "Confirmer : supprimer définitivement mon compte, ma progression et mes leçons"; return; }
      del.disabled = true;
      try { await W.admin("delete_me"); await W.signOut(true); } catch (e) { del.disabled = false; speakNote(aiFail(e)); }
    };
    const pv = el("section", "panel"); pv.append(el("h2", null, "Confidentialité"), el("p", "fr small", "Ta progression, ton carnet et tes leçons à la carte sont privés : seules les leçons du programme sont partagées entre les membres, pour qu'une leçon préparée une fois serve à tous. Ce que tu dis au micro est transcrit par ton téléphone (ou, sur iPhone, par ElevenLabs ou OpenAI) et n'est pas enregistré par l'app ; les voix naturelles sont produites par OpenAI à partir du texte des réponses.")); pane.donnees.append(pv);
    // Pages publiques (exigées par l'App Store et Google Play) ; dans l'application, elles s'ouvrent dans le navigateur intégré.
    const site = "https://noelang.app/", legal = el("p", "legal-links");
    [["Confidentialité", "confidentialite.html"], ["Aide", "aide.html"]].forEach(([t, f], k) => {
      if (k) legal.append(" · ");
      const a = el("a", null, t); a.href = (window.NATIVE && NATIVE.on ? site : "") + f + (window.I18N && I18N.ui && I18N.ui !== "fr" ? "#" + I18N.ui : ""); a.target = "_blank"; a.rel = "noopener"; legal.append(a);
    });
    out.append(so, del); pane.profil.append(out, legal);
    show(accTab);
  }

  /* ---------- Mes amis (propriétaire) ---------- */
  function inviteText(name, email, code) {
    return "Ciao" + (name ? " " + name : "") + " ! Je t'invite sur NOE, une app pour apprendre l'italien en parlant avec Claude.\n\n" +
      "1. Ouvre " + appUrl() + "?e=" + encodeURIComponent(email) + "\n" +
      "2. Touche « Première connexion », entre ton e-mail et ce code : " + code + " (valable environ une heure), puis choisis ton mot de passe\n" +
      "3. Installe-la sur ton écran d'accueil (sur iPhone : Partager, puis « Sur l'écran d'accueil ») et connecte-toi avec ton e-mail et ton mot de passe.";
  }
  async function friends() {
    cur = null; qbar(null, null, "Membres", "← Mon compte", account); view = "friends";
    body.append(el("div", "kind", "Propriétaire de l'app"));
    body.append(el("h2", null, "Membres"));
    body.append(el("p", "fr", "Tes amis créent leur compte eux-mêmes en ouvrant le lien de l'app. Tu peux aussi préparer un compte pour quelqu'un : tu reçois un code de connexion à lui envoyer."));
    const inv = el("section", "panel"); inv.append(el("h2", null, "Préparer un compte"));
    const form = el("form", "gate-form");
    const ln = el("label", null, "Prénom"), n = document.createElement("input"); n.id = "inv-name"; ln.htmlFor = n.id; n.maxLength = 60; n.autocomplete = "off";
    const le = el("label", null, "Adresse e-mail"), e = document.createElement("input"); e.id = "inv-email"; le.htmlFor = e.id; e.type = "email"; e.required = true; e.autocomplete = "off"; e.setAttribute("autocapitalize", "off");
    const go = el("button", "btn primary", "Créer l'invitation"); go.type = "submit";
    const res = el("div", "code-out"); res.hidden = true;
    form.append(ln, n, le, e, go); inv.append(form, res); body.append(inv);
    const showInvite = (name, email, code) => {
      res.hidden = false; res.innerHTML = "";
      const t = inviteText(name, email, code), pre = el("pre", "invite"); pre.textContent = t;
      const row = el("div", "rowb"); const sh = shareBtn(t); if (sh) row.append(sh); row.append(copyBtn(t, "Copier le message"));
      res.append(el("p", "fr", "Envoie ce message à " + (name || email) + " :"), pre, row);
    };
    form.onsubmit = async (ev) => {
      ev.preventDefault(); go.disabled = true;
      try { const r = await W.admin("invite", { email: e.value.trim(), name: n.value.trim() }); showInvite(n.value.trim(), r.email, r.code); n.value = ""; e.value = ""; load(); }
      catch (x) { res.hidden = false; res.textContent = x.message || aiFail(x); }
      go.disabled = false;
    };
    const list = el("section", "panel"); list.append(el("h2", null, "Membres")); const box = el("div"); box.textContent = "Chargement…"; list.append(box); body.append(list);
    const fmt = (x) => x >= 1e6 ? (x / 1e6).toFixed(1).replace(".", ",") + " M" : x >= 1e3 ? Math.round(x / 1e3) + " k" : String(x);
    async function load() {
      let r; try { r = await W.admin("members"); } catch (x) { box.textContent = x.message || "Liste indisponible."; return; }
      box.innerHTML = "";
      const ul = el("ul", "members");
      r.members.forEach((m) => {
        const li = el("li"), h = el("div", "m-head"), b = el("b"), s = el("span", "count");
        b.textContent = (m.name || m.email) + (m.owner ? " · toi" : ""); s.textContent = m.email; h.append(b, s); li.append(h);
        const st = el("p", "fr"); st.textContent = "Aujourd'hui : " + m.today.calls + " demande" + (m.today.calls > 1 ? "s" : "") + " · 30 jours : " + m.month.calls + " demandes, " + m.month.days + " jour" + (m.month.days > 1 ? "s" : "") + " actif" + (m.month.days > 1 ? "s" : "") + ", " + fmt(m.month.input_tokens) + " jetons lus, " + fmt(m.month.output_tokens) + " écrits" + (m.month.stt_seconds ? ", " + Math.round(m.month.stt_seconds / 60) + " min de micro" : "");
        li.append(st);
        const row = el("div", "rowb");
        const lim = document.createElement("input"); lim.type = "number"; lim.min = "0"; lim.max = "5000"; lim.className = "lim"; lim.placeholder = String(m.owner ? r.defaults.owner_calls : r.defaults.calls); lim.value = m.daily_limit == null ? "" : String(m.daily_limit);
        lim.setAttribute("aria-label", "Plafond quotidien de demandes pour " + (m.name || m.email));
        const sv = btn("Plafond"); sv.onclick = async () => { sv.disabled = true; try { await W.admin("set_limit", { user_id: m.user_id, daily_limit: lim.value === "" ? null : +lim.value }); sv.textContent = "Enregistré"; } catch (x) { speakNote(x.message); } sv.disabled = false; };
        row.append(lim, sv);
        if (!m.owner) {
          const nc = btn("Nouveau code"); nc.onclick = async () => { nc.disabled = true; try { const x = await W.admin("invite", { email: m.email }); showInvite(m.name, x.email, x.code); res.scrollIntoView({ behavior: "smooth" }); } catch (x) { speakNote(x.message); } nc.disabled = false; };
          const rm = btn("Retirer"); rm.onclick = async () => { if (!rm.dataset.sure) { rm.dataset.sure = 1; rm.textContent = "Confirmer le retrait"; return; } rm.disabled = true; try { await W.admin("remove", { user_id: m.user_id }); load(); } catch (x) { speakNote(x.message); rm.disabled = false; } };
          row.append(nc, rm);
          // Premium offert : membres fondateurs ou proches (un abonnement payant en cours n'est pas touché).
          const pl = m.plan || {}, paid = ["trialing", "active", "past_due"].includes(pl.status);
          if (!paid) {
            const cp = btn(pl.status === "comp" ? "Retirer Premium offert" : "Offrir Premium");
            cp.onclick = async () => { cp.disabled = true; try { await W.admin("set_comp", { user_id: m.user_id, on: pl.status !== "comp" }); load(); } catch (x) { speakNote(x.message); cp.disabled = false; } };
            row.append(cp);
          }
        }
        if (m.plan) { const pp = el("p", "fr"); pp.textContent = m.plan.status === "comp" ? "Premium offert" : m.plan.premium ? (m.plan.status === "trialing" ? "Premium · essai" : "Premium · abonné") : "Formule gratuite"; st.after(pp); }
        li.append(row); ul.append(li);
      });
      box.append(ul, el("p", "fr", "Plafond vide : valeur par défaut (" + r.defaults.calls + " demandes par jour, " + r.defaults.owner_calls + " pour toi). Modèles : " + r.models.quick + " pour la conversation, " + r.models.default + " pour écrire les leçons."));
    }
    load();
  }

  WEB.account = account; WEB.friends = friends;

  /* ---------- Synchronisation au retour du réseau ---------- */
  window.addEventListener("online", () => { if (typeof push === "function" && typeof cloud !== "undefined" && cloud) push(); else if (typeof connect === "function" && syncState !== "ok") connect(); });

  /* ---------- Mise en cache pour l'usage hors ligne ---------- */
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  // Le prénom et l'accès au micro par le serveur arrivent après le démarrage : l'accueil se met à jour.
  W.loadMe().then((me) => { if (me && me.name) { who = me.name; setSync(syncState); } if (view === "home") home(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && typeof VC !== "undefined" && VC && VC.state !== "idle") { vcPause(); VC.err = "La conversation s'est mise en pause parce que l'écran s'est éteint ou que tu as changé d'app."; } });
})();
