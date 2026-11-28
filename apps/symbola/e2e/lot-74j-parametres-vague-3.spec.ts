// Lot 74j (UX-09, HUB-28 ; D7, G8 ; page 30 des maquettes du lot 68 ; spécification du lot 74, § 6.9) — la
// troisième vague des Paramètres : « Devis et factures », « Messages et automatismes » (hors automatismes
// et radar, faits au 74h) et « Rendez-vous », à 1 440 et 375 px, axe-core sur chaque écran. Chaque critère
// commun est un test, rubrique par rubrique : l'en-tête et sa portée, un bouton plein au plus, aucun
// libellé brut ; la forme (réglage isolé enregistré seul, formulaire lié par sa barre, liste éditable) ;
// les adresses d'aujourd'hui ; les droits (une collègue lit une rubrique de la titulaire sans commande, B
// ne voit rien de A, une rubrique d'un module non souscrit n'est pas servie).
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { setUserNames } from "@symbola/auth";
import { organizationModules } from "@symbola/db/schema/hub";
import { signedInAccount } from "../lib/test-fixtures/session";
import { addStarterMessageTemplates, listMessageTemplates } from "../modules/hub/service";
import { addStarterContractTemplates, createCatalogItem } from "../modules/quotes/service";
import { addStarterAppointmentTypes } from "../modules/appointments/service";
import { readyOrganization } from "./helpers";

const SIZES = [
  { name: "1440", width: 1440, height: 900 },
  { name: "375", width: 375, height: 812 },
] as const;
type Size = (typeof SIZES)[number];
type Account = { token: string; organizationId: string; userId: string };
type ModuleKey = "events" | "budget" | "quotes" | "vendors" | "guests" | "appointments";
const ALL_MODULES: ModuleKey[] = ["events", "budget", "quotes", "vendors", "guests", "appointments"];

// Les rubriques de la vague et leurs sous-écrans, leur titre (le libellé du menu, ou le nom du modèle) et leur portée.
const WAVE = [
  { path: "/devis/catalogue", title: "Catalogue des prestations", scope: "Pour toute l'agence" },
  { path: "/devis/parametres", title: "Numérotation, échéances et paiement", scope: "Pour toute l'agence" },
  { path: "/devis/parametres/documents", title: "Apparence des devis et factures", scope: "Pour toute l'agence" },
  { path: "/devis/modeles", title: "Modèles de devis", scope: "Pour toute l'agence" },
  { path: "/devis/modeles-contrat", title: "Modèles de contrat", scope: "Pour toute l'agence" },
  { path: "/devis/modeles-proposition", title: "Modèles de proposition", scope: "Pour toute l'agence" },
  { path: "/parametres/messages", title: "Messages types : ce que vous envoyez", scope: "Pour toute l'agence" },
  { path: "/parametres/emails", title: "E-mails automatiques : ce que Symbola envoie", scope: "Pour toute l'agence" },
  { path: "/parametres/emails/client_link?langue=fr", title: /^Lien d'un client/, scope: "Pour toute l'agence" },
  { path: "/parametres/emails/marque", title: "Marque et signature des e-mails", scope: "Pour toute l'agence" },
  { path: "/parametres/adresse-envoi", title: "Adresse d'envoi et réponses", scope: "Pour toute l'agence" },
  { path: "/parametres/relances", title: "Prospects : délai avant relance", scope: "Pour toute l'agence" },
  { path: "/devis/relances", title: "Paiements et propositions : relances", scope: "Pour toute l'agence" },
  { path: "/rendez-vous/reglages", title: "Rendez-vous : types et page de réservation", scope: "Pour toute l'agence" },
  { path: "/rendez-vous/disponibilites", title: "Disponibilités et agendas", scope: "Pour vous seule" },
] as const;

async function agency(roles: ("owner" | "member")[] = ["owner"], modules: ModuleKey[] = ALL_MODULES): Promise<Record<string, Account> & { sub: Record<string, string> }> {
  const { sql, db } = createAppConnection();
  try {
    const created = await readyOrganization(db, `Atelier 74j ${randomUUID().slice(0, 6)}`);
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
    const sub: Record<string, string> = {};
    if (modules.includes("quotes")) {
      await createCatalogItem(created.id, { label: "Coordination du jour J", unit: "forfait", unitPriceCents: 120000, vatRateBasisPoints: 2000, category: "Prestations" });
      const [contract] = await addStarterContractTemplates(created.id, "fr", "wedding_planner");
      if (contract) sub.contract = `/devis/modeles-contrat/${contract.id}`;
    }
    if (modules.includes("events")) {
      await addStarterMessageTemplates(created.id, "fr");
      const [message] = await listMessageTemplates(created.id);
      if (message) sub.message = `/parametres/messages/${message.id}`;
    }
    return Object.assign(accounts, { sub });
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

// Les boutons pleins de l'écran (fond de la couleur d'action), au repos (repris du 74h). Un choix enfoncé
// d'un sélecteur (« Devis » ou « Facture » de l'aperçu, aria-pressed) ou un interrupteur allumé (un jour
// ouvert de la semaine) disent un état, pas une action : ils ne comptent pas.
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
        return rect.width > 0 && rect.height > 0 && !element.closest("dialog:not([open])") && !element.matches('[aria-pressed], [role="switch"]') && getComputedStyle(element).backgroundColor === primary;
      })
      .map((element) => (element.textContent ?? "").trim());
  });
}

