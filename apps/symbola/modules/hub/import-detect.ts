// Lot 71g (HUB-14, P-16, P-18 ; spécification du lot 71, § 5.7 ; maquette 12, « Mauvais fichier ») — un
// fichier déposé à la mauvaise porte : ce qu'il est (lu dans son contenu, jamais dans son extension), pour
// que l'écran le dise et propose sa bonne place. Appelé par les portes d'envoi après l'antivirus ; rien
// n'est gardé de cette lecture, et aucun nom de fichier ni contenu n'est journalisé (SEC-20).
import { IMPORT_FIELDS, IMPORT_FILE_ENTITY_TYPES, type ImportEntityType } from "@symbola/contracts";
import {
  bestTableKind,
  detectImportKind,
  detectVendorsExport,
  readImportFile,
  recognizedHeaders,
  TABLE_KIND_MIN_COLUMNS,
  type ImportDetection,
  type ImportTable,
} from "@symbola/import-engine";
import { planningSoftwareProfile, starterImportSynonyms } from "@symbola/starter-templates";

// Le nombre de pages lu pour reconnaître un PDF : assez pour un programme ou des prestataires retenus.
const DETECTION_MAX_PAGES = 10;

// Ce que le fichier est, quand ce n'est pas ce que la porte attend. `columns` : les intitulés reconnus
// (« Poste, Prévu, Réel… ») ; `pages`, `days`, `rows` : ce que le PDF contient.
export type ImportMisplacement = {
  kind: ImportEntityType;
  pages?: number | null;
  days?: number;
  rows?: number;
  columns?: string[];
};

function tableKinds(): Record<string, (typeof IMPORT_FIELDS)[ImportEntityType]> {
  return Object.fromEntries(IMPORT_FILE_ENTITY_TYPES.filter((kind) => kind !== "event_sheets").map((kind) => [kind, IMPORT_FIELDS[kind]]));
}

export async function detectImportFile(bytes: Uint8Array, limits: { maxBytes: number; maxRows: number }): Promise<ImportDetection> {
  return detectImportKind(bytes, {
    pdf: planningSoftwareProfile(),
    tables: tableKinds(),
    columnSynonyms: starterImportSynonyms().columns,
    limits: { maxBytes: limits.maxBytes, maxRows: limits.maxRows, maxPages: DETECTION_MAX_PAGES },
  });
}

/** Les colonnes d'un tableur déjà lu, reconnues pour chaque sorte ; l'export du carnet d'un logiciel tiers compte pour un carnet. */
export function recognizedByKind(table: Pick<ImportTable, "headers" | "rows">): Record<string, string[]> {
  const synonyms = starterImportSynonyms().columns;
  const recognized = Object.fromEntries(Object.entries(tableKinds()).map(([kind, fields]) => [kind, recognizedHeaders(table.headers, table.rows, fields, synonyms)]));
  if (detectVendorsExport(table, planningSoftwareProfile().vendors).matched) recognized.vendors = table.headers.filter((header) => header !== "");
  return recognized;
}

// La sorte d'un tableur quand elle n'est pas celle demandée : la demandée ne reconnaît presque rien (une
// colonne au plus), une autre en reconnaît nettement plus. null : le fichier est à sa place, ou rien ne
// permet de le dire.
export function tableMisplacement(requested: ImportEntityType, recognized: Record<string, string[]>, rows: number): ImportMisplacement | null {
  if ((recognized[requested]?.length ?? 0) > 1) return null;
  const best = bestTableKind(recognized);
  if (!best || best === requested) return null;
  return { kind: best as ImportEntityType, columns: recognized[best]!.slice(0, 6), rows };
}

/** Aucune colonne reconnue pour la sorte demandée (la planner peut encore les choisir à la main). */
export function recognizesNothing(requested: ImportEntityType, recognized: Record<string, string[]>): boolean {
  return (recognized[requested]?.length ?? 0) === 0;
}

// Ce qu'est un fichier déposé à une porte qui attend autre chose : la sorte lue, ou null (à sa place,
// illisible, ou inconnu).
export function misplacementOf(requested: ImportEntityType, detection: ImportDetection): ImportMisplacement | null {
  if (detection.format === "pdf") {
    if (!detection.kind || detection.kind === requested) return null;
    return { kind: detection.kind, pages: detection.pages, ...(detection.days !== undefined ? { days: detection.days } : {}), ...(detection.rows !== undefined ? { rows: detection.rows } : {}) };
  }
  if (detection.format === "table") return tableMisplacement(requested, detection.recognized, detection.rows);
  return null;
}

/** Un tableur relu pour sa sorte, quand la porte attendait un PDF. */
export function readTableForDetection(bytes: Uint8Array, limits: { maxBytes: number; maxRows: number }): Pick<ImportTable, "headers" | "rows"> | null {
  const read = readImportFile(bytes, limits);
  return read.ok ? read.table : null;
}

export { TABLE_KIND_MIN_COLUMNS };
