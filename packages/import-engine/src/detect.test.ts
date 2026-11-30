// Lot 71g (HUB-14, P-16, P-18 ; spécification du lot 71, § 5.7, critères 1 et 2) — la sorte d'un fichier
// déposé, lue dans son contenu, sur chaque fichier du corpus, refusés compris.
import { IMPORT_FIELDS, IMPORT_FILE_ENTITY_TYPES } from "@symbola/contracts";
import { planningSoftwareProfile, starterImportSynonyms } from "@symbola/starter-templates";
import { readImportCorpusFile } from "@symbola/testing/import-corpus";
import { describe, expect, it } from "vitest";
import { bestTableKind, detectImportKind, type DetectOptions } from "./detect";

const options: DetectOptions = {
  pdf: planningSoftwareProfile(),
  tables: Object.fromEntries(IMPORT_FILE_ENTITY_TYPES.filter((kind) => kind !== "event_sheets").map((kind) => [kind, IMPORT_FIELDS[kind]])),
  columnSynonyms: starterImportSynonyms().columns,
  limits: { maxBytes: 10 * 1024 * 1024, maxRows: 5000, maxPages: 10 },
};

const detect = (name: string) => detectImportKind(readImportCorpusFile(name), options);

describe("HUB-14 — Fichier déposé au mauvais endroit : la sorte lue dans le contenu (lot 71g)", () => {
  it("reconnaît un programme du jour J : trois journées, ses pages et ses moments (critère 1)", async () => {
    const found = await detect("logiciel-tiers/programme-jour-j.pdf");
    expect(found).toMatchObject({ format: "pdf", kind: "program", days: 3 });
    expect(found.format === "pdf" && found.pages).toBeGreaterThan(1);
  });

  it("reconnaît une fiche d'évènement, une page", async () => {
    for (const file of ["fiche-evenement-complete.pdf", "fiche-evenement-minimale.pdf", "fiche-evenement-trois-lieux.pdf"]) {
      expect(await detect(`logiciel-tiers/${file}`), file).toMatchObject({ format: "pdf", kind: "event_sheets", pages: 1 });
    }
  });

  it("reconnaît un PDF de prestataires retenus", async () => {
    expect(await detect("logiciel-tiers/prestataires-evenement.pdf")).toMatchObject({ format: "pdf", kind: "event_vendors" });
  });

  it("reconnaît un budget à ses colonnes, et le dit plutôt que des contacts (critère 2)", async () => {
    const found = await detect("tableur-planner/budget.csv");
    expect(found.format).toBe("table");
    if (found.format !== "table") return;
    expect(found.kind).toBe("budget_lines");
    expect(found.recognized.budget_lines).toEqual(expect.arrayContaining(["Poste", "Prévu", "Réel"]));
    expect(found.recognized.contacts ?? []).toHaveLength(0);
  });

  it("reconnaît un budget en Excel et une liste « à faire »", async () => {
    expect(await detect("tableur-planner/budget-clara-yanis.xlsx")).toMatchObject({ format: "table", kind: "budget_lines", rows: 22 });
    expect(await detect("tableur-planner/a-faire.csv")).toMatchObject({ format: "table", kind: "tasks" });
  });

  it("ne tranche pas entre un carnet de prestataires et des contacts, trop proches : aucun n'est refusé pour l'autre", async () => {
    const found = await detect("tableur-planner/prestataires.csv");
    expect(found).toMatchObject({ format: "table", kind: null });
    expect(found.format === "table" && found.recognized.vendors!.length).toBeGreaterThanOrEqual(3);
  });

  it("dit d'un PDF scanné qu'il n'est qu'une image", async () => {
    expect(await detect("logiciel-tiers/fiche-scannee.pdf")).toEqual({ format: "pdf", kind: null, pages: null, scanned: true });
  });

  it("dit d'un fichier Pages qu'il ne se lit pas, d'après son contenu", async () => {
    expect(await detect("logiciel-tiers/budget.pages")).toEqual({ format: "unreadable", reason: "unsupported_format", hint: "iwork" });
  });

  it("ne se fie pas à l'extension : un PDF renommé en .csv reste un PDF", async () => {
    const bytes = readImportCorpusFile("logiciel-tiers/programme-jour-j.pdf");
    // Le nom n'est jamais lu : seule la signature « %PDF- » compte.
    expect(await detectImportKind(bytes, options)).toMatchObject({ format: "pdf", kind: "program" });
  });

  it("refuse les fichiers du corpus qu'il ne lit pas, avec leur indice", async () => {
    expect(await detect("libreoffice.ods")).toMatchObject({ format: "unreadable", hint: "ods" });
    expect(await detect("libreoffice.xls")).toMatchObject({ format: "unreadable", hint: "xls" });
  });

  it("ne tranche pas quand deux sortes sont trop proches ou trop peu reconnues", () => {
    expect(bestTableKind({ contacts: ["Nom", "E-mail", "Téléphone"], vendors: ["Nom", "E-mail"] })).toBeNull();
    expect(bestTableKind({ budget_lines: ["Poste", "Prévu"] })).toBeNull();
    expect(bestTableKind({ budget_lines: ["Poste", "Prévu", "Réel", "Solde"], contacts: ["Nom"] })).toBe("budget_lines");
  });
});
