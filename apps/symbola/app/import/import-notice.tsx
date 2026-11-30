"use client";

// Lot 71g (HUB-14, P-16, P-18 ; maquette 12) — le message d'un fichier refusé, sous la zone de dépôt, sur le
// modèle de l'erreur de saisie (lot 70b) : « ! », « Erreur : » et ce qui ne va pas, puis la suite proposée
// et ses boutons ; « Choisir un autre fichier » reste à côté. Annoncé aux lecteurs d'écran (rôle « alert »).
// Les textes arrivent déjà écrits par le serveur.
import Link from "next/link";
import type { ImportNotice, ImportNoticeAction } from "./notice";

export function ImportNoticeBox({ notice, onResubmit, onChooseFile }: { notice: ImportNotice; onResubmit: (action: Extract<ImportNoticeAction, { kind: "resubmit" }>) => void; onChooseFile: () => void }) {
  return (
    <div className="import-notice" role="alert">
      <p className="import-notice-message">
        <span className="field-error-icon" aria-hidden="true">
          !
        </span>
        <span>{notice.message}</span>
      </p>
      {notice.question ? <p className="import-notice-question">{notice.question}</p> : null}
      {notice.detail ? <p className="meta">{notice.detail}</p> : null}
      {notice.actions.length > 0 ? (
        <div className="import-notice-actions">
          {notice.actions.map((action, index) => {
            const primary = index === 0 && action.kind !== "chooseFile";
            if (action.kind === "link") {
              return (
                <Link key={action.label} href={action.href} className={primary ? "button-link button-link-primary" : "button-link"}>
                  {action.label}
                </Link>
              );
            }
            return (
              <button key={action.label} type="button" className={primary ? "button-primary" : undefined} onClick={() => (action.kind === "resubmit" ? onResubmit(action) : onChooseFile())}>
                {action.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
