// Lot 74i (UX-09, HUB-20 ; D7, G3, G8 ; spécification du lot 74, § 6.9 et § 7.1) — la table de la deuxième vague
// du patron des réglages : les groupes « Évènements », « Tâches, programme et jour J » (hors « Tâches :
// catégories et échéances », fait au 74h) et « Budget et prestataires ». Pour chaque rubrique, un `it` par
// critère commun du § 6.9 :
// 1. l'en-tête commun (SettingsHeader), son titre (le libellé du menu, ou le nom du modèle d'un sous-écran),
//    sa phrase en français et en anglais, sa portée (settingsScopeLine) ;
// 2. la forme du § 7.1 : un réglage isolé s'enregistre seul (AutoSettingForm), une liste éditable dit
//    « ✓ Enregistré » sur la ligne (AutosaveList `rowStatus`) et range ses actions au menu « ⋯ » (LineMenu),
//    un formulaire lié a sa barre (SettingsSaveBar) ; aucun `type="submit"` dans un fichier de réglages ;
// 3. les anciennes adresses des rubriques fondues mènent au bon bloc (et le bloc existe) ;
// 4. aucun libellé brut dans les textes de la vague (`{{…}}`, « PUSH », « JSON », « ZIP » ; C-76) ;
// 5. les droits : la rubrique réservée à la titulaire garde sa garde ; les actions d'un réglage de la
//    titulaire vérifient le rôle côté serveur. (Les abus réels, contre PostgreSQL, sont dans
//    lot-74i-vague-2.integration.test.ts ; les écrans, dans e2e/lot-74i-vague-2.spec.ts.)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import fr from "@symbola/i18n/messages/fr.json";
import en from "@symbola/i18n/messages/en.json";
import { BUDGET_ALLOCATION_ANCHOR, MERGED_RUBRIC_REDIRECTS, settingsMenu } from "./settings-menu";

const APP = join(__dirname, "..");
const source = (path: string) => readFileSync(join(APP, path), "utf8");

type Form = "R" | "E" | "L" | "M";
type Screen = {
  key: string;
  page: string;
  // La clé de la phrase d'en-tête (`SettingsPattern.headers.<clé>`) ; d'ordinaire celle de la rubrique.
  header?: string;
  // Un sous-écran (modèle ouvert) : son titre est le nom du modèle, pas le libellé du menu.
  detail?: boolean;
  forms: Form[];
  // Les fichiers où chaque forme se lit, et ceux qui ne doivent porter aucun bouton d'envoi.
  autoSetting?: string[];
  editableLists?: string[];
  saveBar?: string[];
  noSubmit?: string[];
  owner?: boolean;
};

const WAVE: Screen[] = [
  { key: "eventTypes", page: "app/events/parametres/types/page.tsx", forms: ["E"], editableLists: ["app/events/parametres/event-type-forms.tsx", "app/events/parametres/termes/client-term-row.tsx"], noSubmit: ["app/events/parametres/termes/client-term-row.tsx"] },
  { key: "sourcesReasons", page: "app/events/parametres/sources/page.tsx", forms: ["E"] },
  { key: "pipeline", page: "app/events/parametres/etapes/page.tsx", forms: ["E", "L"], editableLists: ["app/events/parametres/etapes/stage-list.tsx"], saveBar: ["app/events/parametres/contact/contact-settings-form.tsx"], noSubmit: ["app/events/parametres/etapes/stage-list.tsx", "app/events/parametres/contact/contact-settings-form.tsx"], owner: true },
  { key: "eventTemplates", page: "app/events/modeles-evenement/page.tsx", forms: ["M"] },
  { key: "questionnaires", page: "app/events/parametres/questionnaires/page.tsx", forms: ["M"] },
  { key: "questionnaires", header: "questionnaireDetail", detail: true, page: "app/events/parametres/questionnaires/[templateId]/page.tsx", forms: ["M"] },
  { key: "guestOptions", page: "app/events/parametres/regimes/page.tsx", forms: ["R", "E"], autoSetting: ["app/events/parametres/regimes/dietary-option-form.tsx"], editableLists: ["app/events/parametres/repas/meal-type-forms.tsx"] },
  { key: "busyRanges", page: "app/events/parametres/plages-occupees/page.tsx", forms: ["R"], autoSetting: ["app/events/parametres/plages-occupees/options-block-switch.tsx"], noSubmit: ["app/events/parametres/plages-occupees/options-block-switch.tsx"] },
  { key: "retroplanning", page: "app/events/modeles/page.tsx", forms: ["M"] },
  { key: "retroplanning", header: "retroplanningDetail", detail: true, page: "app/events/modeles/[id]/page.tsx", forms: ["M"] },
  { key: "program", page: "app/events/modeles-programme/page.tsx", forms: ["M"] },
  { key: "program", header: "programDetail", detail: true, page: "app/events/modeles-programme/[id]/page.tsx", forms: ["M"] },
  { key: "dayChecklists", page: "app/events/parametres/listes-jour-j/page.tsx", forms: ["R", "E"], autoSetting: ["app/events/parametres/listes-jour-j/lead-days-form.tsx"], editableLists: ["app/events/parametres/listes-jour-j/template-list.tsx"], noSubmit: ["app/events/parametres/listes-jour-j/lead-days-form.tsx", "app/events/parametres/listes-jour-j/template-list.tsx"] },
  { key: "budget", page: "app/events/parametres/page.tsx", forms: ["E", "R"], autoSetting: ["app/budget/parametres/alert-threshold-form.tsx"], noSubmit: ["app/budget/parametres/alert-threshold-form.tsx"] },
  { key: "budget", page: "app/budget/parametres/page.tsx", forms: ["R"] },
  { key: "vendorTypes", page: "app/prestataires/parametres/page.tsx", forms: ["E"] },
  { key: "vendorTags", page: "app/prestataires/parametres/etiquettes/page.tsx", forms: ["E"] },
  { key: "vendorDocuments", page: "app/prestataires/parametres/pieces/page.tsx", forms: ["R", "E"], autoSetting: ["app/prestataires/parametres/pieces/forms.tsx"] },
  { key: "vendorTravel", page: "app/prestataires/parametres/trajet/page.tsx", forms: ["R"], autoSetting: ["app/prestataires/parametres/settings-forms.tsx"] },
  { key: "vendorCoordination", page: "app/events/parametres/prestataires-par-lien/page.tsx", forms: ["R"], autoSetting: ["app/events/parametres/prestataires-par-lien/settings-form.tsx"], noSubmit: ["app/events/parametres/prestataires-par-lien/settings-form.tsx"], owner: true },
];

