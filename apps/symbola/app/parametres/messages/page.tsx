// Lot 38b (HUB-21 ; D10 ; ADR 0072) — Paramètres › Modèles de messages : les messages types de la
// planner, pour tous les évènements ou pour un type ; les deux modèles de départ s'ajoutent d'un
// geste ; un nouveau modèle se crée ici. Demande le module Évènements (CLAUDE.md § 2.2).
// Lot 74j (D7, G8 ; règle des modèles du lot 63) : au patron du 74h. Un modèle par ligne, ouvert dans sa
// page ; la liste reçoit les modèles de chaque sorte sans rien supposer de leur nombre (le lot 73f y
// ajoutera les relances d'un contrat et d'un devis) ; un seul bouton plein.
// Lot 73f (PRE-02, HUB-21 ; P10, critère 1) : « Relance d'un contrat » et « Relance d'un devis » sont là dès la
// première visite, dans la langue de l'écran ; elles se modifient comme les autres modèles.
import Link from "next/link";
import { EmptyState } from "@/app/ui/empty-state";
import { getLocale, getTranslations } from "next-intl/server";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { requirePlanner } from "@/lib/guards";
import { ensureEventTypes } from "@/lib/events/event-types";
import { isEventsModuleEnabled } from "@/app/events/module-access";
import { EMAIL_BODY_MAX, EMAIL_SUBJECT_MAX, ensureVendorReminderTemplates, listMessageTemplates, MESSAGE_TEMPLATE_NAME_MAX, messageTemplateVariables } from "@/modules/hub/service";
import { addStarterMessageTemplatesAction } from "./actions";
import { MessageTemplateForm } from "./message-template-form";

export default async function MessageTemplatesPage({ searchParams }: { searchParams: Promise<{ ajoutes?: string }> }) {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  const t = await getTranslations("MessageTemplates");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  const locale = (await getLocale()) === "en" ? "en" : "fr";

  if (!(await isEventsModuleEnabled(organizationId))) {
    return (
      <main>
        <h1>{tMenu("rubrics.messageTemplates.label")}</h1>
        <p>{t("unavailable")}</p>
      </main>
    );
  }

  await ensureVendorReminderTemplates(organizationId, locale);
  const [templates, eventTypes] = await Promise.all([listMessageTemplates(organizationId), ensureEventTypes(organizationId, locale)]);
  const typeLabel = new Map(eventTypes.map((type) => [type.id, type.label]));
  const added = (await searchParams).ajoutes;
  const [tPattern, scope] = await Promise.all([getTranslations("SettingsPattern"), settingsScopeLine({ scope: "agency", editors: "team", saving: "none", isOwner: auth.user.role === "owner" })]);

  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.messageTemplates.label")} hint={tPattern("wave3.headers.messageTemplates")} scope={scope} />
      <ScreenHelp helpKey="messageTemplates" title={tHelp("messageTemplates.title")} body={tHelp("messageTemplates.body")} />
      {added !== undefined && /^\d+$/.test(added) ? <p role="status">{t("startersAdded", { count: Number(added) })}</p> : null}
      {/* Lot 39c (UX-08) : l'écran vide enseigne. */}
      {/* Lot 67c (UX-08 ; R08) : le bouton de l'écran vide ajoute les modèles de départ ; un lien mène au formulaire. */}
      {templates.length === 0 ? (
        <EmptyState
          screen="messageTemplates"
          title={t("empty")}
          action={
            <>
              <form action={addStarterMessageTemplatesAction}>
                <button type="submit">{t("addStarters")}</button>
              </form>
              <Link href="#message-template-new-title" className="button-link">
                {t("writeOwn")}
              </Link>
            </>
          }
        />
      ) : null}
      {templates.length > 0 ? (
        <ul className="item-list" aria-label={t("title")}>
          {templates.map((template) => (
            <li key={template.id}>
              <h2>
                <Link href={`/parametres/messages/${template.id}`}>{template.name}</Link>
              </h2>
              <p className="meta">
                {t("summary", {
                  type: template.eventTypeId ? (typeLabel.get(template.eventTypeId) ?? t("allTypes")) : t("allTypes"),
                  language: t(`language.${template.locale}`),
                  version: template.version,
                })}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {templates.length > 0 ? (
        <form action={addStarterMessageTemplatesAction} id="modeles-de-depart">
          <button type="submit" className="button-ghost">
            {t("addStarters")}
          </button>
        </form>
      ) : null}
      <section aria-labelledby="message-template-new-title" className="settings-block">
        <h2 id="message-template-new-title">{t("newTitle")}</h2>
        <MessageTemplateForm
          eventTypes={eventTypes.map((type) => ({ id: type.id, label: type.label }))}
          variables={messageTemplateVariables(locale).map((variable) => ({ key: variable.key, token: variable.token, description: t(`variables.${variable.key}`) }))}
          limits={{ name: MESSAGE_TEMPLATE_NAME_MAX, subject: EMAIL_SUBJECT_MAX, body: EMAIL_BODY_MAX }}
          locale={locale}
          secondary
        />
      </section>
    </main>
  );
}
