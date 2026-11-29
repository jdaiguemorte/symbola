// Lot 74k (HUB-12, C-74, C-71 ; spécification du lot 74, § 6.10 ; maquette 32 du lot 68) — la recherche des
// réglages. L'index se construit à partir du registre des Paramètres (app/settings-menu.ts : les 38
// rubriques, les lignes de « Vos données », « Reprendre et importer »), des textes de leurs écrans (les
// titres des blocs et des lignes, lus dans les fichiers de traduction, aux clés mêmes que l'écran affiche) et
// des mots de la planner (settings-synonyms.json). Rien n'est recopié : une rubrique ajoutée au registre, un
// modèle de message de départ ajouté à son fichier, une règle du radar ou un e-mail automatique nouveau entrent
// dans l'index d'eux-mêmes.
//
// Qui voit quoi : l'index contient tout ; la recherche ne garde que les rubriques que le menu montre à la
// personne (settingsMenu et yourDataLines, mêmes règles de rôle et de modules que l'accueil des Paramètres) :
// une rubrique réservée à la titulaire n'apparaît pas pour l'équipe, une rubrique d'un module non souscrit
// n'apparaît pas (ARC-06). Une rubrique que seule la titulaire change dit « titulaire » à l'équipe.
//
// La lecture de la phrase est celle de l'aide (lib/help/search.ts) : petits mots écartés, mots voisins,
// « Compris : … » ; en mode strict (aucune faute de frappe tolérée, chaque idée de la phrase dite par la
// rubrique), pour qu'une recherche sans rapport reste « Aucun résultat ». Sans état ni service extérieur,
// sans journal : une phrase cherchée n'est écrite nulle part (SEC-20). Le module est serveur seulement :
// l'index n'est jamais envoyé à la page (NFR-02).
import { foldSearchText } from "@symbola/db/search";
import { readQuery, sameWord, wordsMatch, type HelpLexicon } from "@/lib/help/search";
import { settingsMenu, showsImport, yourDataLines, IMPORT_PATH, type SettingsMenuFlags } from "@/app/settings-menu";

export type SettingsIndexLocale = "fr" | "en";

// Ce qu'apporte le reste de l'app (tenu à part pour que le module reste sans base ni requête) : les règles du
// radar, les automatismes, les e-mails automatiques par groupe et leur module, les modèles de messages de
// départ.
export type SettingsIndexSources = {
  riskRules: readonly string[];
  automationKeys: readonly string[];
  emailGroups: readonly { module: string; kinds: readonly string[] }[];
  starterMessages: readonly { name: string }[];
};

// Une ligne d'un écran : un bloc ou un réglage, ouvert à son ancre (`#<id>`, mis en évidence à l'arrivée),
// ou une page à elle (un e-mail automatique).
type LineSpec = {
  // L'identifiant de l'élément sur l'écran (sans « # »).
  anchor?: string;
  // Une adresse propre (sinon l'adresse de la rubrique et l'ancre).
  href?: string;
  // Les clés de traduction du texte affiché par l'écran ; la première est le texte montré.
  keys?: readonly string[];
  // Un texte déjà traduit (les modèles de départ).
  text?: string;
  when?: (flags: SettingsMenuFlags) => boolean;
};

type LineSource = (sources: SettingsIndexSources) => LineSpec[];

const MODULE_FLAG: Record<string, (flags: SettingsMenuFlags) => boolean> = {
  hub: () => true,
  events: (f) => f.events,
  quotes: (f) => f.quotes,
  appointments: (f) => f.appointments,
  guests: (f) => f.events && f.guests,
};

const fixed =
  (...lines: LineSpec[]): LineSource =>
  () =>
    lines;

