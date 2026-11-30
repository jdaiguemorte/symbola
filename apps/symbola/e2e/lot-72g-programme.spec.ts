// Lot 72g (CHR-06, CHR-07, UX-05, UX-07, UX-13 ; spécification du lot 72, § 5.7 ; page 17 des maquettes du
// lot 68) — l'onglet « Programme » à 1 440 et à 375 px (projets « desktop » et « mobile-375 »), navigateur
// réglé en anglais (en-US) pour le critère 4 : deux commandes et un menu en tête, l'ajout à la fin d'une
// journée, la ligne ouverte en place, « Retirer » qui s'annule, les heures « 17 h 30 », « À vérifier : »
// sans bloquer, et « Décaler tout le programme… » qui s'annule. axe-core à chaque étape.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { expect as baseExpect, test, type Page } from "@playwright/test";
import { createUser, setUserLanguage } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { addKeyMoment, addProgramItem, createProspect } from "../modules/events/service";
import { readyOrganization, signIn } from "./helpers";

const expect = baseExpect.configure({ timeout: 20_000 });

// Critère 4 : un navigateur réglé en anglais ; Symbola reste dans la langue de la planner (le français).
test.use({ locale: "en-US" });

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

async function expectNoSideScroll(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) >= 640) return;
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

const line = (startTime: string, label: string, extra: Partial<Parameters<typeof addProgramItem>[2]> = {}) => ({ startTime, label, vendorSlotIds: [], freeParticipants: [], ...extra });