type Messages = { SettingsPattern: Record<string, Record<string, string>>; SettingsMenu: { rubrics: Record<string, { label: string }> } };
const FR = fr as unknown as Messages;
const EN = en as unknown as Messages;

// Les rubriques des trois groupes de la vague, telles que le menu les donne (tous modules ouverts).
const ALL = { events: true, budget: true, quotes: true, vendors: true, guests: true, appointments: true, isOwner: true, selfService: true };
const GROUPS = ["events", "planning", "budgetVendors"];

describe("UX-09 — La deuxième vague couvre ses trois groupes (lot 74i, § 7.2)", () => {
  it("chaque rubrique des groupes « Évènements », « Tâches, programme et jour J », « Budget et prestataires » est dans la table, sauf celle du 74h", () => {
    const keys = settingsMenu(ALL)
      .filter((group) => GROUPS.includes(group.key))
      .flatMap((group) => group.items.map((item) => item.key));
    expect(keys).toHaveLength(17);
    expect(keys.filter((key) => key !== "taskCategories").sort()).toEqual([...new Set(WAVE.map((screen) => screen.key))].sort());
  });
});

describe("UX-09 — Critère 1 : l'en-tête commun, sa phrase et sa portée (lot 74i, § 6.9)", () => {
  for (const screen of WAVE) {
    it(`${screen.page} — SettingsHeader, titre, phrase FR et EN, portée`, () => {
      const page = source(screen.page);
      expect(page).toContain("<SettingsHeader");
      expect(page).toContain("settingsScopeLine(");
      if (screen.detail) expect(page).toMatch(/<SettingsHeader\s+title=\{template\.name\}/);
      else expect(page).toContain(`rubrics.${screen.key}.label`);
      const header = screen.header ?? screen.key;
      expect(page).toContain(`headers.${header}`);
      expect(FR.SettingsPattern.headers![header], `fr ${header}`).toBeTruthy();
      expect(EN.SettingsPattern.headers![header], `en ${header}`).toBeTruthy();
      expect(FR.SettingsPattern.headers![header]).not.toBe(EN.SettingsPattern.headers![header]);
      // L'ancien titre nu (un <h1> sous le menu) ne reste que pour « module non souscrit » ou « réservé ».
      expect(page).not.toContain("PageHeader");
    });
  }
});

