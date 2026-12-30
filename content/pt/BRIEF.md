# Écrire une leçon de portugais du Brésil pour « NOE »

L'app apprend le portugais du Brésil standard, tel qu'on le parle aujourd'hui à São Paulo et à Rio de Janeiro, à des francophones adultes (une adaptation pour les anglophones, les hispanophones et les germanophones sera faite à part ensuite : écris pour des francophones). Chaque leçon du programme est un fichier
`content/pt/lessons/<id>.json`. Le programme complet (titres `t`, point de langue `g`, consignes `b` de chaque leçon)
est dans `content/pt/course.json`, champ `plan` (une chaîne JSON), et le champ `guide` donne les règles du cours.
Les autres cours ont la même structure : lis d'abord `content/it/lessons/it-u02-l3.json` (italien), `content/es/lessons/es-u02-l2.json` (espagnol)
et `content/de/lessons/de-u01-l1.json` (allemand) comme modèles de format, de longueur et de ton (en remplaçant la langue par le portugais du Brésil).

## Format du fichier

```json
{"by": "claude", "course": "pt", "created": "2026-12-28", "level": "<voir plus bas>", "order": <10 × position dans le programme>,
 "status": "published", "title": "<exactement le titre t du programme>", "topic": "<le point g du programme>",
 "why": "<2 phrases en français : ce que la leçon apporte, où elle se place dans le parcours>",
 "json": "<la leçon elle-même, en chaîne JSON (json.dumps de l'objet ci-dessous)>"}
```

Niveaux (`level`) : base → « Bases (A1 → A2) », a2 → « A2 », b1 → « B1 », b2 → « B2 », c1 → « C1 ». `order` : la position de la leçon dans tout le programme
(1re leçon = 10, 2e = 20…) ; calcule-la en parcourant le plan.

