"use client";

// Lot 72f (EVT-07, UX-05, UX-13 ; C-29, C-81, G14 ; page 17 des maquettes du lot 68) — deux commandes de la
// liste des évènements, sur le modèle du carnet (lot 73b) :
// - le menu « ⋯ » de l'en-tête (lot 74l : le menu commun `ScreenMenu`, dans events-header.tsx) ;
// - sur téléphone, les filtres repliés derrière « Filtres » (avec le nombre de filtres posés) : la période
//   reste visible, le reste s'ouvre en panneau du bas, qui finit par « Voir les N évènements ».
// Les textes arrivent en propriétés (espace « EventsList », gardé côté serveur : NFR-02).
import Link from "next/link";
import { useState, type ReactNode } from "react";

export function EventsFiltersPanel({ button, title, done, clear, children }: { button: string; title: string; done: string; clear: { href: string; label: string } | null; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="events-filters book-filters" data-open={open ? "true" : undefined}>
      <div className="book-filters-sheet">
        <div className="book-filters-sheet-head">
          <h2>{title}</h2>
          {clear ? (
            <Link href={clear.href} className="button-link" onClick={() => setOpen(false)}>
              {clear.label}
            </Link>
          ) : null}
        </div>
        {children}
        <button type="button" className="button-primary book-filters-done" onClick={() => setOpen(false)}>
          {done}
        </button>
      </div>
      <button type="button" className="button-secondary events-filters-open" aria-expanded={open} onClick={() => setOpen(true)}>
        {button}
      </button>
    </div>
  );
}
