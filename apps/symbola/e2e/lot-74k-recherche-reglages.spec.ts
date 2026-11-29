// Lot 74k (HUB-12, C-74, C-71, M9 ; spécification du lot 74, § 6.10 ; maquette 32 du lot 68) — la recherche
// des réglages dans la recherche du haut : le groupe « Réglages » après les fiches, l'aide et les actions (en
// tête sur une page des Paramètres), le chemin et la ligne qui répond, « Compris : … », l'ouverture à la ligne
// trouvée (focus et mise en évidence), aucune réponse (mots voisins, « Tous les paramètres »), les droits (rôle,
// modules, organisation). En 1 440 px et 375 px, au clavier ; axe-core sur la liste ouverte.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { createUser, setUserNames } from "@symbola/auth";
import { expect, test, type Page } from "@playwright/test";
import { addEventTask, changeEventStatus, createProspect, createProspectSource } from "../modules/events/service";
import { saveOnboardingStep, setModuleEnabled } from "../modules/hub/service";
import { openSearch, readyOrganization, signIn } from "./helpers";

function parisDay(offsetDays = 0): string {
  const day = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(day);
}

// L'Atelier Roussel : Camille, titulaire ; Inès, de l'équipe ; Léa et Maxime, confirmés, avec « Choisir le menu ».
async function atelier(options: { without?: "vendors"[] } = {}) {
  const { sql, db } = createAppConnection();
  try {
    const organizationId = (await readyOrganization(db, `Atelier Roussel ${randomUUID().slice(0, 6)}`)).id;
    await saveOnboardingStep(db, organizationId, { vatRegime: "franchise", vatRateDefaultBasisPoints: null, metier: "wedding_planner" });
    for (const moduleKey of options.without ?? []) await setModuleEnabled(db, { adminUserId: randomUUID(), organizationId, moduleKey, enabled: false });
    const email = `camille-${randomUUID()}@symbola.test`;
    const owner = await createUser(db, { organizationId, email, role: "owner" });
    await setUserNames(db, owner.id, { firstName: "Camille", lastName: "Roussel" });
    const memberEmail = `ines-${randomUUID()}@symbola.test`;
    const member = await createUser(db, { organizationId, email: memberEmail, role: "member" });
    await setUserNames(db, member.id, { firstName: "Inès", lastName: "Martin" });
    const source = await createProspectSource(organizationId, "Salon");
    const lea = (await createProspect({ organizationId, createdByUserId: owner.id, prospectSourceId: source.id, clients: [{ firstName: "Léa" }, { firstName: "Maxime" }], eventDate: parisDay(68) })).id;
    await changeEventStatus({ organizationId, eventId: lea, changedByUserId: owner.id, toStatus: "confirmed" });
    await addEventTask(organizationId, lea, { label: "Choisir le menu", dueDate: parisDay(6), responsible: "planner" });
    return { organizationId, email, memberEmail, lea };
  } finally {
    await sql.end();
  }
}

const box = (page: Page) => page.getByRole("search", { name: "Recherche dans Symbola" }).getByRole("combobox", { name: "Rechercher" });
const groupLabels = (page: Page) => page.locator(".search-box-results .search-box-group");

async function type(page: Page, query: string) {
  await openSearch(page);
  await box(page).click();
  await box(page).fill(query);
}

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).include(".search-box").analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

