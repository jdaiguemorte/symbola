// Porte d'entrée publique du module hub (ADR 0011) — administration de la
// suite (PRD PRD-HUB-03). Seul fichier que les autres modules peuvent
// importer ; jamais repository.ts directement.
import { createHash, randomBytes } from "node:crypto";
import { recordAudit } from "@symbola/db/audit";
import type { AppDatabase } from "@symbola/db/client";
import { ensureMembership, listTeam } from "@symbola/auth";
import { detectFileType, uploadFile } from "@symbola/files";
import { createTranslator } from "next-intl";
import frMessages from "@symbola/i18n/messages/fr.json";
import enMessages from "@symbola/i18n/messages/en.json";
import { sendSymbolaEmail } from "./emails";
import { parseEnv } from "@symbola/env";
import { COMPLIANCE_CHECK_KEYS, isOnboardingVolume, requiredMentionRuleSchema, starterFollowUpDelays, starterLinkPrivacyNotice, starterRequiredMentions, type RequiredMentionRule } from "@symbola/starter-templates";
import { getLinkPrivacyNotice } from "./privacy-requests";
import {
  findInvitationByTokenHash,
  findOrganizationById,
  findOrganizationModules,
  findOrganizationLanguage,
  findOrganizationProfile,
  findPlatformSettings,
  findHelpProgress,
  insertDefaultPlatformSettings,
  findUserContact,
  insertInvitation,
  insertOrganization,
  upsertHelpProgress,
  resetHelpProgressItem,
  insertVatRegimeChange,
  listAllOrganizations,
  markInvitationAccepted,
  findPendingRoleInvitations,
  updateFirstStepsHidden,
  updateOrganizationName,
  updateOrganizationSiret,
  upsertOrganizationModule,
  upsertOrganizationProfileFields,
  upsertPlatformSettings,
  updatePlatformRequiredMentions,
  updatePlatformComplianceChecks,
} from "./repository";
import { memoizePerRequest } from "@/lib/request-memo";
import { nextTourVenue, type TourProgress } from "./tour-offer";
import type { Language } from "./types";

// Lot 6 (RGPD-04) — demandes d'exercice de droits et réglages RGPD.
// Lot 37b (DOC-12 ; D12, D13 ; ADR 0071) : relevé mensuel du stockage.
// Lot 38a (MSG-01, MSG-02, HUB-18 ; ADR 0072) : modèles d'e-mails, rendu à l'image de l'organisation,
// essai, e-mails de Symbola, garde-fou d'envoi groupé.
export {
  assertRecipientsConfirmed,
  EMAIL_BODY_MAX,
  EMAIL_BUTTON_LABEL_MAX,
  hasButton,
  isTeamNoticeKind,
  EMAIL_SUBJECT_MAX,
  emailTemplateVariables,
  recipientsDigest,
  RecipientsNotConfirmedError,
  reviewRecipients,
  messageTemplateVariables,
  isVendorReminderStarterKey,
  renderMessageTemplate,
  validateEmailTemplate,
  variableToken,
  type EmailBlock,
  type EmailTemplateProblems,
} from "./email-template-rules";
// Lot 38b (HUB-21 ; D10 ; ADR 0072) : modèles de messages de la planner, versionnés.
export {
  addStarterMessageTemplates,
  createMessageTemplate,
  deleteMessageTemplate,
  duplicateMessageTemplate,
  getMessageTemplate,
  listMessageTemplates,
  MESSAGE_TEMPLATE_NAME_MAX,
  MessageTemplateInvalidError,
  MessageTemplateNotFoundError,
  messageTemplatesForEventType,
  renderMessageForTemplate,
  restoreMessageTemplateVersion,
  saveMessageTemplate,
  // Lot 73f (PRE-02 ; P10) : les modèles de relance d'un prestataire.
  ensureVendorReminderTemplates,
  messageTemplateByStarterKey,
  resetMessageTemplateToStarter,
} from "./message-templates";
// Lot 38b (HUB-29 ; D11, D12 ; ADR 0072) : adresses secrètes des flux de calendrier.
export { issueCalendarFeed, listCalendarFeeds, resolveCalendarFeed, revokeCalendarFeed, type CalendarFeedAccess, type CalendarFeedView } from "./calendar-feeds";
export { cleanButtonLabel, EmailTemplateInvalidError, getEmailTemplate, isEmailTemplateKind, listEmailTemplates, recentEmailVariableProblems, resetEmailTemplate, saveEmailTemplate } from "./email-templates";
export {
  assertOrganizationEmailReady,
  composeOrganizationEmail,
  composePreparedEmailText,
  defaultButtonLabel,
  EmailVariableMissingError,
  previewEmailTemplate,
  sendOrganizationEmail,
  sendSymbolaEmail,
  sendTestEmail,
  type EmailPreview,
} from "./emails";
// Lot 65d (MSG-01, HUB-20, HUB-28 ; ADR 0110) : qui envoie les messages de la relation, et les messages
// préparés pour la messagerie de la planner.
export {
  depositPreparedEmail,
  dismissPreparedEmail,
  getPreparedEmail,
  getRelationMailSender,
  isRelationEmailKind,
  listPreparedEmails,
  markPreparedEmailSent,
  PreparedEmailError,
  preparedMailto,
  preparesRelationEmail,
  RELATION_EMAIL_KINDS,
  setRelationMailSender,
  TECHNICAL_EMAIL_KINDS,
  type DepositPreparedEmailInput,
} from "./relation-mail";
// Lot 66c (HUB-18, MSG-01 ; D5, D6 ; ADR 0113) : la marque des e-mails et la signature de chaque membre.
export {
  composeSignature,
  displayUrl,
  EMAIL_FOOTER_LINE_MAX,
  EMAIL_SENDER_NAME_MAX,
  EmailBrandingInvalidError,
  eraseMemberSignature,
  getEmailBranding,
  getMemberSignature,
  loadSignaturePhoto,
  memberSignatureText,
  MemberSignatureInvalidError,
  removeSignaturePhoto,
  saveEmailBranding,
  saveMemberSignature,
  SIGNATURE_LINK_LABEL_MAX,
  SIGNATURE_PHOTO_MAX_SIZE_BYTES,
  SIGNATURE_TEXT_MAX,
  SIGNATURE_URL_MAX,
  SignaturePhotoUploadError,
  uploadSignaturePhoto,
  validateMemberSignature,
  type EmailBrandingInput,
  type MemberSignatureField,
  type MemberSignatureInput,
} from "./email-branding";

export {
  emptyStorageTotals,
  getLatestStorageTotals,
  hasStorageSnapshot,
  listStorageSnapshots,
  measureHubStorage,
  recordStorageSnapshot,
  type OrganizationStorageTotal,
  type StorageSnapshotMonth,
  type StorageTotals,
} from "./storage";

export {
  createPrivacyRequest,
  extendPrivacyRequest,
  getPrivacyRequest,
  getPrivacySettings,
  getLinkPrivacyNotice,
  updateLinkPrivacyNotice,
  listDueSoonPrivacyRequests,
  listPrivacyRequests,
  PRIVACY_REQUEST_TYPES,
  PrivacyRequestInvalidError,
  PrivacyRequestNotFoundError,
  updatePrivacySettings,
  type PrivacyRequestStatus,
  type PrivacyRequestType,
  type PrivacyRequestView,
  type PrivacySettings,
} from "./privacy-requests";
// Lot 18 (RGPD-07, ADR 0047) — dossier d'une demande, clôture contrôlée.
export {
  actionKindOf,
  caseSteps,
  closePrivacyRequest,
  getPrivacyCase,
  markPrivacyActionDone,
  markPrivacyResponseSent,
  PRIVACY_CASE_STEPS,
  type PrivacyCaseActionKind,
  type PrivacyCaseStep,
  type PrivacyCaseStepState,
  type PrivacyCaseView,
} from "./privacy-cases";
// Lot 6 (RGPD-02) — exports des données d'une personne.
export {
  getPrivacyExportFile,
  listExportablePrivacyRequests,
  listPrivacyExports,
  PrivacyExportInvalidError,
  PrivacyExportNotFoundError,
  purgeExpiredPrivacyExports,
  storePrivacyExport,
  type PrivacyExportFile,
  type PrivacyExportView,
} from "./privacy-exports";
// Lot 6 (RGPD-03) — exécutions des demandes d'oubli.
export {
  getPrivacyErasure,
  listErasablePrivacyRequests,
  listPrivacyErasures,
  PrivacyErasureInvalidError,
  PrivacyErasureNotFoundError,
  recordPrivacyErasureAcks,
  startPrivacyErasure,
  type PrivacyErasureAck,
  type PrivacyErasureItem,
  type PrivacyErasureView,
} from "./privacy-erasures";
// Lot 6 (RGPD-05) — purges mensuelles.
export {
  getPrivacyPurge,
  listExpiredPrivacyRequests,
  listPrivacyPurges,
  PrivacyPurgeInvalidError,
  PrivacyPurgeNotFoundError,
  recordPrivacyPurgeAcks,
  startPrivacyPurge,
  type PrivacyPurgeLine,
  type PrivacyPurgeView,
} from "./privacy-purges";

// Lot 6 — contrat privacy/v1 du module (ADR 0023).
export { hubPrivacy } from "./privacy";

// Lot 10 (AIDE-08) — recherche globale.
export { globalSearch, type GlobalSearchResults } from "./search";

// Lot 9 (ADR 0029) — assistance de l'Admin et statistiques d'usage.
export {
  ACTIVITY_MONTHS,
  InvitationNotPendingError,
  getOrganizationsActivity,
  lastMonths,
  listOrganizationsSupport,
  resendInvitation,
  resetTeamAccountMfa,
  listTeamHelpProgress,
  type TeamHelpProgress,
  type OrganizationActivity,
  type OrganizationSupportView,
  type PendingInvitation,
} from "./admin-support";

