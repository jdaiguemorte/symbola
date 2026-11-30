// Lot 72g (CHR-06 ; critères 3 et 6) — « Décaler tout le programme… » d'une journée et « Retirer » un
// moment, contre un vrai PostgreSQL (RLS), par la porte d'entrée du module : la journée choisie bouge, les
// autres non ; un moment « Ponctuel » garde sa nature ; l'annulation rend les heures et le moment ; abus
// d'une autre organisation.
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  addKeyMoment,
  addProgramItem,
  completeProgramItem,
  createProspect,
  createProspectSource,
  EventNotFoundError,
  getEventProgram,
  ProgramShiftOutOfDayError,
  removeProgramItem,
  restoreProgramItem,
  shiftProgramItems,
} from "./service";

const plannerId = randomUUID();

async function wedding(organizationId = randomUUID()) {
  const source = await createProspectSource(organizationId, "Salon");
  const event = await createProspect({ organizationId, createdByUserId: plannerId, prospectSourceId: source.id, clients: [{ firstName: "Léa", lastName: null }], eventDate: "2027-06-12" });
  return { organizationId, eventId: event.id };
}

const line = (startTime: string, label: string, extra: Partial<Parameters<typeof addProgramItem>[2]> = {}) => ({ startTime, label, vendorSlotIds: [], freeParticipants: [], ...extra });

async function threeDays() {
  const { organizationId, eventId } = await wedding();
  const eve = await addKeyMoment(organizationId, eventId, { name: "Veille", date: "2027-06-11" });
  const day = await addKeyMoment(organizationId, eventId, { name: "Jour J", date: "2027-06-12" });
  const soiree = await addProgramItem(organizationId, eventId, line("19:00", "Soirée de la veille", { endTime: "23:00", keyMomentId: eve.id }));
  const arrival = await addProgramItem(organizationId, eventId, line("14:30", "Arrivée des invités", { endTime: "15:15", keyMomentId: day.id }));
  const ceremony = await addProgramItem(organizationId, eventId, line("15:30", "Cérémonie laïque", { endTime: "16:15", keyMomentId: day.id }));
  const fireworks = await addProgramItem(organizationId, eventId, line("22:00", "Feu d'artifice", { keyMomentId: day.id }));
  await completeProgramItem(organizationId, eventId, fireworks.id, { timing: "point" });
  const ball = await addProgramItem(organizationId, eventId, line("23:00", "Bal", { endTime: "01:30", keyMomentId: day.id }));
  return { organizationId, eventId, soiree, dayIds: [arrival.id, ceremony.id, fireworks.id, ball.id] };
}

const hours = async (organizationId: string, eventId: string) =>
  Object.fromEntries((await getEventProgram(organizationId, eventId)).items.map((item) => [item.label, [item.startTime, item.endTime, item.timing ?? "span"]]));

describe("CHR-06 — Décaler tout le programme d'une journée, et annuler (lot 72g, critère 6)", () => {
  it("les moments de la journée bougent d'autant, fin après minuit comprise ; la veille ne bouge pas", async () => {
    const { organizationId, eventId, dayIds } = await threeDays();
    await shiftProgramItems(organizationId, eventId, dayIds, 30);
    expect(await hours(organizationId, eventId)).toEqual({
      "Soirée de la veille": ["19:00", "23:00", "span"],
      "Arrivée des invités": ["15:00", "15:45", "span"],
      "Cérémonie laïque": ["16:00", "16:45", "span"],
      "Feu d'artifice": ["22:30", null, "point"],
      Bal: ["23:30", "02:00", "span"],
    });
  });

  it("« Annuler » décale d'autant dans l'autre sens et rend les heures d'avant", async () => {
    const { organizationId, eventId, dayIds } = await threeDays();
    const before = await hours(organizationId, eventId);
    await shiftProgramItems(organizationId, eventId, dayIds, -45);
    await shiftProgramItems(organizationId, eventId, dayIds, 45);
    expect(await hours(organizationId, eventId)).toEqual(before);
  });

  it("un début qui passerait minuit refuse toute la journée, rien ne bouge", async () => {
    const { organizationId, eventId, dayIds } = await threeDays();
    const before = await hours(organizationId, eventId);
    await expect(shiftProgramItems(organizationId, eventId, dayIds, 60)).rejects.toBeInstanceOf(ProgramShiftOutOfDayError);
    expect(await hours(organizationId, eventId)).toEqual(before);
  });

  it("abus : une autre organisation ne décale pas la journée d'un mariage qui n'est pas le sien", async () => {
    const mine = await threeDays();
    const other = await wedding();
    const before = await hours(mine.organizationId, mine.eventId);
    await expect(shiftProgramItems(other.organizationId, mine.eventId, mine.dayIds, 30)).rejects.toBeInstanceOf(EventNotFoundError);
    expect(await hours(mine.organizationId, mine.eventId)).toEqual(before);
  });
});

describe("CHR-06 — « Retirer » un moment s'annule (lot 72g, critère 3)", () => {
  it("retiré, il quitte le programme ; « Annuler » le rend tel qu'il était", async () => {
    const { organizationId, eventId, soiree } = await threeDays();
    await removeProgramItem(organizationId, soiree.id);
    expect((await getEventProgram(organizationId, eventId)).items.map((item) => item.label)).not.toContain("Soirée de la veille");
    expect(await restoreProgramItem(organizationId, soiree.id)).toBe(true);
    expect((await getEventProgram(organizationId, eventId)).items.find((item) => item.id === soiree.id)).toMatchObject({ startTime: "19:00", endTime: "23:00" });
  });

  it("abus : une autre organisation ne retire ni ne rétablit un moment qui n'est pas le sien", async () => {
    const mine = await threeDays();
    const other = await wedding();
    await removeProgramItem(other.organizationId, mine.soiree.id);
    expect((await getEventProgram(mine.organizationId, mine.eventId)).items.map((item) => item.id)).toContain(mine.soiree.id);
    await removeProgramItem(mine.organizationId, mine.soiree.id);
    expect(await restoreProgramItem(other.organizationId, mine.soiree.id)).toBe(false);
    expect((await getEventProgram(mine.organizationId, mine.eventId)).items.map((item) => item.id)).not.toContain(mine.soiree.id);
  });
});
