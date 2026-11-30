// Lot 76 (NFR-01, NFR-02 ; ADR 0124) — chaque test de mesure du temps de réponse dit sa valeur, même
// quand il passe : dans la sortie des parcours, en annotation du rapport, et dans un fichier (une ligne
// JSON par mesure, E2E_MESURES_FICHIER) dont la CI tire le tableau « mesure, valeur, seuil, marge » du
// résumé du job. Appelé avant l'assertion : une mesure au-dessus du seuil s'affiche aussi.
// Les tests de mesure se reconnaissent à « NFR-01 » ou « NFR-02 » dans leur titre (ou celui de leur
// description) : la CI les joue à part, serveur chaud (playwright.config.ts, E2E_MESURES).
//
// Lot 77 (NFR-02 ; décisions D1 à D4 de Q52 ; ADR 0126) — sur une PR, la CI démarre aussi l'app de main
// sur la même machine (la référence, E2E_REFERENCE_URL, même base et même session) : measureServer
// envoie chaque requête aux deux serveurs, en alternance (PR puis main, main puis PR…), si bien qu'un
// ralentissement passager de la machine frappe les deux pareil, et relève le poids de chaque page
// (octets du HTML reçu). Le juge de l'écart est tools/ci-pipeline/jugement-mesures.mjs, appelé par le
// tableau du job ; sans référence (main, la nuit, en local), le test juge la valeur seule au seuil,
// comme avant.
import { appendFileSync } from "node:fs";
import { expect, type APIRequestContext, type TestInfo } from "@playwright/test";

export type PageWeight = { page: string; valeur: number; reference?: number };
export type Measure = {
  mesure: string;
  valeur: number;
  seuil: number;
  unite?: string;
  detail?: string;
  // Lot 77 : la valeur de main sur la même machine ; sinon, pourquoi elle manque.
  reference?: number;
  sansReference?: string;
  // Lot 77 (ADR 0126) : l'écart jugé, médiane, page par page, des écarts requête par requête (PR moins
  // main, chaque paire envoyée l'une après l'autre), et la page où il est le plus grand.
  ecart?: number;
  ecartPage?: string;
  // Lot 77 (D4) : une page des parcours P0 plus lourde que sur main au-delà de 5 Ko ou de 2 % est refusée.
  p0?: boolean;
  poids?: PageWeight[];
};

export const REFERENCE_URL = process.env.E2E_REFERENCE_URL || undefined;
// Avec une référence, chaque serveur reçoit au moins trois passages de réchauffement, pareils des deux
// côtés, avant les séries mesurées ; l'app de main en reçoit d'abord dix de plus, à elle seule : celle
// de la PR a déjà servi tout le socle (ordinateur et 375 px). Sans eux, au premier passage de la CI
// (PR #242, la même app des deux côtés), main sortait plus lente de 20 à 68 ms sur les mesures des
// paquets, et ses premières séries étaient les plus lentes.
const REFERENCE_WARMUP = 3;
const REFERENCE_EXTRA_WARMUP = 10;

export function reportMeasure(testInfo: TestInfo, measure: Measure): void {
  const unit = measure.unite ?? "ms";
  const value = Math.round(measure.valeur);
  const reference = typeof measure.reference === "number" ? `, main sur la même machine ${measure.reference} ${unit}, écart ${value - measure.reference} ${unit}` : "";
  const text = `${measure.mesure} : ${value} ${unit} (seuil ${measure.seuil} ${unit}, marge ${measure.seuil - value} ${unit}${reference})${measure.detail ? ` — ${measure.detail}` : ""}`;
  console.log(`Mesure — ${text}`);
  testInfo.annotations.push({ type: "mesure", description: text });
  const file = process.env.E2E_MESURES_FICHIER;
  if (file) appendFileSync(file, `${JSON.stringify({ ...measure, valeur: value, unite: unit })}\n`);
}

export function percentile(values: number[], rank: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((rank / 100) * sorted.length) - 1)]!;
}

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

