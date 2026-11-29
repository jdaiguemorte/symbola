"use client";

// Lot 47 (partie F) — formulaire des réglages des prestataires par lien (titulaire).
// Lot 74i (D7, G8 ; § 6.9) : une liste de réglages (forme R) : chaque délai, case ou tâche s'enregistre seul à
// la sortie du champ ou au changement, « ✓ Enregistré » à côté (AutoSettingForm, même action qui reçoit tout
// le formulaire) ; plus de bouton « Enregistrer ». Pour l'équipe, tout est en lecture (champs désactivés) et
// l'en-tête dit « Seule la titulaire la change ».
import { useTranslations } from "next-intl";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import type { VendorCoordinationSettings } from "@symbola/contracts";
import { saveVendorCoordinationSettingsAction } from "./actions";

export function VendorCoordinationSettingsForm({ settings, editable, saved }: { settings: VendorCoordinationSettings; editable: boolean; saved: SavedLabels }) {
  const t = useTranslations("VendorCoordination");
  const rows = [...settings.followUpTasks, { label: "", dueInDays: 7 }];
  // Lot 62b (UX-12) : délais en champs courts, cases regroupées, une ligne par tâche (intitulé, puis
  // échéance en champ court).
  return (
    <AutoSettingForm action={saveVendorCoordinationSettingsAction} labels={saved} className="settings-sheet" ariaLabel={t("settings.title")}>
      <fieldset disabled={!editable} className="sheet-fieldset">
        <section className="card" aria-labelledby="vendor-coordination-delays">
          <h2 id="vendor-coordination-delays">{t("settings.delaysTitle")}</h2>
          <div className="form-grid">
            <div className="field-group">
              <label>
                {t("settings.deadlineDays")}
                <input className="field-short" type="number" name="briefDeadlineDays" min={1} max={60} required defaultValue={settings.briefDeadlineDays} />
              </label>
              <SettingStatus name="briefDeadlineDays" />
            </div>
            <div className="field-group">
              <label>
                {t("settings.alertDays")}
                <input className="field-short" type="number" name="roadmapAlertDays" min={1} max={6} required defaultValue={settings.roadmapAlertDays} />
              </label>
              <SettingStatus name="roadmapAlertDays" />
            </div>
            <div className="choice-stack span-all">
              <div className="row-wrap">
                <label className="checkbox">
                  <input type="checkbox" name="briefReminder" defaultChecked={settings.briefReminder} />
                  {t("settings.reminder")}
                </label>
                <SettingStatus name="briefReminder" />
              </div>
              <div className="row-wrap">
                <label className="checkbox">
                  <input type="checkbox" name="roadmapMonth" defaultChecked={settings.roadmapMonth} />
                  {t("settings.roadmapMonth")}
                </label>
                <SettingStatus name="roadmapMonth" />
              </div>
              <div className="row-wrap">
                <label className="checkbox">
                  <input type="checkbox" name="roadmapWeek" defaultChecked={settings.roadmapWeek} />
                  {t("settings.roadmapWeek")}
                </label>
                <SettingStatus name="roadmapWeek" />
              </div>
            </div>
          </div>
        </section>
        <section className="card" aria-labelledby="vendor-coordination-tasks">
          <h2 id="vendor-coordination-tasks">{t("settings.tasksTitle")}</h2>
          <p className="field-hint">{t("settings.tasksHint")}</p>
          <div className="task-rows" role="group" aria-labelledby="vendor-coordination-tasks">
            <div className="task-row task-row-head" aria-hidden="true">
              <span>{t("settings.taskColumn")}</span>
              <span>{t("settings.taskDaysColumn")}</span>
            </div>
            {rows.map((task, index) => (
              <div key={index} className="task-row">
                <input type="text" name="taskLabel" data-setting="tasks" maxLength={200} defaultValue={task.label} aria-label={t("settings.taskLabel", { index: index + 1 })} placeholder={index === rows.length - 1 ? t("settings.taskNew") : undefined} />
                <input className="field-short" type="number" name="taskDays" data-setting="tasks" min={0} max={365} defaultValue={task.dueInDays} aria-label={t("settings.taskDays", { index: index + 1 })} />
              </div>
            ))}
          </div>
          <SettingStatus name="tasks" />
          {settings.followUpTasksCustomized ? (
            <div className="choice-stack">
              <label className="checkbox">
                <input type="checkbox" name="resetTasks" data-setting="tasks" />
                {t("settings.resetTasks")}
              </label>
            </div>
          ) : null}
        </section>
        {!editable ? <p className="muted">{t("settings.ownerOnly")}</p> : null}
      </fieldset>
    </AutoSettingForm>
  );
}
