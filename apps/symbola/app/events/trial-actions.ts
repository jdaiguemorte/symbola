"use server";

// AIDE-02 — supprimer le mariage d'exemple et toutes ses données. Lot 74c (HUB-10, B13) : il s'ouvre par
// exploreExampleAction (app/demarrage/pret/actions.ts), le seul évènement fictif de 30 jours ; l'essai guidé n'existe plus.
import { redirect } from "next/navigation";
import { endTrial } from "@/lib/demo-purge";
import { getPlannerAuthContext } from "@/lib/auth-context";
import { isValidId } from "./module-access";

export async function endTrialAction(formData: FormData): Promise<void> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) redirect("/login");
  const eventId = String(formData.get("eventId") ?? "");
  // Toutes les données de l'essai, budget compris (lib/demo-purge.ts).
  if (isValidId(eventId)) await endTrial(auth.user.organizationId, eventId);
  redirect("/events?essai=termine");
}

// Lot 33b (HUB-10, D10) — « Supprimer l'exemple », proposé sur le premier évènement réel : l'exemple
// part avec toutes ses données, puis la planner revient sur l'évènement qu'elle vient de créer.
// endTrial ne touche jamais un évènement réel.
export async function removeExampleAction(formData: FormData): Promise<void> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) redirect("/login");
  const eventId = String(formData.get("eventId") ?? "");
  const returnTo = String(formData.get("returnTo") ?? "");
  if (isValidId(eventId)) await endTrial(auth.user.organizationId, eventId);
  redirect(isValidId(returnTo) ? `/events/${returnTo}?exemple=supprime` : "/events?essai=termine");
}
