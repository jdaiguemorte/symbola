// Lot 78c (EVT-02, UX-01, UX-06, SEC-10, SEC-13 ; recette du 01/12, R04 ; migration 0248, ADR 0127) — les
// « Non » de « À compléter après la reprise », contre un vrai PostgreSQL : gardés par la reprise, comptés
// comme réglés par le même calcul pour la fiche, la page de reprise et « Aujourd'hui », rouverts par
// « Revenir sur ce point » ; un contrat s'écarte prestataire par prestataire ; une heure de fin s'enregistre
// seule. Tests d'abus : l'organisation B n'écarte rien d'une reprise de A ; une Planner qui ne voit pas le
// mariage n'y écarte rien ; une clé inconnue est refusée avant la base, et la contrainte la refuse aussi.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { contractPointKey } from "@symbola/contracts";
import { createOrganization, createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { eventVendorCandidates } from "@symbola/db/schema/events";
import { takeovers } from "@symbola/db/schema/hub";
import { withOrganization } from "@symbola/db/with-organization";
import { addEventVendorSlot, addProgramItem, addVendorCandidate, getEventProgram, setProgramItemEndTime, updateVendorCandidate } from "@/modules/events/service";
import { setTakeoverPointDismissed, TakeoverNotFoundError, TakeoverPointInvalidError } from "@/modules/hub/service";
import { eventChecklistFacts, loadEventChecklist, remainingTakeoverPoints } from "./checklist";
import { enterTakeoverEvent, type TakeoverActor } from "./flow";

const { sql, db } = createAppConnection();

afterAll(async () => {
  await sql.end();
});

async function createPlanner(role: "owner" | "member" = "owner", organizationId?: string, allPlannersSeeAll = true): Promise<TakeoverActor> {
  const orgId = organizationId ?? (await createOrganization(db, `Org ${randomUUID()}`)).id;
  const user = await createUser(db, { organizationId: orgId, email: `p-${randomUUID()}@symbola.test`, password: "mot-de-passe", role });
  return { organizationId: orgId, userId: user.id, viewer: { userId: user.id, role, allPlannersSeeAll } };
}

// « Nadège & Valentin », repris : deux contrats non signés, un moment sans heure de fin, rien d'autre.
async function nadegeValentin(actor: TakeoverActor) {
  const { takeoverId, eventId } = await enterTakeoverEvent(actor, { takeoverId: null, name: "", eventDate: "2028-06-03", clients: [{ firstName: "Nadège", lastName: "Martin" }, { firstName: "Valentin", lastName: "Morel" }] });
  const retain = async (label: string, vendorName: string) => {
    const slot = await addEventVendorSlot(actor.organizationId, eventId, label);
    const candidate = await addVendorCandidate({ organizationId: actor.organizationId, eventId, vendorSlotId: slot.id, vendorName });
    await updateVendorCandidate({ organizationId: actor.organizationId, candidateId: candidate.id, status: "retained", changedByUserId: actor.userId });
    await withOrganization(db, actor.organizationId, (tx) => tx.update(eventVendorCandidates).set({ takeoverContract: "unsigned" }).where(eq(eventVendorCandidates.id, candidate.id)));
    return candidate.id;
  };
  const fleurs = await retain("Fleuriste", "Fleurs & Co");
  const dj = await retain("DJ", "DJ Max");
  await addProgramItem(actor.organizationId, eventId, { startTime: "18:00", label: "Vin d'honneur", vendorSlotIds: [], freeParticipants: [] });
  return { takeoverId, eventId, fleurs, dj };
}

const pointOf = async (actor: TakeoverActor, eventId: string, key: string) => (await loadEventChecklist(actor.organizationId, eventId, { viewer: actor.viewer }))!.points.find((point) => point.key === key)!;

describe("EVT-02 — « À compléter après la reprise » en questions (lot 78c)", () => {
  it("« Non » règle le point pour de bon, partout ; « Revenir sur ce point » le rouvre", async () => {
    const planner = await createPlanner();
    const { takeoverId, eventId } = await nadegeValentin(planner);
    const before = (await remainingTakeoverPoints(planner.organizationId, eventId)).length;

    const view = await setTakeoverPointDismissed(db, { organizationId: planner.organizationId, takeoverId, point: "clientLink", dismissed: true, viewer: planner.viewer });
    expect(view.dismissedPoints).toEqual(["clientLink"]);
    expect(await pointOf(planner, eventId, "clientLink")).toMatchObject({ done: true, dismissed: true });
    expect((await remainingTakeoverPoints(planner.organizationId, eventId, view.dismissedPoints)).length).toBe(before - 1);

    // Deux fois « Non » ne double rien.
    expect((await setTakeoverPointDismissed(db, { organizationId: planner.organizationId, takeoverId, point: "clientLink", dismissed: true })).dismissedPoints).toEqual(["clientLink"]);

    await setTakeoverPointDismissed(db, { organizationId: planner.organizationId, takeoverId, point: "clientLink", dismissed: false, viewer: planner.viewer });
    expect(await pointOf(planner, eventId, "clientLink")).toMatchObject({ done: false, dismissed: false });
  });

  it("un contrat s'écarte prestataire par prestataire ; « Oui, il est signé » le règle par son statut ; les contrats écartés reviennent d'un coup", async () => {
    const planner = await createPlanner();
    const { takeoverId, eventId, fleurs, dj } = await nadegeValentin(planner);
    const facts = await eventChecklistFacts(planner.organizationId, eventId);
    expect(facts!.contractVendors!.map((vendor) => vendor.candidateId).sort()).toEqual([fleurs, dj].sort());

    await setTakeoverPointDismissed(db, { organizationId: planner.organizationId, takeoverId, point: contractPointKey(fleurs), dismissed: true });
    expect(await pointOf(planner, eventId, "contracts")).toMatchObject({ done: false, count: 1, names: ["DJ Max"] });

    await updateVendorCandidate({ organizationId: planner.organizationId, candidateId: dj, status: "contract_signed", changedByUserId: planner.userId });
    expect(await pointOf(planner, eventId, "contracts")).toMatchObject({ done: true, dismissed: true });

    await setTakeoverPointDismissed(db, { organizationId: planner.organizationId, takeoverId, point: "contracts", dismissed: false });
    expect(await pointOf(planner, eventId, "contracts")).toMatchObject({ done: false, count: 1, names: ["Fleurs & Co"] });
  });

  it("« À quelle heure finit ce moment ? » : l'heure de fin s'enregistre seule, le reste du moment ne bouge pas", async () => {
    const planner = await createPlanner();
    const { eventId } = await nadegeValentin(planner);
    const [item] = (await eventChecklistFacts(planner.organizationId, eventId))!.endTimeItems!;
    await setProgramItemEndTime(planner.organizationId, eventId, item!.id, "20:30");
    const saved = (await getEventProgram(planner.organizationId, eventId)).items.find((entry) => entry.id === item!.id)!;
    expect(saved).toMatchObject({ startTime: "18:00", endTime: "20:30", label: "Vin d'honneur" });
    expect(await pointOf(planner, eventId, "endTimes")).toMatchObject({ done: true, dismissed: false });
  });

  it("abus : l'organisation B n'écarte rien d'une reprise de A ; un moment de A ne se modifie pas depuis B", async () => {
    const planner = await createPlanner();
    const other = await createPlanner();
    const { takeoverId, eventId } = await nadegeValentin(planner);
    await expect(setTakeoverPointDismissed(db, { organizationId: other.organizationId, takeoverId, point: "tasks", dismissed: true })).rejects.toBeInstanceOf(TakeoverNotFoundError);
    const [item] = (await eventChecklistFacts(planner.organizationId, eventId))!.endTimeItems!;
    await expect(setProgramItemEndTime(other.organizationId, eventId, item!.id, "20:30")).rejects.toThrow();
    expect((await withOrganization(db, planner.organizationId, (tx) => tx.select({ points: takeovers.dismissedPoints }).from(takeovers).where(eq(takeovers.id, takeoverId))))[0]!.points).toEqual([]);
  });

  it("abus : une Planner qui ne voit pas le mariage n'y écarte rien (lot 52)", async () => {
    const owner = await createPlanner();
    const restricted = await createPlanner("member", owner.organizationId, false);
    const { takeoverId } = await nadegeValentin(owner);
    await expect(setTakeoverPointDismissed(db, { organizationId: owner.organizationId, takeoverId, point: "tasks", dismissed: true, viewer: restricted.viewer })).rejects.toBeInstanceOf(TakeoverNotFoundError);
  });

  it("abus : une clé inconnue est refusée avant la base, et la contrainte la refuse aussi", async () => {
    const planner = await createPlanner();
    const { takeoverId } = await nadegeValentin(planner);
    await expect(setTakeoverPointDismissed(db, { organizationId: planner.organizationId, takeoverId, point: "contracts:pas-un-identifiant", dismissed: true })).rejects.toBeInstanceOf(TakeoverPointInvalidError);
    await expect(
      withOrganization(db, planner.organizationId, (tx) => tx.update(takeovers).set({ dismissedPoints: ["n'importe quoi"] }).where(eq(takeovers.id, takeoverId))),
    ).rejects.toThrow();
  });
});