// Les lignes de chaque rubrique : les blocs titrés de son écran (identifiants déjà posés par les lots 41 à 74j,
// ou `reglage-<clé>` posé ici). settings-index.test.ts vérifie que chaque ancre existe sur un écran et chaque
// clé dans les deux langues.
export const SETTINGS_LINES: Readonly<Record<string, LineSource>> = {
  companySheet: fixed(
    { anchor: "coordonnees-documents", keys: ["Settings.sheetIdentityTitle"] },
    { anchor: "reglage-adresse", keys: ["Settings.sheetAddressTitle", "Settings.documentDetailsHint"] },
    { anchor: "reglage-activite", keys: ["SettingsPattern.company.activityTitle", "SettingsPattern.company.activityHint"] },
    { anchor: "tva", keys: ["Settings.vatCardTitle"] },
    { anchor: "tva-debits", keys: ["Settings.vatOnDebitsTitle"] },
  ),
  companyMentions: fixed({ anchor: "informations-professionnel", keys: ["Settings.professionalMentionsTitle"] }, { anchor: "logo", keys: ["Settings.logoTitle"] }),
  team: fixed({ anchor: "invite-title", keys: ["Team.inviteTitle"] }, { anchor: "visibility-title", keys: ["Team.visibilityTitle"] }),
  profile: fixed(
    { anchor: "profile-names-title", keys: ["Profile.namesTitle"] },
    { anchor: "profile-signature-title", keys: ["MySignature.profileTitle"] },
    { anchor: "profile-security-title", keys: ["Profile.securityTitle"] },
    { anchor: "profile-calendar-title", keys: ["Calendar.title"] },
  ),
  notifications: fixed({ anchor: "notification-types-title", keys: ["Notifications.settings.typesTitle"] }, { anchor: "push-title", keys: ["SettingsPattern.notifications.thisPhone"] }),
  eventTypes: fixed({ anchor: "types-title", keys: ["EventTypes.title"] }, { anchor: "termes-title", keys: ["ClientTerms.title"] }),
  pipeline: fixed({ anchor: "stages-title", keys: ["Pipeline.settings.title"] }, { anchor: "contact-title", keys: ["ContactForm.settings.title"] }),
  guestOptions: fixed({ anchor: "regimes-title", keys: ["Guests.options.title"] }, { anchor: "repas-title", keys: ["Guests.mealTypes.title"] }),
  taskCategories: fixed(
    { anchor: "task-categories-title", keys: ["SettingsPattern.tasks.categoriesTitle"] },
    { anchor: "task-priority-title", keys: ["TaskCategories.priorityTitle"] },
    { anchor: "reglage-soonDays", keys: ["SettingsPattern.tasks.soonTitle", "SettingsPattern.tasks.soonHint"] },
  ),
  dayChecklists: fixed({ anchor: "reglage-dayOfLeadDays", keys: ["DayChecklists.lead.label", "DayChecklists.lead.hint"] }),
  // Les postes de départ viennent du module Évènements ; sans lui, la répartition garde son écran à elle.
  budget: fixed({ anchor: "postes-title", keys: ["Events.defaultVendorSlotsTitle"], when: (f) => f.events }, { anchor: "repartition-title", keys: ["Budget.settingsTitle"], when: (f) => f.events }),
  vendorDocuments: fixed({ anchor: "alert-days-title", keys: ["VendorDocumentSettings.alertTitle"] }, { anchor: "kinds-title", keys: ["VendorDocumentSettings.kindsTitle"] }),
  quoteSettings: fixed(
    { anchor: "quote-settings-numbering", keys: ["Quotes.settingsNumberingTitle"] },
    { anchor: "quote-settings-delays", keys: ["Quotes.settingsDelaysTitle"] },
    { anchor: "quote-settings-terms", keys: ["Quotes.settingsTermsTitle"] },
    { anchor: "quote-settings-professional", keys: ["Quotes.settingsProfessionalTitle"] },
    { anchor: "payment-methods-title", keys: ["Quotes.paymentMethodsTitle"] },
  ),
  quoteDocuments: fixed({ anchor: "documents-logo-title", keys: ["Documents.logoTitle"] }, { anchor: "documents-details-title", keys: ["Documents.detailsTitle"] }, { anchor: "documents-preview-title", keys: ["Documents.previewTitle"] }),
  followUp: fixed({ anchor: "prospect-follow-ups-title", keys: ["FollowUpSettings.title"] }, { anchor: "brochure-title", keys: ["FollowUpSettings.brochureTitle"] }),
  paymentReminders: fixed(
    { anchor: "expiry-reminder-days", keys: ["ReminderSettings.expiryDays", "ReminderSettings.expiryHint"] },
    { anchor: "payment-reminder-days", keys: ["ReminderSettings.paymentDays", "ReminderSettings.paymentHint"] },
    { anchor: "consumer-rate", keys: ["ReminderSettings.consumerRate"] },
  ),
  // Les règles du radar, chacune à sa ligne (`reglage-<règle>`, posé par le lot 74j).
  riskRadar: (sources) => [
    ...sources.riskRules.map((rule) => ({ anchor: `reglage-${rule}`, keys: [`RiskRadar.rules.${rule}.label`, `RiskRadar.rules.${rule}.description`] })),
    { anchor: "health-title", keys: ["RiskRadar.health.title"], when: (f: SettingsMenuFlags) => f.events },
  ],
  automations: (sources) => [
    { anchor: "default-send-time-title", keys: ["Automations.defaultTimeTitle"] },
    ...sources.automationKeys.map((key) => ({ anchor: `automatisme-${key}`, keys: [`Automations.keys.${key}.title`, `Automations.keys.${key}.description`] })),
  ],
  // Chaque e-mail automatique a sa page ; un e-mail d'un module non souscrit n'est pas proposé.
  emailTemplates: (sources) =>
    sources.emailGroups.flatMap((group) =>
      group.kinds.map((kind) => ({ href: `/parametres/emails/${kind}`, keys: [`EmailTemplates.kinds.${kind}.title`, `EmailTemplates.kinds.${kind}.description`], when: MODULE_FLAG[group.module] ?? (() => false) })),
    ),
  // Les modèles de messages de départ, par leur nom (le lot 73f en ajoute : ils entrent ici d'eux-mêmes).
  messageTemplates: (sources) => sources.starterMessages.map((template) => ({ text: template.name })),
};

