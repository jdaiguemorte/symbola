// Lot 78b (HUB-14, L16-SEC-02, SEC-20 ; recette du 01/12, R02) — un envoi qui échoue dit lequel des cas il
// est, et ce qui part au relais des erreurs ne porte ni le nom du fichier ni son contenu.
import { describe, expect, it } from "vitest";
import { sendUpload, uploadFailureReport } from "./outcome";

describe("HUB-14 — Un envoi de fichier qui échoue dit pourquoi (lot 78b)", () => {
  it("la demande n'est pas partie (fichier déplacé, réseau) : « non envoyé »", async () => {
    expect(await sendUpload(() => Promise.reject(new TypeError("Failed to fetch")))).toEqual({ kind: "notSent" });
  });

  it("une page d'erreur ou une réponse du proxy : « réponse inattendue », avec son statut", async () => {
    expect(await sendUpload(async () => new Response("<html>502 Bad Gateway</html>", { status: 502 }))).toEqual({ kind: "badResponse", status: 502 });
    expect(await sendUpload(async () => new Response("null", { status: 500 }))).toEqual({ kind: "badResponse", status: 500 });
  });

  it("la route a répondu, même par une erreur : sa réponse passe telle quelle", async () => {
    expect(await sendUpload(async () => Response.json({ error: "tooLarge" }, { status: 413 }))).toEqual({ kind: "answered", state: { error: "tooLarge" } });
    expect(await sendUpload(async () => Response.json({ redirect: "/import/1/pdf" }))).toEqual({ kind: "answered", state: { redirect: "/import/1/pdf" } });
  });

  it("le relais reçoit le cas, la route, la sorte et le poids arrondi du fichier, jamais son nom", () => {
    const form = new FormData();
    form.set("entityType", "event_vendors");
    form.set("file", new File([new Uint8Array(2_345_678)], "vendorlist-nadege.pdf", { type: "application/pdf" }));
    const report = uploadFailureReport({ kind: "notSent" }, "/import/envoi", form);
    expect(report).toEqual({ name: "UploadNotSent", stack: "envoi de fichier : application/pdf, 2.3 Mo", route: "/import/envoi" });
    expect(JSON.stringify(report)).not.toContain("nadege");
    expect(uploadFailureReport({ kind: "badResponse", status: 502 }, "/logo", new FormData()).name).toBe("UploadBadResponse 502");
  });
});