test.describe("HUB-12 — La recherche des réglages (lot 74k)", () => {
  test("critère 1 — « assurance » : la rubrique, son chemin et sa ligne, après les fiches et l'aide ; Entrée l'ouvre", async ({ page }) => {
    const setup = await atelier();
    await signIn(page, setup.email);
    await page.goto("/");
    await type(page, "alerte d'assurance");
    await expect(page.getByText("Compris : « alerte », « assurance »")).toBeVisible();
    const settings = page.getByRole("group", { name: "Réglages", exact: true });
    const first = settings.getByRole("option").first();
    await expect(first).toContainText("Prestataires : assurances et pièces");
    await expect(first).toContainText("Paramètres › Budget et prestataires");
    await expect(first).toContainText("Alerte avant la fin de validité");
    // Hors des Paramètres, les réglages viennent en dernier : rien d'autre ne change de place.
    await expect(groupLabels(page).last()).toContainText("Réglages");
    await expectNoAxeViolation(page);
    // Au clavier : flèches jusqu'au réglage, Entrée l'ouvre à sa ligne, avec le focus dessus.
    const options = page.locator(".search-box-results [role=option]");
    const count = await options.count();
    for (let index = 0; index < count; index += 1) {
      if ((await options.nth(index).getAttribute("aria-selected")) === "true" && (await options.nth(index).textContent())?.includes("assurances et pièces")) break;
      await box(page).press("ArrowDown");
    }
    await expect(first).toHaveAttribute("aria-selected", "true");
    await box(page).press("Enter");
    await expect(page).toHaveURL(/\/prestataires\/parametres\/pieces#alert-days-title$/);
    const line = page.locator("#alert-days-title");
    await expect(line).toBeFocused();
    await expect(line).toHaveClass(/setting-found/);
    // La mise en évidence ne dure que quelques secondes.
    await expect(line).not.toHaveClass(/setting-found/, { timeout: 8_000 });
  });

  test("critère 2 — sur une page des Paramètres, les réglages viennent en tête ; un réglage s'ouvre à sa ligne", async ({ page }) => {
    const setup = await atelier();
    await signIn(page, setup.email);
    await page.goto("/parametres");
    await type(page, "TVA sur les débits");
    await expect(groupLabels(page).first()).toContainText("Réglages");
    await expect(page.getByRole("option").first()).toContainText("Fiche de l'entreprise");
    await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
    await box(page).press("Enter");
    await expect(page).toHaveURL(/\/parametres\/entreprise#tva-debits$/);
    await expect(page.locator("#tva-debits")).toBeFocused();
    await expect(page.locator("#tva-debits")).toHaveClass(/setting-found/);
    // Depuis l'écran ouvert, une autre ligne du même écran : l'écran la montre aussi.
    await type(page, "activité de l'entreprise");
    // Attendre la réponse à la nouvelle phrase (la liste de la précédente reste affichée jusque-là).
    await expect(page.getByRole("option").first()).toContainText("Activité");
    await box(page).press("Enter");
    await expect(page).toHaveURL(/\/parametres\/entreprise#reglage-activite$/);
    await expect(page.locator("#reglage-activite")).toBeFocused();
  });

  test("critère 3 — « copie de mes données » trouve « Vos données », « menu » garde les tâches en tête, « corbeille » garde son action", async ({ page }) => {
    const setup = await atelier();
    await signIn(page, setup.email);
    await page.goto("/");
    await type(page, "copie de mes données");
    await expect(page.getByText("Compris : « copie », « données »")).toBeVisible();
    const settings = page.getByRole("group", { name: "Réglages", exact: true });
    await expect(settings.getByRole("option").first()).toContainText("Copie de toutes vos données");
    await expect(settings.getByRole("option").first()).toContainText("Vos données");
    // Une fiche répond d'abord : la tâche « Choisir le menu », en tête ; les réglages après.
    await box(page).fill("menu");
    await expect(groupLabels(page).first()).toContainText("Tâches");
    await expect(page.getByRole("option").first()).toContainText("Choisir le menu");
    await expect(groupLabels(page).last()).toContainText("Réglages");
    // L'action « Ouvrir la corbeille » reste le premier résultat ; la rubrique ne se répète pas.
    await box(page).fill("corbeille");
    await expect(page.getByRole("option").first()).toContainText("Ouvrir la corbeille");
    await expect(page.getByRole("group", { name: "Réglages", exact: true })).toHaveCount(0);
  });

  test("critère 4 — aucune réponse : « Aucun résultat », les mots voisins, « Tous les paramètres »", async ({ page }) => {
    const setup = await atelier();
    await signIn(page, setup.email);
    await page.goto("/");
    await type(page, "couleur du site");
    await expect(page.getByText("Aucun résultat pour « couleur du site »", { exact: false })).toBeVisible();
    await expect(page.getByRole("link", { name: "Tous les paramètres" })).toBeVisible();
    await expectNoAxeViolation(page);
    await box(page).fill("assurence");
    await expect(page.getByText("Aucun résultat pour « assurence »", { exact: false })).toBeVisible();
    await page.getByRole("button", { name: "« assurance »" }).click();
    await expect(box(page)).toHaveValue("assurance");
    await expect(page.getByRole("group", { name: "Réglages", exact: true }).getByRole("option").first()).toContainText("Prestataires : assurances et pièces");
    await box(page).fill("couleur du site");
    await page.getByRole("link", { name: "Tous les paramètres" }).click();
    await expect(page).toHaveURL(/\/parametres$/);
  });

  test("critère 5 — droits : l'équipe ne trouve pas une rubrique de la titulaire, et lit « titulaire » sur ce qu'elle ne change pas", async ({ page }) => {
    const setup = await atelier();
    await signIn(page, setup.memberEmail);
    await page.goto("/");
    await type(page, "inviter une collaboratrice");
    await expect(page.locator(".search-box-results")).toBeVisible();
    await expect(page.getByRole("option", { name: /Équipe et accès/ })).toHaveCount(0);
    await box(page).fill("radar des risques");
    const radar = page.getByRole("group", { name: "Réglages", exact: true }).getByRole("option").first();
    await expect(radar).toContainText("Radar des risques : règles et seuils");
    await expect(radar).toContainText("Paramètres › Messages et automatismes · titulaire");
    // Le serveur ne la sert pas non plus.
    const answer = (await (await page.request.get(`/recherche/instantanee?q=${encodeURIComponent("copie de toutes mes données")}`)).json()) as { groups: { items: { href: string }[] }[] };
    expect(answer.groups.flatMap((group) => group.items).some((item) => item.href.startsWith("/parametres/export"))).toBe(false);
  });

  test("critère 6 — un module non souscrit n'apparaît pas ; rien d'une autre organisation", async ({ page }) => {
    const setup = await atelier({ without: ["vendors"] });
    const other = await atelier();
    await signIn(page, setup.email);
    await page.goto("/");
    await type(page, "étiquette coup de cœur");
    await expect(page.getByText(/Aucun résultat pour « étiquette coup de cœur »/)).toBeVisible();
    // L'autre atelier a ses mariés et son accès : rien de lui ne répond ici.
    const answer = (await (await page.request.get(`/recherche/instantanee?q=${encodeURIComponent("Léa Maxime")}`)).json()) as { groups: { items: { href: string }[] }[] };
    const hrefs = answer.groups.flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs).toContain(`/events/${setup.lea}`);
    expect(hrefs.some((href) => href.includes(other.lea))).toBe(false);
  });
});
