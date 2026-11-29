// Lot 74e (HUB-11, UX-08, UX-14, NFR-19 ; spécification du lot 74, § 6.5 ; maquette 26 ; C-05, C-06) — l'aide
// de l'écran : le panneau « Aide · {écran} » tient en entier à 1 440, à 911 × 512 (posé par-dessus, défilable)
// et à 375 px (plein écran, « Fermer » en haut) ; ses blocs dans l'ordre de la maquette ; les questions
// s'ouvrent en place, une à la fois ; « Une autre question ? » répond sans quitter l'écran ; Échap ferme et
// rend le focus au « ? » ; le focus reste dans le panneau quand il est posé par-dessus ; le « ? » d'une
// fenêtre ouvre l'aide de la fenêtre et la saisie reste ; aucune ligne ne parle d'un élément absent ; axe-core
// sur le panneau. En taille ordinateur et en 375 px.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { createUser } from "@symbola/auth";
import { withActor } from "@symbola/db/actor";
import { createAppConnection } from "@symbola/db/client";
import { parisToday } from "@symbola/i18n";
import fr from "@symbola/i18n/messages/fr.json";
import { addEventTask, changeEventStatus, createProspect, createProspectSource } from "../modules/events/service";
import { recordHelpProgress, setModuleEnabled } from "../modules/hub/service";
import { createVendor } from "../modules/vendors/service";
import { helpPanel, readyOrganization, signIn } from "./helpers";

