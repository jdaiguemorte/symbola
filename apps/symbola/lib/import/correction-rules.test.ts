// Lot 71g (HUB-14, P-03, P-16, P-18 ; spécification du lot 71, § 5.7, critères 4, 5 et 6 ; maquette 12) —
// les lignes à corriger à « Vérifier » (une date impossible, un montant ambigu, un poste manquant), la
// validation et la neutralisation de chaque correction côté serveur, et les messages d'un fichier déposé
// au mauvais endroit, en français et en anglais, sans mot technique.
import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import enMessages from "@symbola/i18n/messages/en.json";
import frMessages from "@symbola/i18n/messages/fr.json";
import { correctedValue, correctionInputSchema, isCorrectable, isRowToFix } from "./correction-rules";
import { misplacedNotice, rejectionNotice, takeoverLineFor, type NoticeContext } from "./upload-notice";

const t = createTranslator({ locale: "fr", messages: frMessages, namespace: "ImportErrors" }) as unknown as (key: string, values?: Record<string, string | number>) => string;
const tEn = createTranslator({ locale: "en", messages: enMessages, namespace: "ImportErrors" }) as unknown as (key: string, values?: Record<string, string | number>) => string;

const leaves = (value: unknown, path = ""): [string, string][] =>
  typeof value === "string" ? [[path, value]] : Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => leaves(child, path ? `${path}.${key}` : key));

describe("HUB-14 — Lignes à corriger à « Vérifier » (lot 71g, critère 4)", () => {
  it("une date impossible, un montant ambigu, un poste manquant se corrigent à l'écran", () => {
    expect(isCorrectable("budget_lines", { code: "invalid_date", fieldKey: "depositDueOn" })).toBe(true);
    expect(isCorrectable("budget_lines", { code: "ambiguous_amount", fieldKey: "plannedAmount" })).toBe(true);
    expect(isCorrectable("budget_lines", { code: "required_missing", fieldKey: "slotLabel" })).toBe(true);
  });

  it("une erreur qui ne se corrige pas ici laisse la ligne parmi celles qui ne seront pas reprises", () => {
    expect(isCorrectable("contacts", { code: "excluded_by_filter", fieldKey: "Catégorie" })).toBe(false);
    expect(isCorrectable("contacts", { code: "required_missing", fieldKey: "contactName" })).toBe(false);
    expect(isCorrectable("event_sheets", { code: "sheet_rejected", fieldKey: "source" })).toBe(false);
    expect(isRowToFix("budget_lines", { errors: [{ code: "invalid_date", fieldKey: "depositDueOn" }, { code: "invalid_choice", fieldKey: "status" }] })).toBe(false);
    expect(isRowToFix("budget_lines", { errors: [] })).toBe(false);
  });

  it("une date se corrige en jj/mm/aaaa ; une date qui n'existe pas reste refusée", () => {
    const error = { code: "invalid_date" as const, fieldKey: "depositDueOn", value: "31/02/2027" };
    expect(correctedValue("budget_lines", error, "28/02/2027")).toEqual({ ok: true, value: "2027-02-28" });
    expect(correctedValue("budget_lines", error, "31/02/2027")).toEqual({ ok: false, reason: "invalid_value" });
    expect(correctedValue("budget_lines", error, "2027-02-28")).toEqual({ ok: false, reason: "invalid_value" });
  });

  it("un montant ambigu prend l'une de ses deux lectures, et rien d'autre", () => {
    const error = { code: "ambiguous_amount" as const, fieldKey: "plannedAmount", value: "1.950" };
    expect(correctedValue("budget_lines", error, "195000")).toEqual({ ok: true, value: 195000 });
    expect(correctedValue("budget_lines", error, "195")).toEqual({ ok: true, value: 195 });
    expect(correctedValue("budget_lines", error, "999999")).toEqual({ ok: false, reason: "invalid_value" });
    expect(correctedValue("budget_lines", error, "1950,00")).toEqual({ ok: false, reason: "invalid_value" });
  });

  it("un montant illisible se réécrit en euros", () => {
    const error = { code: "invalid_amount" as const, fieldKey: "actualAmount", value: "environ 300" };
    expect(correctedValue("budget_lines", error, "1 950,00 €")).toEqual({ ok: true, value: 195000 });
    expect(correctedValue("budget_lines", error, "beaucoup")).toEqual({ ok: false, reason: "invalid_value" });
  });
});

