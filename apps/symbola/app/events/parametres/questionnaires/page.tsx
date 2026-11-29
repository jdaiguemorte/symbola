// Lot 45 (HUB-21, POR-07 ; D6 ; ADR 0090) — Paramètres › Questionnaires : les modèles de l'organisation
// (découverte, cérémonie, musiques, détails pratiques…), pour tous les évènements ou pour un type,
// duplicables et versionnés ; un questionnaire déjà envoyé garde sa version.
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage, forme « modèles » (liste, puis le modèle dans
// sa fenêtre ou son écran) : l'en-tête commun, sa portée ; enregistrement inchangé.
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { ScreenHelp } from "@/app/screen-help";
import { requirePlanner } from "@/lib/guards";
import { listEventTypes, listQuestionnaireTemplates } from "@/modules/events/service";
import { isEventsModuleEnabled } from "../../module-access";
import { CreateQuestionnaireForm, StarterQuestionnairesButton, TemplateRowActions } from "./template-list-forms";

export default async function QuestionnaireTemplatesPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  if (!(await isEventsModuleEnabled(organizationId))) notFound();
  const t = await getTranslations("QuestionnaireTemplates");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  const [templates, types] = await Promise.all([listQuestionnaireTemplates(organizationId), listEventTypes(organizationId)]);
  const typeLabel = (id: string | null) => (id ? (types.find((type) => type.id === id)?.label ?? t("allEvents")) : t("allEvents"));
  const [tPattern, scope] = await Promise.all([getTranslations("SettingsPattern"), settingsScopeLine({ scope: "agency", editors: "team", saving: "none", isOwner: auth.user.role === "owner" })]);
  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.questionnaires.label")} hint={tPattern("headers.questionnaires")} scope={scope} />
      <ScreenHelp helpKey="questionnaireTemplates" title={tHelp("questionnaireTemplates.title")} body={tHelp("questionnaireTemplates.body")} />
      <p>{t("intro")}</p>
      <StarterQuestionnairesButton />
      <section className="card stack" aria-labelledby="questionnaire-list-title">
        <h2 id="questionnaire-list-title">{t("listTitle")}</h2>
        {templates.length === 0 ? <p className="meta">{t("empty")}</p> : null}
        <ul className="plain-list stack">
          {templates.map((template) => (
            <li key={template.id} className="row-wrap">
              <Link href={`/events/parametres/questionnaires/${template.id}`}>{template.name}</Link>
              <span className="meta">{t("summary", { questions: template.questionCount, version: template.version, type: typeLabel(template.eventTypeId) })}</span>
              <TemplateRowActions templateId={template.id} name={template.name} />
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <CreateQuestionnaireForm />
      </section>
    </main>
  );
}
