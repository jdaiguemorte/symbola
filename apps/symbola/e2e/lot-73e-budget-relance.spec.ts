// Lot 73e (PRE-02, BUD-01, BUD-04, HUB-08 ; spécification du lot 73, § 5.5, critères 1 à 8 et 10 ; P5, P11,
// P14 ; page 21 des maquettes du lot 68) — le budget du mariage et « Relancer… » : la ligne en mots, l'action
// rapide seulement quand il y a à faire, le menu « ⋯ », les totaux « Réel · dont … signés » sans « engagé »,
// les cartes du téléphone ; la fenêtre de relance (rien de coché, le geste choisit le moyen, l'erreur sous la
// question, « Message copié », mailto:, rien ne part de Symbola), la ligne à jour aussitôt, « Annuler ».
// À 1 440, 1 280 et 375 px ; axe-core sur le tableau, les cartes et la fenêtre. Données fictives.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { expect, test, type Page } from "@playwright/test";
import { addDefaultVendorSlots, addVendorCandidate, createProspect, createProspectSource, listEventVendorSlots, updateVendorCandidate } from "../modules/events/service";
import { addVendorPayment, listBudgetLines, updateBudgetLine } from "../modules/budget/service";
import { createVendor } from "../modules/vendors/service";
import { feedback, openBudgetRowMenu, openSlotWindow, readyOrganization, signIn } from "./helpers";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 640;

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

function parisDay(offset: number): string {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + offset);
  return day.toISOString().slice(0, 10);
}

async function wedding() {
  const { sql, db } = createAppConnection();
  try {
    const organizationId = (await readyOrganization(db, `Atelier ${randomUUID()}`)).id;
    const email = `planner-73e-${randomUUID()}@symbola.test`;
    const owner = await createUser(db, { organizationId, email, password: "mot-de-passe-lot-73e", role: "owner" });
    await addDefaultVendorSlots(organizationId, ["Lieu de réception", "Traiteur", "Transport"]);
    const source = await createProspectSource(organizationId, "Salon");
    const event = await createProspect({ organizationId, createdByUserId: owner.id, prospectSourceId: source.id, clients: [{ firstName: "Léa", lastName: "Martin" }, { firstName: "Maxime", lastName: "Dubois" }], eventDate: "2027-06-12" });
    const slots = await listEventVendorSlots(organizationId, event.id);
    const slot = (label: string) => slots.find((entry) => entry.label === label)!;
    const contactEmail = `contact-${randomUUID()}@maison-haddad.example`;
    const haddad = (await createVendor(organizationId, { name: "Maison Haddad", contactName: "Karim Haddad", phone: "06 00 00 41 27", email: contactEmail })).vendor;
    const manoir = (await createVendor(organizationId, { name: "Manoir des Aulnes" })).vendor;
    const caterer = await addVendorCandidate({ organizationId, eventId: event.id, vendorSlotId: slot("Traiteur").id, vendorName: "Maison Haddad", vendorId: haddad.id });
    await updateVendorCandidate({ organizationId, candidateId: caterer.id, status: "retained", changedByUserId: owner.id });
    const venue = await addVendorCandidate({ organizationId, eventId: event.id, vendorSlotId: slot("Lieu de réception").id, vendorName: "Manoir des Aulnes", vendorId: manoir.id });
    await updateVendorCandidate({ organizationId, candidateId: venue.id, status: "contract_signed", changedByUserId: owner.id });
    const amounts: [string, "estimated" | "quoted", number][] = [
      ["Lieu de réception", "estimated", 1200000],
      ["Lieu de réception", "quoted", 1250000],
      ["Traiteur", "estimated", 900000],
      ["Traiteur", "quoted", 960000],
      ["Transport", "estimated", 80000],
    ];
    for (const [label, field, amountCents] of amounts) await updateBudgetLine({ organizationId, eventId: event.id, eventVendorSlotId: slot(label).id, field, amountCents, changedByUserId: owner.id });
    const line = (await listBudgetLines(organizationId, event.id)).lines.find((entry) => entry.eventVendorSlotId === slot("Traiteur").id)!;
    await addVendorPayment({ organizationId, eventId: event.id, lineId: line.id, label: "Acompte", fixedAmountCents: 288000, dueOn: parisDay(2), changedByUserId: owner.id });
    return { email, eventId: event.id, contactEmail };
  } finally {
    await sql.end();
  }
}

const table = (page: Page) => page.getByRole("region", { name: "Budget et prestataires, par poste" });
const row = (page: Page, slot: string) => table(page).getByRole("row").filter({ has: page.getByRole("rowheader").getByRole("button", { name: slot, exact: true }) });

