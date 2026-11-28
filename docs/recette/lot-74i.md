# Lot 74i — Deuxième vague du patron des réglages

Spécification : `docs/lots/lot-74-premiers-pas-aide-parametres.md`, § 6.9 et § 7.1 ; patron du lot 74h.
Groupes : « Évènements », « Tâches, programme et jour J » (sauf « Tâches : catégories et échéances », fait au
74h), « Budget et prestataires ». Aucune migration.

## Rubriques et réglages, avant et après

Les quatre fusions ont été faites au 74g (une page, deux blocs, l'ancienne adresse redirige) ; le 74i les passe
au patron. Aucun réglage ne disparaît : la colonne « Après » reprend chaque réglage de la colonne « Avant ».

| Rubrique | Avant (main ace52bc3) | Après (74i) |
| --- | --- | --- |
| Types d'évènements et termes des clients (`/events/parametres/types`, ancienne `/termes` → `#termes`) | Titre nu ; types : nom, « vos clients sont », bouton « Supprimer » ; termes : terme, genre, nombre par type et par langue, bouton « Rétablir » ; ajout d'un type (bouton plein) | En-tête commun ; mêmes champs, « ✓ Enregistré » sur la ligne ; « Supprimer… » et « Rétablir » au menu « ⋯ » de la ligne ; ajout d'un type (bouton secondaire) |
| Sources et motifs (`/sources`) | Titre nu ; sources (liste, ajout) ; motifs de perte (liste, ajout, « texte libre ») ; listes de départ | En-tête commun ; deux cartes, chacune sa liste puis son ajout (secondaire) ; listes de départ inchangées |
| Demandes : étapes et formulaire de contact (`/etapes`, ancienne `/contact` → `#contact`) ; titulaire | Étapes : renommer, monter, descendre, retirer (boutons de ligne), ajouter ; formulaire de contact : ouvert, adresse, politique, champs montrés, sites, e-mail, langue, bouton « Enregistrer » ; lien et code à copier, aperçu ; « Revenir au pipeline » | En-tête commun (« Revenir au pipeline » en tête) ; le nom ouvre son renommage, « Renommer… », « Monter », « Descendre », « Retirer… » au menu « ⋯ », « ✓ Enregistré » sur la ligne ; formulaire de contact : mêmes champs, barre d'enregistrement « Enregistrer le formulaire » qui nomme les champs modifiés ; lien, code, aperçu inchangés |
| Modèles d'évènement (`/events/modeles-evenement`) | Liste, « Créer un évènement » par modèle (bouton plein), supprimer | En-tête commun ; mêmes actions, « Créer » secondaire |
| Questionnaires des clients (`/questionnaires`, `[templateId]`) | Liste, départ, dupliquer, supprimer, créer ; éditeur, versions | En-tête commun sur la liste et l'éditeur (version sous l'en-tête) ; le reste inchangé |
| Invités : régimes et repas (`/regimes`, ancienne `/repas` → `#repas`) | Régimes et allergènes : bouton « Masquer » / « Proposer » par entrée ; ajout ; types de repas : renommer, rétablir, masquer, afficher, ajouter | En-tête commun ; un interrupteur « Proposé aux invités » par entrée, enregistré seul ; ajout (secondaire) ; types de repas : le nom ouvre son renommage, « Rétablir », « Masquer » / « Afficher » au menu « ⋯ », « ✓ Enregistré » sur la ligne |
| Plages occupées dans l'agenda (`/plages-occupees`) | Règle par type en fenêtre, rétablir ; « Les options bloquent aussi mon agenda » (bouton-interrupteur) | En-tête commun ; règles inchangées ; l'interrupteur s'enregistre seul et dit « ✓ Enregistré » |
| Rétroplanning : modèles (`/events/modeles`, `[id]`) | Liste et détail (panneau) | En-tête commun sur la liste et le détail ; le reste inchangé |
| Programme du jour J : modèles (`/events/modeles-programme`, `[id]`) | Liste et détail (panneau) | En-tête commun sur la liste et le détail ; le reste inchangé |
| Jour J : listes de contrôle (`/listes-jour-j`) | Délai de « Ouvrir le Jour J » (enregistré seul) ; modèles : modifier, retirer ; ajout | En-tête commun ; délai en ligne de réglage du patron ; « Modifier » reste la cible, « Retirer… » au menu « ⋯ », « ✓ Enregistré » dans la ligne ouverte ; ajout (secondaire) |
| Budget : postes de départ et répartition (`/events/parametres`, ancienne `/budget/parametres` → `#repartition`) | Postes (titulaire) : ajouter, modifier, glisser, monter, descendre, retirer, postes de départ ; seuil d'alerte (bouton « Enregistrer le seuil ») ; modèles de répartition : créer, supprimer | En-tête commun qui dit les deux portées ; postes inchangés ; seuil enregistré seul ; modèles inchangés (« Créer le modèle » secondaire) |
| Prestataires : métiers et familles (`/prestataires/parametres`) | Familles et types en tableaux, panneau (renommer, champs, filtre, fusion, suppression) | En-tête commun ; le reste inchangé (écart) |
| Prestataires : étiquettes (`/etiquettes`) | Étiquettes et groupes, panneau, rangement | En-tête commun ; le reste inchangé (écart) |
| Prestataires : assurances et pièces (`/pieces`) | Délai d'alerte (bouton « Enregistrer ») ; par nature : nom court et « Demandée d'habitude » (bouton « Enregistrer « … » »), retirer ; ajouter | En-tête commun ; délai, nom court et « Demandée d'habitude » enregistrés seuls ; retirer, ajouter inchangés |
| Prestataires : trajets (`/trajet`) | Détour, vitesse, exemple, bouton « Enregistrer » | En-tête commun ; détour et vitesse enregistrés seuls, exemple inchangé |
| Prestataires par lien (`/events/parametres/prestataires-par-lien`) ; titulaire | Délais, cases, tâches de suivi, rétablir ; bouton « Enregistrer » ; lecture pour l'équipe | En-tête commun (« Seule la titulaire la change » pour l'équipe) ; chaque réglage enregistré seul ; lecture pour l'équipe inchangée |

## Écarts déclarés

- « Prestataires : métiers et familles » et « Prestataires : étiquettes » gardent leurs tableaux et leur panneau
  latéral (forme E de la spec) : un passage en liste éditable aurait réécrit dix-sept formulaires sans gain de
  fonction ; seul l'en-tête change.
- « Sources et motifs » (forme E) : ni renommer ni retirer une entrée, comme avant ; il faudrait des actions
  nouvelles côté module Évènements.
- Les postes du budget gardent leur glisser-déposer et « Monter » / « Descendre » (lot 13), sans menu « ⋯ ».
- `AutoSettingForm` retient la valeur d'avant par champ et non plus par nom (les tâches de suivi répètent les
  mêmes noms) : correction du composant du 74h, pas une variante.

## Rejeu local

Serveur compilé sur le port 3749 (le 3000 est pris par une autre session), session ouverte en base. Voir la PR
pour les parcours rejoués et ceux qui ne passent pas hors du port 3000.
