import { randomUUID } from "node:crypto";
// Lot 71e (HUB-14, SEC-21 ; spécification du lot 71, § 5.5 et § 6 ; ADR 0119) — les PDF des prestataires
// retenus et du programme d'un logiciel de planning entrent dans le journal commun des imports. Mêmes
// contrôles qu'à toute porte : taille réglée par l'Admin, antivirus avant toute lecture, type lu dans le
// contenu, pages et temps de lecture bornés, nom régénéré ; le fichier n'est jamais gardé : seul ce qui
// a été lu (chaque texte neutralisé, =, +, - ou @ en tête) attend la confirmation dans le brouillon, et
// part avec lui (confirmé, abandonné ou expiré). Un import vise toujours un mariage (contrôlé par
// l'appelant, le module des évènements).
import type { AppDatabase } from "@symbola/db/client";
import type { ImportPdfDecisions } from "@symbola/db/schema/hub";
import { parseEnv } from "@symbola/env";
import { scanBuffer } from "@symbola/files";
import {
  DEFAULT_PDF_LIMITS,
  looksLikePdf,
  parseEventVendorsExport,
  parseProgramExport,
  readPdfText,
  type EventVendorsExport,
  type ProgramExport,
} from "@symbola/import-engine";
import { planningSoftwareProfile } from "@symbola/starter-templates";
import { and, eq } from "drizzle-orm";
import { imports } from "@symbola/db/schema/hub";
import { withOrganization } from "@symbola/db/with-organization";
import { findImport, insertImport, updateDraftMatching } from "./import-repository";
import { getImportLimits, sanitizeFileName } from "./imports";
import { detectImportFile, misplacementOf, type ImportMisplacement } from "./import-detect";

export type { ImportPdfDecisions } from "@symbola/db/schema/hub";

export const PDF_IMPORT_ENTITY_TYPES = ["event_vendors", "program"] as const;
export type PdfImportEntityType = (typeof PDF_IMPORT_ENTITY_TYPES)[number];

export function isPdfImportEntityType(value: string): value is PdfImportEntityType {
  return (PDF_IMPORT_ENTITY_TYPES as readonly string[]).includes(value);
}

// Lot 71g (HUB-14, P-16) : `scanned`, une image sans texte ; `wrong_kind`, un fichier d'une autre sorte.
export type PdfImportRejection = "empty" | "too_large" | "infected" | "too_many_pages" | "not_pdf" | "not_event_vendors_pdf" | "not_program_pdf" | "scanned" | "wrong_kind";

export type PdfImportDocument = { kind: "event_vendors"; export: EventVendorsExport } | { kind: "program"; program: ProgramExport };

export type StartPdfImportResult = { status: "rejected"; reason: PdfImportRejection; misplaced?: ImportMisplacement } | { status: "started"; importId: string };

const DAY_MS = 24 * 60 * 60 * 1000;

export async function startPdfImport(
  db: AppDatabase,
  // Lot 71g (HUB-14, P-16) : `targetEventId` null, un programme déposé à la ligne « Le mariage » d'une
  // reprise et gardé pour sa ligne : il reçoit le mariage quand la reprise le reçoit.
  input: { organizationId: string; userId: string; entityType: PdfImportEntityType; fileName: string; bytes: Uint8Array; targetEventId: string | null; now?: Date },
): Promise<StartPdfImportResult> {
  const now = input.now ?? new Date();
  const limits = await getImportLimits(db);
  if (input.bytes.length === 0) return { status: "rejected", reason: "empty" };
  if (input.bytes.length > limits.maxBytes) return { status: "rejected", reason: "too_large" };
  const env = parseEnv(process.env);
  const scan = await scanBuffer(Buffer.from(input.bytes), { host: env.CLAMAV_HOST, port: env.CLAMAV_PORT });
  if (scan.infected) return { status: "rejected", reason: "infected" };
  const notThis = input.entityType === "event_vendors" ? "not_event_vendors_pdf" : "not_program_pdf";
  // Lot 71g (HUB-14, P-16) : ce qu'est le fichier, quand ce n'est pas ce PDF-là (un tableur, une fiche).
  const misplacedOr = async (fallback: PdfImportRejection): Promise<StartPdfImportResult> => {
    const detection = await detectImportFile(input.bytes, limits);
    if (detection.format === "pdf" && detection.scanned) return { status: "rejected", reason: "scanned" };
    const misplaced = misplacementOf(input.entityType, detection);
    return misplaced ? { status: "rejected", reason: "wrong_kind", misplaced } : { status: "rejected", reason: fallback };
  };
  if (!looksLikePdf(input.bytes)) return misplacedOr("not_pdf");
  const profile = planningSoftwareProfile();
  const maxPages = input.entityType === "event_vendors" ? profile.eventVendorsExport.maxPages : profile.programExport.maxPages;
  const read = await readPdfText(input.bytes, { ...DEFAULT_PDF_LIMITS, maxBytes: limits.maxBytes, maxPages });
  if (!read.ok) {
    if (read.reason === "too_large") return { status: "rejected", reason: "too_large" };
    if (read.reason === "no_text") return { status: "rejected", reason: "scanned" };
    return misplacedOr(read.reason === "too_many_pages" ? "too_many_pages" : notThis);
  }
  const calendar = { weekdays: profile.eventSheet.weekdays, months: profile.eventSheet.months };
  let document: PdfImportDocument;
  let neutralized: number;
  let rowCount: number;
  if (input.entityType === "event_vendors") {
    const parsed = parseEventVendorsExport(read.pages, profile.eventVendorsExport, { calendar, footerPrefix: profile.programExport.footerPrefix, plannerRoles: profile.programExport.plannerRoles });
    if (!parsed.ok) return misplacedOr(notThis);
    document = { kind: "event_vendors", export: parsed.export };
    neutralized = parsed.neutralized;
    rowCount = parsed.export.rows.length;
  } else {
    const parsed = parseProgramExport(read.pages, profile.programExport, calendar);
    if (!parsed.ok) return misplacedOr(notThis);
    document = { kind: "program", program: parsed.program };
    neutralized = parsed.neutralized;
    rowCount = parsed.program.rows.length;
  }
  const row = await insertImport(db, {
    id: randomUUID(),
    organizationId: input.organizationId,
    createdByUserId: input.userId,
    entityType: input.entityType,
    fileName: sanitizeFileName(input.fileName),
    fileFormat: "pdf",
    fileSizeBytes: input.bytes.length,
    encoding: null,
    delimiter: null,
    headerRowIndex: 0,
    headers: [],
    // Ce qui a été lu, en une cellule : effacé à la confirmation, à l'abandon et à l'expiration.
    rows: [[JSON.stringify(document)]],
    sourceLineNumbers: [],
    rowCount,
    neutralizedCells: neutralized,
    mapping: [],
    matching: { matches: [], rowEvents: [], pdf: {} },
    targetEventId: input.targetEventId,
    expiresAt: new Date(now.getTime() + limits.draftRetentionDays * DAY_MS),
    createdAt: now,
    updatedAt: now,
  });
  return { status: "started", importId: row.id };
}

