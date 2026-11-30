# Lot 77 — Une mesure NFR-02 qui juge le code, pas la machine

- Origine : session d'orchestration du 30/11/2026, après l'échec de la mesure NFR-02 sur la PR #238
  (lot 74c) à 314 ms, puis sa réussite à 262 ms en relance, et une série de passages verts de `main`
  entre 179 et 290 ms pour un code presque identique.
- Périmètre : le job « mesures du temps de réponse » de la CI, le test de mesure
  (`apps/symbola/e2e/nfr-01-02-mesures.spec.ts`) et les mesures des paquets (70d, 71f, 73b), leur
  tableau (`tools/ci-pipeline/tableau-mesures.mjs`). **Aucun écran, aucun schéma, aucune migration.**
  **Le seuil de 300 ms ne change pas.**
- Exigences : NFR-02 (95 % des requêtes des parcours P0 en moins de 300 ms ; recherche en moins de
  500 ms), HUB-12, ARC-20 (tout est testé). Décisions de référence : ADR 0078 (mesures), 0114 et
  0115 (trois séries, médiane, seuil 300 ms), 0124 (mesures dans leur propre job, sur chaque PR).
- **Statut : spécification validée par Julien le 30/11/2026** (Q52 tranchée : les six propositions
  du § 7 retenues telles quelles). **Réalisé le 30/11/2026** (branche `lot-77-mesure-comparee`,
  [ADR 0126](../adr/0126-mesure-comparee-a-main.md)) ; résultats de l'essai au § 8. Le seuil de
  300 ms ne change pas.

## 1. Le problème, en une phrase

La mesure dit « ce code est-il assez rapide ? », mais sa réponse dépend surtout **de la machine que
GitHub prête ce jour-là** : un paquet sain peut être refusé, et un paquet qui alourdit les pages
peut passer, selon le tirage.

## 2. Ce que disent les chiffres

Relevé dans les journaux du job des mesures, sur les 16 derniers passages de `main` depuis le
lot 76 (28/11, 11 h, au 30/11, 6 h). Chaque valeur est la médiane de trois séries, comme le veut
l'ADR 0115. « P0 » = pages des parcours P0 ; « Tâches », « 200 év. », « Carnet » = mesures des
paquets 70d, 71f et 73b (même seuil de 300 ms).

| Commit de `main` | P0 (les 3 séries) | Tâches | 200 év. | Carnet |
| --- | ---: | ---: | ---: | ---: |
| c6a4ba9f (lot 76) | 243 (243, 256, 222) | 174 | 226 | 295 |
| a080409d | 214 (216, 185, 214) | 178 | 186 | 213 |
| cdde3294 | **304** puis 277 en reprise | 210 | 277 | 221 |
| 7e29fe4c | 194 (195, 185, 194) | 141 | 153 | 144 |
| 6b76bba4 | 272 (333, 270, 272) | 231 | 208 | 273 |
| a3ab60bb | 290 (290, 287, 295) | 196 | 240 | 234 |
| aabaa984 | 223 (222, 223, 223) | 165 | 170 | 179 |
| ace52bc3 | 257 (260, 257, 255) | 181 | 211 | 223 |
| 6d5a5562 | 276 (309, 276, 275) | 198 | 245 | 233 |
| bf68d422 | 227 (224, 227, 283) | 197 | 194 | 253 |
| c3dc7efa | 190 (210, 190, 188) | 110 | 153 | 123 |
| 59c9e4e2 | 282 (282, 269, 297) | 246 | 244 | 273 |
| baa34479 | **179** (183, 179, 168) | 117 | 140 | 141 |
| 1ae2b315 (fusion) | 218 (219, 211, 218) | 194 | 178 | 174 |
| 1ae2b315 (même commit, la nuit) | 215 (234, 215, 214) | 133 | 191 | 247 |
| 275d297a | 266 (219, 300, 266) | 165 | 180 | 167 |

Et la PR #238 (lot 74c), au fil de ses envois :

| Envoi de la PR #238 | P0 | Tâches | 200 év. | Carnet |
| --- | ---: | ---: | ---: | ---: |
| f615ad9c, 29/11 9 h 30 — échec, trois reprises sur la même machine | 302, 315, **314** | 200 | 231 | 205 |
| 4323cfaa, 30/11 | 293 | 221 | 258 | 245 |
| 5035af2c, 30/11 (allègement de 2,5 Ko par page) | **262** | 265 | 235 | 254 |

