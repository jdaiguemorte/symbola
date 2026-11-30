// Lot 63c (UX-09 ; ADR 0107) — /reglages/<écran> ouvert directement (rechargement, nouvel onglet) : la
// rubrique entière, qui garde son « Retour ». Sur ordinateur, la navigation depuis un écran est
// interceptée par app/@panel et ouvre le panneau.
// Lot 74l (G14, C-11) : la rubrique choisie, avec « ‹ Retour à <écran> » (au même mariage). Une clé
// inconnue, une rubrique voisine ou un mariage mal formé ou d'une autre organisation : page inexistante.
import { notFound, redirect } from "next/navigation";
import { requirePlanner } from "@/lib/guards";
import { getEvent } from "@/modules/events/service";
import { readSettingsPanel, rubricWithReturnHref } from "../panels";

export default async function SettingsPanelRedirect({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const auth = await requirePlanner();
  const { key } = await params;
  const target = readSettingsPanel(key, await searchParams, auth.user.role === "owner");
  if (!target) notFound();
  // Un mariage d'une autre organisation, ou qui n'existe pas : rien ne le distingue d'une page inexistante.
  if (target.eventId && !(await getEvent(auth.user.organizationId, target.eventId))) notFound();
  redirect(rubricWithReturnHref(target));
}
