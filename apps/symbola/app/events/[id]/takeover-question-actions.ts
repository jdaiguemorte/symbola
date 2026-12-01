"use server";

// Lot 78c (EVT-02, UX-01, UX-06, SEC-12, SEC-13 ; recette du 01/12, R04 ; ADR 0127) — les réponses aux
// questions de « À compléter après la reprise ». « Non » écarte un point pour de bon (hub.takeovers,
// migration 0248) ; « Revenir sur ce point » le rouvre ; trois réponses s'enregistrent sur place : un contrat
// de prestataire signé, l'heure de fin d'un moment, le nombre d'invités. Session, organisation, module et
// visibilité de l'évènement (lot 52) vérifiés côté serveur ; le prestataire et le moment répondus doivent
// être ceux que la question a posés pour cet évènement (rien d'un autre évènement ne s'écrit ici).
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { contractPointKey, isDismissablePoint } from "@symbola/contracts";
import { appDatabase } from "@symbola/db/client";
import { getPlannerAuthContext } from "@/lib/auth-context";
import { canSeeEvent, taskListViewer } from "@/lib/event-visibility";
import { eventChecklistFacts } from "@/lib/takeover/checklist";
import { EventArchivedError, getEvent, setEventIdentity, setProgramItemEndTime, updateVendorCandidate } from "@/modules/events/service";
import { getEventTakeover, setTakeoverPointDismissed, TakeoverNotFoundError, TakeoverPointInvalidError } from "@/modules/hub/service";
import { isEventsModuleEnabled, isValidId } from "../module-access";

export type TakeoverQuestionState = { ok?: boolean; error?: string; at?: number };

type Access = { organizationId: string; userId: string; eventId: string; takeoverId: string; viewer: Awaited<ReturnType<typeof taskListViewer>> };

async function questionAccess(formData: FormData): Promise<Access | { error: string }> {
  const t = await getTranslations("TakeoverSheet.questions.error");
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return { error: t("session") };
  const organizationId = auth.user.organizationId;
  if (!(await isEventsModuleEnabled(organizationId))) return { error: t("notFound") };
  const eventId = String(formData.get("eventId") ?? "");
  if (!isValidId(eventId)) return { error: t("notFound") };
  const user = { id: auth.user.id, role: auth.user.role, organizationId };
  // Lot 52 (SEC-13) : un évènement hors de vue répond comme un évènement inexistant.
  if (auth.user.role === "member" && !(await canSeeEvent({ user }, eventId))) return { error: t("notFound") };
  const viewer = await taskListViewer({ user });
  const takeover = await getEventTakeover(appDatabase(), organizationId, eventId, viewer);
  if (!takeover?.id) return { error: t("notFound") };
  return { organizationId, userId: auth.user.id, eventId, takeoverId: takeover.id, viewer };
}

function done(eventId: string): TakeoverQuestionState {
  revalidatePath(`/events/${eventId}`);
  return { ok: true, at: Date.now() };
}

async function failure(error: unknown): Promise<TakeoverQuestionState> {
  const t = await getTranslations("TakeoverSheet.questions.error");
  if (error instanceof EventArchivedError) return { error: t("archived"), at: Date.now() };
  if (error instanceof TakeoverNotFoundError || error instanceof TakeoverPointInvalidError) return { error: t("notFound"), at: Date.now() };
  if (error instanceof RangeError) return { error: t("invalid"), at: Date.now() };
  throw error;
}

