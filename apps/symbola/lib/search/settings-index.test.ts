// Lot 74k (HUB-12, C-74, C-71 ; spécification du lot 74, § 6.10 ; maquette 32, table PC-07) — la recherche des
// réglages, sur les vrais fichiers de traduction et de synonymes.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AUTOMATION_KEYS, RISK_RULES } from "@symbola/contracts";
import { starterMessageTemplates } from "@symbola/starter-templates";
import fr from "@symbola/i18n/messages/fr.json";
import en from "@symbola/i18n/messages/en.json";
import helpLexicons from "@/lib/help/help-synonyms.json";
import { EMAIL_TEMPLATE_GROUPS } from "@/app/parametres/emails/groups";
import type { SettingsMenuFlags } from "@/app/settings-menu";
import synonyms from "./settings-synonyms.json";
import { buildSettingsEntries, indexSettingsEntries, neighborWords, searchSettings, settingsHitHref, settingsLexicon, SETTINGS_LINES, type SettingsIndexLocale } from "./settings-index";

const OWNER: SettingsMenuFlags = { events: true, budget: true, quotes: true, vendors: true, guests: true, appointments: true, isOwner: true, selfService: false };
const MEMBER: SettingsMenuFlags = { ...OWNER, isOwner: false };

function sources(locale: SettingsIndexLocale) {
  return { riskRules: RISK_RULES, automationKeys: AUTOMATION_KEYS, emailGroups: EMAIL_TEMPLATE_GROUPS, starterMessages: starterMessageTemplates(locale) };
}

const indexes = {
  fr: indexSettingsEntries(buildSettingsEntries(fr as Record<string, unknown>, synonyms.fr, sources("fr"))),
  en: indexSettingsEntries(buildSettingsEntries(en as Record<string, unknown>, synonyms.en, sources("en"))),
};
const lexicons = { fr: settingsLexicon(helpLexicons.fr, synonyms.fr), en: settingsLexicon(helpLexicons.en, synonyms.en) };

function search(query: string, flags: SettingsMenuFlags = OWNER, locale: SettingsIndexLocale = "fr") {
  return searchSettings(query, indexes[locale], lexicons[locale], flags);
}
function keys(query: string, flags: SettingsMenuFlags = OWNER, locale: SettingsIndexLocale = "fr") {
  return search(query, flags, locale).hits.map((hit) => hit.entry.key);
}

// Les quinze demandes de PC-07 (maquette 32), dites comme la planner les dit, et la rubrique qui répond en tête.
const PC07: readonly [number, string, string][] = [
  [1, "adresse et téléphone de l'entreprise", "companySheet"],
  [2, "catégorie de tâche", "taskCategories"],
  [3, "modèle de rétroplanning", "retroplanning"],
  [4, "ajouter un métier de prestataire", "vendorTypes"],
  [5, "étiquette coup de cœur", "vendorTags"],
  [6, "alerte d'assurance", "vendorDocuments"],
  [7, "inviter une collaboratrice", "team"],
  [8, "ne plus recevoir une notification", "notifications"],
  [9, "appeler les clients autrement que mariés", "eventTypes"],
  [10, "importer des contacts", "import"],
  [11, "retrouver une tâche supprimée", "trash"],
  [12, "modifier un message type", "messageTemplates"],
  [13, "relance d'un prospect sans réponse", "followUp"],
  [14, "postes de budget par défaut", "budget"],
  [15, "copie de toutes mes données", "export"],
];

const PC07_EN: readonly [number, string, string][] = [
  [1, "company address and phone", "companySheet"],
  [2, "task category", "taskCategories"],
  [3, "retroplanning template", "retroplanning"],
  [4, "vendor trade", "vendorTypes"],
  [5, "top pick tag", "vendorTags"],
  [6, "insurance alert", "vendorDocuments"],
  [7, "invite a colleague", "team"],
  [8, "stop receiving a notification", "notifications"],
  [9, "call clients something other than couple", "eventTypes"],
  [10, "import contacts", "import"],
  [11, "recover a deleted task", "trash"],
  [12, "edit a message template", "messageTemplates"],
  [13, "prospect follow-up with no reply", "followUp"],
  [14, "default budget lines", "budget"],
  [15, "copy of all my data", "export"],
];