L'objet leçon :
- `lessons` : 2 ou 3 écrans HTML, chacun commence par `<h2>`. Balises permises : h2 h3 p em b div span table tr th td ul li br.
  Classes permises seulement : `scroll` (tout tableau est dans `<div class="scroll"><table>…</table></div>`), `ex`
  (exemple : `<div class="ex"><em>frase em português</em><span>traduction française</span></div>`), `tip` (`<p class="tip">astuce</p>`).
  Tout mot ou phrase portugais cité dans le texte français est en `<em>…</em>`, et rien d'autre ne l'est. Explique par contraste avec le français : où c'est pareil,
  où un francophone se trompe. Ton chaleureux et clair, tutoiement. Des tableaux de conjugaison complets quand la leçon porte sur un verbe ou un temps,
  avec les personnes du Brésil : eu, você / ele / ela / a gente, nós, vocês / eles / elas (tu et vós seulement en remarque, hors du tableau quand c'est utile) ;
  affirmation, négation, question. Des tableaux complets aussi pour les articles et les contractions (o, a, os, as × em, de, a, por), les possessifs,
  les démonstratifs et les pronoms (oral et écrit). Pour la prononciation, donne une aide simple entre crochets à la française quand c'est utile :
  syllabe accentuée en majuscules, nasales avec un tilde (« não [NÃ-ou] », « mãe [MÃ-ï] »), « cidade [ssi-DA-dji] », « leite [LÉÏ-tchi] », « Rio [HI-ou] »,
  « Brasil [bra-ZIOU] », « obrigado [o-bri-GA-dou] » ; « é » des crochets = é fermé, « è » = è ouvert ; pour le o accentué, toujours « ô » = o fermé et « ó » = o ouvert (« avô [a-VÔ] », « avó [a-VÓ] », « acordo [a-KÔR-dou] » le nom, « acordo [a-KÓR-dou] » le verbe), jamais un o nu quand les deux existent ; jamais d'alphabet phonétique seul. Écrans riches comme dans les modèles.
- `vocab` : 14 à 20 paires `["portugais", "traduction française"]`, avec ces conventions, à respecter partout :
  - noms TOUJOURS avec leur article défini : `"o ônibus"`, `"a viagem"`, `"o dia"` (l'article montre le genre, souvent différent du français) ;
    le pluriel entre parenthèses quand il n'est pas le simple ajout de -s ou -es : tous les noms en -ão (`"a mão (pl. as mãos)"`, `"o pão (pl. os pães)"`,
    `"a lição (pl. as lições)"`), les noms en -l (`"o hotel (pl. os hotéis)"`) et les pluriels irréguliers ou à risque ;
    `"os pais (pl.)"` pour un nom employé au pluriel avec un sens propre ; métiers et nationalités aux deux genres : `"o professor / a professora"`,
    `"o médico / a médica"`, `"francês / francesa"` ;
  - adjectifs au masculin / féminin quand ils diffèrent (`"cansado / cansada"`, `"alemão / alemã"`), sinon une seule forme (`"grande"`, `"legal"`) ;
  - verbes à l'infinitif, avec les formes utiles à ce stade : irrégularité du présent `"fazer (eu faço)"`, `"pedir (eu peço)"`, verbe à préposition
    `"gostar de"`, `"precisar de"`, verbe pronominal `"lembrar-se de"` ; quand la leçon porte sur un temps, la forme irrégulière de eu à ce temps :
    perfeito `"fazer – fiz"`, `"ir – fui"`, imperfeito `"ser – era"`, futur `"dizer – direi"`, subjonctif `"ter – tenha"`, participe `"escrever – escrito"` ;
  - expressions telles quelles (`"Eu queria…"`, `"estar com fome"`).
  - le premier élément ne contient QUE du portugais : toute remarque en français (« sans article », « + infinitif », « invariable », « fém. ») va dans la traduction (`["acabar de", "venir de (+ infinitif)"]`).
- `ex` : 18 à 24 exercices, du plus facile au plus difficile, au moins 6 « m », 6 « f », 3 « o », 1 « p » :
  - `["m", question, [bonne réponse, distracteur, distracteur, distracteur], explication]` — la bonne réponse est TOUJOURS la première ;
    4 réponses distinctes ; aucun distracteur ne doit pouvoir être juste (attention à ser / estar / ficar, por / para, perfeito / imperfeito,
    subjonctif / indicatif, où deux réponses sont parfois correctes selon le sens).
    La question est en français, ou une phrase portugaise avec UN seul trou `___` (alors les choix sont des mots portugais). Option : un 5e élément = consigne en français.
  - `["f", phrase portugaise avec UN SEUL ___, "réponse|variante", explication]` — réponse de 1 à 3 mots, sans virgule.
    Un verbe à conjuguer se donne entre parenthèses à l'infinitif, avec la personne si elle n'est pas évidente :
    `"Amanhã a gente ___ (ir) à praia."` → `"vai"` ; `"Ontem ___ (fazer, eu) um bolo."` → `"fiz"`. Une contraction se demande avec un indice clair
    (`"Moro ___ (em + o) centro."` → `"no"`). Dans les réponses « f », mets en variante TOUTE autre réponse juste (`"gostaria|queria"` quand les deux vont,
    `"num|em um"`, `"Eu te ligo|Te ligo"`, deux temps ou deux verbes possibles…) ; jamais de variante fautive : pas de mot sans son accent ou sa cédille
    (`voce`, `esta` pour `está`, `nao`), pas de contraction défaite (`em o`, `de a`), pas de formes orales réduites (`tô`, `tá`, `pra`, `pro`, `cê`)
    sauf dans les leçons qui les étudient (u22, u25).
  - `["o", phrase française, sa traduction portugaise de 3 à 10 mots]` — mots séparés par des espaces, ponctuation collée, PAS de `|`.
    C'est aussi l'exercice de traduction libre de l'app : la traduction doit être la plus naturelle possible au Brésil (proclise orale : `Me liga amanhã.`).
    « tu » → `você` ; « on » → `a gente` ; « nous » → `nós` ; si la phrase française permet `você` et `o senhor / a senhora`, précise le registre
    dans la phrase française (« Tu viens ? » / « Vous venez, Madame ? »).
  - `["p", [[portugais, français] × 5]]` — exactement 5 paires.
  - Pas de balise HTML dans les exercices. Explications : une phrase nette, en français, qui donne la règle (jamais d'hésitation).
- `dlg` : 6 à 9 répliques `[prénom, réplique en portugais, traduction française]`. Prénoms brésiliens courants dont le genre est sans ambiguïté (Ana, Juliana, Camila,
  Fernanda, Mariana, Beatriz, Larissa, Letícia, Patrícia ; Lucas, Pedro, Rafael, Gabriel, Bruno, Thiago, Felipe, Gustavo, Rodrigo ; Dona Lúcia, Seu Antônio,
  Vó Teresa, Vô Antônio…) ; le prénom indique le genre (la voix en dépend) : évite Darci, Juraci, Elis, Alex, Dani, Cris, Rafa et les diminutifs ambigus.
  Le dialogue réemploie le point du jour et le vocabulaire, dans une situation concrète de la vie au Brésil, dans une ville précise (São Paulo, Rio de Janeiro,
  Salvador, Belo Horizonte, Recife, Florianópolis, Curitiba, Porto Alegre, Brasília, Manaus, Fortaleza, Belém… ; Lisbonne ou Porto seulement si le programme le demande).
  Você entre amis, en famille, entre collègues ; o senhor / a senhora avec une personne âgée ou dans un cadre formel ; sans changement en cours de dialogue.
  Accords selon le personnage : une femme dit `obrigada`, `cansada`, `Estou pronta`.
- `dq` : 3 questions `["m", question en français sur le dialogue, [bonne, 3 distracteurs], explication citant la réplique]`.
- `scenario` : `{"title": titre français, "role": description EN PORTUGAIS du personnage joué par Claude (qui il est, où, comment il parle, s'il emploie você ou o senhor / a senhora avec l'élève ; l'élève y est toujours « a pessoa » ou « o/a estudante », jamais « ele » ni « ela », car on ne connaît pas son genre),
  "goal": ce que l'élève doit faire, en français, "focus": le point de langue, en français, "open": première réplique du personnage, en portugais}`.

## Règles de langue (essentielles)

- Portugais du Brésil standard, naturel, tel qu'on le parle aujourd'hui : orthographe de l'Accord orthographique de 1990 (plus de tréma : cinquenta, linguiça, frequente ;
  sans accent : ideia, assembleia, heroico, voo, enjoo, veem, leem, creem, para (verbe) ; avec accent : pôde, pôr, têm, vêm, ônibus, metrô ; mois et jours en minuscule).
  Une remarque sur le portugais du Portugal est la bienvenue quand elle aide (o comboio, o autocarro, o pequeno-almoço, o telemóvel, tu + 2e personne, enclise, estar a + infinitif),
  jamais dans les réponses attendues.
- Accents écrits, tilde et cédille obligatoires et exacts, y compris dans les exercices et les réponses : vérifie é / e, está / esta, você, também, até, já, só, avó / avô,
  pôde / pode, pôr / por, têm / tem, vêm / vem, país / pais, nós, vocês, irmã, manhã, lição / lições, açúcar, próximo, médico, música, fácil, difícil, número.
- Você, a gente, o senhor et a senhora se conjuguent à la 3e personne du singulier (você fala, a gente vai — jamais « a gente vamos ») ; vocês à la 3e du pluriel.
- Contractions obligatoires : no, na, nos, nas, do, da, dos, das, ao, à, aos, às, pelo, pela, nesse, desse, naquele, dele, dela ; em um / num, em uma / numa.
  Articles des noms de lieu exacts (no Brasil, em Portugal, em São Paulo, no Rio, na Bahia).
- Ser / estar / ficar exacts : ser pour l'identité et les caractéristiques, estar pour l'état et le lieu d'une personne, ficar pour le lieu fixe d'un bâtiment ou d'une ville,
  pour rester et pour devenir ; estar com fome, com frio, com pressa.
- Proclise brésilienne à l'oral, dans les dialogues et les réponses : Me chama, Te ligo amanhã, Vou te mostrar, Eu me levanto ; te pour você en complément ;
  à l'oral, ele / ela après le verbe ou omission du complément connu (Comprei.), à l'écrit o, a, lhe. L'enclise et la mésoclise n'apparaissent que dans les leçons sur la langue écrite.
- Possessif de la 3e personne : dele, dela, deles (o carro dele) ; seu / sua pour você.
- Temps exacts : perfeito pour l'événement passé (jamais « tenho feito » pour « j'ai fait ») ; imperfeito pour l'habitude et le décor ; ir + infinitif pour le futur de l'oral ;
  futur du subjonctif après se et quando pour l'avenir (Se você for…, Quando eu chegar…) ; infinitif personnel (para eu fazer, para vocês saírem, jamais « para mim fazer »).
