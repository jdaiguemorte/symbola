// Lot 74c (UX-08, HUB-10, ARC-06 ; C-69, C-15, C-68, C-10, P-05, P-08 ; spécification du lot 74, § 6.3 ; page 24 des
// maquettes du lot 68) — les écrans vides d'un espace neuf : le gabarit (un titre de ce qui viendra, une phrase, un
// exemple, une seule action principale, l'autre voie, l'aide), ni filtres, ni vues, ni exports ; les commandes de
// l'en-tête au menu « ⋯ » ; « Devis et factures » commence par la fiche entreprise ; un seul mariage d'exemple.
// Ordinateur et 375 px, clavier, axe-core.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { expect, test, type Page } from "@playwright/test";
import { createOrganization, createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { createProspect, createProspectSource } from "../modules/events/service";
import { completeSetup, createContact, setModuleEnabled } from "../modules/hub/service";
import { readyOrganization, signIn, tourDialog } from "./helpers";

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

// Un espace neuf : `complete` remplit aussi les mentions de la fiche entreprise (sinon, il y manque SIRET et adresse).
async function newSpace(options: { complete?: boolean; without?: "events" } = {}) {
  const { sql, db } = createAppConnection();
  try {
    const name = `Atelier ${randomUUID().slice(0, 6)}`;
    const organization = options.complete === false ? await createOrganization(db, name) : await readyOrganization(db, name);
    if (options.complete === false) await completeSetup(db, organization.id);
    if (options.without) await setModuleEnabled(db, { adminUserId: randomUUID(), organizationId: organization.id, moduleKey: options.without, enabled: false });
    const email = `planner-74c-${randomUUID()}@symbola.test`;
    const owner = await createUser(db, { organizationId: organization.id, email, role: "owner" });
    return { organizationId: organization.id, email, ownerId: owner.id };
  } finally {
    await sql.end();
  }
}

// Le compte des boutons pleins de l'écran (P-05, P-08) : tout lien ou bouton visible du contenu dont le fond est
// celui d'un bouton principal, quelle que soit sa classe ; l'aide et le menu fermés n'en sont pas.
async function filledButtons(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const main = document.querySelector("main")!;
    const probe = document.createElement("a");
    probe.className = "button-link button-link-primary";
    probe.textContent = "·";
    main.appendChild(probe);
    const filled = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return [...main.querySelectorAll("a, button, input[type='submit']")]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && !element.closest(".help-drawer, [hidden]") && style.backgroundColor === filled;
      })
      .map((element) => (element.textContent ?? "").trim());
  });
}

const emptyRegion = (page: Page, name: string) => page.getByRole("region", { name });

