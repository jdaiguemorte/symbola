// Lot 74c (UX-08 ; C-69, C-15, P-05 ; spécification du lot 74, § 6.3, critères 1 et 2 ; page 24 des maquettes du
// lot 68) — le gabarit d'état vide : un titre qui dit ce qui viendra (pas « aucun »), une phrase, un exemple,
// l'aide de l'écran ; trois textes distincts (rien encore, rien avec ces filtres, tout est fait), en français et
// en anglais ; aucun écran vide ne garde son bouton plein d'en-tête à côté de celui de l'état vide.
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import fr from "@symbola/i18n/messages/fr.json";
import en from "@symbola/i18n/messages/en.json";
import { HELP_SCREENS } from "@/lib/help/screens";
import {
  EMPTY_STATE_HELP,
  EMPTY_STATE_VARIANTS,
  type EmptyStateKey,
} from "./empty-state";

type Texts = Record<string, unknown>;
const SCREENS = Object.keys(EMPTY_STATE_VARIANTS) as EmptyStateKey[];
const LOCALES = {
  fr: fr.EmptyStates as unknown as Texts,
  en: en.EmptyStates as unknown as Texts,
};

function read(texts: Texts, key: string): unknown {
  return key
    .split(".")
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === "object" ? (node as Texts)[part] : undefined,
      texts,
    );
}

describe("UX-08 — Le gabarit d'état vide (lot 74c)", () => {
  for (const [locale, texts] of Object.entries(LOCALES)) {
    it(`${locale} : chaque écran a son titre de ce qui viendra, sa phrase, son exemple ; le titre ne dit pas « aucun »`, () => {
      for (const screen of SCREENS) {
        for (const part of ["title", "heading", "help", "example"])
          expect(read(texts, `${screen}.${part}`), `${screen}.${part}`).toEqual(
            expect.any(String),
          );
        expect(read(texts, `${screen}.heading`)).not.toMatch(
          /^(aucun|aucune|no)\b/i,
        );
        expect(read(texts, `${screen}.heading`)).not.toBe(
          read(texts, `${screen}.title`),
        );
      }
      for (const part of [
        "moreHelp",
        "seeFirst",
        "clearFilters",
        "openExample",
        "menuLabel",
        "menuSettings",
      ])
        expect(read(texts, part)).toEqual(expect.any(String));
    });

    it(`${locale} : les trois textes sont distincts (rien encore, rien avec ces filtres, tout est fait)`, () => {
      for (const screen of SCREENS) {
        const variants = EMPTY_STATE_VARIANTS[screen];
        const titles = variants.map((variant) =>
          variant === "empty"
            ? read(texts, `${screen}.heading`)
            : read(texts, `${screen}.${variant}.title`),
        );
        for (const variant of variants.filter((value) => value !== "empty")) {
          expect(
            read(texts, `${screen}.${variant}.title`),
            `${screen}.${variant}.title`,
          ).toEqual(expect.any(String));
          expect(
            read(texts, `${screen}.${variant}.body`),
            `${screen}.${variant}.body`,
          ).toEqual(expect.any(String));
        }
        expect(new Set(titles).size, screen).toBe(titles.length);
      }
      // La liste des évènements a les trois ; « rien avec ces filtres » compte toujours « 0 sur N ».
      expect(EMPTY_STATE_VARIANTS.events).toEqual([
        "empty",
        "filtered",
        "done",
      ]);
      expect(read(texts, "events.filtered.title")).toMatch(/^0 .*\{total\}/);
      expect(read(texts, "contacts.filtered.title")).toMatch(/^0 .*\{total\}/);
      expect(read(texts, "quotes.filtered.title")).toMatch(/^0 .*\{total\}/);
    });
  }

  it("« Lire l'aide de cet écran » mène à la fiche d'aide de l'écran quand elle existe", () => {
    const keys = new Set(HELP_SCREENS.map((screen) => screen.key));
    for (const [screen, key] of Object.entries(EMPTY_STATE_HELP))
      if (key) expect(keys.has(key), screen).toBe(true);
  });
});

// Critère 1 : un seul bouton plein. Les écrans qui posent un état vide au gabarit masquent, tant qu'ils sont vides,
// le bouton plein de leur en-tête (il passe au menu « ⋯ ») : contrôle de source, l'en-tête dit « vide ».
const APP = path.resolve(__dirname, "..");
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory())
      return name === "node_modules" ? [] : sources(full);
    return /\.tsx$/.test(name) ? [full] : [];
  });
}

describe("UX-08 — Un écran vide n'a qu'un bouton plein (lot 74c, critère 1)", () => {
  it("toute action d'état vide en bouton plein vient d'un écran dont l'en-tête passe au menu « ⋯ » quand il est vide", () => {
    const offenders = sources(APP)
      .filter((file) => !file.endsWith("empty-state.tsx"))
      .filter((file) => {
        const text = readFileSync(file, "utf-8");
        const usesTemplate = /<EmptyState\b/.test(text);
        const primaryHeader =
          /<(PageHeader|SettingsHeader)\b[\s\S]{0,1500}?button-link-primary/.test(
            text,
          );
        return (
          usesTemplate &&
          primaryHeader &&
          !/ScreenMenu|EmptyHeaderMenu/.test(text)
        );
      })
      .map((file) => path.relative(APP, file));
    expect(offenders).toEqual([]);
  });
});
