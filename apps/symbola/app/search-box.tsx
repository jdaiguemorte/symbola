"use client";

// Lot 10 (AIDE-08) — boîte de recherche globale, en haut de chaque écran de
// l'équipe : résultats instantanés regroupés (liste déroulante accessible),
// ⌘K / Ctrl+K pour y aller, Entrée pour ouvrir, Échap pour fermer. Sans
// JavaScript, le formulaire mène à la page /recherche.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { SearchAnswer, SearchGroup } from "@/lib/search/run-search";
import { isSettingsPath } from "./settings-paths";

// Lot 39c (HUB-12 ; D12) — palette de commandes : ⌘K propose aussi des actions (créer, aller à…),
// filtrées par les modules souscrits (le gabarit ne passe que celles-là).
// Lot 70e (M9, A15 bis) — premier temps de la recherche typée : groupes comptés (« Tâches · 2 »), le
// premier résultat surligné et ouvert par Entrée, les actions après les résultats et seulement si elles
// répondent au texte, « Tous les résultats pour … » en dernière ligne ; sous 760 px de barre, le texte
// d'aide devient « Rechercher… ».
// Lot 70f (C-81 ; page 3 des maquettes du lot 68) — sur téléphone, la barre de 60 px ne montre qu'une loupe
// de 44 px : elle ouvre la même recherche en page entière (le champ reçoit le focus) ; « Fermer la
// recherche », ou Échap champ vide et liste fermée, la referme et rend le focus à la loupe. Ni « ⌘K » ni
// texte coupé sur téléphone.
// Lot 74k (HUB-12, § 6.10 ; maquette 32) — les réglages : leur groupe vient après les fiches, l'aide et les actions
// (rien n'est déplacé), en tête sur une page des Paramètres ; un réglage dit son chemin et la ligne qui répond,
// et s'ouvre à cette ligne ; une action de ⌘K qui mène au même écran passe avant lui et le remplace. « Compris : … »
// dit les mots gardés de la phrase ; sans résultat, « Aucun résultat » reste, suivi des mots voisins et de « Tous
// les paramètres ».
export type PaletteAction = { label: string; href: string };