Ce qu'on en tire :

1. **Sur `main`, la mesure P0 va de 179 à 290 ms** (moyenne 239, écart type 36) pour des commits qui
   ne touchent presque pas au serveur. Deux commits voisins de 40 minutes donnent 190 puis 282 ms.
2. **Toutes les mesures montent et descendent ensemble** : corrélation de 0,84 entre la mesure P0 et
   la moyenne des trois mesures des paquets, qui portent sur d'autres pages. Quand la machine est
   lente, tout est lent.
3. **Sur une même machine, la mesure est stable** : les trois séries d'un passage sont le plus
   souvent à moins de 25 ms l'une de l'autre, et les trois reprises de la PR #238 sur la même
   machine ont donné 302, 315 et 314. Le bruit vient d'une machine à l'autre, pas d'une minute à
   l'autre.
4. **On ne sait donc pas dire si le lot 74c alourdissait les pages.** Ses 302 à 315 ms du 29/11
   tombaient pendant que `main` mesurait 179 à 218 ms : peut-être une vraie hausse (le paquet a
   d'ailleurs été allégé ensuite), peut-être une machine lente. La mesure actuelle ne permet pas de
   trancher, et c'est le défaut à corriger.
5. Une machine lente suffit à faire échouer `main` lui-même (cdde3294 : 304 ms au premier essai).

Le processeur de la machine n'est pas écrit dans les journaux : on ne peut pas encore relier une
mesure haute à un modèle de processeur.

## 3. Les pistes étudiées

Durées tirées du passage de `main` du 30/11 (275d297a) : job des mesures 12 min 30 s, dont
compilation 3 min 20, réchauffement par le socle 2 min 25, socle en ordinateur et mesures P0
3 min 25, mesures des paquets 55 s. Le dépôt est public : les minutes de CI ne sont pas facturées ;
le vrai coût est **l'attente du verdict de la PR** (cible de l'ADR 0124 : moins de 15 min) et la
file des machines (une vingtaine de jobs à la fois).

### Piste A — Mesurer `main` et la PR sur la même machine, dans le même job, et juger l'écart

**Principe.** Le job des mesures d'une PR démarre deux serveurs côte à côte : celui de la PR et
celui de `main` (la « référence »), sur la même base et avec les mêmes données. Le test envoie les
requêtes **en alternance** (PR, `main`, `main`, PR…), si bien qu'un ralentissement passager de la
machine frappe les deux pareil. Le verdict porte sur **l'écart** : la PR ne doit pas être plus lente
que `main` de plus d'une tolérance (§ 7, D2). C'est la méthode que les paquets 71d, 74b, 74c et 74g
ont déjà suivie à la main, en local (« mesure en alternance contre main »).

- **Coût** : environ 5 à 7 min de plus par PR (compiler `main` : 2 à 3 min avec le cache de
  compilation déjà écrit sur `main` ; réchauffer le second serveur : 1 à 2 min ; doubler les
  requêtes mesurées : 1 à 2 min). Le job passerait d'environ 12 min 30 à 18 min, et deviendrait le
  plus long de la voie rapide. **Variante moins chère** : `main` compile déjà son app à chaque
  fusion ; garder cette app compilée (cache de la CI, par commit) et la reprendre dans le job de la
  PR. Surcoût ramené à 2 à 4 min (environ 15 min pour le job).
- **Ce qu'elle détecte** : tout ralentissement du serveur apporté par la PR, quelle qu'en soit la
  cause (page plus lourde, lectures en trop, calcul lent, requête SQL sans index), à quelques
  millisecondes près, et quelle que soit la machine.
- **Ce qu'elle laisse passer** :
  - la **lente dérive** : dix PR qui ajoutent chacune 5 ms, sous la tolérance, font 50 ms. Le seuil
    absolu de 300 ms, jugé sur `main`, reste là pour l'arrêter (§ 4) ;
  - une PR qui **change le schéma** de façon que le code de `main` ne tourne plus sur la base de la
    PR : la comparaison est alors impossible ; le job le dit et revient au jugement d'aujourd'hui
    (valeur seule, 300 ms). Rare : les migrations ajoutent le plus souvent ;
  - une page **nouvelle** de la PR (absente de `main`) n'a pas de référence : elle est jugée à
    300 ms seule, comme aujourd'hui.

### Piste B — Étalonner la machine par une requête témoin

