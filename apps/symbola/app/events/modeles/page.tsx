// PRD-EVT-04 — modèles de rétroplanning de l'organisation. Lot 21 (L21-EVT-22,
// décision 4) : comme le Programme du jour J, la liste des modèles ; un clic
// ouvre le détail. « Nouveau modèle » demande le nom dans le panneau latéral,
// puis ouvre le modèle créé.
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage, forme « modèles » (liste, puis le modèle dans
// sa fenêtre ou son écran) : l'en-tête commun, sa portée ; enregistrement inchangé.
import { ScreenMain } from "@/app/ui/screen-main";
import Link from "next/link";
import { EmptyState } from "@/app/ui/empty-state";
import { ScreenMenu } from "@/app/ui/screen-menu";
import { ChevronRight, Plus } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { SidePanel } from "@/app/ui/side-panel";
import { listTaskTemplates } from "@/modules/events/service";
import { requirePlanner } from "@/lib/guards";
import { isEventsModuleEnabled } from "../module-access";
import { offsetLabel } from "./offset-label";
import { CreateTaskTemplateForm, LoadStarterRetroplanningForm } from "./template-forms";

const PATH = "/events/modeles";

export default async function TaskTemplatesPage({ searchParams }: { searchParams: Promise<{ nouveau?: string }> }) {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;

  const t = await getTranslations("Events");

  const tMenu = await getTranslations("SettingsMenu");
  const tEmpty = await getTranslations("EmptyStates");
  const tHelp = await getTranslations("Help");
  const tCommon = await getTranslations("Common");
  if (!(await isEventsModuleEnabled(organizationId))) {
    return (
      <ScreenMain>
        <h1>{tMenu("rubrics.retroplanning.label")}</h1>
        <p>{t("moduleUnavailable")}</p>
      </ScreenMain>
    );
  }
  const templates = await listTaskTemplates(organizationId);
  const creating = (await searchParams).nouveau === "1";

  const [tPattern, scope] = await Promise.all([getTranslations("SettingsPattern"), settingsScopeLine({ scope: "agency", editors: "team", saving: "none", isOwner: auth.user.role === "owner" })]);
  return (
    <ScreenMain>
      <SettingsHeader
        title={tMenu("rubrics.retroplanning.label")}
        hint={tPattern("headers.retroplanning")}
        scope={scope}
        // Lot 74c (UX-08 ; C-69, P-05) : sans modèle, le seul bouton plein est celui de l'état vide ; « Nouveau
        // modèle » passe au menu « ⋯ » de l'en-tête.
        actions={
          templates.length === 0 ? (
            <ScreenMenu label={tEmpty("menuLabel", { screen: tMenu("rubrics.retroplanning.label") })} items={[{ label: t("newTemplateButton"), href: `${PATH}?nouveau=1`, keepScroll: true }]} />
          ) : (
            <Link href={`${PATH}?nouveau=1`} scroll={false} className="button-link button-link-primary">
              <Plus aria-hidden="true" />
              {t("newTemplateButton")}
            </Link>
          )
        }
      />
      <ScreenHelp helpKey="eventsTemplates" title={tHelp("eventsTemplates.title")} body={tHelp("eventsTemplates.body")} />
      <p>{t("taskTemplatesIntro")}</p>

      {templates.length === 0 ? (
        // Lot 39c (UX-08) : l'écran vide enseigne.
        <EmptyState screen="taskTemplates" title={t("noTaskTemplates")} actionHref={`${PATH}?nouveau=1`} />
      ) : (
        <ul className="template-list" aria-label={t("taskTemplatesTitle")}>
          {templates.map((template) => {
            const offsets = template.items.map((item) => item.offsetDays);
            return (
              <li key={template.id}>
                <Link href={`${PATH}/${template.id}`} className="template-row">
                  <span className="template-name">{template.name}</span>
                  <span className="meta">{t("templateTaskCount", { count: template.items.length })}</span>
                  <span className="meta">
                    {offsets.length > 0 ? t("templateSpan", { start: offsetLabel(t, Math.min(...offsets)), end: offsetLabel(t, Math.max(...offsets)) }) : ""}
                  </span>
                  <ChevronRight aria-hidden="true" className="template-chevron" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <LoadStarterRetroplanningForm />

      {creating ? (
        <SidePanel title={t("newTaskTemplateTitle")} closeHref={PATH} closeLabel={tCommon("closePanel")}>
          <CreateTaskTemplateForm />
        </SidePanel>
      ) : null}
    </ScreenMain>
  );
}
