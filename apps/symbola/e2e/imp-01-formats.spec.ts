// IMP-01 — étape « fichier » de l'import : un CSV Excel français est lu
// (en-tête reconnu, aperçu ; lot 71g : sans mot technique à l'écran), un ancien .xls est
// refusé avec un message clair, l'import en cours s'abandonne et reste au
// journal. En taille ordinateur et en 375 px, axe-core sur chaque écran.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { createUser } from "@symbola/auth";
import { expect, test, type Page } from "@playwright/test";
import { feedback, readyOrganization, signIn as signInByLink } from "./helpers";

async function loginAndSetupMfa(page: Page, email: string, _password: string) {
  // Lot 33 : lien magique et fournisseur d'identité (e2e/helpers.ts).
  await signInByLink(page, email, "/");
}

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

// Corpus d'import partagé (packages/testing/import-corpus), lu par son chemin :
// Playwright compile les specs en CommonJS, sans import.meta.
const CORPUS_DIR = join(__dirname, "../../../packages/testing/import-corpus/files");

function corpusFile(name: string, mimeType: string) {
  return { name, mimeType, buffer: readFileSync(join(CORPUS_DIR, name)) };
}

test("IMP-01 — un CSV Excel est lu, un .xls refusé, l'import en cours abandonné", async ({ page }) => {
  const email = `planner-imp01-${randomUUID()}@symbola.test`;
  const password = "mot-de-passe-imp01-e2e";
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org ${randomUUID()}`);
    await createUser(db, { organizationId: organization.id, email, password, role: "owner" });
  } finally {
    await sql.end();
  }
  await loginAndSetupMfa(page, email, password);

  await page.goto("/import");
  await expect(page.getByRole("heading", { name: "Reprendre et importer" })).toBeVisible();
  await expect(page.getByText("Aucun import pour l'instant.")).toBeVisible();
  await expectNoAxeViolation(page);

  // Un ancien fichier Excel est refusé avec un message qui dit quoi faire.
  // Lot 16 (IMP-11) : « Un autre fichier » propose le choix détaillé des contenus.
  await page.getByRole("navigation", { name: "Que voulez-vous importer ?" }).getByRole("link", { name: /Une autre liste/ }).click();
  await page.getByLabel("Évènements et leurs clients (une ligne par évènement)").check();
  await page.getByLabel("Fichier Excel (.xlsx) ou CSV, ou sauvegarde Symbola").setInputFiles(corpusFile("libreoffice.xls", "application/vnd.ms-excel"));
  await page.getByRole("button", { name: "Lire le fichier" }).click();
  // Lot 71g (P-18, maquette 12) : « Erreur : », ce qui ne va pas et quoi faire, sous la zone de dépôt.
  await expect(page.getByRole("alert").filter({ hasText: "Erreur : c'est un ancien fichier Excel (.xls)" })).toContainText("Enregistrez-le au format Excel (.xlsx)");
  await expect(page.getByRole("button", { name: "Choisir un autre fichier" })).toBeVisible();
  await expectNoAxeViolation(page);

  // Un CSV d'Excel français (Windows-1252, point-virgule) est reconnu.
  await page.getByLabel("Évènements et leurs clients (une ligne par évènement)").check();
  await page.getByLabel("Fichier Excel (.xlsx) ou CSV, ou sauvegarde Symbola").setInputFiles(corpusFile("excel-fr-windows1252.csv", "text/csv"));
  await page.getByRole("button", { name: "Lire le fichier" }).click();
  await expect(page.getByRole("heading", { name: "Import de « excel-fr-windows1252.csv »" })).toBeVisible();
  // Lot 16 (IMP-11) : ce qui a été reconnu du fichier se déplie à l'étape « Colonnes ».
  await page.getByText(/^Fichier lu :/).click();
  // Lot 71g (C-60, maquette 12) : ni encodage ni séparateur à l'écran ; Symbola les lit seul.
  await expect(page.getByText("Windows-1252 (Excel sous Windows)")).toHaveCount(0);
  await expect(page.getByText("ligne 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "3 lignes" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Prénom mariée" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Domaine des Œillets" })).toBeVisible();
  await expectNoAxeViolation(page);

  // Abandon : lien discret, confirmé ; retour au journal, l'import y figure comme abandonné. Lot 71c (C-59) :
  // « Abandonner cet import… » est un bouton qui ouvre la fenêtre de danger de niveau 2 ; le message de
  // retour le dit.
  await page.getByRole("button", { name: "Abandonner cet import…" }).click();
  await page.getByRole("dialog", { name: "Abandonner cet import : « excel-fr-windows1252.csv » ?" }).getByRole("button", { name: "Abandonner cet import" }).click();
  await expect(page).toHaveURL(/\/import\?abandonne=1$/);
  await expect(feedback(page)).toContainText("Import abandonné : rien n'a été importé.");
  const entry = page.getByRole("row").filter({ hasText: "excel-fr-windows1252.csv" });
  // Lot 71b : l'état du journal de « Reprendre et importer », en mot avec sa majuscule.
  await expect(entry).toContainText("Abandonné");
  await expect(entry.getByRole("link")).toHaveCount(0);
  await expectNoAxeViolation(page);
});
