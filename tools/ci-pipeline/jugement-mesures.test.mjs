import { describe, expect, it } from "vitest";
import { judgeMeasure, timeTolerance, weightTolerance } from "./jugement-mesures.mjs";
import { measuresRefused, measuresTable } from "./tableau-mesures.mjs";

const P0 = "NFR-02 — serveur : pages des parcours P0";

describe("NFR-02 — Une PR jugée sur son écart avec main, sur la même machine (lot 77, D1, D2, ADR 0126)", () => {
  it("la tolérance vaut 20 ms ou 8 % de main, le plus grand des deux", () => {
    expect(timeTolerance(150)).toBe(20);
    expect(timeTolerance(250)).toBe(20);
    expect(timeTolerance(300)).toBe(24);
    expect(timeTolerance(400)).toBe(32);
  });

  it("un écart sous la tolérance passe, même quand la machine est lente pour les deux", () => {
    expect(judgeMeasure({ mesure: P0, valeur: 262, seuil: 300, reference: 250 })).toMatchObject({ verdict: "ok", ecart: 12, tolerance: 20, raisons: [] });
    expect(judgeMeasure({ mesure: P0, valeur: 180, seuil: 300, reference: 200 })).toMatchObject({ verdict: "ok", ecart: -20 });
  });

  it("un écart égal à la tolérance passe ; au-delà, la PR est refusée, même sous le seuil", () => {
    expect(judgeMeasure({ mesure: P0, valeur: 220, seuil: 300, reference: 200 }).verdict).toBe("ok");
    const judged = judgeMeasure({ mesure: P0, valeur: 231, seuil: 300, reference: 200 });
    expect(judged.verdict).toBe("refuse");
    expect(judged.raisons[0]).toMatch(/plus lente que main de 31 ms sur la même machine \(tolérance 20 ms\)/);
  });

  it("une hausse provoquée de 30 ms est refusée (critère 2 de la spécification)", () => {
    expect(judgeMeasure({ mesure: P0, valeur: 245, seuil: 300, reference: 215 }).verdict).toBe("refuse");
  });
});

describe("NFR-02 — L'écart jugé : la médiane des écarts requête par requête, page par page (lot 77, ADR 0126)", () => {
  it("quand l'écart par paires est donné, il juge seul, même si les 95e centiles s'écartent par hasard", () => {
    // Essai « main contre main », carnet de 510 fiches : 95e centiles 217 et 150 ms à app égale.
    expect(judgeMeasure({ mesure: "Lot 73b", valeur: 217, seuil: 300, reference: 150, ecart: 4, ecartPage: "Carnet, 510 fiches" })).toMatchObject({ verdict: "ok", ecart: 4 });
  });

  it("une page P0 ralentie de 30 ms est refusée et nommée, même quand les autres ne bougent pas", () => {
    const judged = judgeMeasure({ mesure: P0, valeur: 232, seuil: 300, reference: 225, ecart: 30, ecartPage: "Budget" });
    expect(judged.verdict).toBe("refuse");
    expect(judged.raisons[0]).toBe("page « Budget » plus lente que main de 30 ms sur la même machine, médiane des écarts requête par requête (tolérance 20 ms)");
    expect(measuresTable(JSON.stringify({ mesure: P0, valeur: 232, seuil: 300, unite: "ms", reference: 225, ecart: 30, ecartPage: "Budget" }), { referenceEtat: "active" })).toContain(`| ❌ ${P0} | 232 ms | 225 ms | +30 ms (Budget) ; tolérance 20 ms | 300 ms |`);
  });
});

describe("NFR-02 — La machine lente pour tous : signalée, pas refusée (lot 77, D3)", () => {
  it("au-dessus du seuil mais pas plus lente que main : signalée", () => {
    const judged = judgeMeasure({ mesure: P0, valeur: 305, seuil: 300, reference: 303 });
    expect(judged.verdict).toBe("signale");
    expect(judged.raisons[0]).toMatch(/au-dessus du seuil de 300 ms, mais pas plus lente que main/);
  });

  it("au-dessus du seuil et plus lente que main au-delà de la tolérance : refusée", () => {
    expect(judgeMeasure({ mesure: P0, valeur: 340, seuil: 300, reference: 290 }).verdict).toBe("refuse");
  });
});

