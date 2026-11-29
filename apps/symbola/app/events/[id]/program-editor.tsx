"use client";

// Lot 62c (UX-13, UX-05 ; décision D1) — le programme en liste éditable : rien ne part au serveur à la sortie
// d'un champ ; les moments modifiés et ajoutés attendent dans la barre du bas, qui dit leur nombre, et un seul
// « Enregistrer le programme » les écrit ensemble (une transaction). « Annuler les modifications » rend le
// programme enregistré.
//
// Lot 72g (CHR-06, UX-05, UX-07, UX-13 ; C-30, D5, R11, R12, R15, J8 ; page 17 des maquettes du lot 68) :
// - en tête, « Ajouter un moment », « Partager… » et le menu « ⋯ » du programme (program-menu.tsx) ;
// - une journée par temps fort, « Veille · vendredi 11 juin 2027 · 2 moments », finie par son propre
//   « Ajouter un moment à la veille », qui ouvre la nouvelle ligne à cet endroit ;
// - une ligne, une cible : son titre ouvre la ligne en place, une seule à la fois ; le reste (« Modifier »,
//   « Dupliquer », « Retirer ») est dans son menu « ⋯ ». « Retirer » est immédiat, avec « Annuler » dix
//   secondes (message de retour du lot 70b), ligne enregistrée ou pas encore ;
// - les heures dans le champ d'heure de Symbola (« 17 h 30 », pas « 05:30 PM ») ; un doublon possible ou
//   un chevauchement se disent « À vérifier : » sous la ligne ouverte, sans bloquer ;
// - sur téléphone, la ligne ouverte prend l'écran, « ← Programme » la referme.
// Les textes du lot 72g arrivent en propriétés (espace « ProgramTab », gardé côté serveur : NFR-02).
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { EventVendorSlot, ProgramItem } from "@/modules/events/service";
import { clock, durationText, endTimeAfter, minutesBetween, programSpans, type SpanWords } from "@/lib/program-spans";
import { formatClock, formatClockRange } from "@/lib/clock-input";
import { programLineChecks } from "@/lib/program-checks";
import { FreeTextNotice } from "@/app/ui/free-text-notice";
import { LineMenu } from "@/app/ui/line-menu";
import { DurationField, TimeField } from "@/app/ui/time-field";
import { useFeedback } from "@/app/ui/feedback";
import { removeProgramMomentAction, restoreProgramMomentAction, saveProgramAction, type ProgramSaveInput } from "./program-actions";
import { ProgramMenu, type ProgramMenuProps } from "./program-menu";

export type MomentChoice = { id: string; label: string };
// Une journée : un temps fort (ou les moments sans temps fort), ses textes composés par le serveur.
export type ProgramGroup = {
  id: string | null;
  name: string;
  heading: string;
  tableLabel: string;
  addLabel: string;
  shiftOption: string;
  shiftSubmit: string;
  items: ProgramItem[];
};

export type ProgramWords = {
  heading: string;
  summary: string;
  add: string;
  colHours: string;
  colMoment: string;
  point: string;
  lineMenu: string;
  lineEdit: string;
  lineDuplicate: string;
  lineRemove: string;
  lineRemoved: string;
  lineRestored: string;
  undo: string;
  back: string;
  checkDuplicate: string;
  checkOverlap: string;
  checkSee: string;
  timeInvalid: string;
  durationInvalid: string;
};

// « {label} » remplacé : les gabarits viennent du serveur, sans pluriel.
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => values[key] ?? whole);
}

type Draft = {
  startTime: string;
  endTime: string;
  // Lot 30b (CHR-06, D7) : la durée et l'heure de fin se calculent l'une l'autre.
  durationMinutes: string;
  label: string;
  location: string;
  internalNote: string;
  responsible: string;
  vendorSlotIds: string[];
  freeParticipants: string;
  // Lot 51 (EVT-04 ; D1) : le temps fort du moment (son jour) ; vide, le jour de l'évènement.
  keyMomentId: string;
  // Lot 63b (CHR-08 ; Q44) : caché des mariés (leur espace, le programme partagé, le PDF « mariés »).
  hiddenFromClients: boolean;
};

