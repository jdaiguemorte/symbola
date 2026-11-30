import { describe, expect, it } from "vitest";
import { FAST_LANE, FULL_SUITE, MAX_TRIAL, MEASURES, planParcours } from "./plan-parcours.mjs";

describe("ARC-20, SEC-36 — CI en deux vitesses : quels parcours jouer (lot 76, ADR 0124)", () => {
  it("sur main, la nuit et à la demande : la suite complète (Chromium en quatre parts, Firefox et WebKit, mesures à part)", () => {
    for (const event of ["push", "schedule", "workflow_dispatch"]) {
      const plan = planParcours({ event });
      expect(plan.complete).toBe(true);
      expect(plan.matrix).toBe(FULL_SUITE);
    }
    expect(FULL_SUITE.map((entry) => entry.projets)).toEqual([
      "--project=desktop --project=mobile-375 --shard=1/4",
      "--project=desktop --project=mobile-375 --shard=2/4",
      "--project=desktop --project=mobile-375 --shard=3/4",
      "--project=desktop --project=mobile-375 --shard=4/4",
      "--project=firefox --project=webkit --project=mobile-360 --project=desktop-1920 --project=zoom-150",
      "--project=desktop",
    ]);
    expect(FULL_SUITE.filter((entry) => entry.mode === "mesures")).toHaveLength(1);
  });

  it("sur une PR étiquetée « suite-complete » : la suite complète", () => {
    expect(planParcours({ event: "pull_request", labels: ["documentation", "suite-complete"] }).complete).toBe(true);
  });

  it("sur une PR : la voie rapide, avec les fichiers de parcours modifiés ou ajoutés, et les mesures dans leur job", () => {
    const plan = planParcours({
      event: "pull_request",
      labels: ["documentation"],
      changedFiles: ["apps/symbola/e2e/lot-72b-aujourdhui.spec.ts", "apps/symbola/app/page.tsx", "apps/symbola/e2e/dev-01-devis.spec.ts", "docs/lots/x.md"],
    });
    expect(plan.complete).toBe(false);
    expect(plan.matrix).toEqual([FAST_LANE, MEASURES]);
    expect(plan.fichiers).toEqual(["dev-01-devis.spec.ts", "lot-72b-aujourdhui.spec.ts"]);
    expect(plan.avertissements).toEqual([]);
  });

  it("joue les mesures sur chaque PR, même sans fichier de parcours modifié", () => {
    const plan = planParcours({ event: "pull_request", changedFiles: ["apps/symbola/app/page.tsx"] });
    expect(plan.matrix.map((entry) => entry.mode)).toEqual(["rapide", "mesures"]);
  });

  it("signale les outils communs des parcours modifiés (aides, configuration de Playwright)", () => {
    const plan = planParcours({ event: "pull_request", changedFiles: ["apps/symbola/e2e/helpers.ts", "apps/symbola/playwright.config.ts"] });
    expect(plan.fichiers).toEqual([]);
    expect(plan.avertissements).toHaveLength(1);
    expect(plan.avertissements[0]).toMatch(/helpers\.ts, apps\/symbola\/playwright\.config\.ts/);
  });

  it("la voie rapide tient dans sa limite : 25 min pour les parcours, 40 pour le job", () => {
    expect(FAST_LANE).toMatchObject({ mode: "rapide", projets: "--project=desktop --project=mobile-375", limite: 25, limite_job: 40 });
    for (const entry of FULL_SUITE) expect(entry.limite).toBeLessThan(entry.limite_job);
  });
});

describe("NFR-02 — L'essai des mesures seules, à la demande (lot 77, D2, ADR 0126)", () => {
  it("joue N jobs des mesures, chacun avec sa clé, et rien d'autre ; dix au plus", () => {
    const plan = planParcours({ event: "workflow_dispatch", trial: 3 });
    expect(plan.complete).toBe(false);
    expect(plan.matrix.map((entry) => entry.cle)).toEqual(["mesures-1", "mesures-2", "mesures-3"]);
    expect(plan.matrix.every((entry) => entry.mode === "mesures" && entry.projets === MEASURES.projets)).toBe(true);
    expect(planParcours({ event: "workflow_dispatch", trial: 25 }).matrix).toHaveLength(MAX_TRIAL);
  });

  it("sans essai demandé, ou hors d'une demande, le plan ne change pas", () => {
    expect(planParcours({ event: "workflow_dispatch" }).matrix).toBe(FULL_SUITE);
    expect(planParcours({ event: "push", trial: 3 }).matrix).toBe(FULL_SUITE);
    expect(planParcours({ event: "pull_request", trial: 3 }).matrix).toEqual([FAST_LANE, MEASURES]);
  });
});

// Le tableau des mesures et leur verdict (lots 76 et 77) : jugement-mesures.test.mjs.
