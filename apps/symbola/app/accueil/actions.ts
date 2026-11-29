"use server";

// Lot 32a (HUB-08, EVT-02, PAR-03 ; décisions D6 et D7) — actions de « Aujourd'hui » et du cockpit :
// cocher une tâche (avec « Annuler » pendant dix secondes), la rétablir, la reporter, noter la relance
// d'un prestataire (lot 65d). Contrôles côté serveur : session planner, organisation, module
// Évènements souscrit, identifiants valides ; le retour ne mène qu'à l'accueil ou à la fiche.
import { fieldErrors, translatedFieldErrors } from "@/lib/forms/field-validation";
import { postponeFieldsSchema } from "@/lib/forms/postpone-fields";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { formatCalendarDate, type Locale } from "@symbola/i18n";
import { getPlannerAuthContext } from "@/lib/auth-context";
import { isEventsModuleEnabled, isValidId } from "@/app/events/module-access";
import { z } from "zod";
import { EventTaskNotFoundError, updateEventTask } from "@/modules/events/service";
import { taskListViewer } from "@/lib/event-visibility";
import { addDays, loadReminderContext, noteReminder, parisDayOf, undoReminder, vendorReminderMessage, type ReminderAccess } from "@/lib/vendors/vendor-reminder";
import { variableToken } from "@/modules/hub/service";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

async function access(): Promise<{ organizationId: string; userId: string } | null> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return null;
  if (!(await isEventsModuleEnabled(auth.user.organizationId))) return null;
  return { organizationId: auth.user.organizationId, userId: auth.user.id };
}

// Jamais une adresse venue du formulaire : l'accueil, ou la synthèse de l'évènement.
function returnPath(formData: FormData, eventId: string): string {
  return formData.get("returnTo") === "event" ? `/events/${eventId}` : "/";
}

function refresh(eventId: string): void {
  revalidatePath("/");
  revalidatePath(`/events/${eventId}`);
  revalidatePath("/taches");
}

// D7 : la tâche est faite tout de suite ; l'écran propose « Annuler » pendant dix secondes.
export async function completeTaskAction(formData: FormData): Promise<void> {
  const allowed = await access();
  const eventId = String(formData.get("eventId") ?? "");
  const taskId = String(formData.get("taskId") ?? "");
  if (!allowed || !isValidId(eventId) || !isValidId(taskId)) return;
  try {
    await updateEventTask({ organizationId: allowed.organizationId, taskId, done: true });
  } catch (error) {
    if (error instanceof EventTaskNotFoundError) return;
    throw error;
  }
  refresh(eventId);
  redirect(`${returnPath(formData, eventId)}?${new URLSearchParams({ fait: taskId, evenement: eventId }).toString()}`);
}

export async function undoTaskAction(formData: FormData): Promise<void> {
  const allowed = await access();
  const eventId = String(formData.get("eventId") ?? "");
  const taskId = String(formData.get("taskId") ?? "");
  if (!allowed || !isValidId(eventId) || !isValidId(taskId)) return;
  try {
    await updateEventTask({ organizationId: allowed.organizationId, taskId, done: false });
  } catch (error) {
    if (error instanceof EventTaskNotFoundError) return;
    throw error;
  }
  refresh(eventId);
  redirect(returnPath(formData, eventId));
}

// Lot 70b (UX-10) : `fieldErrors`, les erreurs de saisie traduites, sous le champ.
export type PostponeState = { error?: string; message?: string; fieldErrors?: Record<string, string> };

// Cockpit : « Reporter » une tâche à une nouvelle date.
export async function postponeTaskAction(_prev: PostponeState, formData: FormData): Promise<PostponeState> {
  const t = await getTranslations("Events");
  const allowed = await access();
  if (!allowed) return { error: t("unauthenticated") };
  const eventId = String(formData.get("eventId") ?? "");
  const taskId = String(formData.get("taskId") ?? "");
  const dueDate = String(formData.get("dueDate") ?? "");
  if (!isValidId(eventId) || !isValidId(taskId)) return { error: t("taskNotFound") };
  const invalid = fieldErrors(postponeFieldsSchema, { dueDate });
  if (invalid.length > 0) return { fieldErrors: translatedFieldErrors(invalid, await getTranslations("Validation")) };
  try {
    await updateEventTask({ organizationId: allowed.organizationId, taskId, dueDate });
  } catch (error) {
    if (error instanceof EventTaskNotFoundError) return { error: t("taskNotFound") };
    if (error instanceof RangeError) return { error: t("invalidDate") };
    throw error;
  }
  refresh(eventId);
  const tToday = await getTranslations("Today");
  return { message: tToday("cockpit.postponed", { date: formatCalendarDate(dueDate, (await getLocale()) as Locale) }) };
}

