# Écrire une leçon d'italien pour « NOE »

L'app apprend l'italien à des francophones adultes. Chaque leçon du programme est un fichier
`content/it/lessons/<id>.json`. Le programme complet (titres `t`, point de langue `g`, consignes `b` de chaque leçon)
est dans `content/it/course.json`, champ `plan` (une chaîne JSON). Lis d'abord `content/it/lessons/it-u02-l3.json` et
`content/it/lessons/it-u03-l3.json` comme modèles de format, de longueur et de ton. Dans le programme, une leçon qui porte un champ `use`
est une leçon embarquée déjà écrite (`content/it/builtin/b<use>.json`) : on ne la réécrit pas, mais elle compte comme vue à sa place.

## Format du fichier

```json
{"by": "claude", "course": "it", "created": "2026-12-06", "level": "<voir plus bas>", "order": <10 × position dans le programme>,
 "status": "published", "title": "<exactement le titre t du programme>", "topic": "<le point g du programme>",
 "why": "<2 phrases en français : ce que la leçon apporte, où elle se place dans le parcours>",
 "json": "<la leçon elle-même, en chaîne JSON (json.dumps de l'objet ci-dessous)>"}
```

Niveaux (`level`) : base → « Bases (A1 → A2) », a2 → « A2 », b1 → « B1 », b2 → « B2 », c1 → « C1 ». `order` : la position de la leçon dans tout le programme
(1re leçon = 10, 2e = 20…, leçons embarquées comprises) ; calcule-la en parcourant le plan.

L'objet leçon :
- `lessons` : 2 ou 3 écrans HTML, chacun commence par `<h2>`. Balises permises : h2 h3 p em b div span table tr th td ul li br.
  Classes permises seulement : `scroll` (tout tableau est dans `<div class="scroll"><table>…</table></div>`), `ex`
  (exemple : `<div class="ex"><em>frase in italiano</em><span>traduction française</span></div>`), `tip` (`<p class="tip">astuce</p>`).
  Les mots italiens cités dans le texte français sont en `<em>…</em>`. Explique par contraste avec le français : où c'est pareil,
  où un francophone se trompe. Ton chaleureux et clair, tutoiement. Des tableaux de conjugaison complets (io, tu, lui/lei, noi, voi, loro) quand la leçon porte sur un verbe ou un temps. Écrans riches comme dans les modèles.
- `vocab` : 14 à 20 paires `["italien", "traduction française"]`. Les noms avec leur article (`"il biglietto"`), les adjectifs aux deux genres
  quand ils diffèrent (`"stanco / stanca"`), les verbes à l'infinitif (ou la forme travaillée, en restant cohérent).
- `ex` : 18 à 24 exercices, du plus facile au plus difficile, au moins 6 « m », 6 « f », 3 « o », 1 « p » :
  - `["m", question, [bonne réponse, distracteur, distracteur, distracteur], explication]` — la bonne réponse est TOUJOURS la première ;
    4 réponses distinctes ; aucun distracteur ne doit pouvoir être juste. La question est en français, ou une phrase italienne avec UN seul
    trou `___` (alors les choix sont des mots italiens). Option : un 5e élément = consigne en français.
  - `["f", phrase italienne avec UN SEUL ___, "réponse|variante", explication]` — réponse de 1 à 3 mots, sans virgule.
    Un verbe à conjuguer se donne entre parenthèses à l'infinitif, avec la personne si elle n'est pas évidente :
    `"Domani ___ (andare, noi) al mare."`. Donne en variante toute autre réponse juste (`"ho mangiato|mangiai"` si les deux vont).
  - `["o", phrase française, sa traduction italienne de 3 à 10 mots]` — mots séparés par des espaces, ponctuation collée, PAS de `|`.
    C'est aussi l'exercice de traduction libre de l'app : la traduction doit être la plus naturelle possible.
  - `["p", [[italien, français] × 5]]` — exactement 5 paires.
  - Pas de balise HTML dans les exercices. Explications : une phrase nette, en français, qui donne la règle (jamais d'hésitation).
- `dlg` : 6 à 9 répliques `[prénom, réplique en italien, traduction française]`. Prénoms italiens courants (Giulia, Marco, Chiara,
  Luca, Sara, Matteo, Elena, Paolo, Anna, Davide, Francesca, Andrea (homme), Nonna Rosa…) ; le prénom indique le genre (la voix en dépend).
  Le dialogue réemploie le point du jour et le vocabulaire, dans une situation concrète de la vie en Italie, dans une ville précise.
- `dq` : 3 questions `["m", question en français sur le dialogue, [bonne, 3 distracteurs], explication citant la réplique]`.
- `scenario` : `{"title": titre français, "role": description EN ITALIEN du personnage joué par Claude (qui il est, où, comment il parle),
  "goal": ce que l'élève doit faire, en français, "focus": le point de langue, en français, "open": première réplique du personnage, en italien}`.

## Règles de langue (essentielles)

- Italien standard, naturel, tel qu'on le parle aujourd'hui : tutoiement par défaut, *Lei* de politesse quand la situation le demande.
  Passé simple (passato remoto) seulement là où le programme le prévoit.
- Orthographe irréprochable : accents graves et aigus (è / é, perché, più, già, città, può, sì, lì, là, né… né), apostrophes
  (l'amico, un'amica, dov'è, c'è, quest'anno), doubles consonnes, élisions et articles (lo studente, gli amici, l'uovo / le uova),
  accord du participe passé avec *essere* et avec les pronoms *lo, la, li, le*. Majuscule accentuée : È.
- Grammaire : n'emploie que ce qui a été vu dans les leçons précédentes du programme (lis leurs `g` et `b`, leçons embarquées comprises)
  plus le point du jour. Une forme pas encore vue mais indispensable se donne comme expression toute faite, et c'est dit.
  Réemploie beaucoup le vocabulaire déjà vu.
- À partir du B2, les écrans d'explication restent en français mais les phrases, dialogues et consignes de jeu de rôle sont plus longs et
  plus riches (registre, nuances, connecteurs) ; au C1, les exemples montrent de vraies nuances de sens et de registre.
- Textes d'auteurs : uniquement du domaine public (auteur mort avant 1955), une ou deux phrases au plus, avec le nom de l'auteur.
- Sujets du quotidien, du travail, de la culture ; aucun sujet politique clivant. Pas de paroles de chansons, pas de marques.
- Le français est soigné (accents, ponctuation française : espace avant ; : ! ?).

## Vérifier

Écris chaque fichier avec un petit script Python (`json.dump(doc, f, ensure_ascii=False, indent=2)` où `doc["json"] = json.dumps(lecon, ensure_ascii=False)`),
puis lance `node tests/check-it.mjs --redac <id> <id> …` depuis le dossier du dépôt. Corrige jusqu'à 0 erreur. Relis ensuite chaque leçon une fois en entier
en ne regardant QUE l'italien : accents, accords, conjugaisons, prépositions articulées, naturel des phrases, et que chaque exercice n'a qu'une seule bonne réponse.
Ne touche à aucun autre fichier du dépôt, ne lance pas git.
