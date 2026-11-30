// Lot 72g (CHR-06 ; critères 5 et 6) — ce que la ligne ouverte du programme signale sans bloquer, et
// l'aperçu de « Décaler tout le programme… ». Horloge simulée : les heures du programme sont celles de
// l'horloge murale du jour J, qui ne bougent ni avec l'heure du serveur ni avec le passage à l'heure d'été.
import { afterEach, describe, expect, it, vi } from "vitest";
import { shiftedTimes } from "@/modules/events/program";
import { planDayShift, programLineChecks, sameMomentName, shiftLine, type CheckLine } from "./program-checks";

const line = (key: string, label: string, startTime: string, endTime: string | null, timing: CheckLine["timing"] = "span"): CheckLine => ({ key, label, startTime, endTime, timing });

describe("CHR-06 — « À vérifier : » un doublon possible ou un chevauchement, sans bloquer (lot 72g, critère 5)", () => {
  const day = [line("vin", "Vin d'honneur", "16:15", "17:30"), line("photos", "Photos de groupe", "18:45", "19:15"), line("feu", "Feu d'artifice", "22:00", null, "point")];

  it("un moment au même nom à moins de deux heures est un doublon possible", () => {
    expect(programLineChecks(line("new", "photos  de GROUPE", "17:30", "18:00"), day)).toEqual([{ kind: "duplicate", key: "photos", label: "Photos de groupe", startTime: "18:45" }]);
  });

  it("le même nom à deux heures ou plus n'est pas signalé", () => {
    expect(programLineChecks(line("new", "Photos de groupe", "20:45", "21:00"), day)).toEqual([]);
  });

  it("deux plages qui se recouvrent se chevauchent ; bout à bout, non", () => {
    expect(programLineChecks(line("new", "Discours", "17:00", "17:45"), day)).toEqual([{ kind: "overlap", key: "vin", label: "Vin d'honneur" }]);
    expect(programLineChecks(line("new", "Discours", "17:30", "18:00"), day)).toEqual([]);
  });

  it("une plage qui passe minuit chevauche ce qui suit minuit", () => {
    const night = [line("bal", "Bal", "23:00", "02:00")];
    expect(programLineChecks(line("new", "Gâteau", "23:30", "23:45"), night)).toEqual([{ kind: "overlap", key: "bal", label: "Bal" }]);
  });

  it("un moment « Ponctuel » ou sans heure de fin ne chevauche rien", () => {
    expect(programLineChecks(line("new", "Lâcher de lanternes", "22:00", null, "point"), [line("soiree", "Soirée", "19:00", "23:00")])).toEqual([]);
    expect(programLineChecks(line("new", "Dîner", "19:30", null), [line("soiree", "Soirée", "19:00", "23:00")])).toEqual([]);
    expect(programLineChecks(line("new", "Soirée dansante", "21:00", "23:30"), day)).toEqual([]);
  });

  it("une ligne sans heure de début ne signale rien, et ne se compare pas à elle-même", () => {
    expect(programLineChecks(line("new", "Photos de groupe", "", null), day)).toEqual([]);
    expect(programLineChecks(day[1]!, day)).toEqual([]);
  });

  it("les accents et la casse ne font pas deux noms", () => {
    expect(sameMomentName("Cérémonie laïque", "ceremonie LAIQUE")).toBe(true);
    expect(sameMomentName("", "")).toBe(false);
  });
});

describe("CHR-06 — « Décaler tout le programme… » décale tous les moments d'une journée (lot 72g, critère 6)", () => {
  afterEach(() => vi.useRealTimers());
  const day = [
    { id: "b", label: "Cérémonie", startTime: "15:30", endTime: "16:15" },
    { id: "a", label: "Arrivée", startTime: "14:30", endTime: "15:15" },
    { id: "c", label: "Feu d'artifice", startTime: "22:00", endTime: null },
    { id: "d", label: "Bal", startTime: "23:00", endTime: "01:30" },
  ];

  it("retarde chaque moment d'autant, fin comprise, dans l'ordre du jour", () => {
    const plan = planDayShift(day, 30);
    expect(plan.outOfDay).toBe(false);
    expect(plan.rows.map((row) => [row.id, row.to])).toEqual([
      ["a", { startTime: "15:00", endTime: "15:45" }],
      ["b", { startTime: "16:00", endTime: "16:45" }],
      ["c", { startTime: "22:30", endTime: null }],
      ["d", { startTime: "23:30", endTime: "02:00" }],
    ]);
  });

  it("avancer est un décalage négatif ; l'annuler rend les heures d'avant", () => {
    const earlier = planDayShift(day, -45);
    const back = planDayShift(earlier.rows.map((row) => ({ id: row.id, label: row.label, ...row.to! })), 45);
    expect(back.rows.map((row) => row.to)).toEqual(planDayShift(day, 0).rows.map((row) => row.from));
  });

  it("passage de minuit : une fin peut passer minuit, un début non", () => {
    expect(shiftLine({ startTime: "23:00", endTime: "23:50" }, 30)).toEqual({ startTime: "23:30", endTime: "00:20" });
    expect(planDayShift(day, 60).outOfDay).toBe(true);
    expect(planDayShift(day, -14 * 60 - 31).outOfDay).toBe(true);
    expect(shiftLine({ startTime: "00:30", endTime: null }, -30)).toEqual({ startTime: "00:00", endTime: null });
  });

  it("un moment « Ponctuel » et un moment sans heure de fin gardent leur fin vide", () => {
    expect(shiftLine({ startTime: "22:00", endTime: null }, 15)).toEqual({ startTime: "22:15", endTime: null });
  });

  it("passage à l'heure d'été : les heures du jour J restent celles de l'horloge murale", () => {
    // Nuit du 27 au 28 mars 2027 : à 2 h, il est 3 h à Paris. Le décalage d'un mariage ce jour-là ne
    // dépend pas de l'heure du serveur.
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-03-28T00:59:00Z"));
    const before = planDayShift([{ id: "x", label: "Brunch", startTime: "01:30", endTime: "02:30" }], 60);
    vi.setSystemTime(new Date("2027-03-28T01:01:00Z"));
    const after = planDayShift([{ id: "x", label: "Brunch", startTime: "01:30", endTime: "02:30" }], 60);
    expect(before.rows[0]!.to).toEqual({ startTime: "02:30", endTime: "03:30" });
    expect(after).toEqual(before);
  });

  it("le même calcul que le serveur (shiftedTimes, lot 30b)", () => {
    for (const minutes of [-720, -90, -1, 1, 30, 600, 720]) {
      for (const item of day) expect(shiftLine(item, minutes)).toEqual(shiftedTimes(item, minutes));
    }
  });
});
