"use client";

// Lot 16 (L16-HUB-19, ADR 0039), revu au lot 63f (ADR 0104), au lot 74d (C-06 ; page 25 des maquettes du
// lot 68) et au lot 74e (C-05, C-06 ; page 26) — le panneau de l'aide d'un écran ou d'une fenêtre, ouvert par
// son « ? ». En tête, « Aide · {écran} » et « Fermer » ; puis, quand l'écran a une visite guidée, « Revoir la
// visite de cet écran », son nombre de bulles et sa durée, et « Lancer » ; puis les blocs de l'aide (passés
// par l'écran) ou, à défaut, son texte. Un écran sans visite ne la promet pas.
//
// À 1 100 px et plus, le panneau est rangé à droite et l'écran se resserre à côté : rien n'est bloqué. En
// dessous, il est posé par-dessus (ou prend tout l'écran sur téléphone) : le focus y reste (Tab et Maj+Tab
// tournent dans le panneau). Échap ferme, partout.
import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";

export type HelpDrawerLabels = {
  panel: string;
  close: string;
  // « Revoir la visite de cet écran », « 3 bulles, 1 minute », « Lancer ».
  replay: string;
  replayMeta?: string;
  replayStart?: string;
};

// Sous cette largeur, le panneau est posé par-dessus l'écran (globals.css) : le focus y est gardé.
export const HELP_DRAWER_OVERLAY_QUERY = "(max-width: 1099.98px)";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function HelpDrawer({
  open,
  intro,
  labels,
  onClose,
  onReplay,
  extra,
  children,
  className,
  captureEscape = false,
}: {
  open: boolean;
  intro?: string;
  labels: HelpDrawerLabels;
  onClose: () => void;
  // Absent : l'écran n'a pas de visite guidée.
  onReplay?: (() => void) | undefined;
  extra?: ReactNode;
  // Les blocs de l'aide (lot 74e) ; sans eux, le texte de l'écran et son action propre.
  children?: ReactNode;
  className?: string;
  // Dans une fenêtre (<dialog>) : Échap ferme l'aide seule, pas la fenêtre et sa saisie.
  captureEscape?: boolean;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const replayId = useId();

  useEffect(() => {
    if (!open) return;
    titleRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (captureEscape) {
        event.preventDefault();
        event.stopPropagation();
      }
      onClose();
    };
    document.addEventListener("keydown", onKeyDown, captureEscape);
    return () => document.removeEventListener("keydown", onKeyDown, captureEscape);
  }, [open, onClose, captureEscape]);

  // Posé par-dessus l'écran : Tab ne sort pas du panneau.
  const trapFocus = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== "Tab" || !panelRef.current) return;
    if (typeof window.matchMedia === "function" && !window.matchMedia(HELP_DRAWER_OVERLAY_QUERY).matches) return;
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === titleRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (!open) return null;
  return (
    <aside ref={panelRef} className={className ? `help-drawer ${className}` : "help-drawer"} aria-label={labels.panel} onKeyDown={trapFocus}>
      <div className="help-drawer-head">
        <h2 id={titleId} ref={titleRef} tabIndex={-1}>
          {labels.panel}
        </h2>
        <button type="button" className="help-drawer-close" onClick={onClose} aria-label={labels.close}>
          <span className="help-drawer-close-icon" aria-hidden="true">
            ×
          </span>
          <span className="help-drawer-close-text" aria-hidden="true">
            {labels.close}
          </span>
        </button>
      </div>
      {onReplay ? (
        <div className="help-drawer-tour">
          <p id={replayId} className="help-drawer-tour-text">
            <strong>{labels.replay}</strong>
            {labels.replayMeta ? <span className="help-drawer-tour-meta">{labels.replayMeta}</span> : null}
          </p>
          <button type="button" className="button-secondary help-drawer-replay" onClick={onReplay} aria-describedby={replayId}>
            {labels.replayStart ?? labels.replay}
          </button>
        </div>
      ) : null}
      {children ?? (
        <>
          {intro ? <p className="help-drawer-intro">{intro}</p> : null}
          {extra ? <div className="help-drawer-extra">{extra}</div> : null}
        </>
      )}
    </aside>
  );
}
