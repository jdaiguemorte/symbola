// Lot 11 (L11-PRE-07) — paramètres du trajet estimé (détour, vitesse moyenne).
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage (en-tête commun, liste de réglages enregistrés seuls).
import { getTranslations } from "next-intl/server";
import { getVendorSettings } from "@/modules/vendors/service";
import { vendorSettingsAccess } from "../guard";
import { TravelForm } from "../settings-forms";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { ScreenMain } from "@/app/ui/screen-main";

export default async function VendorTravelPage() {
  const { organizationId, enabled } = await vendorSettingsAccess();
  const t = await getTranslations("VendorBook");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  if (!enabled) {
    return (
      <ScreenMain>
        <h1>{tMenu("rubrics.vendorTravel.label")}</h1>
        <p>{t("moduleUnavailable")}</p>
      </ScreenMain>
    );
  }
  const [settings, saved, tPattern, scope] = await Promise.all([
    getVendorSettings(organizationId),
    savedIndicatorLabels(),
    getTranslations("SettingsPattern"),
    settingsScopeLine({ scope: "agency", editors: "team", saving: "auto", isOwner: false }),
  ]);
  return (
    <ScreenMain className="stack">
      <SettingsHeader title={tMenu("rubrics.vendorTravel.label")} hint={tPattern("headers.vendorTravel")} scope={scope} />
      <ScreenHelp helpKey="vendorTravel" title={tHelp("vendorTravel.title")} body={tHelp("vendorTravel.body")} />
      {/* Lot 18 (L18-PRE-16) : où l'estimation apparaît, et comment elle se calcule. */}
      <p>{t("settingsTravelIntro")}</p>
      <p className="meta">{t("settingsTravelHow")}</p>
      <TravelForm detour={(settings.detourFactorPermille / 1000).toLocaleString("fr-FR")} speed={settings.averageSpeedKmh} saved={saved} invalid={{ speed: tPattern("vendors.speedInvalid") }} />
    </ScreenMain>
  );
}
