"use client";

// Lot 46 (RDV-01, D11 ; ADR 0082) — la page publique de réservation : son adresse, son ouverture, sa mention
// d'information.
// Lot 74j (D7, G8 ; page 30) : une liste de réglages isolés (AutoSettingForm) : l'adresse et la mention
// s'enregistrent à la sortie de leur champ, l'ouverture dès qu'elle est cochée, « ✓ Enregistré » à côté de
// chacun ; plus de bouton « Enregistrer la page ». Une adresse refusée (prise, mal formée) s'écrit sous son
// champ, et l'adresse d'avant revient.
import { useTranslations } from "next-intl";
import { AutoSettingForm, SettingStatus } from "@/app/ui/auto-setting-form";
import { RequiredMark } from "@/app/ui/required-mark";
import type { SavedLabels } from "@/app/ui/saved-indicator";
import { saveBookingPageSettingAction } from "../actions";

export function BookingPageForm({ slug, active, privacyNotice, defaultNotice, saved, invalidSlug }: { slug: string; active: boolean; privacyNotice: string; defaultNotice: string; saved: SavedLabels; invalidSlug: string }) {
  const t = useTranslations("Appointments");
  return (
    <AutoSettingForm action={saveBookingPageSettingAction} labels={saved} ariaLabel={t("pageTitle")} invalid={{ slug: invalidSlug }} className="stack">
      <label>
        <span>
          {t("pageSlug")}
          <RequiredMark />
        </span>
        <span className="input-prefix">
          <span aria-hidden="true">/reserver/</span>
          <input type="text" name="slug" defaultValue={slug} required minLength={3} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-describedby="slug-hint" />
        </span>
      </label>
      <SettingStatus name="slug" />
      <p id="slug-hint" className="meta">
        {t("pageSlugHint")}
      </p>
      <div className="setting-line-control">
        <label className="checkbox">
          <input type="checkbox" name="active" defaultChecked={active} />
          {t("pageActive")}
        </label>
        <SettingStatus name="active" />
      </div>
      <label>
        {t("pageNotice")}
        <textarea name="privacyNotice" rows={6} maxLength={3000} defaultValue={privacyNotice} placeholder={defaultNotice} aria-describedby="notice-hint" />
      </label>
      <SettingStatus name="privacyNotice" />
      <p id="notice-hint" className="meta">
        {t("pageNoticeHint")}
      </p>
    </AutoSettingForm>
  );
}