// Lot 65d (PRE-02, HUB-08 ; M16) : « Noter une relance » remplace « Relancer ». Rien n'est envoyé ni
// ouvert d'office : la planner déclare comment et quand elle a relancé, et quand y revenir.
// Lot 73e (V14, P10, P11 ; page 21) : « Relancer… », une fenêtre en deux temps — le joindre (contact,
// téléphone, e-mail, message prêt, visible), puis noter ce qui a été fait. Ses textes, son contact et son
// message arrivent ici en un appel (espace « VendorReminder », réservé au serveur : rien de plus dans le
// poids de chaque page). La même fenêtre pour toutes les agences, même en « Symbola les envoie pour moi »
// (ADR 0110) : aucun bouton d'envoi, rien ne part de Symbola.
export type ReminderDialog = {
  labels: Record<string, string>;
  vendorName: string;
  subtitle: string;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  // Le message type : le modèle de relance de l'agence, sinon le texte de départ (lot 73f, P10) ; missingNote
  // nomme les variables restées sans valeur (pas de contact sur la fiche…).
  subject: string;
  body: string;
  missingNote: string | null;
  today: string;
};
// Le nom du 65d, gardé pour les appels qui ne lisent que le message.
export type ReminderDraft = ReminderDialog | null;

const REMINDER_LABEL_KEYS = [
  "back",
  "close",
  "loading",
  "unavailable",
  "reach",
  "noContact",
  "callLabel",
  "messageLabel",
  "copy",
  "copied",
  "copyFailed",
  "openMail",
  "nothingSent",
  "noteStep",
  "how",
  "channels.phone",
  "channels.email",
  "channels.sms",
  "channels.in_person",
  "chosenCopy",
  "chosenMail",
  "chosenPhone",
  "channelMissing",
  "on",
  "recall",
  "recallOptions.2",
  "recallOptions.3",
  "recallOptions.7",
  "recallOptions.14",
  "recallOptions.none",
  "note",
  "notePlaceholder",
  "cancel",
  "save",
  "requiredLegend",
  "undo",
  "undone",
  "undoFailed",
] as const;

async function reminderAccess(): Promise<ReminderAccess | null> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return null;
  if (!(await isEventsModuleEnabled(auth.user.organizationId))) return null;
  const viewer = await taskListViewer({ user: { id: auth.user.id, role: auth.user.role, organizationId: auth.user.organizationId } });
  return { organizationId: auth.user.organizationId, userId: auth.user.id, viewer };
}

// La fenêtre « Relancer… » : ses textes, le contact de la fiche, le message type (le contrat attendu d'un
// prestataire retenu, sinon son devis). Rien pour un prestataire d'un autre évènement, d'une autre
// organisation ou d'un mariage hors de l'équipe, sans dire pourquoi.
export async function vendorReminderDraftAction(input: { eventId: string; candidateId: string }): Promise<ReminderDraft> {
  const allowed = await reminderAccess();
  if (!allowed || !isValidId(input.eventId) || !isValidId(input.candidateId)) return null;
  const context = await loadReminderContext(allowed, input);
  if (!context) return null;
  const tReminder = await getTranslations("VendorReminder");
  const locale = (await getLocale()) as Locale;
  // Lot 73f (P10) : le modèle de relance de l'agence, sinon le texte de départ, rempli ; une variable sans
  // valeur est dite sous le message, qui reste copiable (critère 4).
  const messageLocale = locale === "en" ? "en" : "fr";
  const message = await vendorReminderMessage(allowed.organizationId, context, { locale: messageLocale, eventDateLabel: context.eventDate ? formatCalendarDate(context.eventDate, locale) : null });
  const today = parisDayOf(new Date());
  const last = context.lastReminder;
  const short = (day: string) => formatShortDay(day, locale);
  const parts = [
    tReminder(context.contract ? "subtitleContract" : "subtitleQuote", { slot: context.slotLabel, couple: context.couple }),
    ...(context.retainedOn ? [tReminder("retainedOn", { date: short(context.retainedOn) })] : []),
    last ? tReminder("lastReminder", { when: last.remindedOn === today ? tReminder("todayWord") : short(last.remindedOn), channel: last.channel }) : tReminder("noReminderYet"),
  ];
  const labels: Record<string, string> = Object.fromEntries(REMINDER_LABEL_KEYS.map((key) => [key, tReminder(key)]));
  labels.title = tReminder("title", { vendor: context.vendorName });
  return {
    labels,
    vendorName: context.vendorName,
    subtitle: parts.join(" · "),
    contactName: context.contact?.contactName ?? null,
    phone: context.contact?.phone ?? null,
    email: context.contact?.email ?? null,
    subject: message.subject,
    body: message.body,
    missingNote: message.missing.length > 0 ? tReminder("missingValues", { variables: message.missing.map((key) => variableToken(key, messageLocale)).join(", ") }) : null,
    today,
  };
}

