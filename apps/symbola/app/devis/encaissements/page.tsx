import { getLocale, getTranslations } from "next-intl/server";
import type { Locale } from "@symbola/i18n";
import { ScreenHelp } from "@/app/screen-help";
import { screenSettingsSection } from "@/app/reglages/screen-settings";
import { ScreenMenu } from "@/app/ui/screen-menu";
import { PageHeader } from "@/app/ui/page-header";
import { listUnpaidPayments } from "@/modules/quotes/service";
import { requireAccountingReader } from "@/lib/guards";
import { isQuotesModuleEnabled } from "../module-access";
import { UpcomingPayments } from "./upcoming-payments";
import { RevenueTiles } from "../revenue-tiles";

// DEV-03 — « Quand elle ouvre Encaissements, alors elle voit les échéances
// non payées triées par date, avec un total par mois. »
export default async function UpcomingPaymentsPage({ searchParams }: { searchParams: Promise<{ annee?: string }> }) {
  // Lot 52 : aussi le Comptable, en lecture.
  const auth = (await requireAccountingReader())!;
  const organizationId = auth.user.organizationId;

  const t = await getTranslations("Quotes");
  const tHelp = await getTranslations("Help");
  const tEmpty = await getTranslations("EmptyStates");
  const locale = (await getLocale()) as Locale;

  if (!(await isQuotesModuleEnabled(organizationId))) {
    return (
      <main>
        <h1>{t("paymentsTitle")}</h1>
        <p>{t("moduleUnavailable")}</p>
      </main>
    );
  }

  const view = await listUnpaidPayments(organizationId);
  return (
    <main>
      {/* Lot 74l (G14, C-11) : la roue devient la section « Réglages » du menu « ⋯ » ; le comptable (lecture seule) n'en a pas, comme avant. */}
      <PageHeader
        title={t("paymentsTitle")}
        actions={
          auth.readOnly ? undefined : (
            <ScreenMenu label={tEmpty("menuLabel", { screen: t("paymentsTitle") })} items={[]} sections={[await screenSettingsSection("encaissements", { isOwner: auth.user.role === "owner" })]} />
          )
        }
      />
      <ScreenHelp helpKey="quotesPayments" title={tHelp("quotesPayments.title")} body={tHelp("quotesPayments.body")} />
      {/* Lot 32a (FAC-12, D8) : signé, facturé, encaissé, sur l'année civile ; les échéances à venir dessous. */}
      <RevenueTiles organizationId={organizationId} locale={locale} basePath="/devis/encaissements" yearParam={(await searchParams).annee} />
      <UpcomingPayments organizationId={organizationId} view={view} locale={locale} headingLevel={2} />
    </main>
  );
}
