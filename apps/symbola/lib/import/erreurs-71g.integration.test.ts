// Lot 71g (HUB-14, P-03, P-16, P-18, SEC-13, SEC-21 ; spécification du lot 71, § 5.7 ; maquette 12) — contre
// un vrai PostgreSQL : un fichier déposé à la mauvaise porte est reconnu et gardé pour sa ligne de reprise
// (critères 1 et 2) ; les trois lignes en défaut du budget fictif se corrigent à « Vérifier » jusqu'à
// l'écriture, ou se laissent de côté et sont au bilan (critère 4) ; chaque correction repasse par la
// validation et la neutralisation, et une correction invalide est refusée même si l'écran est contourné
// (critère 5, tests d'abus).
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createOrganization, createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { readImportCorpusFile } from "@symbola/testing/import-corpus";
import { listBudgetLines } from "@/modules/budget/service";
import { createProspect, createProspectSource } from "@/modules/events/service";
import { createTakeover, decideFreeColumns, getImportColumns, getImportWorkingSet, getPdfImportDraft, getTakeover, saveImportMapping, startEventSheetsImport, startImport, startPdfImport } from "@/modules/hub/service";
import { enterTakeoverEvent, takeoverForUpload, type TakeoverActor } from "@/lib/takeover/flow";
import { confirmWithAnswers } from "@/lib/test-fixtures/import-answers";
import { getImportPreview } from "./apply";
import { correctImportRow, rowsToFix, setImportRowsAside } from "./corrections";
import { decideMatches, getImportMatchesView, parseWorkingSetRows } from "./matching";

const { sql, db } = createAppConnection();
afterAll(async () => {
  await sql.end();
});

async function plannerWithWedding() {
  const organization = await createOrganization(db, `Org ${randomUUID()}`);
  const user = await createUser(db, { organizationId: organization.id, email: `planner-${randomUUID()}@symbola.test`, password: "mot-de-passe", role: "owner" });
  const source = await createProspectSource(organization.id, "Instagram");
  const { id: eventId } = await createProspect({ organizationId: organization.id, createdByUserId: user.id, prospectSourceId: source.id, clients: [{ firstName: "Clara", lastName: "Fictive" }], eventDate: "2027-06-12" });
  return { organizationId: organization.id, userId: user.id, eventId };
}

const actorOf = (planner: { organizationId: string; userId: string }): TakeoverActor => ({ organizationId: planner.organizationId, userId: planner.userId, viewer: { userId: planner.userId, role: "owner", allPlannersSeeAll: true } });

// Le budget de « Clara & Yanis » (22 lignes, trois en défaut), pour le mariage, colonnes proposées.
async function claraYanisBudget(planner: { organizationId: string; userId: string; eventId: string }) {
  const started = await startImport(db, { organizationId: planner.organizationId, userId: planner.userId, entityType: "budget_lines", fileName: "budget-clara-yanis.xlsx", bytes: readImportCorpusFile("tableur-planner/budget-clara-yanis.xlsx"), targetEventId: planner.eventId });
  if (started.status !== "started") throw new Error(JSON.stringify(started));
  const view = await getImportColumns(db, planner.organizationId, started.importId);
  await saveImportMapping(db, { organizationId: planner.organizationId, importId: started.importId, choices: view!.columns.map((column) => ({ columnIndex: column.columnIndex, target: column.proposedFieldKey ?? "ignore", confirmed: true })) });
  await decideFreeColumns(db, { organizationId: planner.organizationId, importId: started.importId, decisions: [] });
  const matches = await getImportMatchesView(planner.organizationId, started.importId);
  const proposed = matches!.rows.filter((row) => row.match?.status === "proposed").map((row) => ({ rowIndex: row.rowIndex, decision: "accept" as const }));
  if (proposed.length > 0) await decideMatches(planner.organizationId, started.importId, proposed);
  return started.importId;
}

async function pendingRows(organizationId: string, importId: string) {
  const set = await getImportWorkingSet(db, organizationId, importId);
  return rowsToFix(set!, parseWorkingSetRows(set!)).pending;
}

