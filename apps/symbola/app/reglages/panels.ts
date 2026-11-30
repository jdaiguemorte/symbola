// Lot 63c (UX-09, UX-13 ; ADR 0107, maquette M8) — les réglages d'un écran s'ouvrent dans le panneau
// latéral, sans quitter l'écran : la navigation vers /reglages/<écran> est interceptée (app/@panel) ;
// ouverte directement (nouvel onglet, rechargement), l'adresse mène à la rubrique entière.
//
// Lot 74l (G14, C-11, P-12, P-22 ; page 33 des maquettes du lot 68) : plus de roue « Réglages » dans les
// en-têtes. Le menu « ⋯ » d'un écran a une section « Réglages · pour toute l'agence » ; chaque ligne nomme
// ce qu'elle règle et sa portée, et ouvre le panneau de CET écran (« Réglages de « Tâches » ») sur la
// rubrique choisie. Le panneau ne montre que les rubriques de l'écran (« Pour cet écran ») : jamais une
// rubrique voisine. « Voir dans les Paramètres » ouvre la rubrique entière avec « ‹ Retour à <écran> ».
//
// L'adresse ne porte que des clés : l'écran, la rubrique, et pour une fiche l'identifiant du mariage (un
// UUID, jamais un nom). Une clé inconnue, une rubrique d'un autre écran ou un mariage mal formé répondent
// comme une page inexistante.

// Les rubriques que ce panneau sait montrer, avec leur adresse dans les Paramètres (settings-menu.ts, même
// clé ; settings-menu.test.ts vérifie l'accord). « owner » : rubrique réservée à la titulaire.
export const PANEL_RUBRICS = {
  taskCategories: { href: "/events/parametres/taches" },
  retroplanning: { href: "/events/modeles" },
  eventTypes: { href: "/events/parametres/types" },
  sourcesReasons: { href: "/events/parametres/sources" },
  pipeline: { href: "/events/parametres/etapes", owner: true },
  budget: { href: "/events/parametres" },
  program: { href: "/events/modeles-programme" },
  quoteSettings: { href: "/devis/parametres" },
  quoteDocuments: { href: "/devis/parametres/documents" },
  catalog: { href: "/devis/catalogue" },
  vendorTypes: { href: "/prestataires/parametres" },
  vendorTags: { href: "/prestataires/parametres/etiquettes" },
  vendorDocuments: { href: "/prestataires/parametres/pieces" },
  vendorTravel: { href: "/prestataires/parametres/trajet" },
} as const satisfies Record<string, { href: string; owner?: boolean }>;

export type PanelRubricKey = keyof typeof PANEL_RUBRICS;

// Les lignes du menu « ⋯ » (textes : `SettingsPanel.lines.<ligne>.{label,hint}`) et la rubrique qu'elles
// ouvrent.
export type SettingsLineKey = "tasks" | "retroplanning" | "events" | "budget" | "program" | "quotes" | "vendors";
const LINE_RUBRIC: Record<SettingsLineKey, PanelRubricKey> = {
  tasks: "taskCategories",
  retroplanning: "retroplanning",
  events: "eventTypes",
  budget: "budget",
  program: "program",
  quotes: "quoteSettings",
  vendors: "vendorTypes",
};

type Screen = {
  // Le nom de l'écran dans le titre du panneau (`SettingsPanel.screens.<text>`) et le « Retour » (`Common.settingsBack.<back>`).
  text: string;
  back: "tasks" | "events" | "event" | "quotes" | "payments" | "vendors";
  // L'onglet de la fiche, pour un écran d'un mariage (l'identifiant du mariage est alors obligatoire).
  eventTab?: "taches" | "budget" | "programme" | "devis";
  path?: string;
  rubrics: readonly PanelRubricKey[];
  lines: readonly SettingsLineKey[];
};

const QUOTE_RUBRICS = ["quoteSettings", "quoteDocuments", "catalog"] as const;
const TASK_RUBRICS = ["taskCategories", "retroplanning"] as const;

export const SETTINGS_SCREENS = {
  taches: { text: "tasks", back: "tasks", path: "/taches", rubrics: TASK_RUBRICS, lines: ["tasks", "retroplanning"] },
  evenements: { text: "events", back: "events", path: "/events", rubrics: ["eventTypes", "sourcesReasons", "pipeline"], lines: ["events"] },
  "mariage-taches": { text: "eventTasks", back: "event", eventTab: "taches", rubrics: ["retroplanning", "taskCategories"], lines: ["retroplanning", "tasks"] },
  "mariage-budget": { text: "eventBudget", back: "event", eventTab: "budget", rubrics: ["budget"], lines: ["budget"] },
  "mariage-programme": { text: "eventProgram", back: "event", eventTab: "programme", rubrics: ["program"], lines: ["program"] },
  "mariage-devis": { text: "eventQuotes", back: "event", eventTab: "devis", rubrics: QUOTE_RUBRICS, lines: ["quotes"] },
  devis: { text: "quotes", back: "quotes", path: "/devis", rubrics: QUOTE_RUBRICS, lines: ["quotes"] },
  encaissements: { text: "payments", back: "payments", path: "/devis/encaissements", rubrics: QUOTE_RUBRICS, lines: ["quotes"] },
  prestataires: { text: "vendors", back: "vendors", path: "/prestataires", rubrics: ["vendorTypes", "vendorTags", "vendorDocuments", "vendorTravel"], lines: ["vendors"] },
} as const satisfies Record<string, Screen>;

