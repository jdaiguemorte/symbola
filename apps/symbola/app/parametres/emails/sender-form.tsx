"use client";

// Lot 65d (MSG-01, HUB-20 ; ADR 0110) — « Qui envoie les messages à vos clients et à vos prestataires ».
// Changer de réglage ne perd rien : les messages déjà préparés restent « À envoyer ».
// Lot 74j (D7, G8 ; page 30) : un réglage isolé, enregistré dès qu'un choix est coché, « ✓ Enregistré » à
// côté (AutoSettingForm) ; plus de bouton « Enregistrer ». Réglage de la titulaire : l'équipe le lit.
import { useId } from "react";
import { useTranslations } from "next-intl";
import type { RelationMailSender } from "@symbola/contracts";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { saveRelationMailSenderAction } from "./sender-actions";

export function RelationMailSenderForm({ sender, disabled, saved }: { sender: RelationMailSender; disabled: boolean; saved: SavedLabels }) {
  const t = useTranslations("EmailTemplates.sender");
  const id = useId();
  return (
    <AutoSettingForm action={saveRelationMailSenderAction} labels={saved} className="stack">
      <fieldset disabled={disabled} aria-labelledby={`${id}-legend`}>
        <legend id={`${id}-legend`} className="sr-only">
          {t("legend")}
        </legend>
        <label>
          <input type="radio" name="sender" value="planner" defaultChecked={sender === "planner"} aria-describedby={`${id}-planner`} /> {t("planner")}
        </label>
        <p id={`${id}-planner`} className="field-hint">
          {t("plannerHint")}
        </p>
        <label>
          <input type="radio" name="sender" value="symbola" defaultChecked={sender === "symbola"} aria-describedby={`${id}-symbola`} /> {t("symbola")}
        </label>
        <p id={`${id}-symbola`} className="field-hint">
          {t("symbolaHint")}
        </p>
        <SettingStatus name="sender" />
      </fieldset>
      <p className="meta">{t("technical")}</p>
    </AutoSettingForm>
  );
}