// Une requête mesurée : l'adresse (relative au serveur), le client (sa session) et, pour le poids, le
// nom de la page.
export type Target = { client: APIRequestContext; path: string; page?: string };
// Un groupe de requêtes jugé ensemble (les pages P0, la recherche…) : chaque série en fait `rounds`
// tours, après `warmup` passages de réchauffement qui ne comptent pas (sinon, celui des options).
// Avec une référence : `referenceWarmup` passages des deux côtés au moins (trois par défaut), et
// `extraWarmup` passages de plus pour main seule (dix par défaut). `perMinute` : au plus tant de
// requêtes du groupe (des deux côtés) par minute glissante, les attentes hors chronomètre ; pour une
// route limitée par compte (la recherche : 120 par minute, L16-SEC-02), dont la limite est tenue en
// base, donc commune aux deux serveurs.
export type Group = { targets: Target[]; rounds: number; warmup?: number; referenceWarmup?: number; extraWarmup?: number; perMinute?: number };
export type GroupResult = { series: number[]; reference: number[] | null; sansReference?: string; requests: number; poids: PageWeight[]; ecart?: { valeur: number; page: string } };

type Timed = { ms: number; status: number; bytes: number };

async function timedRequest(client: APIRequestContext, url: string): Promise<Timed> {
  const start = performance.now();
  const response = await client.get(url);
  const body = await response.body();
  return { ms: performance.now() - start, status: response.status(), bytes: body.length };
}