// Lot 13 (L13-HUB-17, L13-HUB-18) — vue d'ensemble de la console et dernière sauvegarde.
export {
  BACKUP_STALE_HOURS,
  backupState,
  getAdminOverview,
  getBackupStatus,
  listOrganizationModuleStates,
  type AdminOverview,
  type BackupRunView,
  type BackupState,
  type BackupStatus,
} from "./admin-overview";

export {
  IMPORT_ENTITY_MODULE,
  IMPORT_ENTITY_TYPES,
  IMPORT_FILE_ENTITY_TYPES,
  cancelImport,
  decideFreeColumns,
  getAppliedImport,
  purgeExpiredImportUndoValues,
  purgeExpiredImportLeftovers,
  saveImportAnswers,
  getImportAnswers,
  setImportTargetEvent,
  ImportAnswersInvalidError,
  recordAppliedImport,
  recordImportUndo,
  decideImportDoublons,
  listImportFilesOfElements,
  decideImportMatches,
  decideImportVendorTypes,
  markImportStepReviewed,
  setImportRowFilter,
  setImportRowStatuses,
  getImportColumns,
  getImportDraft,
  getImportWorkingSet,
  isGapColumn,
  getImportLimits,
  listImports,
  purgeExpiredImportDrafts,
  saveImportMapping,
  saveImportMatching,
  setManualImportMatch,
  startEventSheetsImport,
  startImport,
  type AppliedImportItem,
  type AppliedImportView,
  type ColumnChoiceInput,
  type ImportResult,
  type RecordedItem,
  type FreeColumnDecision,
  type ImportColumnChoice,
  type ImportColumnView,
  type ImportColumnsView,
  type ImportDraft,
  type ImportMatch,
  type ImportMatching,
  type ImportRowEvent,
  type ImportVendorTypeChoice,
  type ImportVendorTypeTarget,
  type ImportWorkingSet,
  type VendorTypeDecision,
  type MatchDecision,
  type ImportEntityType,
  type ImportLimits,
  type ImportRejectionReason,
  type ImportSummary,
  type MappingError,
  type SaveImportMappingResult,
  type StartImportInput,
  type StartImportResult,
  type StartEventSheetsImportResult,
  listElementProvenance,
  listImportSummaries,
  countBudgetVendorNames,
  coverTakeoverFromBudgetProposal,
  saveImportCorrections,
} from "./imports";
// Lot 71g (HUB-14, P-16) : ce qu'est un fichier déposé à la mauvaise porte.
export type { ImportMisplacement } from "./import-detect";
export {
  allStepsSettled,
  attachImportToTakeoverStep,
  attachTakeoverEvent,
  coverTakeoverStep,
  createTakeover,
  deleteTakeover,
  discardImportLeftovers,
  getImportLeftovers,
  eraseEventImports,
  getEventTakeover,
  getImportTakeoverId,
  getTakeover,
  listTakeoverAppliedImports,
  listTakeovers,
  markTakeoverCompleted,
  markTakeoverStepImported,
  previewTakeover,
  releaseTakeoverStepsOfImport,
  setTakeoverPointDismissed,
  settleTakeoverStep,
  TakeoverDemoEventError,
  TakeoverEventTakenError,
  TakeoverImportMismatchError,
  TakeoverNotFoundError,
  TakeoverPointInvalidError,
  type TakeoverImport,
  type TakeoverViewer,
} from "./takeovers";
export {
  cancelImportJobs,
  advanceImportJob,
  createImportJob,
  listActiveImportJobs,
  listImportJobs,
  readNextSheet,
  retryImportJob,
  takeAwakenedImportOrganizations,
  updateImportJob,
  wakeImportJobs,
  type ImportJobPayload,
  type ImportJobResult,
  type ImportJobView,
} from "./import-jobs";

export type VatRegime = "franchise" | "assujetti";
export type LegalForm = "ei" | "eirl" | "eurl" | "sarl" | "sas" | "sasu" | "sa" | "auto_entrepreneur" | "autre";
export type Metier = "wedding_planner" | "event_agency" | "autre";

// Registre des modules et état par défaut de chacun (socle des lots 46 et 49, ADR 0079).
import { moduleEnabledByDefault, type ModuleKey } from "./module-registry";
// Lot 71e (HUB-14) : les PDF des prestataires retenus et du programme, au journal commun.
export {
  eventHasAppliedPdfImport,
  getPdfImportDraft,
  isPdfImportEntityType,
  PDF_IMPORT_ENTITY_TYPES,
  savePdfImportDecisions,
  startPdfImport,
  type ImportPdfDecisions,
  type PdfImportDocument,
  type PdfImportDraft,
  type PdfImportEntityType,
  type PdfImportRejection,
} from "./pdf-imports";
export { isModuleKey, MODULE_ENABLED_BY_DEFAULT, MODULE_KEYS, moduleEnabledByDefault, type ModuleKey } from "./module-registry";

const INVITATION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours (PRD PRD-HUB-03, proposé)

function generateInvitationToken(): string {
  return randomBytes(32).toString("base64url");
}

function hashInvitationToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type CreateOrganizationInput = {
  adminUserId: string;
  name: string;
  language: Language;
  siret: string | null;
  titulaireEmail: string;
};

export async function createOrganizationWithInvitation(db: AppDatabase, input: CreateOrganizationInput) {
  const organization = await insertOrganization(db, {
    name: input.name,
    language: input.language,
    siret: input.siret,
  });

  const invitationToken = generateInvitationToken();
  const invitation = await insertInvitation(db, {
    organizationId: organization.id,
    email: input.titulaireEmail,
    tokenHash: hashInvitationToken(invitationToken),
    expiresAt: new Date(Date.now() + INVITATION_DURATION_MS),
  });

  await recordAudit(db, {
    organizationId: organization.id,
    action: "hub.organization.created",
    objectId: organization.id,
    actor: { kind: "admin", id: input.adminUserId },
  });

  const env = parseEnv(process.env);
  const invitationUrl = `${env.APP_PUBLIC_URL}/invitations/${invitationToken}`;
  // PRD-HUB-04 : l'e-mail suit la langue de l'organisation. Lot 38a (D3) : texte fixe de Symbola,
  // dans les fichiers de traduction, mis en page.
  const locale = input.language === "en" ? "en" : "fr";
  const t = createTranslator({ locale, messages: locale === "en" ? enMessages : frMessages, namespace: "Emails.fixed.invitation" });
  await sendSymbolaEmail({
    to: input.titulaireEmail,
    locale,
    subject: t("subject"),
    body: t("body", { organization: organization.name, url: invitationUrl }),
    button: { label: t("button"), url: invitationUrl },
    organizationId: organization.id,
    idempotencyKey: `invitation:${invitation.id}`,
  });

  return { organizationId: organization.id, invitationId: invitation.id, invitationToken };
}

export type AcceptInvitationResult =
  | { outcome: "invalid_or_expired" }
  | { outcome: "already_accepted" }
  | { outcome: "success"; organizationId: string; email: string };

// Lot 33 : l'organisation d'une invitation encore valable, pour la page d'accueil de l'invité.
export async function describeInvitation(db: AppDatabase, token: string): Promise<{ organizationName: string } | null> {
  const invitation = await findInvitationByTokenHash(db, hashInvitationToken(token));
  if (!invitation || invitation.acceptedAt || invitation.expiresAt.getTime() < Date.now()) return null;
  const organization = await findOrganizationById(db, invitation.organizationId);
  return organization ? { organizationName: organization.name } : null;
}

export async function acceptInvitation(
  db: AppDatabase,
  input: { token: string },
): Promise<AcceptInvitationResult> {
  const invitation = await findInvitationByTokenHash(db, hashInvitationToken(input.token));
  if (!invitation || invitation.expiresAt.getTime() < Date.now()) {
    return { outcome: "invalid_or_expired" };
  }
  if (invitation.acceptedAt) {
    return { outcome: "already_accepted" };
  }

  // Lot 33 (HUB-02, ADR 0067) : aucun mot de passe ; le compte (créé s'il n'existe pas) reçoit
  // l'adhésion, puis la personne se connecte par le lien envoyé à l'adresse invitée. Lot 33b
  // (HUB-03, D12) : le rôle est celui de l'invitation (Propriétaire ou Planner).
  const joined = await ensureMembership(db, { organizationId: invitation.organizationId, email: invitation.email, role: invitation.role });
  await markInvitationAccepted(db, invitation.id);
  // Lot 23 (SEC-19) : le compte invité rejoint l'organisation.
  await recordAudit(db, {
    organizationId: invitation.organizationId,
    action: "hub.invitation.accepted",
    objectId: joined.userId,
    details: { role: invitation.role },
    actor: { kind: "member", id: joined.userId },
  });

  return { outcome: "success", organizationId: invitation.organizationId, email: invitation.email };
}

// Lot 35c (RGP-11, ADR 0100) : les traitements de fond ignorent un espace fermé (ni rappel, ni
// facture programmée, ni notification) ; seuls l'export, la reprise et la fermeture elle-même le
// visitent encore (listOrganizationsIncludingClosed).
export async function listOrganizations(db: AppDatabase) {
  return (await listAllOrganizations(db)).filter((organization) => !organization.closedAt);
}

export async function listOrganizationsIncludingClosed(db: AppDatabase) {
  return listAllOrganizations(db);
}

// Lot 33b (HUB-03, D12) — la Propriétaire invite une Planner par e-mail : lien valable sept jours,
// à usage unique ; à l'acceptation, le compte naît si besoin et l'adhésion de Planner est créée.
// L'e-mail est composé et envoyé par l'app, dans la langue de l'écran (textes traduits). Une
// adresse déjà dans l'équipe n'est pas invitée de nouveau ; le journal ne garde aucune adresse.
export const TEAM_INVITATION_DURATION_MS = INVITATION_DURATION_MS;