describe("HUB-14 — Les lignes à corriger du budget fictif, jusqu'à l'écriture (lot 71g, critère 4)", () => {
  it("trois lignes en défaut : une date impossible, un montant ambigu, un poste manquant, chacune avec son erreur", async () => {
    const planner = await plannerWithWedding();
    const importId = await claraYanisBudget(planner);
    const pending = await pendingRows(planner.organizationId, importId);
    expect(pending.map((row) => [row.lineNumber, row.errors.map((error) => [error.fieldKey, error.code, error.value])])).toEqual([
      [2, [["slotLabel", "required_missing", ""]]],
      [6, [["depositDueOn", "invalid_date", "31/02/2027"]]],
      [11, [["plannedAmount", "ambiguous_amount", "1.950"]]],
    ]);
    // « Importer » mène aux lignes à corriger tant qu'il en reste.
    expect((await getImportPreview(planner.organizationId, importId))?.blockers).toContain("rows_to_fix");
    expect((await confirmWithAnswers({ ...planner, importId })).status).toBe("blocked");
  });

  it("corrigées à l'écran, les 22 lignes sont écrites avec les valeurs corrigées", async () => {
    const planner = await plannerWithWedding();
    const importId = await claraYanisBudget(planner);
    const [slot, date, amount] = await pendingRows(planner.organizationId, importId);
    expect(await correctImportRow(planner.organizationId, importId, { rowIndex: String(slot!.rowIndex), fieldKey: "slotLabel", value: "Transport" })).toEqual({ status: "saved" });
    expect(await correctImportRow(planner.organizationId, importId, { rowIndex: String(date!.rowIndex), fieldKey: "depositDueOn", value: "28/02/2027" })).toEqual({ status: "saved" });
    expect(await correctImportRow(planner.organizationId, importId, { rowIndex: String(amount!.rowIndex), fieldKey: "plannedAmount", value: "195000" })).toEqual({ status: "saved" });
    expect(await pendingRows(planner.organizationId, importId)).toEqual([]);
    expect((await getImportPreview(planner.organizationId, importId))?.blockers).not.toContain("rows_to_fix");

    const confirmed = await confirmWithAnswers({ ...planner, importId });
    expect(confirmed).toMatchObject({ status: "applied", result: { rejected: 0, rowsAside: [] } });
    const lines = (await listBudgetLines(planner.organizationId, planner.eventId)).lines;
    expect(lines).toHaveLength(22);
    expect(lines.find((line) => line.label === "arche")).toMatchObject({ estimatedAmountCents: 195000 });
    expect(lines.find((line) => line.label === "dîner")?.payments.find((payment) => payment.label === "Acompte")).toMatchObject({ dueOn: "2027-02-28" });
    expect(lines.some((line) => line.label === "Navette")).toBe(true);
  });

  it("laissées de côté, les trois lignes ne sont pas écrites et sont au bilan, sans aucune valeur du fichier", async () => {
    const planner = await plannerWithWedding();
    const importId = await claraYanisBudget(planner);
    expect(await setImportRowsAside(planner.organizationId, importId, { rowIndexes: "all", aside: true })).toBe(true);
    expect(await pendingRows(planner.organizationId, importId)).toEqual([]);
    const confirmed = await confirmWithAnswers({ ...planner, importId });
    expect(confirmed).toMatchObject({ status: "applied", result: { rejected: 3 } });
    if (confirmed.status !== "applied") return;
    expect(confirmed.result.rowsAside).toEqual([
      { line: 2, reasons: [{ fieldKey: "slotLabel", code: "required_missing" }] },
      { line: 6, reasons: [{ fieldKey: "depositDueOn", code: "invalid_date" }] },
      { line: 11, reasons: [{ fieldKey: "plannedAmount", code: "ambiguous_amount" }] },
    ]);
    expect((await listBudgetLines(planner.organizationId, planner.eventId)).lines).toHaveLength(19);
  });
});

describe("HUB-14, SEC-13, SEC-21 — Chaque correction repasse par la validation et la neutralisation (lot 71g, critère 5)", () => {
  it("une correction qui commence par « = » est neutralisée avant d'être gardée", async () => {
    const planner = await plannerWithWedding();
    const importId = await claraYanisBudget(planner);
    const [slot] = await pendingRows(planner.organizationId, importId);
    expect(await correctImportRow(planner.organizationId, importId, { rowIndex: String(slot!.rowIndex), fieldKey: "slotLabel", value: "=HYPERLINK(\"http://exemple.test\")" })).toEqual({ status: "saved" });
    const set = await getImportWorkingSet(db, planner.organizationId, importId);
    expect(set!.matching?.corrections).toContainEqual({ rowIndex: slot!.rowIndex, fieldKey: "slotLabel", value: "'=HYPERLINK(\"http://exemple.test\")" });
    expect(parseWorkingSetRows(set!).find((row) => row.rowIndex === slot!.rowIndex)?.values.slotLabel).toBe("'=HYPERLINK(\"http://exemple.test\")");
  });

  it("une correction invalide est refusée par le serveur, même si l'écran est contourné : rien n'est gardé", async () => {
    const planner = await plannerWithWedding();
    const importId = await claraYanisBudget(planner);
    const [slot, date, amount] = await pendingRows(planner.organizationId, importId);
    const refused = [
      { rowIndex: String(date!.rowIndex), fieldKey: "depositDueOn", value: "31/02/2027" },
      { rowIndex: String(amount!.rowIndex), fieldKey: "plannedAmount", value: "999999" },
      { rowIndex: String(slot!.rowIndex), fieldKey: "slotLabel", value: "" },
      // Une ligne sans erreur ne se « corrige » pas : sa valeur lue ne se remplace pas par ce chemin.
      { rowIndex: "2", fieldKey: "plannedAmount", value: "100" },
      // Un champ qui n'existe pas, une ligne hors du fichier, une entrée mal formée.
      { rowIndex: String(slot!.rowIndex), fieldKey: "organizationId", value: "x" },
      { rowIndex: "9999", fieldKey: "slotLabel", value: "Transport" },
      { rowIndex: "-1", fieldKey: "slotLabel", value: "Transport" },
    ];
    for (const input of refused) expect((await correctImportRow(planner.organizationId, importId, input)).status, JSON.stringify(input)).toBe("invalid");
    expect((await getImportWorkingSet(db, planner.organizationId, importId))!.matching?.corrections).toBeUndefined();
    expect(await setImportRowsAside(planner.organizationId, importId, { rowIndexes: [2], aside: true })).toBe(false);
  });

  it("une autre organisation ne corrige ni ne laisse de côté les lignes d'un import qui n'est pas le sien", async () => {
    const planner = await plannerWithWedding();
    const other = await plannerWithWedding();
    const importId = await claraYanisBudget(planner);
    const [slot] = await pendingRows(planner.organizationId, importId);
    expect(await correctImportRow(other.organizationId, importId, { rowIndex: String(slot!.rowIndex), fieldKey: "slotLabel", value: "Transport" })).toEqual({ status: "not_found" });
    expect(await setImportRowsAside(other.organizationId, importId, { rowIndexes: "all", aside: true })).toBe(false);
    expect(await pendingRows(planner.organizationId, importId)).toHaveLength(3);
  });
});

