"use client";

// Lot 71g (HUB-14, P-03, C-58, C-60 ; spécification du lot 71, § 5.7, critère 4 ; maquette 12, « Lignes à
// corriger ») — à l'étape « Vérifier », les lignes qui ne peuvent pas être reprises telles quelles : la
// ligne, son poste et son détail, la valeur lue, et ce qu'il faut, avec le champ qui la corrige (une date
// jj/mm/aaaa, un poste, un montant ; deux boutons qui écrivent en entier les deux lectures d'un montant
// ambigu). Chaque correction part au serveur, qui la valide et la neutralise. À 375 px, une ligne par
// écran ; « Ligne suivante » passe à la prochaine. Les textes arrivent écrits par le serveur.
import { useEffect, useRef, useState } from "react";
import { FieldError } from "@/app/ui/field-error";
import { RequiredMark } from "@/app/ui/required-mark";
import { correctImportRowAction, setImportRowsAsideAction } from "./actions";

export type FixInput =
  | { kind: "date"; label: string; placeholder: string }
  | { kind: "amount"; label: string }
  | { kind: "text"; label: string; suggestions: string[]; listLabel: string }
  | { kind: "choices"; options: { value: string; label: string }[] };

export type FixField = { fieldKey: string; message: string; input: FixInput };

export type FixRow = { rowIndex: number; line: number; title: string; read: string; fixes: FixField[]; refused: string | null };

export type RowsToFixTexts = {
  headers: [string, string, string, string];
  counter: string;
  fix: string;
  setAsideOne: string;
  next: string;
};

export function RowsToFix({ importId, rows, texts, focusRow }: { importId: string; rows: FixRow[]; texts: RowsToFixTexts; focusRow: number | null }) {
  const [current, setCurrent] = useState(() => Math.max(0, rows.findIndex((row) => row.rowIndex === focusRow)));
  const [moved, setMoved] = useState(false);
  const tableRef = useRef<HTMLTableElement>(null);
  const index = Math.min(current, rows.length - 1);
  // Le premier champ (ou bouton) d'une ligne, hors des champs cachés du formulaire.
  const focusRowField = (rowIndex: number) =>
    tableRef.current?.querySelector<HTMLElement>(`[data-row="${rowIndex}"] input:not([type="hidden"]), [data-row="${rowIndex}"] .rows-to-fix-choices button`)?.focus();
  // Une correction refusée : le focus revient au champ de sa ligne.
  useEffect(() => {
    if (focusRow !== null) focusRowField(focusRow);
  }, [focusRow]);
  // « Ligne suivante » : le focus va au champ de la ligne affichée.
  useEffect(() => {
    if (moved && rows[index]) focusRowField(rows[index].rowIndex);
  }, [index, moved, rows]);

  const next = () => {
    setMoved(true);
    setCurrent((index + 1) % rows.length);
  };

  return (
    <div className="rows-to-fix">
      <p className="rows-to-fix-counter meta" aria-live="polite">
        {texts.counter.replace("{n}", String(index + 1))}
      </p>
      <table ref={tableRef} className="list-table rows-to-fix-table">
        <thead>
          <tr>
            {texts.headers.map((header) => (
              <th key={header} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, position) => (
            <tr key={row.rowIndex} data-row={row.rowIndex} className={position === index ? "is-current" : undefined}>
              <th scope="row">{row.line}</th>
              <td>{row.title}</td>
              <td>{row.read}</td>
              <td>
                {row.fixes.map((fix) => {
                  const errorId = `fix-error-${row.rowIndex}-${fix.fieldKey}`;
                  const inputId = `fix-${row.rowIndex}-${fix.fieldKey}`;
                  return (
                    <form key={fix.fieldKey} action={correctImportRowAction} className="rows-to-fix-form">
                      <input type="hidden" name="importId" value={importId} />
                      <input type="hidden" name="rowIndex" value={row.rowIndex} />
                      <input type="hidden" name="fieldKey" value={fix.fieldKey} />
                      <FieldError id={errorId} message={fix.message} />
                      {fix.input.kind === "choices" ? (
                        <div className="rows-to-fix-choices">
                          {fix.input.options.map((option) => (
                            <button key={option.value} type="submit" name="value" value={option.value} aria-describedby={errorId}>
                              {option.label}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="rows-to-fix-field">
                          <label htmlFor={inputId}>
                            {fix.input.label}
                            <RequiredMark />
                          </label>
                          <input
                            id={inputId}
                            name="value"
                            required
                            aria-describedby={errorId}
                            aria-invalid
                            inputMode={fix.input.kind === "amount" ? "decimal" : fix.input.kind === "date" ? "numeric" : undefined}
                            placeholder={fix.input.kind === "date" ? fix.input.placeholder : undefined}
                            list={fix.input.kind === "text" && fix.input.suggestions.length > 0 ? `${inputId}-list` : undefined}
                            autoComplete="off"
                          />
                          {fix.input.kind === "text" && fix.input.suggestions.length > 0 ? (
                            <datalist id={`${inputId}-list`} aria-label={fix.input.listLabel}>
                              {fix.input.suggestions.map((suggestion) => (
                                <option key={suggestion} value={suggestion} />
                              ))}
                            </datalist>
                          ) : null}
                          <button type="submit">{texts.fix}</button>
                        </div>
                      )}
                    </form>
                  );
                })}
                {row.refused ? (
                  <p className="field-error" role="alert">
                    {row.refused}
                  </p>
                ) : null}
                {/* À 375 px : laisser cette seule ligne de côté, puis passer à la suivante. */}
                {/* La règle de base des formulaires (display) l'emporte sur une classe : on cache l'enveloppe. */}
                <div className="rows-to-fix-one">
                  <form action={setImportRowsAsideAction}>
                    <input type="hidden" name="importId" value={importId} />
                    <input type="hidden" name="rows" value={String(row.rowIndex)} />
                    <button type="submit" className="link-button">
                      {texts.setAsideOne}
                    </button>
                  </form>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 1 ? (
        <button type="button" className="rows-to-fix-next" onClick={next}>
          {texts.next}
        </button>
      ) : null}
    </div>
  );
}
