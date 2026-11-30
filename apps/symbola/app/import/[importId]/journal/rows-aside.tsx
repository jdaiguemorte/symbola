// Lot 71g (HUB-14, C-58 ; spécification du lot 71, § 5.7, critère 4 ; maquette 12) — au bilan, « Ce qui
// n'a pas été repris » : chaque ligne laissée de côté, par son numéro et ses motifs en mots (aucune valeur
// du fichier n'est gardée au journal).
import { getTranslations } from "next-intl/server";

export async function RowsAsideList({ rows }: { rows: { line: number; reasons: { fieldKey: string; code: string }[] }[] }) {
  const t = await getTranslations("ImportErrors");
  const tImport = await getTranslations("Import");
  const reason = (entry: { fieldKey: string; code: string }) => {
    const field = entry.fieldKey === "slotLabel" ? t("rows.slot") : tImport.has(`field.${entry.fieldKey}`) ? tImport(`field.${entry.fieldKey}`) : entry.fieldKey;
    return t.has(`aside.${entry.code}`) ? t(`aside.${entry.code}`, { field }) : t("aside.other", { field });
  };
  return (
    <ul className="rows-aside">
      {rows.map((row) => (
        <li key={row.line}>{t("aside.line", { line: row.line, reasons: row.reasons.map(reason).join(" ; ") })}</li>
      ))}
    </ul>
  );
}
