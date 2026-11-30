// Lot 63c (UX-09, UX-13 ; ADR 0107, maquette M8) — les réglages d'un écran, interceptés : ils s'affichent
// dans le panneau latéral, au-dessus de l'écran courant, qui ne bouge pas. Chaque page de réglages contrôle
// elle-même la session, l'organisation, le rôle et le module (SEC-12).
// Lot 74l (G14, C-11 ; page 33) : « Réglages de « <écran> » », les rubriques de cet écran seulement (« Pour
// cet écran »), la rubrique choisie, et « Voir dans les Paramètres » avec un retour ici. Une clé inconnue,
// une rubrique voisine ou un mariage forgé (mal formé, ou d'une autre organisation) : page inexistante.
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requirePlanner } from "@/lib/guards";
import { getEvent, eventNames } from "@/modules/events/service";
import { SettingsPanel } from "@/app/ui/settings-panel";
import { readSettingsPanel, readSettingsReturn, rubricWithReturnHref, screenBackKey, screenText, settingsPanelHref, type PanelRubricKey } from "@/app/reglages/panels";
import TaskCategoriesSettingsPage from "@/app/events/parametres/taches/page";
import TaskTemplatesPage from "@/app/events/modeles/page";
import EventTypesSettingsPage from "@/app/events/parametres/types/page";
import SourcesSettingsPage from "@/app/events/parametres/sources/page";
import PipelineStagesSettingsPage from "@/app/events/parametres/etapes/page";
import EventsSettingsPage from "@/app/events/parametres/page";
import ProgramTemplatesPage from "@/app/events/modeles-programme/page";
import QuoteSettingsPage from "@/app/devis/parametres/page";
import DocumentsSettingsPage from "@/app/devis/parametres/documents/page";
import QuoteCatalogPage from "@/app/devis/catalogue/page";
import VendorTypesPage from "@/app/prestataires/parametres/page";
import VendorTagsPage from "@/app/prestataires/parametres/etiquettes/page";
import VendorDocumentSettingsPage from "@/app/prestataires/parametres/pieces/page";
import VendorTravelPage from "@/app/prestataires/parametres/trajet/page";

const NO_QUERY = Promise.resolve({});

function content(rubric: PanelRubricKey) {
  switch (rubric) {
    case "taskCategories":
      return <TaskCategoriesSettingsPage />;
    case "retroplanning":
      return <TaskTemplatesPage searchParams={NO_QUERY} />;
    case "eventTypes":
      return <EventTypesSettingsPage />;
    case "sourcesReasons":
      return <SourcesSettingsPage />;
    case "pipeline":
      return <PipelineStagesSettingsPage searchParams={NO_QUERY} />;
    case "budget":
      return <EventsSettingsPage searchParams={NO_QUERY} />;
    case "program":
      return <ProgramTemplatesPage searchParams={NO_QUERY} />;
    case "quoteSettings":
      return <QuoteSettingsPage />;
    case "quoteDocuments":
      return <DocumentsSettingsPage />;
    case "catalog":
      return <QuoteCatalogPage searchParams={NO_QUERY} />;
    case "vendorTypes":
      return <VendorTypesPage searchParams={NO_QUERY} />;
    case "vendorTags":
      return <VendorTagsPage searchParams={NO_QUERY} />;
    case "vendorDocuments":
      return <VendorDocumentSettingsPage />;
    case "vendorTravel":
      return <VendorTravelPage />;
  }
}

export default async function SettingsPanelPage({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const auth = await requirePlanner();
  const { key } = await params;
  const target = readSettingsPanel(key, await searchParams, auth.user.role === "owner");
  if (!target) notFound();
  const event = target.eventId ? await getEvent(auth.user.organizationId, target.eventId) : null;
  if (target.eventId && !event) notFound();
  const t = await getTranslations("SettingsPanel");
  const tMenu = await getTranslations("SettingsMenu");
  const tCommon = await getTranslations("Common");
  const screen = t(`screens.${screenText(target.screen)}`);
  const rubrics = target.rubrics.map((rubric) => ({
    key: rubric,
    label: tMenu(`rubrics.${rubric}.label`),
    href: settingsPanelHref(target.screen, rubric, target.eventId ?? undefined),
    current: rubric === target.rubric,
  }));
  return (
    <SettingsPanel
      words={{
        title: t("title", { screen }),
        back: tCommon(`settingsBack.${screenBackKey(target.screen)}`),
        close: tCommon("closePanel"),
        forScreen: t("forScreen"),
        seeAll: t("seeAll"),
        seeAllHint: t("seeAllHint"),
      }}
      rubrics={rubrics}
      fullHref={rubricWithReturnHref(target)}
      fallbackHref={readSettingsReturn(target.screen, target.eventId)!.href}
      // P-22 : ouvert depuis un mariage, le panneau redit que ce mariage ne change pas.
      notice={event && target.rubric === "budget" ? t("lines.budget.hint", { event: eventNames(event.clients, event.name) }) : undefined}
    >
      {content(target.rubric)}
    </SettingsPanel>
  );
}
