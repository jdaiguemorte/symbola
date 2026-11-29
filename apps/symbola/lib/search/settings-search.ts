// Lot 74k (HUB-12 ; spécification du lot 74, § 6.10) — la recherche des réglages côté serveur : l'index de la
// langue de l'écran, construit une fois par jeu de messages et gardé en mémoire (une recherche ne refait que la
// lecture de la phrase et le classement, HUB-12 : moins de 500 ms) ; jamais envoyé à la page (NFR-02).
import { getLocale, getMessages } from "next-intl/server";
import { AUTOMATION_KEYS, RISK_RULES } from "@symbola/contracts";
import { starterMessageTemplates } from "@symbola/starter-templates";
import { EMAIL_TEMPLATE_GROUPS } from "@/app/parametres/emails/groups";
import type { SettingsMenuFlags } from "@/app/settings-menu";
import { helpLexicon } from "@/lib/help/help-center";
import synonyms from "./settings-synonyms.json";
import { buildSettingsEntries, indexSettingsEntries, neighborWords, searchSettings, settingsLexicon, type IndexedSettingsEntry, type SettingsIndexLocale, type SettingsSearchResult } from "./settings-index";

const indexes = new WeakMap<object, IndexedSettingsEntry[]>();

async function settingsIndex(locale: SettingsIndexLocale): Promise<IndexedSettingsEntry[]> {
  const messages = (await getMessages()) as Record<string, unknown>;
  let index = indexes.get(messages);
  if (!index) {
    const sources = { riskRules: RISK_RULES, automationKeys: AUTOMATION_KEYS, emailGroups: EMAIL_TEMPLATE_GROUPS, starterMessages: starterMessageTemplates(locale) };
    index = indexSettingsEntries(buildSettingsEntries(messages, synonyms[locale], sources));
    indexes.set(messages, index);
  }
  return index;
}

export type SettingsAnswer = SettingsSearchResult & { neighbors: string[] };

export async function searchSettingsFor(term: string, flags: SettingsMenuFlags): Promise<SettingsAnswer> {
  const locale: SettingsIndexLocale = (await getLocale()) === "en" ? "en" : "fr";
  const [index, help] = await Promise.all([settingsIndex(locale), helpLexicon()]);
  const lexicon = settingsLexicon(help, synonyms[locale]);
  const result = searchSettings(term, index, lexicon, flags);
  return { ...result, neighbors: result.hits.length === 0 ? neighborWords(term, index, lexicon, flags) : [] };
}
