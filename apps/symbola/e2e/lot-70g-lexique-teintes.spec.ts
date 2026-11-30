// Lot 70g (P-15, A15, M8, UX-14 ; C-83 ; ADR 0125) — les mots retirés du volet 1 ne paraissent sur aucun
// écran du volet, et les teintes de la marque tiennent leur rôle : fond crème, action bleue, option active
// d'une bascule en encre pleine (4,5:1 au moins, lisible sans la couleur), à 1 440 et 375 px, axe-core.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { expect, test, type Page } from "@playwright/test";
import { createUser, setUserNames } from "@symbola/auth";
import { withActor } from "@symbola/db/actor";
import { createAppConnection } from "@symbola/db/client";
import { parisToday } from "@symbola/i18n";
import lexique from "@symbola/i18n/lexique.json";
import { addEventTask, addStandaloneTask, changeEventStatus, createProspect, createProspectSource } from "../modules/events/service";
import { readyOrganization, signIn } from "./helpers";

// Les mots que le lot 70 a retirés sans exception ; les motifs qui visent une valeur entière (« ^…$ »)
// se cherchent dans le texte de chaque contrôle, les autres dans le texte de la page.
const retired = lexique.regles.filter((rule) => rule.sansException);

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

async function agence() {
  const email = `planner-70g-${randomUUID()}@symbola.test`;
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Atelier ${randomUUID().slice(0, 6)}`);
    const owner = await createUser(db, { organizationId: organization.id, email, role: "owner" });
    await setUserNames(db, owner.id, { firstName: "Camille", lastName: "Roux" });
    const source = await createProspectSource(organization.id, "Salon");
    const event = await createProspect({ organizationId: organization.id, createdByUserId: owner.id, prospectSourceId: source.id, clients: [{ firstName: "Léa", lastName: "Morel" }, { firstName: "Maxime", lastName: "Petit" }], eventDate: "2027-06-12" });
    await changeEventStatus({ organizationId: organization.id, eventId: event.id, changedByUserId: owner.id, toStatus: "confirmed" });
    const today = parisToday();
    await withActor({ kind: "member", id: owner.id }, async () => {
      await addEventTask(organization.id, event.id, { label: "Choisir le fleuriste", dueDate: addDays(today, -3), responsible: "planner", assigneeUserId: owner.id });
      await addEventTask(organization.id, event.id, { label: "Envoyer les faire-part", dueDate: addDays(today, 4), responsible: "clients" });
      await addStandaloneTask(organization.id, { label: "Déclaration de TVA du trimestre", dueDate: addDays(today, 6), recurrence: "quarterly" });
    });
    return { email, eventId: event.id };
  } finally {
    await sql.end();
  }
}

async function retiredWordsOn(page: Page): Promise<string[]> {
  const { text, controls } = await page.locator("main").evaluate((main) => ({
    text: (main as HTMLElement).innerText,
    controls: [...main.querySelectorAll("a, button, th, label, option, legend, h1, h2, h3, [role='tab']")].map((element) => (element.textContent ?? "").trim()),
  }));
  return retired.flatMap((rule) => {
    const pattern = new RegExp(rule.motif);
    const hits = rule.motif.startsWith("^") ? controls.filter((value) => pattern.test(value)) : pattern.test(text) ? [pattern.exec(text)![0]] : [];
    return hits.map((hit) => `${rule.id} : « ${hit} »`);
  });
}

// Rapport de contraste WCAG entre deux couleurs « rgb(r, g, b) ».
function contrast(a: string, b: string): number {
  const luminance = (rgb: string) => {
    const [r, g, bl] = rgb.match(/\d+/g)!.slice(0, 3).map((value) => Number(value) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

const token = (page: Page, name: string) =>
  page.evaluate((variable) => {
    const probe = document.createElement("span");
    probe.style.color = `var(--color-${variable})`;
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, name);

test.describe("Lot 70g — lexique et teintes de la marque", () => {
  test("P-15 — aucun mot retiré du volet 1 sur « Tâches », la fiche, l'accueil et un modèle de rétroplanning", async ({ page }) => {
    const setup = await agence();
    await signIn(page, setup.email, /\/$/);
    for (const path of ["/taches", `/events/${setup.eventId}?onglet=taches`, "/", "/events/modeles"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await retiredWordsOn(page), path).toEqual([]);
    }
  });

  test("A15, M8, ADR 0125 — fond crème, action bleue, option active d'une bascule en encre pleine (4,5:1), axe-core", async ({ page }) => {
    const setup = await agence();
    await signIn(page, setup.email, /\/$/);
    for (const [path, toggle] of [
      ["/taches", "Affichage des tâches"],
      ["/", null],
    ] as const) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(await token(page, "ground"));
      expect(await token(page, "ground")).toBe("rgb(247, 243, 236)");
      expect(await token(page, "primary")).toBe("rgb(1, 65, 207)");
      const nav = toggle ? page.getByRole("navigation", { name: toggle }) : page.locator("nav.today-scope");
      if ((await nav.count()) > 0) {
        const active = nav.locator("[aria-current]").first();
        await expect(active).toHaveAttribute("aria-current", /page|true/);
        const colors = await active.evaluate((element) => ({ background: getComputedStyle(element).backgroundColor, text: getComputedStyle(element).color }));
        expect(colors.background).toBe(await token(page, "ink"));
        expect(contrast(colors.text, colors.background)).toBeGreaterThanOrEqual(4.5);
      }
      const result = await new AxeBuilder({ page }).analyze();
      expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
    }
  });
});
