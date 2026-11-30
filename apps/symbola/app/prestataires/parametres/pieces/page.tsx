// Lot 48a (PRE-05 ; D3, ADR 0093) — réglages des pièces des prestataires : alerte N jours avant la fin
// de validité (30 proposés), natures de pièces (données de départ, puis libres). Lot 73d (P3, P4) : le nom
// court et « Demandée d'habitude » de chaque nature ; le reste de l'écran ne change pas (volet 6, lot 74).
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun ; le délai, le nom court et
// « Demandée d'habitude » s'enregistrent seuls (« ✓ Enregistré » à côté) ; chaque nature est une ligne.
import { getLocale, getTranslations } from "next-intl/server";
import { getVendorDocumentAlertDays, listVendorDocumentKinds } from "@/modules/vendors/service";
import { vendorSettingsAccess } from "../guard";
import { ScreenHelp } from "@/app/screen-help";
import { archiveDocumentKindAction } from "./actions";
import { AddKindForm, AlertDaysForm, KindUsageForm } from "./forms";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { ScreenMain } from "@/app/ui/screen-main";

export default async function VendorDocumentSettingsPage() {
  const { organizationId, enabled } = await vendorSettingsAccess();
  const t = await getTranslations("VendorDocumentSettings");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  if (!enabled) {
    return (
      <ScreenMain>
        <h1>{tMenu("rubrics.vendorDocuments.label")}</h1>
        <p>{t("unavailable")}</p>
      </ScreenMain>
    );
  }
  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const [days, kinds, saved, tPattern, scope] = await Promise.all([
    getVendorDocumentAlertDays(organizationId),
    listVendorDocumentKinds(organizationId, locale),
    savedIndicatorLabels(),
    getTranslations("SettingsPattern"),
    settingsScopeLine({ scope: "agency", editors: "team", saving: "auto", isOwner: false }),
  ]);
  return (
    <ScreenMain className="stack">
      <SettingsHeader title={tMenu("rubrics.vendorDocuments.label")} hint={tPattern("headers.vendorDocuments")} scope={scope} />
      <ScreenHelp helpKey="vendorDocuments" title={tHelp("vendorDocuments.title")} body={tHelp("vendorDocuments.body")} />
      <section className="card" aria-labelledby="alert-days-title">
        <h2 id="alert-days-title">{t("alertTitle")}</h2>
        <p>{t("alertIntro")}</p>
        <AlertDaysForm days={days} saved={saved} invalid={tPattern("vendors.alertDaysInvalid")} />
      </section>
      <section className="card" aria-labelledby="kinds-title">
        <h2 id="kinds-title">{t("kindsTitle")}</h2>
        <ul className="plain-list">
          {kinds.map((kind) => (
            <li key={kind.id} className="setting-line">
              <div className="setting-line-text">
                <strong>{kind.label}</strong> {kind.expires ? <span className="badge">{t("kindWithExpiry")}</span> : null}
              </div>
              {/* Lot 73d (P3, P4) : nom court et « Demandée d'habitude ». */}
              <KindUsageForm kind={kind} saved={saved} />
              <form action={archiveDocumentKindAction} className="inline-form">
                <input type="hidden" name="kindId" value={kind.id} />
                <button type="submit">{t("kindRemove", { kind: kind.label })}</button>
              </form>
            </li>
          ))}
        </ul>
        <AddKindForm />
      </section>
    </ScreenMain>
  );
}
