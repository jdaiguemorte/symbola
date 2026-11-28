"use client";

// Lot 28a (BUD-02, décision D4) — seuil d'alerte de l'organisation, repris par
// chaque événement qui n'a pas le sien.
// Lot 74i (D7, G8 ; § 6.9) : un réglage isolé, enregistré seul à la sortie du champ ou à Entrée, « ✓ Enregistré »
// à côté de lui (AutoSettingForm) ; plus de bouton « Enregistrer le seuil ». Les mots du patron viennent du
// serveur (NFR-02).
import { useTranslations } from "next-intl";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { setOrganizationAlertThresholdAction } from "./actions";

export function AlertThresholdForm({ percent, saved, invalid }: { percent: number; saved: SavedLabels; invalid: string }) {
  const t = useTranslations("Budget");
  return (
    <AutoSettingForm action={setOrganizationAlertThresholdAction} labels={saved} invalid={{ percent: invalid }} className="form-inline">
      <label>
        {t("organizationThreshold")}
        <input className="field-short" type="number" min="1" max="500" step="1" name="percent" defaultValue={percent} required />
      </label>
      <SettingStatus name="percent" />
    </AutoSettingForm>
  );
}
