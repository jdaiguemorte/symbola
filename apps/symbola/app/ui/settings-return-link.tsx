"use client";

// Lot 74l (P-12, C-11 ; page 33 des maquettes du lot 68) — « ‹ Retour à <écran> » en tête d'une rubrique ouverte
// par « Voir dans les Paramètres » depuis le panneau d'un écran : l'adresse ne porte que des clés (l'écran,
// et pour une fiche l'identifiant du mariage) ; un retour inconnu ou mal formé n'affiche rien. Les mots
// viennent du serveur (NFR-02).
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { readSettingsReturn, type SettingsBackKey } from "@/app/reglages/panels";

export function SettingsReturnLink({ labels }: { labels: Record<SettingsBackKey, string> }) {
  const params = useSearchParams();
  const target = readSettingsReturn(params.get("retour"), params.get("mariage"));
  if (!target) return null;
  return (
    <p className="settings-return">
      <Link href={target.href}>‹ {labels[target.back]}</Link>
    </p>
  );
}
