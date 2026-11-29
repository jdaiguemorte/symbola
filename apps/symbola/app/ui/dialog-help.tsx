"use client";

// Lot 74e (HUB-11, UX-14 ; spécification du lot 74, § 6.5 ; maquette 26, « Sur un formulaire » ; C-05, C-06,
// PC-08) — le « ? » d'une fenêtre, dans son en-tête, à côté de la croix : il ouvre l'aide de cette fenêtre,
// pas celle de l'écran du dessous ; elle répond champ par champ et ne promet aucune visite. Le panneau vit
// dans la fenêtre (<dialog> modal) : il reste utilisable, et la saisie n'est jamais touchée. Échap ferme
// l'aide seule ; le focus revient au « ? ». Le contenu n'est lu qu'à l'ouverture.
import dynamic from "next/dynamic";
import { useCallback, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { HelpDrawer } from "@symbola/ui";

const ScreenHelpPanel = dynamic(() => import("../screen-help-panel").then((module) => module.ScreenHelpPanel), { ssr: false });

export function DialogHelp({ helpKey, title, toggleLabel }: { helpKey: string; title: string; toggleLabel: string }) {
  const t = useTranslations("HelpUi");
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    buttonRef.current?.focus();
  }, []);
  return (
    <>
      <button ref={buttonRef} type="button" className="window-help" aria-expanded={open} aria-label={toggleLabel} title={toggleLabel} onClick={() => (open ? close() : setOpen(true))}>
        ?
      </button>
      <HelpDrawer open={open} className="help-drawer-dialog" captureEscape labels={{ panel: t("panel", { screen: title }), close: t("close"), replay: t("replay") }} onClose={close}>
        <ScreenHelpPanel helpKey={helpKey} kind="dialog" fallbackBody="" hasTour={false} />
      </HelpDrawer>
    </>
  );
}
