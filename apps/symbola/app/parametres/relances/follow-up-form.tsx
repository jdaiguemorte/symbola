"use client";

// Lot 13 (L13-HUB-15) — délais de relance du bloc « À traiter » de l'accueil.
// Lot 74j (D7, G8 ; page 30) : deux réglages isolés, chacun enregistré à la sortie de son champ, « ✓ Enregistré »
// à côté (AutoSettingForm) ; plus de bouton « Enregistrer les délais ». Une valeur hors de 1 à 365 jours
// s'écrit sous le champ et n'est pas envoyée.
import { useTranslations } from "next-intl";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { saveFollowUpDelaysAction } from "../actions";

export function FollowUpForm({ quoteDays, prospectDays, saved, invalid }: { quoteDays: number; prospectDays: number; saved: SavedLabels; invalid: string }) {
  const t = useTranslations("Settings");
  return (
    <AutoSettingForm action={saveFollowUpDelaysAction} labels={saved} ariaLabel={t("followUpDelaysTitle")} invalid={{ quoteFollowUpDays: invalid, prospectFollowUpDays: invalid }} className="form-grid">
      <div className="setting-line-control">
        <label>
          {t("quoteFollowUpDays")}
          <input className="field-short" type="number" name="quoteFollowUpDays" inputMode="numeric" min={1} max={365} step={1} defaultValue={quoteDays} required />
        </label>
        <SettingStatus name="quoteFollowUpDays" />
      </div>
      <div className="setting-line-control">
        <label>
          {t("prospectFollowUpDays")}
          <input className="field-short" type="number" name="prospectFollowUpDays" inputMode="numeric" min={1} max={365} step={1} defaultValue={prospectDays} required />
        </label>
        <SettingStatus name="prospectFollowUpDays" />
      </div>
    </AutoSettingForm>
  );
}
