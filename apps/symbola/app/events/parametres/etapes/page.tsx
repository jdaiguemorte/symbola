// Lot 44 (CRM-02 ; D9 ; ADR 0084) — Paramètres › Étapes du pipeline : la liste de l'organisation,
// copiée des données de départ, que la titulaire renomme, complète, réordonne et réduit (une à dix).
// Une étape n'est qu'un repère à l'intérieur du statut Option : « Gagné » et « Perdu » n'en sont pas.
// Lot 74g (§ 7.1) : « Demandes : étapes et formulaire de contact », une rubrique, deux blocs ; l'ancienne
// adresse du formulaire (/events/parametres/contact) mène au second (#contact).
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun (réservée à la titulaire :
// l'écran reste masqué pour l'équipe, garde requireOwner, comme avant) ; les étapes en liste éditable
// (« ✓ Enregistré » sur la ligne ; le nom ouvre son renommage ; « Monter », « Descendre », « Retirer… » au
// menu « ⋯ ») ; le formulaire de contact en formulaire lié, enregistré par sa barre.
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { listPipelineStages, PIPELINE_MAX_STAGES, PIPELINE_MIN_STAGES } from "@/modules/events/service";
import { requireOwner } from "@/lib/guards";
import { ScreenHelp } from "@/app/screen-help";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { isEventsModuleEnabled } from "../../module-access";
import { addStageAction } from "./actions";
import { StageList } from "./stage-list";
import { ContactFormBlock } from "../contact/contact-form-block";
import { ScreenMain } from "@/app/ui/screen-main";

const REFUSALS = ["label", "too_many", "too_few", "not_found", "not_empty", "destination"] as const;

export default async function PipelineStagesSettingsPage({ searchParams }: { searchParams: Promise<{ refus?: string }> }) {
  const auth = await requireOwner();
  const t = await getTranslations("Pipeline.settings");
  const tHelp = await getTranslations("Help");
  const tMenu = await getTranslations("SettingsMenu");
  const title = tMenu("rubrics.pipeline.label");
  if (!auth) {
    return (
      <ScreenMain>
        <h1>{title}</h1>
        <p>{t("ownerOnly")}</p>
      </ScreenMain>
    );
  }
  const organizationId = auth.user.organizationId;
  if (!(await isEventsModuleEnabled(organizationId))) {
    return (
      <ScreenMain>
        <h1>{title}</h1>
        <p>{t("moduleUnavailable")}</p>
      </ScreenMain>
    );
  }
  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const [stages, saved, tPattern, scope] = await Promise.all([
    listPipelineStages(organizationId, locale),
    savedIndicatorLabels(),
    getTranslations("SettingsPattern"),
    settingsScopeLine({ scope: "agency", editors: "owner", saving: "mixed", isOwner: true }),
  ]);
  const menu = { menu: tPattern.raw("list.rowMenu") as string, rename: tPattern("list.rename"), moveUp: tPattern("list.moveUp"), moveDown: tPattern("list.moveDown"), remove: tPattern("list.removeStage") };
  const { refus } = await searchParams;
  const refusal = REFUSALS.find((reason) => reason === refus);

  return (
    <ScreenMain className="stack">
      <SettingsHeader
        title={title}
        hint={tPattern("headers.pipeline")}
        scope={scope}
        actions={
          <Link href="/events/pipeline" className="button-link">
            {t("back")}
          </Link>
        }
      />
      <ScreenHelp helpKey="eventsPipelineStages" title={tHelp("eventsPipelineStages.title")} body={`${tHelp("eventsPipelineStages.body")} ${tHelp("eventsContactForm.body")}`} />
      <div className="settings-fused-block">
      <h2 id="stages-title">{t("title")}</h2>
      <p>{t("intro", { min: PIPELINE_MIN_STAGES, max: PIPELINE_MAX_STAGES })}</p>
      {refusal ? <p role="alert">{t(`refusal.${refusal}`)}</p> : null}
      {/* Lot 62b (UX-13, D1) : tableau éditable, enregistré à la sortie du champ. */}
      <section className="card" aria-labelledby="pipeline-stages-title">
        <h3 id="pipeline-stages-title" className="sr-only">
          {t("tableLabel")}
        </h3>
        <StageList stages={stages.map((stage) => ({ id: stage.id, label: stage.label, cardCount: stage.cardCount }))} minimum={PIPELINE_MIN_STAGES} saved={saved} menu={menu} />
      </section>
      {stages.length < PIPELINE_MAX_STAGES ? (
        <section className="card" aria-labelledby="pipeline-stage-new">
          <h3 id="pipeline-stage-new">{t("newStage")}</h3>
          <form action={addStageAction} className="form-inline">
            <label>
              {t("newStageName")}
              <input type="text" name="label" required maxLength={60} />
            </label>
            <button type="submit" className="button-secondary">{t("add")}</button>
          </form>
        </section>
      ) : null}
      </div>
      <div id="contact" className="settings-fused-block">
        <ContactFormBlock organizationId={organizationId} />
      </div>
    </ScreenMain>
  );
}
