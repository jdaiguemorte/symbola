// Lot 71g (HUB-14, P-03, C-58, C-60 ; spécification du lot 71, § 5.7, critères 4 et 5 ; maquette 12,
// « Lignes à corriger ») — les lignes qui ne peuvent pas être reprises telles quelles se corrigent à
// l'étape « Vérifier », ici et pas dans le tableur, ou se laissent de côté (listées au bilan). Chaque
// valeur corrigée repasse par la validation (Zod, puis la règle de son champ) et par la neutralisation,
// côté serveur ; une correction refusée n'écrit rien. Aucune valeur n'est journalisée (SEC-20).
import { appDatabase } from "@symbola/db/client";
import type { ImportMatching } from "@symbola/db/schema/hub";
import type { ParsedImportRow } from "@symbola/import-engine";
import { getImportWorkingSet, saveImportCorrections, saveImportMatching, type ImportWorkingSet } from "@/modules/hub/service";
import { correctedValue, correctionInputSchema, isRowToFix } from "./correction-rules";
import { computeImportMatching, parseWorkingSetRows } from "./matching";

export type CorrectionResult = { status: "saved" } | { status: "invalid"; rowIndex: number | null; fieldKey: string | null } | { status: "not_found" };

/** Les lignes à corriger, encore à décider (ni corrigées ni laissées de côté), et celles laissées de côté. */
export function rowsToFix<Row extends Pick<ParsedImportRow, "rowIndex" | "errors">>(set: Pick<ImportWorkingSet, "entityType" | "matching">, rows: readonly Row[]): { pending: Row[]; aside: Row[] } {
  const aside = new Set(set.matching?.setAside ?? []);
  const toFix = rows.filter((row) => isRowToFix(set.entityType, row));
  return { pending: toFix.filter((row) => !aside.has(row.rowIndex)), aside: rows.filter((row) => row.errors.length > 0 && aside.has(row.rowIndex)) };
}

// Les lignes devenues lisibles reçoivent leur mariage et leur rangement, sans toucher aux décisions déjà
// prises sur les autres (doublons, postes gardés ou retirés).
function mergeMatching(current: ImportMatching, fresh: ImportMatching): ImportMatching {
  const known = new Set(current.rowEvents.map((entry) => entry.rowIndex));
  const matched = new Set(current.matches.map((entry) => entry.rowIndex));
  const links = new Set((current.vendorLinks ?? []).map((link) => link.name));
  const vendorLinks = [...(current.vendorLinks ?? []), ...(fresh.vendorLinks ?? []).filter((link) => !links.has(link.name))];
  return {
    ...current,
    matches: [...current.matches, ...fresh.matches.filter((entry) => !matched.has(entry.rowIndex))],
    rowEvents: [...current.rowEvents, ...fresh.rowEvents.filter((entry) => !known.has(entry.rowIndex))],
    ...(vendorLinks.length > 0 ? { vendorLinks } : {}),
  };
}

async function save(organizationId: string, importId: string, set: ImportWorkingSet, next: Pick<ImportMatching, "corrections" | "setAside">): Promise<boolean> {
  const db = appDatabase();
  const saved = await saveImportCorrections(db, { organizationId, importId, corrections: next.corrections ?? [], setAside: next.setAside ?? [] });
  if (!saved || !set.matching) return saved;
  // Le rangement des lignes devenues lisibles est calculé sur les valeurs corrigées.
  const corrected = { ...set, matching: { ...set.matching, ...next } };
  const fresh = await computeImportMatching(organizationId, corrected);
  return saveImportMatching(db, { organizationId, importId, matching: { ...mergeMatching(set.matching, fresh), ...next } });
}

// Une correction, telle qu'elle arrive du formulaire (ou d'un appel qui contourne l'écran). Refusée si la
// ligne n'a pas d'erreur sur ce champ, si l'erreur ne se corrige pas à l'écran, ou si la valeur ne convient
// pas : rien n'est écrit.
export async function correctImportRow(organizationId: string, importId: string, input: unknown): Promise<CorrectionResult> {
  const parsed = correctionInputSchema.safeParse(input);
  if (!parsed.success) return { status: "invalid", rowIndex: null, fieldKey: null };
  const { rowIndex, fieldKey, value } = parsed.data;
  const set = await getImportWorkingSet(appDatabase(), organizationId, importId);
  if (!set) return { status: "not_found" };
  const row = parseWorkingSetRows(set).find((candidate) => candidate.rowIndex === rowIndex);
  const error = row?.errors.find((candidate) => candidate.fieldKey === fieldKey);
  if (!row || !error) return { status: "invalid", rowIndex, fieldKey };
  const outcome = correctedValue(set.entityType, error, value);
  if (!outcome.ok) return { status: "invalid", rowIndex, fieldKey };
  const corrections = [...(set.matching?.corrections ?? []).filter((entry) => !(entry.rowIndex === rowIndex && entry.fieldKey === fieldKey)), { rowIndex, fieldKey, value: outcome.value }];
  // Corrigée, la ligne n'est plus de côté.
  const setAside = (set.matching?.setAside ?? []).filter((index) => index !== rowIndex);
  return (await save(organizationId, importId, set, { corrections, setAside })) ? { status: "saved" } : { status: "not_found" };
}

// « Laisser ces lignes de côté » (toutes les lignes à corriger, ou une seule), ou les reprendre. Seule
// une ligne en erreur se laisse de côté.
export async function setImportRowsAside(organizationId: string, importId: string, input: { rowIndexes: number[] | "all"; aside: boolean }): Promise<boolean> {
  const set = await getImportWorkingSet(appDatabase(), organizationId, importId);
  if (!set) return false;
  const rows = parseWorkingSetRows(set);
  const inError = new Set(rows.filter((row) => row.errors.length > 0).map((row) => row.rowIndex));
  const targets = input.rowIndexes === "all" ? rowsToFix(set, rows).pending.map((row) => row.rowIndex) : input.rowIndexes;
  if (targets.some((index) => !Number.isInteger(index) || !inError.has(index))) return false;
  const current = new Set(set.matching?.setAside ?? []);
  for (const index of targets) {
    if (input.aside) current.add(index);
    else current.delete(index);
  }
  return save(organizationId, importId, set, { corrections: set.matching?.corrections ?? [], setAside: [...current] });
}
