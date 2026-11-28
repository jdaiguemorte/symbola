// Lot 74i (UX-09, INV-07, HUB-29, EVT-02, BUD-02, PRE-05 ; D7, G8 ; spécification du lot 74, § 6.9, critère 5)
// — la deuxième vague du patron des réglages contre un vrai PostgreSQL, par les actions des écrans : les
// réglages isolés passés à l'enregistrement seul (régime proposé aux invités, « les options bloquent aussi mon
// agenda », délai de « Ouvrir le Jour J », seuil d'alerte du budget, pièces des prestataires, prestataires par
// lien) gardent leurs bornes et leurs droits. Abus : une collègue ne change pas un réglage de la titulaire ; le
// Comptable n'y touche pas ; l'organisation B ne lit ni ne change un réglage de A, même avec son identifiant.
// Seul l'accès à la requête Next.js est simulé.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createOrganization } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { organizationModules } from "@symbola/db/schema/hub";
import { signedInAccount } from "@/lib/test-fixtures/session";
import { getBusySettings, getDayOfLeadDays, getVendorCoordinationSettings } from "@/modules/events/service";
import { listDietaryOptions } from "@/modules/guests/service";
import { getBudgetAlertSettings } from "@/modules/budget/service";
import { getVendorDocumentAlertDays } from "@/modules/vendors/service";

