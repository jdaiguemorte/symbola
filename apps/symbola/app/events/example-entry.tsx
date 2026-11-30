// Lot 74c (HUB-10, ARC-13, DAT-10 ; C-10, choix B13 ; spécification du lot 74, § 6.3, critère 5) — « Ouvrir un
// mariage d'exemple », partout où l'on proposait l'essai guidé : un seul mariage d'exemple de 30 jours (budget,
// rétroplanning, programme), rouvert s'il existe déjà (« Revoir le mariage d'exemple »), jamais doublé. Contrôles
// côté serveur dans exploreExampleAction (session de l'équipe, organisation, module Évènements).
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { exploreExampleAction } from "@/app/demarrage/pret/actions";

export async function ExampleEntry({ example, look = "link", to }: { example: { eventId: string } | null; look?: "link" | "button"; to?: "devis" }) {
  const t = await getTranslations("EmptyStates");
  const href = example ? `/events/${example.eventId}${to === "devis" ? "?onglet=devis" : ""}` : null;
  const label = to === "devis" ? t("quotes.openExample") : t(example ? "reopenExample" : "openExample");
  if (href) {
    return (
      <Link href={href} className={look === "button" ? "button-link" : undefined} data-closes-help="">
        {label}
      </Link>
    );
  }
  return (
    <form action={exploreExampleAction} className="example-entry" data-closes-help="">
      {to ? <input type="hidden" name="to" value={to} /> : null}
      <button type="submit" className={look === "button" ? "button-secondary" : "link-button"}>
        {label}
      </button>
    </form>
  );
}
