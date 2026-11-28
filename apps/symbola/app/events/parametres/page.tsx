// PRD-EVT-03 / L12-EVT-17, refait au lot 13 (L13-HUB-16) — rubrique « Lignes du budget »
// des Paramètres : tableau aligné (icône, ligne, actions) ; ajouter ou
// modifier une ligne ouvre le panneau latéral (?ligne=nouvelle ou ?ligne=id).
// Lot 74g (§ 7.1) : « Budget : postes de départ et répartition », une rubrique, deux blocs : les postes de
// chaque nouveau mariage (module Évènements, la titulaire les change) et, avec le module Budget, leur
// part dans l'enveloppe (#repartition), où mène /budget/parametres.
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun dit les deux portées (la titulaire
// change les postes, l'équipe règle la répartition) ; le seuil s'enregistre seul. Les postes gardent leur
// glisser-déposer et « Monter » / « Descendre » (enregistrés aussitôt et annoncés, lot 13).
import { ScreenMain } from "@/app/ui/screen-main";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ScreenHelp } from "@/app/screen-help";
import { listDefaultVendorSlots } from "@/modules/events/service";
import { requirePlanner } from "@/lib/guards";
import { isEventsModuleEnabled } from "../module-access";
import { LoadStarterVendorSlotsForm } from "./default-vendor-slot-forms";
import { AddBudgetLineForm, EditBudgetLineForm } from "./budget-line-panel-forms";
import { SortableBudgetLines } from "./sortable-budget-lines";
import { SidePanel } from "@/app/ui/side-panel";
import { PageTour } from "@/app/page-tour";
import { loadPageTour } from "@/lib/help/page-tour";
import { BUDGET_ALLOCATION_ANCHOR } from "@/app/settings-menu";
import { isBudgetModuleEnabled } from "@/app/budget/module-access";
import { AllocationBlock } from "@/app/budget/parametres/allocation-block";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";

const BASE = "/events/parametres";

export default async function EventsSettingsPage({ searchParams }: { searchParams: Promise<{ ligne?: string; visite?: string }> }) {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;

  const t = await getTranslations("Events");
  const tHelp = await getTranslations("Help");
  const tCommon = await getTranslations("Common");
  const tMenu = await getTranslations("SettingsMenu");
  const tBudget = await getTranslations("Budget");
  const title = tMenu("rubrics.budget.label");
  if (!(await isEventsModuleEnabled(organizationId))) {
    return (
      <ScreenMain>
        <h1>{title}</h1>
        <p>{t("moduleUnavailable")}</p>
      </ScreenMain>
    );
  }
  const { ligne, visite } = await searchParams;
  const budget = await isBudgetModuleEnabled(organizationId);
  const lines = await listDefaultVendorSlots(organizationId);
  const isOwner = auth.user.role === "owner";
  const editing = isOwner && ligne && ligne !== "nouvelle" ? lines.find((line) => line.id === ligne) : undefined;
  const adding = ligne === "nouvelle";
  const [tPattern, scope] = await Promise.all([getTranslations("SettingsPattern"), settingsScopeLine({ scope: "agency", editors: budget ? "team" : "owner", saving: "mixed", isOwner })]);

  return (
    <ScreenMain className="stack">
      <SettingsHeader title={title} hint={tPattern("headers.budget")} scope={budget ? `${scope} · ${tPattern("budget.linesOwner")}` : scope} />
      {/* Avec le module Budget, la visite guidée de la répartition (lot 63f) porte aussi l'aide de l'écran. */}
      {budget ? (
        <PageTour {...await loadPageTour(auth.user.id, "budget", visite)} helpKey="eventsSettings" helpTitle={title} helpBody={`${tHelp("eventsSettings.body")} ${tHelp("budgetSettings.body")}`} />
      ) : (
        <ScreenHelp helpKey="eventsSettings" title={tHelp("eventsSettings.title")} body={tHelp("eventsSettings.body")} />
      )}
      <div className="settings-fused-block">
      <div className="section-head">
        <h2 id="postes-title">{t("defaultVendorSlotsTitle")}</h2>
        <Link href={`${BASE}?ligne=nouvelle`} scroll={false} className="button-link button-link-primary">
          {t("addBudgetLineButton")}
        </Link>
      </div>
      <p>{t("defaultVendorSlotsIntro")}</p>
      {lines.length > 1 ? <p className="muted">{t("defaultVendorSlotsReorderHint")}</p> : null}

      {lines.length === 0 ? (
        <p>{t("noDefaultVendorSlots")}</p>
      ) : (
        <SortableBudgetLines
          lines={lines.map((line) => ({ id: line.id, label: line.label, icon: line.icon }))}
          isOwner={isOwner}
          base={BASE}
          editingId={editing?.id ?? null}
        />
      )}
      {/* Toujours au même endroit : son message de succès survit à l'apparition du tableau. */}
      <LoadStarterVendorSlotsForm />
      </div>
      {budget ? (
        <div id={BUDGET_ALLOCATION_ANCHOR} className="settings-fused-block">
          <h2 id="repartition-title">{tBudget("settingsTitle")}</h2>
          <AllocationBlock organizationId={organizationId} heading="h3" />
        </div>
      ) : null}

      {editing ? (
        <SidePanel title={t("editBudgetLine", { label: editing.label })} closeHref={BASE} closeLabel={tCommon("closePanel")}>
          <EditBudgetLineForm key={editing.id} line={editing} />
        </SidePanel>
      ) : null}
      {adding ? (
        <SidePanel title={t("addBudgetLineTitle")} closeHref={BASE} closeLabel={tCommon("closePanel")}>
          <AddBudgetLineForm />
        </SidePanel>
      ) : null}
    </ScreenMain>
  );
}
