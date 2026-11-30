"use client";

// Lot 73b (PRE-01, UX-05, UX-13 ; spécification du lot 73, § 5.2 ; maquette 18) — deux commandes de l'écran
// du carnet :
// - le menu « ⋯ » de l'en-tête (lot 74l : le menu commun `ScreenMenu`, dans page.tsx) ;
// - sur téléphone, la barre de filtres repliée derrière « Filtres » : la recherche reste visible, le reste
//   s'ouvre en panneau du bas, qui finit par « Voir les N fiches ». Le panneau du bas commun est au lot 70f
//   (PR #203, pas encore fusionnée) ; en attendant, celui-ci suit sa forme (feuille de style).
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

export function FiltersPanel({ count, active, clearHref, children }: { count: number; active: number; clearHref: string | null; children: ReactNode }) {
  const t = useTranslations("VendorBook");
  const [open, setOpen] = useState(false);
  return (
    <div className="book-filters" data-open={open ? "true" : undefined}>
      <div className="book-filters-phone-head">
        <button type="button" className="button-secondary" aria-expanded={open} onClick={() => setOpen(true)}>
          {active > 0 ? t("filtersButtonCount", { count: active }) : t("filtersButton")}
        </button>
      </div>
      <div className="book-filters-sheet">
        <div className="book-filters-sheet-head">
          <h2>{t("filtersButton")}</h2>
          {clearHref ? (
            <Link href={clearHref} className="button-link">
              {t("clearShort")}
            </Link>
          ) : null}
        </div>
        {children}
        <button type="button" className="button-primary book-filters-done" onClick={() => setOpen(false)}>
          {t("showRecords", { count })}
        </button>
      </div>
    </div>
  );
}