describe("NFR-02 — Sans référence : la valeur seule, sous le seuil (main, page nouvelle, référence absente)", () => {
  it("sur main, le seuil de 300 ms juge comme avant", () => {
    expect(judgeMeasure({ mesure: P0, valeur: 299, seuil: 300 }).verdict).toBe("ok");
    expect(judgeMeasure({ mesure: P0, valeur: 300, seuil: 300 }).verdict).toBe("refuse");
  });

  it("une page absente de main est jugée sur sa valeur seule, et la raison est dite", () => {
    const judged = judgeMeasure({ mesure: "Lot 80a — NFR-02", valeur: 310, seuil: 300, sansReference: "page absente de main" });
    expect(judged.verdict).toBe("refuse");
    expect(judged.raisons[0]).toBe("au-dessus du seuil de 300 ms (page absente de main : jugée sur sa valeur seule)");
    expect(judgeMeasure({ mesure: "Lot 80a — NFR-02", valeur: 210, seuil: 300, sansReference: "page absente de main" }).verdict).toBe("ok");
  });
});

describe("NFR-02 — Le poids des pages des parcours P0 (lot 77, D4)", () => {
  const measure = (valeur, reference, p0 = true) => ({ mesure: P0, valeur: 200, seuil: 300, reference: 200, p0, poids: [{ page: "Synthèse", valeur, reference }] });

  it("la hausse permise vaut 5 Ko ou 2 % de main, la plus petite des deux", () => {
    expect(weightTolerance(560_000)).toBe(5120);
    expect(weightTolerance(100_000)).toBe(2000);
  });

  it("une page P0 plus lourde de 10 Ko est refusée (critère 2) ; de 4 Ko, elle passe ; plus légère, aussi", () => {
    const judged = judgeMeasure(measure(570_240, 560_000));
    expect(judged.verdict).toBe("refuse");
    expect(judged.raisons[0]).toMatch(/page « Synthèse » plus lourde que sur main de 10 Ko/);
    expect(judgeMeasure(measure(564_096, 560_000)).verdict).toBe("ok");
    expect(judgeMeasure(measure(550_000, 560_000)).verdict).toBe("ok");
  });

  it("au-delà de 2 % sur une petite page P0, refusée même sous 5 Ko", () => {
    expect(judgeMeasure(measure(102_500, 100_000)).verdict).toBe("refuse");
  });

  it("hors des parcours P0, une page plus lourde est signalée, pas refusée ; sans référence, rien n'est jugé", () => {
    expect(judgeMeasure(measure(570_240, 560_000, false)).verdict).toBe("signale");
    expect(judgeMeasure({ mesure: P0, valeur: 200, seuil: 300, p0: true, poids: [{ page: "Synthèse", valeur: 900_000 }] }).verdict).toBe("ok");
  });
});