export type SettingsScreenKey = keyof typeof SETTINGS_SCREENS;
export type SettingsBackKey = Screen["back"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSettingsScreenKey(value: string): value is SettingsScreenKey {
  return Object.hasOwn(SETTINGS_SCREENS, value);
}

function screenOf(key: SettingsScreenKey): Screen {
  return SETTINGS_SCREENS[key];
}

export function isEventScreen(key: SettingsScreenKey): boolean {
  return screenOf(key).eventTab !== undefined;
}

// Les rubriques de l'écran, pour ce rôle : une rubrique de la titulaire reste hors du panneau de l'équipe,
// comme dans le menu des Paramètres.
export function screenRubrics(key: SettingsScreenKey, isOwner: boolean): PanelRubricKey[] {
  return screenOf(key).rubrics.filter((rubric) => isOwner || !("owner" in PANEL_RUBRICS[rubric]));
}

export function screenText(key: SettingsScreenKey): string {
  return screenOf(key).text;
}

export function screenBackKey(key: SettingsScreenKey): SettingsBackKey {
  return screenOf(key).back;
}

// L'adresse du panneau : l'écran, la rubrique ouverte, le mariage pour un écran de la fiche.
export function settingsPanelHref(screen: SettingsScreenKey, rubric?: PanelRubricKey, eventId?: string): string {
  const params = new URLSearchParams();
  if (rubric) params.set("rubrique", rubric);
  if (isEventScreen(screen) && eventId) params.set("mariage", eventId);
  const query = params.toString();
  return query ? `/reglages/${screen}?${query}` : `/reglages/${screen}`;
}

export type SettingsLine = { line: SettingsLineKey; rubric: PanelRubricKey; href: string };

// Les lignes de la section « Réglages » du menu « ⋯ » de l'écran ; une ligne dont la rubrique n'est pas
// à ce rôle disparaît.
export function screenSettingsLines(screen: SettingsScreenKey, input: { isOwner: boolean; eventId?: string }): SettingsLine[] {
  const rubrics = screenRubrics(screen, input.isOwner);
  return screenOf(screen)
    .lines.map((line) => ({ line, rubric: LINE_RUBRIC[line] }))
    .filter((entry) => rubrics.includes(entry.rubric))
    .map((entry) => ({ ...entry, href: settingsPanelHref(screen, entry.rubric, input.eventId) }));
}

export type SettingsPanelTarget = { screen: SettingsScreenKey; rubric: PanelRubricKey; rubrics: PanelRubricKey[]; eventId: string | null };

type Query = Record<string, string | string[] | undefined>;

function single(value: string | string[] | undefined): string | undefined | null {
  if (Array.isArray(value)) return null;
  return value;
}

// Lit l'adresse du panneau. null : la page n'existe pas (clé inconnue, rubrique d'un autre écran ou hors
// du rôle, mariage absent ou mal formé, mariage donné à un écran qui n'en a pas).
export function readSettingsPanel(key: string, query: Query, isOwner: boolean): SettingsPanelTarget | null {
  if (!isSettingsScreenKey(key)) return null;
  const rubrics = screenRubrics(key, isOwner);
  const rubric = single(query.rubrique);
  const eventId = single(query.mariage);
  if (rubric === null || eventId === null) return null;
  const chosen = rubric === undefined ? rubrics[0] : rubrics.find((entry) => entry === rubric);
  if (!chosen) return null;
  if (isEventScreen(key)) {
    if (!eventId || !UUID.test(eventId)) return null;
  } else if (eventId !== undefined) return null;
  return { screen: key, rubric: chosen, rubrics, eventId: eventId ?? null };
}

// « Voir dans les Paramètres » : la rubrique entière, avec le chemin de retour (clés seulement).
export function rubricWithReturnHref(target: SettingsPanelTarget, rubric: PanelRubricKey = target.rubric): string {
  const params = new URLSearchParams({ retour: target.screen });
  if (target.eventId) params.set("mariage", target.eventId);
  return `${PANEL_RUBRICS[rubric].href}?${params.toString()}`;
}

export type SettingsReturn = { screen: SettingsScreenKey; href: string; back: SettingsBackKey };

// Le « ‹ Retour à <écran> » d'une rubrique ouverte depuis un écran : l'écran d'où l'on vient, au même
// mariage. Un retour inconnu ou mal formé n'affiche rien.
export function readSettingsReturn(retour: string | null | undefined, mariage: string | null | undefined): SettingsReturn | null {
  if (!retour || !isSettingsScreenKey(retour)) return null;
  const screen = screenOf(retour);
  if (screen.eventTab) {
    if (!mariage || !UUID.test(mariage)) return null;
    return { screen: retour, href: `/events/${mariage}?onglet=${screen.eventTab}`, back: screen.back };
  }
  if (mariage) return null;
  return { screen: retour, href: screen.path!, back: screen.back };
}