export type CreateTeamInvitationResult =
  | { outcome: "invited"; invitationId: string; token: string; expiresAt: Date }
  | { outcome: "already_member" }
  | { outcome: "invalid_email" };

// Lot 52 (HUB-04) : la Propriétaire choisit le rôle, Planner (« member ») ou Comptable (« accountant »).
export type TeamInvitationRole = "member" | "accountant";

export async function createTeamInvitation(
  db: AppDatabase,
  input: { organizationId: string; email: string; invitedByUserId: string; role?: TeamInvitationRole; now?: Date },
): Promise<CreateTeamInvitationResult> {
  const role: TeamInvitationRole = input.role === "accountant" ? "accountant" : "member";
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return { outcome: "invalid_email" };
  const team = await listTeam(db, input.organizationId);
  if (team.some((member) => member.email === email && !member.disabledAt)) return { outcome: "already_member" };
  const token = generateInvitationToken();
  const expiresAt = new Date((input.now ?? new Date()).getTime() + INVITATION_DURATION_MS);
  const invitation = await insertInvitation(db, {
    organizationId: input.organizationId,
    email,
    tokenHash: hashInvitationToken(token),
    expiresAt,
    role,
    createdBy: input.invitedByUserId,
  });
  await recordAudit(db, {
    organizationId: input.organizationId,
    action: "hub.invitation.sent",
    objectId: input.organizationId,
    details: { role },
    actor: { kind: "member", id: input.invitedByUserId },
  });
  return { outcome: "invited", invitationId: invitation.id, token, expiresAt };
}

export type PendingTeamInvitation = { id: string; email: string; expiresAt: Date; createdAt: Date; role: TeamInvitationRole };

