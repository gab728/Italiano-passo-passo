# Écrire une leçon d'allemand pour « NOE »

L'app apprend l'allemand standard d'Allemagne (Hochdeutsch) à des francophones adultes (une adaptation pour les anglophones et les hispanophones sera faite à part ensuite : écris pour des francophones). Chaque leçon du programme est un fichier
`content/de/lessons/<id>.json`. Le programme complet (titres `t`, point de langue `g`, consignes `b` de chaque leçon)
est dans `content/de/course.json`, champ `plan` (une chaîne JSON), et le champ `guide` donne les règles du cours.
Le cours d'italien a la même structure : lis d'abord `content/it/lessons/it-u02-l3.json` et `content/it/lessons/it-u03-l3.json`
comme modèles de format, de longueur et de ton (en remplaçant l'italien par l'allemand). Regarde aussi `content/en/lessons/en-u02-l2.json` (cours d'anglais, même public).

## Format du fichier

```json
{"by": "claude", "course": "de", "created": "2026-12-28", "level": "<voir plus bas>", "order": <10 × position dans le programme>,
 "status": "published", "title": "<exactement le titre t du programme>", "topic": "<le point g du programme>",
 "why": "<2 phrases en français : ce que la leçon apporte, où elle se place dans le parcours>",
 "json": "<la leçon elle-même, en chaîne JSON (json.dumps de l'objet ci-dessous)>"}
```

Niveaux (`level`) : base → « Bases (A1 → A2) », a2 → « A2 », b1 → « B1 », b2 → « B2 », c1 → « C1 ». `order` : la position de la leçon dans tout le programme
(1re leçon = 10, 2e = 20…) ; calcule-la en parcourant le plan.

L'objet leçon :
- `lessons` : 2 ou 3 écrans HTML, chacun commence par `<h2>`. Balises permises : h2 h3 p em b div span table tr th td ul li br.
  Classes permises seulement : `scroll` (tout tableau est dans `<div class="scroll"><table>…</table></div>`), `ex`
  (exemple : `<div class="ex"><em>deutscher Satz</em><span>traduction française</span></div>`), `tip` (`<p class="tip">astuce</p>`).
  Tout mot ou phrase allemand cité dans le texte français est en `<em>…</em>`, et rien d'autre ne l'est. Explique par contraste avec le français : où c'est pareil,
  où un francophone se trompe. Ton chaleureux et clair, tutoiement. Des tableaux complets quand la leçon porte sur un verbe ou un temps
  (ich, du, er / sie / es, wir, ihr, sie / Sie ; affirmation, négation, question) et des tableaux de déclinaison complets quand elle porte sur un cas,
  un article, un pronom ou un adjectif (masculin, féminin, neutre, pluriel × nominatif, accusatif, datif, puis génitif quand il a été vu).
  Pour la prononciation, donne une aide simple entre crochets à la française quand c'est utile (« zwanzig [TSVAN-tsich] », « Lehrer [LÉ-ra] »),
  jamais d'alphabet phonétique seul. Écrans riches comme dans le modèle italien.
- `vocab` : 14 à 20 paires `["allemand", "traduction française"]`, avec ces conventions, à respecter partout :
  - noms TOUJOURS avec leur article et, pour tout nom dénombrable, leur pluriel complet entre parenthèses : `"der Bahnhof (pl. die Bahnhöfe)"`,
    `"das Zimmer (pl. die Zimmer)"`, `"die Straße (pl. die Straßen)"` ; sans pluriel pour un indénombrable ou un nom employé surtout au singulier
    (`"der Kaffee"`, `"das Obst"`, `"die Milch"`) ; `"die Eltern (pl.)"` pour un nom qui n'existe qu'au pluriel ;
    métiers et nationalités aux deux genres, sans pluriel : `"der Lehrer / die Lehrerin"`, `"der Franzose / die Französin"` ;
    masculins faibles, à partir de u13 : `"der Kollege (pl. die Kollegen)"` en le signalant dans la leçon ;
  - verbes à l'infinitif, avec les formes utiles à ce stade : changement de voyelle au présent `"fahren (du fährst)"`, `"lesen (du liest)"`,
    verbe séparable `"aufstehen (ich stehe auf)"`, verbe réfléchi `"sich freuen"`, verbe à cas ou à préposition fixe `"helfen + datif"`,
    `"warten auf + accusatif"` ; à partir du Perfekt (u07), l'auxiliaire et le participe `"fahren – ist gefahren"`, `"essen – hat gegessen"` ;
    à partir du Präteritum (u16), les trois formes `"fahren – fuhr – ist gefahren"` ;
  - adjectifs sans terminaison (`"groß"`, `"alt / neu"`), expressions telles quelles (`"Ich hätte gern…"`).
- `ex` : 18 à 24 exercices, du plus facile au plus difficile, au moins 6 « m », 6 « f », 3 « o », 1 « p » :
  - `["m", question, [bonne réponse, distracteur, distracteur, distracteur], explication]` — la bonne réponse est TOUJOURS la première ;
    4 réponses distinctes ; aucun distracteur ne doit pouvoir être juste (attention aux phrases où deux cas ou deux ordres de mots seraient corrects).
    La question est en français, ou une phrase allemande avec UN seul trou `___` (alors les choix sont des mots allemands). Option : un 5e élément = consigne en français.
  - `["f", phrase allemande avec UN SEUL ___, "réponse|variante", explication]` — réponse de 1 à 3 mots, sans virgule.
    Un verbe à conjuguer se donne entre parenthèses à l'infinitif, avec la personne si elle n'est pas évidente :
    `"Morgen ___ (fahren, wir) nach Berlin."`. Pour un verbe séparable, le trou ne contient que la partie conjuguée et la particule reste écrite à sa place :
    `"Der Zug ___ (abfahren) um acht Uhr ab."` → `"fährt"`. Un article ou une terminaison à décliner se demande avec un indice clair
    (`"Ich fahre mit ___ (der) Bus."` → `"dem"`). Dans les réponses « f », mets en variante TOUTE autre réponse juste
    (`"zum|zu dem"` seulement si les deux sont naturelles dans la phrase, `"Sie|du"` si le registre n'est pas fixé, deux ordres possibles, deux verbes possibles…) ;
    jamais de variante fautive : pas de `ss` pour `ß`, pas de `ae`, `oe`, `ue` pour `ä`, `ö`, `ü`, pas de nom sans majuscule.
  - `["o", phrase française, sa traduction allemande de 3 à 10 mots]` — mots séparés par des espaces, ponctuation collée, PAS de `|`.
    C'est aussi l'exercice de traduction libre de l'app : la traduction doit être la plus naturelle possible. Si la phrase française permet du et Sie,
    précise le registre dans la phrase française (« Tu viens ? » / « Vous venez, Madame ? »).
  - `["p", [[allemand, français] × 5]]` — exactement 5 paires.
  - Pas de balise HTML dans les exercices. Explications : une phrase nette, en français, qui donne la règle (jamais d'hésitation).
- `dlg` : 6 à 9 répliques `[prénom, réplique en allemand, traduction française]`. Prénoms allemands courants dont le genre est sans ambiguïté (Lena, Anna, Sophie,
  Marie, Laura, Julia, Hannah, Katrin, Sabine ; Jonas, Lukas, Felix, Paul, Leon, Tim, Max, Thomas, Michael ; Oma Helga, Opa Klaus…) ;
  le prénom indique le genre (la voix en dépend) : évite Kim, Luca, Alex, Robin, Toni, Sascha. Le dialogue réemploie le point du jour et le vocabulaire,
  dans une situation concrète de la vie en Allemagne, dans une ville précise (Berlin, Munich, Hambourg, Cologne, Francfort, Leipzig, Dresde, Stuttgart,
  Brême, Heidelberg… ; Vienne ou Zurich seulement si le programme le demande). Du ou Sie selon la relation entre les personnages, et sans changement en cours de dialogue
  (sauf si le passage au du est le sujet de la scène).
- `dq` : 3 questions `["m", question en français sur le dialogue, [bonne, 3 distracteurs], explication citant la réplique]`.
- `scenario` : `{"title": titre français, "role": description EN ALLEMAND du personnage joué par Claude (qui il est, où, comment il parle, s'il tutoie ou vouvoie l'élève),
  "goal": ce que l'élève doit faire, en français, "focus": le point de langue, en français, "open": première réplique du personnage, en allemand}`.

## Règles de langue (essentielles)

- Allemand standard d'Allemagne, naturel, tel qu'on le parle aujourd'hui : orthographe réformée (dass, muss, Fluss, Straße, heißen, ein bisschen ;
  ß après voyelle longue ou diphtongue, ss après voyelle courte). Une remarque sur l'Autriche ou la Suisse est la bienvenue quand elle aide
  (Jänner, Grüß Gott, Grüezi, Velo, ss suisse à la place de ß), jamais dans les réponses attendues.
- Majuscule à TOUS les noms, y compris dans les exercices et les réponses, aux formes de politesse Sie, Ihnen, Ihr, et aux adjectifs employés comme noms
  (etwas Neues) ; minuscule à ich, aux pronoms du / dich / dein, aux adjectifs de nationalité (französisch) ; les langues prennent une majuscule comme noms (Deutsch, auf Deutsch).
- Umlaut obligatoires et exacts (ä, ö, ü), jamais remplacés par ae, oe, ue ; ß à sa place.
- Cas et terminaisons exacts : vérifie pour chaque article, possessif, pronom et adjectif le genre du nom, son nombre et le cas demandé par le verbe ou la préposition
  (accusatif après haben et es gibt, datif après mit, bei, zu…, Wo ? + datif / Wohin ? + accusatif, verbes au datif comme helfen, gefallen) ;
  pluriels exacts (die Äpfel, die Zimmer, die Kinder) et -n du datif pluriel (mit den Kindern).
- Ordre des mots exact : verbe conjugué en 2e position avec inversion du sujet quand la phrase commence par un autre élément ; particule séparable, infinitif
  et participe à la fin ; verbe conjugué à la fin des subordonnées (weil, dass, wenn, ob, relatives) ; place de nicht. Virgule obligatoire avant toute subordonnée.
- Du et Sie employés correctement et de façon cohérente : du entre amis, en famille, avec les enfants et entre jeunes ; Sie au travail, avec les inconnus et dans les commerces.
- Pièges des francophones à expliquer : genre des noms différent du français (appris avec l'article), les cas, zu / nach / bei / in pour « à » et « chez »,
  nicht müssen / nicht dürfen, kein ou nicht, als / wenn / wann, ob pour le « si » interrogatif, gern pour « aimer faire », l'âge avec sein, verbes au datif,
  verbes à préposition fixe, faux amis (also, der Chef, das Gymnasium, die Note, das Rezept, der Termin, die Marmelade…), ich-Laut / ach-Laut, ü / ö, ei / ie,
  voyelles longues et courtes, accent tonique, -er final et -e final prononcé.
- Grammaire : n'emploie que ce qui a été vu dans les leçons précédentes du programme (lis leurs `g` et `b`) plus le point du jour.
  Une forme pas encore vue mais indispensable se donne comme expression toute faite, et c'est dit. Réemploie beaucoup le vocabulaire déjà vu.
- Sujets du quotidien ; aucun sujet politique clivant. Pas de paroles de chansons, pas de marques.
- Le français est soigné (accents, ponctuation française : espace avant ; : ! ?). L'allemand suit la ponctuation allemande (pas d'espace avant ! ? :,
  guillemets „ “ s'il en faut).

## Vérifier

Écris chaque fichier avec un petit script Python (`json.dump(doc, f, ensure_ascii=False, indent=2)` où `doc["json"] = json.dumps(lecon, ensure_ascii=False)`),
puis lance `node tests/check-de.mjs <id> <id> …` depuis le dossier du dépôt (script de vérification sur le modèle de `tests/check-en.mjs`). Corrige jusqu'à 0 erreur.
Relis ensuite chaque leçon une fois en entier en ne regardant QUE l'allemand : majuscules des noms, Umlaut et ß, genres, pluriels, cas, terminaisons d'adjectifs,
conjugaisons, place du verbe, naturel des phrases, cohérence du / Sie, et que chaque exercice n'a qu'une seule bonne réponse (ou que toutes les bonnes réponses sont en variante).
Ne touche à aucun autre fichier du dépôt, ne lance pas git.
