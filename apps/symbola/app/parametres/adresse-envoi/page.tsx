// Lot 55 (MSG-04 révisée, D1 ; ADR 0102) — « Adresse d'envoi » : l'adresse d'où partent les e-mails de
// l'organisation, sur le domaine d'envoi de Symbola (proposée depuis son nom, modifiable par la
// Propriétaire), et l'adresse où arrivent les réponses (son adresse de contact).
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ScreenHelp } from "@/app/screen-help";
import { requirePlanner } from "@/lib/guards";
import { getSenderAddress } from "@/modules/hub/service";
import { SettingsHeader } from "@/app/ui/settings-header";
import { saveBarLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { SenderAddressForm } from "./sender-address-form";

export default async function SenderAddressPage() {
  const auth = await requirePlanner();
  const t = await getTranslations("SenderAddress");
  const tMenu = await getTranslations("SettingsMenu");
  const tHelp = await getTranslations("Help");
  const sender = await getSenderAddress(auth.user.organizationId);
  // Lot 74j (D7, G8 ; page 30) : au patron du 74h. Réglage de la titulaire : l'équipe lit l'adresse, et
  // l'en-tête lui dit « Seule la titulaire la change » ; la titulaire l'enregistre par la barre.
  const isOwner = auth.user.role === "owner";
  const [tPattern, bar, scope] = await Promise.all([
    getTranslations("SettingsPattern"),
    saveBarLabels(),
    settingsScopeLine({ scope: "agency", editors: "owner", saving: "bar", isOwner, submitLabel: t("save") }),
  ]);
  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.senderAddress.label")} hint={tPattern("wave3.headers.senderAddress")} scope={scope} />
      <ScreenHelp helpKey="senderAddress" title={tHelp("senderAddress.title")} body={tHelp("senderAddress.body")} />
      {/* Lot 74j (C-79) : le réglage d'abord, dans le premier écran à 911 × 512 et sur téléphone ; ce qu'il
          change ensuite. */}
      {isOwner ? (
        <section className="card" aria-labelledby="sender-edit-title">
          <h2 id="sender-edit-title">{t("editTitle")}</h2>
          <SenderAddressForm localPart={sender.localPart} domain={sender.domain} bar={bar} />
        </section>
      ) : null}
      <section className="card stack" aria-labelledby="sender-current-title">
        <h2 id="sender-current-title">{t("currentTitle")}</h2>
        <p>{t("intro")}</p>
        <p>
          <strong>{sender.address}</strong>
        </p>
        {sender.mode === "shared" ? <p className="notice">{t("sharedMode")}</p> : null}
        <p>{sender.replyTo ? t("replyTo", { email: sender.replyTo }) : t("noReplyTo")}</p>
        <p>
          <Link href="/parametres">{t("contactLink")}</Link>
        </p>
      </section>
      <p>
        <Link href="/parametres/envois">{t("journalLink")}</Link>
      </p>
    </main>
  );
}
