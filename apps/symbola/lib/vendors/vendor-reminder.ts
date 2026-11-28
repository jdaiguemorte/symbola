// Lot 73e (PRE-02, HUB-08, SEC-12, SEC-13 ; spécification du lot 73, § 5.5, critères 6 à 9 ; V14, P5, P10,
// P11) — le cœur de « Relancer… », sans texte : ce que la fenêtre montre (le prestataire, son poste, ses
// mariés, depuis quand il est retenu, sa dernière relance, le contact de sa fiche), noter la relance et
// l'annuler. Les actions de l'écran (app/accueil/actions.ts) traduisent.
//
// Contrôles : l'organisation (RLS), l'équipe d'une Planner restreinte (lot 52) — un mariage hors de sa vue,
// un prestataire d'un autre mariage ou d'une autre organisation répondent comme s'ils n'existaient pas
// (SEC-13) ; rien ne se note sur un mariage de démonstration (HUB-10). Rien ne part de Symbola (P11).
import { appDatabase } from "@symbola/db/client";
import { ENGAGED_CANDIDATE_STATUSES } from "@symbola/contracts";
import {
  canViewEvent,
  DemoEventRestrictionError,
  eventNames,
  getEvent,
  listEventVendorSlots,
  listLastVendorReminders,
  listVendorCandidates,
  recordVendorReminder,
  undoVendorReminder,
  VendorCandidateNotFoundError,
  type VendorReminderChannel,
} from "@/modules/events/service";
import { getDocumentHeader, isModuleEnabled } from "@/modules/hub/service";
import { getVendorContacts } from "@/modules/vendors/service";

export type ReminderAccess = { organizationId: string; userId: string; viewer: { userId: string; role: "owner" | "member"; allPlannersSeeAll: boolean } };

export type ReminderContext = {
  vendorName: string;
  slotLabel: string;
  couple: string;
  eventDate: string | null;
  organizationName: string;
  // Retenu (ou au-delà) : le contrat est attendu ; sinon, le devis.
  contract: boolean;
  // Date de Paris où il a été retenu ; null avant le lot 73a (P6).
  retainedOn: string | null;
  lastReminder: { remindedOn: string; channel: VendorReminderChannel; recallOn: string | null } | null;
  contact: { contactName: string | null; phone: string | null; email: string | null } | null;
};

export function parisDayOf(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
}

async function visible(access: ReminderAccess, eventId: string): Promise<boolean> {
  return canViewEvent(access.organizationId, access.viewer, eventId);
}

export async function loadReminderContext(access: ReminderAccess, input: { eventId: string; candidateId: string }): Promise<ReminderContext | null> {
  if (!(await visible(access, input.eventId))) return null;
  const event = await getEvent(access.organizationId, input.eventId);
  if (!event) return null;
  const candidate = (await listVendorCandidates(access.organizationId, input.eventId)).find((entry) => entry.id === input.candidateId);
  if (!candidate || candidate.status === "dismissed") return null;
  const db = appDatabase();
  const [slots, reminders, header, vendorsEnabled] = await Promise.all([
    listEventVendorSlots(access.organizationId, input.eventId),
    listLastVendorReminders(access.organizationId, input.eventId),
    getDocumentHeader(db, access.organizationId),
    candidate.vendorId ? isModuleEnabled(db, access.organizationId, "vendors") : Promise.resolve(false),
  ]);
  const card = candidate.vendorId && vendorsEnabled ? ((await getVendorContacts(access.organizationId, [candidate.vendorId]))[0] ?? null) : null;
  const contract = ENGAGED_CANDIDATE_STATUSES.includes(candidate.status);
  return {
    vendorName: candidate.vendorName,
    slotLabel: slots.find((slot) => slot.id === candidate.vendorSlotId)?.label ?? "",
    couple: eventNames(event.clients, event.name),
    eventDate: event.eventDate,
    organizationName: header?.organizationName ?? "",
    contract,
    retainedOn: contract && candidate.retainedAt ? parisDayOf(new Date(candidate.retainedAt)) : null,
    lastReminder: reminders.get(candidate.id) ?? null,
    contact: card ? { contactName: card.contactName, phone: card.phone, email: card.email } : null,
  };
}

export type NoteReminderInput = { eventId: string; candidateId: string; channel: VendorReminderChannel; remindedOn: string; recallOn: string | null; note: string; today?: string };
export type NoteReminderOutcome = { status: "noted"; reminderId: string; vendorName: string } | { status: "not_found" } | { status: "demo" } | { status: "invalid" };

export async function noteReminder(access: ReminderAccess, input: NoteReminderInput): Promise<NoteReminderOutcome> {
  if (!(await visible(access, input.eventId))) return { status: "not_found" };
  try {
    const recorded = await recordVendorReminder({
      organizationId: access.organizationId,
      eventId: input.eventId,
      candidateId: input.candidateId,
      userId: access.userId,
      channel: input.channel,
      remindedOn: input.remindedOn,
      recallOn: input.recallOn,
      note: input.note,
      ...(input.today ? { today: input.today } : {}),
    });
    return { status: "noted", reminderId: recorded.reminderId, vendorName: recorded.vendorName };
  } catch (error) {
    if (error instanceof VendorCandidateNotFoundError) return { status: "not_found" };
    if (error instanceof DemoEventRestrictionError) return { status: "demo" };
    if (error instanceof RangeError) return { status: "invalid" };
    throw error;
  }
}

// « Annuler » dix secondes : seulement la personne qui l'a notée, dans son organisation (le service le vérifie).
export async function undoReminder(access: ReminderAccess, input: { reminderId: string; now?: Date }): Promise<boolean> {
  return undoVendorReminder({ organizationId: access.organizationId, userId: access.userId, reminderId: input.reminderId, ...(input.now ? { now: input.now } : {}) });
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
