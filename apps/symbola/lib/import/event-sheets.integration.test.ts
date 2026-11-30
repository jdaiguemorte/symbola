// Lot 14c (IMP-08) — import d'événements depuis des fiches PDF d'un logiciel
// de planification tiers, contre de vrais modules (PostgreSQL réel) : dépôt de
// plusieurs fiches, fiche refusée sans bloquer les autres, valeurs reprises
// (mariés et coordonnées, date, lieux et programme, budget souhaité, champs
// importés), statut proposé et modifiable, rapprochements et doublons,
// confirmation, annulation ; isolation A/B. Fiches entièrement fictives.
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createOrganization, createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { readImportCorpusFile } from "@symbola/testing/import-corpus";
import { getUnallocatedTotals } from "@/modules/budget/service";
import { createProspect, createProspectSource, getEvent, getEventProgram, listEventPlaces, listEvents } from "@/modules/events/service";
import { getImportColumns, getPlatformSettings, setPlatformSettings, startEventSheetsImport } from "@/modules/hub/service";
import { runImportJobsUntilIdle } from "@/lib/import-jobs";
import { getImportPreview, undoImport } from "./apply";
import { getImportGapsView } from "./gaps";
import { decideMatches, getImportMatchesView, setEventSheetStatuses } from "./matching";
import { confirmWithAnswers } from "@/lib/test-fixtures/import-answers";

const { sql, db } = createAppConnection();

afterAll(async () => {
  await sql.end();
});

// Départ de l'import une heure avant l'horloge réelle : les lectures suivantes (colonnes,
// rapprochements) se font à l'heure réelle, et le brouillon ne vit que quelques jours (une date fixe
// le faisait expirer une semaine plus tard). Les fiches du corpus sont en 2027 et 2028.
const NOW = new Date(Date.now() - 60 * 60 * 1000);

async function createPlanner() {
  const organization = await createOrganization(db, `Org ${randomUUID()}`);
  const user = await createUser(db, { organizationId: organization.id, email: `p-${randomUUID()}@symbola.test`, password: "mot-de-passe", role: "owner" });
  const source = await createProspectSource(organization.id, "Outil actuel");
  return { organizationId: organization.id, userId: user.id, sourceId: source.id };
}

type Planner = Awaited<ReturnType<typeof createPlanner>>;

const sheet = (name: string) => ({ fileName: name, bytes: readImportCorpusFile(`logiciel-tiers/${name}`) });

async function startSheets(planner: Planner, files: { fileName: string; bytes: Uint8Array }[], now = NOW) {
  const started = await startEventSheetsImport(db, { organizationId: planner.organizationId, userId: planner.userId, files, now });
  if (started.status !== "started") throw new Error(`import refusé : ${JSON.stringify(started)}`);
  // Lot 15 : les fiches sont lues en tâche de fond.
  await runImportJobsUntilIdle([planner.organizationId]);
  return started.importId;
}

const ALL = ["fiche-evenement-complete.pdf", "fiche-evenement-minimale.pdf", "fiche-evenement-trois-lieux.pdf"];