describe("NFR-01, NFR-02 — Le tableau des mesures et leur verdict (lots 76 et 77)", () => {
  const lines = (...measures) => measures.map((line) => JSON.stringify(line)).join("\n");

  it("donne la PR, main, l'écart et sa tolérance, le seuil, la marge et le poids des pages, avec la machine", () => {
    const text = lines(
      { mesure: P0, valeur: 262, seuil: 300, unite: "ms", reference: 250, p0: true, detail: "séries : 270, 262, 255 ms", poids: [{ page: "Aujourd'hui", valeur: 561_318, reference: 560_865 }] },
      { mesure: "HUB-12 — recherche", valeur: 152, seuil: 500, unite: "ms", reference: 149 },
    );
    const table = measuresTable(text, { processeur: "AMD EPYC 7763 64-Core Processor", referenceEtat: "active", referenceCommit: "255c0bd0aa" });
    expect(table).toContain("Machine : AMD EPYC 7763 64-Core Processor.");
    expect(table).toContain("Référence : l'app de main (255c0bd0), mesurée sur la même machine");
    expect(table).toContain("| Mesure | PR (95e centile) | main (même machine) | Écart jugé | Seuil | Marge |");
    expect(table).toContain(`| ✅ ${P0} — séries : 270, 262, 255 ms | 262 ms | 250 ms | +12 ms ; tolérance 20 ms | 300 ms | 38 ms (13 %) |`);
    expect(table).toContain("| ✅ HUB-12 — recherche | 152 ms | 149 ms | +3 ms ; tolérance 20 ms | 500 ms | 348 ms (70 %) |");
    expect(table).toContain("| Aujourd'hui (P0) | 561318 | 560865 | +453 | — |");
    expect(measuresTable(JSON.stringify({ mesure: P0, valeur: 232, seuil: 300, reference: 225, ecart: 31, ecartPage: "Devis", p0: true, poids: [{ page: "Devis", valeur: 600_000, reference: 600_100, ecart: 31 }] }))).toContain("| Devis (P0) | 600000 | 600100 | -100 | +31 ms |");
    expect(measuresRefused(text)).toBe(false);
  });

  it("garde la dernière valeur d'une mesure reprise et marque celle qui dépasse le seuil sans référence", () => {
    const text = lines({ mesure: P0, valeur: 312, seuil: 300, unite: "ms" }, { mesure: P0, valeur: 229, seuil: 300, unite: "ms" }, { mesure: "Lot 71f", valeur: 396, seuil: 300, unite: "ms" });
    const table = measuresTable(text);
    expect(table).toContain("Sans référence (main, la nuit ou à la demande)");
    expect(table).toContain(`| ✅ ${P0} (2 passages, le dernier) | 229 ms | — | — | 300 ms | 71 ms (24 %) |`);
    expect(table).toContain("| ❌ Lot 71f | 396 ms | — | — | 300 ms | -96 ms (-32 %) |");
    expect(table).toContain("- ❌ Lot 71f : au-dessus du seuil de 300 ms.");
    expect(measuresRefused(text)).toBe(true);
    expect(measuresRefused(lines({ mesure: P0, valeur: 312, seuil: 300 }, { mesure: P0, valeur: 229, seuil: 300 }))).toBe(false);
  });

  it("signale la machine lente sans faire échouer le job ; refuse la PR plus lente que main", () => {
    const slow = lines({ mesure: P0, valeur: 305, seuil: 300, unite: "ms", reference: 303 });
    expect(measuresTable(slow, { referenceEtat: "active" })).toContain(`| ⚠️ ${P0} | 305 ms | 303 ms | +2 ms ; tolérance 24 ms | 300 ms | -5 ms (-2 %) |`);
    expect(measuresRefused(slow)).toBe(false);
    expect(measuresRefused(lines({ mesure: P0, valeur: 245, seuil: 300, reference: 215 }))).toBe(true);
  });

  it("dit quand la référence n'a pas démarré, ou quand une page n'a pas de référence", () => {
    expect(measuresTable(lines({ mesure: P0, valeur: 250, seuil: 300 }), { referenceEtat: "indisponible" })).toMatch(/n'a pas pu être construite ou démarrée .* jugée sur sa valeur seule/);
    expect(measuresTable(lines({ mesure: "Lot 80a", valeur: 250, seuil: 300, sansReference: "page absente de main" }), { referenceEtat: "active" })).toContain("| ✅ Lot 80a | 250 ms | — (page absente de main) | — | 300 ms |");
  });

  it("dit quand aucune mesure n'a été relevée", () => {
    expect(measuresTable("")).toMatch(/Aucune mesure relevée/);
    expect(measuresRefused("")).toBe(false);
  });
});
