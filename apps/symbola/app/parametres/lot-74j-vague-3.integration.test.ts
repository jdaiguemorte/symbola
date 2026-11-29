// Lot 74j (UX-09, HUB-28, SEC-12, SEC-13 ; D7, G8 ; spécification du lot 74, § 6.9, critère 5) — les droits
// de la troisième vague contre un vrai PostgreSQL, par les actions des écrans passés au patron : une
// collègue ne change ni l'adresse d'envoi, ni « qui envoie », ni la marque des e-mails (réglages de la
// titulaire) ; le Comptable ne change aucun réglage d'équipe ; l'organisation A ne lit ni ne change un
// réglage de B ; une rubrique d'un module non souscrit refuse d'écrire. Les réglages enregistrés seuls (une
// valeur à la fois) gardent la règle d'avant : une valeur refusée n'écrit rien. Seul l'accès à la requête
// Next.js est simulé.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createOrganization } from "@symbola/auth";
import { createAppConnection } from "@symbola/db/client";
import { organizationModules } from "@symbola/db/schema/hub";
import { signedInAccount } from "@/lib/test-fixtures/session";
import { getEmailBranding, getFollowUpDelays, getRelationMailSender, getSenderAddress } from "@/modules/hub/service";
import { getQuoteSettings, getReminderSettings } from "@/modules/quotes/service";
import { getBookingPage } from "@/modules/appointments/service";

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

const { saveSenderAddressAction } = await import("./adresse-envoi/actions");
const { saveRelationMailSenderAction } = await import("./emails/sender-actions");
const { saveEmailBrandingAction } = await import("./emails/marque/actions");
const { saveFollowUpDelaysAction } = await import("./actions");
const { saveReminderSettingsAction } = await import("../devis/relances/actions");
const { updateQuoteSettingsAction } = await import("../devis/parametres/actions");
const { saveBookingPageSettingAction } = await import("../rendez-vous/actions");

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

type ModuleKey = "events" | "budget" | "quotes" | "vendors" | "guests" | "appointments";

async function agency(modules: ModuleKey[] = ["events", "quotes", "appointments"]) {
  const organization = await createOrganization(db, `Atelier 74j ${randomUUID()}`);
  for (const moduleKey of ["events", "budget", "quotes", "vendors", "guests", "appointments"] as const) {
    const enabled = modules.includes(moduleKey);
    await db.insert(organizationModules).values({ organizationId: organization.id, moduleKey, enabled }).onConflictDoUpdate({ target: [organizationModules.organizationId, organizationModules.moduleKey], set: { enabled } });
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
    expect(result && typeof result === "object" && ("error" in result || "errors" in result), JSON.stringify(result)).toBe(true);
  } catch (error) {
    expect((error as Error).message).toMatch(/^redirect:|^notFound$/);
  }
}

const quoteSettingsForm = (prefix: string) =>
  form({
    validityDays: "30",
    invoicePaymentTermDays: "30",
    upcomingHorizonDays: "60",
    advanceKindDefault: "",
    invoiceMentions: "Mentions fictives.",
    invoiceMentionsProfessional: "Mentions professionnelles fictives.",
    professionalPaymentTermDays: "30",
    latePenaltyRate: "",
    professionalDiscountTerms: "Néant",
    quotePrefix: prefix,
    invoicePrefix: "F",
    creditNotePrefix: "AV",
    receiptPrefix: "R",
  });

describe("UX-09 — Troisième vague : une rubrique de la titulaire se lit, ses actions sont refusées à l'équipe (lot 74j, critère 5)", () => {
  it("« Adresse d'envoi et réponses » : la collègue est refusée, la titulaire change l'adresse", async () => {
    const a = await agency();
    const before = await getSenderAddress(a.organizationId);
    sessionToken = a.member.token;
    await refused(() => saveSenderAddressAction({}, form({ localPart: "collegue-74j" })));
    expect((await getSenderAddress(a.organizationId)).localPart).toBe(before.localPart);
    sessionToken = a.owner.token;
    const localPart = `atelier-${randomUUID().slice(0, 8)}`;
    expect(await saveSenderAddressAction({}, form({ localPart }))).toEqual({ success: true });
    expect((await getSenderAddress(a.organizationId)).localPart).toBe(localPart);
  });

  it("« Qui envoie » (E-mails automatiques) : la collègue est refusée, le réglage ne bouge pas", async () => {
    const a = await agency();
    sessionToken = a.member.token;
    await refused(() => saveRelationMailSenderAction({}, form({ sender: "symbola" })));
    expect(await getRelationMailSender(a.organizationId)).toBe("planner");
    sessionToken = a.owner.token;
    expect(await saveRelationMailSenderAction({}, form({ sender: "symbola" }))).toMatchObject({ saved: true });
    expect(await getRelationMailSender(a.organizationId)).toBe("symbola");
  });

  it("« Marque et signature des e-mails » : la collègue est refusée, rien n'est écrit", async () => {
    const a = await agency();
    sessionToken = a.member.token;
    await refused(() => saveEmailBrandingAction({}, form({ font: "serif", footerLine: "Pied de la collègue", senderName: "", automaticSigner: "" })));
    expect((await getEmailBranding(a.organizationId)).footerLine).toBeNull();
  });

  it("le Comptable ne change aucun réglage d'équipe de la vague", async () => {
    const a = await agency();
    const reminders = await getReminderSettings(a.organizationId);
    sessionToken = a.accountant.token;
    await refused(() => saveReminderSettingsAction({}, form({ expiryReminderDays: "9", paymentReminderDays: "3", consumerRate: "" })));
    await refused(() => saveFollowUpDelaysAction({}, form({ quoteFollowUpDays: "9", prospectFollowUpDays: "9" })));
    await refused(() => saveBookingPageSettingAction({}, form({ slug: `compta-${randomUUID().slice(0, 6)}`, active: "on", privacyNotice: "" })));
    await refused(() => updateQuoteSettingsAction({}, quoteSettingsForm("COMPTA")));
    expect((await getReminderSettings(a.organizationId)).expiryReminderDays).toBe(reminders.expiryReminderDays);
    expect(await getBookingPage(a.organizationId)).toBeNull();
    expect((await getQuoteSettings(a.organizationId)).quotePrefix).not.toBe("COMPTA");
  });
});

