// Lot 10 (AIDE-08) — recherche globale de l'équipe, prête à afficher : données
// de l'organisation (via le hub et les services des modules) puis aide et
// écrans (textes traduits). Partagée par la page /recherche et la réponse JSON
// de la recherche instantanée.
import { getLocale, getTranslations } from "next-intl/server";
import { formatCalendarDate, parisToday, type Locale } from "@symbola/i18n";
import { foldSearchText, searchWords } from "@symbola/db/search";
import { globalSearch } from "@/modules/hub/service";
import { loadSettingsFlags } from "@/app/settings-flags";
import { TUTORIALS, tutorialHref } from "@/lib/help/catalog";
import { articleHref } from "@/lib/help/articles";
import { searchHelpCenter } from "@/lib/help/help-center";
import { SCREENS } from "./screens";
import { searchSettingsFor } from "./settings-search";
import { settingsHitHref } from "./settings-index";
import { STATUS_LABEL_KEYS } from "@/app/events/event-status";
import { dayDistance, dayPhrase } from "./search-day";
import type { EventStatus } from "@/modules/events/service";

const QUOTE_STATUS_KEYS: Record<string, string> = {
  draft: "statusDraft",
  sent: "statusSent",
  signed: "statusSigned",
  declined: "statusDeclined",
  expired: "statusExpired",
};

// Lot 70e (HUB-12 ; M9) : l'ordre des groupes, chacun compté à l'écran : tâches, évènements, contacts,
// prestataires, devis et factures, aide.
// Au plus trois articles de l'aide dans le groupe « Aide », après les tutoriels et les écrans.
const HELP_ARTICLES_IN_SEARCH = 3;

// Lot 74k (HUB-12, § 6.10) : le groupe « Réglages », en dernier. Il ne prend la place de rien : les fiches, l'aide
// et les écrans gardent leur ordre et leur nombre, et les actions de ⌘K passent avant lui (search-box.tsx) ; sur
// une page des Paramètres, la boîte de recherche le met en tête (maquette 32).
export type SearchGroupKey = "tasks" | "events" | "contacts" | "vendors" | "documents" | "help" | "settings";
// `line` : pour un réglage, la ligne de l'écran qui répond (ou la phrase de la rubrique).
export type SearchItem = { title: string; detail: string; href: string; line?: string };
export type SearchGroup = { key: SearchGroupKey; label: string; items: SearchItem[] };
// La réponse entière : les groupes, ce que la phrase a laissé (« Compris : … ») et, sans aucun résultat, les mots
// voisins des réglages (« Essayez : … »).
export type SearchAnswer = { groups: SearchGroup[]; understood: string[]; neighbors: string[] };

// Lot 52 (EVT-06, D2) : scope, les évènements visibles de la personne (null : tous) ; un résultat
// rattaché à un évènement hors de vue n'est pas montré.
export async function runSearch(input: { organizationId: string; role: string; term: string; scope?: Set<string> | null }): Promise<SearchGroup[]> {
  return (await runSearchAnswer(input)).groups;
}

