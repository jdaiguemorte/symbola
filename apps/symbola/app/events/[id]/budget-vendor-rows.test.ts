import { describe, expect, it } from "vitest";
import type { BudgetLine, EventVendorSlot, VendorPayment } from "@symbola/contracts";
import { buildBudgetVendorRows, phoneOrder, removableRow, retainedContract, signedAmount, type RowCandidate } from "./budget-vendor-rows";

function slot(id: string, label: string, retained: { name: string; quote: number | null }[] = []): EventVendorSlot {
  return {
    id,
    eventId: "e",
    label,
    status: retained.length > 0 ? "retained" : "to_find",
    notRequired: false,
    retainedVendors: retained.map((vendor, index) => ({ candidateId: `${id}-c${index}`, vendorName: vendor.name, quoteAmountCents: vendor.quote })),
    position: 0,
    brief: null,
    icon: null,
  };
}

function payment(id: string, label: string, amountCents: number, dueOn: string, paidOn: string | null = null): VendorPayment {
  return { id, lineId: "l", label, amountCents, fixedAmountCents: amountCents, percentageBasisPoints: null, dueOn, paidOn, status: paidOn ? "paid" : "due", declaration: null, refusalReason: null, payerId: null, handover: null };
}

function line(slotId: string, values: Partial<BudgetLine>): BudgetLine {
  return {
    id: `${slotId}-line`,
    eventVendorSlotId: slotId,
    label: "Ligne",
    vendorCandidateId: null,
    vendorName: null,
    position: 0,
    estimatedAmountCents: null,
    quotedAmountCents: null,
    committedAmountCents: null,
    paidAmountCents: null,
    remainingAmountCents: null,
    varianceCents: null,
    variancePercent: null,
    paidFromPayments: false,
    attachments: [],
    payments: [],
    vatRateBasisPoints: 2000,
    ht: { estimatedCents: null, quotedCents: null, committedCents: null, paidCents: null, remainingCents: null, varianceCents: null },
    ...values,
  };
}

describe("BUD-01, BUD-03, BUD-04 — Budget et prestataires, une seule vue (lot 63c, M9)", () => {
  const today = "2026-11-21";
  const slots = [slot("traiteur", "Traiteur", [{ name: "Les Saveurs", quote: 840000 }]), slot("photo", "Photographe", [{ name: "Studio Lumière", quote: 220000 }]), slot("dj", "DJ"), slot("fleurs", "Fleurs")];
  const categories = [
    {
      eventVendorSlotId: "traiteur",
      lines: [
        line("traiteur", {
          estimatedAmountCents: 800000,
          quotedAmountCents: 840000,
          committedAmountCents: 840000,
          paidAmountCents: 252000,
          paidFromPayments: true,
          payments: [payment("solde", "Solde", 588000, "2027-06-14"), payment("acompte", "Acompte", 252000, "2026-10-02", "2026-10-02")],
          attachments: [{ id: "a1", kind: "quote", mime: "application/pdf", sizeBytes: 1000, createdAt: "2026-11-20T10:00:00Z" }],
        }),
      ],
    },
    { eventVendorSlotId: "photo", lines: [line("photo", { estimatedAmountCents: 250000, quotedAmountCents: 220000, paidAmountCents: 220000 })] },
    { eventVendorSlotId: "dj", lines: [line("dj", { estimatedAmountCents: 120000, quotedAmountCents: 110000, paidAmountCents: 20000, payments: [payment("dj-solde", "Solde", 90000, "2026-11-20")] })] },
    { eventVendorSlotId: "fleurs", lines: [line("fleurs", { estimatedAmountCents: 180000 })] },
  ];
  const { rows, totals } = buildBudgetVendorRows(slots, categories, today);
  const row = (id: string) => rows.find((candidate) => candidate.slotId === id)!;

  it("par ligne : prévu, réel, écart (réel − prévu), réglé et reste à payer", () => {
    expect(row("traiteur")).toMatchObject({ plannedCents: 800000, actualCents: 840000, varianceCents: 40000, paidCents: 252000, remainingCents: 588000 });
    expect(row("photo")).toMatchObject({ varianceCents: -30000, remainingCents: 0, settled: true });
    expect(row("fleurs")).toMatchObject({ plannedCents: 180000, actualCents: null, varianceCents: null, paidCents: 0, remainingCents: null, settled: false });
  });

  it("la prochaine échéance est la première non payée ; « En retard » si sa date est passée (horloge simulée)", () => {
    expect(row("traiteur").nextPayment).toMatchObject({ id: "solde", late: false });
    expect(row("dj").nextPayment).toMatchObject({ id: "dj-solde", late: true });
    // Le jour même n'est pas en retard.
    expect(buildBudgetVendorRows(slots, categories, "2026-11-20").rows.find((candidate) => candidate.slotId === "dj")!.nextPayment?.late).toBe(false);
    expect(row("photo").nextPayment).toBeNull();
  });

  it("l'échéancier dépliable suit l'ordre des dates ; les pièces du prestataire sont sous son nom", () => {
    expect(row("traiteur").payments.map((item) => item.id)).toEqual(["acompte", "solde"]);
    expect(row("traiteur").attachments).toHaveLength(1);
    expect(row("traiteur").vendorNames).toEqual(["Les Saveurs"]);
  });

  it("l'engagé reste calculé (exports, détail du budget), sans être dit sur l'onglet (P14)", () => {
    expect(row("traiteur").engaged).toBe(true);
    expect(row("photo").engaged).toBe(false);
    expect(totals.engagedCents).toBe(840000);
  });

  it("les totaux ; l'écart total ne compte que les lignes qui ont un réel", () => {
    expect(totals).toMatchObject({ plannedCents: 1350000, actualCents: 1170000, varianceCents: 0, paidCents: 492000, remainingCents: 678000, engagedCents: 840000, varianceCount: 3 });
  });

  it("sans ligne de budget, le réel est le devis des prestataires retenus", () => {
    const { rows: alone } = buildBudgetVendorRows([slot("traiteur", "Traiteur", [{ name: "Les Saveurs", quote: 840000 }])], [], today);
    expect(alone[0]).toMatchObject({ plannedCents: null, actualCents: 840000, remainingCents: 840000 });
  });

  it("l'écart s'écrit toujours avec son signe", () => {
    const format = (cents: number) => `${cents / 100} €`;
    expect(signedAmount(40000, format)).toBe("+ 400 €");
    expect(signedAmount(-30000, format)).toBe("− 300 €");
    expect(signedAmount(0, format)).toBe("0 €");
  });
});

