/* ---------- Actualités en italien ----------
   Les dépêches de l'agence ANSA, selon les thèmes choisis. Pour chacune, Claude écrit sa propre « notizia »
   à ton niveau (jamais l'article original), avec traduction, mots-clés et une structure de phrase,
   puis des exercices d'écriture en trois niveaux. Une notizia écrite une fois sert à tous les membres. */
const NEWS = (() => {
  const W = window.WEBAUTH;
  const THEMES_IT = [["une", "À la une"], ["monde", "Monde"], ["politique", "Politique"], ["economie", "Économie"], ["tech", "Tech"], ["sciences", "Sciences"],
    ["culture", "Culture"], ["cinema", "Cinéma"], ["voyages", "Voyages"], ["gastronomie", "Gastronomie"], ["sport", "Sport"], ["calcio", "Calcio"],
    ["sante", "Santé"], ["lifestyle", "Lifestyle"], ["moteurs", "Auto-moto"], ["rome", "Rome"], ["milan", "Milan"], ["naples", "Naples"], ["toscane", "Toscane"]];
  // Hébreu : les rubriques du site ynet.
  const THEMES_HE = [["une", "À la une"], ["actu", "Infos"], ["economie", "Économie"], ["tech", "Tech"], ["conso", "Consommation"], ["sante", "Santé"], ["sport", "Sport"], ["culture", "Culture"]];
  // Espagnol : les rubriques d'El País.
  const THEMES_ES = [["une", "À la une"], ["monde", "Monde"], ["espagne", "Espagne"], ["economie", "Économie"], ["societe", "Société"], ["tech", "Tech"], ["sciences", "Sciences"],
    ["planete", "Climat"], ["culture", "Culture"], ["sport", "Sport"]];
  let THEMES = THEMES_IT, NAME = Object.fromEntries(THEMES);
  // Une icône et une teinte par thème.
  const IP = {
    une: '<path d="M12 3l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.8z"/>', monde: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>',
    politique: '<path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>', economie: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    tech: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>', sciences: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>',
    culture: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/>', cinema: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 7l3-4M9 7l3-4M15 7l3-4"/>',
    voyages: '<path d="M10.5 13.5L3 11l1.5-1.5 8 1 4-4c1-1 2.5-1.5 3.5-.5s.5 2.5-.5 3.5l-4 4 1 8L15 23l-2.5-7.5"/>', gastronomie: '<path d="M7 2v20M4 2v6a3 3 0 0 0 6 0V2M17 2c-2 2-3 5-3 8h3v12"/>',
    sport: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6c4 2 8.8 2 12.8 0M5.6 18.4c4-2 8.8-2 12.8 0"/>', calcio: '<circle cx="12" cy="12" r="9"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
    sante: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', lifestyle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>',
    moteurs: '<path d="M5 16.5V12l2-5.5h10l2 5.5v4.5"/><path d="M3.5 12h17"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/>',
    actu: '<path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2"/><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4"/>',
    conso: '<path d="M6 7h12l-1 13H7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    societe: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="9" r="2.5"/><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M13 20c0-2.4 1.4-4 3.5-4S21 17.6 21 20"/>',
    planete: '<path d="M12 21c4.5-1.5 7-5.5 7-10.5V5l-7-2-7 2v5.5C5 15.5 7.5 19.5 12 21z"/><path d="M9 12l2 2 4-4"/>',
  };
  const pin = '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>';
  const IPPH = { une: "star", monde: "globe-hemisphere-west", politique: "bank", economie: "chart-line-up", tech: "cpu", sciences: "flask", culture: "mask-happy", cinema: "film-slate", voyages: "airplane-tilt", gastronomie: "fork-knife", sport: "basketball", calcio: "soccer-ball", sante: "heartbeat", lifestyle: "t-shirt", moteurs: "car", actu: "newspaper", conso: "shopping-cart", societe: "users-three", planete: "leaf" };
  const icon = (k) => window.PHI && IPPH[k] ? PHI(IPPH[k]) : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IP[k] || pin) + "</svg>";
  const tint = (k) => "tint-" + (Math.max(0, THEMES.findIndex((t) => t[0] === k)) % 5);
  const DIFF = [["facile", "Facile", "Mots, phrases à remettre en ordre, phrases courtes à traduire"], ["moyen", "Moyen", "Traductions, dictée, phrases à transformer, une réponse rédigée"], ["difficile", "Difficile", "Longues traductions, dictée, transformations, résumé et avis rédigés"]];
  const txt = (t, c, s) => { const e = el(t, c); if (s != null) e.textContent = s; return e; };
  // Thèmes choisis, par langue (l'italien garde S.nth, les autres langues S.nthc[langue]).
  const nthGet = () => (C().id === "it" ? S.nth : (S.nthc || {})[C().id]);
  const nthSet = (v) => { if (C().id === "it") S.nth = v; else S.nthc = Object.assign({}, S.nthc || {}, { [C().id]: v }); };
  const themes = () => (Array.isArray(nthGet()) ? nthGet().filter((t) => NAME[t]) : []);
  /* Sujets choisis d'avance, d'après les raisons données à l'inscription : pas de mur de cases à cocher avant de lire.
     « Mes thèmes » permet toujours de les changer. N'agit qu'une fois par langue, tant qu'aucun sujet n'a été choisi. */
  const BY_WHY = { voyage: ["voyages", "une"], culture: ["culture", "cinema", "gastronomie"], travail: ["economie", "tech"], proches: ["lifestyle", "societe", "une"], plaisir: ["une", "culture", "sciences"] };
  function ensureThemes() {
    if (themes().length || Array.isArray(nthGet())) return;
    const why = (S.ob && Array.isArray(S.ob.why) ? S.ob.why : []), pick = [];
    why.forEach((k) => (BY_WHY[k] || []).forEach((t) => { if (NAME[t] && !pick.includes(t)) pick.push(t); }));
    ["une", "culture", "sport"].forEach((t) => { if (pick.length < 3 && NAME[t] && !pick.includes(t)) pick.push(t); });
    if (pick.length) { nthSet(pick.slice(0, 5)); save(); }
  }
  /* Ce que l'élève a appris : l'étape dépend des leçons de grammaire terminées (passé composé, imparfait, futur…).
     L'article et les exercices n'emploient que ces temps ; une notizia est partagée entre membres de la même étape. */
  const STAGES_IT = [
    { id: "s1", name: "présent", allow: "le présent de l'indicatif seulement (verbes réguliers et irréguliers courants), c'è / ci sono, les prépositions, les possessifs, piacere, stare + gérondif, le futur proche exprimé par le présent. AUCUN temps du passé, ni futur, ni conditionnel, ni subjonctif, ni impératif : raconte tout au présent (« Oggi il Comune presenta… », « Domani comincia… »)", words: 90, block: /pass[ée] compos|passato|imparfait|imperfetto|futur|conditionnel|condizionale|subjonctif|congiuntivo|imp[ée]ratif|plus-que-parfait|g[ée]rondif pass|passif/i },
    { id: "s2", name: "présent et passé composé", allow: "le présent et le passato prossimo (avec avere et essere, participes irréguliers courants). PAS d'imparfait, de futur, de conditionnel, de subjonctif ni d'impératif", words: 110, block: /imparfait|imperfetto|futur|conditionnel|condizionale|subjonctif|congiuntivo|imp[ée]ratif|plus-que-parfait|passif/i },
    { id: "s3", name: "présent, passé composé, imparfait", allow: "le présent, le passato prossimo et l'imparfait. PAS de futur, de conditionnel, de subjonctif ni d'impératif", words: 130, block: /futur|conditionnel|condizionale|subjonctif|congiuntivo|imp[ée]ratif|plus-que-parfait|passif/i },
    { id: "s4", name: "jusqu'au futur et au conditionnel", allow: "le présent, le passato prossimo, l'imparfait, le futur, le conditionnel de politesse, l'impératif et les pronoms compléments. PAS de subjonctif", words: 150, block: /subjonctif|congiuntivo|plus-que-parfait|conditionnel pass|passif/i },
    { id: "s5", name: "jusqu'au subjonctif présent", allow: "tous les temps de l'indicatif courants, le conditionnel, le subjonctif présent, le si impersonnel et le gérondif. PAS de subjonctif imparfait ni de phrases hypothétiques au passé", words: 170, block: /subjonctif imparfait|congiuntivo imperfetto|hypoth[ée]tique|plus-que-parfait du subj|passif/i },
    { id: "s6", name: "tous les temps du niveau B1", allow: "les temps et modes du niveau B1, y compris les hypothèses, le conditionnel passé et le plus-que-parfait", words: 180, block: null },
  ];
  const MILESTONES_IT = ["it-u07-l1", "it-u08-l1", "it-u11-l1", "it-u15-l1", "it-u16-l1"];
  // Hébreu : fermé tant que l'alef-bet n'est pas fini (on ne lit pas encore), puis présent, passé, futur, tout.
  const STAGES_HE = [
    { id: "h0", name: "l'alef-bet", locked: true, allow: "", words: 0, block: null },
    { id: "h1", name: "présent", allow: "le présent (quatre formes), les phrases sans verbe être, יֵשׁ / אֵין, l'infinitif après רוֹצֶה, אוֹהֵב, יָכוֹל, צָרִיךְ. AUCUN passé ni futur : raconte tout au présent (« הַיּוֹם הָעִירִיָּה פּוֹתַחַת… »)", words: 70, block: /pass[ée]|futur|conditionnel|imp[ée]ratif|pi'?el|hif'?il|hitpa'?el|passif|smikh/i },
    { id: "h2", name: "présent et passé", allow: "le présent et le passé des verbes courants (surtout pa'al). PAS de futur, de conditionnel ni de passif", words: 90, block: /futur|conditionnel|imp[ée]ratif|passif|hitpa'?el/i },
    { id: "h3", name: "présent, passé, futur", allow: "le présent, le passé et le futur des verbes courants, la smikhout. PAS de conditionnel ni de passif", words: 110, block: /conditionnel|passif/i },
    { id: "h4", name: "tous les temps du niveau B1", allow: "les temps et les binyanim du niveau B1, y compris le conditionnel et le passif courant", words: 150, block: null },
  ];
  const MILESTONES_HE = ["he-u03-l4", "he-u08-l1", "he-u09-l1", "he-u11-l1"];
  const STAGES_ES = [
    { id: "e1", name: "présent", allow: "le présent de l'indicatif seulement (verbes réguliers, irréguliers et à diphtongue courants), ser et estar, hay, gustar, les prépositions, estar + gérondif et ir a + infinitif. AUCUN temps du passé, ni futur, ni conditionnel, ni subjonctif", words: 90, block: /pass[ée]|pret[ée]rito|indefinido|imparfait|imperfecto|futur|conditionnel|condicional|subjonctif|subjuntivo|imp[ée]ratif/i },
    { id: "e2", name: "présent et passés", allow: "le présent, le pretérito perfecto et l'indefinido (réguliers et irréguliers courants). PAS d'imparfait, de futur, de conditionnel, de subjonctif ni d'impératif", words: 110, block: /imparfait|imperfecto|futur|conditionnel|condicional|subjonctif|subjuntivo|imp[ée]ratif|plus-que-parfait|pluscuamperfecto/i },
    { id: "e3", name: "présent, passés et imparfait", allow: "le présent, le perfecto, l'indefinido et l'imparfait. PAS de futur, de conditionnel, de subjonctif ni d'impératif", words: 130, block: /futur|conditionnel|condicional|subjonctif|subjuntivo|imp[ée]ratif|plus-que-parfait|pluscuamperfecto|passif/i },
    { id: "e4", name: "jusqu'au futur et au conditionnel", allow: "le présent, les passés de l'indicatif, le futur, le conditionnel, l'impératif et les pronoms compléments. PAS de subjonctif", words: 150, block: /subjonctif|subjuntivo|plus-que-parfait|pluscuamperfecto|conditionnel pass|passif/i },
    { id: "e5", name: "jusqu'au subjonctif présent", allow: "tous les temps courants de l'indicatif, le conditionnel, le subjonctif présent, le se impersonnel et les relatifs. PAS de subjonctif imparfait ni d'hypothèses", words: 170, block: /subjonctif imparfait|imperfecto de subjuntivo|hypoth|conditionnel pass/i },
    { id: "e6", name: "tous les temps du niveau B1", allow: "les temps et modes du niveau B1, y compris les hypothèses avec si + subjonctif imparfait, le conditionnel passé et le plus-que-parfait", words: 180, block: null },
  ];
  const MILESTONES_ES = ["es-u07-l1", "es-u08-l1", "es-u11-l1", "es-u15-l1", "es-u16-l1"];
  // Français langue apprise : les rubriques du Monde. Étapes de grammaire (f1…f6) d'après le programme de français.
  const THEMES_FR = [["une", "À la une"], ["monde", "Monde"], ["politique", "Politique"], ["economie", "Économie"], ["societe", "Société"], ["planete", "Climat"],
    ["sciences", "Sciences"], ["tech", "Tech"], ["culture", "Culture"], ["sport", "Sport"]];
  const STAGES_FR = [
    { id: "f1", name: "présent", allow: "le présent de l'indicatif seulement (verbes en -er, être, avoir, aller, faire, venir, prendre et irréguliers courants), il y a, c'est, les articles et partitifs, le futur proche (aller + infinitif) et le passé récent (venir de + infinitif). AUCUN passé composé, imparfait, futur simple, conditionnel ni subjonctif", words: 90, block: /pass[ée] compos|imparfait|futur simple|conditionnel|subjonctif|plus-que-parfait|passif|g[ée]rondif/i },
    { id: "f2", name: "présent et passé composé", allow: "le présent, le futur proche et le passé composé (avec avoir et être, participes irréguliers courants, accord avec être). PAS d'imparfait, de futur simple, de conditionnel, de subjonctif ni d'impératif", words: 110, block: /imparfait|futur simple|conditionnel|subjonctif|imp[ée]ratif|plus-que-parfait|passif/i },
    { id: "f3", name: "présent, passé composé, imparfait", allow: "le présent, le passé composé et l'imparfait, le futur proche, les pronoms compléments simples. PAS de futur simple, de conditionnel, de subjonctif ni d'impératif", words: 130, block: /futur simple|conditionnel|subjonctif|imp[ée]ratif|plus-que-parfait|passif/i },
    { id: "f4", name: "jusqu'au futur et au conditionnel", allow: "le présent, le passé composé, l'imparfait, le futur simple, le conditionnel présent, l'impératif, les pronoms compléments, y et en. PAS de subjonctif", words: 150, block: /subjonctif|plus-que-parfait|conditionnel pass|passif/i },
    { id: "f5", name: "jusqu'au subjonctif présent", allow: "tous les temps courants de l'indicatif, le conditionnel, le subjonctif présent, les pronoms relatifs qui, que, où, dont. PAS de subjonctif passé ni d'hypothèses au passé", words: 170, block: /subjonctif pass|hypoth[ée]tique|conditionnel pass/i },
    { id: "f6", name: "tous les temps du niveau B1", allow: "les temps et modes du niveau B1, y compris le plus-que-parfait, le conditionnel passé et les hypothèses (si + imparfait, si + plus-que-parfait)", words: 180, block: null },
  ];
  let MILESTONES_FR = ["fr-u07-l1", "fr-u08-l1", "fr-u11-l1", "fr-u15-l1", "fr-u16-l1"];
  // Anglais langue apprise : les rubriques de NPR (radio publique américaine). Étapes de grammaire (g1…g6) d'après le programme d'anglais.
  const THEMES_EN = [["une", "À la une"], ["monde", "Monde"], ["usa", "États-Unis"], ["politique", "Politique"], ["economie", "Économie"], ["sante", "Santé"],
    ["sciences", "Sciences"], ["tech", "Tech"], ["planete", "Climat"], ["culture", "Culture"], ["sport", "Sport"]];
  const STAGES_EN = [
    { id: "g1", name: "présent", allow: "le présent simple et le présent continu (be + -ing), there is / there are, can, have got, l'impératif, going to + verbe pour le futur proche. AUCUN prétérit, present perfect, will, conditionnel ni passif", words: 90, block: /pr[ée]t[ée]rit|past simple|simple past|present perfect|past continuous|conditionnel|conditional|passif|passive|would have|had been/i },
    { id: "g2", name: "présent et prétérit", allow: "le présent simple et continu, going to, le prétérit (past simple, verbes réguliers et irréguliers courants), used to et le past continuous (was / were + -ing). PAS de present perfect, de will, de conditionnel ni de passif", words: 110, block: /present perfect|past perfect|conditionnel|conditional|passif|passive|would have|had been/i },
    { id: "g3", name: "présent, prétérit et present perfect", allow: "le présent, le prétérit, le past continuous et le present perfect (ever, never, already, yet, for, since). PAS de conditionnel, de passif, de past perfect ni de discours indirect", words: 130, block: /past perfect|plus-que-parfait|conditionnel|conditional|passif|passive|reported|discours indirect/i },
    { id: "g4", name: "jusqu'au futur avec will et aux modaux", allow: "le présent, le prétérit, le past continuous, le present perfect, will, les modaux (should, must, have to, might), les comparatifs et le premier conditionnel (if + présent, will). PAS de second ni de troisième conditionnel, de passif ni de past perfect", words: 150, block: /second conditional|third conditional|deuxi[eè]me conditionnel|troisi[eè]me conditionnel|past perfect|passif|passive/i },
    { id: "g5", name: "jusqu'au second conditionnel", allow: "tous les temps courants de l'indicatif, les modaux, les comparatifs, les relatives (who, which, that, where, whose), le gérondif et l'infinitif, le premier et le second conditionnel (if + prétérit, would), I wish + prétérit. PAS de troisième conditionnel, de past perfect, de discours indirect ni de passif", words: 170, block: /third conditional|troisi[eè]me conditionnel|past perfect|would have|passif|passive|reported|discours indirect/i },
    { id: "g6", name: "tous les temps du niveau B1", allow: "les temps et structures du niveau B1, y compris le past perfect, le troisième conditionnel (if + past perfect, would have) et le discours indirect ; le passif seulement au présent et au prétérit, dans des phrases simples", words: 180, block: null },
  ];
  let MILESTONES_EN = ["en-u07-l1", "en-u10-l1", "en-u11-l1", "en-u16-l2", "en-u16-l3"];
  // Allemand langue apprise : les rubriques de tagesschau.de (ARD). Étapes de grammaire (k1…k6) d'après le programme d'allemand.
  const THEMES_DE = [["une", "À la une"], ["allemagne", "Allemagne"], ["politique", "Politique"], ["monde", "Monde"], ["europe", "Europe"], ["economie", "Économie"], ["sciences", "Sciences"], ["sante", "Santé"]];
  const STAGES_DE = [
    { id: "k1", name: "présent", allow: "le présent (verbes réguliers, verbes forts, verbes séparables), les modaux au présent, l'impératif, es gibt, le nominatif, l'accusatif et le datif, l'ordre des mots avec le verbe en 2e position. AUCUN passé (ni Perfekt ni Präteritum, sauf war et hatte s'ils sont indispensables), aucune subordonnée avec verbe final, aucun futur avec werden, aucun Konjunktiv ni passif", words: 90, block: /perfekt|pr[äa]teritum|plusquamperfekt|konjunktiv|passi[fv]|futur|subordonn|nebensatz/i },
    { id: "k2", name: "présent et Perfekt", allow: "le présent, les modaux, war et hatte, le Perfekt (haben ou sein + participe passé), phrases principales avec le verbe en 2e position ; und, aber, oder, denn, deshalb. PAS de subordonnée avec verbe final (weil, dass, wenn), de Präteritum des autres verbes, de futur, de Konjunktiv ni de passif", words: 110, block: /pr[äa]teritum|plusquamperfekt|konjunktiv|passi[fv]|futur|relati/i },
    { id: "k3", name: "jusqu'aux subordonnées", allow: "le présent, le Perfekt, war, hatte et les modaux au Präteritum, les subordonnées avec weil, dass, wenn, als, ob et les questions indirectes (verbe à la fin). PAS de Präteritum des autres verbes, de futur, de Konjunktiv, de relatives ni de passif", words: 130, block: /plusquamperfekt|konjunktiv|passi[fv]|relati/i },
    { id: "k4", name: "jusqu'au futur et aux comparatifs", allow: "les temps précédents, werden et le futur, les verbes réfléchis, l'adjectif décliné, le comparatif et le superlatif, du solltest. PAS de relatives, de Präteritum des verbes courants, de génitif, de Konjunktiv II ni de passif", words: 150, block: /plusquamperfekt|konjunktiv|passi[fv]|relati|g[ée]nitif/i },
    { id: "k5", name: "jusqu'au Präteritum et aux relatives", allow: "tous les temps de l'indicatif courants, Präteritum compris, les relatives (der, die, das), zu + infinitif et um… zu, les verbes à préposition (darauf, worauf), obwohl et trotzdem, le génitif simple. PAS de Konjunktiv II, de Plusquamperfekt, de discours indirect ni de passif", words: 170, block: /konjunktiv|plusquamperfekt|passi[fv]|discours (indirect|rapport)/i },
    { id: "k6", name: "tous les temps du niveau B1", allow: "les temps et structures du niveau B1, y compris le Konjunktiv II (würde, hätte, wäre, könnte), le Plusquamperfekt et le discours rapporté avec dass ; le passif seulement au présent et au Präteritum, dans des phrases simples ; pas de Konjunktiv I", words: 180, block: null },
  ];
  let MILESTONES_DE = ["de-u07-l2", "de-u08-l2", "de-u11-l1", "de-u16-l1", "de-u17-l1"];
  // Portugais langue apprise : les rubriques de l'Agência Brasil (agence publique de presse, textes réutilisables en citant la source).
  const THEMES_PT = [["une", "À la une"], ["politique", "Politique"], ["economie", "Économie"], ["monde", "Monde"], ["societe", "Société"], ["education", "Éducation"], ["sante", "Santé"], ["culture", "Culture"], ["sport", "Sport"]];
  const STAGES_PT = [
    { id: "p1", name: "présent", allow: "le présent de l'indicatif, ser et estar, ter, ir + infinitif pour le futur proche, estar + gérondif, l'impératif courant. AUCUN passé (pretérito perfeito ou imperfeito), ni futur simple, ni conditionnel, ni subjonctif", words: 90, block: /pret[ée]rito|perfeito|imperfeito|passé|futur simple|conditionnel|subjonctif|subjuntivo|mais-que-perfeito/i },
    { id: "p2", name: "présent et pretérito perfeito", allow: "le présent, ir + infinitif, estar + gérondif et le pretérito perfeito (passé simple brésilien : fui, comi, falei). PAS d'imperfeito, de futur simple, de conditionnel ni de subjonctif", words: 110, block: /imperfeito|futur simple|conditionnel|subjonctif|subjuntivo|mais-que-perfeito/i },
    { id: "p3", name: "perfeito et imperfeito", allow: "le présent, le pretérito perfeito et le pretérito imperfeito, les pronoms compléments courants (me, te, lhe, o, a). PAS de futur simple, de conditionnel ni de subjonctif", words: 130, block: /futur simple|conditionnel|subjonctif|subjuntivo|mais-que-perfeito/i },
    { id: "p4", name: "jusqu'au futur", allow: "les temps précédents, le futur simple et le futur avec ir, les comparatifs, les relatives avec que et onde. PAS de conditionnel ni de subjonctif", words: 150, block: /conditionnel|subjonctif|subjuntivo|mais-que-perfeito/i },
    { id: "p5", name: "jusqu'au subjonctif présent", allow: "tous les temps courants de l'indicatif, le conditionnel (futuro do pretérito) et le subjonctif présent (espero que, é importante que, talvez). PAS de subjonctif imparfait ni futur, ni d'hypothèses", words: 170, block: /subjonctif (imparfait|futur)|imperfeito do subjuntivo|futuro do subjuntivo|se eu tivesse/i },
    { id: "p6", name: "tous les temps du niveau B1", allow: "les temps et modes du niveau B1, y compris le subjonctif imparfait et futur (se eu tivesse, quando você tiver) et le mais-que-perfeito composé (tinha feito)", words: 180, block: null },
  ];
  let MILESTONES_PT = ["pt-u07-l1", "pt-u08-l1", "pt-u11-l1", "pt-u15-l1", "pt-u16-l1"];
  const SRC = {
    pt: { mast: "Seu jornal", themes: THEMES_PT, stages: STAGES_PT, miles: MILESTONES_PT, badge: "Agência Brasil", from: "D'après un article de l'Agência Brasil", agency: "un article de l'Agência Brasil, l'agence publique de presse brésilienne", word: "notícia", daily: "A notícia do dia" },
    de: { mast: "Deine Zeitung", themes: THEMES_DE, stages: STAGES_DE, miles: MILESTONES_DE, badge: "tagesschau", from: "D'après un article de tagesschau.de", agency: "un article de tagesschau.de, le site d'information de la télévision publique allemande (ARD)", word: "Nachricht", daily: "Die Nachricht des Tages" },
    fr: { mast: "Ton journal", themes: THEMES_FR, stages: STAGES_FR, miles: MILESTONES_FR, badge: "Le Monde", from: "D'après un article du Monde", agency: "un article du quotidien Le Monde", word: "article", daily: "L'article du jour" },
    it: { mast: "Il tuo giornale", themes: THEMES_IT, stages: STAGES_IT, miles: MILESTONES_IT, badge: "ANSA", from: "D'après une dépêche ANSA", agency: "une dépêche de l'agence ANSA", word: "notizia", daily: "La notizia del giorno" },
    es: { mast: "Tu periódico", themes: THEMES_ES, stages: STAGES_ES, miles: MILESTONES_ES, badge: "El País", from: "D'après un article d'El País", agency: "un article du quotidien espagnol El País", word: "noticia", daily: "La noticia del día" },
    en: { mast: "Your newspaper", themes: THEMES_EN, stages: STAGES_EN, miles: MILESTONES_EN, badge: "NPR", from: "D'après un article de NPR", agency: "un article de la radio publique américaine NPR", word: "story", daily: "Today's story" },
    he: { mast: "הָעִתּוֹן שֶׁלִּי", themes: THEMES_HE, stages: STAGES_HE, miles: MILESTONES_HE, badge: "ynet", from: "D'après un article de ynet", agency: "une brève du site d'information israélien ynet", word: "article", daily: "חֲדָשׁוֹת הַיּוֹם" },
  };
  let STAGES = STAGES_IT, MILESTONES = MILESTONES_IT, SR = SRC.it;
  function setLang() { SR = SRC[C().id] || SRC.it; THEMES = SR.themes; NAME = Object.fromEntries(THEMES); STAGES = SR.stages; MILESTONES = SR.miles; if (window.I18N && ["fr", "en", "de", "pt"].includes(C().id)) I18N.protect([SR.mast, SR.daily]); }
  setLang(); window.addEventListener("ipp-course", setLang);
  function stage() {
    const ss = slots(), k0 = fromN(ss), done = new Set(ss.filter((x) => isDone(x) || x.n < k0).map((x) => String(x.l.id)));
    let k = 0; while (k < MILESTONES.length && done.has(MILESTONES[k])) k++;
    return STAGES[k];
  }
  const lvl = () => stage().id;
  // Hébreu : voyelles selon le niveau, translittération des mots-clés.
  const heNews = () => C().id !== "he" ? "" : "Hébreu israélien moderne. " + "Écris TOUT l'hébreu (titre, texte, mots-clés, exemples, exercices) AVEC le niqqud complet, sur chaque mot : la prononciation est calculée à partir des voyelles. " +
    "Dans les mots-clés, ajoute la prononciation entre crochets à la fin de la traduction : « gouvernement [memshala] ». Les consignes en français ; les phrases en hébreu.\n";
  const ago = (iso) => { if (!iso) return ""; const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 60 ? "il y a " + Math.max(m, 1) + " min" : m < 1440 ? "il y a " + Math.round(m / 60) + " h" : "il y a " + Math.round(m / 1440) + " j"; };
  const UIX = () => (window.I18N && I18N.ui !== "fr" ? I18N.ui : ""), NKEY = (k) => k + (UIX() ? "-" + UIX() : "");
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* plein */ } } };

  /* --- Dépêches, gardées 30 minutes --- */
  async function items(force) {
    const th = themes(); if (!th.length) return [];
    const FK = "ipp-news-feed2" + (C().id === "it" ? "" : "-" + C().id), c = ls.get(FK);
    if (!force && c && c.k === th.join(",") && Date.now() - c.t < 30 * 60000) return c.items;
    try {
      const r = await (await W.call("news", { themes: th, lang: C().id })).json();
      // Une même dépêche paraît dans plusieurs rubriques (À la une, Politique…), parfois sous une autre adresse : on la garde une fois.
      const seen = new Set(), tk = (x) => "t:" + String(x.title || "").toLowerCase().normalize("NFD").replace(/[^a-z0-9\u05d0-\u05ea]+/g, "").slice(0, 80);
      const list = (r.items || []).filter((x) => { if (seen.has(x.id) || seen.has(tk(x)) || (x.link && seen.has(x.link))) return false; seen.add(x.id); seen.add(tk(x)); if (x.link) seen.add(x.link); return true; });
      // Les thèmes s'alternent ; dans chaque thème, la plus récente d'abord.
      const by = th.map((t) => list.filter((x) => x.theme === t).sort((a, b) => (b.date || "").localeCompare(a.date || "")));
      const out = []; for (let i = 0; i < 12; i++) by.forEach((l) => { if (l[i]) out.push(l[i]); }); out.splice(40);
      ls.set(FK, { k: th.join(","), t: Date.now(), items: out });
      return out;
    } catch (e) { if (c && c.items) return c.items; throw e; }
  }

  /* --- La notizia : lue dans la base partagée, sinon écrite par Claude puis partagée --- */
  const docId = (it, lv) => "n-" + it.id + "-" + lv + (UIX() ? "-" + UIX() : "");
  // Élève anglophone ou hispanophone : ses notizie (traductions, consignes) sont écrites et partagées à part.
  async function loadDoc(it, onStep) {
    const lv = lvl(), id = docId(it, lv), local = ls.get(NKEY("ipp-news-docs")) || {};
    if (local[id]) return guardDoc(local[id]);
    try { const { data } = await W.sb.from("news_lessons").select("doc").eq("id", id).maybeSingle(); if (data && data.doc) return keep(id, data.doc); } catch (e) { /* hors ligne : on écrit */ }
    if (!AI) throw { code: "offline" };
    onStep && onStep("write");
    const sg = STAGES.find((x) => x.id === lv) || stage();
    const prompt = "Tu prépares une leçon d'" + LN() + " à partir d'" + SR.agency + ", pour un francophone adulte qui apprend l'" + LN() + ".\n" + heNews() +
      "Ce qu'il a déjà appris, et donc la seule grammaire permise dans l'article ET dans tous les exercices : " + sg.allow + ". Vocabulaire simple et fréquent ; phrases courtes. Les consignes de transformation ne portent que sur ce qu'il connaît (négation, pluriel, changer de personne, et les temps permis).\n" +
      "Dépêche (" + (NAME[it.theme] || it.theme) + ", " + (it.date || "") + ") :\nTitre : " + it.title + "\nRésumé : " + (it.summary || "") + "\n\n" +
      "Écris ta propre courte notizia en " + LN() + " sur ce sujet, à ce niveau : n'invente aucun fait au-delà de la dépêche (si le résumé est maigre, reste général), ne recopie pas de phrases entières de la dépêche. " + "Environ " + sg.words + " mots." + "\n" +
      "Réponds uniquement par un objet JSON, sans texte autour :\n" +
      '{"title": "titre en ' + LN() + ', simple", "title_fr": "titre en français", "text": ["3 ou 4 paragraphes en ' + LN() + '"], "text_fr": ["leur traduction, paragraphe par paragraphe"], ' +
      '"keywords": [["mot ou expression du texte, les noms avec article", "traduction", "note courte en français ou chaîne vide"]] (8), ' +
      '"structure": {"name": "une structure de phrase du texte, nommée en français", "explain": "explication en 2 ou 3 phrases, en français", "examples": [["exemple en ' + LN() + '", "traduction"]] (2)}, ' +
      '"ex": {"order": ["phrase courte du texte, 5 à 8 mots"] (3), "translate_easy": [["phrase française courte", "traduction en ' + LN() + '|variante acceptée"]] (3), ' +
      '"translate": [["phrase française de longueur moyenne, sur le sujet", "traduction|variante"]] (4), "translate_hard": [["phrase française longue, avec une subordonnée", "traduction|variante"]] (3), ' +
      '"dictation": ["phrase du texte, de 6 à 14 mots"] (3), "transform": [["consigne en français (ex. : Mets au passé composé, Mets à la forme négative, Remplace par un pronom)", "phrase de départ en ' + LN() + '", "phrase attendue|variante"]] (4), ' +
      '"questions": [["question en ' + LN() + ' sur le texte", "sa traduction", "une réponse possible en ' + LN() + '"]] (2), "opinion": ["question en ' + LN() + ' qui demande l\'avis de l\'élève", "sa traduction"]}}\n' +
      "Les traductions attendues doivent être irréprochables ; les variantes séparées par | couvrent les autres façons correctes et courantes de le dire.";
    const r = await AI(prompt, { cache: false, maxTokens: 9000 });
    let d; try { d = JSON.parse(String(r.text).replace(/^[^{]*/, "").replace(/[^}]*$/, "")); } catch (e) { throw { code: r.truncated ? "truncated" : "invalid_json" }; }
    d = tidy(d); if (!d) throw { code: "invalid_json" };
    d.src = { title: it.title, link: it.link, date: it.date, theme: it.theme }; d.level = lv;
    onStep && onStep("save");
    try { await W.sb.from("news_lessons").insert({ id, theme: it.theme, level: lv, title: d.title.slice(0, 200), link: it.link, published: it.date, doc: d, created_by: W.user && W.user.id }); } catch (e) { /* déjà écrite par un autre membre, ou hors ligne : on garde la nôtre */ }
    return keep(id, d);
  }
  // Le texte de la notizia (dans la langue apprise) n'est jamais retraduit à l'écran.
  function guardDoc(d) { try { if (window.I18N && d) { const out = []; const walk = (x) => { if (typeof x === "string") out.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") Object.keys(x).filter((k) => !/_fr$/.test(k)).forEach((k) => walk(x[k])); }; walk([d.title, d.text, d.keywords, d.ex, d.structure && d.structure.examples]); I18N.protect(out); } } catch (e) { /* rien */ } return d; }
  function keep(id, d) { guardDoc(d); const local = ls.get(NKEY("ipp-news-docs")) || {}; local[id] = d; const ks = Object.keys(local); ks.slice(0, Math.max(0, ks.length - 12)).forEach((k) => delete local[k]); ls.set(NKEY("ipp-news-docs"), local); return d; }
  const S_ = (x) => (typeof x === "string" ? x.trim() : "");
  function tidy(d) {
    if (!d || typeof d !== "object") return null;
    const A = (x) => (Array.isArray(x) ? x : []), pairs = (x, n) => A(x).filter((p) => Array.isArray(p) && p.slice(0, n).every((y) => S_(y))).map((p) => p.map(S_));
    const e = d.ex || {};
    const o = {
      title: S_(d.title), title_fr: S_(d.title_fr), text: A(d.text).map(S_).filter(Boolean).slice(0, 6), text_fr: A(d.text_fr).map(S_).slice(0, 6),
      keywords: pairs(d.keywords, 2).slice(0, 10), structure: d.structure && S_(d.structure.name) ? { name: S_(d.structure.name), explain: S_(d.structure.explain), examples: pairs(d.structure.examples, 2).slice(0, 3) } : null,
      ex: { order: A(e.order).map(S_).filter((x) => x.split(/\s+/).length >= 3).slice(0, 4), translate_easy: pairs(e.translate_easy, 2), translate: pairs(e.translate, 2), translate_hard: pairs(e.translate_hard, 2),
        dictation: A(e.dictation).map(S_).filter(Boolean).slice(0, 4), transform: pairs(e.transform, 3), questions: pairs(e.questions, 1), opinion: Array.isArray(e.opinion) && S_(e.opinion[0]) ? e.opinion.map(S_) : null },
    };
    return o.title && o.text.length && o.keywords.length >= 4 ? o : null;
  }

  /* --- Écrans --- */
  let CUR = null;
  function themePicker(host, onChange) {
    const wrap = el("div", "nw-themes"); wrap.setAttribute("role", "group"); wrap.setAttribute("aria-label", "Mes thèmes");
    THEMES.forEach(([k, n]) => {
      const b = el("button", "nwt " + tint(k)); b.type = "button"; b.innerHTML = '<span class="theme-ic">' + icon(k) + "</span>"; b.append(txt("span", "theme-n", n)); b.setAttribute("aria-pressed", String(themes().includes(k)));
      b.onclick = () => { const cur = themes(), nx = cur.includes(k) ? cur.filter((x) => x !== k) : cur.concat(k).slice(-8); nthSet(nx); save(); b.setAttribute("aria-pressed", String(nx.includes(k))); onChange && onChange(); };
      wrap.append(b);
    });
    host.append(wrap);
  }
  // Liste des nouvelles, affichée dans l'onglet Leçons (segment « Actualités »).
  // Fermé (hébreu avant la fin de l'alef-bet) : on explique pourquoi et combien de leçons il reste.
  function lockedInto(host) {
    const ss = slots(), k = ss.findIndex((x) => x.l.id === MILESTONES[0]), left = k < 0 ? 0 : ss.slice(0, k + 1).filter((x) => !isDone(x) && x.n >= fromN(ss)).length;
    const intro = el("div", "nw-intro"); if (window.LINO) intro.append(LINO("think", 64));
    intro.append(txt("p", null, "Les actualités en " + LN() + " s'ouvrent quand tu sais lire : termine d'abord l'alef-bet" + (left ? " (encore " + left + (left > 1 ? " leçons)." : " leçon).") : ".")));
    host.append(intro);
    const go = btn("Continuer l'alef-bet", "primary"); go.onclick = () => (window.UI ? UI.go("lessons") : home()); host.append(go);
  }
  async function listInto(host, editThemes, again) {
    if (stage().locked) return lockedInto(host);
    if (!editThemes) ensureThemes();
    const th = themes();
    if (!th.length || editThemes) {
      const intro = el("div", "nw-intro"); if (window.LINO) intro.append(LINO("wave", 64));
      intro.append(txt("p", null, "Choisis les sujets qui t'intéressent (8 au plus). Chaque dépêche devient une petite leçon à ton niveau : article, traduction, mots-clés et exercices d'écriture."));
      host.append(intro);
      themePicker(host);
      const ok = btn("Voir les nouvelles", "primary"); ok.onclick = () => (themes().length ? again(false) : speakNote("Choisis au moins un thème.")); host.append(ok);
      return;
    }
    // La page façon journal : titre du journal, rubriques, l'article à la une, deux brèves, puis « Le fil ».
    const top = el("div", "nwj-top"); top.append(txt("span", "nwj-label", "Actu"));
    const ed = el("button", "link"); ed.type = "button"; ed.textContent = "Mes thèmes"; ed.onclick = () => again(true); top.append(ed); host.append(top);
    const mast = el("div", "nwj-mast"), mt = txt("h1", "nwj-title", SR.mast); if (C().rtl) mt.dir = "rtl";
    mast.append(mt, txt("p", "nwj-sub", cap(new Date().toLocaleDateString(window.I18N ? I18N.locale() : "fr-FR", { weekday: "long", day: "numeric", month: "long" })) + " · Écrit pour ton niveau : " + stage().name));
    host.append(mast);
    const tabs = el("div", "nwj-tabs"); tabs.setAttribute("role", "tablist"); host.append(tabs);
    const list = el("div", "nw-list nwj"); list.append(txt("p", "muted", "Chargement des nouvelles…")); host.append(list);
    let its = [];
    try { its = await items(); } catch (e) { list.innerHTML = ""; list.append(txt("p", "fr", aiFail(e))); return; }
    if (!list.isConnected) return;
    if (!its.length) { list.innerHTML = ""; list.append(txt("p", "fr", "Aucune nouvelle pour ces thèmes en ce moment. Réessaie plus tard ou ajoute un thème.")); return; }
    const have = th.filter((t) => its.some((x) => x.theme === t));
    const draw = () => {
      tabs.innerHTML = "";
      [["", "Tout"]].concat(have.map((t) => [t, NAME[t]])).forEach(([k, n]) => { const b = el("button", "nwj-tab"); b.type = "button"; b.textContent = n; b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(FILT === k)); b.onclick = () => { FILT = k; draw(); }; tabs.append(b); });
      list.innerHTML = "";
      const sel = its.filter((x) => !FILT || x.theme === FILT), lead = sel.find((x) => !(S.nw || {})[x.id]) || sel[0];
      if (!lead) return;
      const rest = sel.filter((x) => x !== lead), briefs = rest.slice(0, 2), fil = rest.slice(2);
      list.append(leadCard(lead));
      if (briefs.length) { const g = el("div", "nwj-briefs"); briefs.forEach((x) => g.append(brief(x))); list.append(g); }
      if (fil.length) {
        const hd = el("div", "nwj-filh"); hd.append(txt("h3", null, "Le fil"));
        const last = its.map((x) => Date.parse(x.date || "") || 0).reduce((a, b) => Math.max(a, b), 0);
        if (last) hd.append(txt("span", null, "mis à jour à " + new Date(last).toLocaleTimeString(window.I18N ? I18N.locale() : "fr-FR", { hour: "2-digit", minute: "2-digit" }).replace(":", " h ")));
        list.append(hd); fil.forEach((x) => list.append(filRow(x)));
      }
      translate(sel, list);
    };
    draw();
  }
  let FILT = "";
  window.addEventListener("ipp-course", () => { FILT = ""; });
  const mins = () => Math.max(2, Math.round(stage().words / 30));
  const kick = (it) => txt("span", "nwj-kick", ((NAME[it.theme] || it.theme) + " · " + ago(it.date)).toUpperCase());
  const doneTxt = (d) => txt("span", "nwj-done", "Lue · " + d.sc + " %");
  const hed = (cls, t) => { const h = txt("span", cls, t); if (HEB.test(t)) h.dir = "auto"; return h; };
  const frLine = (cls, it) => { const p = txt("span", cls, (TR()[it.id] || "")); p.dataset.trid = it.id; return p; };
  function leadCard(it) {
    const done = (S.nw || {})[it.id], a = el("button", "nw-row nwj-lead" + (done ? " done" : "")); a.type = "button";
    a.append(kick(it), hed("nwj-h1", it.title), frLine("nwj-fr", it),
      txt("span", "nwj-dek", "Ton article : environ " + stage().words + " mots écrits pour ton niveau, 8 mots-clés, une structure de phrase, puis des exercices d'écriture."));
    const foot = el("span", "nwj-foot"); foot.append(done ? doneTxt(done) : txt("span", "nwj-meta", mins() + " min · " + vLevel().cecr), txt("span", "nwj-cta", done ? "Revoir" : "Lire et s'entraîner"));
    a.append(foot); a.onclick = () => open(it); return a;
  }
  function brief(it) {
    const done = (S.nw || {})[it.id], a = el("button", "nw-row nwj-brief" + (done ? " done" : "")); a.type = "button";
    a.append(txt("span", "nwj-kick", (NAME[it.theme] || it.theme).toUpperCase()), hed("nwj-h3", it.title), frLine("nwj-frs", it), done ? doneTxt(done) : txt("span", "nwj-meta", mins() + " min · " + ago(it.date)));
    a.onclick = () => open(it); return a;
  }
  function filRow(it) {
    const done = (S.nw || {})[it.id], a = el("button", "nw-row nwj-fil" + (done ? " done" : "")); a.type = "button";
    const d = it.date ? new Date(it.date) : null, today = d && d.toDateString() === new Date().toDateString();
    a.append(txt("span", "nwj-time", d ? (today ? d.toLocaleTimeString(window.I18N ? I18N.locale() : "fr-FR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString(window.I18N ? I18N.locale() : "fr-FR", { day: "numeric", month: "short" })) : ""));
    const t = el("span", "nwj-filt"); t.append(txt("span", "nwj-kick", (NAME[it.theme] || it.theme).toUpperCase()), hed("nwj-h4", it.title), frLine("nwj-frs", it)); if (done) t.append(doneTxt(done));
    a.append(t); a.onclick = () => open(it); return a;
  }
  /* Titres traduits en français : demandés une fois pour toute la liste, gardés sur l'appareil. */
  const TR = () => ls.get(NKEY("ipp-news-tr")) || {};
  let trBusy = false;
  async function translate(list, host) {
    const have = TR(), todo = list.filter((x) => !have[x.id]).slice(0, 30);
    if (!todo.length || trBusy || !AI) return; trBusy = true;
    try {
      const r = await AI("Traduis en français ces titres de presse en " + LN() + ", naturellement et brièvement (12 mots au plus chacun), sans guillemets autour :\n" + todo.map((x, i) => (i + 1) + ". " + x.title).join("\n") + "\n\nRéponds uniquement par un tableau JSON de " + todo.length + " chaînes, dans l'ordre.", { modelTier: "quick", cache: true, maxTokens: 60 + 40 * todo.length });
      const arr = JSON.parse(String(r.text).replace(/^[^[]*/, "").replace(/[^\]]*$/, ""));
      if (Array.isArray(arr) && arr.length === todo.length) {
        const m = TR(); todo.forEach((x, i) => { if (typeof arr[i] === "string") m[x.id] = arr[i].trim().slice(0, 160); });
        const ks = Object.keys(m); ks.slice(0, Math.max(0, ks.length - 300)).forEach((k) => delete m[k]); ls.set(NKEY("ipp-news-tr"), m);
        host.querySelectorAll("[data-trid]").forEach((e) => { if (m[e.dataset.trid]) e.textContent = m[e.dataset.trid]; });
      }
    } catch (e) { /* sans traduction : les titres restent lisibles */ } finally { trBusy = false; }
  }
  function hub(editThemes) { if (window.UI && UI.news) return UI.news(!!editThemes); }
  function row(it) {
    const done = (S.nw || {})[it.id];
    const b = el("button", "nw-row" + (done ? " done" : "")); b.type = "button";
    const ic = el("span", "row-ic " + tint(it.theme)); ic.innerHTML = icon(it.theme); b.append(ic);
    const t = el("span", "nw-row-t"); t.append(txt("small", null, (NAME[it.theme] || it.theme) + " · " + ago(it.date)), txt("b", null, it.title));
    if (done) t.append(txt("small", "nw-done", "Lue · " + done.sc + " % aux exercices"));
    b.append(t); b.insertAdjacentHTML("beforeend", '<svg class="nw-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>');
    b.onclick = () => open(it); return b;
  }
  const backList = () => (CUR && CUR.fromHist ? UI.lessons("hist") : hub());
  async function open(it, fromHist) {
    if (window.PREM && PREM.gateNews(it, fromHist)) return;
    CUR = { it, fromHist: !!fromHist };
    stopSpeech(); qbar(null, null, "Actualités", CUR && CUR.fromHist ? "← Historique" : "← Actu", backList); view = "news";
    body.append(txt("div", "kind", (NAME[it.theme] || it.theme) + " · " + stage().name), txt("h2", null, it.title));
    const st = el("ul", "req"), mk = (t) => { const li = el("li"), a = txt("span", null, t), b = txt("span", "count", "à venir"); li.append(a, b); st.append(li); return b; };
    const s1 = mk("Lecture de la dépêche"), s2 = mk("Écriture de ton article et des exercices"), s3 = mk("Partage avec les autres membres");
    const note = txt("p", "fr", "Un article déjà prêt s'ouvre tout de suite ; sinon Claude l'écrit en une minute environ."); note.setAttribute("role", "status");
    body.append(st, note); s1.textContent = "en cours…";
    if (WEB && WEB.keepAwake) WEB.keepAwake();
    let d;
    try { d = await loadDoc(it, (k) => { s1.textContent = "fait"; if (k === "write") s2.textContent = "en cours…"; if (k === "save") { s2.textContent = "fait"; s3.textContent = "en cours…"; } }); }
    catch (e) { if (view !== "news") return; s1.textContent = (s1.textContent === "en cours…" || s1.textContent === T("en cours…")) ? "échec" : s1.textContent; note.textContent = aiFail(e); const r = el("div", "rowb"), a = btn("Réessayer", "primary"); a.onclick = () => open(it); const h = btn(fromHist ? "Retour à l'historique" : "Retour aux notizie"); h.onclick = backList; r.append(a, h); body.append(r); return; }
    if (view !== "news") return;
    CUR = { it, d, fromHist: !!fromHist };
    HIST.add({ id: "news:" + it.id, k: "news", title: d.title, sub: NAME[it.theme] || it.theme, it: { id: it.id, theme: it.theme, title: it.title, link: it.link, date: it.date, summary: (it.summary || "").slice(0, 300) }, sc: ((S.nw || {})[it.id] || {}).sc, diff: ((S.nw || {})[it.id] || {}).diff });
    save(); article();
  }
  function article() {
    const { it, d } = CUR;
    stopSpeech(); qbar(null, null, "Actualités", CUR && CUR.fromHist ? "← Historique" : "← Actu", backList); view = "news";
    body.append(txt("div", "kind", (NAME[it.theme] || it.theme) + " · " + ((STAGES.find((x) => x.id === d.level) || stage()).name)));
    body.append(txt("h2", "nw-title", d.title)); if (d.title_fr) body.append(txt("p", "muted nw-title-fr", d.title_fr));
    const src = el("p", "nw-src"); src.append(txt("span", null, SR.from + (it.date ? " · " + new Date(it.date).toLocaleDateString(window.I18N ? I18N.locale() : "fr-FR", { day: "numeric", month: "long" }) : "") + " · "));
    const a = el("a"); a.href = it.link; a.target = "_blank"; a.rel = "noopener"; a.textContent = "lire l'original"; src.append(a); body.append(src);
    const tools = el("div", "nw-tools");
    const play = el("button", "pill-btn"); play.type = "button"; play.textContent = "Écouter l'article";
    play.onclick = () => { stopSpeech(); const q = TTS.queue({ fallback: (t, l, r) => VO.deviceSay(t, l, r) }); d.text.forEach((p) => q.push(p, VO.IT(), { who: "narrator", cache: true, rate: 0.9 })); q.end(); };
    const tr = el("button", "pill-btn"); tr.type = "button"; tr.textContent = "Afficher la traduction"; tr.setAttribute("aria-pressed", "false");
    tools.append(play, tr); body.append(tools);
    const art = el("div", "nw-art tapit");
    d.text.forEach((p, i) => { const para = el("div", "nw-p"); const itp = el("p", "it bub-free"); dmWords(itp, p); para.append(itp); const f = txt("p", "nw-fr", d.text_fr[i] || ""); f.hidden = true; para.append(f); art.append(para); });
    tr.onclick = () => { const on = tr.getAttribute("aria-pressed") !== "true"; tr.setAttribute("aria-pressed", String(on)); tr.textContent = on ? "Masquer la traduction" : "Afficher la traduction"; art.querySelectorAll(".nw-fr").forEach((x) => { x.hidden = !on; }); };
    body.append(art, txt("p", "nw-hint", "Touche un mot pour sa traduction."));
    // Mots-clés
    const kw = el("section", "nw-sec"); kw.append(txt("h3", null, "Mots-clés"));
    const ul = el("ul", "nw-kw");
    const inCarnet = (w) => { const o = words().find((x) => bare(x.it) === bare(w)); return o && inNb(o.key); };
    d.keywords.forEach((k) => {
      const li = el("li"), t = el("div", "nw-kw-t"); t.append(txt("b", "it", k[0]), txt("span", null, k[1])); if (k[2]) t.append(txt("small", "muted", k[2])); li.append(t);
      const add = el("button", "wt-add"); add.type = "button";
      const set = () => { const inn = inCarnet(k[0]); add.textContent = inn ? "Au carnet" : "+ Carnet"; add.disabled = inn; };
      add.onclick = () => { addCustom(k[0], k[1]); save(); set(); }; set(); li.append(add); ul.append(li);
    });
    const all = el("button", "link"); all.type = "button"; all.textContent = "Tout ajouter au carnet";
    all.onclick = () => { d.keywords.forEach((k) => { if (!inCarnet(k[0])) addCustom(k[0], k[1]); }); save(); article(); };
    kw.append(ul, all); body.append(kw);
    // Structure
    if (d.structure) {
      const sc = el("section", "nw-sec nw-struct"); sc.append(txt("h3", null, "La structure à retenir"), txt("b", null, d.structure.name), txt("p", null, d.structure.explain));
      d.structure.examples.forEach((x) => { const e = el("div", "ex"); e.append(txt("span", "it", x[0]), txt("span", "muted", x[1])); sc.append(e); });
      body.append(sc);
    }
    // Tes réponses de la dernière fois
    const log = (S.nwlog || {})[it.id], res = (S.nw || {})[it.id];
    if (log && log.length) {
      const sec = el("section", "nw-sec nw-log"); sec.append(txt("h3", null, "Tes réponses" + (res ? " · " + (DIFF.find((x) => x[0] === res.diff) || ["", ""])[1] + " · " + res.sc + " %" : "")));
      log.forEach((x) => {
        const r = el("div", "nw-log-r " + (x.ok === true ? "ok" : x.ok === "near" ? "near" : "ko"));
        r.append(txt("small", "muted", x.k), txt("p", "nw-log-q", x.q || ""), txt("p", "nw-log-a", (x.ok === true ? "✓ " : x.ok === "near" ? "≈ " : "✕ ") + (x.a || "—")));
        if (x.fix && x.ok !== true) r.append(txt("p", "nw-log-fix it", x.fix));
        sec.append(r);
      });
      body.append(sec);
    }
    // Exercices
    const ex = el("section", "nw-sec nw-go"); ex.append(txt("h3", null, "Exercices d'écriture"));
    const pick = el("div", "nw-diff"); let diff = S.ndiff || "moyen";
    DIFF.forEach(([k, n, sub]) => { const b = el("button", "nw-diff-b"); b.type = "button"; b.append(txt("b", null, n), txt("small", null, sub)); b.setAttribute("aria-pressed", String(k === diff)); b.onclick = () => { diff = k; S.ndiff = k; save(); pick.querySelectorAll("button").forEach((x, j) => x.setAttribute("aria-pressed", String(DIFF[j][0] === k))); }; pick.append(b); });
    const go = btn("Commencer les exercices", "primary"); go.onclick = () => run(diff);
    ex.append(pick, go); body.append(ex);
    const talk = btn("En parler avec Giulia"); talk.onclick = () => openTopic(d.title, "l'actualité : « " + (d.title_fr || d.title) + " ». " + d.text.join(" ").slice(0, 500), { back: () => article() });
    body.append(talk);
  }

  /* --- Exercices d'écriture --- */
  const shuffleN = (a, n) => shuffle(a).slice(0, n);
  // Comparaison de phrases : identique, à des accents près, ou à une ou deux lettres près (variantes séparées par |).
  const flat = (t) => norm(String(t)).replace(/[’`]/g, "'").replace(/[.,;:!?…«»"()\-]/g, " ").replace(/\s+/g, " ").trim();
  function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const q = [i]; for (let j = 1; j <= n; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[n]; }
  function judge(given, answers) {
    const g = flat(given), gb = bare(g); let best = "no";
    String(answers).split("|").map((x) => x.trim()).filter(Boolean).forEach((a) => {
      const f = flat(a), fb = bare(f);
      if (f === g) best = "exact";
      else if (best !== "exact" && fb === gb) best = "accent";
      else if (best === "no" && lev(fb, gb) <= Math.max(1, Math.floor(fb.length / 40))) best = "typo";
    });
    return best;
  }
  // Par sécurité, on écarte aussi tout exercice qui mentionne un temps pas encore appris.
  function allowed(d) {
    const st = STAGES.find((x) => x.id === d.level) || stage(), cur = stage(), block = STAGES.indexOf(cur) <= STAGES.indexOf(st) ? cur.block : st.block;
    if (!block) return d.ex;
    const ok = (t) => !block.test(t);
    const e = d.ex;
    return Object.assign({}, e, { transform: e.transform.filter((x) => ok(x[0])), translate: e.translate.filter((x) => ok(x.join(" "))), translate_easy: e.translate_easy.filter((x) => ok(x.join(" "))), translate_hard: e.translate_hard.filter((x) => ok(x.join(" "))) });
  }
  function plan(d, diff) {
    const e = allowed(d), q = [];
    const add = (t, list, n) => shuffleN(list || [], n).forEach((x) => q.push({ t, x }));
    if (diff === "facile") { add("word", d.keywords, 4); add("order", e.order, 2); add("translate", e.translate_easy.length ? e.translate_easy : e.translate, 2); add("question", e.questions, 1); }
    else if (diff === "moyen") { add("word", d.keywords, 3); add("translate", e.translate, 3); add("dictation", e.dictation, 2); add("transform", e.transform, 2); add("question", e.questions, 1); }
    else { add("translate", e.translate_hard.length ? e.translate_hard : e.translate, 3); add("dictation", e.dictation, 2); add("transform", e.transform, 3); add("question", e.questions, 1); q.push({ t: "summary" }); if (e.opinion) q.push({ t: "opinion", x: e.opinion }); }
    return q;
  }
  // Correction par Claude quand la réponse ne correspond pas mot pour mot : synonymes et autres tournures correctes acceptés.
  async function correct(kind, consigne, expected, given) {
    const r = await AI("Tu corriges un exercice d'" + LN() + " d'un francophone (niveau " + vLevel().cecr + ").\nType : " + kind + "\nConsigne : " + consigne + "\n" + (expected ? "Une réponse correcte possible : " + expected + "\n" : "") + "Réponse de l'élève : " + given + "\nIl ne connaît que : " + stage().allow + ". Ne lui reproche pas de ne pas employer d'autres temps.\n\n" +
      "Réponds uniquement par un objet JSON : {\"ok\": true si sa réponse est correcte et naturelle, même si elle diffère de la réponse proposée (ignore majuscules et ponctuation), \"presque\": true s'il n'y a qu'une petite faute (accent, accord, une lettre), \"corrige\": \"sa réponse corrigée, ou la meilleure version si elle est hors sujet\", \"explication\": \"en français, une ou deux phrases sur ses fautes et la règle, ou un encouragement précis si tout est juste\"}",
      { modelTier: "quick", cache: false, maxTokens: 500 });
    const j = JSON.parse(String(r.text).replace(/^[^{]*/, "").replace(/[^}]*$/, ""));
    return { ok: !!j.ok, near: !!j.presque, fix: S_(j.corrige), why: S_(j.explication) };
  }
  function run(diff) {
    const { d } = CUR, steps = plan(d, diff); let i = 0, score = 0;
    const missed = [], answers = []; let curQ = null, given = "";
    const ask = () => {
      if (i >= steps.length) return end();
      const s = steps[i];
      qbar(Math.round(100 * i / steps.length), (i + 1) + " / " + steps.length, "Exercices", "← Article", () => article()); view = "news";
      const done = (ok, html, fix) => {
        if (ok) score += ok === "near" ? 0.5 : 1; bump();
        answers.push({ k: curQ ? curQ.kind : "", q: curQ ? String(curQ.q || "").slice(0, 300) : "", a: String(given || "").slice(0, 400), ok, fix: String(fix || "").slice(0, 400) });
        const f = el("div", "fb " + (ok === true ? "ok" : "ko")); f.setAttribute("role", "status");
        f.append(txt("strong", null, ok === true ? cheer() : ok === "near" ? "Presque !" : "Pas tout à fait."));
        if (fix) { const p = el("p", "nw-fix it"); p.textContent = fix; f.append(p); if (canSpeak) f.append(sayBtn(fix, "Écouter")); }
        if (html) f.append(txt("p", null, html));
        const nx = btn(i + 1 < steps.length ? "Continuer" : "Voir le résultat", "primary"); nx.onclick = () => { i++; ask(); }; f.append(nx);
        body.append(f); nx.focus({ preventScroll: true });
      };
      const box = (label, onSubmit, opts) => {
        opts = opts || {};
        const w = el("div", "field nw-field"), inp = el(opts.long ? "textarea" : "input");
        if (!opts.long) inp.type = "text"; else inp.rows = opts.rows || 3;
        inp.setAttribute("aria-label", label); inp.placeholder = label; inp.autocomplete = "off"; inp.setAttribute("autocapitalize", opts.long ? "sentences" : "off"); inp.spellcheck = false; inp.setAttribute("autocorrect", "off");
        const keys = el("div", "keys"); C().keys.split("").forEach((c) => { const b = el("button"); b.type = "button"; b.textContent = c; b.setAttribute("aria-label", "Insérer " + c); b.onclick = () => { const a = inp.selectionStart ?? inp.value.length, z = inp.selectionEnd ?? a; inp.value = inp.value.slice(0, a) + c + inp.value.slice(z); inp.focus(); inp.setSelectionRange(a + 1, a + 1); }; keys.append(b); });
        const ok = btn("Vérifier", "primary"); let busy = false;
        const go = async () => { const v = inp.value.trim(); if (!v || busy) return inp.focus(); given = v; busy = true; ok.disabled = true; inp.readOnly = true; keys.hidden = true; skip.remove(); ok.textContent = "Correction…"; await onSubmit(v); ok.hidden = true; };
        ok.onclick = go; if (!opts.long) inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go(); } });
        const skip = el("button", "linkbtn nw-skip"); skip.type = "button"; skip.textContent = "Je ne sais pas";
        skip.onclick = () => { if (busy) return; busy = true; given = "(je ne sais pas)"; inp.readOnly = true; keys.hidden = true; ok.hidden = true; skip.remove(); opts.onSkip ? opts.onSkip() : done(false, null, opts.answer || ""); };
        w.append(inp, keys); if (window.WEB && WEB.mic && !opts.noMic) WEB.mic(w, inp); w.append(ok);
        body.append(w, skip); setTimeout(() => { try { inp.focus({ preventScroll: true }); } catch (e) { /* rien */ } }, 60);
        return inp;
      };
      // Réponse attendue (avec variantes) : identique, à un accent près, ou à une lettre près ; sinon Claude juge.
      const check = async (kind, consigne, answers, given) => {
        const how = judge(given, answers), first = answers.split("|")[0];
        if (how === "exact") return done(true, null, null);
        if (how === "accent" || how === "typo") return done("near", how === "accent" ? "Attention aux accents." : "Une petite faute d'orthographe.", first);
        try { const c = await correct(kind, consigne, first, given); done(c.ok ? true : c.near ? "near" : false, c.why, c.ok && !c.fix ? null : c.fix || first); if (!c.ok && s.t === "word") missed.push(s.x); }
        catch (e) { done(false, "Réponse attendue. (" + aiFail(e) + ")", first); if (s.t === "word") missed.push(s.x); }
      };
      const head = (kind, q) => { curQ = { kind, q: q || (s.t === "dictation" ? s.x : s.t === "order" ? s.x : "") }; given = ""; body.append(txt("div", "kind", kind)); if (q) body.append(txt("p", "q", q)); };
      if (s.t === "word") { head("Mot-clé · écris-le en " + LN(), s.x[1]); box("En " + LN(), (v) => check("traduire un mot", "Traduis en " + LN() + " : " + s.x[1], s.x[0], v), { answer: s.x[0] }); }
      else if (s.t === "translate") { head("Traduis en " + LN(), s.x[0]); box("Ta traduction", (v) => check("traduction", "Traduis en " + LN() + " : " + s.x[0], s.x[1], v), { long: s.x[0].length > 60, rows: 2, answer: s.x[1].split("|")[0] }); }
      else if (s.t === "transform") { head(s.x[0], s.x[1]); box("La phrase transformée", (v) => check("transformation", s.x[0] + " : " + s.x[1], s.x[2], v), { long: s.x[1].length > 60, rows: 2, answer: s.x[2].split("|")[0] }); }
      else if (s.t === "dictation") {
        head("Dictée · écoute et écris la phrase");
        const pl = el("button", "pill-btn blue"); pl.type = "button"; pl.textContent = "Écouter"; const slow = el("button", "pill-btn"); slow.type = "button"; slow.textContent = "Plus lentement";
        pl.onclick = () => { stopSpeech(); TTS.say(s.x, VO.IT(), { who: "narrator", cache: true, rate: 0.9, fallback: (t, l) => VO.deviceSay(t, l, 0.9) }); };
        slow.onclick = () => { stopSpeech(); TTS.say(s.x, VO.IT(), { who: "narrator", cache: true, rate: 0.7, fallback: (t, l) => VO.deviceSay(t, l, 0.7) }); };
        const r = el("div", "rowb nw-dict"); r.append(pl, slow); body.append(r); setTimeout(() => pl.click(), 300);
        box("Ce que tu entends", (v) => { const how = judge(v, s.x); done(how === "exact" ? true : how === "no" ? false : "near", how === "accent" ? "Attention aux accents." : how === "typo" ? "Une petite faute." : null, how === "exact" ? null : s.x); }, { long: true, rows: 2, noMic: true, answer: s.x });
      }
      else if (s.t === "order") {
        head("Remets les mots dans l'ordre");
        const target = s.x.replace(/[.,!?;:]/g, "").trim(), ws = target.split(/\s+/); let sh = shuffle(ws); if (sh.join(" ") === target) sh = sh.reverse();
        const tray = el("div", "tray"), pool = el("div", "pool"), ok = btn("Vérifier", "primary"); ok.disabled = true;
        sh.forEach((wd) => { const c = el("button", "chip"); c.type = "button"; c.textContent = wd; c.onclick = () => { (c.parentNode === pool ? tray : pool).append(c); ok.disabled = pool.children.length > 0; }; pool.append(c); });
        ok.onclick = () => { ok.hidden = true; [...tray.children, ...pool.children].forEach((c) => { c.disabled = true; }); const got = [...tray.children].map((c) => c.textContent).join(" "); given = got; done(bare(got) === bare(target), null, bare(got) === bare(target) ? null : s.x); };
        body.append(tray, pool, ok);
      }
      else if (s.t === "question") {
        head("Réponds en " + LN() + ", par une phrase complète", s.x[0]); if (s.x[1]) body.append(txt("p", "muted small", s.x[1]));
        box("Ta réponse", async (v) => { try { const c = await correct("réponse à une question sur l'article", s.x[0] + " (article : " + d.text.join(" ").slice(0, 700) + ")", s.x[2] || "", v); done(c.ok ? true : c.near ? "near" : false, c.why, c.ok ? null : c.fix); } catch (e) { done(false, aiFail(e), s.x[2] || ""); } }, { long: true, rows: 2, answer: s.x[2] || "" });
      }
      else if (s.t === "summary") {
        head("Résume l'article en " + LN() + ", en 2 ou 3 phrases");
        box("Ton résumé", async (v) => { try { const c = await correct("résumé de l'article en 2 ou 3 phrases", "Résume en " + LN() + " cet article : " + d.text.join(" ").slice(0, 900), "", v); done(c.ok ? true : c.near ? "near" : false, c.why, c.fix); } catch (e) { done(false, aiFail(e), ""); } }, { long: true, rows: 4 });
      }
      else if (s.t === "opinion") {
        head("Donne ton avis en " + LN() + ", en 3 ou 4 phrases", s.x[0]); if (s.x[1]) body.append(txt("p", "muted small", s.x[1]));
        box("Ton avis", async (v) => { try { const c = await correct("avis personnel argumenté (le fond est libre : juge seulement la langue)", s.x[0], "", v); done(c.ok ? true : c.near ? "near" : false, c.why, c.fix); } catch (e) { done(false, aiFail(e), ""); } }, { long: true, rows: 4 });
      }
    };
    const end = () => {
      const pct = Math.round(100 * score / Math.max(steps.length, 1));
      S.nw = S.nw || {}; S.nw[CUR.it.id] = { d: day(), sc: pct, diff }; missed.forEach((k) => addCustom(k[0], k[1]));
      S.nwlog = S.nwlog || {}; S.nwlog[CUR.it.id] = answers.slice(0, 14);
      const ks = Object.keys(S.nwlog); ks.filter((k) => !(S.hist || []).some((h) => h.id === "news:" + k)).forEach((k) => delete S.nwlog[k]);
      HIST.add({ id: "news:" + CUR.it.id, k: "news", title: CUR.d.title, sub: NAME[CUR.it.theme] || CUR.it.theme, it: { id: CUR.it.id, theme: CUR.it.theme, title: CUR.it.title, link: CUR.it.link, date: CUR.it.date, summary: (CUR.it.summary || "").slice(0, 300) }, sc: pct, diff });
      save();
      qbar(100, null, "Exercices", "← Article", () => article()); view = "news";
      const e = el("div", "end"); e.append(txt("div", "kind", "Exercices terminés · " + DIFF.find((x) => x[0] === diff)[1]), txt("div", "score", pct + " %"));
      e.append(txt("p", null, missed.length ? "Les mots-clés ratés sont rangés dans ton carnet." : "Belle série d'écriture."));
      const r = el("div", "rowb");
      const talk = btn("En parler avec Giulia", "primary"); talk.onclick = () => openTopic(CUR.d.title, "l'actualité : « " + (CUR.d.title_fr || CUR.d.title) + " ». " + CUR.d.text.join(" ").slice(0, 500), { back: () => article() });
      const harder = DIFF.findIndex((x) => x[0] === diff) < 2 ? btn("Niveau au-dessus") : null; if (harder) harder.onclick = () => { S.ndiff = DIFF[DIFF.findIndex((x) => x[0] === diff) + 1][0]; save(); run(S.ndiff); };
      const back = btn(CUR.fromHist ? "Historique" : "Autres nouvelles"); back.onclick = backList;
      r.append(talk); if (harder) r.append(harder); r.append(back); e.append(r); body.append(e);
    };
    ask();
  }

  /* --- Carte de l'accueil : la notizia du jour --- */
  /* --- Carte de l'accueil, façon kiosque : le titre du journal, l'article à la une, deux autres titres --- */
  // Le journal sur l'accueil : un panneau bleu nuit, le titre en lettres d'affichage, la une du jour et un seul bouton.
  function homeCard() {
    const c = el("section", "nwe"); c.setAttribute("aria-label", "Le journal du jour");
    const h = el("div", "nwe-h"), t = el("b", "nwe-title"); t.setAttribute("data-no-i18n", "");
    if (!C().rtl && window.TRIP && TRIP.sign) { const sg = TRIP.sign(SR.mast, "", true); TRIP.fit(sg, Math.min(window.innerWidth || 390, 560) - 32 - 36); if (parseFloat(sg.style.getPropertyValue("--fw")) > 15) sg.style.setProperty("--fw", "15px"); t.append(sg); }
    else { t.textContent = SR.mast; if (C().rtl) t.dir = "rtl"; }
    h.append(t, txt("span", "nwe-date", new Date().toLocaleDateString(window.I18N ? I18N.locale() : "fr-FR", { weekday: "short", day: "numeric", month: "short" }))); c.append(h);
    ensureThemes();
    if (themes().length) {
      const tl = el("div", "nwe-th"); tl.append(txt("span", null, themes().map((k) => NAME[k]).join(" · ")));
      const ed = el("button", "nwe-edit"); ed.type = "button"; ed.textContent = "Modifier"; ed.onclick = () => hub(true); tl.append(ed); c.append(tl);
    }
    if (!themes().length) {
      c.append(txt("p", "nwe-empty", "L'actualité " + LXC().adj + " réécrite à ton niveau, avec des exercices d'écriture. Choisis d'abord tes sujets."));
      const b = el("button", "nwe-pick tb-go"); b.type = "button"; b.textContent = "Choisir mes sujets"; b.onclick = () => hub(true); c.append(b); return c;
    }
    const bd = el("div", "nwe-b"); bd.append(txt("p", "nwe-empty", "Chargement des nouvelles…")); c.append(bd);
    items().then((its) => {
      bd.innerHTML = ""; if (!its.length) { bd.append(txt("p", "nwe-empty", "Pas de nouvelle pour l'instant.")); return; }
      const lead = its.find((x) => !(S.nw || {})[x.id]) || its[0];
      const done = (S.nw || {})[lead.id], a = el("button", "nwe-lead" + (done ? " done" : "")); a.type = "button";
      const k = el("span", "nwe-kick"); k.append(txt("span", "tb-flap", (NAME[lead.theme] || "").toUpperCase()), txt("span", "tb-flap", done ? "LUE · " + done.sc + " %" : mins() + " MIN"));
      a.append(k, hed("nwe-h1", lead.title), frLine("nwj-frs", lead)); a.onclick = () => open(lead); bd.append(a);
      const ft = el("div", "nwe-ft"), go = el("button", "nwe-go tb-go"); go.type = "button"; go.textContent = done ? "Relire" : "Lire et s'entraîner"; go.onclick = () => open(lead);
      const all = el("button", "nwe-all"); all.type = "button"; all.textContent = "Tout le journal"; all.onclick = () => hub(); ft.append(go, all); bd.append(ft);
      translate([lead], c);
    }).catch((e) => { bd.innerHTML = ""; bd.append(txt("p", "nwe-empty", aiFail(e))); });
    return c;
  }
  // Pour l'accueil : la prochaine dépêche non lue, son icône et sa teinte.
  const top = async () => { if (stage().locked || !themes().length) return null; const its = await items(); return its.find((x) => !(S.nw || {})[x.id]) || its[0] || null; };
  return { hub, open, listInto, homeCard, items, tidy, plan, judge, stage, top, ago, icon, tint, themes, get THEMES() { return THEMES; }, get STAGES() { return STAGES; }, get NAME() { return NAME; }, locked: () => !!stage().locked };
})();
// L'accueil s'affiche avant le chargement de ce module : on le redessine pour y ajouter la notizia du jour.
if (typeof view !== "undefined" && view === "home" && typeof home === "function") home();

/* ---------- Historique : leçons, actualités et conversations, du plus récent au plus ancien ---------- */
const HIST = (() => {
  const txt = (t, c, s) => { const e = el(t, c); if (s != null) e.textContent = s; return e; };
  function add(e) { S.hist = (Array.isArray(S.hist) ? S.hist : []).filter((x) => x && x.id !== e.id); S.hist.unshift(Object.assign({ t: Date.now(), c: C().id }, e)); S.hist = S.hist.slice(0, 150); }
  const label = (t) => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d = new Date(t); d.setHours(0, 0, 0, 0); const n = Math.round((d0 - d) / 864e5); return n === 0 ? "Aujourd'hui" : n === 1 ? "Hier" : d.toLocaleDateString(window.I18N ? I18N.locale() : "fr-FR", { weekday: "long", day: "numeric", month: "long" }); };
  const KIND = { news: "Actu", lesson: "Leçon", conv: "Conversation" };
  function renderInto(host) {
    const list = (Array.isArray(S.hist) ? S.hist : []).filter((x) => x && x.k && (x.c || "it") === C().id);
    if (!list.length) { host.append(txt("p", "fr", "Rien pour l'instant. Tes leçons terminées, les actualités que tu lis (avec tes réponses aux exercices) et tes conversations s'afficheront ici.")); return; }
    let cur = "";
    list.forEach((e) => {
      const g = label(e.t); if (g !== cur) { cur = g; host.append(txt("h3", "hist-day", g.charAt(0).toUpperCase() + g.slice(1))); }
      const b = el("button", "hist-row k-" + e.k); b.type = "button";
      const ic = txt("span", "hist-ic", KIND[e.k] ? KIND[e.k].charAt(0) : "·"); ic.setAttribute("aria-hidden", "true");
      const t = el("span", "hist-t"); t.append(txt("small", null, (KIND[e.k] || "") + (e.sub ? " · " + e.sub : "") + (e.diff ? " · " + e.diff.charAt(0).toUpperCase() + e.diff.slice(1) : "")), txt("b", null, e.title || ""));
      b.append(ic, t);
      if (e.sc != null) b.append(txt("span", "hist-sc", e.sc + " %")); else if (e.k === "news") b.append(txt("span", "hist-sc muted", "lue"));
      b.onclick = () => {
        if (e.k === "news" && e.it) return NEWS.open(e.it, true);
        if (e.k === "lesson") { const mi = M.findIndex((m) => m.id === e.ref); if (mi >= 0) return go(mi); }
        if (e.k === "conv") { if (PERSONAS[e.ref]) return openPersona(e.ref); const mi = M.findIndex((m) => "role-" + m.id === e.ref); if (mi >= 0) return openRole(mi); }
        speakNote("Cet élément n'est plus disponible.");
      };
      host.append(b);
    });
  }
  return { add, renderInto };
})();
