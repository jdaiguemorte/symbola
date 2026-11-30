// Lot 74l (UX-13, G14, C-11, P-12, P-22 ; spécification du lot 74, § 6.11 ; page 33 des maquettes du lot 68) —
// le bouton « Réglages » des écrans devient la section « Réglages · pour toute l'agence » de leur menu « ⋯ » :
// chaque ligne nomme ce qu'elle règle et sa portée ; le panneau « Réglages de « <écran> » » ne montre que les
// rubriques de l'écran (« Pour cet écran ») ; fermé, il rend l'écran à sa place ; « Voir dans les Paramètres »
// puis « ‹ Retour » ramène au même mariage. À 1 440 et 375 px (projets « desktop » et « mobile-375 » : le menu
// en panneau du bas, le panneau des réglages en page entière), axe-core à chaque étape ; tests d'abus : une
// clé inconnue, une rubrique voisine ou un retour forgé répondent comme une page inexistante.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { expect as baseExpect, test, type Locator, type Page } from "@playwright/test";
import { createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { createProspect } from "../modules/events/service";
import { readyOrganization, signIn } from "./helpers";

const expect = baseExpect.configure({ timeout: 20_000 });

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

async function expectNoSideScroll(page: Page) {
  if (!isPhone(page)) return;
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

type Setup = { email: string; eventId: string; otherEventId: string };

async function agency(): Promise<Setup> {
  const email = `planner-74l-${randomUUID()}@symbola.test`;
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org 74l ${randomUUID()}`);
    const user = await createUser(db, { organizationId: organization.id, email, role: "owner" });
    const event = await createProspect({ organizationId: organization.id, createdByUserId: user.id, prospectSourceId: null, clients: [{ firstName: "Léa", lastName: "Martin" }, { firstName: "Maxime", lastName: "Roux" }], eventDate: "2027-06-12" });
    // Une autre agence et son mariage : son identifiant ne doit rien ouvrir ici.
    const other = await readyOrganization(db, `Org 74l autre ${randomUUID()}`);
    const otherUser = await createUser(db, { organizationId: other.id, email: `planner-74l-autre-${randomUUID()}@symbola.test`, role: "owner" });
    const otherEvent = await createProspect({ organizationId: other.id, createdByUserId: otherUser.id, prospectSourceId: null, clients: [{ firstName: "Inès" }, { firstName: "Paul" }], eventDate: "2027-07-03" });
    return { email, eventId: event.id, otherEventId: otherEvent.id };
  } finally {
    await sql.end();
  }
}

// Le menu « ⋯ » d'un écran, ouvert ; sur téléphone, en panneau du bas.
async function openScreenMenu(page: Page, label: string | RegExp): Promise<Locator> {
  await page.getByRole("button", { name: label }).click();
  const menu = page.getByRole("menu", { name: label });
  await expect(menu).toBeVisible();
  if (isPhone(page)) {
    const box = (await menu.boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(box.y + box.height).toBeGreaterThan(viewport.height - 80);
  }
  return menu;
}

function settingsGroup(menu: Locator): Locator {
  return menu.getByRole("group", { name: "Réglages · pour toute l'agence" });
}

async function closePanel(page: Page, panel: Locator, back: string) {
  await panel.getByRole("button", { name: isPhone(page) ? new RegExp(back) : "Fermer le panneau" }).click();
  await expect(panel).toHaveCount(0);
}

test.describe("UX-13, G14, C-11 — Le bouton « Réglages » des écrans (lot 74l)", () => {
  test("Tâches : deux lignes nommées, avec leur portée ; le panneau ne montre que les rubriques de l'écran ; fermé, l'écran reste", async ({ page }) => {
    test.setTimeout(120_000);
    const setup = await agency();
    await signIn(page, setup.email);
    await page.goto("/taches");
    await expect(page.getByRole("heading", { level: 1, name: "Tâches" })).toBeVisible();
    // Aucune roue dans un en-tête.
    await expect(page.locator(".settings-link")).toHaveCount(0);
    await expect(page.locator("main .page-header").getByRole("link", { name: /Réglages/ })).toHaveCount(0);

    const menu = await openScreenMenu(page, "Autres actions : Tâches");
    const group = settingsGroup(menu);
    await expect(group.getByRole("menuitem")).toHaveCount(2);
    await expect(group.getByRole("menuitem").nth(0)).toHaveAccessibleName("Régler les tâches… Catégories, échéance proche (« Bientôt »)");
    await expect(group.getByRole("menuitem").nth(1)).toHaveAccessibleName("Modèles de rétroplanning… Les tâches de vos futurs mariages ; les mariages en cours ne changent pas");
    await expectNoAxeViolation(page);
    await group.getByRole("menuitem", { name: /^Régler les tâches…/ }).click();

    const panel = page.getByRole("complementary", { name: "Réglages de « Tâches »" });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/\/reglages\/taches\?rubrique=taskCategories$/);
    const rubrics = panel.getByRole("navigation", { name: "Pour cet écran" });
    await expect(rubrics.getByRole("link")).toHaveText(["Tâches : catégories et échéances", "Rétroplanning : modèles"]);
    await expect(rubrics.getByRole("link", { name: "Tâches : catégories et échéances" })).toHaveAttribute("aria-current", "page");
    await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Tâches : catégories et échéances");
    // L'écran reste dessous, tel quel.
    await expect(page.locator("main")).toHaveCount(1);
    await expectNoAxeViolation(page);
    await expectNoSideScroll(page);

    // La bascule : l'autre rubrique de l'écran, jamais une rubrique voisine.
    await rubrics.getByRole("link", { name: "Rétroplanning : modèles" }).click();
    await expect(panel.getByRole("heading", { level: 1 })).toHaveText("Rétroplanning : modèles");
    await expect(rubrics.getByRole("link", { name: "Rétroplanning : modèles" })).toHaveAttribute("aria-current", "page");
    await expect(panel.getByRole("link", { name: "Voir dans les Paramètres" })).toHaveAttribute("href", "/events/modeles?retour=taches");

    await closePanel(page, panel, "Retour aux tâches");
    await expect(page).toHaveURL(/\/taches$/);
    await expect(page.getByRole("heading", { level: 1, name: "Tâches" })).toBeVisible();
  });

  test("Fiche › Budget : la ligne dit qu'elle ne change pas ce mariage ; « Voir dans les Paramètres » puis « ‹ Retour » ramène au même mariage", async ({ page }) => {
    test.setTimeout(120_000);
    const setup = await agency();
    await signIn(page, setup.email);
    await page.goto(`/events/${setup.eventId}?onglet=budget`);
    const line = page.getByRole("link", { name: /^Postes de départ de vos futurs mariages…/ });
    const tabMenu = page.locator("summary[aria-label='Autres actions du budget']");
    if (await tabMenu.count()) await tabMenu.click();
    else await openScreenMenu(page, /^Autres actions : /);
    await expect(line.or(page.getByRole("menuitem", { name: /^Postes de départ de vos futurs mariages…/ })).first()).toContainText("Ne change pas les postes de « Léa & Maxime »");
    await expectNoAxeViolation(page);
    await line.or(page.getByRole("menuitem", { name: /^Postes de départ de vos futurs mariages…/ })).first().click();

    const panel = page.getByRole("complementary", { name: "Réglages de « Budget du mariage »" });
    await expect(panel).toBeVisible();
    // Une seule rubrique : pas de bascule ; la portée redite en tête.
    await expect(panel.getByRole("navigation", { name: "Pour cet écran" })).toHaveCount(0);
    await expect(panel).toContainText("Ne change pas les postes de « Léa & Maxime »");
    await expectNoAxeViolation(page);

    await panel.getByRole("link", { name: "Voir dans les Paramètres" }).click();
    await expect(page).toHaveURL(new RegExp(`/events/parametres\\?retour=mariage-budget&mariage=${setup.eventId}$`));
    await expect(page.getByRole("complementary", { name: /^Réglages de/ })).toHaveCount(0);
    const back = page.getByRole("link", { name: "‹ Retour à l'évènement" });
    await expect(back).toBeVisible();
    await expectNoAxeViolation(page);
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/events/${setup.eventId}\\?onglet=budget$`));
  });

  test("avant / après : chaque écran qui avait une roue a sa ligne, qui ouvre ses rubriques à lui", async ({ page }) => {
    test.setTimeout(180_000);
    const setup = await agency();
    await signIn(page, setup.email);
    const cases: { path: string; menu: string | RegExp; line: RegExp; panel: string; rubrics: string[] }[] = [
      { path: "/events", menu: /^Autres actions/, line: /^Régler les évènements…/, panel: "Évènements", rubrics: ["Types d'évènements et termes des clients", "Sources et motifs", "Demandes : étapes et formulaire de contact"] },
      { path: "/devis", menu: "Autres actions : Devis et factures", line: /^Régler les devis et factures…/, panel: "Devis et factures", rubrics: ["Numérotation, échéances et paiement", "Apparence des devis et factures", "Catalogue des prestations"] },
      { path: "/devis/encaissements", menu: "Autres actions : Encaissements", line: /^Régler les devis et factures…/, panel: "Encaissements", rubrics: ["Numérotation, échéances et paiement", "Apparence des devis et factures", "Catalogue des prestations"] },
      { path: "/prestataires", menu: "Autres actions du carnet", line: /^Régler le carnet…/, panel: "Prestataires", rubrics: ["Prestataires : métiers et familles", "Prestataires : étiquettes", "Prestataires : assurances et pièces", "Prestataires : trajets"] },
      { path: `/events/${setup.eventId}?onglet=taches`, menu: /^Autres actions : Tâches/, line: /^Modèles de rétroplanning…/, panel: "Tâches du mariage", rubrics: ["Rétroplanning : modèles", "Tâches : catégories et échéances"] },
      { path: `/events/${setup.eventId}?onglet=devis`, menu: "Autres actions : Mes devis et factures", line: /^Régler les devis et factures…/, panel: "Devis du mariage", rubrics: ["Numérotation, échéances et paiement", "Apparence des devis et factures", "Catalogue des prestations"] },
      { path: `/events/${setup.eventId}?onglet=programme`, menu: "Autres actions du programme", line: /^Modèles de programme…/, panel: "Programme du mariage", rubrics: [] },
    ];
    for (const entry of cases) {
      await page.goto(entry.path);
      await expect(page.locator(".settings-link"), entry.path).toHaveCount(0);
      const menu = await openScreenMenu(page, entry.menu);
      await settingsGroup(menu).getByRole("menuitem", { name: entry.line }).click();
      const panel = page.getByRole("complementary", { name: `Réglages de « ${entry.panel} »` });
      await expect(panel, entry.path).toBeVisible();
      await expect(panel.getByRole("heading", { level: 1 })).toBeVisible();
      if (entry.rubrics.length > 0) await expect(panel.getByRole("navigation", { name: "Pour cet écran" }).getByRole("link")).toHaveText(entry.rubrics);
      if (entry.path.includes("?onglet=")) await expect(page).toHaveURL(new RegExp(`mariage=${setup.eventId}`));
      await expectNoSideScroll(page);
      await closePanel(page, panel, "Retour");
      await expect(page).toHaveURL(new RegExp(`${entry.path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
    }
  });

  test("abus : une clé inconnue, une rubrique voisine ou un retour forgé répondent comme une page inexistante", async ({ page }) => {
    test.setTimeout(90_000);
    const setup = await agency();
    await signIn(page, setup.email);
    for (const path of [
      "/reglages/inconnu",
      "/reglages/toString",
      "/reglages/taches?rubrique=quoteSettings",
      "/reglages/mariage-budget",
      "/reglages/mariage-budget?mariage=Lea-et-Maxime",
      `/reglages/taches?mariage=${setup.eventId}`,
      `/reglages/mariage-budget?mariage=${setup.otherEventId}`,
      `/reglages/mariage-budget?mariage=${randomUUID()}`,
    ]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
    }
    // Ouverte directement, une adresse juste mène à la rubrique, avec son retour.
    await page.goto(`/reglages/mariage-taches?rubrique=taskCategories&mariage=${setup.eventId}`);
    await expect(page).toHaveURL(new RegExp(`/events/parametres/taches\\?retour=mariage-taches&mariage=${setup.eventId}$`));
    await expect(page.getByRole("link", { name: "‹ Retour à l'évènement" })).toHaveAttribute("href", `/events/${setup.eventId}?onglet=taches`);
    // Un retour forgé n'affiche aucun lien.
    for (const query of ["retour=https%3A%2F%2Fexemple.org", "retour=mariage-taches&mariage=..%2F..%2Fparametres", `retour=taches&mariage=${setup.eventId}`]) {
      await page.goto(`/events/parametres/taches?${query}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByRole("link", { name: /^‹ Retour/ }), query).toHaveCount(0);
    }
  });
});