describe("HUB-14, SEC-21 — Chaque correction repasse par la validation et la neutralisation (lot 71g, critère 5)", () => {
  const missingSlot = { code: "required_missing" as const, fieldKey: "slotLabel", value: "" };

  it("une correction qui commence par « = » est neutralisée", () => {
    expect(correctedValue("budget_lines", missingSlot, "=HYPERLINK(\"http://exemple.test\")")).toEqual({ ok: true, value: "'=HYPERLINK(\"http://exemple.test\")" });
    expect(correctedValue("budget_lines", missingSlot, "@SUM(A1)")).toEqual({ ok: true, value: "'@SUM(A1)" });
    expect(correctedValue("budget_lines", missingSlot, "Transport")).toEqual({ ok: true, value: "Transport" });
  });

  it("une correction vide, trop longue, ou sur une erreur qui ne se corrige pas est refusée", () => {
    expect(correctedValue("budget_lines", missingSlot, "   ")).toEqual({ ok: false, reason: "invalid_value" });
    expect(correctedValue("budget_lines", missingSlot, "x".repeat(201))).toEqual({ ok: false, reason: "invalid_value" });
    expect(correctedValue("contacts", { code: "invalid_email", fieldKey: "email", value: "a@" }, "a@b.test")).toEqual({ ok: false, reason: "not_correctable" });
    // Un champ sans erreur de ce genre (un montant marqué « date impossible ») : refusé.
    expect(correctedValue("budget_lines", { code: "invalid_date", fieldKey: "plannedAmount", value: "x" }, "12/12/2027")).toEqual({ ok: false, reason: "not_correctable" });
  });

  it("ce qu'envoie le formulaire est validé avant tout : ligne entière positive, champ et valeur bornés, rien de plus", () => {
    expect(correctionInputSchema.safeParse({ rowIndex: "4", fieldKey: "slotLabel", value: "Transport" }).success).toBe(true);
    expect(correctionInputSchema.safeParse({ rowIndex: "-1", fieldKey: "slotLabel", value: "x" }).success).toBe(false);
    expect(correctionInputSchema.safeParse({ rowIndex: "1.5", fieldKey: "slotLabel", value: "x" }).success).toBe(false);
    expect(correctionInputSchema.safeParse({ rowIndex: "1", fieldKey: "", value: "x" }).success).toBe(false);
    expect(correctionInputSchema.safeParse({ rowIndex: "1", fieldKey: "slotLabel", value: "x".repeat(501) }).success).toBe(false);
    expect(correctionInputSchema.safeParse({ rowIndex: "1", fieldKey: "slotLabel", value: "x", organizationId: "autre" }).success).toBe(false);
  });
});

const outside: NoticeContext = { requested: "contacts", available: ["contacts", "vendors", "budget_lines", "tasks", "event_sheets"], takeover: null };
const steps = (eventId: string | null) => ({
  id: "00000000-0000-4000-8000-000000000001",
  eventId,
  steps: [
    { kind: "vendor_book" as const, state: "done" },
    { kind: "event" as const, state: eventId ? "done" : "todo" },
    { kind: "budget" as const, state: "todo" },
    { kind: "event_vendors" as const, state: "todo" },
    { kind: "tasks" as const, state: "todo" },
    { kind: "program" as const, state: "todo" },
  ],
});

describe("HUB-14, P-16 — Un fichier déposé au mauvais endroit dit ce qu'il est et où il va (lot 71g, critères 1 et 2)", () => {
  it("un programme déposé à la ligne « Le mariage » : ce qu'il est, la ligne 6, sans le redéposer", () => {
    const notice = misplacedNotice(t, { kind: "program", pages: 3, days: 3, rows: 14 }, { requested: "event_sheets", available: [], takeover: steps(null) });
    expect(notice.message).toBe("Erreur : ce fichier n'est pas une fiche d'évènement. C'est un programme du jour J : 3 journées, des heures et des moments.");
    expect(notice.question).toBe("Le reprendre comme programme du jour J ?");
    expect(notice.detail).toContain("ligne 6 de la reprise, une fois le mariage créé");
    expect(notice.actions).toEqual([
      { kind: "resubmit", label: "Le garder pour la ligne 6", entityType: "program", takeoverKind: "program", keep: true },
      { kind: "link", label: "Saisir les noms et la date à la place", href: "/reprise/mariage?reprise=00000000-0000-4000-8000-000000000001" },
      { kind: "chooseFile", label: "Choisir un autre fichier" },
    ]);
  });

  it("un budget déposé comme contacts : ses colonnes, et « Le reprendre comme budget » mène à « Pour quel mariage ? »", () => {
    const notice = misplacedNotice(t, { kind: "budget_lines", columns: ["Poste", "Prévu", "Réel", "Acompte versé", "Solde"], rows: 14 }, outside);
    expect(notice.message).toBe("Erreur : ce fichier ressemble à un budget, pas à des contacts. Ses colonnes : Poste, Prévu, Réel, Acompte versé, Solde.");
    expect(notice.detail).toBe("Symbola vous demandera pour quel mariage.");
    expect(notice.actions[0]).toEqual({ kind: "resubmit", label: "Le reprendre comme budget", entityType: "budget_lines" });
  });

  it("dans une reprise dont le mariage existe, le fichier part tout de suite à sa ligne", () => {
    const notice = misplacedNotice(t, { kind: "budget_lines", columns: ["Poste", "Prévu", "Réel"], rows: 14 }, { requested: "vendors", available: [], takeover: steps("00000000-0000-4000-8000-000000000002") });
    expect(notice.actions[0]).toEqual({ kind: "resubmit", label: "Le reprendre comme budget", entityType: "budget_lines", takeoverKind: "budget", keep: true });
    expect(notice.detail).toBe("Il ira à la ligne 3 de la reprise : vous n'avez pas à le redéposer.");
  });

  it("hors reprise, un programme se reprend depuis la page de reprise de son mariage", () => {
    const notice = misplacedNotice(t, { kind: "program", pages: 3, days: 3 }, outside);
    expect(notice.actions.map((action) => action.kind)).toEqual(["link", "chooseFile"]);
    expect(notice.detail).toBe("Il se reprend depuis la page de reprise de son mariage.");
  });

  it("chaque sorte de fichier a sa ligne de reprise", () => {
    expect(takeoverLineFor("program")).toEqual({ kind: "program", line: 6 });
    expect(takeoverLineFor("event_sheets")).toEqual({ kind: "event", line: 2 });
    expect(takeoverLineFor("contacts")).toBeNull();
  });
});

