// Lot 38a (MSG-01, MSG-02 ; D5, D6, D8 ; ADR 0072) — règles pures des modèles d'e-mails. Chaque
// nature d'e-mail a ses variables, dont certaines indispensables ; une variable s'écrit en
// français ou en anglais (« {{prénom}} », « {{first_name}} »). Le rendu remplace les variables,
// découpe le texte en paragraphes (un paragraphe fait du seul lien devient un bouton) et nomme
// chaque variable employée sans valeur : un tel e-mail ne part pas.
import { createHash } from "node:crypto";
import { MESSAGE_VARIABLES, VENDOR_REMINDER_STARTER_KEYS, VENDOR_REMINDER_VARIABLES, type EmailLocale, type EmailRecipient, type EmailTemplateKind, type EmailTemplateText, type EmailTemplateVariableView, type EmailValues, type EmailVariable, type RecipientsReview } from "@symbola/contracts";

export const EMAIL_SUBJECT_MAX = 200;
export const EMAIL_BODY_MAX = 5000;

const TOKENS: Record<EmailVariable, Record<EmailLocale, string>> = {
  first_name: { fr: "prénom", en: "first_name" },
  organization: { fr: "organisation", en: "organization" },
  event: { fr: "évènement", en: "event" },
  event_date: { fr: "date_évènement", en: "event_date" },
  clients: { fr: "clients", en: "clients" },
  link: { fr: "lien", en: "link" },
  valid_until: { fr: "valable_jusqu_au", en: "valid_until" },
  tasks: { fr: "tâches", en: "tasks" },
  quote_number: { fr: "numéro_devis", en: "quote_number" },
  version: { fr: "version", en: "version" },
  place: { fr: "lieu", en: "place" },
  slot: { fr: "poste", en: "slot" },
  deadline: { fr: "date_limite", en: "deadline" },
  link_available: { fr: "lien_disponible", en: "link_available" },
  link_unavailable: { fr: "lien_indisponible", en: "link_unavailable" },
  appointment: { fr: "rendez_vous", en: "appointment" },
  appointment_date: { fr: "date_rendez_vous", en: "appointment_date" },
  // Lot 43 (FAC-08, FAC-09 ; D10).
  amount: { fr: "montant", en: "amount" },
  due_date: { fr: "échéance", en: "due_date" },
  reference: { fr: "référence", en: "reference" },
  iban: { fr: "iban", en: "iban" },
  bic: { fr: "bic", en: "bic" },
  penalties: { fr: "pénalités", en: "penalties" },
  // Lot 45 (CRM-05, POR-07) : brochure, page de réservation, nom du questionnaire.
  brochure: { fr: "brochure", en: "brochure" },
  booking_link: { fr: "lien_rendez_vous", en: "booking_link" },
  questionnaire: { fr: "questionnaire", en: "questionnaire" },
  // Lot 52 (EVT-06, SEC-08) : renfort du jour J, alertes de sécurité.
  valid_from: { fr: "valable_à_partir_du", en: "valid_from" },
  device: { fr: "appareil", en: "device" },
  date_time: { fr: "date_heure", en: "date_time" },
  change: { fr: "changement", en: "change" },
  // Lot 53 (HUB-24, HUB-15) : le terme des clients du type d'évènement, le récapitulatif, l'alerte.
  client_term: { fr: "terme_clients", en: "client_term" },
  digest: { fr: "récapitulatif", en: "digest" },
  alert: { fr: "alerte", en: "alert" },
  // Lot 55 (MSG-03, POR-06) : le nom du sujet de discussion.
  topic: { fr: "sujet", en: "topic" },
  // Lot 66b (JRJ-01) : le programme du jour (ou du poste), les contacts du jour, ce qui reste ouvert.
  program: { fr: "programme", en: "program" },
  day_contacts: { fr: "contacts_du_jour", en: "day_contacts" },
  open_items: { fr: "points_ouverts", en: "open_items" },
  // Lot 73f (PRE-02 ; P10) : le prestataire relancé, dans ses deux modèles de relance seulement.
  vendor: { fr: "prestataire", en: "vendor" },
};

// Variables dont la valeur est une adresse : seules dans leur paragraphe, elles deviennent un bouton.
const LINK_VARIABLES: ReadonlySet<EmailVariable> = new Set(["link", "link_available", "link_unavailable"]);

const BY_TOKEN = new Map<string, EmailVariable>(
  (Object.entries(TOKENS) as [EmailVariable, Record<EmailLocale, string>][]).flatMap(([key, names]) => [
    [names.fr, key],
    [names.en, key],
  ]),
);

