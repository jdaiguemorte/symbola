// Lot 47 (partie F ; ADR 0085) — Paramètres › Prestataires par lien : date limite par défaut d'un
// brief, relance la veille, feuilles de route (J-30, J-7, désactivables), délai de l'alerte sans
// confirmation, tâches de suivi créées au choix du client (liste de l'organisation, HUB-20). La
// titulaire les change ; l'équipe les lit.
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun dit « Seule la titulaire la
// change » à l'équipe ; chaque réglage s'enregistre seul pour la titulaire.
import { getLocale, getTranslations } from "next-intl/server";
import { appDatabase } from "@symbola/db/client";
import { requirePlanner } from "@/lib/guards";
import { ScreenHelp } from "@/app/screen-help";
import { getVendorCoordinationSettings } from "@/modules/events/service";
import { getOrganizationProfile } from "@/modules/hub/service";
import { isEventsModuleEnabled } from "@/app/events/module-access";
import { VendorCoordinationSettingsForm } from "./settings-form";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";

export default async function VendorCoordinationSettingsPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  const t = await getTranslations("VendorCoordination");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  if (!(await isEventsModuleEnabled(organizationId))) {
    return (
      <main>
        <h1>{tMenu("rubrics.vendorCoordination.label")}</h1>
        <p>{t("unavailable")}</p>
      </main>
    );
  }
  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const profile = await getOrganizationProfile(appDatabase(), organizationId);
  const isOwner = auth.user.role === "owner";
  const [settings, saved, tPattern, scope] = await Promise.all([
    getVendorCoordinationSettings(organizationId, locale, profile.metier),
    savedIndicatorLabels(),
    getTranslations("SettingsPattern"),
    settingsScopeLine({ scope: "agency", editors: "owner", saving: "auto", isOwner }),
  ]);
  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.vendorCoordination.label")} hint={tPattern("headers.vendorCoordination")} scope={scope} />
      <ScreenHelp helpKey="vendorCoordinationSettings" title={tHelp("vendorCoordinationSettings.title")} body={tHelp("vendorCoordinationSettings.body")} />
      <p>{t("settings.intro")}</p>
      <div>
        <VendorCoordinationSettingsForm settings={settings} editable={isOwner} saved={saved} />
      </div>
    </main>
  );
}
