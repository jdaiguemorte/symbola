// AIDE-02 — fin d'un essai guidé et purge des essais abandonnés : aucune
// donnée « démo » ne subsiste, dans aucun module (événements, budget et devis),
// ni dans le stockage de fichiers.
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createOrganization } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import {
  budgetLineAttachments,
  budgetLineHistory,
  budgetLines,
  eventBudgetItems,
  eventBudgets,
} from "@symbola/db/schema/budget";
import { withOrganization } from "@symbola/db/with-organization";
import { createStorageClient, readPrivateObject } from "@symbola/files";
import {
  addDefaultVendorSlots,
  getEvent,
  listEventVendorSlots,
  startEventsTrial,
} from "@/modules/events/service";
import {
  attachBudgetLineQuote,
  createAllocationModel,
  listBudgetLines,
  simulateEventBudget,
  updateBudgetLine,
} from "@/modules/budget/service";
import { addQuoteLine, createQuote, getQuote, QuoteNotFoundError } from "@/modules/quotes/service";
import { endTrial, purgeAllExpiredDemoData, purgeOrganizationsDemoData } from "./demo-purge";
import { appendAudit } from "@symbola/db/audit";
import { auditEntries } from "@symbola/db/schema/core";

const HOUR = 60 * 60 * 1000;
// Lot 74c (HUB-10, B13) : un seul évènement fictif, le mariage d'exemple, purgé au bout de 30 jours.
const DAY = 24 * HOUR;
const plannerId = randomUUID();
const TINY_PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "latin1");

async function createOrganizationId(): Promise<string> {
  const { sql, db } = createAppConnection();
  try {
    return (await createOrganization(db, `Org ${randomUUID()}`)).id;
  } finally {
    await sql.end();
  }
}

// Essai avec un budget complet : simulation, ligne prévu/réel (et son
// historique), devis joint stocké.
async function trialWithBudget(organizationId: string, now: Date) {
  const [photographer] = await addDefaultVendorSlots(organizationId, ["Photographe"]);
  const trial = await startEventsTrial({ organizationId, userId: plannerId, locale: "fr", now });
  const model = await createAllocationModel({
    organizationId,
    name: "Tout photo",
    items: [{ defaultVendorSlotId: photographer!.id, percentageBasisPoints: 10000 }],
  });
  await simulateEventBudget({
    organizationId,
    eventId: trial.eventId,
    totalAmountCents: 500000,
    guestCount: 50,
    allocationModelId: model.id,
  });
  const [slot] = await listEventVendorSlots(organizationId, trial.eventId);
  await updateBudgetLine({
    organizationId,
    eventId: trial.eventId,
    eventVendorSlotId: slot!.id,
    field: "estimated",
    amountCents: 500000,
    changedByUserId: plannerId,
  });
  const attachment = await attachBudgetLineQuote({
    organizationId,
    eventId: trial.eventId,
    eventVendorSlotId: slot!.id,
    content: TINY_PDF,
    uploadedByUserId: plannerId,
  });
  // DEV-01 : un devis DEMO sur l'événement fictif.
  const quote = await createQuote({ organizationId, eventId: trial.eventId, createdByUserId: plannerId, now });
  await addQuoteLine(organizationId, quote.id, { label: "Coordination", unit: "forfait", quantityMilli: 1000, unitPriceCents: 100000 });
  return {
    eventId: trial.eventId,
    quoteId: quote.id,
    attachmentKey: await attachmentFileKey(organizationId, attachment.id),
  };
}

async function attachmentFileKey(organizationId: string, attachmentId: string): Promise<string> {
  const { sql, db } = createAppConnection();
  try {
    const [row] = await withOrganization(db, organizationId, (tx) =>
      tx.select({ fileKey: budgetLineAttachments.fileKey }).from(budgetLineAttachments).where(eq(budgetLineAttachments.id, attachmentId)),
    );
    return row!.fileKey;
  } finally {
    await sql.end();
  }
}

// Le fichier est-il encore dans le stockage privé ?
async function isStored(key: string): Promise<boolean> {
  return readPrivateObject(createStorageClient(), key).then(
    () => true,
    () => false,
  );
}

async function remainingBudgetRows(organizationId: string, eventId: string): Promise<number> {
  const { sql, db } = createAppConnection();
  try {
    return await withOrganization(db, organizationId, async (tx) => {
      const budgets = await tx.select().from(eventBudgets).where(eq(eventBudgets.eventId, eventId));
      const items = budgets.length
        ? await tx.select().from(eventBudgetItems).where(inArray(eventBudgetItems.eventBudgetId, budgets.map((b) => b.id)))
        : [];
      const lines = await tx.select().from(budgetLines).where(eq(budgetLines.eventId, eventId));
      const lineIds = lines.map((line) => line.id);
      const history = lineIds.length
        ? await tx.select().from(budgetLineHistory).where(inArray(budgetLineHistory.lineId, lineIds))
        : [];
      const attachments = lineIds.length
        ? await tx.select().from(budgetLineAttachments).where(inArray(budgetLineAttachments.lineId, lineIds))
        : [];
      return budgets.length + items.length + lines.length + history.length + attachments.length;
    });
  } finally {
    await sql.end();
  }
}

