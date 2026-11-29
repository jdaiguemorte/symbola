import { describe, expect, it } from "vitest";
import fr from "@symbola/i18n/messages/fr.json";
import en from "@symbola/i18n/messages/en.json";
import { HELP_SCREENS } from "./screens";
import { PANEL_MAX_LINES, buildScreenPanel, panelBlocks, readingMinutes, screenLines, sentences, type ScreenHelpMessage } from "./screen-panel";

const help = { fr: fr.Help as Record<string, ScreenHelpMessage>, en: en.Help as Record<string, ScreenHelpMessage> };
const TOUR_SCREENS = HELP_SCREENS.filter((screen) => screen.tour).map((screen) => screen.key);
// Les écrans qui se savent vides (lot 74d, `onEmptyScreen`) : l'accueil, la liste des évènements, le carnet.
const EMPTY_SCREENS = ["home", "eventsList", "vendorBook"];
// Les fenêtres à champs difficiles qui ont leur « ? » (maquette 26, « Sur un formulaire »).
const DIALOG_SCREENS = ["vendorNew"];

function panel(message: ScreenHelpMessage, kind: "screen" | "empty" | "dialog" = "screen") {
  return buildScreenPanel({ key: "k", message, kind, articleHref: "/aide/ecrans/k", tutorial: { href: "/aide/tutoriels/t", title: "T", minutes: 3 } });
}

describe("HUB-11 — L'aide de l'écran : six blocs, toujours dans le même ordre (lot 74e, page 26)", () => {
  it("l'ordre est visite, « Sur cet écran », questions fréquentes, « Une autre question ? », liens", () => {
    const data = panel({ title: "Tâches", onScreen: ["Une ligne."], faq: [{ q: "Q ?", a: "R." }] });
    expect(panelBlocks(data, { hasTour: true })).toEqual(["tour", "lines", "questions", "search", "links"]);
  });

  it("un écran sans visite n'a pas la ligne de la visite ; une fenêtre n'en a jamais", () => {
    const data = panel({ title: "Devis", body: "Une phrase." });
    expect(panelBlocks(data, { hasTour: false })[0]).toBe("lines");
    expect(panelBlocks(panel({ title: "Nouveau", body: "Un texte." }, "dialog"), { hasTour: true })).not.toContain("tour");
  });

  it("un bloc vide n'apparaît pas ; « Une autre question ? » est toujours là", () => {
    const blocks = panelBlocks({ kind: "screen", lines: [], start: [], questions: [], article: null, tutorial: null }, { hasTour: false });
    expect(blocks).toEqual(["search"]);
  });

  it("à l'écran vide, le bloc 2 devient « Pour commencer », avec ses premiers pas et leur durée", () => {
    const message: ScreenHelpMessage = { title: "Prestataires", onScreen: ["Le carnet."], start: { lead: "Votre carnet est vide.", links: [{ label: "Ajouter", href: "/prestataires?nouveau=1", minutes: 1 }] } };
    expect(panel(message, "empty").lines).toEqual(["Votre carnet est vide."]);
    expect(panel(message, "empty").start).toEqual([{ label: "Ajouter", href: "/prestataires?nouveau=1", minutes: 1 }]);
    expect(panel(message, "screen").start).toEqual([]);
  });

  it("une fenêtre répond champ par champ, sans visite ni tutoriel", () => {
    const message: ScreenHelpMessage = { title: "Nouveau prestataire", onDialog: ["Le nom suffit."], faq: [{ q: "Écran ?", a: "R." }], fields: [{ q: "SIRET ?", a: "14 chiffres." }] };
    const data = panel(message, "dialog");
    expect(data.lines).toEqual(["Le nom suffit."]);
    expect(data.questions).toEqual([{ q: "SIRET ?", a: "14 chiffres." }]);
    expect(data.tutorial).toBeNull();
  });

  it("sans lignes écrites, « Sur cet écran » reprend les premières phrases entières de l'article", () => {
    expect(sentences("Le nombre du haut (« 7 points à traiter d'ici 14 jours »). « Fait » la coche. Puis le reste.")).toEqual([
      "Le nombre du haut (« 7 points à traiter d'ici 14 jours »).",
      "« Fait » la coche.",
      "Puis le reste.",
    ]);
    expect(screenLines({ body: "Un. Deux. Trois. Quatre. Cinq. Six." }, "screen")).toEqual(["Un.", "Deux.", "Trois.", "Quatre."]);
  });

  it("la durée de lecture de l'article est dite, au moins une minute", () => {
    expect(readingMinutes({ body: "Court." })).toBe(1);
    expect(readingMinutes({ body: Array.from({ length: 600 }, () => "mot").join(" ") })).toBe(3);
  });
});

