// Lot 63c (EVT-07, CRM-02, UX-13 ; maquette M7) — un seul en-tête pour les trois vues des évènements.
// Lot 72f (C-29, P-08, G14 ; page 17 des maquettes du lot 68) : « Évènements · 6 évènements à venir » ; à droite,
// la bascule « Liste · Colonnes · Calendrier » en encre (M8), « Nouvel évènement », seul bouton plein (la
// fenêtre du lot 70e), et le menu « ⋯ » : « Reprendre et importer », puis la section « Réglages ». Les vues
// gardent les filtres de la liste (critère 5).
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/app/ui/page-header";
import { screenSettingsSection } from "@/app/reglages/screen-settings";
import { ScreenMenu } from "@/app/ui/screen-menu";

export type EventsView = "list" | "pipeline" | "calendar";

// Les réglages de la liste qui suivent d'une vue à l'autre (filtres, période, tri).
export const LIST_KEEP_KEYS = ["tab", "search", "status", "source", "origine", "year", "planner", "tri", "sens"] as const;

export function keptQuery(query: Partial<Record<string, string | string[] | undefined>>): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of LIST_KEEP_KEYS) {
    const value = query[key];
    const first = Array.isArray(value) ? value[0] : value;
    if (first) params.set(key, first.slice(0, 200));
  }
  return params;
}

function viewHref(view: EventsView, keep: URLSearchParams): string {
  const params = new URLSearchParams(keep);
  if (view === "calendar") params.set("affichage", "calendrier");
  const text = params.toString();
  const path = view === "pipeline" ? "/events/pipeline" : "/events";
  return text ? `${path}?${text}` : path;
}

const VIEWS: { view: EventsView; key: "viewList" | "viewColumns" | "viewCalendar" }[] = [
  { view: "list", key: "viewList" },
  { view: "pipeline", key: "viewColumns" },
  { view: "calendar", key: "viewCalendar" },
];

// Lot 74c (UX-08 ; C-69, P-05, P-08 ; page 24 des maquettes du lot 68) : tant que l'espace n'a aucun évènement,
// ni vues ni bouton plein dans l'en-tête ; « Nouvel évènement », « Reprendre et importer » et les réglages passent
// au menu « ⋯ » commun (le seul bouton plein est celui de l'état vide).
// Lot 74l (G14, C-11) : la section « Réglages » dit ce qu'elle règle (« Régler les évènements… ») et ouvre le
// panneau des réglages de la liste (types et termes, sources et motifs, étapes des demandes).
export async function EventsHeader({ view, upcoming, keep = new URLSearchParams(), empty = false, isOwner }: { view: EventsView; upcoming?: number; keep?: URLSearchParams; empty?: boolean; isOwner: boolean }) {
  const t = await getTranslations("Events");
  const tList = await getTranslations("EventsList");
  const tEmpty = await getTranslations("EmptyStates");
  const settings = await screenSettingsSection("evenements", { isOwner });
  if (empty) {
    return (
      <PageHeader
        title={t("title")}
        actions={
          // La classe du menu de la liste : sur téléphone, l'en-tête n'y garde que lui (lot-72f-liste.css).
          <span className="events-header-menu" data-tour="events-settings">
          <ScreenMenu
            label={tEmpty("menuLabel", { screen: t("title") })}
            items={[
              { label: t("newEvent"), href: "/events/new" },
              { label: t("importAndTakeOver"), href: "/import?type=evenements#import-form" },
            ]}
            sections={[settings]}
          />
          </span>
        }
      />
    );
  }
  return (
    <PageHeader
      title={t("title")}
      subtitle={upcoming === undefined ? undefined : tList("subtitle", { count: upcoming })}
      actions={
        <>
          <nav aria-label={t("viewLabel")} className="segmented events-views" data-tour="events-views">
            {VIEWS.map((entry) => (
              <Link key={entry.view} href={viewHref(entry.view, keep)} aria-current={entry.view === view ? "page" : undefined}>
                {t(entry.key)}
              </Link>
            ))}
          </nav>
          {/* Lot 70e (D8, C-03) : une seule entrée, « Nouvel évènement ». */}
          <Link className="button-link button-link-primary" href="/events/new" data-tour="new-prospect">
            {t("newEvent")}
          </Link>
          {/* Lot 63b (HUB-14), 71b (I6) : « Reprendre et importer » ; les réglages s'ouvrent dans le panneau. */}
          <span className="events-header-menu" data-tour="events-settings">
            <ScreenMenu
              label={tList("moreActions")}
              items={[
                ...VIEWS.filter((entry) => entry.view !== view).map((entry) => ({ href: viewHref(entry.view, keep), label: t(entry.key), phoneOnly: true })),
                { label: t("importAndTakeOver"), href: "/import?type=evenements#import-form" },
              ]}
              sections={[settings]}
            />
          </span>
        </>
      }
    />
  );
}
