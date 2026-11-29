import Link from "next/link";
import { ScreenMain } from "@/app/ui/screen-main";
import { SettingsHeader } from "@/app/ui/settings-header";
import { saveBarLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { getLocale, getTranslations } from "next-intl/server";
import { Banknote, CreditCard, Landmark, PenLine, Wallet, type LucideIcon } from "lucide-react";
import { isPreviousStarterInvoiceMentions, starterInvoiceMentions, starterInvoiceReform, starterLatePenalty, starterPaymentMethodKinds, starterProfessionalPaymentTerms, starterProfessionalTerms } from "@symbola/starter-templates";
import { formatCalendarDate } from "@symbola/i18n";
import { ScreenHelp } from "@/app/screen-help";
import { getQuoteSettings, listPaymentMethods } from "@/modules/quotes/service";
import { requirePlanner } from "@/lib/guards";
import { isQuotesModuleEnabled } from "../module-access";
import { setPaymentMethodAcceptedAction } from "./actions";
import { AddPaymentMethodForm, LoadStarterPaymentMethodsForm } from "./payment-method-forms";
import { QuoteSettingsForm } from "./quote-settings-form";

// Lot 21 (DEV-13) : l'icône d'un mode vient de sa correspondance avec un mode
// de départ (français ou anglais) ; un mode ajouté a une icône générique.
const PAYMENT_ICONS: Record<string, LucideIcon> = { bank_transfer: Landmark, card: CreditCard, cheque: PenLine, cash: Banknote };

function paymentIcon(label: string): LucideIcon {
  const key = label.trim().toLocaleLowerCase("fr");
  const kind = starterPaymentMethodKinds().find((candidate) => candidate.labels.some((known) => known.toLocaleLowerCase("fr") === key));
  return (kind && PAYMENT_ICONS[kind.key]) ?? Wallet;
}

export default async function QuoteSettingsPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;

  const t = await getTranslations("Quotes");

  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");

  if (!(await isQuotesModuleEnabled(organizationId))) {
    return (
      <ScreenMain>
        <h1>{tMenu("rubrics.quoteSettings.label")}</h1>
        <p>{t("moduleUnavailable")}</p>
      </ScreenMain>
    );
  }

  const [settings, methods] = await Promise.all([getQuoteSettings(organizationId), listPaymentMethods(organizationId, { includeArchived: true })]);
  const locale = (await getLocale()) === "en" ? "en" : "fr";
  // Lot 74j (D7, G8 ; page 30) : au patron du 74h. Les délais, mentions et séries forment un formulaire lié
  // (sa barre en bas) ; chaque moyen de paiement s'enregistre seul, dès qu'il est coché ou décoché.
  const submitLabel = t("saveSettings");
  const [tPattern, bar, scope] = await Promise.all([
    getTranslations("SettingsPattern"),
    saveBarLabels(),
    settingsScopeLine({ scope: "agency", editors: "team", saving: "bar", isOwner: auth.user.role === "owner", submitLabel }),
  ]);
  const fieldLabels: Record<string, string> = {
    validityDays: t("validityDays"),
    invoicePaymentTermDays: t("invoicePaymentTermDays"),
    upcomingHorizonDays: t("upcomingHorizonDays"),
    advanceKindDefault: t("advanceKindDefault"),
    invoiceMentions: t("invoiceMentions"),
    invoiceMentionsProfessional: t("invoiceMentionsProfessional"),
    professionalPaymentTermDays: t("professionalPaymentTermDays"),
    // Une case se lit « nom=valeur » (DraftKeeper).
    "professionalPaymentTermEndOfMonth=on": t("professionalPaymentTermEndOfMonth"),
    latePenaltyRate: t("latePenaltyRate"),
    professionalDiscountTerms: t("professionalDiscountTerms"),
    quotePrefix: t("quotePrefix"),
    invoicePrefix: t("invoicePrefix"),
    creditNotePrefix: t("creditNotePrefix"),
    receiptPrefix: t("receiptPrefix"),
  };
  return (
    <ScreenMain className="stack">
      <SettingsHeader title={tMenu("rubrics.quoteSettings.label")} hint={tPattern("wave3.headers.quoteSettings")} scope={scope} />
      <ScreenHelp helpKey="quotesSettings" title={tHelp("quotesSettings.title")} body={tHelp("quotesSettings.body")} />
      {/* Lot 41 (FAC-10, JUR-03) : jusqu'au 1er septembre 2027, le Factur-X part par e-mail ; ensuite, vers une entreprise, par une plateforme agréée. */}
      <p role="note">
        {t("facturxBanner", { date: formatCalendarDate(starterInvoiceReform().electronicInvoicingFrom, locale) })}
      </p>
      {/* Lot 62b : le formulaire porte ses cartes ; il n'en est pas une lui-même. */}
      <div>
        <QuoteSettingsForm
        pattern={{ bar, fieldLabels }}
        professionalBounds={starterProfessionalTerms().paymentTerm}
        defaultDiscountTerms={starterProfessionalTerms().discountTerms[locale]}
        settings={settings}
        defaultMentions={starterInvoiceMentions(locale)}
        defaultProfessionalMentions={starterProfessionalPaymentTerms(locale)}
        rates={starterLatePenalty().rates.map((rate) => ({ key: rate.key, label: rate.label[locale] }))}
        previousStarterText={isPreviousStarterInvoiceMentions(settings.invoiceMentions)}
        />
      </div>

      <section aria-labelledby="payment-methods-title">
        <h2 id="payment-methods-title">{t("paymentMethodsTitle")}</h2>
        <p className="muted">{t("paymentMethodsIntro")}</p>
        <p className="field-hint">{tPattern("wave3.paymentMethodsHint")}</p>
        {methods.length === 0 ? (
          <>
            <p>{t("noPaymentMethods")}</p>
            <LoadStarterPaymentMethodsForm />
          </>
        ) : (
          <ul className="pay-grid">
            {methods.map((method) => {
              const Icon = paymentIcon(method.label);
              const accepted = !method.archived;
              return (
                <li key={method.id} className="pay-card" data-accepted={accepted ? "true" : "false"}>
                  <span className="pay-icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <span className="pay-text">
                    <span className="pay-name">{method.label}</span>
                    <span className="pay-state">{accepted ? t("paymentMethodAccepted") : t("paymentMethodNotAccepted")}</span>
                  </span>
                  <form action={setPaymentMethodAcceptedAction}>
                    <input type="hidden" name="paymentMethodId" value={method.id} />
                    <input type="hidden" name="accepted" value={accepted ? "false" : "true"} />
                    <button type="submit" role="switch" aria-checked={accepted} className="switch" aria-label={t("paymentMethodSwitch", { label: method.label })} />
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        <AddPaymentMethodForm />
      </section>

      <p>
        {t("vatRegimeInProfile")} <Link href="/parametres">{t("organizationSettingsLink")}</Link>
      </p>
    </ScreenMain>
  );
}
