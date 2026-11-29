// Lot 74e (HUB-11, UX-08, UX-14 ; spécification du lot 74, § 6.5 ; maquette 26 ; C-05, C-06) — le contenu
// du « ? » d'un écran ou d'une fenêtre, construit des messages traduits « Help.<clé> » :
//
// 1. « Revoir la visite de cet écran », si l'écran en a une (une fenêtre n'en a jamais) ;
// 2. « Sur cet écran » (ou « Pour commencer » à l'écran vide, « Sur ce formulaire » pour une fenêtre), en
//    lignes courtes : `onScreen`, `start`, `onDialog`, sinon les premières phrases du texte de l'article ;
// 3. « Questions fréquentes » (`faq`), ou « Les champs » pour une fenêtre (`fields`) ;
// 4. « Une autre question ? », la recherche du centre d'aide (74f), toujours ;
// 5. « Liens » : l'article et le tutoriel lié, avec leur durée.
//
// Un bloc vide n'apparaît pas. Pur (ni base ni session) : l'action serveur qui l'appelle décide d'abord si la
// personne voit l'écran (public, module souscrit, titulaire ; ARC-06, SEC-13).

export type HelpQuestion = { q: string; a: string };
export type HelpStartLink = { label: string; href: string; minutes?: number };
export type HelpStart = { lead: string; links?: HelpStartLink[] };

export type ScreenHelpMessage = {
  title?: string;
  body?: string;
  onScreen?: string[];
  start?: HelpStart;
  onDialog?: string[];
  faq?: HelpQuestion[];
  fields?: HelpQuestion[];
};

export type ScreenPanelKind = "screen" | "empty" | "dialog";
export type PanelLink = { href: string; title: string; minutes: number };

export type ScreenPanelData = {
  key: string;
  title: string;
  kind: ScreenPanelKind;
  // Bloc 2 : son titre dit « Sur cet écran », « Pour commencer » ou « Sur ce formulaire ».
  lines: string[];
  start: HelpStartLink[];
  // Bloc 3 : « Questions fréquentes », ou « Les champs » pour une fenêtre.
  questions: HelpQuestion[];
  article: PanelLink | null;
  tutorial: PanelLink | null;
};

export type PanelBlock = "tour" | "lines" | "questions" | "search" | "links";

// Au plus cinq lignes dans « Sur cet écran » (maquette 26 : « trois à cinq lignes »).
export const PANEL_MAX_LINES = 5;
const FALLBACK_LINES = 4;
const WORDS_PER_MINUTE = 200;

// Les phrases d'un texte, entières : un point, un point d'exclamation ou d'interrogation suivi d'une espace
// et d'une majuscule (ou d'un guillemet) ferme une phrase ; « 7 points à traiter d'ici 14 jours » n'en coupe
// pas une au milieu.
export function sentences(text: string): string[] {
  return text
    .trim()
    .split(/(?<=[.!?])\s+(?=[«"A-ZÀ-ÖØ-Þ])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

// Les lignes de « Sur cet écran » : celles écrites pour l'écran, sinon les premières phrases de l'article.
export function screenLines(message: ScreenHelpMessage, kind: ScreenPanelKind): string[] {
  if (kind === "empty" && message.start?.lead) return [message.start.lead];
  if (kind === "dialog" && message.onDialog?.length) return message.onDialog.slice(0, PANEL_MAX_LINES);
  if (message.onScreen?.length) return message.onScreen.slice(0, PANEL_MAX_LINES);
  return sentences(message.body ?? "").slice(0, FALLBACK_LINES);
}

// Les questions de la fenêtre (une par champ difficile), sinon celles de l'écran.
export function panelQuestions(message: ScreenHelpMessage, kind: ScreenPanelKind): HelpQuestion[] {
  if (kind === "dialog" && message.fields?.length) return message.fields;
  return message.faq ?? [];
}

// La durée de lecture de l'article entier, en minutes (au moins une).
export function readingMinutes(message: ScreenHelpMessage): number {
  const text = [message.body ?? "", ...(message.faq ?? []).flatMap((item) => [item.q, item.a])].join(" ");
  const words = text.split(/\s+/u).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export function buildScreenPanel({
  key,
  message,
  kind,
  articleHref,
  tutorial,
}: {
  key: string;
  message: ScreenHelpMessage;
  kind: ScreenPanelKind;
  articleHref: string;
  tutorial: PanelLink | null;
}): ScreenPanelData {
  const title = message.title ?? "";
  return {
    key,
    title,
    kind,
    lines: screenLines(message, kind),
    start: kind === "empty" ? (message.start?.links ?? []) : [],
    questions: panelQuestions(message, kind),
    article: title ? { href: articleHref, title, minutes: readingMinutes(message) } : null,
    // Une fenêtre ne promet aucun tutoriel ni aucune visite (C-06).
    tutorial: kind === "dialog" ? null : tutorial,
  };
}

// Les blocs du panneau, dans l'ordre de la maquette ; un bloc vide n'apparaît pas.
export function panelBlocks(data: Pick<ScreenPanelData, "kind" | "lines" | "start" | "questions" | "article" | "tutorial">, { hasTour }: { hasTour: boolean }): PanelBlock[] {
  const blocks: PanelBlock[] = [];
  if (hasTour && data.kind !== "dialog") blocks.push("tour");
  if (data.lines.length > 0 || data.start.length > 0) blocks.push("lines");
  if (data.questions.length > 0) blocks.push("questions");
  blocks.push("search");
  if (data.article || data.tutorial) blocks.push("links");
  return blocks;
}
