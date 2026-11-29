// Lot 63c (BUD-01, BUD-03, BUD-04 ; Q42, maquette M9) — l'onglet « Budget et prestataires » en une
// seule vue : une ligne par poste, avec prévu, réel, écart (réel − prévu), réglé, reste à payer et
// prochaine échéance. Règles pures, testées avec une horloge simulée (`today`, date de Paris).
// Lot 73e (P5, P8, P14 ; page 21 des maquettes du lot 68) : l'état de chaque prestataire retenu en mots
// (« Contrat signé », « Retenu, contrat non signé », « Retenu, contrat non renseigné »), le jour où il a été
// retenu et sa dernière relance, l'action rapide quand il y a à faire (« Ajouter… », « Relancer… ») ; en
// tête, le réel « tout signé » ou « dont … signés ». L'engagé reste calculé (exports, détail du budget),
// jamais dit sur l'onglet.
import type { BudgetLine, BudgetLineAttachment, EventVendorSlot, VendorCandidateStatus, VendorPayment } from "@symbola/contracts";
// Fichier sans base du module Budget : ce calcul sert aussi dans les composants du navigateur.
import { slotActualCents } from "@/modules/budget/actual";

export type RowPayment = VendorPayment & { lineLabel: string; late: boolean };
export type RowAttachment = BudgetLineAttachment & { lineId: string; lineLabel: string };

// Lot 73e : un prestataire retenu sur le poste, ce que dit sa ligne.
export type RetainedContract = "signed" | "unsigned" | "unknown";
export type ReminderChannel = "phone" | "email" | "sms" | "in_person";
export type RetainedEntry = {
  candidateId: string;
  vendorId: string | null;
  name: string;
  contract: RetainedContract;
  // Date de Paris (AAAA-MM-JJ) où il a été retenu ; null pour un retenu d'avant le lot 73a (P6).
  retainedOn: string | null;
  lastReminder: { remindedOn: string; channel: ReminderChannel; recallOn: string | null } | null;
};
// Ce que la ligne dit du choix : un ou plusieurs retenus, une comparaison, rien encore, ou non requis.
export type RowStage = "retained" | "comparing" | "to_find" | "not_required";
// L'action rapide, seulement quand il y a à faire (critère 1).
export type QuickAction = { kind: "add" } | { kind: "remind"; candidateId: string; vendorName: string } | null;

// Les prestataires du poste, tels que l'onglet les lit (listVendorCandidates), et leur dernière relance.
export type RowCandidate = {
  id: string;
  vendorSlotId: string;
  vendorId: string | null;
  vendorName: string;
  status: VendorCandidateStatus;
  quoteAmountCents: number | null;
  hasQuoteFile: boolean;
  retainedAt: string | null;
};
export type RowExtras = {
  candidates: RowCandidate[];
  reminders: Map<string, { remindedOn: string; channel: ReminderChannel; recallOn: string | null }>;
};

export type BudgetVendorRow = {
  slotId: string;
  label: string;
  icon: string | null;
  status: EventVendorSlot["status"];
  vendorNames: string[];
  // Lot 71f (§ 0 du lot 71, C-53) : le contrat de chaque prestataire retenu par une reprise, dit en mots
  // sous son nom ; vide hors reprise.
  contracts: { name: string; contract: "signed" | "unsigned" | "unknown" }[];
  lines: BudgetLine[];
  plannedCents: number | null;
  // Réel (« Devisé » jusqu'au lot 63) : le devis des lignes, à défaut l'engagé, à défaut le devis des
  // prestataires retenus.
  actualCents: number | null;
  varianceCents: number | null;
  paidCents: number;
  remainingCents: number | null;
  nextPayment: RowPayment | null;
  // Rien ne reste à payer sur un réel connu et réglé.
  settled: boolean;
  // Devis accepté ou contrat signé : la ligne a un engagé (BUD-01, SC-04).
  engaged: boolean;
  engagedCents: number;
  payments: RowPayment[];
  attachments: RowAttachment[];
  // Lot 73e.
  retained: RetainedEntry[];
  stage: RowStage;
  comparing: number;
  quotes: number;
  quickAction: QuickAction;
  // P14 : le réel de ce poste compte dans « dont … signés » (tous ses retenus ont signé, ou il est soldé).
  signed: boolean;
  // Une échéance en retard : la carte du téléphone vient en tête.
  late: boolean;
};

