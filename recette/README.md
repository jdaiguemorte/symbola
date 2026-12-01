# Parcours de recette métier (Co-pilote de recette)

Ce dossier contient les parcours à importer dans l'extension « Co-pilote de recette ». Chaque
fichier `parcours-<fonctionnalité>.json` suit le format `recette-scenario/1.0`, décrit dans
[FORMAT-PARCOURS.md](FORMAT-PARCOURS.md) et vérifié par [parcours.schema.json](parcours.schema.json).
L'extension guide le testeur écran par écran. Chaque contrôle se coche ✓, ✗ ou N/A. Un ✗ ouvre
une capture annotée.

- **Pour la wedding planner** : quinze parcours, un par moment de son métier.
- **Pour Julien** : cinq parcours. Quatre concernent les personnes sans compte, qui passent par
  un lien personnel : mariés et payeur, prestataire, invité, visiteur qui réserve un rendez-vous.
  Le cinquième concerne le compte d'Exploitation.

Les parcours décrivent ce que fait `main` le 30/11/2026, après les lots 70 à 74.

## Avant de commencer

1. **Adresse.** Chaque fichier vise l'app locale : `"base_url": "http://localhost:3000/"`.
   Quand le staging existera, remplacez cette ligne dans chaque fichier par l'adresse du
   staging, terminée par `/`. Ne changez rien d'autre : les adresses des étapes sont relatives.
   Deux exceptions :
   - les étapes qui ouvrent Mailpit (`http://localhost:8025/`) visent la boîte des e-mails de
     développement ;
   - sur le staging, ces e-mails partent vers la boîte de test prévue au déploiement.
2. **Jeu fictif.** Chargez-le sur une base neuve (voir `docs/runbooks/jeu-fictif.md` et la
   commande « Charger le jeu fictif de recette » de `CLAUDE.md` § 9). La commande crée :
   - l'atelier « [Recette] Atelier Camille R. », avec le mariage de Léa & Maxime (12/06/2027) et
     trois autres évènements ;
   - l'agence « [Recette] Maison Belkacem Évènements ».
3. **Comptes et liens.** La commande écrit les comptes (e-mails en `@exemple.test`) et les liens
   personnels (Léa Martin, Maxime Dubois, Bernard Martin, Karim Haddad) dans un fichier **hors du
   dépôt** :
   - `~/symbola-recette/comptes.txt` avec Docker ;
   - sinon, `symbola-recette-comptes.txt` dans le dossier temporaire.

   Aucun parcours ne contient de mot de passe, de jeton ni de lien réel. On se connecte avec
   « Recevoir un lien de connexion » : le lien arrive dans Mailpit.
4. **Une base jetable.** Les parcours modifient les données (budget, devis signé, modules
   ouverts…). Pour rejouer une campagne à l'identique, rechargez le jeu sur une base neuve.
   La dernière étape du parcours « Clôture » fige le mariage : elle est facultative.
5. **Liens personnels.** Ouvrez chaque lien dans une fenêtre privée, sans session de l'équipe. Un
   navigateur ne garde qu'un lien ouvert à la fois.

## Dans quel ordre les jouer

L'ordre compte : certains parcours préparent le suivant.