test.describe("UX-08 — Les écrans vides d'un espace neuf (lot 74c)", () => {
  test.describe.configure({ timeout: 120_000 });

  test("critère 1 — « Évènements » vide : un seul bouton plein, ni filtres ni vues, l'en-tête au menu « ⋯ », pas de visite", async ({ page }) => {
    const setup = await newSpace();
    await signIn(page, setup.email);
    await page.goto("/events");
    const empty = emptyRegion(page, "Vos mariages et vos évènements arriveront ici");
    await expect(empty).toBeVisible();
    await expect(empty).toContainText("Aucun évènement pour l'instant");
    await expect(empty).toContainText("Par exemple : le mariage de Léa et Maxime");
    expect(await filledButtons(page)).toEqual(["Nouvel évènement"]);
    await expect(empty.getByRole("link", { name: "Nouvel évènement" })).toHaveAttribute("href", "/events/new");
    await expect(empty.getByRole("link", { name: "Reprendre ses fichiers" })).toHaveAttribute("href", "/reprise");
    await expect(empty.getByRole("button", { name: "Ouvrir un mariage d'exemple" })).toBeVisible();
    await expect(empty.getByRole("link", { name: "Lire l'aide de cet écran" })).toHaveAttribute("href", "/aide/ecrans/eventsList");
    // Ni filtres, ni vues, ni charge des mois, ni « Découvrir cet écran », ni « Essai guidé ».
    await expect(page.getByRole("navigation", { name: "Affichage" })).toHaveCount(0);
    await expect(page.locator(".events-filters")).toHaveCount(0);
    await expect(page.getByText(/Découvrir cet écran/)).toHaveCount(0);
    await expect(page.getByText(/Essai guidé|Démarrer l'essai/)).toHaveCount(0);
    await expectNoAxeViolation(page);

    // Le menu « ⋯ » de l'en-tête, au clavier : les commandes qui en sont sorties.
    const menuButton = page.getByRole("button", { name: "Autres actions : Évènements" });
    await menuButton.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Nouvel évènement" })).toHaveAttribute("href", "/events/new");
    await expect(page.getByRole("menuitem", { name: "Reprendre et importer" })).toHaveAttribute("href", /\/import\?type=evenements/);
    await expect(page.getByRole("menuitem", { name: "Paramètres des évènements" })).toBeVisible();
    await expectNoAxeViolation(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem", { name: "Nouvel évènement" })).toBeHidden();
  });

  test("critère 1 — Contacts, Prestataires, modèles : un seul bouton plein, ni recherche, ni filtres, ni exports", async ({ page }) => {
    const setup = await newSpace();
    await signIn(page, setup.email);

    await page.goto("/contacts");
    await expect(emptyRegion(page, "Vos clients et leurs proches arriveront ici")).toBeVisible();
    expect(await filledButtons(page)).toEqual(["Ajouter un contact"]);
    await expect(page.getByRole("search", { name: "Chercher un contact" })).toHaveCount(0);
    await expect(emptyRegion(page, "Vos clients et leurs proches arriveront ici").getByRole("link", { name: "Reprendre vos contacts (tableur)" })).toHaveAttribute("href", /\/import\?type=contacts/);
    await page.getByRole("button", { name: "Autres actions : Contacts" }).click();
    await expect(page.getByRole("menuitem", { name: "Importer des contacts" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expectNoAxeViolation(page);

    await page.goto("/prestataires");
    await expect(emptyRegion(page, "Votre carnet de prestataires")).toBeVisible();
    expect(await filledButtons(page)).toEqual(["Nouveau prestataire"]);
    await page.getByRole("button", { name: "Autres actions du carnet" }).click();
    await expect(page.getByRole("menuitem", { name: "Nouveau prestataire" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Reprendre et importer" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: /^Exporter/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expectNoAxeViolation(page);

    for (const path of ["/events/modeles", "/events/modeles-programme"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await filledButtons(page), path).toHaveLength(1);
    }
  });

  test("critère 2 — trois textes : rien encore, rien avec ces filtres (« 0 sur N »), puis la liste revient", async ({ page }) => {
    const setup = await newSpace();
    await signIn(page, setup.email);
    const source = await createProspectSource(setup.organizationId, "Salon");
    await createProspect({ organizationId: setup.organizationId, createdByUserId: setup.ownerId, prospectSourceId: source.id, clients: [{ firstName: "Chloé" }, { firstName: "Thomas" }] });

    await page.goto("/events?search=zzzz");
    const filtered = emptyRegion(page, "0 évènement sur 1 avec ces filtres");
    await expect(filtered).toBeVisible();
    await expect(filtered).not.toContainText("arriveront ici");
    await filtered.getByRole("link", { name: "Effacer les filtres" }).click();
    await expect(page).toHaveURL(/\/events$/);
    await expect(page.getByRole("row", { name: /Chloé & Thomas/ })).toBeVisible();
    // Avec une ligne, la liste revient avec ses filtres (le bouton plein de la liste pleine : lot-72f-liste-evenements).
    await expect(page.locator(".events-filters")).toHaveCount(1);

    await createContact(setup.organizationId, { firstName: "Iris", lastName: `Roche${randomUUID().slice(0, 4)}` });
    await page.goto("/contacts?q=zzzz");
    const contacts = page.getByRole("region", { name: /^0 contact sur \d+ pour « zzzz »$/ });
    await expect(contacts).toBeVisible();
    await expect(contacts.getByRole("link", { name: "Effacer la recherche" })).toHaveAttribute("href", "/contacts");
    await expectNoAxeViolation(page);
  });

  test("critère 3 — « Devis et factures » vide, fiche incomplète : « Compléter votre fiche entreprise » d'abord ; plus de bandeau sur l'accueil", async ({ page }) => {
    const setup = await newSpace({ complete: false });
    await signIn(page, setup.email);
    await page.goto("/devis");
    const empty = emptyRegion(page, "Vos devis, puis vos factures, arriveront ici");
    await expect(empty).toBeVisible();
    await expect(empty).toContainText("Avant le premier devis, votre fiche entreprise. Il y manque");
    await expect(empty).toContainText("votre SIRET");
    expect(await filledButtons(page)).toEqual(["Compléter votre fiche entreprise"]);
    await expect(empty.getByRole("link", { name: "Compléter votre fiche entreprise" })).toHaveAttribute("href", "/demarrage/essentiel");
    await expect(empty.getByRole("link", { name: "Nouveau devis" })).toBeVisible();
    await expect(empty.getByRole("button", { name: "Ouvrir un devis d'exemple" })).toBeVisible();
    // Ni tuiles, ni filtres par statut sur un écran vide.
    await expect(page.getByRole("navigation", { name: "Filtrer par statut" })).toHaveCount(0);
    await expectNoAxeViolation(page);

    await page.goto("/");
    await expect(page.getByText(/Votre fiche entreprise n'est pas encore complète/)).toHaveCount(0);
  });

  test("critère 5 — un seul mariage d'exemple, ouvert depuis l'écran vide, rouvert ensuite ; « Essai guidé » nulle part", async ({ page }) => {
    const setup = await newSpace();
    await signIn(page, setup.email);
    await page.goto("/events");
    await emptyRegion(page, "Vos mariages et vos évènements arriveront ici").getByRole("button", { name: "Ouvrir un mariage d'exemple" }).click();
    await expect(page).toHaveURL(/\/events\/[0-9a-f-]{36}$/);
    const exampleUrl = page.url();
    await expect(page.getByRole("heading", { name: "Exemple — données fictives" })).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Léa & Maxime");

    await page.goto("/events");
    await expect(page.getByRole("row", { name: /Léa & Maxime/ })).toContainText("Exemple");
    await expect(page.getByRole("row", { name: /Léa & Maxime/ })).toHaveCount(1);
    await page.getByRole("button", { name: "Aide sur cet écran" }).click();
    await page.getByRole("link", { name: "Revoir le mariage d'exemple" }).click();
    await expect(page).toHaveURL(exampleUrl);
    await expect(page.getByText(/Essai guidé/)).toHaveCount(0);
  });

  // « Revoir la visite » (centre d'aide, « ? ») sur un écran vide : ses bulles « vide » montrent ce qu'il montre ;
  // sans elles, aucune cible ne resterait et la visite ne s'ouvrirait pas (lot-13-centre-aide).
  test("visites — « Évènements », le carnet et « Tâches » vides : la visite s'ouvre sur l'état vide et va au bout", async ({ page }) => {
    const setup = await newSpace();
    await signIn(page, setup.email);
    for (const [path, screen, bubbles] of [
      ["/events?visite=revoir", "Liste des évènements", 3],
      ["/prestataires?visite=revoir", "Le carnet de prestataires", 3],
      ["/taches?visite=revoir", "Les tâches de tous vos évènements", 1],
    ] as const) {
      await page.goto(path);
      const tour = tourDialog(page, screen);
      await expect(tour, path).toBeVisible();
      await expect(tour).toContainText(`Visite de l'écran · 1 sur ${bubbles}`);
      for (let index = 1; index <= bubbles; index += 1) await tour.getByRole("button", { name: index === bubbles ? "Terminer" : "Suivant" }).click();
      await expect(tour).toHaveCount(0);
    }
  });

  test("ARC-06 — sans le module Évènements : « indisponible », jamais une erreur ; « Devis et factures » sans exemple", async ({ page }) => {
    const setup = await newSpace({ without: "events" });
    await signIn(page, setup.email);
    const response = await page.goto("/events");
    expect(response?.status()).toBeLessThan(400);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Évènements");
    await expect(emptyRegion(page, "Vos mariages et vos évènements arriveront ici")).toHaveCount(0);
    await page.goto("/devis");
    const empty = emptyRegion(page, "Vos devis, puis vos factures, arriveront ici");
    await expect(empty).toBeVisible();
    await expect(empty.getByRole("button", { name: /d'exemple/ })).toHaveCount(0);
    await expectNoAxeViolation(page);
  });
});
