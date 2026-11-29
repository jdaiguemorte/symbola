import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { appDatabase } from "@symbola/db/client";
import { formatCalendarDate, formatDateTime, type Locale } from "@symbola/i18n";
import { ScreenHelp } from "@/app/screen-help";
import { listPrivacyPurges, type PrivacyPurgeView } from "@/modules/hub/service";
import { requireOwner } from "@/lib/guards";
import { listPurgeCandidates, type PurgeCandidate } from "@/lib/privacy/purge";
import { PurgeForm } from "./purge-form";
import { PrivacyTabs } from "../privacy-tabs";

// RGPD-05 — purge mensuelle : liste des personnes et documents dont la durée
// de conservation est échue (réglages RGPD de l'organisation), à valider ;
// historique des purges. Titulaire seulement.
export default async function PurgePage() {
  const auth = await requireOwner();
  const t = await getTranslations("Privacy");
  const tHelp = await getTranslations("Help");
  if (!auth) {
    return (
      <main>
        <h1>{t("purgeTitle")}</h1>
        <p>{t("ownerOnly")}</p>
      </main>
    );
  }
  const locale = (await getLocale()) as Locale;
  const candidates: PurgeCandidate[] = await listPurgeCandidates(auth.user.organizationId);
  const db = appDatabase();
  const purges: PrivacyPurgeView[] = await listPrivacyPurges(db, auth.user.organizationId);
  // Une ligne exclue revient chaque mois, avec son dernier motif.
  const previousReasons = new Map<string, string>();
  for (const purge of [...purges].reverse()) {
    for (const line of purge.lines) {
      if (line.outcome === "excluded" && line.exclusionReason) previousReasons.set(line.key, line.exclusionReason);
    }
  }

  return (
    <main>
      <h1>{t("purgeTitle")}</h1>
      {/* Lot 18 (RGPD-07, décision A) : onglets de Données personnelles. */}
      <PrivacyTabs />
      <ScreenHelp helpKey="privacyPurge" title={tHelp("privacyPurge.title")} body={tHelp("privacyPurge.body")} />
      <p>{t("purgeIntro")}</p>
      {candidates.length === 0 ? (
        <p>{t("purgeNothing")}</p>
      ) : (
        <PurgeForm
          lines={candidates.map((candidate) => ({
            key: candidate.key,
            rule: candidate.rule,
            label: candidate.eventDate ? `${candidate.label} (${formatCalendarDate(candidate.eventDate, locale)})` : candidate.label,
            dueOn: formatCalendarDate(candidate.dueOn, locale),
            previousReason: previousReasons.get(candidate.key) ?? null,
          }))}
        />
      )}
      <section aria-labelledby="purge-history">
        <h2 id="purge-history">{t("purgeHistoryTitle")}</h2>
        {purges.length === 0 ? <p>{t("purgeHistoryEmpty")}</p> : null}
        <ul>
          {purges.map((purge) => (
            <li key={purge.id}>
              <Link href={`/rgpd/purge/${purge.id}`}>
                {t("purgeSummary", {
                  date: formatDateTime(purge.createdAt, locale),
                  purged: purge.lines.filter((line) => line.outcome === "purged").length,
                  excluded: purge.lines.filter((line) => line.outcome === "excluded").length,
                })}
              </Link>{" "}
              <small>({t(`purgeStatus.${purge.status}`)})</small>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
