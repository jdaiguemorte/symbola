// Lot 73f (PRE-02, HUB-21, SEC-09, SEC-12, SEC-13 ; spécification du lot 73, § 5.6 ; P10) — les modèles de
// relance par les actions de Paramètres › Modèles de messages, contre un vrai PostgreSQL. Toute l'équipe les
// modifie (réglage d'agence, comme les autres modèles) ; abus : le Comptable et l'Exploitation n'y touchent pas,
// l'organisation B ne modifie ni ne remet au départ la relance de A, même avec son identifiant. Seul l'accès à
// la requête Next.js est simulé.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createOrganization } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { organizationModules } from "@symbola/db/schema/hub";
import { signedInAccount } from "@/lib/test-fixtures/session";
import { ensureVendorReminderTemplates, getMessageTemplate, listMessageTemplates } from "@/modules/hub/service";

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
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && /^redirect:|^notFound$/.test(error.message)) throw error;
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => "fr",
}));

const { resetMessageTemplateAction, saveMessageTemplateAction } = await import("./actions");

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
  const organization = await createOrganization(db, `Atelier 73f ${randomUUID()}`);
  await db.insert(organizationModules).values({ organizationId: organization.id, moduleKey: "events", enabled: true }).onConflictDoUpdate({ target: [organizationModules.organizationId, organizationModules.moduleKey], set: { enabled: true } });
  const member = await signedInAccount(db, { organizationId: organization.id, role: "member" });
  const accountant = await signedInAccount(db, { organizationId: organization.id, role: "accountant" });
  await ensureVendorReminderTemplates(organization.id, "fr");
  const contract = (await listMessageTemplates(organization.id)).find((template) => template.starterKey === "vendor_contract_reminder")!;
  return { organizationId: organization.id, member, accountant, contract };
}

const edit = (templateId: string, subject: string) => form({ templateId, name: "Relance d'un contrat", eventTypeId: "", subject, body: "Bonjour {{prénom}}, {{prestataire}}." });

async function redirected(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (error) {
    return (error as Error).message;
  }
  return "";
}

describe("PRE-02, HUB-21 — Modifier une relance depuis Paramètres › Modèles de messages (lot 73f, P10)", () => {
  it("une Planner de l'équipe modifie la relance, puis la remet au texte de départ (une version de plus)", async () => {
    const { organizationId, member, contract } = await agency();
    sessionToken = member.token;
    expect(await saveMessageTemplateAction({}, edit(contract.id, "Le contrat"))).toMatchObject({ saved: { version: 2, changed: true } });
    expect(await redirected(() => resetMessageTemplateAction(form({ templateId: contract.id })))).toMatch(new RegExp(`^redirect:/parametres/messages/${contract.id}\\?depart=`));
    expect(await getMessageTemplate(organizationId, contract.id)).toMatchObject({ version: 3, subject: "Contrat à signer — {{clients}}" });
  });

  it("abus : le Comptable et l'Exploitation sont renvoyés ; rien ne change", async () => {
    const { organizationId, accountant, contract } = await agency();
    const admin = await signedInAccount(db, { organizationId: null, role: "admin" });
    for (const token of [accountant.token, admin.token]) {
      sessionToken = token;
      expect(await redirected(() => saveMessageTemplateAction({}, edit(contract.id, "falsifié")))).toMatch(/^redirect:/);
      expect(await redirected(() => resetMessageTemplateAction(form({ templateId: contract.id })))).toMatch(/^redirect:/);
    }
    expect(await getMessageTemplate(organizationId, contract.id)).toMatchObject({ version: 1 });
  });

  it("abus : l'organisation B ne modifie ni ne remet au départ la relance de A, même avec son identifiant", async () => {
    const a = await agency();
    const b = await agency();
    sessionToken = b.member.token;
    expect(await redirected(() => saveMessageTemplateAction({}, edit(a.contract.id, "falsifié")))).toBe("redirect:/parametres/messages");
    expect(await redirected(() => resetMessageTemplateAction(form({ templateId: a.contract.id })))).toBe("redirect:/parametres/messages");
    expect(await getMessageTemplate(a.organizationId, a.contract.id)).toMatchObject({ version: 1, subject: "Contrat à signer — {{clients}}" });
  });
});
