// Lot 40c (NFR-01, NFR-02, UX-15, HUB-12 ; décisions D15, D16 ; ADR 0078) — le temps de réponse,
// mesuré à chaque version sur l'app compilée :
// - affichage (NFR-01) : chaque écran des parcours P0 ouvert à froid (sans cache) en profil
//   « téléphone de milieu de gamme en 4G » (celui de Lighthouse pour mobile : 1,6 Mbit/s, latence
//   150 ms, processeur ralenti quatre fois) ; le plus grand affichage (LCP) sous 2,5 s, et aucune
//   erreur dans la page (l'erreur d'hydratation de la fiche, corrigée au lot 40c, en était une) ;
// - interaction : la réaction visible à un geste sous 200 ms, sous 100 ms pour un geste optimiste
//   (UX-15), processeur ralenti quatre fois ;
// - serveur (NFR-02) : 95e centile des pages des parcours P0 sous 300 ms, recherche (HUB-12) sous
//   500 ms.
// Chromium seulement (bridage par le protocole des outils de développement), une fois par version.
// Les chiffres vont au résumé du job de CI et au rapport des parcours.
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { atelier40c, type Atelier40c } from "./atelier-40c";
import { signIn } from "./helpers";
import { measureServer, median, reportMeasure, reportServerMeasure, type Target } from "./mesure";

const LCP_LIMIT_MS = 2500;
const GESTURE_LIMIT_MS = 200;
const OPTIMISTIC_LIMIT_MS = 100;
const SERVER_P95_LIMIT_MS = 300;
const SEARCH_P95_LIMIT_MS = 500;
const SERIES = 3;
const MOBILE_4G = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };

// Lot 65 : chaque mesure est indépendante (préparation commune dans beforeAll, refaite par un
// nouveau processus après un échec). En mode « serial », l'échec d'un geste (NFR-01) sautait la
// mesure du serveur (NFR-02) à chaque reprise de la CI : elle n'était jouée qu'une fois.
test.describe.configure({ mode: "default" });

let setup: Atelier40c;
// Sessions de la titulaire et des mariés (lien échangé), reprises par chaque contexte neuf (cache
// vide, connexion gardée).
let session!: Awaited<ReturnType<BrowserContext["storageState"]>>;
let coupleSession!: Awaited<ReturnType<BrowserContext["storageState"]>>;
const lines: string[] = [];

async function throttled(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", MOBILE_4G);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

// Écran ouvert à froid (contexte neuf, aucun cache) : plus grand affichage et erreurs de la page.
async function coldLoad(browser: Browser, url: string, storageState: typeof session): Promise<{ lcp: number; errors: string[] }> {
  const context = await browser.newContext({ storageState, locale: "fr-FR", viewport: { width: 375, height: 812 } });
  try {
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message.slice(0, 200)));
    await page.addInitScript(() => {
      (window as unknown as { __lcp: number }).__lcp = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) (window as unknown as { __lcp: number }).__lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    await throttled(page);
    await page.goto(url, { waitUntil: "load" });
    await page.waitForTimeout(800);
    const lcp = await page.evaluate(() => (window as unknown as { __lcp: number }).__lcp);
    return { lcp: Math.round(lcp), errors };
  } finally {
    await context.close();
  }
}

// Une mesure ne vaut que seule : la CI joue un parcours à la fois ; en local, `--workers=1`. Sous la
// charge de parcours en parallèle, le serveur répondait à 314 ms au lieu de 130 (17/11/2026).
function measured(testInfo: { project: { name: string }; config: { workers: number } }): boolean {
  return testInfo.project.name === "desktop" && testInfo.config.workers === 1;
}

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "mesures : une fois par version, sous Chromium");
  test.skip(testInfo.config.workers !== 1, "mesures : un seul parcours à la fois (la CI, ou --workers=1 en local)");
});

test.beforeAll(async ({ browser }, testInfo) => {
  if (!measured(testInfo)) return;
  setup = await atelier40c("mesures");
  const context = await browser.newContext({ locale: "fr-FR" });
  const page = await context.newPage();
  await signIn(page, setup.email, /\/$/);
  session = await context.storageState();
  await context.close();
  // Le lien des mariés s'échange une fois contre leur session du portail.
  const couple = await browser.newContext({ locale: "fr-FR" });
  const portal = await couple.newPage();
  await portal.goto(setup.coupleUrl);
  await expect(portal).toHaveURL(/\/portail$/);
  coupleSession = await couple.storageState();
  await couple.close();
});

