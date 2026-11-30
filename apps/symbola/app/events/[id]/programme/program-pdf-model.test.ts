import { describe, expect, it } from "vitest";
import type { EventProgram } from "@/modules/events/service";
import { buildProgramPdfModel, publishedPdfProgram, vendorPdfProgram } from "./program-pdf-model";

const program: EventProgram = {
  items: [
    {
      id: "a",
      eventId: "e",
      startTime: "15:00",
      endTime: "16:00",
      label: "Cérémonie",
      location: "Mairie",
      internalNote: "Prévoir les alliances",
      responsible: "Camille",
      participants: [
        { vendorSlotId: "s", label: "Photographe" },
        { vendorSlotId: null, label: "Officiant" },
      ],
      keyMomentId: null,
        hiddenFromClients: false,
    },
    {
      id: "b",
      eventId: "e",
      startTime: "22:45",
      endTime: null,
      label: "Soirée",
      location: null,
      internalNote: null,
      responsible: null,
      participants: [],
      keyMomentId: null,
        hiddenFromClients: false,
    },
  ],
  overlaps: [],
  updatedAt: "2027-06-01T08:30:00.000Z",
};

const labels = {
  title: "Programme du jour J",
  variant: "Version mariés",
  version: (date: string) => `Version du ${date}`,
  time: "Heure",
  item: "Déroulé",
  location: "Lieu",
  participants: "Intervenants",
  note: "Note interne",
  empty: "Aucune ligne.",
  words: {
    minutes: (minutes: number) => `${minutes} min`,
    hours: (hours: number) => `${hours} h`,
    hoursMinutes: (hours: number, minutes: number) => `${hours} h ${minutes}`,
    range: (start: string, end: string, duration: string) => `${start} – ${end} · ${duration}`,
  },
  responsible: (name: string) => `Responsable : ${name}`,
};

describe("PRD-EVT-05 — Contenu du PDF du programme", () => {
  it("variante « mariés » : aucune note interne, ni colonne ni contenu", () => {
    const model = buildProgramPdfModel({ program, variant: "couple", labels, locale: "fr", heading: "Inès & Sacha", logo: null, organizationName: "Atelier" });
    expect(model.columns).toEqual(["Heure", "Déroulé", "Lieu", "Intervenants"]);
    expect(JSON.stringify(model)).not.toContain("Prévoir les alliances");
    expect(model.rows[0]).toEqual({ time: "15 h – 16 h · 1 h", hours: "15 h – 16 h", duration: "1 h", label: "Cérémonie", responsible: "Responsable : Camille", location: "Mairie", participants: "Photographe, Officiant", note: null });
  });

  it("variante « prestataires » : les notes internes sont présentes", () => {
    const model = buildProgramPdfModel({ program, variant: "vendors", labels, locale: "fr", heading: "Inès & Sacha", logo: null, organizationName: "Atelier" });
    expect(model.columns).toContain("Note interne");
    expect(model.rows[0]?.note).toBe("Prévoir les alliances");
    expect(model.rows[1]).toMatchObject({ time: "22 h 45", responsible: null, location: "", participants: "" });
  });

  it("CHR-06 (lot 30b, D7) — une fin absente vaut le début de la suivante ; la dernière sans fin : son début seul", () => {
    const withGap: EventProgram = {
      ...program,
      items: [
        { ...program.items[0]!, id: "x", startTime: "14:00", endTime: null, responsible: null },
        ...program.items,
      ],
    };
    const model = buildProgramPdfModel({ program: withGap, variant: "couple", labels, locale: "fr", heading: "Inès", logo: null, organizationName: "Atelier" });
    expect(model.rows.map((row) => row.time)).toEqual(["14 h – 15 h · 1 h", "15 h – 16 h · 1 h", "22 h 45"]);
  });

  it("porte la date de version (heure de Paris), le nom de l'organisation et son logo", () => {
    const logo = { data: Buffer.from([0x89]), format: "png" as const };
    const model = buildProgramPdfModel({ program, variant: "couple", labels, locale: "fr", heading: "Inès", logo, organizationName: "Atelier" });
    expect(model.version).toBe("Version du 1 juin 2027 à 10:30");
    expect(model.organizationName).toBe("Atelier");
    expect(model.logo).toBe(logo);
    expect(model.watermark).toBeNull();
  });

  it("CHR-07 (lot 37b, D8) — le PDF d'une version diffusée porte son numéro et jamais de note interne", () => {
    const published = program.items.map(({ eventId: _eventId, internalNote: _note, ...item }) => item);
    const model = buildProgramPdfModel({ program: publishedPdfProgram(published, "2027-06-01T08:30:00.000Z"), variant: "couple", labels, locale: "fr", heading: "Inès", logo: null, organizationName: "Atelier", versionLabel: "Version 3 du 1 juin 2027 à 10:30" });
    expect(model.version).toBe("Version 3 du 1 juin 2027 à 10:30");
    expect(model.columns).toEqual(["Heure", "Déroulé", "Lieu", "Intervenants"]);
    expect(JSON.stringify(model)).not.toContain("alliances");
  });

  it("CHR-07 (lot 37b, D9) — le PDF d'un prestataire : ses séquences en entier, le reste en titres et horaires, sa colonne dit son poste", () => {
    const view = {
      version: { number: 2, publishedAt: "2027-06-01T08:30:00.000Z" },
      ownItems: [{ id: "b", startTime: "22:45", endTime: null, label: "Soirée", location: "Orangerie", responsible: "Camille" }],
      outline: [
        { id: "a", startTime: "15:00", endTime: "16:00", label: "Cérémonie", own: false },
        { id: "b", startTime: "22:45", endTime: null, label: "Soirée", own: true },
      ],
      isNew: false,
    };
    const model = buildProgramPdfModel({ program: vendorPdfProgram(view, "Traiteur", view.version.publishedAt), variant: "couple", labels: { ...labels, participants: "Votre poste" }, locale: "fr", heading: "Inès", logo: null, organizationName: "Atelier", versionLabel: "Version 2" });
    expect(model.columns).toEqual(["Heure", "Déroulé", "Lieu", "Votre poste"]);
    expect(model.rows).toEqual([
      { time: "15 h – 16 h · 1 h", hours: "15 h – 16 h", duration: "1 h", label: "Cérémonie", responsible: null, location: "", participants: "", note: null },
      { time: "22 h 45", hours: "22 h 45", duration: null, label: "Soirée", responsible: "Responsable : Camille", location: "Orangerie", participants: "Traiteur", note: null },
    ]);
    expect(JSON.stringify(model)).not.toMatch(/Mairie|Photographe|Officiant|alliances/);
  });

  it("AIDE-02 — un événement d'essai porte le filigrane « Document fictif »", () => {
    const model = buildProgramPdfModel({
      program,
      variant: "couple",
      labels,
      locale: "fr",
      heading: "Camille & Sacha",
      logo: null,
      organizationName: "Atelier",
      watermark: "Document fictif",
    });
    expect(model.watermark).toBe("Document fictif");
  });
});