// Lot 73e — le jeu de la page 21 des maquettes : « Léa & Maxime », neuf postes, six retenus.
type Case = { id: string; label: string; planned: number; actual?: number; paid?: number; status?: RowCandidate["status"]; comparing?: number; quotes?: number; due?: { amount: number; on: string } };
const MAQUETTE: Case[] = [
  { id: "lieu", label: "Lieu de réception", planned: 1200000, actual: 1250000, paid: 375000, status: "contract_signed", due: { amount: 875000, on: "2027-05-12" } },
  { id: "traiteur", label: "Traiteur", planned: 900000, actual: 960000, paid: 0, status: "retained", due: { amount: 288000, on: "2026-11-27" } },
  { id: "photo", label: "Photographe", planned: 400000, actual: 420000, paid: 126000, status: "retained" },
  { id: "fleurs", label: "Fleurs et décoration", planned: 350000, comparing: 2, quotes: 1 },
  { id: "musique", label: "Musique et animation", planned: 250000, actual: 280000, paid: 84000, status: "contract_signed" },
  { id: "coiffure", label: "Coiffure et maquillage", planned: 70000, actual: 65000, paid: 0, status: "contract_signed" },
  { id: "transport", label: "Transport", planned: 80000 },
  { id: "papeterie", label: "Papeterie", planned: 120000, actual: 145000, paid: 0, status: "contract_signed", due: { amount: 43500, on: "2027-01-15" } },
  { id: "patisserie", label: "Pâtisserie", planned: 90000 },
];

function maquette(cases: Case[] = MAQUETTE, today = "2026-11-25") {
  const slots = cases.map((entry) => ({ ...slot(entry.id, entry.label, entry.status ? [{ name: `${entry.label} SARL`, quote: entry.actual ?? null }] : []), status: entry.status ?? (entry.comparing ? "shortlisted" : "to_find") }) as EventVendorSlot);
  const categories = cases.map((entry) => ({
    eventVendorSlotId: entry.id,
    lines: [
      line(entry.id, {
        estimatedAmountCents: entry.planned,
        quotedAmountCents: entry.actual ?? null,
        paidAmountCents: entry.paid ?? null,
        payments: entry.due ? [payment(`${entry.id}-due`, "Acompte", entry.due.amount, entry.due.on)] : [],
      }),
    ],
  }));
  const candidates: RowCandidate[] = cases.flatMap((entry) => [
    ...(entry.status ? [{ id: `${entry.id}-c0`, vendorSlotId: entry.id, vendorId: `${entry.id}-fiche`, vendorName: `${entry.label} SARL`, status: entry.status, quoteAmountCents: entry.actual ?? null, hasQuoteFile: false, retainedAt: "2026-11-17T23:30:00.000Z" }] : []),
    ...Array.from({ length: entry.comparing ?? 0 }, (_, index) => ({ id: `${entry.id}-x${index}`, vendorSlotId: entry.id, vendorId: null, vendorName: `Option ${index}`, status: "shortlisted" as const, quoteAmountCents: index < (entry.quotes ?? 0) ? 100000 : null, hasQuoteFile: false, retainedAt: null })),
  ]);
  return buildBudgetVendorRows(slots, categories, today, { candidates, reminders: new Map([["traiteur-c0", { remindedOn: "2026-11-25", channel: "email" as const, recallOn: "2026-11-28" }]]) });
}