// Mesure chaque groupe en `series` séries (95e centile de chacune), les groupes d'une série l'un après
// l'autre. Avec une référence, chaque requête part aux deux serveurs, dans un ordre qui alterne ; une
// réponse de main autre que 200 (page nouvelle de la PR, schéma changé) retire la référence de ce
// groupe, jugé alors sur sa valeur seule.
export async function measureServer(groups: Group[], options: { series?: number; warmup?: number } = {}): Promise<GroupResult[]> {
  const seriesCount = options.series ?? 3;
  const state = groups.map(() => ({ referenceOk: REFERENCE_URL !== undefined, sansReference: undefined as string | undefined }));
  const onReference = (path: string) => new URL(path, REFERENCE_URL).toString();
  const checkReference = (index: number, response: Timed): boolean => {
    if (response.status === 200) return true;
    state[index]!.referenceOk = false;
    state[index]!.sansReference = `page absente de main ou en erreur (réponse ${response.status})`;
    return false;
  };
  const warmup = (group: Group) => {
    const passes = group.warmup ?? options.warmup ?? 1;
    return REFERENCE_URL ? Math.max(passes, group.referenceWarmup ?? REFERENCE_WARMUP) : passes;
  };
  const extraWarmup = (group: Group) => (REFERENCE_URL ? (group.extraWarmup ?? REFERENCE_EXTRA_WARMUP) : 0);
  // La cadence de `perMinute` : l'heure des requêtes de la dernière minute, par groupe.
  const sent = groups.map((): number[] => []);
  const timed = async (index: number, client: APIRequestContext, url: string): Promise<Timed> => {
    const limit = groups[index]!.perMinute;
    if (limit) {
      const window = sent[index]!;
      while (window.length > 0 && performance.now() - window[0]! > 60_000) window.shift();
      if (window.length >= limit) {
        await new Promise((resolve) => setTimeout(resolve, 60_000 - (performance.now() - window[0]!) + 50));
        while (window.length > 0 && performance.now() - window[0]! > 60_000) window.shift();
      }
      window.push(performance.now());
    }
    return timedRequest(client, url);
  };
  for (let pass = 0; pass < Math.max(...groups.map(extraWarmup)); pass += 1) {
    for (const [index, group] of groups.entries()) {
      if (pass >= extraWarmup(group) || !state[index]!.referenceOk) continue;
      for (const target of group.targets) checkReference(index, await timed(index, target.client, onReference(target.path)));
    }
  }
  for (let pass = 0; pass < Math.max(...groups.map(warmup)); pass += 1) {
    for (const [index, group] of groups.entries()) {
      if (pass >= warmup(group)) continue;
      for (const target of group.targets) {
        await timed(index, target.client, target.path);
        if (state[index]!.referenceOk) checkReference(index, await timed(index, target.client, onReference(target.path)));
      }
    }
  }
  const results: GroupResult[] = groups.map(() => ({ series: [], reference: [], requests: 0, poids: [] }));
  // Les écarts requête par requête (PR moins main), par groupe et par adresse.
  const pairs = groups.map((group) => group.targets.map((): number[] => []));
  for (let series = 0; series < seriesCount; series += 1) {
    for (const [index, group] of groups.entries()) {
      const own: number[] = [];
      const reference: number[] = [];
      for (let round = 0; round < group.rounds; round += 1) {
        for (const [position, target] of group.targets.entries()) {
          const referenceFirst = (round + position) % 2 === 1;
          let ownResponse: Timed | undefined;
          let referenceResponse: Timed | undefined;
          for (const side of referenceFirst ? ["reference", "own"] : ["own", "reference"]) {
            if (side === "own") {
              ownResponse = await timed(index, target.client, target.path);
              expect(ownResponse.status, target.path).toBe(200);
              own.push(ownResponse.ms);
            } else if (state[index]!.referenceOk) {
              referenceResponse = await timed(index, target.client, onReference(target.path));
              if (checkReference(index, referenceResponse)) reference.push(referenceResponse.ms);
            }
          }
          if (ownResponse && referenceResponse?.status === 200) pairs[index]![position]!.push(ownResponse.ms - referenceResponse.ms);
          if (series === 0 && round === 0 && target.page) {
            results[index]!.poids.push({ page: target.page, valeur: ownResponse!.bytes, ...(referenceResponse?.status === 200 ? { reference: referenceResponse.bytes } : {}) });
          }
        }
      }
      results[index]!.series.push(Math.round(percentile(own, 95)));
      results[index]!.reference!.push(Math.round(percentile(reference.length > 0 ? reference : [0], 95)));
      results[index]!.requests = own.length;
    }
  }
  return results.map((result, index) => {
    if (state[index]!.referenceOk) {
      // L'écart d'une adresse : la médiane de ses écarts par paire ; celui du groupe : l'adresse la plus
      // ralentie. Le 95e centile d'une vingtaine de requêtes est presque leur maximum : à l'essai « main
      // contre main », son écart allait de -41 à +87 ms sur le carnet, à app égale.
      const gaps = pairs[index]!.map((values, position) => ({ valeur: Math.round(median(values)), page: groups[index]!.targets[position]!.page ?? groups[index]!.targets[position]!.path }));
      const worst = gaps.reduce((max, gap) => (gap.valeur > max.valeur ? gap : max));
      return { ...result, ecart: worst };
    }
    const { sansReference } = state[index]!;
    return { ...result, reference: null, poids: result.poids.map(({ page, valeur }) => ({ page, valeur })), ...(REFERENCE_URL && sansReference ? { sansReference } : {}) };
  });
}

// La mesure d'un groupe, médiane des 95e centiles de ses séries, PR et main ; dite (reportMeasure), puis
// jugée : sans référence, au seuil, ici (assertion souple : les autres mesures du test sont dites
// aussi) ; avec une référence, par le tableau du job (jugement-mesures.mjs).
export function reportServerMeasure(testInfo: TestInfo, result: GroupResult, measure: { mesure: string; seuil: number; p0?: boolean }): number {
  const value = median(result.series);
  const reference = result.reference ? median(result.reference) : undefined;
  const detail = `séries : ${result.series.join(", ")} ms${result.reference ? ` ; main : ${result.reference.join(", ")} ms` : ""}, ${result.requests} requêtes chacune`;
  reportMeasure(testInfo, {
    ...measure,
    valeur: value,
    detail,
    ...(reference !== undefined ? { reference } : {}),
    ...(result.ecart ? { ecart: result.ecart.valeur, ecartPage: result.ecart.page } : {}),
    ...(result.sansReference ? { sansReference: result.sansReference } : {}),
    ...(result.poids.length > 0 ? { poids: result.poids } : {}),
  });
  if (!REFERENCE_URL) expect.soft(value, `${measure.mesure} — ${detail}`).toBeLessThan(measure.seuil);
  return value;
}