**Principe.** Avant les mesures, chronométrer un travail fixe qui ne dépend pas du code de la PR
(par exemple une page figée de l'app, ou une petite série de calculs et de lectures en base), puis
rapporter chaque mesure à ce témoin : « la page P0 vaut 1,24 témoin ».

- **Coût** : moins d'une minute.
- **Ce qu'on a vérifié sur les chiffres du § 2** : en prenant les mesures des paquets comme témoin
  de la mesure P0, la dispersion passe de 15 % à 12 % seulement. Chaque mesure a son propre bruit,
  et le témoin ne suit pas exactement le même goulot (processeur, disque, base) que les pages.
  Un bon témoin demanderait une étude à part, sans garantie.
- **Ce qu'elle détecte** : la même chose que la piste A, mais avec une erreur que l'on ne connaît
  pas d'avance.
- **Ce qu'elle laisse passer** : toute hausse plus petite que l'erreur du témoin ; et, si le témoin
  passe par le code de l'app, une hausse qui touche aussi le témoin serait « corrigée » donc
  masquée.
- **Avis** : utile comme **renseignement** dans le tableau (« machine rapide / lente »), pas comme
  juge.

### Piste C — Plus de séries (cinq ou sept au lieu de trois)

- **Coût** : 20 à 40 s.
- **Effet** : réduit le bruit *à l'intérieur* d'un passage, qui est déjà petit (§ 2, point 3). Ne
  change rien au bruit *d'une machine à l'autre*, qui est le vrai problème : les trois reprises de la
  PR #238 sur une même machine ont toutes échoué (302, 315, 314). **Ne résout pas le problème** ;
  peut accompagner la piste A.

### Piste D — Le poids des pages, en octets : un garde-fou qui ne dépend d'aucune machine

**Principe.** Pour chaque page des parcours P0 (et les pages des paquets), compter les octets du
HTML envoyé, avec les mêmes données. Ce nombre ne varie pas d'une machine à l'autre. C'est la
méthode des paquets 71d, 74b, 74c et 74g : ils ont trouvé, à chaque fois, des textes envoyés au
navigateur sans servir (4 à 11 Ko par page).

- **Coût** : quelques secondes (les pages sont déjà demandées par la mesure).
- **Ce qu'elle détecte** : une page qui grossit (textes, données ou listes envoyés en trop), la
  cause la plus fréquente des hausses relevées pendant les lots 70 à 74.
- **Ce qu'elle laisse passer** : une page de même poids mais plus lente à calculer (lectures en
  double, requête SQL lente, calcul coûteux). C'est un **complément** de la piste A, pas un
  remplaçant.
- **Comparé à quoi ?** Au poids de la même page sur `main` (dans le même job si la piste A est
  retenue, sinon au poids relevé par le dernier passage de `main`). Le contenu change un peu avec la
  date du jour : il faut une petite tolérance (§ 7, D4).

### Piste E — Compter les lectures en base par page

**Principe.** En mode test seulement, l'app compte les transactions et les lectures faites pour
afficher une page (c'est ainsi que l'ADR 0115 a trouvé 104 transactions et 142 lectures sur la
synthèse, dont 54 en double). Le nombre ne dépend pas de la machine.

- **Coût** : quelques secondes en CI ; un petit ajout dans `packages/db` (compteur actif en mode
  test seulement).
- **Ce qu'elle détecte** : les lectures en double ou en boucle (une lecture par ligne d'une liste).
- **Ce qu'elle laisse passer** : une seule lecture devenue lente (index manquant), le calcul en
  mémoire.
- **Avis** : bon second garde-fou, mais il touche le socle de l'app : à faire dans un second temps
  (§ 7, D5).

### Pistes écartées

