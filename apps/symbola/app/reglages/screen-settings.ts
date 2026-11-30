// Lot 74l (G14, C-11, P-22 ; page 33 des maquettes du lot 68) — la section « Réglages · pour toute
// l'agence » du menu « ⋯ » d'un écran, assemblée côté serveur : les textes arrivent tout faits aux menus
// (NFR-02 : rien de plus dans lib/client-messages.ts). Chaque ligne dit ce qu'elle règle et sa portée.
import { getTranslations } from "next-intl/server";
import type { ScreenMenuSection } from "@/app/ui/screen-menu";
import { screenSettingsLines, type SettingsScreenKey } from "./panels";

export async function screenSettingsSection(screen: SettingsScreenKey, input: { isOwner: boolean; eventId?: string; eventName?: string }): Promise<ScreenMenuSection> {
  const t = await getTranslations("SettingsPanel");
  return {
    title: t("menuSection"),
    items: screenSettingsLines(screen, input).map((entry) => ({
      label: t(`lines.${entry.line}.label`),
      hint: t(`lines.${entry.line}.hint`, { event: input.eventName ?? "" }),
      href: entry.href,
      keepScroll: true,
    })),
  };
}
