"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { takeoverBackLink } from "@/lib/takeover/flow";
import { appDatabase } from "@symbola/db/client";
import { cancelImport, retryImportJob } from "@/modules/hub/service";
import { getPlannerAuthContext } from "@/lib/auth-context";
import { isValidId } from "./access";
import type { ImportNotice } from "./notice";

// Lot 63b (HUB-14, UX-15) : ce que la lecture a trouvé, montré par la fenêtre de chargement pendant
// que l'étape suivante se prépare (doublons, aperçu).
// Lot 71g (HUB-14, P-16) : `notice`, le message d'un fichier refusé et ses boutons (app/import/notice.ts).
export type StartImportFormState = { error?: string; redirect?: string; reading?: { rows: number; columns: number; recognized: number }; notice?: ImportNotice };

export async function cancelImportAction(formData: FormData): Promise<void> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return;
  const importId = String(formData.get("importId") ?? "");
  if (!isValidId(importId)) return;

  const db = appDatabase();
  // Lot 71c (C-59) : retour à la page d'où l'on vient (la reprise, sinon « Reprendre et importer »).
  const back = await takeoverBackLink(auth.user.organizationId, importId);
  await cancelImport(db, auth.user.organizationId, importId);
  revalidatePath("/import");
  if (back) {
    revalidatePath(back.href);
    redirect(`${back.href}?abandonne=1`);
  }
  redirect("/import?abandonne=1");
}

// Lot 15 (IMP-10) — relancer un traitement de fond en échec (lecture des
// fiches, placement sur la carte) : il reprend là où il s'était arrêté.
export async function retryImportJobAction(formData: FormData): Promise<void> {
  const auth = await getPlannerAuthContext();
  if (auth.status !== "authenticated" || !auth.user.organizationId) return;
  const importId = String(formData.get("importId") ?? "");
  const jobId = String(formData.get("jobId") ?? "");
  if (!isValidId(importId) || !isValidId(jobId)) return;
  const db = appDatabase();
  await retryImportJob(db, auth.user.organizationId, jobId);
  revalidatePath(`/import/${importId}`);
  revalidatePath(`/import/${importId}/journal`);
}