export type SettingsLine = { text: string; words: string; href: string | null; anchor: string | null; when: ((flags: SettingsMenuFlags) => boolean) | null };
export type SettingsEntry = {
  key: string;
  // « rubric » : une rubrique des Paramètres ; « data » : une ligne de « Vos données » ; « import » : « Reprendre et importer ».
  kind: "rubric" | "data" | "import";
  title: string;
  hint: string;
  synonyms: string;
  lines: SettingsLine[];
};

type Messages = Record<string, unknown>;

function lookup(messages: Messages, path: string): string {
  let value: unknown = messages;
  for (const part of path.split(".")) {
    if (!value || typeof value !== "object") return "";
    value = (value as Record<string, unknown>)[part];
  }
  return typeof value === "string" ? value : "";
}

// Les phrases traduites portent parfois des variables (« {count} ») : elles ne se cherchent pas.
function plain(text: string): string {
  return text.replace(/\{[^}]*\}/g, " ").replace(/\s+/g, " ").trim();
}

export type SettingsSynonyms = { stopWords: readonly string[]; entries: Readonly<Record<string, readonly string[]>> };

const ALL_FLAGS: SettingsMenuFlags = { events: true, budget: true, quotes: true, vendors: true, guests: true, appointments: true, isOwner: true, selfService: true };

// Toutes les entrées de l'index, dans une langue (sans filtre de rôle ni de module).
export function buildSettingsEntries(messages: Messages, synonyms: SettingsSynonyms, sources: SettingsIndexSources): SettingsEntry[] {
  const menu = (key: string) => lookup(messages, `SettingsMenu.${key}`);
  const words = (key: string) => (synonyms.entries[key] ?? []).join(" · ");
  const rubrics = settingsMenu(ALL_FLAGS).flatMap((group) => group.items);
  const entries: SettingsEntry[] = rubrics.map((item) => ({
    key: item.key,
    kind: "rubric",
    title: menu(item.label),
    hint: menu(item.hint),
    synonyms: words(item.key),
    lines: (SETTINGS_LINES[item.key]?.(sources) ?? []).map((line) => {
      const texts = line.keys ? line.keys.map((key) => plain(lookup(messages, key))) : [line.text ?? ""];
      return { text: texts[0] ?? "", words: texts.join(" "), href: line.href ?? null, anchor: line.anchor ?? null, when: line.when ?? null };
    }).filter((line) => line.text.length > 0),
  }));
  for (const line of yourDataLines(ALL_FLAGS)) entries.push({ key: line.key, kind: "data", title: menu(line.label), hint: menu(line.hint), synonyms: words(line.key), lines: [] });
  entries.push({ key: "import", kind: "import", title: menu("importLink"), hint: menu("importTitle"), synonyms: words("import"), lines: [] });
  return entries.filter((entry) => entry.title.length > 0);
}

