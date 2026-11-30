// IMP-01 — étape « fichier » : type d'éléments choisi, fichier reçu, analysé
// par l'antivirus et lu ; l'import en cours s'ouvre sur l'étape suivante. Lot 16
// (L16-SEC-02, ADR 0044) : par cette route dédiée plutôt qu'une action serveur ;
// origine, session, limite de débit et taille sont vérifiées avant la lecture
// du fichier (lib/uploads/receive.ts). La route renvoie l'adresse de l'étape
// suivante, où le formulaire mène.
import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { appDatabase } from "@symbola/db/client";
import { formatFileSize, type Locale } from "@symbola/i18n";
import { getImportColumns, getImportDraft, getImportLimits, getTakeover, startEventSheetsImport, startImport, startPdfImport } from "@/modules/hub/service";
import { misplacedNotice, rejectionNotice, type NoticeContext } from "@/lib/import/upload-notice";
import type { ImportNotice } from "../notice";
import { saveColumnsIfNothingToDecide } from "@/lib/import/columns";
import { receiveUpload, uploadResponse } from "@/lib/uploads/receive";
import { availableImportEntityTypes, availablePdfImportEntityTypes, parseEntityType, parsePdfEntityType } from "../access";
import { getEvent } from "@/modules/events/service";
import { isValidId } from "@/app/events/module-access";
import { parseStepKind } from "@/app/reprise/access";
import { taskListViewer } from "@/lib/event-visibility";
import { takeoverForUpload } from "@/lib/takeover/flow";

// Lot 71g (HUB-14, P-16, P-18 ; maquette 12) : chaque refus a son message, « Erreur : » d'abord, puis
// quoi faire et les boutons qui font la suite (lib/import/upload-notice.ts) ; un fichier d'une autre sorte
// dit ce qu'il est et où il va, sans être redéposé.
function rejected(notice: ImportNotice): Response {
  return uploadResponse({ error: notice.message, notice } as Parameters<typeof uploadResponse>[0]);
}

