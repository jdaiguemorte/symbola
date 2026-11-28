// Lot 73e (SEC-14 à SEC-17, POR-10 ; spécification du lot 73, § 5.5, abus) — le lien d'un prestataire, l'espace
// des mariés, les réponses des invités et les partages ne lisent jamais la relance notée ni sa note : aucun de
// leurs fichiers n'appelle la fenêtre « Relancer… », ses actions ou ses lectures. Contrôle sur les sources,
// sans base.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const APP = join(import.meta.dirname, "..", "..", "app");
const THIRD_PARTY_SPACES = ["prestataire", "portail", "lien", "rsvp", "partage", "reserver"];
const FORBIDDEN = ["vendor-reminder", "VendorReminderButton", "vendorReminderDraftAction", "noteVendorReminderAction", "undoVendorReminderAction", "listLastVendorReminders", "loadReminderContext", "recordVendorReminder"];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
  });
}

describe("SEC-14 — Les espaces des tiers ne voient pas la relance notée (lot 73e)", () => {
  it("aucun fichier du lien d'un prestataire, de l'espace des mariés ni des invités n'appelle la relance", () => {
    const files = THIRD_PARTY_SPACES.flatMap((space) => sources(join(APP, space)));
    expect(files.length).toBeGreaterThan(10);
    const found = files.flatMap((file) => {
      const text = readFileSync(file, "utf8");
      return FORBIDDEN.filter((name) => text.includes(name)).map((name) => `${file.slice(APP.length + 1)} : ${name}`);
    });
    expect(found).toEqual([]);
  });
});
