// Lot 39c (UX-08 ; D11 ; spécification lot 39) — l'écran vide enseigne : une action principale, un
// exemple, et une aide lue en trente secondes avec le lien vers l'aide complète. Même forme partout.
//
// Lot 74c (UX-08, HUB-10 ; C-69, C-15, C-68, P-05, P-08 ; spécification du lot 74, § 6.3 ; page 24 des maquettes
// du lot 68) — le gabarit généralisé, dans cet ordre et sans rien autour : un titre qui dit ce qui viendra (pas
// « aucun » : la ligne « Aucun … pour l'instant » reste au-dessus, en petit) ; une phrase et un exemple ; ce qui
// manque d'abord, quand l'action n'est pas encore possible (une ligne neutre, pas une erreur) ; **la seule action
// principale** de l'écran ; l'autre voie (la reprise d'un fichier), en ligne à part ; l'aide (l'exemple à
// ouvrir, l'aide de l'écran). Pas de visite. Trois textes par écran, jamais les mêmes : `empty` (rien encore),
// `filtered` (« 0 … sur N avec ces filtres », action « Effacer les filtres »), `done` (tout est passé ou fait).
import Link from "next/link";
import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

export type EmptyStateKey = "events" | "tasks" | "contacts" | "vendors" | "quotes" | "documents" | "taskTemplates" | "programTemplates" | "quoteTemplates" | "messageTemplates" | "payments" | "trash";
export type EmptyStateVariant = "empty" | "filtered" | "done";

// Les textes de chaque écran (`EmptyStates.<écran>`) : `empty` partout ; `filtered` quand l'écran a des filtres
// ou une recherche ; `done` quand sa liste peut être toute passée. empty-state-74c.test.ts le vérifie dans fr.json
// et en.json. « Tâches » (lot 70d) et le carnet (lot 73b) portent déjà leurs trois textes dans leur espace.
export const EMPTY_STATE_VARIANTS: Record<EmptyStateKey, readonly EmptyStateVariant[]> = {
  events: ["empty", "filtered", "done"],
  tasks: ["empty"],
  contacts: ["empty", "filtered"],
  vendors: ["empty"],
  quotes: ["empty", "filtered"],
  documents: ["empty"],
  taskTemplates: ["empty"],
  programTemplates: ["empty"],
  quoteTemplates: ["empty"],
  messageTemplates: ["empty"],
  payments: ["empty"],
  trash: ["empty"],
};

// « Lire l'aide de cet écran » : la fiche d'aide de l'écran (lib/help/screens.ts) ; sans fiche, le centre d'aide.
export const EMPTY_STATE_HELP: Record<EmptyStateKey, string | null> = {
  events: "eventsList",
  tasks: "allTasks",
  contacts: "contactsList",
  vendors: "vendorBook",
  quotes: "allQuotes",
  documents: "eventDocuments",
  taskTemplates: "eventsTemplates",
  programTemplates: "eventsProgramTemplates",
  quoteTemplates: "quotesTemplates",
  messageTemplates: "messageTemplates",
  payments: "quotesPayments",
  trash: null,
};

type Props = {
  screen: EmptyStateKey;
  variant?: EmptyStateVariant;
  // Les valeurs des textes `filtered` et `done` ({ total }, { count }…).
  values?: Record<string, string | number>;
  // La ligne « Aucun … pour l'instant » déjà connue de l'écran (sinon, celle de l'écran vide commun).
  title?: string;
  // L'action principale : un lien (`actionHref`, libellé `EmptyStates.<écran>.action`) ou un bouton qui fait la
  // chose (`action`). Lot 67c : un lien vers une ancre de la même page, déjà sous les yeux, n'est pas une action.
  actionHref?: string;
  action?: ReactNode;
  // Lot 74c : l'action de l'état vide est le bouton plein de l'écran ; `primary={false}` quand l'écran a déjà le
  // sien (un onglet de la fiche) ou que l'action n'en est pas une (revenir à l'accueil).
  primary?: boolean;
  prerequisite?: ReactNode;
  other?: ReactNode;
  // « Envie de voir avant ? » : l'exemple à ouvrir (un bouton qui le crée, ou un lien vers l'exemple en cours).
  example?: ReactNode;
  helpHref?: string;
  // Lot 74c : la cible de la visite de l'écran vide (tours.json, bulles « empty ») ; l'autre voie prend `<tour>-other`.
  tour?: string;
};

export async function EmptyState({ screen, variant = "empty", values, title, actionHref, action, primary = true, prerequisite, other, example, helpHref, tour }: Props) {
  const t = await getTranslations("EmptyStates");
  const id = `vide-${screen}`;
  const helpKey = EMPTY_STATE_HELP[screen];
  const help = helpHref ?? (helpKey ? `/aide/ecrans/${helpKey}` : "/aide");
  if (variant !== "empty") {
    return (
      <section className="empty-state" data-variant={variant} aria-labelledby={id}>
        <h2 id={id}>{t(`${screen}.${variant}.title`, values)}</h2>
        <p>{t(`${screen}.${variant}.body`, values)}</p>
        {action ? <div className="row-wrap">{action}</div> : null}
      </section>
    );
  }
  return (
    <section className="empty-state" data-variant="empty" data-tour={tour} aria-labelledby={id}>
      <p className="empty-state-kicker">{title ?? t(`${screen}.title`)}</p>
      <h2 id={id}>{t(`${screen}.heading`)}</h2>
      <p>{t(`${screen}.help`)}</p>
      <p className="meta">{t(`${screen}.example`)}</p>
      {prerequisite ? <p className="empty-state-prerequisite">{prerequisite}</p> : null}
      {action || actionHref ? (
        <div className="row-wrap">
          {action}
          {!action && actionHref ? (
            <Link href={actionHref} className={primary ? "button-link button-link-primary" : "button-link"}>
              {t(`${screen}.action`)}
            </Link>
          ) : null}
        </div>
      ) : null}
      {other ? (
        <p className="empty-state-other" data-tour={tour ? `${tour}-other` : undefined}>
          {other}
        </p>
      ) : null}
      <div className="empty-state-help">
        {example ? (
          <>
            {t("seeFirst")} {example}
            <span aria-hidden="true"> · </span>
          </>
        ) : null}
        <Link href={help}>{t("moreHelp")}</Link>
      </div>
    </section>
  );
}

// « Effacer les filtres » : un bouton secondaire, le seul bouton plein reste celui de l'en-tête.
export async function ClearFiltersLink({ href }: { href: string }) {
  const t = await getTranslations("EmptyStates");
  return (
    <Link href={href} className="button-link">
      {t("clearFilters")}
    </Link>
  );
}