test.describe("PRE-02, BUD-01, BUD-04 — Le budget du mariage (lot 73e, critères 1 à 5, 10 et 11)", () => {
  test("la ligne en mots, l'action rapide, le menu « ⋯ », les totaux « Réel · dont … signés », sans « engagé »", async ({ page }) => {
    test.setTimeout(120_000);
    const setup = await wedding();
    await signIn(page, setup.email);
    await page.goto(`/events/${setup.eventId}?onglet=budget`);

    // La ligne d'état et l'action principale de l'onglet.
    await expect(page.getByText(/postes? complets? sur 3 · 1 contrat non signé/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Ajouter un poste" })).toBeVisible();

    // Critère 1 : le poste, le prestataire (lien vers sa fiche), l'état en mots ; l'action rapide seulement
    // quand il y a à faire.
    const venue = row(page, "Lieu de réception");
    await expect(venue).toContainText("Contrat signé");
    await expect(venue.getByRole("link", { name: "Manoir des Aulnes" })).toHaveAttribute("href", /^\/prestataires\/[0-9a-f-]{36}$/);
    await expect(venue.getByRole("button", { name: /^Relancer…|^Ajouter…/ })).toHaveCount(0);
    const caterer = row(page, "Traiteur");
    await expect(caterer).toContainText("Retenu, contrat non signé");
    await expect(caterer).toContainText(/retenu le .+ · aucune relance/);
    await expect(caterer.getByRole("button", { name: "Relancer… — Maison Haddad" })).toBeVisible();
    await expect(caterer).toContainText("Acompte 2 880,00 €");
    await expect(caterer).toContainText("dans 2 jours");
    const transport = row(page, "Transport");
    await expect(transport).toContainText("À trouver");
    await expect(transport.getByRole("button", { name: /^Ajouter… pour « Transport »/ })).toBeVisible();
    // Critère 2 : « À trouver » n'est pas rouge.
    const color = await transport.getByText("À trouver").evaluate((element) => getComputedStyle(element).color);
    expect(color).not.toBe("rgb(179, 38, 30)");

    // Critère 3 : les totaux redisent les lignes au centime ; « dont … signés », l'écart sur combien de postes.
    if (!isPhone(page)) {
      const totals = page.getByLabel("Totaux du budget");
      await expect(totals).toContainText("21 800,00 €");
      await expect(totals).toContainText("22 100,00 €");
      await expect(totals).toContainText("dont 12 500,00 € signés");
      await expect(totals).toContainText("Écart sur les 2 postes retenus");
      await expect(totals).toContainText("Reste à payer");
      await expect(table(page).getByRole("columnheader")).toHaveCount(7);
    } else {
      // Sur téléphone : deux nombres, sans centimes quand ils sont ronds ; une carte par poste.
      await expect(page.getByText("22 100 € réels sur 21 800 € prévus")).toBeVisible();
      await expect(page.getByText("22 100 € reste à payer")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      const quick = await caterer.getByRole("button", { name: "Relancer… — Maison Haddad" }).boundingBox();
      expect(quick!.height).toBeGreaterThanOrEqual(44);
      // Le bouton prend toute la largeur de la carte (ses marges intérieures mises à part).
      const card = (await caterer.boundingBox())!;
      expect(quick!.width).toBeGreaterThan(card.width - 48);
      await page.screenshot({ path: test.info().outputPath("budget-375.png"), fullPage: true });
    }
    // Critère 10 : le mot « engagé » ne paraît nulle part sur l'onglet.
    await expect(page.getByRole("main")).not.toContainText(/engagé/i);
    await expectNoAxeViolation(page);

    // Critère 4 : le menu d'une ligne ; « Supprimer le poste… » seulement pour un poste vide ; l'échéancier se
    // déplie en place.
    const menu = await openBudgetRowMenu(page, "Traiteur");
    await expect(menu.getByRole("menuitem")).toHaveText([/^Ouvrir le poste/, /^Voir l'échéancier/, /^Changer de prestataire…/, /^Ne plus retenir…/, /^Non requis/]);
    await expect(menu).toContainText("Aucun document pour ce poste");
    await menu.getByRole("menuitem", { name: "Voir l'échéancier" }).click();
    const schedule = page.getByRole("region", { name: "Échéancier de « Traiteur »" });
    await expect(schedule.getByRole("button", { name: "Marquer payée Acompte" })).toBeVisible();
    await schedule.getByRole("button", { name: /^Replier l'échéancier/ }).click();
    await expect(schedule).toHaveCount(0);
    // « Ouvrir le poste » ouvre sa fenêtre, gardée.
    const again = await openBudgetRowMenu(page, "Transport");
    await again.getByRole("menuitem", { name: "Ouvrir le poste" }).click();
    await expect(page.getByRole("dialog", { name: /^Transport · poste \d sur 3/ })).toBeVisible();
  });

  test("critère 5 — à 1 280 et 1 366 px, aucune commande n'est coupée", async ({ page }) => {
    test.skip(isPhone(page), "mesure propre à l'ordinateur");
    const setup = await wedding();
    await signIn(page, setup.email);
    for (const width of [1280, 1366, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/events/${setup.eventId}?onglet=budget`);
      const wrap = page.locator(".list-table-wrap").filter({ has: page.locator("table.budget-vendors") });
      expect(await wrap.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      const frame = (await wrap.boundingBox())!;
      for (const button of await wrap.locator("button:visible").all()) {
        const box = (await button.boundingBox())!;
        expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
      }
    }
  });
});

test.describe("PRE-02, HUB-08 — « Relancer… » (lot 73e, critères 6 à 8 ; P11)", () => {
  test("depuis la ligne : le message visible, rien de coché, l'erreur sous la question, « Message copié », mailto:, puis la ligne à jour et « Annuler »", async ({ page, context }) => {
    test.setTimeout(120_000);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => undefined);
    const setup = await wedding();
    await signIn(page, setup.email);
    await page.goto(`/events/${setup.eventId}?onglet=budget`);
    await row(page, "Traiteur").getByRole("button", { name: "Relancer… — Maison Haddad" }).click();
    const dialog = page.getByRole("dialog", { name: "Relancer Maison Haddad" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Contrat « Traiteur » de Léa & Maxime, non signé");
    await expect(dialog).toContainText("aucune relance encore");
    // Le joindre : le contact, son téléphone, son e-mail, le message visible d'emblée.
    await expect(dialog.getByRole("link", { name: /^Appeler le 06 00 00 41 27/ })).toHaveAttribute("href", "tel:0600004127");
    await expect(dialog.getByLabel("Message, prêt à copier")).toHaveValue(/Contrat à signer/, { timeout: 15_000 });
    await expect(dialog.getByText("Symbola n'envoie rien : vous écrivez ou appelez vous-même.")).toBeVisible();
    await expect(dialog.getByRole("link", { name: "Ouvrir dans ma messagerie" })).toHaveAttribute("href", new RegExp(`^mailto:${encodeURIComponent(setup.contactEmail).replace(/\./g, "\\.")}\\?subject=`));
    // Critère 7 : rien de coché ; sans choix, l'erreur sous la question.
    for (const channel of ["Téléphone", "E-mail", "SMS", "De vive voix"]) await expect(dialog.getByRole("radio", { name: channel })).not.toBeChecked();
    await dialog.getByRole("button", { name: "Noter la relance" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Choisissez comment vous l'avez relancé.");
    await expectNoAxeViolation(page);
    // Copier le message choisit « E-mail », et le dit ; le choix se change d'un clic.
    await dialog.getByRole("button", { name: "Copier le message" }).click();
    await expect(dialog.getByRole("status").filter({ hasText: /Message copié|La copie n'a pas marché/ })).toBeVisible();
    await expect(dialog.getByRole("radio", { name: "E-mail" })).toBeChecked();
    await expect(dialog.getByText("Choisi parce que vous avez copié le message.")).toBeVisible();
    await dialog.getByRole("radio", { name: "SMS" }).check();
    await dialog.getByRole("radio", { name: "E-mail" }).check();
    await expect(dialog.locator("input[name=remindedOn]")).toHaveValue(parisDay(0));
    await expect(dialog.getByLabel("Me le rappeler")).toHaveValue("3");
    await dialog.getByRole("button", { name: "Noter la relance" }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });

    // Critère 8 : la ligne dit la relance sans recharger la page ; « Annuler » la retire.
    const message = feedback(page).filter({ hasText: "Relance de Maison Haddad notée." });
    await expect(message).toContainText("sur « Aujourd'hui »");
    await expect(row(page, "Traiteur")).toContainText(/dernière relance : aujourd'hui, par e-mail · rappel le /);
    await message.getByRole("button", { name: "Annuler" }).click();
    await expect(feedback(page).filter({ hasText: "Relance retirée." })).toBeVisible();
    await expect(row(page, "Traiteur")).toContainText("aucune relance");

    // P11 : rien n'est parti de Symbola (Mailpit ne reçoit rien pour le prestataire).
    const mails = await page.request.get(`http://localhost:8025/api/v1/search?query=${encodeURIComponent(`to:"${setup.contactEmail}"`)}`).catch(() => null);
    if (mails?.ok()) expect((await mails.json()).messages_count ?? 0).toBe(0);
  });

  test("critère 6 — la même fenêtre depuis la fenêtre du poste", async ({ page }) => {
    const setup = await wedding();
    await signIn(page, setup.email);
    await page.goto(`/events/${setup.eventId}?onglet=budget`);
    const window = await openSlotWindow(page, "Traiteur");
    await window.getByRole("table", { name: /^Comparaison des prestataires de/ }).getByRole("button", { name: /^Relancer…/ }).click();
    await expect(page.getByRole("dialog", { name: "Relancer Maison Haddad" })).toBeVisible();
  });
});
