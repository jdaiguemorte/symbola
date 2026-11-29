// Lot 10 (AIDE-08) — écrans de l'équipe trouvables par la recherche, avec
// leur article d'aide (« Help.<clé> ») : chercher « TVA » ou « modèle » mène à
// l'écran qui en parle. Un écran d'un module non souscrit n'est pas proposé.
import type { HelpModule } from "@/lib/help/catalog";

export type ScreenEntry = { path: string; module: HelpModule; label: string; help: string; ownerOnly?: boolean };

// label : clé dans « Home » ; help : clé dans « Help ».
// Lot 74k (HUB-12, § 6.10) : les écrans des Paramètres et de « Vos données » ne sont plus ici : la recherche des
// réglages les trouve, sous leur nom d'aujourd'hui, avec leur contenu et les mots de la planner
// (lib/search/settings-index.ts), dans le groupe « Réglages ».
export const SCREENS: ScreenEntry[] = [
  { path: "/", module: "hub", label: "agenda", help: "home" },
  { path: "/events", module: "events", label: "events", help: "eventsList" },
  { path: "/taches", module: "events", label: "tasks", help: "allTasks" },
  { path: "/devis", module: "quotes", label: "navQuotesGroup", help: "allQuotes" },
  { path: "/devis/encaissements", module: "quotes", label: "quotePayments", help: "quotesPayments" },
  { path: "/prestataires", module: "vendors", label: "vendorBook", help: "vendorBook" },
  // Lot 46 : rendez-vous.
  { path: "/rendez-vous", module: "appointments", label: "appointments", help: "appointmentsList" },
  { path: "/devis/e-reporting", module: "quotes", label: "eReporting", help: "quotesEReporting" },
  // Lot 71b (HUB-14) : « Reprendre un mariage en cours », trouvé par la recherche.
  { path: "/reprise", module: "events", label: "takeover", help: "takeover" },
  { path: "/rgpd/recherche", module: "hub", label: "privacySearch", help: "privacySearch", ownerOnly: true },
];
