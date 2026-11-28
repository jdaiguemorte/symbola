// Lot 49 (INV-07, RGP-06 ; D6) — Paramètres › Régimes et allergies : la liste fermée que les
// invités cochent sur leur page de réponse, copiée des données de départ (quatorze allergènes du
// règlement INCO, régimes courants, aucun régime religieux par défaut). Masquer n'efface rien.
// Lot 74g (§ 7.1) : « Invités : régimes et repas », une rubrique, deux blocs ; l'ancienne adresse des
// types de repas (/events/parametres/repas) mène au second (#repas).
// Lot 74i (D7, G8 ; § 6.9) : au patron d'un écran de réglage. L'en-tête commun ; chaque régime ou allergène est
// une ligne de réglage (interrupteur « Proposé aux invités », enregistré seul) ; les types de repas en liste
// éditable, « ✓ Enregistré » sur la ligne et les autres actions au menu « ⋯ ».
import { getLocale, getTranslations } from "next-intl/server";
import { requirePlanner } from "@/lib/guards";
import { ScreenHelp } from "@/app/screen-help";
import { listDietaryOptions } from "@/modules/guests/service";
import { isGuestsAvailable } from "@/app/events/[id]/invites/access";
import { SettingsHeader } from "@/app/ui/settings-header";
import { savedIndicatorLabels, settingsScopeLine } from "@/lib/settings/settings-header-texts";
import { AddDietaryOptionForm, DietaryOptionSwitch } from "./dietary-option-form";
import { MealTypesBlock } from "../repas/meal-types-block";

export default async function DietaryOptionsPage() {
  const auth = await requirePlanner();
  const organizationId = auth.user.organizationId;
  const t = await getTranslations("Guests.options");
  const tHelp = await getTranslations("Help");
  const tMenu = await getTranslations("SettingsMenu");
  if (!(await isGuestsAvailable(organizationId))) {
    return (
      <main>
        <h1>{tMenu("rubrics.guestOptions.label")}</h1>
        <p>{t("unavailable")}</p>
      </main>
    );
  }
  const locale = (await getLocale()) === "en" ? "en" : "fr";
  const [options, saved, tPattern, scope] = await Promise.all([
    listDietaryOptions(organizationId, locale),
    savedIndicatorLabels(),
    getTranslations("SettingsPattern"),
    settingsScopeLine({ scope: "agency", editors: "team", saving: "auto", isOwner: auth.user.role === "owner" }),
  ]);
  const groups = [
    { kind: "diet" as const, title: t("diets") },
    { kind: "allergen" as const, title: t("allergens") },
  ];
  return (
    <main className="stack">
      <SettingsHeader title={tMenu("rubrics.guestOptions.label")} hint={tPattern("headers.guestOptions")} scope={scope} />
      <ScreenHelp helpKey="dietaryOptions" title={tHelp("dietaryOptions.title")} body={`${tHelp("dietaryOptions.body")} ${tHelp("mealTypes.body")}`} />
      <div className="settings-fused-block stack">
      <h2 id="regimes-title">{t("title")}</h2>
      <p>{t("intro")}</p>
      {groups.map((group) => (
        <section key={group.kind} aria-labelledby={`options-${group.kind}`} className="card stack">
          <h3 id={`options-${group.kind}`}>{group.title}</h3>
          <div>
            {options
              .filter((option) => option.kind === group.kind)
              .map((option) => (
                <DietaryOptionSwitch key={option.id} option={{ id: option.id, label: option.label, hidden: option.hidden }} saved={saved} switchLabel={tPattern("guests.shownFor", { label: option.label })} />
              ))}
          </div>
        </section>
      ))}
      <section aria-labelledby="options-add" className="card stack">
        <h3 id="options-add">{t("addTitle")}</h3>
        <AddDietaryOptionForm />
      </section>
      </div>
      <div id="repas" className="settings-fused-block">
        <MealTypesBlock organizationId={organizationId} saved={saved} menu={{ menu: tPattern.raw("list.rowMenu") as string, rename: tPattern("list.rename"), reset: tPattern("list.reset"), hide: tPattern("list.hide"), show: tPattern("list.show") }} />
      </div>
    </main>
  );
}
