"use client";

// Lot 63c (UX-09, UX-13 ; ADR 0107, maquette M8) — le panneau latéral des réglages d'un écran : il
// s'ouvre au-dessus de l'écran, qui reste tel quel ; « Fermer », Échap ou le retour du navigateur le
// referment. Sur téléphone, il prend tout l'écran et son bouton dit « Retour à <écran> ».
// Lot 74l (G14, C-11, P-12 ; page 33 des maquettes du lot 68) : il s'intitule « Réglages de « <écran> » » ;
// en tête, « Pour cet écran », les rubriques de l'écran en bascule à l'encre (M8) quand il y en a plusieurs ;
// dessous, la rubrique choisie, qui s'enregistre comme dans les Paramètres ; en bas, « Voir dans les
// Paramètres », qui ouvre la rubrique entière avec un retour ici. Textes en propriétés, tout faits côté
// serveur (NFR-02).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useHelpContext } from "@/app/help-context";
import { SettingsPanelScope } from "./screen-main";

export type SettingsPanelWords = {
  title: string;
  back: string;
  close: string;
  forScreen: string;
  seeAll: string;
  seeAllHint: string;
};

export type SettingsPanelRubric = { key: string; label: string; href: string; current: boolean };

export function SettingsPanel({ words, rubrics, fullHref, fallbackHref, notice, children }: { words: SettingsPanelWords; rubrics: SettingsPanelRubric[]; fullHref: string; fallbackHref: string; notice?: string | undefined; children: ReactNode }) {
  const router = useRouter();
  const panelRef = useRef<HTMLElement>(null);
  const help = useHelpContext();

  useEffect(() => {
    // Un seul panneau à droite (lot 39c) : l'aide de l'écran se ferme.
    if (help?.open) help.toggle();
    panelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function close() {
    // Ouvert depuis un écran de l'app : on y revient tel quel ; sinon, l'écran d'où vient le panneau.
    if (window.history.length > 1) router.back();
    else router.push(fallbackHref);
  }

  return (
    <aside ref={panelRef} className="side-panel settings-panel" aria-label={words.title} tabIndex={-1} data-settings-panel="">
      <div className="settings-panel-bar">
        <p className="settings-panel-title">{words.title}</p>
        <button type="button" className="button-ghost" onClick={close}>
          <span className="settings-panel-back-mobile">‹ {words.back}</span>
          <span className="settings-panel-back-desktop">{words.close}</span>
        </button>
      </div>
      {rubrics.length > 1 ? (
        <div className="settings-panel-rubrics">
          <p className="settings-panel-for-screen">{words.forScreen}</p>
          <nav aria-label={words.forScreen} className="segmented">
            {rubrics.map((rubric) => (
              // Une bascule : l'histoire du navigateur garde l'écran d'origine, que « Fermer » retrouve.
              <Link key={rubric.key} href={rubric.href} replace scroll={false} aria-current={rubric.current ? "page" : undefined}>
                {rubric.label}
              </Link>
            ))}
          </nav>
        </div>
      ) : null}
      {notice ? <p className="settings-panel-notice">{notice}</p> : null}
      <SettingsPanelScope>{children}</SettingsPanelScope>
      <p className="settings-panel-full">
        <Link href={fullHref}>{words.seeAll}</Link> <span className="meta">{words.seeAllHint}</span>
      </p>
    </aside>
  );
}
