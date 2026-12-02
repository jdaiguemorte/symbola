// Lot 78 (HUB-14, EVT-01, EVT-02, UX-01, UX-06 ; recette du 01/12/2026, R03 à R05 ; ADR 0127) — à 1 440 et à
// 375 px (projets « desktop » et « mobile-375 »), axe-core sur chaque écran. R04 : « À compléter après la
// reprise » pose une question à la fois (Oui, Non, Plus tard ; touches A, B, C), enregistre sur place un
// contrat signé, une heure de fin et le nombre d'invités, garde les « Non » et finit par un récapitulatif ;
// l'en-tête n'ouvre aucune ligne par « · » ; le bandeau de visite attend. R03 : « Retour » à côté de « Lire le
// fichier », vers l'écran d'où l'on vient. R05 : la ligne de reprise de « Nouvel évènement » respire.
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import AxeBuilder from "./axe";
import { expect as baseExpect, test, type Page } from "@playwright/test";
import { createUser } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { eventVendorCandidates } from "@symbola/db/schema/events";
import { withOrganization } from "@symbola/db/with-organization";
import { setUnallocatedTotals } from "../modules/budget/service";
import { addEventVendorSlot, addProgramItem, addVendorCandidate, updateVendorCandidate } from "../modules/events/service";
import { markTakeoverStepImported, settleTakeoverStep } from "../modules/hub/service";
import { enterTakeoverEvent, type TakeoverActor } from "../lib/takeover/flow";
import { readyOrganization, signIn } from "./helpers";

const expect = baseExpect.configure({ timeout: 20_000 });

async function expectNoAxeViolation(page: Page) {
  // L'entrée d'une question est une courte transition : le contraste se mesure une fois le texte posé.
  await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState !== "running"));
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

type Setup = TakeoverActor & { takeoverId: string; eventId: string };