const EMPTY_DRAFT: Draft = { startTime: "", endTime: "", durationMinutes: "", label: "", location: "", internalNote: "", responsible: "", vendorSlotIds: [], freeParticipants: "", keyMomentId: "", hiddenFromClients: false };
const TEXT_FIELDS = ["startTime", "endTime", "durationMinutes", "label", "location", "internalNote", "responsible", "freeParticipants", "keyMomentId"] as const;

function draftOf(item: ProgramItem): Draft {
  return {
    startTime: item.startTime,
    endTime: item.endTime ?? "",
    durationMinutes: item.endTime ? String(minutesBetween(item.startTime, item.endTime)) : "",
    label: item.label,
    location: item.location ?? "",
    internalNote: item.internalNote ?? "",
    responsible: item.responsible ?? "",
    vendorSlotIds: item.participants.flatMap((participant) => (participant.vendorSlotId ? [participant.vendorSlotId] : [])),
    freeParticipants: item.participants
      .filter((participant) => participant.vendorSlotId === null)
      .map((participant) => participant.label)
      .join(", "),
    keyMomentId: item.keyMomentId ?? "",
    hiddenFromClients: item.hiddenFromClients,
  };
}

function sameDraft(a: Draft, b: Draft): boolean {
  return TEXT_FIELDS.every((field) => a[field] === b[field]) && a.hiddenFromClients === b.hiddenFromClients && a.vendorSlotIds.length === b.vendorSlotIds.length && a.vendorSlotIds.every((id) => b.vendorSlotIds.includes(id));
}

const validDuration = (value: string) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 1440;
const VALID_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function lineOf(draft: Draft): ProgramSaveInput["updates"][number]["item"] {
  return {
    startTime: draft.startTime,
    endTime: draft.endTime,
    durationMinutes: validDuration(draft.durationMinutes) ? Number(draft.durationMinutes) : null,
    label: draft.label,
    location: draft.location,
    internalNote: draft.internalNote,
    responsible: draft.responsible,
    vendorSlotIds: draft.vendorSlotIds,
    freeParticipants: draft.freeParticipants.split(","),
    keyMomentId: draft.keyMomentId === "" ? null : draft.keyMomentId,
    hiddenFromClients: draft.hiddenFromClients,
  };
}

type Row = { key: string; item: ProgramItem | null; draft: Draft; state: "saved" | "changed" | "new" };
type Addition = { key: string; draft: Draft; group: string | null };

