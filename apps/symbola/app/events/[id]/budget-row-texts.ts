// Lot 73e (PRE-02, BUD-01, BUD-03 ; spécification du lot 73, § 5.5 ; P3, P5, P8, P14 ; page 21) — les mots
// de chaque ligne du budget, composés côté serveur : l'espace « BudgetTab » ne part pas dans chaque page
// (lib/client-messages.ts). Le tableau (client) reçoit des chaînes prêtes ; après « Noter la relance »,
// l'écran se relit et la ligne dit aussitôt la relance.
import type { VendorDocumentState } from "@symbola/contracts";
import { formatAmount, type Locale } from "@symbola/i18n";
import { documentStateView, shortDayMonth } from "@/app/prestataires/book-row";
import type { BudgetVendorRow, RetainedEntry } from "./budget-vendor-rows";
import { signedAmount } from "./budget-vendor-rows";

type Translate = (key: string, values?: Record<string, string | number>) => string;

export type RowVendorText = {
  candidateId: string;
  name: string;
  // La fiche du carnet, quand le module est souscrit (lien de la ligne vers sa fiche, C-49).
  href: string | null;
  state: { text: string; signed: boolean; attention: boolean };
  documents: { tone: string; icon: string | null; text: string } | null;
  // « retenu le 18 nov. · aucune relance », « dernière relance : aujourd'hui, par e-mail · rappel le 28 nov. »
  followUp: string | null;
};
export type RowTexts = {
  vendors: RowVendorText[];
  // « 2 en comparaison · 1 devis reçu », « À trouver », « Non requis » : quand personne n'est retenu.
  choice: string | null;
  variance: string | null;
  remaining: string | null;
  next: { label: string; when: string; late: boolean } | null;
  settled: boolean;
};

// « ven. 27 nov. » ; l'année quand elle n'est pas celle d'aujourd'hui (« mer. 12 mai 2027 »).
export function shortDay(day: string, locale: Locale, today: string): string {
  const options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", timeZone: "UTC", ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) };
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", options).format(new Date(`${day}T00:00:00.000Z`));
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function documentsText(state: VendorDocumentState, tBook: Translate, locale: Locale): RowVendorText["documents"] {
  const view = documentStateView(state);
  if (view.tone === "none") return null;
  const values = Object.fromEntries(Object.entries(view.message.values).map(([key, value]) => [key, key === "date" && typeof value === "string" ? shortDayMonth(value, locale === "en" ? "en" : "fr") : value]));
  return { tone: view.tone, icon: view.icon, text: `${tBook(`documents.${view.message.key}`, values)}${view.more > 0 ? ` ${tBook("documents.more", { count: view.more })}` : ""}` };
}

function followUpOf(entry: RetainedEntry, t: Translate, locale: Locale, today: string): string | null {
  if (entry.contract !== "unsigned") return null;
  const parts: string[] = [];
  if (entry.retainedOn) parts.push(t("retainedOn", { date: shortDay(entry.retainedOn, locale, today) }));
  const last = entry.lastReminder;
  if (!last) parts.push(t("noReminder"));
  else {
    const gap = daysBetween(last.remindedOn, today);
    const when = gap === 0 ? t("todayWord") : gap === 1 ? t("yesterdayWord") : shortDay(last.remindedOn, locale, today);
    parts.push(t("lastReminder", { when, channel: last.channel }));
    if (last.recallOn && last.recallOn >= today) parts.push(t("recallOn", { date: shortDay(last.recallOn, locale, today) }));
  }
  return parts.join(" · ");
}

export function budgetRowTexts(
  row: BudgetVendorRow,
  input: {
    t: Translate;
    tBook: Translate;
    locale: Locale;
    today: string;
    vendorsAvailable: boolean;
    documents: Map<string, VendorDocumentState>;
  },
): RowTexts {
  const { t, locale, today } = input;
  const money = (cents: number) => formatAmount(cents, locale);
  const vendors = row.retained.map((entry): RowVendorText => {
    const state = entry.contract === "signed" ? t("contractSigned") : entry.contract === "unknown" ? t("retainedUnknown") : t("retainedUnsigned");
    const documentState = entry.vendorId ? input.documents.get(entry.vendorId) : undefined;
    return {
      candidateId: entry.candidateId,
      name: entry.name,
      href: entry.vendorId && input.vendorsAvailable ? `/prestataires/${entry.vendorId}` : null,
      state: { text: state, signed: entry.contract === "signed", attention: entry.contract === "unsigned" },
      documents: documentState ? documentsText(documentState, input.tBook, locale) : null,
      followUp: followUpOf(entry, t, locale, today),
    };
  });
  // Les noms d'une ligne de budget sans prestataire retenu (saisie libre, lot 12) restent lisibles.
  const loose = row.vendorNames.filter((name) => !row.retained.some((entry) => entry.name === name));
  const choice =
    row.stage === "comparing"
      ? [t("comparing", { count: row.comparing }), ...(row.quotes > 0 ? [t("quotes", { count: row.quotes })] : [])].join(" · ")
      : row.stage === "to_find"
        ? t("toFind")
        : row.stage === "not_required"
          ? t("notRequired")
          : null;
  const next = row.nextPayment
    ? {
        label: `${row.nextPayment.label} ${money(row.nextPayment.amountCents)}`,
        when: [shortDay(row.nextPayment.dueOn, locale, today), ...(!row.nextPayment.late && daysBetween(today, row.nextPayment.dueOn) <= 7 ? [t("nextIn", { days: daysBetween(today, row.nextPayment.dueOn) })] : [])].join(" · "),
        late: row.nextPayment.late,
      }
    : null;
  return {
    vendors: [...vendors, ...loose.map((name, index): RowVendorText => ({ candidateId: `loose-${index}`, name, href: null, state: { text: "", signed: false, attention: false }, documents: null, followUp: null }))],
    choice: loose.length > 0 && row.stage !== "retained" ? null : choice,
    variance: row.varianceCents === null ? null : signedAmount(row.varianceCents, money),
    remaining: row.remainingCents === null ? null : t("remainingLine", { amount: money(row.remainingCents) }),
    next,
    settled: row.settled && !row.nextPayment,
  };
}
