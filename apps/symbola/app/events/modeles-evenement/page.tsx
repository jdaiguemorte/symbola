// Lot 58 (EVT-08 ; D5 ; ADR 0097) — les modèles d'évènement de l'organisation : structures seulement
// (rétroplanning, programme, postes et lignes du budget sans montant, questionnaires, prestataires en
// option), jamais de donnée de client. Un modèle s'enregistre depuis la clôture d'un évènement.
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage, forme « modèles » (liste, puis le modèle dans
// sa fenêtre ou son écran) : l'en-tête commun, sa portée ; enregistrement inchangé.
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDate, type Locale } from "@symbola/i18n";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { requirePlanner } from "@/lib/guards";
import { listEventTemplates } from "@/modules/events/service";
import { isEventsModuleEnabled } from "../module-access";
import { removeTemplateAction } from "./actions";
import { CreateFromTemplateForm } from "./create-form";

export default async function EventTemplatesPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  if (!(await isEventsModuleEnabled(organizationId))) notFound();
  const t = await getTranslations("EventTemplates");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  const locale = (await getLocale()) as Locale;
  const templates = await listEventTemplates(organizationId);
  const [tPattern, scope] = await Promise.all([getTranslations("SettingsPattern"), settingsScopeLine({ scope: "agency", editors: "team", saving: "none", isOwner: auth.user.role === "owner" })]);
  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.eventTemplates.label")} hint={tPattern("headers.eventTemplates")} scope={scope} />
      <p>{t("subtitle")}</p>
      <ScreenHelp helpKey="eventTemplatesList" title={tHelp("eventTemplatesList.title")} body={tHelp("eventTemplatesList.body")} />
      {templates.length === 0 ? <p>{t("empty")}</p> : null}
      <ul className="plain-list stack" aria-label={t("listLabel")}>
        {templates.map((template) => (
          <li key={template.id} className="card stack">
            <h2>{template.name}</h2>
            <p className="muted">
              {t("counts", { tasks: template.taskCount, program: template.programCount, slots: template.slotCount })}
              {template.includesVendors ? ` · ${t("withVendors")}` : ""} · {formatDate(new Date(template.createdAt), locale)}
            </p>
            <CreateFromTemplateForm templateId={template.id} name={template.name} />
            <form action={removeTemplateAction} className="inline-form">
              <input type="hidden" name="templateId" value={template.id} />
              <button type="submit" className="button-link" aria-label={t("removeLabel", { name: template.name })}>
                <Trash2 aria-hidden="true" />
                {t("remove")}
              </button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
