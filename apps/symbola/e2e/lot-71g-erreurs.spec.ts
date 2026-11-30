// Lot 71g (HUB-14, P-03, P-16, P-18, C-58 à C-60 ; spécification du lot 71, § 5.7 ; maquette 12 du lot 68) —
// les erreurs de l'import et leurs mots, à 1 440 et à 375 px (projets « desktop » et « mobile-375 »),
// axe-core sur chaque message et sur le tableau des lignes à corriger, au clavier : un fichier déposé au
// mauvais endroit dit ce qu'il est et part à sa place sans être redéposé (critères 1 et 2) ; une erreur
// de colonne va sous sa ligne, avec le focus, sans toucher aux autres choix (critère 3) ; les trois lignes
// en défaut du budget fictif se corrigent à l'écran, ou se laissent de côté et sont au bilan (critère 4) ;
// une correction refusée l'est par le serveur (critère 5). Les règles de fond, les abus et la
// neutralisation sont tenus par `lib/import/erreurs-71g.integration.test.ts`.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import AxeBuilder from "./axe";
import { expect as baseExpect, test, type Page } from "@playwright/test";
import { createUser } from "@symbola/auth";
import { appDatabase, createAppConnection } from "@symbola/db/client";
import { defaultVendorSlots } from "@symbola/db/schema/events";
import { withOrganization } from "@symbola/db/with-organization";
import { settleTakeoverStep } from "../modules/hub/service";
import { enterTakeoverEvent, type TakeoverActor } from "../lib/takeover/flow";
import { feedback, readyOrganization, signIn } from "./helpers";

const expect = baseExpect.configure({ timeout: 20_000 });

async function expectNoAxeViolation(page: Page) {
  const result = await new AxeBuilder({ page }).analyze();
  expect(result.violations, JSON.stringify(result.violations, null, 2)).toEqual([]);
}

const CORPUS = join(__dirname, "..", "..", "..", "packages", "testing", "import-corpus", "files");
const corpus = (path: string, mimeType: string) => ({ name: path.split("/").at(-1)!, mimeType, buffer: readFileSync(join(CORPUS, path)) });
const actions = (page: Page) => page.getByRole("group", { name: "Actions de l'étape" });
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1440) < 640;

