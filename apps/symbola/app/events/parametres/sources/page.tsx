// Lot 13 (L13-HUB-16) — rubrique « Sources et motifs » des Paramètres :
// sources de prospects (PRD-EVT-07) et motifs de perte (PRD-EVT-02).
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun, puis deux blocs : la liste et,
// sous elle, son formulaire d'ajout (bouton secondaire ; un seul bouton plein, « Charger les listes de
// départ », tant qu'une liste est vide). Ni renommer ni retirer une entrée : rien de tel n'existait avant
// (écart déclaré, aucune fonction perdue).
import { getTranslations } from "next-intl/server";
import { listLossReasons, listProspectSources } from "@/modules/events/service";
import { requirePlanner } from "@/lib/guards";
import { isEventsModuleEnabled } from "../../module-access";
import { ProspectSourceForm } from "../prospect-source-form";
import { LossReasonForm } from "../loss-reason-form";
import { LoadStarterListsForm } from "../starter-lists-form";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { ScreenMain } from "@/app/ui/screen-main";

export default async function SourcesSettingsPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;

  const t = await getTranslations("Events");

  const tMenu = await getTranslations("SettingsMenu");

  const tHelp = await getTranslations("Help");
  if (!(await isEventsModuleEnabled(organizationId))) {
    return (
      <ScreenMain>
        <h1>{tMenu("rubrics.sourcesReasons.label")}</h1>
        <p>{t("moduleUnavailable")}</p>
      </ScreenMain>
    );
  }
  const [sources, reasons, tPattern, scope] = await Promise.all([
    listProspectSources(organizationId),
    listLossReasons(organizationId),
    getTranslations("SettingsPattern"),
    settingsScopeLine({ scope: "agency", editors: "team", saving: "none", isOwner: auth.user.role === "owner" }),
  ]);

  return (
    <ScreenMain className="stack">
      <SettingsHeader title={tMenu("rubrics.sourcesReasons.label")} hint={tPattern("headers.sourcesReasons")} scope={scope} />
      <ScreenHelp helpKey="eventsSources" title={tHelp("eventsSources.title")} body={tHelp("eventsSources.body")} />
      {sources.length === 0 || reasons.length === 0 ? (
        <section aria-labelledby="starter-lists-title" className="card">
          <h2 id="starter-lists-title">{t("starterListsTitle")}</h2>
          <p>{t("starterListsIntro")}</p>
          <LoadStarterListsForm />
        </section>
      ) : null}

      <section className="card stack" aria-labelledby="sources-title">
        <h2 id="sources-title">{t("sourcesTitle")}</h2>
        <p>{t("sourcesIntro")}</p>
        <ul className="chip-list" aria-label={t("sourcesTitle")}>
          {sources.map((source) => (
            <li key={source.id}>{source.label}</li>
          ))}
        </ul>
        <ProspectSourceForm />
      </section>

      <section className="card stack" aria-labelledby="loss-reasons-title">
        <h2 id="loss-reasons-title">{t("lossReasonsTitle")}</h2>
        <p>{t("lossReasonsIntro")}</p>
        <ul className="chip-list" aria-label={t("lossReasonsTitle")}>
          {reasons.map((reason) => (
            <li key={reason.id}>
              {reason.label}
              {reason.isFreeText ? ` (${t("freeTextTag")})` : ""}
            </li>
          ))}
        </ul>
        <LossReasonForm />
      </section>

    </ScreenMain>
  );
}
