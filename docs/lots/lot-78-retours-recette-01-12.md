# Lot 78 — Retours de la recette du 01/12/2026 (staging, version 8d0159c9)

**Statut** : plan présenté le 01/12 ; décisions de Julien du même jour intégrées (R04, R05) ;
spécification **validée** par Julien le 01/12, les cinq points à trancher compris, tels que proposés.

Source : le compte rendu de recette de Marion du 01/12/2026 (11 minutes sur le staging, seule, 5 retours
R01 à R05, captures à l'appui). Le compte rendu n'est pas versé au dépôt (captures de données de recette) ;
ce document en reprend les constats.

Branche : `lot-78-retours-recette-01-12`, une seule pull request vers `main`.

## Constats

| Retour | Écran | Constat | Cause |
|---|---|---|---|
| R01 (amélioration) | Import d'un budget, « Doublons », postes « à trouver » | « Le garder « à trouver » » choisi : la ligne perd son fond jaune, mais le bouton ne montre pas qu'il est choisi. | `lot-71d-doublons-bilan.css` ne donne au bouton pressé qu'une bordure en encre, presque invisible ; contraire à la règle « Bascule » de DESIGN.md (option active pleine, en encre, texte blanc). |
| R02 (anomalie) | « Reprendre et importer », PDF des prestataires retenus, depuis une reprise | « L'envoi a échoué. Vérifiez votre connexion, puis réessayez. » ; le même PDF passe quatre minutes plus tard sur une autre reprise. | Non établie. Aucune trace : ni l'app (aucune ligne « erreur serveur », donc pas de plantage de route), ni ClamAV, ni Caddy (journal des accès non activé pour le staging) n'ont rien écrit entre 13:32 et 13:35 UTC. Deux causes restent possibles : la demande n'est pas partie du navigateur (fichier modifié ou déplacé après avoir été choisi, réseau), ou `receiveUpload` a refusé un formulaire illisible, sans journal (`lib/uploads/receive.ts`). Dans les deux cas, le message accuse la connexion à tort. |
| R03 (anomalie) | « Reprendre et importer » | « Pas de bouton retour ou annuler ? » | Le seul retour est le petit lien « ‹ Reprendre « … » » au-dessus du titre, hors de l'écran dès qu'on défile ; rien à côté de « Lire le fichier », alors que les étapes suivantes ont « Retour ». |
| R04 (anomalie) | Fiche d'un mariage repris, Synthèse | « Beaucoup beaucoup d'informations, je ne sais même pas où regarder. » | Avant le contenu : trois lignes d'en-tête, la frise, neuf onglets, le bandeau de visite, puis six points de même poids, chacun avec son bouton. Défaut visible en plus : un « · » orphelin ouvre la deuxième ligne de l'en-tête (`lot-72d-entete.css`, séparateur ajouté avant le groupe lieu/reprise même quand il passe à la ligne). |
| R05 (amélioration) | Nouvel évènement | « Pas trop lisible… » sur « Vous le suivez déjà dans un autre logiciel ou un tableur ? Reprendre ses fichiers ». | `.new-event-import` : `m-0`, collée entre la carte « Signé, en préparation » et « Nom de l'évènement ». |

## Décisions du 01/12

| Sujet | Décision |
|---|---|
| R04, forme | La liste « À compléter après la reprise » devient une **suite de questions, une à la fois**, « à la Typeform » : lisible, aimable, qui interagit avec la planner (« Il vous manque le rétroplanning, voulez-vous l'importer maintenant ? Oui / Non / Plus tard ») ; les questions s'enchaînent. Maquette cliquable présentée le 01/12. |
| R04, « Non » | **Gardé** : un « Non » règle le point pour de bon (« pas besoin »), sur la fiche, la page de reprise, la liste des évènements et « Aujourd'hui ». D'où une colonne dans `hub.takeovers` (migration 0248). |
| R04, « Plus tard » | **Pas gardé** : le point passe à la question suivante pendant la visite, et revient à la suivante. Rien n'est écrit en base. |
| R05 | La **petite ligne aérée** : même place (DESIGN.md, « la reprise est une ligne à part dessous »), même taille de texte, de l'air au-dessus et au-dessous. Pas de bandeau. |
| R02 | Pas de cause établie (voir Constats) ; on rend l'envoi honnête et traçable pour que le prochain échec dise sa cause. Le journal des accès de Caddy (partagé avec un autre projet, hors du dépôt) reste à la main de Julien. |

## Paquets

Ordre : 78a et 78b, indépendants et sans migration ; puis 78c (migration 0248).

---

### 78a — Choix visibles, retour, ligne de reprise (R01, R03, R05, en-tête de R04 ; sans migration)

**HUB-14, UX-07 — Un choix fait se voit (R01)**
(`apps/symbola/app/styles/lot-71d-doublons-bilan.css`)

- **Étant donné** l'étape « Doublons » d'un budget, **quand** la planner choisit « Le garder « à trouver » »,
  « Le retirer de ce mariage », « C'est le même » ou « En créer un nouveau », **alors** le bouton choisi
  est plein, en encre, texte blanc (`toggle-active`), l'autre reste secondaire ; `aria-pressed` est déjà posé.
- Contraste vérifié par axe-core ; 44 px de cible gardés ; 375 px.
- Les autres boutons `aria-pressed` de l'app sont passés en revue (15 usages) : ceux qui n'ont qu'une
  bordure prennent la même règle.

**HUB-14 — Revenir de l'envoi d'un fichier (R03)**
(`apps/symbola/app/import/page.tsx`, `apps/symbola/app/import/new-import-form.tsx`)

- **Étant donné** « Reprendre et importer », **alors** « Retour » (lien secondaire) se tient à gauche de
  « Lire le fichier », comme dans la barre des étapes suivantes (« Annuler » seul est réservé, par le
  lexique P-15, à défaire la dernière action). Il ramène à la reprise
  (`/reprise/<id>`) quand l'écran vient d'une reprise, à l'évènement quand il vient d'un évènement, sinon à
  l'écran d'où l'on vient dans l'app (repli : « Reprendre et importer » sans type choisi).
- Rien n'est créé tant que « Lire le fichier » n'a pas été cliqué : « Retour » ne demande pas de confirmation.
- Le lien « ‹ Reprendre « … » » reste en haut.

**EVT-01, PAR-01 — La ligne de reprise respire (R05)**
(`apps/symbola/app/globals.css`, `.new-event-import`)

- Même place, mêmes mots, même taille ; une marge au-dessus et au-dessous (l'écart entre deux champs du
  formulaire). On vérifie au passage l'écart entre « Date » et le champ qui le précède.

**EVT-02 — L'en-tête d'un mariage repris sans point orphelin (R04, partie a)**
(`apps/symbola/app/events/[id]/page.tsx`, `apps/symbola/app/styles/lot-72d-entete.css`)

- Le point suit chaque fait au lieu de précéder le suivant : quand la ligne des faits passe à la ligne, le
  point reste au bout de la première, et aucune ligne ne commence par « · », à toutes les largeurs.
- Précision du 02/12, après la CI de `main` : « Repris le … · Voir la reprise » reste au bout de la ligne de
  faits. Sur sa propre ligne, il faisait passer l'en-tête à 207 px à 1 440 px de large, au-delà des 200 px du
  lot 72d (maquette 15 du lot 68) ; au bout de la ligne, l'en-tête fait 178 px, et le défaut signalé (« · »
  en début de ligne) ne peut plus revenir.

Tests : parcours Playwright de l'étape « Doublons » (bouton choisi), de « Reprendre et importer » (Retour,
selon la provenance) ; axe-core sur les trois écrans.

