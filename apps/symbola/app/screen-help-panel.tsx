"use client";

// Lot 74e (HUB-11, HUB-12, UX-08, UX-14 ; spécification du lot 74, § 6.5 ; maquette 26 ; C-05, C-06) — les
// blocs du « ? » d'un écran ou d'une fenêtre, après « Revoir la visite » (posée par le panneau) : « Sur cet
// écran » (« Pour commencer » à l'écran vide, « Sur ce formulaire » pour une fenêtre), les questions qui
// s'ouvrent en place (une à la fois), « Une autre question ? » qui cherche dans le centre d'aide (74f) et
// rend la réponse dans le panneau, sans quitter l'écran, puis les liens. Ce composant et ses textes ne sont
// chargés qu'à l'ouverture du panneau (consigne NFR-02 du 28/11) : la page n'en porte rien.
import Link from "next/link";
import { useEffect, useId, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { searchHelpAction } from "./aide/actions";
import { loadScreenHelpAction, type ScreenPanelLabels, type ScreenPanelResponse } from "./screen-help-actions";
import { panelBlocks, sentences, type ScreenPanelKind } from "@/lib/help/screen-panel";
import { HELP_SEARCH_MIN_LENGTH, type HelpSearchResult } from "@/lib/help/search";

// Une lecture par écran et par forme, gardée le temps de la page.
const cache = new Map<string, Promise<ScreenPanelResponse | null>>();

function loadPanel(helpKey: string, kind: ScreenPanelKind): Promise<ScreenPanelResponse | null> {
  const cacheKey = `${helpKey}:${kind}`;
  let found = cache.get(cacheKey);
  if (!found) {
    found = loadScreenHelpAction(helpKey, kind).catch(() => {
      cache.delete(cacheKey);
      return null;
    });
    cache.set(cacheKey, found);
  }
  return found;
}

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in values ? String(values[name]) : match));
}