describe("HUB-14, P-16 — Un fichier déposé au mauvais endroit (lot 71g, critères 1 et 2)", () => {
  it("un budget déposé dans « Des contacts » est reconnu comme budget, rien n'est gardé", async () => {
    const planner = await plannerWithWedding();
    const result = await startImport(db, { organizationId: planner.organizationId, userId: planner.userId, entityType: "contacts", fileName: "budget.csv", bytes: readImportCorpusFile("tableur-planner/budget.csv") });
    expect(result).toMatchObject({ status: "rejected", reason: "wrong_kind", misplaced: { kind: "budget_lines", columns: expect.arrayContaining(["Poste", "Prévu", "Réel"]) } });
    // Repris comme budget, le même fichier ouvre l'étape « Questions » (« Pour quel mariage ? »).
    expect(await startImport(db, { organizationId: planner.organizationId, userId: planner.userId, entityType: "budget_lines", fileName: "budget.csv", bytes: readImportCorpusFile("tableur-planner/budget.csv") })).toMatchObject({ status: "started" });
  });

  it("un programme déposé à la ligne « Le mariage » est reconnu, sans rien garder", async () => {
    const planner = await plannerWithWedding();
    const sheet = await startEventSheetsImport(db, { organizationId: planner.organizationId, userId: planner.userId, files: [{ fileName: "programme-jour-j.pdf", bytes: readImportCorpusFile("logiciel-tiers/programme-jour-j.pdf") }] });
    expect(sheet).toMatchObject({ status: "rejected", reason: "wrong_kind", misplaced: { kind: "program", days: 3 } });
    // Une fiche scannée (une image) dit qu'elle ne se lit pas.
    const scanned = await startEventSheetsImport(db, { organizationId: planner.organizationId, userId: planner.userId, files: [{ fileName: "fiche.pdf", bytes: readImportCorpusFile("logiciel-tiers/fiche-scannee.pdf") }] });
    expect(scanned).toEqual({ status: "rejected", reason: "scanned" });
  });

  it("une reprise sans mariage garde un programme pour sa ligne ; à la saisie du mariage, le brouillon le reçoit", async () => {
    const planner = await plannerWithWedding();
    const actor = actorOf(planner);
    const takeover = await createTakeover(db, { organizationId: planner.organizationId, userId: planner.userId, viewer: actor.viewer });
    expect(await takeoverForUpload(actor, takeover.id, "program")).toBeNull();
    const target = await takeoverForUpload(actor, takeover.id, "program", { keep: true });
    expect(target).toMatchObject({ entityType: "program", eventId: null });
    const started = await startPdfImport(db, { organizationId: planner.organizationId, userId: planner.userId, entityType: "program", fileName: "programme-jour-j.pdf", bytes: readImportCorpusFile("logiciel-tiers/programme-jour-j.pdf"), targetEventId: null });
    if (started.status !== "started") throw new Error(JSON.stringify(started));
    await target!.attach(started.importId);
    expect((await getTakeover(db, planner.organizationId, takeover.id))?.steps.find((step) => step.kind === "program")).toMatchObject({ state: "in_progress", importId: started.importId });
    expect(await getPdfImportDraft(db, planner.organizationId, started.importId)).toMatchObject({ targetEventId: null });

    const { eventId } = await enterTakeoverEvent(actor, { takeoverId: takeover.id, name: "Clara & Yanis", eventDate: "2027-06-12", clients: [] });
    expect(await getPdfImportDraft(db, planner.organizationId, started.importId)).toMatchObject({ targetEventId: eventId });
  });
});