test.afterAll(({}, testInfo) => {
  if (!measured(testInfo) || lines.length === 0) return;
  const report = ["### Mesures du lot 40c (NFR-01, NFR-02, UX-15, HUB-12)", "", "| Mesure | Valeur | Seuil |", "| --- | ---: | ---: |", ...lines, ""].join("\n");
  console.log(report);
  // Lot 76 : le résumé du job reçoit le tableau de toutes les mesures, avec leur marge (e2e/mesure.ts).
});

test("NFR-01 — chaque écran des parcours P0 s'affiche en moins de 2,5 s sur un téléphone de milieu de gamme en 4G, sans erreur", async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const screens: [string, string, typeof session][] = [
    ["Aujourd'hui", "/", session],
    ["Tâches", "/taches", session],
    ["Synthèse de l'évènement", `/events/${setup.eventId}`, session],
    ["Rétroplanning", `/events/${setup.eventId}?onglet=taches`, session],
    ["Budget", `/budget/${setup.eventId}/detail`, session],
    ["Devis", "/devis", session],
    ["Contacts", "/contacts", session],
    ["Jour J", `/jour-j/${setup.eventId}`, session],
    ["Portail des mariés", "/portail", coupleSession],
  ];
  const problems: string[] = [];
  for (const [name, url, storageState] of screens) {
    const { lcp, errors } = await coldLoad(browser, url, storageState);
    lines.push(`| Affichage : ${name} | ${lcp} ms | ${LCP_LIMIT_MS} ms |`);
    reportMeasure(testInfo, { mesure: `NFR-01 — affichage à froid en 4G : ${name}`, valeur: lcp, seuil: LCP_LIMIT_MS });
    if (lcp === 0 || lcp > LCP_LIMIT_MS) problems.push(`${name} : ${lcp} ms`);
    for (const error of errors) problems.push(`${name} : erreur dans la page (${error})`);
  }
  expect(problems).toEqual([]);
});

test("NFR-01, UX-15 — un geste optimiste réagit en moins de 100 ms ; ⌘K ouvre la palette en moins de 200 ms", async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const context = await browser.newContext({ storageState: session, locale: "fr-FR" });
  try {
    const page = await context.newPage();
    await page.goto("/taches");
    await expect(page.getByRole("button", { name: "Fait « Confirmer le lieu »" })).toBeVisible();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    const check = await page.evaluate(async () => {
      // Lot 70c : « Fait » de la ligne type ; la coche se voit à l'attribut data-done (mise à jour optimiste).
      const button = [...document.querySelectorAll<HTMLButtonElement>(".task-done-button")].find((candidate) => candidate.getAttribute("aria-label")?.includes("Confirmer le lieu")) ?? null;
      if (!button) return -1;
      const start = performance.now();
      const reacted = new Promise<number>((done) => {
        const observer = new MutationObserver(() => {
          if (button.dataset.done === "true") {
            observer.disconnect();
            done(performance.now() - start);
          }
        });
        observer.observe(button, { attributes: true, attributeFilter: ["data-done"] });
      });
      button.click();
      return reacted;
    });
    lines.push(`| Coche d'une tâche (réaction visible) | ${Math.round(check)} ms | ${OPTIMISTIC_LIMIT_MS} ms |`);
    reportMeasure(testInfo, { mesure: "UX-15 — coche d'une tâche (réaction visible)", valeur: check, seuil: OPTIMISTIC_LIMIT_MS });
    expect(check).toBeGreaterThanOrEqual(0);
    expect(check).toBeLessThan(OPTIMISTIC_LIMIT_MS);

    // ⌘K (Ctrl+K) : le champ de la palette prend le focus, prêt à saisir.
    const palette = await page.evaluate(async () => {
      const start = performance.now();
      const focused = new Promise<number>((done) => {
        const poll = () => (document.activeElement?.getAttribute("role") === "combobox" ? done(performance.now() - start) : requestAnimationFrame(poll));
        requestAnimationFrame(poll);
      });
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }));
      return focused;
    });
    lines.push(`| ⌘K : la palette prête à saisir | ${Math.round(palette)} ms | ${GESTURE_LIMIT_MS} ms |`);
    reportMeasure(testInfo, { mesure: "NFR-01 — ⌘K : la palette prête à saisir", valeur: palette, seuil: GESTURE_LIMIT_MS });
    expect(palette).toBeLessThan(GESTURE_LIMIT_MS);
  } finally {
    await context.close();
  }
});

