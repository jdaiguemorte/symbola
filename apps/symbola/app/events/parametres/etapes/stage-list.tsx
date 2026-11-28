"use client";

// Lot 62b (UX-13, D1) — les étapes du pipeline en tableau éditable : « Renommer » ouvre le nom dans sa
// ligne (une seule à la fois), il s'enregistre à la sortie du champ ; « Monter », « Descendre » et « Retirer » sont des actions de ligne (le nom de l'étape est
// dans leur nom accessible). Une étape qui contient des cartes ouvre la ligne, le temps de choisir
// l'étape où elles passent. Une carte par étape et son bouton « Renommer » : plus maintenant.
// Lot 74i (D7, G8 ; § 6.9) : une ligne, une cible : le nom de l'étape (un bouton) ouvre son renommage ;
// « Monter », « Descendre », « Retirer… » passent au menu « ⋯ » de la ligne (LineMenu) ; « ✓ Enregistré »
// s'écrit sur la ligne (AutosaveList `rowStatus`). Les mots du patron viennent du serveur (NFR-02).
import { useState } from "react";
import { useTranslations } from "next-intl";
import { AutosaveList, useAutosaveList, useAutosaveRow } from "@/app/ui/autosave-list";
import { LineMenu } from "@/app/ui/line-menu";
import { SavedIndicator, type SavedLabels } from "@/app/ui/saved-indicator";
import { moveStageAction, removeStageAction, renameStageAction } from "./actions";

export type StageLine = { id: string; label: string; cardCount: number };
export type StageMenuLabels = { menu: string; rename: string; moveUp: string; moveDown: string; remove: string };

function data(values: Record<string, string>): FormData {
  const form = new FormData();
  for (const [name, value] of Object.entries(values)) form.set(name, value);
  return form;
}

function StageRow({ stage, index, stages, removable, removing, onRemoving, renaming, onRenaming, saved, menu }: { stage: StageLine; index: number; stages: StageLine[]; removable: boolean; removing: boolean; onRemoving: (open: boolean) => void; renaming: boolean; onRenaming: (open: boolean) => void; saved: SavedLabels; menu: StageMenuLabels }) {
  const t = useTranslations("Pipeline.settings");
  const { run } = useAutosaveList();
  const { ref, rowProps, status, stamp, rowId } = useAutosaveRow((form) => renameStageAction(form), { label: stage.label });
  const others = stages.filter((other) => other.id !== stage.id);
  const [destination, setDestination] = useState(others[0]?.id ?? "");

  const move = (direction: "up" | "down") =>
    void run({
      apply: () => moveStageAction(data({ stageId: stage.id, direction })),
      revert: () => moveStageAction(data({ stageId: stage.id, direction: direction === "up" ? "down" : "up" })),
    }, rowId);
  const remove = (destinationId: string | null) =>
    void run({ apply: () => removeStageAction(data({ stageId: stage.id, ...(destinationId ? { destinationId } : {}) })) }, rowId).then((done) => {
      if (done) onRemoving(false);
    });

  return (
    <>
      <div className="edit-row" role="row" ref={ref} {...rowProps}>
        <input type="hidden" name="stageId" value={stage.id} />
        <span role="cell" className="edit-cell-rank num">
          {index + 1}
        </span>
        {renaming ? (
          <span key="edit" role="cell" className="edit-cell">
            <input
              type="text"
              name="label"
              required
              maxLength={60}
              defaultValue={stage.label}
              aria-label={t("stageLabel", { position: index + 1 })}
              autoFocus
              onBlur={() => onRenaming(false)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.currentTarget.value = stage.label;
                  event.currentTarget.blur();
                } else if (event.key === "Enter") event.currentTarget.blur();
              }}
            />
          </span>
        ) : (
          <span key="read" role="rowheader" className="edit-cell-name">
            <input type="hidden" name="label" value={stage.label} />
            <button type="button" className="button-ghost edit-cell-target" title={t("renameLabel", { stage: stage.label })} onClick={() => onRenaming(true)}>
              {stage.label}
            </button>
          </span>
        )}
        <span role="cell" className="edit-cell-meta">
          {status === "idle" ? t("cards", { count: stage.cardCount }) : null}
          <SavedIndicator status={status} stamp={stamp} labels={saved} />
        </span>
        <span role="cell" className="row-actions">
          <LineMenu
            label={menu.menu.replace("{label}", stage.label)}
            items={[
              { label: menu.rename, onSelect: () => onRenaming(true) },
              { label: menu.moveUp, disabled: index === 0, onSelect: () => move("up") },
              { label: menu.moveDown, disabled: index === stages.length - 1, onSelect: () => move("down") },
              ...(removable ? [{ label: menu.remove, onSelect: () => (stage.cardCount > 0 ? onRemoving(!removing) : remove(null)) }] : []),
            ]}
          />
        </span>
      </div>
      {removing ? (
        <div className="edit-row-open" role="row">
          <div role="cell" className="form-inline">
            <label>
              {t("destinationFor", { stage: stage.label })}
              <select value={destination} onChange={(event) => setDestination(event.target.value)}>
                {others.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.label}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="button-danger" disabled={destination === ""} onClick={() => remove(destination)}>
              {t("removeConfirm")}
            </button>
            <button type="button" className="button-ghost" onClick={() => onRemoving(false)}>
              {t("cancel")}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

export function StageList({ stages, minimum, saved, menu }: { stages: StageLine[]; minimum: number; saved: SavedLabels; menu: StageMenuLabels }) {
  const t = useTranslations("Pipeline.settings");
  // Une seule ligne ouverte à la fois (renommer, ou choisir où passent les cartes).
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  return (
    <AutosaveList hint={t("listHint")} rowStatus={saved}>
      <div className="edit-list-scroll settings-list">
        <div className="edit-list pipeline-stages-list" role="table" aria-label={t("tableLabel")}>
          <div className="edit-list-head" role="row">
            <span role="columnheader">{t("columnRank")}</span>
            <span role="columnheader">{t("columnStage")}</span>
            <span role="columnheader">{t("columnCards")}</span>
            <span role="columnheader">
              <span className="sr-only">{t("columnActions")}</span>
            </span>
          </div>
          {stages.map((stage, index) => (
            <StageRow key={stage.id} stage={stage} index={index} stages={stages} removable={stages.length > minimum} removing={removingId === stage.id} onRemoving={(open) => setRemovingId(open ? stage.id : null)} renaming={renamingId === stage.id} onRenaming={(open) => setRenamingId(open ? stage.id : null)} saved={saved} menu={menu} />
          ))}
        </div>
      </div>
    </AutosaveList>
  );
}
