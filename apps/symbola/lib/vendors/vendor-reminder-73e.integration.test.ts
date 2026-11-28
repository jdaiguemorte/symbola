// Lot 73e (PRE-02, HUB-08, SEC-10 à SEC-13 ; spécification du lot 73, § 5.5, critères 6 à 9 ; P5, P11) —
// « Relancer… » contre un vrai PostgreSQL (RLS) : ce que la fenêtre montre (retenu le …, dernière relance,
// contact de la fiche), la relance notée puis annulée (sa note comprise), « retenu le » qui ne bouge pas quand
// on modifie le prestataire ; tests d'abus (autre organisation, autre mariage, Planner hors de l'équipe,
// mariage de démonstration) : refusé, rien écrit.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createOrganization } from "@symbola/auth";
import { createAppConnection, type AppDatabase } from "@symbola/db/client";
import { eventTeamMembers, events } from "@symbola/db/schema/events";
import { withOrganization } from "@symbola/db/with-organization";
import { addEventVendorSlot, addVendorCandidate, createProspect, createProspectSource, listLastVendorReminders, listUncontractedVendors, listVendorCandidates, updateVendorCandidate } from "@/modules/events/service";
import { createVendor } from "@/modules/vendors/service";
import { loadReminderContext, noteReminder, parisDayOf, undoReminder, type ReminderAccess } from "./vendor-reminder";

const plannerId = randomUUID();
const TODAY = parisDayOf(new Date());

async function withDb<T>(fn: (db: AppDatabase) => Promise<T>): Promise<T> {
  const { sql, db } = createAppConnection();
  try {
    return await fn(db);
  } finally {
    await sql.end();
  }
}

async function agency() {
  const organizationId = (await withDb((db) => createOrganization(db, `Org ${randomUUID()}`))).id;
  const source = await createProspectSource(organizationId, "Salon");
  const wedding = async (firstName: string) =>
    (await createProspect({ organizationId, createdByUserId: plannerId, prospectSourceId: source.id, clients: [{ firstName, lastName: null }, { firstName: "Maxime", lastName: null }], eventDate: "2099-06-12" })).id;
  const lea = await wedding("Léa");
  const caterer = await addEventVendorSlot(organizationId, lea, "Traiteur");
  const haddad = (await createVendor(organizationId, { name: "Maison Haddad", contactName: "Karim Haddad", phone: "06 00 00 41 27", email: "contact@maison-haddad.example" })).vendor;
  const candidate = await addVendorCandidate({ organizationId, eventId: lea, vendorSlotId: caterer.id, vendorName: "Maison Haddad", vendorId: haddad.id });
  await updateVendorCandidate({ organizationId, candidateId: candidate.id, status: "retained", changedByUserId: plannerId });
  const access: ReminderAccess = { organizationId, userId: plannerId, viewer: { userId: plannerId, role: "owner", allPlannersSeeAll: true } };
  return { organizationId, lea, wedding, caterer, haddad, candidate, access };
}

const note = (access: ReminderAccess, eventId: string, candidateId: string, extra: Partial<{ recallOn: string | null; note: string }> = {}) =>
  noteReminder(access, { eventId, candidateId, channel: "email", remindedOn: TODAY, recallOn: extra.recallOn ?? null, note: extra.note ?? "", today: TODAY });

describe("PRE-02 — Ce que montre « Relancer… » (lot 73e, critères 6 et 9)", () => {
  it("le prestataire, son poste, ses mariés, le jour où il a été retenu, aucune relance encore, et le contact de sa fiche", async () => {
    const context = await agency();
    const shown = await loadReminderContext(context.access, { eventId: context.lea, candidateId: context.candidate.id });
    expect(shown).toMatchObject({
      vendorName: "Maison Haddad",
      slotLabel: "Traiteur",
      couple: "Léa & Maxime",
      contract: true,
      retainedOn: TODAY,
      lastReminder: null,
      contact: { contactName: "Karim Haddad", phone: "06 00 00 41 27", email: "contact@maison-haddad.example" },
    });
  });

  it("critère 9 — « retenu le » ne bouge pas quand on modifie le prestataire ensuite", async () => {
    const context = await agency();
    const before = (await listVendorCandidates(context.organizationId, context.lea)).find((entry) => entry.id === context.candidate.id)!.retainedAt;
    await updateVendorCandidate({ organizationId: context.organizationId, candidateId: context.candidate.id, quoteAmountCents: 960000 });
    const after = (await listVendorCandidates(context.organizationId, context.lea)).find((entry) => entry.id === context.candidate.id)!;
    expect(after.retainedAt).toBe(before);
    expect(after.retainedAt).not.toBeNull();
  });
});

