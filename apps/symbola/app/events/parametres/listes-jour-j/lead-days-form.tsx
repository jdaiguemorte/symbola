"use client";

// Lot 72d (EVT-02 ; J9) — « Le bouton « Ouvrir le Jour J » apparaît dans l'en-tête de la fiche … jours avant
// le jour J » : un réglage isolé, qui s'enregistre seul et le dit à côté (« ✓ Enregistré », règle 19 de
// DESIGN.md) ; hors de 1 à 30, l'erreur est écrite sous le champ, la saisie reste (P-18).
// Lot 74i (D7, G8 ; § 6.9) : la ligne de réglage du patron (AutoSettingForm, comme le seuil de « Bientôt ») ;
// enregistré à la sortie du champ ou à Entrée.
import { useId } from "react";
import { useTranslations } from "next-intl";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { saveDayOfLeadDaysSettingAction } from "./actions";

export function DayOfLeadDaysForm({ days, saved }: { days: number; saved: SavedLabels }) {
  const t = useTranslations("DayChecklists.lead");
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <AutoSettingForm action={saveDayOfLeadDaysSettingAction} labels={saved} invalid={{ days: t("error") }} className="lead-days-form">
      <div className="setting-line" id="reglage-dayOfLeadDays">
        <div className="setting-line-text">
          <label htmlFor={`${id}-days`}>{t("label")}</label>
          <p id={hintId} className="muted">
            {t("hint")}
          </p>
        </div>
        <div className="setting-line-control">
          <span className="lead-days-field">
            <input id={`${id}-days`} name="days" type="number" inputMode="numeric" min={1} max={30} step={1} className="field-short setting-days" defaultValue={days} aria-describedby={hintId} />
            <span>{t("suffix")}</span>
          </span>
          <SettingStatus name="days" />
        </div>
      </div>
    </AutoSettingForm>
  );
}
