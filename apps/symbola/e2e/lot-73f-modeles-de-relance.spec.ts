// Lot 73f (PRE-02, HUB-21 ; spécification du lot 73, § 5.6, critères 1 à 5 ; P10, P11) — les modèles de relance :
// « Relance d'un contrat » et « Relance d'un devis » dans Paramètres › Modèles de messages, dès la première
// visite ; modifiés (une variable inconnue refusée), ils remplissent aussitôt la fenêtre « Relancer… » ; une
// variable sans valeur y est dite, le message reste copiable ; « Revenir au texte de départ ». À 1 440 et
// 375 px ; axe-core sur la liste, le modèle et la fenêtre. Rien ne part de Symbola. Données fictives.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { expect, test, type Page } from "@playwright/test";
import { addDefaultVendorSlots, addVendorCandidate, createProspect, createProspectSource, listEventVendorSlots, updateVendorCandidate } from "../modules/events/service";
import { createVendor } from "../modules/vendors/service";
import { readyOrganization, signIn } from "./helpers";

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
}

async function wedding() {
  const { sql, db } = createAppConnection();
  try {
    const organizationId = (await readyOrganization(db, `Atelier ${randomUUID()}`)).id;
    const email = `planner-73f-${randomUUID()}@symbola.test`;
    const owner = await createUser(db, { organizationId, email, password: "mot-de-passe-lot-73f", role: "owner" });
    await addDefaultVendorSlots(organizationId, ["Traiteur", "Fleuriste"]);
    const source = await createProspectSource(organizationId, "Salon");
    const event = await createProspect({ organizationId, createdByUserId: owner.id, prospectSourceId: source.id, clients: [{ firstName: "Léa", lastName: "Martin" }, { firstName: "Maxime", lastName: "Dubois" }], eventDate: "2027-06-12" });
    const slots = await listEventVendorSlots(organizationId, event.id);
    const slot = (label: string) => slots.find((entry) => entry.label === label)!;
    const haddad = (await createVendor(organizationId, { name: "Maison Haddad", contactName: "Karim Haddad", email: `contact-${randomUUID()}@maison-haddad.example` })).vendor;
    const caterer = await addVendorCandidate({ organizationId, eventId: event.id, vendorSlotId: slot("Traiteur").id, vendorName: "Maison Haddad", vendorId: haddad.id });
    await updateVendorCandidate({ organizationId, candidateId: caterer.id, status: "retained", changedByUserId: owner.id });
    // Une fiche sans contact : {{prénom}} reste sans valeur (critère 4).
    const lune = (await createVendor(organizationId, { name: "Fleurs de Lune" })).vendor;
    const florist = await addVendorCandidate({ organizationId, eventId: event.id, vendorSlotId: slot("Fleuriste").id, vendorName: "Fleurs de Lune", vendorId: lune.id });
    await updateVendorCandidate({ organizationId, candidateId: florist.id, status: "retained", changedByUserId: owner.id });
    return { email, eventId: event.id };
  } finally {
    await sql.end();
  }
}

const row = (page: Page, slot: string) =>
  page.getByRole("region", { name: "Budget et prestataires, par poste" }).getByRole("row").filter({ has: page.getByRole("rowheader").getByRole("button", { name: slot, exact: true }) });

async function openReminder(page: Page, eventId: string, slot: string, vendor: string) {
  await page.goto(`/events/${eventId}?onglet=budget`);
  await row(page, slot).getByRole("button", { name: `Relancer… — ${vendor}` }).click();
  const dialog = page.getByRole("dialog", { name: `Relancer ${vendor}` });
  await expect(dialog).toBeVisible();
  return dialog;
}

