// Lot 72g (CHR-06 ; C-30, D5 ; page 17 des maquettes du lot 68) — ce que la ligne ouverte du programme
// signale, sans jamais bloquer l'enregistrement, et l'aperçu de « Décaler tout le programme… ». Fonctions
// pures, sur l'horloge murale du jour J (« HH:MM ») : le fuseau et l'heure d'été n'y entrent pas.
import { MINUTES_PER_DAY, toMinutes } from "./program-spans";

export type CheckLine = { key: string; label: string; startTime: string; endTime: string | null; timing?: "span" | "point" | "marker" | null };

// « À vérifier : un moment « Photos de groupe » existe déjà à 18 h 45 » ; « … chevauche « Vin d'honneur » ».
export type LineCheck = { kind: "duplicate"; key: string; label: string; startTime: string } | { kind: "overlap"; key: string; label: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// Un doublon possible : le même nom à moins de deux heures.
export const DUPLICATE_WINDOW_MINUTES = 120;

export function sameMomentName(a: string, b: string): boolean {
  const key = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLocaleLowerCase("fr")
      .replace(/\s+/g, " ")
      .trim();
  return key(a) !== "" && key(a) === key(b);
}

// L'écart entre deux heures du même jour, en minutes, sans tenir compte du sens.
function gap(a: string, b: string): number {
  return Math.abs(toMinutes(a) - toMinutes(b));
}

// Une plage saisie (début et fin) ; une fin plus petite que le début passe minuit. Un moment ponctuel, un
// repère ou un moment sans fin n'a pas de plage : il ne chevauche rien (sa fin, s'il en faut une, est le
// moment suivant).
function rangeOf(line: CheckLine): [number, number] | null {
  if (!TIME.test(line.startTime) || !line.endTime || !TIME.test(line.endTime) || (line.timing ?? "span") !== "span") return null;
  const start = toMinutes(line.startTime);
  const end = toMinutes(line.endTime);
  return [start, end <= start ? end + MINUTES_PER_DAY : end];
}

export function programLineChecks(line: CheckLine, others: CheckLine[]): LineCheck[] {
  if (!TIME.test(line.startTime)) return [];
  const checks: LineCheck[] = [];
  const own = rangeOf(line);
  for (const other of others) {
    if (other.key === line.key || !TIME.test(other.startTime)) continue;
    if (sameMomentName(line.label, other.label) && gap(line.startTime, other.startTime) < DUPLICATE_WINDOW_MINUTES) {
      checks.push({ kind: "duplicate", key: other.key, label: other.label, startTime: other.startTime });
      continue;
    }
    const theirs = rangeOf(other);
    if (own && theirs && own[0] < theirs[1] && theirs[0] < own[1]) checks.push({ kind: "overlap", key: other.key, label: other.label });
  }
  return checks;
}

// « Décaler tout le programme… » : les heures d'une journée avancées ou retardées d'autant, la fin avec le
// début ; un moment sans fin (ponctuel ou non) garde sa fin vide. Un début qui sortirait du jour
// (avant 0 h, à partir de minuit) rend `outOfDay` : rien ne se décale, comme côté serveur
// (`shiftedTimes`, lot 30b).
export type DayShiftRow = { id: string; label: string; from: { startTime: string; endTime: string | null }; to: { startTime: string; endTime: string | null } | null };

function clockOf(minutes: number): string {
  const wrapped = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

export function shiftLine(line: { startTime: string; endTime: string | null }, minutes: number): { startTime: string; endTime: string | null } | null {
  const start = toMinutes(line.startTime) + minutes;
  if (start < 0 || start >= MINUTES_PER_DAY) return null;
  return { startTime: clockOf(start), endTime: line.endTime === null ? null : clockOf(toMinutes(line.endTime) + minutes) };
}

export function planDayShift(items: { id: string; label: string; startTime: string; endTime: string | null }[], minutes: number): { rows: DayShiftRow[]; outOfDay: boolean } {
  const rows = [...items]
    .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime))
    .map((item) => ({ id: item.id, label: item.label, from: { startTime: item.startTime, endTime: item.endTime }, to: minutes === 0 ? null : shiftLine(item, minutes) }));
  return { rows, outOfDay: minutes !== 0 && rows.some((row) => row.to === null) };
}
