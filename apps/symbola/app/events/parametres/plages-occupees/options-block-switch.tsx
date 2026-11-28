"use client";

// Lot 74i (D7, G8 ; § 6.9) — « Les options bloquent aussi mon agenda » : un interrupteur qui s'enregistre seul
// et dit « ✓ Enregistré » à côté de lui (AutoSettingForm), au lieu d'un bouton qui envoyait un formulaire.
// Les mots viennent du serveur (NFR-02).
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { saveOptionsBlockSettingAction } from "../../busy-actions";

export function OptionsBlockSwitch({ enabled, label, saved }: { enabled: boolean; label: string; saved: SavedLabels }) {
  return (
    <AutoSettingForm action={saveOptionsBlockSettingAction} labels={saved}>
      <label className="switch">
        <input type="checkbox" role="switch" name="optionsBlock" value="1" defaultChecked={enabled} />
        <span className="sr-only">{label}</span>
      </label>
      <SettingStatus name="optionsBlock" />
    </AutoSettingForm>
  );
}