const TASKS = "Les tâches de tous vos évènements";
const help = (page: Page) => page.getByRole("button", { name: "Aide sur cet écran" });

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Un atelier rempli : un mariage signé, deux tâches dont une en retard, deux prestataires.
async function agency(options: { withoutQuotes?: boolean } = {}) {
  const email = `planner-74e-${randomUUID()}@symbola.test`;
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Atelier ${randomUUID().slice(0, 6)}`);
    const owner = await createUser(db, { organizationId: organization.id, email, role: "owner" });
    const source = await createProspectSource(organization.id, "Salon");
    const event = await createProspect({ organizationId: organization.id, createdByUserId: owner.id, prospectSourceId: source.id, clients: [{ firstName: "Léa", lastName: "Morel" }, { firstName: "Maxime", lastName: "Petit" }], eventDate: "2027-06-12" });
    await changeEventStatus({ organizationId: organization.id, eventId: event.id, changedByUserId: owner.id, toStatus: "confirmed" });
    const today = parisToday();
    await withActor({ kind: "member", id: owner.id }, async () => {
      await addEventTask(organization.id, event.id, { label: "Confirmer la voiture des mariés", dueDate: addDays(today, -2), responsible: "planner", assigneeUserId: owner.id });
      await addEventTask(organization.id, event.id, { label: "Choisir le fleuriste", dueDate: addDays(today, 3), responsible: "planner", assigneeUserId: owner.id });
    });
    await createVendor(organization.id, { name: "Fleurs d'Élodie", typeId: null, city: "Lille" });
    await createVendor(organization.id, { name: "Domaine des Saules", typeId: null, city: "Annecy" });
    await recordHelpProgress(db, { userId: owner.id, itemKey: "tour:hub", status: "completed" });
    if (options.withoutQuotes) await setModuleEnabled(db, { adminUserId: randomUUID(), organizationId: organization.id, moduleKey: "quotes", enabled: false });
    return { email };
  } finally {
    await sql.end();
  }
}

async function expectNoAxeViolationOn(page: Page, selector: string) {
  const result = await new AxeBuilder({ page }).include(selector).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

async function openTasksHelp(page: Page): Promise<Locator> {
  await page.goto("/taches");
  await help(page).click();
  const panel = helpPanel(page, TASKS);
  await expect(panel).toBeVisible();
  // Les blocs arrivent à l'ouverture (rien ne voyage avec la page).
  await expect(panel.getByRole("heading", { name: "Questions fréquentes", level: 3 })).toBeVisible();
  return panel;
}

// Le panneau tient de haut en bas de la fenêtre ; défilé jusqu'en bas, son dernier lien est visible et
// « Fermer » reste en haut.
async function expectWholePanel(page: Page, panel: Locator, label: string) {
  const viewport = page.viewportSize()!;
  const box = (await panel.boundingBox())!;
  expect(Math.round(box.y), label).toBe(0);
  expect(Math.round(box.y + box.height), label).toBe(viewport.height);
  expect(Math.round(box.x + box.width), label).toBe(viewport.width);
  await panel.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  const lastLink = panel.getByRole("link", { name: /^Lire l'article/ });
  await expect(lastLink).toBeInViewport();
  const linkBox = (await lastLink.boundingBox())!;
  expect(linkBox.y + linkBox.height, label).toBeLessThanOrEqual(viewport.height);
  await expect(panel.getByRole("button", { name: "Fermer l'aide" })).toBeInViewport();
}

test.describe("HUB-11 — L'aide de l'écran : un panneau à droite, ses blocs dans l'ordre (lot 74e, page 26)", () => {
  test("l'ordre des blocs est celui de la maquette, et le titre dit l'écran", async ({ page }) => {
    const { email } = await agency();
    await signIn(page, email);
    const panel = await openTasksHelp(page);
    await expect(panel.getByRole("heading", { level: 2 })).toHaveText(`Aide · ${TASKS}`);
    // La visite en tête, puis les blocs.
    await expect(panel.locator(".help-drawer-tour")).toContainText("Revoir la visite de cet écran");
    await expect(panel.locator("h3")).toHaveText(["Sur cet écran", "Questions fréquentes", "Une autre question ?", "Liens"]);
    for (const line of fr.Help.allTasks.onScreen) await expect(panel.getByText(line, { exact: true })).toBeVisible();
    await expect(panel.getByRole("link", { name: /^Lire l'article « Les tâches de tous vos évènements »/ })).toHaveAttribute("href", "/aide/ecrans/allTasks");
    await expect(panel.getByRole("link", { name: /^Tutoriel : / })).toHaveAttribute("href", "/aide/tutoriels/retroplanning-template");
    // Aucun bouton plein dans l'aide.
    expect(await panel.locator("button:not(.button-secondary):not(.help-panel-question):not(.help-drawer-close)").count()).toBe(0);
    await expectNoAxeViolationOn(page, ".help-drawer");
  });

  test("un écran sans visite n'a pas la ligne de la visite", async ({ page }) => {
    const { email } = await agency();
    await signIn(page, email);
    await page.goto("/contacts");
    await help(page).click();
    const panel = page.getByRole("complementary", { name: /^Aide · / });
    await expect(panel.getByRole("heading", { name: "Une autre question ?", level: 3 })).toBeVisible();
    await expect(panel).not.toContainText("Revoir la visite");
    await expect(panel.locator("h3").first()).toHaveText("Sur cet écran");
  });

  test("les questions s'ouvrent en place, une à la fois", async ({ page }) => {
    const { email } = await agency();
    await signIn(page, email);
    const panel = await openTasksHelp(page);
    const first = panel.getByRole("button", { name: "Pourquoi une tâche est-elle en retard ?" });
    const second = panel.getByRole("button", { name: "Comment décaler plusieurs tâches d'un coup ?" });
    await first.click();
    await expect(first).toHaveAttribute("aria-expanded", "true");
    await expect(panel.getByText(/^Son échéance est passée et elle n'est pas faite/)).toBeVisible();
    await second.click();
    await expect(first).toHaveAttribute("aria-expanded", "false");
    await expect(panel.getByText(/^Son échéance est passée et elle n'est pas faite/)).toBeHidden();
    await expect(panel.getByText(/^« Sélectionner », cochez les tâches/)).toBeVisible();
  });

  test("« Une autre question ? » répond sans quitter l'écran ; Échap ferme et rend le focus au « ? »", async ({ page }) => {
    const { email } = await agency();
    await signIn(page, email);
    const panel = await openTasksHelp(page);
    await panel.getByLabel("Posez-la avec vos mots").fill("importer mes contacts");
    await panel.getByRole("button", { name: "Chercher" }).click();
    const best = panel.getByRole("article", { name: "Meilleure réponse" });
    await expect(best).toBeVisible();
    await expect(best.getByRole("link", { name: "Lire l'article" })).toHaveAttribute("href", /^\/aide\/ecrans\//);
    await expect(page).toHaveURL(/\/taches$/);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(help(page)).toBeFocused();
    await expect(help(page)).toHaveAttribute("aria-expanded", "false");
  });

  // Critère 5 : chaque libellé cité par « Sur cet écran » est à l'écran (écrans à visite). « Annuler » ne
  // paraît qu'après « Fait » (dix secondes) : c'est la suite d'un geste, pas un élément de l'écran au repos.
  const AFTER_A_GESTURE = new Set(["Annuler"]);
  test("aucune ligne ne parle d'un élément absent de l'écran", async ({ page }) => {
    const { email } = await agency();
    await signIn(page, email);
    for (const [path, key] of [
      ["/taches", "allTasks"],
      ["/prestataires", "vendorBook"],
    ] as const) {
      await page.goto(path);
      await help(page).click();
      const panel = page.getByRole("complementary", { name: /^Aide · / });
      await expect(panel.getByRole("heading", { name: "Sur cet écran", level: 3 })).toBeVisible();
      const screenText = await page.locator(".app-main").evaluate((element) => (element as HTMLElement).innerText + " " + [...element.querySelectorAll("[aria-label]")].map((node) => node.getAttribute("aria-label")).join(" "));
      for (const line of fr.Help[key].onScreen) {
        for (const [, label] of line.matchAll(/« ([^»]+) »/g)) if (!AFTER_A_GESTURE.has(label!.trim())) expect(screenText, `${key} : « ${label} »`).toContain(label!.trim());
      }
      await page.keyboard.press("Escape");
    }
  });
});

test.describe("NFR-19 — Le panneau tient en entier à 1 440, à 911 × 512 et à 375 px (lot 74e)", () => {
  test("à 1 440 px, le panneau de 420 px est rangé à droite et l'écran se resserre à côté", async ({ page }) => {
    test.skip(test.info().project.name !== "desktop", "Largeur d'ordinateur");
    await page.setViewportSize({ width: 1440, height: 900 });
    const { email } = await agency();
    await signIn(page, email);
    const panel = await openTasksHelp(page);
    const box = (await panel.boundingBox())!;
    expect(Math.round(box.width)).toBe(420);
    const main = (await page.locator(".app-main").boundingBox())!;
    expect(main.x + main.width).toBeLessThanOrEqual(box.x + 1);
    await expectWholePanel(page, panel, "1440");
  });

  test("à 911 × 512 (150 %), le panneau est posé par-dessus, défilable, jamais coupé ; le focus y reste", async ({ page }) => {
    test.skip(test.info().project.name !== "desktop", "Portable à 150 %");
    await page.setViewportSize({ width: 911, height: 512 });
    const { email } = await agency();
    await signIn(page, email);
    const panel = await openTasksHelp(page);
    await expectWholePanel(page, panel, "911 × 512");
    // Posé par-dessus : Tab tourne dans le panneau.
    await panel.getByRole("heading", { level: 2 }).focus();
    for (let index = 0; index < 30; index += 1) {
      await page.keyboard.press("Tab");
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest(".help-drawer")))).toBe(true);
    }
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest(".help-drawer")))).toBe(true);
    await expectNoAxeViolationOn(page, ".help-drawer");
  });

  test("sur téléphone, l'aide prend tout l'écran et « Fermer » reste en haut", async ({ page }) => {
    test.skip(test.info().project.name !== "mobile-375", "Téléphone");
    const { email } = await agency();
    await signIn(page, email);
    const panel = await openTasksHelp(page);
    const box = (await panel.boundingBox())!;
    expect(Math.round(box.x)).toBe(0);
    expect(Math.round(box.width)).toBe(375);
    await expect(panel.getByRole("button", { name: "Fermer l'aide" })).toContainText("Fermer l'aide");
    await expectWholePanel(page, panel, "375");
    await panel.getByRole("button", { name: "Fermer l'aide" }).click();
    await expect(panel).toHaveCount(0);
    await expect(help(page)).toBeFocused();
  });
});

test.describe("UX-14 — Le « ? » d'une fenêtre : l'aide de la fenêtre, la saisie gardée (lot 74e)", () => {
  test("« Nouveau prestataire » : les champs, sans visite ; Échap ferme l'aide seule et la saisie reste", async ({ page }) => {
    const { email } = await agency();
    await signIn(page, email);
    await page.goto("/prestataires?nouveau=1");
    const window = page.getByRole("dialog", { name: "Nouveau prestataire" });
    await expect(window).toBeVisible();
    await window.getByLabel("Nom", { exact: false }).first().fill("Atelier Mimosa");
    const windowHelp = window.getByRole("button", { name: "Aide sur cette fenêtre" });
    await windowHelp.click();
    const panel = page.getByRole("complementary", { name: "Aide · Nouveau prestataire" });
    await expect(panel.getByRole("heading", { name: "Les champs", level: 3 })).toBeVisible();
    await expect(panel.locator("h3").first()).toHaveText("Sur ce formulaire");
    await expect(panel).not.toContainText("Revoir la visite");
    await expect(panel.getByRole("link", { name: /^Tutoriel/ })).toHaveCount(0);
    await panel.getByRole("button", { name: "Qu'est-ce que le SIRET ? Faut-il le remplir ?" }).click();
    await expect(panel.getByText(/14 chiffres, imprimés sur ses devis et ses factures/)).toBeVisible();
    await expectNoAxeViolationOn(page, ".help-drawer");
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(window).toBeVisible();
    await expect(windowHelp).toBeFocused();
    await expect(window.getByLabel("Nom", { exact: false }).first()).toHaveValue("Atelier Mimosa");
    // Rouverte puis fermée par « Fermer l'aide » : la saisie reste aussi.
    await windowHelp.click();
    await page.getByRole("complementary", { name: "Aide · Nouveau prestataire" }).getByRole("button", { name: "Fermer l'aide" }).click();
    await expect(window.getByLabel("Nom", { exact: false }).first()).toHaveValue("Atelier Mimosa");
  });
});

test.describe("ARC-06 — L'aide d'un module non souscrit n'apparaît pas (lot 74e, abus)", () => {
  test("sans le module Devis, « Une autre question ? » ne rend aucun article des devis", async ({ page }) => {
    const { email } = await agency({ withoutQuotes: true });
    await signIn(page, email);
    const panel = await openTasksHelp(page);
    await panel.getByLabel("Posez-la avec vos mots").fill("catalogue des prestations");
    await panel.getByRole("button", { name: "Chercher" }).click();
    await expect(panel.locator(".help-panel-answers")).not.toBeEmpty();
    await expect(panel.locator(".help-panel-answers")).not.toContainText(fr.Help.quotesCatalog.title);
    await expect(panel.locator('.help-panel-answers a[href="/aide/ecrans/quotesCatalog"]')).toHaveCount(0);
  });
});
