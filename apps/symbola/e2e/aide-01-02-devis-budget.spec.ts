// AIDE-11/02, HUB-11 (lot 63f, ADR 0104) — visites des modules Devis et Budget (lancées d’office à la
// première ouverture, rouverts par « ? »), puis essai guidé du module Devis : devis
// fictif signé sur la page de signature d'essai (aucun e-mail à un tiers),
// facture DEMO, tout supprimé à la fin de l'essai. Ordinateur et 375 px,
// axe-core sur chaque écran.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { createUser } from "@symbola/auth";
import { expect, test, type Page } from "@playwright/test";
import { saveOnboardingStep } from "../modules/hub/service";
import { helpPanel, readyOrganization, signIn as signInByLink, skipTour, tourDialog } from "./helpers";
import { openQuoteRubric } from "./devis-rubriques";

async function loginAndSetupMfa(page: Page, email: string, _password: string) {
  // Lot 33 : lien magique et fournisseur d'identité (e2e/helpers.ts).
  await signInByLink(page, email, "/");
}

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

async function newPlanner(page: Page, tag: string) {
  const email = `planner-${tag}-${randomUUID()}@symbola.test`;
  const password = `mot-de-passe-${tag}-e2e`;
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org ${randomUUID()}`);
    await createUser(db, { organizationId: organization.id, email, password, role: "owner" });
    await saveOnboardingStep(db, organization.id, { vatRegime: "franchise", vatRateDefaultBasisPoints: null, address: "1 rue des Lilas" });
  } finally {
    await sql.end();
  }
  await loginAndSetupMfa(page, email, password);
}

// Visite lancée d'office (sans la préférence posée par la
// configuration des autres parcours).
test.use({ storageState: { cookies: [], origins: [] } });

test("HUB-11 — visites des modules Devis et Budget, relancées depuis « ? »", async ({ page }) => {
  test.setTimeout(90_000);
  await newPlanner(page, "tours");

  // Lot 74d (D2, C-69) : le catalogue vide ne propose pas sa visite et ne l'ouvre pas ; le « ? » la lance.
  await page.goto("/devis/catalogue");
  const catalog = tourDialog(page, "Catalogue des prestations");
  await expect(page.getByRole("button", { name: "Aide sur cet écran" })).toBeVisible();
  await expect(catalog).toHaveCount(0);
  await expect(page.getByRole("complementary", { name: "Visite proposée" })).toHaveCount(0);
  await page.getByRole("button", { name: "Aide sur cet écran" }).click();
  await helpPanel(page, "Catalogue des prestations").getByRole("button", { name: "Lancer" }).click();
  await expect(catalog.getByRole("heading", { name: "Le catalogue", level: 2 })).toBeVisible();
  await expectNoAxeViolation(page);
  // Trois bulles, chacune sur un élément de l'écran.
  await catalog.getByRole("button", { name: "Suivant" }).click();
  await expect(catalog.getByRole("heading", { name: "Nouvel article", level: 2 })).toBeVisible();
  await catalog.getByRole("button", { name: "Suivant" }).click();
  await expect(catalog).toContainText("3 sur 3");
  await catalog.getByRole("button", { name: "Terminer" }).click();
  await expect(catalog).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Aide sur cet écran" })).toBeVisible();
  await expect(catalog).toHaveCount(0);

  // Un écran rempli : la ligne « Découvrir » propose la visite, qui s'ouvre à « Découvrir cet écran ».
  await page.goto("/budget/parametres");
  // Lot 74g : la répartition est le second bloc de « Budget : postes de départ et répartition ».
  const budget = tourDialog(page, "Budget : postes de départ et répartition");
  await expect(budget).toHaveCount(0);
  await page.getByRole("complementary", { name: "Visite proposée" }).getByRole("button", { name: "Découvrir cet écran en 1 minute" }).click();
  await expect(budget.getByRole("heading", { name: "Le seuil d'alerte", level: 2 })).toBeVisible();
  await budget.getByRole("button", { name: "Suivant" }).click();
  await expect(budget.getByRole("heading", { name: "Vos répartitions", level: 2 })).toBeVisible();
  await expectNoAxeViolation(page);
  await skipTour(page, "Budget : postes de départ et répartition");
  await page.reload();
  await expect(page.getByRole("button", { name: "Aide sur cet écran" })).toBeVisible();
  await expect(budget).toHaveCount(0);
  await expect(page.getByRole("complementary", { name: "Visite proposée" })).toHaveCount(0);
});

test("AIDE-02 — essai guidé du module Devis : devis fictif signé et facturé, supprimé avec l'essai", async ({ page }) => {
  test.setTimeout(150_000);
  await newPlanner(page, "essai-devis");

  await page.goto("/events");
  // Lot 20 (décision 2) : l'essai se lance depuis l'aide de l'écran.
  await page.getByRole("button", { name: "Aide sur cet écran" }).click();
  await helpPanel(page, "Liste des évènements").getByRole("button", { name: "Ouvrir un mariage d'exemple" }).click();
  await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
  const trialUrl = page.url();
  await expect(page.getByText(/Composez un devis fictif/)).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Essayer un devis fictif" }).click();
  await expect(page).toHaveURL(/\/devis\/[0-9a-f-]{36}$/);
  const quoteUrl = page.url();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Devis DEMO-D-\d{4}-0001$/);
  await expect(page.getByText("Devis d'essai : données fictives, numéroté dans la série DEMO.")).toBeVisible();
  await expect(page.getByRole("table", { name: "Lignes de la version 1" }).getByRole("row", { name: /Coordination du jour J/ })).toBeVisible();
  await expectNoAxeViolation(page);

  // Signature par les mariés fictifs, sur la page de signature d'essai.
  await page.waitForLoadState("networkidle");
  await openQuoteRubric(page, "contrat");
  const send = page.getByRole("form", { name: "Faire signer" });
  const groups = await send.getByRole("group").all();
  for (const [index, group] of groups.entries()) {
    await group.getByLabel("E-mail").fill(`marie-fictif-${index}-${randomUUID()}@symbola.test`);
    await group.getByLabel("Adresse de facturation").fill("12 rue du Lac, 74000 Annecy");
  }
  await send.getByRole("button", { name: "Faire signer" }).click();
  // Lot 38a (MSG-02) : à plusieurs signataires, l'écran du garde-fou, puis la confirmation.
  if (groups.length > 1) await send.getByRole("button", { name: `Envoyer à ${groups.length} personnes` }).click();
  await expect(page.getByText("En attente de signature.")).toBeVisible();
  const links = await page.getByRole("link", { name: /^lien de signature de / }).all();
  const hrefs = await Promise.all(links.map((link) => link.getAttribute("href")));
  expect(hrefs.length).toBeGreaterThan(0);
  for (const href of hrefs) {
    await page.goto(new URL(href!).pathname);
    await expect(page.getByText(/Signature fictive/)).toBeVisible();
    await page.getByRole("button", { name: "Signer le devis" }).click();
    await expect(page.getByText("Vous avez signé ce devis.")).toBeVisible();
  }

  // Facture fictive (série DEMO, en filigrane).
  await page.goto(`${quoteUrl}?rubrique=contrat`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Devis signé par tous les signataires.")).toBeVisible();
  await openQuoteRubric(page, "factures");
  await page.getByRole("button", { name: "Émettre la facture d'acompte « Acompte à la signature »" }).click();
  await expect(page.getByText(/^DEMO-F-\d{4}-0001 — Facture d'acompte/)).toBeVisible();
  const pdf = await page.request.get((await page.getByRole("link", { name: /^PDF de la facture DEMO-F-/ }).getAttribute("href"))!);
  expect(pdf.status()).toBe(200);
  await expectNoAxeViolation(page);

  // Fin de l'essai : le devis fictif et sa facture disparaissent.
  await page.goto(trialUrl);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Supprimer l'exemple et ses données" }).click();
  await expect(page).toHaveURL(/\/events\?essai=termine$/);
  await page.goto(quoteUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page introuvable");
});
