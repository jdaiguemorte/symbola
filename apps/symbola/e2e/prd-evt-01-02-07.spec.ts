// PRD-EVT-01/02/07 — liste des évènements, étapes d'un évènement et source du
// prospect : parcours complet d'une planner, en taille ordinateur et en
// 375 px (les deux projets Playwright), avec contrôle axe-core par écran.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { createUser } from "@symbola/auth";
import { expect, test, type Page } from "@playwright/test";
import { changeEventStatus, clickMenuLink, eventCommand, eventInfoWindow, feedback, openEventInfo, openEventTab, openSettingsRubric, readyOrganization, saveEventInfo, signIn as signInByLink } from "./helpers";
import { createEventByForm } from "./new-event";

async function loginAndSetupMfa(page: Page, email: string, _password: string) {
  // Lot 33 : lien magique et fournisseur d'identité (e2e/helpers.ts).
  await signInByLink(page, email, "/");
}

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

async function createPlanner(page: Page) {
  const email = `planner-evt-${randomUUID()}@symbola.test`;
  const password = "mot-de-passe-evt-e2e";
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org ${randomUUID()}`);
    await createUser(db, { organizationId: organization.id, email, password, role: "owner" });
  } finally {
    await sql.end();
  }
  await loginAndSetupMfa(page, email, password);
}

test("PRD-EVT-07 — la planner paramètre ses sources et motifs de perte, puis la source est obligatoire à la création", async ({
  page,
}) => {
  await createPlanner(page);

  await clickMenuLink(page, "Évènements");
  await expect(page).toHaveURL(/\/events$/);
  await expectNoAxeViolation(page);

  // Lot 63c (UX-09, ADR 0107) : la roue « Réglages » ouvre les réglages dans le panneau latéral, au-dessus
  // de la liste ; la page complète garde son adresse.
  // Lot 72f (G14) : au menu « ⋯ » de l'en-tête, section « Réglages ».
  await page.getByRole("button", { name: /^Autres actions/ }).click();
  await page.getByRole("menuitem", { name: /^Régler les évènements…/ }).click();
  // Lot 74l (G14) : « Régler les évènements… » ouvre le panneau « Réglages de « Évènements » ».
  await expect(page.getByRole("complementary", { name: "Réglages de « Évènements »" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Réglages de « Évènements »" }).getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/events/parametres");
  await expect(page).toHaveURL(/\/events\/parametres$/);
  // Lot 13 (L13-HUB-16) : sources et motifs ont leur rubrique.
  // Lot 74g : une rubrique d'un autre groupe s'ouvre depuis l'accueil des Paramètres.
  await openSettingsRubric(page, "Sources et motifs");
  await expect(page).toHaveURL(/\/events\/parametres\/sources$/);
  await page.getByLabel("Nouvelle source").fill("Instagram");
  await page.getByRole("button", { name: "Ajouter la source" }).click();
  await expect(page.getByText("Source ajoutée.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Instagram" })).toBeVisible();

  await page.getByLabel("Nouveau motif").fill("Autre");
  await page.getByLabel("Demander une précision").check();
  await page.getByRole("button", { name: "Ajouter le motif" }).click();
  await expect(page.getByText("Motif ajouté.")).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Autre (précision demandée)" }),
  ).toBeVisible();
  await expectNoAxeViolation(page);

  // Lot 70e (A14) : « Nouvel évènement » ne demande plus la source ; elle se complète depuis la fiche
  // Lot 72d : elle quitte l'en-tête. Lot 72e (J14) : « Venu par », rubrique « Type et origine » de « Modifier
  // les informations » (PRD-EVT-07).
  await createEventByForm(page, { name: "Camille", clientFirstName: "Camille" });
  await expect(page.getByRole("heading", { name: "Camille" })).toBeVisible();
  await expect(page.locator("#event-header")).not.toContainText("Venu par");
  await page.waitForLoadState("networkidle");
  const info = await openEventInfo(page, "Type et origine");
  await info.getByLabel("Venu par").selectOption({ label: "Instagram" });
  await saveEventInfo(page);
  // La fiche la relit, dans « Informations » et dans la fenêtre.
  await expect(page.locator('.overview-info [data-key="source"]')).toContainText("Instagram");
  await page.reload();
  await openEventInfo(page, "Type et origine");
  await expect(eventInfoWindow(page).getByLabel("Venu par").locator("option:checked")).toHaveText("Instagram");
  await expectNoAxeViolation(page);
});

test("PRD-EVT-01/02 / EVT-05 — un prospect apparaît dans la liste en Option, passe en Confirmé puis s'annule avec un motif obligatoire", async ({
  page,
}) => {
  await createPlanner(page);
  const firstName = `Alix${randomUUID().slice(0, 8)}`;

  await page.goto("/events/parametres/sources");
  await page.getByLabel("Nouvelle source").fill("Salon");
  await page.getByRole("button", { name: "Ajouter la source" }).click();
  await expect(page.getByText("Source ajoutée.")).toBeVisible();
  await page.getByLabel("Nouveau motif").fill("Autre");
  await page.getByLabel("Demander une précision").check();
  await page.getByRole("button", { name: "Ajouter le motif" }).click();
  await expect(page.getByText("Motif ajouté.")).toBeVisible();

  // Lot 70e (A14) : le premier client à la création, le second et la source depuis la fiche.
  await createEventByForm(page, { name: `${firstName} & Sacha`, clientFirstName: firstName });
  const detailUrl = page.url();
  await page.waitForLoadState("networkidle");
  await openEventTab(page, "Mariés");
  await page.getByLabel("Prénom du second marié").fill("Sacha");
  await page.getByRole("button", { name: "Ajouter ce client" }).click();
  // Deux clients : le formulaire d'ajout disparaît.
  await expect(page.getByLabel("Prénom du second marié")).toHaveCount(0);
  await openEventTab(page, "Synthèse");
  const info = await openEventInfo(page, "Type et origine");
  await info.getByLabel("Venu par").selectOption({ label: "Salon" });
  await saveEventInfo(page);

  // PRD-EVT-01 : le prospect sans date est listé « Date à définir », avec son statut (Option, lot 34a).
  await page.goto("/events");
  // L13-EVT-18 : une ligne du tableau par évènement.
  const item = page.getByRole("row", { name: new RegExp(`${firstName} & Sacha`) });
  await expect(item).toContainText("Date à définir");
  // Lot 72f : le statut se dit avec les mots de la frise.
  await expect(item).toContainText("Une demande en cours");
  // L13-EVT-18 : l'année se choisit dans une liste (jamais 1 ni −1) et les
  // filtres ont tous la même hauteur.
  // Lot 72f (C-81) : sur téléphone, les filtres sont dans le panneau « Filtres ».
  if ((page.viewportSize()?.width ?? 1280) < 640) await page.getByRole("button", { name: "Filtres" }).click();
  const years = await page.getByLabel("Année").locator("option").allTextContents();
  expect(years).toContain(String(new Date().getFullYear()));
  expect(years).not.toContain("1");
  const heights = await Promise.all(
    ["search", "status", "source", "year"].map(
      async (name) => (await page.getByRole("search", { name: "Filtrer les évènements" }).locator(`[name="${name}"]`).boundingBox())!.height,
    ),
  );
  expect(new Set(heights.map((height) => Math.round(height))).size).toBe(1);
  // PRD-EVT-07 : filtrable par source.
  // L13-EVT-18 : les filtres s'appliquent à la saisie, sans bouton.
  // Lot 72f : « Venu par », l'ancien filtre « Source du prospect ».
  await page.getByLabel("Venu par").selectOption({ label: "Salon" });
  await expect(page).toHaveURL(/source=/);
  await expect(item).toBeVisible();
  await page.getByRole("search", { name: "Filtrer les évènements" }).getByLabel("Rechercher").fill(firstName);
  await expect(page).toHaveURL(/search=/);
  await expect(item).toBeVisible();

  // PRD-EVT-02 : changement de statut à la main.
  await page.goto(detailUrl);
  // Attend l'hydratation : un envoi avant elle partirait sans retour d'erreur.
  await page.waitForLoadState("networkidle");
  // Lot 72d (E2) : « Le contrat est signé… », puis « Passer en signé » (le message de retour le dit).
  await changeEventStatus(page, "Confirmé");
  await page.goto("/events");
  await expect(item).toContainText("Signé, en préparation");

  // PRD-EVT-02, EVT-05 (lot 34a, D6) : l'annulation exige un motif, et une précision pour le motif
  // « Autre » ; la question nomme l'évènement (UX-07).
  await page.goto(detailUrl);
  // Attend l'hydratation : un envoi avant elle partirait sans retour d'erreur.
  await page.waitForLoadState("networkidle");
  await eventCommand(page, "Annuler l'évènement…");
  await expect(page.getByRole("dialog", { name: `Annuler l'évènement « ${firstName} & Sacha » ?` })).toBeVisible();
  await expect(page.getByLabel("Motif (pour vous)")).toHaveAttribute("required", "");
  await page.getByLabel("Motif (pour vous)").selectOption({ label: "Autre" });
  await expect(page.getByLabel("Précision sur le motif")).toHaveAttribute("required", "");
  await expectNoAxeViolation(page);

  await page.getByLabel("Précision sur le motif").fill("Le couple a choisi un autre lieu.");
  await page.getByRole("button", { name: "Annuler l'évènement", exact: true }).click();
  await expect(feedback(page).filter({ hasText: `Évènement annulé : ${firstName} & Sacha` })).toBeVisible();
  await expect(page.locator("form p[role=alert]")).toHaveCount(0);

  // Les évènements annulés sont dans l'onglet séparé « Terminés ».
  await page.goto("/events");
  await expect(item).toHaveCount(0);
  await page.getByRole("navigation", { name: "Période" }).getByRole("link", { name: /^Terminés/ }).click();
  await expect(page).toHaveURL(/tab=termines/);
  await expect(item).toContainText("Annulé");
  await expectNoAxeViolation(page);
});