// « mar. 18 nov. » : une date sans heure, lue en UTC.
function formatShortDay(day: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00.000Z`));
}

// saved : le message de retour (« Relance de … notée. ») et son détail (« Rappel le … sur « Aujourd'hui » ») ;
// reminderId : pour « Annuler » dix secondes ; channelError : l'erreur sous « Comment ? ».
export type NoteReminderState = { saved?: string; savedDetail?: string; reminderId?: string; error?: string; channelError?: string };

const reminderSchema = z.object({
  eventId: z.uuid(),
  candidateId: z.uuid(),
  channel: z.enum(["phone", "email", "sms", "in_person"]),
  remindedOn: z.string().regex(DATE_PATTERN),
  recallDays: z.enum(["none", "2", "3", "7", "14"]),
  note: z.string().max(2000),
});

export async function noteVendorReminderAction(_prev: NoteReminderState, formData: FormData): Promise<NoteReminderState> {
  const t = await getTranslations("VendorReminder");
  const tEvents = await getTranslations("Events");
  const allowed = await reminderAccess();
  if (!allowed) return { error: tEvents("unauthenticated") };
  // Sans moyen choisi, l'erreur s'écrit sous la question (critère 7) ; rien n'est coché d'avance.
  if (!formData.get("channel")) return { channelError: t("channelMissing") };
  const parsed = reminderSchema.safeParse({
    eventId: formData.get("eventId"),
    candidateId: formData.get("candidateId"),
    channel: formData.get("channel"),
    remindedOn: formData.get("remindedOn"),
    recallDays: formData.get("recallDays"),
    note: formData.get("note") ?? "",
  });
  if (!parsed.success) return { error: t("invalid") };
  const { eventId, candidateId, channel, remindedOn, recallDays, note } = parsed.data;
  const recallOn = recallDays === "none" ? null : addDays(remindedOn, Number(recallDays));
  const outcome = await noteReminder(allowed, { eventId, candidateId, channel, remindedOn, recallOn, note });
  if (outcome.status === "not_found") return { error: tEvents("eventNotFound") };
  // Lot 33b (HUB-10) : rien ne part vers un tiers depuis un évènement fictif.
  if (outcome.status === "demo") return { error: tEvents("demoNoSend") };
  if (outcome.status === "invalid") return { error: t("invalid") };
  refresh(eventId);
  const locale = (await getLocale()) as Locale;
  return {
    saved: t("saved", { vendor: outcome.vendorName }),
    ...(recallOn ? { savedDetail: t("savedRecall", { date: formatCalendarDate(recallOn, locale) }) } : {}),
    reminderId: outcome.reminderId,
  };
}

// « Annuler » dix secondes après « Noter la relance » : la relance et sa note disparaissent.
export async function undoVendorReminderAction(input: { eventId: string; reminderId: string }): Promise<{ ok: boolean; message: string }> {
  const t = await getTranslations("VendorReminder");
  const allowed = await reminderAccess();
  if (!allowed || !isValidId(input.eventId) || !isValidId(input.reminderId)) return { ok: false, message: t("undoFailed") };
  if (!(await undoReminder(allowed, { reminderId: input.reminderId }))) return { ok: false, message: t("undoFailed") };
  refresh(input.eventId);
  return { ok: true, message: t("undone") };
}
