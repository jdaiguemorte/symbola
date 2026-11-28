"use client";

// Lot 43 (FAC-09, FAC-15 ; D1, D7) — réglages des relances de l'organisation.
// Lot 74j (D7, G8 ; page 30) : une liste de réglages isolés (AutoSettingForm) : chaque réglage s'enregistre à
// la sortie de son champ, « ✓ Enregistré » à côté ; plus de bouton « Enregistrer les réglages ». Une valeur
// refusée s'écrit sous son champ, et la valeur d'avant revient. Aucune règle de relance ne change.
import { useLocale, useTranslations } from "next-intl";
import type { ReminderSettings } from "@symbola/contracts";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { formatDecimal } from "../decimal-input";
import { saveReminderSettingsAction } from "./actions";

export function ReminderSettingsForm({ settings, saved }: { settings: ReminderSettings; saved: SavedLabels }) {
  const t = useTranslations("ReminderSettings");
  const locale = useLocale() as "fr" | "en";
  return (
    // Lot 62d (UX-12) : formulaire en grille, un réglage par case ; le nombre de jours, la suite de
    // jours et le taux sont des champs courts.
    <AutoSettingForm action={saveReminderSettingsAction} labels={saved} ariaLabel={t("formLabel")} invalid={{ expiryReminderDays: t("errors.expiryReminderDays") }}>
      <div className="form-grid">
        <div className="settings-field">
          <label htmlFor="expiry-reminder-days">{t("expiryDays")}</label>
          <input id="expiry-reminder-days" type="number" name="expiryReminderDays" inputMode="numeric" min={1} max={30} step={1} required defaultValue={settings.expiryReminderDays} aria-describedby="expiry-reminder-hint" className="field-short" />
          <SettingStatus name="expiryReminderDays" />
          <p id="expiry-reminder-hint" className="field-hint">
            {t("expiryHint")}
          </p>
        </div>
        <div className="settings-field">
          <label htmlFor="payment-reminder-days">{t("paymentDays")}</label>
          <input id="payment-reminder-days" type="text" name="paymentReminderDays" required defaultValue={settings.paymentReminderDays.join(", ")} aria-describedby="payment-reminder-hint" className="field-days" />
          <SettingStatus name="paymentReminderDays" />
          <p id="payment-reminder-hint" className="field-hint">
            {t("paymentHint")}
          </p>
        </div>
        <div className="settings-field span-all">
          <label htmlFor="consumer-rate">{t("consumerRate")}</label>
          <input
            id="consumer-rate"
            type="text"
            inputMode="decimal"
            name="consumerRate"
            defaultValue={settings.consumerLatePenaltyBasisPoints === null ? "" : formatDecimal(settings.consumerLatePenaltyBasisPoints, 2, locale)}
            aria-describedby="consumer-rate-hint"
            className="field-short"
          />
          <SettingStatus name="consumerRate" />
          <p id="consumer-rate-hint" className="field-hint">
            {t("consumerRateHint")}
          </p>
        </div>
      </div>
    </AutoSettingForm>
  );
}