type KindRules = { variables: EmailVariable[]; required: EmailVariable[]; button: "space" | "sign" | "answer" | "manage" | "request" | "roadmap" | "questionnaire" | "open" | "dayOf" | "confirm" | "notMe" | "account" | "message" | null };

export const EMAIL_TEMPLATE_RULES: Record<EmailTemplateKind, KindRules> = {
  client_link: { variables: ["first_name", "organization", "event", "client_term", "link", "valid_until"], required: ["link"], button: "space" },
  client_link_renewed: { variables: ["first_name", "organization", "event", "client_term", "link", "valid_until"], required: ["link"], button: "space" },
  vendor_link: { variables: ["first_name", "organization", "event", "clients", "client_term", "event_date", "link", "valid_until"], required: ["link"], button: "space" },
  vendor_link_renewed: { variables: ["first_name", "organization", "event", "clients", "client_term", "event_date", "link", "valid_until"], required: ["link"], button: "space" },
  task_reminder: { variables: ["first_name", "organization", "event", "event_date", "tasks"], required: ["tasks"], button: null },
  // Lot 46 (RDV-03, D10) : le lien de gestion du rendez-vous (report, annulation, sans compte).
  appointment_confirmed: { variables: ["first_name", "organization", "appointment", "appointment_date", "place", "link"], required: ["link"], button: "manage" },
  appointment_reminder: { variables: ["first_name", "organization", "appointment", "appointment_date", "place", "link"], required: ["link"], button: "manage" },
  appointment_rescheduled: { variables: ["first_name", "organization", "appointment", "appointment_date", "place", "link"], required: ["link"], button: "manage" },
  appointment_cancelled: { variables: ["first_name", "organization", "appointment", "appointment_date"], required: [], button: null },
  quote_signature: { variables: ["first_name", "organization", "quote_number", "link"], required: ["link"], button: "sign" },
  contract_signature: { variables: ["first_name", "organization", "quote_number", "link"], required: ["link"], button: "sign" },
  order_first: { variables: ["first_name", "organization", "quote_number"], required: [], button: null },
  signed_copy: { variables: ["first_name", "organization", "quote_number"], required: [], button: null },
  program_published: { variables: ["first_name", "organization", "event", "event_date", "clients", "version"], required: ["version"], button: null },
  // Lot 49 (INV-03, INV-04 ; D4, D10) : le lien personnel de l'invité devient le bouton « Répondre ».
  guest_invitation: { variables: ["first_name", "organization", "event", "event_date", "clients", "link", "valid_until"], required: ["link"], button: "answer" },
  guest_reminder: { variables: ["first_name", "organization", "event", "event_date", "clients", "link", "valid_until"], required: ["link"], button: "answer" },
  // Lot 44 (CRM-01 ; D7) : à la titulaire, le lien vers la fiche du prospect devient « Voir la demande » ;
  // ni le nom, ni les coordonnées, ni le message du prospect (SEC-20).
  prospect_form_received: { variables: ["organization", "event_date", "link"], required: ["link"], button: "request" },
  // Lot 47 (PRE-03, PAR-05 ; D2, D4, D8) : le brief et sa relance portent deux boutons, « Je suis
  // disponible » et « Je ne suis pas disponible », qui ouvrent la page avec le choix présélectionné ;
  // la feuille de route, un bouton vers la page où le prestataire confirme l'avoir reçue.
  vendor_brief: { variables: ["first_name", "organization", "event", "clients", "event_date", "slot", "deadline", "link", "link_available", "link_unavailable"], required: ["link_available", "link_unavailable"], button: "space" },
  vendor_brief_reminder: { variables: ["first_name", "organization", "event", "clients", "event_date", "slot", "deadline", "link", "link_available", "link_unavailable"], required: ["link_available", "link_unavailable"], button: "space" },
  vendor_roadmap: { variables: ["first_name", "organization", "event", "clients", "event_date", "link"], required: ["link"], button: "roadmap" },
  // Lot 43 (FAC-02, FAC-08, FAC-09, FAC-15 ; D10) : la proposition se lit dans l'espace du client (son
  // lien personnel n'est gardé que haché : pas de bouton) ; le RIB et la relance portent le montant et
  // la référence du virement, jamais de donnée de carte (ADR 0087).
  proposal_sent: { variables: ["first_name", "organization", "quote_number", "valid_until"], required: ["quote_number"], button: null },
  proposal_expiry_reminder: { variables: ["first_name", "organization", "quote_number", "valid_until"], required: ["valid_until"], button: null },
  payment_details: { variables: ["first_name", "organization", "quote_number", "amount", "reference", "iban", "bic"], required: ["amount", "reference", "iban"], button: null },
  invoice_reminder: { variables: ["first_name", "organization", "quote_number", "amount", "due_date", "reference", "iban", "penalties"], required: ["amount", "due_date", "reference"], button: null },
  // Lot 45 (CRM-05, CRM-06 ; D1, D2) : le texte de la planner (un modèle de message relu et modifié),
  // à l'image de l'organisation ; la brochure et la page de réservation sont des liens dans le texte.
  prospect_reply: { variables: ["first_name", "organization", "event", "event_date", "clients", "place", "brochure", "booking_link"], required: [], button: null },
  prospect_follow_up: { variables: ["first_name", "organization", "event", "event_date", "clients", "place", "brochure", "booking_link"], required: [], button: null },
  // Lot 45 (POR-07, CRM-09) : le lien personnel devient « Répondre au questionnaire ».
  questionnaire_sent: { variables: ["first_name", "organization", "event", "questionnaire", "link", "valid_until"], required: ["link"], button: "questionnaire" },
  // Lot 52 (SEC-08 ; D6) : le lien « Ce n'est pas moi » ferme toutes les sessions ; l'alerte de changement
  // part à l'ancienne adresse, avec le lien du centre de compte.
  new_device_login: { variables: ["organization", "device", "date_time", "link"], required: ["link", "device"], button: "notMe" },
  // Lot 66b (JRJ-01, HUB-24 ; D2 à D4) : le rappel du jour J, envoyé par Symbola. La planner reçoit le
  // bouton « Ouvrir le jour J » ; les prestataires et les clients retrouvent le programme dans leur
  // espace (leur lien personnel n'est gardé que haché : pas de bouton) ; l'équipe ouvre le jour J avec
  // son accès habituel.
  day_reminder_planner: { variables: ["first_name", "organization", "event", "event_date", "clients", "program", "day_contacts", "open_items", "link"], required: ["link"], button: "dayOf" },
  day_reminder_vendor: { variables: ["first_name", "organization", "event", "event_date", "clients", "slot", "place", "program", "day_contacts"], required: [], button: null },
  day_reminder_team: { variables: ["first_name", "organization", "event", "event_date", "clients", "program", "day_contacts"], required: [], button: null },
  day_reminder_client: { variables: ["first_name", "organization", "event", "event_date", "clients", "client_term"], required: [], button: null },
  identity_changed: { variables: ["organization", "change", "date_time", "link"], required: ["change", "link"], button: "account" },
  // Lot 52 (HUB-04 ; D1) : la Planner désignée confirme par ce lien (usage unique, sept jours).
  ownership_transfer: { variables: ["organization", "link", "valid_until"], required: ["link"], button: "confirm" },
  // Lot 52 (EVT-06 ; D3) : le lien personnel du renfort ouvre le mode Jour J, de la veille au lendemain.
  day_helper_link: { variables: ["first_name", "organization", "event", "event_date", "link", "valid_from", "valid_until"], required: ["link"], button: "dayOf" },
  // Lot 53 (HUB-15, UX-16 ; D1) : à l'équipe ; l'objet ne dit que la sorte, le texte mène à Symbola.
  daily_digest: { variables: ["organization", "digest", "link"], required: ["digest", "link"], button: "open" },
  notification_alert: { variables: ["organization", "alert", "link"], required: ["alert", "link"], button: "open" },
  // Lot 55 (MSG-03, POR-06) : au client ou au prestataire ; le sujet et le lien vers le fil, jamais le
  // contenu du message.
  new_message: { variables: ["first_name", "organization", "event", "topic", "link"], required: ["topic", "link"], button: "message" },
  // Lot 53 (HUB-28, D5) : au payeur désigné (lot 43), sept jours avant l'échéance, avec le RIB et la
  // référence ; jamais après un virement déclaré.
  payment_due_reminder: { variables: ["first_name", "organization", "client_term", "quote_number", "amount", "due_date", "reference", "iban"], required: ["amount", "due_date", "reference"], button: null },
};