export type BudgetVendorTotals = {
  plannedCents: number;
  actualCents: number;
  // Sur les lignes qui ont un réel et un prévu.
  varianceCents: number;
  paidCents: number;
  remainingCents: number;
  engagedCents: number;
  // Lot 73e (P14) : le réel des postes signés ou soldés ; « tout signé » quand il est le réel entier.
  signedCents: number;
  allSigned: boolean;
  // Les postes qui comptent dans l'écart (un réel et un prévu) : « Écart sur les {n} postes retenus ».
  varianceCount: number;
  // La ligne d'état : contrats non signés, pièces à renouveler (comptées par la page).
  unsignedCount: number;
};

const SIGNED_STATUSES: readonly VendorCandidateStatus[] = ["contract_signed", "paid_off"];
const RETAINED_STATUSES: readonly VendorCandidateStatus[] = ["retained", "contract_signed", "paid_off"];

// Une date de Paris pour un instant (« retenu le … »).
export function parisDay(instant: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(instant));
}

// P5, P8 : signé dès que le statut le dit (ou la reprise l'a déclaré) ; « non renseigné » pour un retenu
// repris d'un fichier qui ne le dit pas ; sinon « non signé ».
export function retainedContract(status: VendorCandidateStatus, takeover: RetainedVendorTakeover): RetainedContract {
  if (SIGNED_STATUSES.includes(status) || takeover === "signed") return "signed";
  return takeover === "unknown" ? "unknown" : "unsigned";
}
type RetainedVendorTakeover = "signed" | "unsigned" | "unknown" | null | undefined;

function sumOf(values: (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null);
  return known.length > 0 ? known.reduce((sum, value) => sum + value, 0) : null;
}

