// Lot 72g (CHR-06 ; J8, critère 4) — le champ d'heure de Symbola : ce qu'il lit, ce qu'il refuse, et
// comment il écrit l'heure, dans la langue de Symbola et non celle du navigateur.
import { describe, expect, it } from "vitest";
import { formatClock, formatClockRange, parseClock, parseDuration } from "./clock-input";

describe("CHR-06 — Le champ d'heure lit « 17:30 », « 17h30 », « 1730 » et écrit « 17 h 30 » (lot 72g, critère 4)", () => {
  it("accepte les formats d'une planner française", () => {
    for (const input of ["17:30", "17h30", "17 h 30", "17H30", "17.30", "1730", " 17 h 30 ", "17 h 30"]) expect(parseClock(input)).toBe("17:30");
    expect(parseClock("17h")).toBe("17:00");
    expect(parseClock("17 h")).toBe("17:00");
    expect(parseClock("17")).toBe("17:00");
    expect(parseClock("9")).toBe("09:00");
    expect(parseClock("930")).toBe("09:30");
    expect(parseClock("9h05")).toBe("09:05");
    expect(parseClock("midi")).toBe("12:00");
  });

  it("accepte l'anglais, avec am et pm", () => {
    expect(parseClock("5:30 pm")).toBe("17:30");
    expect(parseClock("5pm")).toBe("17:00");
    expect(parseClock("5.30 PM")).toBe("17:30");
    expect(parseClock("11:45 am")).toBe("11:45");
    expect(parseClock("12 pm")).toBe("12:00");
    expect(parseClock("noon")).toBe("12:00");
  });

  it("refuse ce qui n'est pas une heure", () => {
    for (const input of ["", "  ", "24:00", "25h", "17:60", "17h5", "12345", "abc", "17:30:00", "13 pm", "0 am", "-1", "17-30"]) expect(parseClock(input)).toBeNull();
  });

  it("minuit et le lendemain : 0 h, 12 am, et une fin après minuit", () => {
    expect(parseClock("0h")).toBe("00:00");
    expect(parseClock("00:15")).toBe("00:15");
    expect(parseClock("minuit")).toBe("00:00");
    expect(parseClock("12 am")).toBe("00:00");
    expect(parseClock("12:30 am")).toBe("00:30");
    expect(formatClock("00:00", "fr")).toBe("0 h");
    expect(formatClock("00:15", "fr")).toBe("0 h 15");
    expect(formatClock("00:00", "en")).toBe("12 am");
    expect(formatClockRange("23:30", "02:00", "fr")).toBe("23 h 30 – 2 h");
  });

  it("écrit « 17 h 30 » en français et « 5:30 pm » en anglais, quel que soit le navigateur", () => {
    expect(formatClock("17:30", "fr")).toBe("17 h 30");
    expect(formatClock("17:00", "fr")).toBe("17 h");
    expect(formatClock("09:05", "fr")).toBe("9 h 05");
    expect(formatClock("17:30", "en")).toBe("5:30 pm");
    expect(formatClock("17:00", "en")).toBe("5 pm");
    expect(formatClock("12:00", "en")).toBe("12 pm");
    expect(formatClockRange("14:30", "15:15", "fr")).toBe("14 h 30 – 15 h 15");
    expect(formatClockRange("22:00", null, "fr")).toBe("22 h");
    // Ce qui est lu se relit : aller et retour sans perte.
    for (const time of ["00:00", "00:15", "09:05", "12:00", "17:30", "23:59"]) {
      expect(parseClock(formatClock(time, "fr"))).toBe(time);
      expect(parseClock(formatClock(time, "en"))).toBe(time);
    }
  });

  it("une saisie en cours reste telle quelle à l'affichage", () => {
    expect(formatClock("17h", "fr")).toBe("17h");
  });

  it("la durée se lit en minutes ou en heures et minutes, de 1 min à 24 h", () => {
    expect(parseDuration("30")).toBe(30);
    expect(parseDuration("30 min")).toBe(30);
    expect(parseDuration("1 h 30")).toBe(90);
    expect(parseDuration("1h30")).toBe(90);
    expect(parseDuration("1:30")).toBe(90);
    expect(parseDuration("2 h")).toBe(120);
    expect(parseDuration("1 h 30 min")).toBe(90);
    expect(parseDuration("1 hr 30 min")).toBe(90);
    expect(parseDuration("90 mins")).toBe(90);
    for (const input of ["", "0", "1441", "25 h", "1 h 75", "abc", "-5"]) expect(parseDuration(input)).toBeNull();
  });
});
