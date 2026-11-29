// Lot 43 (FAC-09, FAC-15 ; D1, D7) — relances : avant l'expiration d'une proposition (une fois), et
// après une échéance impayée (J+3, J+10, J+20 au départ). Une relance s'arrête dès que le client
// déclare son virement ou que l'encaissement est confirmé ; la planner la suspend sur la fiche du devis.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ScreenHelp } from "@/app/screen-help";
import { requirePlanner } from "@/lib/guards";
import { getReminderSettings } from "@/modules/quotes/service";
import { isQuotesModuleEnabled } from "../module-access";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { ReminderSettingsForm } from "./reminder-settings-form";

export default async function ReminderSettingsPage() {
  const auth = await requirePlanner();
  const t = await getTranslations("ReminderSettings");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  if (!(await isQuotesModuleEnabled(auth.user.organizationId))) {
    return (
      <main>
        <h1>{tMenu("rubrics.paymentReminders.label")}</h1>
        <p>{t("moduleUnavailable")}</p>
      </main>
    );
  }
  const settings = await getReminderSettings(auth.user.organizationId);
  // Lot 74j (D7, G8 ; page 30) : au patron du 74h ; une liste de réglages, chacun enregistré seul.
  const [tPattern, saved, scope] = await Promise.all([getTranslations("SettingsPattern"), savedIndicatorLabels(), settingsScopeLine({ scope: "agency", editors: "team", saving: "auto", isOwner: auth.user.role === "owner" })]);
  return (
    <main className="quote-screen stack">
      <SettingsHeader title={tMenu("rubrics.paymentReminders.label")} hint={tPattern("wave3.headers.paymentReminders")} scope={scope} />
      <ScreenHelp helpKey="reminderSettings" title={tHelp("reminderSettings.title")} body={tHelp("reminderSettings.body")} />
      <p>{t("intro")}</p>
      {/* Lot 61 : deux rubriques parlent de relances ; chacune renvoie à l'autre. */}
      <p className="field-hint">
        {t("seeAlso")} <Link href="/parametres/relances">{t("seeAlsoLink")}</Link>
      </p>
      <ReminderSettingsForm settings={settings} saved={saved} />
      <p role="note" className="meta">
        {t("lawyerNote")}
      </p>
    </main>
  );
}
