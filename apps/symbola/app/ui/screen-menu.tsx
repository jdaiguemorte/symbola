"use client";

// Lot 74c (UX-08, C-69, P-05, P-08 ; spécification du lot 74, § 6.3 ; page 24 des maquettes du lot 68) — le menu
// « ⋯ » de l'en-tête d'un écran, sur le procédé du lot 70 (TaskPopover, classes `task-menu`) : celui de la liste
// des évènements et du carnet, sans variante. Tant qu'un écran est vide, ses commandes d'en-tête y passent : le
// seul bouton plein est celui de l'état vide. Des commandes, puis des sections titrées (« Réglages » : le lot 74l
// y ajoute la sienne). Les textes arrivent en propriétés, déjà traduits côté serveur (NFR-02 : rien de plus dans
// lib/client-messages.ts).
// Lot 74l (G14, C-11) : c'est le menu « ⋯ » des écrans, vides ou non (Tâches, Évènements, Devis et factures,
// Encaissements, carnet, onglets de la fiche) ; la section « Réglages » (app/reglages/screen-settings.ts) y
// vient en dernier. Une ligne peut dire sa portée (`hint`) ; une ligne « téléphone » (`phoneOnly`) ne se voit
// que sur téléphone (les vues de la liste des évènements). Le menu du programme, qui ouvre des fenêtres,
// garde le sien et rend la même section par `ScreenMenuSectionView`.
import Link from "next/link";
import { useRef } from "react";
import { TaskPopover, usePopover } from "@/app/ui/task-popover";

export type ScreenMenuItem = {
  label: string;
  href: string;
  // Un fichier (un export) : un vrai lien, sans navigation de l'app.
  download?: boolean;
  // Un panneau ouvert par-dessus l'écran (réglages, création) : la page ne remonte pas.
  keepScroll?: boolean;
  // La phrase sous le libellé : ce que la ligne règle, sa portée.
  hint?: string;
  // Une ligne qui ne se montre que sur téléphone (lot 72f : les autres vues de la liste).
  phoneOnly?: boolean;
};
export type ScreenMenuSection = { title: string; items: ScreenMenuItem[] };

export function ScreenMenu({ label, items, sections = [] }: { label: string; items: ScreenMenuItem[]; sections?: ScreenMenuSection[] }) {
  const menu = usePopover();
  const button = useRef<HTMLButtonElement>(null);
  const filled = sections.filter((section) => section.items.length > 0);
  if (items.length === 0 && filled.length === 0) return null;
  const firstShown = items.findIndex((item) => !item.phoneOnly);
  const entry = (item: ScreenMenuItem, first: boolean) => <ScreenMenuEntry key={item.href} item={item} first={first} close={menu.close} />;
  return (
    <span className="screen-menu">
      <button ref={button} type="button" className="task-menu-button vendor-header-menu" aria-haspopup="menu" aria-controls={menu.id} aria-label={label} onClick={() => menu.open(button.current)}>
        <span aria-hidden="true">⋯</span>
      </button>
      <TaskPopover handle={menu} label={label} className="task-menu">
        <div role="menu" aria-label={label}>
          {/* Le focus va à la première ligne visible partout (pas à une vue « téléphone »). */}
          {items.map((item, index) => entry(item, index === firstShown))}
          {filled.map((section, index) => (
            <ScreenMenuSectionView key={section.title} section={section} separator={items.length > 0 || index > 0} autofocus={items.length === 0 && index === 0} close={menu.close} />
          ))}
        </div>
      </TaskPopover>
    </span>
  );
}

function ScreenMenuEntry({ item, first, close }: { item: ScreenMenuItem; first: boolean; close: () => void }) {
  const className = item.phoneOnly ? "vendor-menu-phone" : undefined;
  const content = (
    <>
      <span>{item.label}</span>
      {item.hint ? <span className="task-menu-hint">{item.hint}</span> : null}
    </>
  );
  return item.download ? (
    <a role="menuitem" href={item.href} className={className} data-autofocus={first ? true : undefined} onClick={() => close()}>
      {content}
    </a>
  ) : (
    <Link role="menuitem" href={item.href} className={className} {...(item.keepScroll ? { scroll: false } : {})} data-autofocus={first ? true : undefined} onClick={() => close()}>
      {content}
    </Link>
  );
}

// Une section titrée du menu (« Réglages · pour toute l'agence ») : un trait, l'intertitre, ses lignes.
export function ScreenMenuSectionView({ section, separator, autofocus, close }: { section: ScreenMenuSection; separator: boolean; autofocus: boolean; close: () => void }) {
  if (section.items.length === 0) return null;
  return (
    <div role="group" aria-label={section.title}>
      {separator ? <hr className="task-menu-separator" /> : null}
      <p className="task-menu-section" aria-hidden="true">
        {section.title}
      </p>
      {section.items.map((item, position) => (
        <ScreenMenuEntry key={item.href} item={item} first={autofocus && position === 0} close={close} />
      ))}
    </div>
  );
}
