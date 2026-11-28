"use client";

// Lot 49 (INV-07, RGP-06 ; D6) — ajouter une entrée à la liste des régimes, avec l'avertissement des
// régimes à caractère religieux (conviction religieuse, article 9 : sous la responsabilité de la
// planner, en attendant l'avis de la DPO).
// Lot 74i (D7, G8 ; § 6.9) : chaque entrée est une ligne de réglage, son interrupteur « Proposé aux invités »
// s'enregistre seul et dit « ✓ Enregistré » à côté de lui (AutoSettingForm) ; le bouton d'ajout est secondaire.
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { addDietaryOptionAction, setDietaryOptionShownAction, type DietaryOptionState } from "./actions";

export type DietaryOptionLine = { id: string; label: string; hidden: boolean };

// Une entrée de la liste : son nom, l'interrupteur qui la propose aux invités ou la masque.
export function DietaryOptionSwitch({ option, saved, switchLabel }: { option: DietaryOptionLine; saved: SavedLabels; switchLabel: string }) {
  return (
    <AutoSettingForm action={setDietaryOptionShownAction} labels={saved}>
      <div className="setting-line">
        <div className="setting-line-text">
          <strong className={option.hidden ? "muted" : undefined}>{option.label}</strong>
        </div>
        <div className="setting-line-control">
          <input type="hidden" name="optionId" value={option.id} />
          <label className="switch">
            <input type="checkbox" role="switch" name="shown" value="1" defaultChecked={!option.hidden} />
            <span className="sr-only">{switchLabel}</span>
          </label>
          <SettingStatus name="shown" />
        </div>
      </div>
    </AutoSettingForm>
  );
}

export function AddDietaryOptionForm() {
  const t = useTranslations("Guests.options");
  const [state, action, pending] = useActionState(addDietaryOptionAction, {} as DietaryOptionState);
  return (
    <form action={action} className="stack">
      <p role="note" className="notice">
        {t("religiousWarning")}
      </p>
      <label>
        {t("label")}
        <input name="label" required maxLength={60} />
      </label>
      <label>
        {t("kind")}
        <select name="kind" defaultValue="diet">
          <option value="diet">{t("kindDiet")}</option>
          <option value="allergen">{t("kindAllergen")}</option>
        </select>
      </label>
      <button type="submit" className="button-secondary" disabled={pending}>
        {t("add")}
      </button>
      {state.error ? <p role="alert">{state.error}</p> : null}
      {state.success ? <p role="status">{t("added")}</p> : null}
    </form>
  );
}
