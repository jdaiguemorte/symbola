"use client";

// Lot 45 (CRM-06, CRM-05 ; D2) — relances des prospects : activées, jusqu'à trois (jours après le dernier
// envoi, modèle), envoi automatique (désactivé par défaut : la planner relit chaque relance) ; la
// brochure jointe par lien sécurisé.
// Lot 74j (D7, G8 ; page 30) : une liste de réglages isolés (AutoSettingForm), chacun enregistré seul, « ✓
// Enregistré » à côté ; plus de bouton « Enregistrer ». La brochure garde son envoi de fichier.
import { useId } from "react";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { useTranslations } from "next-intl";
import type { ProspectFollowUpSettings } from "@symbola/contracts";
import { useUploadAction } from "@/app/ui/use-upload";
import type { UploadState } from "@/lib/uploads/state";
import { removeBrochureAction, saveProspectFollowUpsAction } from "./prospect-actions";

export function ProspectFollowUpForm({ settings, templates, saved, invalid }: { settings: ProspectFollowUpSettings; templates: { id: string; name: string }[]; saved: SavedLabels; invalid: string }) {
  const t = useTranslations("FollowUpSettings");
  return (
    <AutoSettingForm action={saveProspectFollowUpsAction} labels={saved} className="stack" invalid={Object.fromEntries([1, 2, 3].map((rank) => [`days-${rank}`, invalid]))}>
      <h2 id="prospect-follow-ups-title">{t("title")}</h2>
      <p>{t("intro")}</p>
      <div className="setting-line-control">
        <label className="checkbox">
          <input type="checkbox" name="enabled" defaultChecked={settings.enabled} />
          {t("enabled")}
        </label>
        <SettingStatus name="enabled" />
      </div>
      {/* Lot 62b (UX-12) : une ligne par relance, le nombre de jours en champ court. Lot 74j : chaque ligne
          s'enregistre seule, « ✓ Enregistré » sur la ligne (ses deux champs partagent un état). */}
      <div className="step-rows">
        {[1, 2, 3].map((rank) => {
          const step = settings.steps[rank - 1];
          return (
            <fieldset key={rank} className="step-row">
              <legend>{t("step", { rank })}</legend>
              <label className="field-fit">
                {t("days")}
                <input className="field-short" type="number" name={`days-${rank}`} data-setting={`step-${rank}`} inputMode="numeric" min={1} max={60} step={1} defaultValue={step?.days ?? ""} />
              </label>
              <label>
                {t("template")}
                <select name={`template-${rank}`} data-setting={`step-${rank}`} defaultValue={step?.messageTemplateId ?? ""}>
                  <option value="">{t("defaultText")}</option>
                  {templates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name}
                    </option>
                  ))}
                </select>
              </label>
              <SettingStatus name={`step-${rank}`} />
            </fieldset>
          );
        })}
      </div>
      <div className="setting-line-control">
        <label className="checkbox">
          <input type="checkbox" name="autoSend" defaultChecked={settings.autoSend} />
          {t("autoSend")}
        </label>
        <SettingStatus name="autoSend" />
      </div>
      <p className="meta">{t("autoSendHint")}</p>
    </AutoSettingForm>
  );
}

export function BrochureForm({ brochure }: { brochure: ProspectFollowUpSettings["brochure"] }) {
  const t = useTranslations("FollowUpSettings");
  const [state, action, pending] = useUploadAction<UploadState>("/parametres/relances/brochure");
  const fieldId = useId();
  return (
    <div className="stack" aria-labelledby="brochure-title" role="group">
      <h2 id="brochure-title">{t("brochureTitle")}</h2>
      <p>{brochure ? t("brochureCurrent", { name: brochure.fileName }) : t("brochureNone")}</p>
      <form action={action} className="stack">
        <label htmlFor={fieldId}>{t("brochureField")}</label>
        <input id={fieldId} type="file" name="brochure" accept="application/pdf" required />
        <button type="submit" className="button-secondary" disabled={pending}>
          {t("brochureSubmit")}
        </button>
        {state.error ? <p role="alert">{state.error}</p> : null}
      </form>
      {brochure ? (
        <form action={removeBrochureAction}>
          <button type="submit" className="button-ghost">
            {t("brochureRemove")}
          </button>
        </form>
      ) : null}
      <p className="meta">{t("brochureHint")}</p>
    </div>
  );
}
