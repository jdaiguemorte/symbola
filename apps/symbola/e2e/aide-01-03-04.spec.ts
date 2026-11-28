// HUB-11 (lot 63f, ADR 0104 : la visite guidée remplace les repères du lot 13 ; revu au lot 74d, D2) —
// la visite de l'accueil se lance d'elle-même une fois : fond assombri, zone claire, bulle « Précédent,
// Suivant » et sa croix « Fermer la visite » ; clavier (focus dans la bulle, piégé, rendu ; Échap) ;
// relancée par « ? › Revoir la visite de cet écran › Lancer » ; en bas de l'écran sur téléphone. AIDE-03 — l'aide est consultable et cherchable depuis le
// hub. (AIDE-04, liste des premiers pas : retirée au lot 13, L13-HUB-15.)
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { createUser } from "@symbola/auth";
import { expect, test, type Page } from "@playwright/test";
import { clickMenuLink, helpPanel, readyOrganization, signIn as signInByLink, tourDialog } from "./helpers";

async function loginAndSetupMfa(page: Page, email: string, _password: string): Promise<void> {
  // Lot 33 : lien magique et fournisseur d'identité (e2e/helpers.ts).
  await signInByLink(page, email, "/");
}

async function createTestUser(): Promise<{ email: string; password: string }> {
  const email = `aide-e2e-${randomUUID()}@symbola.test`;
  const password = "mot-de-passe-aide-e2e";
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org Aide ${randomUUID()}`);
    await createUser(db, { organizationId: organization.id, email, password, role: "owner" });
  } finally {
    await sql.end();
  }
  return { email, password };
}

// Visite lancée d'office (sans la préférence posée par la configuration des autres parcours).
test.use({ storageState: { cookies: [], origins: [] } });

test("HUB-11 / AIDE-03 — visite guidée de l'accueil, aide consultable", async ({ page }) => {
  const { email, password } = await createTestUser();
  await loginAndSetupMfa(page, email, password);

  // HUB-11, lot 74d (D2, B10) : la visite de l'accueil se lance d'elle-même une fois, après l'assistant ;
  // trois bulles, posées sur l'état vide d'un espace neuf ; le focus est dans la bulle.
  const tour = tourDialog(page, "Aujourd'hui");
  await expect(tour).toBeVisible();
  await expect(tour).toContainText("Visite de l'écran · 1 sur 3");
  await expect(tour.getByRole("heading", { name: "Votre journée, ici", level: 2 })).toBeFocused();
  // La zone expliquée reste claire : le cadre est posé sur elle.
  const zone = await page.locator("[data-tour='home-first']").boundingBox();
  const spot = await page.locator(".tour-spot").boundingBox();
  expect(zone && spot).toBeTruthy();
  expect(Math.abs(spot!.x + 6 - zone!.x)).toBeLessThan(2);
  expect(Math.abs(spot!.y + 6 - zone!.y)).toBeLessThan(2);
  let violations = await new AxeBuilder({ page }).analyze();
  expect(violations.violations, JSON.stringify(violations.violations, null, 2)).toEqual([]);
  // Sur téléphone, la bulle est collée en bas de l'écran (au-dessus de la barre du bas).
  const viewport = page.viewportSize()!;
  if (viewport.width < 768) {
    const bubble = (await tour.boundingBox())!;
    expect(bubble.y + bubble.height).toBeLessThanOrEqual(viewport.height + 1);
    expect(bubble.y + bubble.height).toBeGreaterThan(viewport.height - 120);
  }

  // « Suivant », « Précédent » ; le focus reste dans la bulle (Tab ne sort pas) ; la croix à chaque bulle.
  await expect(tour.getByRole("button", { name: "Précédent" })).toHaveCount(0);
  await expect(tour.getByRole("button", { name: "Fermer la visite" })).toBeVisible();
  await tour.getByRole("button", { name: "Suivant" }).click();
  await expect(tour.getByRole("heading", { name: "Commencez ici", level: 2 })).toBeVisible();
  await tour.getByRole("button", { name: "Précédent" }).click();
  await expect(tour.getByRole("heading", { name: "Votre journée, ici", level: 2 })).toBeVisible();
  for (let index = 0; index < 6; index += 1) {
    await page.keyboard.press("Tab");
    expect(await tour.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  }
  for (let index = 0; index < 2; index += 1) await tour.getByRole("button", { name: "Suivant" }).click();
  await expect(tour).toContainText("3 sur 3");
  // Dernière bulle : le « ? », d'où la visite se relance ; « Passer la visite » n'existe plus.
  await expect(tour.getByRole("heading", { name: "L'aide de chaque écran", level: 2 })).toBeVisible();
  await expect(tour.getByRole("button", { name: "Passer la visite" })).toHaveCount(0);
  await expect(tour.getByRole("button", { name: "Fermer la visite" })).toBeVisible();
  await tour.getByRole("button", { name: "Terminer" }).click();
  await expect(tour).toHaveCount(0);

  // Déjà vue, elle ne revient pas d'elle-même ; « ? › Revoir la visite de cet écran › Lancer » la
  // relance, Échap la ferme et le focus revient au « ? ».
  await page.reload();
  const help = page.getByRole("button", { name: "Aide sur cet écran" });
  await expect(help).toBeVisible();
  await expect(tour).toHaveCount(0);
  await help.click();
  const panel = helpPanel(page, "Aujourd'hui");
  await expect(panel).toBeVisible();
  await expect(panel).toContainText("Revoir la visite de cet écran");
  await expect(panel).toContainText("3 bulles, 1 minute");
  await panel.getByRole("button", { name: "Lancer" }).click();
  await expect(tour.getByRole("heading", { name: "Votre journée, ici", level: 2 })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
  await expect(help).toBeFocused();

  // Un écran sans visite : le même « ? » ouvre le même tiroir, avec le seul texte d'aide de l'écran ;
  // il ne promet aucune visite (C-06).
  await page.goto("/contacts");
  await help.click();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  const contactsPanel = page.getByRole("complementary", { name: /^Aide · / });
  await expect(contactsPanel).toBeVisible();
  await expect(contactsPanel).not.toContainText("Revoir la visite");
  await expect(contactsPanel.getByRole("button", { name: "Lancer" })).toHaveCount(0);
  violations = await new AxeBuilder({ page }).analyze();
  expect(violations.violations, JSON.stringify(violations.violations, null, 2)).toEqual([]);
  // Lot 74e : sur téléphone, l'aide prend tout l'écran (« ? » compris) et se ferme par « Fermer l'aide », en haut.
  if ((page.viewportSize()?.width ?? 1280) < 768) await contactsPanel.getByRole("button", { name: "Fermer l'aide" }).click();
  else await help.click();
  await expect(contactsPanel).toHaveCount(0);
  await page.goto("/");

  // Lot 13 (L13-HUB-15) : plus de liste « premiers pas » ni de barre d'aide
  // permanente ; l'accueil montre ce qui attend (lot 32a : « Aujourd'hui »).
  await expect(page.getByRole("heading", { name: "Premiers pas" })).toHaveCount(0);
  // Lot 72b (C-15) : un espace neuf commence par son état vide, qui porte la seule action principale.
  await expect(page.getByRole("heading", { name: "Commencez par votre premier mariage" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Barre d'aide" })).toHaveCount(0);

  // AIDE-03, AIDE-12 ; lot 74f (C-07) : le centre d'aide se range par sujet et se cherche (l'aide, pas les
  // données).
  await clickMenuLink(page, "Aide");
  await expect(page.getByRole("heading", { name: "Aide", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Par sujet" }).getByRole("link", { name: /Évènements/ })).toBeVisible();
  violations = await new AxeBuilder({ page }).analyze();
  expect(violations.violations, JSON.stringify(violations.violations, null, 2)).toEqual([]);

  // L'aide de la console d'Administration n'est pas proposée à l'équipe.
  await expect(page.getByRole("link", { name: /Exploitation de la suite/ })).toHaveCount(0);
  await page.getByLabel("Votre question").fill("TVA");
  await page.getByRole("button", { name: "Chercher", exact: true }).click();
  // Lot 74g : « Entreprise et TVA » est devenu « Fiche de l'entreprise ».
  await expect(page.getByRole("heading", { level: 2, name: "Fiche de l'entreprise" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("à « TVA »");

  await page.getByLabel("Votre question").fill("xyznotfound");
  await page.getByRole("button", { name: "Chercher", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Aucun article ne répond à « xyznotfound »" })).toBeVisible();
});