test("NFR-02, HUB-12 — 95 % des requêtes des parcours P0 en moins de 300 ms ; la recherche en moins de 500 ms", async ({ browser }, testInfo) => {
  test.setTimeout(300_000);
  const context = await browser.newContext({ storageState: session, locale: "fr-FR" });
  const coupleContext = await browser.newContext({ storageState: coupleSession, locale: "fr-FR" });
  try {
    const request = context.request;
    // Lot 77 (D4) : chaque page porte son nom, pour le poids (octets du HTML reçu) comparé à main.
    const planner: [string, string][] = [
      ["Aujourd'hui", "/"],
      ["Tâches", "/taches"],
      ["Synthèse de l'évènement", `/events/${setup.eventId}`],
      ["Rétroplanning", `/events/${setup.eventId}?onglet=taches`],
      ["Budget", `/budget/${setup.eventId}`],
      ["Devis", "/devis"],
      ["Contacts", "/contacts"],
      ["Jour J", `/jour-j/${setup.eventId}`],
    ];
    const pages: Target[] = [...planner.map(([page, path]): Target => ({ client: request, path, page })), { client: coupleContext.request, path: "/portail", page: "Portail des mariés" }];
    const searches: Target[] = ["Inès", "Sacha", "traiteur", "Salon", "lieu", "plan de table", "Inès Sacha", "photographe", "faire-part", "dégustation"].map((query) => ({ client: request, path: `/recherche/instantanee?q=${encodeURIComponent(query)}` }));
    // Un premier passage réveille le serveur (connexions, caches) ; il ne compte pas (lot 77 : trois,
    // pareils des deux côtés, avec une référence).
    // Lot 65 (décision de Julien du 22/11/2026, ADR 0078) : trois séries ; le seuil vaut pour la
    // médiane de leurs 95e centiles. Une série seule, sur une machine de CI partagée, variait de 212 à
    // 343 ms d'une version à l'autre, sur main comme ailleurs. Lot 77 (ADR 0126) : sur une PR, chaque
    // requête part aussi à l'app de main, sur la même machine, en alternance.
    const [pageResult, searchResult] = await measureServer(
      [
        { targets: pages, rounds: 8 },
        // Lot 77 : la recherche est limitée à 120 requêtes par minute et par compte, compte commun aux
        // deux serveurs ; au premier essai, le réchauffement de main et les requêtes doublées la
        // dépassaient (réponse 429). Un passage de réchauffement, aucun de plus pour main, 100 par
        // minute au plus. Sans référence, rien ne change (60 recherches en tout).
        { targets: searches, rounds: 2, warmup: 0, referenceWarmup: 1, extraWarmup: 0, perMinute: 100 },
      ],
      { series: SERIES, warmup: 1 },
    );
    const pagesP95 = median(pageResult!.series);
    const searchP95 = median(searchResult!.series);
    lines.push(`| Serveur : pages des parcours P0, médiane des 95e centiles de ${SERIES} séries (${pageResult!.requests} requêtes chacune : ${pageResult!.series.join(", ")} ms) | ${pagesP95} ms | ${SERVER_P95_LIMIT_MS} ms |`);
    lines.push(`| Serveur : recherche, médiane des 95e centiles de ${SERIES} séries (${searchResult!.requests} requêtes chacune : ${searchResult!.series.join(", ")} ms) | ${searchP95} ms | ${SEARCH_P95_LIMIT_MS} ms |`);
    reportServerMeasure(testInfo, pageResult!, { mesure: `NFR-02 — serveur : pages des parcours P0 (médiane des 95e centiles de ${SERIES} séries)`, seuil: SERVER_P95_LIMIT_MS, p0: true });
    reportServerMeasure(testInfo, searchResult!, { mesure: `HUB-12 — serveur : recherche (médiane des 95e centiles de ${SERIES} séries)`, seuil: SEARCH_P95_LIMIT_MS });
  } finally {
    await context.close();
    await coupleContext.close();
  }
});