test.describe("PRE-02, HUB-21 — Les modèles de relance (lot 73f, P10)", () => {
  test("critères 1, 2, 4 et 5 : les deux relances dans les modèles, modifiées puis lues par « Relancer… », remises au texte de départ", async ({ page }) => {
    test.setTimeout(180_000);
    const setup = await wedding();
    await signIn(page, setup.email);

    // Critère 1 : dès la première visite, dans la langue de l'écran.
    await page.goto("/parametres/messages");
    const list = page.getByRole("list", { name: "Modèles de messages" });
    await expect(list.getByRole("link", { name: "Relance d'un contrat" })).toBeVisible();
    await expect(list.getByRole("link", { name: "Relance d'un devis" })).toBeVisible();
    await expectNoAxeViolation(page);
    await expectNoHorizontalScroll(page);

    // Le modèle : ses variables à lui, ni type d'évènement ni « Dupliquer ».
    await list.getByRole("link", { name: "Relance d'un contrat" }).click();
    await expect(page.getByRole("heading", { name: "Relance d'un contrat", level: 1 })).toBeVisible();
    await expect(page.getByText("Ce modèle sert à la fenêtre « Relancer… » d'un prestataire")).toBeVisible();
    await expect(page.getByText("{{prestataire}}", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Type d'évènement")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Dupliquer le modèle" })).toHaveCount(0);
    const form = page.getByRole("form", { name: "Modifier « Relance d'un contrat »" });

    // Critère 4 : une variable inconnue est refusée à l'enregistrement.
    await form.getByLabel("Texte").fill("Bonjour {{prénom}}, rendez-vous au {{lieu}}.");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(form.getByRole("alert")).toContainText("Variable inconnue : {{lieu}}.");

    // Critères 2 et 3 : renommé et réécrit, il reste la relance d'un contrat.
    await form.getByLabel("Nom du modèle").fill("Contrat à relancer");
    await form.getByLabel("Objet").fill("Où en est le contrat ? — {{clients}}");
    await form.getByLabel("Texte").fill("Bonjour {{prénom}},\n\nLe contrat de {{prestataire}} pour « {{poste}} », s'il vous plaît.\n\n{{organisation}}");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    // Renommé, le formulaire prend le nouveau nom.
    await expect(page.getByRole("form", { name: "Modifier « Contrat à relancer »" }).getByRole("status")).toContainText("Enregistré : version 2.");
    await expectNoAxeViolation(page);
    await expectNoHorizontalScroll(page);

    // Critère 2 : la fenêtre « Relancer… » montre aussitôt ce texte, rempli.
    const dialog = await openReminder(page, setup.eventId, "Traiteur", "Maison Haddad");
    const message = dialog.getByLabel("Message, prêt à copier");
    await expect(message).toHaveValue(/^Où en est le contrat \? — Léa & Maxime\n\nBonjour Karim Haddad,\n\nLe contrat de Maison Haddad pour « Traiteur », s'il vous plaît\./, { timeout: 15_000 });
    // Critère 5 (P11) : la fenêtre ne fait que préparer.
    await expect(dialog.getByText("Symbola n'envoie rien : vous écrivez ou appelez vous-même.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^Envoyer/ })).toHaveCount(0);
    await expectNoAxeViolation(page);
    await dialog.getByRole("button", { name: "Annuler" }).click();

    // Critère 4 : sans contact sur la fiche, la variable est dite ; le message reste copiable.
    const noContact = await openReminder(page, setup.eventId, "Fleuriste", "Fleurs de Lune");
    await expect(noContact.getByLabel("Message, prêt à copier")).toHaveValue(/Bonjour \{\{prénom\}\},/, { timeout: 15_000 });
    await expect(noContact.getByText("À compléter dans le message avant de l'envoyer : {{prénom}}.")).toBeVisible();
    await expect(noContact.getByRole("button", { name: "Copier le message" })).toBeEnabled();
    await expectNoAxeViolation(page);
    await noContact.getByRole("button", { name: "Annuler" }).click();

    // « Revenir au texte de départ » : une version de plus, avec le texte du fichier de départ.
    await page.goto("/parametres/messages");
    await page.getByRole("list", { name: "Modèles de messages" }).getByRole("link", { name: "Contrat à relancer" }).click();
    await page.getByRole("button", { name: "Revenir au texte de départ" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Texte de départ remis" })).toBeVisible();
    await expect(page.getByRole("form", { name: "Modifier « Contrat à relancer »" }).getByLabel("Texte")).toHaveValue(/Nous n'avons pas encore reçu le contrat signé de \{\{prestataire\}\}/);
    await expect(page.getByText("Tous les évènements · Français · version 3")).toBeVisible();
  });
});
