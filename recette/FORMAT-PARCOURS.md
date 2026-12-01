# Format des parcours de recette — `recette-scenario/1.0`

Ce document s'adresse aux développeurs, humains ou IA, qui livrent un **parcours de recette** à importer dans le *Co-pilote de recette*. Le testeur importe le fichier, puis l'extension le guide écran par écran. Pour chaque étape, il voit :

- le titre et les consignes ;
- un bouton **Ouvrir l'écran** quand l'étape indique une URL ;
- une **checklist** où chaque contrôle se coche ✓ (conforme), ✗ (non conforme) ou N/A. Un ✗ ouvre directement la capture d'un retour : capture d'écran annotée et commentaire, liés au contrôle ;
- le **temps de chargement mesuré**, quand un contrôle le demande.

En fin de recette, la restitution (`recette.json` et `RECETTE.md`) contient le statut de chaque contrôle et les retours associés. Ces résultats sont décrits au § 7.

Fichiers de référence dans ce dossier :

| Fichier | Rôle |
|---|---|
| `exemple-parcours.json` | Exemple complet au format JSON |
| `exemple-parcours.csv` | Le même parcours au format CSV |
| `parcours.schema.json` | Schéma JSON (draft 2020-12), pour valider automatiquement |

---

## 1. Quel format choisir ?

| | JSON | CSV |
|---|---|---|
| Pour qui | Développeurs, IA, génération automatique | Équipes métier, préparation dans Excel ou Google Sheets |
| Avantages | Structure explicite, validable par schéma | Une ligne par contrôle, facile à relire et à trier |
| Extension de fichier | `.json` | `.csv` (séparateur `;`, `,` ou tabulation, détecté automatiquement) |

L'extension reconnaît le format au contenu : un fichier qui commence par `{` est lu comme du JSON, tout le reste comme du CSV. Le fichier doit être encodé en **UTF-8**.

---

## 2. Format JSON

### Structure

```json
{
  "schema": "recette-scenario/1.0",
  "title": "Recette v2.3 — module devis",
  "description": "Création, consultation et suppression d'un devis.",
  "version": "2.3.0",
  "base_url": "https://staging.mon-appli.fr/",
  "steps": [
    {
      "id": "S1",
      "title": "Ouvrir la liste des devis",
      "url": "devis",
      "instructions": "Depuis le menu principal, cliquer sur « Devis ».",
      "checks": [
        { "id": "S1.1", "label": "La liste s'affiche en moins de 2 secondes", "measure": "page_load", "max_ms": 2000 },
        { "id": "S1.2", "label": "Les devis sont triés du plus récent au plus ancien" },
        { "id": "S1.3", "label": "Le bouton « Nouveau devis » est visible", "expected": "Bouton en haut à droite, couleur primaire", "required": false }
      ]
    }
  ]
}
```

### Champs du parcours

| Champ | Obligatoire | Type | Description |
|---|---|---|---|
| `schema` | recommandé | `"recette-scenario/1.0"` | Identifiant du format |
| `title` | **oui** | texte | Nom du parcours. Il sert aussi de nom de recette par défaut. |
| `description` | non | texte | Objectif et périmètre, affichés à l'import |
| `version` | non | texte | Version ou lot recetté |
| `base_url` | non | URL | Base pour résoudre les `url` relatives des étapes. Si l'onglet du testeur est sur un autre domaine, l'extension propose d'ouvrir cette URL au démarrage. |
| `steps` | **oui** | tableau, au moins 1 élément | Étapes, dans l'ordre où le testeur les réalise |

### Champs d'une étape (`steps[]`)

| Champ | Obligatoire | Type | Description |
|---|---|---|---|
| `id` | non | texte unique | Par défaut `S1`, `S2`… **Recommandé** : des id stables permettent de comparer deux campagnes. |
| `title` | **oui** | texte | L'action à réaliser, en une phrase courte à l'impératif |
| `url` | non | URL absolue ou relative | Écran concerné. Affiche le bouton *Ouvrir l'écran* et l'indication « vous êtes sur cet écran ». |
| `instructions` | non | texte | Actions détaillées et données de test à saisir. Les retours à la ligne (`\n`) sont conservés. |
| `checks` | recommandé | tableau | Contrôles de l'étape. S'il est absent ou vide, un contrôle « Étape réalisée sans difficulté » est ajouté automatiquement. |

### Champs d'un contrôle (`checks[]`)

Un contrôle peut s'écrire sous une **forme courte** (une simple chaîne, par exemple `"Le logo est visible"`) ou sous la forme d'un objet :

| Champ | Obligatoire | Type | Description |
|---|---|---|---|
| `id` | non | texte unique | Par défaut `<id de l'étape>.<n>`, par exemple `S1.2` |
| `label` | **oui** | texte | Le point à vérifier, formulé pour que la réponse soit oui ou non |
| `expected` | non | texte | Résultat attendu précis, affiché sous le libellé (« Attendu : … ») |
| `required` | non | booléen, `true` par défaut | `false` = facultatif : un contrôle facultatif non réalisé ne rend pas le parcours incomplet |
| `measure` | non | `"page_load"` | Affiche et enregistre le temps de chargement de la page (voir § 4) |
| `max_ms` | non | entier (ms) | Seuil associé à `measure` : la valeur s'affiche en vert ou en rouge selon qu'elle le respecte |