export function buildBudgetVendorRows(
  slots: EventVendorSlot[],
  categories: { eventVendorSlotId: string; lines: BudgetLine[] }[],
  today: string,
  extras: RowExtras = { candidates: [], reminders: new Map() },
): { rows: BudgetVendorRow[]; totals: BudgetVendorTotals } {
  const rows = slots.map((slot): BudgetVendorRow => {
    const lines = categories.find((category) => category.eventVendorSlotId === slot.id)?.lines ?? [];
    const plannedCents = sumOf(lines.map((line) => line.estimatedAmountCents));
    const retainedQuotes = sumOf(slot.retainedVendors.map((vendor) => vendor.quoteAmountCents));
    // Lot 73a (P9) : le même calcul que le montant d'un mariage sur la fiche d'un prestataire.
    const actualCents = slotActualCents(lines) ?? retainedQuotes;
    const paidCents = sumOf(lines.map((line) => line.paidAmountCents)) ?? 0;
    const payments = lines
      .flatMap((line) => line.payments.map((payment) => ({ ...payment, lineLabel: line.label, late: payment.status !== "paid" && payment.dueOn < today })))
      .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.label.localeCompare(b.label));
    const remainingCents = actualCents !== null ? actualCents - paidCents : null;
    const settled = actualCents !== null && paidCents > 0 && (remainingCents ?? 0) <= 0;
    const ofSlot = extras.candidates.filter((candidate) => candidate.vendorSlotId === slot.id);
    // Les retenus dans l'ordre du poste ; ceux que l'onglet ne connaît pas (sans liste de candidats, tests
    // et anciens appels) gardent leur nom, sans fiche ni date.
    const retained = slot.retainedVendors.map((vendor): RetainedEntry => {
      const candidate = ofSlot.find((entry) => entry.id === vendor.candidateId);
      return {
        candidateId: vendor.candidateId,
        vendorId: candidate?.vendorId ?? null,
        name: vendor.vendorName,
        contract: retainedContract(candidate?.status ?? (slot.status === "contract_signed" || slot.status === "paid_off" ? slot.status : "retained"), vendor.takeoverContract),
        retainedOn: candidate?.retainedAt ? parisDay(candidate.retainedAt) : null,
        lastReminder: extras.reminders.get(vendor.candidateId) ?? null,
      };
    });
    const running = ofSlot.filter((candidate) => candidate.status !== "dismissed" && !RETAINED_STATUSES.includes(candidate.status));
    const comparing = running.length;
    const quotes = running.filter((candidate) => candidate.quoteAmountCents !== null || candidate.hasQuoteFile).length;
    const stage: RowStage = slot.notRequired ? "not_required" : retained.length > 0 ? "retained" : comparing > 0 ? "comparing" : "to_find";
    const unsigned = retained.find((entry) => entry.contract === "unsigned");
    const quickAction: QuickAction =
      stage === "to_find" || stage === "comparing" ? { kind: "add" } : stage === "retained" && unsigned ? { kind: "remind", candidateId: unsigned.candidateId, vendorName: unsigned.name } : null;
    const nextPayment = payments.find((payment) => payment.status !== "paid") ?? null;
    return {
      slotId: slot.id,
      label: slot.label,
      icon: slot.icon,
      status: slot.status,
      vendorNames: [...new Set([...slot.retainedVendors.map((vendor) => vendor.vendorName), ...lines.flatMap((line) => (line.vendorName ? [line.vendorName] : []))])],
      contracts: slot.retainedVendors.flatMap((vendor) => (vendor.takeoverContract ? [{ name: vendor.vendorName, contract: vendor.takeoverContract }] : [])),
      lines,
      plannedCents,
      actualCents,
      varianceCents: plannedCents !== null && actualCents !== null ? actualCents - plannedCents : null,
      paidCents,
      remainingCents,
      nextPayment,
      settled,
      engaged: lines.some((line) => line.committedAmountCents !== null),
      engagedCents: sumOf(lines.map((line) => line.committedAmountCents)) ?? 0,
      payments,
      attachments: lines.flatMap((line) => line.attachments.map((attachment) => ({ ...attachment, lineId: line.id, lineLabel: line.label }))),
      retained,
      stage,
      comparing,
      quotes,
      quickAction,
      signed: actualCents !== null && ((retained.length > 0 && retained.every((entry) => entry.contract === "signed")) || settled),
      late: nextPayment?.late ?? false,
    };
  });
  const actualTotal = rows.reduce((sum, row) => sum + (row.actualCents ?? 0), 0);
  const signedCents = rows.reduce((sum, row) => sum + (row.signed ? (row.actualCents ?? 0) : 0), 0);
  const totals: BudgetVendorTotals = {
    plannedCents: rows.reduce((sum, row) => sum + (row.plannedCents ?? 0), 0),
    actualCents: actualTotal,
    varianceCents: rows.reduce((sum, row) => sum + (row.varianceCents ?? 0), 0),
    paidCents: rows.reduce((sum, row) => sum + row.paidCents, 0),
    remainingCents: rows.reduce((sum, row) => sum + (row.remainingCents ?? 0), 0),
    engagedCents: rows.reduce((sum, row) => sum + row.engagedCents, 0),
    signedCents,
    allSigned: actualTotal > 0 && signedCents === actualTotal,
    varianceCount: rows.filter((row) => row.varianceCents !== null).length,
    unsignedCount: rows.reduce((sum, row) => sum + row.retained.filter((entry) => entry.contract === "unsigned").length, 0),
  };
  return { rows, totals };
}

// L'écart avec son signe toujours écrit (« + 400 € », « − 300 € ») : la couleur n'est qu'un renfort.
export function signedAmount(cents: number, format: (cents: number) => string): string {
  if (cents > 0) return `+ ${format(cents)}`;
  if (cents < 0) return `− ${format(-cents)}`;
  return format(0);
}

// Sur téléphone, le poste en retard d'un paiement vient en tête ; les autres dans l'ordre du budget.
export function phoneOrder(rows: BudgetVendorRow[]): BudgetVendorRow[] {
  return [...rows.filter((row) => row.late), ...rows.filter((row) => !row.late)];
}

// Un poste vide (ni prestataire, ni montant, ni échéance, ni pièce) se supprime sans rien perdre (lot 65g).
export function removableRow(row: BudgetVendorRow): boolean {
  return (
    row.vendorNames.length === 0 &&
    row.comparing === 0 &&
    row.payments.length === 0 &&
    row.attachments.length === 0 &&
    row.lines.every((line) => !line.estimatedAmountCents && !line.quotedAmountCents && !line.committedAmountCents && !line.paidAmountCents)
  );
}
