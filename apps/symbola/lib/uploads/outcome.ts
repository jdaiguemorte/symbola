// Lot 78b (HUB-14, L16-SEC-02, ADR 0044, SEC-20 ; recette du 01/12, R02) — ce qu'un envoi de fichier a
// donné, vu du navigateur. Trois cas, que l'écran ne confond plus : la demande n'est pas partie (fichier
// déplacé ou modifié après avoir été choisi, réseau coupé), le serveur a répondu autre chose que l'état
// attendu (page d'erreur, proxy), ou la route a répondu. Sans dépendance au navigateur : testé seul.
import type { UploadState } from "./state";

export type UploadOutcome<State extends UploadState> =
  | { kind: "answered"; state: State }
  | { kind: "notSent" }
  | { kind: "badResponse"; status: number };

export async function sendUpload<State extends UploadState>(send: () => Promise<Response>): Promise<UploadOutcome<State>> {
  let response: Response;
  try {
    response = await send();
  } catch {
    return { kind: "notSent" };
  }
  try {
    const state = (await response.json()) as unknown;
    if (state === null || typeof state !== "object" || Array.isArray(state)) return { kind: "badResponse", status: response.status };
    return { kind: "answered", state: state as State };
  } catch {
    return { kind: "badResponse", status: response.status };
  }
}

// Ce que le relais des erreurs reçoit (app/api/erreurs) : le cas, le statut, la route d'envoi, la sorte et
// le poids arrondi du fichier ; jamais son nom ni son contenu (SEC-20).
export function uploadFailureReport(outcome: Exclude<UploadOutcome<UploadState>, { kind: "answered" }>, endpoint: string, formData: FormData): { name: string; stack: string; route: string } {
  const file = [...formData.values()].find((value): value is File => typeof value === "object" && value !== null && "size" in value && "type" in value);
  const size = file ? `${Math.max(0.1, Math.round(file.size / 100_000) / 10)} Mo` : "aucun fichier";
  const kind = file ? file.type || "type inconnu" : "";
  return {
    name: outcome.kind === "notSent" ? "UploadNotSent" : `UploadBadResponse ${outcome.status}`,
    stack: `envoi de fichier : ${[kind, size].filter(Boolean).join(", ")}`,
    route: endpoint,
  };
}
