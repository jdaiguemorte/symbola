# ADR 0126 — Une PR jugée sur son écart avec `main`, mesuré sur la même machine

- Statut : accepté (lot 77 ; décisions D1 à D6 de Julien du 30/11/2026, Q52)
- Date : 2026-11-30
- Complète : [0078](0078-mesures-et-accessibilite.md) (mesures), [0114](0114-taches-periodiques-sans-visiter-chaque-organisation.md)
  et [0115](0115-une-lecture-par-affichage.md) (trois séries, médiane, seuil 300 ms),
  [0124](0124-ci-en-deux-vitesses.md) (mesures dans leur propre job, sur chaque PR). Ne les contredit
  pas : la mesure NFR-02 (médiane des 95e centiles de trois séries) et le seuil de 300 ms restent ;
  seul change le juge d'une PR.
- Exigences : NFR-02 (95 % des requêtes des parcours P0 en moins de 300 ms ; recherche en moins de
  500 ms), HUB-12, ARC-20. Spécification : [lot 77](../lots/lot-77-mesure-stable.md).

## Contexte

La mesure NFR-02 décide de la fusion des paquets. Sur `main`, sans changement du serveur, elle allait
de 179 à 290 ms (16 passages du 28 au 30/11/2026, moyenne 239, écart type 36) : toutes les mesures
montent et descendent ensemble (corrélation de 0,84 entre la mesure P0 et celles des paquets), alors
que, sur une même machine, trois séries ou trois reprises restent à moins de 25 ms l'une de l'autre.
Le bruit vient de la machine que GitHub prête, pas du code : un paquet sain pouvait être refusé (PR
#238 : 302 à 315 ms sur une machine, 262 sur une autre), et un paquet qui alourdit les pages pouvait
passer sur une machine rapide.

## Décision

1. **Sur une PR, l'app de `main` est mesurée à côté de celle de la PR, sur la même machine, dans le
   même job (D1).** La référence est le premier parent du commit de fusion de la PR (le `main` contre
   lequel la PR est fusionnée). Deux serveurs **neufs** sont mesurés côte à côte : l'app de `main`
   (port 3100, dans un dossier à part avec ses propres sources et dépendances) et une seconde app de
   la PR (port 3300). Le serveur des parcours (port 3000) garde le socle, les connexions et les
   tâches de fond (il tient le verrou des tâches périodiques, pris avant que les deux autres
   démarrent) ; les trois partagent la base, les données et la session. Les deux serveurs mesurés
   reçoivent les mêmes requêtes, en alternance (PR puis `main`, `main` puis PR…), après le même
   réchauffement (cinq passages ; un pour la recherche, limitée à 120 requêtes par minute et par
   compte, et cadencée sous 100 par minute, attentes hors chronomètre).
2. **L'écart jugé est celui des paires de requêtes.** Pour chaque page, l'écart est la médiane des
   écarts requête par requête (PR moins `main`, chaque paire envoyée l'une après l'autre) ; l'écart
   d'une mesure est celui de sa page la plus ralentie, nommée dans le tableau. Un ralentissement d'une
   seule page P0 reste donc vu. Les médianes des 95e centiles (la mesure NFR-02) sont toujours
   relevées et affichées des deux côtés.
3. **La PR est refusée si cet écart dépasse 20 ms ou 8 % de la valeur de `main`, le plus grand des
   deux (D2).** L'essai « `main` contre `main` » (§ Essais) montre que cette tolérance vaut au moins
   trois fois l'écart dû au hasard pour chaque mesure : elle est gardée.
4. **Une PR au-dessus du seuil mais pas plus lente que `main` est signalée (⚠️), pas refusée (D3)** :
   la machine est lente pour tout le monde. `main` reste jugé au seuil après la fusion.
5. **Le poids des pages des parcours P0 est un garde-fou bloquant (D4)** : les octets du HTML reçu
   pour chaque page, comparés à ceux de `main` reçus au même moment ; une page plus lourde de plus de
   5 Ko (5 120 octets) **ou** de plus de 2 % est refusée (la plus petite des deux limites : une page
   de 560 Ko qui grossit de 10 Ko est refusée). Hors des parcours P0 (mesures des paquets), une page
   plus lourde est signalée. Aux essais, à app égale, l'écart de poids est resté entre −300 et
   +428 octets.
6. **Sans référence, la valeur seule est jugée au seuil, comme avant** : sur `main` après la fusion,
   la nuit et à la demande ; pour une page de la PR absente de `main` (réponse autre que 200) ; si
   l'app de `main` ne se prépare pas ou ne démarre pas (schéma changé par la PR). Le tableau dit
   lequel de ces cas s'applique.
7. **Un seul juge** : `tools/ci-pipeline/jugement-mesures.mjs`, appelé par le tableau du job, qui
   sort en erreur si une mesure est refusée. Avec une référence, les tests de mesure relèvent et
   disent les valeurs sans les juger ; sans référence, ils jugent la valeur au seuil eux-mêmes, comme
   avant (et le tableau aussi).
8. **Le tableau du résumé** donne pour chaque mesure : les 95e centiles de la PR et de `main`, l'écart
   jugé et sa page, la tolérance, le seuil et la marge ; le poids de chaque page ; le modèle du
   processeur de la machine.
9. **L'app compilée de `main` est gardée en cache (D6, variante retenue après l'essai).** Sans cache,
   le job des mesures d'une PR a pris 20 min 30 au premier passage de la PR #242, puis 13 min 53 à
   23 min 17 sur les vingt jobs des deux premiers essais (18,7 et 19,1 min en moyenne), au-delà des
   15 min de D6 ; la compilation de `main` y prenait 3 à 5 min. Le job des mesures de `main` garde
   donc, pour chacun de ses commits, son app compilée (sans le cache de compilation ni la sortie
   autonome : 157 Mo) ; celui d'une PR la reprend **par le commit exact** de la référence (aucun
   repli sur un autre commit : une app de `main` périmée ne peut pas servir) et la fait tourner
   depuis le dossier de la référence (vérifié en local, puis en CI). Sans elle (cache pas encore écrit,
   commit demandé à la main), l'app de `main` est compilée dans le job, sans ESLint et sans le cache
   de compilation, qui ne sert pas à un autre dossier (essai local : 72 s avec lui, 69 s sans, 46 s
   dans son dossier d'origine). Avec le cache, les dix jobs du troisième essai ont pris 12 min 15 à
   16 min 17 (13,9 min en moyenne).
10. **Compter les lectures en base (D5) : plus tard**, dans un lot à part, réuni avec la lenteur de
    la vue « Moi » (`loadTodayItems`).

## Essais « `main` contre `main` » (D2)

Dix jobs des mesures lancés à la demande (`gh workflow run CI --ref <branche> -f essai=10 -f
reference=<commit>`), chacun sur sa machine (AMD EPYC 7763, 9V74, 9V45, Intel Xeon 6975P-C), la même
app des deux côtés : la branche du lot 77 ne change aucun fichier de l'app. Trois essais, chacun
corrigeant ce que le précédent a montré.

| Essai | Méthode | Écart des pages P0, à app égale | Jobs verts |
| --- | --- | --- | ---: |
| 1 | serveur des parcours contre `main` neuf, écart des 95e centiles | −8 à +63 ms ; carnet −41 à +87 | 2 sur 10 |
| 2 | idem, écart par paires | +1 à +22 ms ; tâches jusqu'à +22, évènements +27 | 8 sur 10 |
| 3 | deux serveurs neufs, écart par paires (méthode retenue) | 0 à +10 ms | 10 sur 10 |

- **Essai 1** : le serveur des parcours, seul à tenir le verrou des tâches de fond, les traitait
  pendant sa mesure (+63 ms sur un job) ; sur le carnet (10 requêtes par série), le 95e centile est
  presque le maximum, et son écart allait de −41 à +87 ms. La recherche répondait aussi 429 au
  premier lancement (limite par compte, commune aux deux serveurs), d'où sa cadence.
- **Essai 2** : l'écart par paires réduit le hasard, mais le serveur des parcours, chargé par le
  socle, restait plus lent qu'un serveur neuf sur les machines les plus lentes (biais de +9 ms en
  moyenne sur P0).