// Aucun libellé brut à l'écran (C-76) : ni « {{ … }} » laissé dans un texte, ni « PUSH », « JSON » ou « ZIP ».
// Les variables qu'un modèle documente (<code>{{prénom}}</code>) et le texte saisi dans un champ sont la
// syntaxe des modèles, pas un libellé : ils ne comptent pas, ni le contenu replié (l'historique des versions).
async function expectNoRawLabel(page: Page, path: string) {
  const text = await page.getByRole("main").evaluate((main) => {
    const copy = main.cloneNode(true) as HTMLElement;
    for (const element of copy.querySelectorAll("code, textarea, input, select, script, style, details:not([open]) > :not(summary)")) element.remove();
    return copy.textContent ?? "";
  });
  for (const pattern of [/\{\{/, /\bPUSH\b/, /\bJSON\b/, /\bZIP\b/]) expect(text, `${path} : ${pattern}`).not.toMatch(pattern);
}

async function otherBrowser(browser: import("@playwright/test").Browser) {
  const baseURL = test.info().project.use.baseURL;
  return (await browser.newContext(baseURL ? { baseURL } : {})).newPage();
}

test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "les deux tailles sont jouées dans le projet « desktop »");
});

test.describe("UX-09 — Troisième vague : l'en-tête commun, un bouton plein au plus, aucun libellé brut (lot 74j, critères 1, 3 et 4)", () => {
  for (const size of SIZES) {
    test(`chaque rubrique et chaque sous-écran de la vague, à son adresse d'aujourd'hui — ${size.name}`, async ({ page }) => {
      test.setTimeout(300_000);
      const setup = await agency();
      await enter(page, setup.owner!, size);
      const screens = [
        ...WAVE,
        { path: setup.sub.contract!, title: "Contrat de prestation — mariage (à adapter)", scope: "Pour toute l'agence" },
        { path: setup.sub.message!, title: /./, scope: "Pour toute l'agence" },
      ];
      for (const screen of screens) {
        const response = await page.goto(screen.path);
        expect(response?.status(), screen.path).toBeLessThan(400);
        const header = page.locator("header.settings-header");
        await expect(header.getByRole("heading", { level: 1 }), screen.path).toHaveText(screen.title);
        await expect(header.locator(".settings-header-scope"), screen.path).toContainText(screen.scope);
        const filled = await filledButtons(page);
        expect(filled.length, `${screen.path} : ${filled.join(", ")}`).toBeLessThanOrEqual(1);
        await expectNoRawLabel(page, screen.path);
        await expectNoAxeViolation(page);
      }
      // Un type de rendez-vous, ouvert depuis sa rubrique.
      await page.goto("/rendez-vous/reglages");
      await page.getByRole("button", { name: "Ajouter les types de départ" }).click();
      await page.locator(".appointment-types a").first().click();
      await page.waitForURL(/\/rendez-vous\/reglages\/types\//);
      await expect(page.locator("header.settings-header h1")).toBeVisible();
      await expect(page.locator("header.settings-header .settings-header-scope")).toContainText("Pour toute l'agence");
      expect((await filledButtons(page)).length).toBeLessThanOrEqual(1);
      await expectNoAxeViolation(page);
    });
  }
});

test.describe("UX-09 — Troisième vague : un réglage isolé s'enregistre seul (lot 74j, critère 2, D7)", () => {
  for (const size of SIZES) {
    test(`« Paiements et propositions : relances » : chaque réglage seul, « ✓ Enregistré » à côté, l'erreur sous le champ — ${size.name}`, async ({ page }) => {
      const setup = await agency();
      await enter(page, setup.owner!, size);
      await page.goto("/devis/relances");
      const reminders = page.getByRole("form", { name: "Réglages des relances" });
      // Aucun bouton « Enregistrer » dans une liste de réglages.
      await expect(reminders.getByRole("button")).toHaveCount(0);
      const expiry = reminders.getByLabel("Relance avant l'expiration d'une proposition (jours avant)");
      const before = await expiry.inputValue();
      await expiry.fill("45");
      await expiry.press("Tab");
      await expect(reminders.getByText("La relance avant expiration part de 1 à 30 jours avant.")).toBeVisible();
      await expect(expiry).toHaveAttribute("aria-invalid", "true");
      await page.reload();
      await expect(expiry).toHaveValue(before);
      await expiry.fill("5");
      await expiry.press("Tab");
      await expect(reminders.getByRole("status").filter({ hasText: "✓ Enregistré" })).toBeVisible();
      await expectNoAxeViolation(page);
      await page.reload();
      await expect(expiry).toHaveValue("5");
    });
  }

  test("« Prospects : délai avant relance » et « qui envoie » s'enregistrent seuls, sans bouton", async ({ page }) => {
    const setup = await agency();
    await enter(page, setup.owner!, SIZES[0]);
    await page.goto("/parametres/relances");
    const delays = page.getByRole("form", { name: "Délais de relance" });
    await expect(delays.getByRole("button")).toHaveCount(0);
    await delays.getByLabel("Relancer un devis envoyé après (jours)").fill("6");
    await delays.getByLabel("Relancer un devis envoyé après (jours)").press("Tab");
    await expect(delays.getByText("✓ Enregistré")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Relancer un devis envoyé après (jours)")).toHaveValue("6");

    await page.goto("/parametres/emails");
    await page.getByRole("radio", { name: "Symbola les envoie pour moi" }).check();
    await expect(page.locator("#email-sender-title").locator("..").getByText("✓ Enregistré")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("radio", { name: "Symbola les envoie pour moi" })).toBeChecked();
    await expectNoAxeViolation(page);
  });

  test("« Rendez-vous : types et page de réservation » : l'adresse de la page s'enregistre seule ; une adresse mal formée est refusée", async ({ page }) => {
    const setup = await agency();
    await enter(page, setup.owner!, SIZES[0]);
    await page.goto("/rendez-vous/reglages");
    const booking = page.getByRole("form", { name: "Page de réservation" });
    await expect(booking.getByRole("button")).toHaveCount(0);
    const slug = booking.getByRole("textbox", { name: /^Adresse de la page/ });
    await slug.fill("Mal Formée");
    await slug.press("Tab");
    await expect(booking.getByText("L'adresse doit compter 3 à 60 caractères : lettres minuscules, chiffres et tirets.")).toBeVisible();
    const wanted = `atelier-${randomUUID().slice(0, 6)}`;
    await slug.fill(wanted);
    await slug.press("Tab");
    await expect(booking.getByText("✓ Enregistré")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: "Voir ma page de réservation" })).toHaveAttribute("href", `/reserver/${wanted}`);
  });
});