// La place d'une entrée pour une personne : son adresse, son chemin, « titulaire » ; null quand le menu ne
// la lui montre pas.
export type SettingsPlacement = { href: string; group: string | null; owner: boolean };

export function settingsPlacements(flags: SettingsMenuFlags): Map<string, SettingsPlacement> {
  const placements = new Map<string, SettingsPlacement>();
  for (const group of settingsMenu(flags)) for (const item of group.items) placements.set(`rubric:${item.key}`, { href: item.href, group: group.key, owner: item.owner });
  for (const line of yourDataLines(flags)) placements.set(`data:${line.key}`, { href: line.href, group: null, owner: line.owner });
  if (showsImport(flags)) placements.set("import:import", { href: IMPORT_PATH, group: null, owner: false });
  return placements;
}

// L'index : chaque champ découpé en mots repliés (sans accents ni majuscules), une fois.
type Field = { unique: Set<string>; text: string };
type IndexedLine = SettingsLine & { field: Field };
export type IndexedSettingsEntry = { entry: SettingsEntry; title: Field; titleWords: string[]; synonyms: Field; hint: Field; lines: IndexedLine[]; vocabulary: Map<string, string> };

function tokens(text: string): string[] {
  return foldSearchText(text)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 0);
}

function field(text: string): Field {
  const words = tokens(text);
  return { unique: new Set(words), text: ` ${words.join(" ")} ` };
}

// Les mots tels qu'écrits (accents gardés), pour proposer un mot voisin lisible.
function writtenWords(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const word of text.split(/[^\p{L}\p{N}]+/u)) {
    const folded = foldSearchText(word);
    if (folded.length >= 4 && !map.has(folded)) map.set(folded, word.toLowerCase());
  }
  return map;
}

export function indexSettingsEntries(entries: readonly SettingsEntry[]): IndexedSettingsEntry[] {
  return entries.map((entry) => ({
    entry,
    title: field(entry.title),
    titleWords: tokens(entry.title),
    synonyms: field(entry.synonyms),
    hint: field(entry.hint),
    lines: entry.lines.map((line) => ({ ...line, field: field(line.words) })),
    vocabulary: writtenWords(`${entry.title} ${entry.synonyms}`),
  }));
}

// Le poids d'un endroit : le nom de la rubrique, les mots de la planner, sa phrase, une ligne de l'écran.
const WEIGHT = { title: 6, synonyms: 5, hint: 3, line: 3 } as const;
const NEIGHBOR_FACTOR = 0.7;
// Au plus cinq réglages dans le groupe « Réglages » : il ne pousse rien d'autre, il se tient à lui-même.
export const SETTINGS_RESULTS = 5;

type Concept = ReturnType<typeof readQuery>[number];

// Un mot écrit par la planner vaut le début d'un mot ou l'inverse (« import », « importer ») ; un mot voisin,
// ajouté par la lecture de la phrase, ne vaut que pour un mot qui commence par lui : « placement » (voisin de
// « plan de table ») ne trouve pas « sur place ».
function has(target: Field, candidate: string, direct: boolean): boolean {
  if (candidate.includes(" ")) return target.text.includes(` ${candidate} `);
  for (const word of target.unique) if (direct ? sameWord(candidate, word) : word.length >= candidate.length && sameWord(candidate, word)) return true;
  return false;
}

// Les mots voisins ne comptent que dans le nom de la rubrique et les mots de la planner : dans une phrase ou
// une ligne d'écran, « retirer un accès » ne répond pas à « corbeille » (voisin de « retirer »).
function conceptIn(target: Field, concept: Concept, weight: number, neighbors = true): number {
  let best = 0;
  for (const word of concept.words) {
    if (!word.direct && !neighbors) continue;
    const score = weight * (word.direct ? 1 : NEIGHBOR_FACTOR);
    if (score > best && has(target, word.text, word.direct)) best = score;
  }
  return best;
}

export type SettingsHit = { entry: SettingsEntry; placement: SettingsPlacement; score: number; line: SettingsLine | null };
export type SettingsSearchResult = { understood: string[]; hits: SettingsHit[] };

// La lecture de la phrase : les petits mots de l'aide, plus ceux d'une demande de réglage (« modifier »,
// « changer »).
export function settingsLexicon(help: HelpLexicon, synonyms: SettingsSynonyms): HelpLexicon {
  return { stopWords: [...help.stopWords, ...synonyms.stopWords], synonyms: help.synonyms };
}