let sessionToken: string | undefined;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "symbola_session" && sessionToken ? { value: sessionToken } : undefined),
    set: () => undefined,
    delete: () => undefined,
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirect:${to}`);
  },
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => "fr",
}));

const { setDietaryOptionShownAction } = await import("./regimes/actions");
const { saveOptionsBlockSettingAction } = await import("../busy-actions");
const { saveDayOfLeadDaysSettingAction } = await import("./listes-jour-j/actions");
const { saveVendorCoordinationSettingsAction } = await import("./prestataires-par-lien/actions");
const { setOrganizationAlertThresholdAction } = await import("../../budget/parametres/actions");
const { saveDocumentAlertDaysAction } = await import("../../prestataires/parametres/pieces/actions");

const { sql, db } = createAppConnection();
afterAll(async () => {
  await sql.end();
});

beforeEach(() => {
  sessionToken = undefined;
});

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

async function agency() {
  const organization = await createOrganization(db, `Atelier 74i ${randomUUID()}`);
  for (const moduleKey of ["events", "budget", "vendors", "guests"] as const) {
    await db.insert(organizationModules).values({ organizationId: organization.id, moduleKey, enabled: true }).onConflictDoUpdate({ target: [organizationModules.organizationId, organizationModules.moduleKey], set: { enabled: true } });
  }
  const owner = await signedInAccount(db, { organizationId: organization.id, role: "owner" });
  const member = await signedInAccount(db, { organizationId: organization.id, role: "member" });
  const accountant = await signedInAccount(db, { organizationId: organization.id, role: "accountant" });
  return { organizationId: organization.id, owner, member, accountant };
}

// Une action refusée par sa garde : un refus rendu, ou une redirection (Comptable, Exploitation).
async function refused(run: () => Promise<unknown>): Promise<void> {
  try {
    const result = await run();
    if (result && typeof result === "object") expect(result).toHaveProperty("error");
  } catch (error) {
    expect((error as Error).message).toMatch(/^redirect:|^notFound$/);
  }
}

describe("INV-07 — Invités : régimes et repas, « Proposé aux invités » s'enregistre seul (lot 74i, D7)", () => {
  it("critère 2 — l'interrupteur masque puis propose une entrée ; toute l'équipe le change", async () => {
    const { organizationId, member } = await agency();
    const [option] = await listDietaryOptions(organizationId, "fr");
    expect(option).toBeDefined();
    sessionToken = member.token;
    expect(await setDietaryOptionShownAction({}, form({ optionId: option!.id }))).toEqual({ success: true });
    expect((await listDietaryOptions(organizationId, "fr")).find((entry) => entry.id === option!.id)!.hidden).toBe(true);
    expect(await setDietaryOptionShownAction({}, form({ optionId: option!.id, shown: "1" }))).toEqual({ success: true });
    expect((await listDietaryOptions(organizationId, "fr")).find((entry) => entry.id === option!.id)!.hidden).toBe(false);
  });

  it("critère 5 (abus) — B ne masque pas une entrée de A avec son identifiant ; le Comptable est refusé ; un identifiant forgé aussi", async () => {
    const a = await agency();
    const b = await agency();
    const [option] = await listDietaryOptions(a.organizationId, "fr");
    sessionToken = b.owner.token;
    await setDietaryOptionShownAction({}, form({ optionId: option!.id }));
    expect((await listDietaryOptions(a.organizationId, "fr")).find((entry) => entry.id === option!.id)!.hidden).toBe(false);
    sessionToken = a.accountant.token;
    await refused(() => setDietaryOptionShownAction({}, form({ optionId: option!.id })));
    sessionToken = a.owner.token;
    expect(await setDietaryOptionShownAction({}, form({ optionId: "pas-un-identifiant" }))).toHaveProperty("error");
    expect((await listDietaryOptions(a.organizationId, "fr")).find((entry) => entry.id === option!.id)!.hidden).toBe(false);
  });
});

describe("HUB-29 — Plages occupées : « Les options bloquent aussi mon agenda » s'enregistre seul (lot 74i, D7)", () => {
  it("critère 2 — cochée, la règle vaut ; décochée, elle ne vaut plus ; B ne change pas A", async () => {
    const a = await agency();
    const b = await agency();
    sessionToken = a.member.token;
    expect(await saveOptionsBlockSettingAction({}, form({ optionsBlock: "1" }))).toEqual({});
    expect((await getBusySettings(a.organizationId)).optionsBlock).toBe(true);
    sessionToken = b.owner.token;
    expect(await saveOptionsBlockSettingAction({}, form({}))).toEqual({});
    expect((await getBusySettings(b.organizationId)).optionsBlock).toBe(false);
    expect((await getBusySettings(a.organizationId)).optionsBlock).toBe(true);
    sessionToken = a.accountant.token;
    await refused(() => saveOptionsBlockSettingAction({}, form({})));
    expect((await getBusySettings(a.organizationId)).optionsBlock).toBe(true);
  });
});

describe("EVT-02 — Jour J : le délai de « Ouvrir le Jour J » s'enregistre seul, de 1 à 30 jours (lot 74i, D7)", () => {
  it("critère 2 — hors de l'intervalle, le message et rien d'enregistré ; dans l'intervalle, enregistré", async () => {
    const { organizationId, member, accountant } = await agency();
    sessionToken = member.token;
    for (const wrong of ["0", "31", "", "abc"]) expect(await saveDayOfLeadDaysSettingAction({}, form({ days: wrong }))).toEqual({ error: "error" });
    expect(await getDayOfLeadDays(organizationId)).toBe(7);
    expect(await saveDayOfLeadDaysSettingAction({}, form({ days: "14" }))).toEqual({});
    expect(await getDayOfLeadDays(organizationId)).toBe(14);
    sessionToken = accountant.token;
    await refused(() => saveDayOfLeadDaysSettingAction({}, form({ days: "3" })));
    expect(await getDayOfLeadDays(organizationId)).toBe(14);
  });
});

describe("BUD-02 — Budget : le seuil d'alerte s'enregistre seul (lot 74i, D7)", () => {
  it("critère 2 — de 1 à 500 % ; hors bornes, le refus ; B ne change pas A", async () => {
    const a = await agency();
    const b = await agency();
    sessionToken = a.member.token;
    expect(await setOrganizationAlertThresholdAction({}, form({ percent: "600" }))).toHaveProperty("error");
    expect(await setOrganizationAlertThresholdAction({}, form({ percent: "85" }))).toEqual({ success: true });
    sessionToken = b.owner.token;
    expect(await setOrganizationAlertThresholdAction({}, form({ percent: "120" }))).toEqual({ success: true });
    expect((await getBudgetAlertSettings(a.organizationId)).organizationPercent).toBe(85);
    expect((await getBudgetAlertSettings(b.organizationId)).organizationPercent).toBe(120);
  });
});

describe("PRE-05 — Prestataires : le délai d'alerte des pièces s'enregistre seul (lot 74i, D7)", () => {
  it("critère 2 — de 1 à 180 jours ; hors bornes, le refus ; le Comptable n'y touche pas", async () => {
    const { organizationId, member, accountant } = await agency();
    sessionToken = member.token;
    expect(await saveDocumentAlertDaysAction({}, form({ days: "400" }))).toHaveProperty("error");
    expect(await saveDocumentAlertDaysAction({}, form({ days: "45" }))).toEqual({ success: true });
    expect(await getVendorDocumentAlertDays(organizationId)).toBe(45);
    sessionToken = accountant.token;
    await refused(() => saveDocumentAlertDaysAction({}, form({ days: "10" })));
    expect(await getVendorDocumentAlertDays(organizationId)).toBe(45);
  });
});

describe("SEC-12 — Prestataires par lien : un réglage de la titulaire (lot 74i, critère 5)", () => {
  const values = { briefDeadlineDays: "12", roadmapAlertDays: "3", briefReminder: "on", roadmapMonth: "on", roadmapWeek: "on", taskLabel: "", taskDays: "7" };
  it("critère 5 (abus) — une collègue et le Comptable sont refusés, rien ne change ; la titulaire l'enregistre seule", async () => {
    const { organizationId, owner, member, accountant } = await agency();
    const before = (await getVendorCoordinationSettings(organizationId, "fr", null)).briefDeadlineDays;
    for (const token of [member.token, accountant.token]) {
      sessionToken = token;
      await refused(() => saveVendorCoordinationSettingsAction({}, form(values)));
    }
    expect((await getVendorCoordinationSettings(organizationId, "fr", null)).briefDeadlineDays).toBe(before);
    sessionToken = owner.token;
    expect(await saveVendorCoordinationSettingsAction({}, form(values))).toEqual({ success: true });
    expect((await getVendorCoordinationSettings(organizationId, "fr", null)).briefDeadlineDays).toBe(12);
  });

  it("critère 5 (abus) — la titulaire de B ne change que chez elle", async () => {
    const a = await agency();
    const b = await agency();
    const before = (await getVendorCoordinationSettings(a.organizationId, "fr", null)).briefDeadlineDays;
    sessionToken = b.owner.token;
    expect(await saveVendorCoordinationSettingsAction({}, form({ ...values, briefDeadlineDays: "20" }))).toEqual({ success: true });
    expect((await getVendorCoordinationSettings(a.organizationId, "fr", null)).briefDeadlineDays).toBe(before);
    expect((await getVendorCoordinationSettings(b.organizationId, "fr", null)).briefDeadlineDays).toBe(20);
  });
});
