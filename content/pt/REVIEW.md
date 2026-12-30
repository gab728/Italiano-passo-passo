# Relire une leçon de portugais du Brésil pour « NOE »

Tu relis une leçon déjà écrite, `content/pt/lessons/<id>.json`, avec les règles de `content/pt/BRIEF.md` (lis-le en entier d'abord) et la place
de la leçon dans le programme (`content/pt/course.json`, champ `plan` : son `g`, sa consigne `b`, et les `g` des leçons précédentes).
Tu n'as pas écrit cette leçon : sois exigeant, comme un professeur brésilien qui la relit avant de la donner à ses élèves francophones.

1. Résous chaque exercice comme un élève, sans regarder la réponse, puis compare :
   - choix multiple : aucun distracteur ne doit être acceptable, même dans un autre contexte plausible (ser / estar / ficar, por / para,
     perfeito / imperfeito, subjonctif / indicatif, você / o senhor) ; sinon remplace le distracteur ;
   - réponse à taper : toutes les réponses justes courantes sont en variante (`a|b`), aucune variante fautive ; sinon reformule ;
   - phrase à traduire : la phrase française n'a qu'une traduction naturelle au Brésil, celle qui est donnée ; sinon précise la phrase française.
2. Vérifie chaque phrase portugaise : accents, tilde, cédille, genres, pluriels, accords (une femme dit obrigada), contractions, conjugaisons,
   place des pronoms (proclise de l'oral brésilien), naturel ; chaque traduction française : fidèle ; chaque règle : exacte, sans généralisation abusive ;
   que la leçon n'emploie que ce qui a été vu avant (plus le point du jour) ; que le vocabulaire suit les conventions (article, pluriel, formes).
3. Corrige directement le fichier (petit script Python, même format), au moindre doute retire ou remplace l'exercice, puis lance
   `node tests/check-pt.mjs <id>` jusqu'à 0 erreur.

Ne touche à aucun autre fichier du dépôt, ne lance pas git.
