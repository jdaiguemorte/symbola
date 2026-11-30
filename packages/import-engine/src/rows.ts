// IMP-03/IMP-04 — lecture des lignes selon les correspondances validées
// (IMP-02) : chaque valeur est convertie au type de son champ (date ISO,
// centimes, points de base, booléen, valeur d'une liste de choix). Une ligne
// dont un champ obligatoire manque ou dont une valeur est invalide porte ses
// motifs : elle sera rejetée au rapport des écarts (IMP-04), jamais écrite.
import { normalizeLabel, profileColumn, type MappableField } from "./mapping";
import { ambiguousAmountReadings, parseAmountCents, parseDate, parsePercentageBasisPoints } from "./values";

export type ImportValue = string | number | boolean | null;

export type RowErrorCode =
  | "required_missing"
  | "invalid_date"
  | "invalid_amount"
  // Lot 71g (maquette 12) : « 1.950 » se lit 1 950 € ou 1,95 € ; la planner choisit à l'écran.
  | "ambiguous_amount"
  | "invalid_percentage"
  | "invalid_boolean"
  | "invalid_choice"
  // Lot 14c : fiche PDF refusée à la lecture (valeur : motif).
  | "sheet_rejected"
  // Lot 36b (HUB-14) : adresse e-mail illisible ; ligne écartée par la planner selon la valeur
  // d'une colonne (D11 ; fieldKey : intitulé de la colonne, valeur : la cellule).
  | "invalid_email"
  | "excluded_by_filter";

export type RowError = { fieldKey: string; code: RowErrorCode; value: string };

export type ParsedImportRow = {
  rowIndex: number;
  lineNumber: number;
  // Valeur typée par clé de champ ; null pour une cellule vide.
  values: Record<string, ImportValue>;
  // Colonnes gardées en champ libre (IMP-04) : intitulé → texte brut.
  extra: Record<string, string>;
  errors: RowError[];
  // Lot 67a : champs repris de la ligne du dessus → numéro de la ligne du fichier d'où vient la valeur.
  carried?: Record<string, number>;
};

export type RowFieldDefinition = MappableField & { required?: true; choices?: readonly string[]; carryDown?: true };

export type ColumnAssignment = { columnIndex: number; fieldKey: string | null; target: "field" | "none" | "free" | "ignore" };

export type ValueSynonyms = {
  choices: Record<string, Record<string, string[]>>;
  booleans: { true: string[]; false: string[] };
};

function normalized(value: string): string {
  return normalizeLabel(value).join(" ");
}

