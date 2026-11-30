// Lot 74c (HUB-10, ARC-13, DAT-10 ; C-10, B13 ; spécification du lot 74, § 6.3, critère 5) — le seul mariage
// d'exemple, contre un vrai PostgreSQL, tous modules confondus : il n'entre ni dans l'export de l'organisation, ni
// dans une recherche RGPD, ni dans les comptes de l'accueil ; il se retire d'un clic avec toutes ses données ; celui
// de A n'apparaît jamais chez B. (E-reporting : quotes-31c.integration.test.ts, la quittance DEMO n'y figure pas.)
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createOrganization } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import {
  eventsPrivacy,
  getActiveEventsTrial,
  getEvent,
  hasRealEvents,
  listEvents,
  startEventsTrial,
  startExampleEvent,
} from "@/modules/events/service";
import { collectOrganizationData } from "@/lib/export/organization-export";
import { endTrial } from "@/lib/demo-purge";

const { sql, db } = createAppConnection();
const plannerId = randomUUID();

afterAll(async () => {
  await sql.end();
});

async function organization() {
  return (await createOrganization(db, `Org ${randomUUID()}`)).id;
}

describe("HUB-10 — Le mariage d'exemple unique (lot 74c)", () => {
  it("un seul exemple à la fois : l'ouvrir de nouveau, ou « démarrer l'essai », rouvre le même", async () => {
    const organizationId = await organization();
    const first = await startExampleEvent({
      organizationId,
      userId: plannerId,
      locale: "fr",
    });
    expect(
      (
        await startExampleEvent({
          organizationId,
          userId: plannerId,
          locale: "en",
        })
      ).eventId,
    ).toBe(first.eventId);
    expect(
      (
        await startEventsTrial({
          organizationId,
          userId: plannerId,
          locale: "fr",
        })
      ).eventId,
    ).toBe(first.eventId);
    expect(
      (await listEvents({ organizationId })).filter((event) => event.isDemo),
    ).toHaveLength(1);
  });

  it("n'entre ni dans l'export de l'organisation, ni dans une recherche RGPD, ni dans les comptes de l'accueil", async () => {
    const organizationId = await organization();
    const example = await startExampleEvent({
      organizationId,
      userId: plannerId,
      locale: "fr",
    });
    const exported = JSON.stringify(
      await collectOrganizationData(organizationId),
    );
    expect(exported).not.toContain(example.eventId);
    expect(exported).not.toContain("(exemple)");
    expect(
      await eventsPrivacy.find({ organizationId, terms: { name: "Léa" } }),
    ).toEqual([]);
    expect(await hasRealEvents(organizationId)).toBe(false);
  });

  it("se retire d'un clic, avec toutes ses données ; un nouvel exemple peut ensuite s'ouvrir", async () => {
    const organizationId = await organization();
    const example = await startExampleEvent({
      organizationId,
      userId: plannerId,
      locale: "fr",
    });
    await endTrial(organizationId, example.eventId);
    expect(await getEvent(organizationId, example.eventId)).toBeNull();
    expect(await getActiveEventsTrial(organizationId)).toBeNull();
    expect(
      (
        await startExampleEvent({
          organizationId,
          userId: plannerId,
          locale: "fr",
        })
      ).eventId,
    ).not.toBe(example.eventId);
  });

  it("abus : l'exemple de A n'apparaît jamais chez B, et B ne peut pas le retirer", async () => {
    const organizationId = await organization();
    const otherOrganizationId = await organization();
    const example = await startExampleEvent({
      organizationId,
      userId: plannerId,
      locale: "fr",
    });
    expect(await listEvents({ organizationId: otherOrganizationId })).toEqual(
      [],
    );
    expect(await getActiveEventsTrial(otherOrganizationId)).toBeNull();
    await endTrial(otherOrganizationId, example.eventId);
    expect(await getEvent(organizationId, example.eventId)).not.toBeNull();
  });
});