---

### 78b — Un envoi qui échoue dit pourquoi (R02 ; sans migration)

**HUB-14, L16-SEC-02 (ADR 0044), SEC-20**
(`apps/symbola/app/ui/use-upload.ts`, `apps/symbola/lib/uploads/receive.ts`, `apps/symbola/app/api/erreurs/`,
fichiers de traduction)

- **Le navigateur distingue trois cas** (`useUploadAction`, commun à tous les envois de fichiers) :
  1. la demande n'est pas partie (`fetch` rejeté) : « Le fichier n'a pas pu être envoyé. S'il a été déplacé
     ou modifié depuis que vous l'avez choisi, choisissez-le de nouveau, puis réessayez. » ;
  2. le serveur a répondu autre chose que l'état attendu (page d'erreur, proxy) : « L'envoi n'a pas abouti
     de notre côté, rien n'a été enregistré. Réessayez ; si cela recommence, écrivez-nous. » ;
  3. sinon, la réponse de la route, comme aujourd'hui.
  « Vérifiez votre connexion » disparaît de ces deux messages.
- **Le navigateur signale l'échec** par la route `/api/erreurs` existante (cas 1 ou 2, statut HTTP s'il y
  en a un, adresse de la route d'envoi, type de fichier et taille arrondie) : jamais le nom du fichier ni son
  contenu (SEC-20).
