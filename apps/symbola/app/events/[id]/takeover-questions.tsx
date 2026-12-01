"use client";

// Lot 78c (EVT-02, UX-01, UX-06 ; recette du 01/12, R04 ; ADR 0127) — « À compléter après la reprise », une
// question à la fois : la carte dit ce qui manque, en une phrase, et propose ses réponses en grands boutons,
// l'une sous l'autre, avec leur touche (A, B, C). « Non » écarte le point pour de bon ; « Plus tard » passe à
// la suivante pendant la visite (rien n'est écrit) ; un contrat signé, une heure de fin et un nombre
// d'invités s'enregistrent sur place ; une réponse qui demande un autre écran y mène. Après la dernière
// question, ce qui a été fait, écarté ou laissé pour plus tard. « Voir toute la liste » montre les six points.
// Les textes arrivent traduits du serveur (takeover-checklist.tsx).
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { ErrorNotice } from "@/app/ui/notices";
import {
  dismissTakeoverPointAction,
  markTakeoverContractSignedAction,
  saveTakeoverEndTimeAction,
  saveTakeoverGuestsAction,
  type TakeoverQuestionState,
} from "./takeover-question-actions";

export type QuestionAnswer =
  | { kind: "link"; label: string; href: string }
  | { kind: "next"; label: string; to: string }
  | { kind: "dismiss"; label: string; point: string; candidateId?: string }
  | { kind: "signed"; label: string; candidateId: string }
  | { kind: "later"; label: string };

export type QuestionField = { kind: "endTime"; itemId: string; label: string; defaultValue: string } | { kind: "guests"; label: string };

export type TakeoverQuestion = {
  id: string;
  // Une question de suite (« partir d'un rétroplanning type ? ») n'est posée que par sa question mère.
  follow?: boolean;
  // Le nom court du récapitulatif (« Le nombre d'invités », « Contrat de Fleurs & Co »).
  short: string;
  title: string;
  body: string;
  field?: QuestionField;
  answers: QuestionAnswer[];
};

export type TakeoverQuestionTexts = {
  progress: string;
  seeList: string;
  backToQuestions: string;
  save: string;
  saving: string;
  // « C'est noté. 1 point reste à compléter. » ; {count} remplacé ici.
  recapLaterOne: string;
  recapLaterOther: string;
  recapLaterBody: string;
  recapAnswered: string;
  outcome: { done: string; dismissed: string; later: string };
  keyHint: string;
};

const KEYS = ["A", "B", "C", "D"] as const;

type Outcome = "done" | "dismissed" | "later";

function progressText(template: string, n: number, total: number): string {
  return template.replace("{n}", String(n)).replace("{total}", String(total));
}

