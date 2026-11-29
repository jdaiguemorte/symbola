"use client";

// Lot 74k (HUB-12, § 6.10 ; maquette 32) — un réglage ouvert depuis la recherche s'ouvre à sa ligne : l'adresse
// porte l'identifiant de la ligne (`#reglage-soonDays`, `#tva-debits`) ; à l'arrivée, la ligne vient au milieu
// de l'écran, reçoit le focus (le clavier et le lecteur d'écran y sont) et reste mise en évidence quelques
// secondes. Posé par l'en-tête des écrans de réglage seulement (settings-header.tsx) : rien ailleurs.
import { useEffect } from "react";

const FOUND_CLASS = "setting-found";
const HIGHLIGHT_MS = 4000;

function showLine(): (() => void) | undefined {
  const id = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  if (!id) return undefined;
  const line = document.getElementById(id);
  if (!line) return undefined;
  if (!line.hasAttribute("tabindex") && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(line.tagName)) line.setAttribute("tabindex", "-1");
  line.scrollIntoView({ block: "center" });
  line.focus({ preventScroll: true });
  line.classList.add(FOUND_CLASS);
  const timer = window.setTimeout(() => line.classList.remove(FOUND_CLASS), HIGHLIGHT_MS);
  return () => {
    window.clearTimeout(timer);
    line.classList.remove(FOUND_CLASS);
  };
}

export function SettingLineFocus() {
  useEffect(() => {
    let undo = showLine();
    const onHash = () => {
      undo?.();
      undo = showLine();
    };
    window.addEventListener("hashchange", onHash);
    return () => {
      window.removeEventListener("hashchange", onHash);
      undo?.();
    };
  }, []);
  return null;
}
