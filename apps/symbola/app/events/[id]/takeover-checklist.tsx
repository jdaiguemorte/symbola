// Lot 71f (EVT-02, UX-01, UX-06 ; spécification du lot 71, § 5.6 ; maquette 09 ; R9 ; C-24, C-55, C-56)
// — sur la Synthèse d'un mariage repris, « À compléter après la reprise » à la place de « Prochaine
// action » et du bandeau « Prochaine étape » : un point par ligne, son nombre, sa phrase et son bouton ;
// un point fait passe en bas, coché. Une fois tout fait, « Reprise complétée le … » reste sept jours.
// La marque de provenance et ce bloc ne sont jamais montrés aux mariés (le portail ne les lit pas).
import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { formatAmount, formatCalendarDate, type Locale } from "@symbola/i18n";
import { questionPoints, type ChecklistBlock, type ChecklistPoint } from "@/lib/takeover/checklist-rules";
import { TakeoverQuestions, type TakeoverQuestion } from "./takeover-questions";
import { TakeoverRestoreButton } from "./takeover-restore";

type Hrefs = { budget: string; tasksTakeover: string; tasksTemplate: string; program: string; clients: string; guests: string };

function pointActions(point: ChecklistPoint, hrefs: Hrefs): { key: string; href: string; primary: boolean }[] {
  switch (point.key) {
    case "amounts":
      return [{ key: "action", href: hrefs.budget, primary: true }];
    case "contracts":
      return [{ key: "action", href: hrefs.budget, primary: false }];
    case "tasks":
      return [
        { key: "action", href: hrefs.tasksTakeover, primary: false },
        { key: "actionTemplate", href: hrefs.tasksTemplate, primary: false },
      ];
    case "endTimes":
      return [{ key: "action", href: hrefs.program, primary: false }];
    case "clientLink":
      return [{ key: "action", href: hrefs.clients, primary: false }];
    case "guests":
      return [{ key: "action", href: hrefs.guests, primary: false }];
  }
}

// Lot 78c (R04 ; ADR 0127) : les questions d'un point ouvert, dans l'ordre des questions ; une par contrat et
// par moment sans heure de fin. Les textes partent traduits vers la carte (takeover-questions.tsx).
type Translate = Awaited<ReturnType<typeof getTranslations<"TakeoverSheet">>>;

function buildQuestions(points: readonly ChecklistPoint[], hrefs: Hrefs, names: string, t: Translate, locale: Locale): TakeoverQuestion[] {
  const q = (key: string, values?: Record<string, string | number>) => t(`questions.${key}` as Parameters<Translate>[0], values as never);
  const later = { kind: "later" as const, label: q("later") };
  const dontKnow = { kind: "later" as const, label: q("dontKnow") };
  return questionPoints(points).flatMap((point): TakeoverQuestion[] => {
    switch (point.key) {
      case "tasks":
        return [
          {
            id: "tasks",
            short: t("point.tasks.title"),
            title: q("tasks.title"),
            body: q("tasks.body"),
            answers: [{ kind: "link", label: q("tasks.yes"), href: hrefs.tasksTakeover }, { kind: "next", label: q("tasks.no"), to: "tasks-model" }, later],
          },
          {
            id: "tasks-model",
            follow: true,
            short: t("point.tasks.title"),
            title: q("tasksModel.title"),
            body: q("tasksModel.body"),
            answers: [{ kind: "link", label: q("tasksModel.yes"), href: hrefs.tasksTemplate }, { kind: "dismiss", label: q("tasksModel.no"), point: "tasks" }, later],
          },
        ];
      case "amounts":
        return [
          {
            id: "amounts",
            short: t("point.amounts.title", { count: point.count }),
            title: point.remainingCents !== null ? q("amounts.titleRemaining", { amount: formatAmount(point.remainingCents, locale) }) : q("amounts.title", { count: point.count }),
            body: q("amounts.body"),
            answers: [{ kind: "link", label: q("amounts.yes"), href: hrefs.budget }, { kind: "dismiss", label: q("amounts.no"), point: "amounts" }, later],
          },
        ];
      case "contracts":
        return point.contracts.map((vendor) => ({
          id: `contracts:${vendor.candidateId}`,
          short: q("contracts.short", { name: vendor.name }),
          title: q("contracts.title", { name: vendor.name }),
          body: q("contracts.body"),
          answers: [{ kind: "signed", label: q("contracts.yes"), candidateId: vendor.candidateId }, { kind: "dismiss", label: q("contracts.no"), point: "contracts", candidateId: vendor.candidateId }, later],
        }));
      case "endTimes":
        return point.items.map((item) => ({
          id: `endTimes:${item.id}`,
          short: q("endTimes.field", { label: item.label }),
          title: q("endTimes.title", { label: item.label, start: item.startTime.slice(0, 5) }),
          body: q("endTimes.body"),
          field: { kind: "endTime", itemId: item.id, label: q("endTimes.field", { label: item.label }), defaultValue: "" },
          answers: [dontKnow],
        }));
      case "guests":
        return [{ id: "guests", short: t("point.guests.title"), title: q("guests.title"), body: q("guests.body"), field: { kind: "guests", label: q("guests.field") }, answers: [dontKnow] }];
      case "clientLink":
        return [
          {
            id: "clientLink",
            short: t("point.clientLink.title"),
            title: q("clientLink.title", { names }),
            body: q("clientLink.body"),
            answers: [{ kind: "link", label: q("clientLink.yes"), href: hrefs.clients }, { kind: "dismiss", label: q("clientLink.no"), point: "clientLink" }, later],
          },
        ];
    }
  });
}

