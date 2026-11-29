# Lot 73e — Le budget du mariage et la relance : rejeu local (29/11/2026)

Spécification : `docs/lots/lot-73-prestataires.md`, § 5.5 (critères 1 à 11) ; maquette 21. Données entièrement
fictives, créées par les tests et les parcours. Aucun serveur réel. Pas de scénario du § 17 rejoué à ce paquet :
SC-04 (étape 5 lue « la ligne dit « Contrat signé » », P14) se rejoue au 73g.

## Ce qui a été rejoué

1. Base locale dédiée (`symbola_lot73e`), migrations de `main` jusqu'à 0246. Aucune migration nouvelle.
2. Règles de la ligne et des totaux (`app/events/[id]/budget-vendor-rows.test.ts`, 21 tests) : le jeu de la
   maquette au centime (prévu 34 600,00 €, réel 31 200,00 €, réglé 5 850,00 €, reste 25 350,00 €, écart
   +1 800,00 € sur 6 postes), « dont … signés » et « tout signé », poste soldé, ligne sans montant, devis non
   signé, deux prestataires retenus sur un poste, P8 (« non renseigné »), l'action rapide selon le cas, la carte
   en retard en tête (veille, jour même, lendemain), « Supprimer le poste… » d'un poste vide seulement.
3. Relance contre PostgreSQL (`lib/vendors/vendor-reminder-73e.integration.test.ts`, 8 tests) : ce que montre la
   fenêtre, « retenu le » qui ne bouge pas, relance notée (le prestataire quitte « Aujourd'hui » jusqu'au rappel :
   absent la veille, de retour le jour même), « Annuler » (note comprise ; ni par une autre personne, ni trop
   tard), abus (autre mariage, autre organisation, Planner hors de l'équipe, mariage de démonstration, relance
   dans l'avenir). Contrôle sur les sources : les espaces des tiers (lien de prestataire, espace des mariés,
   invités, partages) n'appellent jamais la relance.
4. Parcours `e2e/lot-73e-budget-relance.spec.ts` sur l'app compilée (port 3073, session ouverte en base sans le
   fournisseur d'identité local), ordinateur et 375 px, axe-core sur le tableau, les cartes et la fenêtre.
5. Parcours voisins accordés et rejoués sur la même compilation : voir la PR.

## Ce que montrent les parcours

- La ligne « Traiteur » : « Maison Haddad » (lien vers sa fiche), « Retenu, contrat non signé », « retenu le … ·
  aucune relance », « Relancer… » ; « Lieu de réception » : « ✓ Contrat signé », aucune action rapide ;
  « Transport » : « À trouver » (pas en rouge) et « Ajouter… ». Aucun « engagé » sur l'onglet.
- Les totaux en tête : « Réel · dont 12 500,00 € signés », « Écart sur les 2 postes retenus » ; sur téléphone
  « 22 100 € réels sur 21 800 € prévus », « 22 100 € reste à payer », des cartes à quatre montants sans
  centimes ronds, l'action rapide en bouton de 44 px sur toute la largeur.
- Le menu « ⋯ » : Ouvrir le poste, Documents du poste, Voir l'échéancier (déplié en place, « Marquer payée »),
  Changer de prestataire…, Ne plus retenir…, Non requis ; « Supprimer le poste… » seulement pour un poste vide.
- « Relancer… » : le contact, le téléphone (`tel:`), le message visible d'emblée, « Ouvrir dans ma messagerie »
  (`mailto:`), « Symbola n'envoie rien » ; rien de coché, « Noter la relance » sans choix écrit « Choisissez
  comment vous l'avez relancé. » sous la question ; « Copier le message » dit « Message copié » et choisit
  « E-mail » (« Choisi parce que vous avez copié le message. ») ; après « Noter la relance », la ligne dit
  « dernière relance : aujourd'hui, par e-mail · rappel le … » sans recharger ; « Annuler » la retire. Mailpit ne
  reçoit rien pour le prestataire.

## Ce qui n'a pas été vérifié en local

- Les parcours qui jouent la connexion par Logto (SC-01, SC-10) ne se jouent pas hors du port 3000 : laissés à la
  suite complète de la CI (étiquette `suite-complete`).
