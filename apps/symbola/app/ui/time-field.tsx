"use client";

// Lot 72g (CHR-06 ; J8, critère 4) — le champ d'heure de Symbola, à la place du champ natif qui écrit
// « 05:30 PM » sur un navigateur réglé en anglais. La planner tape « 17:30 », « 17h30 » ou « 1730 » ; à la
// sortie du champ, il s'écrit « 17 h 30 » (« 5:30 pm » si Symbola est en anglais). Ce qui n'est pas une heure
// reste tel quel et l'erreur s'écrit dessous (lot 70b). `value` et `onChange` parlent en « HH:MM » ; une
// saisie invalide remonte telle quelle, pour que l'enregistrement la refuse. Même champ pour une durée
// (« 30 min », « 1 h 30 »), en minutes.
import { useEffect, useId, useState } from "react";
import { useLocale } from "next-intl";
import {
  formatClock,
  parseClock,
  parseDuration,
  type ClockLocale,
} from "@/lib/clock-input";
import { RequiredMark } from "./required-mark";

type Common = {
  label: string;
  invalidMessage: string;
  required?: boolean;
  className?: string;
  inputClassName?: string;
  placeholder?: string;
};

function useClockLocale(): ClockLocale {
  return useLocale() === "en" ? "en" : "fr";
}

export function TimeField({
  value,
  onChange,
  ...props
}: Common & { value: string; onChange: (value: string) => void }) {
  const locale = useClockLocale();
  const shown = (time: string) =>
    /^\d{2}:\d{2}$/.test(time) ? formatClock(time, locale) : time;
  return (
    <ClockText
      {...props}
      value={value}
      display={shown}
      parse={parseClock}
      onValue={onChange}
    />
  );
}

export function DurationField({
  minutes,
  onChange,
  format,
  ...props
}: Common & {
  minutes: string;
  onChange: (minutes: string) => void;
  format: (minutes: number) => string;
}) {
  const shown = (value: string) =>
    /^\d+$/.test(value) && Number(value) > 0 ? format(Number(value)) : value;
  return (
    <ClockText
      {...props}
      value={minutes}
      display={shown}
      parse={(text) => {
        const parsed = parseDuration(text);
        return parsed === null ? null : String(parsed);
      }}
      onValue={onChange}
    />
  );
}

function ClockText({
  label,
  invalidMessage,
  required = false,
  className,
  inputClassName,
  placeholder,
  value,
  display,
  parse,
  onValue,
}: Common & {
  value: string;
  display: (value: string) => string;
  parse: (text: string) => string | null;
  onValue: (value: string) => void;
}) {
  const id = useId();
  const [text, setText] = useState(() => display(value));
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState(false);
  // Une valeur changée de l'extérieur (la fin calculée par la durée) se lit aussitôt.
  useEffect(() => {
    if (!editing) setText(display(value));
  }, [value, editing, display]);
  const errorId = `${id}-error`;
  return (
    <div className={`time-field${className ? ` ${className}` : ""}`}>
      <label>
        {label}
        {required ? <RequiredMark /> : null}
        <input
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          required={required}
          placeholder={placeholder}
          className={inputClassName}
          value={text}
          aria-invalid={error || undefined}
          aria-describedby={error ? errorId : undefined}
          onFocus={() => setEditing(true)}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            const parsed = parse(next);
            if (next.trim() === "") onValue("");
            else onValue(parsed ?? next);
            if (parsed !== null || next.trim() === "") setError(false);
          }}
          onBlur={() => {
            setEditing(false);
            const parsed = parse(text);
            if (text.trim() === "") {
              setError(false);
              return;
            }
            if (parsed === null) {
              setError(true);
              return;
            }
            setError(false);
            setText(display(parsed));
          }}
        />
      </label>
      {/* Le message de l'erreur (lot 70b) sous le champ, hors du libellé : il ne fait pas partie du nom du champ. */}
      {error ? (
        <span id={errorId} className="field-error">
          <span className="field-error-icon" aria-hidden="true">
            !
          </span>
          {invalidMessage}
        </span>
      ) : null}
    </div>
  );
}
