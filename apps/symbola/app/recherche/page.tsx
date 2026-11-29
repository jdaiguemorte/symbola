// Lot 10 (AIDE-08) — page de résultats de la recherche globale ; fonctionne
// sans JavaScript (la boîte de recherche y envoie son formulaire). Lot 20
// (L20-HUB-27) : plus de second champ ici, la boîte du haut garde la recherche.
import { visibleEventScope } from "@/lib/event-visibility";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requirePlanner } from "@/lib/guards";
import { runSearch } from "@/lib/search/run-search";
import { ScreenHelp } from "@/app/screen-help";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const auth = await requirePlanner();
  const t = await getTranslations("Search");
  const tHelp = await getTranslations("Help");
  const term = ((await searchParams).q ?? "").trim().slice(0, 100);
  const groups = term.length >= 2 ? await runSearch({ organizationId: auth.user.organizationId, role: auth.user.role, scope: auth.user.role === "member" ? await visibleEventScope({ user: { id: auth.user.id, role: auth.user.role, organizationId: auth.user.organizationId } }) : null, term }) : [];

  return (
    <main>
      <h1>{term ? t("resultsFor", { term }) : t("title")}</h1>
      <ScreenHelp helpKey="search" title={tHelp("search.title")} body={tHelp("search.body")} />
      <p>{t("onlyYourOrganization")}</p>
      {term.length > 0 && term.length < 2 ? <p role="status">{t("tooShort")}</p> : null}
      {term.length >= 2 && groups.length === 0 ? (
        <>
          <p role="status">{t("noResults", { term })}</p>
          {/* Lot 74k (maquette 32) : sans résultat, la liste des rubriques des Paramètres. */}
          <p>
            {t("browseSettings")} <Link href="/parametres">{t("allSettings")}</Link>
          </p>
        </>
      ) : null}
      {groups.map((group) => (
        <section key={group.key} className="card" aria-labelledby={`search-${group.key}`}>
          <h2 id={`search-${group.key}`}>{t("groupCount", { label: group.label, count: group.items.length })}</h2>
          <ul className="item-list">
            {group.items.map((item) => (
              <li key={item.href + item.title}>
                <Link href={item.href}>
                  <strong>{item.title}</strong>
                </Link>
                <span>{item.detail}</span>
                {item.line ? <span>{item.line}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