| # | Fichier | Pour qui | Compte du jeu fictif | Ce qu'il couvre |
| --- | --- | --- | --- | --- |
| 1 | [parcours-exploitation-admin.json](parcours-exploitation-admin.json) | Julien | compte d'Exploitation créé en local (étape S1) | Connexion par lien, vue d'ensemble agrégée, ouverture des modules Rendez-vous et Invités de l'atelier, **aucun accès aux évènements, contacts, devis ni portail**, trace au journal. **À jouer en premier.** |
| 2 | [parcours-premiers-pas.json](parcours-premiers-pas.json) | planner | adresse neuve en `@exemple.test` | Inscription, questionnaire de démarrage, « Votre espace est prêt », premier mariage et son rétroplanning, retour sur téléphone (SC-01). |
| 3 | [parcours-aujourdhui.json](parcours-aujourdhui.json) | planner | Camille Roussel | Accueil sur téléphone, création rapide, cocher puis annuler, relance du traiteur, barre du bas (SC-03). |
| 4 | [parcours-taches-retroplanning.json](parcours-taches-retroplanning.json) | planner | Camille Roussel | Filtres, tâche hors évènement, modification, changement de date en lot, rétroplanning d'un mariage. |
| 5 | [parcours-fiche-mariage.json](parcours-fiche-mariage.json) | planner | Camille Roussel | Liste, synthèse, informations, programme et PDF, documents, même date, report, annulation, pipeline. |
| 6 | [parcours-contacts-prospects.json](parcours-contacts-prospects.json) | planner | Camille Roussel | Recherche, note, adresse en double, fusion de doublons, prospect et date déjà prise, pipeline jusqu'à « Gagné » (SC-02). |
| 7 | [parcours-prestataires.json](parcours-prestataires.json) | planner | Camille Roussel | Carnet, fiche et doublon, ajout à un mariage, brief à trois fleuristes, relance du traiteur, réglages (SC-05). |
| 8 | [parcours-budget.json](parcours-budget.json) | planner | Camille Roussel | Les cinq montants, ligne, devis du traiteur, échéances, paiement, exports, décision demandée aux mariés (SC-04). |
| 9 | [parcours-devis-factures.json](parcours-devis-factures.json) | planner | Camille Roussel | Envoi refusé tant que l'entreprise est incomplète, mentions, aperçu client, envoi, signature des deux mariés, facture d'acompte, encaissement, devis depuis le catalogue (SC-02). |
| 10 | [parcours-portail-maries.json](parcours-portail-maries.json) | Julien | liens de Léa Martin et Bernard Martin | Portail sans inscription, prochaines actions, décision, contrat signé, budget, messages, payeur limité à ses postes, lien renouvelé refusé (SC-06, SC-S4). Après 8 et 9. |
| 11 | [parcours-prestataire-par-lien.json](parcours-prestataire-par-lien.json) | Julien | lien de Karim Haddad, e-mails du brief | Espace du traiteur, refus hors de sa portée, réponse d'une fleuriste avec devis, refus d'une autre (SC-S3, SC-05). Après 7. |
| 12 | [parcours-rendez-vous.json](parcours-rendez-vous.json) | planner | Camille Roussel | Type de rendez-vous, page de réservation, disponibilités, plages occupées, saisie, rattachement, tâche. Après 1. |
| 13 | [parcours-reservation-rdv.json](parcours-reservation-rdv.json) | Julien | visiteur sans compte | Réservation, confirmation et invitation de calendrier, report, créneau pris par un autre, annulation, page inconnue. Après 12. |
| 14 | [parcours-invites-plan-de-table.json](parcours-invites-plan-de-table.json) | planner | Camille Roussel | Analyse d'impact, import de [invites-lea-maxime.csv](invites-lea-maxime.csv), foyer, envoi contrôlé des invitations, plan de table, synthèse traiteur (SC-07). Après 1. |
| 15 | [parcours-invite-rsvp.json](parcours-invite-rsvp.json) | Julien | invitation de Jeanne Morel (Mailpit) | Réponse sur téléphone à 130 %, régime avec accord, modification, lien abîmé, lecteur d'écran facultatif (SC-07). Pendant le 14, après son étape S8. |
| 16 | [parcours-reprise-import.json](parcours-reprise-import.json) | planner | de préférence l'espace neuf du parcours 2 | Import de 600 contacts, fichiers refusés, reprise après fermeture, retrait de l'import, reprise d'un mariage, PDF scanné (SC-10). |
| 17 | [parcours-parametres.json](parcours-parametres.json) | planner | Camille Roussel | Recherche d'un réglage, fiche de l'entreprise, invitation, notifications, marque des e-mails, corbeille, réglages d'un écran, menu réduit, zoom à 200 %. |
| 18 | [parcours-aide-recherche.json](parcours-aide-recherche.json) | planner | Camille Roussel | Centre d'aide, aide d'un écran, tutoriel, recherche ⌘K (mariage, prestataire, réglage, action), page de résultats. |
| 19 | [parcours-jour-j.json](parcours-jour-j.json) | planner | Camille Roussel | Mariage d'essai du jour, « Maintenant » et « Ensuite », appel, copie hors ligne, mode avion, incident, retour du réseau (SC-08). |
| 20 | [parcours-cloture.json](parcours-cloture.json) | planner | Camille Roussel | Liste de clôture, évaluation, temps et leçons, frais, bilan, remerciement, modèle sans donnée personnelle, export comptable (SC-09). **À jouer en dernier.** |

