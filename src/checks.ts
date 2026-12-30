/** What a program can know for sure is not left to a model. */
import type { Brief } from "./team.js";
import type { Bill, Event, Sources } from "./sources.js";

export type Finding = { kind: "clash"; events: [string, string]; text: string } | { kind: "account" | "twice" | "late"; bill: string; text: string };

export function findProblems(s: Sources): Finding[] {
  const found: Finding[] = [];
  s.events.forEach((a, i) => {
    for (const b of s.events.slice(i + 1)) if (b.day === a.day && b.start < a.end) found.push({ kind: "clash", events: [a.id, b.id], text: `${a.day === s.today ? "Today" : "Tomorrow"} ${b.what} starts at ${b.start}, but ${a.what} ends at ${a.end}.` });
  });
  const seen = new Map<string, Bill>();
  for (const b of s.bills) {
    const known = s.vendors.find((v) => v.vendor === b.vendor);
    if (known && known.account !== b.account) found.push({ kind: "account", bill: b.id, text: `New bank account. ${b.vendor} was paid ${known.times} times on the account ending in ${known.account}, this bill names ${b.account}. Call them on a number you already have.` });
    const key = `${b.vendor}|${b.number}`;
    if (seen.has(key)) found.push({ kind: "twice", bill: b.id, text: `The same bill is there twice, number ${b.number}.` });
    else seen.set(key, b);
    if (b.due < s.today) found.push({ kind: "late", bill: b.id, text: `Late since ${longDay(b.due)}.` });
  }
  return found;
}

export const longDay = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" });

export type Fix = { what: string; why: string };
export type Row = { event: Event; note: string; clash: string };
export type Money = { bill: Bill; note: string };
export type Answer = { mail: Sources["mails"][number]; what: string; draft: string };
export type Page = { today: string; owner: string; firstLine: string; schedule: Row[]; answers: Answer[]; pay: Money[]; hold: Money[]; canWait: string[]; tomorrow: { line: string; events: { event: Event; clash: string }[] }; fixes: Fix[] };

const TIME = /\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(am|pm)?\b|\b(1[0-2]|[1-9])\s?(am|pm)\b/gi;
const AMOUNT = /[$€£]\s?\d[\d,]*(?:\.\d+)?/g;

/** Every time and amount in a free text has to stand somewhere in the sources. */
export function madeUp(text: string, s: Sources): string[] {
  const haystack = JSON.stringify([s.events, s.mails.map((m) => [m.subject, m.text]), s.bills]).toLowerCase();
  const times = [...text.matchAll(TIME)].filter(([whole, h, m = "00", half, h2, half2]) => {
    const late = (half ?? half2)?.toLowerCase() === "pm";
    let hour = Number(h ?? h2);
    if (late && hour < 12) hour += 12;
    const as24 = `${String(hour).padStart(2, "0")}:${m}`;
    return !haystack.includes(as24) && !haystack.includes(whole.toLowerCase());
  });
  const amounts = [...text.matchAll(AMOUNT)].filter(([whole]) => !s.bills.some((b) => b.amount === Number(whole.replace(/[^\d.]/g, ""))));
  return [...times, ...amounts].map(([whole]) => whole.trim());
}

/** Fills in the facts by id, puts back what was forgotten and takes out what is not true. */
export function buildPage(brief: Brief, s: Sources, findings: Finding[]): Page {
  const fixes: Fix[] = [];
  const honest = (text: string, where: string): string => {
    const wrong = madeUp(text, s);
    if (!wrong.length) return text;
    fixes.push({ what: `${where}: "${text}"`, why: `${wrong.join(" and ")} is in none of the sources, so the note was taken out.` });
    return "";
  };
  const today = s.events.filter((e) => e.day === s.today);
  const overlap = (event: Event) => {
    const clash = findings.find((f) => f.kind === "clash" && f.events[1] === event.id);
    return clash?.kind === "clash" ? `Overlaps with: ${s.events.find((e) => e.id === clash.events[0])?.what}` : "";
  };
  const schedule = today.map((event) => {
    const row = brief.schedule.find((r) => r.event === event.id);
    if (!row) fixes.push({ what: event.what, why: "It was missing in the schedule, so it was added." });
    return { event, note: honest(row?.note ?? "", event.what), clash: overlap(event) };
  });
  for (const r of brief.schedule) if (!today.some((e) => e.id === r.event)) fixes.push({ what: r.event, why: "This event does not exist today, so it was left out." });

  const answers = brief.answers.flatMap(({ mail: id, what, draft }) => {
    const mail = s.mails.find((m) => m.id === id);
    if (!mail) return void fixes.push({ what: id, why: "There is no such mail, so the answer was left out." }), [];
    const wrong = madeUp(draft, s);
    if (wrong.length) return void fixes.push({ what: `Answer to ${mail.name}`, why: `The draft says ${wrong.join(" and ")}, which is in none of the sources. It was left out.` }), [];
    return [{ mail, what: honest(what, mail.name) || mail.subject, draft }];
  });

  const stop = new Map(findings.flatMap((f) => (f.kind === "account" || f.kind === "twice" ? [[f.bill, f.text] as const] : [])));
  const pay: Money[] = [];
  const hold: Money[] = [];
  for (const bill of s.bills) {
    const wanted = brief.pay_today.find((p) => p.bill === bill.id);
    const held = brief.hold.find((h) => h.bill === bill.id);
    const reason = stop.get(bill.id);
    if (reason) {
      if (wanted) fixes.push({ what: `${bill.vendor} ${bill.number}`, why: `It was on the list to pay. ${reason}` });
      hold.push({ bill, note: reason });
    } else if (held) hold.push({ bill, note: honest(held.why, bill.vendor) });
    else if (wanted || bill.due <= s.today) {
      if (!wanted) fixes.push({ what: `${bill.vendor} ${bill.number}`, why: "It is due and was missing, so it was added." });
      pay.push({ bill, note: bill.due < s.today ? findings.find((f) => f.kind === "late" && f.bill === bill.id)!.text : honest(wanted?.note ?? "Due today.", bill.vendor) });
    }
  }
  const later = s.events.filter((e) => e.day > s.today);
  return { today: s.today, owner: s.owner, firstLine: honest(brief.first_line, "First line") || "A normal day.", schedule, answers, pay, hold, canWait: brief.can_wait.map((c) => honest(c, "Can wait")).filter(Boolean), tomorrow: { line: honest(brief.tomorrow, "Tomorrow"), events: later.map((event) => ({ event, clash: overlap(event) })) }, fixes };
}

/** Which rows are not the same as on the page before. They get a star, like on a revised call sheet. */
export function changedRows(before: Page | null, now: Page): Set<string> {
  if (!before) return new Set();
  const rows = (p: Page) =>
    new Map<string, string>([
      ["first", p.firstLine],
      ["tomorrow", p.tomorrow.line],
      ...p.schedule.map((r) => [`event:${r.event.id}`, JSON.stringify(r)] as const),
      ...p.tomorrow.events.map((r) => [`event:${r.event.id}`, JSON.stringify(r)] as const),
      ...p.answers.map((a) => [`mail:${a.mail.id}`, a.draft] as const),
      ...p.pay.map((m) => [`bill:${m.bill.id}`, `pay ${m.note}`] as const),
      ...p.hold.map((m) => [`bill:${m.bill.id}`, `hold ${m.note}`] as const),
    ]);
  const old = rows(before);
  return new Set([...rows(now)].filter(([key, value]) => old.get(key) !== value).map(([key]) => key));
}