// Invitations de Planner (et, lot 52, de Comptable) encore valables et pas encore acceptées, les plus
// récentes d'abord.
export async function listPendingTeamInvitations(db: AppDatabase, organizationId: string, now: Date = new Date()): Promise<PendingTeamInvitation[]> {
  const [planners, accountants] = await Promise.all([findPendingRoleInvitations(db, organizationId, "member", now), findPendingRoleInvitations(db, organizationId, "accountant", now)]);
  return [...planners.map((row) => ({ ...row, role: "member" as const })), ...accountants.map((row) => ({ ...row, role: "accountant" as const }))].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

// Absence de ligne = état par défaut du module (ADR 0079) : ouvert pour les quatre
// modules du pilote, fermé pour les rendez-vous et les invités tant que l'Admin ne
// les a pas ouverts.
// NFR-02 (ADR 0115) : un écran demande l'état de plusieurs modules, depuis le menu, la page et ses
// composants ; les lignes de l'organisation sont lues une fois par affichage (lib/request-memo.ts).
const readOrganizationModules = memoizePerRequest((db: AppDatabase, organizationId: string) => findOrganizationModules(db, organizationId));

export async function isModuleEnabled(db: AppDatabase, organizationId: string, moduleKey: ModuleKey): Promise<boolean> {
  const row = (await readOrganizationModules(db, organizationId)).find((candidate) => candidate.moduleKey === moduleKey);
  return row?.enabled ?? moduleEnabledByDefault(moduleKey);
}

export async function setModuleEnabled(
  db: AppDatabase,
  input: { adminUserId: string; organizationId: string; moduleKey: ModuleKey; enabled: boolean },
): Promise<void> {
  await upsertOrganizationModule(db, input);
  await recordAudit(db, {
    organizationId: input.organizationId,
    action: input.enabled ? "hub.module.enabled" : "hub.module.disabled",
    objectId: input.organizationId,
    details: { module: input.moduleKey },
    actor: { kind: "admin", id: input.adminUserId },
  });
  // Lot 63g (HUB-06, HUB-15 ; ADR 0108) : l'app demandée est activée, la planner est prévenue.
  if (input.enabled) await settleModuleRequests(db, { organizationId: input.organizationId, moduleKeys: [input.moduleKey] });
}

export type OrganizationProfile = {
  siren: string | null;
  address: string | null;
  logoKey: string | null;
  legalForm: LegalForm | null;
  metier: Metier | null;
  metierPrecision: string | null;
  vatRegime: VatRegime | null;
  vatRateDefaultBasisPoints: number | null;
  // Lot 33b (HUB-09, D11) : réponses du questionnaire d'accueil (clés de onboarding.json).
  annualEventVolume: string | null;
  replacedTools: string[];
  // Lot 74a (HUB-09 ; B3, B5, D6, L74-D4) : « Avez-vous déjà des mariages en cours ? » (nul : pas encore
  // répondu, parcours non choisi) ; « Je ne sais pas encore » pour la TVA (aucun devis ne s'envoie).
  hasOngoingEvents: OngoingEventsAnswer | null;
  vatAnswerPending: boolean;
  completedAt: Date | null;
  // Lot 17 (DEV-07) : coordonnées et mentions des devis et factures.
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  vatNumber: string | null;
  registration: string | null;
  shareCapitalCents: number | null;
  // Lot 31a (JUR-09, décision D4) : informations du professionnel reprises sur les documents.
  insurer: string | null;
  insurancePolicy: string | null;
  insuranceCoverage: string | null;
  mediatorName: string | null;
  mediatorUrl: string | null;
  generalTerms: string | null;
  // Lot 41 (FAC-10, JUR-02 ; D7, D10) : adresse structurée (address en est la ligne), option pour la
  // TVA sur les débits datée (null : non renseignée).
  postalCode: string | null;
  city: string | null;
  countryCode: string;
  vatOnDebits: boolean | null;
  vatOnDebitsFrom: string | null;
};

const EMPTY_PROFILE: OrganizationProfile = {
  siren: null,
  address: null,
  logoKey: null,
  legalForm: null,
  metier: null,
  metierPrecision: null,
  vatRegime: null,
  vatRateDefaultBasisPoints: null,
  annualEventVolume: null,
  replacedTools: [],
  hasOngoingEvents: null,
  vatAnswerPending: false,
  completedAt: null,
  contactEmail: null,
  contactPhone: null,
  website: null,
  vatNumber: null,
  registration: null,
  shareCapitalCents: null,
  insurer: null,
  insurancePolicy: null,
  insuranceCoverage: null,
  mediatorName: null,
  mediatorUrl: null,
  generalTerms: null,
  postalCode: null,
  city: null,
  countryCode: "FR",
  vatOnDebits: null,
  vatOnDebitsFrom: null,
};

// ONB-01 — Pas encore de ligne = questionnaire jamais commencé : toutes
// les réponses sont nulles plutôt que de bloquer l'accès à l'app.
// Lot 51 (EVT-04) : langue de l'organisation, pour les données de départ écrites sans écran.
export async function getOrganizationLanguage(db: AppDatabase, organizationId: string): Promise<"fr" | "en"> {
  return findOrganizationLanguage(db, organizationId);
}

export type OngoingEventsAnswer = "yes" | "no";

export async function getOrganizationProfile(db: AppDatabase, organizationId: string): Promise<OrganizationProfile> {
  const row = await findOrganizationProfile(db, organizationId);
  if (!row) return EMPTY_PROFILE;
  return { ...row, hasOngoingEvents: row.hasOngoingEvents === "yes" || row.hasOngoingEvents === "no" ? row.hasOngoingEvents : null };
}

export type OnboardingStepInput = Partial<Omit<OrganizationProfile, "completedAt">>;

// ONB-01 — « Il peut interrompre le questionnaire et le reprendre plus
// tard. » Chaque étape sauvegarde seulement les champs qu'elle porte,
// jamais la fiche entière (une étape ultérieure ne doit pas écraser les
// réponses déjà données).
export async function saveOnboardingStep(
  db: AppDatabase,
  organizationId: string,
  step: OnboardingStepInput,
): Promise<void> {
  await upsertOrganizationProfileFields(db, organizationId, step);
}

const REQUIRED_PROFILE_FIELDS: (keyof OrganizationProfile)[] = ["legalForm", "metier", "vatRegime"];

export async function completeOnboarding(
  db: AppDatabase,
  organizationId: string,
): Promise<{ outcome: "success" } | { outcome: "missing_fields"; fields: (keyof OrganizationProfile)[] }> {
  const profile = await getOrganizationProfile(db, organizationId);
  const missing = REQUIRED_PROFILE_FIELDS.filter((field) => profile[field] === null);
  if (missing.length > 0) return { outcome: "missing_fields", fields: missing };

  await upsertOrganizationProfileFields(db, organizationId, { completedAt: new Date() });
  return { outcome: "success" };
}

// Lot 12 (ONB-03) — assistant de démarrage : étape en cours et fin. Lot 33b (HUB-09, PAR-01,
// D9) : il devient le questionnaire d'accueil, cinq questions, une par écran (métier, types
// d'évènements, TVA, volume, outils remplacés) ; les menus ne sont plus verrouillés. Une
// organisation arrêtée plus loin dans l'ancien assistant reprend à la dernière question.
export const SETUP_STEPS = 5;
export type SetupState = { step: number; completed: boolean; metier: Metier | null };

export async function getSetupState(db: AppDatabase, organizationId: string): Promise<SetupState> {
  const row = await findOrganizationProfile(db, organizationId);
  return { step: Math.min(row?.setupStep ?? 1, SETUP_STEPS), completed: Boolean(row?.setupCompletedAt), metier: row?.metier ?? null };
}

export async function saveSetupStep(db: AppDatabase, organizationId: string, step: number): Promise<void> {
  const clamped = Math.min(Math.max(Math.trunc(step), 1), SETUP_STEPS);
  await upsertOrganizationProfileFields(db, organizationId, { setupStep: clamped });
}

export async function completeSetup(db: AppDatabase, organizationId: string): Promise<void> {
  await upsertOrganizationProfileFields(db, organizationId, { setupStep: SETUP_STEPS, setupCompletedAt: new Date() });
}

// Lot 74a (HUB-09 ; D6, R3) — « Avez-vous déjà des mariages en cours ? ». « Non » efface la réponse aux
// outils : elle ne se garde qu'après « Oui » (la question ne se pose pas sinon).
export async function answerOngoingEvents(db: AppDatabase, organizationId: string, answer: OngoingEventsAnswer): Promise<void> {
  await upsertOrganizationProfileFields(db, organizationId, answer === "no" ? { hasOngoingEvents: "no", replacedTools: [] } : { hasOngoingEvents: "yes" });
}

// Lot 74a (HUB-09 ; B5, L74-D4) — « Vos devis portent-ils la TVA ? » : « Non », la franchise en base ;
// « Oui », l'assujettissement ; « Je ne sais pas encore », la franchise gardée et le drapeau posé, relu avant
// tout envoi de devis. Le régime se date du jour, comme tout changement (ONB-02).
export async function answerOnboardingVat(
  db: AppDatabase,
  input: { organizationId: string; userId: string; regime: VatRegime; pending: boolean; effectiveDate: string },
): Promise<void> {
  const profile = await getOrganizationProfile(db, input.organizationId);
  if (profile.vatRegime !== input.regime) {
    await changeVatRegime(db, { organizationId: input.organizationId, userId: input.userId, newRegime: input.regime, effectiveDate: input.effectiveDate });
  }
  await upsertOrganizationProfileFields(db, input.organizationId, { vatAnswerPending: input.pending });
}

// Lot 74a (L74-D4) — la réponse qui manquait, donnée avant l'envoi d'un devis ou dans « L'essentiel » :
// « Non » ou « Oui », jamais « Je ne sais pas encore ». Le drapeau tombe.
export async function answerPendingVat(db: AppDatabase, input: { organizationId: string; userId: string; regime: VatRegime; effectiveDate: string }): Promise<void> {
  await answerOnboardingVat(db, { ...input, pending: false });
}

export async function isVatAnswerPending(db: AppDatabase, organizationId: string): Promise<boolean> {
  return (await getOrganizationProfile(db, organizationId)).vatAnswerPending;
}

// Lot 13 (L13-HUB-15) — délais de relance du bloc « À traiter » de l'accueil :
// réglage de l'organisation, sinon valeur de départ (décision G).
export type FollowUpDelays = { quoteFollowUpDays: number; prospectFollowUpDays: number };

export async function getFollowUpDelays(db: AppDatabase, organizationId: string): Promise<FollowUpDelays> {
  const row = await findOrganizationProfile(db, organizationId);
  const defaults = starterFollowUpDelays();
  return {
    quoteFollowUpDays: row?.quoteFollowUpDays ?? defaults.quoteFollowUpDays,
    prospectFollowUpDays: row?.prospectFollowUpDays ?? defaults.prospectFollowUpDays,
  };
}

export async function saveFollowUpDelays(db: AppDatabase, organizationId: string, delays: FollowUpDelays): Promise<void> {
  for (const value of [delays.quoteFollowUpDays, delays.prospectFollowUpDays]) {
    if (!Number.isInteger(value) || value < 1 || value > 365) throw new RangeError("délai de relance entre 1 et 365 jours");
  }
  await upsertOrganizationProfileFields(db, organizationId, delays);
}

// PRD-EVT-05 — en-tête des documents exportés (programme du jour J, plus tard
// devis et factures) : nom de l'organisation et clé de son logo.
export async function getDocumentHeader(
  db: AppDatabase,
  organizationId: string,
): Promise<{ organizationName: string; logoKey: string | null } | null> {
  const organization = await findOrganizationById(db, organizationId);
  if (!organization) return null;
  const profile = await getOrganizationProfile(db, organizationId);
  return { organizationName: organization.name, logoKey: profile.logoKey };
}

// Lot 26a (RGP-03) — texte de départ de la mention d'information (variables non
// remplacées), pour l'écran des réglages RGPD.
export function linkPrivacyNoticeTemplate(locale: "fr" | "en"): string {
  return starterLinkPrivacyNotice(locale);
}

// Lot 26a (RGP-03) — mention d'information d'une page à lien personnel : le
// texte de l'organisation, sinon le texte de départ, avec son nom et une adresse
// où exercer ses droits : celle du profil, sinon celle de la titulaire.
export async function linkPrivacyNoticeFor(db: AppDatabase, organizationId: string, locale: "fr" | "en"): Promise<string> {
  const [custom, details] = await Promise.all([getLinkPrivacyNotice(db, organizationId), getOrganizationContact(db, organizationId)]);
  const organization = details.name;
  const contact = details.email ?? organization;
  return (
    (custom ?? starterLinkPrivacyNotice(locale))
      .replaceAll("{organization}", organization)
      .replaceAll("{contact}", contact)
      // Un nom qui finit par un point (« Atelier Camille R. ») ne le double pas.
      .replace(/(?<!\.)\.\.(?!\.)/g, ".")
  );
}

// Lot 26b (D9) — contact de l'organisation montré à un tiers (espace du
// prestataire, mention d'information) : nom, e-mail et téléphone du profil ;
// à défaut d'e-mail, celui de la titulaire.
export type OrganizationContact = { name: string; email: string | null; phone: string | null };

export async function getOrganizationContact(db: AppDatabase, organizationId: string): Promise<OrganizationContact> {
  const [header, profile, team] = await Promise.all([getDocumentHeader(db, organizationId), getOrganizationProfile(db, organizationId), listTeam(db, organizationId)]);
  return {
    name: header?.organizationName ?? "",
    email: profile.contactEmail ?? team.find((member) => member.role === "owner" && !member.disabledAt)?.email ?? null,
    phone: profile.contactPhone,
  };
}

// Lot 17 (DEV-07) — identité du vendeur imprimée sur les devis et les
// factures, copiée dans leur instantané à l'émission (ADR 0046).
export type SellerDetails = {
  organizationName: string;
  address: string | null;
  siren: string | null;
  siret: string | null;
  logoKey: string | null;
  legalForm: LegalForm | null;
  vatNumber: string | null;
  registration: string | null;
  shareCapitalCents: number | null;
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  // Lot 31a (JUR-09) : assurance, médiateur et conditions générales.
  insurer: string | null;
  insurancePolicy: string | null;
  insuranceCoverage: string | null;
  mediatorName: string | null;
  mediatorUrl: string | null;
  generalTerms: string | null;
  // Lot 41 (FAC-10, D7) : adresse structurée, exigée par le fichier Factur-X.
  postalCode: string | null;
  city: string | null;
  countryCode: string;
};

export async function getSellerDetails(db: AppDatabase, organizationId: string): Promise<SellerDetails> {
  const organization = await findOrganizationById(db, organizationId);
  const profile = await getOrganizationProfile(db, organizationId);
  return {
    organizationName: organization?.name ?? "",
    address: profile.address,
    siren: profile.siren,
    siret: organization?.siret ?? null,
    logoKey: profile.logoKey,
    legalForm: profile.legalForm,
    vatNumber: profile.vatNumber,
    registration: profile.registration,
    shareCapitalCents: profile.shareCapitalCents,
    contactEmail: profile.contactEmail,
    contactPhone: profile.contactPhone,
    website: profile.website,
    insurer: profile.insurer,
    insurancePolicy: profile.insurancePolicy,
    insuranceCoverage: profile.insuranceCoverage,
    mediatorName: profile.mediatorName,
    mediatorUrl: profile.mediatorUrl,
    generalTerms: profile.generalTerms,
    postalCode: profile.postalCode,
    city: profile.city,
    countryCode: profile.countryCode,
  };
}

// Lot 41 (FAC-10, JUR-02 ; D7) — adresse structurée du vendeur : ligne, code postal, ville, pays.
// Rien n'est deviné de l'ancien texte libre (il reste la ligne d'adresse) ; la liste des mentions
// demande code postal et ville avant la première facture.
export type SellerAddressInput = { address: string | null; postalCode: string | null; city: string | null; countryCode: string | null };

export class InvalidSellerAddressError extends Error {
  constructor(readonly field: "address" | "postalCode" | "city" | "countryCode") {
    super(`adresse du vendeur invalide : ${field}`);
    this.name = "InvalidSellerAddressError";
  }
}

export function cleanSellerAddress(input: SellerAddressInput): { address: string | null; postalCode: string | null; city: string | null; countryCode: string } {
  const text = (value: string | null, max: number, field: "address" | "postalCode" | "city") => {
    const clean = (value ?? "").replace(/\s+/g, " ").trim();
    if (clean.length > max) throw new InvalidSellerAddressError(field);
    return clean === "" ? null : clean;
  };
  const countryCode = (input.countryCode ?? "").trim().toUpperCase() || "FR";
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new InvalidSellerAddressError("countryCode");
  const postalCode = text(input.postalCode, 16, "postalCode");
  if (postalCode && !/^[0-9A-Za-z -]+$/.test(postalCode)) throw new InvalidSellerAddressError("postalCode");
  return { address: text(input.address, 300, "address"), postalCode, city: text(input.city, 120, "city"), countryCode };
}

export async function saveSellerAddress(db: AppDatabase, organizationId: string, input: SellerAddressInput): Promise<void> {
  await upsertOrganizationProfileFields(db, organizationId, cleanSellerAddress(input));
}

// Lot 41 (JUR-02, D10, HUB-23) — option pour le paiement de la TVA d'après les débits : choix fiscal
// daté, réservé au régime assujetti (sans objet en franchise). Une facture la fige à sa date
// d'émission.
export class VatOnDebitsNotApplicableError extends Error {
  constructor() {
    super("option sur les débits réservée au régime assujetti");
    this.name = "VatOnDebitsNotApplicableError";
  }
}

export async function saveVatOnDebits(db: AppDatabase, organizationId: string, input: { enabled: boolean; from: string | null }): Promise<void> {
  const profile = await getOrganizationProfile(db, organizationId);
  if (input.enabled && profile.vatRegime !== "assujetti") throw new VatOnDebitsNotApplicableError();
  if (input.from !== null && !/^\d{4}-\d{2}-\d{2}$/.test(input.from)) throw new RangeError("date d'effet invalide");
  await upsertOrganizationProfileFields(db, organizationId, { vatOnDebits: input.enabled, vatOnDebitsFrom: input.enabled ? input.from : null });
}

// L'option est-elle active à cette date (AAAA-MM-JJ) ? null : non renseignée (assujetti seulement).
export function vatOnDebitsOn(profile: Pick<OrganizationProfile, "vatRegime" | "vatOnDebits" | "vatOnDebitsFrom">, date: string): boolean | null {
  if (profile.vatRegime !== "assujetti") return false;
  if (profile.vatOnDebits === null) return null;
  return profile.vatOnDebits && (profile.vatOnDebitsFrom === null || profile.vatOnDebitsFrom <= date);
}

// Lot 41 (GC-03, D12) — vérifications de l'assistant de conformité désactivées par l'Admin (valeurs
// réglementaires, comme les mentions requises) ; jamais une donnée métier.
export async function getDisabledComplianceChecks(db: AppDatabase): Promise<string[]> {
  const row = await findPlatformSettings(db);
  const value = row?.complianceChecks as { disabled?: unknown } | null | undefined;
  return Array.isArray(value?.disabled) ? value.disabled.filter((key): key is string => typeof key === "string") : [];
}

export async function setDisabledComplianceChecks(db: AppDatabase, input: { adminUserId: string; disabled: string[] }): Promise<void> {
  const known = new Set<string>(COMPLIANCE_CHECK_KEYS);
  const disabled = [...new Set(input.disabled)].filter((key) => known.has(key));
  await updatePlatformComplianceChecks(db, disabled.length > 0 ? { disabled } : null);
  await recordAudit(db, { organizationId: null, action: "hub.compliance_checks.updated", actor: { kind: "admin", id: input.adminUserId }, details: { disabled: disabled.join(",") } });
}

// Lot 31a (JUR-09, décision D4) — informations du professionnel : assurance de
// responsabilité civile professionnelle, médiateur de la consommation, conditions
// générales de vente. Reprises sur les devis ; leur absence bloque l'envoi quand la liste
// des mentions requises les demande.
export type ProfessionalMentionsInput = {
  insurer: string | null;
  insurancePolicy: string | null;
  insuranceCoverage: string | null;
  mediatorName: string | null;
  mediatorUrl: string | null;
  generalTerms: string | null;
};

export class InvalidProfessionalMentionError extends Error {
  constructor(readonly field: keyof ProfessionalMentionsInput) {
    super(`information du professionnel invalide : ${field}`);
    this.name = "InvalidProfessionalMentionError";
  }
}

const PROFESSIONAL_MENTION_LIMITS: Record<keyof ProfessionalMentionsInput, number> = {
  insurer: 120,
  insurancePolicy: 80,
  insuranceCoverage: 200,
  mediatorName: 160,
  mediatorUrl: 300,
  generalTerms: 20000,
};

export function cleanProfessionalMentions(input: ProfessionalMentionsInput): ProfessionalMentionsInput {
  const clean = {} as ProfessionalMentionsInput;
  for (const field of Object.keys(PROFESSIONAL_MENTION_LIMITS) as (keyof ProfessionalMentionsInput)[]) {
    const raw = input[field];
    const text = field === "generalTerms" ? (raw ?? "").replace(/\r\n/g, "\n").trim() : (raw ?? "").replace(/\s+/g, " ").trim();
    if (text.length > PROFESSIONAL_MENTION_LIMITS[field]) throw new InvalidProfessionalMentionError(field);
    clean[field] = text === "" ? null : text;
  }
  if (clean.mediatorUrl) {
    try {
      const url = new URL(/^https?:\/\//i.test(clean.mediatorUrl) ? clean.mediatorUrl : `https://${clean.mediatorUrl}`);
      if (!url.hostname.includes(".") || /\s/.test(clean.mediatorUrl)) throw new Error("adresse");
      clean.mediatorUrl = url.toString().replace(/\/$/, "");
    } catch {
      throw new InvalidProfessionalMentionError("mediatorUrl");
    }
  }
  return clean;
}

export async function saveProfessionalMentions(db: AppDatabase, organizationId: string, input: ProfessionalMentionsInput): Promise<void> {
  await upsertOrganizationProfileFields(db, organizationId, cleanProfessionalMentions(input));
}

export type DocumentDetailsInput = {
  siret: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  vatNumber: string | null;
  registration: string | null;
  shareCapitalCents: number | null;
};

export class InvalidDocumentDetailsError extends Error {
  constructor(readonly field: keyof DocumentDetailsInput) {
    super(`coordonnée invalide : ${field}`);
    this.name = "InvalidDocumentDetailsError";
  }
}

const MAX_SHARE_CAPITAL_CENTS = 1_000_000_000_000_00;

function cleanDetail(value: string | null, field: keyof DocumentDetailsInput, test: (text: string) => boolean, normalize = (text: string) => text): string | null {
  const text = normalize(value?.trim() ?? "");
  if (text === "") return null;
  if (!test(text)) throw new InvalidDocumentDetailsError(field);
  return text;
}

// Coordonnées nettoyées, ou une erreur qui nomme le champ à corriger.
export function cleanDocumentDetails(input: DocumentDetailsInput): DocumentDetailsInput {
  const compact = (text: string) => text.replace(/\s/g, "").toUpperCase();
  const website = cleanDetail(input.website, "website", (text) => {
    if (text.length > 200) return false;
    try {
      const url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
      return url.hostname.includes(".") && !/\s/.test(text);
    } catch {
      return false;
    }
  });
  const capital = input.shareCapitalCents;
  if (capital !== null && (!Number.isInteger(capital) || capital < 0 || capital > MAX_SHARE_CAPITAL_CENTS)) {
    throw new InvalidDocumentDetailsError("shareCapitalCents");
  }
  return {
    siret: cleanDetail(input.siret, "siret", (text) => /^\d{14}$/.test(text), compact),
    contactEmail: cleanDetail(input.contactEmail, "contactEmail", (text) => text.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text)),
    contactPhone: cleanDetail(input.contactPhone, "contactPhone", (text) => /^\+?[0-9 .()-]{6,20}$/.test(text)),
    website,
    // Numéro de TVA intracommunautaire : code pays et 2 à 13 caractères ;
    // en France, clé de 2 caractères et SIREN.
    vatNumber: cleanDetail(
      input.vatNumber,
      "vatNumber",
      (text) => /^[A-Z]{2}[0-9A-Z]{2,13}$/.test(text) && (!text.startsWith("FR") || /^FR[0-9A-Z]{2}\d{9}$/.test(text)),
      compact,
    ),
    registration: cleanDetail(input.registration, "registration", (text) => text.length <= 120),
    shareCapitalCents: capital,
  };
}

export async function saveDocumentDetails(db: AppDatabase, organizationId: string, input: DocumentDetailsInput): Promise<void> {
  const clean = cleanDocumentDetails(input);
  const { siret, ...profileFields } = clean;
  await updateOrganizationSiret(db, organizationId, siret);
  await upsertOrganizationProfileFields(db, organizationId, profileFields);
}

// Lot 62b (UX-12) — la fiche de l'entreprise s'enregistre d'un seul geste : identité, adresse et
// coordonnées imprimées. Tout est contrôlé avant la première écriture (une erreur nomme le champ,
// InvalidSellerAddressError ou InvalidDocumentDetailsError) : une fiche refusée n'enregistre rien.
export type CompanySheetInput = {
  siren: string | null;
  legalForm: LegalForm | null;
  metier: Metier | null;
  metierPrecision: string | null;
  address: SellerAddressInput;
  details: DocumentDetailsInput;
  // Lot 74h (G15, L74-D5) : « Mariages par an », sorti de l'assistant, se change dans la fiche. Absent : gardé.
  annualEventVolume?: string | null;
};

export class InvalidAnnualEventVolumeError extends Error {
  constructor() {
    super("volume annuel inconnu");
    this.name = "InvalidAnnualEventVolumeError";
  }
}

export async function saveCompanySheet(db: AppDatabase, organizationId: string, input: CompanySheetInput): Promise<void> {
  const address = cleanSellerAddress(input.address);
  const { siret, ...details } = cleanDocumentDetails(input.details);
  // Une des valeurs de l'assistant (onboarding.json), ou rien.
  if (input.annualEventVolume && !isOnboardingVolume(input.annualEventVolume)) throw new InvalidAnnualEventVolumeError();
  await upsertOrganizationProfileFields(db, organizationId, {
    ...(input.annualEventVolume === undefined ? {} : { annualEventVolume: input.annualEventVolume }),
    siren: input.siren,
    legalForm: input.legalForm,
    metier: input.metier,
    metierPrecision: input.metierPrecision,
    ...address,
    ...details,
  });
  await updateOrganizationSiret(db, organizationId, siret);
}

// Lot 63f (HUB-09, HUB-18 ; ADR 0103) — assistant « L'essentiel » : la raison sociale (nom de
// l'organisation, imprimé sur les documents) et une partie de la fiche, enregistrées étape par
// étape. Les champs absents de l'étape gardent leur valeur ; tout est contrôlé avant la première
// écriture (une erreur nomme le champ, comme pour la fiche des Paramètres).
export class InvalidOrganizationNameError extends Error {
  constructor() {
    super("raison sociale invalide");
    this.name = "InvalidOrganizationNameError";
  }
}

export function cleanOrganizationName(name: string): string {
  const clean = name.replace(/\s+/g, " ").trim();
  if (clean === "" || clean.length > 200) throw new InvalidOrganizationNameError();
  return clean;
}

export async function renameOrganization(db: AppDatabase, organizationId: string, name: string): Promise<void> {
  await updateOrganizationName(db, organizationId, cleanOrganizationName(name));
}

export type CompanyEssentialsPatch = {
  organizationName?: string;
  legalForm?: LegalForm | null;
  siret?: string | null;
  address?: SellerAddressInput;
  contactEmail?: string | null;
  contactPhone?: string | null;
  vatNumber?: string | null;
};

export async function saveCompanyEssentials(db: AppDatabase, organizationId: string, patch: CompanyEssentialsPatch): Promise<void> {
  const name = patch.organizationName === undefined ? undefined : cleanOrganizationName(patch.organizationName);
  const [profile, details] = await Promise.all([getOrganizationProfile(db, organizationId), getSellerDetails(db, organizationId)]);
  const keep = <T>(value: T | undefined, current: T): T => (value === undefined ? current : value);
  await saveCompanySheet(db, organizationId, {
    siren: profile.siren,
    legalForm: keep(patch.legalForm, profile.legalForm),
    metier: profile.metier,
    metierPrecision: profile.metierPrecision,
    address: patch.address ?? { address: profile.address, postalCode: profile.postalCode, city: profile.city, countryCode: profile.countryCode },
    details: {
      siret: keep(patch.siret, details.siret),
      contactEmail: keep(patch.contactEmail, profile.contactEmail),
      contactPhone: keep(patch.contactPhone, profile.contactPhone),
      website: profile.website,
      vatNumber: keep(patch.vatNumber, profile.vatNumber),
      registration: profile.registration,
      shareCapitalCents: profile.shareCapitalCents,
    },
  });
  if (name !== undefined) await updateOrganizationName(db, organizationId, name);
}

// Lot 17 (DEV-08) — logo des documents : PNG ou JPEG de 2 Mo au plus, type
// vérifié par le contenu avant tout stockage, antivirus (uploadFile). Le
// fichier remplacé reste dans le stockage : les documents déjà émis le
// citent dans leur instantané (règle 2 du lot 17).
export const LOGO_MAX_SIZE_BYTES = 2 * 1024 * 1024;

export class LogoUploadError extends Error {
  constructor(readonly reason: "too_large" | "unsupported_type" | "infected" | "storage_full") {
    super(`logo refusé : ${reason}`);
    this.name = "LogoUploadError";
  }
}

export async function uploadOrganizationLogo(db: AppDatabase, organizationId: string, content: Uint8Array): Promise<string> {
  if (content.byteLength > LOGO_MAX_SIZE_BYTES) throw new LogoUploadError("too_large");
  const type = detectFileType(content);
  if (type?.mime !== "image/png" && type?.mime !== "image/jpeg") throw new LogoUploadError("unsupported_type");
  const upload = await uploadFile({ organizationId, buffer: Buffer.from(content), maxSizeBytes: LOGO_MAX_SIZE_BYTES });
  if (upload.status === "rejected") throw new LogoUploadError(upload.reason);
  // Lot 37b (DOC-12, D13) : la taille du logo, pour le relevé de stockage.
  await upsertOrganizationProfileFields(db, organizationId, { logoKey: upload.key, logoSizeBytes: upload.size });
  return upload.key;
}

export async function removeOrganizationLogo(db: AppDatabase, organizationId: string): Promise<void> {
  await upsertOrganizationProfileFields(db, organizationId, { logoKey: null, logoSizeBytes: null });
}

// ONB-01 — mentions légales déduites du régime de TVA (exemple du PRD :
// « TVA non applicable, art. 293 B du CGI » en franchise). Fonction pure,
// prête à être appelée par les futurs modules devis/factures (lot 4) ;
// rien ne l'affiche encore, aucun document n'existe pour l'instant.
export function computeLegalMention(profile: {
  vatRegime: VatRegime | null;
  vatRateDefaultBasisPoints: number | null;
}): string {
  if (profile.vatRegime === "franchise") {
    return "TVA non applicable, art. 293 B du CGI";
  }
  if (profile.vatRegime === "assujetti" && profile.vatRateDefaultBasisPoints !== null) {
    return `TVA ${(profile.vatRateDefaultBasisPoints / 100).toFixed(2)} %`;
  }
  return "";
}

// ONB-02 — « Il saisit une date d'effet. Les devis et factures déjà émis
// ne changent pas. » L'historique garde la date d'effet pour les futurs
// modules devis/factures (lot 4, pas encore construits) ; la fiche
// reflète le régime courant dès l'enregistrement du changement.
export async function changeVatRegime(
  db: AppDatabase,
  input: { organizationId: string; userId: string; newRegime: VatRegime; effectiveDate: string },
): Promise<void> {
  const profile = await getOrganizationProfile(db, input.organizationId);

  await insertVatRegimeChange(db, {
    organizationId: input.organizationId,
    previousRegime: profile.vatRegime,
    newRegime: input.newRegime,
    effectiveDate: input.effectiveDate,
    changedByUserId: input.userId,
  });

  // Lot 74a (L74-D4) : un régime choisi est une réponse ; « Je ne sais pas encore » ne tient plus.
  await upsertOrganizationProfileFields(db, input.organizationId, { vatRegime: input.newRegime, vatAnswerPending: false });
}

export type PlatformSettings = {
  franchiseThresholdServicesCents: number | null;
  franchiseThresholdGoodsCents: number | null;
  // Lot 5 : limites de l'import (valeurs de départ portées par la base).
  importMaxBytes: number;
  importMaxRows: number;
  importDraftRetentionDays: number;
  importUndoRetentionDays: number;
  // Lot 14c : fiches événement PDF déposées à la fois.
  importMaxSheets: number;
  // Lot 6 (RGPD-02) : durée de téléchargement d'un export RGPD.
  privacyExportRetentionDays: number;
  // Lot 23 (décision D5) : durée de conservation des adresses IP des connexions.
  connectionTraceRetentionMonths: number;
  // Lot 24b (SEC-22, décision D5) : plafond d'e-mails par organisation et par heure.
  mailHourlyCap: number;
  // Lot 35a (HUB-13, D4) : durée de téléchargement de l'archive d'un export complet.
  organizationExportRetentionDays: number;
};

// ONB-02 — « Le seuil de chiffre d'affaires de la franchise est un
// paramètre, mis à jour par l'Admin, jamais une valeur dans le code. »
// Deux seuils (prestations de services / vente de marchandises) : la
// réalité fiscale française distingue les deux, le MVP ne les confond
// pas même si les wedding planners sont presque tous en services.
export async function getPlatformSettings(db: AppDatabase): Promise<PlatformSettings> {
  let row = await findPlatformSettings(db);
  if (!row) {
    await insertDefaultPlatformSettings(db);
    row = await findPlatformSettings(db);
  }
  if (!row) throw new Error("réglages de la plateforme introuvables");
  return {
    franchiseThresholdServicesCents: row.franchiseThresholdServicesCents,
    franchiseThresholdGoodsCents: row.franchiseThresholdGoodsCents,
    importMaxBytes: row.importMaxBytes,
    importMaxRows: row.importMaxRows,
    importDraftRetentionDays: row.importDraftRetentionDays,
    importUndoRetentionDays: row.importUndoRetentionDays,
    importMaxSheets: row.importMaxSheets,
    privacyExportRetentionDays: row.privacyExportRetentionDays,
    connectionTraceRetentionMonths: row.connectionTraceRetentionMonths,
    mailHourlyCap: row.mailHourlyCap,
    organizationExportRetentionDays: row.organizationExportRetentionDays,
  };
}

// Les limites de l'import sont facultatives : non fournies, elles gardent
// leur valeur actuelle.
// Lot 31a (FAC-07, JUR-01, décision D4) — mentions requises sur les devis, factures et
// avoirs : la liste de l'Admin si elle existe, sinon la liste de départ (à valider par
// l'expert-comptable). Valeur réglementaire : jamais dans le code.
export type RequiredMentions = { rules: RequiredMentionRule[]; source: "admin" | "starter" };

export async function getRequiredMentionRules(db: AppDatabase): Promise<RequiredMentions> {
  const row = await findPlatformSettings(db);
  const parsed = row?.requiredMentions ? requiredMentionRuleSchema.array().min(1).safeParse(row.requiredMentions) : null;
  return parsed?.success ? { rules: parsed.data, source: "admin" } : { rules: starterRequiredMentions(), source: "starter" };
}

export class InvalidRequiredMentionsError extends Error {
  constructor() {
    super("liste des mentions requises invalide");
    this.name = "InvalidRequiredMentionsError";
  }
}

// null : retour à la liste de départ.
export async function setRequiredMentionRules(db: AppDatabase, input: { adminUserId: string; rules: RequiredMentionRule[] | null }): Promise<void> {
  let rules: RequiredMentionRule[] | null = null;
  if (input.rules !== null) {
    const parsed = requiredMentionRuleSchema.array().min(1).safeParse(input.rules);
    if (!parsed.success) throw new InvalidRequiredMentionsError();
    rules = parsed.data;
  }
  await updatePlatformRequiredMentions(db, rules);
  await recordAudit(db, { organizationId: null, action: "hub.required_mentions.updated", actor: { kind: "admin", id: input.adminUserId } });
}

export async function setPlatformSettings(
  db: AppDatabase,
  input: { adminUserId: string } & Pick<PlatformSettings, "franchiseThresholdServicesCents" | "franchiseThresholdGoodsCents"> &
    Partial<Pick<PlatformSettings, "importMaxBytes" | "importMaxRows" | "importDraftRetentionDays" | "importUndoRetentionDays" | "importMaxSheets" | "privacyExportRetentionDays" | "mailHourlyCap" | "organizationExportRetentionDays">>,
): Promise<void> {
  await upsertPlatformSettings(db, {
    franchiseThresholdServicesCents: input.franchiseThresholdServicesCents,
    franchiseThresholdGoodsCents: input.franchiseThresholdGoodsCents,
    ...(input.importMaxBytes !== undefined ? { importMaxBytes: input.importMaxBytes } : {}),
    ...(input.importMaxRows !== undefined ? { importMaxRows: input.importMaxRows } : {}),
    ...(input.importDraftRetentionDays !== undefined ? { importDraftRetentionDays: input.importDraftRetentionDays } : {}),
    ...(input.importUndoRetentionDays !== undefined ? { importUndoRetentionDays: input.importUndoRetentionDays } : {}),
    ...(input.importMaxSheets !== undefined ? { importMaxSheets: input.importMaxSheets } : {}),
    ...(input.privacyExportRetentionDays !== undefined ? { privacyExportRetentionDays: input.privacyExportRetentionDays } : {}),
    ...(input.mailHourlyCap !== undefined ? { mailHourlyCap: input.mailHourlyCap } : {}),
    ...(input.organizationExportRetentionDays !== undefined ? { organizationExportRetentionDays: input.organizationExportRetentionDays } : {}),
  });
  await recordAudit(db, {
    organizationId: null,
    action: "hub.platform_settings.updated",
    actor: { kind: "admin", id: input.adminUserId },
  });
}

// Lot 10 (AIDE-05 à AIDE-07) — progression d'un compte dans l'aide : visites
// focus (« tour:<écran> ») et tutoriels (« tutorial:<clé> »). Un élément jamais
// ouvert n'a pas de ligne ; « postponed » = mis de côté avec son étape.
export type HelpProgressStatus = "started" | "postponed" | "completed";
export type HelpProgressEntry = {
  itemKey: string;
  status: HelpProgressStatus;
  step: number;
  context: Record<string, string> | null;
  updatedAt: Date;
  completedAt: Date | null;
};

export async function getHelpProgress(db: AppDatabase, userId: string): Promise<HelpProgressEntry[]> {
  return (await findHelpProgress(db, userId)).map((row) => ({
    itemKey: row.itemKey,
    status: row.status,
    step: row.step,
    context: row.context ?? null,
    updatedAt: row.updatedAt,
    completedAt: row.completedAt,
  }));
}

// Lot 63f (ADR 0103) : « setup:essentials », l'étape atteinte dans l'assistant « L'essentiel ».
const HELP_ITEM_KEY = /^(tour|tutorial|setup):[a-z0-9-]{1,60}$/;

export class InvalidHelpItemError extends Error {
  constructor() {
    super("clé d'aide invalide");
    this.name = "InvalidHelpItemError";
  }
}

export async function recordHelpProgress(
  db: AppDatabase,
  input: { userId: string; itemKey: string; status: HelpProgressStatus; step?: number; context?: Record<string, string> | null; now?: Date },
): Promise<void> {
  if (!HELP_ITEM_KEY.test(input.itemKey)) throw new InvalidHelpItemError();
  await upsertHelpProgress(db, {
    userId: input.userId,
    itemKey: input.itemKey,
    status: input.status,
    step: Math.max(0, Math.min(input.step ?? 0, 50)),
    now: input.now ?? new Date(),
    ...(input.context === undefined ? {} : { context: input.context }),
  });
}

// AIDE-06 — recommencer un tutoriel (revoir) : étape 0, sans contexte.
export async function restartHelpItem(db: AppDatabase, userId: string, itemKey: string): Promise<void> {
  if (!HELP_ITEM_KEY.test(itemKey)) throw new InvalidHelpItemError();
  await resetHelpProgressItem(db, userId, itemKey, new Date());
}

// Lot 74d (D2, B11 ; L74-D9) — une venue sur un écran à visite proposée : la ligne « Découvrir » compte
// au plus une venue par jour, trois en tout ; une visite vue n'en compte plus (tour-offer.ts).
export { nextTourVenue, tourOffer, TOUR_LINE_VENUES, type TourOffer, type TourProgress } from "./tour-offer";

export function tourProgressOf(entries: HelpProgressEntry[], tourKey: string): TourProgress {
  const entry = entries.find((candidate) => candidate.itemKey === `tour:${tourKey}`);
  return entry ? { status: entry.status, step: entry.step, updatedAt: entry.updatedAt } : null;
}

export async function recordTourVenue(db: AppDatabase, userId: string, tourKey: string, now: Date = new Date()): Promise<void> {
  const venues = nextTourVenue(tourProgressOf(await getHelpProgress(db, userId), tourKey), now);
  if (venues === null) return;
  await recordHelpProgress(db, { userId, itemKey: `tour:${tourKey}`, status: "postponed", step: venues, now });
}

// AIDE-04 — « L'utilisateur peut masquer la liste [premiers pas]. »
export async function hideFirstSteps(db: AppDatabase, userId: string): Promise<void> {
  await updateFirstStepsHidden(db, userId, true);
}

// Lot 72b (AIDE-04 ; critère 5) : « Annuler » après « Masquer » rend « Pour bien démarrer » à la personne.
export async function showFirstSteps(db: AppDatabase, userId: string): Promise<void> {
  await updateFirstStepsHidden(db, userId, false);
}

// DEV-02 — adresse et langue d'un compte de l'organisation, pour un e-mail
// de notification (devis signé). Jamais un compte d'une autre organisation.
export async function getUserContact(
  db: AppDatabase,
  organizationId: string,
  userId: string,
): Promise<{ email: string; language: "fr" | "en" } | null> {
  const row = await findUserContact(db, organizationId, userId);
  return row ? { email: row.email, language: row.language === "en" ? "en" : "fr" } : null;
}

// Lot 23 (HUB-16, ADR 0060) : journal d'activité de l'organisation (titulaire).
export {
  ACTIVITY_PAGE_SIZE,
  ACTIVITY_PERIODS,
  listActivityLog,
  parseActivityFilters,
  type ActivityEntry,
  type ActivityFilters,
  type ActivityLog,
} from "./activity-log";

// Lot 35a (HUB-13, DAT-13, ADR 0068) : entités du module dans l'export complet de l'organisation.
export { describeHubExport, exportHubData, HUB_EXPORT_EXCLUSIONS, eraseHubData, importHubData, registerHubImportIds, resolveImportUsers } from "./export";
// Lot 35a (HUB-13, D4, D5, ADR 0068) : exports complets de l'organisation (demande, préparation en
// arrière-plan, téléchargement, purge).
export {
  claimOrganizationExport,
  completeOrganizationExport,
  failOrganizationExport,
  getOrganizationExportRetentionDays,
  listOrganizationExports,
  openOrganizationExportArchive,
  ORGANIZATION_EXPORT_STALE_MS,
  OrganizationExportForbiddenError,
  OrganizationExportNotFoundError,
  organizationExportReadyMail,
  purgeExpiredOrganizationExports,
  recordOrganizationExportProgress,
  requestOrganizationExport,
  takeAwakenedExportOrganizations,
  wakeOrganizationExports,
  type ClaimedOrganizationExport,
  type OrganizationExportArchive,
  type OrganizationExportView,
  type RequestOrganizationExportResult,
} from "./organization-exports";
// Lot 35b (HUB-13, D6, D7, ADR 0098) : reprises d'un export Symbola dans une organisation vide.
export {
  assertImportOwner,
  claimOrganizationImport,
  failOrganizationImport,
  finishOrganizationImportInTransaction,
  forgetOrganizationImportArchive,
  listOrganizationImports,
  ORGANIZATION_IMPORT_STALE_MS,
  OrganizationImportActiveError,
  OrganizationImportForbiddenError,
  OrganizationImportNotFoundError,
  recordOrganizationImportHeartbeat,
  requestOrganizationImport,
  takeAwakenedOrganizationImports,
  wakeOrganizationImports,
  type ClaimedOrganizationImport,
  type OrganizationImportView,
} from "./organization-imports";
// Lot 35c (RGP-11, D8, ADR 0100) : fermeture d'un espace par sa Propriétaire.
export { BACKUP_CYCLE_DAYS, CLOSURE_DAYS, CLOSURE_NOTICE_DAYS, closureSchedule, daysBeforeDeletion, parisCalendarDate, parisMidnight } from "./closure-schedule";
export {
  CLOSURE_EMAIL_KEY_PREFIX,
  closeOrganization,
  getOrganizationClosure,
  getOrganizationName,
  isOrganizationClosed,
  listClosedOrganizations,
  listOrganizationClosureTraces,
  OrganizationAlreadyClosedError,
  organizationClosureMail,
  OrganizationClosureConfirmationError,
  OrganizationClosureForbiddenError,
  OrganizationClosureMfaRequiredError,
  OrganizationNotReopenableError,
  recordClosureFilesErased,
  recordOrganizationErasure,
  reopenOrganization,
  sendClosureNotice,
  type ClosedOrganization,
  type OrganizationClosureTrace,
  type OrganizationClosureView,
} from "./organization-closures";
// Lot 36a (CRM-03, DAT-12, UX-02, ARC-03 ; ADR 0069) : le contact unique du noyau. Lot 36b :
// foyers et entreprises (membres, identifiants d'entreprise).
export {
  addContactMember,
  addContactNote,
  anonymizeContacts,
  CONTACT_NOTE_MAX,
  ContactEmailTakenError,
  ContactInvalidError,
  ContactMemberNotFoundError,
  ContactNoteNotFoundError,
  ContactNotFoundError,
  createContact,
  deleteContacts,
  findContactByEmail,
  findContactsByTerms,
  getContact,
  getContactsByIds,
  listContactGroups,
  listContactMembers,
  listContactNotes,
  listContacts,
  listContactsUnchangedSince,
  normalizeCompanyIdNumber,
  normalizeContactEmail,
  normalizeVatNumber,
  removeContactMember,
  removeContactNote,
  resolveContact,
  searchContactIds,
  searchContactIdsByWord,
  updateContact,
  type ContactListItem,
} from "./contacts";
// Lot 36b (HUB-14, D11) : import de contacts.
export {
  findModifiedImportedHubElements,
  importContactRows,
  importedContactValues,
  listContactImportCandidates,
  splitPersonName,
  undoImportedHubElements,
  type ContactImportCandidate,
} from "./contacts-import";

// Lot 39a (DAT-03, HUB-17, UX-07 ; ADR 0073) — corbeille du hub : contacts et modèles de messages,
// notes de contact annulables.
export {
  ContactRestoreConflictError,
  isHubObjectTrashed,
  listTrashedHubRows,
  purgeHubElements,
  purgeTrashedHubObjects,
  restoreContactRow as restoreContact,
  restoreMessageTemplateRow as restoreMessageTemplate,
  trashContactRow as trashContact,
  type HubTrashKind,
} from "./trash";
export { restoreContactNote } from "./contacts";
export { getContactStamp } from "./contacts";

// Lot 39b (UX-09 ; D7 ; ADR 0074) — brouillons des formulaires, repris sur tout appareil.
export {
  discardFormDraft,
  FormDraftInvalidError,
  getFormDraft,
  isFormDraftKey,
  purgeFormDrafts,
  saveFormDraft,
  type FormDraft,
} from "./form-drafts";

// Lot 40b (ARC-10 ; D9 ; ADR 0076) — file des tâches de fond (e-mails tentés aussitôt, puis repris).
export { JOB_MAX_ATTEMPTS, JOB_RETENTION_DAYS, runDueJobs, takeOrganizationsWithDueJobs, type JobsPass } from "./jobs";
// Lot 49 (INV-04, D10) : une relance déjà inscrite dans la file ne prépare pas un second lien.
export { enqueueEmail, jobKeyExists } from "./jobs";
// Lot 49 (RGP-08, D9) : la purge des invités efface les exports stockés qui peuvent les contenir.
export { purgeOrganizationExportsWithGuests } from "./organization-exports";
export { purgePrivacyExportsSince } from "./privacy-exports";

// Lot 45 (CRM-07 ; D4, D5 ; ADR 0090) : doublons de contacts et fusion champ par champ.
export {
  countDuplicatePairs,
  detectAllDuplicates,
  detectDuplicatesOf,
  dismissDuplicatePair,
  DuplicatePairNotFoundError,
  getDuplicatePair,
  listContactMerges,
  mergeContacts,
  resolveMergedContactIds,
  type DuplicatePairView,
} from "./contact-duplicates";
export { ContactMergeRefusedError, MERGEABLE_FIELDS, normalizeEmail, normalizePhone, type MergeableField, type MergeChoices } from "./contact-duplicate-rules";
import { listDuplicatePairs as listPairs } from "./contact-duplicates";
import { getContactsByIds as contactsByIds } from "./contacts";

export async function listDuplicatePairs(organizationId: string) {
  return listPairs(organizationId, (ids) => contactsByIds(organizationId, ids));
}

// Lot 52 (HUB-04, EVT-06, SEC-08 ; ADR 0094) : visibilité des évènements, e-mails de sécurité du compte.
export { accountEmailContext, getEventVisibility, sendAccountEmail, setEventVisibility, type AccountEmailContext } from "./team-access";
// Lot 53 (HUB-15, UX-16, ARC-09 ; D1 à D4 ; ADR 0095, ADR 0096) : notifications de l'équipe, réglages par
// sorte et par canal, récapitulatif, plages de silence, abonnements push.
export {
  countUnreadNotifications,
  deliverDueNotifications,
  getNotificationPreferences,
  getNotificationSettings,
  listNotifications,
  listPushDevices,
  markAllNotificationsRead,
  markNotificationRead,
  notificationActionLabel,
  notificationPeople,
  notificationRecipients,
  notificationText,
  notificationTypeLabel,
  notify,
  NotificationInputError,
  purgeNotifications,
  pushPublicKey,
  pushToUser,
  removePushDevice,
  saveNotificationSettings,
  savePushSubscription,
  sendDueDigests,
  setNotificationPreference,
  type NotifyInput,
} from "./notifications";
export { localClock } from "./notification-rules";
export { setPushSender, type PushOutcome, type PushSender, type PushTarget } from "./push";
// Lot 53 (HUB-28, GC-02 ; D5, D7) : automatismes prêts à activer, leur journal, règles du radar.
export {
  automationCovers,
  AutomationInputError,
  claimDailyAutomationRun,
  getAutomationGate,
  getDefaultSendTime,
  getRiskRules,
  isSendTimeAutomation,
  listDayReminderTargets,
  listAutomationGates,
  listAutomationRuns,
  purgeAutomationRuns,
  recordAutomationRun,
  setAutomationDays,
  setAutomationEnabled,
  setAutomationSendTime,
  setDayReminderTarget,
  setDefaultSendTime,
  setRiskRule,
  type AutomationGate,
  type AutomationRunInput,
  type RiskRuleSetting,
} from "./automations";
// Lot 66a (HUB-28 ; D1 ; ADR 0112) : règles pures de l'heure d'envoi.
export { localMinutes, sendTimeReached, sendWindowOpen } from "./send-time-rules";
// Lot 66b (JRJ-01 ; D2, D3) : règles pures du rappel du jour J.
export { dayReminderDue, dayReminderKey, dayReminderSendDate, effectiveDayReminder, localDate } from "./day-reminder-rules";

// Lot 55 (MSG-04 révisée, MSG-05 ; ADR 0102) : adresse d'expédition de l'organisation, journal des
// envois, webhook du service d'envoi et alerte d'un rejet.
export {
  contactDeliveryAlert,
  EMAIL_DELIVERY_RETENTION_MONTHS,
  getSenderAddress,
  listEmailDeliveries,
  purgeEmailDeliveries,
  recipientHash,
  SenderAddressError,
  setSenderLocalPart,
} from "./email-deliveries";
export { receiveEmailDeliveryWebhook as handleEmailDeliveryWebhook } from "./delivery-alerts";
export { configureDeliveryWebhookAdapter, signSimulatedWebhook, simulatedWebhookAdapter, SIMULATED_SIGNATURE_HEADER, type EmailDeliveryWebhookAdapter } from "./delivery-webhooks";
export { proposeSenderLocalPart, senderLocalPartProblem } from "./sender-address-rules";
// Lot 55 (POR-11 ; ADR 0102) : l'envoyeur Web Push, pour les appareils des clients (module events).
export { getPushSender } from "./push";
// Lot 54 (HUB-27, ARC-06, NFR-26, DOC-06 ; ADR 0101) — abonnement en libre-service, forfaits par module,
// interrupteurs par fonction, quota de stockage.
export { getPlanCatalog, getPlanCatalogWithSource, InvalidPlanCatalogError, isSubscriptionBillingEnabled, savePlanCatalog, type PlanCatalogSource } from "./plan-catalog";
export {
  assignPlanByOperator,
  cancelSubscription,
  changeSubscription,
  getSubscription,
  isOrganizationReadOnly,
  resumeSubscription,
  runSubscriptionPass,
  startTrial,
  SubscriptionForbiddenError,
  SubscriptionManagedError,
  SubscriptionNotCancellableError,
  SubscriptionNotResumableError,
  SubscriptionSeatsError,
  SubscriptionSelectionError,
  type SubscriptionChange,
  type SubscriptionPass,
  type SubscriptionView,
} from "./subscriptions";
export { subscriptionMail, type SubscriptionMail } from "./subscription-mails";
export {
  appOffer,
  BILLING_PERIODS,
  entitledModules,
  findOption,
  findPlan,
  prorataCents,
  quotaPercent,
  storageOption,
  storageQuotaBytes,
  subscriptionPrice,
  validateSelection,
  type AppOffer,
  type BillingPeriod,
  type SelectionProblem,
  type SubscriptionSelection,
  type SubscriptionStatus,
} from "./subscription-rules";
// Lot 63g (HUB-06, HUB-15, HUB-27, SEC-09 ; ADR 0108) : écran « Apps » et demandes d'activation.
import { settleModuleRequests } from "./module-requests";
export {
  appHref,
  cancelModuleRequest,
  declineModuleRequest,
  listModuleRequests,
  listPendingModuleRequests,
  ModuleRequestError,
  moduleActivationPath,
  requestModuleActivation,
  settleModuleRequests,
  type ModuleActivationPath,
  type ModuleRequestRefusal,
  type ModuleRequestStatus,
  type ModuleRequestView,
  type PendingModuleRequest,
} from "./module-requests";
export { FEATURE_FLAG_KEYS, isFeatureEnabled, isFeatureFlagKey, listFeatureFlags, setFeatureFlagForOrganization, setFeatureFlagOpenToAll, UnknownFeatureFlagError, type FeatureFlagKey, type FeatureFlagView } from "./feature-flags";
export { getStorageQuota, isUploadBlocked, recordStorageMeasure, refreshStorageQuota, storageMeasureIsStale, type StorageQuotaView } from "./storage-quota";
export type { ElementProvenance } from "./import-repository";

// Lot 74h (G10, A6) — le prénom d'une personne de l'équipe de cette organisation (« Coupé le 20 nov. par
// Camille ») ; null pour un identifiant inconnu de l'organisation (membre retiré, autre organisation) ou
// une personne sans prénom : l'écran dit alors « Coupé le … », sans nom.
export async function teamMemberFirstName(db: AppDatabase, organizationId: string, userId: string | null): Promise<string | null> {
  if (!userId) return null;
  const member = (await listTeam(db, organizationId)).find((candidate) => candidate.id === userId);
  return member?.firstName?.trim() || null;
}