// « Nadège & Valentin », repris : un total « à répartir », deux contrats non signés, un moment sans heure de
// fin, ni tâches, ni lien, ni nombre d'invités.
async function nadegeValentin(page: Page): Promise<Setup> {
  const email = `planner-78-${randomUUID()}@symbola.test`;
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org 78 ${randomUUID()}`);
    const user = await createUser(db, { organizationId: organization.id, email, role: "owner" });
    const actor: TakeoverActor = { organizationId: organization.id, userId: user.id, viewer: { userId: user.id, role: "owner", allPlannersSeeAll: true } };
    const { takeoverId, eventId } = await enterTakeoverEvent(actor, { takeoverId: null, name: "", eventDate: "2028-06-03", clients: [{ firstName: "Nadège", lastName: "Martin" }, { firstName: "Valentin", lastName: "Morel" }] });
    for (const [label, vendorName] of [
      ["Fleuriste", "Fleurs & Co"],
      ["DJ", "DJ Max"],
    ] as const) {
      const slot = await addEventVendorSlot(organization.id, eventId, label);
      const candidate = await addVendorCandidate({ organizationId: organization.id, eventId, vendorSlotId: slot.id, vendorName });
      await updateVendorCandidate({ organizationId: organization.id, candidateId: candidate.id, status: "retained", changedByUserId: user.id });
      await withOrganization(db, organization.id, (tx) => tx.update(eventVendorCandidates).set({ takeoverContract: "unsigned" }).where(eq(eventVendorCandidates.id, candidate.id)));
    }
    await setUnallocatedTotals(organization.id, { eventId, committedCents: 420_000, paidCents: 0 });
    await addProgramItem(organization.id, eventId, { startTime: "18:00", label: "Vin d'honneur", vendorSlotIds: [], freeParticipants: [] });
    const base = { organizationId: organization.id, userId: user.id, takeoverId, viewer: actor.viewer };
    await settleTakeoverStep(db, { ...base, kind: "vendor_book", state: "no_file" });
    await settleTakeoverStep(db, { ...base, kind: "budget", state: "no_file" });
    await markTakeoverStepImported(db, { ...base, kind: "event_vendors", eventId });
    await settleTakeoverStep(db, { ...base, kind: "tasks", state: "no_file" });
    await markTakeoverStepImported(db, { ...base, kind: "program", eventId });
    await signIn(page, email);
    return { ...actor, takeoverId, eventId };
  } finally {
    await sql.end();
  }
}

const card = (page: Page) => page.getByRole("region", { name: "À compléter après la reprise" });
const question = (page: Page) => card(page).locator(".takeover-question-title");

test.describe("EVT-02 — « À compléter après la reprise », une question à la fois (lot 78c, R04)", () => {
  test.describe.configure({ timeout: 180_000 });

  test("Oui, Non, Plus tard s'enchaînent ; trois réponses s'enregistrent sur place ; les « Non » restent ; « Revenir sur ce point » rouvre", async ({ page }) => {
    const setup = await nadegeValentin(page);
    await page.goto(`/events/${setup.eventId}`);

    // L'en-tête (R04 a) : « Repris le … » au bout de la ligne de faits (l'en-tête tient en 200 px, lot 72d) ; le
    // point suit chaque fait, aucun n'en précède un : passée à la ligne, aucune ligne ne commence par « · ».
    await expect(page.locator(".object-header-facts .takeover-origin")).toContainText(/Repris le .+ · Voir la reprise/);
    const leadingDots = await page.locator(".object-header-facts span").evaluateAll((spans) => spans.filter((span) => !["none", "normal"].includes(getComputedStyle(span, "::before").content)).length);
    expect(leadingDots).toBe(0);
    // Point tranché 4 : pas de bandeau « Découvrir cet écran » pendant les questions.
    await expect(page.locator(".tour-line")).toHaveCount(0);

    await expect(card(page)).toContainText("Question 1 sur 7");
    await expect(question(page)).toHaveText("Il vous manque le rétroplanning de ce mariage. Voulez-vous l'importer maintenant ?");
    await expect(card(page).getByRole("link", { name: /Oui, j'ai un fichier/ })).toHaveAttribute("href", `/reprise?evenement=${setup.eventId}&ligne=tasks`);
    await expectNoAxeViolation(page);

    // « Non, je n'en ai pas » enchaîne sur le rétroplanning type ; la touche C répond « Plus tard ».
    await card(page).getByRole("button", { name: /Non, je n'en ai pas/ }).click();
    await expect(question(page)).toHaveText("Voulez-vous partir d'un rétroplanning type ?");
    await card(page).getByRole("button", { name: /Plus tard/ }).focus();
    await page.keyboard.press("c");

    await expect(question(page)).toContainText("4 200,00");
    await card(page).getByRole("button", { name: /Non, laisser ainsi/ }).click();

    await expect(question(page)).toContainText(/Le contrat de .+ n'était pas signé à la reprise/);
    await card(page).getByRole("button", { name: /Oui, il est signé/ }).click();
    await expect(question(page)).toContainText(/Le contrat de .+ n'était pas signé à la reprise/);
    await card(page).getByRole("button", { name: /Non, pas encore/ }).click();

    await expect(question(page)).toHaveText("« Vin d'honneur » commence à 18:00. À quelle heure finit ce moment ?");
    await card(page).getByLabel("Heure de fin de « Vin d'honneur »").fill("20:30");
    await card(page).getByRole("button", { name: "Enregistrer" }).click();

    await expect(question(page)).toHaveText("Combien d'invités attendez-vous ?");
    await card(page).getByLabel("Nombre d'invités attendus").fill("120");
    await card(page).getByRole("button", { name: "Enregistrer" }).click();

    await expect(question(page)).toHaveText("Créer maintenant le lien personnel de Nadège & Valentin ?");
    await card(page).getByRole("button", { name: /Plus tard/ }).click();

    // Le récapitulatif de la visite.
    await expect(question(page)).toHaveText("C'est noté. 2 points restent à compléter.");
    await expect(card(page).locator(".takeover-recap")).toContainText("pas besoin");
    await expect(card(page).locator(".takeover-recap")).toContainText("plus tard");
    await expectNoAxeViolation(page);

    // Gardé en base : une nouvelle visite ne repose ni les montants ni les contrats, mais repose ce qui a été remis.
    await page.reload();
    await expect(question(page)).toHaveText("Il vous manque le rétroplanning de ce mariage. Voulez-vous l'importer maintenant ?");
    await card(page).getByRole("button", { name: "Voir toute la liste" }).click();
    const amounts = card(page).locator('[data-point="amounts"]');
    await expect(amounts).toContainText("Pas besoin");
    await amounts.getByRole("button", { name: /Revenir sur ce point/ }).click();
    await expect(amounts).not.toContainText("Pas besoin");
    await expect(card(page).locator('[data-point="guests"]')).toContainText("Fait");
    await expect(card(page).locator('[data-point="endTimes"]')).toContainText("Fait");
  });
});

test.describe("HUB-14 — « Retour » à côté de « Lire le fichier » (lot 78a, R03)", () => {
  test("depuis une reprise, « Retour » ramène à la reprise", async ({ page }) => {
    const setup = await nadegeValentin(page);
    await page.goto(`/import?type=budget_lines&reprise=${setup.takeoverId}`);
    const back = page.locator(".import-form-actions").getByRole("link", { name: "Retour" });
    await expect(back).toHaveAttribute("href", `/reprise/${setup.takeoverId}`);
    await expect(page.locator(".import-form-actions").getByRole("button", { name: "Lire le fichier" })).toBeVisible();
    await expectNoAxeViolation(page);
  });
});

test.describe("EVT-01 — La ligne de reprise de « Nouvel évènement » respire (lot 78a, R05)", () => {
  test("de l'air au-dessus et au-dessous, la même petite taille", async ({ page }) => {
    await nadegeValentin(page);
    await page.goto("/events/new");
    const line = page.locator(".new-event-import");
    await expect(line).toBeVisible();
    const margins = await line.evaluate((element) => {
      const style = getComputedStyle(element);
      return { top: parseFloat(style.marginTop), bottom: parseFloat(style.marginBottom) };
    });
    expect(margins.top).toBeGreaterThan(0);
    expect(margins.bottom).toBeGreaterThan(margins.top);
  });
});