// Lot 66c (HUB-18 ; D5, D6 ; ADR 0113) — les avis que Symbola adresse à l'équipe de l'organisation
// (compte, sécurité, transfert, récapitulatif, alertes, nouvelle demande) : ce sont des e-mails de
// Symbola. Ils gardent « Envoyé avec Symbola » et ne portent pas de signature ; tous les autres sont des
// e-mails de la planner à ses tiers, signés par la personne qui écrit, sans la marque de Symbola.
export const TEAM_NOTICE_KINDS: ReadonlySet<EmailTemplateKind> = new Set(["ownership_transfer", "new_device_login", "identity_changed", "daily_digest", "notification_alert", "prospect_form_received"]);

export function isTeamNoticeKind(kind: EmailTemplateKind): boolean {
  return TEAM_NOTICE_KINDS.has(kind);
}

// Lot 66c : le libellé d'un bouton tient sur une ligne.
export const EMAIL_BUTTON_LABEL_MAX = 60;

export function hasButton(kind: EmailTemplateKind): boolean {
  return EMAIL_TEMPLATE_RULES[kind].button !== null;
}

const TOKEN_PATTERN = /\{\{\s*([^{}\s]+)\s*\}\}/g;

function tokensOf(text: string): string[] {
  return [...text.matchAll(TOKEN_PATTERN)].map((match) => match[1]!);
}