export async function runSearchAnswer(input: { organizationId: string; role: string; term: string; scope?: Set<string> | null }): Promise<SearchAnswer> {
  const words = searchWords(input.term);
  if (words.length === 0) return { groups: [], understood: [], neighbors: [] };
  const t = await getTranslations("Search");
  const tHome = await getTranslations("Home");
  const tHelp = await getTranslations("Help");
  const tHelpCenter = await getTranslations("HelpCenter");
  const tEvents = await getTranslations("Events");
  const tQuotes = await getTranslations("Quotes");
  const tMenu = await getTranslations("SettingsMenu");
  const tSettingsSearch = await getTranslations("SettingsSearch");
  const locale = (await getLocale()) as Locale;

  // Lot 74k : les modules et le rôle, lus comme pour le menu des Paramètres (mêmes rubriques visibles).
  const flags = await loadSettingsFlags(input.organizationId, input.role);
  const { events, budget, quotes, vendors, appointments } = flags;
  const modules = { events, budget, quotes, vendors, appointments };
  const raw = await globalSearch({ organizationId: input.organizationId, term: input.term, modules: { events: modules.events, quotes: modules.quotes, vendors: modules.vendors } });
  const visible = (eventId: string | null | undefined) => !input.scope || !eventId || input.scope.has(eventId);
  const found = {
    ...raw,
    events: raw.events.filter((event) => visible(event.id)),
    quotes: raw.quotes.filter((quote) => visible(quote.eventId)),
    invoices: raw.invoices.filter((invoice) => visible(invoice.eventId)),
    tasks: raw.tasks.filter((task) => visible(task.eventId)),
    vendors: raw.vendors.filter((vendor) => visible(vendor.eventId)),
  };
  const names = (eventId: string) => found.eventNames[eventId] || t("noClientName");

  const today = parisToday();
  // « dans 6 jours », « demain », « il y a 3 jours » : où l'on en est, pour dire où mène un résultat.
  const when = (date: string): string => {
    const phrase = dayPhrase(dayDistance(today, date));
    if (phrase.kind === "today") return t("dayToday");
    if (phrase.kind === "tomorrow") return t("dayTomorrow");
    if (phrase.kind === "yesterday") return t("dayYesterday");
    return phrase.kind === "future" ? t("dayFuture", { days: phrase.days }) : t("dayPast", { days: phrase.days });
  };

  const groups: SearchGroup[] = [
    {
      key: "tasks",
      label: t("groupTasks"),
      items: found.tasks.map((task) => ({
        title: task.label,
        detail: [task.eventNames || t("noClientName"), t("taskDue", { when: when(task.dueDate) })].join(" · "),
        href: `/events/${task.eventId}?onglet=taches&tache=${task.id}`,
      })),
    },
    {
      key: "events",
      label: t("groupEvents"),
      items: found.events.map((event) => ({
        title: event.names || t("noClientName"),
        detail: [event.eventDate ? when(event.eventDate) : t("noDate"), event.venueName, tEvents(STATUS_LABEL_KEYS[event.status as EventStatus] ?? "statusOption")]
          .filter(Boolean)
          .join(" · "),
        href: `/events/${event.id}`,
      })),
    },
    // Lot 36a (CRM-03) : les contacts de l'organisation, après leurs évènements (un nom de client
    // ouvre d'abord l'évènement, AIDE-08).
    {
      key: "contacts",
      label: t("groupContacts"),
      items: found.contacts.map((contact) => ({ title: contact.displayName, detail: [contact.email, contact.city].filter(Boolean).join(" · "), href: `/contacts/${contact.id}` })),
    },
    // Lot 70e : les prestataires du carnet, puis les postes de budget de chaque évènement (un prestataire
    // consulté ou retenu), ne se mêlent plus aux tâches.
    {
      key: "vendors",
      label: t("groupVendors"),
      items: [
        ...found.book.map((vendor) => ({
          title: vendor.name,
          detail: [t("vendorBookDetail"), vendor.typeLabel, vendor.city].filter(Boolean).join(" · "),
          href: `/prestataires/${vendor.id}`,
        })),
        ...found.vendors.map((vendor) => ({
          title: vendor.vendorName ? t("vendorTitle", { vendor: vendor.vendorName, slot: vendor.label }) : vendor.label,
          detail: vendor.eventNames || t("noClientName"),
          href: `/events/${vendor.eventId}?onglet=budget&poste=${vendor.id}`,
        })),
      ],
    },
    {
      key: "documents",
      label: t("groupDocuments"),
      items: [
        ...found.quotes.map((quote) => ({ title: t("quoteTitle", { number: quote.number, names: names(quote.eventId) }), detail: tQuotes(QUOTE_STATUS_KEYS[quote.status] ?? "statusDraft"), href: `/devis/${quote.id}` })),
        ...found.invoices.map((invoice) => ({
          title: t("invoiceTitle", { number: invoice.number, names: names(invoice.eventId) }),
          detail: t("invoiceIssued", { date: formatCalendarDate(invoice.issuedOn, locale) }),
          href: `/devis/factures/${invoice.id}`,
        })),
      ],
    },
  ];

  // Aide et écrans : tutoriels puis écrans (avec leur article d'aide).
  const available = (module: string) => module === "hub" || modules[module as keyof typeof modules];
  const matches = (text: string) => {
    const folded = foldSearchText(text);
    return words.every((word) => folded.includes(word));
  };
  const help: SearchItem[] = [];
  for (const tutorial of TUTORIALS) {
    if (!available(tutorial.module)) continue;
    const title = tHelpCenter(`items.${tutorial.key}.title`);
    const description = tHelpCenter(`items.${tutorial.key}.description`);
    if (matches(`${title} ${description}`)) help.push({ title, detail: t("tutorialDetail", { minutes: tutorial.minutes }), href: tutorialHref(tutorial.key) });
  }
  for (const screen of SCREENS) {
    if (!available(screen.module) || (screen.ownerOnly && input.role !== "owner")) continue;
    const label = tHome(screen.label);
    const title = tHelp(`${screen.help}.title`);
    const body = tHelp(`${screen.help}.body`);
    if (matches(`${label} ${title} ${body}`)) help.push({ title: label, detail: t("screenDetail"), href: screen.path });
  }
  // Lot 74f (HUB-12 ; § 6.6) : puis les articles de l'aide, par le moteur du centre d'aide (mots voisins
  // compris), pour les modules et le rôle de la personne. Ici en lecture stricte (chaque mot de la phrase dit,
  // sans faute tolérée) et après les écrans : une recherche sans résultat le reste, et les écrans et actions
  // gardent leur place (correctif du 28/11 : « Reprendre un mariage », « Zélie »).
  const answer = await searchHelpCenter(
    { audience: "team", isOwner: input.role === "owner", modules: { hub: true, ...modules, guests: false, floorplans: false } },
    input.term,
    { strict: true },
  );
  const listed = new Set(help.map((item) => item.href));
  for (const article of [answer.best, ...answer.others].slice(0, HELP_ARTICLES_IN_SEARCH)) {
    const href = article ? articleHref(article) : null;
    if (article && href && !listed.has(href)) help.push({ title: article.title, detail: t("articleDetail"), href });
  }
  groups.push({ key: "help", label: t("groupHelp"), items: help.slice(0, 8) });

  // Lot 74k (HUB-12, C-74, M9) : les réglages, chacun avec son chemin (« Paramètres › Budget et prestataires »)
  // et la ligne qui répond ; « titulaire » pour l'équipe sur ce que seule la titulaire change.
  const settings = await searchSettingsFor(input.term, flags);
  groups.push({
    key: "settings",
    label: t("groupSettings"),
    items: settings.hits.map((hit) => {
      const path = hit.placement.group ? t("settingsPath", { group: tMenu(`groups.${hit.placement.group}.label`) }) : t("yourDataPath");
      return {
        title: hit.entry.title,
        detail: hit.placement.owner && !flags.isOwner ? `${path} · ${tSettingsSearch("ownerTag")}` : path,
        line: hit.line?.text ?? hit.entry.hint,
        href: settingsHitHref(hit),
      };
    }),
  });

  const shown = groups.filter((group) => group.items.length > 0);
  return { groups: shown, understood: shown.length > 0 ? settings.understood : [], neighbors: shown.length === 0 ? settings.neighbors : [] };
}