describe("AIDE-02 — Fin de l'essai guidé, tous modules confondus", () => {
  it("terminer l'essai supprime aussi son budget (simulation, lignes, historique, devis stockés) et ses devis DEMO", async () => {
    const organizationId = await createOrganizationId();
    const { eventId, quoteId, attachmentKey } = await trialWithBudget(organizationId, new Date());
    expect(await remainingBudgetRows(organizationId, eventId)).toBeGreaterThan(0);
    expect(await isStored(attachmentKey)).toBe(true);

    await endTrial(organizationId, eventId);

    expect(await getEvent(organizationId, eventId)).toBeNull();
    expect(await remainingBudgetRows(organizationId, eventId)).toBe(0);
    expect(await isStored(attachmentKey)).toBe(false);
    await expect(getQuote(organizationId, quoteId)).rejects.toBeInstanceOf(QuoteNotFoundError);
  });

  it("terminer « l'essai » d'un vrai événement ne touche ni l'événement ni son budget", async () => {
    const organizationId = await createOrganizationId();
    const { eventId } = await trialWithBudget(organizationId, new Date());
    // Un identifiant inconnu ou d'un vrai événement : rien n'est supprimé.
    await endTrial(organizationId, randomUUID());
    expect((await listBudgetLines(organizationId, eventId)).lines).toHaveLength(1);
  });

  it("un exemple abandonné depuis plus de 30 jours disparaît avec son budget ; ni la veille, ni un exemple récent", async () => {
    const organizationId = await createOrganizationId();
    const now = new Date();
    const old = await trialWithBudget(organizationId, new Date(now.getTime() - 30 * DAY - HOUR));

    const otherOrganizationId = await createOrganizationId();
    const recent = await trialWithBudget(otherOrganizationId, new Date(now.getTime() - 29 * DAY));

    await purgeOrganizationsDemoData([organizationId, otherOrganizationId], now);

    expect(await getEvent(organizationId, old.eventId)).toBeNull();
    expect(await remainingBudgetRows(organizationId, old.eventId)).toBe(0);
    expect(await isStored(old.attachmentKey)).toBe(false);
    await expect(getQuote(organizationId, old.quoteId)).rejects.toBeInstanceOf(QuoteNotFoundError);
    expect(await remainingBudgetRows(otherOrganizationId, recent.eventId)).toBeGreaterThan(0);
    expect((await getQuote(otherOrganizationId, recent.quoteId)).isDemo).toBe(true);
  });
});

describe("AIDE-02 — Purge planifiée des essais abandonnés", () => {
  // Parcourt toutes les organisations de la base de test (nombreuses en local).
  it("supprime les exemples de plus de 30 jours dans chaque organisation, garde les plus récents", { timeout: 60_000 }, async () => {
    const first = await createOrganizationId();
    const second = await createOrganizationId();
    const now = new Date();
    const old = await startEventsTrial({
      organizationId: first,
      userId: randomUUID(),
      locale: "fr",
      now: new Date(now.getTime() - 30 * DAY - HOUR),
    });
    const recent = await startEventsTrial({ organizationId: second, userId: randomUUID(), locale: "fr", now });

    expect(await purgeAllExpiredDemoData(now)).toBeGreaterThanOrEqual(1);
    expect(await getEvent(first, old.eventId)).toBeNull();
    expect(await getEvent(second, recent.eventId)).not.toBeNull();
  });
});

// Lot 23 (SEC-19, ADR 0060) : les lignes de journal d'un essai (is_demo)
// partent avec lui ; les suppressions de l'essai n'y vont pas une à une.
describe("SEC-19 — Essai guidé et journal d'audit", () => {
  it("terminer l'essai efface ses lignes de journal, garde les autres, et n'écrit pas ses suppressions", async () => {
    const organizationId = await createOrganizationId();
    const { eventId, quoteId } = await trialWithBudget(organizationId, new Date());
    const { sql, db } = createAppConnection();
    try {
      await withOrganization(db, organizationId, async (tx) => {
        await appendAudit(tx, { organizationId, action: "quotes.quote.sent", objectId: quoteId, isDemo: true });
        await appendAudit(tx, { organizationId, action: "quotes.quote.sent", objectId: randomUUID() });
      });
      await endTrial(organizationId, eventId);
      const journal = await withOrganization(db, organizationId, (tx) => tx.select().from(auditEntries).where(eq(auditEntries.organizationId, organizationId)));
      expect(journal.map((entry) => [entry.action, entry.isDemo])).toEqual([["quotes.quote.sent", false]]);
    } finally {
      await sql.end();
    }
  });
});

