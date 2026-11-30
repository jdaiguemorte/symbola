// Lot 17 (DEV-08 à DEV-11, décision A) — Paramètres › Ventes › Documents :
// logo, apparence, textes et paiement des devis et factures, avec un aperçu
// en direct et un PDF d'exemple.
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { appDatabase } from "@symbola/db/client";
import { starterDocumentStyle, starterInvoiceMentions, starterQuoteTerms } from "@symbola/starter-templates";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { saveBarLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { LogoForm } from "@/app/logo/logo-form";
import { requirePlanner } from "@/lib/guards";
import { getOrganizationProfile } from "@/modules/hub/service";
import { currentQuoteSeller, DOCUMENT_INTRO_MAX_LENGTH, DOCUMENT_TERMS_MAX_LENGTH, getDocumentSettings } from "@/modules/quotes/service";
import { isQuotesModuleEnabled } from "../../module-access";
import { DocumentSettingsForm } from "./document-settings-form";
import { sampleContextFor } from "./sample-context";
import { ScreenMain } from "@/app/ui/screen-main";

// Partie opaque de la clé du logo : change à chaque remplacement.
function logoVersion(logoKey: string | null): string | null {
  return logoKey ? (logoKey.split("/").pop() ?? null) : null;
}

export default async function DocumentsSettingsPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  const t = await getTranslations("Documents");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");

  if (!(await isQuotesModuleEnabled(organizationId))) {
    return (
      <ScreenMain>
        <h1>{tMenu("rubrics.quoteDocuments.label")}</h1>
        <p>{t("unavailable")}</p>
      </ScreenMain>
    );
  }

  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const [settings, seller, profile, context] = await Promise.all([
    getDocumentSettings(organizationId),
    currentQuoteSeller(organizationId),
    getOrganizationProfile(appDatabase(), organizationId),
    sampleContextFor(organizationId),
  ]);
  const style = starterDocumentStyle(locale);
  const version = logoVersion(profile.logoKey);
  // Lot 74j (D7, G8 ; page 30) : au patron du 74h. Le logo en ligne à part (il s'enregistre seul, dès
  // qu'il est envoyé) ; l'apparence, les textes et le RIB en formulaire lié, avec sa barre en bas.
  const submitLabel = t("save");
  const [tPattern, bar, scope] = await Promise.all([
    getTranslations("SettingsPattern"),
    saveBarLabels(),
    settingsScopeLine({ scope: "agency", editors: "team", saving: "bar", isOwner: auth.user.role === "owner", submitLabel }),
  ]);
  const fieldLabels: Record<string, string> = {
    colorChoice: t("colorLegend"),
    customColor: t("colorCustomField"),
    font: t("fontLegend"),
    quoteIntro: t("quoteIntro"),
    quoteTerms: t("quoteTerms"),
    invoiceIntro: t("invoiceIntro"),
    invoiceTerms: t("invoiceTerms"),
    footer: t("footer"),
    iban: t("iban"),
    bic: t("bic"),
  };

  return (
    <ScreenMain className="stack">
      <SettingsHeader title={tMenu("rubrics.quoteDocuments.label")} hint={tPattern("wave3.headers.quoteDocuments")} scope={scope} />
      <ScreenHelp helpKey="quotesDocuments" title={tHelp("quotesDocuments.title")} body={tHelp("quotesDocuments.body")} />

      <section aria-labelledby="documents-logo-title" className="settings-block">
        <h2 id="documents-logo-title">{t("logoTitle")}</h2>
        <p className="field-hint">{tPattern("company.logoLine")}</p>
        <LogoForm version={version} secondary />
      </section>

      <section aria-labelledby="documents-details-title" className="settings-block">
        <h2 id="documents-details-title">{t("detailsTitle")}</h2>
        <p>
          {t("detailsHint")} <Link href="/parametres">{t("detailsLink")}</Link>
        </p>
      </section>

      <DocumentSettingsForm
        settings={settings}
        seller={seller}
        context={context}
        swatches={style.swatches}
        defaultColor={style.defaultColor}
        starters={{ quoteTerms: starterQuoteTerms(locale), invoiceTerms: starterInvoiceMentions(locale) }}
        limits={{ intro: DOCUMENT_INTRO_MAX_LENGTH, terms: DOCUMENT_TERMS_MAX_LENGTH }}
        logoUrl={version ? `/logo?v=${encodeURIComponent(version)}` : null}
        pattern={{ bar, fieldLabels }}
      />
    </ScreenMain>
  );
}