export function TakeoverQuestions({ eventId, questions, texts, list }: { eventId: string; questions: TakeoverQuestion[]; texts: TakeoverQuestionTexts; list: ReactNode }) {
  const [mode, setMode] = useState<"questions" | "list">("questions");
  // La visite : ce qui a été répondu (pour le récapitulatif) et ce qui est laissé pour plus tard.
  const [answered, setAnswered] = useState<{ id: string; short: string; outcome: Outcome }[]>([]);
  const [follow, setFollow] = useState<string | null>(null);
  const pending = useRef<{ id: string; short: string; outcome: Outcome } | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Les points (et non les questions) laissés pour plus tard : deux contrats font un point, comme l'en-tête.
  const laterCount = new Set(answered.filter((entry) => entry.outcome === "later").map((entry) => entry.id.split(":")[0])).size;
  const skipped = new Set(answered.filter((entry) => entry.outcome === "later").map((entry) => entry.id));
  const open = questions.filter((question) => !question.follow && !skipped.has(question.id));
  const current = follow ? (questions.find((question) => question.id === follow) ?? null) : (open[0] ?? null);
  const total = answered.length + questions.filter((question) => !question.follow && !answered.some((entry) => entry.id === question.id)).length;
  const position = Math.min(answered.length + 1, Math.max(total, 1));

  // Une réponse enregistrée : le point quitte la liste du serveur ; la visite le garde pour le récapitulatif.
  const [error, setError] = useState<string | null>(null);
  const settle = (state: TakeoverQuestionState) => {
    setError(state.error ?? null);
    if (state.ok && pending.current) {
      const entry = pending.current;
      pending.current = null;
      setAnswered((previous) => [...previous.filter((item) => item.id !== entry.id), entry]);
      setFollow(null);
    }
    return state;
  };
  const wrap = (action: (previous: TakeoverQuestionState, formData: FormData) => Promise<TakeoverQuestionState>) => async (previous: TakeoverQuestionState, formData: FormData) =>
    settle(await action(previous, formData));
  const [, dismiss, dismissing] = useActionState(wrap(dismissTakeoverPointAction), {});
  const [, sign, signing] = useActionState(wrap(markTakeoverContractSignedAction), {});
  const [, saveEnd, savingEnd] = useActionState(wrap(saveTakeoverEndTimeAction), {});
  const [, saveGuests, savingGuests] = useActionState(wrap(saveTakeoverGuestsAction), {});
  const busy = dismissing || signing || savingEnd || savingGuests;

  const currentId = current?.id ?? null;
  const firstRender = useRef(true);
  useEffect(() => {
    // Le focus suit la question (sauf à l'ouverture de la page) : un lecteur d'écran la lit d'abord.
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    titleRef.current?.focus();
  }, [currentId, mode]);

  const later = (question: TakeoverQuestion) => {
    const root = question.follow ? questions.find((entry) => entry.answers.some((answer) => answer.kind === "next" && answer.to === question.id)) : question;
    setAnswered((previous) => [...previous, { id: (root ?? question).id, short: (root ?? question).short, outcome: "later" }]);
    setFollow(null);
    setError(null);
  };

  const choose = (question: TakeoverQuestion, answer: QuestionAnswer, form: HTMLFormElement | null) => {
    if (busy) return;
    if (answer.kind === "later") return later(question);
    if (answer.kind === "next") {
      setError(null);
      return setFollow(answer.to);
    }
    if (answer.kind === "link") return;
    const root = question.follow ? questions.find((entry) => entry.answers.some((item) => item.kind === "next" && item.to === question.id)) : question;
    pending.current = { id: (root ?? question).id, short: (root ?? question).short, outcome: answer.kind === "dismiss" ? "dismissed" : "done" };
    form?.requestSubmit();
  };

  // Les touches A, B, C : seulement quand le focus est dans la carte et hors d'un champ.
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!current || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;
    const index = KEYS.indexOf(event.key.toUpperCase() as (typeof KEYS)[number]);
    if (index < 0 || !current.answers[index]) return;
    event.preventDefault();
    const button = cardRef.current?.querySelector<HTMLElement>(`[data-answer="${index}"]`);
    button?.click();
  };

  if (mode === "list") {
    return (
      <div className="takeover-questions-list">
        {list}
        {current ? (
          <p className="takeover-questions-switch">
            <button type="button" className="takeover-link-button" onClick={() => setMode("questions")}>
              {texts.backToQuestions}
            </button>
          </p>
        ) : null}
      </div>
    );
  }

  const fields = (extra: Record<string, string>) => (
    <>
      <input type="hidden" name="eventId" value={eventId} />
      {Object.entries(extra).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );

  return (
    <div className="takeover-questions" ref={cardRef} onKeyDown={onKeyDown}>
      <div className="takeover-questions-head">
        {current ? <p className="meta">{progressText(texts.progress, position, total)}</p> : null}
      </div>
      <progress className="takeover-questions-bar" aria-hidden="true" max={Math.max(total, 1)} value={current ? position - 1 : total} />
      {current ? (
        <div key={current.id} className="takeover-question" aria-live="polite">
          <h3 ref={titleRef} tabIndex={-1} className="takeover-question-title">
            {current.title}
          </h3>
          <p className="meta">{current.body}</p>
          {error ? <ErrorNotice>{error}</ErrorNotice> : null}
          {current.field ? (
            <form action={current.field.kind === "endTime" ? saveEnd : saveGuests} className="takeover-question-field" onSubmit={() => (pending.current = { id: current.id, short: current.short, outcome: "done" })}>
              {current.field.kind === "endTime" ? fields({ itemId: current.field.itemId }) : fields({})}
              <label>
                <span className="sr-only">{current.field.label}</span>
                {current.field.kind === "endTime" ? (
                  <input type="time" name="endTime" defaultValue={current.field.defaultValue} />
                ) : (
                  <input type="number" name="guests" min={1} max={100000} inputMode="numeric" />
                )}
              </label>
              <button type="submit" disabled={busy}>
                {busy ? texts.saving : texts.save}
              </button>
            </form>
          ) : null}
          <div className="takeover-answers" role="group" aria-label={current.title}>
            {current.answers.map((answer, index) => {
              const key = KEYS[index]!;
              const inner = (
                <>
                  <span className="takeover-answer-key" aria-hidden="true">
                    {key}
                  </span>
                  <span>{answer.label}</span>
                </>
              );
              if (answer.kind === "link") {
                return (
                  <Link key={index} href={answer.href} className="takeover-answer" data-answer={index} aria-keyshortcuts={key}>
                    {inner}
                  </Link>
                );
              }
              const form =
                answer.kind === "dismiss" ? (
                  <form action={dismiss} hidden id={`takeover-answer-${current.id}-${index}`}>
                    {fields({ point: answer.point, dismissed: "1", ...(answer.candidateId ? { candidateId: answer.candidateId } : {}) })}
                  </form>
                ) : answer.kind === "signed" ? (
                  <form action={sign} hidden id={`takeover-answer-${current.id}-${index}`}>
                    {fields({ candidateId: answer.candidateId })}
                  </form>
                ) : null;
              return (
                <span key={index}>
                  {form}
                  <button
                    type="button"
                    className="takeover-answer"
                    data-answer={index}
                    aria-keyshortcuts={key}
                    disabled={busy}
                    onClick={() => choose(current, answer, form ? (document.getElementById(`takeover-answer-${current.id}-${index}`) as HTMLFormElement | null) : null)}
                  >
                    {inner}
                  </button>
                </span>
              );
            })}
          </div>
          <p className="meta takeover-questions-hint">{texts.keyHint}</p>
        </div>
      ) : (
        <div className="takeover-question" aria-live="polite">
          <h3 ref={titleRef} tabIndex={-1} className="takeover-question-title">
            {(laterCount === 1 ? texts.recapLaterOne : texts.recapLaterOther).replace("{count}", String(laterCount))}
          </h3>
          <p className="meta">{texts.recapLaterBody}</p>
          <p className="meta">{texts.recapAnswered}</p>
          <ul className="takeover-recap">
            {answered.map((entry) => (
              <li key={entry.id}>
                {entry.short} — <strong>{texts.outcome[entry.outcome]}</strong>
              </li>
            ))}
          </ul>
          <button type="button" className="button-secondary" onClick={() => setAnswered((previous) => previous.filter((entry) => entry.outcome !== "later"))}>
            {texts.backToQuestions}
          </button>
        </div>
      )}
      <p className="takeover-questions-switch">
        <button type="button" className="takeover-link-button" onClick={() => setMode("list")}>
          {texts.seeList}
        </button>
      </p>
    </div>
  );
}
