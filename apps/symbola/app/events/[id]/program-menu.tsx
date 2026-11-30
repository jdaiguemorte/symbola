"use client";

// Lot 72g (CHR-06, CHR-07, HUB-14, HUB-29 ; C-30, P-10 ; page 17 des maquettes du lot 68) — le menu « ⋯ » du
// programme, sur le composant commun des menus d'écran (lot 70c, `TaskPopover` et `task-menu`, comme la
// liste des évènements du lot 72f) : « Importer un PDF ou un tableur », « Télécharger le PDF » (qui demande
// la version), « Ajouter à mon agenda », « Partir d'un modèle de programme » (programme vide seulement),
// « Décaler tout le programme… », « Versions partagées », puis la section « Réglages ». Chaque choix dit ce
// qu'il fait. Les fenêtres sont des <dialog> natifs (focus gardé, Échap) ; leur contenu serveur (agenda,
// modèle, versions) arrive tout fait. « Décaler tout le programme… » : la journée, le sens, de combien,
// l'aperçu des heures changées, puis « Décaler N moments » et « Annuler » dix secondes (lot 70b).
import Link from "next/link";
import { useId, useRef, useState, useTransition, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import { TaskPopover, usePopover } from "@/app/ui/task-popover";
import { useFeedback } from "@/app/ui/feedback";
import { formatClockRange, parseDuration } from "@/lib/clock-input";
import { planDayShift } from "@/lib/program-checks";
import { durationText, type SpanWords } from "@/lib/program-spans";
import { shiftProgramItemsAction } from "./program-actions";

export type ProgramMenuWords = {
  menuLabel: string;
  menuImport: string;
  menuImportHint: string;
  menuPdf: string;
  menuPdfHint: string;
  menuCalendar: string;
  menuCalendarHint: string;
  menuTemplate: string;
  menuTemplateHint: string;
  menuShift: string;
  menuShiftHint: string;
  menuVersions: string;
  menuVersionsHint: string;
  menuSection: string;
  menuSettings: string;
  menuSettingsHint: string;
  close: string;
  pdfTitle: string;
  pdfCouple: string;
  pdfCoupleHint: string;
  pdfTeam: string;
  pdfTeamHint: string;
  shiftTitle: string;
  shiftDay: string;
  shiftDirection: string;
  shiftLater: string;
  shiftEarlier: string;
  shiftBy: string;
  shiftPreview: string;
  shiftPreviewEmpty: string;
  shiftOutOfDay: string;
  shiftInvalid: string;
  shiftDone: string;
  shiftUndone: string;
  shiftCancel: string;
  undo: string;
};

export type ShiftDay = { id: string | null; name: string; option: string; submit: string; items: { id: string; label: string; startTime: string; endTime: string | null }[] };

export type ProgramMenuProps = {
  eventId: string;
  words: ProgramMenuWords;
  days: ShiftDay[];
  importHref: string | null;
  pdfCoupleHref: string;
  pdfTeamHref: string;
  calendar: ReactNode | null;
  // Le modèle à appliquer ; proposé au menu seulement quand le programme est vide (`templateOffered`). La
  // fenêtre reste montée : appliquée, elle garde son message.
  template: ReactNode;
  templateOffered: boolean;
  versions: ReactNode;
  settingsHref: string;
};

type Dialog = "pdf" | "calendar" | "template" | "shift" | "versions";

// Les flèches passent d'un choix du menu à l'autre (motif du menu de DESIGN.md).
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=menuitem]")].filter((item) => item.offsetParent !== null);
  const index = items.indexOf(document.activeElement as HTMLElement);
  items[(index + (event.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  event.preventDefault();
}

function MenuChoice({ label, hint, onSelect, autofocus = false }: { label: string; hint: string; onSelect: () => void; autofocus?: boolean }) {
  return (
    <button type="button" role="menuitem" data-autofocus={autofocus || undefined} onClick={onSelect}>
      <span>{label}</span>
      <span className="task-menu-hint">{hint}</span>
    </button>
  );
}

function Window({ dialogRef, title, close, children }: { dialogRef: RefObject<HTMLDialogElement | null>; title: string; close: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <dialog ref={dialogRef} className="form-dialog program-window" aria-labelledby={titleId}>
      <h2 id={titleId}>{title}</h2>
      {children}
      <div className="form-dialog-actions">
        <button type="button" className="button-secondary" onClick={() => dialogRef.current?.close()}>
          {close}
        </button>
      </div>
    </dialog>
  );
}

export function ProgramMenu({ eventId, words, days, importHref, pdfCoupleHref, pdfTeamHref, calendar, template, templateOffered, versions, settingsHref }: ProgramMenuProps) {
  const menu = usePopover();
  const button = useRef<HTMLButtonElement>(null);
  const refs = {
    pdf: useRef<HTMLDialogElement>(null),
    calendar: useRef<HTMLDialogElement>(null),
    template: useRef<HTMLDialogElement>(null),
    shift: useRef<HTMLDialogElement>(null),
    versions: useRef<HTMLDialogElement>(null),
  } satisfies Record<Dialog, RefObject<HTMLDialogElement | null>>;
  const [shiftKey, setShiftKey] = useState(0);
  const open = (dialog: Dialog) => {
    menu.close();
    if (dialog === "shift") setShiftKey((key) => key + 1);
    refs[dialog].current?.showModal();
  };
  const canShift = days.some((day) => day.items.length > 0);
  return (
    <>
      <button ref={button} type="button" className="task-menu-button" aria-haspopup="menu" aria-controls={menu.id} aria-label={words.menuLabel} onClick={() => menu.open(button.current)}>
        <span aria-hidden="true">⋯</span>
      </button>
      <TaskPopover handle={menu} label={words.menuLabel} className="task-menu">
        <div role="menu" aria-label={words.menuLabel} onKeyDown={moveFocus}>
          {importHref ? (
            <Link role="menuitem" href={importHref} data-autofocus onClick={() => menu.close()}>
              <span>{words.menuImport}</span>
              <span className="task-menu-hint">{words.menuImportHint}</span>
            </Link>
          ) : null}
          <MenuChoice label={words.menuPdf} hint={words.menuPdfHint} onSelect={() => open("pdf")} autofocus={!importHref} />
          {calendar ? <MenuChoice label={words.menuCalendar} hint={words.menuCalendarHint} onSelect={() => open("calendar")} /> : null}
          {templateOffered ? <MenuChoice label={words.menuTemplate} hint={words.menuTemplateHint} onSelect={() => open("template")} /> : null}
          {canShift ? <MenuChoice label={words.menuShift} hint={words.menuShiftHint} onSelect={() => open("shift")} /> : null}
          <MenuChoice label={words.menuVersions} hint={words.menuVersionsHint} onSelect={() => open("versions")} />
          <hr className="task-menu-separator" />
          <p className="task-menu-section">{words.menuSection}</p>
          <Link role="menuitem" href={settingsHref} scroll={false} onClick={() => menu.close()}>
            <span>{words.menuSettings}</span>
            <span className="task-menu-hint">{words.menuSettingsHint}</span>
          </Link>
        </div>
      </TaskPopover>
      <Window dialogRef={refs.pdf} title={words.pdfTitle} close={words.close}>
        <ul className="program-pdf-choices">
          <li>
            <a href={pdfCoupleHref} className="button-link" download onClick={() => refs.pdf.current?.close()}>
              {words.pdfCouple}
            </a>
            <span className="meta">{words.pdfCoupleHint}</span>
          </li>
          <li>
            <a href={pdfTeamHref} className="button-link" download onClick={() => refs.pdf.current?.close()}>
              {words.pdfTeam}
            </a>
            <span className="meta">{words.pdfTeamHint}</span>
          </li>
        </ul>
      </Window>
      {calendar ? (
        <Window dialogRef={refs.calendar} title={words.menuCalendar} close={words.close}>
          {calendar}
        </Window>
      ) : null}
      <Window dialogRef={refs.template} title={words.menuTemplate} close={words.close}>
        {template}
      </Window>
      <Window dialogRef={refs.versions} title={words.menuVersions} close={words.close}>
        {versions}
      </Window>
      {canShift ? (
        <dialog ref={refs.shift} className="form-dialog program-window" aria-labelledby={`${menu.id}-shift`}>
          <h2 id={`${menu.id}-shift`}>{words.shiftTitle}</h2>
          <ShiftForm key={shiftKey} eventId={eventId} words={words} days={days.filter((day) => day.items.length > 0)} close={() => refs.shift.current?.close()} />
        </dialog>
      ) : null}
    </>
  );
}

function ShiftForm({ eventId, words, days, close }: { eventId: string; words: ProgramMenuWords; days: ShiftDay[]; close: () => void }) {
  const tDay = useTranslations("DayOf");
  const locale = useLocale() === "en" ? "en" : "fr";
  const feedback = useFeedback();
  const spanWords: SpanWords = {
    minutes: (minutes) => tDay("durationMinutes", { minutes }),
    hours: (hours) => tDay("durationHours", { hours }),
    hoursMinutes: (hours, minutes) => tDay("durationHoursMinutes", { hours, minutes }),
    range: (start, end, duration) => tDay("fieldHours", { start, end, duration }),
  };
  const id = useId();
  const [dayIndex, setDayIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [amount, setAmount] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const day = days[dayIndex] ?? days[0]!;
  const minutes = parseDuration(amount);
  const signed = minutes === null ? 0 : direction * minutes;
  const plan = planDayShift(day.items, signed);
  const invalid = amount.trim() !== "" && minutes === null;
  const disabled = pending || minutes === null || plan.outOfDay;

  const shift = () =>
    startTransition(async () => {
      setError(null);
      const itemIds = day.items.map((item) => item.id);
      const result = await shiftProgramItemsAction({ eventId, itemIds, minutes: signed });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      close();
      const done = words.shiftDone.replace("{day}", day.name).replace("{duration}", durationText(Math.abs(signed), spanWords));
      feedback?.show({
        title: done,
        action: {
          kind: "undo",
          label: words.undo,
          run: async () => {
            const back = await shiftProgramItemsAction({ eventId, itemIds, minutes: -signed });
            feedback?.show(back.ok ? { title: words.shiftUndone } : { tone: "error", title: back.error });
          },
        },
      });
    });

  return (
    <form
      className="form-dialog-form program-shift-form"
      onSubmit={(event) => {
        event.preventDefault();
        setTouched(true);
        if (!disabled) shift();
      }}
    >
      {days.length > 1 ? (
        <label>
          {words.shiftDay}
          <select value={dayIndex} onChange={(event) => setDayIndex(Number(event.target.value))}>
            {days.map((option, index) => (
              <option key={option.id ?? "sans-journee"} value={index}>
                {option.option}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="meta">{day.option}</p>
      )}
      <fieldset className="program-shift-direction">
        <legend>{words.shiftDirection}</legend>
        <label>
          <input type="radio" name={`${id}-direction`} checked={direction === 1} onChange={() => setDirection(1)} />
          {words.shiftLater}
        </label>
        <label>
          <input type="radio" name={`${id}-direction`} checked={direction === -1} onChange={() => setDirection(-1)} />
          {words.shiftEarlier}
        </label>
      </fieldset>
      <label className="field-fit">
        {words.shiftBy}
        <input
          type="text"
          className="field-time"
          autoComplete="off"
          value={amount}
          aria-invalid={(touched && invalid) || undefined}
          aria-describedby={touched && invalid ? `${id}-error` : undefined}
          onChange={(event) => setAmount(event.target.value)}
          onBlur={() => setTouched(true)}
        />
        {touched && invalid ? (
          <span id={`${id}-error`} className="field-error">
            <span className="field-error-icon" aria-hidden="true">
              !
            </span>
            {words.shiftInvalid}
          </span>
        ) : null}
      </label>
      <section aria-labelledby={`${id}-preview`} className="program-shift-preview">
        <h3 id={`${id}-preview`}>{words.shiftPreview}</h3>
        {minutes === null ? (
          <p className="meta">{words.shiftPreviewEmpty}</p>
        ) : (
          <ul>
            {plan.rows.map((row) => (
              <li key={row.id}>
                <span className="program-shift-label">{row.label}</span> <span className="meta">{formatClockRange(row.from.startTime, row.from.endTime, locale)}</span>
                {" → "}
                <strong>{row.to ? formatClockRange(row.to.startTime, row.to.endTime, locale) : "—"}</strong>
              </li>
            ))}
          </ul>
        )}
        {plan.outOfDay ? <p className="notice notice-attention">{words.shiftOutOfDay}</p> : null}
      </section>
      {error ? (
        <p role="alert" className="notice notice-error">
          {error}
        </p>
      ) : null}
      <div className="form-dialog-actions">
        <button type="button" className="button-secondary" onClick={close}>
          {words.shiftCancel}
        </button>
        <button type="submit" className="button-primary" disabled={disabled}>
          {day.submit}
        </button>
      </div>
    </form>
  );
}

// « Partager… » : la fenêtre de diffusion (lot 37b, et l'avertissement « à compléter » du lot 71e), qui
// prévient aussi les destinataires (lot 38a) : son contenu vient du serveur.
export function ProgramShare({ label, title, intro, close, children }: { label: string; title: string; intro: string; close: string; children: ReactNode }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={() => dialogRef.current?.showModal()}>
        {label}
      </button>
      <dialog ref={dialogRef} className="form-dialog form-dialog-wide program-window" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        <p className="form-dialog-intro">{intro}</p>
        {children}
        <div className="form-dialog-actions">
          <button type="button" className="button-secondary" onClick={() => dialogRef.current?.close()}>
            {close}
          </button>
        </div>
      </dialog>
    </>
  );
}