Les identifiants (étapes et contrôles confondus) doivent être **uniques** dans tout le fichier. Les champs inconnus sont ignorés : on peut donc en ajouter pour son propre outillage, par exemple `"ticket": "JIRA-123"`.

---

## 3. Format CSV

**Une ligne par contrôle.** Les lignes d'une même étape se suivent.

```csv
# title: Recette v2.3 — module devis
# base_url: https://staging.mon-appli.fr/
step_id;step_title;url;instructions;check_id;check;expected;required;measure;max_ms
S1;Ouvrir la liste des devis;devis;Depuis le menu, cliquer sur « Devis ».;S1.1;La liste s'affiche en moins de 2 secondes;;oui;page_load;2000
S1;;;;S1.2;Les devis sont triés du plus récent au plus ancien;;oui;;
S2;Créer un devis;devis/nouveau;"Saisir : client « Mme Martin », montant 12 500.";S2.1;Le devis est enregistré;Message « Devis enregistré »;oui;;
```

### Règles

- **Métadonnées** (facultatives) : lignes en tête de fichier de la forme `# clé: valeur`. Clés reconnues : `title`, `description`, `version`, `base_url`. Sans `title`, c'est le nom du fichier qui est utilisé.
- **En-tête** : obligatoire. Il doit contenir au minimum la colonne du titre d'étape et celle du contrôle. L'ordre des colonnes est libre et les colonnes inconnues sont ignorées.
- **Nouvelle étape** : une étape commence quand `step_id` change. Si `step_id` est vide, elle commence quand `step_title` change. Sur les lignes suivantes de la même étape, `step_title`, `url` et `instructions` peuvent rester vides.
- **Booléens** (`required`) : `oui`/`non`, `true`/`false`, `1`/`0`, `x`. Une cellule vide vaut `oui`.
- **Guillemets** : à utiliser si une cellule contient le séparateur ou un retour à la ligne. Un guillemet dans une cellule s'écrit en le doublant : `""`.
- Les lignes vides et les lignes commençant par `#` après l'en-tête sont ignorées.
- Les exports Excel en UTF-8 sont acceptés (BOM toléré).

### Noms de colonnes acceptés

Les noms sont insensibles à la casse et aux accents.

| Colonne | Alias acceptés |
|---|---|
| `step_id` | `etape_id`, `id_etape` |
| `step_title` | `etape`, `titre_etape` |
| `url` | `ecran`, `page` |
| `instructions` | `consignes`, `consigne` |
| `check_id` | `controle_id`, `id_controle` |
| `check` | `controle`, `verification`, `label` |
| `expected` | `attendu`, `resultat_attendu` |
| `required` | `obligatoire` |
| `measure` | `mesure` |
| `max_ms` | `seuil_ms`, `seuil` |

Le CSV le plus simple possible :

```csv
etape;controle
Se connecter;La page d'accueil s'affiche
;Le nom de l'utilisateur apparaît en haut à droite
Ouvrir un dossier;Le dossier s'ouvre en moins de 3 s
```

---

## 4. Mesure du temps de chargement (`measure: "page_load"`)

