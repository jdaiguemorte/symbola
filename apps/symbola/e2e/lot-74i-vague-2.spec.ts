// Lot 74i (UX-09, INV-07, HUB-29, EVT-02, BUD-02, PRE-05, CRM-01 ; D7, G3, G8 ; spécification du lot 74, § 6.9)
// — la deuxième vague du patron des réglages, à 1 440 et 375 px, axe-core sur chaque écran : les groupes
// « Évènements », « Tâches, programme et jour J » et « Budget et prestataires ». Un parcours par critère commun ;
// abus : une collègue ne voit pas la rubrique réservée à la titulaire et lit « Prestataires par lien » sans
// commande ; B n'ouvre pas un modèle de A ; une rubrique d'un module non souscrit n'est pas servie ; les
// anciennes adresses des rubriques fondues mènent au bon bloc, sans erreur.
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { setUserNames } from "@symbola/auth";
import { organizationModules } from "@symbola/db/schema/hub";
import { signedInAccount } from "../lib/test-fixtures/session";
import { readyOrganization } from "./helpers";

const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "375", width: 375, height: 812 },
] as const;
type Size = (typeof SIZES)[number];
type Account = { token: string; organizationId: string; userId: string };
type ModuleKey = "events" | "budget" | "quotes" | "vendors" | "guests" | "appointments";
const ALL_MODULES: ModuleKey[] = ["events", "budget", "quotes", "vendors", "guests", "appointments"];

// Les écrans de la vague (les sous-écrans d'un modèle sont couverts par la table Vitest de la vague).
const WAVE = [
  { path: "/events/parametres/types", title: "Types d'évènements et termes des clients", scope: "Pour toute l'agence · Toute l'équipe la change" },
  { path: "/events/parametres/sources", title: "Sources et motifs", scope: "Pour toute l'agence" },
  { path: "/events/parametres/etapes", title: "Demandes : étapes et formulaire de contact", scope: "Vous seule, la titulaire, la changez" },
  { path: "/events/modeles-evenement", title: "Modèles d'évènement", scope: "Pour toute l'agence" },
  { path: "/events/parametres/questionnaires", title: "Questionnaires des clients", scope: "Pour toute l'agence" },
  { path: "/events/parametres/regimes", title: "Invités : régimes et repas", scope: "chaque changement s'enregistre seul" },
  { path: "/events/parametres/plages-occupees", title: "Plages occupées dans l'agenda", scope: "Pour toute l'agence" },
  { path: "/events/modeles", title: "Rétroplanning : modèles", scope: "Pour toute l'agence" },
  { path: "/events/modeles-programme", title: "Programme du jour J : modèles", scope: "Pour toute l'agence" },
  { path: "/events/parametres/listes-jour-j", title: "Jour J : listes de contrôle", scope: "chaque changement s'enregistre seul" },
  { path: "/events/parametres", title: "Budget : postes de départ et répartition", scope: "Seule la titulaire change les postes de départ" },
  { path: "/prestataires/parametres", title: "Prestataires : métiers et familles", scope: "Pour toute l'agence" },
  { path: "/prestataires/parametres/etiquettes", title: "Prestataires : étiquettes", scope: "Pour toute l'agence" },
  { path: "/prestataires/parametres/pieces", title: "Prestataires : assurances et pièces", scope: "chaque changement s'enregistre seul" },
  { path: "/prestataires/parametres/trajet", title: "Prestataires : trajets", scope: "chaque changement s'enregistre seul" },
  { path: "/events/parametres/prestataires-par-lien", title: "Prestataires par lien", scope: "Vous seule, la titulaire, la changez" },
] as const;

async function agency(roles: ("owner" | "member")[] = ["owner"], modules: ModuleKey[] = ALL_MODULES): Promise<Record<string, Account>> {
  const { sql, db } = createAppConnection();
  try {
    const created = await readyOrganization(db, `Atelier 74i ${randomUUID().slice(0, 6)}`);
    for (const moduleKey of ALL_MODULES) {
      const enabled = modules.includes(moduleKey);
      await db.insert(organizationModules).values({ organizationId: created.id, moduleKey, enabled }).onConflictDoUpdate({ target: [organizationModules.organizationId, organizationModules.moduleKey], set: { enabled } });
    }
    const accounts: Record<string, Account> = {};
    for (const role of roles) {
      const account = await signedInAccount(db, { organizationId: created.id, role });
      await setUserNames(db, account.userId, { firstName: role === "owner" ? "Camille" : "Bastien", lastName: "Exemple" });
      accounts[role] = { token: account.token, organizationId: created.id, userId: account.userId };
    }
    return accounts;
  } finally {
    await sql.end();
  }
}

