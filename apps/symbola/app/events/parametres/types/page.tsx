// Lot 16 (ADR 0045) — rubrique « Types d'événements » des Paramètres : le type
// d'un événement dit qui sont ses clients (les mariés, ou un client), et donc
// le vocabulaire de ses écrans.
// Lot 74g (§ 7.1) : « Types d'évènements et termes des clients », une rubrique, deux blocs ; l'ancienne
// adresse des termes (/events/parametres/termes) mène au second (#termes).
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun ; les deux blocs en listes
// éditables, « ✓ Enregistré » sur la ligne, les autres actions au menu « ⋯ » de la ligne. Toute l'équipe les
// change (garde de l'équipe, comme avant).
import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@symbola/i18n";
import { countEventsByType } from "@/modules/events/service";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { requirePlanner } from "@/lib/guards";
import { ensureEventTypes } from "@/lib/events/event-types";
import { isEventsModuleEnabled } from "../../module-access";
import { AddEventTypeForm, EventTypeList } from "../event-type-forms";
import { ClientTermsBlock } from "../termes/client-terms-block";
import { ScreenMain } from "@/app/ui/screen-main";

export default async function EventTypesSettingsPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  const t = await getTranslations("EventTypes");
  const tMenu = await getTranslations("SettingsMenu");
  if (!(await isEventsModuleEnabled(organizationId))) {
    const tEvents = await getTranslations("Events");
    return (
      <ScreenMain>
        <h1>{tMenu("rubrics.eventTypes.label")}</h1>
        <p>{tEvents("moduleUnavailable")}</p>
      </ScreenMain>
    );
  }
  const tHelp = await getTranslations("Help");
  const locale = (await getLocale()) as Locale;
  const [types, counts, saved, tPattern] = await Promise.all([ensureEventTypes(organizationId, locale), countEventsByType(organizationId), savedIndicatorLabels(), getTranslations("SettingsPattern")]);
  const scope = await settingsScopeLine({ scope: "agency", editors: "team", saving: "auto", isOwner: auth.user.role === "owner" });
  const menu = { menu: tPattern.raw("list.rowMenu") as string, remove: tPattern("list.remove"), reset: tPattern("list.reset") };

  return (
    <ScreenMain className="stack">
      <SettingsHeader title={tMenu("rubrics.eventTypes.label")} hint={tPattern("headers.eventTypes")} scope={scope} />
      <ScreenHelp helpKey="eventTypes" title={tHelp("eventTypes.title")} body={`${tHelp("eventTypes.body")} ${tHelp("clientTerms.body")}`} />
      <div className="settings-fused-block">
        <h2 id="types-title">{t("title")}</h2>
        <p>{t("intro")}</p>
        {/* Lot 62b (UX-13, D1) : tableau éditable, enregistré à la sortie du champ. */}
        <div className="card">
          <EventTypeList types={types} counts={counts} saved={saved} menu={menu} />
        </div>
        <section aria-labelledby="add-event-type-title" className="card">
          <h3 id="add-event-type-title">{t("add")}</h3>
          <AddEventTypeForm />
        </section>
      </div>
      <div id="termes" className="settings-fused-block">
        <ClientTermsBlock organizationId={organizationId} saved={saved} menu={menu} />
      </div>
    </ScreenMain>
  );
}
