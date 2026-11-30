// Lot 71g (HUB-14, P-16, P-18 ; spécification du lot 71, § 5.7 ; maquette 12, « Mauvais fichier » et
// « Les messages ») — le message d'un fichier refusé à la porte de l'import : « Erreur : » et ce qui ne va
// pas, ce qu'il faut faire, et les boutons qui font la suite (le reprendre ailleurs sans le redéposer,
// saisir les noms et la date, choisir les colonnes, choisir un autre fichier). Jamais de mot technique,
// jamais « corrigez dans votre tableur » pour une erreur de porte.
import { TAKEOVER_STEP_IMPORT_KINDS, TAKEOVER_STEP_KINDS, type ImportEntityType, type TakeoverStepKind } from "@symbola/contracts";
import type { UnsupportedHint } from "@symbola/import-engine";
import type { ImportNotice, ImportNoticeAction } from "@/app/import/notice";
import type { ImportMisplacement } from "@/modules/hub/service";

type T = (key: string, values?: Record<string, string | number>) => string;

export type NoticeContext = {
  // La porte où le fichier a été déposé.
  requested: ImportEntityType;
  // Les sortes que « Reprendre et importer » propose à cette organisation (hors reprise).
  available: readonly string[];
  // La reprise d'où vient le fichier : son mariage (s'il existe) et l'état de ses lignes.
  takeover: { id: string; eventId: string | null; steps: readonly { kind: TakeoverStepKind; state: string }[] } | null;
};

// Le PDF qu'une ligne de reprise peut garder avant que le mariage existe (route d'envoi, `keep`).
const KEPT_WITHOUT_EVENT: readonly string[] = ["program", "event_vendors"];
const NEEDS_EVENT: readonly string[] = ["budget_lines", "tasks", "program", "event_vendors"];
export const HOW_TO_EXPORT_HREF = "/aide/ecrans/takeover";

/** La ligne de reprise qui reçoit une sorte d'import, et son numéro (1 à 6). */
export function takeoverLineFor(kind: string): { kind: TakeoverStepKind; line: number } | null {
  const index = TAKEOVER_STEP_KINDS.findIndex((step) => TAKEOVER_STEP_IMPORT_KINDS[step].includes(kind));
  return index === -1 ? null : { kind: TAKEOVER_STEP_KINDS[index]!, line: index + 1 };
}

function kindText(t: T, kind: string, form: "a" | "as"): string {
  return t(`kind.${kind}.${form}`);
}

function facts(t: T, misplaced: ImportMisplacement): string {
  if (misplaced.kind === "program" && misplaced.days) return t("facts.program", { days: misplaced.days });
  if (misplaced.kind === "event_vendors" && misplaced.rows) return t("facts.event_vendors", { count: misplaced.rows });
  if (misplaced.kind === "event_sheets") return t("facts.event_sheets");
  return t("facts.pages", { pages: misplaced.pages ?? 1 });
}

const chooseFile = (t: T): ImportNoticeAction => ({ kind: "chooseFile", label: t("chooseOther") });

// Un fichier d'une autre sorte : ce qu'il est, où il va, et le bouton qui l'y envoie.
export function misplacedNotice(t: T, misplaced: ImportMisplacement, context: NoticeContext): ImportNotice {
  const expected = kindText(t, context.requested, "a");
  const found = kindText(t, misplaced.kind, "a");
  const message = misplaced.columns
    ? t("misplacedTable", { found, expected, columns: misplaced.columns.join(", ") })
    : t("misplacedPdf", { found, expected, facts: facts(t, misplaced) });
  const as = kindText(t, misplaced.kind, "as");
  const actions: ImportNoticeAction[] = [];
  let detail: string | undefined;
  let question: string | undefined;

  if (context.takeover) {
    const target = takeoverLineFor(misplaced.kind);
    const step = target ? context.takeover.steps.find((candidate) => candidate.kind === target.kind) : undefined;
    const open = step ? step.state === "todo" || step.state === "no_file" || step.state === "covered" : false;
    const eventExists = context.takeover.eventId !== null;
    const keepable = target && open && (eventExists || !NEEDS_EVENT.includes(misplaced.kind) || KEPT_WITHOUT_EVENT.includes(misplaced.kind));
    if (target && keepable) {
      question = t("question", { as });
      const now = eventExists || !NEEDS_EVENT.includes(misplaced.kind);
      // Le mariage est là : le fichier part tout de suite à sa ligne ; sinon il y est gardé.
      detail = now ? t("goesToLine", { line: target.line }) : t("goesToLineLater", { line: target.line });
      actions.push({ kind: "resubmit", label: now ? t("importAs", { as }) : t("keepForLine", { line: target.line }), entityType: misplaced.kind, takeoverKind: target.kind, keep: true });
    } else if (target && !eventExists && NEEDS_EVENT.includes(misplaced.kind)) {
      detail = t("goesToLineLater", { line: target.line });
    }
    // La ligne « Le mariage » sans mariage : il se saisit à la place de la fiche.
    if (context.requested === "event_sheets" && !eventExists) actions.push({ kind: "link", label: t("enterNamesInstead"), href: `/reprise/mariage?reprise=${context.takeover.id}` });
  } else if (context.available.includes(misplaced.kind)) {
    question = t("question", { as });
    if (misplaced.kind === "budget_lines" || misplaced.kind === "tasks") detail = t("askWedding");
    actions.push({ kind: "resubmit", label: t("importAs", { as }), entityType: misplaced.kind });
  } else if (KEPT_WITHOUT_EVENT.includes(misplaced.kind)) {
    detail = t("fromTakeoverPage");
    actions.push({ kind: "link", label: t("takeoverLink"), href: "/reprise" });
  }
  actions.push(chooseFile(t));
  return { message, ...(question ? { question } : {}), ...(detail ? { detail } : {}), actions };
}

export type RejectionFacts = { hint?: UnsupportedHint | undefined; pages?: number | null; maxSize: string; maxRows: number };

// Les autres refus : un message par cas, chacun avec sa suite.
export function rejectionNotice(t: T, reason: string, extra: RejectionFacts, context: NoticeContext): ImportNotice {
  const other = chooseFile(t);
  if (reason === "unsupported_format" && extra.hint === "iwork") return { message: t("reason.iwork"), actions: [other, { kind: "link", label: t("howToExport"), href: HOW_TO_EXPORT_HREF }] };
  if (reason === "unsupported_format" && extra.hint) return { message: t(`hint.${extra.hint}`), actions: [other] };
  if (reason === "no_columns") {
    return {
      message: t("reason.no_columns", { expected: kindText(t, context.requested, "a"), examples: t(`kind.${context.requested}.columns`) }),
      actions: [{ kind: "resubmit", label: t("chooseColumns"), entityType: context.requested, force: true }, other],
    };
  }
  if (reason === "too_many_pages" && context.requested === "event_sheets" && extra.pages) return { message: t("reason.too_many_pages_sheet", { pages: extra.pages }), actions: [other] };
  if (reason === "scanned") return { message: t("reason.scanned"), actions: [other, { kind: "link", label: t("howToExport"), href: HOW_TO_EXPORT_HREF }] };
  const known = ["empty", "too_large", "too_many_rows", "too_many_columns", "unsupported_format", "malformed", "infected", "too_many_pages", "not_pdf", "not_event_vendors_pdf", "not_program_pdf", "too_many_files"];
  const key = known.includes(reason) ? reason : "malformed";
  return { message: t(`reason.${key}`, { max: extra.maxSize, rows: extra.maxRows }), actions: [other] };
}
