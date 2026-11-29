"use client";

// Lot 31a (FAC-01, HUB-21 ; décision D3) — renommer et dupliquer un modèle de devis.
// Lot 74j (D7, G8 ; règle des modèles du lot 63) : renommer s'ouvre dans sa fenêtre (EditDialog), qui se
// referme une fois le modèle enregistré ; « Dupliquer » est un bouton secondaire de la ligne.
import { useActionState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { EditDialog, type EditDialogHandle } from "@/app/ui/edit-dialog";
import type { QuoteTemplateSummary } from "@/modules/quotes/service";
import { duplicateTemplateAction, renameTemplateAction, type TemplateFormState } from "./actions";

export function RenameTemplateForm({ template, eventTypes, onSaved }: { template: QuoteTemplateSummary; eventTypes: { id: string; label: string }[]; onSaved?: () => void }) {
  const t = useTranslations("Quotes");
  const [state, action, pending] = useActionState(renameTemplateAction, {} as TemplateFormState);
  useEffect(() => {
    if (state.success) onSaved?.();
  }, [state]);
  return (
    <form action={action} aria-label={t("renameTemplateNamed", { name: template.name })}>
      <input type="hidden" name="templateId" value={template.id} />
      <label>
        {t("templateName")}
        <input type="text" name="name" maxLength={120} required defaultValue={template.name} />
      </label>
      <label>
        {t("templateEventType")}
        <select name="eventTypeId" defaultValue={template.eventTypeId ?? ""}>
          <option value="">{t("templateAllEventTypes")}</option>
          {eventTypes.map((type) => (
            <option key={type.id} value={type.id}>
              {type.label}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending}>
        {t("renameTemplate")}
      </button>
      {state.error ? <p role="alert">{state.error}</p> : null}
      {state.success ? <p role="status">{t("templateRenamed")}</p> : null}
    </form>
  );
}

// La fenêtre « Renommer… » d'un modèle : `labels` vient du serveur (espace « SettingsPattern »).
export function RenameTemplateDialog({ template, eventTypes, labels }: { template: QuoteTemplateSummary; eventTypes: { id: string; label: string }[]; labels: { trigger: string; title: string } }) {
  const t = useTranslations("Quotes");
  const dialog = useRef<EditDialogHandle>(null);
  return (
    <EditDialog ref={dialog} title={labels.title} trigger={{ label: labels.trigger, ariaLabel: t("renameTemplateNamed", { name: template.name }) }}>
      <RenameTemplateForm template={template} eventTypes={eventTypes} onSaved={() => dialog.current?.close()} />
    </EditDialog>
  );
}

export function DuplicateTemplateForm({ template }: { template: QuoteTemplateSummary }) {
  const t = useTranslations("Quotes");
  const [state, action, pending] = useActionState(duplicateTemplateAction, {} as TemplateFormState);
  return (
    <form action={action} aria-label={t("duplicateTemplateNamed", { name: template.name })}>
      <input type="hidden" name="templateId" value={template.id} />
      <input type="hidden" name="sourceName" value={template.name} />
      <button type="submit" className="button-secondary" disabled={pending}>
        {t("duplicateTemplateNamed", { name: template.name })}
      </button>
      {state.error ? <p role="alert">{state.error}</p> : null}
      {state.success ? <p role="status">{t("templateDuplicated")}</p> : null}
    </form>
  );
}