export function parseImportRows(input: {
  headers: string[];
  rows: string[][];
  sourceLineNumbers: number[];
  assignments: ColumnAssignment[];
  fields: readonly RowFieldDefinition[];
  synonyms: ValueSynonyms;
}): ParsedImportRow[] {
  const fieldsByKey = new Map(input.fields.map((field) => [field.key, field]));
  const mapped = input.assignments.filter(
    (assignment): assignment is ColumnAssignment & { fieldKey: string } =>
      assignment.target === "field" && assignment.fieldKey !== null && fieldsByKey.has(assignment.fieldKey),
  );
  const freeColumns = input.assignments.filter((assignment) => assignment.target === "free");

  // Format des dates et des montants déduit de la colonne entière (IMP-02).
  const profiles = new Map(
    mapped.map((assignment) => [assignment.columnIndex, profileColumn(input.rows.map((row) => row[assignment.columnIndex] ?? ""))]),
  );
  const booleanTrue = new Set(input.synonyms.booleans.true.map(normalized));
  const booleanFalse = new Set(input.synonyms.booleans.false.map(normalized));

  // Lot 67a (HUB-14, BUD-01) : dernière valeur lue d'un champ « à reporter », et sa ligne du fichier.
  const lastCarried = new Map<string, { value: ImportValue; lineNumber: number }>();

  return input.rows.map((row, rowIndex) => {
    const values: Record<string, ImportValue> = {};
    const errors: RowError[] = [];
    const lineNumber = input.sourceLineNumbers[rowIndex] ?? rowIndex + 1;
    let carried: Record<string, number> | undefined;

    for (const assignment of mapped) {
      const field = fieldsByKey.get(assignment.fieldKey) as RowFieldDefinition;
      const raw = (row[assignment.columnIndex] ?? "").trim();
      if (raw === "") {
        values[field.key] = null;
        continue;
      }
      const profile = profiles.get(assignment.columnIndex);
      switch (field.kind) {
        case "text":
          values[field.key] = raw;
          break;
        case "date": {
          const date = parseDate(raw, profile?.dateOrder);
          if (date === null) errors.push({ fieldKey: field.key, code: "invalid_date", value: raw });
          values[field.key] = date;
          break;
        }
        case "amount": {
          if (ambiguousAmountReadings(raw, profile?.decimalStyle)) {
            errors.push({ fieldKey: field.key, code: "ambiguous_amount", value: raw });
            values[field.key] = null;
            break;
          }
          const cents = parseAmountCents(raw, profile?.decimalStyle);
          if (cents === null) errors.push({ fieldKey: field.key, code: "invalid_amount", value: raw });
          values[field.key] = cents;
          break;
        }
        case "percentage": {
          const basisPoints = parsePercentageBasisPoints(raw);
          if (basisPoints === null) errors.push({ fieldKey: field.key, code: "invalid_percentage", value: raw });
          values[field.key] = basisPoints;
          break;
        }
        case "boolean": {
          const key = normalized(raw);
          if (booleanTrue.has(key)) values[field.key] = true;
          else if (booleanFalse.has(key)) values[field.key] = false;
          else {
            errors.push({ fieldKey: field.key, code: "invalid_boolean", value: raw });
            values[field.key] = null;
          }
          break;
        }
        case "choice": {
          const key = normalized(raw);
          const choices = input.synonyms.choices[field.key] ?? {};
          const choice = (field.choices ?? []).find(
            (candidate) => normalized(candidate) === key || (choices[candidate] ?? []).some((synonym) => normalized(synonym) === key),
          );
          if (!choice) errors.push({ fieldKey: field.key, code: "invalid_choice", value: raw });
          values[field.key] = choice ?? null;
          break;
        }
      }
    }

    // Une ligne qui porte une autre valeur reconnue reprend la valeur du dessus ; une ligne sans rien
    // d'autre ne reprend rien.
    for (const assignment of mapped) {
      const field = fieldsByKey.get(assignment.fieldKey) as RowFieldDefinition;
      if (!field.carryDown) continue;
      const value = values[field.key];
      if (value !== null && value !== undefined) {
        lastCarried.set(field.key, { value, lineNumber });
        continue;
      }
      const previous = lastCarried.get(field.key);
      const hasOther = mapped.some((other) => other.fieldKey !== field.key && (row[other.columnIndex] ?? "").trim() !== "");
      if (!previous || !hasOther || errors.some((error) => error.fieldKey === field.key)) continue;
      values[field.key] = previous.value;
      (carried ??= {})[field.key] = previous.lineNumber;
    }

    for (const field of input.fields) {
      if (!field.required) continue;
      const value = values[field.key];
      const alreadyInvalid = errors.some((error) => error.fieldKey === field.key);
      if ((value === null || value === undefined) && !alreadyInvalid) {
        errors.push({ fieldKey: field.key, code: "required_missing", value: "" });
      }
    }

    const extra: Record<string, string> = {};
    for (const assignment of freeColumns) {
      const raw = (row[assignment.columnIndex] ?? "").trim();
      if (raw !== "") extra[input.headers[assignment.columnIndex] || `#${assignment.columnIndex + 1}`] = raw;
    }

    return { rowIndex, lineNumber, values, extra, errors, ...(carried ? { carried } : {}) };
  });
}
