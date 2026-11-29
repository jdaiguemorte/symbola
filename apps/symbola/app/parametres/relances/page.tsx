// Lot 13 (L13-HUB-15, L13-HUB-16) — rubrique « Relances des prospects » des Paramètres (« Délais de
// relance » jusqu'au lot 61, confondue avec les relances de devis et de paiement).
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { appDatabase } from "@symbola/db/client";
import { getFollowUpDelays, isModuleEnabled } from "@/modules/hub/service";
import { requirePlanner } from "@/lib/guards";
import { FollowUpForm } from "./follow-up-form";
import { ScreenHelp } from "@/app/screen-help";
import { isEventsModuleEnabled } from "@/app/events/module-access";
import { getProspectFollowUpSettings } from "@/modules/events/service";
import { listMessageTemplates } from "@/modules/hub/service";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { BrochureForm, ProspectFollowUpForm } from "./prospect-follow-up-form";

export default async function FollowUpSettingsPage() {
  const auth = await requirePlanner();

  const t = await getTranslations("Settings");

  const tMenu = await getTranslations("SettingsMenu");

  const tHelp = await getTranslations("Help");
  const db = appDatabase();
  const delays = await getFollowUpDelays(db, auth.user.organizationId);
  // Lot 45 (CRM-06, CRM-05 ; D2) : relances envoyées aux prospects et brochure, si le module Évènements
  // est ouvert (ARC-07).
  const eventsOn = await isEventsModuleEnabled(auth.user.organizationId);
  const quotesOn = await isModuleEnabled(db, auth.user.organizationId, "quotes");
  const [prospectSettings, messageTemplates] = eventsOn ? await Promise.all([getProspectFollowUpSettings(auth.user.organizationId), listMessageTemplates(auth.user.organizationId)]) : [null, []];
  // Lot 74j (D7, G8 ; page 30) : au patron du 74h ; une liste de réglages, chacun enregistré seul.
  const [tPattern, saved, scope] = await Promise.all([getTranslations("SettingsPattern"), savedIndicatorLabels(), settingsScopeLine({ scope: "agency", editors: "team", saving: "auto", isOwner: auth.user.role === "owner" })]);
  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.followUp.label")} hint={tPattern("wave3.headers.followUp")} scope={scope} />
      <ScreenHelp helpKey="followUps" title={tHelp("followUps.title")} body={tHelp("followUps.body")} />
      <p>{t("followUpIntro")}</p>
      {/* Lot 61 : deux rubriques parlent de relances ; chacune renvoie à l'autre. */}
      {quotesOn ? (
        <p className="field-hint">
          {t("followUpSeeAlso")} <Link href="/devis/relances">{t("followUpSeeAlsoLink")}</Link>
        </p>
      ) : null}
      <section className="card" aria-labelledby="follow-up-delays">
        <h2 id="follow-up-delays">{t("followUpDelaysTitle")}</h2>
        <FollowUpForm quoteDays={delays.quoteFollowUpDays} prospectDays={delays.prospectFollowUpDays} saved={saved} invalid={tPattern("wave3.invalidDays", { min: 1, max: 365 })} />
      </section>
      {prospectSettings ? (
        <>
          <section className="card">
            <ProspectFollowUpForm settings={prospectSettings} templates={messageTemplates.map((template) => ({ id: template.id, name: template.name }))} saved={saved} invalid={tPattern("wave3.invalidDays", { min: 1, max: 60 })} />
          </section>
          <section className="card">
            <BrochureForm brochure={prospectSettings.brochure} />
          </section>
        </>
      ) : null}
    </main>
  );
}