describe("UX-09 — Troisième vague : B ne lit ni ne change un réglage de A (lot 74j, critère 5, SEC-10)", () => {
  it("les relances de paiement, les délais, la page de réservation et la série des devis enregistrés dans A ne touchent pas B", async () => {
    const a = await agency();
    const b = await agency();
    const before = { reminders: await getReminderSettings(b.organizationId), delays: await getFollowUpDelays(db, b.organizationId), quotes: await getQuoteSettings(b.organizationId) };
    // Un réglage d'équipe : la collègue de A l'enregistre, seul, comme l'écran l'envoie.
    sessionToken = a.member.token;
    expect(await saveReminderSettingsAction({}, form({ expiryReminderDays: "9", paymentReminderDays: "4, 11", consumerRate: "" }))).toEqual({ success: true });
    expect(await saveFollowUpDelaysAction({}, form({ quoteFollowUpDays: "11", prospectFollowUpDays: "12" }))).toEqual({ success: true });
    const slug = `atelier-a-${randomUUID().slice(0, 6)}`;
    expect(await saveBookingPageSettingAction({}, form({ slug, active: "on", privacyNotice: "" }))).toEqual({ success: true });
    expect(await updateQuoteSettingsAction({}, quoteSettingsForm("DA"))).toMatchObject({ success: true });

    expect((await getReminderSettings(a.organizationId)).paymentReminderDays).toEqual([4, 11]);
    expect((await getFollowUpDelays(db, a.organizationId)).quoteFollowUpDays).toBe(11);
    expect((await getBookingPage(a.organizationId))?.slug).toBe(slug);
    expect((await getQuoteSettings(a.organizationId)).quotePrefix).toBe("DA");

    expect(await getReminderSettings(b.organizationId)).toEqual(before.reminders);
    expect(await getFollowUpDelays(db, b.organizationId)).toEqual(before.delays);
    expect(await getQuoteSettings(b.organizationId)).toEqual(before.quotes);
    expect(await getBookingPage(b.organizationId)).toBeNull();

    // L'adresse de A est prise : B ne peut la reprendre, et l'erreur ne dit pas à qui elle est.
    sessionToken = b.owner.token;
    const taken = await saveBookingPageSettingAction({}, form({ slug, active: "on", privacyNotice: "" }));
    expect(taken).toEqual({ error: "errors.slugTaken" });
    expect(await getBookingPage(b.organizationId)).toBeNull();
  });
});

describe("UX-09 — Troisième vague : une rubrique d'un module non souscrit n'écrit rien (lot 74j, critère 5, ARC-06)", () => {
  it("sans Devis et factures, les relances de paiement et la numérotation refusent ; sans Rendez-vous, la page de réservation refuse", async () => {
    const a = await agency(["events"]);
    sessionToken = a.owner.token;
    await refused(() => saveReminderSettingsAction({}, form({ expiryReminderDays: "9", paymentReminderDays: "3", consumerRate: "" })));
    await refused(() => updateQuoteSettingsAction({}, quoteSettingsForm("OFF")));
    await refused(() => saveBookingPageSettingAction({}, form({ slug: `off-${randomUUID().slice(0, 6)}`, active: "on", privacyNotice: "" })));
    expect(await getBookingPage(a.organizationId)).toBeNull();
  });
});

describe("UX-09 — Troisième vague : un réglage isolé refusé n'écrit rien (lot 74j, critère 2, D7)", () => {
  it("une relance hors bornes et une adresse de réservation mal formée sont refusées ; la valeur d'avant reste", async () => {
    const a = await agency();
    sessionToken = a.owner.token;
    const before = await getReminderSettings(a.organizationId);
    expect(await saveReminderSettingsAction({}, form({ expiryReminderDays: "45", paymentReminderDays: before.paymentReminderDays.join(", "), consumerRate: "" }))).toEqual({ error: "errors.expiryReminderDays" });
    expect(await getReminderSettings(a.organizationId)).toEqual(before);
    expect(await saveBookingPageSettingAction({}, form({ slug: "x", active: "on", privacyNotice: "" }))).toHaveProperty("error");
    expect(await getBookingPage(a.organizationId)).toBeNull();
  });
});