- La valeur provient de l'API *Navigation Timing* du navigateur : c'est la durée entre le début de la navigation et la fin de l'événement `load` de la page. Si `load` n'a pas eu lieu, l'extension utilise `DOMContentLoaded`.
- Elle s'affiche en direct dans la checklist et elle est **enregistrée quand le testeur tranche le contrôle** (✓ ou ✗). La valeur, le seuil et l'URL figurent dans la restitution.
- **Applications monopage (SPA)** : une navigation interne (changement de route sans rechargement) ne produit pas de nouvelle mesure. Le guide l'indique alors au testeur et lui demande de recharger l'écran (F5). Pour mesurer un écran précis d'une SPA, indiquez dans `instructions` de recharger la page, ou mettez son URL dans `url` : le bouton *Ouvrir l'écran* fait un chargement complet.
- Quand le critère est subjectif (« l'écran réagit rapidement »), formulez un contrôle ordinaire, sans `measure`.

---

## 5. Bonnes pratiques de rédaction

1. **Un contrôle = un fait vérifiable.** « Le devis est enregistré **et** un mail est envoyé » doit devenir deux contrôles. Le testeur doit pouvoir trancher en quelques secondes.
2. **Formuler le résultat, pas l'action.** L'action va dans `title` et `instructions`, le résultat observable dans `label` et `expected`.
3. **Donner les données de test** dans `instructions`. Exemple : « client : Mme Martin, montant : 12 500, date : aujourd'hui ».
4. **Un `expected` précis** quand c'est possible : texte exact d'un message, valeur calculée attendue, état d'un bouton.
5. **Taille raisonnable** : 5 à 15 étapes et 1 à 5 contrôles par étape. Pour un périmètre plus large, faire plusieurs parcours, par exemple un par fonctionnalité ou par profil utilisateur.
6. **Couvrir les cas d'erreur** : prévoir une étape avec une saisie invalide et vérifier le message affiché.
7. **Marquer `required: false`** les contrôles de confort (cosmétique, libellés) pour qu'ils ne bloquent pas le verdict.
8. **Ids stables** (`S1`, `S1.1`…) d'une version à l'autre du parcours, pour pouvoir comparer les campagnes.
9. **Aucun secret dans le fichier** (mots de passe, jetons). Indiquez plutôt « se connecter avec le compte de test *recette-gestionnaire* ».
10. **Ordre réaliste** : l'ordre des étapes doit être celui d'un utilisateur. Chaque étape part de l'état laissé par la précédente.

---

## 6. Valider un parcours avant de le livrer

- **À l'import**, l'extension affiche un aperçu, les avertissements (contrôle ajouté automatiquement, mesure inconnue…) et des **erreurs explicites** : étape sans titre, identifiant en double, numéro de ligne CSV fautive, JSON invalide…
- **Validation automatique d'un JSON** (en CI ou avant de commiter) :
  ```bash
  npx ajv-cli validate --spec=draft2020 -s parcours.schema.json -d mon-parcours.json
  ```
- **Emplacement conseillé dans un dépôt** : `recette/parcours-<fonctionnalité>.json`, livré avec la fonctionnalité, par exemple dans la même pull request.

---

## 7. Ce que contient la restitution

Le ZIP exporté en fin de recette contient `recette.json`. Quand la recette suivait un parcours, ce fichier comporte un bloc `scenario_results` :

```json
"scenario_results": {
  "scenario": { "title": "Recette v2.3 — module devis", "version": "2.3.0" },
  "verdict": "ko",
  "summary": { "checks_total": 6, "ok": 4, "ko": 1, "na": 0, "not_done": 1, "required_not_done": 0 },
  "steps": [
    {
      "id": "S2", "title": "Saisir et valider un devis", "status": "ko",
      "checks": [
        { "id": "S2.1", "label": "Le devis est enregistré", "required": true, "status": "ko",
          "at": "2026-11-28T09:41:12Z", "page_url": "https://…", "feedback_ids": ["R02"] },
        { "id": "S2.2", "label": "Le montant est formaté en euros", "required": false, "status": "not_done", "feedback_ids": [] }
      ]
    }
  ]
}
```

- `verdict` : `ok` (aucun KO et tous les contrôles obligatoires réalisés), `ko` (au moins un contrôle non conforme) ou `incomplete` (des contrôles obligatoires n'ont pas été réalisés).
- `status` d'un contrôle : `ok`, `ko`, `na` ou `not_done`. `status` d'une étape : `ok`, `ko`, `partial` ou `not_done`.
- `measure` (pour les contrôles mesurés) : `{ "type": "page_load", "value_ms": 1420, "max_ms": 2000, "within_threshold": true, "spa_navigation": false, "url": "…" }`.
- Les retours (`steps[]` de type `feedback`) portent `check_id` et/ou `step_id`. Leur capture annotée est dans `captures/Rxx.png`.

Une IA qui corrige les anomalies peut donc partir des contrôles `ko`, ouvrir les retours listés dans `feedback_ids` avec leurs captures, puis, une fois la correction faite, proposer de relancer le même parcours.

---

## 8. Pour une IA (Claude Code ou autre) : générer un parcours

**Entrées utiles** : la spécification ou la user story, les critères d'acceptation, le diff de la fonctionnalité (routes, écrans, messages), les données de test disponibles.

**Consignes à suivre** :

1. Produire **un fichier JSON** conforme à `parcours.schema.json`, avec `"schema": "recette-scenario/1.0"`.
2. Une étape par action utilisateur visible. Renseigner `url` quand la route est connue : relative si `base_url` est fourni, sinon absolue.
3. Dériver les contrôles **des critères d'acceptation**, un critère donnant un ou plusieurs contrôles. Ajouter les cas d'erreur et les cas limites (champ vide, valeur maximale, droits insuffisants).
4. Reprendre dans `expected` les **textes exacts** trouvés dans le code (messages de succès ou d'erreur, libellés).
5. Ajouter `measure: "page_load"` avec un `max_ms` seulement si une exigence de performance existe ou si l'écran est réputé lourd.
6. Ne jamais inclure de secrets. Désigner les comptes de test par leur nom.
7. Respecter les tailles conseillées (§ 5) et des ids stables `S<n>` / `S<n>.<m>`.

**Prompt type :**

> Lis `recette/FORMAT-PARCOURS.md` et `recette/parcours.schema.json`. À partir de la user story ci-dessous et du code de la fonctionnalité (routes et composants concernés), génère `recette/parcours-<fonctionnalité>.json` : un parcours de recette au format `recette-scenario/1.0` qui couvre chaque critère d'acceptation, les cas d'erreur principaux et un contrôle de temps de chargement sur l'écran principal. Utilise `base_url` = `<URL de l'environnement de recette>`. Valide le fichier contre le schéma, puis liste en 5 lignes ce que le parcours couvre et ce qu'il ne couvre pas.