- **Essai 3** (méthode retenue), écarts par paires des dix jobs :

| Mesure | Écarts | Écart type | 3 × écart type |
| --- | --- | ---: | ---: |
| Pages des parcours P0 | 0 à +10 ms | 2,9 ms | 9 ms |
| Recherche (HUB-12) | +2 à +8 ms | 2,2 ms | 7 ms |
| « Tâches » avec 500 tâches (70d) | 0 à +18 ms | 6,1 ms | 18 ms |
| 200 évènements (71f) | +1 à +7 ms | 2,3 ms | 7 ms |
| Carnet de 510 fiches (73b) | −6 à +11 ms | 4,4 ms | 13 ms |

  La tolérance de 20 ms vaut au moins trois fois l'écart type pour chaque mesure, et aucun des
  50 écarts ne la dépasse. Sur les mêmes jobs, l'écart des 95e centiles allait de −57 à +59 ms :
  comparer les 95e centiles n'aurait rien jugé. Un léger biais demeure (+3,9 ms en moyenne, cause
  non établie), bien sous la tolérance.

## Hausse provoquée (critère 2 de la spécification)

Une branche jetable, jamais fusionnée, alourdit la page « Contacts » de 10 Ko et ralentit des pages
P0 ; mesurée contre la branche du lot :

