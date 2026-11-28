"use client";

// Lot 48a (PRE-05) — formulaires des réglages des pièces.
// Lot 74i (D7, G8 ; § 6.9) : le délai d'alerte, le nom court et « Demandée d'habitude » sont des réglages isolés,
// enregistrés seuls avec « ✓ Enregistré » à côté (AutoSettingForm) ; plus de bouton « Enregistrer » ; l'ajout
// d'une nature garde son bouton, secondaire.
import { useActionState, useId } from "react";
import { useTranslations } from "next-intl";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import type { VendorDocumentKind } from "@symbola/contracts";
import { addDocumentKindAction, saveDocumentAlertDaysAction, saveDocumentKindUsageAction, type DocumentSettingsState } from "./actions";

export function AlertDaysForm({ days, saved, invalid }: { days: number; saved: SavedLabels; invalid: string }) {
  const t = useTranslations("VendorDocumentSettings");
  return (
    <AutoSettingForm action={saveDocumentAlertDaysAction} labels={saved} invalid={{ days: invalid }} className="form-inline">
      <label>
        {t("days")}
        <input className="field-short" type="number" name="days" min={1} max={180} step={1} defaultValue={days} required />
      </label>
      <SettingStatus name="days" />
    </AutoSettingForm>
  );
}

export function AddKindForm() {
  const t = useTranslations("VendorDocumentSettings");
  const [state, action, pending] = useActionState<DocumentSettingsState, FormData>(addDocumentKindAction, {});
  return (
    <form action={action} className="vendor-filters">
      <label>
        {t("kindLabel")}
        <input name="label" maxLength={120} required />
      </label>
      <label className="checkbox">
        <input type="checkbox" name="expires" defaultChecked />
        {t("kindExpires")}
      </label>
      <button type="submit" className="button-secondary" disabled={pending}>
        {t("kindAdd")}
      </button>
      {state.error ? <p role="alert">{state.error}</p> : null}
      {state.success ? <p role="status">{t("kindAdded")}</p> : null}
    </form>
  );
}

// Lot 73d (P3, P4, D7) : le nom court et « Demandée d'habitude » d'une nature, enregistrés seuls.
export function KindUsageForm({ kind, saved }: { kind: VendorDocumentKind; saved: SavedLabels }) {
  const t = useTranslations("VendorDocumentSettings");
  const ids = { short: useId(), usual: useId() };
  return (
    <AutoSettingForm action={saveDocumentKindUsageAction} labels={saved} className="vendor-filters" ariaLabel={t("usageFor", { kind: kind.label })}>
      <input type="hidden" name="kindId" value={kind.id} />
      <label>
        {t("shortLabel")}
        <input name="shortLabel" maxLength={40} defaultValue={kind.shortLabel ?? ""} placeholder={t("shortLabelPlaceholder")} aria-describedby={ids.short} />
        <span id={ids.short} className="field-hint">
          {t("shortLabelHint")}
        </span>
      </label>
      <SettingStatus name="shortLabel" />
      <label className="checkbox">
        <input type="checkbox" name="requestedByDefault" defaultChecked={kind.requestedByDefault} aria-describedby={ids.usual} />
        {t("requestedByDefault")}
      </label>
      <SettingStatus name="requestedByDefault" />
      <span id={ids.usual} className="field-hint">
        {t("requestedByDefaultHint")}
      </span>
    </AutoSettingForm>
  );
}
