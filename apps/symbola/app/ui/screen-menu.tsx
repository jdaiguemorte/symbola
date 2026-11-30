"use client";

// Lot 74c (UX-08, C-69, P-05, P-08 ; spécification du lot 74, § 6.3 ; page 24 des maquettes du lot 68) — le menu
// « ⋯ » de l'en-tête d'un écran, sur le procédé du lot 70 (TaskPopover, classes `task-menu`) : celui de la liste
// des évènements et du carnet, sans variante. Tant qu'un écran est vide, ses commandes d'en-tête y passent : le
// seul bouton plein est celui de l'état vide. Des commandes, puis des sections titrées (« Réglages » : le lot 74l
// y ajoute la sienne). Les textes arrivent en propriétés, déjà traduits côté serveur (NFR-02 : rien de plus dans
// lib/client-messages.ts).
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
};
export type ScreenMenuSection = { title: string; items: ScreenMenuItem[] };

export function ScreenMenu({ label, items, sections = [] }: { label: string; items: ScreenMenuItem[]; sections?: ScreenMenuSection[] }) {
  const menu = usePopover();
  const button = useRef<HTMLButtonElement>(null);
  const filled = sections.filter((section) => section.items.length > 0);
  if (items.length === 0 && filled.length === 0) return null;
  const entry = (item: ScreenMenuItem, first: boolean) =>
    item.download ? (
      <a key={item.href} role="menuitem" href={item.href} data-autofocus={first ? true : undefined} onClick={() => menu.close()}>
        <span>{item.label}</span>
      </a>
    ) : (
      <Link key={item.href} role="menuitem" href={item.href} {...(item.keepScroll ? { scroll: false } : {})} data-autofocus={first ? true : undefined} onClick={() => menu.close()}>
        <span>{item.label}</span>
      </Link>
    );
  return (
    <span className="screen-menu">
      <button ref={button} type="button" className="task-menu-button vendor-header-menu" aria-haspopup="menu" aria-controls={menu.id} aria-label={label} onClick={() => menu.open(button.current)}>
        <span aria-hidden="true">⋯</span>
      </button>
      <TaskPopover handle={menu} label={label} className="task-menu">
        <div role="menu" aria-label={label}>
          {items.map((item, index) => entry(item, index === 0))}
          {filled.map((section, index) => (
            <div key={section.title} role="group" aria-label={section.title}>
              {items.length > 0 || index > 0 ? <hr className="task-menu-separator" /> : null}
              <p className="task-menu-section" aria-hidden="true">
                {section.title}
              </p>
              {section.items.map((item, position) => entry(item, items.length === 0 && index === 0 && position === 0))}
            </div>
          ))}
        </div>
      </TaskPopover>
    </span>
  );
}