- **Relever le seuil** : exclu (consigne, et NFR-02 reste l'exigence).
- **Rejouer la mesure jusqu'à ce qu'elle passe** : choisit la machine la plus rapide, donc laisse
  passer les PR lourdes ; c'est le défaut actuel en pire.
- **Machines de CI plus grosses ou réservées** (« larger runners ») : payantes, et elles ne
  garantissent pas le même processeur d'une fois à l'autre.
- **Une machine à nous (VPS)** : le VPS porte la production et le staging (ADR 0016) ; y faire
  tourner le code des PR d'un dépôt public serait un risque de sécurité.

## 4. Recommandation

**Retenir la piste A, avec le garde-fou du poids des pages (piste D), et garder le seuil absolu
sur `main`.**

1. **Sur une PR** : le job des mesures compare la PR à `main` sur la même machine, en alternance.
   La PR est refusée si une mesure est plus lente que `main` au-delà de la tolérance (D2), ou si une
   page P0 grossit au-delà de la tolérance de poids (D4). La valeur seule et le seuil de 300 ms
   restent affichés dans le tableau.
2. **Sur `main`** (après chaque fusion et la nuit) : rien ne change, la mesure est jugée à 300 ms
   comme aujourd'hui. C'est là que l'exigence NFR-02 est tenue, et que la lente dérive s'arrête.
3. **Le cas « la machine est lente pour tout le monde »** (PR à 305 ms, `main` à 303 ms sur la même
   machine) : la PR n'est pas plus lente que `main` ; le tableau l'écrit en avertissement au lieu de
   refuser (D3).
4. **Le tableau du résumé** donne pour chaque mesure : PR, `main`, écart, poids des pages, et le
   modèle de processeur de la machine (renseignement pour les relevés futurs).
5. **Avant de fixer la tolérance**, un essai « `main` contre `main` » (dix passages, la même app
   des deux côtés) mesure l'écart dû au seul hasard sur une même machine ; la tolérance vaut au moins
   trois fois cet écart (D2).
6. La variante « app de `main` gardée en cache » est à préférer si l'essai montre que le job dépasse
   15 min (D6).
7. Un **ADR** (numéro pris à la fusion, après 0124) écrit la nouvelle règle ; il complète les ADR
   0078, 0115 et 0124 sans les contredire.

Pourquoi pas la piste B seule : elle coûte moins, mais elle remplace un hasard connu par une
correction dont on ne connaît pas l'erreur. La piste A compare deux choses mesurées dans les mêmes
conditions : c'est la seule qui répond vraiment à « ce paquet ralentit-il l'app ? ».

## 5. Ce que le lot ferait (après validation)

Fichiers touchés, indicatifs :

| Fichier | Changement |
| --- | --- |
| `.github/workflows/ci.yml` | job des mesures sur une PR : compiler (ou reprendre) l'app de `main`, démarrer le serveur de référence sur un second port, le réchauffer, passer son adresse aux tests ; écrire le processeur au journal |
| `apps/symbola/e2e/nfr-01-02-mesures.spec.ts`, `lot-70d-…`, `lot-71f-…`, `lot-73b-…` | si une adresse de référence est donnée : requêtes en alternance, médiane de la PR et de la référence, écart ; poids de chaque page |
| `apps/symbola/e2e/mesure.ts` | une mesure porte aussi la valeur de référence, l'écart et le poids |
| `tools/ci-pipeline/tableau-mesures.mjs` (+ son test) | colonnes PR, `main`, écart, poids ; verdict selon la règle du § 4 |
| `docs/adr/0126-mesure-comparee-a-main.md` | la règle de jugement |
| `docs/lots/lot-77-mesure-stable.md` | résultats de l'essai `main` contre `main` et des premières PR |

Le serveur de `main` et celui de la PR partagent la base du job, les données de l'atelier des
mesures et la session de la titulaire (même nom de machine, même table des sessions). Seul le
serveur change ; le navigateur, les tests et les données sont les mêmes des deux côtés.

## 6. Critères de réussite

1. **Essai `main` contre `main`** (dix passages) : l'écart entre les deux côtés reste sous la
   tolérance retenue dans au moins 9 cas sur 10, alors que les valeurs seules varient comme au § 2.
2. **Hausse provoquée** : sur une branche d'essai qui ralentit une page P0 de 30 ms (attente
   ajoutée), la PR est refusée ; sur une branche qui grossit une page de 10 Ko, la PR est refusée par
   le poids.
3. **PR sans effet** (documentation seule) : verte sur trois passages de suite, quelles que soient
   les machines.
4. Le job des mesures d'une PR finit en **moins de 18 min** (variante sans cache) ou **moins de
   15 min** (variante avec cache).
5. Sur `main`, la mesure et son seuil de 300 ms ne changent pas.
6. Les tests de `tableau-mesures` couvrent : écart sous et au-dessus de la tolérance, machine lente
   des deux côtés, page sans référence, référence impossible à démarrer.

## 7. Décisions (Q52 dans `docs/QUESTIONS.md`, tranchée par Julien le 30/11/2026)