describe("BUD-01 — Les totaux en tête redisent les lignes au centime (lot 73e, critère 3 ; P14)", () => {
  const { rows, totals } = maquette();

  it("prévu 34 600,00 €, réel 31 200,00 €, réglé 5 850,00 €, reste 25 350,00 € sur le jeu de la maquette", () => {
    expect(totals).toMatchObject({ plannedCents: 3460000, actualCents: 3120000, paidCents: 585000, remainingCents: 2535000 });
    expect(totals.plannedCents).toBe(rows.reduce((sum, row) => sum + (row.plannedCents ?? 0), 0));
    expect(totals.remainingCents).toBe(rows.reduce((sum, row) => sum + (row.remainingCents ?? 0), 0));
  });

  it("l'écart ne compte que les postes qui ont un réel, et dit combien : +1 800,00 € sur 6 postes", () => {
    expect(totals.varianceCents).toBe(180000);
    expect(totals.varianceCount).toBe(6);
  });

  it("« dont … signés » : le réel des postes dont tous les retenus ont signé, au centime ; pas « tout signé »", () => {
    expect(totals.signedCents).toBe(1250000 + 280000 + 65000 + 145000);
    expect(totals.allSigned).toBe(false);
    expect(totals.unsignedCount).toBe(2);
  });

  it("« tout signé » quand tous les contrats des postes retenus sont signés", () => {
    const signed = maquette(MAQUETTE.map((entry) => (entry.status ? { ...entry, status: "contract_signed" as const } : entry)));
    expect(signed.totals).toMatchObject({ allSigned: true, signedCents: 3120000, unsignedCount: 0 });
  });

  it("un poste soldé compte dans « signés » même sans contrat signé noté", () => {
    const paid = maquette([{ id: "photo", label: "Photographe", planned: 400000, actual: 420000, paid: 420000, status: "retained" }]);
    expect(paid.rows[0]).toMatchObject({ settled: true, signed: true });
    expect(paid.totals.allSigned).toBe(true);
  });

  it("une ligne sans montant ne compte nulle part ; un devis non signé compte au réel, pas dans « signés »", () => {
    const { rows: alone, totals: sums } = buildBudgetVendorRows(
      [slot("vide", "Vide"), { ...slot("dj", "DJ", [{ name: "Nuit Blanche", quote: 280000 }]), status: "retained" }],
      [{ eventVendorSlotId: "vide", lines: [line("vide", {})] }],
      "2026-11-25",
      { candidates: [{ id: "dj-c0", vendorSlotId: "dj", vendorId: null, vendorName: "Nuit Blanche", status: "retained", quoteAmountCents: 280000, hasQuoteFile: false, retainedAt: null }], reminders: new Map() },
    );
    expect(alone[0]).toMatchObject({ plannedCents: null, actualCents: null, signed: false });
    expect(sums).toMatchObject({ plannedCents: 0, actualCents: 280000, signedCents: 0, allSigned: false, varianceCount: 0, varianceCents: 0 });
  });

  it("deux prestataires retenus sur un poste : signé seulement quand les deux le sont", () => {
    const two = (second: RowCandidate["status"]) =>
      buildBudgetVendorRows(
        [{ ...slot("musique", "Musique", [{ name: "Orchestre", quote: 200000 }, { name: "DJ Nova", quote: 80000 }]), status: "contract_signed" }],
        [],
        "2026-11-25",
        {
          candidates: [
            { id: "musique-c0", vendorSlotId: "musique", vendorId: "o", vendorName: "Orchestre", status: "contract_signed", quoteAmountCents: 200000, hasQuoteFile: false, retainedAt: null },
            { id: "musique-c1", vendorSlotId: "musique", vendorId: "d", vendorName: "DJ Nova", status: second, quoteAmountCents: 80000, hasQuoteFile: false, retainedAt: null },
          ],
          reminders: new Map(),
        },
      );
    expect(two("retained").rows[0]).toMatchObject({ actualCents: 280000, signed: false, quickAction: { kind: "remind", candidateId: "musique-c1", vendorName: "DJ Nova" } });
    expect(two("retained").totals).toMatchObject({ signedCents: 0, unsignedCount: 1 });
    expect(two("contract_signed").rows[0]).toMatchObject({ signed: true, quickAction: null });
    expect(two("contract_signed").totals).toMatchObject({ signedCents: 280000, allSigned: true });
  });
});