// « Non » (dismissed = 1) ou « Revenir sur ce point » (dismissed = 0). Pour un contrat, le prestataire est
// celui d'un contrat encore à demander sur cet évènement.
export async function dismissTakeoverPointAction(_previous: TakeoverQuestionState, formData: FormData): Promise<TakeoverQuestionState> {
  const access = await questionAccess(formData);
  if ("error" in access) return { error: access.error, at: Date.now() };
  const t = await getTranslations("TakeoverSheet.questions.error");
  const point = String(formData.get("point") ?? "");
  const candidateId = String(formData.get("candidateId") ?? "");
  const restoring = formData.get("dismissed") === "0";
  // « Revenir sur ce point » des contrats : tous les prestataires écartés reviennent.
  const key = point === "contracts" ? (isValidId(candidateId) ? contractPointKey(candidateId) : restoring ? "contracts" : "") : point;
  if (key !== "contracts" && !isDismissablePoint(key)) return { error: t("notFound"), at: Date.now() };
  if (point === "contracts" && !restoring) {
    const facts = await eventChecklistFacts(access.organizationId, access.eventId);
    if (!facts?.contractVendors?.some((vendor) => vendor.candidateId === candidateId)) return { error: t("notFound"), at: Date.now() };
  }
  try {
    await setTakeoverPointDismissed(appDatabase(), { organizationId: access.organizationId, takeoverId: access.takeoverId, point: key, dismissed: !restoring, viewer: access.viewer });
  } catch (error) {
    return failure(error);
  }
  return done(access.eventId);
}

// « Oui, il est signé » : le prestataire retenu passe à « Contrat signé », comme dans « Budget et prestataires ».
export async function markTakeoverContractSignedAction(_previous: TakeoverQuestionState, formData: FormData): Promise<TakeoverQuestionState> {
  const access = await questionAccess(formData);
  if ("error" in access) return { error: access.error, at: Date.now() };
  const t = await getTranslations("TakeoverSheet.questions.error");
  const candidateId = String(formData.get("candidateId") ?? "");
  const facts = await eventChecklistFacts(access.organizationId, access.eventId);
  if (!isValidId(candidateId) || !facts?.contractVendors?.some((vendor) => vendor.candidateId === candidateId)) return { error: t("notFound"), at: Date.now() };
  try {
    await updateVendorCandidate({ organizationId: access.organizationId, candidateId, status: "contract_signed", changedByUserId: access.userId });
  } catch (error) {
    return failure(error);
  }
  return done(access.eventId);
}

// « Il finit à quelle heure ? » : un moment de cet évènement encore sans heure de fin.
export async function saveTakeoverEndTimeAction(_previous: TakeoverQuestionState, formData: FormData): Promise<TakeoverQuestionState> {
  const access = await questionAccess(formData);
  if ("error" in access) return { error: access.error, at: Date.now() };
  const t = await getTranslations("TakeoverSheet.questions.error");
  const itemId = String(formData.get("itemId") ?? "");
  const endTime = String(formData.get("endTime") ?? "").trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime)) return { error: t("time"), at: Date.now() };
  const facts = await eventChecklistFacts(access.organizationId, access.eventId);
  if (!isValidId(itemId) || !facts?.endTimeItems?.some((item) => item.id === itemId)) return { error: t("notFound"), at: Date.now() };
  try {
    await setProgramItemEndTime(access.organizationId, access.eventId, itemId, endTime);
  } catch (error) {
    return failure(error);
  }
  return done(access.eventId);
}

// « Combien d'invités attendez-vous ? » : une estimation, de 1 à 100 000.
export async function saveTakeoverGuestsAction(_previous: TakeoverQuestionState, formData: FormData): Promise<TakeoverQuestionState> {
  const access = await questionAccess(formData);
  if ("error" in access) return { error: access.error, at: Date.now() };
  const t = await getTranslations("TakeoverSheet.questions.error");
  const raw = String(formData.get("guests") ?? "").trim();
  const guests = /^\d{1,6}$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(guests) || guests < 1 || guests > 100_000) return { error: t("guests"), at: Date.now() };
  const event = await getEvent(access.organizationId, access.eventId);
  if (!event) return { error: t("notFound"), at: Date.now() };
  try {
    await setEventIdentity(access.organizationId, access.eventId, { guestsEstimated: guests, guestsConfirmed: event.guestsConfirmed, style: event.style, notes: event.notes });
  } catch (error) {
    return failure(error);
  }
  return done(access.eventId);
}
