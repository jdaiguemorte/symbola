// Lot 72g (NFR-02) — les textes de l'onglet « Programme », lus côté serveur (espace « ProgramTab », hors du
// catalogue envoyé à chaque page) et passés en propriétés à l'éditeur et à son menu « ⋯ ».
import type { getTranslations } from "next-intl/server";
import type { ProgramWords } from "./program-editor";
import type { ProgramMenuWords } from "./program-menu";

type Translator = Awaited<ReturnType<typeof getTranslations<"ProgramTab">>>;

export function programWords(t: Translator, { summary }: { summary: string }): ProgramWords {
  return {
    heading: t("heading"),
    summary,
    add: t("add"),
    colHours: t("colHours"),
    colMoment: t("colMoment"),
    point: t("point"),
    lineMenu: t.raw("lineMenu") as string,
    lineEdit: t("lineEdit"),
    lineDuplicate: t("lineDuplicate"),
    lineRemove: t("lineRemove"),
    lineRemoved: t.raw("lineRemoved") as string,
    lineRestored: t.raw("lineRestored") as string,
    undo: t("undo"),
    back: t("back"),
    checkDuplicate: t.raw("checkDuplicate") as string,
    checkOverlap: t.raw("checkOverlap") as string,
    checkSee: t("checkSee"),
    timeInvalid: t("timeInvalid"),
    durationInvalid: t("durationInvalid"),
  };
}

export function programMenuWords(t: Translator): ProgramMenuWords {
  return {
    menuLabel: t("menuLabel"),
    menuImport: t("menuImport"),
    menuImportHint: t("menuImportHint"),
    menuPdf: t("menuPdf"),
    menuPdfHint: t("menuPdfHint"),
    menuCalendar: t("menuCalendar"),
    menuCalendarHint: t("menuCalendarHint"),
    menuTemplate: t("menuTemplate"),
    menuTemplateHint: t("menuTemplateHint"),
    menuShift: t("menuShift"),
    menuShiftHint: t("menuShiftHint"),
    menuVersions: t("menuVersions"),
    menuVersionsHint: t("menuVersionsHint"),
    menuSection: t("menuSection"),
    menuSettings: t("menuSettings"),
    menuSettingsHint: t("menuSettingsHint"),
    close: t("close"),
    pdfTitle: t("pdfTitle"),
    pdfCouple: t("pdfCouple"),
    pdfCoupleHint: t("pdfCoupleHint"),
    pdfTeam: t("pdfTeam"),
    pdfTeamHint: t("pdfTeamHint"),
    shiftTitle: t("shiftTitle"),
    shiftDay: t("shiftDay"),
    shiftDirection: t("shiftDirection"),
    shiftLater: t("shiftLater"),
    shiftEarlier: t("shiftEarlier"),
    shiftBy: t("shiftBy"),
    shiftPreview: t("shiftPreview"),
    shiftPreviewEmpty: t("shiftPreviewEmpty"),
    shiftOutOfDay: t("shiftOutOfDay"),
    shiftInvalid: t("shiftInvalid"),
    shiftDone: t.raw("shiftDone") as string,
    shiftUndone: t("shiftUndone"),
    shiftCancel: t("shiftCancel"),
    undo: t("undo"),
  };
}