async function enter(page: Page, account: Account, size: Size) {
  await page.setViewportSize({ width: size.width, height: size.height });
  const origin = new URL(test.info().project.use.baseURL ?? "http://localhost:3000").origin;
  await page.context().clearCookies();
  await page.context().addCookies([
    { name: "symbola_session", value: account.token, url: origin, httpOnly: true, sameSite: "Lax" },
    { name: "symbola_visites_auto", value: "0", url: origin },
  ]);
}

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations.map((violation) => [violation.id, violation.nodes.map((node) => node.target)]), null, 1)).toEqual([]);
}

// Les boutons pleins de l'écran (fond de la couleur d'action), au repos (même mesure qu'au lot 74h).
async function filledButtons(page: Page): Promise<string[]> {
  await page.mouse.move(0, 0);
  return page.evaluate(() => {
    const probe = document.createElement("span");
    probe.style.backgroundColor = "var(--color-primary)";
    document.body.append(probe);
    const primary = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return [...document.querySelectorAll("main button, main a, main summary")]
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && !element.closest("dialog:not([open])") && getComputedStyle(element).backgroundColor === primary;
      })
      .map((element) => (element.textContent ?? "").trim());
  });
}

// Aucun libellé brut, aucun débordement horizontal (critère 4). « {{prestataire}} » est la variable des tâches de
// suivi de « Prestataires par lien », expliquée à l'écran (« est remplacé par le nom du prestataire ») : écart
// déclaré, seul « {{prestataire}} » y est admis.
async function expectCleanScreen(page: Page, path: string) {
  const text = (await page.locator("main").innerText()).replaceAll("{{prestataire}}", "");
  expect(text, path).not.toMatch(/\{\{|\bPUSH\b|\bJSON\b|\bZIP\b/);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${path} : débordement horizontal`).toBeLessThanOrEqual(0);
}

test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "les deux tailles sont jouées dans le projet « desktop »");
});

test.describe("UX-09 — Critère 1 : l'en-tête commun, sa portée, un bouton plein au plus (lot 74i, G8)", () => {
  for (const size of SIZES) {
    test(`chaque écran de la vague — ${size.name}`, async ({ page }) => {
      test.setTimeout(240_000);
      const { owner } = await agency();
      await enter(page, owner!, size);
      for (const screen of WAVE) {
        await page.goto(screen.path);
        const header = page.locator("header.settings-header");
        await expect(header.getByRole("heading", { level: 1 }), screen.path).toHaveText(screen.title);
        await expect(header.locator(".settings-header-scope"), screen.path).toContainText(screen.scope);
        const filled = await filledButtons(page);
        expect(filled.length, `${screen.path} : ${filled.join(", ")}`).toBeLessThanOrEqual(1);
        await expectCleanScreen(page, screen.path);
        await expectNoAxeViolation(page);
      }
    });
  }
});

test.describe("UX-09 — Critère 2 : un réglage isolé s'enregistre seul et le dit (lot 74i, D7)", () => {
  for (const size of SIZES) {
    test(`régimes, options de l'agenda, délai du Jour J, seuil du budget, trajets — ${size.name}`, async ({ page }) => {
      test.setTimeout(180_000);
      const { owner } = await agency();
      await enter(page, owner!, size);

      // Invités : un interrupteur par entrée, « ✓ Enregistré » à côté ; aucun bouton « Masquer » ni « Proposer ».
      await page.goto("/events/parametres/regimes");
      const line = page.locator(".setting-line").filter({ has: page.getByRole("switch") }).first();
      const first = line.getByRole("switch", { name: /^Proposer « .+ » aux invités$/ });
      expect(await first.getAttribute("name")).toBe("shown");
      await expect(first).toBeChecked();
      await first.uncheck();
      await expect(line.getByRole("status")).toHaveText("✓ Enregistré");
      await expect(page.getByRole("button", { name: /^(Masquer|Proposer) « / })).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole("switch", { name: /^Proposer « .+ » aux invités$/ }).first()).not.toBeChecked();
      await expectNoAxeViolation(page);

      // Plages occupées : l'interrupteur des options.
      await page.goto("/events/parametres/plages-occupees");
      const options = page.getByRole("switch", { name: "Les options bloquent aussi mon agenda" });
      await expect(options).not.toBeChecked();
      await options.check();
      await expect(page.getByRole("status").filter({ hasText: "✓ Enregistré" })).toBeVisible();
      await page.reload();
      await expect(options).toBeChecked();

      // Jour J : de 1 à 30 jours, l'erreur sous le champ, rien de « Enregistrer ».
      await page.goto("/events/parametres/listes-jour-j");
      const lead = page.getByLabel("Le bouton « Ouvrir le Jour J » apparaît dans l'en-tête de la fiche");
      await lead.fill("31");
      await lead.press("Tab");
      await expect(page.getByText("Indiquez un nombre de jours entre 1 et 30.")).toBeVisible();
      await expect(lead).toHaveAttribute("aria-invalid", "true");
      await lead.fill("10");
      await lead.press("Tab");
      await expect(page.locator("#reglage-dayOfLeadDays").getByRole("status")).toHaveText("✓ Enregistré");
      await page.reload();
      await expect(lead).toHaveValue("10");

      // Budget : le seuil d'alerte s'enregistre seul ; « Enregistrer le seuil » n'existe plus.
      await page.goto("/events/parametres");
      await expect(page.getByRole("button", { name: "Enregistrer le seuil" })).toHaveCount(0);
      const threshold = page.getByLabel("Seuil d'alerte, en % de l'enveloppe");
      await threshold.fill("85");
      await threshold.press("Tab");
      await expect(page.locator("#repartition").getByRole("status").filter({ hasText: "✓ Enregistré" })).toBeVisible();
      await page.reload();
      await expect(threshold).toHaveValue("85");

      // Trajets : chaque valeur seule ; l'exemple suit la saisie.
      await page.goto("/prestataires/parametres/trajet");
      await expect(page.getByRole("button", { name: "Enregistrer", exact: true })).toHaveCount(0);
      const speed = page.getByLabel(/Vitesse moyenne/);
      await speed.fill("55");
      await speed.press("Tab");
      await expect(page.getByRole("status").filter({ hasText: "✓ Enregistré" })).toBeVisible();
      await page.reload();
      await expect(speed).toHaveValue("55");
      await expectNoAxeViolation(page);
    });
  }
});

