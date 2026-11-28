"use client";

// Lot 55 (MSG-04 révisée ; ADR 0102) — la partie locale de l'adresse d'expédition, avant le domaine
// d'envoi de Symbola.
// Lot 74j (D7, G8, M1 ; page 30) : formulaire à champs liés (l'adresse se lit en entier, partie locale et
// domaine), enregistré par sa barre collée en bas (SettingsSaveBar). Titulaire seulement.
import { useActionState, useId } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SettingsSaveBar } from "@/app/ui/settings-save-bar";
import type { SaveBarLabels } from "@/lib/settings/settings-header-texts";
import { saveSenderAddressAction, type SenderAddressFormState } from "./actions";

export function SenderAddressForm({ localPart, domain, bar }: { localPart: string; domain: string; bar: SaveBarLabels }) {
  const t = useTranslations("SenderAddress");
  const locale = useLocale();
  const [state, action, pending] = useActionState(saveSenderAddressAction, {} as SenderAddressFormState);
  const id = useId();
  return (
    <form action={action} className="stack" aria-label={t("editTitle")}>
      <label htmlFor={id}>{t("localPartLabel")}</label>
      <div className="form-inline">
        <input id={id} name="localPart" defaultValue={localPart} minLength={2} maxLength={40} pattern="[a-z0-9.\-]+" autoComplete="off" spellCheck={false} aria-describedby={`${id}-hint`} required />
        <span>@{domain}</span>
      </div>
      <p id={`${id}-hint`} className="field-hint">
        {t("localPartHint")}
      </p>
      <SettingsSaveBar
        formKey="sender-address"
        fieldLabels={{ localPart: t("localPartLabel") }}
        labels={bar}
        submitLabel={t("save")}
        pending={pending}
        submission={state}
        saved={state.success === true}
        error={state.error}
        locale={locale}
      />
    </form>
  );
}