function LineFields({
  draft,
  setDraft,
  vendorSlots,
  moments,
  words,
  spanWords,
}: {
  draft: Draft;
  setDraft: (draft: Draft) => void;
  vendorSlots: EventVendorSlot[];
  moments: MomentChoice[];
  words: ProgramWords;
  spanWords: SpanWords;
}) {
  const t = useTranslations("Events");
  const set = (field: (typeof TEXT_FIELDS)[number]) => (event: { target: { value: string } }) => setDraft({ ...draft, [field]: event.target.value });
  // Lot 30b (CHR-06, D7) : le début garde la durée ; la fin donne la durée ; la durée donne la fin.
  const setStart = (startTime: string) => {
    if (VALID_TIME.test(startTime) && validDuration(draft.durationMinutes)) setDraft({ ...draft, startTime, endTime: endTimeAfter(startTime, Number(draft.durationMinutes)) });
    else setDraft({ ...draft, startTime });
  };
  const setEnd = (endTime: string) => {
    const durationMinutes = VALID_TIME.test(endTime) && VALID_TIME.test(draft.startTime) ? String(minutesBetween(draft.startTime, endTime)) : endTime ? draft.durationMinutes : "";
    setDraft({ ...draft, endTime, durationMinutes });
  };
  const setDuration = (durationMinutes: string) => {
    if (!durationMinutes) setDraft({ ...draft, durationMinutes, endTime: "" });
    else if (VALID_TIME.test(draft.startTime) && validDuration(durationMinutes)) setDraft({ ...draft, durationMinutes, endTime: endTimeAfter(draft.startTime, Number(durationMinutes)) });
    else setDraft({ ...draft, durationMinutes });
  };

  return (
    <>
      <div className="field-row">
        <TimeField label={t("programColStart")} required className="field-fit" inputClassName="field-time" value={draft.startTime} onChange={setStart} invalidMessage={words.timeInvalid} />
        <TimeField label={t("programColEnd")} className="field-fit" inputClassName="field-time" value={draft.endTime} onChange={setEnd} invalidMessage={words.timeInvalid} />
        <DurationField label={t("programFieldDuration")} className="field-fit" inputClassName="field-time" minutes={draft.durationMinutes} onChange={setDuration} format={(minutes) => durationText(minutes, spanWords)} invalidMessage={words.durationInvalid} />
        <label className="program-field-wide">
          {words.colMoment}
          <input type="text" required maxLength={300} value={draft.label} onChange={set("label")} />
        </label>
        <label>
          {t("programLocation")}
          <input type="text" maxLength={300} list="event-place-options" value={draft.location} onChange={set("location")} />
        </label>
      </div>
      <div className="field-row">
        {moments.length > 1 ? (
          <label>
            {t("programKeyMoment")}
            <select value={draft.keyMomentId} onChange={(event) => setDraft({ ...draft, keyMomentId: event.target.value })}>
              {draft.keyMomentId === "" ? <option value="">{t("programKeyMomentDefault")}</option> : null}
              {moments.map((moment) => (
                <option key={moment.id} value={moment.id}>
                  {moment.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label>
          {t("programResponsible")}
          <input type="text" maxLength={120} list="program-responsible-options" value={draft.responsible} onChange={set("responsible")} />
        </label>
        <label>
          {t("programFreeParticipants")}
          <input type="text" value={draft.freeParticipants} onChange={set("freeParticipants")} />
        </label>
      </div>
      {vendorSlots.length > 0 ? (
        <fieldset className="program-slots">
          <legend>{t("programVendorParticipants")}</legend>
          <div className="program-slot-choices">
            {vendorSlots.map((slot) => (
              <label key={slot.id}>
                <input
                  type="checkbox"
                  checked={draft.vendorSlotIds.includes(slot.id)}
                  onChange={(event) => setDraft({ ...draft, vendorSlotIds: event.target.checked ? [...draft.vendorSlotIds, slot.id] : draft.vendorSlotIds.filter((id) => id !== slot.id) })}
                />
                {slot.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <label className="program-hidden-field">
        <input type="checkbox" checked={draft.hiddenFromClients} onChange={(event) => setDraft({ ...draft, hiddenFromClients: event.target.checked })} />
        {t("programHiddenFromClients")}
        <span className="meta">{t("programHiddenFromClientsHint")}</span>
      </label>
      <label className="program-note-field">
        {t("programInternalNote")}
        <span className="meta">{t("programInternalNoteHint")}</span>
        <textarea name="internalNote" rows={2} maxLength={4000} value={draft.internalNote} onChange={set("internalNote")} />
      </label>
      <FreeTextNotice />
    </>
  );
}

export function ProgramEditor({
  eventId,
  groups,
  mainGroupId,
  vendorSlots,
  moments,
  words,
  share,
  menu,
  notices,
  awaitEnds = null,
}: {
  eventId: string;
  groups: ProgramGroup[];
  // La journée de l'évènement : « Ajouter un moment » en tête y ajoute.
  mainGroupId: string | null;
  vendorSlots: EventVendorSlot[];
  moments: MomentChoice[];
  words: ProgramWords;
  // « Partager… » (la fenêtre du lot 71e) et le menu « ⋯ », composés par le serveur.
  share: ReactNode;
  menu: Omit<ProgramMenuProps, "eventId" | "days">;
  // Ce qui se lit entre l'en-tête et les journées (« À vérifier : », contrôles du lieu, décalage proposé).
  notices?: ReactNode;
  // Lot 71e (D5, R12) : un programme repris ne déduit aucune fin : un moment sans fin la dit « non
  // renseignée », « ponctuel » ou « repère » (textes venus du serveur, NFR-02) ; null : règle du lot 30b.
  awaitEnds?: { endMissing: string; point: string; marker: string } | null;
}) {
  const t = useTranslations("Events");
  const tDay = useTranslations("DayOf");
  const locale = useLocale() === "en" ? "en" : "fr";
  const feedback = useFeedback();
  const spanWords: SpanWords = useMemo(
    () => ({
      minutes: (minutes) => tDay("durationMinutes", { minutes }),
      hours: (hours) => tDay("durationHours", { hours }),
      hoursMinutes: (hours, minutes) => tDay("durationHoursMinutes", { hours, minutes }),
      range: (start, end, duration) => tDay("fieldHours", { start, end, duration }),
    }),
    [tDay],
  );
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [additions, setAdditions] = useState<Addition[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedCount, setSavedCount] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const nextKey = useRef(1);
  const root = useRef<HTMLDivElement>(null);

  const items = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  // Une ligne redevenue comme elle était, ou supprimée entre-temps, ne compte plus.
  const changed = items.filter((item) => drafts[item.id] && !sameDraft(drafts[item.id]!, draftOf(item)));
  const filled = additions.filter((addition) => !sameDraft({ ...addition.draft, keyMomentId: "" }, EMPTY_DRAFT));
  const count = changed.length + filled.length;
  const dirty = count > 0;

  // Quitter ou recharger la page avec des lignes en attente : le navigateur demande confirmation.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    // Un lien de l'app (onglet, menu) ferait perdre la saisie sans prévenir : même question.
    const guard = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.target === "_blank" || link.hasAttribute("download") || event.defaultPrevented) return;
      if (link.origin === window.location.origin && link.pathname === window.location.pathname && link.search === window.location.search) return;
      if (!window.confirm(t("programUnsavedConfirm"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", guard, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", guard, true);
    };
  }, [dirty, t]);

  // La ligne qui s'ouvre prend le focus (lecteurs d'écran, clavier) ; refermée, il revient à son titre.
  const lastOpen = useRef<string | null>(null);
  useEffect(() => {
    const target = openKey ? `[data-open-line="${openKey}"]` : lastOpen.current ? `[data-edit-line="${lastOpen.current}"]` : null;
    const element = target ? root.current?.querySelector<HTMLElement>(target) : null;
    if (element) {
      element.focus();
      if (openKey) element.scrollIntoView({ block: "nearest" });
    }
    lastOpen.current = openKey;
  }, [openKey]);

  const rowOf = (item: ProgramItem): Row => {
    const draft = drafts[item.id];
    const original = draftOf(item);
    return { key: item.id, item, draft: draft ?? original, state: draft && !sameDraft(draft, original) ? "changed" : "saved" };
  };
  const knownGroup = (id: string | null) => groups.some((group) => group.id === id);
  const groupOfAddition = (addition: Addition) => (knownGroup(addition.group) ? addition.group : (groups[0]?.id ?? null));
  const tables = groups.map((group) => ({
    ...group,
    rows: [...group.items.map(rowOf), ...additions.filter((addition) => groupOfAddition(addition) === group.id).map((addition): Row => ({ key: addition.key, item: null, draft: addition.draft, state: "new" }))],
  }));

  const setDraft = (row: Row) => (draft: Draft) => {
    setSavedCount(null);
    if (row.item) setDrafts((current) => ({ ...current, [row.key]: draft }));
    else setAdditions((current) => current.map((addition) => (addition.key === row.key ? { ...addition, draft } : addition)));
  };
  const add = (groupId: string | null, draft: Draft = EMPTY_DRAFT) => {
    const key = `nouvelle-${nextKey.current++}`;
    setAdditions((current) => [...current, { key, group: groupId, draft: { ...draft, keyMomentId: groupId ?? "" } }]);
    setOpenKey(key);
    setSavedCount(null);
    setError(null);
  };
  const discard = (row: Row) => {
    if (row.item) setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== row.key)));
    else setAdditions((current) => current.filter((addition) => addition.key !== row.key));
    if (openKey === row.key) setOpenKey(null);
    setError(null);
  };
  const cancelAll = () => {
    setDrafts({});
    setAdditions([]);
    setOpenKey(null);
    setError(null);
  };
  // Lot 72g (critère 3) : « Retirer », puis « Annuler » dix secondes, pour une ligne enregistrée comme pour
  // une ligne pas encore enregistrée (elle revient à sa place, avec sa saisie).
  const remove = (row: Row, label: string) => {
    setError(null);
    if (!row.item) {
      const index = additions.findIndex((addition) => addition.key === row.key);
      const removed = additions[index];
      discard(row);
      if (!removed) return;
      feedback?.show({
        title: fill(words.lineRemoved, { label }),
        action: {
          kind: "undo",
          label: words.undo,
          run: () => {
            setAdditions((current) => (current.some((addition) => addition.key === removed.key) ? current : [...current.slice(0, index), removed, ...current.slice(index)]));
            feedback?.show({ title: fill(words.lineRestored, { label }) });
          },
        },
      });
      return;
    }
    const itemId = row.item.id;
    startTransition(async () => {
      const result = await removeProgramMomentAction({ eventId, itemId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDrafts((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== row.key)));
      if (openKey === row.key) setOpenKey(null);
      feedback?.show({
        title: fill(words.lineRemoved, { label }),
        action: {
          kind: "undo",
          label: words.undo,
          run: async () => {
            const back = await restoreProgramMomentAction({ eventId, itemId });
            if (!back.ok) feedback?.show({ tone: "error", title: back.error });
            else {
              feedback?.show({ title: fill(words.lineRestored, { label }) });
              router.refresh();
            }
          },
        },
      });
    });
  };
  const save = () => {
    // Une ligne sans heure de début ou sans nom, ou à l'heure illisible, s'ouvre, avec ce qui manque.
    const incomplete = [...changed.map((item) => ({ key: item.id, draft: drafts[item.id]! })), ...filled].find(
      ({ draft }) => !VALID_TIME.test(draft.startTime) || draft.label.trim() === "" || (draft.endTime !== "" && !VALID_TIME.test(draft.endTime)) || (draft.durationMinutes !== "" && !validDuration(draft.durationMinutes)),
    );
    if (incomplete) {
      setOpenKey(incomplete.key);
      setError(t("programSaveIncomplete"));
      return;
    }
    startTransition(async () => {
      setError(null);
      const result = await saveProgramAction({
        eventId,
        updates: changed.map((item) => ({ itemId: item.id, item: lineOf(drafts[item.id]!) })),
        additions: filled.map((addition) => ({ key: addition.key, item: lineOf(addition.draft) })),
      });
      if (!result.ok) {
        setError(result.error);
        if (result.line) setOpenKey(result.line);
        return;
      }
      setDrafts({});
      setAdditions([]);
      setOpenKey(null);
      setSavedCount(result.count);
      // Lot 30b (CHR-06, D8) : un seul moment a changé d'heure, la fiche propose de décaler les suivants.
      if (result.shift) router.replace(`/events/${eventId}?${new URLSearchParams({ onglet: "programme", decalage: result.shift.itemId, depuis: result.shift.from }).toString()}#program-title`, { scroll: false });
    });
  };

  // « Le voir » : le focus va au titre de l'autre ligne, à l'écran.
  const seeLine = (key: string) => {
    const target = root.current?.querySelector<HTMLElement>(`[data-edit-line="${key}"]`);
    target?.scrollIntoView({ block: "center" });
    target?.focus();
  };

  const spanOf = (rows: Row[]) => {
    const timed = rows.filter((row) => VALID_TIME.test(row.draft.startTime));
    const spans = programSpans(timed.map((row) => ({ id: row.key, startTime: row.draft.startTime, endTime: VALID_TIME.test(row.draft.endTime) ? row.draft.endTime : null })));
    return new Map(spans.map((span) => [span.id, span]));
  };
  const mainGroup = groups.some((group) => group.id === mainGroupId) ? mainGroupId : (groups[0]?.id ?? null);

  return (
    <div className="program-editor" ref={root}>
      <div className="program-head">
        <div>
          <h2 id="program-title">{words.heading}</h2>
          <p className="meta">{words.summary}</p>
        </div>
        <div className="program-head-actions">
          <button type="button" className="button-secondary program-add-head" onClick={() => add(mainGroup)}>
            {words.add}
          </button>
          {share}
          <ProgramMenu {...menu} eventId={eventId} days={groups.map((group) => ({ id: group.id, name: group.name, option: group.shiftOption, submit: group.shiftSubmit, items: group.items.map((item) => ({ id: item.id, label: item.label, startTime: item.startTime, endTime: item.endTime })) }))} />
        </div>
      </div>
      {notices}
      {tables.map((table) => {
        const spans = spanOf(table.rows);
        const headingId = `program-day-${table.id ?? "sans-journee"}`;
        return (
          <section key={table.id ?? "sans-journee"} aria-labelledby={headingId} className="program-moment">
            <h3 id={headingId}>{table.heading}</h3>
            <div className="edit-list program-table" role="table" aria-label={table.tableLabel}>
              <div className="edit-list-head program-cols" role="row">
                <span role="columnheader">{words.colHours}</span>
                <span role="columnheader">{words.colMoment}</span>
                <span role="columnheader">{t("programLocation")}</span>
                <span role="columnheader">{t("programColWho")}</span>
                <span role="columnheader" className="sr-only">
                  {t("programColActions")}
                </span>
              </div>
              {table.rows.map((row) => {
                const span = spans.get(row.key);
                const label = row.draft.label.trim() || t("programNewLine");
                const who = [
                  ...vendorSlots.filter((slot) => row.draft.vendorSlotIds.includes(slot.id)).map((slot) => slot.label),
                  ...row.draft.freeParticipants.split(",").map((name) => name.trim()).filter(Boolean),
                ];
                if (openKey === row.key) {
                  const checks = programLineChecks(
                    { key: row.key, label: row.draft.label, startTime: row.draft.startTime, endTime: VALID_TIME.test(row.draft.endTime) ? row.draft.endTime : null, timing: row.item?.timing ?? null },
                    table.rows.map((other) => ({ key: other.key, label: other.draft.label, startTime: other.draft.startTime, endTime: VALID_TIME.test(other.draft.endTime) ? other.draft.endTime : null, timing: other.item?.timing ?? null })),
                  );
                  return (
                    <div key={row.key} role="row" id={`program-line-${row.key}`}>
                      <div role="cell">
                        <div role="group" className="edit-row-open program-line-open" aria-label={t("editProgramItem", { label: row.item?.label ?? t("programNewLine") })} tabIndex={-1} data-open-line={row.key}>
                          <button type="button" className="button-link program-line-back" onClick={() => setOpenKey(null)}>
                            <span aria-hidden="true">← </span>
                            {words.back}
                          </button>
                          <LineFields draft={row.draft} setDraft={setDraft(row)} vendorSlots={vendorSlots} moments={moments} words={words} spanWords={spanWords} />
                          {checks.map((check) => (
                            <p key={`${check.kind}-${check.key}`} className="notice notice-attention program-check">
                              {check.kind === "duplicate" ? fill(words.checkDuplicate, { name: check.label, time: formatClock(check.startTime, locale) }) : fill(words.checkOverlap, { name: check.label })}{" "}
                              <button type="button" className="button-link" onClick={() => seeLine(check.key)}>
                                {words.checkSee}
                              </button>
                            </p>
                          ))}
                          <div className="row-wrap">
                            <button type="button" className="button-secondary" onClick={() => setOpenKey(null)}>
                              {t("programCloseLine")}
                            </button>
                            {row.state !== "saved" ? (
                              <button type="button" className="button-ghost" onClick={() => discard(row)}>
                                {t(row.item ? "programRevertLine" : "programDropLine")}
                              </button>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }
                const endless = awaitEnds !== null && row.item !== null && !row.item.endTime;
                const point = (row.item?.timing ?? "span") === "point" && !VALID_TIME.test(row.draft.endTime);
                const start = span ? clock(span.start) : row.draft.startTime;
                const hours = endless || point || !span || span.openEnded ? formatClock(start, locale) : formatClockRange(start, clock(span.end), locale);
                const note = endless ? ((row.item?.timing ?? "span") === "point" ? awaitEnds!.point : row.item?.timing === "marker" ? awaitEnds!.marker : awaitEnds!.endMissing) : point ? words.point : span && !span.openEnded ? durationText(span.end - span.start, spanWords) : "";
                return (
                  <div key={row.key} role="row" id={`program-line-${row.key}`} className="edit-row program-cols program-line">
                    <span role="cell" className="program-time">
                      <span className="program-hours">{hours}</span>
                      {note ? <span className="program-duration">{note}</span> : null}
                    </span>
                    <span role="cell" className="program-main">
                      <button type="button" className="program-title" aria-label={t("editProgramItem", { label })} data-edit-line={row.key} onClick={() => setOpenKey(row.key)}>
                        {label}
                      </button>
                      {row.state !== "saved" ? <span className="badge badge-ambre">{t(row.state === "new" ? "programLineNew" : "programLineChanged")}</span> : null}
                      {row.draft.hiddenFromClients ? <span className="badge">{t("programHiddenBadge")}</span> : null}
                      {row.draft.internalNote.trim() ? (
                        <span className="program-note">
                          {t("programInternalNote")} : {row.draft.internalNote.trim()}
                        </span>
                      ) : null}
                    </span>
                    <span role="cell" className="program-place">
                      {row.draft.location}
                    </span>
                    <span role="cell" className="program-who">
                      {row.draft.responsible.trim() ? <span>{t("programResponsibleLine", { name: row.draft.responsible.trim() })}</span> : null}
                      {who.length > 0 ? <span>{who.join(", ")}</span> : null}
                    </span>
                    <span role="cell" className="row-actions">
                      <LineMenu
                        label={fill(words.lineMenu, { label })}
                        items={[
                          { label: words.lineEdit, onSelect: () => setOpenKey(row.key) },
                          { label: words.lineDuplicate, onSelect: () => add(table.id, row.draft) },
                          { label: words.lineRemove, onSelect: () => remove(row, label), disabled: pending },
                        ]}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="row-wrap program-add-day">
              <button type="button" className="button-ghost" onClick={() => add(table.id)}>
                <span aria-hidden="true">+ </span>
                {table.addLabel}
              </button>
            </div>
          </section>
        );
      })}
      {/* Sur téléphone, « Ajouter un moment » attend à la fin de la liste (écart déclaré : pas collé en bas). */}
      <div className="program-add-sticky">
        <button type="button" className="button-secondary" onClick={() => add(mainGroup)}>
          {words.add}
        </button>
      </div>
      {error ? (
        <p role="alert" className="notice notice-error">
          {error}
        </p>
      ) : null}
      {dirty ? (
        <div className="edit-bar">
          <p role="status">{t("programPending", { count })}</p>
          <div className="row-wrap">
            <button type="button" className="button-secondary" onClick={cancelAll} disabled={pending}>
              {t("programCancelChanges")}
            </button>
            <button type="button" className="button-primary" onClick={save} disabled={pending}>
              {t("programSave")}
            </button>
          </div>
        </div>
      ) : savedCount !== null ? (
        <p role="status" className="notice">
          {t("programSaved", { count: savedCount })}
        </p>
      ) : null}
    </div>
  );
}
