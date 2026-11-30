// Lot 72g (CHR-06 ; J8, C-30 ; page 17 des maquettes du lot 68) — le champ d'heure de Symbola. Le champ
// natif du navigateur écrit « 05:30 PM » sur un navigateur réglé en anglais ; Symbola lit ce que la planner
// tape (« 17:30 », « 17h30 », « 17 h 30 », « 1730 », « 17 », « 5:30 pm ») et l'écrit dans la langue choisie
// dans Symbola, pas celle du navigateur : « 17 h 30 » en français, « 5:30 pm » en anglais. En base, les
// heures restent celles de l'horloge murale du jour J (« HH:MM »). Fonctions pures : elles servent au
// champ, à la liste, aux PDF et aux tests.
import { MINUTES_PER_DAY } from "./program-spans";

export type ClockLocale = "fr" | "en";

const pad = (value: number) => String(value).padStart(2, "0");

function clockOf(hours: number, minutes: number): string | null {
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return `${pad(hours)}:${pad(minutes)}`;
}

// « HH:MM » lu d'une saisie, ou null si elle n'est pas une heure. Une saisie vide n'est pas une heure :
// à l'appelant de dire si le champ est facultatif.
export function parseClock(input: string): string | null {
  const text = input
    .replace(/[  ]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (text === "") return null;
  if (text === "midi" || text === "noon") return "12:00";
  if (text === "minuit" || text === "midnight") return "00:00";
  // Anglais : « 5 pm », « 5:30 pm », « 12 am », « 5.30pm ».
  const meridiem = /^(\d{1,2})(?:\s?[:.h]\s?(\d{2}))?\s?(am|pm|a\.m\.|p\.m\.)$/.exec(text);
  if (meridiem) {
    const hours = Number(meridiem[1]);
    if (hours < 1 || hours > 12) return null;
    const afternoon = meridiem[3]!.startsWith("p");
    return clockOf((hours % 12) + (afternoon ? 12 : 0), Number(meridiem[2] ?? "0"));
  }
  // « 17:30 », « 17h30 », « 17 h 30 », « 17.30 », « 17h », « 17 h ».
  const separated = /^(\d{1,2}) ?[:h.] ?(\d{2})?$/.exec(text);
  if (separated) return clockOf(Number(separated[1]), Number(separated[2] ?? "0"));
  // « 1730 », « 930 » ; « 17 », « 9 ».
  if (/^\d{3,4}$/.test(text)) return clockOf(Number(text.slice(0, -2)), Number(text.slice(-2)));
  if (/^\d{1,2}$/.test(text)) return clockOf(Number(text), 0);
  return null;
}

// « 17 h 30 », « 17 h », « 0 h 15 » ; en anglais « 5:30 pm », « 5 pm », « 12 am ». Une valeur qui n'est
// pas « HH:MM » revient telle quelle (une saisie en cours).
export function formatClock(time: string, locale: ClockLocale): string {
  const match = /^(\d{2}):(\d{2})/.exec(time);
  if (!match) return time;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (locale === "en") {
    const twelve = hours % 12 === 0 ? 12 : hours % 12;
    const suffix = hours < 12 ? "am" : "pm";
    return minutes === 0 ? `${twelve} ${suffix}` : `${twelve}:${pad(minutes)} ${suffix}`;
  }
  return minutes === 0 ? `${hours} h` : `${hours} h ${pad(minutes)}`;
}

// « 17 h 30 – 18 h » ; une fin absente : le début seul.
export function formatClockRange(start: string, end: string | null, locale: ClockLocale): string {
  return end ? `${formatClock(start, locale)} – ${formatClock(end, locale)}` : formatClock(start, locale);
}

// Une durée lue d'une saisie, en minutes (1 à 1 440), ou null : « 30 », « 30 min », « 1 h 30 », « 1h30 »,
// « 1:30 », « 2 h », « 1 hr 30 min », « 90 mins ».
export function parseDuration(input: string): number | null {
  const text = input
    .replace(/[  ]/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (text === "") return null;
  let minutes: number | null = null;
  const plain = /^(\d{1,4}) ?(?:min|mins|minute|minutes|mn|m)?$/.exec(text);
  const hoursMinutes = /^(\d{1,2}) ?(?:h|hr|hrs|hour|hours|heure|heures|:) ?(?:(\d{1,2}) ?(?:min|mins|minute|minutes|mn|m)?)?$/.exec(text);
  if (plain) minutes = Number(plain[1]);
  else if (hoursMinutes) {
    const extra = Number(hoursMinutes[2] ?? "0");
    if (extra > 59) return null;
    minutes = Number(hoursMinutes[1]) * 60 + extra;
  }
  if (minutes === null || minutes < 1 || minutes > MINUTES_PER_DAY) return null;
  return minutes;
}
