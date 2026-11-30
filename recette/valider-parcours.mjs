#!/usr/bin/env node
// Valide les parcours de recette (format recette-scenario/1.0 du « Co-pilote de recette »)
// contre recette/parcours.schema.json, sans dépendance : le script lit le schéma et en applique
// les mots-clés employés (type, required, properties, items, oneOf, enum, const, minLength,
// minItems, minimum, format « uri »). Il ajoute les règles du FORMAT-PARCOURS.md :
// identifiants uniques dans le fichier (étapes et contrôles, y compris ceux donnés par défaut),
// 5 à 15 étapes, 1 à 5 contrôles par étape, max_ms seulement avec measure, aucun secret visible.
//
// Usage : node recette/valider-parcours.mjs [fichiers…] [--textes]
//   sans fichier : tous les recette/parcours-*.json ;
//   --textes : liste aussi les textes entre « » des champs expected absents de fr.json
//   (simple contrôle de relecture : une donnée de test entre « » y figure normalement).
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..");
const SCHEMA = JSON.parse(readFileSync(join(HERE, "parcours.schema.json"), "utf8"));
const FR = join(ROOT, "packages/i18n/src/messages/fr.json");

const args = process.argv.slice(2);
const withTexts = args.includes("--textes");
const files = args.filter((arg) => !arg.startsWith("--"));
const targets = files.length > 0
  ? files
  : readdirSync(HERE).filter((name) => /^parcours-.+\.json$/.test(name)).sort().map((name) => join(HERE, name));

function typeOf(value) {
  if (Array.isArray(value)) return "array";
  if (value === null) return "null";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

// Applique le sous-ensemble de JSON Schema employé par parcours.schema.json.
function validate(schema, value, path, errors) {
  if (schema.const !== undefined && value !== schema.const) errors.push(`${path} : doit valoir ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path} : doit être l'une des valeurs ${JSON.stringify(schema.enum)}`);
  if (schema.oneOf) {
    const matches = schema.oneOf.filter((option) => {
      const inner = [];
      validate(option, value, path, inner);
      return inner.length === 0;
    });
    if (matches.length !== 1) errors.push(`${path} : doit correspondre à une seule des formes permises (${matches.length} trouvée(s))`);
  }
  if (schema.type) {
    const actual = typeOf(value);
    const ok = schema.type === actual || (schema.type === "number" && actual === "integer");
    if (!ok) {
      errors.push(`${path} : type ${actual} au lieu de ${schema.type}`);
      return;
    }
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path} : texte vide`);
    if (schema.format === "uri") {
      try {
        new URL(value);
      } catch {
        errors.push(`${path} : URL invalide`);
      }
    }
  }
  if (typeof value === "number" && schema.minimum !== undefined && value < schema.minimum) errors.push(`${path} : inférieur à ${schema.minimum}`);
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path} : au moins ${schema.minItems} élément(s)`);
    if (schema.items) value.forEach((item, index) => validate(schema.items, item, `${path}[${index}]`, errors));
  }
  if (typeOf(value) === "object") {
    for (const key of schema.required ?? []) if (!(key in value)) errors.push(`${path} : champ « ${key} » manquant`);
    for (const [key, sub] of Object.entries(schema.properties ?? {})) if (key in value) validate(sub, value[key], `${path}.${key}`, errors);
  }
}

