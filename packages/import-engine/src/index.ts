export { readImportFile } from "./read";
// Lot 71g (HUB-14, P-16) : la sorte d'un fichier, lue dans son contenu.
export { bestTableKind, detectImportKind, recognizedHeaders, TABLE_KIND_MIN_COLUMNS, type DetectOptions, type ImportDetection, type PdfImportKind } from "./detect";
export { neutralizeCell, neutralizeTexts, needsNeutralization } from "./neutralize";
export { appNameCase } from "./name-case";
export { parseDelimited } from "./csv";
// Lecteur ZIP, aussi utilisé pour vérifier l'archive de l'export RGPD (RGPD-02).
export { ZipArchive } from "./zip";
export type {
  Delimiter,
  ImportFormat,
  ImportTable,
  ReadFailureReason,
  ReadLimits,
  ReadResult,
  TextEncoding,
  UnsupportedHint,
} from "./types";
export {
  LOW_CONFIDENCE_THRESHOLD,
  normalizeLabel,
  profileColumn,
  proposeMapping,
  type ColumnProfile,
  type ColumnProposal,
  type MappableField,
} from "./mapping";
export {
  ambiguousAmountReadings,
  detectDateOrder,
  detectDecimalStyle,
  looksLikeEmail,
  looksLikePhone,
  parseAmountCents,
  parseDate,
  parsePercentageBasisPoints,
  type DateOrder,
  type DecimalStyle,
} from "./values";
export {
  parseImportRows,
  type ColumnAssignment,
  type ImportValue,
  type ParsedImportRow,
  type RowError,
  type RowErrorCode,
  type RowFieldDefinition,
  type ValueSynonyms,
} from "./rows";
export {
  MATCH_THRESHOLD,
  bestMatch,
  clientsSimilarity,
  eventSimilarity,
  labelSimilarity,
  matchVendorType,
  textSimilarity,
  vendorSimilarity,
  VENDOR_TYPE_SYNONYM_SCORE,
  type MatchCandidate,
  type PersonName,
} from "./similarity";

// Lot 14 (ADR 0034) — lecture des PDF et exports d'un logiciel de planification tiers.
export { DEFAULT_PDF_LIMITS, looksLikePdf, readPdfText, type PdfFailureReason, type PdfLimits, type PdfPage, type PdfReadResult, type PdfTextItem } from "./pdf";
export { decodeHtmlEntities, looksLikeUrl, normalizePostalCode, splitList, splitPhones, tidyText, type PhoneEntry } from "./cleanup";
export {
  parseEventSheet,
  splitPersonName,
  type EventSheet,
  type EventSheetPerson,
  type EventSheetPlace,
  type EventSheetResult,
} from "./third-party/event-sheet";
// Lot 63b (CHR-08) — export « programme » du jour J du même logiciel, en PDF.
export {
  foldProgramText,
  matchProgramSpeaker,
  parseProgramContact,
  parseProgramExport,
  parseProgramTime,
  type ProgramExport,
  type ProgramExportContact,
  type ProgramExportContactKind,
  type ProgramExportResult,
  type ProgramExportRow,
  type ProgramExportSpeaker,
} from "./third-party/program-export";
export { parseEventVendorsExport, type EventVendorsExport, type EventVendorsExportResult, type EventVendorsExportRow } from "./third-party/event-vendors-export";
export {
  cleanVendorImportText,
  detectVendorsExport,
  normalizeVendorImportValues,
  parseVendorRating,
  normalizeVendorsExportRow,
  proposeVendorsExportMapping,
  type VendorsExportDetection,
  type VendorsExportProposal,
  type VendorsExportField,
  type VendorsExportRow,
} from "./third-party/vendors-export";
export {
  EVENT_SHEET_COLUMNS,
  EVENT_SHEET_FREE_COLUMNS,
  EVENT_SHEET_TECHNICAL_COLUMNS,
  assignPhones,
  eventSheetRejectionRow,
  eventSheetRow,
  eventSheetStatus,
  parsePlacesCell,
  placesCell,
  type EventSheetColumn,
  type EventSheetRejection,
} from "./third-party/event-sheet-row";