describe("UX-09 — Critère 2 : la forme du § 7.1 (lot 74i, D7, G8)", () => {
  for (const screen of WAVE) {
    it(`${screen.page} — formes ${screen.forms.join(" + ")}`, () => {
      for (const file of screen.autoSetting ?? []) {
        const text = source(file);
        expect(text, file).toContain("<AutoSettingForm");
        expect(text, file).toContain("<SettingStatus");
      }
      for (const file of screen.editableLists ?? []) {
        const text = source(file);
        expect(text, file).toMatch(/rowStatus=\{saved\}|<SavedIndicator/);
        expect(text, file).toContain("<LineMenu");
      }
      for (const file of screen.saveBar ?? []) expect(source(file), file).toContain("<SettingsSaveBar");
      // Un écran basculé ne garde aucun ancien bouton d'envoi dans ses réglages (§ 7.2).
      for (const file of screen.noSubmit ?? []) expect(source(file), file).not.toContain('type="submit"');
    });
  }

  it("les listes éditables de la vague disent « ✓ Enregistré » sur la ligne", () => {
    for (const file of ["app/events/parametres/event-type-forms.tsx", "app/events/parametres/termes/client-terms-block.tsx", "app/events/parametres/etapes/stage-list.tsx", "app/events/parametres/repas/meal-type-forms.tsx", "app/events/parametres/listes-jour-j/template-list.tsx"]) {
      expect(source(file), file).toContain("rowStatus={saved}");
    }
  });
});

describe("UX-09 — Critère 3 : les quatre fusions, aucune adresse perdue (lot 74i, G3)", () => {
  const blocks: Record<string, { page: string; id: string }> = {
    "/events/parametres/termes": { page: "app/events/parametres/types/page.tsx", id: "termes" },
    "/events/parametres/contact": { page: "app/events/parametres/etapes/page.tsx", id: "contact" },
    "/events/parametres/repas": { page: "app/events/parametres/regimes/page.tsx", id: "repas" },
  };
  for (const [from, block] of Object.entries(blocks)) {
    it(`${from} mène au bloc #${block.id} de sa rubrique, et le bloc existe`, () => {
      const redirect = MERGED_RUBRIC_REDIRECTS.find((entry) => entry.source === from);
      expect(redirect?.destination).toBe(`${block.page.replace(/^app/, "").replace(/\/page\.tsx$/, "")}#${block.id}`);
      expect(source(block.page)).toContain(`id="${block.id}"`);
    });
  }
  it("/budget/parametres mène à « Budget : postes de départ et répartition » (#repartition) avec le module Évènements, et reste la rubrique sans lui", () => {
    const budgetPage = source("app/budget/parametres/page.tsx");
    expect(budgetPage).toContain("isEventsModuleEnabled(organizationId)");
    expect(budgetPage).toContain("redirect(`/events/parametres");
    expect(budgetPage).toContain("BUDGET_ALLOCATION_ANCHOR");
    expect(source("app/events/parametres/page.tsx")).toContain("id={BUDGET_ALLOCATION_ANCHOR}");
    expect(BUDGET_ALLOCATION_ANCHOR).toBe("repartition");
  });
});

describe("UX-09 — Critère 4 : aucun libellé brut (lot 74i, C-76)", () => {
  const RAW = /\{\{|\bPUSH\b|\bJSON\b|\bZIP\b/;
  for (const [locale, messages] of [["fr", FR], ["en", EN]] as const) {
    it(`les phrases d'en-tête et les mots du patron de la vague, en ${locale}`, () => {
      const texts = [...Object.values(messages.SettingsPattern.headers!), ...["list", "budget", "guests", "contact", "dayChecklists", "vendors"].flatMap((group) => Object.values(messages.SettingsPattern[group] ?? {}))];
      for (const text of texts) expect(text, text).not.toMatch(RAW);
      for (const screen of WAVE) expect(messages.SettingsMenu.rubrics[screen.key]!.label).not.toMatch(RAW);
    });
  }
});

describe("SEC-12 — Critère 5 : les droits restent ceux d'avant (lot 74i)", () => {
  it("« Demandes : étapes et formulaire de contact » reste gardée par requireOwner (masquée pour l'équipe)", () => {
    expect(source("app/events/parametres/etapes/page.tsx")).toContain("await requireOwner()");
  });
  it("« Prestataires par lien » : l'équipe lit (champs désactivés), l'action refuse qui n'est pas titulaire", () => {
    expect(source("app/events/parametres/prestataires-par-lien/settings-form.tsx")).toContain("disabled={!editable}");
    expect(source("app/events/parametres/prestataires-par-lien/actions.ts")).toContain('auth.user.role !== "owner"');
  });
  it("les nouvelles actions d'un réglage isolé gardent la garde des anciennes", () => {
    expect(source("app/events/parametres/regimes/actions.ts")).toMatch(/setDietaryOptionShownAction[\s\S]*guestsAccess\(\)[\s\S]*isValidId\(optionId\)/);
    expect(source("app/events/busy-actions.ts")).toMatch(/saveOptionsBlockSettingAction[\s\S]*await organization\(\)/);
    expect(source("app/events/parametres/listes-jour-j/actions.ts")).toMatch(/saveDayOfLeadDaysSettingAction[\s\S]*saveDayOfLeadDaysAction\(\{\}, formData\)/);
  });
});