describe("HUB-14, P-18 — Le catalogue des messages de l'import (lot 71g, critère 6)", () => {
  const facts = { maxSize: "10 Mo", maxRows: 5000 };

  it("chaque message dit « Erreur : », ce qui ne va pas, quoi faire, et propose un bouton", () => {
    const pages = rejectionNotice(t, "unsupported_format", { ...facts, hint: "iwork" }, outside);
    expect(pages.message).toBe("Erreur : Symbola ne lit pas les fichiers de Numbers ni de Pages. Depuis Numbers ou Pages, exportez en PDF ou en Excel, puis déposez ce fichier.");
    expect(pages.actions.map((action) => action.label)).toEqual(["Choisir un autre fichier", "Comment exporter ?"]);
    expect(rejectionNotice(t, "scanned", facts, outside).message).toMatch(/^Erreur : ce PDF est une image/);
    expect(rejectionNotice(t, "too_many_pages", { ...facts, pages: 3 }, { ...outside, requested: "event_sheets" }).message).toBe("Erreur : ce PDF a 3 pages ; une fiche d'évènement en a une. Déposez l'export « Fiche » de votre logiciel.");
    expect(rejectionNotice(t, "too_large", facts, outside).message).toContain("10 Mo");
    const none = rejectionNotice(t, "no_columns", facts, { ...outside, requested: "budget_lines" });
    expect(none.message).toBe("Erreur : aucune colonne de ce fichier ne ressemble à un budget. Vérifiez que la première ligne porte les titres (Poste, Prévu…), ou choisissez les colonnes à la main.");
    expect(none.actions[0]).toEqual({ kind: "resubmit", label: "Choisir les colonnes", entityType: "budget_lines", force: true });
    expect(t("reason.too_large_size", { size: "32 Mo", max: "10 Mo" })).toBe("Erreur : ce fichier pèse 32 Mo ; Symbola en lit 10 Mo au plus. Retirez les images, ou coupez-le en deux fichiers.");
    expect(t("writeFailed")).toBe("Erreur : l'import n'a pas été fait. Rien n'a été écrit. Vos choix sont gardés.");
  });

  it("aucun message de l'import ne contient « JSON », « encodage » ni « séparateur », et chacun a sa traduction anglaise", () => {
    const fr = leaves((frMessages as Record<string, unknown>).ImportErrors);
    const en = new Map(leaves((enMessages as Record<string, unknown>).ImportErrors));
    for (const [key, text] of [...fr, ...leaves((frMessages as Record<string, unknown>).Import)]) {
      expect(text, key).not.toMatch(/\bJSON\b|[Ee]ncodage|[Ss]éparateur/);
    }
    for (const [key] of fr) expect(en.get(key), key).toBeTruthy();
    for (const reason of ["empty", "too_large", "unsupported_format", "malformed", "infected", "scanned"]) {
      expect(rejectionNotice(tEn, reason, facts, outside).message, reason).toMatch(/^Error: /);
      expect(rejectionNotice(t, reason, facts, outside).message, reason).toMatch(/^Erreur : /);
    }
  });
});
