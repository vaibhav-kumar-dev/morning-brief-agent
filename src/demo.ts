/** The made-up company. Its files hold {{today}} instead of dates, so that every morning is this morning. */
import type { Files } from "./sources.js";

export type Change = { at: string; what: string; mail: { file: string; from: string; subject: string; text: string }; events: { id: string; start: string; end: string }[] };

const DAYS: Record<string, number> = { today: 0, yesterday: -1, tomorrow: 1, "two days ago": -2, "in nine days": 9 };
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function fill(text: string, today: Date): string {
  return text.replace(/\{\{([a-z ]+)\}\}(T?)/g, (whole, name: string, t: string) => {
    const shift = DAYS[name];
    if (shift === undefined) return whole;
    const day = isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() + shift));
    return t ? `${day.replaceAll("-", "")}T` : day;
  });
}
export const fillFiles = (files: Files, today: Date): Files => ({ mails: Object.fromEntries(Object.entries(files.mails).map(([name, raw]) => [name, fill(raw, today)])), calendar: fill(files.calendar, today), bills: fill(files.bills, today), paidBefore: files.paidBefore });

/** Something happens during the morning: a mail comes in and the calendar moves. */
export function arrive(files: Files, change: Change, today: Date): Files {
  const { file, from, subject, text } = change.mail;
  let calendar = files.calendar;
  for (const e of change.events) calendar = calendar.replace(new RegExp(`(UID:${e.id}\\r?\\nDTSTART:)[^\\r\\n]+(\\r?\\nDTEND:)[^\\r\\n]+`), `$1${fill(e.start, today)}$2${fill(e.end, today)}`);
  return { ...files, calendar, mails: { ...files.mails, [file]: `From: ${from}\nTo: Ines Okafor <ines@brightside-electric.example>\nSubject: ${subject}\nDate: ${isoDay(today)} ${change.at}\n\n${text}\n` } };
}
