// Lot 73f (PRE-02, HUB-21, SEC-10 à SEC-13 ; spécification du lot 73, § 5.6, critères 2 à 4 ; P10) — le
// message de « Relancer… » vient du modèle de relance de l'agence, contre un vrai PostgreSQL (RLS) : modifié,
// il sert aussitôt ; renommé, il sert encore ; supprimé, le texte de départ prend le relais ; une variable sans
// valeur est nommée. Abus : le modèle d'une autre organisation ne sert jamais.
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createOrganization } from "@symbola/auth";
import { createAppConnection, type AppDatabase } from "@symbola/db/client";
import { addEventVendorSlot, addVendorCandidate, createProspect, createProspectSource, updateVendorCandidate } from "@/modules/events/service";
import { deleteMessageTemplate, ensureVendorReminderTemplates, listMessageTemplates, saveMessageTemplate } from "@/modules/hub/service";
import { createVendor } from "@/modules/vendors/service";
import { loadReminderContext, vendorReminderMessage, type ReminderAccess } from "./vendor-reminder";

const plannerId = randomUUID();

async function withDb<T>(fn: (db: AppDatabase) => Promise<T>): Promise<T> {
  const { sql, db } = createAppConnection();
  try {
    return await fn(db);
  } finally {
    await sql.end();
  }
}

async function agency(options: { contact?: boolean } = {}) {
  const organizationId = (await withDb((db) => createOrganization(db, `Org ${randomUUID()}`))).id;
  const source = await createProspectSource(organizationId, "Salon");
  const lea = (await createProspect({ organizationId, createdByUserId: plannerId, prospectSourceId: source.id, clients: [{ firstName: "Léa", lastName: null }, { firstName: "Maxime", lastName: null }], eventDate: "2099-06-12" })).id;
  const caterer = await addEventVendorSlot(organizationId, lea, "Traiteur");
  const haddad = (await createVendor(organizationId, options.contact === false ? { name: "Maison Haddad" } : { name: "Maison Haddad", contactName: "Karim Haddad", email: "contact@maison-haddad.example" })).vendor;
  const candidate = await addVendorCandidate({ organizationId, eventId: lea, vendorSlotId: caterer.id, vendorName: "Maison Haddad", vendorId: haddad.id });
  const access: ReminderAccess = { organizationId, userId: plannerId, viewer: { userId: plannerId, role: "owner", allPlannersSeeAll: true } };
  const message = async () => {
    const context = (await loadReminderContext(access, { eventId: lea, candidateId: candidate.id }))!;
    return vendorReminderMessage(organizationId, context, { locale: "fr", eventDateLabel: "12 juin 2099" });
  };
  const retain = () => updateVendorCandidate({ organizationId, candidateId: candidate.id, status: "retained", changedByUserId: plannerId });
  return { organizationId, message, retain };
}

describe("PRE-02, HUB-21 — « Relancer… » part du modèle de relance de l'agence (lot 73f, P10)", () => {
  it("sans modèle enregistré : le texte de départ du devis (en comparaison), puis du contrat (retenu), rempli", async () => {
    const context = await agency();
    const quote = await context.message();
    expect(quote).toMatchObject({ templateId: null, subject: "Votre devis — Léa & Maxime", missing: [] });
    expect(quote.body.startsWith("Bonjour Karim Haddad,\n\nNous attendons le devis de Maison Haddad pour « Traiteur » (Léa & Maxime, le 12 juin 2099).")).toBe(true);
    await context.retain();
    expect((await context.message()).subject).toBe("Contrat à signer — Léa & Maxime");
  });

  it("critères 2 et 3 : modifié et renommé, le modèle de l'agence sert aussitôt ; supprimé, le texte de départ revient, sans erreur", async () => {
    const context = await agency();
    await context.retain();
    await ensureVendorReminderTemplates(context.organizationId, "fr");
    const contract = (await listMessageTemplates(context.organizationId)).find((template) => template.starterKey === "vendor_contract_reminder")!;
    await saveMessageTemplate({ organizationId: context.organizationId, templateId: contract.id, name: "Mon contrat", eventTypeId: null, subject: "Où en est le contrat, {{prénom}} ?", body: "{{prestataire}}, {{poste}}, {{clients}}, {{date_évènement}}." });
    expect(await context.message()).toMatchObject({ templateId: contract.id, subject: "Où en est le contrat, Karim Haddad ?", body: "Maison Haddad, Traiteur, Léa & Maxime, 12 juin 2099.", missing: [] });
    await deleteMessageTemplate(context.organizationId, contract.id);
    expect(await context.message()).toMatchObject({ templateId: null, subject: "Contrat à signer — Léa & Maxime" });
  });

  it("critère 4 : sans contact sur la fiche, {{prénom}} reste écrit et est nommé ; le message reste là", async () => {
    const context = await agency({ contact: false });
    const message = await context.message();
    expect(message.missing).toContain("first_name");
    expect(message.body).toContain("Bonjour {{prénom}},");
  });

  it("abus : le modèle de relance d'une autre organisation ne sert jamais", async () => {
    const ours = await agency();
    const theirs = await agency();
    await ensureVendorReminderTemplates(theirs.organizationId, "fr");
    const quote = (await listMessageTemplates(theirs.organizationId)).find((template) => template.starterKey === "vendor_quote_reminder")!;
    await saveMessageTemplate({ organizationId: theirs.organizationId, templateId: quote.id, name: quote.name, eventTypeId: null, subject: "Texte de l'autre agence", body: "{{prestataire}}" });
    expect(await ours.message()).toMatchObject({ templateId: null, subject: "Votre devis — Léa & Maxime" });
  });
});
