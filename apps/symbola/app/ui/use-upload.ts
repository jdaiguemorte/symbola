"use client";

// Lot 16 (L16-SEC-02, ADR 0044) — un formulaire d'envoi de fichier poste vers sa
// route dédiée (lib/uploads/receive.ts) au lieu d'une action serveur, et garde
// le même usage que useActionState : [état, action du formulaire, envoi en
// cours]. Après une réussite, l'écran se recharge ; une adresse renvoyée par
// la route y mène.
// Lot 78b (recette du 01/12, R02) : un échec dit lequel des deux cas il est, sans accuser la connexion à
// tort, et il est signalé au relais des erreurs (lib/uploads/outcome.ts).
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { newErrorReference } from "@/lib/error-reference";
import { sendUpload, uploadFailureReport } from "@/lib/uploads/outcome";
import type { UploadState } from "@/lib/uploads/state";

function reportFailure(report: { name: string; stack: string; route: string }): void {
  try {
    void fetch("/api/erreurs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reference: newErrorReference(), ...report }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Pas de réseau : rien à faire de plus, le message est déjà à l'écran.
  }
}

export function useUploadAction<State extends UploadState>(endpoint: string): [Awaited<State>, (formData: FormData) => void, boolean] {
  const router = useRouter();
  const t = useTranslations("Upload");
  return useActionState<State, FormData>(async (_previous, formData) => {
    const outcome = await sendUpload<State>(() => fetch(endpoint, { method: "POST", body: formData, headers: { Accept: "application/json" } }));
    if (outcome.kind !== "answered") {
      reportFailure(uploadFailureReport(outcome, endpoint, formData));
      return { error: t(outcome.kind === "notSent" ? "notSent" : "serverFailed") } as State;
    }
    const state = outcome.state;
    if (state.redirect) router.push(state.redirect);
    else if (!state.error) router.refresh();
    return state;
  }, {} as Awaited<State>);
}