describe("HUB-12 — La recherche des réglages (lot 74k, PC-07)", () => {
  it.each(PC07)("demande %i (FR) : « %s » rend sa rubrique en premier résultat du groupe", (_, query, key) => {
    expect(keys(query)[0], query).toBe(key);
  });

  it.each(PC07_EN)("demande %i (EN) : « %s » rend sa rubrique en premier résultat du groupe", (_, query, key) => {
    expect(keys(query, OWNER, "en")[0], query).toBe(key);
  });

  it("« copie de mes données » et « assurance » répondent, chaque rubrique avec son chemin et la plus probable en tête", () => {
    expect(keys("copie de mes données").slice(0, 2)).toEqual(["export", "organizationImport"]);
    const insurance = keys("assurance");
    expect(insurance[0]).toBe("vendorDocuments");
    expect(insurance).toContain("riskRadar");
    expect(insurance).toContain("companyMentions");
    // Deux rubriques répondent à « message » (demande 12) : la plus probable d'abord, l'autre ensuite.
    expect(keys("message").slice(0, 2)).toEqual(["messageTemplates", "emailTemplates"]);
    expect(keys("logo").slice(0, 2).sort()).toEqual(["companyMentions", "quoteDocuments"]);
    // Un mot voisin ne répond pas par une phrase en passant : « corbeille » n'est pas « retirer un accès ».
    expect(keys("corbeille")).toEqual(["trash"]);
  });

  it("le nom d'un réglage, un synonyme, un mot du contenu de l'écran", () => {
    // Le nom.
    expect(keys("Catalogue des prestations")[0]).toBe("catalog");
    expect(keys("trash", OWNER, "en")[0]).toBe("trash");
    // Un synonyme.
    expect(keys("RIB")[0]).toBe("quoteSettings");
    expect(keys("IBAN", OWNER, "en")[0]).toBe("quoteSettings");
    // Un mot du contenu : une règle du radar, un e-mail automatique, une ligne d'un écran.
    expect(keys("jalon en retard")[0]).toBe("riskRadar");
    expect(keys("late milestone", OWNER, "en")[0]).toBe("riskRadar");
    expect(keys("TVA sur les débits")[0]).toBe("companySheet");
  });

  it("dit ce qu'il a compris, sans les petits mots", () => {
    expect(search("copie de mes données").understood).toEqual(["copie", "données"]);
    expect(search("modifier un message type").understood).toEqual(["message", "type"]);
  });

  it("une requête sans rapport ne répond rien (mode strict, aucune faute tolérée)", () => {
    for (const query of ["xyzintrouvable", "Zélie", "couleur du site", "Reprendre un mariage", "assurence"]) expect(keys(query), query).toEqual([]);
    for (const query of ["xyzintrouvable", "purple elephant"]) expect(keys(query, OWNER, "en"), query).toEqual([]);
    // Les mesures de HUB-12 cherchent des noms et des mots de fiches : les réglages n'en font pas une liste.
    for (const query of ["Inès", "Sacha", "plan de table", "faire-part", "dégustation"]) expect(keys(query), query).toEqual([]);
  });

  it("aucune réponse : les mots voisins des réglages, à une faute près", () => {
    expect(neighborWords("assurence", indexes.fr, lexicons.fr, OWNER)).toContain("assurance");
    expect(neighborWords("xyzintrouvable", indexes.fr, lexicons.fr, OWNER)).toEqual([]);
  });

  it("un réglage s'ouvre à la ligne trouvée", () => {
    const [vat] = search("TVA sur les débits").hits;
    expect(settingsHitHref(vat!)).toBe("/parametres/entreprise#tva-debits");
    const [rule] = search("pièce expirée").hits;
    expect(rule!.entry.key).toBe("riskRadar");
    expect(settingsHitHref(rule!)).toBe("/parametres/radar#reglage-document_expired");
    // Une ligne qui a sa page : un e-mail automatique.
    const [mail] = search("rappel du rendez-vous").hits;
    expect(settingsHitHref(mail!)).toMatch(/^\/parametres\/emails\/appointment_/);
    // La ligne dit ce que le nom ne dit pas : « alerte » pour « Prestataires : assurances et pièces ».
    const [alert] = search("alerte d'assurance").hits;
    expect(alert!.line?.text).toBe("Alerte avant la fin de validité");
    expect(settingsHitHref(alert!)).toBe("/prestataires/parametres/pieces#alert-days-title");
    expect(search("assurance").hits[0]!.line).toBeNull();
    const [activity] = search("activité de l'entreprise").hits;
    expect(settingsHitHref(activity!)).toBe("/parametres/entreprise#reglage-activite");
    // Sans ligne trouvée : la rubrique.
    expect(settingsHitHref(search("corbeille").hits[0]!)).toBe("/parametres/corbeille");
  });

  it("chaque résultat dit son chemin dans les Paramètres", () => {
    const [hit] = search("métier de prestataire").hits;
    expect(hit!.placement.group).toBe("budgetVendors");
    expect(search("corbeille").hits[0]!.placement.group).toBeNull();
  });

  it("les modèles de messages de départ entrent dans l'index d'eux-mêmes", () => {
    for (const template of starterMessageTemplates("fr")) expect(keys(template.name), template.name).toContain("messageTemplates");
  });
});

