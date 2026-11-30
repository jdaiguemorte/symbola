"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { confirmImportAction, type ConfirmFormState } from "./actions";

// Lot 16 (IMP-11) : le bouton « Importer 25 prestataires » est dans la barre du
// bas, lié à ce formulaire par son attribut `form` (id « confirm-form »).
export function ConfirmForm({ importId, prospectSources }: { importId: string; prospectSources: { id: string; label: string }[] | null }) {
  const t = useTranslations("Import");
  const initialState: ConfirmFormState = {};
  const [state, formAction, pending] = useActionState(confirmImportAction, initialState);
  return (
    <form action={formAction} id="confirm-form" aria-busy={pending}>
      <input type="hidden" name="importId" value={importId} />
      {prospectSources ? (
        <label>
          {t("defaultSourceLabel")}
          {/* Lot 71a/71c (C-64) : facultative ; sans elle, « non renseignée ». */}
          <select name="defaultProspectSourceId" defaultValue="">
            <option value="">{t("questions.sourceNone")}</option>
            {prospectSources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {pending ? <p role="status">{t("confirming")}</p> : null}
      {/* Lot 71g (maquette 12, « Échec pendant l'écriture ») : rien n'a été écrit, les choix sont gardés. */}
      {state.error && state.retry ? (
        <div className="import-notice" role="alert">
          <p className="import-notice-message">
            <span className="field-error-icon" aria-hidden="true">
              !
            </span>
            <span>{state.error}</span>
          </p>
          <div className="import-notice-actions">
            <button type="submit">{state.retry}</button>
          </div>
        </div>
      ) : state.error ? (
        <p role="alert">{state.error}</p>
      ) : null}
    </form>
  );
}