- Pièges des francophones à expliquer : genre différent du français (a viagem, o mar), pedir / perguntar, saber / poder, gostar de, os pais ≠ os parentes, quinze para as nove,
  segunda-feira = lundi, mais / mas, ainda, daqui a, faux amis (esquisito, puxar, borracha, polvo, pasta, propina, data, assistir, apelido, cadeira, acordar, educado, esperto,
  a academia, a novela…), voyelles nasales, t / d devant [i], r aspiré, -l final [ou], -e final [i], -o final [ou], voyelles ouvertes et fermées.
- Grammaire : n'emploie que ce qui a été vu dans les leçons précédentes du programme (lis leurs `g` et `b`) plus le point du jour.
  Une forme pas encore vue mais indispensable se donne comme expression toute faite, et c'est dit. Réemploie beaucoup le vocabulaire déjà vu.
- Sujets du quotidien ; aucun sujet politique clivant. Pas de paroles de chansons, pas de marques.
- Le français est soigné (accents, ponctuation française : espace avant ; : ! ?). Le portugais suit la ponctuation portugaise (pas d'espace avant ! ? : ;,
  guillemets “ ” s'il en faut, tiret — pour le dialogue dans un récit).

## Vérifier

Écris chaque fichier avec un petit script Python (`json.dump(doc, f, ensure_ascii=False, indent=2)` où `doc["json"] = json.dumps(lecon, ensure_ascii=False)`),
puis lance `node tests/check-pt.mjs <id> <id> …` depuis le dossier du dépôt. Corrige jusqu'à 0 erreur.
Relis ensuite chaque leçon une fois en entier en ne regardant QUE le portugais : accents, tilde et cédille, genres, pluriels (-ões, -ães, -ãos), accords,
contractions, conjugaisons, ser / estar / ficar, place des pronoms, cohérence você / o senhor, naturel brésilien des phrases, et que chaque exercice n'a
qu'une seule bonne réponse (ou que toutes les bonnes réponses sont en variante).
Ne touche à aucun autre fichier du dépôt, ne lance pas git.
