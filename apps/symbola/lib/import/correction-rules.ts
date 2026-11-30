// Lot 71g (HUB-14, P-03, C-58, C-60 ; spécification du lot 71, § 5.7 et § 6 ; maquette 12, « Lignes à
// corriger ») — les règles des lignes à corriger à l'étape « Vérifier », sans accès à la base : quelles
// erreurs se corrigent à l'écran (une date impossible, un montant illisible ou ambigu, un champ
// obligatoire vide), et la valeur qu'une correction donne, validée comme toute entrée externe (Zod) puis
// neutralisée (une cellule qui commence par =, +, - ou @ ne devient jamais une formule, CLAUDE.md § 5).
// Une correction invalide est refusée par le serveur, même si l'écran est contourné.
import { IMPORT_FIELDS, type ImportEntityType } from "@symbola/contracts";
import { ambiguousAmountReadings, neutralizeCell, parseAmountCents, parseDate, type RowError } from "@symbola/import-engine";
import { z } from "zod";

export const CORRECTABLE_CODES = ["invalid_date", "invalid_amount", "ambiguous_amount", "required_missing"] as const;
type CorrectableCode = (typeof CORRECTABLE_CODES)[number];

export type CorrectableKind = "date" | "amount" | "text";

/** Le genre de valeur d'un champ qui se corrige à l'écran ; null : un champ qui ne se corrige pas ici. */
export function correctableKind(entityType: ImportEntityType, fieldKey: string): CorrectableKind | null {
  const field = IMPORT_FIELDS[entityType].find((candidate) => candidate.key === fieldKey);
  if (!field) return null;
  return field.kind === "date" || field.kind === "amount" || field.kind === "text" ? field.kind : null;
}

export function isCorrectable(entityType: ImportEntityType, error: Pick<RowError, "code" | "fieldKey">): boolean {
  if (!(CORRECTABLE_CODES as readonly string[]).includes(error.code)) return false;
  const kind = correctableKind(entityType, error.fieldKey);
  if (!kind) return false;
  if (error.code === "invalid_date") return kind === "date";
  if (error.code === "invalid_amount" || error.code === "ambiguous_amount") return kind === "amount";
  return true;
}

/** Une ligne à corriger : en erreur, et chacune de ses erreurs se corrige à l'écran. */
export function isRowToFix(entityType: ImportEntityType, row: { errors: readonly Pick<RowError, "code" | "fieldKey">[] }): boolean {
  return row.errors.length > 0 && row.errors.every((error) => isCorrectable(entityType, error));
}

/** Les deux lectures d'un montant ambigu, en centimes (milliers, puis décimales). */
export function ambiguousReadings(raw: string): [number, number] | null {
  return ambiguousAmountReadings(raw, "comma") ?? ambiguousAmountReadings(raw, "dot");
}

// Ce qu'envoie le formulaire d'une ligne (ou un appel qui contourne l'écran) : validé avant tout.
export const correctionInputSchema = z.strictObject({
  rowIndex: z.coerce.number().int().min(0).max(100_000),
  fieldKey: z.string().trim().min(1).max(80),
  value: z.string().max(500),
});
export type CorrectionInput = z.infer<typeof correctionInputSchema>;

const DAY_MONTH_YEAR = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/;
const TEXT_MAX = 200;

export type CorrectionOutcome = { ok: true; value: string | number } | { ok: false; reason: "invalid_value" | "not_correctable" };

// La valeur que donne une correction pour une erreur de la ligne. `error` : l'erreur lue sur la ligne pour
// ce champ (sa valeur d'origine dit les deux lectures d'un montant ambigu).
export function correctedValue(entityType: ImportEntityType, error: Pick<RowError, "code" | "fieldKey" | "value">, input: string): CorrectionOutcome {
  if (!isCorrectable(entityType, error)) return { ok: false, reason: "not_correctable" };
  const kind = correctableKind(entityType, error.fieldKey)!;
  const code = error.code as CorrectableCode;
  const text = input.trim();
  if (kind === "date") {
    // « jj/mm/aaaa », comme le champ de l'écran ; une date qui n'existe pas reste refusée.
    const match = DAY_MONTH_YEAR.exec(text);
    if (!match) return { ok: false, reason: "invalid_value" };
    const iso = parseDate(`${match[1]}/${match[2]}/${match[3]}`, "dmy");
    return iso ? { ok: true, value: iso } : { ok: false, reason: "invalid_value" };
  }
  if (kind === "amount") {
    if (code === "ambiguous_amount") {
      // L'une des deux lectures, en centimes, et rien d'autre.
      const readings = ambiguousReadings(error.value);
      const cents = /^-?\d{1,15}$/.test(text) ? Number(text) : Number.NaN;
      return readings && readings.includes(cents) ? { ok: true, value: cents } : { ok: false, reason: "invalid_value" };
    }
    const cents = parseAmountCents(text, "comma");
    return cents === null ? { ok: false, reason: "invalid_value" } : { ok: true, value: cents };
  }
  if (text === "" || text.length > TEXT_MAX) return { ok: false, reason: "invalid_value" };
  return { ok: true, value: neutralizeCell(text).value };
}