export type PdfImportDraft = {
  id: string;
  entityType: PdfImportEntityType;
  fileName: string;
  createdByUserId: string;
  createdAt: Date;
  expiresAt: Date;
  targetEventId: string | null;
  takeoverId: string | null;
  neutralizedCells: number;
  document: PdfImportDocument;
  decisions: ImportPdfDecisions;
};

// Le brouillon d'un PDF de l'organisation, encore ouvert ; null sinon (d'une autre organisation, d'une
// autre sorte, confirmé, abandonné, expiré : la même réponse, SEC-13).
export async function getPdfImportDraft(db: AppDatabase, organizationId: string, importId: string, now: Date = new Date()): Promise<PdfImportDraft | null> {
  const row = await findImport(db, organizationId, importId);
  if (!row || row.status !== "draft" || row.expiresAt <= now || !isPdfImportEntityType(row.entityType)) return null;
  const cell = row.rows?.[0]?.[0];
  if (!cell) return null;
  let document: PdfImportDocument;
  try {
    document = JSON.parse(cell) as PdfImportDocument;
  } catch {
    return null;
  }
  if (document.kind !== row.entityType) return null;
  return {
    id: row.id,
    entityType: row.entityType,
    fileName: row.fileName,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    targetEventId: row.targetEventId ?? null,
    takeoverId: row.takeoverId ?? null,
    neutralizedCells: row.neutralizedCells,
    document,
    decisions: row.matching?.pdf ?? {},
  };
}

// Les choix de la planner, fusionnés avec les précédents (une ligne, un intervenant à la fois). false :
// brouillon introuvable.
export async function savePdfImportDecisions(
  db: AppDatabase,
  input: { organizationId: string; importId: string; decisions: ImportPdfDecisions; now?: Date },
): Promise<boolean> {
  const now = input.now ?? new Date();
  const row = await findImport(db, input.organizationId, input.importId);
  if (!row || row.status !== "draft" || row.expiresAt <= now || !isPdfImportEntityType(row.entityType)) return false;
  const current: ImportPdfDecisions = row.matching?.pdf ?? {};
  const vendorRows = new Map((current.vendorRows ?? []).map((entry) => [entry.line, entry] as const));
  for (const entry of input.decisions.vendorRows ?? []) vendorRows.set(entry.line, { ...vendorRows.get(entry.line), ...entry });
  const speakerSlots = new Map((current.speakerSlots ?? []).map((entry) => [entry.index, entry] as const));
  for (const entry of input.decisions.speakerSlots ?? []) speakerSlots.set(entry.index, entry);
  const merged: ImportPdfDecisions = {
    ...current,
    ...(input.decisions.coupleConfirmed !== undefined ? { coupleConfirmed: input.decisions.coupleConfirmed } : {}),
    ...(input.decisions.reviewed !== undefined ? { reviewed: input.decisions.reviewed } : {}),
    vendorRows: [...vendorRows.values()].sort((a, b) => a.line - b.line),
    speakerSlots: [...speakerSlots.values()].sort((a, b) => a.index - b.index),
  };
  return updateDraftMatching(db, input.organizationId, input.importId, { ...(row.matching ?? { matches: [], rowEvents: [] }), pdf: merged }, now);
}

// Lot 71e (CHR-08 ; R13) : un programme de ce mariage a-t-il été repris d'un PDF (import encore appliqué) ?
// Ses fins manquantes sont alors « à compléter », et « heure de fin à venir » pour les destinataires.
export async function eventHasAppliedPdfImport(db: AppDatabase, organizationId: string, eventId: string, entityType: PdfImportEntityType): Promise<boolean> {
  return withOrganization(db, organizationId, async (tx) => {
    const [row] = await tx
      .select({ id: imports.id })
      .from(imports)
      .where(and(eq(imports.targetEventId, eventId), eq(imports.entityType, entityType), eq(imports.status, "applied")))
      .limit(1);
    return Boolean(row);
  });
}
