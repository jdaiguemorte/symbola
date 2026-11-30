# ADR 0125 — Une PR jugée sur son écart avec `main`, mesuré sur la même machine

- Statut : accepté (lot 77 ; décisions D1 à D6 de Julien du 30/11/2026, Q52)
- Date : 2026-11-30
- Complète : [0078](0078-mesures-et-accessibilite.md) (mesures), [0114](0114-taches-periodiques-sans-visiter-chaque-organisation.md)
  et [0115](0115-une-lecture-par-affichage.md) (trois séries, médiane, seuil 300 ms),
  [0124](0124-ci-en-deux-vitesses.md) (mesures dans leur propre job, sur chaque PR). Ne les contredit
  pas : la méthode de mesure et le seuil de 300 ms restent ; seul change le juge d'une PR.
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
   même job (D1).** Le job des mesures construit l'app de `main` (le premier parent du commit de
   fusion de la PR) dans un dossier à part et la démarre sur le port 3100, sur la même base, avec les
   mêmes données et la même session. Chaque requête mesurée part aux deux serveurs, dans un ordre qui
   alterne (PR puis `main`, `main` puis PR…) : un ralentissement passager de la machine frappe les
   deux pareil. Chaque côté reçoit au moins trois passages de réchauffement avant les séries.
   Le calcul ne change pas : médiane des 95e centiles de trois séries, de chaque côté.
2. **La PR est refusée si elle est plus lente que `main` au-delà d'une tolérance (D2)** : 20 ms ou
   8 % de la valeur de `main`, le plus grand des deux. L'essai « `main` contre `main` » (§ Essai)
   vérifie que cette tolérance vaut au moins trois fois l'écart dû au hasard.
3. **Une PR au-dessus du seuil mais pas plus lente que `main` est signalée, pas refusée (D3)** : la
   machine est lente pour tout le monde. `main` reste jugé au seuil après la fusion.
4. **Le poids des pages des parcours P0 est un garde-fou bloquant (D4)** : les octets du HTML reçu
   pour chaque page, comparés à ceux de `main` reçus au même moment ; une page plus lourde de plus de
   5 Ko (5 120 octets) **ou** de plus de 2 % est refusée (la plus petite des deux limites : une page
   de 560 Ko qui grossit de 10 Ko est refusée). Hors des parcours P0 (mesures des paquets), une page
   plus lourde est signalée. Ce nombre ne dépend d'aucune machine.
5. **Sans référence, la valeur seule est jugée au seuil, comme avant** : sur `main` après la fusion,
   la nuit et à la demande ; pour une page de la PR absente de `main` (réponse autre que 200 du
   serveur de `main`) ; si l'app de `main` ne se construit pas ou ne démarre pas (schéma changé par la
   PR). Le tableau du job dit lequel de ces cas s'applique.
6. **Un seul juge** : `tools/ci-pipeline/jugement-mesures.mjs`, appelé par le tableau du job, qui
   sort en erreur si une mesure est refusée. Avec une référence, les tests de mesure relèvent et
   disent les valeurs sans les juger ; sans référence, ils jugent la valeur au seuil eux-mêmes, comme
   avant (et le tableau aussi).
7. **Le tableau du résumé** donne pour chaque mesure : PR, `main`, écart et tolérance, seuil et
   marge ; le poids de chaque page ; le modèle du processeur de la machine.
8. **Sans cache de l'app de `main` (D6)** : elle est compilée dans le job. Le cache de compilation de
   Next ne sert pas à un autre dossier (essai du 30/11/2026, en local : 72 s avec le cache copié,
   69 s sans, 46 s dans son dossier d'origine) ; elle est donc compilée à froid, sans ESLint (joué sur
   `main` par son propre job). Si le job dépasse 15 min, l'app compilée de `main` sera gardée en cache
   (variante de la spécification).
9. **Compter les lectures en base (D5) : plus tard**, dans un lot à part, réuni avec la lenteur de la
   vue « Moi » (`loadTodayItems`).

## Essai « `main` contre `main` » (D2)

Dix jobs des mesures lancés à la demande (`gh workflow run CI --ref <branche> -f essai=10 -f
reference=<commit de main>`), chacun sur sa machine, la même app des deux côtés (la branche du lot 77
ne change aucun fichier de l'app). Résultats : voir la PR du lot 77 et la section qui suit, écrite à
l'issue de l'essai.

## Ce qui reste hors d'atteinte

- **La lente dérive** : dix PR qui ajoutent chacune 5 ms, sous la tolérance. Le seuil de 300 ms,
  jugé sur `main` après chaque fusion et la nuit, reste là pour l'arrêter.
- **Une page de même poids mais plus lente à cause d'une seule lecture devenue lente** passe par
  l'écart, pas par le poids ; une lecture en double ou en boucle aussi (D5 la comptera plus tard).
- **Le réchauffement n'est pas tout à fait le même** : l'app de la PR est aussi réchauffée par le
  socle (2 à 3 min de parcours), celle de `main` par ses trois passages seulement. L'essai mesure ce
  biais ; il entre dans la tolérance.

## Conséquences

- Le job des mesures d'une PR s'allonge de la compilation de `main` (environ 3 à 4 min) et du double
  des requêtes mesurées (environ 2 min).
- Une PR qui change le schéma de façon que le code de `main` ne tourne plus est jugée comme avant
  (valeur seule).
- `ci.yml` gagne deux entrées à la demande (`essai`, `reference`) pour refaire l'essai quand la
  machine de CI ou la méthode change.