describe("PRE-02 — La ligne d'un poste : l'état en mots et l'action rapide (lot 73e, critères 1, 2 et 9 ; P5, P8)", () => {
  const { rows } = maquette();
  const row = (id: string) => rows.find((candidate) => candidate.slotId === id)!;

  it("un retenu dont le contrat n'est pas signé : « Retenu, contrat non signé », retenu le jour de Paris, « Relancer… »", () => {
    expect(row("traiteur").stage).toBe("retained");
    expect(row("traiteur").retained).toEqual([
      { candidateId: "traiteur-c0", vendorId: "traiteur-fiche", name: "Traiteur SARL", contract: "unsigned", retainedOn: "2026-11-18", lastReminder: { remindedOn: "2026-11-25", channel: "email", recallOn: "2026-11-28" } },
    ]);
    expect(row("traiteur").quickAction).toEqual({ kind: "remind", candidateId: "traiteur-c0", vendorName: "Traiteur SARL" });
  });

  it("un contrat signé : aucune action rapide, tout est au menu", () => {
    expect(row("lieu").retained[0]!.contract).toBe("signed");
    expect(row("lieu").quickAction).toBeNull();
  });

  it("un poste à pourvoir ou en comparaison : « Ajouter… » ; la comparaison se compte avec ses devis reçus", () => {
    expect(row("transport")).toMatchObject({ stage: "to_find", quickAction: { kind: "add" } });
    expect(row("fleurs")).toMatchObject({ stage: "comparing", comparing: 2, quotes: 1, quickAction: { kind: "add" } });
  });

  it("un poste non requis n'a pas d'action rapide", () => {
    const { rows: off } = buildBudgetVendorRows([{ ...slot("deco", "Décoration"), notRequired: true, status: "not_required" }], [], "2026-11-25");
    expect(off[0]).toMatchObject({ stage: "not_required", quickAction: null });
  });

  it("P8 : un retenu repris d'un fichier qui ne dit rien du contrat est « non renseigné », sans relance", () => {
    expect(retainedContract("retained", "unknown")).toBe("unknown");
    expect(retainedContract("retained", "signed")).toBe("signed");
    expect(retainedContract("contract_signed", "unsigned")).toBe("signed");
    expect(retainedContract("retained", null)).toBe("unsigned");
    const { rows: taken } = buildBudgetVendorRows([{ ...slot("photo", "Photo", [{ name: "Studio", quote: 1000 }]), retainedVendors: [{ candidateId: "p", vendorName: "Studio", quoteAmountCents: 1000, takeoverContract: "unknown" }] }], [], "2026-11-25");
    expect(taken[0]).toMatchObject({ quickAction: null });
    expect(taken[0]!.retained[0]!.contract).toBe("unknown");
  });

  it("une échéance en retard met la carte du téléphone en tête, les autres gardent l'ordre du budget (horloge simulée)", () => {
    expect(row("traiteur").late).toBe(false);
    const later = maquette(MAQUETTE, "2026-11-28").rows;
    expect(later.find((entry) => entry.slotId === "traiteur")!.late).toBe(true);
    expect(phoneOrder(later).map((entry) => entry.slotId)).toEqual(["traiteur", "lieu", "photo", "fleurs", "musique", "coiffure", "transport", "papeterie", "patisserie"]);
    // La veille de l'échéance et le jour même, rien n'est en retard.
    expect(maquette(MAQUETTE, "2026-11-27").rows.some((entry) => entry.late)).toBe(false);
  });
});

describe("PRE-02 — Supprimer le poste… n'est offert que pour un poste vide (lot 73e, critère 4 ; lot 65g)", () => {
  const { rows } = maquette();
  it("un poste à trouver sans montant se supprime ; un poste avec un prévu, une comparaison ou un retenu, non", () => {
    expect(rows.filter(removableRow)).toEqual([]);
    const { rows: empty } = buildBudgetVendorRows([slot("vide", "Vide")], [{ eventVendorSlotId: "vide", lines: [line("vide", {})] }], "2026-11-25");
    expect(removableRow(empty[0]!)).toBe(true);
  });
});