export function searchSettings(query: string, index: readonly IndexedSettingsEntry[], lexicon: HelpLexicon, flags: SettingsMenuFlags): SettingsSearchResult {
  const concepts = readQuery(query, lexicon);
  const understood = concepts.map((concept) => concept.label);
  if (concepts.length === 0) return { understood, hits: [] };
  const placements = settingsPlacements(flags);
  const stop = new Set(lexicon.stopWords.map((word) => foldSearchText(word)));
  const hits: SettingsHit[] = [];
  for (const indexed of index) {
    const placement = placements.get(`${indexed.entry.kind}:${indexed.entry.key}`);
    if (!placement) continue;
    const lines = indexed.lines.filter((line) => !line.when || line.when(flags));
    let total = 0;
    let covered = true;
    const lineHits = new Array<number>(lines.length).fill(0);
    for (const concept of concepts) {
      const inTitle = conceptIn(indexed.title, concept, WEIGHT.title);
      const lineScores = lines.map((line) => conceptIn(line.field, concept, WEIGHT.line, false));
      // La ligne qui répond dit ce que le nom de la rubrique ne dit pas.
      if (inTitle === 0)
        lineScores.forEach((score, position) => {
          if (score > 0) lineHits[position]! += 1;
        });
      const best = Math.max(inTitle, conceptIn(indexed.synonyms, concept, WEIGHT.synonyms), conceptIn(indexed.hint, concept, WEIGHT.hint, false), ...lineScores, 0);
      // Mode strict (HUB-12) : chaque idée de la phrase doit être dite par la rubrique.
      if (best === 0) {
        covered = false;
        break;
      }
      total += best;
    }
    if (!covered) continue;
    // La part du nom de la rubrique que la phrase couvre (« Corbeille » tout entier passe devant une rubrique
    // qui ne le dit qu'en passant).
    const titleWords = indexed.titleWords.filter((word) => !stop.has(word));
    const titleCovered = titleWords.filter((word) => concepts.some((concept) => concept.words.some((candidate) => !candidate.text.includes(" ") && sameWord(candidate.text, word)))).length;
    const score = total + (titleWords.length > 0 ? (4 * titleCovered) / titleWords.length : 0);
    // La ligne qui répond : celle qui dit le plus d'idées de la phrase que le nom ne dit pas ; aucune, la
    // rubrique s'ouvre en haut et sa phrase se lit sous son chemin.
    let line: SettingsLine | null = null;
    let lineBest = 0;
    lineHits.forEach((count, position) => {
      if (count > lineBest) {
        lineBest = count;
        line = lines[position]!;
      }
    });
    hits.push({ entry: indexed.entry, placement, score, line });
  }
  hits.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title));
  return { understood, hits: hits.slice(0, SETTINGS_RESULTS) };
}

// L'adresse d'un résultat : la ligne trouvée (son ancre, ou sa page), sinon la rubrique.
export function settingsHitHref(hit: SettingsHit): string {
  if (hit.line?.href) return hit.line.href;
  if (hit.line?.anchor) return `${hit.placement.href}#${hit.line.anchor}`;
  return hit.placement.href;
}

// Aucune réponse : les mots des réglages qui ressemblent à ceux de la phrase, à une faute de frappe près
// (« assurence » → « assurance »), parmi les rubriques que la personne voit. Trois au plus.
export function neighborWords(query: string, index: readonly IndexedSettingsEntry[], lexicon: HelpLexicon, flags: SettingsMenuFlags): string[] {
  const concepts = readQuery(query, lexicon);
  const placements = settingsPlacements(flags);
  const found: string[] = [];
  for (const concept of concepts) {
    const written = concept.words.find((word) => word.direct)?.text ?? "";
    if (written.length < 5 || written.includes(" ")) continue;
    for (const indexed of index) {
      if (!placements.has(`${indexed.entry.kind}:${indexed.entry.key}`)) continue;
      for (const [folded, word] of indexed.vocabulary) {
        if (folded !== written && !sameWord(written, folded) && wordsMatch(written, folded) && !found.includes(word)) found.push(word);
      }
    }
  }
  return found.slice(0, 3);
}
