import { describe, expect, it } from "vitest";
import fr from "@symbola/i18n/messages/fr.json";
import { screenPanelFor } from "./screen-panel-loader";
import type { ScreenHelpMessage } from "./screen-panel";
import type { HelpViewer } from "./screens";

const help = fr.Help as Record<string, ScreenHelpMessage>;
const titles = { "retroplanning-template": "À quoi sert un modèle de rétroplanning ?", "vendor-quotes": "Les devis des prestataires" };
const all = { hub: true, events: true, budget: true, quotes: true, vendors: true, guests: true, appointments: true, floorplans: true };
const member: HelpViewer = { audience: "team", isOwner: false, modules: all };

describe("HUB-11 — Le « ? » d'un écran : son panneau, ses liens (lot 74e)", () => {
  it("rend l'article de l'écran, sa durée de lecture et le tutoriel lié", () => {
    const data = screenPanelFor(member, "allTasks", "screen", help, titles);
    expect(data?.title).toBe(help.allTasks!.title);
    expect(data?.lines).toEqual(help.allTasks!.onScreen);
    expect(data?.article).toEqual({ href: "/aide/ecrans/allTasks", title: help.allTasks!.title, minutes: expect.any(Number) });
    expect(data?.tutorial).toEqual({ href: "/aide/tutoriels/retroplanning-template", title: titles["retroplanning-template"], minutes: 3 });
  });

  it("une fenêtre rend ses champs, sans tutoriel", () => {
    const data = screenPanelFor(member, "vendorNew", "dialog", help, titles);
    expect(data?.questions[0]?.q).toMatch(/SIRET/);
    expect(data?.tutorial).toBeNull();
  });

  it("une clé ou une forme inconnue ne rend rien", () => {
    expect(screenPanelFor(member, "pasUnEcran", "screen", help, titles)).toBeNull();
    expect(screenPanelFor(member, { key: "allTasks" }, "screen", help, titles)).toBeNull();
    expect(screenPanelFor(member, "allTasks", "visite", help, titles)).toBeNull();
  });
});

describe("ARC-06 — L'aide d'un module non souscrit n'apparaît pas (lot 74e, abus)", () => {
  it("sans le module Devis, le « ? » du catalogue ne rend rien", () => {
    expect(screenPanelFor({ ...member, modules: { ...all, quotes: false } }, "quotesCatalog", "screen", help, titles)).toBeNull();
    expect(screenPanelFor(member, "quotesCatalog", "screen", help, titles)).not.toBeNull();
  });

  it("le tutoriel lié n'est pas proposé quand son module n'est pas souscrit", () => {
    const withoutEvents = { ...member, modules: { ...all, events: false } };
    // Le carnet reste ouvert ; son tutoriel (« vendor-quotes ») dépend du module Évènements.
    expect(screenPanelFor(withoutEvents, "vendorBook", "screen", help, titles)?.tutorial).toBeNull();
    expect(screenPanelFor(member, "vendorBook", "screen", help, titles)?.tutorial?.href).toBe("/aide/tutoriels/vendor-quotes");
  });
});

describe("SEC-13 — Chacun n'a que l'aide de son public et de ses droits (lot 74e, abus)", () => {
  it("l'Admin (exploitation) n'a l'aide d'aucun écran de l'équipe ; l'équipe n'a pas celle de la console", () => {
    const admin: HelpViewer = { audience: "admin", isOwner: false, modules: all };
    expect(screenPanelFor(admin, "allTasks", "screen", help, titles)).toBeNull();
    expect(screenPanelFor(admin, "admin", "screen", help, titles)).not.toBeNull();
    expect(screenPanelFor(member, "admin", "screen", help, titles)).toBeNull();
  });

  it("un écran réservé à la titulaire n'a pas d'aide pour une collègue", () => {
    expect(screenPanelFor(member, "privacySearch", "screen", help, titles)).toBeNull();
    expect(screenPanelFor({ ...member, isOwner: true }, "privacySearch", "screen", help, titles)).not.toBeNull();
  });

  it("le panneau ne porte que des textes de l'aide, aucune donnée d'une organisation", () => {
    const data = screenPanelFor(member, "vendorBook", "empty", help, titles)!;
    const texts = JSON.stringify(data);
    for (const line of data.lines) expect(JSON.stringify(help.vendorBook)).toContain(line);
    expect(texts).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  });
});