function fold(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function matches(label: string, query: string): boolean {
  const words = fold(label).split(/[^a-z0-9]+/).filter(Boolean);
  return fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((part) => words.some((word) => word.startsWith(part)));
}

export function SearchBox({ actions = [] }: { actions?: PaletteAction[] }) {
  const t = useTranslations("Search");
  const tPalette = useTranslations("Palette");
  const router = useRouter();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // Lot 20 (L20-HUB-27) : sur la page de résultats, la boîte garde la recherche
  // faite ; la page n'a plus de second champ.
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [term, setTerm] = useState(() => (pathname === "/recherche" ? (searchParams.get("q") ?? "") : ""));
  const [groups, setGroups] = useState<SearchGroup[]>([]);
  const [understood, setUnderstood] = useState<string[]>([]);
  const [neighbors, setNeighbors] = useState<string[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  // Lot 70f : la recherche en page entière du téléphone.
  const [fullScreen, setFullScreen] = useState(false);
  const openerRef = useRef<HTMLButtonElement>(null);
  // Sous 760 px de barre (911 px d'écran à côté du menu latéral), le texte d'aide long passait sur trois lignes.
  const [compact, setCompact] = useState(false);
  // L16-SEC-02 (ADR 0044) : message traduit d'une recherche refusée (trop de requêtes).
  const [notice, setNotice] = useState<string | null>(null);

  const actionItems = term.trim().length >= 2 ? actions.filter((action) => matches(action.label, term.trim())).map((action) => ({ title: action.label, detail: tPalette("detail"), href: action.href })) : [];
  const actionHrefs = new Set(actionItems.map((action) => action.href));
  const settingsItems = (groups.find((group) => group.key === "settings")?.items ?? []).filter((item) => !actionHrefs.has(item.href.split("#")[0]!));
  const settingsGroup = settingsItems.length > 0 ? [{ key: "settings", label: t("groupSettings"), items: settingsItems }] : [];
  const actionGroup = actionItems.length > 0 ? [{ key: "actions", label: tPalette("group"), items: actionItems }] : [];
  const others = groups.filter((group) => group.key !== "settings");
  const shownGroups: { key: string; label: string; items: { title: string; detail: string; href: string; line?: string }[] }[] = isSettingsPath(pathname) ? [...settingsGroup, ...others, ...actionGroup] : [...others, ...actionGroup, ...settingsGroup];
  const trimmed = term.trim();
  const flat = [
    ...shownGroups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.key }))),
    // Dernière ligne : la page de tous les résultats.
    ...(shownGroups.length > 0 ? [{ title: t("allResults", { term: trimmed }), detail: "", href: `/recherche?q=${encodeURIComponent(trimmed)}`, group: "all" }] : []),
  ];

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const bar = inputRef.current?.closest(".app-topbar");
    if (!bar || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setCompact(bar.getBoundingClientRect().width < 760));
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const query = term.trim();
    if (query.length < 2) {
      setGroups([]);
      setUnderstood([]);
      setNeighbors([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/recherche/instantanee?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (response.status === 429) {
          setNotice(((await response.json()) as { error: string }).error);
          setOpen(document.activeElement === inputRef.current);
          return;
        }
        if (!response.ok) return;
        const body = (await response.json()) as Partial<SearchAnswer> & { groups: SearchGroup[] };
        setNotice(null);
        setGroups(body.groups);
        setUnderstood(body.understood ?? []);
        setNeighbors(body.neighbors ?? []);
        setActive(0);
        // La liste ne s'ouvre que si l'on est dans le champ (pas au chargement
        // de la page de résultats, qui reprend la recherche).
        setOpen(document.activeElement === inputRef.current);
      } catch {
        // Requête annulée (nouvelle frappe) ou réseau indisponible : on garde l'affichage.
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [term]);

  // La page entière se ferme à l'arrivée sur un résultat.
  useEffect(() => {
    setFullScreen(false);
  }, [pathname]);
  useEffect(() => {
    if (fullScreen) inputRef.current?.focus();
  }, [fullScreen]);

  // Un réglage s'ouvre à sa ligne : sur l'écran déjà ouvert, l'adresse change sans recharger la page, et l'écran
  // apprend ainsi qu'il doit montrer la ligne (setting-line-focus.tsx).
  function go(href: string) {
    setOpen(false);
    router.push(href);
    const [path, hash] = href.split("#");
    if (hash && path === pathname) setTimeout(() => window.dispatchEvent(new HashChangeEvent("hashchange")), 50);
  }

  // La liste reste ouverte quand le focus passe sur un de ses liens (mots voisins, « Tous les paramètres »).
  function closeUnlessInside(event: React.FocusEvent) {
    if (event.relatedTarget instanceof Node && formRef.current?.contains(event.relatedTarget)) return;
    setTimeout(() => setOpen(false), 150);
  }

  function closeFullScreen() {
    setFullScreen(false);
    setOpen(false);
    openerRef.current?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      // Une première fois la liste se ferme ; une seconde, la page entière du téléphone.
      if (fullScreen && !(open && term.trim().length >= 2)) closeFullScreen();
      setOpen(false);
      return;
    }
    if (!open || flat.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => (index + 1) % flat.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => (index <= 0 ? flat.length - 1 : index - 1));
    } else if (event.key === "Enter" && active >= 0 && flat[active]) {
      event.preventDefault();
      go(flat[active]!.href);
    }
  }

  const expanded = open && term.trim().length >= 2;
  let index = -1;

  return (
    <>
    <button ref={openerRef} type="button" className="search-box-open" aria-label={t("openFullScreen")} aria-expanded={fullScreen} onClick={() => setFullScreen(true)}>
      <Search size={22} aria-hidden="true" strokeWidth={1.75} />
    </button>
    <form ref={formRef} action="/recherche" role="search" aria-label={t("globalLabel")} className="search-box" data-full-screen={fullScreen ? "true" : undefined} data-tour="global-search" onSubmit={() => setOpen(false)}>
      {fullScreen ? (
        <button type="button" className="search-box-close" aria-label={t("closeFullScreen")} onClick={closeFullScreen}>
          <X size={22} aria-hidden="true" strokeWidth={1.75} />
        </button>
      ) : null}
      <label className="sr-only" htmlFor={`${listId}-input`}>
        {t("label")}
      </label>
      <input
        ref={inputRef}
        id={`${listId}-input`}
        type="search"
        name="q"
        autoComplete="off"
        placeholder={compact ? t("placeholderShort") : t("placeholder")}
        value={term}
        onChange={(event) => {
          setTerm(event.target.value);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={closeUnlessInside}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={expanded && !notice && shownGroups.length > 0}
        aria-controls={`${listId}-list`}
        aria-autocomplete="list"
        aria-activedescendant={expanded && active >= 0 && flat.length > 0 ? `${listId}-option-${active}` : undefined}
      />
      <kbd className="search-box-shortcut" aria-hidden="true">
        {t("shortcut")}
      </kbd>
      {expanded ? (
        <div className="search-box-results">
          {notice ? (
            <p role="status">{notice}</p>
          ) : shownGroups.length === 0 ? (
            <>
              <p role="status">{t("noResults", { term: term.trim() })}</p>
              {neighbors.length > 0 ? (
                <p className="search-box-neighbors">
                  {t("neighbors")}{" "}
                  {neighbors.map((word) => (
                    <button
                      key={word}
                      type="button"
                      className="button-link"
                      onBlur={closeUnlessInside}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        setTerm(word);
                        inputRef.current?.focus();
                      }}
                    >
                      {t("quoted", { word })}
                    </button>
                  ))}
                </p>
              ) : null}
              <p className="search-box-neighbors">
                {t("browseSettings")}{" "}
                <a
                  href="/parametres"
                  onBlur={closeUnlessInside}
                  onClick={(event) => {
                    event.preventDefault();
                    go("/parametres");
                  }}
                >
                  {t("allSettings")}
                </a>
              </p>
            </>
          ) : (
            <>
            {understood.length > 0 ? (
              <p className="search-box-understood">{t("understood", { words: understood.map((word) => t("quoted", { word })).join(", ") })}</p>
            ) : null}
            <ul id={`${listId}-list`} role="listbox" aria-label={t("label")}>
              {shownGroups.map((group) => (
                <li key={group.key} role="presentation">
                  <p className="search-box-group" aria-hidden="true">
                    {t("groupCount", { label: group.label, count: group.items.length })}
                  </p>
                  <ul role="group" aria-label={group.label}>
                    {group.items.map((item) => {
                      index += 1;
                      const current = index;
                      return (
                        <li
                          key={`${item.href}-${item.title}`}
                          id={`${listId}-option-${current}`}
                          role="option"
                          aria-selected={current === active}
                          className="search-box-option"
                          onMouseDown={(event) => {
                            event.preventDefault();
                            go(item.href);
                          }}
                        >
                          <strong>{item.title}</strong>
                          <span>{item.detail}</span>
                          {item.line ? <span className="search-box-line">{item.line}</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
              <li role="presentation">
                <ul role="group" aria-label={t("seeAll")}>
                  <li
                    id={`${listId}-option-${flat.length - 1}`}
                    role="option"
                    aria-selected={flat.length - 1 === active}
                    className="search-box-option search-box-all"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      go(flat[flat.length - 1]!.href);
                    }}
                  >
                    <strong>{t("allResults", { term: trimmed })}</strong>
                  </li>
                </ul>
              </li>
            </ul>
            </>
          )}
          <p className="search-box-hint">{t("hint")}</p>
        </div>
      ) : null}
    </form>
    </>
  );
}
