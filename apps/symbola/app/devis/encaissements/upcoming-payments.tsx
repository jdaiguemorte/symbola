import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { formatAmount, formatCalendarDate, formatMonth, type Locale } from "@symbola/i18n";
import { getEvent, eventNames } from "@/modules/events/service";
import type { UnpaidPayment, UnpaidPaymentsView } from "@/modules/quotes/service";
import { EmptyState } from "@/app/ui/empty-state";
import { OVERDUE_CLASS } from "../quote-display";

// DEV-03 — liste des échéances non payées (retards en tête, puis à venir
// groupées par mois avec leur total), partagée par l'écran
// « Encaissements » et le bloc du tableau de bord.
export async function UpcomingPayments({
  organizationId,
  view,
  locale,
  headingLevel,
}: {
  organizationId: string;
  view: UnpaidPaymentsView;
  locale: Locale;
  headingLevel: 2 | 3;
}) {
  const t = await getTranslations("Quotes");
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const eventIds = [...new Set([...view.overdue, ...view.upcoming].map((payment) => payment.eventId))];
  const events = await Promise.all(eventIds.map((eventId) => getEvent(organizationId, eventId)));
  const names = new Map(
    events.flatMap((event) => (event ? [[event.id, eventNames(event.clients, event.name) || t("noClient")]] : [])),
  );

  const row = (payment: UnpaidPayment) => (
    <li key={payment.scheduleItemId}>
      {formatCalendarDate(payment.dueDate, locale)} — {formatAmount(payment.amountCents, locale)} — {payment.label} —{" "}
      <Link href={`/devis/${payment.quoteId}`}>{payment.quoteNumber}</Link> ({names.get(payment.eventId) ?? t("noClient")})
      {payment.overdue ? (
        <>
          {" "}
          <span className={OVERDUE_CLASS}>{t("overdue")}</span>
        </>
      ) : null}
    </li>
  );

  // Lot 39c (UX-08) : sur l'écran, l'écran vide enseigne ; le bloc du tableau de bord reste court.
  if (view.overdue.length === 0 && view.upcoming.length === 0) {
    // Lot 74c (maquette 24) : aucune action principale ici, un encaissement naît d'une facture ; « Voir les devis »
    // en ligne à part.
    const tEmpty = await getTranslations("EmptyStates");
    return headingLevel === 2 ? (
      <EmptyState
        screen="payments"
        title={t("noUnpaidPayments")}
        other={
          <>
            {tEmpty("payments.otherQuestion")} <Link href="/devis">{tEmpty("payments.action")}</Link>
          </>
        }
      />
    ) : (
      <p>{t("noUnpaidPayments")}</p>
    );
  }

  return (
    <>
      {view.overdue.length > 0 ? (
        <section aria-labelledby={`overdue-${headingLevel}`}>
          <Heading id={`overdue-${headingLevel}`}>
            {t("overdueTitle", { amount: formatAmount(view.overdueTotalCents, locale) })}
          </Heading>
          <ul>{view.overdue.map(row)}</ul>
        </section>
      ) : null}
      {view.months.map((month) => (
        <section key={month.month} aria-labelledby={`month-${headingLevel}-${month.month}`}>
          <Heading id={`month-${headingLevel}-${month.month}`}>
            {t("monthTotal", { month: formatMonth(`${month.month}-01`, locale), amount: formatAmount(month.totalCents, locale) })}
          </Heading>
          <ul>{view.upcoming.filter((payment) => payment.dueDate.startsWith(month.month)).map(row)}</ul>
        </section>
      ))}
    </>
  );
}