describe("UX-08 — Une aide de trente secondes : chaque article a ses lignes « Sur cet écran » (lot 74e)", () => {
  it("chaque fiche donne une à cinq lignes en français et en anglais", () => {
    for (const screen of HELP_SCREENS) {
      for (const [locale, messages] of Object.entries(help)) {
        const lines = screenLines(messages[screen.key]!, "screen");
        expect(lines.length, `${locale} ${screen.key}`).toBeGreaterThan(0);
        expect(lines.length, `${locale} ${screen.key}`).toBeLessThanOrEqual(PANEL_MAX_LINES);
      }
    }
  });

  it("les écrans à visite ont leurs lignes écrites (trois à cinq, courtes) et des questions fréquentes, dans les deux langues", () => {
    expect(TOUR_SCREENS.length).toBeGreaterThan(4);
    for (const key of TOUR_SCREENS) {
      for (const [locale, messages] of Object.entries(help)) {
        const onScreen = messages[key]!.onScreen ?? [];
        expect(onScreen.length, `${locale} ${key}`).toBeGreaterThanOrEqual(3);
        expect(onScreen.length, `${locale} ${key}`).toBeLessThanOrEqual(PANEL_MAX_LINES);
        for (const line of onScreen) expect(line.length, `${locale} ${key} : ${line}`).toBeLessThanOrEqual(180);
        expect(messages[key]!.faq?.length ?? 0, `${locale} ${key}`).toBeGreaterThan(0);
      }
      expect(help.en[key]!.onScreen!.length, key).toBe(help.fr[key]!.onScreen!.length);
    }
  });

  it("les écrans qui peuvent être vides ont leur « Pour commencer », avec des liens de l'app et leur durée", () => {
    for (const key of EMPTY_SCREENS) {
      for (const [locale, messages] of Object.entries(help)) {
        const start = messages[key]!.start;
        expect(start?.lead, `${locale} ${key}`).toBeTruthy();
        for (const link of start?.links ?? []) {
          expect(link.href.startsWith("/"), `${locale} ${key} ${link.href}`).toBe(true);
          expect(link.minutes ?? 1, `${locale} ${key}`).toBeGreaterThan(0);
        }
        expect(messages[key]!.faq?.length ?? 0, `${locale} ${key}`).toBeGreaterThan(0);
      }
      expect(help.en[key]!.start?.links?.map((link) => link.href)).toEqual(help.fr[key]!.start?.links?.map((link) => link.href));
    }
  });

  it("les fenêtres à champs difficiles ont une question par champ, dans les deux langues", () => {
    for (const key of DIALOG_SCREENS) {
      expect(help.fr[key]!.fields?.length ?? 0, key).toBeGreaterThanOrEqual(3);
      expect(help.en[key]!.fields?.length, key).toBe(help.fr[key]!.fields?.length);
      expect(help.fr[key]!.onDialog?.length ?? 0, key).toBeGreaterThan(0);
    }
  });

  // L74-D11 (tranché le 27/11) : des questions fréquentes pour une soixantaine d'écrans.
  it("une soixantaine d'articles ont leurs questions fréquentes, autant en anglais qu'en français", () => {
    const withFaq = HELP_SCREENS.filter((screen) => (help.fr[screen.key]!.faq?.length ?? 0) > 0);
    expect(withFaq.length).toBeGreaterThanOrEqual(60);
    for (const screen of HELP_SCREENS) expect(help.en[screen.key]!.faq?.length ?? 0, screen.key).toBe(help.fr[screen.key]!.faq?.length ?? 0);
  });
});
