// Lot 77 (NFR-02, HUB-12, ARC-20 ; décisions D1 à D4 de Q52 ; ADR 0126) — le juge des mesures du
// temps de réponse. Une mesure est jugée de deux façons :
// - avec une référence (l'app de main, mesurée sur la même machine, dans le même job, en alternance
//   avec celle de la PR) : sur l'écart entre la PR et main (D1), avec une tolérance (D2) ; au-dessus du
//   seuil sans être plus lente que main, elle est signalée, pas refusée (D3) ; une page des parcours P0
//   qui grossit au-delà de 5 Ko ou de 2 % est refusée (D4) ;
// - sans référence (main après la fusion et la nuit, une page absente de main, une référence qui n'a
//   pas démarré) : sur sa valeur seule, sous le seuil, comme avant le lot 77. Le seuil ne change pas.
// Lu par tableau-mesures.mjs (résumé et verdict du job des mesures) ; testé par jugement-mesures.test.mjs.

// D2 : l'écart permis entre la PR et main, le plus grand des deux. L'essai « main contre main » du
// 30/11/2026 (dix machines, app égale) l'a gardée : elle vaut au moins trois fois l'écart type dû au
// hasard pour chaque mesure (au plus 6,1 ms, pour « Tâches » avec 500 tâches) ; ADR 0126.
export const TIME_TOLERANCE = { ms: 20, part: 0.08 };

// D4 : la hausse de poids permise sur une page des parcours P0, au-delà de l'une ou de l'autre.
export const WEIGHT_TOLERANCE = { octets: 5 * 1024, part: 0.02 };

export function timeTolerance(reference) {
  return Math.max(TIME_TOLERANCE.ms, Math.round(reference * TIME_TOLERANCE.part));
}

export function weightTolerance(reference) {
  return Math.min(WEIGHT_TOLERANCE.octets, Math.floor(reference * WEIGHT_TOLERANCE.part));
}

function formatBytes(bytes) {
  return `${(bytes / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Ko`;
}

// measure : une ligne du fichier des mesures (apps/symbola/e2e/mesure.ts) :
//   { mesure, valeur, seuil, unite, reference?, ecart?, ecartPage?, sansReference?, p0?, poids?: [{ page, valeur, reference? }] }
// L'écart jugé est `ecart` quand il est donné : pour chaque page, la médiane des écarts requête par
// requête (PR moins main, envoyées l'une après l'autre), et la page la plus ralentie (ADR 0126) ; sinon,
// la différence des deux valeurs.
// Rend { verdict: "ok" | "signale" | "refuse", raisons: string[], ecart?, tolerance? }.
export function judgeMeasure(measure) {
  const unit = measure.unite ?? "ms";
  const reasons = [];
  let refused = false;
  let flagged = false;
  const result = {};
  if (typeof measure.reference === "number") {
    const gap = typeof measure.ecart === "number" ? measure.ecart : measure.valeur - measure.reference;
    const tolerance = timeTolerance(measure.reference);
    Object.assign(result, { ecart: gap, tolerance });
    if (gap > tolerance) {
      refused = true;
      const where = measure.ecartPage ? `page « ${measure.ecartPage} » ` : "";
      const how = typeof measure.ecart === "number" ? ", médiane des écarts requête par requête" : "";
      reasons.push(`${where}plus lente que main de ${gap} ${unit} sur la même machine${how} (tolérance ${tolerance} ${unit})`);
    } else if (measure.valeur >= measure.seuil) {
      flagged = true;
      reasons.push(`au-dessus du seuil de ${measure.seuil} ${unit}, mais pas plus lente que main sur la même machine (${measure.reference} ${unit}) : machine lente, signalée sans refus ; main reste jugé au seuil après la fusion`);
    }
  } else if (measure.valeur >= measure.seuil) {
    refused = true;
    reasons.push(`au-dessus du seuil de ${measure.seuil} ${unit}${measure.sansReference ? ` (${measure.sansReference} : jugée sur sa valeur seule)` : ""}`);
  }
  for (const weight of measure.poids ?? []) {
    if (typeof weight.reference !== "number") continue;
    const gain = weight.valeur - weight.reference;
    if (gain <= weightTolerance(weight.reference)) continue;
    const text = `page « ${weight.page} » plus lourde que sur main de ${formatBytes(gain)} (${weight.valeur} octets contre ${weight.reference} ; permis : 5 Ko ou 2 %)`;
    if (measure.p0) {
      refused = true;
      reasons.push(text);
    } else {
      flagged = true;
      reasons.push(`${text} ; page hors des parcours P0, signalée sans refus`);
    }
  }
  return { verdict: refused ? "refuse" : flagged ? "signale" : "ok", raisons: reasons, ...result };
}