test.describe("UX-09 — Troisième vague : un formulaire lié s'enregistre par sa barre (lot 74j, critère 2, D7, M1)", () => {
  for (const size of SIZES) {
    test(`« Numérotation, échéances et paiement » : barre visible au-dessus de la barre du bas, champs nommés, question à la sortie — ${size.name}`, async ({ page }) => {
      test.setTimeout(120_000);
      const setup = await agency();
      await enter(page, setup.owner!, size);
      await page.goto("/devis/parametres");
      const bar = page.getByRole("region", { name: "Enregistrement de la page" });
      const inView = async () => {
        const box = (await bar.boundingBox())!;
        const tabbar = await page.locator(".app-tabbar").boundingBox();
        return box.y >= 0 && box.y + box.height <= (tabbar && tabbar.height > 0 ? tabbar.y + 1 : size.height + 1);
      };
      expect(await inView()).toBe(true);
      await expect(bar.getByRole("status")).toHaveText("Rien à enregistrer");
      const save = bar.getByRole("button", { name: "Enregistrer les paramètres" });
      await expect(save).toBeEnabled();
      await page.getByLabel("Validité d'un devis (jours)").fill("45");
      await expect(bar.getByRole("status")).toHaveText("1 modification à enregistrer : Validité d'un devis (jours)");
      await page.mouse.wheel(0, 2000);
      expect(await inView()).toBe(true);
      // Quitter avec des changements : la question, dans la barre.
      await page.getByRole("link", { name: /Paramètres/ }).first().click();
      await expect(bar.getByText("Quitter sans enregistrer ?")).toBeVisible();
      await bar.getByRole("button", { name: "Rester sur la page" }).click();
      await save.click();
      await expect(bar.getByRole("status")).toHaveText(/^Tout est enregistré · à \d{1,2}:\d{2}$/, { timeout: 20_000 });
      await expectNoAxeViolation(page);
      await page.reload();
      await expect(page.getByLabel("Validité d'un devis (jours)")).toHaveValue("45");
    });
  }

  test("« Apparence des devis et factures » : la barre nomme le champ modifié et l'enregistre", async ({ page }) => {
    const setup = await agency();
    await enter(page, setup.owner!, SIZES[0]);
    await page.goto("/devis/parametres/documents");
    const bar = page.getByRole("region", { name: "Enregistrement de la page" });
    await page.getByLabel("Pied de page (sur toutes les pages)").fill("Atelier fictif — pied de page");
    await expect(bar.getByRole("status")).toHaveText("1 modification à enregistrer : Pied de page (sur toutes les pages)");
    await bar.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(bar.getByRole("status")).toHaveText(/^Tout est enregistré · à \d{1,2}:\d{2}$/, { timeout: 20_000 });
    await page.reload();
    await expect(page.getByLabel("Pied de page (sur toutes les pages)")).toHaveValue("Atelier fictif — pied de page");
  });

  test("« Catalogue des prestations » : la ligne ouverte dit « ✓ Enregistré » ; « Archiver… » est au menu « ⋯ »", async ({ page }) => {
    const setup = await agency();
    await enter(page, setup.owner!, SIZES[0]);
    await page.goto("/devis/catalogue");
    await page.getByRole("button", { name: "Modifier « Coordination du jour J »" }).click();
    const category = page.getByRole("group", { name: "Modifier « Coordination du jour J »" }).getByLabel("Catégorie");
    await category.fill("Coordination");
    await category.press("Tab");
    await expect(page.getByRole("group", { name: "Modifier « Coordination du jour J »" }).getByText("✓ Enregistré")).toBeVisible();
    await expect(page.getByRole("button", { name: "Archiver « Coordination du jour J »" })).toHaveCount(0);
    await page.getByLabel("Autres actions pour « Coordination du jour J »").click();
    await expect(page.getByRole("button", { name: "Archiver…" })).toBeVisible();
    await expectNoAxeViolation(page);
  });

  test("« Modèles de devis » : renommer s'ouvre dans sa fenêtre", async ({ page }) => {
    const setup = await agency();
    await enter(page, setup.owner!, SIZES[0]);
    await page.goto("/devis/modeles");
    await page.getByRole("button", { name: "Ajouter le modèle de départ" }).click();
    const row = page.getByRole("list", { name: "Modèles de devis" }).getByRole("listitem").first();
    await row.getByRole("button", { name: /^Renommer le modèle/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Nom du modèle").fill("Mariage intime");
    await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("heading", { name: "Mariage intime" })).toBeVisible();
    await expectNoAxeViolation(page);
  });
});

test.describe("UX-09 — Troisième vague : les droits (lot 74j, critère 5, SEC-12, SEC-13)", () => {
  test("une collègue lit « Adresse d'envoi », « qui envoie » et la marque des e-mails, sans commande, et lit « Seule la titulaire la change »", async ({ page }) => {
    const setup = await agency(["owner", "member"]);
    await enter(page, setup.member!, SIZES[1]);
    await page.goto("/parametres/adresse-envoi");
    await expect(page.locator(".settings-header-scope")).toContainText("Seule la titulaire la change");
    await expect(page.getByText(/@envoi\./).first()).toBeVisible();
    await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Enregistrement de la page" })).toHaveCount(0);
    await expectNoAxeViolation(page);
    await page.goto("/parametres/emails");
    for (const radio of await page.getByRole("radio").all()) await expect(radio).toBeDisabled();
    await expect(page.getByText("Seule la titulaire la change")).toBeVisible();
    await page.goto("/parametres/emails/marque");
    await expect(page.locator(".settings-header-scope")).toContainText("Seule la titulaire la change");
    await expect(page.getByRole("region", { name: "Enregistrement de la page" })).toHaveCount(0);
    await expectNoAxeViolation(page);
  });

  test("abus — un réglage de A ne se voit pas dans B", async ({ page, browser }) => {
    const a = await agency();
    const b = await agency();
    await enter(page, a.owner!, SIZES[0]);
    await page.goto("/parametres/relances");
    const quoteDays = page.getByLabel("Relancer un devis envoyé après (jours)");
    await quoteDays.fill("17");
    await quoteDays.press("Tab");
    await expect(page.getByText("✓ Enregistré")).toBeVisible();
    // B dans son propre navigateur : une réponse tardive de A ne renouvelle pas sa session par-dessus.
    const other = await otherBrowser(browser);
    await enter(other, b.owner!, SIZES[0]);
    await other.goto("/parametres/relances");
    await expect(other.getByLabel("Relancer un devis envoyé après (jours)")).not.toHaveValue("17");
    // Un modèle de A, ouvert par son adresse depuis B : introuvable, sans rien en dire.
    const response = await other.goto(a.sub.contract!);
    expect(response?.status()).toBe(404);
    await expect(other.getByText("Contrat de prestation — mariage (à adapter)")).toHaveCount(0);
  });

  test("une rubrique d'un module non souscrit n'est pas servie", async ({ page }) => {
    const setup = await agency(["owner"], ["events"]);
    await enter(page, setup.owner!, SIZES[0]);
    await page.goto("/devis/relances");
    await expect(page.getByText("Le module Devis n'est pas disponible pour votre organisation.")).toBeVisible();
    await expect(page.getByRole("form", { name: "Réglages des relances" })).toHaveCount(0);
    await page.goto("/rendez-vous/reglages");
    await expect(page.getByText("Le module Rendez-vous n'est pas activé pour votre organisation.")).toBeVisible();
    await expect(page.getByRole("form", { name: "Page de réservation" })).toHaveCount(0);
  });
});