// Une variable telle qu'elle s'écrit dans un modèle de cette langue ; une variable inconnue garde
// le nom trouvé dans le texte.
export function variableToken(key: string, locale: EmailLocale): string {
  const known = (TOKENS as Record<string, Record<EmailLocale, string>>)[key];
  return `{{${known ? known[locale] : key}}}`;
}

export function emailTemplateVariables(kind: EmailTemplateKind, locale: EmailLocale): EmailTemplateVariableView[] {
  const rules = EMAIL_TEMPLATE_RULES[kind];
  return rules.variables.map((key) => ({ key, token: `{{${TOKENS[key][locale]}}}`, required: rules.required.includes(key) }));
}

export type EmailTemplateProblems = { unknown: string[]; missingRequired: EmailVariable[]; tooLong: ("subject" | "body" | "buttonLabel")[] };

// À l'enregistrement : variables inconnues ou étrangères à ce modèle, variables indispensables
// absentes du texte, longueurs.
export function validateEmailTemplate(kind: EmailTemplateKind, text: EmailTemplateText): EmailTemplateProblems {
  const allowed = new Set(EMAIL_TEMPLATE_RULES[kind].variables);
  const unknown: string[] = [];
  for (const token of [...tokensOf(text.subject), ...tokensOf(text.body)]) {
    const key = BY_TOKEN.get(token);
    if ((!key || !allowed.has(key)) && !unknown.includes(token)) unknown.push(token);
  }
  const inBody = new Set(tokensOf(text.body).map((token) => BY_TOKEN.get(token)));
  const missingRequired = EMAIL_TEMPLATE_RULES[kind].required.filter((key) => !inBody.has(key));
  const tooLong: ("subject" | "body" | "buttonLabel")[] = [];
  if (text.subject.length > EMAIL_SUBJECT_MAX) tooLong.push("subject");
  if (text.body.length > EMAIL_BODY_MAX) tooLong.push("body");
  if ((text.buttonLabel ?? "").length > EMAIL_BUTTON_LABEL_MAX) tooLong.push("buttonLabel");
  return { unknown, missingRequired, tooLong };
}

// variable : celle dont vient le bouton (son libellé en dépend).
export type EmailBlock = { kind: "paragraph"; text: string } | { kind: "button"; url: string; variable: EmailVariable };
export type RenderedEmail = { subject: string; blocks: EmailBlock[]; text: string; missing: EmailVariable[] };

// Remplace chaque variable permise par sa valeur ; une variable sans valeur, ou étrangère, reste
// telle quelle et s'ajoute à « missing ».
function filler(allowed: ReadonlySet<EmailVariable>, values: EmailValues, missing: EmailVariable[]) {
  return (text: string) =>
    text.replace(TOKEN_PATTERN, (whole, token: string) => {
      const key = BY_TOKEN.get(token);
      const value = key && allowed.has(key) ? values[key]?.trim() : undefined;
      if (!value) {
        const named = key ?? (token as EmailVariable);
        if (!missing.includes(named)) missing.push(named);
        return whole;
      }
      return value;
    });
}

// Au rendu : chaque variable employée doit avoir une valeur (MSG-01). Une variable étrangère à ce
// modèle compte comme vide : l'e-mail ne part pas.
export function renderEmailTemplate(kind: EmailTemplateKind, template: EmailTemplateText, values: EmailValues): RenderedEmail {
  const allowed = new Set(EMAIL_TEMPLATE_RULES[kind].variables);
  const missing: EmailVariable[] = [];
  const fill = filler(allowed, values, missing);
  const subject = fill(template.subject).replace(/\s+/g, " ").trim();
  const blocks: EmailBlock[] = template.body
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph): EmailBlock => {
      const only = /^\{\{\s*([^{}\s]+)\s*\}\}$/.exec(paragraph);
      const variable = only ? BY_TOKEN.get(only[1]!) : undefined;
      if (variable && LINK_VARIABLES.has(variable)) {
        const url = fill(paragraph);
        return /^https?:\/\//.test(url) ? { kind: "button", url, variable } : { kind: "paragraph", text: url };
      }
      return { kind: "paragraph", text: fill(paragraph) };
    });
  const text = blocks.map((block) => (block.kind === "button" ? block.url : block.text)).join("\n\n");
  return { subject, blocks, text, missing };
}

