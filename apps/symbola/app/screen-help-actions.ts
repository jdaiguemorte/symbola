"use server";

// Lot 74e (HUB-11, UX-08 ; spécification du lot 74, § 6.5 ; consigne NFR-02 du 28/11) — le contenu du « ? »
// d'un écran ou d'une fenêtre ne voyage pas avec chaque page : il est lu à l'ouverture du panneau, pour la
// session, le public et les modules de la personne (un écran d'un module non souscrit ne rend rien, ARC-06).
import { getMessages } from "next-intl/server";
import { getAuthContext } from "@/lib/auth-context";
import { loadHelpViewer } from "@/lib/help/help-center";
import { screenPanelFor, type TutorialTitles } from "@/lib/help/screen-panel-loader";
import type { ScreenHelpMessage, ScreenPanelData } from "@/lib/help/screen-panel";

export type ScreenPanelLabels = Record<
  | "loading"
  | "onScreen"
  | "start"
  | "onDialog"
  | "faq"
  | "fields"
  | "searchTitle"
  | "searchLabel"
  | "searchHint"
  | "searchSubmit"
  | "searchPending"
  | "searchShort"
  | "searchNone"
  | "searchBest"
  | "searchOthers"
  | "searchOpenScreen"
  | "searchReadArticle"
  | "searchCenter"
  | "links"
  | "article"
  | "articleMeta"
  | "tutorial"
  | "minutes"
  | "dialogKept",
  string
>;

export type ScreenPanelResponse = { labels: ScreenPanelLabels; data: ScreenPanelData | null };

type Messages = {
  Help?: Record<string, ScreenHelpMessage>;
  HelpCenter?: { items?: Record<string, { title?: string }> };
  ScreenHelpPanel: ScreenPanelLabels;
};

export async function loadScreenHelpAction(key: unknown, kind: unknown): Promise<ScreenPanelResponse | null> {
  const auth = await getAuthContext();
  if (auth.status !== "authenticated") return null;
  const messages = (await getMessages()) as unknown as Messages;
  const tutorialTitles: TutorialTitles = Object.fromEntries(Object.entries(messages.HelpCenter?.items ?? {}).map(([name, item]) => [name, item.title ?? ""]));
  const viewer = await loadHelpViewer(auth.user);
  return { labels: messages.ScreenHelpPanel, data: screenPanelFor(viewer, key, kind, messages.Help ?? {}, tutorialTitles) };
}