describe("PRE-02, HUB-08 — Noter la relance, puis l'annuler (lot 73e, critère 8)", () => {
  it("notée : la ligne lit aussitôt la dernière relance ; le prestataire quitte « Aujourd'hui » jusqu'au rappel", async () => {
    const context = await agency();
    const recall = new Date(`${TODAY}T00:00:00Z`);
    recall.setUTCDate(recall.getUTCDate() + 3);
    const recallOn = recall.toISOString().slice(0, 10);
    const outcome = await note(context.access, context.lea, context.candidate.id, { recallOn });
    expect(outcome).toMatchObject({ status: "noted", vendorName: "Maison Haddad" });
    expect((await listLastVendorReminders(context.organizationId, context.lea)).get(context.candidate.id)).toEqual({ remindedOn: TODAY, channel: "email", recallOn });
    expect((await loadReminderContext(context.access, { eventId: context.lea, candidateId: context.candidate.id }))!.lastReminder).toEqual({ remindedOn: TODAY, channel: "email", recallOn });
    const pending = async (day: string) => (await listUncontractedVendors(context.organizationId, day)).map((vendor) => vendor.vendorName);
    expect(await pending(TODAY)).toEqual([]);
    // La veille du rappel, toujours absent ; le jour même, de retour (horloge simulée).
    const eve = new Date(recall);
    eve.setUTCDate(eve.getUTCDate() - 1);
    expect(await pending(eve.toISOString().slice(0, 10))).toEqual([]);
    expect(await pending(recallOn)).toEqual(["Maison Haddad"]);
  });

  it("« Annuler » dans les dix secondes retire la relance et sa note ; plus tard, non", async () => {
    const context = await agency();
    const outcome = await note(context.access, context.lea, context.candidate.id, { note: "Contrat promis pour vendredi." });
    if (outcome.status !== "noted") throw new Error("relance attendue");
    // Une autre personne ne l'annule pas.
    expect(await undoReminder({ ...context.access, userId: randomUUID() }, { reminderId: outcome.reminderId })).toBe(false);
    // Trop tard (une minute après ; le serveur laisse vingt secondes de marge au-delà des dix du message) :
    // rien ne se retire.
    expect(await undoReminder(context.access, { reminderId: outcome.reminderId, now: new Date(Date.now() + 60_000) })).toBe(false);
    expect(await undoReminder(context.access, { reminderId: outcome.reminderId })).toBe(true);
    expect((await listLastVendorReminders(context.organizationId, context.lea)).size).toBe(0);
    expect((await listVendorCandidates(context.organizationId, context.lea)).find((entry) => entry.id === context.candidate.id)!.notes).toEqual([]);
    expect(await undoReminder(context.access, { reminderId: outcome.reminderId })).toBe(false);
  });
});

describe("SEC-10 à SEC-13 — Abus sur « Relancer… » (lot 73e)", () => {
  it("un prestataire d'un autre mariage ou d'une autre organisation : rien à montrer, rien de noté, rien d'annulé", async () => {
    const context = await agency();
    const ines = await context.wedding("Inès");
    expect(await loadReminderContext(context.access, { eventId: ines, candidateId: context.candidate.id })).toBeNull();
    expect(await note(context.access, ines, context.candidate.id)).toEqual({ status: "not_found" });
    const other = await agency();
    expect(await loadReminderContext(other.access, { eventId: context.lea, candidateId: context.candidate.id })).toBeNull();
    expect(await note(other.access, context.lea, context.candidate.id)).toEqual({ status: "not_found" });
    const outcome = await note(context.access, context.lea, context.candidate.id);
    if (outcome.status !== "noted") throw new Error("relance attendue");
    expect(await undoReminder({ ...other.access, userId: plannerId }, { reminderId: outcome.reminderId })).toBe(false);
    expect((await listLastVendorReminders(context.organizationId, context.lea)).size).toBe(1);
    expect((await listLastVendorReminders(other.organizationId, context.lea)).size).toBe(0);
  });

  it("une Planner restreinte à son équipe ne relance pas un mariage hors de son équipe", async () => {
    const context = await agency();
    const userId = randomUUID();
    const restricted: ReminderAccess = { organizationId: context.organizationId, userId, viewer: { userId, role: "member", allPlannersSeeAll: false } };
    expect(await loadReminderContext(restricted, { eventId: context.lea, candidateId: context.candidate.id })).toBeNull();
    expect(await note(restricted, context.lea, context.candidate.id)).toEqual({ status: "not_found" });
    expect((await listLastVendorReminders(context.organizationId, context.lea)).size).toBe(0);
    await withDb((db) => withOrganization(db, context.organizationId, (tx) => tx.insert(eventTeamMembers).values({ organizationId: context.organizationId, eventId: context.lea, userId, role: "lead" })));
    expect(await note(restricted, context.lea, context.candidate.id)).toMatchObject({ status: "noted" });
  });

  it("un mariage de démonstration : la relance est refusée (HUB-10)", async () => {
    const context = await agency();
    await withDb((db) => withOrganization(db, context.organizationId, (tx) => tx.update(events).set({ isDemo: true }).where(eq(events.id, context.lea))));
    expect(await note(context.access, context.lea, context.candidate.id)).toEqual({ status: "demo" });
    expect((await listLastVendorReminders(context.organizationId, context.lea)).size).toBe(0);
  });

  it("une relance dans l'avenir est refusée", async () => {
    const context = await agency();
    expect(await noteReminder(context.access, { eventId: context.lea, candidateId: context.candidate.id, channel: "phone", remindedOn: "2099-01-01", recallOn: null, note: "", today: TODAY })).toEqual({ status: "invalid" });
  });
});
