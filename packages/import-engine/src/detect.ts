// Lot 71g (HUB-14, P-16, P-18 ; spécification du lot 71, § 5.7 ; maquette 12, « Mauvais fichier ») —
// la sorte d'un fichier déposé, lue dans son contenu, jamais dans son extension : une fiche d'évènement,
// un programme du jour J ou des prestataires retenus (PDF d'un logiciel de planning), un tableur dont les
// colonnes ressemblent à celles d'une sorte d'import (budget, contacts, carnet…), un PDF qui n'est qu'une
// image, un fichier que Symbola ne lit pas (Numbers, Pages). Le fichier arrive en mémoire, déjà passé à
// l'antivirus par l'appelant ; rien n'est gardé. Fonction sans accès au réseau ni au disque.
import type { EventSheetProfile, EventVendorsExportProfile, ProgramExportProfile } from "@symbola/starter-templates";
import { LOW_CONFIDENCE_THRESHOLD, proposeMapping, type MappableField } from "./mapping";
import { DEFAULT_PDF_LIMITS, looksLikePdf, readPdfText } from "./pdf";
import { readImportFile } from "./read";
import { parseEventSheet } from "./third-party/event-sheet";
import { parseEventVendorsExport } from "./third-party/event-vendors-export";
import { parseProgramExport } from "./third-party/program-export";
import type { ReadFailureReason, UnsupportedHint } from "./types";

export type PdfImportKind = "event_sheets" | "program" | "event_vendors";

export type ImportDetection =
  // Un PDF reconnu (ou non : kind null) ; `pages` ; `days`, les journées d'un programme ; `rows`, ses
  // moments ou les prestataires retenus ; `scanned` : une image, sans texte à lire.
  | { format: "pdf"; kind: PdfImportKind | null; pages: number | null; days?: number; rows?: number; scanned?: true }
  // Un tableur : la sorte dont il reconnaît le plus de colonnes (null : aucune n'en reconnaît assez),
  // et pour chaque sorte les intitulés reconnus, dans l'ordre du fichier.
  | { format: "table"; kind: string | null; recognized: Record<string, string[]>; rows: number }
  // Illisible (format refusé, vide, trop gros…), avec l'indice de lecture quand il y en a un.
  | { format: "unreadable"; reason: ReadFailureReason; hint?: UnsupportedHint };

export type DetectOptions = {
  pdf: {
    eventSheet: EventSheetProfile;
    programExport: ProgramExportProfile;
    eventVendorsExport: EventVendorsExportProfile;
  };
  // Les champs de chaque sorte d'import d'un tableur, et les intitulés qui les désignent.
  tables: Record<string, readonly MappableField[]>;
  columnSynonyms: Record<string, string[]>;
  limits: { maxBytes: number; maxRows: number; maxPages: number; timeoutMs?: number };
};

// Une sorte de tableur est retenue quand elle reconnaît au moins trois colonnes, et deux de plus que la
// suivante : un fichier de contacts n'est jamais pris pour un carnet de prestataires sur deux colonnes.
export const TABLE_KIND_MIN_COLUMNS = 3;
const TABLE_KIND_MARGIN = 2;

/** Les intitulés d'un tableur reconnus pour une sorte, sûrs (au-dessus du seuil de confiance). */
export function recognizedHeaders(headers: string[], rows: string[][], fields: readonly MappableField[], synonyms: Record<string, string[]>): string[] {
  return proposeMapping({ headers, rows, fields, synonyms })
    .filter((proposal) => proposal.fieldKey !== null && proposal.confidence >= LOW_CONFIDENCE_THRESHOLD)
    .sort((a, b) => a.columnIndex - b.columnIndex)
    .map((proposal) => headers[proposal.columnIndex] ?? "")
    .filter((header) => header !== "");
}

/** La sorte la plus probable d'après les colonnes reconnues, ou null quand rien ne la distingue. */
export function bestTableKind(recognized: Record<string, string[]>): string | null {
  const ranked = Object.entries(recognized).sort((a, b) => b[1].length - a[1].length);
  const [first, second] = ranked;
  if (!first || first[1].length < TABLE_KIND_MIN_COLUMNS) return null;
  if (second && second[1].length + TABLE_KIND_MARGIN > first[1].length) return null;
  return first[0];
}

export async function detectImportKind(bytes: Uint8Array, options: DetectOptions): Promise<ImportDetection> {
  if (looksLikePdf(bytes)) return detectPdf(bytes, options);
  const read = readImportFile(bytes, { maxBytes: options.limits.maxBytes, maxRows: options.limits.maxRows });
  if (!read.ok) return read.hint ? { format: "unreadable", reason: read.reason, hint: read.hint } : { format: "unreadable", reason: read.reason };
  const { headers, rows } = read.table;
  const recognized = Object.fromEntries(Object.entries(options.tables).map(([kind, fields]) => [kind, recognizedHeaders(headers, rows, fields, options.columnSynonyms)]));
  return { format: "table", kind: bestTableKind(recognized), recognized, rows: rows.length };
}

async function detectPdf(bytes: Uint8Array, options: DetectOptions): Promise<ImportDetection> {
  const read = await readPdfText(bytes, { maxBytes: options.limits.maxBytes, maxPages: options.limits.maxPages, timeoutMs: options.limits.timeoutMs ?? DEFAULT_PDF_LIMITS.timeoutMs });
  if (!read.ok) {
    if (read.reason === "no_text") return { format: "pdf", kind: null, pages: null, scanned: true };
    return { format: "pdf", kind: null, pages: read.pages ?? null };
  }
  const { pages } = read;
  const { eventSheet, programExport, eventVendorsExport } = options.pdf;
  // Une fiche tient sur une page (règle de l'import des fiches).
  if (pages.length === 1 && parseEventSheet(pages[0]!, eventSheet).ok) return { format: "pdf", kind: "event_sheets", pages: 1 };
  const calendar = { weekdays: eventSheet.weekdays, months: eventSheet.months };
  if (pages.length <= programExport.maxPages) {
    const program = parseProgramExport(pages, programExport, calendar);
    if (program.ok) {
      const days = new Set(program.program.rows.map((row) => row.date).filter((date): date is string => date !== null)).size;
      return { format: "pdf", kind: "program", pages: pages.length, days, rows: program.program.rows.length };
    }
  }
  if (pages.length <= eventVendorsExport.maxPages) {
    const vendors = parseEventVendorsExport(pages, eventVendorsExport, { calendar, footerPrefix: programExport.footerPrefix, plannerRoles: programExport.plannerRoles });
    if (vendors.ok) return { format: "pdf", kind: "event_vendors", pages: pages.length, rows: vendors.export.rows.length };
  }
  return { format: "pdf", kind: null, pages: pages.length };
}
