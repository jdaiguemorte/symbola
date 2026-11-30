// IMP-04 — rapport des écarts. Lot 16 (IMP-11) : la colonne sans équivalent se
// décide à l'étape « Colonnes », les lignes rejetées à « Vérifier et
// confirmer ». IMP-04 (d'origine) : une colonne sans équivalent est gardée en
// champ libre, les lignes rejetées sont listées avec leur motif et se
// téléchargent en CSV. En taille ordinateur et en 375 px, axe-core sur chaque
// écran.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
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

test("IMP-04 — colonne gardée en champ libre, lignes à corriger à l'écran ou laissées de côté, et leur CSV", async ({ page }) => {
  const email = `planner-imp04-${randomUUID()}@symbola.test`;
  const password = "mot-de-passe-imp04-e2e";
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
    buffer: Buffer.from("Intitulé;Unité;Prix HT;Remarque\nFleurs;bouquet;85;de saison\nDJ;;950;\nPhoto;jour;abc;\n", "utf-8"),
  });
  await page.getByRole("button", { name: "Lire le fichier" }).click();

  // Lot 16 (IMP-11) : la colonne sans équivalent se décide à l'étape « Colonnes ».
  await expect(page).toHaveURL(/\/colonnes$/);
  const toDecide = page.getByRole("region", { name: "Colonnes du fichier et ce qu'elles deviennent" });
  await expect(toDecide.getByRole("row").filter({ hasText: "Remarque" })).toContainText("de saison");
  await expectNoAxeViolation(page);
  const price = page.getByLabel("Champ pour la colonne « Prix HT »");
  if ((await price.inputValue()) === "") await price.selectOption({ label: "Prix unitaire HT (obligatoire)" });
  await toDecide.getByLabel("Champ pour la colonne « Remarque »").selectOption({ label: "Une note sur la fiche" });
  await page.getByRole("group", { name: "Actions de l'étape" }).getByRole("button", { name: "Continuer" }).click();

  // Aucun doublon à vérifier : l'assistant arrive à « Vérifier ». Lot 71g (P-03, C-58 ; maquette 12) : les
  // lignes en défaut se corrigent ici, pas dans le tableur, ou se laissent de côté.
  await expect(page).toHaveURL(/\/confirmation$/);
  await expect(page.getByRole("navigation", { name: "Étapes de l'import" }).getByRole("listitem").filter({ hasText: "Colonnes" })).toContainText("3 colonnes reconnues, 1 en note sur la fiche");
  await expect(page.getByRole("region", { name: "Ce que va faire l'import" })).toContainText("Remarque");
  const fix = page.getByRole("region", { name: "Lignes à corriger" });
  await expect(fix.getByRole("alert").first()).toContainText("Erreur : 2 lignes sur 3 ne peuvent pas être reprises telles quelles. Corrigez-les ici, ou laissez-les de côté : l'autre sera reprise.");
  await expect(fix).toContainText("« Unité » est vide. Écrivez-le.");
  await expectNoAxeViolation(page);
  // « Importer » répond toujours : il mène aux lignes à corriger.
  await page.getByRole("group", { name: "Actions de l'étape" }).getByRole("link", { name: "Importer 3 articles" }).click();
  await expect(page).toHaveURL(/#rows-to-fix-summary$/);

  // La ligne 3 se corrige à l'écran ; la valeur repasse par le serveur.
  await fix.getByLabel("Unité").first().fill("forfait");
  await fix.getByRole("button", { name: "Corriger" }).first().click();
  await expect(fix).toContainText("Ce montant ne se lit pas.");
  await expect(fix).not.toContainText("« Unité » est vide");
  // La ligne 4 est laissée de côté : listée avec son motif, et téléchargeable.
  await page.getByRole("button", { name: "Laisser cette ligne de côté" }).click();
  await expect(page.getByRole("region", { name: "Lignes à corriger" })).toHaveCount(0);
  const notTaken = page.getByRole("region", { name: "Ce qui ne sera pas repris (1 ligne)" });
  await expect(notTaken).toContainText("Ligne 4 : Prix unitaire HT : montant invalide (abc)");
  await expect(notTaken.getByRole("button", { name: "La reprendre" })).toBeVisible();
  await expectNoAxeViolation(page);

  const downloadPromise = page.waitForEvent("download");
  await notTaken.getByRole("link", { name: "Télécharger cette ligne (CSV)" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("tarifs-lignes-non-reprises.csv");
  const csv = readFileSync((await download.path())!, "utf-8");
  expect(csv).toBe("\ufeffMotif du rejet;Intitulé;Unité;Prix HT;Remarque\r\n" + "Prix unitaire HT : montant invalide (abc);Photo;jour;abc;\r\n");
  await expect(page.getByRole("group", { name: "Actions de l'étape" }).getByRole("button", { name: "Importer 2 articles" })).toBeVisible();
});