export async function TakeoverChecklist({
  block,
  hrefs,
  locale,
  reviewHref,
  review,
  eventId,
  names,
}: {
  block: Exclude<ChecklistBlock, { kind: "hidden" }>;
  hrefs: Hrefs;
  locale: Locale;
  reviewHref: string;
  review: boolean;
  eventId: string;
  names: string;
}) {
  const t = await getTranslations("TakeoverSheet");
  if (block.kind === "completed" && !review) {
    return (
      <section className="card takeover-completed" id="a-completer" aria-labelledby="takeover-checklist-title">
        <p>
          <CheckCircle2 size={18} aria-hidden="true" /> <strong id="takeover-checklist-title">{t("completed", { date: formatCalendarDate(block.completedOn, locale) })}</strong> {t("completedBody", { count: block.points.length })}{" "}
          <Link href={reviewHref} scroll={false}>
            {t("completedReview")}
          </Link>
        </p>
      </section>
    );
  }
  const done = block.points.filter((point) => point.done).length;
  const questions = block.kind === "open" ? buildQuestions(block.points, hrefs, names, t, locale) : [];
  const q = (key: string, values?: Record<string, string | number>) => t(`questions.${key}` as Parameters<Translate>[0], values as never);
  const list = (
    <ul className="takeover-points" aria-label={t("checklistLabel")}>
      {block.points.map((point) => {
        const title = t(`point.${point.key}.title`, { count: point.count });
        const body = point.dismissed
          ? t("pointDismissedBody")
          : point.done
          ? t(`point.${point.key}.bodyDone`)
          : point.key === "amounts" && point.remainingCents !== null
            ? t("point.amounts.bodyRemaining", { amount: formatAmount(point.remainingCents, locale) })
            : point.key === "contracts"
              ? t("point.contracts.body", { names: point.names.join(", ") })
              : t(`point.${point.key}.body`);
        return (
          <li key={point.key} className={point.done ? "takeover-point takeover-point-done" : "takeover-point"} data-point={point.key}>
            {point.done ? <CheckCircle2 size={18} aria-hidden="true" className="takeover-point-icon" /> : <Circle size={18} aria-hidden="true" className="takeover-point-icon" />}
            <div className="takeover-point-text">
              <strong>{title}</strong>
              {point.dismissed ? <span className="badge">{t("pointDismissed")}</span> : point.done ? <span className="badge badge-sauge">{t("pointDone")}</span> : null}
              <span className="meta">{body}</span>
            </div>
            {point.dismissed ? <TakeoverRestoreButton eventId={eventId} point={point.key} label={t("questions.restore")} title={title} /> : null}
            {point.done ? null : (
              <div className="row-wrap takeover-point-actions">
                {pointActions(point, hrefs).map((action) => (
                  <Link key={action.key} href={action.href} className={action.primary ? "button-link button-link-primary" : "button-link"}>
                    {t(`point.${point.key}.${action.key}`)}
                    <span className="sr-only"> — {title}</span>
                  </Link>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <section className="card takeover-checklist" id="a-completer" aria-labelledby="takeover-checklist-title" data-tour="event-overview">
      <div className="section-head">
        <h2 id="takeover-checklist-title">{t("checklistTitle")}</h2>
        <p className="meta" role="status">
          {t("checklistCount", { total: block.points.length, done })}
        </p>
      </div>
      {questions.length > 0 ? (
        <TakeoverQuestions
          eventId={eventId}
          questions={questions}
          list={list}
          texts={{
            progress: q("progress", { n: "{n}", total: "{total}" }),
            seeList: q("seeList"),
            backToQuestions: q("backToQuestions"),
            save: q("save"),
            saving: q("saving"),
            recapLaterOne: q("recapLaterOne", { count: "{count}" }),
            recapLaterOther: q("recapLaterOther", { count: "{count}" }),
            recapLaterBody: q("recapLaterBody"),
            recapAnswered: q("recapAnswered"),
            outcome: { done: q("outcome.done"), dismissed: q("outcome.dismissed"), later: q("outcome.later") },
            keyHint: q("keyHint"),
          }}
        />
      ) : (
        list
      )}
    </section>
  );
}
