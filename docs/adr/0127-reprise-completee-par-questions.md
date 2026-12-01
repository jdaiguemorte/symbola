# ADR 0127 — La reprise d'un mariage se complète par questions, une à la fois

- Statut : accepté (lot 78 ; décisions de Julien du 01/12/2026 après la recette de Marion, R04)
- Date : 2026-12-01
- Modifie : la maquette 09 du lot 68 et le lot 71f (« À compléter après la reprise » en liste de six points,
  chacun avec son bouton). Ne touche ni au calcul des points (un seul pour la fiche, la page de reprise, la
  liste des évènements et « Aujourd'hui »), ni à la fenêtre de sept jours de « Reprise complétée le … ».
- Exigences : EVT-02, UX-01, UX-06, HUB-14. Spécification : [lot 78](../lots/lot-78-retours-recette-01-12.md).

## Contexte

À la recette du 01/12/2026, sur la Synthèse d'un mariage repris, la testeuse a écrit : « beaucoup beaucoup
d'informations, je ne sais même pas où regarder ». Avant le contenu, l'écran empilait l'en-tête, la frise,
neuf onglets, le bandeau de visite et six points de même poids, chacun avec son bouton. Julien a refusé
l'allègement proposé (un point mis en avant, les autres repliés) : il faut que l'écran **interagisse**
avec la planner, une question à la fois, « à la Typeform » (« Il vous manque le rétroplanning, voulez-vous
l'importer maintenant ? Oui / Non / Plus tard »).

## Décision

1. **Une question à la fois.** La carte « À compléter après la reprise » pose la question du premier point
   ouvert, dans l'ordre : rétroplanning, montants, contrats (une question par prestataire), heures de fin
   (une par moment), nombre d'invités, lien des mariés en dernier. Les réponses sont de grands boutons,
   l'une sous l'autre, avec leur touche (A, B, C). « Question 2 sur 7 » et une barre d'avancement en encre.
2. **Répondre sur place quand c'est sûr.** Un contrat signé (le prestataire passe à « Contrat signé »),
   l'heure de fin d'un moment et le nombre d'invités s'enregistrent dans la carte. Importer une liste,
   choisir un modèle de tâches, répartir le budget et créer le lien des mariés ouvrent leur écran
   habituel : ces gestes demandent plus qu'une réponse (un fichier, un modèle et les échéances passées, des
   montants par poste, les personnes et leurs adresses), et leur écran les fait déjà bien.
3. **« Non » est gardé, « Plus tard » ne l'est pas.** Un « Non » règle le point pour de bon (« Pas besoin »)
   partout où les points se comptent ; il est gardé dans `hub.takeovers.dismissed_points` (migration 0248),
   par la clé du point, ou « contracts: » suivi du prestataire retenu. « Revenir sur ce point » le rouvre.
   « Plus tard » passe à la question suivante pendant la visite ; la question revient à la suivante.
4. **La liste reste.** « Voir toute la liste » montre les six points et leur état ; « Reprendre les
   questions » y revient.
5. **Le bandeau de visite attend.** Tant que les questions sont là, « Découvrir cet écran » ne s'ajoute
   pas ; la visite reste dans le menu « ? ».

## Conséquences

- Un « Non » est la seule réponse stockée ; les points restent calculés à chaque lecture sur ce qui est
  renseigné. Un point dont la donnée arrive après un « Non » est « Fait », pas « Pas besoin ».
- Aucun événement interne : comme les autres écritures de la reprise, un « Non » ne concerne aucun autre
  module.
- Les textes des questions vivent dans les fichiers de traduction (`TakeoverSheet.questions`), en français
  et en anglais ; l'aide de la fiche (`Help.eventsDetail`) les décrit.
