// Lot 38b (HUB-21 ; D10 ; ADR 0072) — un modèle de message : le modifier (un texte changé fait une
// version), relire et restaurer ses versions, le dupliquer, le supprimer (confirmé).
// Lot 73f (PRE-02 ; P10) : une relance d'un prestataire a ses propres variables, « Revenir au texte de départ »
// (une version de plus), ni type d'évènement ni « Dupliquer » (une copie perdrait sa clé et ses variables).
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { formatDateTime, type Locale } from "@symbola/i18n";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { requirePlanner } from "@/lib/guards";
import { ensureEventTypes } from "@/lib/events/event-types";
import { isEventsModuleEnabled, isValidId } from "@/app/events/module-access";
import { EMAIL_BODY_MAX, EMAIL_SUBJECT_MAX, getMessageTemplate, isVendorReminderStarterKey, MESSAGE_TEMPLATE_NAME_MAX, messageTemplateVariables } from "@/modules/hub/service";
import { deleteMessageTemplateAction, duplicateMessageTemplateAction, resetMessageTemplateAction, restoreMessageTemplateAction } from "../actions";
import { MessageTemplateForm } from "../message-template-form";

export default async function MessageTemplatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ restaure?: string; depart?: string }> }) {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  const { id } = await params;
  if (!isValidId(id) || !(await isEventsModuleEnabled(organizationId))) notFound();
  const template = await getMessageTemplate(organizationId, id);
  if (!template) notFound();
  const t = await getTranslations("MessageTemplates");
  const tReminder = await getTranslations("ReminderTemplates");
  const tHelp = await getTranslations("Help");
  const uiLocale = (await getLocale()) as Locale;
  const eventTypes = await ensureEventTypes(organizationId, uiLocale);
  const typeLabel = template.eventTypeId ? (eventTypes.find((type) => type.id === template.eventTypeId)?.label ?? t("allTypes")) : t("allTypes");
  const { restaure: restored, depart: reset } = await searchParams;
  const reminder = isVendorReminderStarterKey(template.starterKey);
  // Lot 74j (D7, G8 ; règle des modèles du lot 63) : la page d'un modèle, sous l'en-tête commun.
  const [tPattern, scope] = await Promise.all([getTranslations("SettingsPattern"), settingsScopeLine({ scope: "agency", editors: "team", saving: "none", isOwner: auth.user.role === "owner" })]);

  return (
    <main className="stack">
      <Link href="/parametres/messages" className="back-link">
        <ArrowLeft aria-hidden="true" />
        {t("back")}
      </Link>
      <SettingsHeader title={template.name} hint={tPattern("wave3.headers.messageTemplate")} scope={scope} />
      <p className="meta">{t("summary", { type: typeLabel, language: t(`language.${template.locale}`), version: template.version })}</p>
      <ScreenHelp helpKey="messageTemplates" title={tHelp("messageTemplates.title")} body={tHelp("messageTemplates.body")} />
      {reminder ? <p>{tReminder("note")}</p> : null}
      {restored ? <p role="status">{t("restored")}</p> : null}
      {reset ? <p role="status">{tReminder("resetDone")}</p> : null}
      <MessageTemplateForm
        key={restored ?? reset ?? "modele"}
        template={{ id: template.id, name: template.name, eventTypeId: template.eventTypeId, subject: template.subject, body: template.body }}
        eventTypes={eventTypes.map((type) => ({ id: type.id, label: type.label }))}
        variables={messageTemplateVariables(template.locale, template.starterKey).map((variable) => ({
          key: variable.key,
          token: variable.token,
          description: reminder && (variable.key === "first_name" || variable.key === "vendor" || variable.key === "slot") ? tReminder(`variables.${variable.key}`) : t(`variables.${variable.key}`),
        }))}
        limits={{ name: MESSAGE_TEMPLATE_NAME_MAX, subject: EMAIL_SUBJECT_MAX, body: EMAIL_BODY_MAX }}
        locale={template.locale}
        withEventType={!reminder}
      />

      <details className="settings-block">
        <summary>{t("versionsTitle", { count: template.versions.length })}</summary>
        <ul className="item-list" aria-label={t("versionsTitle", { count: template.versions.length })}>
          {template.versions.map((version) => (
            <li key={version.version}>
              <h3>
                {t("versionLine", { version: version.version, date: formatDateTime(new Date(version.createdAt), uiLocale) })}
                {version.version === template.version ? ` (${t("current")})` : null}
              </h3>
              <p>
                <strong>{version.subject}</strong>
              </p>
              <p className="message-text">{version.body}</p>
              {version.version === template.version ? null : (
                <form action={restoreMessageTemplateAction}>
                  <input type="hidden" name="templateId" value={template.id} />
                  <input type="hidden" name="version" value={version.version} />
                  <button type="submit" className="button-ghost">
                    {t("restore", { version: version.version })}
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </details>

      <div className="row-wrap">
        {template.starterKey ? (
          <form action={resetMessageTemplateAction}>
            <input type="hidden" name="templateId" value={template.id} />
            <button type="submit" className="button-ghost">
              {tReminder("reset")}
            </button>
          </form>
        ) : null}
        {reminder ? null : (
          <form action={duplicateMessageTemplateAction}>
            <input type="hidden" name="templateId" value={template.id} />
            <button type="submit" className="button-ghost">
              {t("duplicate")}
            </button>
          </form>
        )}
        {/* Lot 39a (UX-07 ; ADR 0073) : le modèle va à la corbeille, « Annuler » pendant dix secondes. */}
        <form action={deleteMessageTemplateAction}>
          <input type="hidden" name="templateId" value={template.id} />
          <button type="submit" className="link-button">
            {t("delete")}
          </button>
        </form>
      </div>
    </main>
  );
}
