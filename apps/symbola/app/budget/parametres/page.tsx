// Lot 28a (BUD-02) — la répartition du budget. Lot 74g (§ 7.1) : avec le module Évènements, elle est le
// second bloc de « Budget : postes de départ et répartition » (/events/parametres#repartition), où cette
// adresse mène ; sans lui, elle reste la rubrique, sous le même titre. Lot 74i : l'en-tête commun du patron.
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requirePlanner } from "@/lib/guards";
import { PageTour } from "@/app/page-tour";
import { loadPageTour } from "@/lib/help/page-tour";
import { isEventsModuleEnabled } from "@/app/events/module-access";
import { BUDGET_ALLOCATION_ANCHOR } from "@/app/settings-menu";
import { isBudgetModuleEnabled } from "../module-access";
import { AllocationBlock } from "./allocation-block";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";

export default async function BudgetSettingsPage({ searchParams }: { searchParams: Promise<{ visite?: string }> }) {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;

  const t = await getTranslations("Budget");
  const tHelp = await getTranslations("Help");
  const tMenu = await getTranslations("SettingsMenu");
  const title = tMenu("rubrics.budget.label");

  if (!(await isBudgetModuleEnabled(organizationId))) {
    return (
      <main>
        <h1>{title}</h1>
        <p>{t("moduleUnavailable")}</p>
      </main>
    );
  }
  const { visite } = await searchParams;
  if (await isEventsModuleEnabled(organizationId)) redirect(`/events/parametres${visite ? `?visite=${encodeURIComponent(visite)}` : ""}#${BUDGET_ALLOCATION_ANCHOR}`);

  const [tPattern, scope] = await Promise.all([getTranslations("SettingsPattern"), settingsScopeLine({ scope: "agency", editors: "team", saving: "auto", isOwner: auth.user.role === "owner" })]);
  return (
    <main className="stack">
      <SettingsHeader title={title} hint={tPattern("headers.budget")} scope={scope} />
      <PageTour {...await loadPageTour(auth.user.id, "budget", visite)} helpKey="budgetSettings" helpTitle={title} helpBody={tHelp("budgetSettings.body")} />
      <div id={BUDGET_ALLOCATION_ANCHOR} className="settings-fused-block">
        <AllocationBlock organizationId={organizationId} heading="h2" />
      </div>
    </main>
  );
}
