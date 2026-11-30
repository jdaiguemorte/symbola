// Lot 76 (NFR-01, NFR-02 ; ADR 0124) — le tableau des mesures du temps de réponse, avec leur marge,
// pour le résumé du job de CI. Lit le fichier écrit par apps/symbola/e2e/mesure.ts (une ligne JSON par
// mesure) ; une mesure jouée plusieurs fois (reprises de Playwright) garde sa dernière valeur, et le
// nombre de passages est dit.
// Lot 77 (NFR-02 ; ADR 0126) : le tableau donne aussi, quand l'app de main a été mesurée sur la même
// machine (référence), sa valeur, l'écart et la tolérance, le poids des pages, le processeur de la
// machine ; et il rend le verdict du job (jugement-mesures.mjs) : le script sort en erreur si une
// mesure est refusée.
// Usage : node tools/ci-pipeline/tableau-mesures.mjs <fichier> >> "$GITHUB_STEP_SUMMARY"
//   PROCESSEUR : le modèle du processeur ; REFERENCE_ETAT : « active », « indisponible » ou vide (pas
//   de référence : main, la nuit) ; REFERENCE_COMMIT : le commit de main mesuré à côté.
import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { judgeMeasure, TIME_TOLERANCE } from "./jugement-mesures.mjs";

const VERDICT = { ok: "✅", signale: "⚠️", refuse: "❌" };

export function readMeasures(text) {
  const byName = new Map();
  for (const line of text.split("\n").filter(Boolean)) {
    const measure = JSON.parse(line);
    const previous = byName.get(measure.mesure);
    byName.set(measure.mesure, { unite: "ms", ...measure, passages: (previous?.passages ?? 0) + 1 });
  }
  return [...byName.values()];
}

function context({ processeur, referenceEtat, referenceCommit } = {}) {
  const lines = [];
  if (processeur) lines.push(`Machine : ${processeur}.`);
  if (referenceEtat === "active") {
    lines.push(`Référence : l'app de main${referenceCommit ? ` (${referenceCommit.slice(0, 8)})` : ""}, mesurée sur la même machine, en alternance avec celle de la PR. Une mesure est jugée sur son écart avec main : pour chaque page, la médiane des écarts requête par requête, et la page la plus ralentie (tolérance : ${TIME_TOLERANCE.ms} ms ou ${Math.round(TIME_TOLERANCE.part * 100)} % de main, le plus grand des deux) ; au-dessus du seuil sans être plus lente que main, elle est signalée (⚠️), pas refusée ; une page des parcours P0 plus lourde de 5 Ko ou de 2 % est refusée (ADR 0126).`);
  } else if (referenceEtat === "indisponible") {
    lines.push("Référence : l'app de main n'a pas pu être construite ou démarrée (schéma changé par la PR ?) ; chaque mesure est jugée sur sa valeur seule, sous son seuil, comme avant le lot 77.");
  } else {
    lines.push("Sans référence (main, la nuit ou à la demande) : chaque mesure est jugée sur sa valeur seule, sous son seuil (NFR-02).");
  }
  return lines;
}

export function measuresTable(text, options = {}) {
  const measures = readMeasures(text);
  if (measures.length === 0) return "### Mesures du temps de réponse\n\nAucune mesure relevée (job coupé avant les mesures ?).\n";
  const rows = [];
  const weights = [];
  const reasons = [];
  for (const measure of measures) {
    const judged = judgeMeasure(measure);
    const unit = measure.unite;
    const margin = measure.seuil - measure.valeur;
    const share = Math.round((margin / measure.seuil) * 100);
    const passes = measure.passages > 1 ? ` (${measure.passages} passages, le dernier)` : "";
    const detail = measure.detail ? ` — ${measure.detail}` : "";
    const main = typeof measure.reference === "number" ? `${measure.reference} ${unit}` : measure.sansReference ? `— (${measure.sansReference})` : "—";
    const gap = typeof judged.ecart === "number" ? `${judged.ecart > 0 ? "+" : ""}${judged.ecart} ${unit}${measure.ecartPage ? ` (${measure.ecartPage})` : ""} ; tolérance ${judged.tolerance} ${unit}` : "—";
    rows.push(`| ${VERDICT[judged.verdict]} ${measure.mesure}${detail}${passes} | ${measure.valeur} ${unit} | ${main} | ${gap} | ${measure.seuil} ${unit} | ${margin} ${unit} (${share} %) |`);
    for (const weight of measure.poids ?? []) {
      const diff = typeof weight.reference === "number" ? weight.valeur - weight.reference : null;
      const time = typeof weight.ecart === "number" ? `${weight.ecart > 0 ? "+" : ""}${weight.ecart} ${unit}` : "—";
      weights.push(`| ${weight.page}${measure.p0 ? " (P0)" : ""} | ${weight.valeur} | ${weight.reference ?? "—"} | ${diff === null ? "—" : `${diff > 0 ? "+" : ""}${diff}`} | ${time} |`);
    }
    for (const reason of judged.raisons) reasons.push(`- ${VERDICT[judged.verdict]} ${measure.mesure} : ${reason}.`);
  }
  return [
    "### Mesures du temps de réponse",
    "",
    ...context(options),
    "",
    "| Mesure | PR (95e centile) | main (même machine) | Écart jugé | Seuil | Marge |",
    "| --- | ---: | ---: | ---: | ---: | ---: |",
    ...rows,
    ...(weights.length > 0 ? ["", "#### Page par page : poids (octets du HTML reçu) et écart de temps (médiane des écarts par paires)", "", "| Page | PR | main | Écart de poids | Écart de temps |", "| --- | ---: | ---: | ---: | ---: |", ...weights] : []),
    ...(reasons.length > 0 ? ["", ...reasons] : []),
    "",
  ].join("\n");
}

// Vrai si une mesure est refusée : le job des mesures échoue.
export function measuresRefused(text) {
  return readMeasures(text).some((measure) => judgeMeasure(measure).verdict === "refuse");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const file = process.argv[2];
  const text = file && existsSync(file) ? readFileSync(file, "utf8") : "";
  process.stdout.write(measuresTable(text, { processeur: process.env.PROCESSEUR, referenceEtat: process.env.REFERENCE_ETAT, referenceCommit: process.env.REFERENCE_COMMIT }));
  if (measuresRefused(text)) {
    console.error("::error::Mesures du temps de réponse : au moins une mesure est refusée (voir le résumé du job).");
    process.exitCode = 1;
  }
}