describe("CHR-07, EVT-04 — PDF d'un programme de plusieurs jours, heures lisibles (lot 67d ; recette du 24/11/2026, R10)", () => {
  const item = (id: string, startTime: string, endTime: string | null, label: string, keyMomentId: string | null) => ({
    id,
    eventId: "e",
    startTime,
    endTime,
    label,
    location: null,
    internalNote: null,
    responsible: null,
    participants: [],
    keyMomentId,
    hiddenFromClients: false,
  });
  const twoDays = {
    items: [
      item("d1", "07:00", "11:00", "Installation salle", "jour-j"),
      item("v1", "12:00", null, "Récupérer les clés", "veille"),
      item("v2", "12:15", "13:30", "Installation cérémonie", "veille"),
      item("d2", "11:00", null, "Arrivée du photographe", "jour-j"),
      item("d3", "11:00", "11:30", "Brunch", "jour-j"),
    ],
    moments: [
      { id: "veille", name: "Veille", date: "2026-12-04" },
      { id: "jour-j", name: "Jour J", date: "2026-12-05" },
    ],
    overlaps: [],
    updatedAt: null,
  };
  const build = (input: typeof twoDays | typeof program) => buildProgramPdfModel({ program: input, variant: "couple", labels, locale: "fr", heading: "Mélanie & Valentin", logo: null, organizationName: "Atelier" });

  it("sépare les jours par un titre, dans l'ordre des dates ; les heures se lisent jour par jour", () => {
    const model = build(twoDays);
    expect(model.days?.map((day) => [day.heading, day.rows.map((row) => row.label)])).toEqual([
      ["Veille — 4 décembre 2026", ["Récupérer les clés", "Installation cérémonie"]],
      ["Jour J — 5 décembre 2026", ["Installation salle", "Arrivée du photographe", "Brunch"]],
    ]);
  });

  it("une fin absente vaut la séquence suivante du même jour, pas celle d'un autre jour", () => {
    const keys = build(twoDays).rows.find((row) => row.label === "Récupérer les clés");
    expect(keys).toMatchObject({ hours: "12 h – 12 h 15", duration: "15 min" });
  });

  it("l'heure et la durée sont deux textes : la plage sur une ligne, la durée dessous", () => {
    expect(build(twoDays).rows.find((row) => row.label === "Installation salle")).toMatchObject({ hours: "7 h – 11 h", duration: "4 h" });
  });

  it("une séquence sans durée n'affiche que son heure, sans « · 0 min »", () => {
    const arrival = build(twoDays).rows.find((row) => row.label === "Arrivée du photographe");
    expect(arrival).toMatchObject({ time: "11 h", hours: "11 h", duration: null });
  });

  it("un programme d'un seul jour n'a pas de titre de jour", () => {
    expect(build(program).days?.map((day) => day.heading)).toEqual([null]);
    expect(build({ ...twoDays, items: twoDays.items.filter((entry) => entry.keyMomentId === "jour-j") }).days?.map((day) => day.heading)).toEqual([null]);
  });
});

describe("CHR-06 — Les heures du PDF s'écrivent comme à l'écran (lot 72g, critère 4)", () => {
  it("« 15 h – 16 h » en français, « 3 pm – 4 pm » en anglais, selon la langue de Symbola", () => {
    const fr = buildProgramPdfModel({ program, variant: "vendors", labels, locale: "fr", heading: "Inès & Sacha", logo: null, organizationName: "Atelier" });
    const en = buildProgramPdfModel({ program, variant: "vendors", labels, locale: "en", heading: "Inès & Sacha", logo: null, organizationName: "Atelier" });
    expect(fr.rows.map((row) => row.hours)).toEqual(["15 h – 16 h", "22 h 45"]);
    expect(en.rows.map((row) => row.hours)).toEqual(["3 pm – 4 pm", "10:45 pm"]);
  });
});