export function ScreenHelpPanel({
  helpKey,
  kind,
  fallbackBody,
  extra,
  hasTour,
}: {
  helpKey: string | undefined;
  kind: ScreenPanelKind;
  // Le texte déclaré par l'écran : montré le temps de la lecture, et pour un écran sans article.
  fallbackBody: string;
  // L'action propre à l'écran (le mariage d'exemple d'« Évènements »), dans le bloc 2.
  extra?: ReactNode;
  hasTour: boolean;
}) {
  const [response, setResponse] = useState<ScreenPanelResponse | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    if (!helpKey) {
      setResponse(null);
      return;
    }
    void loadPanel(helpKey, kind).then((loaded) => {
      if (live) setResponse(loaded);
    });
    return () => {
      live = false;
    };
  }, [helpKey, kind]);

  const fallbackLines = sentences(fallbackBody).slice(0, 4);
  if (response === undefined) {
    return (
      <div className="help-panel-blocks" aria-busy="true">
        <PanelLines lines={fallbackLines} />
        {extra ? <div className="help-drawer-extra">{extra}</div> : null}
      </div>
    );
  }
  // Hors session (ou sans réponse) : le texte de l'écran seul.
  if (response === null) {
    return (
      <div className="help-panel-blocks">
        <PanelLines lines={fallbackLines} />
        {extra ? <div className="help-drawer-extra">{extra}</div> : null}
      </div>
    );
  }

  const { labels, data } = response;
  // Un écran sans article propre : ce qu'il dit de lui, la recherche et le centre d'aide.
  const panel = data ?? { kind, lines: fallbackLines, start: [], questions: [], article: null, tutorial: null };
  const blocks = panelBlocks(panel, { hasTour });
  return (
    <div className="help-panel-blocks">
      {blocks.map((block) => {
        switch (block) {
          case "tour":
            return null;
          case "lines":
            return (
              <PanelSection key={block} title={labels[panel.kind === "empty" ? "start" : panel.kind === "dialog" ? "onDialog" : "onScreen"]}>
                <PanelLines lines={panel.lines} />
                {panel.start.length > 0 ? (
                  <ul className="help-panel-start">
                    {panel.start.map((link) => (
                      <li key={link.href}>
                        <Link href={link.href}>{link.label}</Link>
                        {link.minutes ? <span className="meta">{fill(labels.minutes, { minutes: link.minutes })}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {extra ? <div className="help-drawer-extra">{extra}</div> : null}
              </PanelSection>
            );
          case "questions":
            return (
              <PanelSection key={block} title={labels[panel.kind === "dialog" ? "fields" : "faq"]}>
                <Questions items={panel.questions} />
                {panel.kind === "dialog" ? <p className="meta help-panel-kept">{labels.dialogKept}</p> : null}
              </PanelSection>
            );
          case "search":
            return <PanelSearch key={block} labels={labels} />;
          case "links":
            return (
              <PanelSection key={block} title={labels.links}>
                <ul className="help-panel-links">
                  {panel.article ? (
                    <li>
                      <Link href={panel.article.href}>{fill(labels.article, { title: panel.article.title })}</Link>
                      <span className="meta">{fill(labels.articleMeta, { minutes: panel.article.minutes })}</span>
                    </li>
                  ) : null}
                  {panel.tutorial ? (
                    <li>
                      <Link href={panel.tutorial.href}>{fill(labels.tutorial, { title: panel.tutorial.title })}</Link>
                      <span className="meta">{fill(labels.minutes, { minutes: panel.tutorial.minutes })}</span>
                    </li>
                  ) : null}
                </ul>
              </PanelSection>
            );
        }
      })}
      {/* Sans le bloc « lines » (aucune ligne), l'action propre de l'écran reste proposée. */}
      {extra && !blocks.includes("lines") ? <div className="help-drawer-extra">{extra}</div> : null}
      {!data ? (
        <p className="help-panel-center">
          <Link href="/aide">{labels.searchCenter}</Link>
        </p>
      ) : null}
    </div>
  );
}

function PanelSection({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className="help-panel-section" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {children}
    </section>
  );
}

function PanelLines({ lines }: { lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <ul className="help-panel-lines">
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

// Les questions s'ouvrent en place, une seule à la fois.
function Questions({ items }: { items: { q: string; a: string }[] }) {
  const [opened, setOpened] = useState<number | null>(null);
  const baseId = useId();
  return (
    <ul className="help-panel-faq">
      {items.map((item, index) => {
        const answerId = `${baseId}-${index}`;
        const isOpen = opened === index;
        return (
          <li key={item.q}>
            <button type="button" className="help-panel-question" aria-expanded={isOpen} aria-controls={answerId} onClick={() => setOpened(isOpen ? null : index)}>
              {item.q}
            </button>
            <p id={answerId} className="help-panel-answer" hidden={!isOpen}>
              {item.a}
            </p>
          </li>
        );
      })}
    </ul>
  );
}

// « Une autre question ? » : la recherche du centre d'aide (74f), sa meilleure réponse lisible dans le panneau.
function PanelSearch({ labels }: { labels: ScreenPanelLabels }) {
  const titleId = useId();
  const hintId = useId();
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState<{ query: string; result: HelpSearchResult } | null>(null);
  const [tooShort, setTooShort] = useState(false);
  const [pending, startSearch] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = query.trim();
    if (term.length < HELP_SEARCH_MIN_LENGTH) {
      setTooShort(true);
      setAsked(null);
      return;
    }
    setTooShort(false);
    startSearch(async () => {
      const result = await searchHelpAction(term);
      setAsked({ query: term, result });
    });
  };

  const best = asked?.result.best ?? null;
  return (
    <section className="help-panel-section" aria-labelledby={titleId}>
      <h3 id={titleId}>{labels.searchTitle}</h3>
      <form role="search" aria-labelledby={titleId} onSubmit={submit} className="help-panel-search-form">
        <label>
          {labels.searchLabel}
          <input type="search" name="q" value={query} onChange={(event) => setQuery(event.target.value)} aria-describedby={hintId} autoComplete="off" />
        </label>
        <p id={hintId} className="meta">
          {labels.searchHint}
        </p>
        <button type="submit" className="button-secondary" disabled={pending}>
          {labels.searchSubmit}
        </button>
      </form>
      <div className="help-panel-answers" aria-live="polite">
        {pending ? <p className="meta">{labels.searchPending}</p> : null}
        {!pending && tooShort ? <p className="meta">{labels.searchShort}</p> : null}
        {!pending && asked && !best ? <p>{fill(labels.searchNone, { query: asked.query })}</p> : null}
        {!pending && asked && best ? (
          <>
            <article className="help-panel-best" aria-label={labels.searchBest}>
              <p className="meta">{labels.searchBest}</p>
              <h4>{best.title}</h4>
              {best.steps.length > 0 ? (
                <ol>
                  {best.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              ) : (
                <p>{sentences(best.body).slice(0, 3).join(" ")}</p>
              )}
              <p className="help-panel-best-links">
                {best.screenHref ? <Link href={best.screenHref}>{labels.searchOpenScreen}</Link> : null}
                <Link href={`/aide/ecrans/${best.key}`}>{labels.searchReadArticle}</Link>
              </p>
            </article>
            {asked.result.others.length > 0 ? (
              <>
                <p className="meta">{labels.searchOthers}</p>
                <ul className="help-panel-others">
                  {asked.result.others.slice(0, 3).map((article) => (
                    <li key={article.key}>
                      <Link href={`/aide/ecrans/${article.key}`}>{article.title}</Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        ) : null}
      </div>
    </section>
  );
}
