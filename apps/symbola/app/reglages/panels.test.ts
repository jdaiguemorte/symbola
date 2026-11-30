import { describe, expect, it } from "vitest";
import { settingsMenu } from "@/app/settings-menu";
import { PANEL_RUBRICS, readSettingsPanel, readSettingsReturn, rubricWithReturnHref, screenRubrics, screenSettingsLines, SETTINGS_SCREENS, settingsPanelHref, type SettingsScreenKey } from "./panels";

const EVENT = "0b9a3f4e-2c1d-4e5f-8a7b-6c5d4e3f2a1b";
const ALL = { events: true, budget: true, quotes: true, vendors: true, guests: true, appointments: true, isOwner: true, selfService: true };

describe("UX-13, G14, C-11 — Le bouton « Réglages » des écrans devient la section « Réglages » du menu « ⋯ » (lot 74l)", () => {
  it("chaque écran a ses lignes, nommées par ce qu'elles règlent, et chaque ligne ouvre le panneau de cet écran", () => {
    expect(screenSettingsLines("taches", { isOwner: true }).map((entry) => [entry.line, entry.href])).toEqual([
      ["tasks", "/reglages/taches?rubrique=taskCategories"],
      ["retroplanning", "/reglages/taches?rubrique=retroplanning"],
    ]);
    expect(screenSettingsLines("mariage-taches", { isOwner: true, eventId: EVENT }).map((entry) => entry.line)).toEqual(["retroplanning", "tasks"]);
    expect(screenSettingsLines("mariage-budget", { isOwner: false, eventId: EVENT })[0]!.href).toBe(`/reglages/mariage-budget?rubrique=budget&mariage=${EVENT}`);
    for (const key of Object.keys(SETTINGS_SCREENS) as SettingsScreenKey[]) expect(screenSettingsLines(key, { isOwner: true, eventId: EVENT }).length).toBeGreaterThan(0);
  });

  it("une clé ouvre plusieurs rubriques (« Pour cet écran ») ; une rubrique de la titulaire reste hors du panneau de l'équipe", () => {
    expect(screenRubrics("evenements", true)).toEqual(["eventTypes", "sourcesReasons", "pipeline"]);
    expect(screenRubrics("evenements", false)).toEqual(["eventTypes", "sourcesReasons"]);
    expect(screenRubrics("devis", false)).toEqual(["quoteSettings", "quoteDocuments", "catalog"]);
    expect(screenRubrics("prestataires", false)).toHaveLength(4);
  });

  it("le panneau s'ouvre sur la première rubrique de l'écran, ou celle demandée", () => {
    expect(readSettingsPanel("taches", {}, false)).toEqual({ screen: "taches", rubric: "taskCategories", rubrics: ["taskCategories", "retroplanning"], eventId: null });
    expect(readSettingsPanel("mariage-taches", { rubrique: "taskCategories", mariage: EVENT }, false)?.rubric).toBe("taskCategories");
  });

  it("abus : une clé inconnue, une rubrique voisine ou un retour forgé répondent comme une page inexistante", () => {
    expect(readSettingsPanel("toString", {}, true)).toBeNull();
    expect(readSettingsPanel("modeles", {}, true)).toBeNull();
    // Le panneau ne mène jamais à une rubrique voisine.
    expect(readSettingsPanel("taches", { rubrique: "quoteSettings" }, true)).toBeNull();
    expect(readSettingsPanel("evenements", { rubrique: "pipeline" }, false)).toBeNull();
    expect(readSettingsPanel("taches", { rubrique: ["taskCategories", "retroplanning"] }, true)).toBeNull();
    // Le mariage : obligatoire et bien formé sur un écran de la fiche, refusé ailleurs ; jamais un nom.
    expect(readSettingsPanel("mariage-budget", {}, true)).toBeNull();
    expect(readSettingsPanel("mariage-budget", { mariage: "Léa & Maxime" }, true)).toBeNull();
    expect(readSettingsPanel("taches", { mariage: EVENT }, true)).toBeNull();
  });

  it("« Voir dans les Paramètres » garde le retour par clé seulement, et « ‹ Retour » ramène au même mariage", () => {
    const target = readSettingsPanel("mariage-budget", { mariage: EVENT }, true)!;
    expect(rubricWithReturnHref(target)).toBe(`/events/parametres?retour=mariage-budget&mariage=${EVENT}`);
    expect(readSettingsReturn("mariage-budget", EVENT)).toEqual({ screen: "mariage-budget", href: `/events/${EVENT}?onglet=budget`, back: "event" });
    expect(readSettingsReturn("taches", null)).toEqual({ screen: "taches", href: "/taches", back: "tasks" });
    expect(readSettingsReturn("https://exemple.org", null)).toBeNull();
    expect(readSettingsReturn("mariage-devis", "../../parametres")).toBeNull();
    expect(readSettingsReturn("taches", EVENT)).toBeNull();
    expect(readSettingsReturn(undefined, undefined)).toBeNull();
  });

  it("les rubriques du panneau ont la même adresse que dans le menu des Paramètres", () => {
    const hrefs = new Map(settingsMenu(ALL).flatMap((group) => group.items.map((entry) => [entry.key, entry.href] as const)));
    for (const [key, rubric] of Object.entries(PANEL_RUBRICS)) expect(hrefs.get(key), key).toBe(rubric.href);
    expect(settingsPanelHref("devis")).toBe("/reglages/devis");
  });
});
