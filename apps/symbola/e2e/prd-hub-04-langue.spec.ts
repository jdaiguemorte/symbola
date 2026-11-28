// PRD-HUB-04 — « La langue par défaut est celle du navigateur. » « Quand il
// choisit FR ou EN dans son profil, toutes les apps s'affichent dans
// cette langue. » « Un test en CI échoue si une clé manque » est couvert
// par packages/i18n (pnpm check:messages), pas ici.
import { randomUUID } from "node:crypto";
import AxeBuilder from "./axe";
import { createAppConnection } from "@symbola/db/client";
import { createUser } from "@symbola/auth";
import { expect, test } from "@playwright/test";
import { openAccountMenu, openSettingsTab, readyOrganization, signIn as signInByLink } from "./helpers";

test.describe("PRD-HUB-04 — Langue par défaut du navigateur", () => {
  test.use({ locale: "en-US" });

  test("un navigateur en anglais affiche /login en anglais", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(page.getByLabel("Email")).toBeVisible();
    const violations = await new AxeBuilder({ page }).analyze();
    expect(violations.violations, JSON.stringify(violations.violations, null, 2)).toEqual([]);
  });
});

test("PRD-HUB-04-02 — choisir une langue dans le profil s'applique à toute l'app", async ({ page }) => {
  const email = `langue-e2e-${randomUUID()}@symbola.test`;
  const password = "mot-de-passe-langue-e2e";

  const { sql, db } = createAppConnection();
  try {
    const organization = await readyOrganization(db, `Org ${randomUUID()}`);
    await createUser(db, { organizationId: organization.id, email, password, role: "owner" });
  } finally {
    await sql.end();
  }

  // Connexion en français (contexte par défaut, fr-FR).
  // Lot 33 : lien magique et fournisseur d'identité (e2e/helpers.ts).
  await signInByLink(page, email);
  await expect(page).toHaveURL("/");
  // Lot 70e (M7) : « Se déconnecter » est dans le menu du compte, sous le prénom ; lot 70f : sur téléphone,
  // en bas de « Plus ».
  await openAccountMenu(page);
  await expect(page.getByRole("button", { name: "Se déconnecter" })).toBeVisible();
  await page.keyboard.press("Escape");

  // Passe en anglais depuis le profil.
  await openSettingsTab(page, "Votre profil et votre connexion");
  await expect(page.getByRole("heading", { name: "Votre profil et votre connexion" })).toBeVisible();
  const violations = await new AxeBuilder({ page }).analyze();
  expect(violations.violations, JSON.stringify(violations.violations, null, 2)).toEqual([]);

  // Lot 74h (D7) : la langue est un réglage isolé, enregistré au changement de la liste, « ✓ Enregistré » à côté.
  await page.getByLabel("Langue").selectOption("en");
  await expect(page.getByRole("main").getByRole("status").filter({ hasText: /Enregistré|Saved/ })).toBeVisible();

  // Toute l'app suit désormais l'anglais — vérifié sur un autre écran.
  await page.goto("/");
  // Lot 70e (M7) : le compte est dans le menu sous le prénom (son adresse en entier) ; lot 70f : sur
  // téléphone, en bas de « More ».
  await openAccountMenu(page);
  if (await page.locator(".account-menu-button").isVisible()) await expect(page.getByRole("group", { name: "Account menu" }).getByText(email)).toBeVisible();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
});