- **D1 — Le juge d'une PR.** Une PR est-elle jugée sur son **écart avec `main` mesuré sur la même
  machine** (piste A), le seuil de 300 ms restant le juge de `main` ? *Proposition : oui.* **Tranché (Julien, 30/11/2026) : oui.**
- **D2 — La tolérance de l'écart.** *Proposition : fixée après l'essai `main` contre `main`, à au
  moins trois fois l'écart dû au hasard ; en attendant, 20 ms ou 8 %, le plus grand des deux.* **Tranché (Julien, 30/11/2026) : retenu.**
- **D3 — La machine lente pour tous.** Si la PR dépasse 300 ms mais n'est pas plus lente que `main`
  sur la même machine : refus (comme aujourd'hui) ou simple avertissement ? *Proposition :
  avertissement ; `main` reste jugé à 300 ms après la fusion.* **Tranché (Julien, 30/11/2026) : signalée, pas
  refusée.**
- **D4 — Le poids des pages.** Le garde-fou du poids bloque-t-il la PR, ou avertit-il seulement ? Et
  à partir de quelle hausse ? *Proposition : bloquant au-delà de 5 Ko ou de 2 % de plus qu'à `main`
  sur une page P0.* **Tranché (Julien, 30/11/2026) : bloquant, 5 Ko ou 2 %.**
- **D5 — Compter les lectures en base (piste E).** Maintenant, dans ce lot, ou plus tard ?
  *Proposition : plus tard, dans un petit lot à part, si une hausse passe entre les mailles.* **Tranché (Julien, 30/11/2026) : plus tard, dans un lot à
  part, réuni avec la lenteur de la vue « Moi » (`loadTodayItems`).**
- **D6 — La durée.** Accepter un job des mesures d'environ 18 min sur les PR, ou garder l'app
  compilée de `main` en cache pour rester vers 15 min ? *Proposition : commencer sans cache (plus
  simple), passer au cache si l'essai dépasse 15 min.* **Tranché (Julien, 30/11/2026) : sans cache
  d'abord.**

## 8. Réalisation (30/11/2026)

Détail et chiffres : [ADR 0126](../adr/0126-mesure-comparee-a-main.md).

- **Juge** : `tools/ci-pipeline/jugement-mesures.mjs` (testé par `jugement-mesures.test.mjs`), appelé
  par `tableau-mesures.mjs`, qui rend le verdict du job des mesures (sortie en erreur si une mesure est
  refusée).
- **Mesure en alternance** : `apps/symbola/e2e/mesure.ts` (`measureServer`, `reportServerMeasure`),
  employée par `nfr-01-02-mesures.spec.ts` et les mesures des paquets 70d, 71f et 73b. Sans
  `E2E_REFERENCE_URL` (main, la nuit, en local), rien ne change : la valeur seule est jugée au seuil
  par le test.
- **CI** : sur une PR, le job des mesures prépare l'app de `main` (premier parent du commit de
  fusion) dans `$RUNNER_TEMP/reference`, reprise du cache écrit par `main` pour ce commit exact, ou
  compilée à défaut ; il démarre deux serveurs neufs mesurés côte à côte (`main` sur 3100, la PR sur
  3300), le serveur des parcours (3000) gardant le socle, les connexions et les tâches de fond. À la
  demande : `essai` (N jobs des mesures seuls) et `reference` (commit mesuré à côté).
- **Ce que les essais ont changé à la spécification** (trois essais « `main` contre `main` » de dix
  jobs) :
  - l'écart jugé n'est pas celui des médianes des 95e centiles, qui allait de −57 à +59 ms à app
    égale, mais, page par page, la médiane des écarts requête par requête, et la page la plus
    ralentie (0 à +18 ms à app égale) ;
  - les deux côtés mesurés sont deux serveurs neufs : le serveur des parcours, mesuré contre un
    serveur neuf, faussait l'écart de −68 à +63 ms ;
  - la recherche est cadencée sous sa limite de 120 requêtes par minute et par compte ;
  - D6 : sans cache, le job a pris 13 min 53 à 23 min 17 (vingt jobs) ; l'app de `main` est donc
    gardée en cache ; avec lui, 12 min 15 à 16 min 17 (dix jobs, 13,9 min en moyenne).
- **D2** : la tolérance de 20 ms ou 8 % est gardée ; elle vaut au moins trois fois l'écart type dû au
  hasard pour chaque mesure (au plus 6,1 ms) ; aucun des 50 écarts du dernier essai ne la dépasse
  (critère 1 : 10 jobs sur 10).