// Lot 38b (HUB-21 ; D10) — les modèles de messages de la planner : les mêmes variables écrites en
// français ou en anglais, sans variable indispensable ; le texte reste brut (il part de sa propre
// messagerie). Aucune variable vide : « missing » nomme celles qui manquent.
const MESSAGE_ALLOWED = new Set<EmailVariable>(MESSAGE_VARIABLES);
// Lot 73f (PRE-02 ; P10) : les deux modèles de relance d'un prestataire ont leurs propres variables
// (le prestataire, son contact, le poste) ; ailleurs, {{prestataire}} est inconnue.
const VENDOR_REMINDER_ALLOWED = new Set<EmailVariable>(VENDOR_REMINDER_VARIABLES);

export function isVendorReminderStarterKey(starterKey: string | null | undefined): boolean {
  return (VENDOR_REMINDER_STARTER_KEYS as readonly string[]).includes(starterKey ?? "");
}

function messageVariablesOf(starterKey: string | null | undefined): readonly EmailVariable[] {
  return isVendorReminderStarterKey(starterKey) ? VENDOR_REMINDER_VARIABLES : MESSAGE_VARIABLES;
}

function messageAllowedOf(starterKey: string | null | undefined): ReadonlySet<EmailVariable> {
  return isVendorReminderStarterKey(starterKey) ? VENDOR_REMINDER_ALLOWED : MESSAGE_ALLOWED;
}

export function messageTemplateVariables(locale: EmailLocale, starterKey?: string | null): EmailTemplateVariableView[] {
  return messageVariablesOf(starterKey).map((key) => ({ key, token: `{{${TOKENS[key][locale]}}}`, required: false }));
}

export function validateMessageTemplate(text: EmailTemplateText, starterKey?: string | null): EmailTemplateProblems {
  const allowed = messageAllowedOf(starterKey);
  const unknown: string[] = [];
  for (const token of [...tokensOf(text.subject), ...tokensOf(text.body)]) {
    const key = BY_TOKEN.get(token);
    if ((!key || !allowed.has(key)) && !unknown.includes(token)) unknown.push(token);
  }
  const tooLong: ("subject" | "body")[] = [];
  if (text.subject.length > EMAIL_SUBJECT_MAX) tooLong.push("subject");
  if (text.body.length > EMAIL_BODY_MAX) tooLong.push("body");
  return { unknown, missingRequired: [], tooLong };
}

export type RenderedMessage = { subject: string; body: string; missing: EmailVariable[] };

export function renderMessageTemplate(template: EmailTemplateText, values: EmailValues, starterKey?: string | null): RenderedMessage {
  const missing: EmailVariable[] = [];
  const fill = filler(messageAllowedOf(starterKey), values, missing);
  return { subject: fill(template.subject).replace(/\s+/g, " ").trim(), body: fill(template.body.replace(/\r\n/g, "\n")).trim(), missing };
}

// MSG-02 — empreinte d'une liste de destinataires : adresses en minuscules, triées ; noms compris.
export function recipientsDigest(recipients: EmailRecipient[]): string {
  const normalized = recipients
    .map((recipient) => `${recipient.email.trim().toLowerCase()}\u0000${recipient.name.trim()}`)
    .sort()
    .join("\n");
  return createHash("sha256").update(normalized).digest("hex");
}

export function reviewRecipients(recipients: EmailRecipient[]): RecipientsReview {
  return { count: recipients.length, recipients, digest: recipientsDigest(recipients) };
}

// MSG-02 — un envoi décidé par l'équipe vers plus d'une personne ne part que si l'écran du
// garde-fou a été confirmé pour cette liste exacte.
export class RecipientsNotConfirmedError extends Error {
  constructor(readonly review: RecipientsReview) {
    super("destinataires à confirmer");
    this.name = "RecipientsNotConfirmedError";
  }
}

export function assertRecipientsConfirmed(recipients: EmailRecipient[], confirmedDigest: string | null | undefined): void {
  if (recipients.length <= 1) return;
  const review = reviewRecipients(recipients);
  if (confirmedDigest !== review.digest) throw new RecipientsNotConfirmedError(review);
}

