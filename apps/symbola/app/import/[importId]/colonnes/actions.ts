"use server";

import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { appDatabase } from "@symbola/db/client";
import { getImportColumns, type MappingError } from "@/modules/hub/service";
import { getPlannerAuthContext } from "@/lib/auth-context";
import { saveColumnDecisions, type ColumnDecision } from "@/lib/import/columns";
import { getImportWizard, importStepHref } from "@/lib/import/wizard";
import { isValidId } from "../../access";

// Lot 71g (HUB-14, P-16 ; maquette 12, « Erreur de colonne ») : chaque erreur sous la ligne en cause
// (`columnIndex` ; null : aucune colonne à désigner), et le résumé à partir de deux erreurs.
export type ColumnError = { columnIndex: number | null; message: string };
export type ColumnsFormState = { errors?: ColumnError[]; summary?: string };

// IMP-02 — enregistrement des correspondances. Lot 16 (IMP-11) : chaque colonne
// devient un champ, reste en champ libre ou est ignorée, en une fois ; puis
// l'assistant passe à l'étape suivante (`nextImportStep`).
export async function saveColumnsAction(_prevState: ColumnsFormState, formData: FormData): Promise<ColumnsFormState> {
  const t = await getTranslations("Import");
  const tErrors = await getTranslations("ImportErrors");
  const auth = await getPlannerAuthContext();
  const fail = (message: string): ColumnsFormState => ({ errors: [{ columnIndex: null, message }] });
  if (auth.status !== "authenticated" || !auth.user.organizationId) return fail(t("unauthenticated"));
  const organizationId = auth.user.organizationId;
  const importId = String(formData.get("importId") ?? "");
  if (!isValidId(importId)) return fail(t("importNotFound"));

  const columnCount = Number(formData.get("columnCount") ?? 0);
  if (!Number.isInteger(columnCount) || columnCount < 0 || columnCount > 500) return fail(t("importNotFound"));
  const decisions: ColumnDecision[] = Array.from({ length: columnCount }, (_, columnIndex) => ({
    columnIndex,
    target: String(formData.get(`target-${columnIndex}`) ?? "").slice(0, 80) || "none",
    confirmed: formData.get(`confirm-${columnIndex}`) === "on",
  }));
  const headers = formData.getAll("header").map(String);
  const columnName = (columnIndex: number) => headers[columnIndex] || t("unnamedColumn", { number: columnIndex + 1 });

  const result = await saveColumnDecisions(organizationId, importId, decisions);
  if (result.status === "not_found") return fail(t("importNotFound"));
  if (result.status === "invalid") {
    // Un champ obligatoire sans colonne se dit sous la colonne que Symbola lui avait proposée, s'il y en a une.
    const proposals = new Map(((await getImportColumns(appDatabase(), organizationId, importId))?.columns ?? []).flatMap((column) => (column.proposedFieldKey ? [[column.proposedFieldKey, column.columnIndex] as const] : [])));
    const error = (mapping: MappingError): ColumnError => {
      switch (mapping.code) {
        case "unknown_field":
          return { columnIndex: mapping.columnIndex, message: tErrors("columns.unknown_field", { column: columnName(mapping.columnIndex) }) };
        case "duplicate_field": {
          const other = decisions.find((decision) => decision.target === mapping.fieldKey && decision.columnIndex !== mapping.columnIndex);
          return { columnIndex: mapping.columnIndex, message: tErrors("columns.duplicate_field", { field: t(`field.${mapping.fieldKey}`), other: other ? columnName(other.columnIndex) : columnName(mapping.columnIndex) }) };
        }
        case "low_confidence_not_confirmed":
          return { columnIndex: mapping.columnIndex, message: tErrors("columns.low_confidence_not_confirmed", { column: columnName(mapping.columnIndex), field: t(`field.${mapping.fieldKey}`) }) };
        case "missing_required":
          return { columnIndex: proposals.get(mapping.fieldKey) ?? null, message: tErrors("columns.missing_required", { field: t(`field.${mapping.fieldKey}`) }) };
      }
    };
    const errors = result.errors.map(error);
    // Une colonne compte une fois, même avec deux erreurs ; une erreur sans colonne compte à part.
    const count = new Set(errors.map((entry, index) => (entry.columnIndex === null ? `n${index}` : `c${entry.columnIndex}`))).size;
    return { errors, ...(count > 1 ? { summary: tErrors("columns.summary", { count }) } : {}) };
  }
  const wizard = await getImportWizard(organizationId, importId);
  redirect(wizard ? importStepHref(importId, wizard.next) : "/import");
}
