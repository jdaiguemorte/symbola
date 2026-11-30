"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { getPlannerAuthContext } from "@/lib/auth-context";
import { confirmImport } from "@/lib/import/apply";
import { setEventSheetStatuses } from "@/lib/import/matching";
import { correctImportRow, setImportRowsAside } from "@/lib/import/corrections";
import { takeoverBackLink } from "@/lib/takeover/flow";
import { isValidId } from "../../access";

// Lot 71g (HUB-14 ; maquette 12, « Échec pendant l'écriture ») : `retry`, le bouton « Réessayer » d'un
// échec où rien n'a été écrit et où les choix sont gardés.
export type ConfirmFormState = { error?: string; retry?: string };

// IMP-05 — confirmation : tout est écrit, ou rien.
export async function confirmImportAction(_prevState: ConfirmFormState, formData: FormData): Promise<ConfirmFormState> {
  const t = await getTranslations("Import");
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return { error: t("unauthenticated") };
  const importId = String(formData.get("importId") ?? "");
  if (!isValidId(importId)) return { error: t("importNotFound") };
  const defaultProspectSourceId = String(formData.get("defaultProspectSourceId") ?? "") || null;

  let result;
  try {
    result = await confirmImport({
      organizationId: auth.user.organizationId,
      userId: auth.user.id,
      importId,
      defaultProspectSourceId,
      locale: (await getLocale()) === "en" ? "en" : "fr",
    });
  } catch (error) {
    // Rien n'a été écrit (transaction annulée) ; journalisé sans donnée personnelle.
    console.error("confirmation d'import échouée", { organizationId: auth.user.organizationId, importId, error: error instanceof Error ? error.message : "inconnue" });
    const tErrors = await getTranslations("ImportErrors");
    return { error: tErrors("writeFailed"), retry: tErrors("retry") };
  }
  if (result.status === "not_found") return { error: t("importNotFound") };
  if (result.status === "invalid_default_source") return { error: t("defaultSourceRequired") };
  if (result.status === "blocked") return { error: t("confirmBlocked") };
  revalidatePath("/import");
  // Lot 71b (HUB-14) : l'import d'une reprise y revient, avec le message de retour du lot 70b.
  const back = await takeoverBackLink(auth.user.organizationId, importId);
  if (back) {
    revalidatePath(back.href);
    redirect(`${back.href}?importe=${importId}`);
  }
  redirect(`/import/${importId}/journal`);
}

// Lot 14c (décision J) — statut de chaque événement à créer depuis une fiche. Lot 63a (HUB-14,
// recette du 21/11) : enregistré à chaque choix, une ligne à la fois. L'ancien formulaire et son
// bouton « Enregistrer les statuts » étaient remis à zéro par React après l'action : la liste
// réaffichait le statut lu dans le fichier alors que le choix était bien enregistré.
export async function saveSheetStatusAction(importId: string, rowIndex: number, status: string): Promise<boolean> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return false;
  if (!isValidId(importId) || !Number.isInteger(rowIndex) || rowIndex < 0) return false;
  const saved = await setEventSheetStatuses(auth.user.organizationId, importId, [{ rowIndex, status }]);
  if (saved) revalidatePath(`/import/${importId}/confirmation`);
  return saved;
}

// Lot 71g (HUB-14, P-03 ; maquette 12, « Lignes à corriger ») — une valeur corrigée à « Vérifier ». La
// valeur repasse côté serveur par la validation (Zod, puis la règle du champ) et par la neutralisation ;
// refusée, rien n'est écrit et l'écran le dit sous la ligne.
export async function correctImportRowAction(formData: FormData): Promise<void> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return;
  const importId = String(formData.get("importId") ?? "");
  if (!isValidId(importId)) return;
  const input = { rowIndex: formData.get("rowIndex"), fieldKey: formData.get("fieldKey"), value: formData.get("value") ?? "" };
  const result = await correctImportRow(auth.user.organizationId, importId, input);
  revalidatePath(`/import/${importId}/confirmation`);
  if (result.status === "invalid") {
    const row = result.rowIndex ?? "";
    redirect(`/import/${importId}/confirmation?ligne=${row}&refus=1#lignes-a-corriger`);
  }
  redirect(`/import/${importId}/confirmation#lignes-a-corriger`);
}

// « Laisser ces lignes de côté » (toutes, ou une seule à 375 px), ou « Les reprendre ».
export async function setImportRowsAsideAction(formData: FormData): Promise<void> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return;
  const importId = String(formData.get("importId") ?? "");
  if (!isValidId(importId)) return;
  const which = String(formData.get("rows") ?? "");
  const rowIndexes = which === "all" ? ("all" as const) : which.split(",").filter(Boolean).map(Number);
  await setImportRowsAside(auth.user.organizationId, importId, { rowIndexes, aside: formData.get("aside") !== "0" });
  revalidatePath(`/import/${importId}/confirmation`);
  redirect(`/import/${importId}/confirmation#lignes-a-corriger`);
}
