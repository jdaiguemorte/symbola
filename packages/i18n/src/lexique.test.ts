// Lot 70g (P-15, A16 ; C-85 à C-90) — contrôle automatique des textes, en cliquet.
// Les mots que Symbola n'écrit plus (colonne « On n'écrit plus » du lexique de DESIGN.md) sont dans
// lexique.json, une règle par ligne. Toute occurrence de fr.json ou du vocabulaire d'agence doit être
// tenue dans lexique-exceptions.json, avec sa raison ; une occurrence nouvelle fait échouer le test, et
// une exception qui ne sert plus aussi : retirer un mot, c'est effacer son exception.
import { describe, expect, it } from "vitest";
import exceptionsFile from "./lexique-exceptions.json";
import lexique from "./lexique.json";
import frMessages from "./messages/fr.json";
import agencyFr from "./messages/vocabulary/clients.fr.json";

type Rule = { id: string; motif: string; onEcrit: string; fondement: string; sansException?: boolean };
type Exceptions = Record<string, Record<string, string>>;

const rules = lexique.regles as Rule[];
const exceptions = Object.fromEntries(Object.entries(exceptionsFile).filter(([id]) => id !== "$comment")) as Exceptions;
const REASONS = ["sens", "maquettes récentes", "71g", "à reprendre"] as const; // « 73g » retiré : le lot 73g a vidé ses exceptions.

/** Les textes d'un catalogue, par clé à points (« Events.taskResponsible »). */
function flatten(node: unknown, prefix = ""): [string, string][] {
  if (typeof node === "string") return [[prefix, node]];
  if (node && typeof node === "object") return Object.entries(node).flatMap(([key, value]) => flatten(value, prefix ? `${prefix}.${key}` : key));
  return [];
}

const catalog = new Map([...flatten(frMessages), ...flatten(agencyFr).map(([key, value]) => [`vocabulary/clients:${key}`, value] as [string, string])]);

/** Les occurrences d'un mot retiré qui ne sont pas tenues en exception. */
function violations(texts: Map<string, string>, rulesToCheck: Rule[], held: Exceptions): string[] {
  return rulesToCheck.flatMap((rule) => {
    const pattern = new RegExp(rule.motif);
    return [...texts].filter(([key, text]) => pattern.test(text) && !(key in (held[rule.id] ?? {}))).map(([key, text]) => `${rule.id} — ${key} : « ${text.slice(0, 80)} » (on écrit : ${rule.onEcrit})`);
  });
}

describe("P-15 — Les mots retirés du lexique ne paraissent plus (lot 70g, contrôle en cliquet)", () => {
  it("chaque règle a un motif valide, un mot à écrire et son fondement, et un identifiant unique", () => {
    expect(rules.length).toBeGreaterThan(30);
    expect(new Set(rules.map((rule) => rule.id)).size).toBe(rules.length);
    for (const rule of rules) {
      expect(() => new RegExp(rule.motif), rule.id).not.toThrow();
      expect(rule.onEcrit, rule.id).not.toBe("");
      expect(rule.fondement, rule.id).not.toBe("");
    }
  });

  it("aucune occurrence d'un mot retiré hors des exceptions (fr.json et vocabulaire d'agence)", () => {
    expect(violations(catalog, rules, exceptions)).toEqual([]);
  });

  it("le contrôle échoue sur une occurrence ajoutée exprès", () => {
    const planted = new Map([...catalog, ["Essai.planted", "Marquer comme faite"], ["Essai.tab", "Rétroplanning"]]);
    const found = violations(planted, rules, exceptions);
    expect(found).toHaveLength(2);
    expect(found).toEqual(expect.arrayContaining([expect.stringContaining("retroplanning-onglet — Essai.tab"), expect.stringContaining("marquer-comme-fait — Essai.planted")]));
  });

  it("chaque exception sert encore : sa clé existe et porte toujours le mot (cliquet)", () => {
    const stale: string[] = [];
    for (const [id, held] of Object.entries(exceptions)) {
      const rule = rules.find((candidate) => candidate.id === id);
      expect(rule, id).toBeDefined();
      for (const key of Object.keys(held)) {
        const text = catalog.get(key);
        if (text === undefined || !new RegExp(rule!.motif).test(text)) stale.push(`${id} — ${key}`);
      }
    }
    expect(stale).toEqual([]);
  });

  it("chaque exception dit pourquoi elle reste : un autre sens, une maquette plus récente, ou le paquet qui la retire", () => {
    for (const [id, held] of Object.entries(exceptions)) {
      for (const [key, reason] of Object.entries(held)) {
        expect(REASONS.some((tag) => reason.startsWith(`${tag} : `)), `${id} — ${key} : ${reason}`).toBe(true);
      }
    }
  });

  it("les mots retirés par le lot 70 n'ont d'exception que pour un autre sens du mot", () => {
    for (const rule of rules.filter((candidate) => candidate.sansException)) {
      for (const [key, reason] of Object.entries(exceptions[rule.id] ?? {})) expect(reason, `${rule.id} — ${key}`).toMatch(/^sens : /);
    }
  });
});
