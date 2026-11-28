// Lot 74e (HUB-11, ARC-06, SEC-13 ; spécification du lot 74, § 6.5) — le panneau d'un écran pour une
// personne : l'écran doit être l'un des siens (son public, un module souscrit, la titulaire pour les écrans
// qui lui sont réservés), sinon aucun panneau. Le tutoriel lié est celui de l'écran (déclaré, sinon celui qui
// s'ouvre à la même adresse), et seulement si son module est souscrit. Aucune donnée de l'organisation : des
// textes traduits seulement.
import { TUTORIALS, tutorialHref, type TutorialKey } from "./catalog";
import { helpScreenHref, screensFor, type HelpViewer } from "./screens";
import { buildScreenPanel, type PanelLink, type ScreenHelpMessage, type ScreenPanelData, type ScreenPanelKind } from "./screen-panel";

export type TutorialTitles = Partial<Record<TutorialKey, string>>;

export function isScreenPanelKind(value: unknown): value is ScreenPanelKind {
  return value === "screen" || value === "empty" || value === "dialog";
}

function linkedTutorial(viewer: HelpViewer, key: TutorialKey | undefined, path: string | null, titles: TutorialTitles): PanelLink | null {
  const found = TUTORIALS.find((tutorial) => (key ? tutorial.key === key : path !== null && tutorial.screen === path && tutorial.invite !== false));
  if (!found || !viewer.modules[found.module]) return null;
  const title = titles[found.key];
  return title ? { href: tutorialHref(found.key), title, minutes: found.minutes } : null;
}

export function screenPanelFor(
  viewer: HelpViewer,
  key: unknown,
  kind: unknown,
  help: Record<string, ScreenHelpMessage | undefined>,
  tutorialTitles: TutorialTitles,
): ScreenPanelData | null {
  if (typeof key !== "string" || !isScreenPanelKind(kind)) return null;
  const screen = screensFor(viewer).find((candidate) => candidate.key === key);
  const message = screen ? help[screen.key] : undefined;
  if (!screen || !message?.title) return null;
  return buildScreenPanel({
    key: screen.key,
    message,
    kind,
    articleHref: helpScreenHref(screen.key),
    tutorial: linkedTutorial(viewer, screen.tutorial, screen.path, tutorialTitles),
  });
}