- **Poids** : la page « Contacts » arrive plus lourde de 20,8 Ko (le texte ajouté est aussi dans les
  données envoyées au navigateur) ; la PR est refusée par le poids, sur deux machines.
- **Une attente de 30 ms** ajoutée à la page « Budget » n'a rien changé à son temps de réponse,
  ni à la mesure : React calcule la page en parallèle de ses mises en page, qui lisent la base pendant
  plusieurs dizaines de millisecondes, et l'attente s'y recouvre. Ce n'était pas un ralentissement.
- **30 ms de calcul** (qui occupent le processeur) sur « Budget » et « Devis » : écarts de +37 et
  +31 ms sur ces deux pages, les sept autres pages P0 entre −3 et +2 ms ; la PR est refusée, page
  « Budget » nommée (et par le poids de « Contacts »).
- Un passage précédent, 30 ms de calcul sur « Budget » seule, sur une machine lente (AMD EPYC 7763),
  n'a rien vu : l'app de `main` y était, sur tout le passage, plus lente et instable (séries P0 à 369,
  350 et 288 ms contre 306, 311 et 300 pour la PR), de 36 à 85 ms selon les mesures ; cause non
  établie (voir ci-dessous).

## Ce qui reste hors d'atteinte

- **La lente dérive** : dix PR qui ajoutent chacune 5 ms, sous la tolérance. Le seuil de 300 ms,
  jugé sur `main` après chaque fusion et la nuit, reste là pour l'arrêter.
- **Un ralentissement rare**, sur une requête sur dix par exemple, ne déplace pas la médiane des
  écarts : il ne se voit que dans le 95e centile, affiché mais non jugé sur une PR, et jugé au seuil
  sur `main`.
- **Une lecture en double ou en boucle** qui ne coûte presque rien sur l'atelier fictif passe ; D5
  la comptera plus tard.
- **Un passage où l'un des deux serveurs mesurés est durablement plus lent** que l'autre fausse
  l'écart : vu une fois sur quatorze passages où les deux apps étaient identiques ou presque (côté
  `main` plus lent de 36 à 85 ms, sur une machine AMD EPYC 7763, cause non établie). Dans ce sens,
  une hausse de la PR passe (faux négatif), et le seuil de 300 ms sur `main` reste le filet ; dans
  l'autre, une PR saine serait refusée, et la relancer change de machine. Si cela revient, comparer
  aussi les deux serveurs à vide avant les séries (une page témoin) dira lequel est en cause.

## Conséquences

- Le job des mesures d'une PR démarre deux serveurs de plus et double les requêtes mesurées ; avec le
  cache de l'app de `main`, il dure environ 14 min (15 à 23 min sans).
- Le job des mesures de `main` écrit en plus l'app compilée (157 Mo par commit, dans les caches de
  GitHub, effacés au besoin du plus ancien au plus récent).
- Une PR qui change le schéma de façon que le code de `main` ne tourne plus est jugée comme avant
  (valeur seule).
- `ci.yml` gagne deux entrées à la demande (`essai`, `reference`) pour refaire l'essai quand la
  machine de CI ou la méthode change.