async function wedding(page: Page): Promise<string> {
  const email = `planner-72g-${randomUUID()}@symbola.test`;
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org 72g ${randomUUID()}`);
    const user = await createUser(db, { organizationId: organization.id, email, role: "owner" });
    // La langue choisie dans Symbola, pas celle du navigateur (J8).
    await setUserLanguage(db, user.id, "fr");
    const event = await createProspect({ organizationId: organization.id, createdByUserId: user.id, prospectSourceId: null, clients: [{ firstName: "Léa", lastName: "Martin" }, { firstName: "Maxime", lastName: "Roux" }], eventDate: "2027-06-12" });
    const eve = await addKeyMoment(organization.id, event.id, { name: "Veille", date: "2027-06-11" });
    const day = await addKeyMoment(organization.id, event.id, { name: "Jour J", date: "2027-06-12" });
    await addProgramItem(organization.id, event.id, line("19:00", "Soirée de la veille", { endTime: "23:00", location: "Manoir des Aulnes", keyMomentId: eve.id }));
    await addProgramItem(organization.id, event.id, line("16:15", "Vin d'honneur", { endTime: "17:30", location: "Terrasse", keyMomentId: day.id }));
    await addProgramItem(organization.id, event.id, line("18:45", "Photos de groupe", { endTime: "19:15", location: "Jardin", keyMomentId: day.id }));
    // Le navigateur reste en anglais ; Symbola, dans la langue choisie (le français), dès la page de connexion.
    await page.context().addCookies([{ name: "symbola_locale", value: "fr", domain: "localhost", path: "/", sameSite: "Lax" }]);
    await signIn(page, email);
    await expect.poll(() => page.evaluate(() => navigator.language)).toBe("en-US");
    return event.id;
  } finally {
    await sql.end();
  }
}

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 768;

async function openProgramMenu(page: Page) {
  await page.getByRole("button", { name: "Autres actions du programme" }).click();
  await expect(page.getByRole("menu", { name: "Autres actions du programme" })).toBeVisible();
}

test("CHR-06 — en tête deux commandes et un menu ; l'ajout à la fin d'une journée, les heures « 17 h 30 », « À vérifier : » sans bloquer", async ({ page }) => {
  test.setTimeout(120_000);
  const eventId = await wedding(page);
  await page.goto(`/events/${eventId}?onglet=programme`);

  // Critère 1 : le titre, sa ligne de faits, « Ajouter un moment » (collé en bas sur téléphone), « Partager… » et le menu.
  await expect(page.getByRole("heading", { name: "Programme", exact: true })).toBeVisible();
  await expect(page.getByText("2 journées · 3 moments")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ajouter un moment", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Partager…" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Veille · vendredi 11 juin 2027 · 1 moment" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jour J · samedi 12 juin 2027 · 2 moments" })).toBeVisible();
  await expectNoAxeViolation(page);
  await expectNoSideScroll(page);

  // Aucune fonction d'avant ne manque : import, PDF des deux versions, agenda, décalage, versions, réglages.
  await openProgramMenu(page);
  const menu = page.getByRole("menu", { name: "Autres actions du programme" });
  for (const name of ["Importer un PDF ou un tableur", "Télécharger le PDF", "Ajouter à mon agenda", "Décaler tout le programme…", "Versions partagées", "Modèles de programme…"]) {
    await expect(menu.getByRole("menuitem", { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) })).toBeVisible();
  }
  // « Partir d'un modèle » : seulement quand le programme est vide.
  await expect(menu.getByRole("menuitem", { name: /Partir d'un modèle/ })).toHaveCount(0);
  await expectNoAxeViolation(page);
  await menu.getByRole("menuitem", { name: /^Télécharger le PDF/ }).click();
  const pdf = page.getByRole("dialog", { name: "Télécharger le PDF du programme" });
  await expect(pdf.getByRole("link", { name: "Version des mariés" })).toHaveAttribute("href", `/events/${eventId}/programme/pdf?variant=couple`);
  await expect(pdf.getByRole("link", { name: "Version de l'équipe" })).toHaveAttribute("href", `/events/${eventId}/programme/pdf?variant=vendors`);
  await pdf.getByRole("button", { name: "Fermer" }).click();

  // « Partager… » ouvre la fenêtre de diffusion (lot 71e), qui partage la version 1.
  await page.getByRole("button", { name: "Partager…" }).click();
  const share = page.getByRole("dialog", { name: "Partager le programme" });
  await expect(share.getByRole("button", { name: "Partager la version 1" })).toBeVisible();
  await expectNoAxeViolation(page);
  await share.getByRole("button", { name: "Fermer" }).click();

  // Critère 2 : « Ajouter un moment au jour J » ouvre la nouvelle ligne à la fin du jour J, dans l'écran.
  const day = page.getByRole("region", { name: "Jour J · samedi 12 juin 2027 · 2 moments" });
  await day.getByRole("button", { name: "Ajouter un moment au jour J" }).click();
  const open = page.getByRole("group", { name: "Modifier la ligne Nouveau moment" });
  await expect(open).toBeVisible();
  await expect(open).toBeInViewport();
  if (!isPhone(page)) {
    // La ligne s'ouvre dans sa journée, après « Photos de groupe ».
    await expect(day.getByRole("group", { name: "Modifier la ligne Nouveau moment" })).toBeVisible();
    const rows = day.getByRole("row");
    await expect(rows.last()).toContainText("Début");
  }

  // Critère 4 : « 17:30 » saisi s'écrit « 17 h 30 » ; « 18h » s'écrit « 18 h » ; la durée se calcule.
  await open.getByRole("textbox", { name: "Début", exact: true }).fill("17:30");
  await open.getByLabel("Fin", { exact: true }).fill("18h");
  await open.getByLabel("Moment", { exact: true }).fill("Photos de groupe");
  await expect(open.getByRole("textbox", { name: "Début", exact: true })).toHaveValue("17 h 30");
  await expect(open.getByLabel("Fin", { exact: true })).toHaveValue("18 h");
  await expect(open.getByLabel("Durée", { exact: true })).toHaveValue("30 min");

  // Critère 5 : un moment au même nom à moins de deux heures se dit « À vérifier : », sans bloquer.
  await expect(open.getByText("À vérifier : un moment « Photos de groupe » existe déjà à 18 h 45.")).toBeVisible();
  await expectNoAxeViolation(page);
  // Une heure illisible se dit sous le champ.
  await open.getByRole("textbox", { name: "Début", exact: true }).fill("25h");
  await open.getByLabel("Moment", { exact: true }).focus();
  await expect(open.getByText("Écrivez l'heure, par exemple 17 h 30 ou 17:30.")).toBeVisible();
  await open.getByRole("textbox", { name: "Début", exact: true }).fill("1730");
  await open.getByLabel("Moment", { exact: true }).focus();
  await expect(open.getByRole("textbox", { name: "Début", exact: true })).toHaveValue("17 h 30");
  await expect(open.getByText("Écrivez l'heure")).toHaveCount(0);

  await page.getByRole("button", { name: "Enregistrer le programme" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Programme enregistré" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Jour J · samedi 12 juin 2027 · 3 moments" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "17 h 30 – 18 h" })).toHaveCount(1);
  await expect(page.getByText("2 journées · 4 moments")).toBeVisible();

  // La veille : son propre « Ajouter un moment à la veille ».
  await page.getByRole("button", { name: "Ajouter un moment à la veille" }).click();
  await expect(page.getByRole("region", { name: /^Veille/ }).getByRole("group", { name: "Modifier la ligne Nouveau moment" })).toBeVisible();
  if (isPhone(page)) {
    // Sur téléphone, la ligne ouverte prend l'écran ; « ← Programme » la referme.
    await page.getByRole("button", { name: "Programme", exact: true }).click();
  } else {
    await page.getByRole("button", { name: "Fermer la ligne" }).click();
  }
  await expectNoSideScroll(page);
});

test("CHR-06, UX-07 — « Retirer » s'annule dix secondes, ligne enregistrée ou non (critère 3)", async ({ page }) => {
  test.setTimeout(120_000);
  const eventId = await wedding(page);
  await page.goto(`/events/${eventId}?onglet=programme`);

  // Une ligne enregistrée : retirée aussitôt, « Annuler » la rend.
  await page.getByLabel("Autres actions pour « Vin d'honneur »").click();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(page.getByText("« Vin d'honneur » est retiré du programme.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Modifier la ligne Vin d'honneur" })).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.getByRole("button", { name: "Modifier la ligne Vin d'honneur" })).toBeVisible();

  // Une ligne pas encore enregistrée : retirée, puis rendue avec sa saisie.
  await page.getByRole("button", { name: "Ajouter un moment au jour J" }).click();
  const open = page.getByRole("group", { name: "Modifier la ligne Nouveau moment" });
  await open.getByRole("textbox", { name: "Début", exact: true }).fill("20:00");
  await open.getByLabel("Moment", { exact: true }).fill("Dîner");
  await (isPhone(page) ? page.getByRole("button", { name: "Programme", exact: true }) : open.getByRole("button", { name: "Fermer la ligne" })).click();
  await page.getByLabel("Autres actions pour « Dîner »").click();
  await page.getByRole("button", { name: "Retirer", exact: true }).click();
  await expect(page.getByText("« Dîner » est retiré du programme.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Modifier la ligne Dîner" })).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.getByRole("button", { name: "Modifier la ligne Dîner" })).toBeVisible();
  await expect(page.getByText("1 moment modifié, pas encore enregistré.")).toBeVisible();

  // « Dupliquer » ouvre une copie dans la même journée.
  await page.getByLabel("Autres actions pour « Photos de groupe »").click();
  await page.getByRole("button", { name: "Dupliquer", exact: true }).click();
  await expect(page.getByRole("group", { name: "Modifier la ligne Nouveau moment" }).getByLabel("Moment", { exact: true })).toHaveValue("Photos de groupe");
  // Le message de retour, passager, se pose au bas de l'écran : fermé avant le contrôle des cibles.
  const close = page.getByRole("button", { name: "Fermer le message" });
  if (await close.isVisible()) await close.click();
  await expectNoAxeViolation(page);
});

test("CHR-06 — « Décaler tout le programme… » décale une journée et s'annule (critère 6)", async ({ page }) => {
  test.setTimeout(120_000);
  const eventId = await wedding(page);
  await page.goto(`/events/${eventId}?onglet=programme`);

  await openProgramMenu(page);
  await page.getByRole("menuitem", { name: /^Décaler tout le programme…/ }).click();
  const dialog = page.getByRole("dialog", { name: "Décaler tout le programme" });
  await dialog.getByLabel("Journée").selectOption({ label: "Jour J · 2 moments" });
  await dialog.getByRole("radio", { name: "Retarder" }).check();
  await dialog.getByLabel("De combien").fill("30 min");
  const preview = dialog.getByRole("region", { name: "Aperçu des heures changées" });
  await expect(preview).toContainText("Vin d'honneur 16 h 15 – 17 h 30 → 16 h 45 – 18 h");
  await expect(preview).toContainText("Photos de groupe 18 h 45 – 19 h 15 → 19 h 15 – 19 h 45");
  await expectNoAxeViolation(page);
  await dialog.getByRole("button", { name: "Décaler 2 moments" }).click();

  await expect(page.getByText("Moments de « Jour J » décalés de 30 min.")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Vin d'honneur" })).toContainText("16 h 45 – 18 h");
  // La veille ne bouge pas.
  await expect(page.getByRole("row").filter({ hasText: "Soirée de la veille" })).toContainText("19 h – 23 h");
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.getByText("Décalage annulé : les moments ont repris leurs heures.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("row").filter({ hasText: "Vin d'honneur" })).toContainText("16 h 15 – 17 h 30");

  // Un décalage qui ferait passer minuit est refusé dans la fenêtre.
  await openProgramMenu(page);
  await page.getByRole("menuitem", { name: /^Décaler tout le programme…/ }).click();
  await dialog.getByLabel("Journée").selectOption({ label: "Veille · 1 moment" });
  await dialog.getByLabel("De combien").fill("6 h");
  await expect(dialog.getByText("Ce décalage ferait commencer un moment hors de la journée")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Décaler 1 moment" })).toBeDisabled();
});