async function setup(page: Page, options: { wedding?: boolean } = {}): Promise<TakeoverActor & { takeoverId: string | null }> {
  const email = `planner-71g-${randomUUID()}@symbola.test`;
  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org 71g ${randomUUID()}`);
    const user = await createUser(db, { organizationId: organization.id, email, role: "owner" });
    const actor: TakeoverActor = { organizationId: organization.id, userId: user.id, viewer: { userId: user.id, role: "owner", allPlannersSeeAll: true } };
    // Aucun poste de départ : « Doublons » n'a rien à demander pour ce budget.
    await withOrganization(db, organization.id, (tx) => tx.delete(defaultVendorSlots));
    let takeoverId: string | null = null;
    if (options.wedding) {
      takeoverId = (await enterTakeoverEvent(actor, { takeoverId: null, name: "Clara & Yanis", eventDate: "2027-06-12", clients: [] })).takeoverId;
      await settleTakeoverStep(appDatabase(), { organizationId: organization.id, userId: user.id, takeoverId, kind: "vendor_book", state: "no_file" });
    }
    await signIn(page, email);
    return { ...actor, takeoverId };
  } finally {
    await sql.end();
  }
}

test.describe("HUB-14 — Les erreurs de l'import et leurs mots (lot 71g)", () => {
  test.describe.configure({ timeout: 180_000 });

  test("critère 2 — budget.csv déposé dans « Des contacts » est reconnu comme budget ; « Le reprendre comme budget » mène à « Pour quel mariage ? », sans redéposer le fichier", async ({ page }) => {
    await setup(page);
    await page.goto("/import");
    await page.getByRole("navigation", { name: "Que voulez-vous importer ?" }).getByRole("link", { name: /Des contacts/ }).click();
    await page.getByLabel("Fichier Excel (.xlsx) ou CSV, ou sauvegarde Symbola").setInputFiles(corpus("tableur-planner/budget.csv", "text/csv"));
    await page.getByRole("button", { name: "Lire le fichier" }).click();
    const notice = page.locator(".import-notice");
    await expect(notice).toHaveAttribute("role", "alert");
    await expect(notice).toContainText("Erreur : ce fichier ressemble à un budget, pas à des contacts. Ses colonnes : Poste");
    await expect(notice).toContainText("Symbola vous demandera pour quel mariage.");
    await expect(notice.getByRole("button", { name: "Choisir un autre fichier" })).toBeVisible();
    await expectNoAxeViolation(page);
    // Au clavier : le bouton de la suite.
    await notice.getByRole("button", { name: "Le reprendre comme budget" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/import\/[0-9a-f-]{36}\/(colonnes|questions)$/, { timeout: 30_000 });
    if (page.url().endsWith("/colonnes")) {
      const detail = page.getByLabel("Champ pour la colonne « Détail »");
      if ((await detail.count()) > 0) await detail.selectOption({ label: "Libellé de la ligne" });
      await actions(page).getByRole("button", { name: "Continuer" }).click();
    }
    await expect(page).toHaveURL(/\/questions$/, { timeout: 30_000 });
    await expect(page.getByText("Pour quel mariage est ce budget ?")).toBeVisible();
  });

  test("critère 1 — le programme déposé à la ligne « Le mariage » est reconnu ; « Le garder pour la ligne 6 » l'y retrouve, sans le redéposer", async ({ page }) => {
    await setup(page);
    await page.goto("/reprise");
    await page.getByRole("button", { name: "Déposer la fiche : Le mariage" }).click();
    await expect(page).toHaveURL(/\/import\?type=event_sheets&reprise=/);
    await page.getByLabel("Fiches évènement (PDF, une ou plusieurs)").setInputFiles(corpus("logiciel-tiers/programme-jour-j.pdf", "application/pdf"));
    await page.getByRole("button", { name: "Lire le fichier" }).click();
    const notice = page.locator(".import-notice");
    await expect(notice).toContainText("Erreur : ce fichier n'est pas une fiche d'évènement. C'est un programme du jour J : 3 journées, des heures et des moments.");
    await expect(notice).toContainText("Le reprendre comme programme du jour J ?");
    await expect(notice).toContainText("Il ira à la ligne 6 de la reprise, une fois le mariage créé.");
    await expect(notice.getByRole("link", { name: "Saisir les noms et la date à la place" })).toHaveAttribute("href", /\/reprise\/mariage\?reprise=[0-9a-f-]{36}$/);
    await expectNoAxeViolation(page);
    await notice.getByRole("button", { name: "Le garder pour la ligne 6" }).click();
    await expect(page).toHaveURL(/\/reprise\/[0-9a-f-]{36}\?garde=program$/, { timeout: 30_000 });
    await expect(feedback(page)).toContainText("Gardé pour la ligne 6 : Programme du jour J");
    const line6 = page.locator("#ligne-program");
    await expect(line6).toContainText("Fichier gardé");
    await expect(line6).toContainText("programme-jour-j.pdf");
    await expect(line6.getByRole("link", { name: /Continuer/ })).toHaveCount(0);
    await expectNoAxeViolation(page);

    // Le mariage saisi, la ligne 6 se continue avec le fichier déjà déposé.
    await page.getByRole("link", { name: "Saisir les noms et la date : Le mariage" }).click();
    await page.getByLabel("Nom de l'évènement").fill("Clémence & Bastien");
    await page.getByLabel("Date", { exact: true }).fill("2027-06-12");
    await page.getByRole("button", { name: "Continuer la reprise" }).click();
    await expect(page).toHaveURL(/\?saisi=1$/);
    await page.locator("#ligne-program").getByRole("link", { name: /Continuer/ }).click();
    await expect(page).toHaveURL(/\/import\/[0-9a-f-]{36}\/pdf$/, { timeout: 30_000 });
    await expect(page.locator("main")).toContainText("programme-jour-j.pdf");
  });

  test("critère 3 — une erreur de colonne va sous sa ligne avec le focus, sans toucher aux autres choix ; deux erreurs donnent un résumé", async ({ page }) => {
    await setup(page);
    await page.goto("/import");
    await page.getByRole("navigation", { name: "Que voulez-vous importer ?" }).getByRole("link", { name: /Une autre liste/ }).click();
    await page.getByLabel("Articles du catalogue").check();
    await page.getByLabel("Fichier Excel (.xlsx) ou CSV, ou sauvegarde Symbola").setInputFiles({
      name: "tarifs.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Intitulé;Unité;Montant\nCoordination jour J;forfait;1 500,00\nHeure supplémentaire;heure;75,00\n", "utf-8"),
    });
    await page.getByRole("button", { name: "Lire le fichier" }).click();
    await expect(page).toHaveURL(/\/colonnes$/, { timeout: 30_000 });
    const table = page.getByRole("region", { name: "Colonnes du fichier et ce qu'elles deviennent" });
    await expect(table.getByRole("columnheader", { name: "Exemple (ligne 2)" })).toBeVisible();
    const unit = table.getByLabel("Champ pour la colonne « Unité »");
    const price = table.getByLabel("Champ pour la colonne « Montant »");
    await price.selectOption({ label: "Prix unitaire HT (obligatoire)" });
    const unitValue = await unit.inputValue();

    // Une erreur : le prix n'a plus de colonne ; elle se dit sous la colonne que Symbola lui proposait.
    await price.selectOption({ label: "Intitulé (obligatoire)" });
    await actions(page).getByRole("button", { name: "Continuer" }).click();
    await expect(page).toHaveURL(/\/colonnes$/);
    const priceRow = table.getByRole("row").filter({ hasText: "Montant" });
    await expect(priceRow).toContainText(/Gardez-le pour une seule colonne|Choisissez « Prix unitaire HT » pour l'une des colonnes/);
    await expect(price).toBeFocused();
    await expect(price).toHaveAttribute("aria-invalid", "true");
    await expect(unit).toHaveValue(unitValue);
    await expectNoAxeViolation(page);

    // Deux erreurs ou plus : un résumé en tête, un lien vers chacune.
    await unit.selectOption({ label: "Intitulé (obligatoire)" });
    await actions(page).getByRole("button", { name: "Continuer" }).click();
    const summary = page.locator(".error-summary");
    await expect(summary).toContainText("Erreur : 2 colonnes à revoir avant de continuer.");
    await expect(summary.getByRole("link")).toHaveCount(2);
    await expect(summary.getByRole("link", { name: "Unité" })).toBeVisible();
    await expect(summary.getByRole("link", { name: "Montant" })).toBeVisible();
    await expectNoAxeViolation(page);
    await summary.getByRole("link", { name: "Montant" }).click();
    await expect(price).toBeFocused();

    await unit.selectOption({ label: "Unité (obligatoire)" });
    await price.selectOption({ label: "Prix unitaire HT (obligatoire)" });
    await actions(page).getByRole("button", { name: "Continuer" }).click();
    await expect(page).not.toHaveURL(/\/colonnes$/, { timeout: 30_000 });
  });

  for (const ending of ["corrigées", "laissées de côté"] as const) {
    test(`critères 4 et 5 — les trois lignes en défaut du budget fictif, ${ending}`, async ({ page }) => {
      const { takeoverId } = await setup(page, { wedding: true });
      await page.goto(`/import?type=budget_lines&reprise=${takeoverId}`);
      await page.getByLabel("Fichier Excel (.xlsx) ou CSV, ou sauvegarde Symbola").setInputFiles(corpus("tableur-planner/budget-clara-yanis.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
      await page.getByRole("button", { name: "Lire le fichier" }).click();
      await expect(page).toHaveURL(/\/import\/[0-9a-f-]{36}\/(colonnes|questions|rapprochements|confirmation)$/, { timeout: 30_000 });
      const importId = /\/import\/([0-9a-f-]{36})\//.exec(page.url())![1]!;
      if (page.url().endsWith("/colonnes")) {
        const detail = page.getByLabel("Champ pour la colonne « Détail »");
        if ((await detail.count()) > 0) await detail.selectOption({ label: "Libellé de la ligne" });
        await actions(page).getByRole("button", { name: "Continuer" }).click();
      }
      await expect(page).toHaveURL(/\/(questions|rapprochements|confirmation)$/, { timeout: 30_000 });
      if (page.url().endsWith("/questions")) {
        const deposits = page.getByRole("group", { name: /ont-ils été payés/ });
        if ((await deposits.count()) > 0) await deposits.getByRole("radio", { name: /^Oui/ }).check();
        const contracts = page.getByRole("group", { name: "Leurs contrats sont-ils signés ?" });
        if ((await contracts.count()) > 0) await contracts.getByRole("radio", { name: /Tous/ }).check();
        await actions(page).getByRole("button", { name: "Continuer" }).click();
      }
      await expect(page).toHaveURL(/\/(rapprochements|confirmation)$/, { timeout: 30_000 });
      if (page.url().endsWith("/rapprochements")) await actions(page).getByRole("button", { name: "Continuer" }).click();
      await expect(page).toHaveURL(/\/confirmation$/, { timeout: 30_000 });

      // Critère 4 : à « Vérifier », un résumé en tête, la valeur lue et la raison en mots.
      const fix = page.getByRole("region", { name: "Lignes à corriger" });
      await expect(fix.locator(".error-summary")).toContainText("Erreur : 3 lignes sur 22 ne peuvent pas être reprises telles quelles. Corrigez-les ici, ou laissez-les de côté : les 19 autres seront reprises.");
      await expect(actions(page).getByRole("link", { name: "Importer 22 lignes de budget" })).toBeVisible();
      if (isPhone(page)) {
        // Une ligne par écran ; « Ligne suivante » passe à la prochaine.
        await expect(fix).toContainText("Vérifier · 1 sur 3 à corriger");
        await expect(fix.getByText("Pas de poste, ni sur cette ligne ni au-dessus. Choisissez-en un.")).toBeVisible();
        await expect(fix.getByText("Cette date n'existe pas. Choisissez la bonne date.")).toBeHidden();
        await fix.getByRole("button", { name: "Ligne suivante" }).click();
        await expect(fix).toContainText("Vérifier · 2 sur 3 à corriger");
        await expect(fix.getByText("Cette date n'existe pas. Choisissez la bonne date.")).toBeVisible();
        await expect(fix.getByLabel("Acompte (date)")).toBeFocused();
      } else {
        await expect(fix.getByRole("row", { name: /^6 / })).toContainText("Acompte (date) : « 31/02/2027 »");
        await expect(fix.getByRole("row", { name: /^6 / })).toContainText("Cette date n'existe pas. Choisissez la bonne date.");
        await expect(fix.getByRole("row", { name: /^11 / })).toContainText("Montant ambigu : 1 950,00 € ou 1,95 € ?");
        await expect(fix.getByRole("row", { name: /^2 / })).toContainText("Pas de poste, ni sur cette ligne ni au-dessus. Choisissez-en un.");
      }
      await expectNoAxeViolation(page);

      if (ending === "corrigées") {
        // Critère 5 : une date toujours impossible est refusée par le serveur ; rien n'est changé.
        await fix.getByLabel("Acompte (date)").fill("31/02/2027");
        await fix.getByLabel("Acompte (date)").press("Enter");
        await expect(fix.getByRole("alert").filter({ hasText: "Cette valeur ne convient pas : rien n'a été changé." })).toBeVisible();
        await expect(fix.getByLabel("Acompte (date)")).toBeFocused();
        await fix.getByLabel("Acompte (date)").fill("28/02/2027");
        await fix.getByLabel("Acompte (date)").press("Enter");
        await expect(fix.getByText("Cette date n'existe pas.")).toHaveCount(0);
        await fix.getByLabel("Choisir un poste").fill("Transport");
        await fix.getByRole("button", { name: "Corriger" }).click();
        await expect(fix.getByText("Pas de poste, ni sur cette ligne")).toHaveCount(0);
        await fix.getByRole("button", { name: "1 950,00 €" }).click();
        await expect(page.getByRole("region", { name: "Lignes à corriger" })).toHaveCount(0);
        await actions(page).getByRole("button", { name: "Importer 22 lignes de budget" }).click();
      } else {
        await page.getByRole("button", { name: isPhone(page) ? "Laisser cette ligne de côté" : "Laisser ces 3 lignes de côté" }).first().click();
        if (isPhone(page)) {
          for (let left = 2; left > 0; left -= 1) {
            await expect(page.getByText(`Vérifier · 1 sur ${left} à corriger`)).toBeVisible();
            await page.getByRole("button", { name: "Laisser cette ligne de côté" }).click();
          }
        }
        await expect(page.getByRole("region", { name: "Lignes à corriger" })).toHaveCount(0);
        await expect(page.getByRole("region", { name: "Ce qui ne sera pas repris (3 lignes)" })).toBeVisible();
        await expectNoAxeViolation(page);
        await actions(page).getByRole("button", { name: "Importer 19 lignes de budget" }).click();
      }
      await expect(page).toHaveURL(/\/reprise\/[0-9a-f-]{36}\?importe=/, { timeout: 30_000 });

      await page.goto(`/import/${importId}/journal`);
      const bilan = page.locator(".import-bilan");
      if (ending === "corrigées") {
        await expect(bilan).toContainText("22 lignes");
        await expect(bilan.locator(".rows-aside")).toHaveCount(0);
      } else {
        await expect(bilan.locator(".rows-aside")).toContainText("Ligne 2 : Poste non renseigné");
        await expect(bilan.locator(".rows-aside")).toContainText("Ligne 6 : Acompte (date), date impossible");
        await expect(bilan.locator(".rows-aside")).toContainText("Ligne 11 : Prévu, montant ambigu");
      }
      await expectNoAxeViolation(page);
    });
  }
});
