// Lot 64 (HUB-29, RDV-02 ; D1, D2 ; maquette M1) — rubrique « Plages occupées » des Paramètres : la
// règle de chaque type d'évènement (et des évènements sans type), modifiable en fenêtre, et le réglage
// « les options bloquent aussi mon agenda ». Liste de réglages (lot 61) : une carte, une ligne par type.
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun ; chaque règle se change dans sa
// fenêtre ; « Les options bloquent aussi mon agenda » est un interrupteur qui s'enregistre seul.
import { getLocale, getTranslations } from "next-intl/server";
import type { BusyRule } from "@symbola/contracts";
import type { Locale } from "@symbola/i18n";
import { getBusySettings, listEventTypeBusyRules } from "@/modules/events/service";
import { ScreenHelp } from "@/app/screen-help";
import { FormDialog } from "@/app/ui/form-dialog";
import { requirePlanner } from "@/lib/guards";
import { ensureEventTypes } from "@/lib/events/event-types";
import { busyDayLabel, busyDuration, busyHour, capitalize, type BusyLocale } from "@/lib/events/busy-format";
import { isEventsModuleEnabled } from "../../module-access";
import { BusyRuleFields } from "../../busy-rule-fields";
import { resetTypeBusyRuleAction, saveFallbackBusyRuleAction, saveTypeBusyRuleAction } from "../../busy-actions";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { OptionsBlockSwitch } from "./options-block-switch";

export default async function BusyRangesSettingsPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  const t = await getTranslations("Busy");
  const tMenu = await getTranslations("SettingsMenu");
  if (!(await isEventsModuleEnabled(organizationId))) {
    const tEvents = await getTranslations("Events");
    return (
      <main>
        <h1>{tMenu("rubrics.busyRanges.label")}</h1>
        <p>{tEvents("moduleUnavailable")}</p>
      </main>
    );
  }
  const tHelp = await getTranslations("Help");
  const locale = (await getLocale()) as Locale;
  const busyLocale: BusyLocale = locale === "en" ? "en" : "fr";
  await ensureEventTypes(organizationId, locale);
  const [types, settings, saved, tPattern, scope] = await Promise.all([
    listEventTypeBusyRules(organizationId),
    getBusySettings(organizationId),
    savedIndicatorLabels(),
    getTranslations("SettingsPattern"),
    settingsScopeLine({ scope: "agency", editors: "team", saving: "mixed", isOwner: auth.user.role === "owner" }),
  ]);
  const words = { sameDay: t("sameDay"), dayBefore: (count: number) => t("dayBefore", { count }), dayAfter: (count: number) => t("dayAfter", { count }) };
  const ruleText = (rule: BusyRule) =>
    t("ruleText", {
      startDay: capitalize(busyDayLabel(rule.startDayOffset, words)),
      start: busyHour(rule.startTime, busyLocale),
      endDay: busyDayLabel(rule.endDayOffset, words),
      end: busyHour(rule.endTime, busyLocale),
    });

  const row = (input: { key: string; label: string; hint?: string; rule: BusyRule; isStarter: boolean; eventTypeId: string | null }) => (
    <tr key={input.key}>
      <th scope="row">
        {input.label}
        {input.hint ? <span className="busy-row-hint">{input.hint}</span> : null}
      </th>
      <td>{ruleText(input.rule)}</td>
      <td className="num">{busyDuration(input.rule, busyLocale)}</td>
      <td className="busy-row-actions">
        <FormDialog
          triggerLabel={t("edit")}
          triggerAccessibleLabel={t("editFor", { label: input.label })}
          title={t("dialogTitle", { label: input.label })}
          intro={t("dialogIntro")}
          submitLabel={t("saveRule")}
          cancelLabel={t("cancel")}
          action={input.eventTypeId ? saveTypeBusyRuleAction : saveFallbackBusyRuleAction}
          wide
        >
          {input.eventTypeId ? <input type="hidden" name="eventTypeId" value={input.eventTypeId} /> : null}
          <BusyRuleFields defaultRule={input.rule} />
        </FormDialog>
        {input.eventTypeId && !input.isStarter ? (
          <form action={resetTypeBusyRuleAction}>
            <input type="hidden" name="eventTypeId" value={input.eventTypeId} />
            <button type="submit" className="button-ghost" aria-label={t("resetFor", { label: input.label })}>
              {t("reset")}
            </button>
          </form>
        ) : null}
      </td>
    </tr>
  );

  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.busyRanges.label")} hint={tPattern("headers.busyRanges")} scope={scope} />
      <ScreenHelp helpKey="busyRanges" title={tHelp("busyRanges.title")} body={tHelp("busyRanges.body")} />
      <p>{t("settingsIntro")}</p>
      <div className="list-table-wrap">
        <table className="list-table busy-table">
          <thead>
            <tr>
              <th scope="col">{t("columnType")}</th>
              <th scope="col">{t("columnBusy")}</th>
              <th scope="col" className="num">
                {t("columnDuration")}
              </th>
              <th scope="col">
                <span className="sr-only">{t("columnActions")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {types.map((type) => row({ key: type.eventTypeId, label: type.label, rule: type.rule, isStarter: type.isStarter, eventTypeId: type.eventTypeId }))}
            {row({ key: "fallback", label: t("noType"), hint: t("noTypeHint"), rule: settings.fallback, isStarter: settings.isStarter, eventTypeId: null })}
          </tbody>
        </table>
      </div>
      <ul className="setting-list">
        <li className="setting-row">
          <div className="setting-row-text">
            <h2>{t("optionsBlockTitle")}</h2>
            <p>{settings.optionsBlock ? t("optionsBlockOn") : t("optionsBlockOff")}</p>
          </div>
          <div className="setting-row-controls">
            <OptionsBlockSwitch enabled={settings.optionsBlock} label={t("optionsBlockTitle")} saved={saved} />
          </div>
        </li>
      </ul>
      <p className="text-label text-ink-muted">{t("newTypeNote")}</p>
    </main>
  );
}
