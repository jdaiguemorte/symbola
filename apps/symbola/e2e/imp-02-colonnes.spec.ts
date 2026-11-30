// IMP-02 — étape « colonnes » : chaque colonne reçoit une proposition avec un
// indice de confiance ; une proposition sous le seuil n'est enregistrée
// qu'une fois confirmée. En taille ordinateur et en 375 px, axe-core sur
// chaque écran.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { createUser } from "@symbola/auth";
import { expect, test, type Page } from "@playwright/test";
import { readyOrganization, signIn as signInByLink } from "./helpers";

async function loginAndSetupMfa(page: Page, email: string, _password: string) {
  // Lot 33 : lien magique et fournisseur d'identité (e2e/helpers.ts).
  await signInByLink(page, email, "/");
}

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

test("IMP-02 — propositions de colonnes, confirmation d'une colonne à faible confiance", async ({ page }) => {
  const email = `planner-imp02-${randomUUID()}@symbola.test`;
  const password = "mot-de-passe-imp02-e2e";
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org ${randomUUID()}`);
    await createUser(db, { organizationId: organization.id, email, password, role: "owner" });
  } finally {
    await sql.end();
  }
  await loginAndSetupMfa(page, email, password);

  await page.goto("/import");
  // Lot 16 (IMP-11) : « Un autre fichier », puis le contenu. Lot 71b (I6) : « Une autre liste ».
  await page.getByRole("navigation", { name: "Que voulez-vous importer ?" }).getByRole("link", { name: /Une autre liste/ }).click();
  await page.getByLabel("Articles du catalogue").check();
  await page.getByLabel("Fichier Excel (.xlsx) ou CSV, ou sauvegarde Symbola").setInputFiles({
    name: "tarifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Intitulé;Unité;Montant\nCoordination jour J;forfait;1 500,00\nHeure supplémentaire;heure;75,00\n", "utf-8"),
  });
  await page.getByRole("button", { name: "Lire le fichier" }).click();

  // Seule la colonne à faible confiance est à décider ; lot 63b (HUB-14, maquette M5) : un seul tableau,
  // les colonnes à décider d'abord, et l'aperçu de la première ligne en fiche.
  await expect(page).toHaveURL(/\/colonnes$/);
  await expect(page.getByRole("heading", { name: "Import de « tarifs.csv »" })).toBeVisible();
  const toDecide = page.getByRole("region", { name: "Colonnes du fichier et ce qu'elles deviennent" });
  const amount = toDecide.getByRole("row").filter({ hasText: "Montant" });
  // Lot 71g (maquette 12) : « Exemple (ligne 2) », la valeur de la première ligne du fichier.
  await expect(toDecide.getByRole("columnheader", { name: "Exemple (ligne 2)" })).toBeVisible();
  await expect(amount).toContainText("1 500,00");
  await expect(amount).toContainText("Prix unitaire HT ? (");
  await expect(amount).toContainText("à confirmer");
  await expect(amount).toContainText("À choisir");
  await expect(page.getByText("Symbola en a reconnu 2 sur 3.")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Aperçu : ligne 1 du fichier" })).toContainText("Coordination jour J");
  await expectNoAxeViolation(page);

  // Sans confirmation, la colonne à faible confiance n'est pas appliquée : rien n'est choisi d'office.
  const continueButton = page.getByRole("group", { name: "Actions de l'étape" }).getByRole("button", { name: "Continuer" });
  await continueButton.click();
  await expect(page).toHaveURL(/\/colonnes$/);
  await expect(toDecide.getByLabel("Champ pour la colonne « Montant »")).toHaveValue("");

  await toDecide.getByLabel("Champ pour la colonne « Montant »").selectOption({ label: "Prix unitaire HT (obligatoire)" });
  await continueButton.click();
  await expect(page).not.toHaveURL(/\/colonnes$/);
  await expect(page.getByRole("navigation", { name: "Étapes de l'import" }).getByRole("listitem").filter({ hasText: "Colonnes" })).toContainText("3 colonnes reconnues");
  await expectNoAxeViolation(page);
});