- **Le serveur journalise chaque refus** de `receiveUpload` et `receiveLinkUpload` (origine, session, débit,
  taille, formulaire illisible, corps absent) avec son motif, l'organisation ou le lien, sans nom de fichier.
- Le formulaire illisible (cas aujourd'hui muet) répond « L'envoi est arrivé incomplet, rien n'a été
  enregistré. Réessayez. » au lieu du message de connexion.
- Tests : `useUploadAction` (rejet réseau, réponse HTML 502, réponse JSON d'erreur, réussite) ; `receiveUpload`
  (formulaire tronqué : journal et message). Textes en français et en anglais.

---

### 78c — « À compléter après la reprise » : une question à la fois (R04 ; migration 0248)

**EVT-02, UX-01, UX-06, HUB-14** — remplace la liste à six boutons de la maquette 09 du lot 68 (lot 71f) ;
ADR 0127 (« La reprise se complète par questions »).

**Données** (`packages/db`, schéma `hub` seulement ; migration 0248 réversible, ADR 0036)

- `hub.takeovers.dismissed_points text[] NOT NULL DEFAULT '{}'`, contrainte : chaque valeur est la clé d'un
  point (`amounts`, `tasks`, `endTimes`, `clientLink`, `guests`) ou `contracts:` suivi de l'identifiant du
  prestataire retenu (64 au plus). RLS inchangée (la table l'a déjà). Retour arrière : la colonne est
  supprimée.
- `hub/service.ts` : `setTakeoverPointDismissed` (écarter, ou rouvrir ; « contracts » seul rouvre tous les
  contrats écartés), contrôle de la reprise visible par la personne (SEC-13). Aucun événement interne
  (précision du 01/12, au codage : les autres écritures de la reprise n'en publient pas, et aucun module
  n'en a l'usage).
- `checklist-rules.ts` : un point écarté compte comme réglé, avec l'état « pas besoin » ; le même calcul
  sert toujours la fiche, la page de reprise, la liste des évènements et « Aujourd'hui ». « Reprise complétée
  le … » vient quand chaque point est fait **ou** écarté.
- Module des évènements : `setProgramItemEndTime` enregistre l'heure de fin d'un seul moment.

**Écran** (`apps/symbola/app/events/[id]/takeover-checklist.tsx`, nouveau composant client de questions)

- **Étant donné** un mariage repris avec des points ouverts, **quand** on ouvre la Synthèse, **alors** la carte
  pose **une seule question**, avec « À compléter après la reprise · question 2 sur 4 », une barre
  d'avancement en encre (jamais le bleu, DESIGN.md) et « N déjà faits ».
- Chaque question dit ce qui manque, en une phrase, puis propose ses réponses en grands boutons, l'une sous
  l'autre, avec leur touche (A, B, C) ; Entrée valide un champ. Le passage d'une question à la suivante est
  une courte transition (aucune si « réduire les animations »).
- Les questions et leurs réponses :

| Point | Question | Réponses |
|---|---|---|
| `tasks` | « Il vous manque le rétroplanning de ce mariage. Voulez-vous l'importer maintenant ? » | **Oui, j'ai un fichier** → l'import de la liste de tâches de la reprise · **Non, je n'en ai pas** → « Voulez-vous partir d'un rétroplanning type ? » (**Oui, choisir un modèle** → l'onglet Tâches et son choix de modèle · **Non, pas de rétroplanning pour ce mariage** : écarté · **Plus tard**) · **Plus tard** |
| `amounts` | « Votre fichier donnait un total, pas le détail : 4 200 € à répartir sur les postes. Les répartir maintenant ? » (ou « 3 postes retenus n'ont pas de montant. Les saisir maintenant ? ») | **Oui, ouvrir le budget** → l'onglet « Budget et prestataires » · **Non, laisser ainsi** : écarté · **Plus tard** |
| `contracts` | « Le contrat de Fleurs & Co n'était pas signé à la reprise. L'est-il depuis ? » — une question par prestataire | **Oui, il est signé** → le prestataire passe à « Contrat signé » (`updateVendorCandidate`), sur place · **Non, pas encore** : écarté pour ce prestataire (aucune relance n'est créée, comme aujourd'hui) · **Plus tard** |
| `endTimes` | « « Vin d'honneur » commence à 18:00. À quelle heure finit ce moment ? » — une question par moment | champ d'heure + **Enregistrer** (`setProgramItemEndTime`, sur place) · **Je ne sais pas encore** (= plus tard) |
| `guests` | « Combien d'invités attendez-vous ? Une estimation suffit. » | champ nombre + **Enregistrer** (`guestsEstimated`, sur place) · **Je ne sais pas encore** (= plus tard) |
| `clientLink` | « Créer maintenant le lien personnel de Nadège & Valentin ? Ils y verront leur programme et les pièces que vous partagez. » | **Oui, créer le lien** → l'onglet « Mariés » · **Non, pas pour ce mariage** : écarté · **Plus tard** |

Précision du 01/12, au codage : le modèle de tâches et le lien des mariés ouvrent leur écran plutôt que de
s'enregistrer sur place (le modèle demande parfois que faire des échéances passées ; le lien demande les
personnes et leurs adresses, et part par e-mail) ; voir l'ADR 0127.

- **Plus tard** passe à la question suivante ; le point reste ouvert et revient à la visite suivante (les
  points passés sont gardés par l'écran le temps de la visite, rien en base).
- Après la dernière question : un récapitulatif (« C'est noté. 1 point reste à compléter. » ou « La reprise
  est complète. »), la liste fait / pas besoin / plus tard, et « Revenir sur ce point » sur chacun ; puis la
  carte se replie comme aujourd'hui (« Reprise complétée le … », sept jours).
- **« Voir toute la liste »**, toujours présent, montre les six points et leur état, avec « Reprendre les
  questions ».
- Une réponse qui ouvre un autre écran (import, onglet Budget, Tâches, Mariés) y mène ; au retour, la
  Synthèse repose les questions encore ouvertes.
- Une erreur d'enregistrement reste sur la question, avec « Erreur : » et quoi faire (DESIGN.md).
- Le bandeau « Découvrir cet écran en 1 minute » ne s'affiche pas tant que les questions sont là ; la visite
  reste dans le menu « ? ».
- Sans le module Budget, la question des montants n'existe pas (ARC-06, comme aujourd'hui).
- Accessibilité : la question est le titre de la carte (focus posé dessus à chaque changement, annonce
  polie) ; les touches A, B, C n'agissent que si le focus est dans la carte et hors d'un champ ; 44 px par
  bouton ; 375 px : les réponses gardent la pleine largeur.
- Aide contextuelle de la fiche (`Help.eventDetail`) et textes : français et anglais.

Tests : règles (`checklist-rules.test.ts` : point écarté, reprise complétée avec écartés) ; service
(écarter, revenir, contrôle d'accès) ; **isolation** de la colonne et de l'action (organisation A n'écarte pas
un point de B ; personne hors de l'évènement, lot 52) ; Playwright : parcours complet Oui / Non / Plus tard en
taille ordinateur et en 375 px, axe-core ; rejeu du scénario de reprise concerné (§ 17).

## Points tranchés le 01/12 (validés tels que proposés)

1. **Ordre des questions** : rétroplanning, montants, contrats, heures de fin, nombre d'invités, lien des
   mariés (le lien en dernier : il sert quand le reste est prêt).
2. **Contrats** : « Non, pas encore » écarte le point pour ce prestataire.
3. **Montants** : « Non, laisser ainsi » écarte le point.
4. **Bandeau de visite** : masqué tant que les questions sont là ; la visite reste dans le menu « ? ».
5. **ADR 0127** : écrit avec le paquet 78c (divergence assumée avec la maquette 09 du lot 68).

## Hors lot

- Journal des accès de Caddy pour le staging (et la production) : serveur partagé, configuration hors du
  dépôt ; à Julien.