describe("HUB-12 — Droits de la recherche des réglages (lot 74k, § 4.3)", () => {
  it("une collaboratrice ne trouve pas une rubrique réservée à la titulaire", () => {
    expect(keys("inviter une collaboratrice", MEMBER)).not.toContain("team");
    expect(keys("étapes des demandes", MEMBER)).not.toContain("pipeline");
    expect(keys("copie de toutes mes données", MEMBER)).not.toContain("export");
    expect(keys("RGPD", MEMBER)).not.toContain("privacy");
    expect(keys("abonnement", MEMBER)).not.toContain("subscription");
    // Elle trouve ce qu'elle lit, marqué « titulaire ».
    const [radar] = search("radar", MEMBER).hits;
    expect(radar).toMatchObject({ entry: { key: "riskRadar" }, placement: { owner: true } });
  });

  it("une rubrique d'un module non souscrit n'apparaît pas (ARC-06)", () => {
    const withoutVendors = { ...OWNER, vendors: false };
    expect(keys("étiquette coup de cœur", withoutVendors)).toEqual([]);
    expect(keys("métier", withoutVendors)).not.toContain("vendorTypes");
    const withoutQuotes = { ...OWNER, quotes: false };
    expect(keys("RIB", withoutQuotes)).not.toContain("quoteSettings");
    // Une ligne d'un module non souscrit non plus : l'e-mail d'un rendez-vous sans le module Rendez-vous.
    const withoutAppointments = { ...OWNER, appointments: false };
    expect(search("rappel du rendez-vous", withoutAppointments).hits.every((hit) => !settingsHitHref(hit).includes("appointment_"))).toBe(true);
    // Sans le module Évènements, la répartition du budget garde son écran, sans ligne de l'autre.
    const budgetOnly = { ...OWNER, events: false };
    const [budget] = search("répartition du budget", budgetOnly).hits;
    expect(settingsHitHref(budget!)).toBe("/budget/parametres");
  });
});

// Les lignes de l'index renvoient aux écrans : chaque ancre existe sur un écran, chaque texte dans les deux langues.
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [path] : [];
  });
}

describe("HUB-12 — L'index est construit à partir des écrans (lot 74k)", () => {
  const appSource = sourceFiles(join(__dirname, "../../app"))
    .map((path) => readFileSync(path, "utf8"))
    .join("\n");

  it("chaque ancre de ligne existe sur un écran de réglage", () => {
    const anchors = Object.values(SETTINGS_LINES)
      .flatMap((source) => source({ riskRules: ["RULE"], automationKeys: ["KEY"], emailGroups: [], starterMessages: [] }))
      .map((line) => line.anchor)
      .filter((anchor): anchor is string => Boolean(anchor));
    for (const anchor of anchors) {
      const found = anchor === "reglage-RULE" ? appSource.includes("id={`reglage-${rule.rule}`}") : anchor === "automatisme-KEY" ? appSource.includes("id={`automatisme-${gate.key}`}") : appSource.includes(`id="${anchor}"`);
      expect(found, anchor).toBe(true);
    }
  });

  it("chaque ligne et chaque rubrique ont leur texte en français et en anglais", () => {
    for (const locale of ["fr", "en"] as const) {
      const entries = buildSettingsEntries((locale === "fr" ? fr : en) as Record<string, unknown>, synonyms[locale], sources(locale));
      // 38 rubriques, 8 lignes de « Vos données », « Reprendre et importer ».
      expect(entries, locale).toHaveLength(47);
      for (const entry of entries) {
        expect(entry.hint, `${locale} ${entry.key}`).not.toBe("");
        expect(entry.synonyms, `${locale} ${entry.key}`).not.toBe("");
      }
      const expected = Object.values(SETTINGS_LINES).flatMap((source) => source(sources(locale))).length;
      expect(entries.flatMap((entry) => entry.lines), locale).toHaveLength(expected);
    }
  });

  it("chaque entrée des synonymes nomme une entrée de l'index, dans les deux langues", () => {
    const fromIndex = new Set(indexes.fr.map((indexed) => indexed.entry.key));
    expect(new Set(Object.keys(synonyms.fr.entries))).toEqual(fromIndex);
    expect(new Set(Object.keys(synonyms.en.entries))).toEqual(fromIndex);
  });
});
