# ADR 0125 — Les couleurs de la marque : bleu pour l'action, crème pour le fond, orange au logo

- Statut : accepté (lot 70g ; décision de Julien du 30/11/2026)
- Date : 2026-11-30
- Complète : [0057](0057-charte-graphique-design-md.md) (les jetons de `DESIGN.md`, seules valeurs de la
  feuille de style) et [0116](0116-design-system.md) (le Design System, qui fixait les rôles du trio sans
  ses valeurs).
- Exigences : UX-14 (WCAG 2.2 AA), UX-13 (un seul patron), POR-08 (portail aux couleurs du planner).
  Spécification : [lot 70](../lots/lot-70-taches-et-transverse.md), § 5.7 et § 8.

## Contexte

La porte 2 de l'audit (`docs/audits/2026-11-ux-parcours/06-decisions-porte-2.md`, § 6) a retenu la
répartition A, « orange de marque seulement », pour un trio bleu, orange et crème qui remplace
l'émeraude #0F6E5C et le fond gris #F6F7F9. `DESIGN.md` en fixait les rôles sans valeurs. Julien a donné
les valeurs le 27/11/2026 — bleu électrique #0141CF, orange vif #FD6600, crème ivoire #F7F3EC — et décidé
le 30/11 qu'elles entrent dans le paquet 70g.

## Décision

1. **Le bleu #0141CF remplace l'émeraude dans le rôle `primary`, et lui seul** : bouton principal, lien,
   entrée active du menu, onglet ouvert, case cochée, interrupteur ouvert, focus. Ses deux nuances sont
   recalculées sur la même teinte : `primary-soft` #E8EEFB (fond de l'entrée active d'un menu, seul usage
   gardé) et `primary-strong` #0134A8 (survol et appui).
2. **Le crème #F7F3EC devient `ground`** : fond de page, fond du bandeau d'information (bordé de `line`),
   pastilles neutres, ligne survolée ou sélectionnée. Jamais un fond d'alerte.
3. **L'orange #FD6600 entre comme jeton `brand-accent`, réservé au logo** : le second anneau du logo du
   cadre (`app-shell.tsx`) et de l'icône de l'application (`brand-icon.tsx`, manifeste, favicon, icône
   Apple). `design-tokens.test.ts` refuse le jeton ailleurs dans `app/`, `lib/` et `modules/`. Les
   illustrations et écrans vides le prendront quand ils existeront.
4. **Ne changent pas** : l'encre et ses rôles, l'ambre, le rouge, les jetons de nuit du Jour J.
5. **Les teintes A15 et M8 suivent sur toute l'app** (la répartition A en rôles) : l'option active de
   chaque bascule et le filtre posé en encre pleine, texte blanc ; les bandeaux d'information et de
   confirmation (`[role="status"]`, `.notice` et les encadrés d'offre ou d'aide) en neutre bordé sur le
   crème ; les étapes franchies, l'avancement et les statuts « payé », « enregistré », « fait » hors de la
   couleur d'action. Sans cela, le bleu, bien plus visible que l'émeraude, aurait fait de chaque
   confirmation et de chaque ligne sélectionnée une action apparente.

## Contrastes (calculés par l'outil, `design-tokens.test.ts`)

| Paire | Rapport | Seuil |
| --- | --- | --- |
| blanc sur bleu `primary` | 7,90:1 | 4,5:1 |
| bleu sur crème `ground` | 7,14:1 | 4,5:1 |
| blanc sur `primary-strong` | 10,20:1 | 4,5:1 |
| bleu et `ink-muted` sur `primary-soft` | 6,79:1 et 5,21:1 | 4,5:1 |
| encre, `ink-muted`, ambre, rouge sur crème | 16,09 ; 5,48 ; 4,91 ; 5,91:1 | 4,5:1 |
| bord des champs `line-strong` sur crème | 3,07:1 | 3:1 |
| `night-accent` sur l'encre (bouton du message de retour) | 9,74:1 | 4,5:1 |
| encre sur orange | 6,00:1 | 4,5:1 |
| blanc sur orange | 2,97:1 | refusé : l'orange ne porte jamais de texte blanc |
| ambre et orange côte à côte | 1,83:1 | indiscernables par la clarté : l'orange n'entre dans aucune liste |

Toutes les valeurs données passent : aucune nuance n'a dû être proposée à la place. Le bord des champs
sur le crème passe de justesse (3,07:1) ; il ne doit pas s'éclaircir.

## Conséquences

- `DESIGN.md` donne les valeurs (§ « Colors », « La marque ») ; le test des jetons garde DESIGN.md et le
  thème identiques.
- Le manifeste de l'application installable (`theme_color`), son icône et le favicon prennent le bleu et
  l'orange par `brand-colors.ts`. Le portail des mariés prend le bleu quand l'organisation n'a pas de
  couleur (POR-08). Les PDF et les e-mails ne portaient pas l'émeraude : ils gardent la couleur de
  l'organisation (ADR 0046) ou le gris par défaut.
- Quatre parcours qui cherchaient le bouton principal par sa couleur (`rgb(15, 110, 92)`) cherchent le
  bleu (`rgb(1, 65, 207)`) ; les autres lisent le jeton.
- Le logo est une proposition : l'anneau extérieur bleu, les deux anneaux intérieurs en encre et en orange, en attendant le dessin
  définitif de la marque.