Pour la planner pilote, sur le staging, Julien lui donne un compte de test de l'atelier de
recette. Les parcours nomment Camille Roussel parce que c'est la titulaire du jeu fictif.

## Mesures de temps

Un contrôle `measure: "page_load"` affiche le temps de chargement. Le seuil est **2 500 ms**
(NFR-01 : affichage des écrans P0 sur un téléphone de milieu de gamme). Il porte sur :
« Aujourd'hui », Tâches, la synthèse, le rétroplanning, le budget, les devis, les contacts, le
Jour J et le portail des mariés.

Quand l'étape n'a pas d'adresse fixe (fiche d'un mariage), la consigne demande de recharger la
page (F5) avant de trancher. Les autres attentes de vitesse, comme ⌘K ou la recherche, sont des
contrôles ordinaires : l'extension ne mesure que le chargement d'une page.

## Ce que le jeu fictif ne fournit pas (les parcours le préparent)

- **La date du jeu.** Le jeu suppose qu'on est le 05/04/2027. Chargé plus tôt, « Aujourd'hui »
  montre peu de points et aucun retard. Les parcours créent eux-mêmes les tâches à cocher, et un
  mariage daté du jour pour le Jour J.
- **Les modules.** Rendez-vous, Invités et Plans de salle sont fermés par défaut. Le parcours 1
  ouvre les deux premiers. Les plans de salle ne sont pas couverts.
- **Les invités.** Le jeu ne charge aucun invité. Le parcours 14 importe
  [invites-lea-maxime.csv](invites-lea-maxime.csv) : 22 invités fictifs du jeu, 10 foyers, et une
  ligne en double volontaire.
- **L'entreprise.** Il manque le régime de TVA, le SIREN et les mentions légales. Le parcours 9
  commence par l'envoi refusé, puis les complète.
- **Le hors ligne.** Il ne fonctionne qu'avec l'app compilée (staging, ou `next build` puis
  `next start`). Avec le serveur de développement, cochez N/A aux contrôles hors ligne du
  parcours 19.

## Vérifier les fichiers

```bash
node recette/valider-parcours.mjs
```

Le script n'a besoin d'aucune dépendance. Il valide chaque `parcours-*.json` contre le schéma.
Il vérifie aussi :
- l'unicité des identifiants ;
- 5 à 15 étapes par parcours, et 1 à 5 contrôles par étape ;
- `max_ms` employé seulement avec `measure` ;
- l'absence de secret ou de lien personnel.

Avec `--textes`, il signale aussi les textes entre « » des champs `expected` qu'il ne retrouve
pas dans `packages/i18n/src/messages/fr.json`. C'est une aide à la relecture : après un
changement de libellé dans l'app, relancez-le et mettez le parcours à jour.

## Champs ajoutés au format

Le format ignore les champs qu'il ne connaît pas. Deux champs servent à la relecture :
- `"pour"`, sur le parcours : à qui il s'adresse ;
- `"exigences"`, sur le parcours et sur chaque étape : identifiants du cahier des charges.

## Écarts relevés en préparant les parcours

Aucun n'est corrigé ici : ce sont des points pour la relecture des écarts.

- `docs/runbooks/jeu-fictif.md` dit que les liens personnels des tiers ne sont « pas encore
  créés ». Or le jeu crée ceux des mariés, du payeur et de Karim Haddad depuis les lots 26a et 26b.
- La spécification du lot 74 (§ 6.10, G13) dit que « Chercher un réglage » n'existe plus sur
  l'accueil des Paramètres. Le champ y est encore. Le parcours 17 le teste tel qu'il est.
- `Messages.noRecipients` parle de « l'onglet Clients » ; l'onglet s'appelle « Mariés ».
- Un compte d'Exploitation qui ouvre `/events` revient sur l'Exploitation sans aucun message.
  C'est sûr, mais muet. Aucun parcours automatique ne le prouve encore : le parcours 1 le
  vérifie à la main.