test.describe("UX-09 — Critère 2 : une liste éditable, « ✓ Enregistré » sur la ligne et le menu « ⋯ » (lot 74i, D7)", () => {
  for (const size of SIZES) {
    test(`types d'évènements, étapes, types de repas — ${size.name}`, async ({ page }) => {
      test.setTimeout(120_000);
      const { owner } = await agency();
      await enter(page, owner!, size);
      await page.goto("/events/parametres/types");
      const types = page.getByRole("region", { name: "Tableau des types d'évènements" });
      const row = types.getByRole("row").nth(1);
      const label = row.getByRole("textbox");
      const before = await label.inputValue();
      await label.fill(`${before} (salle)`);
      await label.press("Tab");
      await expect(row.getByRole("status")).toHaveText("✓ Enregistré");
      await expect(types.getByRole("button", { name: /^Supprimer le type/ })).toHaveCount(0);
      // Le menu « ⋯ » s'ouvre au clavier et se referme par Échap, le focus rendu au bouton.
      const menu = types.getByLabel(/^Autres actions pour « /).first();
      await menu.focus();
      await page.keyboard.press("Enter");
      await expect(types.getByRole("button", { name: "Supprimer…", exact: true })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(types.getByRole("button", { name: "Supprimer…", exact: true })).toBeHidden();
      await expect(menu).toBeFocused();
      await expectNoAxeViolation(page);

      await page.goto("/events/parametres/etapes");
      const stages = page.getByRole("table", { name: "Tableau des étapes du pipeline" });
      await expect(stages.getByRole("button", { name: /^(Monter|Descendre|Retirer) l'étape/ })).toHaveCount(0);
      const [firstStage] = await stages.getByRole("rowheader").allInnerTexts();
      await stages.getByLabel(`Autres actions pour « ${firstStage} »`, { exact: true }).click();
      await expect(stages.getByRole("button", { name: "Monter", exact: true })).toBeDisabled();
      await stages.getByRole("button", { name: "Descendre", exact: true }).click();
      await expect(stages.getByRole("rowheader").nth(1)).toHaveText(firstStage!);
      await expectNoAxeViolation(page);

      await page.goto("/events/parametres/regimes#repas");
      const meals = page.getByRole("table", { name: "Types de repas" });
      await meals.getByLabel("Autres actions pour « Enfant »", { exact: true }).click();
      await meals.getByRole("button", { name: "Masquer", exact: true }).click();
      await expect(meals.getByRole("row").filter({ has: page.getByRole("rowheader", { name: "Enfant" }) }).getByRole("status")).toHaveText("✓ Enregistré");
      await expectNoAxeViolation(page);
    });
  }
});

test.describe("CRM-01 — Critère 2 : le formulaire de contact s'enregistre par sa barre (lot 74i, D7, M1)", () => {
  for (const size of SIZES) {
    test(`la barre nomme le champ modifié, au-dessus de la barre du bas du téléphone — ${size.name}`, async ({ page }) => {
      const { owner } = await agency();
      await enter(page, owner!, size);
      await page.goto("/events/parametres/etapes#contact");
      const form = page.getByRole("form", { name: "Formulaire de contact" });
      await expect(form.getByRole("button", { name: "Enregistrer", exact: true })).toHaveCount(0);
      const bar = form.getByRole("region", { name: "Enregistrement de la page" });
      await expect(bar.getByRole("status")).toHaveText("Rien à enregistrer");
      const slug = form.getByLabel("Adresse du formulaire");
      await slug.fill(`atelier-${randomUUID().slice(0, 6)}`);
      await expect(bar.getByRole("status")).toHaveText("1 modification à enregistrer : Adresse du formulaire");
      const box = (await bar.boundingBox())!;
      const tabbar = await page.locator(".app-tabbar").boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(tabbar && tabbar.height > 0 ? tabbar.y + 1 : size.height + 1);
      await bar.getByRole("button", { name: "Enregistrer le formulaire" }).click();
      await expect(bar.getByRole("status")).toHaveText(/^Tout est enregistré · à \d{1,2}:\d{2}$/, { timeout: 20_000 });
      await expectNoAxeViolation(page);
    });
  }
});

test.describe("UX-09 — Critère 3 : les anciennes adresses des rubriques fondues mènent au bon bloc (lot 74i, G3)", () => {
  test("termes, contact, repas et répartition du budget, sans erreur", async ({ page }) => {
    const { owner } = await agency();
    await enter(page, owner!, SIZES[0]);
    for (const [from, to, block] of [
      ["/events/parametres/termes", /\/events\/parametres\/types#termes$/, "#termes"],
      ["/events/parametres/contact", /\/events\/parametres\/etapes#contact$/, "#contact"],
      ["/events/parametres/repas", /\/events\/parametres\/regimes#repas$/, "#repas"],
      ["/budget/parametres", /\/events\/parametres#repartition$/, "#repartition"],
    ] as const) {
      const response = await page.goto(from);
      expect(response!.status(), from).toBeLessThan(400);
      await expect(page, from).toHaveURL(to);
      await expect(page.locator(block), from).toBeVisible();
    }
  });

  test("sans le module Évènements, /budget/parametres reste la rubrique, sous le même titre", async ({ page }) => {
    const { owner } = await agency(["owner"], ["budget", "quotes"]);
    await enter(page, owner!, SIZES[0]);
    await page.goto("/budget/parametres");
    await expect(page).toHaveURL(/\/budget\/parametres$/);
    await expect(page.locator("header.settings-header").getByRole("heading", { level: 1 })).toHaveText("Budget : postes de départ et répartition");
    await expect(page.getByLabel("Seuil d'alerte, en % de l'enveloppe")).toBeVisible();
  });
});

test.describe("SEC-12 — Critère 5 : les droits (lot 74i)", () => {
  test("une collègue : « Demandes : étapes… » reste réservée ; « Prestataires par lien » se lit sans commande", async ({ page }) => {
    const { member } = await agency(["owner", "member"]);
    await enter(page, member!, SIZES[0]);
    await page.goto("/events/parametres/etapes");
    await expect(page.getByText("Les étapes du pipeline se règlent par la titulaire du compte.")).toBeVisible();
    await expect(page.getByRole("table", { name: "Tableau des étapes du pipeline" })).toHaveCount(0);
    await page.goto("/events/parametres/prestataires-par-lien");
    await expect(page.locator(".settings-header-scope")).toContainText("Seule la titulaire la change");
    await expect(page.getByLabel("Date limite par défaut d'un brief (jours)")).toBeDisabled();
    await expect(page.getByRole("main").getByRole("button", { name: /^Enregistrer/ })).toHaveCount(0);
    await expectNoAxeViolation(page);
  });

  test("B n'ouvre pas un questionnaire de A ; une rubrique d'un module non souscrit n'est pas servie", async ({ browser }) => {
    const { owner: a } = await agency();
    const { owner: b } = await agency(["owner"], ["events", "budget"]);
    const pageA = await (await browser.newContext()).newPage();
    await enter(pageA, a!, SIZES[0]);
    await pageA.goto("/events/parametres/questionnaires");
    await pageA.getByRole("button", { name: /questionnaires de départ/i }).click();
    const link = pageA.locator('main a[href^="/events/parametres/questionnaires/"]').first();
    await expect(link).toBeVisible();
    const href = (await link.getAttribute("href"))!;

    // Un autre contexte : une réponse tardive de A ne renouvelle pas la session de B (lot 74h).
    const pageB = await (await browser.newContext()).newPage();
    await enter(pageB, b!, SIZES[0]);
    await pageB.goto(href);
    await expect(pageB.getByRole("heading", { level: 1 })).toHaveText("Page introuvable");
    await pageB.goto("/prestataires/parametres/trajet");
    await expect(pageB.locator("header.settings-header")).toHaveCount(0);
    await expect(pageB.getByRole("main")).toContainText("n'est pas disponible pour votre organisation");
    await pageB.goto("/events/parametres/regimes");
    await expect(pageB.getByRole("switch")).toHaveCount(0);
  });
});