describe("IMP-08 — Importer ses événements depuis les fiches PDF", () => {
  it("quand elle dépose plusieurs fiches, chaque fiche devient une ligne et les colonnes sont déjà reconnues", async () => {
    const planner = await createPlanner();
    const importId = await startSheets(planner, ALL.map(sheet));
    const columns = await getImportColumns(db, planner.organizationId, importId);
    expect(columns!.columns.every((column) => column.saved !== null)).toBe(true);
    const matches = await getImportMatchesView(planner.organizationId, importId);
    expect(matches!.rows.map((row) => row.values.client1FirstName)).toEqual(["Léa", "Inès", expect.any(String)]);
    expect(matches!.rows.every((row) => row.errors.length === 0)).toBe(true);
  });

  it("au-delà du nombre de fiches réglé par l'Admin, le dépôt est refusé", async () => {
    const planner = await createPlanner();
    const settings = await getPlatformSettings(db);
    await setPlatformSettings(db, { adminUserId: planner.userId, ...settings, importMaxSheets: 2 });
    try {
      expect(await startEventSheetsImport(db, { ...planner, files: ALL.map(sheet), now: NOW })).toEqual({ status: "rejected", reason: "too_many_files" });
    } finally {
      await setPlatformSettings(db, { adminUserId: planner.userId, ...settings });
    }
  });

  it("étant donné une fiche illisible ou qui n'est pas une fiche événement, elle est rejetée avec un motif sans bloquer les autres", async () => {
    const planner = await createPlanner();
    const importId = await startSheets(planner, [
      sheet("fiche-evenement-complete.pdf"),
      { fileName: "notes.pdf", bytes: new TextEncoder().encode("Nom;Ville\nA;B") },
      { fileName: "facture.pdf", bytes: readImportCorpusFile("logiciel-tiers/prestataires.xlsx") },
    ]);
    const gaps = await getImportGapsView(planner.organizationId, importId);
    expect(gaps!.rejected.map((row) => ({ line: row.lineNumber, reasons: row.reasons.map((reason) => `${reason.code}:${reason.value}`) }))).toEqual([
      { line: 2, reasons: ["sheet_rejected:not_pdf"] },
      { line: 3, reasons: ["sheet_rejected:not_pdf"] },
    ]);
    const preview = await getImportPreview(planner.organizationId, importId);
    expect(preview).toMatchObject({ counts: { creations: 1, updates: 0 }, rejectedCount: 2 });
  });

  it("à la confirmation : mariés et coordonnées, date, lieux (le premier en lieu de réception) et programme avec leurs heures, budget souhaité ; lot 71a : noms à la casse de l'app, note dans « Notes », total et réglé à répartir, rien en champs importés", async () => {
    const planner = await createPlanner();
    const importId = await startSheets(planner, [sheet("fiche-evenement-complete.pdf")]);
    const result = await confirmWithAnswers({ ...planner, importId, defaultProspectSourceId: planner.sourceId });
    expect(result).toEqual({ status: "applied", result: { created: 1, updated: 0, unchanged: 0, rejected: 0, rowsAside: [], figures: { kind: "rows", rows: 1 } } });

    const [summary] = await listEvents({ organizationId: planner.organizationId });
    const event = (await getEvent(planner.organizationId, summary!.id))!;
    expect(event).toMatchObject({ eventDate: "2027-06-12", venueName: "Domaine des Tilleuls", status: "confirmed", wantedBudgetCents: 2_500_000, prospectSourceId: planner.sourceId });
    expect(event.clients).toMatchObject([
      { firstName: "Léa", lastName: "Martin", email: "lea.martin@example.org", phone: "06 39 98 01 01", addressLine: "12 rue des Lilas", postalCode: "86000", city: "Poitiers" },
      { firstName: "Hugo", lastName: "Bernard", email: "hugo.bernard@example.org", phone: null, city: "Poitiers" },
    ]);
    expect((await listEventPlaces(planner.organizationId, event.id)).map((place) => place.label)).toEqual(["Domaine des Tilleuls", "Église Saint-Exemple de Villefictive"]);
    expect((await getEventProgram(planner.organizationId, event.id)).items.map((item) => `${item.startTime.slice(0, 5)} ${item.label}`)).toEqual([
      "14:30 Domaine des Tilleuls",
      "16:00 Église Saint-Exemple de Villefictive",
    ]);
    // Lot 71a (C-56) : la note va dans « Notes », le total et le réglé au total « à répartir » du budget ;
    // le solde se recalcule. Plus rien en « Champs importés ».
    expect(event.importedFields ?? null).toBeNull();
    expect(event.notes).toBe("Cérémonie laïque");
    expect(await getUnallocatedTotals(planner.organizationId, event.id)).toMatchObject({ committedCents: 2_165_050, paidCents: 320_000 });
  });

  it("décision J : confirmé (date à venir et lieu), clôturé (date passée, lot 34a) ; la planner change le statut d'une ligne dans l'aperçu", async () => {
    const planner = await createPlanner();
    // Le 1er juillet 2027, la fiche du 12 juin 2027 est passée.
    const importId = await startSheets(planner, ALL.map(sheet), new Date("2027-07-01T08:00:00Z"));
    let preview = await getImportPreview(planner.organizationId, importId);
    expect(preview!.creations.map((row) => row.values.status)).toEqual(["closed", "confirmed", "confirmed"]);

    const third = preview!.creations[2]!;
    expect(await setEventSheetStatuses(planner.organizationId, importId, [{ rowIndex: third.rowIndex, status: "option" }])).toBe(true);
    expect(await setEventSheetStatuses(planner.organizationId, importId, [{ rowIndex: third.rowIndex, status: "inconnu" }])).toBe(false);
    preview = await getImportPreview(planner.organizationId, importId);
    expect(preview!.creations.map((row) => row.values.status)).toEqual(["closed", "confirmed", "option"]);

    // Lot 71c (C-64) : « Où en est-il ? » donne le statut des fiches (« Signé » : Confirmé), sauf celle
    // dont la planner a choisi le statut dans l'aperçu, qui l'emporte.
    await confirmWithAnswers({ ...planner, importId, defaultProspectSourceId: planner.sourceId, answers: { eventStage: "signed" } });
    const statuses = (await listEvents({ organizationId: planner.organizationId })).map((event) => `${event.eventDate} ${event.status}`).sort();
    expect(statuses).toEqual(["2027-06-12 confirmed", "2027-09-03 confirmed", "2028-12-09 option"]);
  });

  it("rapprochements : un événement déjà présent (mêmes mariés, même date) est proposé en mise à jour ; deux fiches du même lot pour le même événement sont signalées", async () => {
    const planner = await createPlanner();
    const { id: existing } = await createProspect({
      organizationId: planner.organizationId,
      createdByUserId: planner.userId,
      prospectSourceId: planner.sourceId,
      clients: [{ firstName: "Léa", lastName: "Martin" }, { firstName: "Hugo", lastName: "Bernard" }],
      eventDate: "2027-06-12",
    });
    const importId = await startSheets(planner, [sheet("fiche-evenement-complete.pdf"), sheet("fiche-evenement-minimale.pdf"), { ...sheet("fiche-evenement-complete.pdf"), fileName: "copie.pdf" }]);
    const matches = await getImportMatchesView(planner.organizationId, importId);
    expect(matches!.rows[0]!.match).toMatchObject({ candidateId: existing, status: "proposed" });
    expect(matches!.rows[2]!.sameAsLine).toBe(1);
    expect(matches!.rows[1]!.sameAsLine).toBeUndefined();

    await decideMatches(planner.organizationId, importId, [{ rowIndex: 0, decision: "accept" }, { rowIndex: 2, decision: "accept" }]);
    await confirmWithAnswers({ ...planner, importId, defaultProspectSourceId: planner.sourceId });
    const event = (await getEvent(planner.organizationId, existing))!;
    expect(event.clients[0]).toMatchObject({ firstName: "Léa", email: "lea.martin@example.org" });
    expect(event.wantedBudgetCents).toBe(2_500_000);
    expect((await listEventPlaces(planner.organizationId, existing)).map((place) => place.label)).toEqual(["Domaine des Tilleuls", "Église Saint-Exemple de Villefictive"]);
    expect(await listEvents({ organizationId: planner.organizationId })).toHaveLength(2);
  });

  it("l'import est annulable : événements créés supprimés avec leurs lieux et leur programme, événement mis à jour remis à ses valeurs", async () => {
    const planner = await createPlanner();
    const { id: existing } = await createProspect({
      organizationId: planner.organizationId,
      createdByUserId: planner.userId,
      prospectSourceId: planner.sourceId,
      clients: [{ firstName: "Léa", lastName: "Martin" }, { firstName: "Hugo", lastName: "Bernard" }],
      eventDate: "2027-06-12",
    });
    const importId = await startSheets(planner, ALL.map(sheet));
    // Les rapprochements sont calculés à l'ouverture de l'étape.
    expect((await getImportMatchesView(planner.organizationId, importId))!.rows[0]!.match?.candidateId).toBe(existing);
    await decideMatches(planner.organizationId, importId, [{ rowIndex: 0, decision: "accept" }]);
    expect(await confirmWithAnswers({ ...planner, importId, defaultProspectSourceId: planner.sourceId })).toEqual({ status: "applied", result: expect.anything() });
    expect(await listEvents({ organizationId: planner.organizationId })).toHaveLength(3);

    const undo = await undoImport({ ...planner, importId });
    // Lot 71a : les trois évènements, et le total « à répartir » de chaque fiche qui en donne un.
    expect(undo).toMatchObject({ status: "done", outcomes: { kept_modified: 0 } });
    expect(undo.status === "done" ? undo.outcomes.undone : 0).toBeGreaterThanOrEqual(3);
    expect(await getUnallocatedTotals(planner.organizationId, existing)).toBeNull();
    expect((await listEvents({ organizationId: planner.organizationId })).map((event) => event.id)).toEqual([existing]);
    const event = (await getEvent(planner.organizationId, existing))!;
    expect(event).toMatchObject({ wantedBudgetCents: null, venueName: null });
    expect(event.clients[0]).toMatchObject({ lastName: "Martin", email: null });
    expect(await listEventPlaces(planner.organizationId, existing)).toEqual([]);
    expect((await getEventProgram(planner.organizationId, existing)).items).toEqual([]);
  });

  it("isolation : aucun rapprochement avec un événement d'une autre organisation ; l'import de A est invisible pour B", async () => {
    const a = await createPlanner();
    const b = await createPlanner();
    await createProspect({
      organizationId: b.organizationId,
      createdByUserId: b.userId,
      prospectSourceId: b.sourceId,
      clients: [{ firstName: "Léa", lastName: "Martin" }, { firstName: "Hugo", lastName: "Bernard" }],
      eventDate: "2027-06-12",
    });
    const importId = await startSheets(a, [sheet("fiche-evenement-complete.pdf")]);
    const matches = await getImportMatchesView(a.organizationId, importId);
    expect(matches!.rows[0]!.match).toBeNull();
    expect(await getImportMatchesView(b.organizationId, importId)).toBeNull();
    expect(await setEventSheetStatuses(b.organizationId, importId, [{ rowIndex: 0, status: "option" }])).toBe(false);
    await confirmWithAnswers({ ...a, importId, defaultProspectSourceId: a.sourceId });
    expect(await listEvents({ organizationId: b.organizationId })).toHaveLength(1);
  });
});