export async function POST(request: Request): Promise<Response> {
  const received = await receiveUpload(request);
  if (!received.ok) return received.response;
  const { user, formData } = received;
  const t = await getTranslations("Import");
  const organizationId = user.organizationId;

  const requested = String(formData.get("entityType") ?? "");
  // Lot 71e (HUB-14, SEC-21) : un PDF de prestataires retenus ou de programme, pour un mariage seulement.
  const pdfType = parsePdfEntityType(requested);
  const entityType = pdfType ?? parseEntityType(requested);
  if (!entityType || !(pdfType ? (await availablePdfImportEntityTypes(organizationId)).includes(pdfType) : (await availableImportEntityTypes(organizationId)).includes(entityType))) {
    return uploadResponse({ error: t("missingEntityType") });
  }
  // Lot 71b (HUB-14) : le fichier d'une ligne de reprise. La reprise est de l'organisation et visible
  // de la personne, la sorte du fichier est celle de sa ligne ; sinon, rien n'est lu (SEC-13).
  const takeoverId = String(formData.get("takeoverId") ?? "");
  const takeoverKind = parseStepKind(formData.get("takeoverKind"));
  const fromTakeover = takeoverId !== "" || takeoverKind !== null;
  // Lot 71g (HUB-14, P-16) : « Le garder pour la ligne 6 » ou « Le reprendre comme… » : le même fichier,
  // renvoyé à une autre ligne de la même reprise ; « Choisir les colonnes » : malgré aucune colonne reconnue.
  const keep = formData.get("keep") === "1";
  const force = formData.get("force") === "1";
  const actor = { organizationId, userId: user.id, viewer: await taskListViewer({ user: { id: user.id, role: user.role, organizationId } }) };
  const takeover = fromTakeover && isValidId(takeoverId) && takeoverKind ? await takeoverForUpload(actor, takeoverId, takeoverKind, { keep }) : null;
  if (fromTakeover && (!takeover || takeover.entityType !== entityType)) return uploadResponse({ error: t("importNotFound") });
  const db = appDatabase();
  const limits = await getImportLimits(db);
  const locale = (await getLocale()) as Locale;
  const takeoverView = takeover ? await getTakeover(db, organizationId, takeoverId, actor.viewer) : null;
  const context: NoticeContext = {
    requested: entityType,
    available: [...(await availableImportEntityTypes(organizationId))],
    takeover: takeoverView ? { id: takeoverView.id, eventId: takeoverView.eventId, steps: takeoverView.steps } : null,
  };
  const tErrors = await getTranslations("ImportErrors");
  const facts = { maxSize: formatFileSize(limits.maxBytes, locale), maxRows: limits.maxRows };
  // Journalisé sans le nom du fichier ni son contenu (SEC-20).
  const refuse = (result: { reason: string; hint?: Parameters<typeof rejectionNotice>[2]["hint"]; misplaced?: Parameters<typeof misplacedNotice>[1]; pages?: number | null }) => {
    console.warn("import refusé", { organizationId, reason: result.reason, hint: result.hint, kind: result.misplaced?.kind });
    return rejected(result.misplaced ? misplacedNotice(tErrors, result.misplaced, context) : rejectionNotice(tErrors, result.reason, { ...facts, hint: result.hint, pages: result.pages ?? null }, context));
  };
  // Lot 14c (IMP-08) : une ou plusieurs fiches événement PDF.
  if (entityType === "event_sheets") {
    const files = formData.getAll("file").filter((entry): entry is File => entry instanceof File && entry.size > 0);
    if (files.length === 0) return uploadResponse({ error: t("missingFile") });
    // Lot 71b : une reprise, un mariage, une fiche.
    if (takeover && files.length > 1) return uploadResponse({ error: (await getTranslations("Takeover"))("oneSheet") });
    const started = await startEventSheetsImport(db, {
      organizationId,
      userId: user.id,
      files: await Promise.all(files.map(async (entry) => ({ fileName: entry.name, bytes: new Uint8Array(await entry.arrayBuffer()) }))),
    });
    if (started.status === "rejected") {
      if (started.reason === "empty") return uploadResponse({ error: t("missingFile") });
      return refuse(started);
    }
    if (takeover) await takeover.attach(started.importId);
    revalidatePath("/import");
    return uploadResponse({ redirect: `/import/${started.importId}` });
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return uploadResponse({ error: t("missingFile") });

  if (pdfType) {
    const targetId = String(formData.get("targetEventId") ?? "");
    const eventId = takeover ? takeover.targetEventId : isValidId(targetId) ? targetId : null;
    const event = eventId ? await getEvent(organizationId, eventId).catch(() => null) : null;
    // Lot 71g : gardé pour sa ligne de reprise avant que le mariage existe (il le recevra avec elle).
    const keptForLater = takeover !== null && keep && takeover.eventId === null;
    // Un mariage d'une autre organisation, ou un essai : la même réponse qu'un import inexistant (SEC-13).
    if (!keptForLater && (!event || event.isDemo)) return uploadResponse({ error: t("importNotFound") });
    const started = await startPdfImport(db, { organizationId, userId: user.id, entityType: pdfType, fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()), targetEventId: keptForLater ? null : event!.id });
    if (started.status === "rejected") return refuse(started);
    if (takeover) await takeover.attach(started.importId);
    revalidatePath("/import");
    if (keptForLater) {
      revalidatePath(`/reprise/${takeoverId}`);
      return uploadResponse({ redirect: `/reprise/${takeoverId}?garde=${takeoverKind}` });
    }
    return uploadResponse({ redirect: `/import/${started.importId}/pdf` });
  }

  // Lot 65g (HUB-14, BUD-04) : l'évènement d'où l'import est lancé, s'il est bien de l'organisation.
  const targetId = String(formData.get("targetEventId") ?? "");
  const targetEventId = takeover
    ? takeover.targetEventId
    : (entityType === "budget_lines" || entityType === "tasks") && isValidId(targetId) && (await getEvent(organizationId, targetId).catch(() => null))
      ? targetId
      : null;
  const result = await startImport(db, { organizationId, userId: user.id, entityType, fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()), targetEventId, force });
  if (result.status === "rejected") return refuse(result);
  // Lot 71b : rattaché à sa ligne avant l'enregistrement des colonnes (un budget qui nomme ses
  // prestataires couvre leur ligne dès ce moment).
  if (takeover) await takeover.attach(result.importId);
  // Lot 16 (IMP-11) : rien à décider sur les colonnes, l'étape est faite d'office.
  await saveColumnsIfNothingToDecide(organizationId, result.importId);
  revalidatePath("/import");
  // Lot 63b (HUB-14, UX-15) : lignes lues et colonnes reconnues, pour la fenêtre de chargement.
  const [draft, columns] = await Promise.all([getImportDraft(db, organizationId, result.importId), getImportColumns(db, organizationId, result.importId)]);
  const reading = draft && columns ? { rows: draft.rowCount, columns: columns.columns.length, recognized: columns.columns.filter((column) => column.proposedFieldKey !== null || column.profileDecision !== null).length } : undefined;
  return uploadResponse({ redirect: `/import/${result.importId}`, ...(reading ? { reading } : {}) } as Parameters<typeof uploadResponse>[0]);
}