// Textes de fr.json, pour le contrôle --textes : le texte brut, et chaque valeur à variables
// ({name}, pluriels ICU) changée en motif, pour reconnaître un texte affiché avec ses données.
const normalize = (text) => text.replace(/\u00a0|\u202f/g, " ").replace(/[’‘]/g, "'");
function frenchTexts() {
  const values = [];
  const walk = (node) => {
    if (typeof node === "string") {
      values.push(normalize(node));
      // Pluriels ICU : chaque forme (« one {# ligne…} », « other {# lignes…} ») compte aussi.
      for (const [, branch] of node.matchAll(/(?:zero|one|two|few|many|other|=\d+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
        values.push(normalize(branch.replace(/#/g, "{n}")));
      }
    }
    else if (node && typeof node === "object") Object.values(node).forEach(walk);
  };
  walk(JSON.parse(readFileSync(FR, "utf8")));
  const patterns = values.filter((value) => value.includes("{")).flatMap((value) => {
    let source = "";
    let literal = 0;
    let depth = 0;
    for (const char of value) {
      if (char === "{") {
        if (depth === 0) source += "[\\s\\S]*?";
        depth += 1;
      } else if (char === "}" && depth > 0) depth -= 1;
      else if (depth === 0) {
        source += char.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
        literal += 1;
      }
    }
    // Une valeur faite presque seulement de variables reconnaîtrait n'importe quel texte.
    return literal >= 6 ? [{ regex: new RegExp(`^${source}$`), literal }] : [];
  });
  return { text: values.join("\n"), patterns };
}
const knownText = (corpus, quoted) => {
  // « … » tient la place d'une donnée : chaque morceau doit figurer dans fr.json, ou le texte
  // entier (« … » remplacé par une valeur) doit être une valeur à variables de fr.json.
  const text = normalize(quoted);
  const pieces = text.split(/…|\.\.\./).map((piece) => piece.trim()).filter((piece) => piece.length > 2);
  if (pieces.every((piece) => corpus.text.includes(piece))) return true;
  const filled = text.replace(/…|\.\.\./g, "1");
  // Le texte fixe de la valeur doit faire au moins 40 % du texte cité : « Bonjour {name} » ne
  // suffit pas à reconnaître « Bonjour la planète ».
  return corpus.patterns.some((pattern) => pattern.literal >= 0.4 * filled.length && pattern.regex.test(filled));
};

// Les textes entre « », guillemets imbriqués compris : « Donnez un nom, par exemple « Léa ». ».
function quotations(text) {
  const found = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "«") {
      if (depth === 0) start = index + 1;
      depth += 1;
    } else if (text[index] === "»" && depth > 0) {
      depth -= 1;
      if (depth === 0) found.push(text.slice(start, index).trim());
    }
  }
  return found;
}

const SECRET = /(mot de passe|password|passwd|token=|secret=|apikey|api_key)\s*[:=]\s*\S+/i;

let failures = 0;
let corpus = null;
for (const file of targets) {
  const name = relative(ROOT, file);
  const errors = [];
  const warnings = [];
  let doc;
  try {
    doc = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    console.log(`✗ ${name} : JSON invalide (${error.message})`);
    failures += 1;
    continue;
  }
  validate(SCHEMA, doc, "parcours", errors);
  if (doc.schema !== "recette-scenario/1.0") errors.push("parcours.schema : « recette-scenario/1.0 » attendu");

  const steps = Array.isArray(doc.steps) ? doc.steps : [];
  if (steps.length < 5 || steps.length > 15) errors.push(`parcours.steps : ${steps.length} étape(s), 5 à 15 attendues`);
  const seen = new Map();
  const claim = (id, where) => {
    if (seen.has(id)) errors.push(`${where} : identifiant « ${id} » déjà employé (${seen.get(id)})`);
    else seen.set(id, where);
  };
  let checks = 0;
  steps.forEach((step, index) => {
    const stepId = step.id ?? `S${index + 1}`;
    claim(stepId, `steps[${index}]`);
    const list = Array.isArray(step.checks) ? step.checks : [];
    if (list.length < 1 || list.length > 5) errors.push(`steps[${index}] (${stepId}) : ${list.length} contrôle(s), 1 à 5 attendus`);
    list.forEach((check, position) => {
      checks += 1;
      const checkId = typeof check === "object" && check.id ? check.id : `${stepId}.${position + 1}`;
      claim(checkId, `steps[${index}].checks[${position}]`);
      if (typeof check === "object") {
        if (check.max_ms !== undefined && check.measure !== "page_load") errors.push(`${checkId} : max_ms sans measure « page_load »`);
        if (check.measure === "page_load" && !step.url && !/F5|recharg/i.test(step.instructions ?? "")) warnings.push(`${checkId} : mesure sans url d'étape (le testeur devra recharger la page)`);
      }
    });
  });
  const raw = JSON.stringify(doc);
  if (SECRET.test(raw)) errors.push("un secret semble présent (mot de passe, jeton, clé)");
  if (/https?:\/\/[^"\s]*\/(lien|rsvp|prestataire|invitations)\/?[?#][^"\s]*[A-Za-z0-9_-]{20,}/.test(raw)) errors.push("un lien personnel réel semble présent");

  if (withTexts) {
    corpus ??= frenchTexts();
    for (const step of steps) {
      for (const check of step.checks ?? []) {
        const expected = typeof check === "object" ? (check.expected ?? "") : "";
        for (const quoted of quotations(expected)) {
          if (!knownText(corpus, quoted)) warnings.push(`${check.id ?? "?"} : « ${quoted} » absent de fr.json`);
        }
      }
    }
  }

  if (errors.length > 0) {
    failures += 1;
    console.log(`✗ ${name}`);
    for (const message of errors) console.log(`    erreur : ${message}`);
  } else {
    console.log(`✓ ${name} — ${steps.length} étapes, ${checks} contrôles`);
  }
  for (const message of warnings) console.log(`    à relire : ${message}`);
}

if (targets.length === 0) {
  console.log("Aucun parcours trouvé.");
  process.exitCode = 1;
} else if (failures > 0) {
  console.log(`\n${failures} fichier(s) non conforme(s).`);
  process.exitCode = 1;
} else {
  console.log(`\n${targets.length} parcours conformes au schéma recette-scenario/1.0.`);
}
